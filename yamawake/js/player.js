/** スマホの操作画面。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { esc, renderForm } from '../static/framework/kit/ui.js';
import { MAX_HOLD, MAX_NAME, MAX_PLAYERS } from './game.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="panel" aria-live="polite"><h1>つないでいます…</h1></div>';
  const [panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  let state = null, last = '', editing = false, step = null, take = null;

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}:${state.turn}:${state.offer?.to}`;
      if (key !== last) {
        editing = false;
        step = take = null;
        if (state.phase === 'LOOK' || (state.offer ? state.offer.to : state.now) === state.me?.no) vibrate(80);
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
    if (state.phase === 'REVEAL') return say('せーの！', '大きい画面を見て！') + secrets();
    if (state.phase === 'LOOK') return `${say('あなたが知っている秘密', '画面は見せないで。言うか、黙るか、ウソをつくかは自由。')}${secrets()}${belongings()}${me.done ? '<p>ほかの人を待っています。</p>' : button('ready', '見た！')}`;
    return action() + belongings() + secrets();
  }

  const mineAre = () => state.items.flatMap((item, i) => (item.at === state.me.no ? [i] : []));
  const count = (no) => state.items.filter((item) => item.at === no).length;
  const label = (i) => `<i>${state.items[i].icon}</i><span>${state.items[i].name}</span>`;

  function secrets() {
    const { hit, dud } = state.me.knows;
    return `<section class="secrets"><h2>あなただけが知っている</h2><ul><li><i>${state.items[hit.item].icon}</i><span><b>${name(hit.no)}</b>の<em class="badge">当たり</em>は、${state.items[hit.item].name}</span></li>
      <li><i>${state.items[dud.item].icon}</i><span><b>${name(dud.no)}</b>の<em class="badge dud">ドボン</em>は、${state.items[dud.item].name}</span></li></ul>
      <p>あなたの当たりとドボンは、ほかの2人が1つずつ知っています。</p></section>`;
  }

  const belongings = () => `<section class="mine"><h2>あなたの持ち物</h2><ul>${mineAre().map((i) => `<li>${label(i)}</li>`).join('')}</ul></section>`;

  /** いま何をすればよいか。番の人には、1画面に1つだけ選ばせる。 */
  function action() {
    const { offer, now, me: { no } } = state, mine = now === no;
    const box = (html) => `<section class="act">${html}</section>`;
    if (offer) {
      const pair = `<div class="pair"><p><small>${name(now)}から</small>${label(offer.give)}</p><b>${offer.take === null ? '→' : '⇄'}</b><p><small>${name(offer.to)}${offer.take === null ? 'へ' : 'から'}</small>${offer.take === null ? '' : label(offer.take)}</p></div>`;
      if (offer.to === no) return box(`${say(offer.take === null ? `${name(now)}が、くれるって` : `${name(now)}が、交換したいって`)}${pair}<div class="ballot"><button type="button" data-yes="1">いいよ</button><button type="button" data-yes="">やめておく</button></div>`);
      return box(`${say(`${name(offer.to)}の返事待ち`)}${pair}${mine ? button('cancel', 'やっぱり取り下げる', 'link') : ''}`);
    }
    if (!mine) return box(say(`${name(now)}の番`, '番でなくても、話すのは自由。自分の当たりを聞いてみよう。'));
    const back = button('back', '選び直す', 'link');
    const list = (items, key) => items.map((i) => `<button type="button" class="pick" data-${key}="${i}"><i>${state.items[i].icon}</i><span>${state.items[i].name}${key === 'take' ? `<small>${name(state.items[i].at)}の物</small>` : ''}</span></button>`).join('');
    const room = state.players.filter((p) => p.seated && p.no !== no && count(p.no) < MAX_HOLD);
    if (step === 'swap' && take === null) return box(say('どれがほしい？') + list(state.items.flatMap((item, i) => (item.at === no ? [] : [i])), 'take') + back);
    if (step === 'swap') return box(say('代わりに、どれを出す？') + list(mineAre(), 'give') + back);
    if (step === 'give' && take === null) return box(say('どれを渡す？') + list(mineAre(), 'take') + back);
    if (step === 'give') return box(say('だれに渡す？') + room.map((p) => `<button type="button" class="pick" data-to="${p.no}">${esc(p.name)}</button>`).join('') + back);
    const can = mineAre().length > 1 && room.length;
    return box(`${say('あなたの番！', state.refused ? '断られました。ほかの手を考えよう。' : state.lap === 1 ? 'まず「わたしの当たり、だれか知ってる？」と聞いてから、1つ選ぼう。' : 'これが最後の番です。')}
      ${button('swap', '交換する')}${can ? button('give', '1つ渡す', 'sub') : ''}${button('pass', 'そのまま', 'sub')}`);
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
    const { act } = b.dataset, pick = (key) => (key in b.dataset ? Number(b.dataset[key]) : null);
    const offer = (data) => { if (net.send('OFFER', data)) { step = take = null; vibrate(40); } };
    if (act === 'edit') editing = true;
    if (act === 'swap' || act === 'give') step = act;
    if (act === 'back') step = take = null;
    if (['ready', 'pass', 'cancel'].includes(act)) net.send(act.toUpperCase());
    if ('yes' in b.dataset) net.send('ANSWER', { yes: !!b.dataset.yes });
    if (pick('give') !== null) offer({ give: pick('give'), take });
    else if (pick('to') !== null) offer({ give: take, to: pick('to') });
    else if (pick('take') !== null) {
      take = pick('take');
      if (step === 'swap' && mineAre().length === 1) offer({ give: mineAre()[0], take }); // 1つしかなければ、選ばせない
    }
    draw();
  });
}
