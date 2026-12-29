/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、ひとり用の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { Countdown, esc, render, renderForm } from '../static/framework/kit/ui.js';
import { board, sitter } from './drawing.js';
import { GOALS, MAX_CPU, MAX_PLAYERS, MAX_QUESTION, MIN_PLAYERS } from './game.js';
import { sounds } from './sound.js';
import { REVEAL } from './timing.js';

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<header></header><div class="view" aria-live="polite"></div><ul class="people"></ul><footer></footer><div class="timer" hidden></div>';
  const [header, view, people, footer, timer] = root.children;
  const qr = url && `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div>`;
  const countdown = new Countdown(timer, () => net.send('TIMEOUT'));
  let state = null, writing = false, last = {}, step = 0, waits = [], cpuWait = null, cpuKey = '', looks = 0;

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}:${state.question}`;
      const answered = state.players.filter((p) => p.answered && !p.cpu).length;
      if (key !== last.key) { writing = false; root.dataset.phase = state.phase; enter(); }
      else if (state.phase === 'ANSWER' && answered > last.answered) sounds.pop();
      else if (state.phase === 'OPEN' && state.look !== last.look) (opened() > last.opened ? sounds.slot : sounds.look)();
      last = { key, answered, look: state.look, opened: opened() };
      countdown.set(state.timer);
      draw();
      playCpu();
    },
  });

  const opened = () => state.cards.filter((c) => c.open).length;

  function enter() {
    waits.forEach(clearTimeout);
    waits = [];
    looks = 0;
    // 発表は、書いた人 → 座布団の順。step が進むたびに描き足す
    step = state.phase === 'RESULT' && state.result.picked ? 0 : 2;
    if (state.phase === 'ANSWER') sounds.ask();
    if (state.phase === 'OPEN') sounds.close();
    if (state.phase === 'GAME_OVER') sounds.win();
    if (step === 0) {
      sounds.slot();
      waits = [[REVEAL.author, 1], [REVEAL.score, 2]].map(([ms, n]) => setTimeout(() => {
        step = n;
        if (n === 1 && picked().stray) sounds.stray();
        if (n === 2 && !picked().stray) sounds.cushion();
        draw();
      }, ms));
    }
  }

  /** 親がCPUのときは、親機が代わりに開いて選ぶ。 */
  function playCpu() {
    const key = `${last.key}:${state.look}`;
    if (key === cpuKey) return;
    cpuKey = key;
    clearTimeout(cpuWait);
    if (state.phase !== 'OPEN' || !reader()?.cpu) return;
    const closed = state.cards.find((c) => !c.open);
    const others = state.cards.filter((c) => c.id !== state.look);
    const any = others[Math.floor(Math.random() * others.length)];
    if (closed) cpuWait = setTimeout(() => net.send('OPEN', { id: closed.id }), closed.id === 1 ? 1500 : 2600);
    else if (looks++ < 2 && any) cpuWait = setTimeout(() => net.send('LOOK', { id: any.id }), looks === 1 ? 2600 : 1300);
    else cpuWait = setTimeout(() => net.send('CPU_PICK'), 1600);
  }

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const who = (no) => state.players.find((p) => p.no === no);
  const reader = () => who(state.reader);
  const name = (no) => esc(who(no)?.name ?? '');
  const picked = () => state.cards.find((c) => c.id === state.result.picked);
  const looking = () => state.cards.find((c) => c.id === state.look)?.text ?? '';

  function draw() {
    render(header, state.phase === 'LOBBY' ? '' : `<b>第${state.round}問</b><span>座布団${state.options.goal}枚で勝ち</span>${act('RESET', '最初に戻る', 'link')}`);
    const [body, foot] = { LOBBY: lobby, ANSWER: answering, OPEN: opening, RESULT: result, GAME_OVER: gameOver }[state.phase]();
    render(view, body);
    renderForm(footer, writing ? ownForm() : foot);
    drawPeople();
  }

  /** 1人ずつ足したり変えたりする。まとめて描き直すと、全員の動きが最初からになるため。 */
  function drawPeople() {
    const { phase, result: res } = state;
    const shown = state.players.filter((p) => p.online || p.score);
    for (const li of [...people.children]) if (!shown.some((p) => String(p.no) === li.dataset.no)) li.remove();
    for (const p of shown) {
      let li = people.querySelector(`[data-no="${p.no}"]`);
      if (!li) { li = document.createElement('li'); li.dataset.no = p.no; people.append(li); }
      const isReader = p.no === state.reader && !['LOBBY', 'GAME_OVER'].includes(phase);
      const done = phase === 'ANSWER' && p.answered && !isReader;
      const gain = phase === 'RESULT' ? res.gains[p.no] ?? 0 : 0;
      const mood = step === 2 && gain > 0 ? 'done' : step === 2 && gain < 0 ? 'sad' : done || (phase === 'GAME_OVER' && res.winners.includes(p.no)) ? 'done' : 'idle';
      const score = step === 2 ? p.score : p.score - gain;
      li.className = [done && 'answered', isReader && 'reader', step === 2 && gain > 0 && 'up', step === 2 && gain < 0 && 'down', !p.online && 'away'].filter(Boolean).join(' ');
      render(li, `${isReader ? '<em>親</em>' : ''}${sitter(p.no, mood, score, state.options.goal)}<span>${esc(p.name)}</span>`);
    }
  }

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length;
    const cpus = here.filter((p) => p.cpu).length;
    const { goal } = state.options;
    return [`
      <section class="title"><h1 class="logo">ハマリ<span class="hole filled"><span class="card">文句</span></span></h1>
        <ol class="rules"><li>お題の<b>空欄</b>に、言葉をはめて回答</li><li><b>親</b>が、いちばん気に入ったものを選ぶ</li><li>選ばれたら<b>座布団1枚</b>。${goal}枚で勝ち</li><li>まぎれこんだ<b>山札</b>が選ばれたら、全員1枚没収</li></ol>
      </section>
      ${qr ? `<section class="join"><h2>スマホで読み取って参加</h2>${qr}<p class="url">${esc(url.replace(/^https?:\/\//, ''))}</p></section>` : ''}`,
    `<div class="options"><button type="button" class="toggle" data-act="GOAL"><b>座布団${goal}枚で勝ち</b><small>${goal === GOALS[0] ? 'ふつう' : '長め'}（押すと切り替え）</small></button>
      <div class="cpu"><span>CPU ${cpus}人</span>${act('REMOVE_CPU', '−', 'round', `aria-label="CPUを減らす" ${cpus ? '' : 'disabled'}`)}${act('ADD_CPU', '＋', 'round', `aria-label="CPUを増やす" ${cpus < MAX_CPU && here.length < MAX_PLAYERS ? '' : 'disabled'}`)}</div></div>
      ${act('START', missing > 0 ? `あと${missing}人` : `${here.length}人で始める`, 'main', missing > 0 ? 'disabled' : '')}`];
  }

  const sign = (word, extra) => `<h1 class="board" style="--len:${[...state.question].length + (word ? [...word].length : 3)}"><span>${board(state.question, word, extra)}</span></h1>`;

  function answering() {
    const writers = state.players.filter((p) => p.online && p.no !== state.reader);
    const done = writers.filter((p) => p.answered).length;
    return [`${sign()}<p class="hint"><b>${name(state.reader)}</b>が親です。${reader()?.cpu ? '' : 'この人が'}好きそうな言葉をはめよう</p>${qr ? `<div class="late">${qr}<small>途中参加OK</small></div>` : ''}`,
      `${act('SKIP', '別のお題にする', 'sub')}${act('WRITE', 'お題を自分で書く', 'sub')}<p class="count"><b>${done}</b>/${writers.length}人</p>
       ${act('CLOSE', '締め切る', 'main', writers.some((p) => p.answered && !p.cpu) ? '' : 'disabled')}`];
  }

  const tray = (cards, cell) => `<ul class="tray ${cards.length > 6 ? 'many' : ''}">${cards.map(cell).join('')}</ul>`;

  function opening() {
    const closed = state.cards.find((c) => !c.open), count = opened();
    const cell = (c) => (c.open
      ? `<li><button type="button" class="card ${c.id === state.look ? 'on' : ''}" data-look="${c.id}" aria-pressed="${c.id === state.look}" ${closed ? 'disabled' : ''}>${esc(c.text)}</button></li>`
      : `<li><span class="card back" aria-label="まだ開いていないカード">？</span></li>`);
    const hint = !count ? `回答が出そろいました。<b>${name(state.reader)}</b>が、声に出して読み上げます` : closed ? `${count}枚目 / ${state.cards.length}枚` : `<b>${name(state.reader)}</b>が選んでいます…`;
    const foot = reader()?.cpu ? '' : closed ? act('OPEN', `${closed.id}枚目を開く`, 'sub') : act('PICK', 'これに決める', 'sub');
    return [`${sign(looking())}<p class="hint">${hint}</p>${tray(state.cards, cell)}`, foot && `<p class="note">親のスマホでも操作できます</p>${foot}`];
  }

  function result() {
    const { picked: id, winners } = state.result;
    const foot = winners.length ? act('NEXT', '優勝者は…') : act('WRITE', '次のお題を自分で書く', 'sub') + act('NEXT', '次のお題へ');
    if (!id) return [`${sign()}<p class="verdict">だれも答えませんでした</p>`, foot];
    const card = picked(), rest = state.cards.filter((c) => c.id !== id);
    const names = (c) => (c.stray ? '山札' : c.by.map(name).join('、'));
    const verdict = step < 1 ? '選ばれたのは…' : card.stray ? '山札のカードでした！<small>全員、座布団1枚没収</small>' : `${names(card)}の回答！<small>座布団1枚</small>`;
    return [`${sign(card.text, 'chosen')}<p class="verdict ${step < 1 ? '' : card.stray ? 'bad' : 'good'}">${verdict}</p>
      ${step === 2 ? tray(rest, (c) => `<li><span class="card">${esc(c.text)}</span><small>${names(c)}</small></li>`) : ''}`, step === 2 ? foot : ''];
  }

  function gameOver() {
    const { winners } = state.result;
    return [`<div class="winner"><p class="faces">${winners.map((no) => sitter(no, 'done', who(no)?.score ?? 0)).join('')}</p><h1>${winners.map(name).join('と')}の優勝！</h1></div>`, act('START', 'もう一度')];
  }

  const ownForm = () => `<form><input name="question" maxlength="${MAX_QUESTION}" required aria-label="お題" placeholder="空欄は ＿ か 〇〇 で。例：うちの会社の七不思議は〇〇"><button class="btn btn-main">これを出す</button>${act('CANCEL', 'やめる', 'sub')}</form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = new FormData(event.target).get('question').trim();
    if (question && net.send(state.phase === 'ANSWER' ? 'SKIP' : 'NEXT', { question })) writing = false;
  });

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b || b.type === 'submit') return undefined;
    const { act: action, look } = b.dataset;
    if (look) return reader()?.cpu ? undefined : net.send('LOOK', { id: Number(look) });
    if (action === 'WRITE' || action === 'CANCEL') { writing = action === 'WRITE'; draw(); footer.querySelector('input')?.focus(); return undefined; }
    if (action === 'GOAL') return net.send('OPTIONS', { goal: GOALS[(GOALS.indexOf(state.options.goal) + 1) % GOALS.length] });
    if (action === 'OPEN') return net.send('OPEN', { id: state.cards.find((c) => !c.open)?.id });
    if (action === 'PICK') return net.send('PICK', { id: state.look });
    return net.send(action);
  });
}
