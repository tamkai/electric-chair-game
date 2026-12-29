/** 役職の説明と、ふきだしの文。大きい画面とスマホの両方が使う。 */
import { ROLE_NAME } from './game.js';

/** 夜にすること。選ばなかったときの意味も役職ごとに違うが、ボタンの見た目は全員同じにする。 */
export const NIGHT_TEXT = {
  sheep: '力はない。朝の話し合いでオオカミを見つけよう。いまは、あやしいと思う人を勘で選ぶ。',
  wolf: '正体がばれずに、投票を乗りきれば勝ち。いまは、だれに罪を着せるかを選ぶ。',
  seer: '選んだ人の正体が見える。「人を選ばない」なら、場に伏せた2枚が見える。',
  thief: '選んだ人とカードを入れかえる。相手は気づかない。「人を選ばない」なら、怪盗のまま。',
  traitor: 'オオカミの味方。オオカミが逃げきれば勝ち。占われてもヒツジに見える。いまは、オオカミだと思う人を勘で選ぶ。',
};

/** 夜に分かったこと。name は番号から名前を出す関数。 */
export function nightResult(me, name) {
  const { role, mates, seen } = me;
  if (role === 'wolf') return mates.length ? `仲間のオオカミは${mates.map(name).join('と')}` : '仲間はいない。もう1枚のオオカミは場にある';
  if (!seen) return '';
  if (role === 'seer') return seen.target ? `${name(seen.target)}は${ROLE_NAME[seen.roles[0]]}だった` : `場の2枚は${cards(seen.roles)}だった`;
  if (role === 'thief') return seen.target ? `${name(seen.target)}と入れかえた。あなたはいま${ROLE_NAME[seen.roles[0]]}` : '入れかえなかった。あなたは怪盗のまま';
  return seen.target ? `勘で選んだのは${name(seen.target)}` : 'だれも選ばなかった';
}

export const cards = (roles) => (roles[0] === roles[1] ? `両方とも${ROLE_NAME[roles[0]]}` : roles.map((r) => ROLE_NAME[r]).join('と'));

/** ふきだし。[役職, くわしい話] */
export function claimText({ role, target, roles }, name) {
  const strong = (r) => (r === 'wolf' ? `<b>${ROLE_NAME[r]}</b>` : ROLE_NAME[r]);
  let more = '';
  if (role === 'seer') more = target ? `${name(target)}は${strong(roles[0])}` : `場の2枚は${cards(roles)}`;
  if (role === 'thief') more = target ? `${name(target)}から${strong(roles[0])}を取った` : '入れかえていない';
  return [ROLE_NAME[role], more];
}
