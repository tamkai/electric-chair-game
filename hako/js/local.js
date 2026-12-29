/** CPU対戦用の部屋。サーバーと同じ match.js を、この端末の中で動かす。 */
import { Cpu } from './cpu.js';
import { handle, newRoom, viewFor } from './match.js';
import { actor } from './rules.js';
import { CPU_NAME } from './theme.js';

const IDS = ['ME', 'CPU'];
const some = (a, b) => a + Math.random() * (b - a);

export class LocalRoom {
  constructor({ onState }, wait) {
    Object.assign(this, { onState, wait, room: newRoom(), busy: false });
    handle(this.room, IDS[0], 'JOIN', { name: 'あなた' }, IDS);
    handle(this.room, IDS[1], 'JOIN', { name: CPU_NAME }, IDS);
    this.cpu = new Cpu(1);
    queueMicrotask(() => { this.does('READY'); this.apply(0, 'READY'); }); // 呼んだ側の準備が終わってから始める
  }
  get habit() { return this.cpu.habit; }

  send(type, data = {}) { queueMicrotask(() => this.apply(0, type, data)); return true; }
  does(type, data = {}) { this.apply(1, type, data); }
  apply(p, type, data) {
    const { room } = this, fresh = room.phase === 'RESULT', before = room.seq;
    if (!handle(room, IDS[p], type, data, IDS)) return;
    if (fresh && room.phase === 'PLAY') this.cpu = new Cpu(1); // クセは勝負ごとに変わる
    const e = room.log.at(-1);
    if (room.seq > before && e.from === 0) this.cpu.learn(e.content, e.passed, e.say);
    this.onState(viewFor(room, IDS[0], IDS));
  }

  /** 画面の演出が終わるたびに呼ばれる。CPUが動く番なら動かす */
  async idle() {
    if (this.busy) return;
    this.busy = true;
    try { await this.think(); } finally { this.busy = false; }
  }
  async think() {
    const { room, cpu, wait } = this, { s } = room;
    if ((room.phase === 'GAME_END' || room.phase === 'RESULT') && !room.ready.includes(IDS[1])) return this.does('READY');
    if (room.phase === 'PICK' && !room.picks[1]) return this.does('PICK', { trick: room.pool[Math.floor(Math.random() * 3)] });
    if (room.phase !== 'PLAY' || actor(s) !== 1) return;
    if (s.phase === 'TURN') {
      if (!room.looked) { await wait(250); return this.does('LOOK'); }
      await wait(some(500, 1100));
      return this.does('ACT', cpu.turn(s));
    }
    await wait(some(1500, 3000));
    const a = room.known ? cpu.reply(s, room.say, s.box) : cpu.reply(s, room.say);
    const tease = !s.nailed && Math.random() < 0.4; // ふたに手をかけて、引っこめる
    if (tease && (a.act === 'open' || a.act === 'push')) {
      this.does('HOLD', { on: true }); await wait(some(450, 800)); this.does('HOLD', { on: false }); await wait(some(500, 900));
    }
    if (a.act === 'open') { this.does('HOLD', { on: true }); await wait(800); }
    this.does('ACT', a);
  }
}
