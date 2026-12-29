/** 選べるキャラクター。強さの差はない。形は models.js にある。 */
export const CAST = [
  { id: 'cat', name: 'ネコ', color: '#ff9a3d' },
  { id: 'pig', name: 'ブタ', color: '#ff8fb8' },
  { id: 'penguin', name: 'ペンギン', color: '#4d86f0' },
  { id: 'frog', name: 'カエル', color: '#63c94a' },
  { id: 'robot', name: 'ロボ', color: '#a9c4cf' },
  { id: 'ghost', name: 'オバケ', color: '#f4efe4' },
  { id: 'ninja', name: 'ニンジャ', color: '#9a6be0' },
  { id: 'king', name: '王さま', color: '#f0463a' },
];
export const castOf = (id) => CAST.find((c) => c.id === id) ?? CAST[0];

/** えらんだあとに言いふらせるひとこと。ウソでもよい。 */
export const SAYS = ['ひかえめ', 'ふつう', '欲ばった', '信じて！'];
