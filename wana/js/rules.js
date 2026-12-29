/**
 * 罠の一本道のルール。画面のことは知らない。
 * マスは 1〜SIZE-1、SIZE がゴール。プレイヤーは 0 と 1。罠の位置 0 は「もうない」。
 */
export const RULES = { size: 13, hp: 5, trap: 2, goal: 1, fold: 1, bluff: 1, spot: 4, miss: 1, heal: 1, slow: 2, doubles: 2, traps: 2, wins: 2 };

/** timing: turn=自分の番に使う / react=相手がマスを選んだときに使う / auto=条件がそろうと勝手に出る */
export const HANDS = {
  medicine: { name: '毒を薬に', timing: 'auto', text: '自分の罠を踏むと、ダメージを受けずに1回復する。「倍！」なら2回復。' },
  shift: { name: '罠ずらし', timing: 'turn', text: '自分の罠を1つ、コマより先の好きなマスへこっそり動かす。通りすぎた罠も動かせる。' },
  spot: { name: '見破り', timing: 'turn', text: '罠があると思うマスを指さす。当たれば罠を消して相手に4ダメージ、外れたら自分に1ダメージ。' },
  tie: { name: '道連れ', timing: 'auto', text: '罠を踏んでダメージを受けると、相手も半分のダメージを受ける。' },
  shackle: { name: '足かせ', timing: 'turn', text: '次の相手の番は、2マスまでしか進めない。' },
  peek: { name: 'のぞき見', timing: 'turn', text: 'コマより先にある相手の罠のうち、すべてを見る。見たことは相手に伝わる。' },
  stop: { name: '待った', timing: 'react', text: '相手が選んだマスを1度だけ止めて、別のマスを選び直させる。ゴールは止められない。' },
  counter: { name: '倍返し', timing: 'auto', text: '「倍！」に乗って罠を踏んだら、そのダメージを相手が受ける。罠がなければ、相手は2ダメージ。' },
};
export const HAND_IDS = Object.keys(HANDS);

export function newRound({ traps, hands, first, rules = RULES }) {
  return {
    rules, pos: 0, turn: first, phase: 'MOVE', target: 0, doubled: false, limit: 0, banned: 0,
    hp: [rules.hp, rules.hp], doubles: [rules.doubles, rules.doubles],
    traps: [[...traps[0]], [...traps[1]]], hand: [...hands], used: [false, false], known: [[], []], winner: -1, by: '',
  };
}

export const copy = (s) => ({
  ...s, hp: [...s.hp], doubles: [...s.doubles], traps: [[...s.traps[0]], [...s.traps[1]]],
  hand: [...s.hand], used: [...s.used], known: s.known.map((x) => x && [...x]),
});

/** その人に見せてよいものだけの状態。相手の罠と裏の手は消す。 */
export function viewFor(s, p) {
  const v = copy(s), q = 1 - p;
  v.traps[q] = null;
  v.hand[q] = null;
  v.used[q] = null;
  v.known[q] = null;
  return v;
}

/** いま行動する人。REACT だけは番でないほう。 */
export const actor = (s) => (s.phase === 'REACT' ? 1 - s.turn : s.turn);

/** 進めるマス。待ったで止められたマスも含む。 */
export function steps(s) {
  const out = [];
  for (let k = 1; k <= (s.limit || 3) && s.pos + k <= s.rules.size; k++) out.push(s.pos + k);
  return out;
}

export function legal(s) {
  const { size } = s.rules, out = [], handOf = s.hand[s.turn], used = s.used[s.turn];
  if (s.phase === 'REACT') {
    const you = 1 - s.turn;
    out.push({ type: 'pass' });
    if (s.doubles[you] > 0) out.push({ type: 'double' });
    if (s.hand[you] === 'stop' && !s.used[you] && steps(s).length > 1) out.push({ type: 'stop' });
    return out;
  }
  if (s.phase === 'ANSWER') return s.hp[s.turn] > s.rules.fold ? [{ type: 'accept' }, { type: 'fold' }] : [{ type: 'accept' }];
  if (s.phase !== 'MOVE') return out;
  for (const to of steps(s)) if (to !== s.banned) out.push({ type: 'move', to });
  if (used) return out;
  if (handOf === 'shackle') out.push({ type: 'shackle' });
  if (handOf === 'peek') out.push({ type: 'peek' });
  if (handOf === 'spot') for (let at = s.pos + 1; at < size; at++) if (!s.traps[s.turn].includes(at)) out.push({ type: 'spot', at });
  if (handOf === 'shift') s.traps[s.turn].forEach((from, i, all) => {
    if (from) for (let to = s.pos + 1; to < size; to++) if (!all.includes(to)) out.push({ type: 'shift', from, to });
  });
  return out;
}

function hurt(s, p, n) { s.hp[p] -= n; }

function finish(s, by, tieWinner) {
  const [a, b] = s.hp;
  s.phase = 'OVER';
  s.by = by;
  s.winner = a === b || (a <= 0 && b <= 0) ? tieWinner : a > b ? 0 : 1;
}

function land(s, say) {
  const me = s.turn, you = 1 - me, r = s.rules, n = r.trap * (s.doubled ? 2 : 1);
  const mine = s.traps[me].indexOf(s.target), theirs = s.traps[you].indexOf(s.target);
  s.pos = s.target;
  if (mine < 0 && theirs < 0) {
    const angry = s.doubled && !s.used[me] && s.hand[me] === 'counter', loss = !s.doubled ? 0 : angry ? r.trap : r.bluff;
    if (angry) s.used[me] = true;
    hurt(s, you, loss);
    say({ type: 'safe', p: me, at: s.pos, doubled: s.doubled, loss, effect: angry ? 'counter' : '' });
  } else {
    if (mine >= 0) s.traps[me][mine] = 0;
    if (theirs >= 0) s.traps[you][theirs] = 0;
    const ready = !s.used[me] && s.hand[me];
    let effect = '';
    if (mine >= 0 && ready === 'medicine') { effect = 'medicine'; s.hp[me] += r.heal * (s.doubled ? 2 : 1); }
    else if (s.doubled && ready === 'counter') { effect = 'counter'; hurt(s, you, n); }
    else {
      hurt(s, me, n);
      if (ready === 'tie') { effect = 'tie'; hurt(s, you, n / 2); }
    }
    if (effect) s.used[me] = true;
    say({ type: 'trap', p: me, at: s.pos, n, mine: mine >= 0, theirs: theirs >= 0, doubled: s.doubled, effect });
  }
  next(s, me);
}

function next(s, me) {
  if (s.hp[0] <= 0 || s.hp[1] <= 0) return finish(s, 'ko', 1 - me);
  s.turn = 1 - s.turn;
  s.phase = 'MOVE';
  s.limit = s.shackle ? s.rules.slow : 0;
  s.shackle = false;
  s.banned = 0;
  s.doubled = false;
}

/**
 * s を1手進める（s を書きかえる）。say には2人に見せてよい出来事だけを渡す。
 * のぞき見の結果と罠ずらしは秘密なので、say には出さない。
 */
export function step(s, a, say = () => {}) {
  const me = s.turn, you = 1 - me, r = s.rules;
  switch (a.type) {
    case 'move':
      s.target = a.to;
      say({ type: 'move', p: me, from: s.pos, to: a.to });
      if (a.to === r.size) {
        s.pos = a.to;
        hurt(s, you, r.goal);
        say({ type: 'goal', p: me, n: r.goal });
        finish(s, 'goal', me);
      } else s.phase = 'REACT';
      break;
    case 'stop': s.used[you] = true; s.banned = s.target; s.phase = 'MOVE'; say({ type: 'stop', p: you, at: s.target }); break;
    case 'pass': say({ type: 'pass', p: you }); land(s, say); break;
    case 'double':
      s.doubles[you]--;
      s.doubled = true;
      s.phase = 'ANSWER';
      say({ type: 'double', p: you });
      break;
    case 'accept': say({ type: 'accept', p: me }); land(s, say); break;
    case 'fold':
      hurt(s, me, r.fold);
      s.pos = s.target;
      say({ type: 'fold', p: me, at: s.pos, n: r.fold });
      next(s, me);
      break;
    case 'shackle': s.used[me] = true; s.shackle = true; say({ type: 'shackle', p: me }); break;
    case 'peek': {
      const ahead = s.traps[you].filter((x) => x > s.pos);
      s.used[me] = true;
      s.known[me] = ahead.sort((x, y) => x - y);
      say({ type: 'peek', p: me });
      break;
    }
    case 'spot': {
      const i = s.traps[you].indexOf(a.at), hit = i >= 0;
      s.used[me] = true;
      if (hit) { s.traps[you][i] = 0; hurt(s, you, r.spot); } else hurt(s, me, r.miss);
      say({ type: 'spot', p: me, at: a.at, hit, n: hit ? r.spot : r.miss });
      if (s.hp[0] <= 0 || s.hp[1] <= 0) finish(s, 'ko', me);
      break;
    }
    case 'shift':
      s.used[me] = true;
      s.traps[me][s.traps[me].indexOf(a.from)] = a.to;
      break;
  }
  return s;
}

export function pickPool(rng = Math.random, last = []) {
  const ids = HAND_IDS.filter((h) => !last.includes(h));
  const out = [];
  while (out.length < 3) out.push(ids.splice(Math.floor(rng() * ids.length), 1)[0]);
  return out;
}
