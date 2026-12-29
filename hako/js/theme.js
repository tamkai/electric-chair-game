/** 名前・ことば・ネコの色。決まったら、ここと index.html・play.html の <title> だけを変える。 */
export const TITLE = 'ねこだまし';
export const SAY = { fish: 'ごちそうだよ', bomb: 'ドカンだよ' };
export const CPU_NAME = 'クロ';
/** 使うネコ（絵は cats.js）。向かいに座るのは、今はクロだけ。ほかの猫がいることは、画面のどこにも出さない */
export const CAST = { foe: 'kuro', me: 'chatora' };
/** 相手が決めているあいだに送れる表情。look は [顔, しぐさ] */
export const FACES = {
  calm: { name: 'すまし顔', look: ['calm', ''] },
  smile: { name: 'にやり', look: ['happy', ''] },
  shock: { name: 'びっくり', look: ['shock', ''] },
  away: { name: '目をそらす', look: ['calm', 'away'] },
  ears: { name: 'しょんぼり', look: ['calm', 'ears'] },
};
