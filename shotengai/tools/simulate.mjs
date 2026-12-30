// 偏りの確かめ。 node shotengai/tools/simulate.mjs [試合数] [くせのある作戦の名前]
import { Cpu } from '../js/cpu.js';
import { LOTS, canBuyStock, RULES, fullStreet, newGame, openWorth, sold, steps, step, dest, stockWorth, lotsOf } from '../js/rules.js';
const N = +process.argv[2] || 400, pct = (x) => `${(100 * x).toFixed(1)}%`;

export function play(cpus, st) {
  const s = newGame(cpus.length); let asked = 0;
  const go = (a) => { const ev = step(s, a); for (const e of ev) { st[e.type] = (st[e.type] || 0) + 1; cpus.forEach((c) => c.watch(e)); } return ev; };
  for (let g = 0; s.phase !== 'OVER'; g++) {
    if (g > 3000) throw new Error('終わらない');
    const c = cpus[s.turn];
    if (s.phase === 'ROLL') go({ type: 'roll' });
    else if (s.phase === 'CALL') { const who = s.waiting[0], rate = cpus[who].call(s); st[`call${rate}`] = (st[`call${rate}`] || 0) + 1; go({ type: 'call', who, rate }); }
    else if (s.phase === 'MOVE') {
      const m = c.move(s), plain = new Cpu(s.turn, {}, () => 0.5);
      st.moves = (st.moves || 0) + 1; if (m.biased) st.biased = (st.biased || 0) + 1;
      if (Object.values(s.offers).some((r) => r < 1)) { st.offered = (st.offered || 0) + 1; if (plain.move({ ...s, offers: {} }).k !== plain.move(s).k) st.swung = (st.swung || 0) + 1; }
      if (steps(s.dice).filter((k) => s.lots[dest(s, k)]?.owner === 0).length && s.turn !== 0) st.p0asked = (st.p0asked || 0) + 1;
      go({ type: 'move', k: m.k });
    } else if (s.phase === 'BUY') go({ type: 'buy', yes: c.buy(s) });
    else if (s.phase === 'PEEK') go({ type: 'peek', q: c.peek(s) });
    else if (s.phase === 'STOCK') cpus.forEach((c, who) => go({ type: 'stock', who, q: c.stock(s) }));
    else if (s.phase === 'AUCTION') {
      const L = cpus.map((c) => c.limit(s)), o = [...L.keys()].sort((a, b) => L[b] - L[a]);
      if (L[o[0]] >= 10) go({ type: 'bid', who: o[0], sum: Math.max(10, Math.min(L[o[0]], (L[o[1]] || 0) + 10)) });
      st.bid = (st.bid || 0) + s.auction.bid; go({ type: 'hammer' });
    } else if (s.phase === 'TALK') {
      for (const c of cpus) { c.refused = {}; const d = c.propose(s); if (!d) continue; st.proposed = (st.proposed || 0) + 1; if (cpus[d.b].accept(s, c.me, d.get, d.give)) go({ type: 'trade', a: c.me, b: d.b, give: d.give, get: d.get }); }
      go({ type: 'endTalk' });
    } else if (s.phase === 'GUESS') cpus.forEach((c, who) => go({ type: 'guess', who, q: c.guess(s, sold(s, who)) }));
  }
  return s;
}
/** 1つだけ手を抜いた人を1人まぜて、その手がどれだけ勝ちに効くかを見る（25%なら効かない） */
const lazy = {
  株を買わない: (c) => { c.stock = () => null; },
  取引しない: (c) => { c.propose = () => null; c.accept = () => false; },
  呼び込まない: (c) => { c.call = () => 1; },
  競りに出ない: (c) => { c.limit = () => 0; },
  サイコロは適当: (c) => { c.move = (s) => ({ k: steps(s.dice)[0] }); },
  株は適当: (c) => { c.stock = (s) => { const q = (c.me + 1 + Math.floor(Math.random() * 3)) % 4; return canBuyStock(s, c.me, q) ? q : null; }; },
};
if (process.argv[3]) {
  let w = 0;
  for (let g = 0; g < N; g++) { const cpus = [0, 1, 2, 3].map((i) => new Cpu(i)), me = g % 4; lazy[process.argv[3]](cpus[me]); const s = play(cpus, {}); w += s.result.every((r) => r.total <= s.result[me].total); }
  console.log(`${process.argv[3]}: 勝率 ${pct(w / N)}`);
} else if (process.argv[1].endsWith('simulate.mjs')) {
  const st = {}, wins = [0, 0, 0, 0]; let flip = 0, open = 0, stock = 0, total = 0, gap = 0, debt = 0, streets = 0, vacant = 0, bonus = 0;
  const by = {}, most = { '店が多い': 0 };
  for (let g = 0; g < N; g++) {
    const s = play([0, 1, 2, 3].map((i) => new Cpu(i)), st), r = [...s.result].sort((a, b) => b.total - a.total), o = [...s.result].sort((a, b) => b.open - a.open);
    wins[r[0].who]++; flip += r[0].who !== o[0].who; gap += r[0].total - r[1].total;
    for (const x of s.result) { open += x.open; stock += x.stock; total += x.total; debt += x.cash < 0; bonus += x.hit; }
    streets += [0, 1, 2, 3].filter((k) => fullStreet(s, k)).length; vacant += LOTS.filter((i) => s.lots[i].owner === null).length;
    for (let k = 0; k < 4; k++) if (fullStreet(s, k)) { by[k] ??= [0, 0]; by[k][1]++; by[k][0] += s.lots[LOTS[k * 3]].owner === r[0].who; }
    most['店が多い'] += lotsOf(s, r[0].who).length === Math.max(...[0, 1, 2, 3].map((p) => lotsOf(s, p).length));
  }
  console.log(`勝率 ${wins.map((w) => pct(w / N)).join(' ')} / 株の公開で1位が入れ替わる ${pct(flip / N)} / 1位と2位の差 ${Math.round(gap / N)}`);
  console.log(`1人平均: 見える財産 ${Math.round(open / N / 4)} 株 ${Math.round(stock / N / 4)} 合計 ${Math.round(total / N / 4)} / ツケで終わる人 ${pct(debt / N / 4)} / 大株主を当てる ${pct(bonus / N / 4)}`);
  console.log(`1試合: そろった通り ${(streets / N).toFixed(2)} 空き地 ${(vacant / N).toFixed(2)} 成立した取引 ${((st.trade || 0) / N).toFixed(2)}（持ちかけ ${(st.proposed / N).toFixed(2)}） 競り落とし平均 ${Math.round(st.bid / st.hammer)}`);
  console.log(`1試合: 呼び込み 定価${(st.call1 / N).toFixed(1)} 半額${((st['call0.5'] || 0) / N).toFixed(1)} タダ${((st.call0 || 0) / N).toFixed(1)} / 呼び込みで行き先が変わる ${pct(st.swung / st.offered)}（値引きのある番 ${(st.offered / N).toFixed(1)}） / 自分が呼び込む番 ${(st.p0asked / N).toFixed(1)} / ひいきで選ぶ ${(st.biased / N).toFixed(1)}回`);
  console.log(`1試合: 店が育つ ${(st.grow / N).toFixed(1)} 払う ${(st.paid / N).toFixed(1)} / 通りをそろえた人が勝つ`, Object.entries(by).map(([k, [w, n]]) => `${k}:${pct(w / n)}`).join(' '), '/ 勝者は店の数も最多', pct(most['店が多い'] / N), RULES.days);
}
