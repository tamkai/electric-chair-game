/**
 * 山分け会議のルール。通信も画面も知らない。Cloudflare の部屋と、のぞき見版（solo）が同じものを使う。
 *
 * 全員に「当たり」と「ドボン」のお宝が1つずつある。どれかは本人には見えず、ほかの2人が1つずつ知っている。
 * 順番に交換し、最後に当たりを持っていて、ドボンを持っていなければ勝ち。
 */
export const MIN_PLAYERS = 3, MAX_PLAYERS = 6, MAX_NAME = 10, MAX_HOLD = 2, LAPS = 2;

/** 人数 -> お宝の数と、当たりの種類の数。当たりは2人までかぶるので、種類の数が「勝てる人数の上限」になる。 */
export const SIZES = { 3: { items: 5, hits: 2 }, 4: { items: 6, hits: 2 }, 5: { items: 8, hits: 3 }, 6: { items: 9, hits: 3 } };

/** お宝。どれが当たりでドボンかは、人によって違う。 */
export const TREASURES = [
  ['🏺', '古い壺'], ['👑', '王様の冠'], ['🗡️', '海賊の短剣'], ['🔭', '望遠鏡'], ['🦜', 'しゃべるオウム'], ['🪞', '魔法の鏡'],
  ['🎻', '名のあるバイオリン'], ['💎', '大きな宝石'], ['🧸', '王女のくま'], ['🍷', '百年もののワイン'], ['🗺️', '宝の地図'], ['🎩', '手品師の帽子'],
].map(([icon, name]) => ({ icon, name }));

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');

const EMPTY = {
  seats: [], turn: 0, ready: {}, offer: null, refused: false, last: null,
  items: [],  // { kind, at }。at は持っている人の id
  hit: {}, dud: {}, // id -> お宝の番号。本人には送らない
  hitBy: {}, dudBy: {}, // id -> それを知っている人の id
  winners: [],
};

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → LOOK → TURN（全員が LAPS 回ずつ）→ REVEAL → LOOK …
  players: {},    // id -> { no, name, score }。no は画面に出してよい番号
  nextNo: 1, round: 0,
  ...structuredClone(EMPTY),
  // turn: 何手目か / offer: { to, give, take }。take が null なら渡すだけ / last: 直前のできごと
});

/** 1人が1つずつ、自分以外のだれかを受け持つ組み合わせ。 */
function pairUp(seats, avoid = {}) {
  for (;;) {
    const by = shuffle(seats);
    if (seats.every((id, i) => by[i] !== id && by[i] !== avoid[id])) return Object.fromEntries(seats.map((id, i) => [id, by[i]]));
  }
}

/** 配る。最初はだれも当たりを持っていないので、動かなければ勝てない。 */
export function dealSecrets(seats) {
  const { items: count, hits } = SIZES[seats.length], numbers = Array.from({ length: count }, (_, i) => i);
  for (;;) {
    const at = [...shuffle(seats), ...shuffle(seats).slice(0, count - seats.length)];
    const kinds = shuffle(numbers).slice(0, hits), who = shuffle(seats);
    const hit = Object.fromEntries(who.map((id, i) => [id, kinds[i % hits]]));
    const dud = Object.fromEntries(seats.map((id) => [id, shuffle(numbers.filter((n) => n !== hit[id]))[0]]));
    if (seats.some((id) => at[hit[id]] === id)) continue;
    const hitBy = pairUp(seats);
    return { at, hit, dud, hitBy, dudBy: pairUp(seats, hitBy) };
  }
}

const holds = (room, id) => room.items.flatMap((item, i) => (item.at === id ? [i] : []));
const current = (room) => room.seats[room.turn % room.seats.length];

/** 届いた操作。部屋を変えたら true。here は、いまつながっている人の id。 */
export function handle(room, who, type, data, { host, here }) {
  if (host) return lead(room, type, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (!room.seats.includes(who)) return false;
  const { offer, items } = room;
  switch (`${room.phase}:${type}`) {
    case 'LOOK:READY':
      if (room.ready[who]) return false;
      room.ready[who] = true;
      if (room.seats.every((id) => room.ready[id])) room.phase = 'TURN';
      return true;
    case 'TURN:OFFER': { // 交換なら take を、渡すだけなら to を指定する
      const { give, take = null } = data;
      const to = take === null ? room.seats.find((id) => room.players[id].no === data.to) : items[take]?.at;
      if (who !== current(room) || offer || items[give]?.at !== who || !to || to === who) return false;
      if (take === null && (holds(room, who).length < 2 || holds(room, to).length >= MAX_HOLD)) return false;
      Object.assign(room, { offer: { to, give, take }, refused: false });
      return true;
    }
    case 'TURN:CANCEL':
      if (who !== current(room) || !offer) return false;
      room.offer = null;
      return true;
    case 'TURN:ANSWER':
      if (who !== offer?.to || typeof data.yes !== 'boolean') return false;
      if (!data.yes) { Object.assign(room, { offer: null, refused: true }); return true; }
      items[offer.give].at = who;
      if (offer.take !== null) items[offer.take].at = current(room);
      return advance(room, { ...offer, from: current(room) });
    case 'TURN:PASS': return who === current(room) && !offer && advance(room, { from: who });
  }
  return false;
}

function advance(room, last) {
  Object.assign(room, { turn: room.turn + 1, offer: null, refused: false, last });
  if (room.turn < room.seats.length * LAPS) return true;
  room.winners = room.seats.filter((id) => room.items[room.hit[id]].at === id && room.items[room.dud[id]].at !== id);
  for (const id of room.winners) room.players[id].score++;
  room.phase = 'REVEAL';
  return true;
}

function join(room, who, { name }, here) {
  const words = clean(name, MAX_NAME);
  if (!words) return false;
  if (room.players[who]) { room.players[who].name = words; return true; }
  if (here.length >= MAX_PLAYERS) return false;
  room.players[who] = { no: room.nextNo++, name: words, score: 0 }; // 途中で来た人は、次の回から加わる
  return true;
}

/** 親機だけの操作。 */
function lead(room, type, here) {
  const { phase } = room;
  switch (type) {
    case 'START': return ['LOBBY', 'REVEAL'].includes(phase) && deal(room, here);
    case 'BEGIN':
      if (phase !== 'LOOK') return false;
      room.phase = 'TURN';
      return true;
    case 'SKIP': // 番の人か、返事をする人が抜けたとき
      if (phase !== 'TURN') return false;
      if (room.offer && !here.includes(room.offer.to)) { room.offer = null; return true; }
      return !here.includes(current(room)) && advance(room, { from: current(room) });
    case 'RESET':
      if (phase === 'LOBBY') return false;
      for (const p of Object.values(room.players)) p.score = 0;
      Object.assign(room, structuredClone(EMPTY), { phase: 'LOBBY', round: 0 });
      return true;
  }
  return false;
}

function deal(room, here) {
  const all = here.filter((id) => room.players[id]).sort((a, b) => room.players[a].no - room.players[b].no).slice(0, MAX_PLAYERS);
  if (all.length < MIN_PLAYERS) return false;
  const first = room.round % all.length, seats = [...all.slice(first), ...all.slice(0, first)]; // 最初の番は、回ごとに1人ずつずらす
  const old = room.items.map((item) => item.kind); // 前の回に出たものは、なるべく使わない
  const kinds = shuffle(TREASURES.map((_, i) => i)).sort((a, b) => old.includes(a) - old.includes(b));
  const { at, ...secrets } = dealSecrets(seats);
  Object.assign(room, structuredClone(EMPTY), { phase: 'LOOK', round: room.round + 1, seats, ...secrets, items: at.map((id, i) => ({ kind: kinds[i], at: id })) });
  return true;
}

/** その人に見せる状態。自分の当たりとドボンは、公開まで本人にも親機にも送らない。 */
export function viewFor(room, who, { here }) {
  const { phase, players, seats, offer, last } = room;
  const no = (id) => players[id]?.no ?? null;
  const me = players[who], over = phase === 'REVEAL', seated = seats.includes(who);
  const order = Object.keys(players).filter((id) => here.includes(id) || seats.includes(id)).sort((a, b) => players[a].no - players[b].no);
  const known = (by, what) => { const id = seats.find((s) => room[by][s] === who); return { no: no(id), item: room[what][id] }; };
  return {
    phase, round: room.round, turn: room.turn,
    lap: seats.length ? Math.min(LAPS, Math.floor(room.turn / seats.length) + 1) : 0,
    now: phase === 'TURN' ? no(current(room)) : null,
    limit: seats.length ? SIZES[seats.length].hits : null,
    offer: offer && { ...offer, to: no(offer.to) }, refused: room.refused,
    last: last && { ...last, from: no(last.from), to: no(last.to) },
    items: room.items.map(({ kind, at }) => ({ ...TREASURES[kind], at: no(at) })),
    players: order.map((id) => ({
      no: no(id), name: players[id].name, score: players[id].score, online: here.includes(id), seated: seats.includes(id), done: phase === 'LOOK' && !!room.ready[id],
      truth: over && seats.includes(id) ? { hit: room.hit[id], dud: room.dud[id], hitBy: no(room.hitBy[id]), dudBy: no(room.dudBy[id]), win: room.winners.includes(id) } : null,
    })),
    me: me ? { no: me.no, knows: seated && phase !== 'LOBBY' ? { hit: known('hitBy', 'hit'), dud: known('dudBy', 'dud') } : null } : null,
  };
}
