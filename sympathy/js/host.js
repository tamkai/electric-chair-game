/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、ひとり用の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { Countdown, esc, render, renderForm } from '../static/framework/kit/ui.js';
import { bomb, face } from './faces.js';
import { GOALS, MAX_CPU, MAX_PLAYERS, MAX_QUESTION, MIN_PLAYERS, groupBy, wordsOf } from './game.js';
import { REVEAL } from './timing.js';
import { sounds } from './sound.js';

const RANKING = 10; // 順位表に出す人数

export function startHost({ root, connect, url = null }) {
  root.innerHTML = `<header></header><div class="view" aria-live="polite"></div><footer></footer><div class="timer" hidden></div>`;
  const [header, view, footer, timer] = root.children;
  const qr = url && `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div>`;
  const countdown = new Countdown(timer, () => net.send('TIMEOUT'));
  let state = null, selected = null, writing = false, last = {};

  const net = connect({
    onState(next) {
      state = next;
      const changed = last.phase !== state.phase || last.round !== state.round || last.question !== state.question;
      const answered = state.players.filter((p) => p.answered && !p.cpu).length;
      if (changed) { selected = null; writing = false; root.dataset.phase = state.phase; enter(); }
      else if (answered > last.answered) sounds.pop();
      last = { phase: state.phase, round: state.round, question: state.question, answered };
      countdown.set(state.timer);
      draw();
    },
  });

  function enter() {
    if (state.phase === 'ANSWER') sounds.ask();
    if (state.phase === 'GROUP') sounds.close();
    if (state.phase === 'GAME_OVER') sounds.win();
    if (state.phase === 'RESULT') {
      const { round } = state;
      const later = (ms, play) => setTimeout(() => { if (state.phase === 'RESULT' && state.round === round) play(); }, ms);
      if (state.result.groups.some((g) => g.major)) later(REVEAL.major, sounds.major);
      if (state.result.bombMoved) later(REVEAL.score, sounds.bomb);
    }
  }

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const who = (no) => state.players.find((p) => p.no === no);
  const name = (no) => esc(who(no)?.name ?? '');

  function draw() {
    render(header, state.phase === 'LOBBY' ? '' : `<b>第${state.round}問</b><span>${state.options.goal}点で勝ち</span>${act('RESET', '最初に戻る', 'link')}`);
    const [body, foot] = { LOBBY: lobby, ANSWER: answering, GROUP: grouping, RESULT: result, GAME_OVER: gameOver }[state.phase]();
    render(view, body);
    renderForm(footer, writing ? ownForm() : foot);
    if (state.phase === 'LOBBY' || state.phase === 'ANSWER') people(view.querySelector('.people'));
  }

  /** 顔を1人ずつ足したり変えたりする。まとめて描き直すと、全員の動きが最初からになるため。 */
  function people(list) {
    const shown = state.players.filter((p) => p.online);
    for (const li of [...list.children]) if (!shown.some((p) => String(p.no) === li.dataset.no)) li.remove();
    for (const p of shown) {
      let li = list.querySelector(`[data-no="${p.no}"]`);
      if (!li) { li = document.createElement('li'); li.dataset.no = p.no; list.append(li); }
      const done = state.phase === 'ANSWER' && p.answered;
      li.className = done ? 'done' : '';
      render(li, `${face(p.no, done ? 'done' : 'idle')}<span>${esc(p.name)}</span>${p.bomb ? bomb : ''}`);
    }
    list.classList.toggle('many', shown.length > 12);
  }

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length;
    const cpus = here.filter((p) => p.cpu).length;
    const { goal, speed, shuffle } = state.options;
    const toggle = (key, on, label, note) => `<button type="button" class="toggle" data-option="${key}" aria-pressed="${on}"><b>${label}</b><small>${note}</small></button>`;
    return [`
      <section class="title"><h1 class="logo">シンパシー</h1>
        <ol class="rules"><li>みんなと<b>同じ答え</b>を書けたら1点</li><li>1人だけの答えだと<b>爆弾</b>${bomb}を持たされる</li><li>爆弾を持たずに<b>${goal}点</b>で勝ち</li></ol>
      </section>
      <section class="join">${qr ? `<h2>スマホで読み取って参加</h2>${qr}<p class="url">${esc(url.replace(/^https?:\/\//, ''))}</p>` : ''}</section>
      <ul class="people"></ul>`,
    `<div class="options"><button type="button" class="toggle" data-goal><b>${goal}点先取</b><small>${goal === GOALS[0] ? '短め' : 'ふつう'}（押すと切り替え）</small></button>
      ${toggle('speed', speed, 'スピードスター', '多数派でいちばん早いと+1点')}${toggle('shuffle', shuffle, 'シャッフル', '1人1回、全員の答えを混ぜられる')}
      <div class="cpu"><span>CPU ${cpus}人</span>${act('REMOVE_CPU', '−', 'round', `aria-label="CPUを減らす" ${cpus ? '' : 'disabled'}`)}${act('ADD_CPU', '＋', 'round', `aria-label="CPUを増やす" ${cpus < MAX_CPU && here.length < MAX_PLAYERS ? '' : 'disabled'}`)}</div></div>
      ${act('START', missing > 0 ? `あと${missing}人` : `${here.length}人で始める`, 'main', missing > 0 ? 'disabled' : '')}`];
  }

  function answering() {
    const here = state.players.filter((p) => p.online);
    const done = here.filter((p) => p.answered).length;
    return [`<h1 class="question">${esc(state.question)}</h1><p class="hint">みんなが書きそうな答えを、スマホに入力</p><ul class="people"></ul>${qr ? `<div class="late">${qr}<small>途中参加OK</small></div>` : ''}`,
      `${act('SKIP', '別のお題にする', 'sub')}${act('WRITE', 'お題を自分で書く', 'sub')}<p class="count"><b>${done}</b>/${here.length}人</p>
       ${act('CLOSE', '締め切る', 'main', here.some((p) => p.answered && !p.cpu) ? '' : 'disabled')}`];
  }

  function grouping() {
    const groups = groupBy(state.cards, (c) => c.group);
    if (selected && !groups.has(selected)) selected = null;
    const tiles = [...groups].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]).map(([id, cards]) => {
      const words = wordsOf(cards);
      return `<li class="${selected === id ? 'on' : ''}"><button type="button" class="tile" data-group="${id}" aria-pressed="${selected === id}">${words.map((w) => `<span>${esc(w)}</span>`).join('')}<b>${cards.length}人</b></button>
        ${selected === id && words.length > 1 ? act('SPLIT', 'ばらす', 'small') : ''}</li>`;
    });
    const shuffled = state.shuffledBy.length ? `<p class="shuffled">シャッフル発動！ <b>${state.shuffledBy.map(name).join('、')}</b>が全員の答えを混ぜました</p>` : '';
    return [`<h1 class="question small">${esc(state.question)}</h1>${shuffled}<p class="hint">${selected ? '重ねる相手を押してください' : '同じ意味の答えがあれば、押して選び、相手を押すと重なります'}</p><ul class="tiles ${tiles.length > 12 ? 'many' : ''}">${tiles.join('')}</ul>`,
      act('DECIDE', 'これで発表！')];
  }

  function result() {
    const { groups, winners, gains } = state.result;
    const major = groups.filter((g) => g.major), rest = groups.filter((g) => !g.major);
    const words = (g) => wordsOf(g.members).map(esc).join('<i>＝</i>');
    const card = (g) => `<li><h2>${words(g)}</h2><p>${g.members.map((m) => `<span>${face(m.no, g.major ? 'done' : g.members.length === 1 ? 'sad' : 'idle')}${name(m.no)}</span>`).join('')}</p></li>`;
    const holder = state.players.find((p) => p.bomb);
    const headline = !groups.length ? 'だれも答えませんでした' : !major.length ? '全員ばらばら！ 得点なし' : major.length > 1 ? `${major[0].members.length}人ずつで引き分け！` : `多数派は${major[0].members.length}人！`;
    return [`<div class="answers"><p class="question tiny">${esc(state.question)}</p><h1 class="headline">${headline}</h1>
        <ul class="major ${major.length > 2 || major[0]?.members.length > 10 ? 'many' : ''}">${major.map(card).join('')}</ul><ul class="rest ${rest.length > 9 ? 'many' : ''}">${rest.map(card).join('')}</ul></div>
      <div class="ranking"><ol>${rows(gains)}</ol>${holder ? `<p class="holder">${bomb}<span><b>${esc(holder.name)}</b>が${state.result.bombMoved ? '爆弾を持たされた！' : 'まだ爆弾を持っている'}</span></p>` : ''}</div>`,
    `${state.result.groups.length ? act('REGROUP', 'まとめ直す', 'sub') : ''}${winners.length ? act('NEXT', '優勝者は…') : act('WRITE', '次のお題を自分で書く', 'sub') + act('NEXT', '次のお題へ')}`];
  }

  function rows(gains = {}) {
    const sorted = [...state.players].sort((a, b) => b.score - a.score || a.no - b.no);
    const rest = sorted.length - RANKING;
    return sorted.slice(0, RANKING).map((p) => `<li style="--part:${Math.min(1, p.score / state.options.goal)}">${face(p.no)}<span class="name">${esc(p.name)}</span>${p.bomb ? bomb : ''}
      ${gains[p.no] ? `<em>+${gains[p.no]}${state.result?.fastest === p.no ? '<small>最速</small>' : ''}</em>` : ''}<b>${p.score}</b></li>`).join('') + (rest > 0 ? `<li class="more">ほか${rest}人</li>` : '');
  }

  function gameOver() {
    const { winners } = state.result;
    return [`<div class="winner"><p class="faces">${winners.map((no) => face(no, 'done')).join('')}</p><h1>${winners.map(name).join('と')}の優勝！</h1><p>みんなといちばん気が合いました</p></div><div class="ranking"><ol>${rows()}</ol></div>`,
      act('START', 'もう一度')];
  }

  const ownForm = () => `<form><input name="question" maxlength="${MAX_QUESTION}" required aria-label="お題" placeholder="例：この会社といえば？"><button class="btn btn-main">これを出す</button>${act('CANCEL', 'やめる', 'sub')}</form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = new FormData(event.target).get('question').trim();
    if (question && net.send(state.phase === 'ANSWER' ? 'SKIP' : 'NEXT', { question })) writing = false;
  });

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b || b.type === 'submit') return;
    const { act: action, group, option } = b.dataset;
    if (group) return choose(Number(group));
    if ('goal' in b.dataset) return net.send('OPTIONS', { goal: GOALS[(GOALS.indexOf(state.options.goal) + 1) % GOALS.length] });
    if (option) return net.send('OPTIONS', { [option]: !state.options[option] });
    if (action === 'WRITE' || action === 'CANCEL') { writing = action === 'WRITE'; draw(); footer.querySelector('input')?.focus(); return undefined; }
    return net.send(action, action === 'SPLIT' ? { group: selected } : {});
  });

  function choose(group) {
    if (selected && selected !== group) { merge(selected, group); return; }
    selected = selected === group ? null : group;
    draw();
  }

  function merge(from, to) {
    selected = null;
    sounds.stack();
    net.send('MERGE', { from, to });
  }

  dragTiles(root, merge);
}

/** 答えのカードを引っぱって重ねる。少ししか動かさなければ、ただのタップとして扱う。 */
function dragTiles(root, merge) {
  let drag = null;
  const end = (event) => {
    if (!drag) return;
    const { tile, moved } = drag;
    drag = null;
    tile.style.translate = '';
    tile.classList.remove('dragging');
    if (!moved) return;
    addEventListener('click', stop, { capture: true, once: true }); // 引っぱったあとの click は選択にしない
    setTimeout(() => removeEventListener('click', stop, { capture: true }), 0);
    const target = event.type === 'pointerup' && document.elementFromPoint(event.clientX, event.clientY)?.closest('.tile');
    if (target && target !== tile) merge(Number(tile.dataset.group), Number(target.dataset.group));
  };
  const stop = (event) => { event.stopPropagation(); event.preventDefault(); };
  root.addEventListener('pointerdown', (event) => {
    const tile = event.target.closest('.tile');
    if (tile && event.isPrimary) drag = { tile, x: event.clientX, y: event.clientY, moved: false };
  });
  addEventListener('pointermove', (event) => {
    if (!drag || !event.isPrimary) return;
    const x = event.clientX - drag.x, y = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(x, y) < 8) return;
    drag.moved = true;
    drag.tile.classList.add('dragging');
    drag.tile.style.translate = `${x}px ${y}px`;
  });
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
}
