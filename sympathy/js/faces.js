/** 参加者の顔と爆弾の絵。番号で色が決まる。 */
const COLORS = ['#5ad1ff', '#8be36b', '#ffa045', '#b79bff', '#ffffff', '#38c6ae', '#ffd1b0', '#8fa8ff', '#d6e85a', '#ff8d7a'];
const MOODS = {
  idle: '<circle cx="35" cy="46" r="5"/><circle cx="65" cy="46" r="5"/><path d="M40 62q10 7 20 0" class="line"/>',
  done: '<path d="M28 47q7-9 14 0M58 47q7-9 14 0" class="line"/><path d="M36 60q14 15 28 0z"/>',
  sad: '<circle cx="35" cy="48" r="5"/><circle cx="65" cy="48" r="5"/><path d="M27 37l13-5M73 37l-13-5M40 69q10-9 20 0" class="line"/>',
};

export const face = (no, mood = 'idle') => `<svg class="face" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 5c27 0 45 17 45 44S78 95 50 95 5 77 5 49 23 5 50 5z" fill="${COLORS[(no - 1) % COLORS.length]}" class="skin"/>${MOODS[mood]}</svg>`;

export const bomb = '<svg class="bomb" viewBox="0 0 100 100" role="img" aria-label="爆弾"><path d="M62 28q4-19 21-15" class="fuse"/><path d="M83 2l3 8 9-1-6 7 5 8-9-3-6 7v-9l-9-3 9-4z" class="spark"/><circle cx="44" cy="60" r="35"/><rect x="51" y="20" width="19" height="15" rx="3" transform="rotate(32 60 27)"/><path d="M24 53q4-14 17-17" class="shine"/></svg>';
