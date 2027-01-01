/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、のぞき見版の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render } from '../static/framework/kit/ui.js';
import { COINS, LAPS, MAX_PLAYERS, MIN_PLAYERS, POINTS } from './game.js';
import { sounds } from './sound.js';
import { signed } from './text.js';

const TRUTH = 2200; // 「せーの」から公開まで（ミリ秒）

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
  /** 落札した品の札。一度でも交換すると、はがれる。 */
  const tag = (item) => (item.tagged ? `<small class="tag">犯人：<wbr>${name(item.at)}</small>` : '');
  const head = (title, note = '') => `<h1>${title}</h1>${note && `<p>${note}</p>`}`;

  function draw() {
    const { phase } = state, [text, main, foot] = { LOBBY: lobby, BID: bidding, AUCTION: auction, TURN: turning, DAWN: dawn, REVEAL: reveal }[phase]();
    render(header, phase === 'LOBBY' ? '' : `<b>${state.round}回戦</b>${phase === 'TURN' ? `<span>交換${state.lap}周目${state.lap === LAPS ? '（これで最後）' : ''}</span>` : ''}${act('RESET', '最初に戻る', 'link')}`);
    render(say, text);
    render(candles, ['TURN', 'DAWN'].includes(phase) ? flames() : '');
    render(board, main);
    render(footer, foot);
  }

  /** 自分のドボンを持っている人の数だけ、火がともる。だれなのかは出さない。 */
  function flames() {
    const n = state.flames, all = seats().length, out = state.phase === 'DAWN';
    return `<div role="img" aria-label="${out ? '消えたろうそく' : `ろうそく${n}本`}">${Array.from({ length: all }, (_, i) => `<i class="${i < n ? (out ? 'out' : 'lit') : ''}"></i>`).join('')}</div>
      <p><b>${out ? 'ろうそくは消えた' : `自分のドボンを持っている人：${n}人`}</b><small>${out ? `2周目の前は、ドボンを持つ人が${n}人だった。いまは不明` : state.lap === LAPS ? `1周目が終わったときの人数${n ? '。本人も気づいていない' : ''}` : `入札が終わったときの人数${n ? '。本人も気づいていない' : ''}`}</small></p>`;
  }

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length;
    return ['<h1 class="logo">山分け会議</h1><p>怪盗団の、山分けの夜。</p>', `
      <ol class="rules">
        <li><b>こっそり入札。</b>盗んだお宝を、コイン${COINS}枚で取り合う。同額だと、どちらも取れない。全員が2つずつ持つ</li>
        <li class="bind"><b>交換して、札をはがす。</b>落札した品には<small class="tag">犯人：あなた</small>の札が付く。付いたまま持ち帰ると、警察に没収される</li>
        <li><b>ドボンは、持ち帰ると${signed(POINTS.dud)}点。</b>1人に1つある。自分のドボンは教えてもらえず、ほかのだれか1人だけが知っている</li>
        <li><b>最後に、1つ捨ててもいい。</b>自分の当たりは${signed(POINTS.hit)}点、ふつうの品は${signed(POINTS.plain)}点。点が多い人の勝ち</li>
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

  const bidding = () => [head('今夜の獲物を、こっそり入札', `スマホで、コイン${COINS}枚を好きに振り分ける。自分の当たりは、スマホに出ている。ほかの人も同じ物をねらっているかも`), shelf(), waiting('入札した')];

  function auction() {
    if (!open) return [head('せーの…', 'だれが何をねらったか、全部見えます'), shelf(), ''];
    const won = (item) => `<p class="bids">${item.bids.map((b) => `<span class="${item.tagged && b.no === item.at ? 'top' : ''}">${name(b.no)} ${b.coins}枚</span>`).join('') || '<span>だれも入札せず</span>'}</p>
      <p class="goes">${item.tagged ? `<b>${name(item.at)}</b>が落札 ${tag(item)}` : `${item.tied ? '同額で取れず、' : ''}<b>${name(item.at)}</b>に配る`}</p>`;
    return [head('落札！　全員が2つずつ持った', '落札した品には、名前入りの「犯人」の札が付いた。付いたまま持ち帰ると没収。だれかと交換すれば、はがれる'), shelf(won), act('BEGIN', '交換を始める')];
  }

  /** 1人ずつの持ち物。 */
  function pads({ note = () => '', mark = () => '', after = () => '', kind = () => '' } = {}) {
    const { offer, last: moved, phase } = state;
    return `<ul class="pads" style="--n:${seats().length}">${seats().map((p) => `<li class="pad ${p.online ? '' : 'away'} ${p.no === state.now ? 'now' : ''} ${kind(p)}"><h2>${esc(p.name)}<small>${note(p)}</small></h2>
      <ul>${state.items.map((item, i) => (item.at !== p.no ? '' : `<li class="thing ${offer && (offer.give === i || offer.take === i) ? 'pick' : ''} ${phase === 'TURN' && !offer && !state.refused && moved?.to && (moved.give === i || moved.take === i) ? 'moved' : ''}"><i>${item.icon}</i><span>${item.name}</span>${item.tagged ? `${tag(item)}${phase === 'REVEAL' ? '' : '<small class="risk">このままだと没収</small>'}` : ''}${mark(item)}</li>`)).join('')}</ul>${after(p)}</li>`).join('')}</ul>`;
  }

  function turning() {
    const { offer, now, refused, last: moved } = state, me = name(now);
    const title = offer ? head(`${me}の${thing(offer.give)}と、${name(offer.to)}の${thing(offer.take)}を交換？`, `<mark>${name(offer.to)}</mark>が返事をします。まわりも口を出してOK`)
      : head(`<mark>${me}</mark>の番`, refused ? '断られました。ほかの手を考えよう' : state.lap === 1 ? 'だれかと交換して、「犯人」の札をはがそう。「わたしのドボン、だれか知ってる？」と聞くのも忘れずに' : 'これが最後の番。もらう品が、自分のドボンかもしれない');
    const away = [offer?.to, now].map(who).find((p) => p && !p.online);
    const news = !moved ? 'スマホで「交換する」か「交換しない」を選びます' : !moved.to ? `${name(moved.from)}は、交換しなかった` : `${name(moved.from)}の${thing(moved.give)}と、${name(moved.to)}の${thing(moved.take)}を交換した${moved.peeled ? '。札がはがれた！' : ''}`;
    return [title, pads({ note: (p) => (p.no === now ? 'いまの番' : '') }), `<p>${news}</p>${away ? act('SKIP', `${esc(away.name)}の接続が切れています。とばす`, 'sub') : ''}`];
  }

  const dawn = () => [head('最後に、1つ捨てる？', 'ドボンかもと思ったら、スマホで捨てる。捨てた品は0点。両方持ち帰ってもいい'), pads({ note: (p) => (p.done ? '決めた' : '') }), waiting('決めた')];

  function reveal() {
    if (!open) return [head('せーの…', 'だれの、どれがドボンだったか、一斉に公開します'), pads(), ''];
    const best = Math.max(...seats().map((p) => p.truth.gain)), won = seats().filter((p) => p.truth.gain === best);
    const label = (item) => (item.dropped ? '捨てた' : { lost: '没収', hit: '当たり', dud: 'ドボン', plain: '' }[item.fate]);
    return [head(`<mark>${won.map((p) => esc(p.name)).join('と')}</mark>が、この回の勝ち！`, 'ドボンを知っていた人は、本当のことを言っていた？'),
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
