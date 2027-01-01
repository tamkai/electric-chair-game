/**
 * 山分け会議のルール。通信も画面も知らない。Cloudflare の部屋と、のぞき見版（solo）が同じものを使う。
 *
 * お宝の値打ちは人によって違い、本人にしか見えない。議長が分け方を決め、全員の賛否で成立する。
 * しばりは「自分の取り分は、自分から頼めない」。議長も自分の前には置けず、ほかの人にすすめてもらうしかない。
 */
export const MIN_PLAYERS = 3, MAX_PLAYERS = 6, MAX_NAME = 10;

/** 人数 -> 1人に配る値打ち。だれでも同じ組で、合計は100。どのお宝がいくらかだけが違う。お宝の数もこれで決まる。 */
export const VALUES = {
  3: [35, 25, 18, 12, 7, 3], 4: [35, 25, 18, 12, 7, 3],
  5: [32, 23, 17, 12, 8, 5, 3], 6: [30, 21, 16, 12, 9, 6, 4, 2],
};

/** 「あの人に合いそう」と言いたくなるもの。 */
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

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → TALK → VOTE → REVEAL →（否決なら TALK へ、成立か全部沈んだら RESULT）→ TALK …
  players: {},    // id -> { no, name, score }。no は画面に出してよい番号
  nextNo: 1,
  round: 0, talk: 0,  // 何回戦か / 何回目の案か
  seats: [], chair: null,
  items: [],      // { kind, sunk, to, by }。沈む順に並んでいて、先頭の沈んでいないものが次に沈む。to は行き先の id、by は議長にすすめた人の id
  worth: {},      // id -> items と同じ順の値打ち。本人にしか送らない
  votes: {}, passed: null, gains: {},
});

/** 同じお宝を一番ほしい人が、必ず2人以上いるように配る。全員の望みがかなう分け方があると、話し合いにならないため。 */
export function dealWorth(seats) {
  for (;;) {
    const worth = Object.fromEntries(seats.map((id) => [id, shuffle(VALUES[seats.length])]));
    const tops = seats.map((id) => worth[id].indexOf(VALUES[seats.length][0]));
    const shared = Math.max(...tops.map((t) => tops.filter((x) => x === t).length));
    if (shared === 2 || (shared === 3 && seats.length > 4)) return worth;
  }
}

const afloat = (room) => room.items.filter((item) => !item.sunk);
const pileOf = (room, id) => room.items.flatMap((item, i) => (item.to === id && !item.sunk ? [i] : []));
const sumOf = (room, id) => pileOf(room, id).reduce((sum, i) => sum + room.worth[id][i], 0);

/** 届いた操作。部屋を変えたら true。here は、いまつながっている人の id。 */
export function handle(room, who, type, data, { host, here }) {
  if (host) return lead(room, type, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (!room.seats.includes(who)) return false;
  const byNo = (no) => room.seats.find((id) => room.players[id].no === no);
  switch (`${room.phase}:${type}`) {
    case 'TALK:PLACE': { // 議長が、ほかの人の前に置く。to がなければ船に戻す
      const item = room.items[data.item], to = data.to == null ? null : byNo(data.to);
      if (who !== room.chair || !item || item.sunk || to === undefined || to === who) return false;
      Object.assign(item, { to, by: null });
      return true;
    }
    case 'TALK:OFFER': { // 議長以外が、議長にすすめる。船にあるものか、自分の前にあるものだけ
      const item = room.items[data.item];
      if (who === room.chair || !item || item.sunk || ![null, who].includes(item.to)) return false;
      Object.assign(item, { to: room.chair, by: who });
      return true;
    }
    case 'TALK:CALL':
      if (who !== room.chair || afloat(room).some((item) => !item.to)) return false;
      Object.assign(room, { phase: 'VOTE', votes: {} });
      return true;
    case 'VOTE:VOTE':
      if (typeof data.yes !== 'boolean' || who in room.votes) return false;
      room.votes[who] = data.yes;
      if (room.seats.every((id) => id in room.votes)) count(room);
      return true;
  }
  return false;
}

/** 画面が消えただけの人の票を落とさないよう、切れている人も待つ。戻らなければ親機で締め切る。 */
function count(room) {
  const votes = Object.values(room.votes);
  if (!votes.length) return false;
  room.passed = votes.filter(Boolean).length * 2 > votes.length;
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
    case 'START': return ['LOBBY', 'RESULT'].includes(phase) && deal(room, here);
    case 'PASS_CHAIR': // 議長が抜けたとき
      if (phase !== 'TALK' || here.includes(room.chair)) return false;
      return openTalk(room, here);
    case 'CLOSE': return phase === 'VOTE' && count(room);
    case 'NEXT':
      if (phase !== 'REVEAL') return false;
      if (!room.passed) {
        afloat(room)[0].sunk = true;
        if (afloat(room).length) return openTalk(room, here);
      }
      room.gains = Object.fromEntries(room.seats.map((id) => [id, room.passed ? sumOf(room, id) : 0]));
      for (const id of room.seats) room.players[id].score += room.gains[id];
      room.phase = 'RESULT';
      return true;
    case 'RESET':
      if (phase === 'LOBBY') return false;
      for (const p of Object.values(room.players)) p.score = 0;
      Object.assign(room, { phase: 'LOBBY', round: 0, talk: 0, seats: [], chair: null, items: [], worth: {}, votes: {}, passed: null, gains: {} });
      return true;
  }
  return false;
}

function deal(room, here) {
  const seats = here.filter((id) => room.players[id]).sort((a, b) => room.players[a].no - room.players[b].no).slice(0, MAX_PLAYERS);
  if (seats.length < MIN_PLAYERS) return false;
  const count = VALUES[seats.length].length;
  const old = room.items.map((item) => item.kind); // 前の回に出たものは、なるべく使わない
  const fresh = shuffle(TREASURES.map((_, i) => i)).sort((a, b) => old.includes(a) - old.includes(b));
  Object.assign(room, {
    seats, round: room.round + 1, talk: 0, gains: {},
    items: shuffle(fresh.slice(0, count)).map((kind) => ({ kind, sunk: false, to: null, by: null })),
    worth: dealWorth(seats),
  });
  return openTalk(room, here);
}

/** 次の人を議長にして、まっさらな案から始める。 */
function openTalk(room, here) {
  const { seats, players } = room;
  if (!seats.some((id) => here.includes(id))) return false;
  const last = players[room.chair]?.no ?? 0;
  const order = [...seats.filter((id) => players[id].no > last), ...seats.filter((id) => players[id].no <= last)];
  for (const item of room.items) Object.assign(item, { to: null, by: null });
  Object.assign(room, { phase: 'TALK', talk: room.talk + 1, chair: order.find((id) => here.includes(id)), votes: {}, passed: null });
  return true;
}

/** その人に見せる状態。ほかの人の値打ちは結果まで、賛否は全員がそろうまで、親機にも送らない。 */
export function viewFor(room, who, { here }) {
  const { phase, players, seats, worth, votes } = room;
  const no = (id) => players[id]?.no ?? null;
  const me = players[who], seated = seats.includes(who), shown = ['REVEAL', 'RESULT'].includes(phase), over = phase === 'RESULT';
  const next = room.items.findIndex((item) => !item.sunk);
  return {
    phase, round: room.round, talk: room.talk, chair: no(room.chair), passed: shown ? room.passed : null,
    players: Object.entries(players).filter(([id]) => here.includes(id) || seats.includes(id)).map(([id, p]) => ({
      no: p.no, name: p.name, score: p.score, online: here.includes(id), seated: seats.includes(id),
      done: phase === 'VOTE' && id in votes, vote: shown && seats.includes(id) ? votes[id] ?? null : null,
      worth: over && seats.includes(id) ? worth[id] : null, gain: over ? room.gains[id] ?? null : null,
    })),
    items: room.items.map((item, i) => ({ ...TREASURES[item.kind], sunk: item.sunk, next: i === next, to: no(item.to), by: no(item.by) })),
    me: me ? { no: me.no, worth: seated ? worth[who] : null, sum: seated ? sumOf(room, who) : 0, vote: votes[who] ?? null } : null,
  };
}
