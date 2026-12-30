/** 名前・ことば・ネコの色。決まったら、ここと index.html・play.html の <title> だけを変える。 */
export const TITLE = 'ねこだまし';
export const SAY = { fish: 'ごちそうだよ', bomb: 'ドカンだよ' };
export const CPU_NAME = 'クロ';
/** 出るキャラ（絵は cats.js の CATS）。CPU対戦は foe と me に固定。pick は2人対戦で選べるもので、並び順もこのとおり */
export const CAST = { foe: 'kuro', me: 'chatora', pick: ['kuro', 'chatora', 'mike', 'siamese', 'hachi', 'fold'] };
/** 相手が決めているあいだに送れる表情。look は [顔, しぐさ] */
export const FACES = {
  calm: { name: 'すまし顔', look: ['calm', ''] },
  smile: { name: 'にやり', look: ['happy', ''] },
  shock: { name: 'びっくり', look: ['shock', ''] },
  away: { name: '目をそらす', look: ['calm', 'away'] },
  ears: { name: 'しょんぼり', look: ['calm', 'ears'] },
};
