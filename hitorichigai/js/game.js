/**
 * ひとりちがいのルール。通信も画面も知らない。Cloudflare の部屋と、ひとり用（solo）が同じものを使う。
 *
 * 全員に同じ言葉を配るが、1人だけ少し違う。自分がその1人かどうかは、本人にも分からない。
 * 話し合って投票し、違う1人が単独でいちばん多く票を集めたら見つかる。ただし、みんなの言葉を当てれば逆転。
 */
import { PROMPTS, TOPICS } from './topics.js';

export const MIN_PLAYERS = 3, MAX_PLAYERS = 10, MAX_CPU = 5;
export const MAX_NAME = 10, MAX_LINE = 20, MAX_GUESS = 20;
export const VOTE_SECONDS = 60, GUESS_SECONDS = 65; // 当てる時間には、発表の演出（約5秒）を含む
export const ROUNDS = [3, 5, 1], MINUTES = [3, 5, 2];
export const POINTS = { caught: 1, reversed: 2, escaped: 3 };
const CPU_LINES = 3;

export const isCpu = (id) => id.startsWith('CPU-');
const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const now = () => Date.now() / 1000;

/** ひらがなとカタカナ、全角と半角、記号の違いは同じとみなす。 */
const plain = (text) => text.normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96)).replace(/[^\p{L}\p{N}ー]/gu, '');

const EMPTY = { seats: [], odd: null, topic: null, major: 0, ready: {}, lines: [], votes: {}, guess: null, result: null, startedAt: 0 };

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → DEAL → TALK → VOTE →（見つかったら GUESS）→ RESULT →（くり返し）→ GAME_OVER
  players: {},    // id -> { no, name, score }。no は画面に出してよい番号
  nextNo: 1,
  options: { rounds: ROUNDS[0], minutes: MINUTES[0] },
  round: 0,
  deal: 0,        // 配った回数。配り直しを画面に知らせる
  prompt: 0, first: null,
  usedTopics: [],
  ...structuredClone(EMPTY),
  // seats: 今回の参加者の id / odd: 違う1人の id / major: 多数派の言葉は topic.words の何番目か
  // lines: { by, text, side }。side はCPUの投票に使う手がかりで、画面には送らない
});

const wordOf = (room, id) => room.topic.words[id === room.odd ? 1 - room.major : room.major];

/** 届いた操作。部屋を変えたら true。here は、いまつながっている人の id（CPUを含む）。 */
export function handle(room, who, type, data, { host, here }) {
  if (type === 'TIMEOUT') { // 誰の画面から届いてもよい。本当に時間切れかはここで確かめる
    const length = seconds(room);
    if (!length || now() < room.startedAt + length) return false;
    return { TALK: startVote, VOTE: closeVotes, GUESS: closeGuess }[room.phase](room);
  }
  if (host) return lead(room, type, data, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (!room.seats.includes(who)) return false;
  const present = room.seats.filter((id) => here.includes(id));
  switch (`${room.phase}:${type}`) {
    case 'DEAL:READY':
      if (room.ready[who]) return false;
      room.ready[who] = true;
      if (present.every((id) => room.ready[id])) startTalk(room);
      return true;
    case 'TALK:SAY': {
      const text = clean(data.text, MAX_LINE);
      return !!text && say(room, who, text);
    }
    case 'VOTE:VOTE': {
      const target = room.seats.find((id) => room.players[id].no === data.no);
      if (!target || target === who) return false;
      room.votes[who] = target;
      if (present.every((id) => room.votes[id])) closeVotes(room);
      return true;
    }
    case 'GUESS:GUESS': {
      const text = clean(data.text, MAX_GUESS);
      if (who !== room.odd || !text) return false;
      room.guess = text;
      return closeGuess(room);
    }
  }
  return false;
}

/** 今の場面の制限時間（秒）。なければ 0。 */
const seconds = ({ phase, options }) => ({ TALK: options.minutes * 60, VOTE: VOTE_SECONDS, GUESS: GUESS_SECONDS }[phase] ?? 0);

function join(room, who, { name }, here) {
  const words = clean(name, MAX_NAME);
  if (!words) return false;
  if (room.players[who]) { room.players[who].name = words; return true; }
  if (here.filter((id) => room.players[id]).length >= MAX_PLAYERS) return false;
  addPlayer(room, who, words); // 途中で来た人は、次に配るときから加わる
  return true;
}

function addPlayer(room, id, name) {
  room.players[id] = { no: room.nextNo++, name, score: 0 };
}

/** 親機だけの操作。 */
function lead(room, type, data, here) {
  const { phase } = room;
  const present = here.filter((id) => room.players[id]);
  switch (type) {
    case 'OPTIONS': {
      const { rounds, minutes } = { ...room.options, ...data };
      if (phase !== 'LOBBY' || !ROUNDS.includes(rounds) || !MINUTES.includes(minutes)) return false;
      room.options = { rounds, minutes };
      return true;
    }
    case 'ADD_CPU': case 'REMOVE_CPU': {
      if (phase !== 'LOBBY') return false;
      const cpus = Object.keys(room.players).filter(isCpu);
      if (type === 'REMOVE_CPU') return cpus.length > 0 && delete room.players[cpus.at(-1)];
      if (cpus.length >= MAX_CPU || present.length >= MAX_PLAYERS) return false;
      addPlayer(room, `CPU-${cpus.length + 1}`, `CPU${cpus.length + 1}`);
      return true;
    }
    case 'START':
      if (!['LOBBY', 'GAME_OVER'].includes(phase) || present.length < MIN_PLAYERS) return false;
      room.players = Object.fromEntries(Object.entries(room.players).filter(([id]) => present.includes(id)));
      for (const p of Object.values(room.players)) p.score = 0;
      room.round = 1;
      return deal(room, present);
    case 'REDEAL': return ['DEAL', 'TALK'].includes(phase) && present.length >= MIN_PLAYERS && deal(room, present);
    case 'TALK': return phase === 'DEAL' && startTalk(room);
    case 'PROMPT':
      if (phase !== 'TALK') return false;
      room.prompt = (room.prompt + 1) % PROMPTS.length;
      return true;
    case 'EXTEND':
      if (phase !== 'TALK') return false;
      room.startedAt = Math.min(now(), room.startedAt + 60);
      return true;
    case 'CPU_TALK': return phase === 'TALK' && cpuTalk(room);
    case 'VOTE': return phase === 'TALK' && startVote(room);
    case 'CLOSE': return phase === 'VOTE' && Object.keys(room.votes).some((id) => !isCpu(id)) && closeVotes(room);
    case 'CPU_GUESS':
      if (phase !== 'GUESS' || !isCpu(room.odd)) return false;
      room.guess = Math.random() < 0.5 ? room.topic.words[room.major] : '降参！';
      return closeGuess(room);
    case 'GIVE_UP': return phase === 'GUESS' && closeGuess(room);
    case 'JUDGE': // 書き方の違いや、口で答えたときに、親機で判定を直す
      if (phase !== 'RESULT' || room.result.outcome === 'escaped' || typeof data.ok !== 'boolean' || (room.result.outcome === 'reversed') === data.ok) return false;
      for (const [id, n] of Object.entries(room.result.gains)) if (room.players[id]) room.players[id].score -= n;
      return finish(room, data.ok ? 'reversed' : 'caught');
    case 'NEXT':
      if (phase !== 'RESULT') return false;
      if (room.round >= room.options.rounds) { room.phase = 'GAME_OVER'; return true; }
      if (present.length < MIN_PLAYERS) return false;
      room.round++;
      return deal(room, present);
    case 'RESET':
      if (phase === 'LOBBY') return false;
      for (const p of Object.values(room.players)) p.score = 0;
      Object.assign(room, structuredClone(EMPTY), { phase: 'LOBBY', round: 0 });
      return true;
  }
  return false;
}

function deal(room, seats) {
  if (room.usedTopics.length >= TOPICS.length) room.usedTopics = [];
  const topic = pick(TOPICS.filter((t) => !room.usedTopics.includes(t.words[0])));
  room.usedTopics.push(topic.words[0]);
  Object.assign(room, structuredClone(EMPTY), {
    phase: 'DEAL', deal: room.deal + 1, seats, topic, odd: pick(seats), major: Math.random() < 0.5 ? 0 : 1,
    ready: Object.fromEntries(seats.filter(isCpu).map((id) => [id, true])),
  });
  if (seats.every(isCpu)) startTalk(room);
  return true;
}

function startTalk(room) {
  Object.assign(room, { phase: 'TALK', startedAt: now(), first: pick(room.seats), prompt: Math.floor(Math.random() * PROMPTS.length) });
  return true;
}

function say(room, by, text, side = null) {
  room.lines.push({ by, text, side });
  const own = room.lines.filter((l) => l.by === by);
  if (own.length > CPU_LINES) room.lines.splice(room.lines.indexOf(own[0]), 1); // 1人あたり最新の3つまで
  return true;
}

/** CPUが1人、ひとこと話す。はじめは当たりさわりなく、だんだん具体的に。 */
function cpuTalk(room) {
  const count = (id) => room.lines.filter((l) => l.by === id).length;
  const cpus = room.seats.filter((id) => isCpu(id) && count(id) < CPU_LINES);
  if (!cpus.length) return false;
  const id = pick(cpus.filter((c) => count(c) === Math.min(...cpus.map(count))));
  const mine = room.topic.words.indexOf(wordOf(room, id));
  const fresh = (list) => { const left = list.filter((t) => !room.lines.some((l) => l.text === t)); return left.length ? pick(left) : null; };
  const vague = fresh(room.topic.both), exact = fresh(room.topic.only[mine]);
  if (count(id) && exact) return say(room, id, exact, mine);
  return say(room, id, vague ?? pick(['みんなと同じ気がする', 'うんうん、わかる', 'あやしい人がいるな…']));
}

function startVote(room) {
  Object.assign(room, { phase: 'VOTE', startedAt: now() });
  for (const id of room.seats.filter(isCpu)) room.votes[id] = cpuVote(room, id);
  if (room.seats.every(isCpu)) closeVotes(room);
  return true;
}

/** 自分の言葉と合わないことを言った人を疑う。CPUも、誰が違うのかは知らない。 */
function cpuVote(room, me) {
  const mine = room.topic.words.indexOf(wordOf(room, me));
  const doubts = room.seats.filter((id) => id !== me).map((id) => {
    const sides = room.lines.filter((l) => l.by === id && l.side !== null).map((l) => l.side);
    return [id, sides.some((s) => s !== mine) ? 5 : sides.length ? 0.4 : 1];
  });
  let roll = Math.random() * doubts.reduce((sum, [, w]) => sum + w, 0);
  return (doubts.find(([, w]) => (roll -= w) < 0) ?? doubts.at(-1))[0];
}

function closeVotes(room) {
  const counts = {};
  for (const id of Object.values(room.votes)) counts[id] = (counts[id] ?? 0) + 1;
  const most = Math.max(0, ...Object.values(counts));
  const accused = Object.keys(counts).filter((id) => counts[id] === most);
  room.result = { accused, outcome: null, gains: {} };
  if (accused.length !== 1 || accused[0] !== room.odd) return finish(room, 'escaped');
  Object.assign(room, { phase: 'GUESS', startedAt: now() });
  return true;
}

const closeGuess = (room) => finish(room, room.guess && plain(room.guess) === plain(room.topic.words[room.major]) ? 'reversed' : 'caught');

function finish(room, outcome) {
  const winners = outcome === 'caught' ? room.seats.filter((id) => id !== room.odd) : [room.odd];
  const gains = Object.fromEntries(winners.filter((id) => room.players[id]).map((id) => [id, POINTS[outcome]]));
  for (const [id, n] of Object.entries(gains)) room.players[id].score += n;
  Object.assign(room.result, { outcome, gains });
  room.phase = 'RESULT';
  return true;
}

/** その人に見せる状態。違う1人が誰か、みんなの言葉、誰に入れたかは、発表まで親機にも送らない。 */
export function viewFor(room, who, { here }) {
  const { phase, players, options, round, deal: dealt, seats, result, topic, votes } = room;
  const no = (id) => players[id]?.no ?? null;
  const me = players[who], open = ['GUESS', 'RESULT', 'GAME_OVER'].includes(phase), over = ['RESULT', 'GAME_OVER'].includes(phase);
  const best = Math.max(...Object.values(players).map((p) => p.score));
  return {
    phase, options, round, deal: dealt,
    players: Object.entries(players).map(([id, p]) => ({
      no: p.no, name: p.name, score: p.score, cpu: isCpu(id), online: here.includes(id), seated: seats.includes(id),
      done: phase === 'DEAL' ? !!room.ready[id] : phase === 'VOTE' ? !!votes[id] : false,
      lines: room.lines.filter((l) => l.by === id).map((l) => l.text),
    })),
    me: me ? { no: me.no, word: seats.includes(who) ? wordOf(room, who) : null, vote: votes[who] ? no(votes[who]) : null } : null,
    talk: phase === 'TALK' ? { prompt: PROMPTS[room.prompt], first: no(room.first) } : null,
    odd: open ? no(room.odd) : null,
    accused: open ? result.accused.map(no) : null,
    votes: open ? Object.entries(votes).map(([by, to]) => [no(by), no(to)]) : null,
    words: over ? { major: topic.words[room.major], odd: topic.words[1 - room.major] } : null,
    result: over ? { outcome: result.outcome, guess: room.guess, gains: Object.fromEntries(Object.entries(result.gains).map(([id, n]) => [no(id), n])) } : null,
    winners: phase === 'GAME_OVER' ? Object.values(players).filter((p) => p.score === best).map((p) => p.no) : null,
    timer: seconds(room) ? { timer_started_at: room.startedAt, current_timer_duration: seconds(room), server_now: now() } : null,
  };
}
