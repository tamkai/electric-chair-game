/**
 * 「六つの窓」（仮称）のルール。通信も画面も知らない。Cloudflare の部屋と、ひとり用の試遊版（solo）が同じものを使う。
 *
 * 1つの事件の手がかりが、全員のスマホにばらばらに届く。画面は見せず、声で持ち寄って、親機の館に客のコマを置く。
 * 時間制限はない。かわりに、部屋を調べられるのは3回だけ。最後は各自が相談なしで答え、全員正解で解決。
 */
import { CASES } from './cases.js';
import { CAST, ROOMS, SCENE, markOf } from './world.js';

export const MIN_PLAYERS = 2, MAX_PLAYERS = 6, MAX_NAME = 10, SEARCHES = 3;

const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const now = () => Date.now() / 1000;
const inRange = (n, list) => Number.isInteger(n) && n >= 0 && n < list.length;

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → TALK（話し合い）→ ANSWER（各自が答える）→ 全員正解なら TRUTH、ちがえば SPLIT（話し合いに戻るか、真相を見るか）
  players: {},    // id -> { no, name }。no は画面に出してよい番号
  pick: 0,        // どの事件か
  hands: {},      // id -> 持っている手がかり。本人にしか送らない
  board: CAST.map(() => null), // 客 -> { pos, maybe }。みんなで置いたコマ
  searched: [],   // 調べた部屋 { pos, no }。no は、絵が届いた人
  answers: {},    // id -> 客
  tries: 0, startedAt: 0, talked: 0,
  last: null, seq: 0, usedAt: 0,
});

const event = (room, type, data = {}) => { room.last = { type, seq: ++room.seq, ...data }; return true; };
const truth = (room) => CASES[room.pick];
const members = (room) => Object.keys(room.players).filter((id) => room.hands[id]);

/** 届いた操作。部屋を変えたら true。here は、いまつながっている参加者の id。 */
export function handle(room, who, type, data, { host, here }) {
  if (host) return lead(room, type, data ?? {}, here);
  if (type === 'JOIN') return join(room, who, data ?? {}, here);
  if (type === 'ANSWER' && room.phase === 'ANSWER' && room.hands[who] && inRange(data?.who, CAST)) {
    room.answers[who] = data.who;
    if (members(room).every((id) => id in room.answers)) settle(room);
    return true;
  }
  return false;
}

function join(room, who, { name }, here) {
  const words = clean(name, MAX_NAME);
  if (!words) return false;
  if (room.players[who]) { room.players[who].name = words; return true; }
  if (here.length >= MAX_PLAYERS) return false;
  const used = Object.values(room.players).map((p) => p.no);
  let no = 1;
  while (used.includes(no)) no++;
  room.players[who] = { no, name: words }; // 途中参加の人には、次の事件から手がかりを配る
  return true;
}

/** 親機だけの操作。 */
function lead(room, type, data, here) {
  const { phase } = room;
  switch (type) {
    case 'CASE': if (phase !== 'LOBBY' || !inRange(data.n, CASES)) return false; room.pick = data.n; return true;
    case 'START': return phase === 'LOBBY' && here.length >= MIN_PLAYERS && start(room, here);
    case 'PUT': {
      if (phase !== 'TALK' || !inRange(data.who, CAST) || (data.pos !== null && !inRange(data.pos, ROOMS))) return false;
      room.board[data.who] = data.pos === null ? null : { pos: data.pos, maybe: room.board[data.who]?.maybe ?? false };
      return true;
    }
    case 'MAYBE': if (phase !== 'TALK' || !room.board[data.who]) return false; room.board[data.who].maybe = !room.board[data.who].maybe; return true;
    case 'SEARCH': return phase === 'TALK' && search(room, data.pos, here);
    case 'ASK': if (phase !== 'TALK') return false; room.phase = 'ANSWER'; room.answers = {}; room.talked += now() - room.startedAt; return true;
    case 'BACK': if (!['ANSWER', 'SPLIT'].includes(phase)) return false; room.phase = 'TALK'; room.answers = {}; room.startedAt = now(); return true;
    case 'CLOSE': return phase === 'ANSWER' && here.some((id) => id in room.answers) && here.filter((id) => room.hands[id]).every((id) => id in room.answers) && settle(room); // いなくなった人を待たずに決める
    case 'TRUTH': if (phase !== 'SPLIT') return false; room.phase = 'TRUTH'; return true;
    case 'RESET': if (phase !== 'TRUTH') return false; Object.assign(room, { ...newRoom(), players: Object.fromEntries(here.map((id) => [id, room.players[id]])), pick: (room.pick + 1) % CASES.length, seq: room.seq }); return true;
    default: return false;
  }
}

function start(room, here) {
  const order = [...here].sort((a, b) => room.players[a].no - room.players[b].no);
  Object.assign(room, { phase: 'TALK', hands: {}, board: CAST.map(() => null), searched: [], answers: {}, tries: 0, startedAt: now(), talked: 0 });
  for (const id of order) room.hands[id] = [];
  truth(room).clues.forEach((clue, i) => room.hands[order[i % order.length]].push(clue));
  return true;
}

/** 部屋を調べる。見つけた跡の絵は、手がかりのいちばん少ない人（同じならだれか）にだけ届く。 */
function search(room, pos, here) {
  if (!inRange(pos, ROOMS) || room.searched.length >= SEARCHES || room.searched.some((s) => s.pos === pos)) return false;
  const on = here.filter((id) => room.hands[id]);
  if (!on.length) return false;
  const least = Math.min(...on.map((id) => room.hands[id].length)), list = on.filter((id) => room.hands[id].length === least);
  const id = list[Math.floor(Math.random() * list.length)], { no } = room.players[id];
  room.hands[id].push(markOf(truth(room).at, pos));
  room.searched.push({ pos, no });
  return event(room, 'found', { pos, no });
}

function settle(room) {
  const given = members(room).filter((id) => id in room.answers), right = given.filter((id) => room.answers[id] === truth(room).at[SCENE]).length;
  room.tries++;
  room.phase = right === given.length ? 'TRUTH' : 'SPLIT';
  return event(room, right === given.length ? 'solved' : 'split', { right, of: given.length, same: new Set(given.map((id) => room.answers[id])).size === 1 });
}

/**
 * who に見せてよいものだけを返す。手がかりは本人にだけ。正しい配置は TRUTH まで、だれにも送らない。
 * 手がかりの pos（本当の場所）と、絵にない答えも、TRUTH までは外す。ただし館ぜんたいの絵は、描くのに pos が要る。
 */
export function viewFor(room, who, { here }) {
  const { phase, players, searched } = room, me = players[who], open = phase === 'TRUTH';
  const mine = room.hands[who]?.map((c) => { if (['pond', 'back', 'mark'].includes(c.type)) return c; const { pos, ...rest } = c; return rest; });
  return {
    phase, pick: room.pick, cases: CASES.length, board: room.board, searched, left: SEARCHES - searched.length, tries: room.tries, last: room.last,
    players: Object.entries(players).map(([id, p]) => ({ ...p, online: here.includes(id), hand: room.hands[id]?.length ?? 0, answered: id in room.answers })).filter((p) => p.online || phase !== 'LOBBY').sort((a, b) => a.no - b.no),
    truth: open ? { at: truth(room).at, minutes: Math.max(1, Math.round(room.talked / 60)), clues: members(room).flatMap((id) => room.hands[id].map((clue) => ({ no: players[id].no, clue }))), answers: members(room).filter((id) => id in room.answers).map((id) => ({ no: players[id].no, who: room.answers[id] })) } : null,
    me: me ? { no: me.no, name: me.name, hand: mine ?? null, answer: room.answers[who] ?? null } : null,
  };
}
