/**
 * 名前のない形の候補を作る。タングラムの7枚を、重ねずに辺どうしでつないだ影絵。
 * node nimotsu/tools/shapes.mjs [種] [個数] で、候補を JSON の行で出す。気に入ったものを js/shapes.js に移す。
 */
const R = Math.SQRT1_2, D = Math.SQRT2, EPS = 1e-6;
const PIECES = [
  [[0, 0], [2, 0], [0, 2]], [[0, 0], [2, 0], [0, 2]],   // 大きい三角
  [[0, 0], [D, 0], [0, D]],                             // 中くらいの三角
  [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [0, 1]],   // 小さい三角
  [[0, 0], [1, 0], [1, 1], [0, 1]],                     // 四角
  [[0, 0], [D, 0], [D + R, R], [R, R]],                 // 平行四辺形
];

export function random(seed) { // mulberry32
  return () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const turn = (p, k, flip) => p.map(([x, y]) => { const a = k * Math.PI / 4, u = flip ? -x : x; return [u * Math.cos(a) - y * Math.sin(a), u * Math.sin(a) + y * Math.cos(a)]; });
const edges = (p) => p.map((a, i) => [a, p[(i + 1) % p.length]]);

/** 重なっているか（どちらも凸なので、分ける軸を探す）。 */
function overlap(p, q) {
  for (const [a, b] of [...edges(p), ...edges(q)]) {
    const n = [b[1] - a[1], a[0] - b[0]], on = (s) => s.map(([x, y]) => x * n[0] + y * n[1]);
    const P = on(p), Q = on(q);
    if (Math.max(...P) <= Math.min(...Q) + EPS || Math.max(...Q) <= Math.min(...P) + EPS) return false;
  }
  return true;
}

/** 接している辺の長さ。 */
function contact(p, q) {
  let total = 0;
  for (const [a, b] of edges(p)) for (const [c, d] of edges(q)) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const off = (s) => Math.abs((s[0] - a[0]) * u[1] - (s[1] - a[1]) * u[0]);
    if (off(c) > 1e-4 || off(d) > 1e-4) continue;
    const at = (s) => (s[0] - a[0]) * u[0] + (s[1] - a[1]) * u[1];
    total += Math.max(0, Math.min(l, Math.max(at(c), at(d))) - Math.max(0, Math.min(at(c), at(d))));
  }
  return total;
}

export function makeShape(rnd) {
  const order = PIECES.map((p) => [rnd(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
  const placed = [turn(order[0], Math.floor(rnd() * 8), rnd() < 0.5)];
  for (const piece of order.slice(1)) {
    let done = false;
    for (let i = 0; i < 400 && !done; i++) {
      const t = turn(piece, Math.floor(rnd() * 8), rnd() < 0.5);
      const anchor = placed[Math.floor(rnd() * placed.length)], to = anchor[Math.floor(rnd() * anchor.length)], from = t[Math.floor(rnd() * t.length)];
      const moved = t.map(([x, y]) => [x + to[0] - from[0], y + to[1] - from[1]]);
      if (placed.some((p) => overlap(p, moved))) continue;
      const touch = placed.reduce((s, p) => s + contact(p, moved), 0);
      if (touch < 0.6 || touch > 2.6) continue; // くっつきすぎると、ただの塊になる
      placed.push(moved);
      done = true;
    }
    if (!done) return null;
  }
  const xs = placed.flat().map((v) => v[0]), ys = placed.flat().map((v) => v[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  if (Math.max(w, h) / Math.min(w, h) > 1.7 || Math.max(w, h) > 5.6) return null;
  const k = 92 / Math.max(w, h), dx = (100 - w * k) / 2, dy = (100 - h * k) / 2;
  return placed.map((p) => `M${p.map(([x, y]) => `${+((x - x0) * k + dx).toFixed(1)} ${+((y - y0) * k + dy).toFixed(1)}`).join('L')}Z`).join('');
}

if (process.argv[1]?.endsWith('shapes.mjs')) {
  const rnd = random(Number(process.argv[2] ?? 1)), count = Number(process.argv[3] ?? 60);
  for (let n = 0; n < count;) { const d = makeShape(rnd); if (d) { console.log(JSON.stringify(d)); n++; } }
}
