/** ひとり用。サーバーなしで、CPUと同じエレベーターに乗る。 */
import { CAST } from './cast.js';
import { advanceIfReady, cpuFinal, cpuPick, cpuSay, isCpu, newGame, play, viewFor } from './rules.js';

export class LocalGame {
  constructor({ me, onState }) {
    Object.assign(this, { me, onState, phase: 'LOBBY', gs: null, timers: [] });
  }

  emit() {
    this.onState({ phase: this.phase, players: {}, game_state: viewFor(this, this.me, true) });
  }

  start(char, rivals = 4) {
    const others = CAST.filter((c) => c.id !== char).sort(() => Math.random() - 0.5).slice(0, rivals);
    const players = [{ id: this.me, name: 'あなた', char }, ...others.map((c, i) => ({ id: `CPU-${i + 1}`, name: c.name, char: c.id }))];
    Object.assign(this, newGame(players, { timed: false }));
    this.entered();
  }

  send(type, data = {}) { this.act(this.me, type, data); }

  act(who, type, data) {
    const before = this.phase;
    if (!play(this, who, type, data)) return;
    advanceIfReady(this, () => true);
    if (this.phase === before) this.emit(); else this.entered();
  }

  entered() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.emit();
    const choosing = this.phase === 'CHOOSE';
    if (!choosing && this.phase !== 'FINAL') return;
    for (const { id } of this.gs.players.filter((p) => isCpu(p.id))) {
      this.timers.push(setTimeout(() => {
        const count = choosing ? cpuPick(this.gs, id) : cpuFinal(this.gs, id);
        this.act(id, 'PICK', { count, say: cpuSay(this.gs, count) });
      }, 1200 + Math.random() * (choosing ? 5000 : 3500)));
    }
  }
}
