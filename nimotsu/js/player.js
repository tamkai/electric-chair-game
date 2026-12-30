/** スマホの画面。上が声で伝える伝票、下が自分の棚。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { esc, render, renderForm } from '../static/framework/kit/ui.js';
import { Clock } from './clock.js';
import { LOCK, MAX_NAME, MAX_PLAYERS, SKIP_AFTER } from './game.js';
import { shape } from './shapes.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="panel"></div>';
  const [panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  let state = null, editing = false, seen = 0, flash = null, flashTimer = null, skipTimer = null, slipAt = 0, lockTimer = null;

  const net = connect({
    onState(next) {
      const first = !state, before = state;
      state = next;
      const { last, me } = state;
      if (before && before.phase !== state.phase) { flash = null; vibrate(60); }
      if (last && last.seq !== seen && !first && me) react(last, me.no);
      seen = last?.seq ?? seen;
      slipAt = performance.now() - (me?.age ?? 0) * 1000;
      clearTimeout(skipTimer);
      if (me?.slip !== null && me && me.age < SKIP_AFTER) skipTimer = setTimeout(draw, (SKIP_AFTER - me.age) * 1000 + 50);
      clearTimeout(lockTimer);
      if (me?.lock) lockTimer = setTimeout(() => { state.me.lock = 0; draw(); }, me.lock * 1000);
      draw();
      clock.set(state.left);
    },
  });

  const clock = new Clock((left) => { const el = panel.querySelector('[data-clock]'); if (el) el.textContent = left; }, () => net.send('TICK'));

  /** 自分に関わることだけ、手元で知らせる。 */
  function react(last, no) {
    if (last.type === 'miss' && last.to === no) { vibrate([200, 80, 200]); return; }
    if (last.type !== 'sent' || (last.from !== no && last.to !== no)) return;
    flash = last.from === no ? { kind: 'got', text: `${nameOf(last.to)}が送ってくれた！` } : { kind: 'gave', text: `${nameOf(last.from)}に届いた！`, shape: last.shape };
    vibrate(last.from === no ? [40, 40, 90] : 40);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flash = null; draw(); }, 900);
  }

  const nameOf = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const say = (title, note = '', extra = '') => `<div class="say"><h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}</div>`;

  function draw() {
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
    if (phase === 'READY') return say('<b class="big" data-clock></b>', '画面は見せない。声で伝える。');
    if (phase === 'MEET') return `<div class="mine"><h1>作戦会議</h1><p>あなたの棚。次もこの形が並びます。</p>${shelf(me, false)}</div>`;
    return say('次の配達から参加できます', '少し待っていてください。');
  }

  function play(me) {
    const late = me.slip !== null && performance.now() - slipAt >= SKIP_AFTER * 1000;
    return `<section class="slip ${flash?.kind === 'got' ? 'got' : ''}"><header><b>この形を声で伝える</b><span data-clock></span></header>
        ${me.slip === null ? '<p class="none">伝票を待っています…</p>' : shape(me.slip)}
        ${flash?.kind === 'got' ? `<p class="stamp">${flash.text}</p>` : late ? '<button type="button" class="btn btn-sub" data-act="skip">後まわしにする</button>' : ''}</section>
      <section class="mine ${me.lock ? 'locked' : ''}"><h2>${me.lock ? `ちがう荷物！ ${LOCK}秒待って` : flash?.kind === 'gave' ? flash.text : 'あなたの棚　頼まれたら押す'}</h2>${shelf(me, true)}</section>`;
  }

  const shelf = (me, live) => `<ul class="shelf n${me.shelf.length}">${me.shelf.map((s, i) => `<li><button type="button" data-shape="${s}" aria-label="棚の${i + 1}番目の形" class="${flash?.kind === 'gave' && flash.shape === s ? 'gave' : ''}" ${live && !me.lock ? '' : 'disabled'}>${shape(s)}</button></li>`).join('')}</ul>`;

  const form = (label) => `<form class="say"><h1>なまえのない荷物</h1><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(state.me?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = event.target.querySelector('input').value.trim();
    if (!name || !net.send('JOIN', { name })) return;
    if (!state.solo) saveName(name);
    editing = false;
  });

  // 早さを競うので、指を離すのを待たずに送る
  root.addEventListener('pointerdown', (event) => {
    const b = event.target.closest('[data-shape]');
    if (b && !b.disabled && event.isPrimary) net.send('TAP', { shape: Number(b.dataset.shape) });
  });

  root.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (b?.dataset.act === 'edit') { editing = true; draw(); }
    if (b?.dataset.act === 'skip') net.send('SKIP');
    if (b?.dataset.shape && event.detail === 0) net.send('TAP', { shape: Number(b.dataset.shape) }); // キーボードで押したとき
  });
}
