/** 「ねこだまし」のルール。画面も通信も知らない純粋な部分。乱数だけ外から渡せる。 */
export const RULES = { hp: 3, fish: 5, boxes: 8, bombs: 3, bonus: 3, wins: 2 };

/** 裏の手。when: 'turn'=自分の番に使う / 'reply'=箱を渡されたときに使う */
export const TRICKS = {
  nail: { name: 'くぎづけ', when: 'turn', text: '渡した箱を、つき返せなくする' },
  free: { name: '魚にがし', when: 'turn', text: '相手の魚を1匹、海へ逃がす' },
  again: { name: 'もう一番', when: 'turn', text: 'この番のあと、もう一度自分の番' },
  peek: { name: 'のぞき返し', when: 'reply', text: '渡された箱を、自分ものぞく' },
  guard: { name: 'なべのふた', when: 'reply', text: 'かぶってから箱を開ける。ドカンでも平気' },
  toss: { name: 'ポイ捨て', when: 'reply', text: '渡された箱を、だれも開けずに捨てる' },
};

const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function dealTricks(rnd = Math.random) {
  for (;;) {
    const t = shuffle(Object.keys(TRICKS), rnd).slice(0, 3);
    if (new Set(t.map((k) => TRICKS[k].when)).size === 2) return t;
  }
}

const freshRow = (rnd) => shuffle(Array.from({ length: RULES.boxes }, (_, i) => (i < RULES.bombs ? 'bomb' : 'fish')), rnd);

/** 目の前の箱も含めた残り。ここだけは全員に見せてよい */
export const left = (s) => ({ n: s.row.length + 1, b: s.row.concat(s.box).filter((c) => c === 'bomb').length });

export function newGame({ first = 0, tricks = [null, null] } = {}, rnd = Math.random) {
  const row = freshRow(rnd);
  return { hp: [RULES.hp, RULES.hp], fish: [0, 0], turn: first, phase: 'TURN', box: row.pop(), row, tricks: [...tricks], used: [false, false], nailed: false, again: false, winner: null };
}

/** 今、動ける人 */
export const actor = (s) => (s.phase === 'TURN' ? s.turn : s.phase === 'REPLY' ? 1 - s.turn : null);

export function legal(s) {
  const p = actor(s);
  if (p === null) return [];
  const out = s.phase === 'TURN' ? ['open', 'pass'] : s.nailed ? ['open'] : ['open', 'push'];
  const t = s.tricks[p];
  if (t && !s.used[p]) {
    if (t === 'nail' && s.phase === 'TURN') out.push('nail');
    else if (t === 'free' && s.phase === 'TURN' && s.fish[1 - p] > 0) out.push('free');
    else if (t === 'again' && s.phase === 'TURN' && !s.again) out.push('again');
    else if (TRICKS[t].when === 'reply' && s.phase === 'REPLY') out.push(t);
  }
  return out;
}

function nextBox(s, rnd) {
  s.nailed = false;
  if (s.again) s.again = false; else s.turn = 1 - s.turn;
  s.phase = 'TURN';
  const redeal = new Set(s.row).size < 2; // 残りが全部同じなら、読み合いにならないので並べなおす
  if (redeal) s.row = freshRow(rnd);
  s.box = s.row.pop();
  return redeal;
}

function open(s, who, gain, rnd, safe = false) {
  const content = s.box, e = { type: 'opened', who, content, gain: content === 'fish' ? gain : 0 };
  if (content === 'bomb') s.hp[who] -= safe ? 0 : 1; else s.fish[who] = Math.min(RULES.fish, s.fish[who] + gain);
  if (s.hp[who] <= 0) s.winner = 1 - who; else if (s.fish[who] >= RULES.fish) s.winner = who;
  if (s.winner !== null) s.phase = 'OVER'; else e.redeal = nextBox(s, rnd);
  return e;
}

/** 1手進めて、起きたことを返す。s は書きかわる。 */
export function step(s, act, rnd = Math.random) {
  if (!legal(s).includes(act)) throw new Error(`できない手: ${act}`);
  const p = actor(s);
  if (act === 'open') return open(s, p, 1, rnd);
  if (act === 'push') return { ...open(s, s.turn, RULES.bonus, rnd), pushed: true };
  if (act === 'pass') { s.phase = 'REPLY'; return { type: 'passed', who: p }; }
  s.used[p] = true;
  const e = { type: 'trick', who: p, trick: act };
  if (act === 'nail') { s.nailed = true; s.phase = 'REPLY'; }
  if (act === 'again') s.again = true;
  if (act === 'free') s.fish[1 - p]--;
  if (act === 'peek') e.content = s.box;
  if (act === 'guard') return { ...open(s, p, 1, rnd, true), guard: true };
  if (act === 'toss') { e.content = s.box; e.redeal = nextBox(s, rnd); }
  return e;
}
