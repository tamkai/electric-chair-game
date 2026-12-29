/**
 * 欲ばりエレベーターのルール。画面にも通信にも依存しない。
 * ひとり用（local-game.js）とサーバー（cloudflare/elevator-room.js）が共用する。
 *
 * 全員がこっそり金塊の本数を決める。合計が制限を超えたら、軽くなるまで多い人から順に落ちる。
 * 乗りきった人は本数ぶん得点、落ちた人は本数ぶん減点。最上階は得点も減点も3倍。
 * 逆転のしかけ: 乗りきった中で単独でいちばん多い人（欲ばり王）は得点2倍。最下位の人は得点3倍。重なったら大きいほう。
 *
 * 場面: CHOOSE（本数とセリフを選ぶ）→ FINAL（全員のセリフを見て、本数を最終決定）→ REVEAL（親機が演出中）→ RESULT（点が入った）→ 次の階 … → GAME_OVER
 */
import { SAYS } from './cast.js';

export const FLOORS = 5, MAX_PICK = 10, MIN_PLAYERS = 3, MAX_PLAYERS = 8;
export const TOP_BONUS = 3, KING_BONUS = 2, UNDERDOG_BONUS = 3;
const CHOOSE_SECONDS = 60, FINAL_SECONDS = 40;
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
      picks: {}, firsts: {}, says: {}, confirmed: [], underdogs: [], result: null, winners: [],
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
  gs.bonus = gs.floor === FLOORS ? TOP_BONUS : 1;
  gs.limit = Math.round(gs.players.length * between(4, 6)); // 1人あたり4〜6本。階ごとに変わる
  const scores = gs.players.map((p) => p.score), low = Math.min(...scores);
  const last = gs.players.filter((p) => p.score === low).map((p) => p.id);
  gs.underdogs = last.length <= gs.players.length / 2 ? last : []; // 大勢が並んでいるときは、だれも特別扱いしない
  Object.assign(gs, { picks: {}, firsts: {}, says: {}, confirmed: [], result: null });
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
  const top = Math.max(...riding.map((id) => picks[id]));
  const kings = riding.filter((id) => picks[id] === top);
  return { order, falls, riding, king: kings.length === 1 ? kings[0] : null, total: sum(order) };
}

/** who の操作を1つ進める。受け付けたら true、できない操作なら何も変えずに false。 */
export function play(game, who, type, data = {}) {
  const { gs, phase } = game;
  if (!gs) return false;
  const player = gs.players.find((p) => p.id === who);
  const countOk = Number.isInteger(data.count) && data.count >= 1 && data.count <= MAX_PICK;

  switch (`${phase}:${type}`) {
    case 'CHOOSE:PICK':
      if (!player || !countOk) return false;
      gs.picks[who] = data.count;
      if (SAYS[data.say] && Number.isInteger(data.say)) gs.says[who] = data.say; else delete gs.says[who];
      return true;
    case 'CHOOSE:UNPICK':
      if (!player || !(who in gs.picks)) return false;
      delete gs.picks[who];
      return true;
    case 'CHOOSE:TIMEOUT':
      return timeUp(gs) && gather(game);
    case 'FINAL:PICK':
      if (!player || !countOk) return false;
      gs.picks[who] = data.count;
      if (!gs.confirmed.includes(who)) gs.confirmed.push(who);
      return true;
    case 'FINAL:UNPICK':
      if (!gs.confirmed.includes(who)) return false;
      gs.confirmed = gs.confirmed.filter((id) => id !== who);
      return true;
    case 'FINAL:TIMEOUT':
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

/** 待つべき人（つながっている人）が全員決めたら、次の場面へ進む。 */
export function advanceIfReady(game, isWaitingFor) {
  const { players, picks, confirmed } = game.gs ?? {};
  const allIn = (done) => done.length > 0 && players.every((p) => done.includes(p.id) || !isWaitingFor(p.id));
  if (game.phase === 'CHOOSE') return allIn(Object.keys(picks)) && gather(game);
  if (game.phase === 'FINAL') return allIn(confirmed) && depart(game);
  return false;
}

/** 全員のセリフを見せて、最終決定へ。決めなかった人は1本だけ持って乗る。 */
function gather(game) {
  const { gs } = game;
  for (const p of gs.players) gs.picks[p.id] ??= 1;
  gs.firsts = { ...gs.picks };
  return enter(game, 'FINAL', FINAL_SECONDS);
}

function depart(game) {
  const { gs } = game;
  const result = judge(gs.picks, gs.limit);
  const times = {}, gains = {};
  for (const { id } of gs.players) {
    const rides = result.riding.includes(id);
    const extra = !rides ? 1 : gs.underdogs.includes(id) ? UNDERDOG_BONUS : result.king === id ? KING_BONUS : 1;
    times[id] = extra * gs.bonus;
    gains[id] = gs.picks[id] * times[id] * (rides ? 1 : -1);
  }
  gs.result = { ...result, times, gains };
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

/** CPU。公平な取り分のあたりから、気まぐれに欲を出す。最下位なら大胆になる。 */
export function cpuPick(gs, id) {
  const mood = between(-1.4, 1.4) + between(-1.1, 1.1) + (Math.random() < 0.15 ? 3 : 0) + (gs.underdogs.includes(id) ? 1 : 0);
  return clamp(gs.limit / gs.players.length + mood);
}
const clamp = (n) => Math.max(1, Math.min(MAX_PICK, Math.round(n)));

/** CPUのセリフ。半分くらいは本当のことを言う。 */
export function cpuSay(gs, count) {
  const over = count - gs.limit / gs.players.length;
  if (Math.random() < 0.5) return over > 1 ? 2 : over < -1 ? 0 : 1;
  return Math.floor(Math.random() * SAYS.length);
}

/** CPUの最終決定。まわりが強気なら引き、弱気ならすき間をねらう。 */
export function cpuFinal(gs, id) {
  const said = (i) => Object.entries(gs.says).filter(([who, say]) => who !== id && say === i).length;
  const swing = Math.sign(said(0) - said(2) || between(-1, 1));
  return Math.random() < 0.4 ? clamp(gs.picks[id] + swing * (1 + Math.floor(Math.random() * 3))) : gs.picks[id];
}

/** 発表が終わるまで、ほかの人の本数は見せない。発表中は、演出をする画面（親機）にだけ渡す。 */
export function viewFor({ phase, gs }, viewer, isScreen = false) {
  if (!gs) return null;
  const { picks, firsts, says, confirmed, result, timed, ...open } = structuredClone(gs);
  const choosing = phase === 'CHOOSE', final = phase === 'FINAL';
  const secret = choosing || final || (phase === 'REVEAL' && !isScreen);
  return {
    ...open,
    chosen: final ? confirmed : Object.keys(picks), // もう決めた人
    says: choosing ? {} : says, // セリフは全員そろってから一斉に見せる
    my_say: says[viewer] ?? null,
    my_pick: picks[viewer] ?? null,
    picks: secret ? null : picks,
    firsts: secret ? null : firsts,
    result: secret ? null : result,
    server_now: now(), // 端末の時計がずれていても残り時間を合わせるための基準
  };
}
