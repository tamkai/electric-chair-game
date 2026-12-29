/**
 * シンパシーのルール。通信も画面も知らない。Cloudflare の部屋と、ひとり用（solo）が同じものを使う。
 *
 * みんなと同じ答えなら1点。1人だけの答えの人は爆弾を持たされ、持っている間は勝てない。
 */
import { QUESTIONS } from './questions.js';

export const MIN_PLAYERS = 3, MAX_PLAYERS = 30, MAX_CPU = 5;
export const MAX_NAME = 10, MAX_ANSWER = 20, MAX_QUESTION = 40;
export const ANSWER_SECONDS = 60;
export const GOALS = [5, 8];

export const isCpu = (id) => id.startsWith('CPU-');
const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** 古い iPad にもあるように、Map.groupBy は使わない。 */
export const groupBy = (list, keyOf) => {
  const groups = new Map();
  for (const item of list) groups.set(keyOf(item), [...groups.get(keyOf(item)) ?? [], item]);
  return groups;
};
const now = () => Date.now() / 1000;

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → ANSWER → GROUP → RESULT →（くり返し）→ GAME_OVER
  players: {},    // id -> { no, name, score, shuffle }。no は画面に出してよい番号
  nextNo: 1,
  options: { goal: 8, speed: true, shuffle: true },
  round: 0, question: '', used: [], startedAt: 0,
  answers: {},    // id -> { text, at, shuffle }
  cards: [],      // まとめる答え { id, by, text, group }
  shuffledBy: [],
  bomb: null,     // 爆弾を持っている人の id
  result: null, before: null,
  usedAt: 0,
});

/** 表記の揺れをそろえる。「リンゴ！」と「りんご」は同じ。漢字の読みは分からないので、親機でまとめる。 */
export const normalize = (text) => {
  const plain = text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  return plain.replace(/[\s\p{P}\p{S}]/gu, '') || plain;
};

/** 同じ意味の答えのうち、書いた人が多いほうから言葉を並べる。表記の揺れは、多い書き方で代表する。 */
export const wordsOf = (cards) => [...groupBy(cards, (c) => normalize(c.text)).values()]
  .sort((a, b) => b.length - a.length)
  .map((same) => [...groupBy(same, (c) => c.text)].sort((a, b) => b[1].length - a[1].length)[0][0]);

/** 届いた操作。部屋を変えたら true。here は、いまつながっている人の id（CPUを含む）。 */
export function handle(room, who, type, data, { host, here }) {
  if (type === 'TIMEOUT') { // 誰の画面から届いてもよい。本当に時間切れかはここで確かめる
    if (room.phase !== 'ANSWER' || now() < room.startedAt + ANSWER_SECONDS) return false;
    return closeAnswers(room);
  }
  if (host) return lead(room, type, data, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (type === 'ANSWER') return answer(room, who, data, here);
  return false;
}

function join(room, who, { name }, here) {
  const words = clean(name, MAX_NAME);
  if (!words) return false;
  if (room.players[who]) { room.players[who].name = words; return true; }
  if (here.filter((id) => room.players[id]).length >= MAX_PLAYERS) return false;
  addPlayer(room, who, words); // 途中からでも参加できる
  return true;
}

function addPlayer(room, id, name) {
  room.players[id] = { no: room.nextNo++, name, score: 0, shuffle: true };
}

function answer(room, who, { text, shuffle }, here) {
  const words = clean(text, MAX_ANSWER);
  const player = room.players[who];
  if (room.phase !== 'ANSWER' || !player || !words) return false;
  room.answers[who] = { text: words, at: now(), shuffle: !!shuffle && room.options.shuffle && player.shuffle };
  if (here.every((id) => !room.players[id] || room.answers[id])) closeAnswers(room);
  return true;
}

/** 親機だけの操作。 */
function lead(room, type, data, here) {
  const { phase } = room;
  switch (type) {
    case 'OPTIONS': {
      if (phase !== 'LOBBY') return false;
      const { goal, speed, shuffle } = { ...room.options, ...data };
      if (!GOALS.includes(goal)) return false;
      room.options = { goal, speed: !!speed, shuffle: !!shuffle };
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
    case 'START': {
      if (!['LOBBY', 'GAME_OVER'].includes(phase)) return false;
      const present = here.filter((id) => room.players[id]);
      if (present.length < MIN_PLAYERS) return false;
      room.players = Object.fromEntries(Object.entries(room.players).filter(([id]) => present.includes(id)));
      for (const p of Object.values(room.players)) Object.assign(p, { score: 0, shuffle: true });
      Object.assign(room, { round: 0, bomb: null });
      return ask(room);
    }
    case 'NEXT':
      if (phase !== 'RESULT') return false;
      if (!room.result.winners.length) return ask(room, clean(data.question, MAX_QUESTION));
      room.phase = 'GAME_OVER';
      return true;
    case 'SKIP': // お題を変える
      if (phase !== 'ANSWER') return false;
      room.round--;
      return ask(room, clean(data.question, MAX_QUESTION));
    case 'CLOSE': return phase === 'ANSWER' && Object.keys(room.answers).some((id) => !isCpu(id)) && closeAnswers(room);
    case 'MERGE': { // 同じ意味の答えを重ねる
      if (phase !== 'GROUP' || data.from === data.to || !room.cards.some((c) => c.group === data.to)) return false;
      const moved = room.cards.filter((c) => c.group === data.from);
      for (const card of moved) card.group = data.to;
      return moved.length > 0;
    }
    case 'SPLIT': { // 重ねたものを、書いてある言葉ごとに戻す
      const cards = phase === 'GROUP' ? room.cards.filter((c) => c.group === data.group) : [];
      const words = [...new Set(cards.map((c) => normalize(c.text)))];
      const free = Math.max(0, ...room.cards.map((c) => c.group));
      for (const card of cards) card.group = free + 1 + words.indexOf(normalize(card.text));
      return words.length > 1;
    }
    case 'DECIDE': return phase === 'GROUP' && decide(room);
    case 'REGROUP': // まとめ間違いに気づいたとき、得点を戻してやり直す
      if (phase !== 'RESULT' || !room.cards.length) return false;
      for (const [id, score] of Object.entries(room.before.scores)) if (room.players[id]) room.players[id].score = score;
      Object.assign(room, { phase: 'GROUP', bomb: room.before.bomb, result: null, before: null });
      return true;
    case 'RESET':
      if (phase === 'LOBBY') return false;
      for (const p of Object.values(room.players)) Object.assign(p, { score: 0, shuffle: true });
      Object.assign(room, { phase: 'LOBBY', round: 0, question: '', answers: {}, cards: [], bomb: null, result: null, before: null });
      return true;
  }
  return false;
}

function ask(room, own) {
  let question = own && { text: own, answers: null };
  if (!question) {
    let left = QUESTIONS.filter((q) => !room.used.includes(q.text));
    if (!left.length) { room.used = []; left = QUESTIONS; }
    question = pick(left);
    room.used.push(question.text);
  }
  Object.assign(room, { phase: 'ANSWER', question: question.text, answers: {}, cards: [], shuffledBy: [], result: null, before: null, startedAt: now() });
  room.round++;
  // よくある答えほど選ばれやすい。自分で書いたお題にはCPUの候補がないので、書いてある言葉でごまかす
  const words = question.answers ?? ['わからない', 'ひみつ', 'ない'];
  for (const id of Object.keys(room.players).filter(isCpu)) {
    room.answers[id] = { text: words[Math.floor(Math.random() ** 2 * words.length)], at: room.startedAt + 8 + Math.random() * 20, shuffle: false };
  }
  return true;
}

function closeAnswers(room) {
  const answers = Object.entries(room.answers);
  if (!answers.length) { room.cards = []; return decide(room); }
  const shufflers = answers.filter(([, a]) => a.shuffle).map(([id]) => id);
  const texts = answers.map(([, a]) => a.text);
  if (shufflers.length) mix(texts);
  for (const id of shufflers) room.players[id].shuffle = false;
  room.shuffledBy = shufflers.map((id) => room.players[id].no);
  // 並び順から誰の答えか分からないよう、カードは混ぜてから番号を付ける
  const groups = new Map();
  room.cards = mix(answers.map(([by], i) => ({ by, text: texts[i] }))).map((card, i) => {
    const key = normalize(card.text);
    if (!groups.has(key)) groups.set(key, groups.size + 1);
    return { id: i + 1, ...card, group: groups.get(key) };
  });
  room.phase = 'GROUP';
  return true;
}

function mix(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function decide(room) {
  const { players, options } = room;
  room.before = { scores: Object.fromEntries(Object.entries(players).map(([id, p]) => [id, p.score])), bomb: room.bomb };
  const groups = [...groupBy(room.cards, (c) => c.group).values()].sort((a, b) => b.length - a.length);
  const most = groups[0]?.length ?? 0;
  const major = most > 1 ? groups.filter((g) => g.length === most) : []; // 同じ人数で並んだら、どちらも多数派
  const gains = {};
  for (const { by } of major.flat()) gains[by] = 1;

  let fastest = null;
  if (options.speed && major.length) {
    fastest = major.flat().map((c) => c.by).reduce((a, b) => (room.answers[a].at <= room.answers[b].at ? a : b));
    gains[fastest]++;
  }
  for (const [id, gain] of Object.entries(gains)) players[id].score += gain;

  // 1人だけの答えの人に爆弾。すでに持っている人がまた1人なら、そのまま
  const alone = groups.filter((g) => g.length === 1).map((g) => g[0].by);
  if (alone.length && !alone.includes(room.bomb)) room.bomb = pick(alone);

  const reached = Object.entries(players).filter(([id, p]) => p.score >= options.goal && id !== room.bomb);
  const top = Math.max(...reached.map(([, p]) => p.score));
  const no = (id) => players[id]?.no ?? null;
  room.result = {
    groups: groups.map((g) => ({ major: major.includes(g), members: g.map((c) => ({ no: no(c.by), text: c.text })) })),
    gains: Object.fromEntries(Object.entries(gains).map(([id, gain]) => [no(id), gain])),
    fastest: no(fastest),
    bombMoved: room.bomb !== room.before.bomb,
    winners: reached.filter(([, p]) => p.score === top).map(([id]) => no(id)),
  };
  room.phase = 'RESULT';
  return true;
}

/** その人に見せる状態。発表までは、誰が何と答えたかを親機にも送らない。 */
export function viewFor(room, who, { host, here }) {
  const { phase, players, options, round, question, answers, result } = room;
  const me = players[who];
  return {
    phase, options, round, question, result,
    players: Object.entries(players).map(([id, p]) => ({
      no: p.no, name: p.name, score: p.score, cpu: isCpu(id), online: here.includes(id), answered: !!answers[id], bomb: room.bomb === id,
    })),
    me: me ? { no: me.no, shuffle: options.shuffle && me.shuffle, answer: answers[who]?.text ?? null } : null,
    cards: host && phase === 'GROUP' ? room.cards.map(({ id, text, group }) => ({ id, text, group })) : [],
    shuffledBy: ['GROUP', 'RESULT'].includes(phase) ? room.shuffledBy : [],
    timer: phase === 'ANSWER' ? { timer_started_at: room.startedAt, current_timer_duration: ANSWER_SECONDS, server_now: now() } : null,
  };
}
