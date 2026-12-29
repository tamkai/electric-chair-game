/** スマホの操作画面。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { Countdown, esc, renderForm } from '../static/framework/kit/ui.js';
import { board, sitter } from './drawing.js';
import { MAX_ANSWER, MAX_NAME, MAX_PLAYERS } from './game.js';
import { REVEAL } from './timing.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="timer" hidden></div><div class="panel" aria-live="polite"><h1>つないでいます…</h1></div>';
  const [timer, panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  const countdown = new Countdown(timer, () => net.send('TIMEOUT'));
  let state = null, last = '', editing = false, word = '', revealed = false, wait = null;

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}:${state.question}`;
      if (key !== last) {
        editing = revealed = false;
        word = '';
        clearTimeout(wait);
        if (state.me && (state.phase === 'ANSWER' || (state.phase === 'OPEN' && reading()))) vibrate(80);
        if (state.phase === 'RESULT') wait = setTimeout(reveal, state.result.picked ? REVEAL.score : 0);
        root.scrollTop = 0;
      }
      last = key;
      countdown.set(state.timer);
      draw();
    },
  });

  const mine = () => state.players.find((p) => p.no === state.me?.no);
  const reading = () => state.me && state.me.no === state.reader;
  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const gain = (me) => (state.phase === 'RESULT' ? state.result.gains[me.no] ?? 0 : 0);

  function reveal() {
    revealed = true;
    const me = mine();
    if (me) vibrate(gain(me) > 0 ? [80, 40, 120] : gain(me) < 0 ? [300] : 40);
    draw();
  }

  function draw() {
    const me = mine();
    root.dataset.tone = me && revealed ? { 1: 'good', '-1': 'bad' }[gain(me)] ?? '' : '';
    const score = me && (revealed ? me.score : me.score - gain(me));
    const status = me && state.phase !== 'LOBBY' ? `<p class="status">${sitter(me.no)}<span>${esc(me.name)}</span><b>座布団${score}<small>/${state.options.goal}枚</small></b></p>` : '';
    renderForm(panel, status + view(me) + (state.host_client_id === null ? '<p class="notice">大きい画面（親機）が開いていません。開き直すと続けられます。</p>' : ''));
    paint();
  }

  const say = (title, note = '', extra = '') => `<h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}`;
  const button = (action, label, kind = 'main') => `<button type="button" class="btn btn-${kind}" data-act="${action}">${label}</button>`;
  const sign = (text) => `<p class="board">${board(state.question, text)}</p>`;

  function view(me) {
    if (!me) {
      if (state.players.filter((p) => p.online).length >= MAX_PLAYERS) return say('満員です', `一度に遊べるのは${MAX_PLAYERS}人までです。`);
      return nameForm('参加する');
    }
    switch (state.phase) {
      case 'LOBBY':
        if (editing) return nameForm('決定');
        return say(`${esc(me.name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', `<div class="big">${sitter(me.no, 'done', 1)}</div>${button('edit', '名前を変える', 'link')}`);
      case 'ANSWER':
        if (reading()) return say('あなたが親です', 'みんなの回答がそろうまで、お待ちください。', sign('') + (state.players.some((p) => p.answered && !p.cpu) ? '' : button('SKIP', '別のお題にする', 'sub')));
        return state.me.answer === null || editing ? answerForm() : `${sign(state.me.answer)}<p>送りました。ほかの人を待っています。</p>${button('edit', '選び直す', 'link')}`;
      case 'OPEN': return reading() ? judging() : say('大きい画面を見て！', `${name(state.reader)}が選びます。どれが自分の回答かは、まだ秘密に。`, state.me.answer ? `<p>あなたの回答<br><span class="card">${esc(state.me.answer)}</span></p>` : '');
      case 'RESULT': return revealed ? outcome(me) : say('結果発表！', '大きい画面を見てください。');
      case 'GAME_OVER': {
        const place = state.players.filter((p) => p.score > me.score).length + 1;
        return state.result.winners.includes(me.no) ? say('あなたの優勝！', '', `<div class="big">${sitter(me.no, 'done', me.score)}</div>`) : say(`${place}位`, `${state.players.length}人中・座布団${me.score}枚`);
      }
    }
    return '';
  }

  function judging() {
    const closed = state.cards.find((c) => !c.open), text = state.cards.find((c) => c.id === state.look)?.text;
    if (closed) return `${sign(text)}<p>${text ? '声に出して読み上げてから、次へ。' : '回答が出そろいました。1枚ずつ開いて、読み上げてください。'}</p>${button('OPEN', `${closed.id}枚目を開く`)}`;
    return `${sign(text)}<p>いちばん気に入ったものは？ 山札のカードを選ぶと、全員1枚没収です。</p>
      <div class="words">${state.cards.map((c) => `<button type="button" class="card" data-look="${c.id}" aria-pressed="${c.id === state.look}">${esc(c.text)}</button>`).join('')}</div>${button('PICK', 'これに決める')}`;
  }

  function outcome(me) {
    const { picked, winners } = state.result;
    const next = reading() && !winners.length ? button('NEXT', '次のお題へ') : '';
    if (!picked) return say('回答なし', '次は時間内に送ってください。', next);
    const card = state.cards.find((c) => c.id === picked);
    if (card.stray) return say('山札でした…', gain(me) ? '全員、座布団を1枚没収されました。' : '全員1枚没収。あなたは0枚なので、そのままです。', next);
    if (gain(me) > 0) return say('座布団1枚！', `「${esc(card.text)}」が${name(state.reader)}にハマりました`, `<div class="big">${sitter(me.no, 'done', me.score)}</div>`);
    if (reading()) return say('お見事！', `「${esc(card.text)}」は${card.by.map(name).join('、')}の回答でした`, next);
    return say('残念！', `選ばれたのは${card.by.map(name).join('、')}の「${esc(card.text)}」でした`);
  }

  const nameForm = (label) => `<h1 class="logo">ハマリ<span class="hole filled"><span class="card">文句</span></span></h1><form data-kind="name"><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(mine()?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  const answerForm = () => `<form data-kind="answer">${sign('')}
    <div class="words">${state.me.hand.map((w) => `<button type="button" class="card" data-word="${esc(w)}">${esc(w)}</button>`).join('')}</div>
    <label for="answer">自分で考えた言葉でもOK</label><input id="answer" name="answer${state.round}" maxlength="${MAX_ANSWER}" autocomplete="off" enterkeyhint="send" placeholder="ここに書く">
    <button class="btn btn-main">この言葉をはめる</button></form>`;

  /** 選んだ言葉をお題にはめて見せる。日本語の変換中に入力欄を描き直さないよう、ここだけ直接書き換える。 */
  function paint() {
    const form = panel.querySelector('[data-kind=answer]');
    if (!form) return;
    form.querySelector('.board').innerHTML = board(state.question, word);
    for (const b of form.querySelectorAll('[data-word]')) b.setAttribute('aria-pressed', b.dataset.word === word);
    form.querySelector('.btn-main').disabled = !word;
  }

  root.addEventListener('input', ({ target }) => {
    if (target.id === 'answer') { word = target.value.trim(); paint(); }
  });

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.target.dataset.kind === 'name') {
      const name = event.target.querySelector('input').value.trim();
      if (!name) return;
      saveName(name);
      if (!net.send('JOIN', { name })) return;
    } else if (!word || !net.send('ANSWER', { text: word })) return;
    editing = false;
    vibrate(40);
    draw();
  });

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b || b.type === 'submit') return;
    const { act: action, look, word: chosen } = b.dataset;
    if (chosen) { word = chosen; panel.querySelector('#answer').value = ''; paint(); }
    if (look) net.send('LOOK', { id: Number(look) });
    if (action === 'edit') { editing = true; word = ''; draw(); }
    if (action === 'OPEN') net.send('OPEN', { id: state.cards.find((c) => !c.open)?.id });
    if (action === 'PICK') net.send('PICK', { id: state.look });
    if (action === 'NEXT' || action === 'SKIP') net.send(action);
  });
}
