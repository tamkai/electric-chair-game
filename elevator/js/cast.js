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

/** 本数と一緒に選ぶセリフ。ウソでもよい。吹き出しがとなりとぶつからないよう6文字まで。 */
export const SAYS = ['ひかえめ！', 'ふつうかな', '欲ばった！', '信じて！', 'みんな減らせ', '変えるかも…'];
export const SILENT = '……'; // セリフを選ばなかった人
