/**
 * 「なまえのない荷物」のルール。通信も画面も知らない。Cloudflare の部屋と、のぞき見版（solo）が同じものを使う。
 *
 * 自分のスマホに出る伝票の形は、いつもほかの人の棚にある。声で伝えて、持っている人に送り出してもらう。
 * 送るときは、形と一緒に「だれの荷物か」も選ぶ。声を聞かずに押しても、まず当たらないようにするため。
 * 伝票は全員に配るのが初めの形。チームで話して、依頼者だけに集めることもできる。
 * その前に、仲間の伝票が全部見えていて、各自がひとりでさばく「見える回」を2回おける。間でコツを教え合い、1人ずつの数の変化を見る。
 * 90秒の配達を5回、あいだに作戦会議。話し合いは時間では終わらず、親機の「次へ」で進める（進行役が長さを決められるように）。形は最後まで同じなので、チームの呼び名が育つほど速くなる。
 */
import { SHAPES } from './shapes.js';

export const MIN_PLAYERS = 2, MAX_PLAYERS = 9, MAX_NAME = 10;
export const ROUNDS = 5;        // 見えない回の数
export const OPEN_ROUNDS = 2;   // その前におく、見える回の数。「見える回だけ」で遊ぶときは1回
export const TAKERS = ['all', 'one', 'some']; // 夜の依頼者。全員 / 1人 / 何人か
export const COURSES = ['both', 'blind', 'open']; // 見える回から見えない回へ / 見えない回だけ / 見える回だけ
/** 秒。open は見える回、play は声だけの回の長さ。dark は明かりが落ちて夜の配達に入るときの間。変えると、画面の説明と換算もついてくる。 */
export const TIME = { ready: 4, first: 9, dark: 12, open: 60, play: 90 };
export const LOCK = 2;          // まちがえたあと、棚が使えない秒数
export const SKIP_AFTER = 25;   // これだけ伝わらなければ、後まわしにできる
export const MAX_SLIPS = 4;     // 1人の手元の伝票の上限（いま伝える1枚と、次の予告）
const TWICE = 1.5;              // 届いた直後の同じ形へのタップは、まちがいにしない

/** 1人の棚に並ぶ数。人が多いほど減らし、全部で12〜27種類に収める。 */
export const shelfSize = (n) => (n <= 2 ? 6 : n === 3 ? 5 : n <= 5 ? 4 : 3);

const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const now = () => Date.now() / 1000;
const score = ({ sent, missed }) => Math.max(0, sent - missed);

export const newRoom = () => ({
  phase: 'LOBBY',  // LOBBY → READY → PLAY → MEET →（READY に戻ってくり返す）→ REPORT。声だけの回の前に一度だけ LOOK（荷物の一覧を見て話す）
  players: {},     // id -> { no, name }。no は画面に出してよい番号
  course: 'both', open: false, // open は、いまが見える回か
  orders: 1,       // 見える回で、1人が同時に出す注文の数（1か2）。2にしても、効くのは3〜5人のときだけ
  lines: true,     // コツの交換で、1人ずつのグラフを出すか
  numbers: true,   // 次の夜の回の伝票に、一覧の番号を出すか。棚には出さない（番号だけで済み、覚えたり伝えたりする必要がなくなるため）
  board: [],       // 声だけの回で使う形を、ばらばらに並べたもの。番号は並び順で、最後まで変えない
  moved: false,    // 一覧を見ている間に人数が変わり、並べ直したか
  best: 0,         // 見える回だけで遊ぶときの、この部屋の最高
  metAt: 0,        // 話し合いを始めた時刻
  round: 0, endsAt: 0, // 話し合いの間は 0（時間では進まない）。 見える回は 0 以下（最後の見える回が 0）、見えない回は 1〜5
  pool: [],        // この回までに使っている形の番号
  shown: [],       // 見える回で使った形。見えない回には出さない
  shelves: {},     // id -> 棚に並ぶ形
  takers: 'all', picked: [], // 夜の依頼者の決め方（TAKERS）と、選ばれた人の id。回ごとに変えられる
  plan: { takers: null, numbers: null }, // いまの回の進め方。takers は依頼者の人数で、全員なら null
  slips: {},       // id -> [{ shape, at }]。先頭が、いま声で伝える形。残りは次に来る形の予告。ほかの人にも親機にも送らない
  past: {},        // id -> 直前に伝えた形（続けて同じ形を出さない）
  locks: {},       // id -> 棚が使えるようになる時刻
  sent: 0, missed: 0,
  starts: {},      // 回ごとの、配達を始めた時刻
  slipups: [],     // まちがいの記録 { round, when }。だれのまちがいかは残さない
  log: [],         // 届いた記録 { shape, sec, round, from, to }
  rounds: [],      // 終わった回 { sent, missed, score, sec, takers, numbers, open, pace, gave }。gave は見える回だけで、番号 -> 送った数。takers と numbers は plan の写し。pace は声だけの回と同じ長さなら何個か
  last: null, seq: 0, usedAt: 0,
});

/** 届いた操作。部屋を変えたら true。here は、いまつながっている参加者の id。 */
export function handle(room, who, type, data, { host, here }) {
  if (type === 'TICK') return advance(room, here);
  if (host) return lead(room, type, data, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (room.phase !== 'PLAY') return false;
  if (now() >= room.endsAt) return advance(room, here);
  if (type === 'TAP') return tap(room, who, data, here);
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
function lead(room, type, data, here) {
  switch (type) {
    case 'COURSE':
      if (room.phase !== 'LOBBY' || !COURSES.includes(data.course)) return false;
      room.course = data.course;
      return true;
    case 'ORDERS':
      if (room.phase !== 'LOBBY' || ![1, 2].includes(data.n)) return false;
      room.orders = data.n;
      return true;
    case 'LINES':
      if (room.phase !== 'MEET' || !room.open || typeof data.on !== 'boolean') return false;
      room.lines = data.on;
      return true;
    case 'NUMBERS':
      if (!planning(room) || typeof data.on !== 'boolean') return false;
      room.numbers = data.on;
      return true;
    case 'TAKERS': // 夜の、依頼者の決め方。1人や何人かのときは、だれがなるかをチームが決めて PICK で選ぶ
      if (!planning(room) || !TAKERS.includes(data.mode)) return false;
      if (data.mode === 'one' && room.picked.length > 1) room.picked = [];
      room.takers = data.mode;
      return true;
    case 'PICK': {
      const id = here.find((i) => room.players[i].no === data.no);
      if (!id || !planning(room) || room.takers === 'all') return false;
      if (room.takers === 'one') room.picked = [id];
      else room.picked = room.picked.includes(id) ? room.picked.filter((p) => p !== id) : [...room.picked, id];
      return true;
    }
    case 'START': {
      if (!['LOBBY', 'REPORT'].includes(room.phase) || !enough(here)) return false;
      const players = Object.fromEntries(here.map((id) => [id, room.players[id]]));
      Object.assign(room, newRoom(), { players, ...keep(room) });
      return begin(room, here);
    }
    case 'NEXT': return ['MEET', 'LOOK'].includes(room.phase) && enough(here) && (!planning(room) || chosen(room, here).length > 0) && begin(room, here);
    case 'RESET':
      if (room.phase === 'LOBBY') return false;
      Object.assign(room, newRoom(), { players: room.players, ...keep(room) });
      return true;
  }
  return false;
}

/** 次のゲームにも持ちこすもの。 */
const keep = ({ course, orders, lines, best, seq }) => ({ course, orders, lines, best, seq });

/** 夜の進め方を選べるとき。次が夜の配達になる話し合いの間だけ。 */
const planning = (room) => room.phase === 'LOOK' || (room.phase === 'MEET' && !room.open);
const chosen = (room, here) => here.filter((id) => room.takers === 'all' || room.picked.includes(id));

/** 依頼者（伝票が出て、ほしい形を声で伝える人）。昼と、依頼者が全員いなくなったときは、全員になる。 */
function takers(room, here) {
  const list = room.open ? here : chosen(room, here);
  return list.length ? list : here;
}

/** 進め方が同じ回か。依頼者の人数や番号のあるなしで難しさが変わるので、ちがう回どうしの数はくらべない。 */
export const alike = (a, b) => a.takers === b.takers && a.numbers === b.numbers;

const enough = (here) => here.length >= MIN_PLAYERS && here.length <= MAX_PLAYERS;

/** 時間が来ていたら次へ。どの画面からの TICK でも、サーバーの時計で確かめる。 */
function advance(room, here) {
  if (!['READY', 'PLAY'].includes(room.phase) || now() < room.endsAt) return false;
  if (room.phase === 'READY') {
    Object.assign(room, { phase: 'PLAY', endsAt: now() + (room.open ? TIME.open : TIME.play) });
    room.starts[room.round] = now();
    return repair(room, here), true;
  }
  const done = room.log.filter((l) => l.round === room.round);
  room.rounds.push({ sent: room.sent, missed: room.missed, score: score(room), sec: average(done), ...room.plan, open: room.open, pace: score(room) * (room.open ? TIME.play / TIME.open : 1),
    gave: room.open ? Object.fromEntries(race(room).map((c) => [c.no, c.gave])) : null });
  if (room.open) room.best = Math.max(room.best, score(room));
  const over = room.open ? room.course === 'open' : room.round >= ROUNDS;
  Object.assign(room, { phase: over ? 'REPORT' : 'MEET', endsAt: 0, metAt: now(), slips: {}, last: null });
  return true;
}

/** このあとに残っている、見える回の数。 */
const openLeft = (room) => ({ both: OPEN_ROUNDS, open: 1, blind: 0 })[room.course] - room.rounds.filter((r) => r.open).length;

function begin(room, here) {
  const left = openLeft(room), open = left > 0;
  if (room.open && !open) Object.assign(room, { shown: room.pool, pool: [], shelves: {}, past: {} }); // 見えない回は、だれも見たことのない形で始める
  room.open = open;
  const looking = room.phase === 'LOOK', dealt = deal(room, here);
  if (!open) number(room);
  // 声だけの回に入る前に、荷物の一覧を見て話す。見ている間に顔ぶれが変わったら、並べ直してもう一度見せる
  if (!open && (looking ? dealt : !room.rounds.some((r) => !r.open))) {
    Object.assign(room, { phase: 'LOOK', endsAt: 0, metAt: looking ? room.metAt : now(), moved: looking, slips: {}, last: null });
    return true;
  }
  const count = takers(room, here).length;
  room.plan = open ? { takers: null, numbers: null } : { takers: count < here.length ? count : null, numbers: room.numbers };
  room.round = open ? 1 - left : Math.max(0, room.round) + 1;
  Object.assign(room, { phase: 'READY', endsAt: now() + (room.round === 1 ? TIME.dark : !room.rounds.length ? TIME.first : TIME.ready), slips: {}, locks: {}, sent: 0, missed: 0, last: null });
  return true;
}

/** 声だけの回の形に番号を付ける。形が入れ替わったときは、空いた番号に入れる。 */
function number(room) {
  const fresh = mix(room.pool.filter((s) => !room.board.includes(s)));
  room.board = [...room.board.map((s) => (room.pool.includes(s) ? s : fresh.pop())), ...fresh].filter((s) => s !== undefined);
}

/** 棚は5回とも同じ。「寝ギツネはカイ」と覚えられるようにするため。顔ぶれが変わったときだけ配り直し、true を返す。 */
function deal(room, here) {
  const before = Object.keys(room.shelves);
  if (before.length === here.length && here.every((id) => before.includes(id))) return false;
  const size = shelfSize(here.length), total = size * here.length;
  const seen = (s) => room.log.filter((l) => l.shape === s).length;
  const known = [...room.pool].sort((a, b) => seen(b) - seen(a)); // 覚えた形から残す
  const rest = mix(SHAPES.map((_, i) => i).filter((i) => !room.pool.includes(i)));
  const fresh = rest.filter((i) => !room.shown.includes(i));
  room.pool = [...known, ...fresh, ...rest.filter((i) => room.shown.includes(i))].slice(0, total); // 足りないときだけ、見える回の形も使う
  const cards = mix([...room.pool]);
  room.shelves = Object.fromEntries(here.map((id, i) => [id, cards.slice(i * size, (i + 1) * size)]));
  return true;
}

/** 見える回で、1人が出す注文の枠の数。2人は相手が1人なので増やしても変わらず、6人以上は画面に入らない。 */
const frames = (room, n) => (n >= 3 && n <= 5 ? room.orders : 1);

/** 足りない伝票と、持ち主がいなくなった伝票を出し直す。総数は人数ぶんで、依頼者で分け合う（2枚目からは予告）。変えたら true。 */
export function repair(room, here) {
  if (room.phase !== 'PLAY') return false;
  const playing = here.filter((id) => room.shelves[id]), taking = takers(room, playing);
  const alive = (s) => playing.some((id) => room.shelves[id].includes(s.shape));
  let changed = false;
  taking.forEach((id, i) => {
    const slips = room.slips[id] ??= [];
    const quota = room.open ? frames(room, playing.length) : Math.min(MAX_SLIPS, Math.floor(playing.length / taking.length) + (i < playing.length % taking.length ? 1 : 0));
    for (let k = 0; k < Math.max(quota, slips.length); k++) if (!slips[k] || !alive(slips[k])) changed = issue(room, id, k, playing) || changed;
  });
  return changed;
}

/** id の k 枚目の伝票を新しくする。ほかの伝票と同じ形、自分の棚の形、直前の形は避ける。出せなければ false。 */
function issue(room, id, k, here) {
  const taken = Object.values(room.slips).flat().map((s) => s.shape);
  const all = here.filter((o) => o !== id).flatMap((o) => room.shelves[o] ?? []).filter((s) => !taken.includes(s));
  const other = all.filter((s) => s !== room.past[id]);
  let list = other.length ? other : all;
  const old = room.slips[id][k];
  if (room.open) list = spread(room, id, list, taken.filter((s) => s !== old?.shape), here); // 届いたばかりの注文は、待っている数に入れない
  if (!list.length) return false;
  if (old) room.past[id] = old.shape;
  room.slips[id][k] = { shape: list[Math.floor(Math.random() * list.length)], at: now() };
  return true;
}

/**
 * 見える回の候補をしぼる。手の空いている人の棚を優先しつつ、同じ2人の組が続かないようにする。
 * 送った直後の人はいつも手が空くので、「直前に自分へ送ってくれた人」を先に外す。外さないと、同じ組が最後まで続く。
 */
function spread(room, id, list, taken, here) {
  const me = room.players[id].no, log = room.log.filter((l) => l.round === room.round);
  const owners = here.filter((o) => room.shelves[o]?.some((s) => list.includes(s))).map((o) => {
    const { no } = room.players[o];
    return {
      shelf: room.shelves[o],
      again: log.findLast((l) => l.to === no)?.from === me || log.findLast((l) => l.from === me)?.to === no,
      load: room.shelves[o].filter((s) => taken.includes(s)).length,
      mine: room.shelves[o].filter((s) => taken.includes(s) && room.slips[id].some((x) => x?.shape === s)).length, // 自分の注文が、もう並んでいる
      met: log.filter((l) => l.from === me && l.to === no).length,
    };
  });
  // 枠が2つなら、棚が空く人だけを先に助ける。1つでも残っていれば待たないので、相手を散らすほうを優先できる
  const idle = (o) => frames(room, here.length) > 1 && !o.load;
  const order = (a, b) => idle(b) - idle(a) || a.mine - b.mine || a.again - b.again || a.load - b.load || a.met - b.met;
  const [best] = [...owners].sort(order);
  return list.filter((s) => owners.some((o) => o.shelf.includes(s) && !order(o, best)));
}

/** 先頭の伝票を片づけ、予告の1枚目を前に出し、後ろに1枚足す。 */
function forward(room, id, here) {
  room.past[id] = room.slips[id].shift().shape;
  if (room.slips[id][0]) room.slips[id][0].at = now();
  repair(room, here);
}

function deliver(room, shape, at, from, to, extra = {}) {
  room.sent++;
  room.log.push({ shape, sec: now() - at, round: room.round, when: now(), from, to });
  room.last = { seq: ++room.seq, type: 'sent', shape, from, to, ...extra };
}

/** 棚の shape を、to（番号）の荷物として送る。 */
function tap(room, who, { shape, to }, here) {
  if (!room.shelves[who]?.includes(shape) || now() < (room.locks[who] ?? 0)) return false;
  const from = Object.keys(room.slips).find((id) => id !== who && room.players[id]?.no === to), no = room.players[who].no;
  if (!from) return false;
  if (room.open) { // 見える回は、どちらの枠の注文でも送れる。届いた枠だけを新しくし、もう片方は動かさない
    const slot = room.slips[from].findIndex((s) => s.shape === shape);
    if (slot >= 0) {
      deliver(room, shape, room.slips[from][slot].at, to, no, { slot });
      return issue(room, from, slot, here), true;
    }
  }
  const [slip, ...later] = room.open ? [] : room.slips[from];
  if (slip?.shape === shape) {
    deliver(room, shape, slip.at, to, no);
    forward(room, from, here);
    return true;
  }
  const last = room.log.findLast((l) => l.shape === shape && l.from === to);
  if (last && now() - last.when < TWICE) return false;
  if (later.some((s) => s.shape === shape)) { // 続けて頼まれて、先に押してしまったとき。まちがいにはしない
    room.last = { seq: ++room.seq, type: 'early', to: no };
    return true;
  }
  room.missed++;
  room.slipups.push({ round: room.round, when: now() });
  room.locks[who] = now() + LOCK;
  room.last = { seq: ++room.seq, type: 'miss', to: no };
  return true;
}

/** 伝わらない伝票を後まわしにする。予告があれば列の最後へ、なければ別の形にする。 */
function skip(room, who, here) {
  const slips = room.slips[who];
  if (!slips?.length || now() - slips[0].at < SKIP_AFTER - 0.5) return false;
  if (slips.length === 1) return issue(room, who, 0, here);
  slips.push(slips.shift());
  slips[0].at = now();
  return true;
}

const average = (list) => (list.length ? list.reduce((sum, l) => sum + l.sec, 0) / list.length : null);

/** 形ごとの、届いた回数と、最初と最後にかかった秒数。 */
export const history = (room) => room.pool.map((shape) => {
  const list = room.log.filter((l) => l.shape === shape && l.round > 0);
  return { shape, count: list.length, first: list[0]?.sec ?? null, latest: list.at(-1)?.sec ?? null };
});

/** 1人ずつの、送った数と送ってもらった数。番号順（席の順）。log の from は頼んだ人、to は棚から送った人。 */
const tally = (room, log) => Object.values(room.players).map((p) => p.no).sort((a, b) => a - b)
  .map((no) => ({ no, gave: log.filter((l) => l.to === no).length, got: log.filter((l) => l.from === no).length }));

/** その回の、チームの合計の動き [[始まってからの秒, 個数], …]。no を渡すと、その人が送った数だけの動き（まちがいは個人では出さない）。 */
function curve(room, round, no = null) {
  const at = (list, d) => list.filter((e) => e.round === round && (no === null || e.to === no)).map((e) => [e.when, d]);
  let sum = 0;
  return [...at(room.log, 1), ...(no === null ? at(room.slipups, -1) : [])].sort((a, b) => a[0] - b[0])
    .map(([when, d]) => [Math.max(0, Math.round((when - room.starts[round]) * 10) / 10), Math.max(0, sum += d)]);
}

/** 親機の、時間とともに伸びるグラフ。くらべるのは、昼なら1つ前の回、夜なら同じ進め方で前にやった回。nth はそれが何回目か。 */
function chart(room) {
  const { round, open } = room, nights = room.rounds.filter((r) => !r.open).slice(0, Math.max(0, round - 1));
  const last = open ? (room.course === 'open' || round === 1 - OPEN_ROUNDS ? null : round - 1) : nights.findLastIndex((r) => alike(r, room.plan)) + 1 || null;
  return { length: open ? TIME.open : TIME.play, now: curve(room, round), before: last === null ? null : curve(room, last), nth: last === null ? null : open ? last + OPEN_ROUNDS : last };
}

/** コツの交換で親機に出す、1人ずつの線（席の順）。くらべるのは、その人の1つ前の見える回だけ。 */
const lines = (room) => race(room).map(({ no }) => ({ no, now: curve(room, room.round, no), before: room.round > 1 - OPEN_ROUNDS && room.course !== 'open' ? curve(room, room.round - 1, no) : null }));

/** 見える回の、1人ずつの送った数（席の順）。棚のない途中参加の人は入れない。 */
const race = (room) => tally(room, room.log.filter((l) => l.round === room.round))
  .filter((c) => Object.entries(room.players).some(([id, p]) => p.no === c.no && room.shelves[id])).map(({ no, gave }) => ({ no, gave }));

/** 最後の振り返り。答えは言わず、伸びた事実だけを出す。 */
export function report(room) {
  const s = room.rounds.filter((r) => !r.open).map((r) => r.score), seen = room.rounds.filter((r) => r.open).sort((a, b) => b.score - a.score)[0];
  // 伸びは、同じ進め方の回どうしでだけくらべる
  const groups = [];
  room.rounds.filter((r) => !r.open).forEach((r, i) => {
    const g = groups.find((x) => alike(x, r)), one = { nth: i + 1, score: r.score };
    if (g) g.list.push(one); else groups.push({ takers: r.takers, numbers: r.numbers, list: [one] });
  });
  let jump = null;
  for (const { list } of groups) for (let i = 1; i < list.length; i++) {
    const gain = list[i].score - list[i - 1].score;
    if (gain > (jump?.gain ?? 0)) jump = { from: list[i - 1].nth, to: list[i].nth, gain };
  }
  const main = groups.filter((g) => g.list.length > 1).sort((a, b) => b.list.length - a.list.length)[0], from = main?.list[0], to = main?.list.at(-1);
  const grown = main ? { takers: main.takers, numbers: main.numbers, from, to } : null;
  const shrunk = history(room).filter((h) => h.count >= 2 && h.latest < h.first)
    .sort((a, b) => (b.first - b.latest) - (a.first - a.latest)).slice(0, 3);
  // 声だけの回で届いた分だけを数える。見える回だけで遊んだときは、その回を数える
  const counted = room.log.filter((l) => l.round > 0 || !s.length);
  // だれとだれの間で届いたか。向きは分けない
  const links = {};
  for (const { from, to } of counted) { const key = [from, to].sort((a, b) => a - b).join('-'); links[key] = (links[key] ?? 0) + 1; }
  const lines = Object.entries(links).map(([key, count]) => ({ pair: key.split('-').map(Number), count }));
  // back は、見える回とくらべて何割まで取り戻したか。長さがちがうので、同じ時間あたりでくらべる
  return { links: lines, crew: tally(room, counted), open: seen?.score ?? null, back: seen?.pace > 0 && s.length ? Math.max(...s) / seen.pace : null, times: from?.score > 0 && to.score > from.score ? to.score / from.score : null, grown, mixed: groups.length > 1, total: s.reduce((a, b) => a + b, 0), jump, shrunk };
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
  const me = players[who], t = now();
  return {
    phase, round, course: room.course, open: room.open, best: room.best, sent, missed, score: score(room), rounds, last,
    left: room.endsAt ? Math.max(0, room.endsAt - t) : null,
    players: Object.entries(players).map(([id, p]) => ({ ...p, online: here.includes(id), taker: chosen(room, [id]).length > 0 })).filter((p) => p.online || phase !== 'LOBBY').sort((a, b) => a.no - b.no),
    // 一度も届いていない形は、会議でも伏せておく
    shapes: phase === 'MEET' && !room.open ? history(room).map((h) => (h.count ? h : { shape: null, count: 0 })) : null,
    // 見える回のあいだだけの、1人ずつの数。before は1つ前の見える回の数。声だけの回に入ったら出さない
    race: room.open && ['PLAY', 'MEET'].includes(phase) ? race(room).map((c) => ({ ...c, before: room.course === 'both' ? rounds[round + OPEN_ROUNDS - 2]?.gave[c.no] ?? null : null })) : null,
    chart: !me && ['PLAY', 'MEET'].includes(phase) ? chart(room) : null,
    lines: !me && phase === 'MEET' && room.open && room.lines ? lines(room) : null,
    // 一覧は親機だけに、見て話す間だけ出す。だれの棚の形かは出さない
    board: !me && phase === 'LOOK' ? room.board : null, moved: room.moved, numbers: room.numbers, takers: room.takers, plan: room.plan, unpicked: !chosen(room, here).length,
    talked: ['MEET', 'LOOK'].includes(phase) ? Math.max(0, t - room.metAt) : null,
    openLeft: openLeft(room),
    report: phase === 'REPORT' ? report(room) : null,
    me: me ? { no: me.no, name: me.name, shelf: room.shelves[who] ?? null, taker: chosen(room, [who]).length > 0, slips: room.open ? [] : (room.slips[who] ?? []).map((s) => s.shape), nos: room.plan.numbers ? (room.slips[who] ?? []).map((s) => room.board.indexOf(s.shape) + 1) : null, age: room.slips[who]?.[0] ? t - room.slips[who][0].at : 0,
      targets: here.filter((id) => id !== who && room.slips[id]?.length).map((id) => ({ no: players[id].no, shapes: room.open ? room.slips[id].map((s) => s.shape) : [] })).sort((a, b) => a.no - b.no), lock: Math.max(0, (room.locks[who] ?? 0) - t) } : null,
  };
}
