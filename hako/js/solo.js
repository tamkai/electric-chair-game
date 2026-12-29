/** ひとり用の画面。進行と演出はここ、ルールは rules.js、相手は cpu.js。 */
import { RULES, TRICKS, dealTricks, left, legal, newGame, step } from './rules.js';
import { Cpu, HABITS } from './cpu.js';
import { mute, sounds } from './sound.js';
import { content, icon, scene, speaker } from './art.js';

const ME = 0, CPU = 1, WHO = ['あなた', 'クロ'], SAY = { fish: 'ごちそうだよ', bomb: 'ドカンだよ' };
const app = document.getElementById('app'), $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const speed = new URLSearchParams(location.search).has('fast') ? 0.03 : 1;
const wait = (ms) => new Promise((done) => setTimeout(done, ms * speed));
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* 対応していない端末 */ } };
const some = (a, b) => a + Math.random() * (b - a);
const RED = [[0, '#0a5f63'], [0.3, '#1a4f86'], [0.45, '#5f2f86'], [0.6, '#98234f'], [0.8, '#a3160f']];

let match, s, cpu, pool, showPool = false, counted = null;

/* ---------- 部品 ---------- */

const btn = (act, label, sub = '', kind = '') => `<button type="button" class="btn ${kind}" id="a-${act.replace(':', '-')}" data-act="${act}"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;

/** ボタンが選ばれるのを待つ。class="hold" は長押しで決まり、途中で離せばやめられる。 */
function ask(root = app) {
  return new Promise((done) => {
    let live = null;
    const finish = (act) => { drop(); off.abort(); done(act); };
    const drop = () => {
      if (!live) return;
      cancelAnimationFrame(live.raf); live.b.style.setProperty('--p', 0); lift(0); live = null;
    };
    const off = new AbortController(), on = (type, f) => root.addEventListener(type, f, { signal: off.signal });
    const target = (e) => e.target.closest?.('[data-act]');
    on('click', (e) => {
      const b = target(e);
      if (!b) return;
      if (b.classList.contains('hold')) {
        if (e.detail === 0) finish(b.dataset.act); // キーボードや読み上げからは、押すだけで決まる
        return;
      }
      e.stopPropagation(); sounds.tap(); finish(b.dataset.act); // 次の画面のボタン待ちに、このタップを届けない
    });
    on('pointerdown', (e) => {
      const b = target(e);
      if (!b?.classList.contains('hold') || live) return;
      b.setPointerCapture?.(e.pointerId);
      const from = performance.now(); let beat = 0;
      live = { b, raf: 0 };
      const tick = (now) => {
        const k = Math.min(1, Math.max(0, (now - from) / (950 * speed)));
        b.style.setProperty('--p', k); lift(k);
        if (k * 3 > beat) { beat++; sounds.creak(k); sounds.beat(0.5 + k / 2); buzz(15 + 20 * k); }
        if (k >= 1) finish(b.dataset.act); else live.raf = requestAnimationFrame(tick);
      };
      live.raf = requestAnimationFrame(tick);
    });
    for (const t of ['pointerup', 'pointercancel']) on(t, () => {
      if (!live) return;
      drop(); note('長押しで開く。離せばやめられる');
    });
    on('contextmenu', (e) => { if (target(e)) e.preventDefault(); });
  });
}
/** ふたが少しずつ持ち上がる */
function lift(k) { const lid = $('lid'); if (lid) { lid.style.transition = k ? 'none' : ''; lid.style.transform = k ? `translate(${k > 0.3 && !calm ? some(-1.5, 1.5) * k : 0}px, ${-9 * k}px)` : ''; } }

const pair = (who, n) => `<span class="pair">${icon.fish}${who}＋${n}</span> <span class="pair">${icon.bomb}${who}</span>`;
const note = (html) => { const n = $('note'); if (n) n.innerHTML = html; };
const actions = (html = '') => { $('actions').innerHTML = html; };
const mood = (m, tell = '') => { $('cat').setAttribute('class', `m-${m}${tell ? ` t-${tell}` : ''}`); };
const gaze = (x, y) => { $('cat').style.setProperty('--px', `${x}px`); $('cat').style.setProperty('--py', `${y}px`); };
const SPOT = { off: [-170, 330, 0.8], cat: [195, 306, 0.8], mid: [195, 338, 1], me: [195, 380, 1.2] };
function box(spot, cls = '') { const [x, y, z] = SPOT[spot], b = $('box'); b.style.transform = `translate(${x}px, ${y}px) scale(${z})`; b.setAttribute('class', cls); }
/** 前足。y を省くと、もとの場所に戻す */
const paw = (who, y) => { $(who === ME ? 'myPaw' : 'catPaw').style.transform = y ? `translate(195px, ${y}px)` : who === ME ? 'translate(195px, 900px)' : 'translate(262px, 272px)'; };
function say(who, text) {
  const el = $(who === ME ? 'mySay' : 'catSay');
  if (text) { el.textContent = text; sounds.say(who === CPU); }
  el.classList.toggle('on', !!text);
}

function strips(now = null) {
  const f = (p) => {
    const st = $(`s${p}`), t = s.tricks[p], hp = s.hp[p];
    st.className = `strip p${p} ${now === p ? 'now' : ''} ${hp === 1 ? 'last' : ''}`;
    st.innerHTML = `<b>${WHO[p]}</b><span class="wins" role="img" aria-label="${match.wins[p]}本">${Array.from({ length: RULES.wins }, (_, i) => `<i class="${i < match.wins[p] ? 'on' : ''}"></i>`).join('')}</span>
      <span class="hp" role="img" aria-label="ライフ${hp}">${Array.from({ length: RULES.hp }, (_, i) => icon.heart.replace('heart', `heart ${i < hp ? '' : 'off'}`)).join('')}</span>
      <span class="fish ${s.fish[p] >= 3 ? 'near' : ''}" role="img" aria-label="魚${s.fish[p]}匹">${Array.from({ length: RULES.fish }, (_, i) => icon.fish.replace('fishy', `fishy ${i < s.fish[p] ? '' : 'off'}`)).join('')}</span>
      ${t && p === CPU ? `<button type="button" class="chip ${s.used[p] ? 'spent' : ''}" id="foeTrick" aria-label="クロの裏の手">裏</button>` : ''}
      ${p === CPU ? `<button type="button" class="icon" id="mute" aria-label="音を${mute() ? '出す' : '消す'}">${speaker(mute())}</button>` : ''}`;
  };
  f(ME); f(CPU);
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('#mute');
  if (b) { const off = mute(!mute()); b.innerHTML = speaker(off); b.setAttribute('aria-label', `音を${off ? '出す' : '消す'}`); }
  if (e.target.closest('#foeTrick')) { showPool = !showPool; count(); }
});

const risk = () => { const { n, b } = left(s); return b / n; };
/** 残りの中身。開いた1つは、はじけて消える。 */
function count(gone = null) {
  const el = $('count');
  if (showPool && pool) { el.className = ''; el.innerHTML = s.used[CPU] ? `クロはもう使った（${TRICKS[s.tricks[CPU]].name}）` : `クロの裏の手は ${pool.map((k) => TRICKS[k].name).join('・')} のどれか`; return; }
  const { n, b } = counted, row = (k, m) => Array.from({ length: m }, (_, i) => icon[k].replace('ico ', `ico ${gone === k && i === m - 1 ? 'gone ' : ''}`).replace('<svg', `<svg style="--i:${i}"`)).join('');
  el.className = gone === 'new' ? 'new' : '';
  el.innerHTML = `残り${n}箱 <span class="pips" role="img" aria-label="魚${n - b}、ドカン${b}">${row('fish', n - b)}</span><span class="pips" aria-hidden="true">${row('bomb', b)}</span>`;
}
function heat(p) { let i = 0; while (i < RED.length - 1 && p >= RED[i + 1][0]) i++; document.body.style.setProperty('--bg', RED[i][1]); }

/** 考えているあいだの心音。危ないほど速い。 */
let pulse = 0;
function heartbeat(p) { clearInterval(pulse); if (p > 0.3) pulse = setInterval(() => { if (!document.hidden) sounds.beat(0.25 + p * 0.4); }, (1500 - 900 * p)); }
const hush = () => clearInterval(pulse);

function stage() {
  app.className = 'play';
  app.innerHTML = `<div id="s1"></div>
    <section id="scene" aria-label="テーブル">${scene()}<div id="dim"></div><p class="bubble" id="catSay" aria-live="polite"></p><p class="bubble" id="mySay"></p><div id="splash" aria-live="assertive"></div></section>
    <div id="count"></div><div id="note" aria-live="polite"></div><div id="actions"></div><div id="s0"></div>`;
  counted = left(s); count('new'); strips();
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

function fly(n, who, at) {
  const from = $('box').getBoundingClientRect(), to = $(`s${who}`).querySelector('.fish').getBoundingClientRect();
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

/** e は step() の結果。story はこの1番のあらまし { from, say, passed }。tension 0〜1 */
async function reveal(e, story, tension) {
  const at = e.who === ME ? 'me' : 'cat', bomb = e.content === 'bomb';
  hush(); actions(); say(ME, ''); say(CPU, '');
  $('content').innerHTML = content(e.content);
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
  box(at, 'open quick');
  burst(e.content, at);
  const hurt = bomb && !e.guard;
  if (bomb) {
    sounds.boom(); buzz([0, 220, 60, 160]);
    $('flash').animate([{ opacity: calm ? 0.3 : 0.95 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' });
    app.classList.add('quake'); setTimeout(() => app.classList.remove('quake'), 520);
    $('content').innerHTML = '';
  } else { sounds.fish(e.gain); buzz(30); }
  mood(e.who === CPU ? (hurt ? 'soot' : bomb ? 'shock' : 'happy') : bomb ? 'happy' : 'calm');
  counted.n--; if (bomb) counted.b--;
  counted = { n: counted.n + 1, b: counted.b + +bomb }; count(bomb ? 'bomb' : 'fish');
  counted = { n: counted.n - 1, b: counted.b - +bomb };

  const { text, good } = verdict(e, story);
  match.reads[0] += good === true; match.reads[1] += good !== null;
  splash(bomb ? 'ドカン！' : e.gain > 1 ? `魚${e.gain}匹！` : 'ごちそう！', text, e.content);
  if (hurt) {
    strips(); const h = $(`s${e.who}`).querySelectorAll('.hp .ico')[s.hp[e.who]];
    h?.animate([{ transform: 'scale(2.4)', filter: 'none', opacity: 1 }, { transform: 'scale(1)' }], { duration: 700, easing: 'ease-out' });
  }
  if (!bomb) { await wait(420); await fly(e.gain, e.who, at); strips(); }
  await wait(story.passed ? 1500 : 900);
  $('fx').innerHTML = ''; count(); paw(ME); paw(CPU);
}

/** 1番の結果をひとことで。good は、あなたの読みが当たったか（読みがなければ null） */
function verdict(e, { from, say: word, passed }) {
  if (!passed) return { text: e.who === ME ? '' : 'クロは自分で開けた', good: null };
  const lied = word !== e.content, bomb = e.content === 'bomb';
  if (e.guard) return { text: bomb ? 'なべのふたで、へっちゃら！' : '', good: null };
  if (from === ME) return e.who === CPU
    ? { text: bomb ? 'クロに開けさせた！' : 'クロにごちそうしちゃった…', good: bomb }
    : { text: bomb ? '見やぶられた…' : 'クロが引っかかった！', good: !bomb };
  if (e.who === ME) return { text: bomb ? (lied ? 'クロのうそに、だまされた…' : 'ドカンだと言ってたのに…') : lied ? 'クロのうそを見やぶった！' : '読み勝ち！', good: !bomb };
  return { text: bomb ? (lied ? 'クロのうそを見やぶった！' : '読み勝ち！') : lied ? 'クロのうそに引っかかった…' : 'ほんとにごちそうだったのに…', good: bomb };
}

/* ---------- 1番の流れ ---------- */

async function arrive(redeal) {
  heat(risk()); mood('calm'); gaze(0, 3);
  if (redeal) { box('off'); await wait(200); note('残りの中身がバレたので、<br>新しい8箱に入れかえ！'); counted = left(s); count('new'); sounds.trick(); await wait(1500); }
  counted = left(s); count();
}
/** 次の箱が左から来る */
async function bring(to) {
  const b = $('box');
  b.style.transition = 'none'; box('off'); $('content').innerHTML = ''; void b.getBoundingClientRect(); b.style.transition = '';
  box('mid'); sounds.slide(); await wait(520);
  box(to); await wait(420);
}
async function trickShow(who, key) {
  sounds.trick(); buzz([20, 40, 20]); strips(who);
  splash(TRICKS[key].name, `${WHO[who]}の裏の手！<br>${TRICKS[key].text}`, 'fish'); await wait(1900);
}

/** 渡された側が決める。戻り値は step の結果 */
async function handOver(from, word, tell) {
  const story = { from, say: word, passed: true }, to = 1 - from, p = risk();
  box('mid'); await wait(180);
  say(from, SAY[word]); paw(from, from === ME ? 392 : 236); sounds.shove(); box(to === ME ? 'me' : 'cat'); await wait(420); paw(from);
  if (to === CPU) return cpuReply(story, p);
  return myReply(story, tell, p);
}

async function myReply(story, tell, p) {
  strips(ME); mood('calm', tell); gaze(0, 1); heartbeat(p);
  const again = tell && setInterval(() => { const c = $('cat'); if (!c) return; mood('calm'); setTimeout(() => $('cat') && !done && mood('calm', tell), 500); }, 2600);
  let known = null, done = false;
  const nailed = s.nailed;
  try {
    for (;;) {
      const can = legal(s), t = s.tricks[ME];
      note(known ? (known === 'fish' ? '中身は魚だ！' : '中身はドカンだ！') : nailed ? 'くぎづけ！ つき返せない' : match.hints++ < 2 ? 'ほんと？ うそ？<br><small>クロの顔をよく見て</small>' : 'ほんと？ うそ？');
      actions(btn('open', '開ける', pair('自分', 1), `hold main ${nailed ? 'full' : ''}`)
        + (can.includes('push') ? btn('push', 'つき返す', pair('クロ', RULES.bonus)) : '')
        + (can.includes(t) ? btn(t, `裏の手「${TRICKS[t].name}」`, TRICKS[t].text, 'trick') : ''));
      const act = await ask($('actions'));
      if (act === 'peek') {
        const e = step(s, act); known = e.content; actions(); await trickShow(ME, act);
        $('content').innerHTML = content(known); box('me', 'peek'); await wait(1100); box('me'); strips(ME); continue;
      }
      done = true; clearInterval(again); hush(); actions();
      const e = step(s, act);
      if (act === 'toss') { await tossed(e, ME); return e; }
      if (act === 'guard') await trickShow(ME, act);
      if (act === 'push') {
        note('つき返した！'); mood('calm'); gaze(0, 7); say(CPU, ''); paw(ME, 392); sounds.shove(); box('cat'); await wait(420); paw(ME);
        paw(CPU, 262); await wait(500); await reveal(e, story, 0.75 + (s.winner !== null ? 0.25 : 0));
      } else await reveal(e, story, known ? 0 : 0.6 + (s.winner !== null ? 0.4 : 0));
      return e;
    }
  } finally { done = true; clearInterval(again); hush(); }
}

async function cpuReply(story, p) {
  strips(CPU); actions(); note('クロが考えている……'); heartbeat(p); mood('calm');
  gaze(0, 8); await wait(some(600, 1000)); gaze(0, 0); await wait(some(600, 1200)); gaze(0, 8); await wait(some(300, 800));
  let a = cpu.reply(s, story.say);
  if (a.act === 'peek') {
    const e = step(s, 'peek'); await trickShow(CPU, 'peek');
    paw(CPU, 262); await wait(900); paw(CPU); a = cpu.reply(s, story.say, e.content); await wait(500);
  }
  const fake = !s.nailed && Math.random() < 0.4;
  if (a.act === 'open' || (a.act === 'push' && fake)) { paw(CPU, 262); await wait(700); }
  if (a.act === 'open' && fake) { paw(CPU, 228); gaze(0, 0); await wait(700); gaze(0, 8); paw(CPU, 262); await wait(500); }
  hush();
  const e = step(s, a.act);
  if (a.act === 'toss') { await tossed(e, CPU); return e; }
  if (a.act === 'guard') await trickShow(CPU, 'guard');
  if (a.act === 'push') {
    say(ME, ''); say(CPU, 'いらない！'); note('クロがつき返してきた！'); paw(CPU, 250); sounds.shove(); box('me'); await wait(800); paw(CPU);
    paw(ME, 440); await wait(500);
    await reveal(e, story, 0.2);
  } else { note(''); await reveal(e, story, 0.55 + (s.winner !== null ? 0.35 : 0)); }
  return e;
}

async function tossed(e, who) {
  await trickShow(who, 'toss'); say(ME, ''); say(CPU, '');
  $('content').innerHTML = content(e.content); box(who === ME ? 'me' : 'cat', 'open'); sounds.crack();
  note(`捨てた箱の中身は…… ${e.content === 'fish' ? '魚！' : 'ドカン！'}`); counted = { ...counted }; count(e.content); await wait(1900);
}

async function myTurn() {
  await bring('me'); strips(ME); say(CPU, ''); let seen = false;
  const extra = s.again;
  note(`${extra ? '' : 'あなたの番。'}次の箱が来た`);
  actions(btn('look', 'そっとのぞく', '', 'main full')); await ask($('actions'));
  const c = s.box;
  $('content').innerHTML = content(c); box('me', 'peek'); sounds.creak(0.5); if (c === 'bomb') { sounds.beat(1); buzz(40); }
  gaze(0, -1); // クロはこちらの顔を見ている
  for (;;) {
    const can = legal(s), t = s.tricks[ME];
    note(c === 'fish' ? '魚だ！ どうする？' : 'ドカンだ！ クロに開けさせよう');
    actions((c === 'fish' ? btn('open', '自分で開ける', '確実に、魚＋1', 'full main') : '')
      + btn('pass:fish', '「ごちそうだよ」', 'と言って渡す') + btn('pass:bomb', '「ドカンだよ」', 'と言って渡す')
      + (can.includes(t) ? btn(t, `裏の手「${TRICKS[t].name}」`, TRICKS[t].text, 'trick') : ''));
    if (c === 'fish' && !seen && match.hints2++ < 2) note('魚だ！ どうする？<br><small>渡して、つき返されたら魚3匹</small>');
    seen = true;
    let act = await ask($('actions')), nail = false;
    if (act === 'open') { const e = step(s, 'open'); await reveal(e, { from: ME }, 0); return { e, c }; }
    if (act === 'free' || act === 'again') { step(s, act); actions(); await trickShow(ME, act); strips(ME); continue; }
    if (act === 'nail') { nail = true; note('くぎづけ！ なんと言って渡す？'); actions(btn('pass:fish', '「ごちそうだよ」', 'と言って渡す') + btn('pass:bomb', '「ドカンだよ」', 'と言って渡す')); act = await ask($('actions')); }
    const word = act.split(':')[1];
    actions(); note(''); step(s, nail ? 'nail' : 'pass'); box('me'); await wait(250);
    if (nail) await trickShow(ME, 'nail');
    return { e: await handOver(ME, word), c, word };
  }
}

async function cpuTurn() {
  strips(CPU); say(CPU, ''); actions(); note('クロの番'); await bring('cat');
  gaze(0, 9); paw(CPU, 262); await wait(300); box('cat', 'crack'); await wait(some(600, 900)); box('cat'); paw(CPU); gaze(0, 0); note('クロが箱をのぞいた……'); await wait(some(500, 1100));
  let a;
  for (;;) { a = cpu.turn(s); if (a.act !== 'free' && a.act !== 'again') break; step(s, a.act); await trickShow(CPU, a.act); strips(CPU); }
  const e = step(s, a.act);
  if (a.act === 'open') { paw(CPU, 262); await wait(350); await reveal(e, { from: CPU }, 0); return e; }
  if (a.act === 'nail') await trickShow(CPU, 'nail');
  return handOver(CPU, a.say, a.tell);
}

/* ---------- 試合 ---------- */

async function playGame(first, tricks) {
  s = newGame({ first, tricks }); showPool = false; stage(); heat(risk());
  splash(`${match.wins[0] + match.wins[1] + 1}本目`, first === ME ? 'あなたから' : 'クロから', 'fish'); note('魚5匹で勝ち。ドカン3回で負け'); await wait(1900);
  while (s.phase !== 'OVER') {
    let e;
    if (s.turn === ME) { const r = await myTurn(); e = r.e; cpu.learn(r.c, !!r.word, r.word); } else e = await cpuTurn();
    if (s.phase !== 'OVER') await arrive(e.redeal);
  }
  const won = s.winner === ME; match.wins[s.winner]++; strips(); hush();
  mood(won ? 'shock' : 'happy'); (won ? sounds.win : sounds.lose)(); say(CPU, won ? 'くやしい……' : 'いただき！');
  splash(won ? '1本！' : 'とられた…', s.hp.includes(0) ? 'ドカン3回' : '魚5匹', won ? 'fish' : 'bomb'); await wait(2000);
  note(`${match.wins[0]} 対 ${match.wins[1]}`); actions(btn('next', '次へ', '', 'main full')); await ask($('actions'));
  return s.winner;
}

async function pickTrick() {
  pool = dealTricks(); heat(0.45); app.className = 'sheet';
  app.innerHTML = `<h2>裏の手を1つ選ぶ</h2><p>1本に1回だけ使える。クロも、この3つから1つ選ぶ。何を選んだかは、使うまでひみつ。</p>
    <div class="pick">${pool.map((k) => btn(k, `<em>${TRICKS[k].when === 'turn' ? '自分の番に使う' : '渡されたときに使う'}</em>${TRICKS[k].name}`, TRICKS[k].text)).join('')}</div>`;
  scrollTo(0, 0);
  const mine = await ask(), theirs = pool[Math.floor(Math.random() * pool.length)];
  return [mine, theirs];
}

async function title() {
  heat(0); app.className = 'sheet';
  app.innerHTML = `<h1>次の箱</h1>${scene()}
    <ul class="how"><li>${icon.box}箱の中身は、魚かドカン。自分の番だけのぞける。</li>
      <li>${icon.paw}自分で開けるか、うそをついて渡すか。渡されたら、開けるか、つき返すか。</li>
      <li>${icon.fish}魚5匹で勝ち。ドカン3回で負け。</li></ul>
    ${btn('start', 'クロと勝負する', '先に2本とった人の勝ち', 'main')}`;
  box('mid', 'peek'); $('content').innerHTML = content('bomb'); scrollTo(0, 0); await ask();
}

async function result() {
  const won = match.wins[ME] > match.wins[CPU], [hit, all] = match.reads;
  heat(won ? 0 : 0.6); app.className = 'sheet'; (won ? sounds.win : sounds.lose)();
  app.innerHTML = `${scene()}<h1>${won ? '勝ち！' : '負け…'}</h1><p class="score">${match.wins.join(' − ')}</p>
    <ul class="facts"><li>読み合いに勝った回数<b>${all}回中${hit}回</b></li><li>クロが、ドカンを渡すときのクセ<b>${HABITS[cpu.habit]}</b></li></ul>
    <p>クロのクセは、勝負のたびに変わります。</p>${btn('again', 'もう一度勝負する', '', 'main')}`;
  $('box').style.display = 'none'; $('cat').setAttribute('class', won ? 'm-soot' : 'm-happy'); scrollTo(0, 0); await ask();
}

await title();
for (;;) {
  match = { wins: [0, 0], reads: [0, 0], hints: 0, hints2: 0 }; cpu = new Cpu(CPU); pool = null;
  let first = Math.random() < 0.5 ? ME : CPU;
  while (Math.max(...match.wins) < RULES.wins) {
    const tricks = match.wins[0] + match.wins[1] ? await pickTrick() : [null, null];
    first = 1 - await playGame(first, tricks); // とられたほうが次の先手
  }
  await result();
}
