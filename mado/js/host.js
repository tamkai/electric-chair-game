/** 親機。みんなで見る館。手がかりは、ここには真相を見るときまで出さない。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render } from '../static/framework/kit/ui.js';
import { SPOTS, mansion, picture, portrait } from './art.js';
import { MAX_PLAYERS, MIN_PLAYERS } from './game.js';
import { sounds } from './sound.js';
import { CAST, ROOMS, SCENE } from './world.js';

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<div class="view"></div>';
  const [view] = root.children;
  let state = null, mode = null, chosen = null, page = 0, seen = 0, note = null, noteTimer = null, drag = null;
  // mode: null / 'search'（部屋を選ぶ）/ 部屋の番号（確かめる）/ 'ask'（答えるか確かめる）。chosen は、押して選んだ客

  const net = connect({
    onState(next) {
      const before = state;
      state = next;
      root.dataset.phase = state.phase;
      if (before && before.phase !== state.phase) { mode = null; chosen = null; page = 0; note = null; ({ TALK: before.phase === 'LOBBY' ? sounds.begin : null, ANSWER: sounds.ask })[state.phase]?.(); }
      if (before && state.last && state.last.seq !== seen) {
        sounds[state.last.type]?.();
        if (state.last.type === 'found') say(`${ROOMS[state.last.pos].name}の床に跡が！<b>${name(state.last.no)}</b>のスマホに届いた`);
      }
      seen = state.last?.seq ?? seen;
      if (!drag) draw();
    },
  });

  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const btn = (act, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${act}" ${extra}>${label}</button>`;
  function say(text) { note = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note = null; draw(); }, 7000); }
  function draw() { render(view, state.phase === 'LOBBY' ? lobby() : `<section class="stage">${head()}${house()}${foot()}</section>`); }

  function lobby() {
    const n = state.players.length, few = n < MIN_PLAYERS;
    return `<section class="lobby"><div class="poster">${mansion()}</div><div class="intro"><h1>六つの窓</h1>
      <p class="lead">雪の夜、9時ちょうど。画廊の絵が消えた。<br>そのとき<b>画廊にいたのは、だれ？</b></p>
      <ul><li>目撃した絵が、ばらばらにスマホへ届く。<b>画面は見せずに、声で話す。</b></li><li>6つの部屋に、6人が1人ずつ。わかったら、館にコマを置く。</li><li>時間制限はなし。部屋を調べられるのは、3回だけ。</li></ul></div>
      <div class="join">${url ? `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div><p>スマホで読み取って参加<small>${esc(url.replace(/^https?:\/\//, ''))}</small></p>` : ''}
        <p class="crew">${n ? state.players.map((p) => `<span>${esc(p.name)}</span>`).join('') : `${MIN_PLAYERS}〜${MAX_PLAYERS}人で遊べます`}</p>
        <div class="cases" role="group" aria-label="事件">${Array.from({ length: state.cases }, (_, i) => `<button type="button" data-case="${i}" aria-pressed="${i === state.pick}">事件${i + 1}</button>`).join('')}</div>
        ${btn('START', few ? `あと${MIN_PLAYERS - n}人` : `${n}人で始める`, 'main', few ? 'disabled' : '')}</div></section>`;
  }

  function head() {
    const { phase, left, last } = state;
    if (phase === 'TALK') return `<header><h1>9時ちょうど、画廊にいたのは？</h1><div>${btn('SEARCH', `調べる<small>のこり${left}回</small>`, 'sub', left && mode === null ? '' : 'disabled')}${btn('ASK', '答える', 'main', mode === null ? '' : 'disabled')}</div></header>`;
    if (phase === 'ANSWER') return `<header><h1>相談なしで、スマホで答える</h1><div>${btn('BACK', '話し合いに戻る', 'sub')}</div></header>`;
    if (phase === 'SPLIT') return '<header><h1>まだ、真相に届いていない</h1></header>';
    return `<header><h1>${last?.type === 'solved' ? '全員正解、事件解決！' : '真相はこうだった'}　画廊にいたのは<b>${CAST[state.truth.at[SCENE]].name}</b></h1><div>${btn('RESET', '次の事件へ')}</div></header>`;
  }

  function house() {
    const { board, searched, truth, phase } = state, clue = truth?.clues[page]?.clue;
    const on = (i) => (truth ? [{ who: truth.at[i] }] : CAST.map((_, who) => ({ who, ...board[who] })).filter((p) => p.pos === i));
    const lit = clue ? (clue.type === 'pair' ? [clue.pos, clue.pos + 1] : [clue.pos]) : [];
    return `<div class="house ${mode === 'search' ? 'searching' : ''}">${mansion()}${ROOMS.map((r, i) => {
      const done = searched.some((s) => s.pos === i), [x, y] = SPOTS[i];
      return `<div class="room ${i === SCENE ? 'scene' : ''} ${lit.includes(i) ? 'lit' : ''} ${mode === i ? 'picked' : ''}" data-room="${i}" style="left:${x / 9}%;top:${y / 5.8}%">
        <button type="button" class="spot" data-spot="${i}" aria-label="${r.name}" ${phase === 'TALK' && !(mode === 'search' && done) ? '' : 'disabled'}></button>
        <div class="pieces n${on(i).length}">${on(i).map(({ who, maybe }) => `<button type="button" class="piece ${maybe ? 'maybe' : ''}" data-piece="${who}" aria-label="${CAST[who].name}" ${phase === 'TALK' ? '' : 'disabled'}>${portrait(who)}${maybe ? '<i>？</i>' : ''}</button>`).join('')}</div>
        <span class="tag">${r.name}${done ? '<i>調べた</i>' : ''}</span></div>`;
    }).join('')}${note && mode === null ? `<p class="note" role="status">${note}</p>` : ''}</div>`;
  }

  function foot() {
    const { phase, board, last, players } = state;
    if (phase === 'TRUTH') return truths();
    if (phase === 'SPLIT') {
      const text = last.right ? `${last.of}人のうち、<b>${last.right}人</b>が正解。` : last.same ? '全員の答えがそろった。でも、<b>ちがう人だった。</b>' : '正解した人は、<b>いなかった。</b>';
      return `<footer class="ask"><p>${text}<br>だれがどう答えたかは、話して確かめよう。</p><div>${btn('TRUTH', '真相を見る', 'sub')}${btn('BACK', 'もう一度、話し合う')}</div></footer>`;
    }
    if (phase === 'ANSWER') {
      const gone = players.filter((p) => p.hand && !p.answered && !p.online), wait = players.filter((p) => p.hand && !p.answered && p.online);
      return `<footer class="ask"><p class="crew">${players.filter((p) => p.hand).map((p) => `<span class="${p.answered ? 'done' : ''}">${esc(p.name)}${p.answered ? '　答えた' : ''}</span>`).join('')}</p>${gone.length && !wait.length ? btn('CLOSE', 'いる人だけで決める') : ''}</footer>`;
    }
    if (mode === 'search') return `<footer class="ask"><p>どの部屋の床を調べる？　見つけた跡は、<b>だれか1人のスマホだけ</b>に届く。</p>${btn('CANCEL', 'やめる', 'sub')}</footer>`;
    if (typeof mode === 'number') return `<footer class="ask"><p><b>${ROOMS[mode].name}</b>を調べる？　のこり${state.left}回のうち、1回を使う。</p><div>${btn('CANCEL', 'やめる', 'sub')}${btn('GO', '調べる')}</div></footer>`;
    if (mode === 'ask') return `<footer class="ask"><p>ここからは<b>相談なし</b>。全員の答えが合えば解決。</p><div>${btn('CANCEL', 'まだ話す', 'sub')}${btn('GOASK', '答えに進む')}</div></footer>`;
    return `<footer class="cast">${CAST.map((c, who) => `<button type="button" class="guest ${board[who] ? 'placed' : ''}" data-piece="${who}" aria-pressed="${chosen === who}">${portrait(who)}<span>${c.name}</span></button>`).join('')}
      <p>${chosen === null ? '窓へ動かして置く。置いたコマを押すと「？」が付く。' : `${CAST[chosen].name}を、どの部屋に置く？`}</p></footer>`;
  }

  /** 目撃を1つずつ、本当の場所といっしょに見返す。 */
  function truths() {
    const { truth } = state, { no, clue } = truth.clues[page], r = ROOMS[clue.pos].name;
    const text = { pond: `池に映っていたので、上下が逆。本当は<b>${r}</b>`, back: `裏庭から見たので、左右が逆。本当は<b>${r}</b>`, pair: `<b>${r}</b>と<b>${ROOMS[clue.pos + 1]?.name}</b>だった`, letter: `${CAST[clue.who]?.name}は<b>${r}</b>にいた`, glimpse: `<b>${r}</b>の窓だった`, mark: `<b>${r}</b>の床` }[clue.type];
    return `<footer class="truth"><div class="pic">${picture(clue)}</div><div><h2>${name(no)}だけが見ていたもの</h2><p>${text}</p>
      <nav>${btn('PREV', '前', 'sub', page ? '' : 'disabled')}<span>${page + 1}／${truth.clues.length}</span>${btn('NEXT', '次の目撃', 'main', page < truth.clues.length - 1 ? '' : 'disabled')}</nav>
      <small>話し合い 約${truth.minutes}分${state.tries > 1 ? `、答えたのは${state.tries}回` : ''}</small></div></footer>`;
  }

  const put = (who, pos) => { chosen = null; sounds.put(); net.send('PUT', { who, pos }); };
  const acts = {
    SEARCH() { mode = 'search'; chosen = null; }, ASK() { mode = 'ask'; chosen = null; }, CANCEL() { mode = null; },
    GO() { const pos = mode; mode = null; net.send('SEARCH', { pos }); }, GOASK() { mode = null; net.send('ASK'); },
    PREV() { page--; }, NEXT() { page++; },
  };

  root.addEventListener('click', ({ target, detail }) => {
    const b = target.closest('button');
    if (!b) return;
    const { act, spot, piece } = b.dataset;
    if (b.dataset.case) return net.send('CASE', { n: Number(b.dataset.case) });
    if (act) { if (acts[act]) { acts[act](); draw(); } else net.send(act); return; }
    if (spot !== undefined) { if (mode === 'search') mode = Number(spot); else if (chosen !== null) return put(chosen, Number(spot)); return draw(); }
    if (piece !== undefined && detail === 0) tap(Number(piece), b); // キーボードで押したとき
  });

  /** 動かさずに押したとき。下の客なら選び、館のコマなら「？」を付け外しする。 */
  function tap(who, el) {
    const room = el.closest('[data-room]');
    if (mode === 'search' && room) { const pos = Number(room.dataset.room); if (!state.searched.some((s) => s.pos === pos)) mode = pos; draw(); }
    else if (room && chosen !== null && chosen !== who) put(chosen, Number(room.dataset.room));
    else if (room) net.send('MAYBE', { who });
    else { chosen = chosen === who ? null : who; draw(); }
  }

  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-piece]');
    if (!el || el.disabled || !e.isPrimary || state.phase !== 'TALK') return;
    e.preventDefault();
    drag = { el, who: Number(el.dataset.piece), x: e.clientX, y: e.clientY, ghost: null, id: e.pointerId };
    root.setPointerCapture(e.pointerId); // 指が枠の外に出ても、離したことがわかるように
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8 || mode !== null) return;
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'ghost';
      drag.ghost.innerHTML = portrait(drag.who);
      drag.ghost.style.height = `${view.querySelector('.room').offsetHeight}px`;
      root.append(drag.ghost);
      drag.el.classList.add('moving');
    }
    const box = root.getBoundingClientRect();
    drag.ghost.style.translate = `${e.clientX - box.left}px ${e.clientY - box.top}px`;
    const over = roomAt(e);
    for (const r of view.querySelectorAll('.room')) r.classList.toggle('over', r === over);
  });
  const roomAt = (e) => document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest?.('[data-room]')).find(Boolean);
  for (const type of ['pointerup', 'pointercancel']) {
    root.addEventListener(type, (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { el, who, ghost } = drag, over = roomAt(e), from = el.closest('[data-room]');
      drag = null;
      ghost?.remove();
      el.classList.remove('moving');
      view._html = null; // 動かしている間に直接変えた見た目を、描き直してそろえる
      draw();
      if (type === 'pointercancel') return;
      if (!ghost) tap(who, from ?? document.createElement('i'));
      else if (over) put(who, Number(over.dataset.room));
      else if (from) put(who, null);
    });
  }
}
