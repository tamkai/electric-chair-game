/** 名前・ことば・ネコの色。決まったら、ここと index.html・play.html の <title> だけを変える。 */
export const TITLE = '次の箱';
export const SAY = { fish: 'ごちそうだよ', bomb: 'ドカンだよ' };
export const CPU_NAME = 'クロ';
/** 毛・影・光・線・ひげ */
export const CATS = {
  kuro: { fur: '#1d1527', dark: '#110b18', light: '#4a3b5e', line: '#4a3b5e', whisker: '#e8dcf3' },
  tora: { fur: '#ff9d3c', dark: '#e07c1c', light: '#ffc98a', line: '#a94f05', whisker: '#fff3e0' },
  shiro: { fur: '#f6eee4', dark: '#d9cabb', light: '#fff', line: '#a08d7c', whisker: '#5a4a40' },
};
/** 相手が決めているあいだに送れる表情。look は [顔, しぐさ] */
export const FACES = {
  calm: { name: 'すまし顔', look: ['calm', ''] },
  smile: { name: 'にやり', look: ['happy', ''] },
  shock: { name: 'びっくり', look: ['shock', ''] },
  away: { name: '目をそらす', look: ['calm', 'away'] },
  ears: { name: 'しょんぼり', look: ['calm', 'ears'] },
};
