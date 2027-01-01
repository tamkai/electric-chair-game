/** スマホの操作画面。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { esc, renderForm } from '../static/framework/kit/ui.js';
import { COINS, MAX_NAME, MAX_PLAYERS, POINTS } from './game.js';
import { signed } from './text.js';

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="panel" aria-live="polite"><h1>つないでいます…</h1></div>';
  const [panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  let state = null, last = '', editing = false, step = null, take = null, coins = [];

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}:${state.turn}:${state.offer?.to}`;
      if (key !== last) {
        editing = false;
        step = take = null;
        if (state.phase === 'BID') coins = state.items.map(() => 0);
        if (['BID', 'DAWN'].includes(state.phase) || (state.offer ? state.offer.to : state.now) === state.me?.no) vibrate(80);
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
    return { BID: bidding, AUCTION: () => say('落札！', '大きい画面を見て！') + belongings() + secrets(), TURN: () => action() + belongings() + secrets(), DAWN: dawn, REVEAL: () => say('せーの！', '大きい画面を見て！') }[state.phase](me);
  }

  const mineAre = () => state.items.flatMap((item, i) => (item.at === state.me.no ? [i] : []));
  /** 落札した品の札。一度でも交換すると、はがれる。 */
  const tag = (item) => (item.tagged ? `<small class="tag">犯人：<wbr>${name(item.at)}</small>` : '');
  const risk = (item) => (item.tagged ? `${tag(item)}<small class="risk">このままだと没収</small>` : '');
  /** そのお宝について、自分だけが知っていること。 */
  const hint = (i) => `${state.me.hit === i ? `<em class="badge hit">あなたの当たり ${signed(POINTS.hit)}点</em>` : ''}${state.me.knows.item === i ? `<em class="badge dud">${name(state.me.knows.no)}のドボン ${signed(POINTS.dud)}点</em>` : ''}`;
  const label = (i) => `<i>${state.items[i].icon}</i><span>${state.items[i].name}${risk(state.items[i])}</span>`;

  function secrets() {
    const { hit, knows } = state.me;
    return `<section class="secrets"><h2>あなただけが知っている</h2><ul><li><i>${state.items[hit].icon}</i><span>あなたの<em class="badge hit">当たり</em>は、${state.items[hit].name}</span></li>
      <li><i>${state.items[knows.item].icon}</i><span><b>${name(knows.no)}</b>の<em class="badge dud">ドボン</em>は、${state.items[knows.item].name}</span></li></ul>
      <p>当たりは持ち帰ると${signed(POINTS.hit)}点、ドボンは${signed(POINTS.dud)}点。あなたにもドボンが1つありますが、知っているのは、ほかのだれか1人だけです。</p></section>`;
  }

  const belongings = () => `<section class="mine"><h2>あなたの持ち物</h2><ul>${mineAre().map((i) => `<li>${label(i)}</li>`).join('')}</ul></section>`;

  function bidding(me) {
    if (me.done) return say('入札しました', 'ほかの人を待っています。') + secrets();
    const left = COINS - coins.reduce((a, b) => a + b, 0);
    return `${say('こっそり入札', `コイン${COINS}枚を振り分けて。いちばん多い人の物になる。同額だと、どちらも取れない。`)}
      <ul class="lots">${state.items.map((item, i) => `<li class="${coins[i] ? 'on' : ''}"><i>${item.icon}</i><span>${item.name}${hint(i)}</span><button type="button" data-less="${i}" aria-label="${item.name}を1枚減らす" ${coins[i] ? '' : 'disabled'}>−</button><b>${coins[i]}</b><button type="button" data-more="${i}" aria-label="${item.name}を1枚増やす" ${left ? '' : 'disabled'}>＋</button></li>`).join('')}</ul>
      <div class="dock"><p>残りのコイン<b>${left}</b></p>${button('bid', left === COINS ? 'コインを置いてください' : 'これで入札する', 'main', left === COINS ? 'disabled' : '')}</div>`;
  }

  function dawn(me) {
    if (me.done) return say(state.me.drop === null ? '両方、持ち帰る' : `${state.items[state.me.drop].icon}を捨てた`, 'ほかの人を待っています。');
    return `${say('1つ、捨てる？', '捨てた品は0点。自分のドボンかもしれない品は、捨てたほうが安全です。')}
      ${button('keep', '両方とも持ち帰る')}${mineAre().map((i) => `<button type="button" class="pick" data-drop="${i}"><i>${state.items[i].icon}</i><span>${state.items[i].name}を捨てる${risk(state.items[i])}${state.me.hit === i ? hint(i) : ''}</span></button>`).join('')}${secrets()}`;
  }

  /** いま何をすればよいか。番の人には、1画面に1つだけ選ばせる。 */
  function action() {
    const { offer, now, me: { no } } = state, mine = now === no;
    const box = (html) => `<section class="act">${html}</section>`;
    if (offer) {
      const pair = `<div class="pair"><p><small>${name(now)}から</small>${label(offer.give)}</p><b>⇄</b><p><small>${name(offer.to)}から</small>${label(offer.take)}</p></div>`;
      if (offer.to === no) return box(`${say(`${name(now)}が、交換したいって`)}${pair}<div class="ballot"><button type="button" data-yes="1">いいよ</button><button type="button" data-yes="">やめておく</button></div>`);
      return box(`${say(`${name(offer.to)}の返事待ち`)}${pair}${mine ? button('cancel', 'やっぱり取り下げる', 'link') : ''}`);
    }
    if (!mine) return box(say(`${name(now)}の番`, '番でなくても、話すのは自由。秘密は、言っても、黙っても、ウソをついてもいい。'));
    const back = button('back', '選び直す', 'link');
    const list = (items, key) => items.map((i) => `<button type="button" class="pick" data-${key}="${i}"><i>${state.items[i].icon}</i><span>${state.items[i].name}${key === 'take' ? `<small>${name(state.items[i].at)}の物</small>` : ''}${tag(state.items[i])}${hint(i)}</span></button>`).join('');
    if (step === 'swap' && take === null) return box(say('どれがほしい？') + list(state.items.flatMap((item, i) => (item.at === no ? [] : [i])), 'take') + back);
    if (step === 'swap') return box(say('代わりに、どれを出す？') + list(mineAre(), 'give') + back);
    const marked = mineAre().filter((i) => state.items[i].tagged).length;
    return box(`${say('あなたの番！', state.refused ? '断られました。ほかの手を考えよう。' : marked ? `「犯人」の札が付いた品が${marked}つ。交換に出せば、札がはがれます。` : '札の付いた品は、もうありません。')}
      ${button('swap', '交換する')}${button('pass', '交換しない', 'sub')}`);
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
    if (act === 'edit') editing = true;
    if (act === 'swap') step = act;
    if (act === 'back') step = take = null;
    if (['pass', 'cancel'].includes(act)) net.send(act.toUpperCase());
    if (act === 'bid') net.send('BID', { coins });
    if (act === 'keep') net.send('DROP', { item: null });
    if (pick('drop') !== null) net.send('DROP', { item: pick('drop') });
    if (pick('more') !== null) coins[pick('more')]++;
    if (pick('less') !== null) coins[pick('less')]--;
    if ('yes' in b.dataset) net.send('ANSWER', { yes: !!b.dataset.yes });
    if (pick('take') !== null) take = pick('take');
    if (pick('give') !== null && net.send('OFFER', { give: pick('give'), take })) step = take = null;
    draw();
  });
}
