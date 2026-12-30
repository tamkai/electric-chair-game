/**
 * 「うちの商店街」のルール。画面も通信も知らない純粋な部分。乱数だけ外から渡せる。
 *
 * 1日 = 全員が1回ずつ動く → 夕方に全員が同時に、こっそり株を1つ買う。
 * 3日目と6日目の夜は寄り合い（競り → 交渉）。9日で終わり、最後に株を公開する。
 */
export const RULES = {
  days: 9, meetings: [3, 6], cash: 500, lap: 150, maxLevel: 4,
  fee: 0.5,          // 代金 = 値段 × 段階 × fee
  street: 1.5,         // 同じ通りをそろえたときの倍率
  stockBase: 20, stockRate: 1 / 8, // 株価 = 基本 + 店の価値 × 割合
  gift: 30, guess: 150, cat: 40,
};

export const STREETS = [
  { name: 'さくら通り', price: 80 }, { name: 'わかば通り', price: 90 },
  { name: 'みなと通り', price: 100 }, { name: 'もみじ通り', price: 110 },
];
const SHOP_NAMES = [['だんご屋', 'だがし屋', 'おもちゃ屋'], ['八百屋', 'パン屋', 'お茶屋'], ['魚屋', 'すし屋', '氷屋'], ['肉屋', 'そば屋', '喫茶店']];
const CORNERS = [
  { kind: 'station', name: '駅' }, { kind: 'lottery', name: '福引所' },
  { kind: 'gossip', name: '井戸端' }, { kind: 'shrine', name: '神社' },
];
/** 16マス。角4つと、通り4本 × 店3つ */
export const BOARD = CORNERS.flatMap((c, k) => [c, ...SHOP_NAMES[k].map((name) => ({ kind: 'lot', name, street: k, price: STREETS[k].price }))]);
export const LOTS = BOARD.flatMap((b, i) => (b.kind === 'lot' ? [i] : []));
export const streetLots = (k) => LOTS.filter((i) => BOARD[i].street === k);

const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

export function newGame(n = 4, rnd = Math.random) {
  return {
    n, day: 1, turn: 0, done: 0, phase: 'ROLL', dice: null, offers: {}, waiting: [],
    pos: Array(n).fill(0), cash: Array(n).fill(RULES.cash),
    lots: Object.fromEntries(LOTS.map((i) => [i, { owner: null, level: 0 }])),
    stock: Array.from({ length: n }, () => Array(n).fill(0)), // stock[持ち主][だれの店] 。最後まで本人だけが知る
    paid: Array(n).fill(0),
    free: [],            // タダ券 { holder, owner }
    cat: null,           // 招き猫の持ち主
    auction: null, picks: {}, result: null,
    seed: rnd(),
  };
}

export const fullStreet = (s, k) => { const o = s.lots[streetLots(k)[0]].owner; return o !== null && streetLots(k).every((i) => s.lots[i].owner === o); };
const times = (s, i) => (fullStreet(s, BOARD[i].street) ? RULES.street : 1);
export const valueOf = (s, i) => BOARD[i].price * s.lots[i].level * times(s, i);
export const feeOf = (s, i) => Math.round(BOARD[i].price * s.lots[i].level * RULES.fee * times(s, i) / 10) * 10 + (s.cat === s.lots[i].owner && s.cat !== null ? RULES.cat : 0);
export const lotsOf = (s, p) => LOTS.filter((i) => s.lots[i].owner === p);
export const shopValue = (s, p) => lotsOf(s, p).reduce((a, i) => a + valueOf(s, i), 0);
export const stockPrice = (s, q) => Math.round((RULES.stockBase + shopValue(s, q) * RULES.stockRate) / 5) * 5;
/** みんなに見えている財産。株は入らない */
export const openWorth = (s, p) => s.cash[p] + shopValue(s, p);
export const stockWorth = (s, p) => s.stock[p].reduce((a, k, q) => a + k * stockPrice(s, q), 0);
export const sold = (s, q) => s.stock.reduce((a, row) => a + row[q], 0);

/** サイコロ2つのどちらかを選ぶ。ゾロ目なら1〜6のどれでも */
export const steps = (dice) => (dice[0] === dice[1] ? [1, 2, 3, 4, 5, 6] : [...dice].sort());
export const dest = (s, k, p = s.turn) => (s.pos[p] + k) % BOARD.length;
export const hasFree = (s, holder, owner) => s.free.some((f) => f.holder === holder && f.owner === owner);
/** その番の人が、そのマスで払う額 */
export function bill(s, i, p = s.turn) {
  const l = s.lots[i];
  if (!l || l.owner === null || l.owner === p) return 0;
  return hasFree(s, p, l.owner) ? 0 : Math.round(feeOf(s, i) * (s.offers[l.owner] ?? 1) / 10) * 10;
}

function grow(s, i, ev) {
  if (s.lots[i].level >= RULES.maxLevel) return;
  s.lots[i].level++;
  ev.push({ type: 'grow', at: i, level: s.lots[i].level });
}
function own(s, i, p, ev) {
  const before = fullStreet(s, BOARD[i].street);
  s.lots[i].owner = p; s.lots[i].level ||= 1;
  if (!before && fullStreet(s, BOARD[i].street)) {
    ev.push({ type: 'arcade', street: BOARD[i].street, who: p });
    for (const j of streetLots(BOARD[i].street)) grow(s, j, ev); // そろった勢いで3軒とも育つ
  }
}

function endTurn(s) {
  s.dice = null; s.offers = {}; s.waiting = [];
  if (++s.done < s.n) { s.turn = (s.turn + 1) % s.n; s.phase = 'ROLL'; }
  else { s.phase = 'STOCK'; s.picks = {}; }
}

/** 全員ぶんそろったら株を渡して、次の日へ */
function closeDay(s, ev, rnd) {
  const bought = Array(s.n).fill(0);
  for (let p = 0; p < s.n; p++) {
    const q = s.picks[p];
    if (q === null) continue;
    s.picks[p] = { q, price: stockPrice(s, q) };
  }
  for (let p = 0; p < s.n; p++) if (s.picks[p]) { const { q, price } = s.picks[p]; s.stock[p][q]++; s.cash[p] -= price; s.paid[p] += price; bought[q]++; }
  s.picks = {};
  ev.push({ type: 'stocks', bought }); // だれが買ったかは言わない
  if (RULES.meetings.includes(s.day)) {
    const free = LOTS.filter((i) => s.lots[i].owner === null);
    const item = free.length ? pick(free, rnd) : s.cat === null ? 'cat' : null;
    if (item !== null) { s.auction = { item, bid: 0, who: null }; s.phase = 'AUCTION'; ev.push({ type: 'auction', item }); } else s.phase = 'TALK';
  } else nextDay(s, ev);
}
function nextDay(s, ev) {
  s.auction = null;
  if (s.day >= RULES.days) { s.phase = 'GUESS'; s.picks = {}; return; }
  s.day++; s.done = 0; s.turn = (s.day - 1) % s.n; s.phase = 'ROLL'; // 先に動く人は毎日ずれる
  ev.push({ type: 'day', day: s.day });
}

export const canBuyStock = (s, p, q) => p !== q && s.cash[p] >= stockPrice(s, q);

/** 取引。give / get は { lots: [], cash: 0, free: 0 } 。free は「自分の店に1回タダ」 */
export function canTrade(s, a, b, give, get) {
  const ok = (p, x) => x.cash >= 0 && s.cash[p] >= x.cash && x.lots.every((i) => s.lots[i].owner === p);
  const any = [give, get].some((x) => x.lots.length || x.cash || x.free);
  return a !== b && any && !(give.cash && get.cash) && ok(a, give) && ok(b, get);
}
export function trade(s, a, b, give, get) {
  if (!canTrade(s, a, b, give, get)) throw new Error('できない取引');
  const ev = [{ type: 'trade', a, b, give, get }];
  s.cash[a] += get.cash - give.cash; s.cash[b] += give.cash - get.cash;
  for (const i of give.lots) own(s, i, b, ev);
  for (const i of get.lots) own(s, i, a, ev);
  if (give.free) s.free.push({ holder: b, owner: a });
  if (get.free) s.free.push({ holder: a, owner: b });
  return ev;
}

/** 1手進めて、起きたことを返す。s は書きかわる */
export function step(s, act, rnd = Math.random) {
  const ev = [], p = s.turn, bad = (m) => { throw new Error(`${m}: ${JSON.stringify(act)} (${s.phase})`); };
  if (act.type === 'roll') {
    if (s.phase !== 'ROLL') bad('振れない');
    s.dice = [1 + Math.floor(rnd() * 6), 1 + Math.floor(rnd() * 6)];
    s.waiting = [...new Set(steps(s.dice).map((k) => s.lots[dest(s, k)]?.owner).filter((o) => o != null && o !== p && !hasFree(s, p, o)))];
    s.phase = s.waiting.length ? 'CALL' : 'MOVE';
    ev.push({ type: 'rolled', who: p, dice: s.dice });
  } else if (act.type === 'call') { // 店主の呼び込み。rate: 1=定価 / 0.5=半額
    if (s.phase !== 'CALL' || !s.waiting.includes(act.who) || ![1, 0.5].includes(act.rate)) bad('呼び込めない');
    s.offers[act.who] = act.rate; s.waiting = s.waiting.filter((w) => w !== act.who);
    if (!s.waiting.length) s.phase = 'MOVE';
  } else if (act.type === 'move') {
    if (s.phase !== 'MOVE' || !steps(s.dice).includes(act.k)) bad('進めない');
    const from = s.pos[p], at = dest(s, act.k), tile = BOARD[at], l = s.lots[at];
    s.pos[p] = at;
    ev.push({ type: 'moved', who: p, from, k: act.k, at });
    if (from + act.k >= BOARD.length) { s.cash[p] += RULES.lap; ev.push({ type: 'lap', who: p, sum: RULES.lap }); }
    if (l) {
      if (l.owner === null) { if (s.cash[p] >= tile.price) { s.phase = 'BUY'; return ev; } ev.push({ type: 'poor', who: p, at }); }
      else if (l.owner === p) { ev.push({ type: 'own', who: p, at }); grow(s, at, ev); }
      else {
        const sum = bill(s, at), used = hasFree(s, p, l.owner);
        if (used) s.free.splice(s.free.findIndex((f) => f.holder === p && f.owner === l.owner), 1);
        s.cash[p] -= sum; s.cash[l.owner] += sum;
        ev.push({ type: 'paid', who: p, to: l.owner, at, sum, used, rate: s.offers[l.owner] ?? 1 });
        grow(s, at, ev);
      }
    } else if (tile.kind === 'lottery') {
      const prize = pick(['100', '50', '50', 'grow', 'ticket'], rnd);
      const mine = lotsOf(s, p).filter((i) => s.lots[i].level < RULES.maxLevel);
      if (prize === 'grow' && mine.length) { const i = pick(mine, rnd); ev.push({ type: 'lottery', who: p, prize, at: i }); grow(s, i, ev); }
      else if (prize === 'ticket') { const q = pick([...Array(s.n).keys()].filter((q) => q !== p), rnd); s.free.push({ holder: p, owner: q }); ev.push({ type: 'lottery', who: p, prize, owner: q }); }
      else { const sum = prize === 'grow' ? 50 : +prize; s.cash[p] += sum; ev.push({ type: 'lottery', who: p, prize: 'cash', sum }); }
    } else if (tile.kind === 'shrine') {
      for (let q = 0; q < s.n; q++) if (q !== p) { s.cash[q] -= RULES.gift; s.cash[p] += RULES.gift; }
      ev.push({ type: 'shrine', who: p, sum: RULES.gift });
    } else if (tile.kind === 'gossip') { s.phase = 'PEEK'; return ev; }
    endTurn(s);
  } else if (act.type === 'buy') {
    if (s.phase !== 'BUY') bad('買えない');
    const at = s.pos[p];
    if (act.yes) { s.cash[p] -= BOARD[at].price; ev.push({ type: 'bought', who: p, at }); own(s, at, p, ev); } else ev.push({ type: 'pass', who: p, at });
    endTurn(s);
  } else if (act.type === 'peek') {
    if (s.phase !== 'PEEK' || act.q === p) bad('のぞけない');
    ev.push({ type: 'peek', who: p, q: act.q, stock: [...s.stock[act.q]] }); // stock は本人にだけ見せる
    endTurn(s);
  } else if (act.type === 'stock') {
    if (s.phase !== 'STOCK' || act.who in s.picks || (act.q !== null && !canBuyStock(s, act.who, act.q))) bad('株を買えない');
    s.picks[act.who] = act.q;
    if (Object.keys(s.picks).length === s.n) closeDay(s, ev, rnd);
  } else if (act.type === 'bid') {
    if (s.phase !== 'AUCTION' || act.sum <= s.auction.bid || act.sum > s.cash[act.who]) bad('せれない');
    s.auction.bid = act.sum; s.auction.who = act.who;
  } else if (act.type === 'hammer') {
    if (s.phase !== 'AUCTION') bad('競りの外');
    const { item, bid, who } = s.auction;
    ev.push({ type: 'hammer', item, sum: bid, who });
    if (who !== null) { s.cash[who] -= bid; if (item === 'cat') s.cat = who; else own(s, item, who, ev); }
    s.auction = null; s.phase = 'TALK';
  } else if (act.type === 'trade') {
    if (s.phase !== 'TALK') bad('交渉の時間ではない');
    ev.push(...trade(s, act.a, act.b, act.give, act.get));
  } else if (act.type === 'endTalk') {
    if (s.phase !== 'TALK') bad('交渉の時間ではない');
    nextDay(s, ev);
  } else if (act.type === 'guess') { // 自分の店の株をいちばん持っている人を当てる。q=null は「だれもいない」
    if (s.phase !== 'GUESS' || act.who in s.picks || act.q === act.who) bad('当てられない');
    s.picks[act.who] = act.q;
    if (Object.keys(s.picks).length === s.n) finish(s, ev);
  } else bad('知らない手');
  return ev;
}

/** その人の店の大株主（並んだら全員）。だれも持っていなければ [] */
export function topHolders(s, q) {
  const k = Math.max(...s.stock.map((r) => r[q]));
  return k ? s.stock.flatMap((r, p) => (r[q] === k ? [p] : [])) : [];
}
function finish(s, ev) {
  s.result = Array.from({ length: s.n }, (_, p) => {
    const top = topHolders(s, p), hit = s.picks[p] === null ? !top.length : top.includes(s.picks[p]);
    const open = openWorth(s, p), stock = stockWorth(s, p);
    return { who: p, cash: s.cash[p], shops: shopValue(s, p), open, guess: s.picks[p], hit, bonus: hit ? RULES.guess : 0, stock, total: open + stock + (hit ? RULES.guess : 0) };
  });
  s.phase = 'OVER';
  ev.push({ type: 'over', result: s.result });
}
