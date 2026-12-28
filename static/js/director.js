/**
 * サーバーから届くゲームの状態を、舞台への演出の命令に変える。
 * ホスト・スマホ・ひとり用のどの画面も同じものを使う。
 */
import { PLAYER_COLORS } from './stage.js';

export const colorOf = (gs, id) => PLAYER_COLORS[id === gs.player2_id ? 1 : 0];

export class Director {
  /**
   * @param {import('./stage.js').Stage|null} stage
   * @param {(step: 'outcome'|'done') => void} onReveal 結果が見えた瞬間と、見せ終えたとき
   */
  constructor(stage, onReveal) {
    this.stage = stage;
    this.onReveal = onReveal;
    this.key = null;
    this.chosen = null;
  }

  /** state: 全体の状態。showTrap: この画面の人が仕掛けた本人なら true。 */
  update(state, { showTrap = false } = {}) {
    const { stage } = this;
    const gs = state.game_state;
    const key = `${state.phase}:${gs?.round_number ?? ''}`;
    const entered = key !== this.key;
    const first = this.key === null;
    this.key = key;

    if (!stage) {
      if (entered && state.phase === 'RESULT') { this.onReveal('outcome'); this.onReveal('done'); }
      return;
    }
    if (!gs || state.phase === 'LOBBY') {
      if (!entered) return;
      stage.interrupt();
      stage.setRemoved([]);
      stage.setMarks({});
      stage.setSitter(null);
      stage.setDim(1);
      stage.setShot('lobby');
      if (first) stage.snapCamera();
      return;
    }

    const gone = gs.chairs.filter((c) => c.is_removed).map((c) => c.number);
    const color = colorOf(gs, gs.attacker_id);
    const marks = {};
    if (showTrap && gs.trapped_chair) marks[gs.trapped_chair] = 'trap';

    switch (state.phase) {
      case 'TURN_DECIDE':
        if (!entered) return;
        stage.interrupt();
        stage.setRemoved(gone);
        stage.setMarks({});
        stage.setSitter(null);
        stage.setDim(0.6);
        stage.setShot('overview');
        break;

      case 'DEFENSE_SELECT':
        if (entered) {
          stage.interrupt();
          stage.setRemoved(gone);
          stage.setSitter(color);
          stage.goHome();
          stage.setDim(0.8);
          stage.setShot('overview');
          this.chosen = null;
        }
        stage.setMarks(marks);
        break;

      case 'ATTACK_SELECT':
        if (entered) {
          stage.interrupt();
          stage.setRemoved(gone);
          stage.setSitter(color);
          if (!this.chosen) stage.goHome();
          stage.setDim(1);
          stage.setShot('overview');
          this.chosen = null;
        }
        if (gs.selected_chair) {
          marks[gs.selected_chair] ??= 'sit';
          if (gs.selected_chair !== this.chosen) stage.walkTo(gs.selected_chair);
        }
        this.chosen = gs.selected_chair;
        stage.setMarks(marks, color);
        break;

      case 'EXECUTE':
        if (!entered) return;
        stage.setRemoved(gone);
        stage.setSitter(color);
        stage.setMarks({ [gs.selected_chair]: 'sit' }, color);
        stage.setDim(0.6);
        stage.setShot('close', gs.selected_chair);
        this.chosen = gs.selected_chair;
        if (first) { stage.sitNow(gs.selected_chair); stage.snapCamera(); } else stage.sitDown(gs.selected_chair);
        break;

      case 'RESULT': {
        if (!entered) return;
        const shocked = gs.last_result === 'shock';
        stage.setSitter(color);
        stage.setRemoved(gone.filter((n) => first || n !== gs.selected_chair));
        this.chosen = null;
        if (first) { // 途中で開き直した画面には、結果だけを見せる
          stage.setShot('overview');
          stage.goHome();
          this.onReveal('outcome');
          this.onReveal('done');
          return;
        }
        stage.setMarks({ [gs.selected_chair]: 'sit' }, color);
        stage.reveal({ chair: gs.selected_chair, trap: gs.trapped_chair, shocked, color, onOutcome: () => this.onReveal('outcome') })
          .then((finished) => finished && this.onReveal('done'));
        break;
      }

      case 'GAME_OVER':
        if (!entered) return;
        stage.setRemoved(gone);
        stage.setMarks({});
        stage.celebrate(colorOf(gs, gs.winner_id));
        break;
    }
    if (first) stage.snapCamera();
  }
}
