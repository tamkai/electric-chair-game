/** 遊んでいる間、画面が暗くならないようにする。対応していない端末では何もしない。 */
let lock = null, asking = false;

async function stayOn() {
  if (document.hidden || asking || (lock && !lock.released)) return;
  asking = true;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* 断られたら、次に触ったときにまた頼む */ }
  asking = false;
}

/** 別のアプリから戻ると切れているので、頼み直す。触るまで許さない端末もあるので、触ったときにも頼む。 */
export function keepAwake() {
  document.addEventListener('visibilitychange', stayOn);
  addEventListener('click', stayOn);
  stayOn();
}
