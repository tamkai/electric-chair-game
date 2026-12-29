/** 手元の操作部品。スマホとひとり用の画面が共用する。 */
import { esc } from '../../static/framework/kit/ui.js';
import { CAST, SAYS, SILENT, castOf } from './cast.js';
import { MAX_PICK, UNDERDOG_BONUS } from './rules.js';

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

const sayGrid = (current) => `<div class="says"><p>セリフをつける（ウソでもOK）</p><div>${SAYS.map((text, i) =>
  `<button type="button" data-say="${i}" aria-pressed="${i === current}">${text}</button>`).join('')}</div></div>`;

const limitLine = (gs, me) => `<p class="limit">全員で<strong>${gs.limit}本</strong>まで（${gs.players.length}人${gs.bonus > 1 ? `・すべて${gs.bonus}倍` : ''}）</p>${
  gs.underdogs.includes(me) ? `<p class="chance">逆転チャンス！ 乗りきれば得点${UNDERDOG_BONUS}倍</p>` : ''}`;

/** ほかの人のセリフ一覧。 */
const sayings = (gs, me, photos) => `<ul class="sayings">${gs.players.filter((p) => p.id !== me).map((p) =>
  `<li style="--c:${castOf(p.char).color}">${photos[p.char] ? `<img src="${photos[p.char]}" alt="">` : ''}<span><small>${esc(p.name)}</small>${SAYS[gs.says[p.id]] ?? SILENT}</span></li>`).join('')}</ul>`;

/** 1回目: 本数とセリフを選ぶ。draft は { count, say }。 */
export function chooseView({ gs, draft, me }) {
  if (gs.my_pick === null) {
    return `${limitLine(gs, me)}${picker(draft.count)}${sayGrid(draft.say)}${button('pick', `${draft.count}本でエレベーターに乗る`)}`;
  }
  return say(`${gs.my_pick}本持って乗りました`, `あと${gs.players.length - gs.chosen.length}人そろったら、セリフを見せ合います`, button('unpick', '選び直す', 'sub'));
}

/** 2回目: 全員のセリフを見てから、本数を最終決定する。 */
export function finalView({ gs, draft, me, photos }) {
  if (gs.chosen.includes(me)) {
    return say(`${gs.my_pick}本で決定！`, `あと${gs.players.length - gs.chosen.length}人を待っています`, button('unpick', 'まだ迷う', 'sub'));
  }
  const same = draft.count === gs.my_pick;
  return `${sayings(gs, me, photos)}${limitLine(gs, me)}${picker(draft.count)}${button('pick', same ? `${draft.count}本のまま出発` : `${gs.my_pick}本から${draft.count}本に変えて出発`)}`;
}

/** 得点の理由をひとことで。 */
export function gainNote(gs, me) {
  const { gains, king, falls } = gs.result;
  if (gains[me] < 0) return `${gs.picks[me]}本は欲ばりすぎでした`;
  if (gs.underdogs.includes(me)) return `逆転チャンス成功！ 得点${UNDERDOG_BONUS}倍`;
  if (king === me) return '欲ばり王！ いちばん多く持って乗りきりました';
  return falls.length ? '落ちずに残りました' : '全員セーフ。持ち込んだ分が得点です';
}
