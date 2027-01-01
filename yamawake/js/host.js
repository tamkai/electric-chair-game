/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、のぞき見版の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render } from '../static/framework/kit/ui.js';
import { LAPS, MAX_PLAYERS, MIN_PLAYERS } from './game.js';
import { sounds } from './sound.js';

const TRUTH = 2200; // 「せーの」から公開まで（ミリ秒）

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<header></header><div class="say" aria-live="polite"></div><div class="board"></div><footer></footer>';
  const [header, say, board, footer] = root.children;
  const qr = url && `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div>`;
  let state = null, last = {}, open = false, wait = null;

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}`, { turn, refused } = state, offered = !!state.offer;
      if (key !== last.key) {
        root.dataset.phase = state.phase;
        clearTimeout(wait);
        open = false;
        if (state.phase === 'LOOK') sounds.open();
        if (state.phase === 'TURN') sounds.turn();
        if (state.phase === 'REVEAL') {
          sounds.drum();
          wait = setTimeout(() => { open = true; (winners().length ? sounds.win : sounds.lose)(); draw(); }, TRUTH);
        }
      } else if (turn !== last.turn) (state.last.to ? sounds.trade : sounds.turn)();
      else if (offered && !last.offered) sounds.offer();
      else if (refused && !last.refused) sounds.refuse();
      last = { key, turn, refused, offered };
      draw();
    },
  });

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const seats = () => state.players.filter((p) => p.seated);
  const winners = () => seats().filter((p) => p.truth?.win);
  const who = (no) => state.players.find((p) => p.no === no);
  const name = (no) => esc(who(no)?.name ?? '');
  const thing = (i) => `${state.items[i].icon}${state.items[i].name}`;
  const head = (title, note = '') => `<h1>${title}</h1>${note && `<p>${note}</p>`}`;

  function draw() {
    const [text, main, foot] = { LOBBY: lobby, LOOK: looking, TURN: turning, REVEAL: reveal }[state.phase]();
    render(header, state.phase === 'LOBBY' ? '' : `<b>${state.round}回戦</b>${state.phase === 'TURN' ? `<span>${state.lap === LAPS ? '最後の1周' : `${state.lap}周目`}</span>` : ''}<span>当たりのかぶりがあるので、勝てるのは最大${state.limit}人</span>${act('RESET', '最初に戻る', 'link')}`);
    render(say, text);
    render(board, main);
    render(footer, foot);
  }

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length;
    return ['<h1 class="logo">山分け会議</h1>', `
      <ol class="rules">
        <li class="bind"><b>自分の当たりは、自分だけが知らない。</b>全員に「当たり」と「ドボン」のお宝が1つずつある</li>
        <li><b>知っているのは、ほかのだれか。</b>聞いてみよう。本当のことを言うとは限らない</li>
        <li><b>順番に、お宝を交換する。</b>相手が「いいよ」と言えば成立。1人${LAPS}回ずつ</li>
        <li><b>最後に当たりを持っていて、ドボンがなければ勝ち。</b>当たりは、だれかとかぶっているかも</li>
      </ol>
      ${qr ? `<section class="join"><h2>スマホで読み取って参加</h2>${qr}<p>${esc(url.replace(/^https?:\/\//, ''))}</p></section>` : ''}`,
    `<ul class="names">${here.map((p) => `<li>${esc(p.name)}</li>`).join('') || `<li>${MIN_PLAYERS}〜${MAX_PLAYERS}人で遊べます</li>`}</ul>${act('START', missing > 0 ? `あと${missing}人` : `${here.length}人で始める`, 'main', missing > 0 ? 'disabled' : '')}`];
  }

  /** 1人ずつの持ち物。 */
  function pads({ note = () => '', mark = () => '', after = () => '', kind = () => '' } = {}) {
    const { offer, last: moved, phase } = state;
    return `<ul class="pads" style="--n:${seats().length}">${seats().map((p) => `<li class="pad ${p.online ? '' : 'away'} ${p.no === state.now ? 'now' : ''} ${kind(p)}"><h2>${esc(p.name)}<small>${note(p)}</small></h2>
      <ul>${state.items.map((item, i) => (item.at !== p.no ? '' : `<li class="thing ${offer && (offer.give === i || offer.take === i) ? 'pick' : ''} ${phase === 'TURN' && !offer && !state.refused && moved?.to && (moved.give === i || moved.take === i) ? 'moved' : ''}"><i>${item.icon}</i><span>${item.name}</span>${mark(p, i)}</li>`)).join('')}</ul>${after(p)}</li>`).join('')}</ul>`;
  }

  function looking() {
    const done = seats().filter((p) => p.done).length, all = seats().length;
    return [head('スマホに、だれかの秘密が2つ届いた', `自分の当たりは、ほかのだれかが知っている。いまは、まだだれも当たりを持っていない`),
      pads({ note: (p) => (p.done ? '見た' : '') }), `<p class="count"><b>${done}</b>/${all}人が秘密を見た</p>${act('BEGIN', '交換を始める', done === all ? 'main' : 'sub')}`];
  }

  function turning() {
    const { offer, now, refused, last: moved } = state, me = name(now);
    const title = offer ? head(offer.take === null ? `${me}の${thing(offer.give)}を、<mark>${name(offer.to)}</mark>に渡す？` : `${me}の${thing(offer.give)}と、${name(offer.to)}の${thing(offer.take)}を交換？`, `<mark>${name(offer.to)}</mark>が返事をします。まわりも口を出してOK`)
      : head(`<mark>${me}</mark>の番`, refused ? '断られました。ほかの手を考えよう' : state.lap === 1 ? 'まず聞いてみよう。「わたしの当たり、だれか知ってる？」' : 'これが最後の番。だれの言葉を信じる？');
    const away = [offer?.to, now].map(who).find((p) => p && !p.online);
    const news = !moved ? 'スマホで「交換する」「渡す」「そのまま」を選びます' : !moved.to ? `${name(moved.from)}は、そのまま` : moved.take === null ? `${name(moved.from)}が、${name(moved.to)}に${thing(moved.give)}を渡した` : `${name(moved.from)}の${thing(moved.give)}と、${name(moved.to)}の${thing(moved.take)}を交換した`;
    return [title, pads({ note: (p) => (p.no === now ? '番' : '') }), `<p>${news}</p>${away ? act('SKIP', `${esc(away.name)}の接続が切れています。とばす`, 'sub') : ''}`];
  }

  function reveal() {
    if (!open) return [head('せーの…', '全員の当たりとドボンを公開します'), pads(), ''];
    const won = winners();
    const fate = (p) => { const hit = state.items[p.truth.hit].at === p.no, dud = state.items[p.truth.dud].at === p.no; return hit ? (dud ? 'ドボンも持ってた！' : '勝ち！') : dud ? 'ドボン！' : '当たりなし'; };
    return [won.length ? head(`<mark>${won.map((p) => esc(p.name)).join('と')}</mark>の勝ち！`, 'だれの言葉が本当だった？') : head('勝者なし！', 'だれの言葉が本当だった？'),
      pads({
        kind: (p) => (p.truth.win ? 'win' : ''), note: (p) => `${p.score}勝`,
        mark: (p, i) => (p.truth.hit === i ? '<em class="badge">当たり</em>' : p.truth.dud === i ? '<em class="badge dud">ドボン</em>' : ''),
        after: (p) => `<p class="verdict">${fate(p)}</p><div class="truth"><p><em class="badge">当たり</em> ${thing(p.truth.hit)}<small>知っていたのは${name(p.truth.hitBy)}</small></p><p><em class="badge dud">ドボン</em> ${thing(p.truth.dud)}<small>知っていたのは${name(p.truth.dudBy)}</small></p></div>`,
      }), act('START', '同じメンバーで、もう1回', 'main', state.players.filter((p) => p.online).length < MIN_PLAYERS ? 'disabled' : '')];
  }

  root.addEventListener('click', ({ target }) => {
    const action = target.closest('[data-act]')?.dataset.act;
    if (action) net.send(action);
  });
}
