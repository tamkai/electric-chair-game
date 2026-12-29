/**
 * ひつじのふり（1晩だけの人狼）のルール。通信も画面も知らない。Cloudflare の部屋と、ひとり用（solo）が同じものを使う。
 *
 * 人数+2枚の役職カードを1枚ずつ配り、2枚は場に伏せる。夜に1回だけ動き、朝に話し合い、投票で1回だけ追い出す。
 * 役職は viewFor が本人にだけ渡す。親機にも結果発表まで渡さないので、親機になりすましても役職は見えない。
 */
export const MIN_PLAYERS = 3, MAX_PLAYERS = 7, MAX_CPU = 6, MAX_NAME = 10;
export const TALK_MINUTES = [1, 3, 5];
export const ROLES = ['sheep', 'wolf', 'seer', 'thief', 'traitor'];
export const ROLE_NAME = { sheep: 'ヒツジ', wolf: 'オオカミ', seer: '占い師', thief: '怪盗', traitor: '裏切り者' };
const NIGHT_SECONDS = 90, VOTE_SECONDS = 60;

export const isCpu = (id) => id.startsWith('CPU-');
/** 裏切り者は、オオカミの味方なのに占いでは見抜けない。 */
export const seenAs = (role) => (role === 'traitor' ? 'sheep' : role);

const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const now = () => Date.now() / 1000;

/** 使うカード。人数より2枚多い。 */
export function deckFor(count, traitor) {
  const deck = ['wolf', 'wolf', 'seer', 'thief'];
  if (traitor && count >= 4) deck.push('traitor');
  while (deck.length < count + 2) deck.push('sheep');
  return deck;
}

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → NIGHT → TALK → VOTE → RESULT →（NIGHT にくり返し）
  players: {},    // id -> { no, name, wins }。no は画面に出してよい番号
  nextNo: 1,
  options: { talk: 3, traitor: true },
  round: 0,
  startedAt: null, duration: 0, // いまの段階の時間制限（秒）
  game: null,     // { dealt, cards, center, night, votes, claims, sayAt, result }。人は id で引く
  usedAt: 0,
});

/** 届いた操作。部屋を変えたら true。here は、いまつながっている人の id（CPUを含む）。 */
export function handle(room, who, type, data, { host, here }) {
  if (type === 'TICK') return tick(room, here); // 時間が来たかはここで確かめるので、誰が送ってもよい
  if (host) return lead(room, type, data, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (type === 'NIGHT') return act(room, who, data, here);
  if (type === 'CLAIM') return claim(room, who, data);
  if (type === 'VOTE') return vote(room, who, data, here);
  return false;
}

function join(room, who, { name }, here) {
  const words = clean(name, MAX_NAME);
  if (!words) return false;
  if (room.players[who]) { room.players[who].name = words; return true; }
  if (here.filter((id) => room.players[id]).length >= MAX_PLAYERS) return false;
  addPlayer(room, who, words); // 途中参加の人には、次の夜からカードを配る
  return true;
}

function addPlayer(room, id, name) { room.players[id] = { no: room.nextNo++, name, wins: 0 }; }

/** 親機だけの操作。 */
function lead(room, type, data, here) {
  const { phase } = room;
  switch (type) {
    case 'OPTIONS': {
      if (phase !== 'LOBBY') return false;
      const { talk, traitor } = { ...room.options, ...data };
      if (!TALK_MINUTES.includes(talk)) return false;
      room.options = { talk, traitor: !!traitor };
      return true;
    }
    case 'ADD_CPU': case 'REMOVE_CPU': {
      if (phase !== 'LOBBY') return false;
      const cpus = Object.keys(room.players).filter(isCpu);
      if (type === 'REMOVE_CPU') return cpus.length > 0 && delete room.players[cpus.at(-1)];
      if (cpus.length >= MAX_CPU || here.filter((id) => room.players[id]).length >= MAX_PLAYERS) return false;
      addPlayer(room, `CPU-${cpus.length + 1}`, `CPU${cpus.length + 1}`);
      return true;
    }
    case 'START': return ['LOBBY', 'RESULT'].includes(phase) && deal(room, here);
    case 'SKIP': return advance(room, here); // スマホが切れた人などを待たずに進める
    case 'EXTEND':
      if (phase !== 'TALK') return false;
      limit(room, room.startedAt + room.duration - now() + 60);
      return true;
    case 'RESET':
      if (phase === 'LOBBY') return false;
      Object.assign(room, { phase: 'LOBBY', game: null, startedAt: null });
      return true;
  }
  return false;
}

function limit(room, seconds) { Object.assign(room, { startedAt: now(), duration: seconds }); }

function tick(room, here) {
  if (room.startedAt && now() >= room.startedAt + room.duration) return advance(room, here);
  if (room.phase !== 'TALK') return false;
  const { sayAt, claims } = room.game, due = Object.keys(sayAt).filter((id) => now() >= sayAt[id]);
  for (const id of due) { claims[id] = cpuClaim(room.game, id); delete sayAt[id]; }
  return due.length > 0;
}

/** 次の段階へ。時間切れと、親機の「進める」と、全員が済んだときに使う。 */
function advance(room, here) {
  if (room.phase === 'NIGHT') return dawn(room);
  if (room.phase === 'TALK') return ballot(room, here);
  if (room.phase === 'VOTE') return count(room);
  return false;
}

/* --- 夜 --- */

function deal(room, here) {
  const ids = Object.keys(room.players).filter((id) => here.includes(id));
  if (ids.length < MIN_PLAYERS || ids.length > MAX_PLAYERS) return false;
  room.players = Object.fromEntries(ids.map((id) => [id, room.players[id]]));
  const deck = mix(deckFor(ids.length, room.options.traitor));
  const dealt = Object.fromEntries(ids.map((id, i) => [id, deck[i]]));
  room.game = { dealt, cards: { ...dealt }, center: deck.slice(ids.length), night: {}, votes: {}, claims: {}, sayAt: {}, result: null };
  Object.assign(room, { phase: 'NIGHT', round: room.round + 1 });
  limit(room, NIGHT_SECONDS);
  for (const id of ids.filter(isCpu)) {
    const skip = dealt[id] === 'thief' ? 0.2 : dealt[id] === 'seer' ? 0.25 : 0;
    perform(room.game, id, Math.random() < skip ? null : pick(ids.filter((other) => other !== id)));
  }
  return true;
}

/** 番号から、いまの夜にいるほかの人を探す。 */
const other = (room, who, no) => Object.keys(room.game?.cards ?? {}).find((id) => id !== who && room.players[id]?.no === no);
const allDone = (room, here, done) => Object.keys(room.game.cards).every((id) => id in done || !here.includes(id));

/** 夜の行動。どの役職でも、同じように1人を選ぶ（選ばないこともできる）。 */
function act(room, who, { target }, here) {
  if (room.phase !== 'NIGHT' || !(who in room.game.cards) || who in room.game.night) return false;
  const id = target === null ? null : other(room, who, target);
  if (id === undefined) return false;
  perform(room.game, who, id);
  if (allDone(room, here, room.game.night)) dawn(room);
  return true;
}

/** 占いは配られたときのカードを見る。だから、怪盗とどちらが先に押しても結果は変わらない。 */
function perform(game, who, target) {
  const { dealt, cards, center, night } = game, role = dealt[who];
  let roles = null;
  if (role === 'seer') roles = target ? [seenAs(dealt[target])] : center.map(seenAs);
  if (role === 'thief' && target) {
    roles = [dealt[target]];
    cards[who] = dealt[target];
    cards[target] = 'thief'; // 取られた人には知らせない
  }
  night[who] = { target, roles };
}

/* --- 朝 --- */

function dawn(room) {
  room.phase = 'TALK';
  limit(room, room.options.talk * 60);
  mix(Object.keys(room.game.cards).filter(isCpu)).forEach((id, i) => { room.game.sayAt[id] = now() + 3 + i * 3.5 + Math.random() * 2; });
  return true;
}

/** 大きい画面のふきだし。うそでもよい。だから中身が本当かどうかは確かめないし、返事でも教えない。 */
function claim(room, who, { role, target = null, roles = [] }) {
  if (room.phase !== 'TALK' || !(who in room.game.cards)) return false;
  if (role === null) return delete room.game.claims[who];
  if (!ROLES.includes(role) || !Array.isArray(roles) || !roles.every((r) => ROLES.includes(r))) return false;
  let said = { role };
  if (role === 'seer' || role === 'thief') {
    const id = target === null ? null : other(room, who, target);
    if (id === undefined || roles.length !== (id ? 1 : role === 'seer' ? 2 : 0)) return false;
    said = { role, target: id, roles };
  }
  room.game.claims[who] = said;
  return true;
}

/* --- 投票 --- */

function ballot(room, here) {
  room.phase = 'VOTE';
  limit(room, VOTE_SECONDS);
  room.game.sayAt = {};
  for (const id of Object.keys(room.game.cards).filter(isCpu)) room.game.votes[id] = cpuVote(room.game, id);
  if (allDone(room, here, room.game.votes)) count(room);
  return true;
}

/** target が null なら「オオカミはいない」に入れる。 */
function vote(room, who, { target }, here) {
  if (room.phase !== 'VOTE' || !(who in room.game.cards)) return false;
  const id = target === null ? null : other(room, who, target);
  if (id === undefined) return false;
  room.game.votes[who] = id;
  if (allDone(room, here, room.game.votes)) count(room);
  return true;
}

/** 票から追い出す人を決める。1票ずつに割れたか、「オオカミはいない」が最多（同数を含む）なら、だれも追い出さない。同数なら全員を追い出す。 */
export function expelledBy(votes) {
  const tally = new Map();
  for (const id of Object.values(votes)) tally.set(id, (tally.get(id) ?? 0) + 1);
  const top = Math.max(0, ...tally.values());
  if (top <= 1 || tally.get(null) === top) return [];
  return [...tally].filter(([, n]) => n === top).map(([id]) => id);
}

/** 勝ち負け。最後に持っているカードで決まる。 */
export function judge(cards, expelled) {
  const ids = Object.keys(cards), wolves = ids.filter((id) => cards[id] === 'wolf');
  const badSide = (id) => ['wolf', 'traitor'].includes(cards[id]);
  if (!wolves.length) {
    return expelled.length
      ? { outcome: 'wrong', winners: ids.filter((id) => cards[id] === 'traitor') } // いないオオカミを疑って、仲間を追い出した
      : { outcome: 'peace', winners: ids };
  }
  return expelled.some((id) => wolves.includes(id))
    ? { outcome: 'caught', winners: ids.filter((id) => !badSide(id)) }
    : { outcome: 'escaped', winners: ids.filter(badSide) };
}

function count(room) {
  const { game } = room, expelled = expelledBy(game.votes);
  game.result = { expelled, ...judge(game.cards, expelled) };
  for (const id of game.result.winners) room.players[id].wins++;
  Object.assign(room, { phase: 'RESULT', startedAt: null });
  return true;
}

/* --- CPU。自分が知っていることと、ふきだしだけを手がかりにする --- */

/** 本人が自分の役職だと思っているもの。取られた人は気づかない。 */
const believes = (game, id) => (game.dealt[id] === 'thief' ? game.cards[id] : game.dealt[id]);
const matesOf = (game, id) => (game.dealt[id] === 'wolf' ? Object.keys(game.dealt).filter((o) => o !== id && game.dealt[o] === 'wolf') : []);

function cpuClaim(game, id) {
  const { target, roles } = game.night[id] ?? { target: null, roles: null }, dealt = game.dealt[id], role = believes(game, id);
  const strangers = Object.keys(game.cards).filter((o) => o !== id && !matesOf(game, id).includes(o));
  const lie = () => ({ role: 'seer', target: pick(strangers), roles: [Math.random() < 0.6 ? 'wolf' : 'sheep'] });
  if (role === 'seer' && dealt === 'seer') return { role, target, roles };
  if (dealt === 'thief') {
    if (role === 'wolf') return Math.random() < 0.5 ? { role: 'thief', target, roles: ['sheep'] } : { role: 'sheep' };
    if (role === 'traitor') return Math.random() < 0.5 ? lie() : { role: 'sheep' };
    return { role: 'thief', target, roles: roles ?? [] };
  }
  if (role === 'wolf') return Math.random() < 0.3 ? lie() : { role: 'sheep' };
  if (role === 'traitor') return Math.random() < 0.6 ? lie() : { role: 'sheep' };
  return { role: 'sheep' };
}

function cpuVote(game, id) {
  const { claims, night, dealt } = game, role = believes(game, id), mine = night[id], mates = matesOf(game, id);
  const ids = Object.keys(game.cards), bad = role === 'wolf' || role === 'traitor';
  const doubt = Object.fromEntries(ids.filter((o) => o !== id).map((o) => [o, Math.random() * 1.5]));
  const add = (o, n) => { if (o in doubt) doubt[o] += n; };
  const seers = ids.filter((o) => claims[o]?.role === 'seer');
  let empty = 0; // オオカミがいないと思う度合い
  for (const [who, c] of Object.entries(claims)) {
    if (who === id) continue;
    if (c.role === 'wolf') add(who, 3);
    if (c.role === 'traitor') add(who, 1);
    if (c.role === 'seer') {
      const trust = role === 'seer' ? 0 : 1 / seers.length;
      if (role === 'seer') add(who, 5); // 占い師は自分だけ
      if (seers.length > 1) add(who, 1.2);
      if (c.target === id && c.roles[0] === 'wolf' && !bad) add(who, 5);
      if (c.target) add(c.target, c.roles[0] === 'wolf' ? 4 * trust : -1.5 * trust);
      else empty += c.roles.filter((r) => r === 'wolf').length === 2 ? 5 * trust : -1;
    }
    if (c.role === 'thief' && dealt[id] === 'thief') add(who, 5);
  }
  if (dealt[id] === 'seer' && mine) {
    if (mine.target) add(mine.target, mine.roles[0] === 'wolf' ? 12 : -4);
    else empty += mine.roles.filter((r) => r === 'wolf').length === 2 ? 20 : -2;
  }
  if (dealt[id] === 'thief' && mine?.target) add(mine.target, role === 'wolf' ? 1 : -6); // 相手はいま怪盗
  for (const mate of mates) add(mate, -8);
  const [most, score] = Object.entries(doubt).sort((a, b) => b[1] - a[1])[0];
  return !bad && empty > score ? null : most;
}

function mix(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/* --- 見せる状態 --- */

/**
 * その人に見せる状態。人は番号（no）だけで表し、接続用の id は誰にも渡さない。
 * 発表まで、役職と夜の結果は本人の me にだけ入れる。投票先は誰にも渡さない。
 * カードを取られた人の me.role は配られたときのまま（本人は知らないため）。
 */
export function viewFor(room, who, { host, here }) {
  const { phase, players, options, round, game } = room, open = phase === 'RESULT';
  const noOf = (id) => players[id]?.no ?? null;
  const done = phase === 'NIGHT' ? game.night : phase === 'VOTE' ? game.votes : {};
  const me = players[who], playing = !!game && who in game.cards, seen = playing ? game.night[who] : null;
  const next = host && phase === 'TALK' ? Math.min(...Object.values(game.sayAt)) : Infinity;
  return {
    phase, options, round,
    deck: game ? countRoles([...Object.values(game.dealt), ...game.center]) : null,
    timer: room.startedAt ? { timer_started_at: room.startedAt, current_timer_duration: room.duration, server_now: now() } : null,
    players: Object.entries(players).map(([id, p]) => {
      const c = game?.claims[id];
      return {
        no: p.no, name: p.name, wins: p.wins, cpu: isCpu(id), online: here.includes(id), playing: !!game && id in game.cards, done: id in done,
        claim: c ? { ...c, target: c.target ? noOf(c.target) : null } : null,
        ...(open && id in game.cards ? { dealt: game.dealt[id], role: game.cards[id], vote: id in game.votes ? noOf(game.votes[id]) : undefined, night: secret(game.night[id], noOf) } : {}),
      };
    }),
    me: me ? { no: me.no, playing, role: playing ? game.dealt[who] : null, mates: playing ? matesOf(game, who).map(noOf) : [], seen: secret(seen, noOf), voted: playing && who in game.votes ? { target: noOf(game.votes[who]) } : null } : null,
    result: open ? { outcome: game.result.outcome, expelled: game.result.expelled.map(noOf), winners: game.result.winners.map(noOf), center: game.center } : null,
    cpuIn: next < Infinity ? Math.max(0, next - now()) : null,
  };
}

const secret = (seen, noOf) => (seen ? { target: seen.target ? noOf(seen.target) : null, roles: seen.roles } : null);
/** 使うカードの内訳は全員に見せてよい。配った順が分からないよう、枚数だけにする。 */
const countRoles = (cards) => ROLES.map((role) => [role, cards.filter((r) => r === role).length]).filter(([, n]) => n);
