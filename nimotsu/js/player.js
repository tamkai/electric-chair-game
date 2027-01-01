/** スマホの画面。上が声で伝える伝票、下が自分の棚。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { esc, render, renderForm } from '../static/framework/kit/ui.js';
import { Clock } from './clock.js';
import { LOCK, MAX_NAME, MAX_PLAYERS, SKIP_AFTER } from './game.js';
import { Flick } from './flick.js';
import { Mood, scene } from './scene.js';
import { shape } from './shapes.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="panel"></div>';
  const [panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  let state = null, editing = false, seen = 0, flash = null, flashTimer = null, skipTimer = null, at = 0, lockTimer = null;
  let picked = null; // 押して選んだ形
  const arrived = new Map(); // 注文の枠が2つのとき、届いたばかりの枠。「番号:枠」-> 届いた形
  const flick = new Flick(panel);
  const mood = new Mood(root, () => draw(), () => vibrate([30, 60, 200]));

  const net = connect({
    onState(next) {
      const first = !state, before = state;
      state = next;
      const { last, me } = state;
      if (before && before.phase !== state.phase) { flash = null; arrived.clear(); vibrate(60); }
      if (last && last.seq !== seen && !first && me) react(last, me.no);
      if (last?.slot !== undefined && last.seq !== seen && !first) stamp(last);
      seen = last?.seq ?? seen;
      at = performance.now();
      clearTimeout(skipTimer);
      if (me?.slips.length && me.age < SKIP_AFTER) skipTimer = setTimeout(draw, (SKIP_AFTER - me.age) * 1000 + 50);
      clearTimeout(lockTimer);
      if (me?.lock) lockTimer = setTimeout(() => { state.me.lock = 0; draw(); }, me.lock * 1000);
      if (me?.lock || state.phase !== 'PLAY') { flick.stop(); picked = null; }
      mood.set(state);
      draw();
      clock.set(state.left);
    },
  });

  const clock = new Clock((left) => { const el = panel.querySelector('[data-clock]'); if (el) el.textContent = left; }, () => net.send('TICK'));

  /** 自分に関わることだけ、手元で知らせる。 */
  function react(last, no) {
    if (last.type === 'miss' && last.to === no) { vibrate([200, 80, 200]); return; }
    if (last.type === 'early' && last.to === no) { show({ kind: 'early', text: 'その形は、もう少しあと' }); return; }
    if (last.type !== 'sent' || (last.from !== no && last.to !== no)) return;
    show(last.from === no ? { kind: 'got', text: `${nameOf(last.to)}が送ってくれた！` } : { kind: 'gave', text: `${nameOf(last.from)}に届いた！`, shape: last.shape });
    vibrate(last.from === no ? [40, 40, 90] : 40);
  }

  /** 届いた枠に、少しの間だけ「届いた」を出してから、次の形に替える。 */
  function stamp({ from, slot, shape: s }) {
    if ((state.me?.targets.find((t) => t.no === from)?.shapes.length ?? 0) < 2) return;
    const key = `${from}:${slot}`, mark = { s };
    arrived.set(key, mark);
    setTimeout(() => { if (arrived.get(key) === mark) { arrived.delete(key); draw(); } }, 700);
  }

  function show(next) {
    flash = next;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flash = null; draw(); }, 900);
  }

  const nameOf = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const say = (title, note = '', extra = '') => `<div class="say"><h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}</div>`;

  function draw() {
    if (flick.on) return; // はじいている間は、指の下のボタンを作り直さない
    const { me, phase } = state;
    root.dataset.phase = me?.shelf && phase === 'PLAY' ? 'PLAY' : 'WAIT';
    if (root.dataset.phase === 'PLAY') return render(panel, play(me));
    renderForm(panel, wait(me, phase) + (state.host_client_id === null ? '<p class="notice">大きい画面が閉じています。開き直すと続けられます。</p>' : ''));
  }

  function wait(me, phase) {
    if (!me) return state.players.filter((p) => p.online).length >= MAX_PLAYERS ? say('満員です', `一度に遊べるのは${MAX_PLAYERS}人までです。`) : form('参加する');
    if (phase === 'LOBBY') return editing ? form('決定') : say(`${esc(me.name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', '<button type="button" class="btn btn-link" data-act="edit">名前を変える</button>');
    if (phase === 'REPORT') return say('おつかれさま！', '大きい画面で、みんなの伸びを見てみましょう。');
    if (!me.shelf) return say('次の配達から参加できます', '少し待っていてください。');
    if (phase === 'READY' && mood.falling) return `${scene()}${say('日が暮れてきた')}`;
    if (phase === 'READY') return scene() + say('<b class="big" data-clock></b>', state.open ? '仲間がほしい形が見える。<br>棚にあったら、その人へはじく。' : me.taker ? `${state.plan.takers === 1 ? '<b>依頼者は、あなただけ。</b>' : '停電で、仲間の伝票は見えない。'}<br>画面は見せず、声で伝える。` : '依頼者の声を聞いて、<br>棚から送る。');
    if (phase === 'LOOK') return `<div class="mine"><h1>あなたの棚</h1><p>大きい画面で番号を見つけて、<br>何を持っているか、みんなに話そう。</p>${shelf(me, false)}${role(me)}</div>`;
    if (phase === 'MEET' && state.open && state.openLeft) return `<div class="mine"><h1>${mine(me).gave}個 送った</h1><p>やり方を、みんなで教え合おう。<br>次も、この棚です。</p>${shelf(me, false)}</div>`;
    if (phase === 'MEET' && state.open) return say(mine(me).before === null ? `${mine(me).gave}個 送った` : `${mine(me).before} → ${mine(me).gave}個`, '次は、夜の配達。<br>使えるのは声だけ。');
    if (phase === 'MEET') return `<div class="mine"><h1>作戦会議</h1><p>あなたの棚。次もこの形が並びます。</p>${role(me)}${shelf(me, false)}</div>`;
    return say('次の配達から参加できます', '少し待っていてください。');
  }

  /** 次の夜の役わり。 */
  const role = (me) => `<p class="role">${state.unpicked ? '依頼者は、これから決める' : `次は<b>${state.takers === 'all' ? '全員が依頼者' : me.taker ? '依頼者' : '送る人'}</b>`}</p>`;
  /** 2人なら宛先は1人なので、押すだけで送る。3人以上なら、依頼者が1人でも名前へはじく。 */
  const direct = () => state.players.length < 3;

  const mine = (me) => state.race?.find((c) => c.no === me.no) ?? { gave: 0, before: null };

  /** 名前を、自分から時計回りの席順に置く。両どなりが手前の左右、向かいの人が奥になる。 */
  function targets(me) {
    const from = me.targets.findIndex((t) => t.no > me.no), around = from < 0 ? me.targets : [...me.targets.slice(from), ...me.targets.slice(0, from)];
    const n = around.length, side = n > 4 ? Math.floor((n + 1) / 4) : 0;
    const rows = side ? [around.slice(side, n - side), [...around.slice(0, side), ...around.slice(n - side)]] : [around];
    return `<div class="targets ${picked !== null ? 'on' : ''}">${rows.map((row) => `<ul>${row.map((t) => `<li><button type="button" data-to="${t.no}" ${me.lock ? 'disabled' : ''}>${t.shapes.length > 1 ? t.shapes.map((s, k) => slot(t.no, s, k)).join('') : t.shapes.map((s) => shape(s)).join('')}<span>${nameOf(t.no)}</span></button></li>`).join('')}</ul>`).join('')}</div>`;
  }

  /** 2つある注文の枠の1つ。位置は変えず、届いた枠だけが替わる。 */
  function slot(no, s, k) {
    const done = arrived.get(`${no}:${k}`);
    return `<div class="slot ${done ? 'done' : ''}">${shape(done ? done.s : s)}${done ? '<em>届いた</em>' : ''}</div>`;
  }

  function play(me) {
    if (state.open) {
      const text = me.lock ? `ちがう荷物！ ${LOCK}秒待って` : flash?.text ?? (picked !== null && me.targets.length > 1 ? 'だれの荷物？' : 'あなたの棚　同じ形の人へはじく');
      return `<section class="open"><header><b>仲間がほしい形</b><small>${mine(me).before === null ? '' : `1回目 ${mine(me).before}　いま `}${mine(me).gave}個</small><span data-clock></span></header>${targets(me)}</section>
        <section class="mine ${me.lock ? 'locked' : ''}"><h2>${text}</h2>${shelf(me, true)}</section>`;
    }
    const got = flash?.kind === 'got', late = me.age + (performance.now() - at) / 1000 >= SKIP_AFTER;
    const [now, ...later] = me.slips;
    const top = now === undefined ? `<p class="none">${me.taker ? '伝票を待っています…' : '依頼者の声を聞いて、<br>棚から送る'}</p>`
      : `<div class="now">${shape(now)}${late ? '<button type="button" class="btn btn-sub" data-act="skip">後まわし</button>' : ''}</div>${later.length ? `<div class="later"><span>次</span>${later.map((s, i) => `${me.nos ? `<b>${me.nos[i + 1]}</b>` : ''}${shape(s)}`).join('')}</div>` : ''}`;
    const many = !direct() && me.targets.length > 0;
    const hint = me.lock ? `ちがう荷物！ ${LOCK}秒待って` : flash && !got ? flash.text : !me.targets.length ? 'この回は、あなたの棚からは送らない' : !many ? 'あなたの棚　頼まれたら押す' : picked !== null ? 'だれの荷物？' : 'あなたの棚　頼んだ人へはじく';
    return `<section class="slip ${got ? 'got' : ''} ${me.taker || now !== undefined ? '' : 'quiet'}"><header><b>${now === undefined ? 'あなたは送る人' : me.nos ? `<strong>${me.nos[0]}</strong>番を声で伝える` : 'この形を声で伝える'}</b><span data-clock></span></header>
        ${top}${got ? `<p class="stamp">${flash.text}</p>` : ''}</section>
      <section class="mine ${me.lock ? 'locked' : ''}">${many ? targets(me) : ''}<h2>${hint}</h2>${shelf(me, me.targets.length > 0)}</section>`;
  }

  const shelf = (me, live) => `<ul class="shelf n${me.shelf.length}">${me.shelf.map((s, i) => `<li><button type="button" data-shape="${s}" aria-label="棚の${i + 1}番目の形" class="${flash?.kind === 'gave' && flash.shape === s ? 'gave' : ''} ${live && picked === s ? 'picked' : ''}" ${live && !me.lock ? '' : 'disabled'}>${shape(s)}</button></li>`).join('')}</ul>`;

  /** 形を選ぶ。宛先が1人しかいなければ、そのまま送る。 */
  function pick(s) {
    const { targets } = state.me;
    if (direct()) { if (targets.length) send(s, targets[0].no); } else picked = s;
  }
  function send(s, to) { net.send('TAP', { shape: s, to }); picked = null; }

  const form = (label) => `<form class="say"><h1>なまえのない荷物</h1><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(state.me?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = event.target.querySelector('input').value.trim();
    if (!name || !net.send('JOIN', { name })) return;
    if (!state.solo) saveName(name);
    editing = false;
  });

  // 押して名前へはじいても、形を押してから名前を押してもよい
  root.addEventListener('pointerdown', (event) => {
    const b = event.target.closest('[data-shape]');
    if (!b || b.disabled || !event.isPrimary || root.dataset.phase !== 'PLAY') return;
    const s = Number(b.dataset.shape);
    if (direct()) { pick(s); return; } // 早さを競うので、指を離すのを待たずに送る
    flick.start(event, b, s, picked === s);
  });
  root.addEventListener('pointermove', (event) => { if (event.isPrimary && flick.move(event)) vibrate(12); });
  for (const type of ['pointerup', 'pointercancel']) {
    root.addEventListener(type, (event) => {
      if (!flick.on || !event.isPrimary) return;
      const { s, to, moved, again } = flick.end(type === 'pointerup');
      if (to !== null) send(s, to);
      else picked = moved || again ? null : s;
      panel._html = null; // 途中で直接変えた見た目を、描き直してそろえる
      draw();
    });
  }

  root.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (b?.dataset.act === 'edit') { editing = true; draw(); }
    if (b?.dataset.act === 'skip') net.send('SKIP');
    if (b?.dataset.to && picked !== null) { send(picked, Number(b.dataset.to)); draw(); }
    if (b?.dataset.shape && event.detail === 0) { pick(Number(b.dataset.shape)); draw(); } // キーボードで押したとき
  });
}
