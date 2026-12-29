/** CPUのクロ。ずるはしない: 自分がのぞいた箱と、公開された数と、あなたのこれまでの渡し方だけで決める。 */
import { left, legal } from './rules.js';
import { solve, values, win } from './odds.js';

export const HABITS = { away: '目をそらす', ears: '耳をふせる', blink: 'まばたきする' };
const names = Object.keys(HABITS);
const one = (a, rnd) => a[Math.floor(rnd() * a.length)];

export class Cpu {
  constructor(me = 1, rnd = Math.random) {
    this.me = me; this.rnd = rnd;
    this.habit = one(names, rnd); // ドカンを渡すときに出やすいクセ。1試合ずっと同じ
    this.fishPassed = 2; this.fishKept = 2; // 相手が魚をどれだけ渡してくるか
    this.said = { fish: { fish: 1.5, bomb: 1.5 }, bomb: { fish: 1.5, bomb: 1.5 } }; // said[中身][言ったこと]
  }
  look(s) { const o = 1 - this.me, { n, b } = left(s); return { n, b, me: [s.hp[this.me], s.fish[this.me]], you: [s.hp[o], s.fish[o]] }; }

  /** 相手の1番が終わって、中身が全員に見えたあとに呼ぶ */
  learn(content, passed, say) {
    if (content === 'fish') { if (passed) this.fishPassed++; else this.fishKept++; }
    if (passed && say) this.said[content][say]++;
  }

  /** 自分の番。箱の中身は、のぞいたので知っている */
  turn(s) {
    const { n, b, me, you } = this.look(s), can = legal(s), u = values(n, b, me, you), g = solve(n, b, me, you), bomb = s.box === 'bomb';
    if (can.includes('free')) {
      const gain = win(n, b, me, [you[0], you[1] - 1]) - g.v;
      if (gain > 0.12 || you[1] === 4) return { act: 'free' };
    }
    if (can.includes('again') && (!bomb || me[0] > 1) && (me[1] >= 2 || you[1] >= 3 || you[0] === 1) && this.rnd() < 0.6) return { act: 'again' };
    if (bomb && can.includes('nail') && (you[0] === 1 || this.rnd() < 0.6)) return { act: 'nail', ...this.talk('bomb') };
    if (!bomb && (u.selfFish >= 1 || this.rnd() > g.x * 0.85 + 0.05)) return { act: 'open' };
    return { act: 'pass', ...this.talk(s.box) };
  }
  /** ことばはあてにならない。しぐさは、少しだけ本当が出る */
  talk(content) {
    const slip = this.rnd() < (content === 'bomb' ? 0.75 : 0.12);
    const other = names.filter((k) => k !== this.habit);
    return { say: this.rnd() < 0.62 ? 'fish' : 'bomb', tell: slip ? this.habit : this.rnd() < 0.5 ? one(other, this.rnd) : null };
  }

  /** 渡された箱がドカンだと思う確率 */
  suspect(s, say) {
    const { n, b, me, you } = this.look(s), p = b / n, x = solve(n, b, you, me).x;
    const rate = (this.fishPassed + 6 * x) / (this.fishPassed + this.fishKept + 6);
    const like = (c) => (say ? this.said[c][say] / (this.said[c].fish + this.said[c].bomb) : 1);
    const B = p * like('bomb'), F = (1 - p) * rate * like('fish');
    return B / (B + F);
  }
  reply(s, say, known = null) {
    const { n, b, me, you } = this.look(s), can = legal(s), u = values(n, b, you, me); // u は相手の勝率。小さいほうがうれしい
    const q = known ? +(known === 'bomb') : this.suspect(s, say);
    const take = q * u.takeBomb + (1 - q) * u.takeFish, push = can.includes('push') ? q * u.pushBomb + (1 - q) * u.pushFish : 1;
    if (!known) {
      const best = Math.min(take, push), toss = 1 - win(n - 1, b - q, me, you);
      const danger = me[0] === 1 || you[1] >= 2 || s.nailed;
      if (can.includes('peek') && danger && q > 0.15 && q < 0.85 && this.rnd() < 0.7) return { act: 'peek' };
      if (can.includes('toss') && q > 0.2 && (s.nailed ? q > 0.4 : danger && toss < best - 0.01) && this.rnd() < 0.85) return { act: 'toss' };
      if (can.includes('guard') && q > 0.3 && danger && this.rnd() < 0.7) return { act: 'guard' };
    }
    if (!can.includes('push')) return { act: 'open' };
    if (known) return { act: take < push ? 'open' : 'push' };
    return { act: this.rnd() < 1 / (1 + Math.exp((take - push) / 0.07)) ? 'open' : 'push' };
  }
}
