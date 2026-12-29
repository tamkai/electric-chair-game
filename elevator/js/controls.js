/** 手元の操作部品。スマホとひとり用の画面が共用する。 */
import { CAST, SAYS } from './cast.js';
import { MAX_PICK } from './rules.js';

export const say = (title, sub = '', extra = '') => `<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}${extra}`;
export const button = (action, label, kind = 'main', disabled = false) =>
  `<button type="button" class="btn btn-${kind}" data-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;

/** キャラクター選び。ほかの人が使っているものは押せない。 */
export const castGrid = (selected, taken, photos) => `<div class="cast" role="group" aria-label="キャラクター">${CAST.map((c) =>
  `<button type="button" data-char="${c.id}" style="--c:${c.color}" aria-pressed="${c.id === selected}" ${taken.includes(c.id) ? 'disabled' : ''}>
    ${photos[c.id] ? `<img src="${photos[c.id]}" alt="">` : ''}<span>${c.name}</span></button>`).join('')}</div>`;

/** 金塊の本数選び。右の金塊ほど多い。 */
export const picker = (count) => `<div class="picker">
    <button type="button" data-action="less" aria-label="1本減らす" ${count <= 1 ? 'disabled' : ''}>−</button>
    <output aria-live="polite"><b>${count}</b>本</output>
    <button type="button" data-action="more" aria-label="1本増やす" ${count >= MAX_PICK ? 'disabled' : ''}>＋</button>
  </div>
  <div class="bars" role="group" aria-label="本数">${Array.from({ length: MAX_PICK }, (_, i) =>
    `<button type="button" data-count="${i + 1}" class="${i < count ? 'on' : ''}" aria-label="${i + 1}本" aria-pressed="${i + 1 === count}"></button>`).join('')}</div>`;

export const sayRow = (current) => `<div class="says"><p>みんなに言う（ウソでもOK）</p><div>${SAYS.map((text, i) =>
  `<button type="button" data-say="${i}" aria-pressed="${i === current}">${text}</button>`).join('')}</div></div>`;

/** 選んでいる途中の画面。決めたあとは、言いふらしながら待つ。 */
export function chooseView({ gs, count, me }) {
  if (gs.my_pick === null) {
    return `<p class="limit">全員で<strong>${gs.limit}本</strong>まで（${gs.players.length}人${gs.bonus > 1 ? '・得点2倍' : ''}）</p>${picker(count)}${button('pick', `${count}本でエレベーターに乗る`)}`;
  }
  const waiting = gs.players.length - gs.chosen.length;
  return say(`${gs.my_pick}本持って乗りました`, `あと${waiting}人を待っています`, sayRow(gs.says[me]) + button('unpick', '本数を変える', 'sub'));
}
