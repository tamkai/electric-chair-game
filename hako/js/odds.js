/**
 * 読み合いの「損をしない割合」の計算。裏の手なしの1本を、最後から順に解く。
 * 番の人の勝率 v、魚の箱をわざと渡す割合 x、渡された人が開ける割合 y。
 */
import { RULES } from './rules.js';
const memo = new Map();

export function values(n, b, m, r) { // m, r = [ライフ, 魚]。番の人と相手
  const after = (c, o, g) => { const M = [...m], R = [...r], t = o ? R : M; if (c) t[0]--; else t[1] += g; return 1 - win(n - 1, b - c, R, M); };
  return { selfFish: after(0, 0, 1), takeFish: after(0, 1, 1), pushFish: after(0, 0, RULES.bonus), pushBomb: after(1, 0), takeBomb: after(1, 1) };
}

export function solve(n, b, m, r) {
  if (b <= 0 || b >= n) { n = RULES.boxes; b = RULES.bombs; }
  const key = [n, b, ...m, ...r].join();
  if (memo.has(key)) return memo.get(key);
  const p = b / n, u = values(n, b, m, r);
  const take = (x) => p * u.takeBomb + (1 - p) * x * u.takeFish, push = (x) => p * u.pushBomb + (1 - p) * x * u.pushFish;
  const f = (x) => (1 - p) * (1 - x) * u.selfFish + Math.min(take(x), push(x));
  const kink = p * (u.takeBomb - u.pushBomb) / ((1 - p) * (u.pushFish - u.takeFish));
  let x = 0;
  for (const z of [1, kink]) if (z > 0 && z <= 1 && f(z) > f(x) + 1e-9) x = z;
  const y = x === kink ? Math.min(1, Math.max(0, (u.pushFish - u.selfFish) / (u.pushFish - u.takeFish))) : +(take(x) < push(x));
  const out = { v: f(x), x, y };
  memo.set(key, out);
  return out;
}

export function win(n, b, m, r) {
  if (m[0] <= 0 || r[1] >= RULES.fish) return 0;
  if (r[0] <= 0 || m[1] >= RULES.fish) return 1;
  return solve(n, b, m, r).v;
}
