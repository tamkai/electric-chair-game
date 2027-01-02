/** チームの記録。親機の端末にだけ残す。最短タイムと、乗りこえた故障。 */
const KEY = 'onboro-log';

export function log() {
  try { const { best, beaten } = JSON.parse(localStorage.getItem(KEY)) ?? {}; return { best: best ?? {}, beaten: beaten ?? [] }; } catch { return { best: {}, beaten: [] }; }
}

/** 海面に出た航海を残す。record: 最短を縮めた、fresh: 初めて乗りこえた故障。 */
export function keep(level, seconds, trouble) {
  const { best, beaten } = log(), before = best[level], record = before !== undefined && seconds < before, fresh = !!trouble && !beaten.includes(trouble);
  best[level] = Math.min(before ?? Infinity, seconds);
  if (fresh) beaten.push(trouble);
  try { localStorage.setItem(KEY, JSON.stringify({ best, beaten })); } catch { /* 保存できない端末では、その場の表示だけ */ }
  return { record, fresh };
}
