/**
 * 欲ばりエレベーターのルール。画面にも通信にも依存しない。
 * ひとり用（local-game.js）とサーバー（cloudflare/elevator-room.js）が共用する。
 *
 * 全員がこっそり金塊の本数を決める。合計が制限を超えたら、軽くなるまで多い人から順に落ちる。
 * 乗りきった人は本数ぶん得点、落ちた人は本数ぶん減点。最上階は2倍。
 *
 * 場面: CHOOSE（選ぶ）→ REVEAL（親機が演出中）→ RESULT（点が入った）→ 次の階 … → GAME_OVER
 */
import { SAYS } from './cast.js';

export const FLOORS = 5, MAX_PICK = 10, MIN_PLAYERS = 3, MAX_PLAYERS = 8;
const CHOOSE_SECONDS = 60;
const REVEAL_SECONDS = 75; // 親機が途中で閉じても止まらないようにするための上限
const now = () => Date.now() / 1000;
const between = (a, b) => a + Math.random() * (b - a);

export const isCpu = (id) => id.startsWith('CPU-');

/** players は [{ id, name, char }, …]。timed を false にすると時間制限なし。 */
export function newGame(players, { timed = true } = {}) {
  const game = {
    phase: 'CHOOSE',
    gs: {
      players: players.map(({ id, name, char }) => ({ id, name, char, score: 0, falls: 0 })),
      floors: FLOORS, floor: 0, limit: 0, bonus: 1, timed,
      picks: {}, says: {}, result: null, winners: [],
      timer_started_at: null, current_timer_duration: 0,
    },
  };
  nextFloor(game);
  return game;
}

function enter(game, phase, seconds = 0) {
  game.phase = phase;
  game.gs.timer_started_at = seconds && game.gs.timed ? now() : null;
  game.gs.current_timer_duration = game.gs.timed ? seconds : 0;
  return true;
}

function nextFloor(game) {
  const { gs } = game;
  gs.floor++;
  gs.bonus = gs.floor === FLOORS ? 2 : 1;
  gs.limit = Math.round(gs.players.length * between(4, 6)); // 1人あたり4〜6本。階ごとに変わる
  Object.assign(gs, { picks: {}, says: {}, result: null });
  return enter(game, 'CHOOSE', CHOOSE_SECONDS);
}

/** だれが落ちるか。同じ本数の人は一緒に落ちる。 */
export function judge(picks, limit) {
  const order = Object.keys(picks).sort((a, b) => picks[a] - picks[b]); // 少ない順。発表もこの順
  const sum = (ids) => ids.reduce((total, id) => total + picks[id], 0);
  const falls = [];
  let riding = order;
  while (sum(riding) > limit) {
    const top = Math.max(...riding.map((id) => picks[id]));
    falls.push(riding.filter((id) => picks[id] === top));
    riding = riding.filter((id) => picks[id] !== top);
  }
  return { order, falls, riding, total: sum(order) };
}

/** who の操作を1つ進める。受け付けたら true、できない操作なら何も変えずに false。 */
export function play(game, who, type, data = {}) {
  const { gs, phase } = game;
  if (!gs) return false;
  const player = gs.players.find((p) => p.id === who);

  switch (`${phase}:${type}`) {
    case 'CHOOSE:PICK':
      if (!player || !Number.isInteger(data.count) || data.count < 1 || data.count > MAX_PICK) return false;
      gs.picks[who] = data.count;
      return true;
    case 'CHOOSE:UNPICK':
      if (!player || !(who in gs.picks)) return false;
      delete gs.picks[who];
      return true;
    case 'CHOOSE:SAY':
      if (!player || !Number.isInteger(data.say) || !SAYS[data.say]) return false;
      gs.says[who] = data.say;
      return true;
    case 'CHOOSE:TIMEOUT':
      return timeUp(gs) && depart(game);
    case 'REVEAL:SHOWN':
      return settle(game);
    case 'REVEAL:TIMEOUT':
      return timeUp(gs) && settle(game);
    case 'RESULT:NEXT':
      return gs.floor < FLOORS ? nextFloor(game) : enter(game, 'GAME_OVER');
  }
  return false;
}

/** どの画面からも届くので、本当に時間切れかはこちらの時計で確かめる。 */
const timeUp = (gs) => gs.timer_started_at !== null && now() - gs.timer_started_at >= gs.current_timer_duration;

/** 待つべき人（つながっている人）が全員決めたら出発する。 */
export function departIfReady(game, isWaitingFor) {
  if (game.phase !== 'CHOOSE') return false;
  const { players, picks } = game.gs;
  if (!Object.keys(picks).length || players.some((p) => !(p.id in picks) && isWaitingFor(p.id))) return false;
  return depart(game);
}

/** 決めなかった人は1本だけ持って乗る。 */
function depart(game) {
  const { gs } = game;
  for (const p of gs.players) gs.picks[p.id] ??= 1;
  const result = judge(gs.picks, gs.limit);
  const fallen = result.falls.flat();
  gs.result = {
    ...result,
    gains: Object.fromEntries(gs.players.map(({ id }) => [id, gs.picks[id] * gs.bonus * (fallen.includes(id) ? -1 : 1)])),
  };
  return enter(game, 'REVEAL', REVEAL_SECONDS);
}

/** 演出が終わってから点を入れる。先に入れるとスマホでネタバレする。 */
function settle(game) {
  const { gs } = game;
  for (const p of gs.players) {
    p.score += gs.result.gains[p.id];
    if (gs.result.gains[p.id] < 0) p.falls++;
  }
  if (gs.floor === FLOORS) {
    const best = Math.max(...gs.players.map((p) => p.score));
    gs.winners = gs.players.filter((p) => p.score === best).map((p) => p.id);
  }
  return enter(game, 'RESULT');
}

/** CPU。公平な取り分のあたりから、気まぐれに欲を出す。負けているほど大胆になる。 */
export function cpuPick(gs, id) {
  const fair = gs.limit / gs.players.length;
  const me = gs.players.find((p) => p.id === id).score;
  const behind = Math.max(...gs.players.map((p) => p.score)) - me;
  const mood = between(-1.6, 1.6) + between(-1.2, 1.2) + (Math.random() < 0.15 ? 3 : 0) + Math.min(1.2, behind / 15);
  return Math.max(1, Math.min(MAX_PICK, Math.round(fair + mood)));
}
export const cpuSay = () => Math.floor(Math.random() * SAYS.length);

/** 発表が終わるまで、ほかの人の本数は見せない。発表中は、演出をする画面（親機）にだけ渡す。 */
export function viewFor({ phase, gs }, viewer, isScreen = false) {
  if (!gs) return null;
  const { picks, result, timed, ...open } = structuredClone(gs);
  const secret = phase === 'CHOOSE' || (phase === 'REVEAL' && !isScreen);
  return {
    ...open,
    chosen: Object.keys(picks),
    my_pick: picks[viewer] ?? null,
    picks: secret ? null : picks,
    result: secret ? null : result,
    server_now: now(), // 端末の時計がずれていても残り時間を合わせるための基準
  };
}
