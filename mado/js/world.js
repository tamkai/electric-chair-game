/**
 * 館の6つの部屋と、6人の客。手がかりの絵も、答えの計算も、ここの表だけを見る。
 * 特徴はどれも2〜3人（2部屋）が共有する。だから、手がかり1枚では決まらない。
 */
export const HATS = { tall: '筒のような高い帽子', wide: 'つばの広い帽子', none: '帽子なし' };
export const HEMS = { legs: '足が2本', long: '長いすそ' };
export const ITEMS = { stick: '細長い棒', bag: '四角いかばん', lamp: '丸い明かり' };
export const FRAMES = { arch: '上だけ丸い窓', round: 'まんまるの窓', square: '四角い窓' };
export const THINGS = { clock: '時計', shelf: 'つぼの棚', plant: '大きな葉っぱ' };

export const CAST = [
  { name: '伯爵', hat: 'tall', hem: 'legs', item: 'stick' },
  { name: '手品師', hat: 'tall', hem: 'long', item: 'bag' },
  { name: '庭師', hat: 'wide', hem: 'legs', item: 'lamp' },
  { name: '夫人', hat: 'wide', hem: 'long', item: 'stick' },
  { name: '医者', hat: 'none', hem: 'legs', item: 'bag' },
  { name: '歌い手', hat: 'none', hem: 'long', item: 'lamp' },
];

/** 番号は、正面から見て左上から右へ、次に左下から右へ。 */
export const ROOMS = [
  { name: '書斎', frame: 'arch', thing: 'clock' },
  { name: '画廊', frame: 'square', thing: 'shelf' },
  { name: '寝室', frame: 'round', thing: 'plant' },
  { name: '台所', frame: 'round', thing: 'clock' },
  { name: '居間', frame: 'arch', thing: 'shelf' },
  { name: '温室', frame: 'square', thing: 'plant' },
];
export const SCENE = 1; // 絵が消えた部屋（画廊）

/** 池に映ると上下が、裏庭から見ると左右が逆になる。 */
export const flipped = (pos) => (pos + 3) % 6;
export const mirrored = (pos) => (pos < 3 ? 2 - pos : 8 - pos);

const is = (who, look) => Object.entries(look).every(([k, v]) => CAST[who][k] === v);

/**
 * 手がかりが、ある配置（部屋 -> 人）と合うか。
 * glimpse: どこかの窓。where の特徴の部屋に、look の人がいる
 * pond / back: 館ぜんたい。pos は本当の部屋。naive なら、逆さに気づかず見たままに読む
 * pair: 隣り合う2つの窓。どの2つかはわからない
 * letter: 手紙。kind は beside（同じ階の隣）、above（真上）、floor（階がちがう）
 */
export function fits(at, clue, naive = false) {
  const { type, look } = clue;
  if (type === 'glimpse') return at.some((who, r) => is(who, look) && Object.entries(clue.where).every(([k, v]) => ROOMS[r][k] === v));
  if (type === 'pond') return is(at[naive ? flipped(clue.pos) : clue.pos], look);
  if (type === 'back') return is(at[naive ? mirrored(clue.pos) : clue.pos], look);
  if (type === 'pair') return [0, 1, 3, 4].some((r) => is(at[r], look) && is(at[r + 1], clue.right));
  if (type === 'mark') return CAST[at[clue.pos]].item === clue.item;
  const a = at.indexOf(clue.who), b = at.indexOf(clue.other);
  if (clue.kind === 'beside') return Math.abs(a - b) === 1 && Math.floor(a / 3) === Math.floor(b / 3);
  if (clue.kind === 'above') return b === a - 3; // other が、who の真上
  return Math.floor(a / 3) !== Math.floor(b / 3);
}

const permute = (list) => (list.length ? list.flatMap((x, i) => permute(list.toSpliced(i, 1)).map((rest) => [x, ...rest])) : [[]]);
export const WORLDS = permute([0, 1, 2, 3, 4, 5]);
export const solve = (clues, worlds = WORLDS) => worlds.filter((at) => clues.every((c) => fits(at, c)));
export const suspects = (worlds) => [...new Set(worlds.map((at) => at[SCENE]))];
/** 部屋を調べると見つかる、床の跡。 */
export const markOf = (at, pos) => ({ type: 'mark', pos, item: CAST[at[pos]].item });
