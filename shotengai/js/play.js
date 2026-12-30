/** ひとり用の進行と画面。上の盤面にはみんなに見せてよいことだけ、下の手元には自分だけの情報を出す。 */
import { esc, render } from '../static/framework/kit/ui.js';
import { tryCreate } from '../static/framework/kit/3d/view.js';
import {
  BOARD, LOTS, RULES, STREETS, bill, canBuyStock, canTrade, dest, feeOf, fullStreet, hasFree, lotsOf,
  newGame, shopValue, sold, step, steps, stockPrice, stockWorth,
} from './rules.js';
import { Cpu } from './cpu.js';
import { CAST, face } from './faces.js';
import { line } from './lines.js';
import { mute, sounds } from './sound.js';
import { Town } from './town.js';

const $ = (id) => document.getElementById(id), ME = 0, yen = (n) => `${n}円`, name = (p) => CAST[p].name;
const shopOf = (p) => (p === ME ? 'あなたの店' : `${name(p)}の店`);
let s, cpus, speed = 1, said = {}, moods = {}, token = 0;
const test = new URLSearchParams(location.search).get('speed');
class Quit extends Error {}
const wait = async (sec) => { const t = token; await new Promise((r) => setTimeout(r, sec * 1000 / speed / (test || 1))); if (t !== token) throw new Quit(); };
const rate = () => speed * (test || 1);

await Promise.race([document.fonts.load('900 20px "M PLUS Rounded 1c"', '魚屋駅'), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
const town = tryCreate(() => new Town($('stage')), $('stage'));

/* ---------- 盤面（みんなに見える） ---------- */
const sellNote = (i) => (s.lots[i].owner === null ? `空き地 ${yen(BOARD[i].price)}` : `代金 ${yen(feeOf(s, i))}`);
function draw(animate = true) {
  town?.sync((i) => ({ ...s.lots[i], note: sellNote(i) }), animate);
  STREETS.forEach((_, k) => town?.arcade(k, fullStreet(s, k)));
  $('day').textContent = `${s.day}日目 / ${RULES.days}日`;
  render($('seats'), CAST.map((c, p) => `<li style="--c:${c.color}" class="${s.phase !== 'OVER' && s.turn === p && ['ROLL', 'CALL', 'MOVE', 'BUY', 'PEEK'].includes(s.phase) ? 'on' : ''}">${face(p, moods[p])}<div><b>${esc(c.name)}</b><span><i>店</i>${yen(shopValue(s, p))}</span></div>${said[p] ? `<div class="say">${esc(said[p])}</div>` : ''}</li>`).join(''));
  purse();
}
/** 手元の上の帯。自分にしか見えない */
function purse() {
  const free = CAST.flatMap((c, q) => s.free.filter((f) => f.holder === ME && f.owner === q).map(() => `${c.name}の店のタダ券`));
  render($('purse'), `<small>あなただけの画面${free.length ? `（${esc(free.join('、'))}あり）` : ''}</small><b class="${s.cash[ME] < 0 ? 'debt' : ''}">${s.cash[ME] < 0 ? `ツケ ${yen(-s.cash[ME])}` : yen(s.cash[ME])}</b><ul aria-label="持っている株">${CAST.map((c, q) => (q === ME ? '' : `<li class="${s.stock[ME][q] ? '' : 'none'}" title="${esc(c.name)}の株">${face(q)}${s.stock[ME][q]}株</li>`)).join('')}</ul>`);
}
let bigTimer;
function big(html, sec = 1.5) { clearTimeout(bigTimer); $('big').innerHTML = html ? `<div>${html}</div>` : ''; if (html) bigTimer = setTimeout(() => { $('big').innerHTML = ''; }, sec * 1000 / speed); }
function say(p, key, mood, words) {
  const w = words ?? line(key, p); if (!w || p === ME) return;
  said = { [p]: w }; if (mood) moods = { [p]: mood }; draw();
  clearTimeout(say.t); say.t = setTimeout(() => { said = {}; moods = {}; if (s) draw(); }, 2300 / speed);
}

/* ---------- 手元 ---------- */
const pad = (html) => { $('pad').innerHTML = html; $('pad').scrollTop = 0; };
let answer = null;
$('pad').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b || b.disabled || !answer) return; sounds.tap(); const f = answer; answer = null; f(b.dataset.v); });
/** 選ぶまで待つ。返すのは押したボタンの data-v */
const ask = (html) => { pad(html); const t = token; return new Promise((ok, no) => { answer = (v) => (t === token ? ok(v) : no(new Quit())); }); };
const btn = (v, label, cls = 'go', off = false) => `<button type="button" class="${cls}" data-v="${v}"${off ? ' disabled' : ''}>${label}</button>`;
const watch = (title, note = '') => pad(`<h2>${title}</h2><p>${note}</p>`);

/* ---------- 起きたことを見せる ---------- */
async function show(events) {
  for (const e of events) {
    cpus.forEach((c) => c?.watch(e));
    if (e.type === 'rolled') { town?.look3(null); sounds.dice(); await town?.roll(e.dice, rate()); town?.mark(steps(e.dice).map((k) => (s.pos[e.who] + k) % 16)); await wait(0.25); }
    if (e.type === 'moved') { town?.hideDice(); town?.look3(e.at); await town?.walk(e.who, e.from, e.k, (j) => sounds.step(j), rate()); }
    if (e.type === 'lap') { sounds.coin(); big(`駅を通って <em>+${yen(e.sum)}</em>`, 1); draw(); await wait(0.6); }
    if (e.type === 'poor') { big(`お金が足りない…<small>${BOARD[e.at].name}の空き地は買えなかった</small>`); await wait(1.1); }
    if (e.type === 'paid') {
      sounds.coin(); big(`${esc(name(e.who))} → ${esc(name(e.to))}<br><em>${e.used ? 'タダ券！' : yen(e.sum)}</em>${e.rate < 1 && !e.used ? '<small>半額で呼び込み成功</small>' : ''}`, 1.5);
      if (e.to !== ME && (e.who === ME || Math.random() < 0.5)) say(e.to, 'earn', 'happy'); else if (e.who !== ME) say(e.who, 'pay', 'sad'); draw(); await wait(1);
    }
    if (e.type === 'own') { big('自分の店で店番<small>店が1段育つ</small>', 1.1); say(e.who, 'own', 'happy'); await wait(0.4); }
    if (e.type === 'grow') { draw(); sounds.build(e.level); if (e.level === RULES.maxLevel) big(`${BOARD[e.at].name}が<em>名店</em>になった！`, 1.4); await wait(0.75); }
    if (e.type === 'bought') { draw(); sounds.build(1); big(`${BOARD[e.at].name}、開店！`, 1.2); say(e.who, 'buy', 'happy'); await wait(0.9); }
    if (e.type === 'arcade') { draw(); town?.look3(1 + e.street * 4 + 1); sounds.arcade(); big(`${STREETS[e.street].name}<br><em>アーケード完成！</em><small>${esc(name(e.who))}が3軒そろえた。店が育って代金も1.5倍</small>`, 2.4); say(e.who, 'arcade', 'happy'); await wait(2); }
    if (e.type === 'lottery') { sounds.flip(); big(`福引：<em>${e.prize === 'cash' ? yen(e.sum) : e.prize === 'grow' ? '改装工事' : 'タダ券'}</em>${e.prize === 'ticket' ? `<small>${esc(shopOf(e.owner))}で1回タダ</small>` : ''}`); draw(); await wait(1.2); }
    if (e.type === 'shrine') { sounds.bell(); big(`神社のご祝儀<small>みんなから${yen(e.sum)}ずつ、${esc(name(e.who))}へ</small>`); draw(); await wait(1.3); }
    if (e.type === 'peek' && e.who !== ME) { big(`井戸端のうわさ話<small>${esc(name(e.who))}が、だれか1人の株をのぞいた</small>`); say(e.who, 'peek', 'think'); await wait(1.5); }
    if (e.type === 'stocks') { // 売れた数だけ。だれが買ったかは言わない
      sounds.flip(); const list = e.bought.map((n, q) => (n ? `${esc(shopOf(q))}の株が${n}つ` : '')).filter(Boolean);
      big(list.length ? `夕方、株が売れた<small>${list.join('<br>')}</small><small>だれが買ったかは、ひみつ</small>` : '今日はだれも株を買わなかった', 2.4); draw(); await wait(2.1);
    }
    if (e.type === 'day') { town?.setDay(e.day, RULES.days); town?.look3(null); sounds.bell(); draw(); big(`${e.day}日目${RULES.meetings.includes(e.day) ? '<small>今夜は寄り合い（競りと交渉）</small>' : e.day === RULES.days ? '<small>最後の日！</small>' : ''}`, 1.2); await wait(0.9); }
  }
  draw();
}
const act = async (a) => { const ev = step(s, a); await show(ev); return ev; };

/* ---------- 1人の番 ---------- */
/** 行き先を選ぶボタンの説明 */
function about(i, k) {
  const l = s.lots[i], t = BOARD[i], lap = s.pos[ME] + k >= BOARD.length ? `（駅を通って+${yen(RULES.lap)}）` : '';
  if (!l) return [t.name, { station: '駅に着く', lottery: '福引を1回', gossip: 'だれか1人の株をのぞく', shrine: `全員から${yen(RULES.gift)}ずつもらう` }[t.kind] + lap];
  if (l.owner === null) return [t.name, `空き地。${yen(t.price)}で店を出せる${lap}`];
  if (l.owner === ME) return [t.name, `あなたの店が1段育つ${lap}`];
  const b = bill(s, i, ME), full = feeOf(s, i), mine = s.stock[ME][l.owner];
  return [`${t.name}（${name(l.owner)}）`, `${hasFree(s, ME, l.owner) ? 'タダ券で0円' : b < full ? `<s>${full}</s> 半額で<em>${yen(b)}</em>払う` : `${yen(b)}払う`}${mine ? `。この人の株を${mine}つ持っている` : ''}${lap}`];
}
async function turn() {
  const p = s.turn, me = p === ME, who = esc(name(p));
  if (me) { town?.look3(null); await ask(`<h2>あなたの番</h2><p>サイコロを2つ振って、どちらの数で進むか選びます。</p>${btn('roll', 'サイコロを振る')}`); watch('さあ、どっちだ…'); } else { watch(`${who}の番`); if (Math.random() < 0.35) say(p, 'roll'); await wait(0.45); }
  await act({ type: 'roll' });
  if (s.phase === 'CALL') {
    for (const w of [...s.waiting].filter((w) => w !== ME)) { // 先にCPUが呼び込む
      const r = cpus[w].call(s); await act({ type: 'call', who: w, rate: r });
      if (r < 1) { sounds.call(); say(w, 'half', 'happy'); draw(); await wait(me ? 0.9 : 1.1); }
    }
    if (s.waiting.includes(ME)) {
      const opts = steps(s.dice).map((k) => dest(s, k)), mine = opts.filter((i) => s.lots[i]?.owner === ME);
      const rest = opts.filter((i) => !mine.includes(i)).map((i) => { const l = s.lots[i]; return !l ? BOARD[i].name : l.owner === null ? `${BOARD[i].name}の空き地` : l.owner === p ? `自分の${BOARD[i].name}` : `${name(l.owner)}の${BOARD[i].name}（${yen(bill(s, i))}）`; });
      const v = await ask(`<h2>呼び込みのチャンス！</h2><p>${who}は、あなたの<em>${mine.map((i) => `${BOARD[i].name}（${yen(feeOf(s, i))}）`).join('か')}</em>に来るかも。${rest.length ? `ほかの行き先は、${esc(rest.join('、'))}。` : ''}お客が来ると店が育ちます。</p><div class="btns two">${btn('0.5', '「半額にするよ！」')}${btn('1', '定価のまま', 'no')}</div>`);
      if (v === '0.5') sounds.call(); await act({ type: 'call', who: ME, rate: +v }); watch(`${who}が考えています…`);
    }
  }
  if (me) {
    const ks = steps(s.dice), v = await ask(`<h2>${ks.length > 2 ? 'ゾロ目！好きな数だけ進める' : 'どっちへ行く？'}</h2><div class="btns ${ks.length > 2 ? 'many' : ''}">${ks.map((k) => { const [a, b] = about(dest(s, k), k); return `<button type="button" class="opt" data-v="${k}"><b>${k}</b><span>${esc(a)}<small>${b}</small></span></button>`; }).join('')}</div>`);
    watch('いってらっしゃい！'); await act({ type: 'move', k: +v });
  } else {
    await wait(0.6); const m = cpus[p].move(s);
    if (m.biased || Math.random() < 0.06) { say(p, 'bias', 'think'); await wait(1); }
    await act({ type: 'move', k: m.k });
  }
  if (s.phase === 'BUY') {
    const i = s.pos[p], t = BOARD[i], mates = LOTS.filter((j) => j !== i && BOARD[j].street === t.street);
    if (me) {
      const v = await ask(`<h2>${t.name}を出す？</h2><p>${STREETS[t.street].name}の空き地、${yen(t.price)}。同じ通りのほかの店は、${mates.map((j) => `${BOARD[j].name}（${s.lots[j].owner === null ? '空き地' : esc(name(s.lots[j].owner))}）`).join('と')}。</p><div class="btns two">${btn('y', `${yen(t.price)}で出す`)}${btn('n', 'やめておく', 'no')}</div>`);
      watch(''); await act({ type: 'buy', yes: v === 'y' });
    } else await act({ type: 'buy', yes: cpus[p].buy(s) });
  } else if (s.phase === 'PEEK') {
    if (me) {
      const q = +await ask(`<h2>井戸端のうわさ話</h2><p>だれか1人が持っている株を、こっそり見られます。</p><div class="btns three">${[1, 2, 3].map((q) => `<button type="button" class="opt" data-v="${q}">${face(q)}${esc(name(q))}</button>`).join('')}</div>`);
      const [e] = step(s, { type: 'peek', q }), list = e.stock.map((n, k) => (n ? `${shopOf(k)} ${n}株` : '')).filter(Boolean);
      big('井戸端のうわさ話<small>あなたが、だれか1人の株をのぞいた</small>');
      await ask(`<div class="peek"><h2>${esc(name(q))}が持っている株</h2><p>${esc(list.join('、') || 'まだ1つも持っていない')}</p></div><p>どう使うかは、あなたしだい。</p>${btn('ok', 'おぼえた')}`);
    } else await act({ type: 'peek', q: cpus[p].peek(s) });
  }
  big(''); town?.look3(null); draw(); await wait(0.25);
}

/* ---------- 夕方の株 ---------- */
async function stocks() {
  const rows = [1, 2, 3].map((q) => `<button type="button" class="opt" data-v="${q}"${canBuyStock(s, ME, q) ? '' : ' disabled'}>${face(q)}<span>${esc(name(q))}<small>${yen(stockPrice(s, q))}</small></span></button>`).join('');
  const v = await ask(`<h2>夕方。こっそり1株</h2><p>その人の店が育つほど、株も上がります。だれの株を買ったかは、最後までひみつ。</p><div class="btns three">${rows}</div>${btn('x', '今日は買わない', 'no')}`);
  watch('みんなも、こっそり選んでいます…');
  const picks = cpus.map((c, p) => (p === ME ? (v === 'x' ? null : +v) : c.stock(s))); let ev = [];
  picks.forEach((q, who) => { ev = step(s, { type: 'stock', who, q }); });
  await show(ev);
}

/* ---------- 競り ---------- */
async function auction() {
  const it = s.auction.item, cat = it === 'cat', title = cat ? '招き猫' : BOARD[it].name;
  town?.look3(cat ? null : it); if (!cat) town?.mark([it]); sounds.bell(); big(`寄り合いの競り<br><em>${title}</em><small>${cat ? `持ち主の店は、どこも代金+${yen(RULES.cat)}` : `${STREETS[BOARD[it].street].name}の空き地。ふつうは${yen(BOARD[it].price)}`}</small>`, 3);
  const mates = cat ? '' : `同じ通りは、${LOTS.filter((j) => j !== it && BOARD[j].street === BOARD[it].street).map((j) => `${BOARD[j].name}（${s.lots[j].owner === null ? '空き地' : esc(name(s.lots[j].owner))}）`).join('と')}。`;
  await ask(`<h2>競り：${title}</h2><p>${cat ? `持ち主の店は、どこも代金が${yen(RULES.cat)}上がります。` : mates}いちばん高い値をつけた人のもの。3秒だれも上げなければ決まりです。</p>${btn('go', '競りを始める')}`);
  const max = cpus.map((c) => (c ? c.limit(s) : 0)), out = new Set(); let left = 4.5, next = 0.7, last = performance.now(), mine = true;
  $('big').innerHTML = '';
  const paint = () => { const a = s.auction, top = a.who; return pad(`<h2>${title}：${top === null ? 'まだだれも' : top === ME ? 'あなたが1番！' : `${esc(name(top))}が1番`}</h2><div class="bidnow">${yen(a.bid)}</div><div class="time"><i id="left"></i></div><div class="btns two">${[10, 50].map((d) => btn(d, `+${d}（${yen(a.bid + d)}）`, 'go', !mine || top === ME || a.bid + d > s.cash[ME])).join('')}</div>${btn('out', mine ? '降りる' : '降りました', 'no', !mine || top === ME)}`); };
  const on = (v) => { if (v === 'out') mine = false; else { step(s, { type: 'bid', who: ME, sum: s.auction.bid + +v }); sounds.bid(); left = 3; next = 0.5 + Math.random() * 0.9; big(`あなた <em>${yen(s.auction.bid)}</em>`, 2); } paint(); answer = on; };
  paint(); answer = on;
  while (left > 0) {
    await wait(0.06 * speed * (test || 1)); const now = performance.now(), dt = (now - last) / 1000 * (test || 1); last = now; left -= dt; next -= dt;
    if (next <= 0) {
      const a = s.auction, can = [1, 2, 3].filter((p) => p !== a.who && max[p] >= a.bid + 10); for (const p of [1, 2, 3]) if (max[p] < a.bid + 10 && p !== a.who && !out.has(p)) { out.add(p); if (a.bid && Math.random() < 0.6) say(p, 'drop', 'sad'); }
      if (can.length) { const p = can[Math.floor(Math.random() * can.length)], up = max[p] - a.bid > 80 && Math.random() < 0.4 ? 30 : 10; step(s, { type: 'bid', who: p, sum: a.bid + up }); sounds.bid(); big(`${esc(name(p))} <em>${yen(a.bid)}</em>`, 2); say(p, 'bid', 'angry'); left = 3; paint(); answer = on; }
      next = 0.55 + Math.random() * 1.3;
    }
    const bar = $('left'); if (bar) bar.style.width = `${Math.max(0, Math.min(100, left / 3 * 100))}%`;
  }
  answer = null; const { who, bid } = s.auction; sounds.hammer(); town?.mark([]);
  big(who === null ? 'だれも買わなかった' : `${esc(name(who))}が落札！<br><em>${yen(bid)}</em>`, 1.8); watch(who === ME ? '落札しました！' : '競りはおしまい'); const ev = step(s, { type: 'hammer' }); draw(); await wait(1.5); await show(ev);
}

/* ---------- 交渉 ---------- */
const things = (x, p) => [...x.lots.map((i) => BOARD[i].name), x.cash ? yen(x.cash) : '', x.free ? `${shopOf(p)}で1回タダ` : ''].filter(Boolean).join('と') || 'なし';
async function deal(a, b, give, get) {
  const ev = step(s, { type: 'trade', a, b, give, get }); sounds.coin();
  big(`取引成立！<small>${esc(name(a))}：${esc(things(give, a))}<br>${esc(name(b))}：${esc(things(get, b))}</small>`, 2.6); draw(); await wait(2.2); await show(ev);
}
const lotChip = (i, on, side) => `<button type="button" class="chip" data-v="${side}:${i}" aria-pressed="${on}">${BOARD[i].name}<small>${STREETS[BOARD[i].street].name}・代金${feeOf(s, i)}</small></button>`;
/** 条件を作る画面。相手の顔色を見ながら調整する */
async function bargain(b, give = { lots: [], cash: 0, free: 0 }, get = { lots: [], cash: 0, free: 0 }) {
  const c = cpus[b]; c.patience ??= 3;
  for (;;) {
    const empty = !give.lots.length && !give.cash && !give.free && !get.lots.length && !get.cash && !get.free, ok = canTrade(s, ME, b, give, get), poor = !empty && !ok, f = ok ? c.feel(s, ME, get, give) : null;
    const mood = f === null ? 'normal' : { '-2': 'angry', '-1': 'sad', 0: 'think', 1: 'happy' }[f], top = $('pad').scrollTop;
    const cash = (side, x) => `<div class="cash"><button type="button" data-v="${side}-" aria-label="減らす"${x.cash ? '' : ' disabled'}>−</button><span>${yen(x.cash)}</span><button type="button" data-v="${side}+" aria-label="増やす">＋</button></div>`;
    const p = ask(`<div class="mood stick" style="--s:${CAST[b].soft}">${face(b, mood)}<div><b>${esc(name(b))}</b>${esc(poor ? 'そのお金は、払えないね' : line(empty ? 'empty' : f, b))}</div></div>
      <div class="deal"><div><h3>あなたが出す</h3>${lotsOf(s, ME).map((i) => lotChip(i, give.lots.includes(i), 'g')).join('')}${cash('g', give)}<button type="button" class="chip" data-v="gf" aria-pressed="${!!give.free}">あなたの店で1回タダ</button></div>
      <div><h3>もらう</h3>${lotsOf(s, b).map((i) => lotChip(i, get.lots.includes(i), 't')).join('')}${cash('t', get)}<button type="button" class="chip" data-v="tf" aria-pressed="${!!get.free}">相手の店で1回タダ</button></div></div>
      <div class="btns two stick">${btn('ok', 'これでどう？', 'go', !ok)}${btn('back', 'やめる', 'no')}</div>`); $('pad').scrollTop = top;
    const v = await p;
    if (v === 'back') return false;
    if (v === 'ok') {
      if (c.accept(s, ME, get, give)) { say(b, 'yes', 'happy'); await deal(ME, b, give, get); return true; }
      if (--c.patience <= 0) { c.refused[ME] = true; say(b, 'angry', 'angry'); return false; }
      say(b, 'no', 'sad'); continue;
    }
    const x = v[0] === 'g' ? give : get, y = x === give ? get : give;
    if (v[1] === ':') { const i = +v.slice(2); x.lots = x.lots.includes(i) ? x.lots.filter((j) => j !== i) : [...x.lots, i]; } else if (v[1] === 'f') x.free = x.free ? 0 : 1; else if (v[1] === '+') { if (y.cash) y.cash -= 20; else x.cash += 20; } else x.cash = Math.max(0, x.cash - 20);
  }
}
async function talk() {
  town?.look3(null); sounds.bell(); big('交渉の時間<small>店も、お金も、「1回タダ」の約束も取引できる</small>', 2.2); cpus.forEach((c) => { if (c) { c.refused = {}; c.patience = 3; } }); watch('みんな、ひそひそ話しています…'); await wait(1.8);
  for (const c of cpus.slice(1)) { // CPUどうしの取引
    const d = c.propose(s); if (!d || d.b === ME) continue;
    say(c.me, 'offer', 'think'); await wait(1.1); if (cpus[d.b].accept(s, c.me, d.get, d.give)) await deal(c.me, d.b, d.give, d.get); else { say(d.b, 'no', 'sad'); await wait(1.1); }
  }
  for (const c of cpus.slice(1)) { // あなたへの持ちかけ
    const d = c.propose(s, ME); if (!d) continue;
    sounds.call(); say(c.me, 'offer', 'happy');
    const v = await ask(`<div class="mood" style="--s:${CAST[c.me].soft}">${face(c.me, 'happy')}<div><b>${esc(name(c.me))}からの相談</b>${esc(line('offer', c.me))}</div></div><p>もらう：<em>${esc(things(d.give, c.me))}</em><br>渡す：<em>${esc(things(d.get, ME))}</em></p><div class="btns">${btn('y', 'その話、乗った')}<div class="btns two">${btn('edit', '条件を変えたい', 'opt" style="display:block;text-align:center')}${btn('n', '断る', 'no')}</div></div>`);
    if (v === 'y') { watch(''); await deal(c.me, ME, d.give, d.get); } else if (v === 'edit') await bargain(c.me, structuredClone(d.get), structuredClone(d.give)); else say(c.me, 'no', 'sad', { 1: '後悔するなよ？', 2: 'あら、残念', 3: 'ですよねー…' }[c.me]);
  }
  for (;;) {
    const v = await ask(`<h2>だれかに持ちかける？</h2><p>店をそろえると、一気に育って代金も1.5倍になります。</p><div class="btns three">${[1, 2, 3].map((q) => `<button type="button" class="opt" data-v="${q}"${cpus[q].refused[ME] ? ' disabled' : ''}>${face(q, cpus[q].refused[ME] ? 'angry' : 'normal')}${esc(name(q))}</button>`).join('')}</div>${btn('end', '寄り合いを終える')}`);
    if (v === 'end') break; await bargain(+v);
  }
  watch(''); await act({ type: 'endTalk' });
}

/* ---------- おしまい ---------- */
function board(title, rows, note) {
  const max = Math.max(...rows.map((r) => r.sum), 1), order = [...rows].sort((a, b) => b.sum - a.sum);
  if (!$('cover').querySelector('ol')) $('cover').innerHTML = `<h2></h2><ol style="display:grid;gap:7px">${rows.map((r) => `<li data-p="${r.who}">${face(r.who)}<div><b>${esc(name(r.who))}</b><p></p><div class="bar"><i style="width:0;background:${CAST[r.who].color}"></i><i style="width:0;background:#ffb300"></i></div></div><strong></strong></li>`).join('')}</ol>`;
  $('cover').hidden = false; $('cover').querySelector('h2').innerHTML = title;
  const li = [...$('cover').querySelectorAll('li')], h = li[1].offsetTop - li[0].offsetTop;
  rows.forEach((r, k) => { const e = li[k], rank = order.indexOf(r); e.style.transform = `translateY(${(rank - k) * h}px)`; e.classList.toggle('top1', !rank); e.querySelector('p').innerHTML = note(r); e.querySelector('strong').textContent = yen(r.sum); const [a, b] = e.querySelectorAll('i'); a.style.width = `${Math.max(0, r.open) / max * 100}%`; b.style.width = `${(r.sum - r.open) / max * 100}%`; });
}
async function finish() {
  town?.look3(null); const n = sold(s, ME);
  const v = await ask(`<h2>閉店！うちの大株主はだれ？</h2><p>あなたの店の株は、ぜんぶで${n}株売れました。いちばん持っている人を当てたら<em>+${yen(RULES.guess)}</em>。</p><div class="btns three">${[1, 2, 3].map((q) => `<button type="button" class="opt" data-v="${q}">${face(q)}${esc(name(q))}</button>`).join('')}</div>${btn('x', 'だれも持っていない', 'no')}`);
  const picks = cpus.map((c, p) => (p === ME ? (v === 'x' ? null : +v) : c.guess(s, sold(s, p)))); picks.forEach((q, who) => step(s, { type: 'guess', who, q })); said = {}; moods = {}; draw();
  const rows = s.result.map((r) => ({ ...r, sum: r.open })), base = (r) => `お金 ${r.cash}・店 ${r.shops}`, notes = {}; const paint = (t) => board(t, rows, (r) => notes[r.who] ?? base(r));
  watch('まずは、店とお金だけの順位', '株の公開は、これから。'); sounds.bell(); paint('店とお金だけの順位'); await wait(2.8);
  watch('大株主は当たった？', `あなたの答え：${s.result[ME].guess === null ? 'だれも持っていない' : esc(name(s.result[ME].guess))}`);
  for (const r of rows) { notes[r.who] = r.hit ? `大株主を当てた！ +${r.bonus}` : '大株主は、はずれ'; r.sum += r.bonus; } sounds.coin(); paint('大株主を当てたら +150円'); await wait(2.8);
  for (const r of [...rows].sort((a, b) => a.sum - b.sum)) {
    watch(`${esc(name(r.who))}の株は…`); paint(`${esc(name(r.who))}の株は…`); await wait(1.1);
    const own = s.stock[r.who].map((k, q) => (k ? `${esc(shopOf(q))}${k}株` : '')).filter(Boolean); notes[r.who] = own.length ? `${own.join('・')} = <b>+${r.stock}</b>` : '株なし'; r.sum += r.stock; sounds.flip(); paint(`${esc(name(r.who))}の株は…`); watch(`${esc(name(r.who))}の株は…`, own.join('、') || 'なし'); await wait(1.9);
  }
  const top = [...s.result].sort((a, b) => b.total - a.total)[0], was = [...s.result].sort((a, b) => b.open - a.open)[0], win = top.total === s.result[ME].total;
  paint(`優勝は${esc(name(win ? ME : top.who))}！`); sounds[win ? 'win' : 'lose']();
  const cost = s.paid[ME], fans = Math.max(...s.stock.map((r) => r[ME]));
  const big1 = fans ? s.stock.flatMap((r, p) => (r[ME] === fans ? [name(p)] : [])).join('と') : null;
  await ask(`<h2>${win ? 'あなたの商店街が一番！' : `${esc(name(top.who))}の勝ち`}</h2><p>${was.who !== top.who ? `株の公開で、${esc(name(was.who))}から${esc(name(top.who))}に入れ替わりました。` : '店とお金の順位のまま逃げ切り。'}あなたの株は、${yen(cost)}で買って${yen(stockWorth(s, ME))}に。${big1 ? `あなたの大株主は${esc(big1)}（${fans}株）でした。` : 'あなたの株はだれも持っていませんでした。'}</p>${btn('again', 'もう一度あそぶ')}`);
}

/* ---------- 全体 ---------- */
async function game() {
  document.body.classList.remove('is-title'); $('cover').hidden = true; $('cover').innerHTML = '';
  s = newGame(4); cpus = [null, new Cpu(1, { rival: 0.26, eager: 1.1 }), new Cpu(2, { rival: 0.18, eager: 0.95 }), new Cpu(3, { rival: 0.22, eager: 1 })];
  if (test) window.__s = s;
  if (town) { town.poster = false; town.setDay(1, RULES.days); town.setPos(s.pos); town.hideDice(); } draw(false); big('1日目<small>9日で、町いちばんの店主をめざす</small>', 1.6); watch('商店街、オープン！'); await wait(1.4);
  while (s.phase !== 'GUESS') await ({ ROLL: turn, STOCK: stocks, AUCTION: auction, TALK: talk })[s.phase]();
  await finish();
}
async function title() {
  document.body.classList.add('is-title'); $('cover').hidden = true;
  if (town) { town.poster = true; town.want = town.constructor.dusk; town.sync((i) => ({ owner: (i * 7 + Math.floor(i / 4)) % 4, level: 2 + (i * 5) % 3, note: '' }), false); }
  await ask(`<h2>しゃべるすごろく。CPUの店主3人と、9日間の勝負。</h2><div class="btns">${btn('go', '店をひらく')}</div><details><summary>あそび方</summary><ul><li>サイコロ2つのどちらかを選んで進む。空き地には店を出せる</li><li>お客が来ると代金が入り、店が1段育つ。だから「半額にするよ！」と呼び込む</li><li>同じ通りの3軒をそろえると、アーケード完成</li><li>夕方に1つ、だれかの株をこっそり買える。その人が栄えるほど株も上がる</li><li>3日目と6日目の夜は寄り合い。競りと交渉ができる</li><li>9日目のあとに株を公開。お金と店と株の合計で勝負</li></ul></details>`);
}
$('fast').onclick = () => { speed = speed === 1 ? 1.8 : 1; $('fast').textContent = speed === 1 ? 'はやい' : 'ふつう'; };
let off = false; $('sound').onclick = () => { off = mute(!off); $('sound').textContent = off ? '音なし' : '音あり'; };
$('view').onclick = () => { if (!town) return; town.table = !town.table; town.turnLabels(); $('view').textContent = town.table ? 'ひとり向き' : 'テーブル向き'; };
town?.turnLabels();
await title();
for (;;) await game();
