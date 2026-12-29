/** スマホの操作画面。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { Countdown, esc, renderForm } from '../static/framework/kit/ui.js';
import { bomb, face } from './faces.js';
import { MAX_ANSWER, MAX_NAME, MAX_PLAYERS } from './game.js';
import { REVEAL } from './timing.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="timer" hidden></div><div class="panel" aria-live="polite"><h1>つないでいます…</h1></div>';
  const [timer, panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  const countdown = new Countdown(timer, () => net.send('TIMEOUT'));
  let state = null, last = '', editing = false, shuffle = false, revealed = false, wait = null;

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}:${state.question}`;
      if (key !== last) {
        editing = shuffle = revealed = false;
        clearTimeout(wait);
        if (state.phase === 'ANSWER' && state.me) vibrate(80);
        if (state.phase === 'RESULT') wait = setTimeout(reveal, REVEAL.score);
      }
      last = key;
      countdown.set(state.timer);
      draw();
    },
  });

  const mine = () => state.players.find((p) => p.no === state.me?.no);

  function reveal() {
    revealed = true;
    const me = mine();
    if (me) vibrate(me.bomb && state.result.bombMoved ? [200, 80, 200, 80, 500] : state.result.gains[me.no] ? [80, 40, 120] : 40);
    draw();
  }

  function draw() {
    const me = mine();
    root.dataset.tone = state.phase !== 'RESULT' || !revealed || !me ? '' : state.result.gains[me.no] ? 'good' : alone(me) ? 'bad' : '';
    const status = me && state.phase !== 'LOBBY' ? `<p class="status">${face(me.no)}<span>${esc(me.name)}</span>${me.bomb && (state.phase !== 'RESULT' || revealed || !state.result.bombMoved) ? bomb : ''}<b>${state.phase === 'RESULT' && !revealed ? me.score - (state.result.gains[me.no] ?? 0) : me.score}<small>/${state.options.goal}点</small></b></p>` : '';
    renderForm(panel, status + view(me) + (state.host_client_id === null ? '<p class="notice">大きい画面（親機）が開いていません。開き直すと続けられます。</p>' : ''));
  }

  const alone = (me) => state.result.groups.some((g) => g.members.length === 1 && g.members[0].no === me.no);
  const say = (title, note = '', extra = '') => `<h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}`;
  const link = (action, label) => `<button type="button" class="btn btn-link" data-act="${action}">${label}</button>`;

  function view(me) {
    if (!me) {
      if (state.players.filter((p) => p.online).length >= MAX_PLAYERS) return say('満員です', `一度に遊べるのは${MAX_PLAYERS}人までです。`);
      return nameForm('参加する');
    }
    switch (state.phase) {
      case 'LOBBY':
        if (editing) return nameForm('決定');
        return say(`${esc(me.name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', `<div class="big">${face(me.no, 'done')}</div>${link('edit', '名前を変える')}`);
      case 'ANSWER': return state.me.answer === null || editing ? answerForm() : say(`「${esc(state.me.answer)}」`, 'で送りました。ほかの人を待っています。', link('edit', '書き直す'));
      case 'GROUP': return say('大きい画面を見て！', '同じ意味の答えをまとめています。');
      case 'RESULT': return revealed ? outcome(me) : say('結果発表！', '大きい画面を見てください。');
      case 'GAME_OVER': {
        const { winners } = state.result;
        const place = state.players.filter((p) => p.score > me.score).length + 1;
        return winners.includes(me.no) ? say('あなたの優勝！', 'みんなといちばん気が合いました。', `<div class="big">${face(me.no, 'done')}</div>`) : say(`${place}位`, `${state.players.length}人中・${me.score}点`);
      }
    }
    return '';
  }

  function outcome(me) {
    const { gains, groups, fastest, bombMoved } = state.result;
    const group = groups.find((g) => g.members.some((m) => m.no === me.no));
    if (!group) return say('答えなし', '次は時間内に送ってください。');
    const word = `答えは「${esc(group.members.find((m) => m.no === me.no).text)}」`;
    if (gains[me.no]) return say(`+${gains[me.no]}点！`, `${word}<br>なかまは${group.members.length - 1}人${fastest === me.no ? '。いちばん早かったので、もう1点' : ''}`, me.bomb ? '<p class="notice">爆弾を手放すまで、勝てません。</p>' : '');
    if (group.members.length > 1) return say('おしい！', `${word}<br>同じ答えは${group.members.length}人。多数派には届きませんでした`);
    return say('ひとりぼっち…', me.bomb ? `${word}<br>${bombMoved ? '爆弾を持たされました' : '爆弾を持ったままです'}。ほかの人が1人だけになるまで、勝てません` : `${word}<br>でも、爆弾はほかの人のところへ行きました`, me.bomb ? `<div class="big">${bomb}</div>` : '');
  }

  const nameForm = (label) => `<h1 class="logo">シンパシー</h1><form data-kind="name"><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(mine()?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  const answerForm = () => `<form data-kind="answer"><label class="ask" for="answer">${esc(state.question)}</label>
    <input id="answer" name="answer${state.round}" maxlength="${MAX_ANSWER}" autocomplete="off" enterkeyhint="send" required placeholder="みんなが書きそうな答え" value="${esc(state.me.answer ?? '')}">
    ${state.me.shuffle ? `<button type="button" class="toggle" data-act="shuffle" aria-pressed="${shuffle}"><b>シャッフルを使う</b><small>全員の答えを混ぜる。1ゲームに1回だけ</small></button>` : ''}
    <button class="btn btn-main">送る</button></form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = event.target.querySelector('input').value.trim();
    if (!value) return;
    if (event.target.dataset.kind === 'name') { saveName(value); if (!net.send('JOIN', { name: value })) return; }
    else if (!net.send('ANSWER', { text: value, shuffle })) return;
    editing = false;
    vibrate(40);
  });

  root.addEventListener('click', ({ target }) => {
    const action = target.closest('[data-act]')?.dataset.act;
    if (action === 'edit') editing = true;
    if (action === 'shuffle') shuffle = !shuffle;
    if (action) draw();
  });
}
