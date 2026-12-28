/** ホストとスマホで共通の表示部品。 */
import { PLAYER_COLORS } from './stage.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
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

/** 中身が変わったときだけ描き直す。入力中の文字やフォーカスを消さないため。 */
export function render(el, html) {
  if (el._html === html) return false;
  el._html = html;
  el.innerHTML = html;
  return true;
}

/** 残り時間。サーバーの時計を基準にするので、端末の時計がずれていても合う。 */
export class Countdown {
  constructor(el, onEnd) {
    this.el = el;
    this.onEnd = onEnd;
    setInterval(() => this.tick(), 250);
  }

  set(gs) {
    const running = gs?.timer_started_at && gs.current_timer_duration;
    if (!running) { this.end = null; this.id = null; } else if (this.id !== gs.timer_started_at) {
      this.id = gs.timer_started_at;
      this.end = performance.now() + (gs.current_timer_duration - (gs.server_now - gs.timer_started_at)) * 1000;
      this.fired = 0;
    }
    this.tick();
  }

  tick() {
    this.el.hidden = !this.end;
    if (!this.end) return;
    const left = Math.max(0, Math.ceil((this.end - performance.now()) / 1000));
    this.el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    this.el.classList.toggle('is-low', left <= 10);
    // 送信に失敗しても止まらないよう、状態が進むまで数秒おきに知らせる
    if (left === 0 && performance.now() > this.end + 300 && performance.now() - this.fired > 3000) {
      this.fired = performance.now();
      this.onEnd();
    }
  }
}
