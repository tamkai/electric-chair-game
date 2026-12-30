/**
 * 1つの部屋の進行。Cloudflare の部屋と、CPU対戦の両方が使う。
 * 起きたことは log に順番に積み、画面はそれを1つずつ演出する。
 * 秘密（箱の中身、裏の手）は log に書かない。本人の分だけ viewFor の me に入れる。
 */
import { RULES, actor, dealTricks, left, newGame, step } from './rules.js';
import { CAST, FACES, SAY } from './theme.js';

const KEEP = 12; // 画面の演出が追いつくまで残しておく数

export const newRoom = () => ({ phase: 'LOBBY', players: {}, cats: {}, order: [], ready: [], wins: [0, 0], seq: 0, log: [], pool: null, picks: [null, null], s: null, looked: false, known: false, say: null, live: {}, first: 0, stats: null });

const clean = () => ({ looked: false, known: false, say: null, live: {} });
const idle = () => ({ phase: 'LOBBY', order: [], ready: [], wins: [0, 0], log: [], pool: null, picks: [null, null], s: null, stats: null, ...clean() });

function snap(room) {
  const { s } = room, { n, b } = left(s);
  return { hp: [...s.hp], fish: [...s.fish], turn: s.turn, phase: s.phase, n, b, used: [...s.used], tricks: s.tricks.map((t, i) => (s.used[i] ? t : null)), nailed: s.nailed, winner: s.winner, wins: [...room.wins] };
}
const push = (room, e) => { room.log = [...room.log, { ...e, i: ++room.seq, snap: snap(room) }].slice(-KEEP); };

function startGame(room, rnd) {
  Object.assign(room, clean(), { phase: 'PLAY', ready: [], s: newGame({ first: room.first, tricks: room.picks }, rnd) });
  push(room, { type: 'start', first: room.first, no: room.wins[0] + room.wins[1] + 1 });
}

/** 全員の準備がそろったら次へ進む */
function advance(room, rnd) {
  room.ready = [];
  if (room.phase === 'GAME_END') Object.assign(room, { phase: 'PICK', pool: dealTricks(rnd), picks: [null, null] });
  else {
    Object.assign(room, { wins: [0, 0], pool: null, picks: [null, null], first: rnd() < 0.5 ? 0 : 1, stats: { won: [0, 0], slow: [0, 0] } });
    startGame(room, rnd);
  }
}

function act(room, p, { act: move, say, ms, tell }, rnd) {
  const { s } = room, passing = move === 'pass' || move === 'nail';
  if (room.phase !== 'PLAY' || actor(s) !== p || (s.phase === 'TURN' && !room.looked)) return false;
  if (passing && !Object.hasOwn(SAY, say)) return false;
  const from = s.turn, passed = s.phase === 'REPLY', nailed = s.nailed;
  let e;
  try { e = step(s, move, rnd); } catch { return false; }
  const took = Number.isFinite(ms) ? Math.min(600000, Math.max(0, Math.round(ms))) : 0;
  room.stats.slow[p] = Math.max(room.stats.slow[p], took);
  if (passing) { room.say = say; push(room, { type: 'pass', who: p, say, nail: move === 'nail', ms: took, tell }); return true; }
  if (e.type === 'trick' && move !== 'toss') { room.known ||= move === 'peek'; push(room, { type: 'trick', who: p, trick: move }); return true; }

  const story = { from, passed, say: room.say, nailed };
  Object.assign(room, clean());
  if (passed && e.type === 'opened' && !e.guard) room.stats.won[e.content === 'fish' ? e.who : 1 - e.who]++;
  if (s.winner !== null) {
    room.wins[s.winner]++; room.first = 1 - s.winner; // とられたほうが次の先手
    room.phase = room.wins[s.winner] >= RULES.wins ? 'RESULT' : 'GAME_END';
  }
  push(room, move === 'toss' ? { type: 'toss', who: p, content: e.content, redeal: e.redeal, ...story } : { type: 'opened', who: e.who, content: e.content, gain: e.gain, guard: !!e.guard, pushed: !!e.pushed, redeal: !!e.redeal, ...story });
  return true;
}

/** 届いた操作。状態が変わったら true。here は、つながっている人の番号 */
export function handle(room, who, type, data, here, rnd = Math.random) {
  const p = room.order.indexOf(who), member = p >= 0;
  switch (type) {
    case 'JOIN': {
      if (typeof data.name !== 'string' || !data.name.trim()) return false;
      if (room.phase !== 'LOBBY') return false;
      const present = Object.keys(room.players).filter((id) => here.includes(id));
      if (!(who in room.players) && present.length >= 2) return false;
      room.players = Object.fromEntries(Object.entries(room.players).filter(([id]) => present.includes(id) || id === who));
      room.players[who] = data.name.trim().slice(0, 10);
      if (CAST.pick.includes(data.cat)) room.cats = { ...room.cats, [who]: data.cat };
      return true;
    }
    case 'READY': {
      const lobby = room.phase === 'LOBBY';
      if (!['LOBBY', 'GAME_END', 'RESULT'].includes(room.phase) || (lobby ? !(who in room.players) : !member) || room.ready.includes(who)) return false;
      const both = lobby ? Object.keys(room.players).filter((id) => here.includes(id)) : room.order;
      room.ready = [...room.ready.filter((id) => both.includes(id)), who];
      if (both.length === 2 && room.ready.length === 2) { if (lobby) room.order = both; advance(room, rnd); }
      return true;
    }
    case 'PICK':
      if (room.phase !== 'PICK' || !member || room.picks[p] || !room.pool.includes(data.trick)) return false;
      room.picks[p] = data.trick;
      if (room.picks.every(Boolean)) startGame(room, rnd);
      return true;
    case 'LOOK':
      if (room.phase !== 'PLAY' || room.s.phase !== 'TURN' || room.s.turn !== p || room.looked) return false;
      room.looked = true; push(room, { type: 'look', who: p });
      return true;
    case 'ACT': return member && act(room, p, data, rnd);
    // 指の動きと表情。読み合いの手がかりなので、相手の画面にそのまま映す
    case 'HOLD':
      if (room.phase !== 'PLAY' || room.s.phase !== 'REPLY' || actor(room.s) !== p || !!room.live.hold === !!data.on) return false;
      room.live = { ...room.live, hold: !!data.on, drops: (room.live.drops ?? 0) + !data.on };
      return true;
    case 'FACE':
      if (room.phase !== 'PLAY' || !member || actor(room.s) === p || !Object.hasOwn(FACES, data.face ?? '')) return false;
      room.live = { ...room.live, face: { ...room.live.face, [p]: data.face } };
      return true;
    case 'QUIT': // 相手がいなくなったときだけ、最初に戻せる
      if (!member || room.order.every((id) => here.includes(id))) return false;
      Object.assign(room, idle(), { players: { [who]: room.players[who] } });
      return true;
    default: return false;
  }
}

/** 出ていった人の後始末 */
export function leave(room, who) {
  if (room.phase !== 'LOBBY' || !(who in room.players)) return false;
  delete room.players[who]; room.ready = [];
  return true;
}

/** その人に見せるもの。ほかの人の番号は、なりすましに使えるので送らない */
export function viewFor(room, who, here) {
  const lobby = room.phase === 'LOBBY', ids = lobby ? Object.keys(room.players) : room.order, p = ids.indexOf(who), { s } = room;
  const out = { phase: room.phase, seq: room.seq, me: null, players: ids.map((id) => ({ name: room.players[id], cat: room.cats?.[id] ?? CAST.foe, online: here.includes(id), ready: room.ready.includes(id) })) };
  if (p < 0) return out;
  out.me = { i: p, trick: room.picks[p], box: null };
  if (lobby) return out;
  if (room.phase === 'PLAY' && actor(s) === p && (s.phase === 'TURN' ? room.looked : room.known)) out.me.box = s.box;
  if (room.phase === 'PLAY' && s.phase === 'TURN' && s.turn === p && s.again) out.me.again = true;
  return { ...out, log: room.log, pool: room.pool, picked: room.picks.map(Boolean), looked: room.looked, say: room.say, live: room.live, stats: room.phase === 'RESULT' ? room.stats : null };
}
