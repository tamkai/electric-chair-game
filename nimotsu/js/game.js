/**
 * 「なまえのない荷物」のルール。通信も画面も知らない。Cloudflare の部屋と、のぞき見版（solo）が同じものを使う。
 *
 * 自分のスマホに出る伝票の形は、いつもほかの人の棚にある。声で伝えて、持っている人に送り出してもらう。
 * 90秒の配達と60秒の作戦会議を5回。形は最後まで同じなので、チームの呼び名が育つほど速くなる。
 */
import { SHAPES } from './shapes.js';

export const MIN_PLAYERS = 2, MAX_PLAYERS = 8, MAX_NAME = 10;
export const ROUNDS = 5;
export const TIME = { ready: 4, first: 9, play: 90, meet: 60, more: 30 }; // 秒
export const LOCK = 2;          // まちがえたあと、棚が使えない秒数
export const SKIP_AFTER = 25;   // これだけ伝わらなければ、後まわしにできる
const TWICE = 1.5;              // 届いた直後の同じ形へのタップは、まちがいにしない

/** 1人の棚に並ぶ数。人が多いほど減らし、全部で12〜24種類に収める。 */
export const shelfSize = (n) => (n <= 2 ? 6 : n === 3 ? 5 : n <= 5 ? 4 : 3);

const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const now = () => Date.now() / 1000;
const score = ({ sent, missed }) => Math.max(0, sent - missed);

export const newRoom = () => ({
  phase: 'LOBBY',  // LOBBY → READY → PLAY → MEET →（READY に戻って5回）→ REPORT
  players: {},     // id -> { no, name }。no は画面に出してよい番号
  round: 0, endsAt: 0,
  pool: [],        // この回までに使っている形の番号
  shelves: {},     // id -> 棚に並ぶ形
  slips: {},       // id -> { shape, at }。その人が声で伝える形。ほかの人にも親機にも送らない
  past: {},        // id -> 直前に伝えた形（続けて同じ形を出さない）
  locks: {},       // id -> 棚が使えるようになる時刻
  sent: 0, missed: 0,
  log: [],         // 届いた記録 { shape, sec, round }
  rounds: [],      // 終わった回 { sent, missed, score, sec }
  last: null, seq: 0, usedAt: 0,
});

/** 届いた操作。部屋を変えたら true。here は、いまつながっている参加者の id。 */
export function handle(room, who, type, data, { host, here }) {
  if (type === 'TICK') return advance(room, here);
  if (host) return lead(room, type, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (room.phase !== 'PLAY') return false;
  if (now() >= room.endsAt) return advance(room, here);
  if (type === 'TAP') return tap(room, who, data.shape, here);
  if (type === 'SKIP') return skip(room, who, here);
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
  room.players[who] = { no, name: words }; // 途中参加の人には、次の回から棚を配る
  return true;
}

/** 親機だけの操作。 */
function lead(room, type, here) {
  switch (type) {
    case 'START': {
      if (!['LOBBY', 'REPORT'].includes(room.phase) || !enough(here)) return false;
      const players = Object.fromEntries(here.map((id) => [id, room.players[id]]));
      Object.assign(room, newRoom(), { players, seq: room.seq });
      return begin(room, here);
    }
    case 'NEXT': return room.phase === 'MEET' && enough(here) && begin(room, here);
    case 'MORE':
      if (room.phase !== 'MEET') return false;
      room.endsAt = Math.max(room.endsAt, now()) + TIME.more;
      return true;
    case 'RESET':
      if (room.phase === 'LOBBY') return false;
      Object.assign(room, newRoom(), { players: room.players, seq: room.seq });
      return true;
  }
  return false;
}

const enough = (here) => here.length >= MIN_PLAYERS && here.length <= MAX_PLAYERS;

/** 時間が来ていたら次へ。どの画面からの TICK でも、サーバーの時計で確かめる。 */
function advance(room, here) {
  if (!['READY', 'PLAY', 'MEET'].includes(room.phase) || now() < room.endsAt) return false;
  if (room.phase === 'READY') {
    Object.assign(room, { phase: 'PLAY', endsAt: now() + TIME.play });
    return repair(room, here), true;
  }
  if (room.phase === 'MEET') return enough(here) && begin(room, here);
  const done = room.log.filter((l) => l.round === room.round);
  room.rounds.push({ sent: room.sent, missed: room.missed, score: score(room), sec: average(done) });
  const over = room.round >= ROUNDS;
  Object.assign(room, { phase: over ? 'REPORT' : 'MEET', endsAt: over ? 0 : now() + TIME.meet, slips: {}, last: null });
  return true;
}

function begin(room, here) {
  deal(room, here);
  room.round++;
  Object.assign(room, { phase: 'READY', endsAt: now() + (room.round === 1 ? TIME.first : TIME.ready), slips: {}, locks: {}, sent: 0, missed: 0, last: null });
  return true;
}

/** 棚は5回とも同じ。「寝ギツネはカイ」と覚えられるようにするため。顔ぶれが変わったときだけ配り直す。 */
function deal(room, here) {
  const before = Object.keys(room.shelves);
  if (before.length === here.length && here.every((id) => before.includes(id))) return;
  const size = shelfSize(here.length), total = size * here.length;
  const seen = (s) => room.log.filter((l) => l.shape === s).length;
  const known = [...room.pool].sort((a, b) => seen(b) - seen(a)); // 覚えた形から残す
  const fresh = mix(SHAPES.map((_, i) => i).filter((i) => !room.pool.includes(i)));
  room.pool = [...known, ...fresh].slice(0, total);
  const cards = mix([...room.pool]);
  room.shelves = Object.fromEntries(here.map((id, i) => [id, cards.slice(i * size, (i + 1) * size)]));
}

/** 伝票のない人と、持ち主がいなくなった伝票の人に、新しい伝票を出す。変えたら true。 */
export function repair(room, here) {
  if (room.phase !== 'PLAY') return false;
  let changed = false;
  for (const id of here.filter((i) => room.shelves[i])) {
    const { shape } = room.slips[id] ?? {};
    if (shape !== undefined && here.some((o) => room.shelves[o]?.includes(shape))) continue;
    if (issue(room, id, here) || shape !== undefined) changed = true;
  }
  return changed;
}

function issue(room, id, here) {
  const taken = Object.entries(room.slips).filter(([o]) => o !== id).map(([, s]) => s.shape);
  const all = here.filter((o) => o !== id).flatMap((o) => room.shelves[o] ?? []).filter((s) => !taken.includes(s));
  const new_ = all.filter((s) => s !== room.past[id]), list = new_.length ? new_ : all;
  if (!list.length) return delete room.slips[id], false;
  const shape = list[Math.floor(Math.random() * list.length)];
  room.slips[id] = { shape, at: now() };
  room.past[id] = shape;
  return true;
}

function tap(room, who, shape, here) {
  if (!room.shelves[who]?.includes(shape) || now() < (room.locks[who] ?? 0)) return false;
  const [from, slip] = Object.entries(room.slips).find(([id, s]) => id !== who && s.shape === shape) ?? [];
  const no = room.players[who].no;
  if (!from) {
    const last = room.log.at(-1) && room.log.findLast((l) => l.shape === shape);
    if (last && now() - last.when < TWICE) return false;
    room.missed++;
    room.locks[who] = now() + LOCK;
    room.last = { seq: ++room.seq, type: 'miss', to: no };
    return true;
  }
  room.sent++;
  room.log.push({ shape, sec: now() - slip.at, round: room.round, when: now() });
  room.last = { seq: ++room.seq, type: 'sent', shape, from: room.players[from].no, to: no };
  delete room.slips[from];
  issue(room, from, here);
  repair(room, here);
  return true;
}

function skip(room, who, here) {
  const slip = room.slips[who];
  return !!slip && now() - slip.at >= SKIP_AFTER - 0.5 && issue(room, who, here);
}

const average = (list) => (list.length ? list.reduce((sum, l) => sum + l.sec, 0) / list.length : null);

/** 形ごとの、届いた回数と、最初と最後にかかった秒数。 */
export const history = (room) => room.pool.map((shape) => {
  const list = room.log.filter((l) => l.shape === shape);
  return { shape, count: list.length, first: list[0]?.sec ?? null, latest: list.at(-1)?.sec ?? null };
});

/** 最後の振り返り。答えは言わず、伸びた事実だけを出す。 */
export function report(room) {
  const s = room.rounds.map((r) => r.score);
  let jump = null;
  for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] > (jump?.gain ?? 0)) jump = { to: i + 1, gain: s[i] - s[i - 1] };
  const shrunk = history(room).filter((h) => h.count >= 2 && h.latest < h.first)
    .sort((a, b) => (b.first - b.latest) - (a.first - a.latest)).slice(0, 3);
  return { times: s[0] > 0 && s.at(-1) > s[0] ? s.at(-1) / s[0] : null, jump, shrunk };
}

function mix(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** その人に見せる状態。伝票の形は本人だけ。親機に出すと、画面を見れば済んでしまう。 */
export function viewFor(room, who, { here }) {
  const { phase, round, players, sent, missed, rounds, last } = room;
  const me = players[who], slip = room.slips[who], t = now();
  return {
    phase, round, sent, missed, score: score(room), rounds, last,
    left: room.endsAt ? Math.max(0, room.endsAt - t) : null,
    players: Object.entries(players).map(([id, p]) => ({ ...p, online: here.includes(id) })).filter((p) => p.online || phase !== 'LOBBY').sort((a, b) => a.no - b.no),
    // 一度も届いていない形は、会議でも伏せておく
    shapes: phase === 'MEET' ? history(room).map((h) => (h.count ? h : { shape: null, count: 0 })) : null,
    report: phase === 'REPORT' ? report(room) : null,
    me: me ? { no: me.no, name: me.name, shelf: room.shelves[who] ?? null, slip: slip ? slip.shape : null, age: slip ? t - slip.at : 0, lock: Math.max(0, (room.locks[who] ?? 0) - t) } : null,
  };
}
