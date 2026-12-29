/** 欲ばりエレベーターの部屋。進行役の親機が1台いる前提で動く。 */
import { BaseRoom, isHost } from './base-room.js';
import { CAST } from '../elevator/js/cast.js';
import { MAX_PLAYERS, MIN_PLAYERS, advanceIfReady, cpuFinal, cpuPick, cpuSay, isCpu, newGame, play, viewFor } from '../elevator/js/rules.js';

export class ElevatorRoom extends BaseRoom {
  emptyRoom() {
    return { phase: 'LOBBY', gs: null, players: {}, usedAt: 0 }; // players: id -> { name, char }。参加した順
  }

  stateFor(online) {
    const { room } = this;
    const shared = {
      phase: room.phase,
      players: Object.fromEntries(Object.entries(room.players).map(([id, p]) => [id, { ...p, player_id: id, is_connected: isCpu(id) || online.has(id) }])),
    };
    return (clientId) => ({ ...shared, game_state: viewFor(room, clientId, isHost(clientId)) });
  }

  handle(who, type, data) {
    const { room } = this;
    const online = this.online();
    const host = isHost(who);
    switch (type) {
      case 'JOIN': return !host && this.join(who, data, online);
      case 'ADD_CPU': return host && this.addCpu(online);
      case 'REMOVE_CPU': return host && this.removeCpu();
      case 'START_GAME': return host && ['LOBBY', 'GAME_OVER'].includes(room.phase) && this.start(online);
      case 'RESET_GAME':
        if (!host) return false;
        Object.assign(room, { phase: 'LOBBY', gs: null });
        return true;
      // 進行の合図は親機だけ。時間切れだけは誰の画面から届いてもよい（本当かは rules.js が確かめる）
      case 'SHOWN': case 'NEXT': if (!host) return false;
    }
    if (!play(room, who, type, data)) return false;
    if (type === 'NEXT') this.cpusChoose();
    const before = room.phase;
    advanceIfReady(room, (id) => online.has(id));
    if (room.phase === 'FINAL' && (before !== 'FINAL' || type === 'TIMEOUT')) this.cpusDecide();
    return true;
  }

  present(online) {
    return Object.keys(this.room.players).filter((id) => isCpu(id) || online.has(id));
  }

  /** 参加とキャラクターの変更。人が選んだキャラクターをCPUが使っていたら、CPUがゆずる。 */
  join(who, { name, char }, online) {
    const { room } = this;
    if (room.phase !== 'LOBBY' || typeof name !== 'string' || !name.trim() || !CAST.some((c) => c.id === char)) return false;
    const others = this.present(online).filter((id) => id !== who);
    if (others.length >= MAX_PLAYERS && !this.removeCpu()) return false;
    const rival = others.find((id) => room.players[id]?.char === char);
    if (rival && !isCpu(rival)) return false;
    room.players[who] = { name: name.trim().slice(0, 10), char };
    if (rival && room.players[rival]) room.players[rival].char = this.freeChar(online);
    return true;
  }

  freeChar(online) {
    const taken = this.present(online).map((id) => this.room.players[id].char);
    return CAST.find((c) => !taken.includes(c.id))?.id;
  }

  addCpu(online) {
    const { room } = this;
    if (room.phase !== 'LOBBY' || this.present(online).length >= MAX_PLAYERS) return false;
    const n = [1, 2, 3, 4, 5, 6, 7, 8].find((i) => !room.players[`CPU-${i}`]);
    room.players[`CPU-${n}`] = { name: `CPU${n}`, char: this.freeChar(online) };
    return true;
  }

  removeCpu() {
    const last = Object.keys(this.room.players).filter(isCpu).at(-1);
    if (this.room.phase !== 'LOBBY' || !last) return false;
    delete this.room.players[last];
    return true;
  }

  start(online) {
    const { room } = this;
    const present = this.present(online);
    if (present.length < MIN_PLAYERS || present.length > MAX_PLAYERS) return false;
    room.players = Object.fromEntries(present.map((id) => [id, room.players[id]])); // いなくなった人は名簿から外す
    Object.assign(room, newGame(present.map((id) => ({ id, ...room.players[id] }))));
    this.cpusChoose();
    return true;
  }

  cpusChoose() {
    const { room } = this;
    if (room.phase !== 'CHOOSE') return;
    for (const { id } of room.gs.players.filter((p) => isCpu(p.id))) {
      const count = cpuPick(room.gs, id);
      play(room, id, 'PICK', { count, say: cpuSay(room.gs, count) });
    }
  }

  cpusDecide() {
    const { room } = this;
    for (const { id } of room.gs.players.filter((p) => isCpu(p.id))) play(room, id, 'PICK', { count: cpuFinal(room.gs, id) });
  }
}
