/** 電気椅子ゲームの部屋。接続や保存は base-room.js にある。 */
import { BaseRoom, isHost } from './base-room.js';
import { newGame, play, viewFor } from '../static/js/rules.js';

const SECONDS = { min: 5, max: 600 };

export class Room extends BaseRoom {
  emptyRoom() {
    return {
      phase: 'LOBBY',
      gs: null,
      players: {}, // player_id -> 名前。参加した順
      config: { defense_time: 60, attack_time: 120 },
      ready: [],
      usedAt: 0,
    };
  }

  stateFor(online) {
    const { room } = this;
    const shared = {
      phase: room.phase,
      players: Object.fromEntries(Object.entries(room.players).map(([id, name]) => [id, { player_id: id, name, is_connected: online.has(id) }])),
      config: { ...room.config, ready: room.ready },
    };
    return (clientId) => ({ ...shared, game_state: viewFor(room, clientId) });
  }

  onLeft(who) {
    if (!this.room.ready.includes(who)) return false;
    this.room.ready = this.room.ready.filter((id) => id !== who);
    return true;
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
