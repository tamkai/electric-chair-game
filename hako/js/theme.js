/** 名前・ことば・ネコの色。決まったら、ここと index.html・play.html の <title> だけを変える。 */
export const TITLE = '次の箱';
export const SAY = { fish: 'ごちそうだよ', bomb: 'ドカンだよ' };
export const CPU_NAME = 'クロ';
/** 使うネコ（絵は cats.js）。CPU、2人対戦の1人目と2人目 */
export const CAST = { cpu: 'kuro', duel: ['chatora', 'mike'] };
/** 相手が決めているあいだに送れる表情。look は [顔, しぐさ] */
export const FACES = {
  calm: { name: 'すまし顔', look: ['calm', ''] },
  smile: { name: 'にやり', look: ['happy', ''] },
  shock: { name: 'びっくり', look: ['shock', ''] },
  away: { name: '目をそらす', look: ['calm', 'away'] },
  ears: { name: 'しょんぼり', look: ['calm', 'ears'] },
};
