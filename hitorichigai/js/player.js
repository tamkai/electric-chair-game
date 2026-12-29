/** スマホの操作画面。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { Countdown, esc, renderForm } from '../static/framework/kit/ui.js';
import { MAX_GUESS, MAX_LINE, MAX_NAME, MAX_PLAYERS } from './game.js';
import { sock, tag } from './sock.js';
import { REVEAL } from './timing.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="timer" hidden></div><div class="panel" aria-live="polite"><h1>つないでいます…</h1></div>';
  const [timer, panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  const countdown = new Countdown(timer, () => net.send('TIMEOUT'));
  let state = null, last = '', editing = false, peek = false, choice = null, revealed = false, wait = null;

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.deal}`;
      if (key !== last) {
        const from = last.split(':')[0];
        editing = peek = revealed = false;
        choice = null;
        clearTimeout(wait);
        if (['DEAL', 'VOTE'].includes(state.phase)) vibrate(80);
        if (state.phase === 'GUESS') wait = setTimeout(reveal, REVEAL.truth);
        if (state.phase === 'RESULT') wait = setTimeout(reveal, from === 'GUESS' ? REVEAL.guess : REVEAL.truth + 1200);
        root.scrollTop = 0;
      }
      last = key;
      countdown.set(state.timer);
      draw();
    },
  });

  const who = (no) => state.players.find((p) => p.no === no);
  const mine = () => who(state.me?.no);
  const name = (no) => esc(who(no)?.name ?? '');
  const gain = () => state.result?.gains[state.me?.no] ?? 0;

  function reveal() {
    revealed = true;
    vibrate(state.odd === state.me?.no ? [120, 60, 200] : 60);
    draw();
  }

  function draw() {
    const me = mine();
    root.dataset.tone = !me || !revealed ? '' : state.phase === 'GUESS' ? (state.odd === me.no ? 'odd' : '') : gain() ? 'good' : '';
    const score = me && me.score - (state.phase === 'RESULT' && !revealed ? gain() : 0);
    const status = me && state.phase !== 'LOBBY' ? `<p class="status">${sock(me.no)}<span>${esc(me.name)}</span><b>${score}<small>点</small></b></p>` : '';
    renderForm(panel, status + view(me) + (state.host_client_id === null ? '<p class="notice">大きい画面（親機）が開いていません。開き直すと続けられます。</p>' : ''));
  }

  const say = (title, note = '', extra = '') => `<h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}`;
  const button = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const big = (face) => `<div class="big">${sock(state.me.no, face)}</div>`;

  function view(me) {
    if (!me) {
      if (state.players.filter((p) => p.online).length >= MAX_PLAYERS) return say('満員です', `一度に遊べるのは${MAX_PLAYERS}人までです。`);
      return nameForm('参加する');
    }
    if (state.phase === 'LOBBY') return editing ? nameForm('決定') : say(`${esc(me.name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', `${big('happy')}${button('edit', '名前を変える', 'link')}`);
    if (state.phase === 'GAME_OVER') {
      if (state.winners.includes(me.no)) return say('あなたの優勝！', '', big('happy'));
      return say(`${state.players.filter((p) => p.score > me.score).length + 1}位`, `${state.players.length}人中・${me.score}点`, big('idle'));
    }
    if (!me.seated) return say('次の回から参加です', 'いまは、大きい画面で見守ってください。', big('idle'));
    return { DEAL: dealt, TALK: talking, VOTE: voting, GUESS: guessing, RESULT: outcome }[state.phase](me);
  }

  /** 自分の言葉。ふだんは伏せておき、押したときだけ見せる。 */
  const word = () => `<button type="button" class="word" data-act="peek" aria-pressed="${peek}">${peek ? tag(esc(state.me.word), 'あなたの言葉', 'mine') : tag('？', 'あなたの言葉', 'mine back')}<small>${peek ? '押すと隠れます' : '押すと見えます'}</small></button>`;

  const dealt = (me) => (me.done ? say('覚えたら、秘密に', 'この言葉は、みんなと同じかもしれないし、あなただけ違うかもしれません。', `${word()}<p>ほかの人を待っています。</p>`)
    : say('自分だけ、こっそり見て', '', `${word()}${peek ? button('ready', '覚えた！') : ''}`));

  const talking = (me) => `${word()}<p>はっきり言いすぎると、違う人に気づかれて合わせられてしまいます。</p>
    <form data-kind="say"><label for="line">ひとこと書いて、大きい画面に出す<small>書かずに、口で話すだけでもOK</small></label>
    <input id="line" name="line" maxlength="${MAX_LINE}" autocomplete="off" enterkeyhint="send" required placeholder="例：冬になると思い出す"><button class="btn btn-main">出す</button></form>
    ${me.lines.length ? `<ul class="mine">${me.lines.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`;

  function voting() {
    if (state.me.vote && !editing) return say(`${name(state.me.vote)}に投票しました`, 'ほかの人を待っています。', `<div class="big">${sock(state.me.vote)}</div>${button('edit', '選び直す', 'link')}`);
    return `${say('言葉が違うのは、だれ？')}<div class="suspects">${state.players.filter((p) => p.seated && p.no !== state.me.no).map((p) => `<button type="button" data-no="${p.no}" aria-pressed="${p.no === choice}">${sock(p.no, p.no === choice ? 'gasp' : 'idle')}<span><b>${esc(p.name)}</b>${p.lines.map((t) => `<small>${esc(t)}</small>`).join('')}</span></button>`).join('')}</div>
      ${button('vote', choice ? `${name(choice)}に投票する` : '1人を選んでください', 'main', choice ? '' : 'disabled')}`;
  }

  const look = () => say('投票の結果は…', '大きい画面を見て！', big('idle'));

  function guessing(me) {
    if (!revealed) return look();
    if (state.odd !== me.no) return say('見つけた！', `${name(state.odd)}が、みんなの言葉を当てようとしています。正解されたら逆転です。`, big('happy'));
    return `${say('あなたが、ひとりちがい！', `あなたの言葉は「${esc(state.me.word)}」でした。みんなの言葉を当てたら、逆転勝ちです。`)}
      <form data-kind="guess"><label for="guess">みんなの言葉は？</label><input id="guess" name="guess" maxlength="${MAX_GUESS}" autocomplete="off" enterkeyhint="send" required><button class="btn btn-main">これで答える</button></form>`;
  }

  function outcome(me) {
    const { outcome: end } = state.result, odd = state.odd === me.no;
    if (!revealed) return end === 'escaped' ? look() : say('答え合わせ！', '大きい画面を見て！', big('gasp'));
    const words = `<div class="tags">${tag(esc(state.words.major), 'みんなの言葉')}${tag(esc(state.words.odd), odd ? 'あなたの言葉' : `${name(state.odd)}の言葉`, 'odd')}</div>`;
    const title = odd ? { escaped: '逃げ切った！', reversed: '大逆転！', caught: '見つかった…' } : { escaped: '逃げられた…', reversed: '逆転された…', caught: 'みんなの勝ち！' };
    const note = gain() ? `+${gain()}点` : odd ? 'みんなの言葉を当てられませんでした。' : `ひとりちがいは、${name(state.odd)}でした。`;
    return say(title[end], note, words + big(gain() ? 'happy' : 'sad'));
  }

  const nameForm = (label) => `<h1 class="logo">ひとり<i>ち</i>がい</h1><form data-kind="name"><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(mine()?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const { kind } = event.target.dataset, input = event.target.querySelector('input'), value = input.value.trim();
    if (!value) return;
    if (kind === 'name') {
      saveName(value);
      if (!net.send('JOIN', { name: value })) return;
      editing = false;
    } else {
      input.value = ''; // 送ると描き直すので、書いた文字が残らないよう先に消す
      if (!net.send(kind === 'say' ? 'SAY' : 'GUESS', { text: value })) { input.value = value; return; }
    }
    vibrate(40);
    draw();
  });

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b || b.type === 'submit') return;
    const { act, no } = b.dataset;
    if (no) choice = Number(no);
    if (act === 'edit') { editing = true; choice = state.me.vote; }
    if (act === 'vote' && net.send('VOTE', { no: choice })) { editing = false; vibrate(40); }
    if (act === 'peek') peek = !peek;
    if (act === 'ready' && net.send('READY')) { peek = false; vibrate(40); }
    draw();
  });
}
