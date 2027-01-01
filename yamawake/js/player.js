/** スマホの操作画面。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { esc, renderForm } from '../static/framework/kit/ui.js';
import { MAX_NAME, MAX_PLAYERS } from './game.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="panel" aria-live="polite"><h1>つないでいます…</h1></div>';
  const [panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  let state = null, last = '', editing = false, open = null;

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}:${state.talk}`;
      if (key !== last) {
        editing = false;
        open = null;
        if (['TALK', 'VOTE'].includes(state.phase)) vibrate(80);
        root.scrollTop = 0;
      }
      last = key;
      draw();
    },
  });

  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const mine = () => state.players.find((p) => p.no === state.me?.no);
  const say = (title, note = '', extra = '') => `<h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}`;
  const button = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;

  function draw() {
    renderForm(panel, view(mine()) + (state.host_client_id === null ? '<p class="notice">大きい画面（親機）が開いていません。開き直すと続けられます。</p>' : ''));
  }

  function view(me) {
    if (!me) {
      if (state.players.filter((p) => p.online).length >= MAX_PLAYERS) return say('満員です', `一度に遊べるのは${MAX_PLAYERS}人までです。`);
      return nameForm('参加する');
    }
    if (state.phase === 'LOBBY') return editing ? nameForm('決定') : say(`${esc(me.name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', button('edit', '名前を変える', 'link'));
    if (!me.seated) return say('次の回から参加です', 'いまは、大きい画面で見守ってください。');
    return { TALK: talking, VOTE: voting, REVEAL: () => say('大きい画面を見て！', `あなたは「${state.me.vote ? '賛成' : state.me.vote === false ? '反対' : '投票なし'}」`), RESULT: result }[state.phase](me);
  }

  const chairing = () => state.chair === state.me.no;
  const where = (item) => (item.to === null ? '未定' : item.to === state.me.no ? `あなた${item.by ? `<small>${name(item.by)}のすすめ</small>` : ''}` : name(item.to));
  const total = (label) => `<p class="total">${label}<b>${state.me.sum}</b></p>`;

  function talking() {
    const ready = state.items.every((item) => item.sunk || item.to !== null);
    const rows = state.items.map((item, i) => {
      if (item.sunk) return '';
      const can = chairing() || item.to === null || item.to === state.me.no;
      const body = `<i>${item.icon}</i><span><b>${item.name}</b>${item.next ? '<em>次に沈む</em>' : ''}</span><strong style="--w:${state.me.worth[i]}">${state.me.worth[i]}</strong><span class="to">${where(item)}</span>`;
      return `<li class="${item.to === state.me.no ? 'own' : ''}"><button type="button" class="row" data-item="${i}" aria-expanded="${open === i}" ${can ? '' : 'disabled'}>${body}</button>${can && open === i ? choices(item) : ''}</li>`;
    }).join('');
    return `${chairing() ? say('あなたが議長', 'お宝を押して、ほかの人に分けてください。あなたの分は、だれかがすすめてくれるのを待つだけ。')
      : say(`議長は${name(state.chair)}`, '議長と話して、分け方を動かそう。議長の分は、あなたからすすめられます。')}
      <p class="bind">自分のほしい物は、自分から言えない。聞かれたら答えていい。ウソでもいい。</p>
      <div class="legend"><span>お宝</span><span>あなたの値打ち</span><span>行き先</span></div><ul class="rows">${rows}</ul>
      <div class="dock">${total('いまの案だと、あなたは')}${chairing() ? button('call', ready ? 'この案で採決する' : 'まだ行き先のないお宝があります', 'main', ready ? '' : 'disabled') : ''}</div>`;
  }

  function choices(item) {
    if (!chairing()) return `<div class="choices">${button('offer', `議長の${name(state.chair)}にすすめる`)}</div>`;
    const others = state.players.filter((p) => p.seated && p.no !== state.me.no);
    return `<div class="choices">${others.map((p) => `<button type="button" class="btn btn-sub" data-to="${p.no}" aria-pressed="${item.to === p.no}">${esc(p.name)}</button>`).join('')}${item.to === null ? '' : button('back', '未定に戻す', 'link')}</div>`;
  }

  const got = () => state.items.flatMap((item, i) => (item.to === state.me.no && !item.sunk ? [`<li><i>${item.icon}</i>${item.name}<b>${state.me.worth[i]}</b></li>`] : [])).join('');

  function voting() {
    if (state.me.vote !== null) return say('投票しました', '顔に出さずに、ほかの人を待とう。');
    const sinking = state.items.findIndex((item) => item.next), lost = state.items[sinking];
    return `${say('この案に、賛成？')}${total('あなたの分は')}<ul class="got">${got() || '<li>何ももらえません</li>'}</ul>
      <p>否決なら、${lost.icon}${lost.name}（あなたには${state.me.worth[sinking]}）が沈みます。</p>
      <div class="ballot"><button type="button" class="yes" data-vote="yes">賛成</button><button type="button" class="no" data-vote="no">反対</button></div>`;
  }

  function result(me) {
    const list = state.passed ? `<ul class="got">${got()}</ul>` : '';
    return `${say(state.passed ? '山分け成立' : '全部、沈みました', '本当の値打ちは、大きい画面で。')}<p class="total">あなたの分は<b>${me.gain}</b></p>${list}${state.round > 1 ? `<p>これまでの合計は${me.score}です。</p>` : ''}`;
  }

  const nameForm = (label) => `<h1 class="logo">山分け会議</h1><form><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(mine()?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = event.target.querySelector('input').value.trim();
    if (!value) return;
    saveName(value);
    if (!net.send('JOIN', { name: value })) return;
    editing = false;
    draw();
  });

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b || b.type === 'submit') return;
    const { act, item, to, vote } = b.dataset, now = open;
    if (item) open = open === Number(item) ? null : Number(item);
    if (to || act === 'back' || act === 'offer') open = null;
    if (to) net.send('PLACE', { item: now, to: Number(to) });
    if (act === 'back') net.send('PLACE', { item: now, to: null });
    if (act === 'offer') net.send('OFFER', { item: now });
    if (act === 'call') net.send('CALL');
    if (vote && net.send('VOTE', { yes: vote === 'yes' })) vibrate(40);
    if (act === 'edit') editing = true;
    draw();
  });
}
