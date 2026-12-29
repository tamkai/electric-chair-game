/** 参加者は色えんぴつ。番号で色と長さが決まる。 */
const COLORS = ['#ff6b57', '#ffd23f', '#4fd08a', '#ff9ecb', '#ffffff', '#ff9a3d', '#9be8f5', '#c9a6ff', '#c6e64a', '#e8b98a'];
const LENGTHS = [0, 26, 10, 34, 18, 4, 30, 14, 38, 22];
const MOODS = {
  idle: '<circle cx="23" cy="62" r="3.6"/><circle cx="41" cy="62" r="3.6"/><path d="M27 72q5 4 10 0" class="line"/>',
  done: '<path d="M18 63q5-7 10 0M36 63q5-7 10 0" class="line"/><path d="M24 70q8 11 16 0z"/>',
  sad: '<circle cx="23" cy="64" r="3.6"/><circle cx="41" cy="64" r="3.6"/><path d="M17 56l9-3M47 56l-9-3M26 76q6-6 12 0" class="line"/>',
};
export const colorOf = (no) => COLORS[(no - 1) % COLORS.length];

export function pencil(no, mood = 'idle') {
  const end = 106 + LENGTHS[(no - 1) % LENGTHS.length];
  return `<svg class="pencil" viewBox="0 0 64 150" aria-hidden="true"><g transform="translate(0 ${148 - end})">
    <path d="M10 42L32 4l22 38v${end - 44}H10z" fill="${colorOf(no)}"/><path d="M10 42L32 4l22 38q-5.500 7-11 0-5.500 7-11 0-5.500 7-11 0-5.500 7-11 0z" fill="#f7dcae"/><path d="M25.600 15L32 4l6.400 11q-6 4-12.800 0z" fill="${colorOf(no)}"/>
    <path d="M43 46h11v${end - 48}H43z" fill="#0f1d46" opacity=".13"/><path d="M10 42L32 4l22 38v${end - 44}H10z" class="line edge"/><g class="mood">${MOODS[mood]}</g></g></svg>`;
}

export const heart = (on) => `<svg class="heart ${on ? '' : 'off'}" viewBox="0 0 40 36" aria-hidden="true"><path d="M20 33C6 23 3 17 3 11a8.500 8.500 0 0 1 17-2 8.500 8.500 0 0 1 17 2c0 6-3 12-17 22z"/></svg>`;
