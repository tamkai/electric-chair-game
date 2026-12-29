/** ホストとスマホで共通の表示部品。 */
import { PLAYER_COLORS } from './stage.js';
import { esc } from '../../framework/kit/ui.js';

export { Countdown, esc, render, renderForm } from '../../framework/kit/ui.js';
export const css = (color) => `#${color.getHexString()}`;

export const WIN_SCORE = 40;
export const MAX_SHOCKS = 3;

/** 1人分の得点と感電回数。結果発表まで古い値を出せるよう、値は外から渡す。 */
export function plate({ name, score, shocks, index, role }) {
  const bolts = Array.from({ length: MAX_SHOCKS }, (_, i) => `<i class="${i < shocks ? 'on' : ''}"></i>`).join('');
  return `<div class="plate ${role ? 'is-' + role : ''}" style="--c:${css(PLAYER_COLORS[index])}">
    <span class="plate-name">${esc(name)}</span>
    <span class="plate-score">${score}<small>点</small></span>
    <span class="plate-bolts" role="img" aria-label="感電${shocks}回">${bolts}</span>
    <span class="plate-bar"><b style="width:${Math.min(100, score / WIN_SCORE * 100)}%"></b></span>
  </div>`;
}

export function scoresOf(gs) {
  return [
    { name: gs.player1_name, score: gs.player1_score, shocks: gs.player1_shocks, index: 0, id: gs.player1_id },
    { name: gs.player2_name, score: gs.player2_score, shocks: gs.player2_shocks, index: 1, id: gs.player2_id },
  ];
}
