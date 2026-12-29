/**
 * ひとり用。サーバーなしでCPUと対戦する。
 * RoomConnection と同じ形（send と onState）なので、画面側は区別しない。
 * ルールは rules.js にある。
 */
import { newGame, openChairs, play, viewFor } from './rules.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);

export class LocalGame {
  constructor({ onState }) {
    this.onState = onState;
    this.me = 'P-you';
    this.cpu = 'P-cpu';
    this.name = 'あなた';
    this.phase = 'LOBBY';
    this.gs = null;
    this.timers = [];
    queueMicrotask(() => this.emit());
  }

  later(seconds, fn) { this.timers.push(setTimeout(fn, seconds * 1000)); }

  emit() {
    this.onState({
      phase: this.phase,
      players: { [this.me]: { player_id: this.me, name: this.name, is_connected: true } },
      game_state: viewFor(this, this.me),
    });
  }

  /** 場面が変わったので、前の場面の予定を消してCPUを動かす。 */
  entered() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.emit();
    this.cpuMove();
  }

  send(type, data = {}) {
    this.act(this.me, type, data);
    return true;
  }

  act(who, type, data = {}) {
    if (type === 'START_GAME') return this.start();
    const before = this.phase;
    if (!play(this, who, type, data)) return;
    if (this.phase === before) this.emit(); else this.entered();
  }

  start() {
    Object.assign(this, newGame([{ player_id: this.me, name: this.name }, { player_id: this.cpu, name: 'CPU' }]));
    this.entered();
    this.later(3.6, () => this.act(this.me, 'START_ROUND'));
  }

  /* CPU。仕掛けは見ずに、点数の高さと気まぐれだけで選ぶ。 */
  taste(power) {
    const bag = openChairs(this.gs).flatMap((n) => Array(Math.ceil(n ** power)).fill(n));
    return pick(bag);
  }

  cpuMove() {
    const g = this.gs;
    if (!g) return;
    const attacking = g.attacker_id === this.cpu;
    if (this.phase === 'DEFENSE_SELECT' && !attacking) {
      this.later(between(2, 3.5), () => {
        this.act(this.cpu, 'SELECT_CHAIR', { chair_number: this.taste(1.2) });
        this.act(this.cpu, 'CONFIRM_SELECTION');
      });
    }
    if (this.phase === 'ATTACK_SELECT' && attacking) {
      // 何脚かの前で迷ってから座る
      const visits = 1 + Math.floor(Math.random() * 3);
      let t = 1.2;
      for (let i = 0; i < visits; i++) {
        this.later(t, () => this.act(this.cpu, 'SELECT_CHAIR', { chair_number: this.taste(0.8) }));
        t += between(2, 3);
      }
      this.later(t, () => this.act(this.cpu, 'CONFIRM_SELECTION'));
    }
    if (this.phase === 'EXECUTE' && !attacking) this.later(between(3.5, 5.5), () => this.act(this.cpu, 'EXECUTE_SHOCK'));
  }
}
