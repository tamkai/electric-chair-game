/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、のぞき見版の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render } from '../static/framework/kit/ui.js';
import { COINS, LAPS, MAX_PLAYERS, MIN_PLAYERS, POINTS } from './game.js';
import { sounds } from './sound.js';

const TRUTH = 2200; // 「せーの」から公開まで（ミリ秒）
export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<header></header><div class="top"><div class="say" aria-live="polite"></div><div class="candles"></div></div><div class="board"></div><footer></footer>';
  const [header, top, board, footer] = root.children, [say, candles] = top.children;
  const qr = url && `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div>`;
  let state = null, last = {}, open = false, wait = null;

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}`, { turn, refused, lap } = state, offered = !!state.offer;
      if (key !== last.key) {
        root.dataset.phase = state.phase;
        clearTimeout(wait);
        open = false;
        if (state.phase === 'BID') sounds.open();
        if (state.phase === 'TURN') sounds.turn();
        if (state.phase === 'DAWN') sounds.flame();
        if (['AUCTION', 'REVEAL'].includes(state.phase)) {
          sounds.drum();
          wait = setTimeout(() => { open = true; sounds.win(); draw(); }, TRUTH);
        }
      } else if (turn !== last.turn) {
        (state.last.to ? sounds.trade : sounds.turn)();
        if (lap !== last.lap) sounds.flame();
      } else if (offered && !last.offered) sounds.offer();
      else if (refused && !last.refused) sounds.refuse();
      last = { key, turn, refused, offered, lap };
      draw();
    },
  });

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const seats = () => state.players.filter((p) => p.seated);
  const who = (no) => state.players.find((p) => p.no === no);
  const name = (no) => esc(who(no)?.name ?? '');
  const thing = (i) => `${state.items[i].icon}${state.items[i].name}`;
  const head = (title, note = '') => `<h1>${title}</h1>${note && `<p>${note}</p>`}`;

  function draw() {
    const { phase } = state, [text, main, foot] = { LOBBY: lobby, BID: bidding, AUCTION: auction, TURN: turning, DAWN: dawn, REVEAL: reveal }[phase]();
    render(header, phase === 'LOBBY' ? '' : `<b>${state.round}回戦</b>${phase === 'TURN' ? `<span>${state.lap === LAPS ? '交換は最後の1周' : `交換${state.lap}周目`}</span>` : ''}${act('RESET', '最初に戻る', 'link')}`);
    render(say, text);
    render(candles, ['TURN', 'DAWN'].includes(phase) ? flames() : '');
    render(board, main);
    render(footer, foot);
  }

  /** 自分のドボンを持っている人の数だけ、火がともる。だれなのかは出さない。 */
  function flames() {
    const n = state.flames, all = seats().length, out = state.phase === 'DAWN';
    return `<div role="img" aria-label="${out ? '消えたろうそく' : `ろうそく${n}本`}">${Array.from({ length: all }, (_, i) => `<i class="${i < n ? (out ? 'out' : 'lit') : ''}"></i>`).join('')}</div>
      <p><b>${out ? '火は消えた' : state.turn % all ? 'この周の初めに' : 'いま、'}${out ? '' : `ドボンを持っている人：${n}人`}</b><small>${out ? `最後の周の初めは${n}人。いまは、だれにもわからない` : state.lap === LAPS ? 'だれかは秘密。もう数え直さない' : '自分のドボンを持つ人の数。だれかは秘密。1周したら数え直す'}</small></p>`;
  }

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length;
    return ['<h1 class="logo">山分け会議</h1><p>怪盗団の、山分けの夜。</p>', `
      <ol class="rules">
        <li><b>こっそり入札。</b>盗んだお宝を、コイン${COINS}枚で取り合う。同額なら、どちらの物にもならない。全員が2つ持つ</li>
        <li class="bind"><b>足あとを消す。</b>自分で落札した品をそのまま持ち帰ると、足がついて没収。一度でも交換すれば消える</li>
        <li><b>ドボンに気をつける。</b>自分のドボンは、自分だけが知らない。知っているのは、ほかのだれか1人</li>
        <li><b>夜明け前に、1つ捨ててもいい。</b>当たり${signed(POINTS.hit)}点、ふつうの品${signed(POINTS.plain)}点、ドボン${signed(POINTS.dud)}点</li>
      </ol>
      ${qr ? `<section class="join"><h2>スマホで読み取って参加</h2>${qr}<p>${esc(url.replace(/^https?:\/\//, ''))}</p></section>` : ''}`,
    `<ul class="names">${here.map((p) => `<li>${esc(p.name)}</li>`).join('') || `<li>${MIN_PLAYERS}〜${MAX_PLAYERS}人で遊べます</li>`}</ul>${act('START', missing > 0 ? `あと${missing}人` : `${here.length}人で始める`, 'main', missing > 0 ? 'disabled' : '')}`];
  }

  const waiting = (verb) => {
    const done = seats().filter((p) => p.done).length, all = seats().length;
    return `<p class="count"><b>${done}</b>/${all}人が${verb}</p>${done && seats().some((p) => !p.done && !p.online) ? act('CLOSE', '切れている人を待たずに進む', 'sub') : ''}`;
  };

  /** お宝の一覧。入札の前と、結果の発表で使う。 */
  const shelf = (under = () => '') => `<ul class="shelf" style="--n:${seats().length}">${state.items.map((item, i) => `<li class="thing" style="--i:${i}"><i>${item.icon}</i><span>${item.name}</span>${under(item)}</li>`).join('')}</ul>`;

  const bidding = () => [head('今夜の獲物を、こっそり入札', `スマホで、コイン${COINS}枚を好きに振り分ける。自分の当たりは、だれかとかぶっているかも`), shelf(), waiting('入札した')];

  function auction() {
    if (!open) return [head('せーの…', 'だれが何をねらったか、全部見えます'), shelf(), ''];
    const won = (item) => `<p class="bids">${item.bids.map((b) => `<span class="${item.foot && b.no === item.at ? 'top' : ''}">${name(b.no)}${b.coins}</span>`).join('') || '<span>入札なし</span>'}</p>
      <p class="goes">${item.foot ? `<b>${name(item.at)}</b>が落札 <small class="foot">👣足あと</small>` : `${item.tied ? '同額！ 余りとして' : '余りを'}<b>${name(item.at)}</b>に`}</p>`;
    return [head('落札！　全員が2つずつ持った', '足あとのついた品は、このまま持ち帰ると没収。だれかと交換して、消そう'), shelf(won), act('BEGIN', '交換を始める')];
  }

  /** 1人ずつの持ち物。 */
  function pads({ note = () => '', mark = () => '', after = () => '', kind = () => '' } = {}) {
    const { offer, last: moved, phase } = state;
    return `<ul class="pads" style="--n:${seats().length}">${seats().map((p) => `<li class="pad ${p.online ? '' : 'away'} ${p.no === state.now ? 'now' : ''} ${kind(p)}"><h2>${esc(p.name)}<small>${note(p)}</small></h2>
      <ul>${state.items.map((item, i) => (item.at !== p.no ? '' : `<li class="thing ${offer && (offer.give === i || offer.take === i) ? 'pick' : ''} ${phase === 'TURN' && !offer && !state.refused && moved?.to && (moved.give === i || moved.take === i) ? 'moved' : ''}"><i>${item.icon}</i><span>${item.name}</span>${item.foot && phase !== 'REVEAL' ? '<small class="foot">👣足あと</small>' : ''}${mark(item)}</li>`)).join('')}</ul>${after(p)}</li>`).join('')}</ul>`;
  }

  function turning() {
    const { offer, now, refused, last: moved } = state, me = name(now);
    const title = offer ? head(`${me}の${thing(offer.give)}と、${name(offer.to)}の${thing(offer.take)}を交換？`, `<mark>${name(offer.to)}</mark>が返事をします。まわりも口を出してOK`)
      : head(`<mark>${me}</mark>の番`, refused ? '断られました。ほかの手を考えよう' : state.lap === 1 ? '足あとを消すには、交換しかない。「わたしのドボン、だれか知ってる？」と聞いてみよう' : '最後の交換。その品、だれかのドボンかも？');
    const away = [offer?.to, now].map(who).find((p) => p && !p.online);
    const news = !moved ? 'スマホで「交換する」か「そのまま」を選びます' : !moved.to ? `${name(moved.from)}は、そのまま` : `${name(moved.from)}の${thing(moved.give)}と、${name(moved.to)}の${thing(moved.take)}を交換した`;
    return [title, pads({ note: (p) => (p.no === now ? '番' : '') }), `<p>${news}</p>${away ? act('SKIP', `${esc(away.name)}の接続が切れています。とばす`, 'sub') : ''}`];
  }

  const dawn = () => [head('夜明け前', 'スマホで、1つ捨てるか、両方持ち帰るかを決める。だれの言葉を信じる？'), pads({ note: (p) => (p.done ? '決めた' : '') }), waiting('決めた')];

  function reveal() {
    if (!open) return [head('せーの…', '袋の中身を、一斉に公開します'), pads(), ''];
    const best = Math.max(...seats().map((p) => p.truth.gain)), won = seats().filter((p) => p.truth.gain === best);
    const label = (item) => (item.dropped ? '捨てた' : { lost: '没収', hit: '当たり', dud: 'ドボン', plain: '' }[item.fate]);
    return [head(`<mark>${won.map((p) => esc(p.name)).join('と')}</mark>が、今夜の一番！`, 'ドボンを知っていた人は、本当のことを言っていた？'),
      pads({
        kind: (p) => (p.truth.gain === best ? 'win' : ''), note: (p) => `合計${signed(p.score)}点`,
        mark: (item) => `<em class="badge ${item.fate}">${label(item)} ${signed(POINTS[item.fate])}</em>`,
        after: (p) => `<p class="verdict">${signed(p.truth.gain)}<small>点</small></p><div class="truth"><p><em class="badge hit">当たり</em> ${thing(p.truth.hit)}</p><p><em class="badge dud">ドボン</em> ${thing(p.truth.dud)}<small>知っていたのは${name(p.truth.dudBy)}</small></p></div>`,
      }), act('START', '同じメンバーで、もう1回', 'main', state.players.filter((p) => p.online).length < MIN_PLAYERS ? 'disabled' : '')];
  }

  root.addEventListener('click', ({ target }) => {
    const action = target.closest('[data-act]')?.dataset.act;
    if (action) net.send(action);
  });
}
