/**
 * ものさしのルール。通信も画面も知らない。Cloudflare の部屋と、ひとり用（solo）が同じものを使う。
 *
 * 1人に1つ、1〜100の秘密の数字。お題に沿った言葉で伝え合い、小さい順に出せたら成功。全員で協力する。
 */
import { PLAIN_WORDS, QUESTIONS } from './questions.js';

export const MIN_PLAYERS = 3, MAX_PLAYERS = 10, MAX_CPU = 5;
export const MAX_NAME = 10, MAX_WORD = 16, MAX_QUESTION = 30;
export const ROUNDS = [1, 3];
export const MIN_GAP = 3; // 数字どうしは必ずこれだけ離す。53と54のような、運だけの並びをなくす
/** 1枚出すたびの演出（ミリ秒）。この間は次のカードを出せない。 */
export const DRAMA = { safe: 2800, miss: 4600 };
export const dramaOf = (last) => (last.ok ? DRAMA.safe : DRAMA.miss);

export const isCpu = (id) => id.startsWith('CPU-');
/** 人数が多いほど間違えやすいので、ハートも増やす。 */
export const heartsFor = (count, easy) => Math.max(2, count - 2) + (easy ? 2 : 0);
/** 数字だけの言葉は反則。 */
export const isNumber = (text) => /^[\d\s.,、。%約点〇一二三四五六七八九十百]+$/u.test(text.normalize('NFKC'));

const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const now = () => Date.now() / 1000;

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → WORD → PLAY → RESULT →（くり返し）→ GAME_OVER
  players: {},    // id -> { no, name }。no は画面に出してよい番号
  nextNo: 1,
  options: { rounds: 3, easy: false },
  round: 0, question: null, used: [],
  hearts: 0, maxHearts: 0,
  cards: {},      // id -> { number, feel, word, state }。state は hand（手元）/ ok / early（早すぎた）/ passed（飛ばされた）/ left（出せなかった）
  last: null, seq: 0, busyUntil: 0, // 直前に出したカード
  cpuAt: null,    // 次にCPUが出す時刻
  missed: 0, history: [],
  usedAt: 0,
});

const inHand = (room) => Object.entries(room.cards).filter(([, c]) => c.state === 'hand');

/** 届いた操作。部屋を変えたら true。here は、いまつながっている人の id（CPUを含む）。 */
export function handle(room, who, type, data, { host, here }) {
  if (host) return lead(room, type, data, here);
  if (type === 'JOIN') return join(room, who, data, here);
  if (type === 'WORD') return say(room, who, data, here);
  if (type === 'PLAY') return play(room, who);
  return false;
}

function join(room, who, { name }, here) {
  const words = clean(name, MAX_NAME);
  if (!words) return false;
  if (room.players[who]) { room.players[who].name = words; return true; }
  if (here.filter((id) => room.players[id]).length >= MAX_PLAYERS) return false;
  addPlayer(room, who, words); // 途中参加の人には、次の回から数字を配る
  return true;
}

function addPlayer(room, id, name) { room.players[id] = { no: room.nextNo++, name }; }

/** 言葉を決める。出すまでは何度でも言いかえられる。 */
function say(room, who, { text }, here) {
  const word = clean(text, MAX_WORD), card = room.cards[who];
  if (!['WORD', 'PLAY'].includes(room.phase) || card?.state !== 'hand' || !word || isNumber(word)) return false;
  card.word = word;
  if (room.phase === 'WORD' && Object.entries(room.cards).every(([id, c]) => c.word || !here.includes(id))) open(room);
  return true;
}

/** 親機だけの操作。 */
function lead(room, type, data, here) {
  const { phase } = room;
  switch (type) {
    case 'OPTIONS': {
      if (phase !== 'LOBBY') return false;
      const { rounds, easy } = { ...room.options, ...data };
      if (!ROUNDS.includes(rounds)) return false;
      room.options = { rounds, easy: !!easy };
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
      const hearts = heartsFor(present.length, room.options.easy);
      Object.assign(room, { round: 0, history: [], hearts, maxHearts: hearts });
      return deal(room, here);
    }
    case 'SKIP': // お題を変える。数字も配り直す
      if (phase !== 'WORD') return false;
      room.round--;
      return deal(room, here, clean(data.question, MAX_QUESTION));
    case 'OPEN': return phase === 'WORD' && open(room); // 言葉がまだの人は、口で伝える
    case 'PLAY_FOR': { // スマホが切れた人の代わりに出す
      const [id] = Object.entries(room.players).find(([, p]) => p.no === data.no) ?? [];
      return play(room, id);
    }
    case 'TICK': // CPUの番が来たかは、ここで確かめる
      if (phase !== 'PLAY' || !room.cpuAt || now() < room.cpuAt) return false;
      return play(room, nextCpu(room)?.[0]);
    case 'NEXT':
      if (phase !== 'RESULT') return false;
      if (room.hearts > 0 && room.round < room.options.rounds) return here.filter((id) => room.players[id]).length >= 2 && deal(room, here, clean(data.question, MAX_QUESTION));
      room.phase = 'GAME_OVER';
      return true;
    case 'RESET':
      if (phase === 'LOBBY') return false;
      Object.assign(room, { phase: 'LOBBY', round: 0, question: null, cards: {}, last: null, cpuAt: null, history: [] });
      return true;
  }
  return false;
}

/** 1〜100から、MIN_GAP 以上離れた数字を選ぶ。詰めた範囲で選んでから、間を広げる。 */
export function drawNumbers(count) {
  const pool = Array.from({ length: 100 - (count - 1) * (MIN_GAP - 1) }, (_, i) => i + 1);
  const chosen = mix(pool).slice(0, count).sort((a, b) => a - b);
  return mix(chosen.map((n, i) => n + i * (MIN_GAP - 1)));
}

function deal(room, here, own) {
  let question = own && { text: own, low: '', high: '', words: PLAIN_WORDS };
  if (!question) {
    let left = QUESTIONS.filter((q) => !room.used.includes(q.text));
    if (!left.length) { room.used = []; left = QUESTIONS; }
    question = pick(left);
    room.used.push(question.text);
  }
  const ids = Object.keys(room.players).filter((id) => here.includes(id));
  const numbers = drawNumbers(ids.length), taken = new Set();
  room.cards = Object.fromEntries(ids.map((id, i) => {
    const number = numbers[i];
    let word = null;
    if (isCpu(id)) {
      const near = question.words.filter(([w]) => !taken.has(w)).sort((a, b) => Math.abs(a[1] - number) - Math.abs(b[1] - number));
      word = near[0][0];
      taken.add(word);
    }
    // CPUは自分の数字を少しずれて感じる。だから、たまに順番を間違える
    return [id, { number, feel: number + Math.random() * 10 - 5, word, state: 'hand' }];
  }));
  const { text, low, high } = question;
  Object.assign(room, { phase: 'WORD', question: { text, low, high }, last: null, missed: 0, busyUntil: 0, cpuAt: null });
  room.round++;
  return true;
}

function open(room) {
  room.phase = 'PLAY';
  scheduleCpu(room, 14);
  return true;
}

const nextCpu = (room) => inHand(room).filter(([id]) => isCpu(id)).sort((a, b) => a[1].feel - b[1].feel)[0];

/** CPUは、前の数字から離れているほど長く待つ。人が2人以上いるときは、話し合えるようにゆっくり待つ。 */
function scheduleCpu(room, base) {
  const cpu = nextCpu(room);
  const people = Object.keys(room.cards).filter((id) => !isCpu(id)).length;
  const gap = cpu ? Math.max(0, cpu[1].feel - (room.last?.number ?? 0)) : 0;
  room.cpuAt = cpu ? Math.max(now(), room.busyUntil) + (base + gap * 0.25) * (people > 1 ? 3 : 1) : null;
}

function play(room, id) {
  const card = room.cards[id];
  if (room.phase !== 'PLAY' || card?.state !== 'hand' || now() < room.busyUntil) return false;
  const passed = inHand(room).filter(([, c]) => c.number < card.number).map(([, c]) => c);
  const ok = !passed.length;
  card.state = ok ? 'ok' : 'early';
  for (const c of passed) c.state = 'passed';
  if (!ok) { room.hearts--; room.missed++; }
  const noOf = (c) => room.players[Object.keys(room.cards).find((key) => room.cards[key] === c)].no;
  room.last = { seq: ++room.seq, no: noOf(card), number: card.number, word: card.word, ok, passed: passed.sort((a, b) => a.number - b.number).map((c) => ({ no: noOf(c), number: c.number })) };
  room.busyUntil = now() + dramaOf(room.last) / 1000;

  const rest = inHand(room);
  if (room.hearts <= 0 || rest.length <= 1) { // 最後の1枚は必ず合うので、出したことにする
    for (const [, c] of rest) c.state = room.hearts > 0 ? 'ok' : 'left';
    finish(room);
  } else scheduleCpu(room, 6);
  return true;
}

function finish(room) {
  const healed = !room.missed && room.hearts < room.maxHearts && room.round < room.options.rounds;
  if (healed) room.hearts++;
  room.history.push({ text: room.question.text, missed: room.missed, healed });
  Object.assign(room, { phase: 'RESULT', cpuAt: null });
}

function mix(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** その人に見せる状態。手元の数字は本人だけ、言葉は全員そろうまで誰にも送らない。 */
export function viewFor(room, who, { host, here }) {
  const { phase, players, options, round, question, hearts, maxHearts, history, last, cards } = room;
  const me = players[who], mine = cards[who];
  return {
    phase, options, round, question, hearts, maxHearts, history, last,
    players: Object.entries(players).map(([id, p]) => {
      const card = cards[id];
      return {
        no: p.no, name: p.name, cpu: isCpu(id), online: here.includes(id),
        card: card ? { ready: !!card.word, word: phase === 'WORD' ? null : card.word, state: card.state, number: card.state === 'hand' ? null : card.number } : null,
      };
    }),
    me: me ? { no: me.no, number: mine?.number ?? null, word: mine?.word ?? null } : null,
    cpuIn: host && phase === 'PLAY' && room.cpuAt ? Math.max(0, room.cpuAt - now()) : null,
  };
}
