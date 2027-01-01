/**
 * 山分け会議のルール。通信も画面も知らない。Cloudflare の部屋と、のぞき見版（solo）が同じものを使う。
 *
 * 怪盗団の山分け。コインの入札で全員が2つずつ取り、交換し、1つ捨てるか決めて、一斉に公開する。
 * 自分の当たりは見えるが、自分のドボンは見えない。知っているのは、ほかのだれか1人だけ。
 * 自分で落札した品には「犯人：自分」の札が付き、一度も交換しないと没収される。
 */
export const MIN_PLAYERS = 3, MAX_PLAYERS = 6, MAX_NAME = 10, HOLD = 2, COINS = 10, LAPS = 2;
export const POINTS = { hit: 3, plain: 1, dud: -3, lost: 0 }; // lost: 札が付いたまま没収、または捨てた

/** 人数 -> 当たりの種類の数。当たりは2人までかぶる。 */
export const HITS = { 3: 2, 4: 2, 5: 3, 6: 3 };

/** お宝。1回に使うのは人数の2倍。どれが当たりでドボンかは、人によって違う。 */
export const TREASURES = [
  ['🏺', '古い壺'], ['👑', '王様の冠'], ['🗡️', '海賊の短剣'], ['🔭', '望遠鏡'], ['🦜', 'しゃべるオウム'], ['🪞', '魔法の鏡'],
  ['🎻', '名のあるバイオリン'], ['💎', '大きな宝石'], ['🧸', '王女のくま'], ['🍷', '百年もののワイン'], ['🗺️', '宝の地図'], ['🎩', '手品師の帽子'],
  ['🖼️', '消えた名画'], ['⏳', '銀の砂時計'], ['🔔', '教会の鐘'], ['🐉', '龍の置物'], ['📯', '黄金のラッパ'], ['🪭', '舞姫の扇'],
].map(([icon, name]) => ({ icon, name }));

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');

const EMPTY = {
  seats: [], turn: 0, done: {}, offer: null, refused: false, last: null,
  items: [],  // { kind, at, tagged, tied, dropped }。at は持っている人の id、tagged は「犯人」の札が付いているか（名前は持ち主）、tied は同額で流れたか
  hit: {}, dud: {}, dudBy: {}, // id -> 当たりの番号 / ドボンの番号 / ドボンを知っている人の id
  bids: {},   // id -> お宝ごとのコインの枚数
  drops: {},  // id -> 捨てるお宝の番号か null
  flames: null, // 最後に数えたときの、自分のドボンを持っている人の数
  gains: {},
};

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → BID → AUCTION → TURN（全員が LAPS 回ずつ）→ DAWN → REVEAL → BID …
  players: {},    // id -> { no, name, score }。no は画面に出してよい番号
  nextNo: 1, round: 0,
  ...structuredClone(EMPTY),
  // turn: 何手目か / done: 入札や捨てる品を決めた人 / offer: { to, give, take } / last: 直前のできごと
});

/** 当たりとドボンを決める。ドボンを知る人は、必ず自分以外で、1人が1人分ずつ受け持つ。 */
export function dealSecrets(seats) {
  const numbers = Array.from({ length: seats.length * HOLD }, (_, i) => i);
  const kinds = shuffle(numbers).slice(0, HITS[seats.length]);
  const hit = Object.fromEntries(shuffle(seats).map((id, i) => [id, kinds[i % kinds.length]]));
  const dud = Object.fromEntries(seats.map((id) => [id, shuffle(numbers.filter((n) => n !== hit[id]))[0]]));
  let by;
  do by = shuffle(seats); while (seats.some((id, i) => by[i] === id));
  return { hit, dud, dudBy: Object.fromEntries(seats.map((id, i) => [id, by[i]])) };
}

/**
 * 入札の結果。コインの多いお宝から順に決める。もう2つ持っている人は降りる。同額なら、だれの物にもならない。
 * 残ったお宝は、足りない人に配る。同額だった本人には、なるべく回さない。
 */
export function settleBids(seats, bids, count) {
  const at = Array(count).fill(null), tied = Array(count).fill(null), held = Object.fromEntries(seats.map((id) => [id, 0]));
  const coins = (id, i) => bids[id]?.[i] ?? 0, top = (i) => Math.max(...seats.map((id) => coins(id, i)));
  for (const i of at.map((_, n) => n).sort((a, b) => top(b) - top(a))) {
    const rivals = seats.filter((id) => coins(id, i) && held[id] < HOLD), most = Math.max(0, ...rivals.map((id) => coins(id, i)));
    const best = rivals.filter((id) => coins(id, i) === most);
    if (best.length > 1) tied[i] = best;
    if (best.length !== 1) continue;
    at[i] = best[0];
    held[best[0]]++;
  }
  const tagged = at.map((id) => id !== null), rest = at.flatMap((id, i) => (id === null ? [i] : []));
  const empty = seats.flatMap((id) => Array(HOLD - held[id]).fill(id)), bad = (ids) => ids.filter((id, n) => tied[rest[n]]?.includes(id)).length;
  let given = shuffle(empty);
  for (let n = 0; n < 60 && bad(given); n++) { const other = shuffle(empty); if (bad(other) < bad(given)) given = other; }
  rest.forEach((i, n) => { at[i] = given[n]; });
  return at.map((id, i) => ({ at: id, tagged: tagged[i], tied: !!tied[i] }));
}

const current = (room) => room.seats[room.turn % room.seats.length];
const light = (room) => { room.flames = room.seats.filter((id) => room.items[room.dud[id]].at === id).length; };

/** 届いた操作。部屋を変えたら true。here は、いまつながっている人の id。 */
export function handle(room, who, type, data, { host, here }) {
  if (host) return lead(room, type, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (!room.seats.includes(who)) return false;
  const { offer, items } = room, all = () => room.seats.every((id) => room.done[id]);
  switch (`${room.phase}:${type}`) {
    case 'BID:BID': {
      const { coins } = data;
      if (room.done[who] || !Array.isArray(coins) || coins.length !== items.length || coins.some((n) => !Number.isInteger(n) || n < 0) || coins.reduce((a, b) => a + b) > COINS) return false;
      room.bids[who] = coins;
      room.done[who] = true;
      return !all() || auction(room);
    }
    case 'TURN:OFFER': {
      const { give, take } = data, to = items[take]?.at;
      if (who !== current(room) || offer || items[give]?.at !== who || !to || to === who) return false;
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
      const peeled = items[offer.give].tagged || items[offer.take].tagged;
      Object.assign(items[offer.give], { at: who, tagged: false });
      Object.assign(items[offer.take], { at: current(room), tagged: false });
      return advance(room, { ...offer, from: current(room), peeled });
    case 'TURN:PASS': return who === current(room) && !offer && advance(room, { from: who });
    case 'DAWN:DROP': {
      const { item = null } = data;
      if (room.done[who] || (item !== null && items[item]?.at !== who)) return false;
      room.drops[who] = item;
      room.done[who] = true;
      return !all() || reveal(room);
    }
  }
  return false;
}

function auction(room) {
  settleBids(room.seats, room.bids, room.items.length).forEach((won, i) => Object.assign(room.items[i], won));
  Object.assign(room, { phase: 'AUCTION', done: {} });
  light(room);
  return true;
}

/** ろうそくは、1周終わるごとに数え直すが、最後の1周のあとは見せない。見せすぎると、手元の品が安全かどうか、ほとんど当てられてしまう。 */
function advance(room, last) {
  Object.assign(room, { turn: room.turn + 1, offer: null, refused: false, last });
  if (room.turn >= room.seats.length * LAPS) Object.assign(room, { phase: 'DAWN', done: {} });
  else if (room.turn % room.seats.length === 0) light(room);
  return true;
}

/** 持ち主にとって、そのお宝は何か。 */
const fateOf = (room, item, i) => (item.tagged || room.drops[item.at] === i ? 'lost' : room.hit[item.at] === i ? 'hit' : room.dud[item.at] === i ? 'dud' : 'plain');

function reveal(room) {
  room.gains = Object.fromEntries(room.seats.map((id) => [id, room.items.reduce((sum, item, i) => sum + (item.at === id ? POINTS[fateOf(room, item, i)] : 0), 0)]));
  for (const id of room.seats) room.players[id].score += room.gains[id];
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
  const { phase } = room, some = Object.keys(room.done).length > 0;
  switch (type) {
    case 'START': return ['LOBBY', 'REVEAL'].includes(phase) && deal(room, here);
    case 'CLOSE': // 切れている人を待たずに進める。入札なら0枚、夜明け前なら両方持ち帰る
      return some && ((phase === 'BID' && auction(room)) || (phase === 'DAWN' && reveal(room)));
    case 'BEGIN':
      if (phase !== 'AUCTION') return false;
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
  const kinds = shuffle(TREASURES.map((_, i) => i)).sort((a, b) => old.includes(a) - old.includes(b)).slice(0, seats.length * HOLD);
  Object.assign(room, structuredClone(EMPTY), { phase: 'BID', round: room.round + 1, seats, ...dealSecrets(seats), items: kinds.map((kind) => ({ kind, at: null, tagged: false, tied: false })) });
  return true;
}

/** その人に見せる状態。自分のドボンは、公開まで本人にも親機にも送らない。入札と捨てた品は、全員がそろうまで送らない。 */
export function viewFor(room, who, { here }) {
  const { phase, players, seats, offer, last } = room;
  const no = (id) => players[id]?.no ?? null;
  const me = players[who], over = phase === 'REVEAL', seated = seats.includes(who), order = (ids) => ids.sort((a, b) => players[a].no - players[b].no);
  const friend = seats.find((id) => room.dudBy[id] === who);
  return {
    phase, round: room.round, turn: room.turn,
    lap: seats.length ? Math.min(LAPS, Math.floor(room.turn / seats.length) + 1) : 0,
    now: phase === 'TURN' ? no(current(room)) : null, flames: room.flames,
    offer: offer && { ...offer, to: no(offer.to) }, refused: room.refused,
    last: last && { ...last, from: no(last.from), to: no(last.to) },
    items: room.items.map((item, i) => ({
      ...TREASURES[item.kind], at: no(item.at), tagged: item.tagged, tied: item.tied,
      bids: phase === 'AUCTION' ? order(seats.filter((id) => room.bids[id]?.[i])).map((id) => ({ no: no(id), coins: room.bids[id][i] })) : null,
      fate: over ? fateOf(room, item, i) : null, dropped: over && room.drops[item.at] === i,
    })),
    players: order(Object.keys(players).filter((id) => here.includes(id) || seats.includes(id))).map((id) => ({
      no: no(id), name: players[id].name, score: players[id].score, online: here.includes(id), seated: seats.includes(id), done: !!room.done[id],
      truth: over && seats.includes(id) ? { hit: room.hit[id], dud: room.dud[id], dudBy: no(room.dudBy[id]), gain: room.gains[id] } : null,
    })),
    me: me ? { no: me.no, hit: seated ? room.hit[who] : null, knows: friend ? { no: no(friend), item: room.dud[friend] } : null, drop: room.drops[who] ?? null } : null,
  };
}
