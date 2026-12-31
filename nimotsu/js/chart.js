/**
 * チームの合計が、時間とともに伸びるグラフ。横が時間、縦が個数。
 * 太い線が今回、うしろの薄い線が1つ前の回。文字がゆがまないように、線だけを SVG で伸ばし、文字と荷物は HTML で重ねる。
 */
const LEVELS = [4, 6, 10, 20, 30, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800, 1000];

const HIGH = 350; // 線の先がこれより上なら、届いた荷物を線の下に出す

/** 時刻 t のときの個数。 */
export const valueAt = (curve, t) => curve.findLast(([at]) => at <= t)?.[1] ?? 0;

/** 届くたびに1段上がる線。t まで描く。 */
const steps = (curve, t, x, y) => `M${x(0)} ${y(0)}${curve.filter(([at]) => at <= t).map(([at, v]) => `H${x(at)}V${y(v)}`).join('')}H${x(t)}`;

const scale = ({ now, before, length }) => {
  const most = Math.max(1, ...now.map(([, v]) => v), ...(before ?? []).map(([, v]) => v));
  const top = LEVELS.find((l) => l >= most * 1.08) ?? Math.ceil(most * 1.1);
  return { top, x: (t) => +((Math.min(t, length) / length) * 1000).toFixed(1), y: (v) => +(1000 - (v / top) * 1000).toFixed(1) };
};

/** names は [今回, 前回]。t を渡すと配達中の図で、線の先に head（届いた荷物など）を付ける。 */
export function chart(data, names, t = null, head = '') {
  const { now, before, length } = data, { top, x, y } = scale(data), end = t ?? length;
  const last = now.at(-1)?.[1] ?? 0, was = before?.at(-1)?.[1] ?? 0;
  const key = (kind, name, v) => `<li class="${kind}">${name}<b>${v}個</b></li>`;
  return `<figure class="chart ${t === null ? '' : 'live'}" role="img" aria-label="${names[0]} ${last}個${before ? `、${names[1]} ${was}個` : ''}">${t === null ? `<ul>${before ? key('before', names[1], was) : ''}${key('now', names[0], last)}</ul>` : ''}<div class="plot">
      <i class="level" style="top:0"><small>${top}個</small></i><i class="level" style="top:50%"><small>${top / 2}</small></i>
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">${before ? `<path class="before" d="${steps(before, length, x, y)}"/>` : ''}<path class="now" d="${steps(now, end, x, y)}"/></svg>
      ${t === null ? '' : `<div class="head ${y(last) < HIGH ? 'high' : ''}" style="${place(x(end), y(last))}">${head}</div>`}
      ${t !== null && before ? `<span class="tag" style="top:${Math.min(96, Math.max(4, y(was) / 10))}%">${names[1]}<b>${was}個</b></span>` : ''}
    </div><figcaption>${Array.from({ length: length / 30 + 1 }, (_, i) => `<span style="left:${(i * 3000) / length}%">${i ? `${i * 30}秒` : '0'}</span>`).join('')}</figcaption></figure>`;
}

/** 1人ずつの小さな線。高さは、その人の1回目と2回目のうち多いほうに合わせる（人どうしをくらべる図ではない）。 */
export function spark({ now, before }, length) {
  const top = Math.max(1, now.length, before?.length ?? 0), x = (t) => +((Math.min(t, length) / length) * 1000).toFixed(1), y = (v) => +(1000 - (v / top) * 1000).toFixed(1);
  return `<div class="plot"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">${before ? `<path class="before" d="${steps(before, length, x, y)}"/>` : ''}<path class="now" d="${steps(now, length, x, y)}"/></svg></div>`;
}

const place = (x, y) => `left:${x / 10}%;top:${y / 10}%`;

/** 届くのを待つ間も、線の先を右へ進める。 */
export function advance(el, data, t) {
  const { x, y } = scale(data);
  el.querySelector('path.now').setAttribute('d', steps(data.now, t, x, y));
  el.querySelector('.head').style.cssText = place(x(t), y(valueAt(data.now, t)));
}
