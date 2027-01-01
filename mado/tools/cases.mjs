/** 事件を探す。 node mado/tools/cases.mjs 個数 乱数の種  → cases.js に貼る JSON を出す */
import { CAST, ROOMS, SCENE, WORLDS, fits, markOf } from '../js/world.js';

let seed = Number(process.argv[3] ?? 1);
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const pick = (l) => l[Math.floor(rnd() * l.length)];
const shuffle = (l) => l.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const combos = (n, k, from = 0) => (k ? Array.from({ length: n - from }, (_, i) => from + i).flatMap((i) => combos(n, k - 1, i + 1).map((c) => [i, ...c])) : [[]]);
const one = (who, keys = ['hat', 'hem', 'item']) => { const k = pick(keys); return { [k]: CAST[who][k] }; };

/** 本当の配置から、手がかりの候補を1つ作る。 */
function make(type, at) {
  const pos = Math.floor(rnd() * 6), who = at[pos];
  if (type === 'glimpse') { const k = pick(['frame', 'thing']); return { type, look: one(who), where: { [k]: ROOMS[pos][k] }, pos }; }
  if (type === 'pond' || type === 'back') return { type, look: one(who, ['hat', 'hem']), pos };
  if (type === 'pair') { const r = pick([0, 1, 3, 4]); return { type, look: one(at[r]), right: one(at[r + 1]), pos: r }; }
  const other = pick([0, 1, 2, 3, 4, 5].filter((x) => x !== who)), kind = pick(['beside', 'above', 'floor']), c = { type: 'letter', kind, who, other, pos };
  return fits(at, c) ? c : make(type, at);
}

// 720通りの配置を1ビットずつにして、手がかりの重ね合わせを速く数える
const FULL = (1n << 720n) - 1n, masks = new Map();
const maskOf = (test) => BigInt('0b' + WORLDS.map((w) => (test(w) ? 1 : 0)).join(''));
const mask = (c, naive = false) => {
  const { pos, ...rest } = c, key = JSON.stringify([naive, ['glimpse', 'pair', 'letter'].includes(c.type) ? rest : c]);
  if (!masks.has(key)) masks.set(key, maskOf((w) => fits(w, c, naive)));
  return masks.get(key);
};
const count = (m) => { let n = 0; for (; m; m &= m - 1n) n++; return n; };
const byCulprit = CAST.map((_, who) => maskOf((w) => w[SCENE] === who));
const all = (list, naive) => list.reduce((m, c) => m & mask(c, c.type === naive), FULL);
const names = (m) => byCulprit.filter((b) => m & b).length;
const ALL = [0, 1, 2, 3, 4, 5];

/** 絵の種類がばらけているか。似た手がかりが並ぶと、話すことが減る。 */
function varied(clues) {
  const of = (...types) => clues.filter((c) => types.includes(c.type)), g = of('glimpse'), [a, b] = of('letter'), [p, q] = of('pond', 'back');
  return new Set(g.map((c) => c.pos)).size === 3 && new Set(g.map((c) => Object.keys(c.look)[0])).size === 3 && a.kind !== b.kind && a.who !== b.who && p.pos !== q.pos;
}

/** 条件を満たさなければ null。軽い検査から順にはじく。 */
export function judge(at, clues) {
  const open = all(clues), suspects = names(open);
  if (suspects < 2) return null;
  const worlds = count(open);
  if (worlds < 3 || worlds > 9) return null;
  const trap = ['pond', 'back'].map((t) => count(all(clues, t))); // 逆さに気づかないと、どこかで行き止まりになる
  if (trap[0] || trap[1]) return null;
  const without = clues.map((c) => all(clues.filter((x) => x !== c)));
  if (without.some((m) => m === open)) return null; // 役に立たない手がかりがある
  const marks = ALL.map((r) => mask(markOf(at, r))), after = (rooms, m = open) => names(rooms.reduce((x, r) => x & marks[r], m)) === 1;
  const singles = ALL.filter((r) => after([r])).length, triples = combos(6, 3).filter((r) => after(r)).length;
  if (after([SCENE]) || singles > 3 || triples < 14) return null; // 画廊を調べるだけでは決まらず、3回あればたいてい決まる
  return { worlds, suspects, singles, pairs: combos(6, 2).filter((r) => after(r)).length, triples, vital: without.filter((m) => !after(ALL, m)).length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const want = Number(process.argv[2] ?? 3), end = Date.now() + 45000;
  let tried = 0, found = 0;
  while (found < want && Date.now() < end) {
    tried++;
    const at = shuffle(ALL), clues = ['glimpse', 'glimpse', 'glimpse', 'pond', 'back', 'pair', 'letter', 'letter'].map((t) => make(t, at));
    if (!varied(clues)) continue;
    const j = judge(at, clues);
    if (!j) continue;
    found++;
    console.log(JSON.stringify({ j, at, clues }));
  }
  console.error({ tried, found });
}
