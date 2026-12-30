/** おんぼろ潜水艦の部屋。ルールは onboro/js/game.js にあり、ここは接続と時計だけ。 */
import { BaseRoom, isHost } from 'party-box/room';
import { handle, newRoom, running, step, viewFor } from '../onboro/js/game.js';

const TICK = 100, SHOW = 1000, SAVE = 5000;

export class OnboroRoom extends BaseRoom {
  emptyRoom() { return newRoom(); }

  here() { return Object.keys(this.room.players).filter((id) => this.online().has(id)); }

  async fetch(request) {
    this.wind();
    return super.fetch(request);
  }

  handle(who, type, data) {
    const changed = handle(this.room, who, type, data, { host: isHost(who), here: this.here() });
    this.wind();
    if (type !== 'CHEER') return changed;
    if (changed) this.broadcast(); // 喜ぶ連打は、保存しないで配るだけ（書き込みの無料枠のため）
    return false;
  }

  /** 航海中だけ時計を動かす。誰もいなくなったら止め、戻ってきたら続きから。 */
  wind() {
    if (this.clock || !running(this.room)) return;
    let last = Date.now(), shown = last;
    this.clock = setInterval(() => {
      const now = Date.now(), dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      if (!running(this.room) || !this.here().length) { clearInterval(this.clock); this.clock = null; return; }
      const changed = step(this.room, dt, this.here());
      if (changed || now - shown > SHOW) { shown = now; this.broadcast(); this.ctx.waitUntil(this.save()); }
    }, TICK);
  }

  /** 航海中は操作がとても多いので、保存は数秒おきにまとめる（書き込みの無料枠のため）。 */
  async save() {
    if (running(this.room) && Date.now() - (this.savedAt ?? 0) < SAVE) return;
    this.savedAt = Date.now();
    await super.save();
  }

  stateFor(online) {
    const here = Object.keys(this.room.players).filter((id) => online.has(id));
    return (who) => viewFor(this.room, who, { here });
  }
}
