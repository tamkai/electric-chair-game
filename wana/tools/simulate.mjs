/** CPU同士の対戦で偏りを調べる。node wana/tools/simulate.mjs [回数] [ルールの上書きJSON] */
import { RULES, HAND_IDS, actor, newRound, pickPool, step, viewFor } from '../js/rules.js';
import { Mind, choosePlacement } from '../js/cpu.js';

const N = +(process.argv[2] || 600), rules = { ...RULES, ...JSON.parse(process.argv[3] || '{}') };
const only = process.argv[4];
const rnd = (n) => Math.floor(Math.random() * n);

/** style: 決め打ちの打ち方。CPUの選択を上書きする */
export function play({ pool = pickPool(), styles = [{}, {}], first = 0 } = {}) {
  const traps = styles.map((x) => x.place?.() ?? choosePlacement(rules));
  const hands = styles.map((x) => x.hand ?? pool[rnd(3)]);
  let s = newRound({ traps, hands, first, rules });
  const minds = [0, 1].map((me) => new Mind({ me, pool, rules, tries: 240 }));
  const stat = { first, traps, hands, turns: 0, doubles: 0, real: 0, folds: 0, foldReal: 0, hits: 0, lead: [], reads: [], usedHand: [0, 0] };
  while (s.phase !== 'OVER') {
    const p = actor(s), views = [viewFor(s, 0), viewFor(s, 1)];
    const a = styles[p].act?.(views[p], minds[p]) ?? minds[p].choose(views[p]);
    if (a.type === 'move') {
      stat.turns++;
      if (stat.turns === 5) for (const me of [0, 1]) for (let x = s.pos + 1; x < rules.size; x++) {
        const base = 2 / (rules.size - 1);
        stat.reads.push([s.traps[1 - me].includes(x), minds[me].risk(x), base]);
      }
    }
    if (a.type === 'double') { stat.doubles++; if (s.traps[p].includes(s.target)) stat.real++; }
    if (a.type === 'fold') { stat.folds++; if (s.traps[1 - p].includes(s.target)) stat.foldReal++; }
    const seen = [];
    step(s, a, (e) => seen.push(e));
    stat.hits += seen.filter((e) => e.type === 'trap').length;
    for (const me of [0, 1]) if (a.type !== 'shift') minds[me].observe(views[me], a, seen, a.type === 'peek' && me === p ? s.known[p] : null);
    stat.lead.push(Math.sign(s.hp[0] - s.hp[1]));
  }
  stat.koDouble = s.by === 'ko' && s.doubled; stat.winner = s.winner; stat.by = s.by; stat.used = s.used;
  const l = stat.lead.filter(Boolean); stat.swing = l.some((x, i) => i && x !== l[i - 1]);
  return stat;
}
const pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`;

if (!only || only === 'base') {
  const all = []; for (let i = 0; i < N; i++) all.push(play({ first: i % 2 }));
  const sum = (f) => all.reduce((n, x) => n + f(x), 0);
  console.log('先手の勝ち', pct(sum((x) => x.winner === x.first), N), '手数', sum((x) => x.turns) / N, '罠を踏む', sum((x) => x.hits) / N,
    '倍', sum((x) => x.doubles) / N, 'うち本物', pct(sum((x) => x.real), sum((x) => x.doubles)), '降り', pct(sum((x) => x.folds), sum((x) => x.doubles)), '降りて正解', pct(sum((x) => x.foldReal), sum((x) => x.folds)),
    'ゴール決着', pct(sum((x) => x.by === 'goal'), N), '優勢の入れ替わり', pct(sum((x) => x.swing), N));
  console.log('倍で決着', pct(all.filter((x) => x.koDouble).length, N));
  for (const h of HAND_IDS) {
    let w = 0, n = 0, u = 0;
    for (const x of all) for (const p of [0, 1]) if (x.hands[p] === h && x.hands[1 - p] !== h) { n++; w += x.winner === p; u += x.used[p]; }
    console.log(' ', h.padEnd(9), '勝ち', pct(w, n), '発動', pct(u, n), n);
  }
  const by = {}; for (const x of all) for (const p of [0, 1]) for (const t of x.traps[p]) { by[t] ??= [0, 0]; by[t][1]++; by[t][0] += x.winner === p; }
  console.log('罠の位置ごとの勝ち', Object.entries(by).map(([k, [w, n]]) => `${k}:${pct(w, n)}`).join(' '));
  const r = all.flatMap((x) => x.reads), m = (f) => { const l = r.filter(f); return (l.reduce((n, x) => n + x[1], 0) / l.length).toFixed(3); };
  console.log('5手目の前に相手の罠を疑う度合い: 罠のマス', m((x) => x[0]), '罠でないマス', m((x) => !x[0]));
}
if (!only || only === 'styles') {
  const mv = (f) => (v) => (v.phase === 'MOVE' && !v.banned ? { type: 'move', to: Math.min(v.rules.size, v.pos + Math.min(v.limit || 3, f(v))) } : undefined);
  const pair = (a, b) => () => [a, b], S = rules.size;
  const styles = {
    'いつも1マス': { act: mv(() => 1) }, 'いつも3マス': { act: mv(() => 3) }, 'でたらめ': { act: mv(() => 1 + rnd(3)) },
    'ゴールから4の倍数をねらう': { act: mv((v) => (S - v.pos) % 4 || 1 + rnd(3)) },
    '倍を言わない': { act: (v) => (v.phase === 'REACT' ? { type: 'pass' } : undefined) },
    'すぐ倍と言う': { act: (v) => (v.phase === 'REACT' ? { type: 'double' } : undefined) },
    '罠のときだけ倍': { act: (v, m) => (v.phase === 'REACT' ? { type: v.traps[m.me].includes(v.target) ? 'double' : 'pass' } : undefined) },
    '必ず乗る': { act: (v) => (v.phase === 'ANSWER' ? { type: 'accept' } : undefined) },
    '必ず降りる': { act: (v, m) => (v.phase === 'ANSWER' && v.hp[m.me] > 1 ? { type: 'fold' } : undefined) },
    '罠をS-4,S-8に': { place: pair(S - 4, S - 8) }, '罠をS-4,S-3に': { place: pair(S - 4, S - 3) }, '罠をゴール直前2つに': { place: pair(S - 1, S - 2) }, '罠を1,2に': { place: pair(1, 2) },
  };
  for (const [name, st] of Object.entries(styles)) {
    let w = 0; const n = Math.ceil(N / 2);
    for (let i = 0; i < n; i++) w += play({ styles: [st, {}], first: i % 2 }).winner === 0;
    console.log(name.padEnd(16, '　'), pct(w, n));
  }
}
if (only === 'cross') {
  const S = rules.size, nim = { act: (v) => (v.phase === 'MOVE' && !v.banned ? { type: 'move', to: v.pos + Math.min(v.limit || 3, (S - v.pos) % 4 || 1 + rnd(3)) } : undefined) };
  for (const [name, other] of [['4の倍数の位置に罠', { place: () => [S - 4, S - 8] }], ['S-4だけ罠', { place: () => [S - 4, S - 4 + 1 + rnd(3)] }]]) {
    let w = 0; for (let i = 0; i < N; i++) w += play({ styles: [nim, other], first: i % 2 }).winner === 0;
    console.log('4の倍数で歩く人 対', name, pct(w, N));
  }
}
