/** ロープに干した靴下のキャラクター。 */
export const COLORS = ['#ffd84d', '#ff9ac1', '#6fb7ff', '#ffffff', '#c3a2ff', '#ffa65c', '#d8ef5a', '#7de3ee', '#e5b98f', '#b9c4cf'];
const PATTERNS = [
  '<path d="M27 66h42v7H27zM27 80h45v7H28z"/>',
  '<circle cx="35" cy="68" r="3.500"/><circle cx="48" cy="76" r="3.500"/><circle cx="61" cy="68" r="3.500"/><circle cx="37" cy="87" r="3.500"/><circle cx="60" cy="86" r="3.500"/>',
  '<path d="M48 63l8 9-8 9-8-9zM48 81l7 8-7 8-7-8z"/>',
  '<path d="M28 74l7-7 7 7 7-7 7 7 7-7 7 7" fill="none" stroke="#12302b" stroke-width="4"/>',
];
const FACES = {
  idle: '<circle cx="40" cy="42" r="3"/><circle cx="56" cy="42" r="3"/><path d="M43 50q5 4 10 0" class="line"/>',
  happy: '<path d="M35 43q4-6 9 0M52 43q4-6 9 0" class="line"/><path d="M40 48q8 11 16 0z"/>',
  sad: '<circle cx="40" cy="44" r="3"/><circle cx="56" cy="44" r="3"/><path d="M34 37l8-3M62 37l-8-3M42 53q6-5 12 0" class="line"/>',
  gasp: '<circle cx="39" cy="41" r="4.500" fill="#fff" class="line"/><circle cx="57" cy="41" r="4.500" fill="#fff" class="line"/><circle cx="39" cy="41" r="1.500"/><circle cx="57" cy="41" r="1.500"/><ellipse cx="48" cy="53" rx="4" ry="5"/>',
};

export const colorOf = (no) => COLORS[(no - 1) % COLORS.length];

export function sock(no, face = 'idle') {
  return `<svg class="sock" viewBox="0 -10 100 124" aria-hidden="true">
    <path d="M26 14h44v50c0 9 6 13 14 16 15 6 14 31-6 31H52C34 111 26 100 26 84z" fill="${colorOf(no)}" class="edge"/>
    <path d="M27 84q1 24 23 26-1-20-23-26zM80 79q-12 14-2 31 24-3 14-22-3-6-12-9z"/>
    ${PATTERNS[(no - 1) % PATTERNS.length]}
    <rect x="22" y="12" width="52" height="15" rx="6" fill="${colorOf(no)}" class="edge"/><path d="M33 16v7M41 16v7M55 16v7M63 16v7" class="line thin"/>
    ${FACES[face]}<path d="M43-8h10l2 25h-5l-2-7-2 7h-5z" fill="#e9b872" class="edge peg"/></svg>`;
}

/** 言葉を書いた洗濯タグ。 */
export const tag = (word, label, extra = '') => `<span class="tag ${extra}"><small>${label}</small><b style="--len:${[...word].length}">${word}</b></span>`;
