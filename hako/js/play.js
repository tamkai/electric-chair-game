/**
 * 対戦の画面。CPU対戦（LocalRoom）でも、スマホ2台（RoomConnection）でも同じものを使う。
 * 進行は match.js。届いた log を1つずつ演出し、追いついたら今の操作ボタンを出す。
 * この中では、いつも 0=あなた、1=相手。
 */
import { RULES, TRICKS } from './rules.js';
import { HABITS } from './cpu.js';
import { mute, sounds } from './sound.js';
import { content, icon, portrait, scene, speaker } from './art.js';
import { CATS, LID, moveArm } from './cats.js';
import { CAST, FACES, SAY, TITLE } from './theme.js';
import { esc } from '../static/framework/kit/ui.js';
import { saveName, savedName } from '../static/framework/kit/room.js';

const ME = 0, FOE = 1, GUEST = 'ゲスト';
const app = document.getElementById('app'), $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const speed = new URLSearchParams(location.search).has('fast') ? 0.03 : 1;
export const wait = (ms) => new Promise((done) => setTimeout(done, ms * speed));
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* 対応していない端末 */ } };
const some = (a, b) => a + Math.random() * (b - a);
const HEAT = [[0, '#0a5f63'], [0.3, '#1a4f86'], [0.45, '#5f2f86'], [0.6, '#98234f'], [0.8, '#a3160f']];

let cats = [CAST.me, CAST.foe], net, solo, invite, view = null, s = null, seen = null, busy = false, shown = '', onAct = null, live = null;
let who = ['あなた', '相手'], showPool = false, counted = null, tell = null, copied = false, since = 0, hints = [0, 0];

/* ---------- 部品 ---------- */

const btn = (act, label, sub = '', kind = '') => `<button type="button" class="btn ${kind}" id="a-${act.replace(':', '-')}" data-act="${act}"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;

/* 押す場所は1か所で受ける。class="hold" は長押しで決まり、途中で離せばやめられる。 */
let press = null;
const target = (e) => e.target.closest?.('[data-act]');
function release() {
  if (!press) return;
  cancelAnimationFrame(press.raf); press.b.style.setProperty('--p', 0); lift(0); press = null;
}
function choose(act) { const f = onAct; release(); if (f) { onAct = null; f(act); } }
app.addEventListener('click', (e) => {
  const b = target(e);
  if (e.target.closest('#mute')) { const m = $('mute'), off = mute(!mute()); m.innerHTML = speaker(off); m.setAttribute('aria-label', `音を${off ? '出す' : '消す'}`); }
  if (e.target.closest('#foeTrick')) { showPool = !showPool; count(); }
  const f = e.target.closest('[data-face]');
  if (f && net.send('FACE', { face: f.dataset.face })) { sounds.tap(); for (const x of app.querySelectorAll('[data-face]')) x.setAttribute('aria-pressed', x === f); }
  if (!b || (b.classList.contains('hold') && e.detail !== 0)) return; // キーボードや読み上げからは、長押しでなくても決まる
  sounds.tap(); choose(b.dataset.act);
});
app.addEventListener('pointerdown', (e) => {
  const b = target(e);
  if (!b?.classList.contains('hold') || press || !onAct) return;
  b.setPointerCapture?.(e.pointerId);
  const from = performance.now(); let beat = 0;
  press = { b, raf: 0 }; net.send('HOLD', { on: true });
  const tick = (now) => {
    const k = Math.min(1, Math.max(0, (now - from) / (950 * speed)));
    b.style.setProperty('--p', k); lift(k);
    if (k * 3 > beat) { beat++; sounds.creak(k); sounds.beat(0.5 + k / 2); buzz(15 + 20 * k); }
    if (k >= 1) choose(b.dataset.act); else press.raf = requestAnimationFrame(tick);
  };
  press.raf = requestAnimationFrame(tick);
});
for (const type of ['pointerup', 'pointercancel']) app.addEventListener(type, () => {
  if (!press) return;
  release(); net.send('HOLD', { on: false }); note('長押しで開く。離せばやめられる');
});
app.addEventListener('contextmenu', (e) => { if (target(e)) e.preventDefault(); });
app.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = new FormData(e.target), name = form.get('name').trim(), cat = form.get('cat');
  if (name) saveName(name);
  keepCat(cat);
  sounds.tap(); net.send('JOIN', { name: name || `${view.me.i + 1}P`, cat }); net.send('READY');
});

const CAT_KEY = 'nekodamashi-cat';
function keepCat(cat) { try { localStorage.setItem(CAT_KEY, cat); } catch { /* 保存できない設定の端末 */ } }
/** 前に選んだ猫。初めてなら、2人が別々の猫から始まるようにする */
function myCat() { let kept; try { kept = localStorage.getItem(CAT_KEY); } catch { /* 同上 */ } return CAST.pick.includes(kept) ? kept : CAST.pick[view.me.i]; }

/** ふたが少しずつ持ち上がる */
function lift(k) { const lid = $('lid'); if (lid) { lid.style.transition = k ? 'none' : ''; lid.style.transform = k ? `translate(${k > 0.3 && !calm ? some(-1.5, 1.5) * k : 0}px, ${-9 * k}px)` : ''; } }

const pair = (name, n) => `<span class="pair">${icon.fish}${name}＋${n}</span> <span class="pair">${icon.bomb}${name}</span>`;
const note = (html) => { const n = $('note'); if (n) n.innerHTML = html; };
const actions = (html = '', then = null) => { release(); $('actions').innerHTML = html; onAct = then; };
const mood = (m, t = '') => { $('cat').setAttribute('class', `m-${m}${t ? ` t-${t}` : ''}`); };
const gaze = (x, y) => { $('cat').style.setProperty('--px', `${x}px`); $('cat').style.setProperty('--py', `${y}px`); };
const SPOT = { off: [-170, 330, 0.8], cat: [195, 306, 0.8], mid: [195, 338, 1], me: [195, 380, 1.2] };
const near = (p) => (p === ME ? 'me' : 'cat');
function box(spot, cls = '') { const [x, y, z] = SPOT[spot], b = $('box'); b.style.transform = `translate(${x}px, ${y}px) scale(${z})`; b.setAttribute('class', cls); }
/** 前足。y を省くと、もとの場所に戻す */
const paw = (p, y) => {
  if (p === FOE) moveArm(y && 195, y, 300 * speed);
  else $('myPaw').style.transform = `translate(195px, ${y ?? 900}px)`;
};
function say(p, text) {
  const el = $(p === ME ? 'mySay' : 'catSay');
  if (text) { el.textContent = text; sounds.say(p === FOE); }
  el.classList.toggle('on', !!text);
}

function strips(now = null) {
  for (const p of [FOE, ME]) {
    const st = $(`s${p}`), hp = s.hp[p];
    st.className = `strip p${p} ${now === p ? 'now' : ''} ${hp === 1 ? 'last' : ''}`;
    st.innerHTML = `<b>${who[p]}</b><span class="wins" role="img" aria-label="${s.wins[p]}本">${Array.from({ length: RULES.wins }, (_, i) => `<i class="${i < s.wins[p] ? 'on' : ''}"></i>`).join('')}</span>
      <span class="hp" role="img" aria-label="ライフ${hp}">${Array.from({ length: RULES.hp }, (_, i) => icon.heart.replace('heart', `heart ${i < hp ? '' : 'off'}`)).join('')}</span>
      <span class="fish ${s.fish[p] >= 3 ? 'near' : ''}" role="img" aria-label="魚${s.fish[p]}匹">${Array.from({ length: RULES.fish }, (_, i) => icon.fish.replace('fishy', `fishy ${i < s.fish[p] ? '' : 'off'}`)).join('')}</span>
      ${view.pool && p === FOE ? `<button type="button" class="chip ${s.used[p] ? 'spent' : ''}" id="foeTrick" aria-label="相手の裏の手">裏</button>` : ''}
      ${p === FOE ? `<button type="button" class="icon" id="mute" aria-label="音を${mute() ? '出す' : '消す'}">${speaker(mute())}</button>` : ''}`;
  }
}

/** 残りの中身。開いた1つは、はじけて消える。 */
function count(gone = null) {
  const el = $('count');
  if (!el) return;
  if (showPool && view.pool) { el.className = ''; el.innerHTML = s.used[FOE] ? `${who[FOE]}はもう使った（${TRICKS[s.tricks[FOE]].name}）` : `${who[FOE]}の裏の手は ${view.pool.map((k) => TRICKS[k].name).join('・')} のどれか`; return; }
  const { n, b } = counted, row = (k, m) => Array.from({ length: m }, (_, i) => icon[k].replace('ico ', `ico ${gone === k && i === m - 1 ? 'gone ' : ''}`).replace('<svg', `<svg style="--i:${i}"`)).join('');
  el.className = gone === 'new' ? 'new' : '';
  el.innerHTML = `残り${n}箱 <span class="pips" role="img" aria-label="魚${n - b}、ドカン${b}">${row('fish', n - b)}</span><span class="pips" aria-hidden="true">${row('bomb', b)}</span>`;
}
const risk = () => s.b / s.n;
function heat(p) { let i = 0; while (i < HEAT.length - 1 && p >= HEAT[i + 1][0]) i++; document.body.style.setProperty('--bg', HEAT[i][1]); }

/** 考えているあいだの心音。危ないほど速い。 */
let pulse = 0;
const hush = () => clearInterval(pulse);
function heartbeat(p) { hush(); if (p > 0.3) pulse = setInterval(() => { if (!document.hidden) sounds.beat(0.25 + p * 0.4); }, (1500 - 900 * p)); }

function stage() {
  app.className = 'play';
  app.innerHTML = `<div id="s1"></div>
    <section id="scene" aria-label="テーブル">${scene(cats[FOE], cats[ME])}<div id="dim"></div><p class="bubble" id="catSay" aria-live="polite"></p><p class="bubble" id="mySay"></p><div id="splash" aria-live="assertive"></div></section>
    <div id="count"></div><div id="note" aria-live="polite"></div><div id="actions"></div><div id="s0"></div>`;
  counted = { n: s.n, b: s.b }; count('new'); strips(); heat(risk());
}

/* ---------- 箱を開ける ---------- */

function burst(kind, at) {
  const [x, y] = SPOT[at], fx = $('fx');
  if (kind === 'bomb') {
    const star = (r1, r2, n) => Array.from({ length: n * 2 }, (_, i) => { const r = (i % 2 ? r2 : r1) * some(0.85, 1.15), a = Math.PI * i / n; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; }).join(' ');
    fx.innerHTML = `<g style="transform:translate(${x}px,${y - 60}px)"><polygon points="${star(230, 120, 13)}" fill="#ff4b3e"/><polygon points="${star(170, 90, 12)}" fill="#ffd84a"/><polygon points="${star(100, 55, 11)}" fill="#fff"/></g><g>${Array.from({ length: 9 }, () => `<circle cx="${x}" cy="${y - 60}" r="${some(22, 44)}" fill="${Math.random() < 0.5 ? '#3b3040' : '#5d5063'}"/>`).join('')}</g>`;
    const [stars, smoke] = fx.children;
    for (const p of stars.children) p.animate([{ transform: 'scale(.1)' }, { transform: 'scale(1.15)', offset: 0.35 }, { transform: 'scale(1)', opacity: 1, offset: 0.6 }, { transform: 'scale(.3)', opacity: 0 }], { duration: 620, fill: 'forwards', easing: 'ease-out' });
    for (const c of smoke.children) c.animate([{ transform: 'translate(0,0)', opacity: 0 }, { opacity: 0.95, offset: 0.25 }, { transform: `translate(${some(-190, 190)}px, ${some(-230, 30)}px)`, opacity: 0 }], { duration: some(1000, 1700), fill: 'forwards', easing: 'cubic-bezier(.1,.7,.4,1)' });
  } else {
    fx.innerHTML = Array.from({ length: 14 }, (_, i) => `<rect x="${x - 4}" y="${y - 110}" width="9" height="9" rx="2" fill="${['#ffd84a', '#5cc0ff', '#fff', '#ff9d3c'][i % 4]}"/>`).join('');
    [...fx.children].forEach((c, i) => c.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.cos(i / 14 * 6.28) * some(80, 150)}px, ${Math.sin(i / 14 * 6.28) * some(60, 120)}px)`, opacity: 0 }], { duration: some(500, 900), fill: 'forwards', easing: 'cubic-bezier(.1,.8,.4,1)' }));
  }
}

function fly(n, p) {
  const from = $('box').getBoundingClientRect(), to = $(`s${p}`).querySelector('.fish').getBoundingClientRect();
  return Promise.all(Array.from({ length: n }, async (_, i) => {
    await wait(i * 160);
    const el = document.createElement('div');
    el.className = 'fly'; el.innerHTML = icon.fish.replace('ico ', '').replace('<svg', '<svg width="40"'); document.body.append(el);
    const a = `translate(${from.x + from.width / 2 - 20}px, ${from.y}px) scale(1.6)`, b = `translate(${to.x + to.width / 2 - 20}px, ${to.y - 8}px) scale(.6)`;
    await el.animate([{ transform: a }, { transform: b }], { duration: Math.max(1, 520 * speed), easing: 'cubic-bezier(.5,0,.6,1)' }).finished;
    el.remove(); sounds.tap();
    if (i === n - 1) $('content').innerHTML = '';
  }));
}

function splash(big, small, kind) {
  const el = $('splash');
  el.className = ''; el.innerHTML = `${big}${small ? `<small>${small}</small>` : ''}`; void el.offsetWidth; el.className = `on ${kind === 'bomb' ? 'bad' : 'good'}`;
}

/** e は「opened」。tension 0〜1 */
async function reveal(e, tension) {
  const at = near(e.who), bomb = e.content === 'bomb', { snap } = e;
  hush(); actions(); say(ME, ''); say(FOE, '');
  if (tension > 0) {
    $('dim').style.opacity = 0.35 + tension * 0.35; note('');
    const beats = Math.round(1 + tension * 3), fake = tension > 0.5 && Math.random() < 0.3;
    for (let i = 0; i < beats; i++) {
      box(at, 'tremble'); sounds.beat(0.5 + (i + 1) / beats / 2); buzz([35, 90, 25]); await wait(210);
      box(at); await wait(460 - 220 * i / beats);
    }
    box(at, 'crack'); sounds.crack(); await wait(fake ? 260 : 330);
    if (fake) { box(at); await wait(620); box(at, 'crack'); sounds.crack(); await wait(150); }
  }
  $('dim').style.opacity = 0;
  $('content').innerHTML = bomb ? '' : content('fish');
  box(at, 'open quick'); burst(e.content, at);
  const hurt = bomb && !e.guard;
  if (bomb) {
    sounds.boom(); buzz([0, 220, 60, 160]);
    $('flash').animate([{ opacity: calm ? 0.3 : 0.95 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' });
    app.classList.add('quake'); setTimeout(() => app.classList.remove('quake'), 520);
  } else { sounds.fish(e.gain); buzz(30); }
  mood(e.who === FOE ? (hurt ? 'soot' : bomb ? 'shock' : 'happy') : bomb ? 'happy' : 'calm');
  count(e.content); counted = { n: counted.n - 1, b: counted.b - +bomb };
  splash(bomb ? 'ドカン！' : e.gain > 1 ? `魚${e.gain}匹！` : 'ごちそう！', verdict(e), e.content);
  s = { ...s, hp: snap.hp };
  if (hurt) {
    strips(); $(`s${e.who}`).querySelectorAll('.hp .ico')[s.hp[e.who]]
      ?.animate([{ transform: 'scale(2.4)', filter: 'none', opacity: 1 }, { transform: 'scale(1)' }], { duration: 700, easing: 'ease-out' });
  } else if (!bomb) { await wait(420); await fly(e.gain, e.who); s = { ...s, fish: snap.fish }; strips(); }
  await wait(e.passed ? 1500 : 900);
  $('fx').innerHTML = ''; count(); paw(ME); paw(FOE);
}

/** 1番の結果をひとことで */
function verdict(e) {
  const foe = who[FOE], bomb = e.content === 'bomb', lied = e.say !== e.content;
  if (!e.passed) return e.who === ME ? '' : `${foe}は自分で開けた`;
  if (e.guard) return bomb ? 'なべのふたで、へっちゃら！' : '';
  if (e.from === ME) return e.who === FOE ? (bomb ? `${foe}に開けさせた！` : `${foe}にごちそうしちゃった…`) : bomb ? '見やぶられた…' : `${foe}が引っかかった！`;
  if (e.who === ME) return bomb ? (lied ? `${foe}のうそに、だまされた…` : 'ドカンだと言ってたのに…') : lied ? `${foe}のうそを見やぶった！` : '読み勝ち！';
  return bomb ? (lied ? `${foe}のうそを見やぶった！` : '読み勝ち！') : lied ? `${foe}のうそに引っかかった…` : 'ほんとにごちそうだったのに…';
}

/* ---------- 起きたことの演出 ---------- */

/** 次の箱が左から来る */
async function bring(to) {
  const b = $('box');
  b.style.transition = 'none'; box('off'); $('content').innerHTML = ''; void b.getBoundingClientRect(); b.style.transition = '';
  box('mid'); sounds.slide(); await wait(520);
  box(to); await wait(420);
}
async function trickShow(p, key) {
  sounds.trick(); buzz([20, 40, 20]); splash(TRICKS[key].name, `${who[p]}の裏の手！<br>${TRICKS[key].text}`, 'fish'); await wait(1900);
}
/** 1番が終わったあと。次の箱を、番の人の前へ */
async function nextTurn(redeal) {
  if (s.winner !== null) return finish();
  heat(risk()); mood('calm'); gaze(0, 3); counted = { n: s.n, b: s.b };
  if (redeal) { box('off'); await wait(200); note('残りの中身がバレたので、<br>新しい8箱に入れかえ！'); count('new'); sounds.trick(); await wait(1500); }
  count(); note(s.turn === ME ? 'あなたの番' : `${who[FOE]}の番`); strips(s.turn); await bring(near(s.turn));
}
async function finish() {
  const won = s.winner === ME; strips(); hush(); mood(won ? 'shock' : 'happy'); (won ? sounds.win : sounds.lose)();
  if (solo) say(FOE, won ? 'くやしい……' : 'いただき！');
  splash(won ? '1本！' : 'とられた…', s.hp.includes(0) ? 'ドカン3回' : '魚5匹', won ? 'fish' : 'bomb'); await wait(2000);
}

const show = {
  async start(e) {
    showPool = false; tell = null; s = e.snap; stage();
    splash(`${e.no}本目`, `${who[e.first]}から`, 'fish'); note('魚5匹で勝ち。ドカン3回で負け'); await wait(1900);
    await nextTurn();
  },
  async look(e) {
    s = e.snap;
    if (e.who === ME) return; // 自分の分は、操作ボタンと一緒に出す
    gaze(0, 9); paw(FOE, LID); note(`${who[FOE]}がのぞいている……`); await wait(300); box('cat', 'crack'); sounds.creak(0.4); await wait(some(600, 900)); box('cat'); paw(FOE); gaze(0, 0); await wait(300);
  },
  async trick(e) {
    s = { ...e.snap }; strips(e.who); if (e.trick !== 'peek' || e.who === FOE) box(near(e.who));
    await trickShow(e.who, e.trick);
    if (e.trick === 'peek' && e.who === FOE) { say(ME, ''); paw(FOE, LID); box('cat', 'crack'); await wait(900); box('cat'); paw(FOE); await wait(300); }
  },
  async pass(e) {
    s = e.snap; actions(); hush(); note(''); box(near(e.who)); await wait(200);
    if (e.nail) await trickShow(e.who, 'nail');
    const to = 1 - e.who; tell = e.who === FOE ? e.tell ?? null : null;
    box('mid'); await wait(180);
    say(e.who, SAY[e.say]); paw(e.who, e.who === ME ? 392 : 244); sounds.shove(); box(near(to)); await wait(420); paw(e.who);
    if (!solo && e.who === FOE && e.ms > 3000) { note(`${Math.round(e.ms / 1000)}秒まよって、渡してきた`); await wait(900); }
  },
  async opened(e) {
    const last = e.snap.winner !== null, foeOpen = e.who === FOE;
    actions(); hush(); lift(0); mood('calm'); box(near(e.passed ? 1 - e.from : e.from));
    if (e.guard) await trickShow(e.who, 'guard');
    if (!e.passed) { if (foeOpen) { paw(FOE, LID); await wait(350); } await reveal(e, 0); }
    else if (e.pushed && foeOpen) { // あなたがつき返した
      note('つき返した！'); gaze(0, 7); say(FOE, ''); paw(ME, 392); sounds.shove(); box('cat'); await wait(420); paw(ME);
      paw(FOE, LID); await wait(500); await reveal(e, last ? 1 : 0.75);
    } else if (e.pushed) {
      say(ME, ''); say(FOE, 'いらない！'); note(`${who[FOE]}がつき返してきた！`); paw(FOE, 244); sounds.shove(); box('me'); await wait(800); paw(FOE);
      paw(ME, 440); await wait(500); await reveal(e, 0.2);
    } else { if (foeOpen) paw(FOE, LID); await reveal(e, last ? 0.95 : 0.58); }
    s = e.snap; await nextTurn(e.redeal);
  },
  async toss(e) {
    actions(); hush(); mood('calm'); strips(e.who); await trickShow(e.who, 'toss'); say(ME, ''); say(FOE, '');
    $('content').innerHTML = content(e.content); box(near(e.who), 'open'); sounds.crack();
    note(`捨てた箱の中身は…… ${e.content === 'fish' ? '魚！' : 'ドカン！'}`); count(e.content); await wait(1900);
    s = e.snap; await nextTurn(e.redeal);
  },
};

/* ---------- 今の操作 ---------- */

/** 追いついた時点の画面。shown が同じなら描き直さない（入力中の文字や長押しを消さない） */
function settle() {
  const { phase, me, players } = view, foeOnline = players[1 - me?.i]?.online;
  const key = [phase, view.seq, me?.i, me?.box, me?.trick, players.map((p) => `${p.name},${p.cat},${p.online},${p.ready}`).join('|'), view.picked, copied].join('/');
  if (key !== shown) {
    shown = key; tellLoop(false); app.querySelector('.absent')?.remove();
    if (!me) spectator();
    else if (phase === 'LOBBY') lobby();
    else if (phase === 'PICK') pick();
    else if (phase === 'RESULT') result();
    else if (phase === 'GAME_END') { note(`${s.wins[0]} 対 ${s.wins[1]}`); actions(...nextButton('次へ')); }
    else turn();
    if (me && phase !== 'LOBBY' && !foeOnline) absent();
  }
  if (me && phase === 'PLAY') signals();
  net.idle?.();
}

const iAmReady = () => view.players[view.me.i].ready;
const nextButton = (label) => (iAmReady()
  ? [`<p class="waiting">${who[FOE]}を待っています…</p>`]
  : [(view.players[1 - view.me.i].ready && !solo ? `<p class="waiting">${who[FOE]}は準備OK</p>` : '') + btn('next', label, '', 'main full'), () => send('READY')]);

/** 送れなかったとき（接続切れ）は、ボタンを出し直す */
function send(type, data) { if (!net.send(type, data)) { shown = ''; settle(); } }
const move = (act, extra = {}) => { actions(); send('ACT', { act, ms: performance.now() - since, ...extra }); };

function turn() {
  const { me } = view, mine = (s.phase === 'TURN') === (s.turn === ME), p = risk(), trick = !s.used[ME] && me.trick;
  since = performance.now(); strips(mine ? ME : FOE);
  const extra = (when) => (trick && TRICKS[trick].when === when && !(trick === 'free' && !s.fish[FOE]) && !(trick === 'nail' && s.nailed) ? btn(trick, `裏の手「${TRICKS[trick].name}」`, TRICKS[trick].text, 'trick') : '');
  if (s.phase === 'TURN' && mine) {
    if (!view.looked) { note('次の箱が来た'); return actions(btn('look', 'そっとのぞく', '', 'main full'), () => { actions(); send('LOOK'); }); }
    const c = me.box;
    $('content').innerHTML = content(c); box('me', 'peek'); sounds.creak(0.5); if (c === 'bomb') { sounds.beat(1); buzz(40); }
    gaze(0, -1); // 相手はこちらの顔を見ている
    note(c === 'fish' ? `魚だ！ どうする？${hints[1]++ < 2 ? '<br><small>渡して、つき返されたら魚3匹</small>' : ''}` : `ドカンだ！ ${who[FOE]}に開けさせよう`);
    const words = btn('pass:fish', `「${SAY.fish}」`, 'と言って渡す') + btn('pass:bomb', `「${SAY.bomb}」`, 'と言って渡す');
    return actions((c === 'fish' ? btn('open', '自分で開ける', '確実に、魚＋1', 'full main') : '') + words + extra('turn'), (act) => {
      if (act === 'nail') { note('くぎづけ！ なんと言って渡す？'); return actions(words, (a) => move('nail', { say: a.split(':')[1] })); }
      const [a, word] = act.split(':'); move(a, word ? { say: word } : {});
    });
  }
  if (s.phase === 'REPLY' && mine) {
    heartbeat(p); gaze(0, 1); tellLoop(tell);
    if (me.box) { $('content').innerHTML = content(me.box); box('me', 'peek'); }
    note(me.box ? (me.box === 'fish' ? '中身は魚だ！' : '中身はドカンだ！') : s.nailed ? 'くぎづけ！ つき返せない' : `ほんと？ うそ？${hints[0]++ < 2 ? `<br><small>${who[FOE]}の顔をよく見て</small>` : ''}`);
    return actions(btn('open', '開ける', pair('自分', 1), `hold main ${s.nailed ? 'full' : ''}`) + (s.nailed ? '' : btn('push', 'つき返す', pair(who[FOE], RULES.bonus))) + extra('reply'), (act) => move(act));
  }
  // 相手が決めている
  if (s.phase === 'REPLY') { heartbeat(p); note(`${who[FOE]}が考えている……`); ponder(); } else { hush(); note(view.looked ? `${who[FOE]}が中身を見た。どう出る？` : `${who[FOE]}の番`); }
  actions(solo ? '' : `<p class="waiting">顔で、ゆさぶる</p><div class="faces">${Object.entries(FACES).map(([k, f]) => `<button type="button" data-face="${k}" aria-label="${f.name}" aria-pressed="${view.live.face?.[view.me.i] === k}">${portrait(cats[ME], f.look)}</button>`).join('')}</div>`);
}

/** CPUのしぐさ。くり返し見せる */
let telling = 0;
function tellLoop(t) {
  clearInterval(telling); if (!t) return;
  mood('calm', t);
  telling = setInterval(() => { if (!$('cat')) return; mood('calm'); setTimeout(() => { if ($('cat') && telling) mood('calm', t); }, 500); }, 2600);
}
/** 箱とこちらを、かわるがわる見る */
async function ponder() {
  const key = shown;
  for (let i = 0; key === shown && !busy; i++) { gaze(0, i % 2 ? 0 : 8); await wait(some(700, 1300)); }
}

/** 相手の指と表情。箱がこちらに演出で追いついているときだけ映す */
function signals() {
  const now = view.live, foe = 1 - view.me.i, f = now.face?.[foe], waiting = s.phase === 'REPLY' && s.turn === ME;
  if (f && f !== live?.face?.[foe]) { mood(...FACES[f].look); sounds.say(true); }
  if (waiting && !!now.hold !== !!live?.hold) {
    if (now.hold) { paw(FOE, LID); lift(1); sounds.creak(0.6); sounds.beat(0.9); buzz(30); note(`${who[FOE]}が、ふたに手をかけた……！`); }
    else { paw(FOE); lift(0); note(`${who[FOE]}が手を引っこめた${now.drops > 1 ? `（${now.drops}回目）` : ''}`); }
  }
  live = now;
}

/* ---------- 対戦の外の画面 ---------- */

function sheet(html, then = null, p = 0) { hush(); heat(p); app.className = 'sheet'; app.innerHTML = html; onAct = then; scrollTo(0, 0); }

const spectator = () => sheet(`<h2>この部屋は2人そろっています</h2><p>新しく遊ぶときは、入口から部屋を作ってください。</p><a class="btn main" href="../">入口へ</a>`);

function lobby() {
  const foe = view.players[1 - view.me.i];
  if (foe) {
    const title = foe.name === GUEST ? '相手が来ました！' : `${esc(foe.name)}と対戦`;
    if (iAmReady()) return sheet(`<div class="versus">${[view.players[view.me.i], foe].map((p) => (p.ready ? portrait(p.cat) : '<span>？</span>')).join('')}</div><h2>${title}</h2><p>スマホの画面は、おたがいに見せないように。顔は、よく見せて。</p><p class="waiting">相手を待っています…</p>`);
    if ($('name')) { $('lobbyTitle').innerHTML = title; $('foeReady').textContent = foe.ready ? '相手は準備できています' : ''; return; } // 入力中の名前を消さない
    return sheet(`<h2 id="lobbyTitle">${title}</h2>${how()}
      <form><label for="name">あなたの名前<small>（なくてもOK）</small></label><input id="name" name="name" maxlength="10" autocomplete="nickname" value="${esc(savedName())}" placeholder="例：カイ">
      <fieldset class="cats"><legend>あなたの猫</legend>${CAST.pick.map((k) => `<label><input type="radio" name="cat" value="${k}" ${k === myCat() ? 'checked' : ''}>${portrait(k)}<span>${CATS[k].name}</span></label>`).join('')}</fieldset>
      <p id="foeReady" class="waiting">${foe.ready ? '相手は準備できています' : ''}</p><button class="btn main" id="ready">準備OK</button></form>`);
  }
  const canSend = navigator.share || navigator.clipboard;
  sheet(`<h2>相手に読んでもらう</h2><p>相手のスマホのカメラでこのQRコードを読むと、対戦相手としてつながります。</p>
    <div class="qr" role="img" aria-label="参加用のQRコード">${invite.qr}</div>${canSend ? btn('invite', copied ? 'リンクをコピーしました' : 'リンクを送る') : ''}<a href="../">入口に戻る</a>`, share);
}
async function share() {
  try {
    if (navigator.share) await navigator.share({ title: TITLE, text: `${TITLE}で対戦しよう`, url: invite.url });
    else { await navigator.clipboard.writeText(invite.url); copied = true; }
  } catch { /* 共有をやめただけなら何もしない */ }
  if (view.phase === 'LOBBY') { onAct = share; settle(); }
}

function pick() {
  const mine = view.me.trick;
  sheet(`<h2>裏の手を1つ選ぶ</h2><p>1本に1回だけ使える。${who[FOE]}も、この3つから1つ選ぶ。何を選んだかは、使うまでひみつ。</p>
    <div class="pick">${view.pool.map((k) => btn(k, `<em>${TRICKS[k].when === 'turn' ? '自分の番に使う' : '渡されたときに使う'}</em>${TRICKS[k].name}`, TRICKS[k].text, k === mine ? 'main' : '').replace('<button', mine ? '<button disabled' : '<button')).join('')}</div>
    ${mine ? `<p class="waiting">${who[FOE]}が選んでいます…</p>` : ''}`, (k) => send('PICK', { trick: k }), 0.45);
}

function result() {
  const won = s.wins[ME] > s.wins[FOE], { stats, me } = view, at = [me.i, 1 - me.i], sec = (ms) => `${Math.round(ms / 1000)}秒`;
  if (!$('again') && !iAmReady()) (won ? sounds.win : sounds.lose)();
  const [html, then] = nextButton('もう一度勝負する');
  sheet(`${scene(cats[FOE], cats[ME])}<h1>${won ? '勝ち！' : '負け…'}</h1><p class="score">${s.wins.join(' − ')}</p>
    <ul class="facts"><li>だまし合いに勝った回数<b>${stats.won[at[0]]} 対 ${stats.won[at[1]]}</b></li>
    ${solo ? `<li>${who[FOE]}が、ドカンを渡すときのクセ<b>${HABITS[net.habit]}</b></li>` : `<li>いちばん長くまよった時間<b>${sec(stats.slow[at[0]])} 対 ${sec(stats.slow[at[1]])}</b></li>`}</ul>
    ${solo ? `<p>${who[FOE]}のクセは、勝負のたびに変わります。</p>` : ''}${html}${solo ? '<button type="button" class="link" id="home">入口に戻る</button>' : '<a href="../">入口に戻る</a>'}`, then, won ? 0 : 0.6);
  $('home')?.addEventListener('click', () => location.reload());
  $('box').style.display = 'none'; mood(won ? 'soot' : 'happy');
}

/** 対戦中に相手の接続が切れたときの案内 */
function absent() {
  const p = document.createElement('div');
  p.className = 'absent'; p.innerHTML = `<p><b>${who[FOE]}の接続が切れています。</b>戻ると続きから遊べます。</p><button type="button" class="chip" id="quit">やめて最初に戻る</button>`;
  app.append(p); $('quit').addEventListener('click', () => net.send('QUIT'));
}

export const how = () => `<ul class="how"><li>${icon.box}箱の中身は、魚かドカン。<br>自分の番だけ、のぞける。</li>
  <li>${icon.paw}自分で開けるか、うそをついて渡すか。渡されたら、開けるか、つき返すか。</li>
  <li>${icon.fish}魚5匹で勝ち。ドカン3回で負け。</li></ul>`;

/* ---------- 届いた状態を順番にさばく ---------- */

/** 部屋では 0 と 1 が決まっている。自分がいつも 0 になるように入れかえる */
function flip(e, i) {
  if (!i) return e;
  const o = { ...e }, x = (p) => (p === null || p === undefined ? p : 1 - p), snapOf = (v) => ({ ...v, turn: x(v.turn), winner: x(v.winner), hp: [v.hp[1], v.hp[0]], fish: [v.fish[1], v.fish[0]], used: [v.used[1], v.used[0]], tricks: [v.tricks[1], v.tricks[0]], wins: [v.wins[1], v.wins[0]] });
  for (const k of ['who', 'from', 'first']) if (k in o) o[k] = x(o[k]);
  o.snap = snapOf(o.snap);
  return o;
}

/** 読み込み直したときなど、途中からいきなり今の場面を出す */
function restore() {
  stage(); showPool = false; tell = null;
  if (view.phase !== 'PLAY') return;
  $('box').style.transition = 'none'; box(near(s.phase === 'TURN' ? s.turn : 1 - s.turn));
  if (s.phase === 'REPLY') say(s.turn, SAY[view.say]);
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    for (;;) {
      const { me, log = [] } = view;
      if (!me || !log.length) { seen = view.seq; break; }
      who = me ? [solo ? 'あなた' : `${esc(view.players[me.i].name)}`, esc(view.players[1 - me.i]?.name ?? '相手')] : who;
      if (!solo) cats = [view.players[me.i].cat, view.players[1 - me.i]?.cat ?? CAST.foe];
      const last = log.at(-1);
      if (seen === null || seen < log[0].i - 1 || seen > last.i) {
        if (last.type === 'start') seen = last.i - 1; else { seen = last.i; s = flip(last, me.i).snap; restore(); }
      }
      const e = log.find((x) => x.i > seen);
      if (!e) break;
      seen = e.i; shown = ''; live = null; tellLoop(false); onAct = null; release();
      await show[e.type](flip(e, me.i));
    }
  } finally { busy = false; }
  settle();
}

/**
 * @param {{ connect: (handlers) => {send: Function, idle?: Function}, solo?: boolean, invite?: {url: string, qr: string} }} options
 */
export function startPlay(options) {
  ({ solo = false, invite = null } = options);
  let entered = false;
  net = options.connect({
    onStatus(ok) { const o = $('offline'); if (o) o.hidden = ok; if (ok) { shown = ''; entered = false; } },
    onState(next) {
      view = next;
      // 名前を聞く前に部屋へ入れて、すぐQRコードを出す。名前は2人そろってから入れる
      if (!solo && !entered && view.phase === 'LOBBY' && !view.me) { entered = true; if (view.players.filter((p) => p.online).length < 2) { net.send('JOIN', { name: savedName() || GUEST }); return; } }
      pump();
    },
  });
}
