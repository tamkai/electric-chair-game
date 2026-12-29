/**
 * ハマリ文句のルール。通信も画面も知らない。Cloudflare の部屋と、ひとり用（solo）が同じものを使う。
 *
 * お題の空欄に言葉をはめ、親がいちばん気に入った回答を選ぶ。選ばれた人は座布団を1枚もらう。
 * 山札のカードが1〜2枚まぎれこみ、親がそれを選ぶと、全員が1枚失う。
 */
import { QUESTIONS, WORDS } from './words.js';

export const MIN_PLAYERS = 3, MAX_PLAYERS = 10, MAX_CPU = 5;
export const MAX_NAME = 10, MAX_ANSWER = 20, MAX_QUESTION = 40, HAND = 8;
export const ANSWER_SECONDS = 90;
export const GOALS = [3, 5];
export const BLANK = '＿';

export const isCpu = (id) => id.startsWith('CPU-');
const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const now = () => Date.now() / 1000;

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → ANSWER → OPEN → RESULT →（くり返し）→ GAME_OVER
  players: {},    // id -> { no, name, score }。no は画面に出してよい番号。score は座布団の枚数
  nextNo: 1,
  options: { goal: 3 },
  round: 0, question: '', startedAt: 0,
  reader: null,   // 親の id
  hands: {},      // id -> 配られた言葉
  answers: {},    // id -> 言葉
  cards: [],      // { id, by, text, open }。by は書いた人の id の一覧で、山札なら空
  look: null,     // いま空欄にはめて見せているカード
  result: null,
  usedQuestions: [], usedWords: [],
  usedAt: 0,
});

/** お題の空欄は1つにそろえる。書き忘れたら最後に付ける。 */
export function toQuestion(text) {
  const words = clean(text, MAX_QUESTION);
  if (!words) return '';
  const [before, ...after] = words.split(/[＿_]+|[○◯〇]{2,}/);
  return after.length ? before + BLANK + after.join('') : `${words}${BLANK}`;
}

/** 届いた操作。部屋を変えたら true。here は、いまつながっている人の id（CPUを含む）。 */
export function handle(room, who, type, data, { host, here }) {
  if (type === 'TIMEOUT') { // 誰の画面から届いてもよい。本当に時間切れかはここで確かめる
    if (room.phase !== 'ANSWER' || now() < room.startedAt + ANSWER_SECONDS) return false;
    return closeAnswers(room, here);
  }
  if (type === 'JOIN') return !host && join(room, who, data, here);
  if (type === 'ANSWER') return !host && answer(room, who, data, here);
  // 選ぶのは親。親のスマホが使えなくなっても進められるよう、親機からも操作できる
  if (host || who === room.reader) {
    if (type === 'OPEN' || type === 'LOOK' || type === 'PICK' || type === 'CPU_PICK') return judge(room, type, data);
    if (type === 'NEXT') return next(room, host ? data.question : '', here);
    if (type === 'SKIP') {
      if (room.phase !== 'ANSWER' || (!host && humansAnswered(room))) return false;
      return ask(room, here, host ? data.question : '');
    }
  }
  return host && lead(room, type, data, here);
}

const allAnswered = (room, here) => here.every((id) => !room.players[id] || id === room.reader || room.answers[id]);
const humansAnswered = (room) => Object.keys(room.answers).some((id) => !isCpu(id));

function join(room, who, { name }, here) {
  const words = clean(name, MAX_NAME);
  if (!words) return false;
  if (room.players[who]) { room.players[who].name = words; return true; }
  if (here.filter((id) => room.players[id]).length >= MAX_PLAYERS) return false;
  addPlayer(room, who, words); // 途中からでも参加できる
  if (room.phase === 'ANSWER') room.hands[who] = deal(room, HAND);
  return true;
}

function addPlayer(room, id, name) {
  room.players[id] = { no: room.nextNo++, name, score: 0 };
}

function answer(room, who, { text }, here) {
  const words = clean(text, MAX_ANSWER);
  if (room.phase !== 'ANSWER' || !room.players[who] || who === room.reader || !words) return false;
  room.answers[who] = words;
  if (allAnswered(room, here)) closeAnswers(room, here);
  return true;
}

/** 親機だけの操作。 */
function lead(room, type, data, here) {
  const { phase } = room;
  switch (type) {
    case 'OPTIONS':
      if (phase !== 'LOBBY' || !GOALS.includes(data.goal)) return false;
      room.options = { goal: data.goal };
      return true;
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
      for (const p of Object.values(room.players)) p.score = 0;
      Object.assign(room, { round: 1, reader: pick(present) });
      return ask(room, here);
    }
    case 'CLOSE': return phase === 'ANSWER' && humansAnswered(room) && closeAnswers(room, here);
    case 'RESET':
      if (phase === 'LOBBY') return false;
      for (const p of Object.values(room.players)) p.score = 0;
      Object.assign(room, { phase: 'LOBBY', round: 0, question: '', reader: null, hands: {}, answers: {}, cards: [], look: null, result: null });
      return true;
  }
  return false;
}

/** 使っていないものから引く。足りなくなったら全部戻す。 */
function draw(all, used, count, except = []) {
  const free = () => all.filter((x) => !used.includes(x) && !except.includes(x));
  if (free().length < count) used.length = 0;
  const drawn = mix(free()).slice(0, count);
  used.push(...drawn);
  return drawn;
}
/** 同じ回に2人へ同じ言葉が渡らないよう、配ってある分は避ける。 */
const deal = (room, count) => draw(WORDS, room.usedWords, count, [...Object.values(room.hands).flat(), ...Object.values(room.answers)]);

function ask(room, here, own) {
  Object.assign(room, {
    phase: 'ANSWER', question: toQuestion(own) || draw(QUESTIONS, room.usedQuestions, 1)[0],
    hands: {}, answers: {}, cards: [], look: null, result: null, startedAt: now(),
  });
  for (const id of Object.keys(room.players).filter((p) => p !== room.reader)) {
    room.hands[id] = deal(room, HAND);
    if (isCpu(id)) room.answers[id] = pick(room.hands[id]);
  }
  if (allAnswered(room, here)) closeAnswers(room, here); // 書くのがCPUだけなら、待たずに開く
  return true;
}

function closeAnswers(room, here) {
  const written = new Map(); // 同じ言葉を書いた人は1枚のカードにまとめ、選ばれたら全員がもらう
  for (const [id, text] of Object.entries(room.answers)) written.set(text, [...written.get(text) ?? [], id]);
  if (!written.size) {
    room.result = { picked: null, gains: {}, winners: [] };
    room.phase = 'RESULT';
    return true;
  }
  const strays = deal(room, here.filter((id) => room.players[id]).length <= 3 ? 2 : 1);
  const cards = [...[...written].map(([text, by]) => ({ text, by })), ...strays.map((text) => ({ text, by: [] }))];
  room.cards = mix(cards).map((card, i) => ({ id: i + 1, ...card, open: false }));
  room.phase = 'OPEN';
  return true;
}

function judge(room, type, { id }) {
  if (room.phase !== 'OPEN') return false;
  const closed = room.cards.find((c) => !c.open);
  if (type === 'OPEN') {
    // 何枚目を開くつもりだったかを受け取り、二度押しで2枚進まないようにする
    if (!closed || closed.id !== id) return false;
    closed.open = true;
    room.look = closed.id;
    return true;
  }
  if (closed) return false; // 選ぶのは全部開いてから
  if (type === 'CPU_PICK') { // CPUの親。でたらめに選ぶと没収ばかりで終わらないので、山札はたまにしか選ばない
    const stray = Math.random() < 0.1;
    return isCpu(room.reader) && decide(room, pick(room.cards.filter((c) => !c.by.length === stray)));
  }
  const card = room.cards.find((c) => c.id === id);
  if (!card) return false;
  if (type === 'LOOK') { // 迷っているあいだ、いま見ているカードが大きい画面にも出る
    if (room.look === id) return false;
    room.look = id;
    return true;
  }
  return decide(room, card);
}

function decide(room, card) {
  const { players } = room;
  const stray = !card.by.length;
  const gains = {};
  for (const id of stray ? Object.keys(players) : card.by) {
    const p = players[id];
    if (!p || (stray && p.score === 0)) continue; // 0枚より下には減らない
    gains[p.no] = stray ? -1 : 1;
    p.score += gains[p.no];
  }
  room.look = card.id;
  room.result = { picked: card.id, gains, winners: Object.values(players).filter((p) => p.score >= room.options.goal).map((p) => p.no) };
  room.phase = 'RESULT';
  return true;
}

function next(room, question, here) {
  if (room.phase !== 'RESULT') return false;
  if (room.result.winners.length) { room.phase = 'GAME_OVER'; return true; }
  // 参加した順に親を回す。いまつながっていない人は飛ばす
  const present = Object.entries(room.players).filter(([id]) => here.includes(id)).sort((a, b) => a[1].no - b[1].no);
  if (!present.length) return false;
  const last = room.players[room.reader]?.no ?? 0;
  room.reader = (present.find(([, p]) => p.no > last) ?? present[0])[0];
  room.round++;
  return ask(room, here, question);
}

function mix(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** その人に見せる状態。選ばれるまでは、誰の回答かも山札の枚数の場所も、親機にも親にも送らない。 */
export function viewFor(room, who, { here }) {
  const { phase, players, options, round, question, answers, result, reader, look } = room;
  const me = players[who];
  const no = (id) => players[id]?.no;
  return {
    phase, options, round, question, look, result,
    reader: no(reader) ?? null,
    players: Object.entries(players).map(([id, p]) => ({
      no: p.no, name: p.name, score: p.score, cpu: isCpu(id), online: here.includes(id), answered: !!answers[id],
    })),
    me: me ? { no: me.no, hand: phase === 'ANSWER' ? room.hands[who] ?? [] : [], answer: answers[who] ?? null } : null,
    cards: room.cards.map(({ id, text, by, open }) => ({
      id, open, text: open ? text : null, ...(['RESULT', 'GAME_OVER'].includes(phase) && { by: by.map(no).filter(Boolean), stray: !by.length }),
    })),
    timer: phase === 'ANSWER' ? { timer_started_at: room.startedAt, current_timer_duration: ANSWER_SECONDS, server_now: now() } : null,
  };
}
