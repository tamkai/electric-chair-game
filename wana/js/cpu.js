/**
 * CPU。人と同じものだけを見る（viewFor の結果と、2人に見える出来事）。
 * 相手の罠と裏の手の組み合わせをすべて並べ、相手の行動から「ありそうな度合い」を直していく。
 * 自分の手は、その度合いでくじを引いた続きを何度も試して、勝ちやすいものを選ぶ。
 */
import { actor, copy, legal, step, steps } from './rules.js';

const pickBy = (items, weight, rng) => {
  let total = 0;
  for (const x of items) total += weight(x);
  let r = rng() * total;
  for (const x of items) { r -= weight(x); if (r <= 0) return x; }
  return items[items.length - 1];
};

/** 罠を置く場所の好み。ゴールから4の倍数の「止まりたいマス」は少し選ばれやすい。 */
const spotLove = (x, size) => ((size - x) % 4 === 0 ? 2 : 1) * (x <= 3 ? 0.75 : 1);

export function choosePlacement(rules, rng = Math.random) {
  const all = Array.from({ length: rules.size - 1 }, (_, i) => i + 1), out = [];
  for (let i = 0; i < rules.traps; i++) out.push(pickBy(all.filter((x) => !out.includes(x)), (x) => spotLove(x, rules.size), rng));
  return out;
}

/* ---------- 人っぽい、ざっくりした打ち方。先読みの続きと、相手の行動の解釈に使う ---------- */

const USE = { shackle: 0.12, peek: 0.4, spot: 0.15, shift: 0.25 };

function useRate(s) {
  const p = s.turn, h = s.hand[p];
  if (s.used[p] || !USE[h]) return 0;
  if (h === 'shackle') {
    for (let k = 1; k <= (s.limit || 3); k++) if (s.traps[p].includes(s.pos + k + 1)) return 0.6;
    return USE.shackle;
  }
  if (h === 'spot') return s.pos > 2 ? USE.spot : 0.05;
  return USE[h];
}

function taste(s, to) {
  const p = s.turn, { size, goal } = s.rules, mine = s.traps[p], left = size - to;
  if (left === 0) return s.hp[p] >= s.hp[1 - p] - goal ? 9 : -4;
  let v = 0;
  if (mine.includes(to)) v += s.hand[p] === 'medicine' && !s.used[p] ? 1.8 : -2;
  if (s.known[p].includes(to)) v -= 2.5;
  if (s.shackle) {
    for (let k = 1; k <= s.rules.slow; k++) if (mine.includes(to + k)) v += 2.5 / s.rules.slow;
    return v + (left <= s.rules.slow ? -3 : left <= s.rules.slow + 2 ? 1.4 : 0);
  }
  if (left % 4 === 0) v += left === 4 ? 1.4 : 0.6;
  if (left < 4) v -= 2;
  for (let k = 1; k <= 3; k++) if (mine.includes(to + k)) v += 0.35;
  return v;
}

const moves = (s) => steps(s).filter((to) => to !== s.banned);
const heat = (s, to) => Math.exp(taste(s, to) / 0.8);

function moveRate(s, to) {
  let total = 0;
  for (const m of moves(s)) total += heat(s, m);
  return heat(s, to) / total;
}

function doubleRate(s) {
  const p = 1 - s.turn;
  if (!s.doubles[p]) return 0;
  return s.traps[p].includes(s.target) ? 0.6 : s.hp[p] <= 1 ? 0.02 : 0.1;
}

/** 待ったをかける見込み。残りのマスに自分の罠があるほど高い。 */
function stopRate(s) {
  const p = 1 - s.turn, all = steps(s);
  if (s.used[p] || s.hand[p] !== 'stop' || all.length < 2) return 0;
  if (s.traps[p].includes(s.target)) return 0.02;
  return all.some((x) => x !== s.target && s.traps[p].includes(x)) ? 0.55 : (s.rules.size - s.target) % 4 === 0 ? 0.2 : 0.05;
}

function acceptRate(s) {
  const p = s.turn, h = s.used[p] ? '' : s.hand[p];
  if (s.hp[p] <= s.rules.fold) return 1;
  if (s.traps[p].includes(s.target)) return h === 'medicine' ? 0.96 : h === 'counter' ? 0.96 : h === 'tie' ? 0.5 : 0.08;
  if (s.known[p].includes(s.target)) return h === 'counter' ? 0.97 : 0.05;
  return h === 'counter' ? 0.93 : 0.55;
}

/** 相手がこの行動をとる見込み。使えないはずの行動は0。 */
function rate(s, a) {
  const p = s.turn, u = useRate(s);
  switch (a.type) {
    case 'move': return (s.hand[p] === 'shift' ? 1 : 1 - u) * moveRate(s, a.to);
    case 'shackle': case 'peek': return s.hand[p] === a.type && !s.used[p] ? u : 0;
    case 'spot': return s.hand[p] === 'spot' && !s.used[p] && !s.traps[p].includes(a.at) ? u : 0;
    case 'stop': return stopRate(s);
    case 'double': return (1 - stopRate(s)) * doubleRate(s);
    case 'pass': return (1 - stopRate(s)) * (1 - doubleRate(s));
    case 'accept': return acceptRate(s);
    case 'fold': return 1 - acceptRate(s);
  }
  return 1;
}

function habit(s, rng) {
  if (s.phase === 'REACT') return rng() < stopRate(s) ? { type: 'stop' } : { type: rng() < doubleRate(s) ? 'double' : 'pass' };
  if (s.phase === 'ANSWER') return { type: rng() < acceptRate(s) ? 'accept' : 'fold' };
  if (rng() < useRate(s)) {
    const options = legal(s).filter((a) => a.type !== 'move');
    if (options.length) return options[Math.floor(rng() * options.length)];
  }
  const list = moves(s);
  return { type: 'move', to: list.length === 1 ? list[0] : pickBy(list, (m) => heat(s, m), rng) };
}

/* ---------- 相手の頭の中 ---------- */

export class Mind {
  constructor({ me, pool, rules, rng = Math.random, tries = 700, heatOf = 0.035 }) {
    Object.assign(this, { me, rng, tries, heatOf, guesses: [] });
    for (let a = 1; a < rules.size; a++) for (let b = a + 1; b < rules.size; b++) for (const hand of pool)
      this.guesses.push({ traps: [a, b], hand, used: false, known: [], w: spotLove(a, rules.size) * spotLove(b, rules.size) });
    this.normalize();
  }

  normalize() {
    const total = this.guesses.reduce((n, g) => n + g.w, 0);
    this.guesses = this.guesses.filter((g) => g.w > total * 1e-7);
    for (const g of this.guesses) g.w /= total;
  }

  fill(view, g) {
    const s = copy({ ...view, traps: [view.traps[0] ?? [], view.traps[1] ?? []] }), you = 1 - this.me;
    s.traps[you] = [...g.traps];
    s.hand[you] = g.hand;
    s.used[you] = g.used;
    s.known[you] = [...g.known];
    return s;
  }

  /** before は行動の前に自分から見えていた状態。seen は行動で起きた、2人に見える出来事。 */
  observe(before, action, seen, peeked = null) {
    const you = 1 - this.me, theirs = actor(before) === you, key = JSON.stringify(seen);
    if (theirs && before.phase === 'MOVE') this.maybeShift(before);
    const out = [];
    for (const g of this.guesses) {
      const s = this.fill(before, g);
      const w = g.w * (theirs ? rate(s, action) : 1);
      if (!w) continue;
      const events = [];
      step(s, action, (e) => events.push(e));
      if (JSON.stringify(events) !== key || (peeked && `${s.known[this.me]}` !== `${peeked}`)) continue;
      out.push({ traps: s.traps[you], hand: s.hand[you], used: s.used[you], known: s.known[you], w });
    }
    if (out.length) { this.guesses = out; this.normalize(); }
  }

  maybeShift(before) {
    const merged = new Map();
    const add = (g) => {
      const k = `${[...g.traps].sort((a, b) => a - b)}|${g.hand}|${g.used}`;
      if (merged.has(k)) merged.get(k).w += g.w; else merged.set(k, g);
    };
    for (const g of this.guesses) {
      const options = g.hand === 'shift' && !g.used ? legal(this.fill(before, g)).filter((a) => a.type === 'shift') : [];
      add({ ...g, w: options.length ? g.w * (1 - USE.shift) : g.w });
      for (const a of options) add({ ...g, traps: g.traps.map((x) => (x === a.from ? a.to : x)), used: true, w: (g.w * USE.shift) / options.length });
    }
    this.guesses = [...merged.values()];
  }

  /** そのマスに相手の罠がある見込み。 */
  risk(at) { return this.guesses.reduce((n, g) => n + (g.traps.includes(at) ? g.w : 0), 0); }

  choose(view) {
    let options = legal(view);
    if (options.some((a) => a.type === 'spot')) {
      const best = options.filter((a) => a.type === 'spot').sort((a, b) => this.risk(b.at) - this.risk(a.at)).slice(0, 2).filter((a) => this.risk(a.at) > (0.22));
      options = [...options.filter((a) => a.type !== 'spot'), ...best];
    }
    // 罠ずらしは、通りすぎた罠があるときか、終わりが近いときに考える。候補が多いとまぐれを選ぶので3つにしぼる
    const shifts = options.filter((a) => a.type === 'shift');
    if (shifts.length) {
      const stale = shifts.filter((a) => a.from <= view.pos), list = stale.length ? stale : view.pos > view.rules.size - 7 ? shifts : [];
      options = options.filter((a) => a.type !== 'shift');
      for (let i = 0; i < 3 && list.length; i++) options.push(...list.splice(Math.floor(this.rng() * list.length), 1));
    }
    if (options.length === 1) return options[0];
    const score = options.map(() => 0), n = Math.ceil(this.tries / Math.min(4, options.length));
    for (let i = 0; i < n; i++) {
      const world = pickBy(this.guesses, (g) => g.w, this.rng);
      options.forEach((a, j) => {
        const s = step(this.fill(view, world), a);
        for (let t = 0; s.phase !== 'OVER' && t < 80; t++) step(s, habit(s, this.rng));
        if (s.winner === this.me) score[j]++;
      });
    }
    const top = Math.max(...score) / n;
    this.odds = top;
    return options[pickBy(options.map((_, j) => j), (j) => Math.exp((score[j] / n - top) / this.heatOf), this.rng)];
  }
}
