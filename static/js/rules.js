/**
 * ゲームのルール。画面にも通信にも依存しない。
 * ひとり用（local-game.js）と Cloudflare 版のサーバー（cloudflare/room.js）が共用する。
 * Render 版の game/engine.py と同じルールなので、変えるときは両方を直すこと。
 *
 * game は { phase, gs } を持つもの。gs の形は engine.py が送る game_state と同じ。
 */
const CHAIRS = 12, MAX_ROUNDS = 16, WIN_SCORE = 40, MAX_SHOCKS = 3;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const now = () => Date.now() / 1000;

export const openChairs = (gs) => gs.chairs.filter((c) => !c.is_removed).map((c) => c.number);

/** players は [{ player_id, name }, …] の2人。制限時間（秒）を省くと時間制限なし。 */
export function newGame([p1, p2], { defense_time = 0, attack_time = 0 } = {}) {
  const [first, second] = Math.random() < 0.5 ? [p1, p2] : [p2, p1];
  return {
    phase: 'TURN_DECIDE',
    gs: {
      chairs: Array.from({ length: CHAIRS }, (_, i) => ({ number: i + 1, is_removed: false })),
      player1_id: p1.player_id, player2_id: p2.player_id, player1_name: p1.name, player2_name: p2.name,
      player1_score: 0, player2_score: 0, player1_shocks: 0, player2_shocks: 0,
      round_number: 0, attacker_id: first.player_id, defender_id: second.player_id, first_attacker_id: first.player_id,
      trapped_chair: null, selected_chair: null, last_result: null, winner_id: null, win_reason: null, round_history: [],
      defense_time, attack_time, timer_started_at: null, current_timer_duration: 0,
    },
  };
}

/** who の操作を1つ進める。受け付けたら true、できない操作なら何も変えずに false。 */
export function play(game, who, type, data = {}) {
  const { gs, phase } = game;
  if (!gs) return false;
  const attacker = gs.attacker_id === who, defender = gs.defender_id === who;
  const chair = data.chair_number;

  switch (`${phase}:${type}`) {
    case 'TURN_DECIDE:START_ROUND':
      gs.round_number = 1;
      return enter(game, 'DEFENSE_SELECT');
    case 'DEFENSE_SELECT:SELECT_CHAIR':
      if (!defender || !openChairs(gs).includes(chair)) return false;
      gs.trapped_chair = chair;
      return true;
    case 'ATTACK_SELECT:SELECT_CHAIR':
      if (!attacker || !openChairs(gs).includes(chair)) return false;
      gs.selected_chair = chair;
      return true;
    case 'DEFENSE_SELECT:CONFIRM_SELECTION':
      return defender && !!gs.trapped_chair && enter(game, 'ATTACK_SELECT');
    case 'ATTACK_SELECT:CONFIRM_SELECTION':
      return attacker && !!gs.selected_chair && enter(game, 'EXECUTE');
    case 'EXECUTE:CHANGE_SEAT':
      if (!attacker) return false;
      gs.selected_chair = null;
      return enter(game, 'ATTACK_SELECT');
    case 'EXECUTE:EXECUTE_SHOCK':
      return defender && resolve(game);
    case 'RESULT:NEXT_ROUND':
      return next(game);
    case 'DEFENSE_SELECT:TIMEOUT':
      if (!timeUp(gs)) return false;
      gs.trapped_chair = pick(openChairs(gs));
      return enter(game, 'ATTACK_SELECT');
    case 'ATTACK_SELECT:TIMEOUT':
      if (!timeUp(gs)) return false;
      gs.selected_chair = pick(openChairs(gs));
      return resolve(game);
  }
  return false;
}

/** どの画面からも届くので、本当に時間切れかはこちらの時計で確かめる。 */
const timeUp = (gs) => gs.timer_started_at !== null && now() - gs.timer_started_at >= gs.current_timer_duration;

function enter(game, phase) {
  const { gs } = game;
  const limit = { DEFENSE_SELECT: gs.defense_time, ATTACK_SELECT: gs.attack_time }[phase] ?? 0;
  game.phase = phase;
  gs.timer_started_at = limit ? now() : null;
  gs.current_timer_duration = limit;
  return true;
}

function resolve(game) {
  const { gs } = game;
  const p = gs.attacker_id === gs.player1_id ? 'player1' : 'player2';
  const chair = gs.selected_chair;
  const shocked = chair === gs.trapped_chair;
  if (shocked) { gs[`${p}_score`] = 0; gs[`${p}_shocks`]++; } else {
    gs[`${p}_score`] += chair;
    gs.chairs[chair - 1].is_removed = true;
  }
  gs.last_result = shocked ? 'shock' : 'success';
  gs.round_history.push({ round_number: gs.round_number, attacker_id: gs.attacker_id, chair_number: chair, is_shock: shocked, points_gained: shocked ? 0 : chair });
  [gs.winner_id, gs.win_reason] = judge(gs);
  return enter(game, 'RESULT');
}

function judge(gs) {
  const [a, b] = [gs.player1_score, gs.player2_score];
  const open = openChairs(gs);
  const leader = a > b ? gs.player1_id : b > a ? gs.player2_id : gs.first_attacker_id;
  const tie = a === b ? '（同点）' : '';
  if (a >= WIN_SCORE || b >= WIN_SCORE) return [a >= WIN_SCORE ? gs.player1_id : gs.player2_id, '40点到達'];
  if (gs.player1_shocks >= MAX_SHOCKS) return [gs.player2_id, '電流3回'];
  if (gs.player2_shocks >= MAX_SHOCKS) return [gs.player1_id, '電流3回'];
  if (open.length <= 1) return [leader, `椅子残り1脚${tie}`];
  if (gs.round_number >= MAX_ROUNDS) return [leader, `8ラウンド終了${tie}`];
  if (Math.abs(a - b) > open.reduce((sum, n) => sum + n, 0)) return [leader, '逆転不可能'];
  return [null, null];
}

function next(game) {
  const { gs } = game;
  if (gs.winner_id) return enter(game, 'GAME_OVER');
  gs.round_number++;
  [gs.attacker_id, gs.defender_id] = [gs.defender_id, gs.attacker_id];
  Object.assign(gs, { trapped_chair: null, selected_chair: null, last_result: null });
  return enter(game, 'DEFENSE_SELECT');
}

/** 結果が出るまで、仕掛けた場所は本人にしか見せない（親機や観戦者にも見せない）。 */
export function viewFor({ phase, gs }, viewer) {
  if (!gs) return null;
  const hidden = ['DEFENSE_SELECT', 'ATTACK_SELECT', 'EXECUTE'].includes(phase) && viewer !== gs.defender_id;
  return {
    ...structuredClone(gs),
    trapped_chair: hidden ? null : gs.trapped_chair,
    viewer_role: viewer === gs.attacker_id ? 'attacker' : viewer === gs.defender_id ? 'defender' : null,
    viewer_is_player1: viewer === gs.player1_id,
    server_now: now(), // 端末の時計がずれていても残り時間を合わせるための基準
  };
}
