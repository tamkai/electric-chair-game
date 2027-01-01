/** スマホの画面。自分だけが見た絵が並ぶ。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { esc, render, renderForm } from '../static/framework/kit/ui.js';
import { picture, portrait } from './art.js';
import { MAX_NAME, MAX_PLAYERS } from './game.js';
import { CAST, ROOMS } from './world.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="panel"></div>';
  const [panel] = root.children;
  let state = null, editing = false, pick = null, big = null;

  const net = connect({
    onState(next) {
      const before = state;
      state = next;
      if (before?.phase !== state.phase) { pick = null; big = null; if (before) navigator.vibrate?.(60); }
      const more = before?.me?.hand && state.me?.hand?.length > before.me.hand.length;
      if (more && before.phase !== 'LOBBY') navigator.vibrate?.([60, 60, 120]);
      draw();
      if (more && before.phase === state.phase) panel.querySelector('.clues li:last-child')?.scrollIntoView({ behavior: 'smooth' });
    },
  });

  const say = (title, note = '', extra = '') => `<div class="say"><h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}</div>`;
  const form = (label) => `<form class="say"><h1>六つの窓</h1><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(state.me?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  function draw() {
    const { me, phase } = state;
    if (me?.hand && phase === 'TALK') return render(panel, clues(me.hand));
    if (me?.hand && phase === 'ANSWER') return render(panel, me.answer === null ? answer() : say('答えを送りました', '全員が答えるまで、<br>ひみつにしておこう。', `<div class="mini">${portrait(me.answer)}</div>`));
    renderForm(panel, wait(me, phase) + (state.host_client_id === null ? '<p class="notice">大きい画面が閉じています。開き直すと続けられます。</p>' : ''));
  }

  function wait(me, phase) {
    if (!me) return state.players.filter((p) => p.online).length >= MAX_PLAYERS ? say('満員です', `一度に遊べるのは${MAX_PLAYERS}人までです。`) : form('参加する');
    if (phase === 'LOBBY') return editing ? form('決定') : say(`${esc(me.name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', '<button type="button" class="btn btn-link" data-act="edit">名前を変える</button>');
    if (!me.hand) return say('次の事件から参加できます', '話し合いには、いま入っても大丈夫。');
    if (phase === 'SPLIT') return say('答えが合わなかった', '大きい画面を見てください。');
    return say('真相が明らかに', '大きい画面で、だれが何を見ていたのか、見返してみよう。');
  }

  const clues = (hand) => `<section class="clues"><header><h1>あなただけが見たもの</h1><p>画面は見せずに、声で伝えよう</p></header>
    <ul>${hand.map((c, i) => `<li>${c.type === 'letter' ? picture(c) : `<button type="button" data-big="${i}" aria-label="大きく見る">${picture(c)}</button>`}${c.type === 'mark' ? `<p>${ROOMS[c.pos].name}の床を調べると、跡があった</p>` : ''}</li>`).join('')}</ul></section>
    ${big !== null ? `<button type="button" class="big" data-big="" aria-label="閉じる"><div>${picture(hand[big])}</div><span>押すと閉じる</span></button>` : ''}`;

  const answer = () => `<section class="answer"><h1>9時ちょうど、<br>画廊にいたのは？</h1><ul>${CAST.map((c, i) => `<li><button type="button" data-who="${i}" aria-pressed="${pick === i}">${portrait(i)}<span>${c.name}</span></button></li>`).join('')}</ul>
    <button type="button" class="btn btn-main" data-act="send" ${pick === null ? 'disabled' : ''}>${pick === null ? '1人えらぶ' : `${CAST[pick].name}だと思う`}</button></section>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = event.target.querySelector('input').value.trim();
    if (!name || !net.send('JOIN', { name })) return;
    if (!state.solo) saveName(name);
    editing = false;
  });
  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'edit') editing = true;
    if (b.dataset.act === 'send') return net.send('ANSWER', { who: pick });
    if (b.dataset.who) pick = Number(b.dataset.who);
    if (b.dataset.big !== undefined) big = b.dataset.big === '' ? null : Number(b.dataset.big);
    if (b.type !== 'submit') draw();
  });
}
