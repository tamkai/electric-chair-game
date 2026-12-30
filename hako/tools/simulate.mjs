// 偏りの確かめ。 node hako/tools/simulate.mjs [試合数]
import { RULES, TRICKS, actor, dealTricks, left, newGame, step } from '../js/rules.js';
import { solve, win } from '../js/odds.js';
import { Cpu } from '../js/cpu.js';
const N = +process.argv[2] || 6000, pct = (x) => `${(100 * x).toFixed(1)}%`;

// 1. 会話で決めた元のルール（のぞかず、開けるか渡すか。渡された人は選べない）で、「自分で開ける」が得な場面を数える
for (const hurtGoesNext of [true, false]) {
  const memo = new Map(); let spots = 0, better = 0;
  const v = (n, b, m, o) => {
    if (!m) return 0; if (!o) return 1; if (!b) { n = 8; b = 3; }
    const k = [n, b, m, o].join(); if (memo.has(k)) return memo.get(k);
    const p = b / n, turn = (nn, bb, mm, oo, mine) => (mine ? v(nn, bb, mm, oo) : 1 - v(nn, bb, oo, mm));
    const open = p * turn(n - 1, b - 1, m - 1, o, hurtGoesNext) + (n > b ? (1 - p) * turn(n - 1, b, m, o, true) : 0);
    const pass = p * turn(n - 1, b - 1, m, o - 1, !hurtGoesNext) + (n > b ? (1 - p) * turn(n - 1, b, m, o, false) : 0);
    spots++; if (open > pass + 1e-9) better++;
    const r = Math.max(open, pass); memo.set(k, r); return r;
  };
  const first = v(8, 3, 3, 3);
  console.log(`元のルール（ドカンの次は${hurtGoesNext ? '開けた人' : '相手'}の番）: 自分で開けるほうが得な場面 ${better}/${spots}、先手の勝率 ${pct(first)}`);
}
console.log(`今のルール: 計算上の先手の勝率 ${pct(win(RULES.boxes, RULES.bombs, [3, 0], [3, 0]))}`);

// 2. 対戦。人の代わりの作戦をCPUにぶつける
const bots = {
  'いつも正直（魚は自分、ドカンは渡す）＋必ずつき返す': { turn: (s) => ({ act: s.box === 'fish' ? 'open' : 'pass', say: 'bomb' }), reply: () => ({ act: 'push' }) },
  'いつも渡す＋必ず開ける': { turn: () => ({ act: 'pass', say: 'fish' }), reply: () => ({ act: 'open' }) },
  '魚は自分＋必ず開ける': { turn: (s) => ({ act: s.box === 'fish' ? 'open' : 'pass', say: 'fish' }), reply: () => ({ act: 'open' }) },
  'でたらめ': { turn: (s) => ({ act: s.box === 'fish' && Math.random() < 0.5 ? 'open' : 'pass', say: Math.random() < 0.5 ? 'fish' : 'bomb' }), reply: () => ({ act: Math.random() < 0.5 ? 'open' : 'push' }) },
  '計算どおり': { turn: (s, c) => ({ act: s.box === 'fish' && Math.random() > c.g(s).x ? 'open' : 'pass' }), reply: (s, c) => ({ act: Math.random() < c.g(s).y ? 'open' : 'push' }) },
  '計算どおり＋クセを知っている': { turn: (s, c) => ({ act: s.box === 'fish' && Math.random() > c.g(s).x ? 'open' : 'pass' }), reply: (s, c, m) => ({ act: m.tell === c.foe.habit ? 'push' : 'open' }) },
};
const wrap = (b, foe) => ({ turn: (s) => b.turn(s, { g, foe }), reply: (s, say, known, m) => b.reply(s, { g, foe }, m), learn() {} });
const g = (s) => { const { n, b } = left(s), t = s.turn, o = 1 - t; return solve(n, b, [s.hp[t], s.fish[t]], [s.hp[o], s.fish[o]]); };
export function game(P, first, tricks, st) {
  const s = newGame({ first, tricks }); let m = {}, known = null;
  for (let guard = 0; s.phase !== 'OVER'; guard++) {
    if (guard > 300) throw new Error('終わらない');
    const p = actor(s), box = s.box, mover = s.turn, a = s.phase === 'TURN' ? P[p].turn(s) : P[p].reply(s, m.say, known, m);
    if (a.act === 'pass' || a.act === 'nail') m = a;
    if (s.phase === 'REPLY' && a.act === 'push') st.push++; if (a.act === 'pass') { st.pass++; if (box === 'fish') st.bluff++; }
    const e = step(s, a.act);
    known = e.trick === 'peek' ? e.content : null;
    if (e.type === 'opened') { st.turns++; P[1 - mover].learn(box, !!m.act, m.say); m = {}; }
  }
  st.ko += s.hp.includes(0); return s.winner;
}
const zero = () => ({ push: 0, pass: 0, bluff: 0, turns: 0, ko: 0 });
let st = zero(), w = 0;
for (let i = 0; i < N; i++) w += game([new Cpu(0), new Cpu(1)], 0, [null, null], st) === 0;
console.log(`CPUどうし: 先手 ${pct(w / N)}、1本 ${(st.turns / N).toFixed(1)}番、渡した箱のうち魚 ${pct(st.bluff / st.pass)}、つき返し ${pct(st.push / st.pass)}、ドカン決着 ${pct(st.ko / N)}`);
for (const [name, b] of Object.entries(bots)) {
  st = zero(); w = 0; let cpu;
  for (let i = 0; i < N; i++) { if (i % 3 === 0) cpu = new Cpu(1); w += game([wrap(b, cpu), cpu], i % 2, [null, null], st) === 0; }
  console.log(`${name} 対 CPU: ${pct(w / N)}`);
}
// 3. 裏の手の強さ（CPUどうし。配られた3つから別々のものを持つ）
const T = Object.fromEntries(Object.keys(TRICKS).map((k) => [k, [0, 0]]));
for (const a of Object.keys(TRICKS)) { let v = 0; for (let i = 0; i < N; i++) v += game([new Cpu(0), new Cpu(1)], i % 2, [a, null], zero()) === 0; T[a].none = v / N; }
for (let i = 0; i < N * 4; i++) { const [a, b] = dealTricks(), r = game([new Cpu(0), new Cpu(1)], i % 2, [a, b], zero()); T[a][0] += r === 0; T[b][0] += r === 1; T[a][1]++; T[b][1]++; }
for (const [k, v] of Object.entries(T)) console.log(`${TRICKS[k].name}: 裏の手どうし ${pct(v[0] / v[1])}、相手が裏の手なし ${pct(v.none)}`);
