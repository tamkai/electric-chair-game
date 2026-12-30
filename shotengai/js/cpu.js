/**
 * CPUの考え方。ずるはしない: 自分の株と、みんなに見えている情報だけで決める。
 * （ほかの人の株は、売れた総数と、井戸端でのぞいた分しか知らない）
 */
import { BOARD, LOTS, RULES, bill, canBuyStock, canTrade, dest, feeOf, fullStreet, lotsOf, stockPrice, steps, trade, valueOf } from './rules.js';

const clone = (s) => ({ ...s, pos: [...s.pos], cash: [...s.cash], lots: Object.fromEntries(LOTS.map((i) => [i, { ...s.lots[i] }])), free: [...s.free], offers: { ...s.offers } });
const VISIT = 0.075; // 1人が1回動くとき、ある店に止まるおよその割合

/** 残りの日数もふまえた、見えている財産 */
function outlook(s, p) {
  const left = Math.max(0, RULES.days - s.day + (s.n - s.done) / s.n), visits = left * (s.n - 1) * VISIT;
  let v = s.cash[p];
  for (const i of lotsOf(s, p)) {
    const grown = Math.min(RULES.maxLevel - s.lots[i].level, left * s.n * VISIT), k = (s.lots[i].level + grown / 2) / s.lots[i].level;
    v += valueOf(s, i) + visits * feeOf(s, i) * k * 0.8 + BOARD[i].price * grown * 0.8;
    // 通りがそろいかけていれば、交渉の夢がある
    const mates = LOTS.filter((j) => j !== i && BOARD[j].street === BOARD[i].street && s.lots[j].owner === p).length;
    if (mates === 1) v += BOARD[i].price * 0.25;
  }
  v += s.free.filter((f) => f.holder === p).length * 25 - s.free.filter((f) => f.owner === p).length * 25;
  return v;
}

export class Cpu {
  /** rival: 他人の得をどれだけ嫌うか。eager: 競りや店への強気さ */
  constructor(me, { rival = 0.22, eager = 1 } = {}, rnd = Math.random) {
    this.me = me; this.rival = rival; this.eager = eager; this.rnd = rnd;
    this.fans = {};     // fans[人] = 自分の店を選んで来た回数（大株主を当てる手がかり）
    this.seen = {};     // 井戸端でのぞいた株
    this.refused = {};
  }
  /** 盤面の良さ。stocks=false なら、自分の株を忘れて考える */
  score(s, stocks = true) {
    let v = outlook(s, this.me);
    for (let q = 0; q < s.n; q++) if (q !== this.me) {
      v -= this.rival * outlook(s, q);
      if (stocks) v += s.stock[this.me][q] * stockPrice(s, q);
    }
    return v;
  }
  gain(s, change, stocks) { const t = clone(s); change(t); return this.score(t, stocks) - this.score(s, stocks); }

  /** そのマスに止まった場合の得 */
  land(s, i, p, stocks = true) {
    const tile = BOARD[i], l = s.lots[i];
    if (tile.kind === 'lot') return this.gain(s, (t) => {
      const u = t.lots[i];
      if (l.owner === null) { if (t.cash[p] >= tile.price) { t.cash[p] -= tile.price; u.owner = p; u.level = 1; } return; }
      if (l.owner !== p) { const b = bill(t, i, p); t.cash[p] -= b; t.cash[l.owner] += b; }
      u.level = Math.min(RULES.maxLevel, u.level + 1);
    }, stocks);
    const sign = p === this.me ? 1 : -this.rival;
    return sign * { station: 0, lottery: 55, gossip: 30, shrine: RULES.gift * (s.n - 1) }[tile.kind];
  }
  move(s) {
    const best = (stocks) => { let b = null; for (const k of steps(s.dice)) { const i = dest(s, k); let v = this.land(s, i, this.me, stocks) + (this.rnd() - 0.5) * 8; if (s.pos[this.me] + k >= BOARD.length) v += RULES.lap * 0.4; if (!b || v > b.v) b = { k, v, at: i }; } return b; };
    const a = best(true), b = best(false), o = s.lots[a.at]?.owner;
    // 株を忘れたら別の店を選んでいた = ひいき。せりふに出ることがある
    return { k: a.k, biased: a.k !== b.k && o != null && o !== this.me };
  }
  buy(s) { return this.land({ ...s }, s.pos[this.me], this.me) > -40; }

  /** 呼び込み。相手（番の人）が何を選びそうかを、見えている情報だけで読む */
  call(s) {
    const mover = s.turn, guess = new Cpu(mover, { rival: 0.22 }, () => 0.5);
    let best = null;
    for (const rate of [1, 0.5]) {
      const t = { ...s, offers: { ...s.offers, [this.me]: rate } };
      const opts = steps(s.dice).map((k) => dest(s, k)), w = opts.map((i) => Math.exp(guess.land(t, i, mover, false) / 25)), sum = w.reduce((a, b) => a + b);
      const v = opts.reduce((a, i, j) => a + (w[j] / sum) * this.land(t, i, mover), 0) + (this.rnd() - 0.5) * 6;
      if (!best || v > best.v + 4) best = { rate, v };
    }
    return best.rate;
  }
  stock(s) {
    let best = { q: null, v: 0 };
    for (let q = 0; q < s.n; q++) if (canBuyStock(s, this.me, q)) {
      const v = (outlook(s, q) - s.cash[q]) * RULES.stockRate * 1.15 + RULES.stockBase - stockPrice(s, q) + (this.rnd() - 0.3) * 30;
      if (v > best.v) best = { q, v };
    }
    // 店を買う・競りに出るお金は残す
    if (best.q !== null && s.cash[this.me] - stockPrice(s, best.q) < 60 && s.day < RULES.days - 1 && this.rnd() < 0.7) return null;
    return best.q;
  }
  /** 競りで出してよい上限 */
  limit(s) {
    const item = s.auction.item;
    const v = item === 'cat' ? this.gain(s, (t) => { t.cat = this.me; }) + 40 : this.gain(s, (t) => { t.lots[item].owner = this.me; t.lots[item].level = 1; });
    // 通りがそろう人に取られるくらいなら、少し無理をする
    let block = 0;
    if (item !== 'cat') for (let q = 0; q < s.n; q++) if (q !== this.me) { const t = clone(s); t.lots[item].owner = q; if (fullStreet(t, BOARD[item].street)) block = 50; }
    return Math.floor(Math.min(s.cash[this.me], (v + block) * this.eager * (0.75 + this.rnd() * 0.35)) / 10) * 10;
  }

  /** 取引の損得（自分から見て）。give は自分が出すもの */
  deal(s, b, give, get) {
    if (!canTrade(s, this.me, b, give, get)) return -Infinity;
    return this.gain(s, (t) => trade(t, this.me, b, give, get)) + (give.lots.length > get.lots.length ? -15 : 0);
  }
  /** 顔に出る反応。-2:論外 -1:もう一声 0:迷う 1:いいね */
  feel(s, b, give, get) { const v = this.deal(s, b, give, get); return v < -90 ? -2 : v < -15 ? -1 : v < 12 ? 0 : 1; }
  accept(s, b, give, get) { return this.deal(s, b, give, get) + (this.rnd() - 0.5) * 14 > 2; }

  /** 相手も得をしそうな取引を1つ考える。なければ null */
  propose(s, only = null) {
    let best = null;
    for (let b = 0; b < s.n; b++) if (b !== this.me && (only === null || b === only) && !this.refused[b]) {
      const other = new Cpu(b, { rival: 0.22 }, () => 0.5);
      const mine = [null, ...lotsOf(s, this.me)], theirs = [null, ...lotsOf(s, b)];
      for (const x of mine) for (const y of theirs) if (x !== null || y !== null) for (const free of [0, 1]) for (const cash of [-300, -240, -180, -120, -80, -40, 0, 40, 80, 120, 180, 240, 300, 380]) {
        const give = { lots: x === null ? [] : [x], cash: Math.max(0, cash), free }, get = { lots: y === null ? [] : [y], cash: Math.max(0, -cash), free: 0 };
        const v = this.deal(s, b, give, get); if (v < 25) continue;
        const w = other.gain(s, (t) => trade(t, this.me, b, give, get), false); if (w < 20) continue;
        const fair = Math.min(v, w * 1.2) - free * 4 + this.rnd() * 10;
        if (!best || fair > best.fair) best = { b, give, get, fair };
      }
    }
    return best;
  }

  watch(e) { if (e.type === 'paid' && e.to === this.me) this.fans[e.who] = (this.fans[e.who] || 0) + 1; if (e.type === 'peek' && e.who === this.me) this.seen[e.q] = e.stock[this.me]; }
  peek(s) { const o = [...Array(s.n).keys()].filter((q) => q !== this.me && !(q in this.seen)); return o.length ? o[Math.floor(this.rnd() * o.length)] : (this.me + 1) % s.n; }
  guess(s, soldMine) {
    if (!soldMine) return null;
    let best = null;
    for (let q = 0; q < s.n; q++) if (q !== this.me) { const v = (this.seen[q] ?? 0.8) * 2 + (this.fans[q] || 0) + this.rnd() * 2; if (!best || v > best.v) best = { q, v }; }
    return best.q;
  }
}
