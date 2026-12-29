/**
 * 部屋1つ分のサーバー（Durable Object）。同じ部屋の全員がここにつながる。
 *
 * 誰も操作していない間は Cloudflare がメモリから降ろす（接続は保たれ、その間は無料枠を使わない）。
 * だから状態は変わるたびに保存し、誰がつながっているかは覚えずに毎回接続から調べる。
 */
import { DurableObject } from 'cloudflare:workers';
import { newGame, play, viewFor } from '../static/js/rules.js';

const KEEP_MS = 24 * 60 * 60 * 1000; // 最後の操作からこれだけ経ち、誰もいない部屋は消す
const SECONDS = { min: 5, max: 600 };
const isHost = (id) => id.startsWith('HOST-');
const emptyRoom = () => ({
  phase: 'LOBBY',
  gs: null,
  players: {}, // player_id -> 名前。参加した順
  config: { defense_time: 60, attack_time: 120 },
  ready: [],
  usedAt: 0,
});

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.room = await ctx.storage.get('room') ?? emptyRoom(); });
  }

  async fetch(request) {
    const [roomId, clientId] = new URL(request.url).pathname.split('/').slice(-2);
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ roomId, clientId });
    this.broadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, text) {
    if (typeof text !== 'string' || text.length > 1000) return;
    let message;
    try { message = JSON.parse(text); } catch { return; }
    const { clientId } = ws.deserializeAttachment();
    if (!this.handle(clientId, message?.type, message?.data ?? {})) return;
    await this.save();
    this.broadcast();
  }

  async webSocketClose(ws) { await this.left(ws); }

  async webSocketError(ws) { await this.left(ws); }

  async alarm() {
    const expiresAt = this.room.usedAt + KEEP_MS;
    if (this.sockets().length || Date.now() < expiresAt) {
      return this.ctx.storage.setAlarm(Math.max(expiresAt, Date.now() + 60 * 60 * 1000));
    }
    await this.ctx.storage.deleteAll();
    this.room = emptyRoom();
  }

  async save() {
    this.room.usedAt = Date.now();
    await this.ctx.storage.put('room', this.room);
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
  }

  /* --- つながっている人 --- */

  sockets(except) {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN);
  }

  online(except) {
    return new Set(this.sockets(except).map((ws) => ws.deserializeAttachment().clientId));
  }

  async left(ws) {
    const { clientId } = ws.deserializeAttachment();
    // つなぎ直した新しい接続があるなら、まだ部屋にいる
    if (!this.online(ws).has(clientId) && this.room.ready.includes(clientId)) {
      this.room.ready = this.room.ready.filter((id) => id !== clientId);
      await this.save();
    }
    this.broadcast(ws);
  }

  broadcast(except) {
    const { room } = this;
    const online = this.online(except);
    const shared = {
      phase: room.phase,
      players: Object.fromEntries(Object.entries(room.players).map(([id, name]) => [id, { player_id: id, name, is_connected: online.has(id) }])),
      config: { ...room.config, ready: room.ready },
      host_client_id: [...online].find(isHost) ?? null,
    };
    for (const ws of this.sockets(except)) {
      const { roomId, clientId } = ws.deserializeAttachment();
      const data = { room_id: roomId, ...shared, game_state: viewFor(room, clientId) };
      try { ws.send(JSON.stringify({ type: 'STATE_UPDATE', data })); } catch { /* 切れた接続は webSocketClose で片づく */ }
    }
  }

  /* --- 操作。状態が変わったら true --- */

  handle(who, type, data) {
    const { room } = this;
    const online = this.online();
    const present = Object.keys(room.players).filter((id) => online.has(id));
    const member = isHost(who) || who in room.players;

    switch (type) {
      case 'JOIN': return this.join(who, data.name, present);
      case 'READY': return this.setReady(who, present, [...online].some(isHost));
      case 'START_GAME': return isHost(who) && this.start(present);
      case 'RESET_GAME':
        if (!member) return false;
        Object.assign(room, { phase: 'LOBBY', gs: null, ready: [] });
        return true;
      case 'UPDATE_CONFIG': {
        const { key, value } = data;
        if (!isHost(who) || !['defense_time', 'attack_time'].includes(key)) return false;
        if (!Number.isInteger(value) || value < SECONDS.min || value > SECONDS.max) return false;
        room.config[key] = value;
        return true;
      }
      // 時間切れは観戦中の画面からも届いてよい（本当に時間切れかは rules.js が確かめる）
      case 'TIMEOUT': return play(room, who, type);
      default: return member && play(room, who, type, data);
    }
  }

  /** 2人そろった部屋や対戦中の部屋には、あとから加われない（観戦になる）。 */
  join(who, name, present) {
    const { room } = this;
    if (isHost(who) || typeof name !== 'string' || !name.trim()) return false;
    if (!(who in room.players) && (room.gs || present.length >= 2)) return false;
    room.players[who] = name.trim().slice(0, 20);
    return true;
  }

  /** 親機なしの開始と再戦。2人とも準備OKを押したら始まる。 */
  setReady(who, present, hasHost) {
    const { room } = this;
    if (hasHost || !['LOBBY', 'GAME_OVER'].includes(room.phase) || !present.includes(who)) return false;
    room.ready = [...new Set([...room.ready, who])].filter((id) => present.includes(id));
    if (room.ready.length === present.length) this.start(present);
    return true;
  }

  start(present) {
    if (present.length !== 2) return false;
    const { room } = this;
    Object.assign(room, newGame(present.map((id) => ({ player_id: id, name: room.players[id] })), room.config), { ready: [] });
    return true;
  }
}
