/** 座布団に座る人と、空欄のあるお題。 */
import { esc } from '../static/framework/kit/ui.js';
import { BLANK } from './game.js';

const KIMONO = ['#38b6ff', '#ffd21f', '#58c96b', '#ff9ec4', '#ffffff', '#b98cff', '#ff9b3d', '#3fd0bd', '#c9b08a', '#9aa7b8'];
const HAIR = [
  '<path d="M30 30q2-21 20-21t20 21q-20-9-40 0z"/><ellipse cx="50" cy="6" rx="7" ry="5.500"/>',
  '<path d="M28 34q-1-26 22-26t22 26l-5-8-6 4-6-6-6 5-6-5-6 6-5-4z"/>',
  '<path d="M27 46q-5-38 23-38t23 38l-6-2q1-14-6-19-18 1-28 0-1 7-1 19z"/>',
  '<path d="M31 27q3-17 19-17t19 17q-8-6-19-6t-19 6z"/>',
];
const MOODS = {
  idle: '<circle cx="42" cy="34" r="2.600"/><circle cx="58" cy="34" r="2.600"/><path d="M45 42q5 4 10 0" class="line"/>',
  done: '<path d="M38 35q4-5 8 0M54 35q4-5 8 0" class="line"/><path d="M42 40q8 10 16 0z"/>',
  sad: '<circle cx="42" cy="36" r="2.600"/><circle cx="58" cy="36" r="2.600"/><path d="M37 30l7-3M63 30l-7-3M44 45q6-5 12 0" class="line"/>',
};

/** cushions は座布団の枚数、room は何枚ぶんの高さをあけておくか。 */
export function sitter(no, mood = 'idle', cushions = 0, room = cushions) {
  const top = room * 13, seat = top + 82 - cushions * 13;
  const pile = Array.from({ length: cushions }, (_, i) => `<g class="cushion" style="--i:${i}" transform="translate(0 ${top + 70 - i * 13})"><path d="M8 1Q50-4 92 1q5 6 0 12-42 4-84 0-5-6 0-12z"/><path d="M50 4v6M46 7h8" class="line"/></g>`).join('');
  return `<svg class="sitter" viewBox="0 -1 100 ${top + 86}" aria-hidden="true">${pile}<g transform="translate(0 ${seat - 82})">
    <path d="M50 50c22 0 28 12 32 31H18c4-19 10-31 32-31z" fill="${KIMONO[(no - 1) % KIMONO.length]}" class="skin"/><path d="M40 51l10 14 10-14M50 65l-5 16" class="line"/>
    <circle cx="50" cy="32" r="21" fill="#fff3e4" class="skin"/>${HAIR[(no - 1) % HAIR.length]}${MOODS[mood]}</g></svg>`;
}

/** お題。word があれば空欄にはめる。 */
export function board(question, word = '', extra = '') {
  // かぎかっこや句読点だけが、空欄と別の行に離れないようにする
  const [, before, open, close, after] = question.match(new RegExp(`^(.*?)([「『（]*)${BLANK}([」』）、。！？]*)(.*)$`));
  return `${esc(before)}<span class="whole">${esc(open)}<span class="hole ${word ? 'filled' : ''} ${extra}">${word ? `<span class="card">${esc(word)}</span>` : '<span class="empty" role="img" aria-label="空欄"></span>'}</span>${esc(close)}</span>${esc(after)}`;
}
