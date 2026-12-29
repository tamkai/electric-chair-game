/** スマホの操作画面。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { esc, renderForm } from '../static/framework/kit/ui.js';
import { MAX_NAME, MAX_PLAYERS, MAX_WORD, dramaOf, isNumber } from './game.js';
import { pencil } from './pencils.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="panel" aria-live="polite"><h1>つないでいます…</h1></div>';
  const [panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  let state = null, last = {}, editing = false, asking = false, holding = false, error = '';

  const net = connect({
    onState(next) {
      const first = !state;
      state = next;
      const key = `${state.phase}:${state.round}:${state.question?.text}`;
      if (key !== last.key) { editing = asking = false; error = ''; if (state.phase === 'WORD' && state.me) vibrate(80); }
      last.key = key;
      const played = state.last && state.last.seq !== last.seq;
      last.seq = state.last?.seq;
      if (played && !first) { // 大きい画面より先に、結果を見せない
        holding = true;
        asking = editing = false;
        const { no, ok, passed } = state.last;
        setTimeout(() => { if (no === state.me?.no) vibrate(ok ? [60, 40, 60] : [300, 100, 300]); else if (passed.some((c) => c.no === state.me?.no)) vibrate(300); }, 1300);
        setTimeout(() => { holding = false; draw(); }, dramaOf(state.last));
      }
      draw();
    },
  });

  const mine = () => state.players.find((p) => p.no === state.me?.no);

  function draw() {
    const me = mine(), card = me?.card;
    root.dataset.tone = holding || !card ? '' : { early: 'bad', passed: 'bad', ok: 'good' }[card.state] ?? '';
    renderForm(panel, view(me, card) + (state.host_client_id === null ? '<p class="notice">大きい画面（親機）が開いていません。開き直すと続けられます。</p>' : ''));
  }

  const say = (title, note = '', extra = '') => `<h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}`;
  const button = (action, label, kind = 'link') => `<button type="button" class="btn btn-${kind}" data-act="${action}">${label}</button>`;
  const secret = () => `<div class="secret"><small>あなたの数字（ひみつ）</small><strong>${state.me.number}</strong><i style="--at:${state.me.number}%"></i><p><span>${esc(state.question.low)}</span><span>${esc(state.question.high)}</span></p></div>`;

  function view(me, card) {
    if (!me) {
      if (state.players.filter((p) => p.online).length >= MAX_PLAYERS) return say('満員です', `一度に遊べるのは${MAX_PLAYERS}人までです。`);
      return nameForm('参加する');
    }
    const { phase } = state;
    if (phase === 'LOBBY') {
      if (editing) return nameForm('決定');
      return say(`${esc(me.name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', `<div class="big">${pencil(me.no, 'done')}</div>${button('edit', '名前を変える')}`);
    }
    if (holding) return say(state.last.no === me.no ? '出しました！' : 'だれかが出した！', '大きい画面を見て。');
    if (phase === 'GAME_OVER') return say(state.hearts > 0 ? 'クリア！' : 'ざんねん！', state.hearts > 0 ? 'みんなの感覚が合いました。' : '次はもっと話し合ってみて。', `<div class="big">${pencil(me.no, state.hearts > 0 ? 'done' : 'sad')}</div>`);
    if (!card) return say('次のお題から参加できます', '少し待っていてください。');
    if (phase === 'WORD') return state.me.word === null || editing ? wordForm() : `${secret()}<h1>「${esc(state.me.word)}」</h1><p>全員が書いたら、大きい画面に出ます。</p>${button('edit', '書き直す')}`;
    if (card.state === 'hand') {
      if (editing) return wordForm();
      return `${secret()}<h1>${state.me.word ? `「${esc(state.me.word)}」` : '言葉は口で伝えて'}</h1>${asking
        ? `<p>自分がいちばん小さい？ 出したら戻せません。</p>${button('play', '出す！', 'main')}${button('cancel', 'まだ待つ', 'sub')}`
        : `<p>残っている中で、自分がいちばん小さいと思ったら出す。</p>${button('ask', 'カードを出す', 'main')}${button('edit', state.me.word ? '言いかえる' : '言葉を書く')}`}`;
    }
    const number = `<div class="number">${state.me.number}</div>`;
    if (card.state === 'ok') return number + say('セーフ！', phase === 'PLAY' ? 'ほかの人の相談にのってあげて。' : '順番どおりでした。');
    if (card.state === 'early') return number + say('早すぎた！', 'もっと小さい人が残っていました。ハートが1つ減ります。');
    if (card.state === 'passed') return number + say('飛ばされた！', '自分より大きい人が、先に出してしまいました。');
    return number + say('出せなかった…', 'ハートがなくなりました。');
  }

  const nameForm = (label) => `<h1 class="logo">ものさし</h1><form data-kind="name"><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(mine()?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  const wordForm = () => `${secret()}<form data-kind="word"><label class="ask" for="word">${esc(state.question.text)}</label>
    <input id="word" name="word${state.round}" maxlength="${MAX_WORD}" autocomplete="off" enterkeyhint="send" required placeholder="${state.me.number}くらいのものは？" value="${esc(state.me.word ?? '')}">
    ${error ? `<p class="notice" role="alert">${error}</p>` : ''}<button class="btn btn-main">決定</button>${editing ? button('cancel', 'やめる') : ''}</form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = event.target.querySelector('input').value.trim();
    if (!value) return;
    if (event.target.dataset.kind === 'name') { saveName(value); if (!net.send('JOIN', { name: value })) return; }
    else {
      error = isNumber(value) ? '数字そのものは反則です。言葉にしてください。' : '';
      if (error) { draw(); return; }
      if (!net.send('WORD', { text: value })) return;
    }
    editing = false;
    vibrate(40);
    draw();
  });

  root.addEventListener('click', ({ target }) => {
    const action = target.closest('[data-act]')?.dataset.act;
    if (!action) return;
    if (action === 'edit') editing = true;
    if (action === 'ask') asking = true;
    if (action === 'cancel') { asking = editing = false; error = ''; }
    if (action === 'play') { asking = false; net.send('PLAY'); }
    draw();
  });
}
