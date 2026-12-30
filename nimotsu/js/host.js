/** 親機。みんなで見る大きい画面。伝票の形は、ここには出さない（見れば済んでしまうため）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render } from '../static/framework/kit/ui.js';
import { Clock } from './clock.js';
import { MAX_PLAYERS, MIN_PLAYERS, ROUNDS } from './game.js';
import { shape } from './shapes.js';
import { sounds } from './sound.js';

const sec = (s) => `${Math.max(1, Math.round(s))}秒`;

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<div class="view"></div>';
  const [view] = root.children;
  let state = null, key = '', seen = 0, popped = null, popTimer = null, second = null;

  const net = connect({
    onState(next) {
      const first = !state;
      state = next;
      const now = `${state.phase}:${state.round}`;
      if (now !== key) {
        if (!first) ({ PLAY: sounds.start, MEET: sounds.stop, REPORT: sounds.report })[state.phase]?.();
        key = now;
        popped = null;
      }
      if (state.last && state.last.seq !== seen && !first && state.last.type !== 'early') pop(state.last);
      seen = state.last?.seq ?? seen;
      root.dataset.phase = state.phase;
      draw();
      clock.set(state.left);
    },
  });

  const clock = new Clock((left) => {
    const el = view.querySelector('[data-clock]');
    if (el) el.textContent = left;
    root.toggleAttribute('data-hurry', state?.phase === 'PLAY' && left <= 10);
    if (left === second) return;
    second = left;
    if (state?.phase === 'READY' && left <= 3 && left > 0) sounds.count();
    if (state?.phase === 'PLAY' && left <= 10 && left > 0) sounds.tick();
  }, () => net.send('TICK'));

  function pop(event) {
    popped = event;
    sounds[event.type]();
    clearTimeout(popTimer);
    popTimer = setTimeout(() => { popped = null; draw(); }, 1600);
  }

  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const best = () => Math.max(0, ...state.rounds.map((r) => r.score));

  /** 伝票を配る人を、チームで決めるところ。押すと入れ替わる。 */
  function roles() {
    const all = state.players.every((p) => p.teller), crew = state.players.filter((p) => p.online);
    return `<div class="roles"><h2>伝票を配る人<small>${all ? '全員' : `${crew.filter((p) => p.teller).length}人`}</small>${all ? '' : act('EVERYONE', '全員に戻す', 'link')}</h2>
      <ul>${crew.map((p) => `<li><button type="button" data-no="${p.no}" aria-pressed="${p.teller}">${esc(p.name)}<small>${p.teller ? '伝票あり' : '聞くだけ'}</small></button></li>`).join('')}</ul></div>`;
  }
  const style = (r) => (r.tellers ? `伝え役${r.tellers}` : '全員');

  function draw() { render(view, { LOBBY: lobby, READY: ready, PLAY: play, MEET: meet, REPORT: ending }[state.phase]()); }

  function lobby() {
    const n = state.players.length, missing = MIN_PLAYERS - n;
    return `<section class="lobby"><div class="intro"><h1>なまえのない荷物</h1>
        <ol><li>伝票の形は、<b>だれかの棚</b>にある</li><li>どんな形か、<b>声で伝える</b></li><li>自分の棚にあったら、<b>頼んだ人へ送る</b></li></ol>
        <p>90秒の配達を${ROUNDS}回。あいだに1分の作戦会議。<br><b>スマホの画面を見せるのだけは禁止。</b>ほかは何をしてもいい。</p></div>
      <div class="join">${url ? `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div><p>スマホで読み取って参加</p><small>${esc(url.replace(/^https?:\/\//, ''))}</small>` : ''}</div>
      ${n > 1 ? roles() : `<p class="crew">${n ? esc(state.players[0].name) : `${MIN_PLAYERS}〜${MAX_PLAYERS}人で遊べます`}</p>`}
      ${act('START', missing > 0 ? `あと${missing}人` : `${n}人で始める`, 'main', missing > 0 ? 'disabled' : '')}</section>`;
  }

  const ready = () => `<section class="ready"><p>${state.round}回目の配達</p><strong data-clock></strong><p>${state.round === 1 ? 'スマホの上の形を、声で伝える。棚の形を頼まれたら、その人へ送る。' : `前回は ${state.rounds.at(-1).score}個`}</p></section>`;

  function play() {
    const prev = state.rounds.at(-1), top = best();
    const boxes = Math.min(state.sent, 80);
    return `<section class="play"><header><b>${state.round}回目</b><span class="time"><i data-clock></i>秒</span></header>
      <div class="tally"><strong>${state.score}</strong><span>個</span>
        <p>${prev ? `前回 ${prev.score}個${top > prev.score ? `　最高 ${top}個` : ''}` : 'まずは1個'}</p></div>
      <div class="pop ${popped?.type ?? ''}" role="status">${popped ? (popped.type === 'sent' ? `${shape(popped.shape)}<p>${name(popped.from)}の荷物を<br>${name(popped.to)}が送った</p>` : `<b>ちがう荷物！</b><p>${name(popped.to)}　1個減る</p>`) : ''}</div>
      <div class="belt" aria-hidden="true">${'<i></i>'.repeat(boxes)}</div></section>`;
  }

  /** 1回ずつの棒。まだの回は空けておく。 */
  function bars() {
    const max = Math.max(1, best());
    return `<ol class="bars">${Array.from({ length: ROUNDS }, (_, i) => {
      const r = state.rounds[i];
      return `<li class="${i === state.rounds.length - 1 ? 'now' : ''}"><div><b>${r ? r.score : ''}</b><i style="--h:${r ? r.score / max : 0}"></i></div><span>${i + 1}回目<small>${r ? style(r) : ''}</small></span></li>`;
    }).join('')}</ol>`;
  }

  function meet() {
    const r = state.rounds.at(-1), prev = state.rounds.at(-2), diff = prev ? r.score - prev.score : 0;
    const known = state.shapes.filter((s) => s.count).length;
    return `<section class="meet"><header><h1>作戦会議</h1><span class="time"><i data-clock></i>秒</span>${act('MORE', '＋30秒', 'sub')}${act('NEXT', '次の配達へ')}</header>
      <aside><h2>${r.score}個 届いた${diff > 0 ? `<small>前回より ${diff}個多い</small>` : ''}</h2>${bars()}
        <p>${r.sec === null ? '' : `1個 平均${sec(r.sec)}`}${r.missed ? `　まちがい ${r.missed}回` : ''}</p></aside>
      <div class="known"><h2>これまでに届いた形 <small>${known}／${state.shapes.length}</small></h2>
        <ul style="--cols:${state.shapes.length > 12 ? 6 : 4}">${state.shapes.map((s) => (s.count ? `<li>${shape(s.shape)}<small>${sec(s.latest)}</small></li>` : '<li class="unknown">？</li>')).join('')}</ul>
        <p>秒数は、いちばん最近届いたときにかかった時間</p></div>
      ${roles()}</section>`;
  }

  /** だれとだれの間で届いたか。線が太いほど多い。名前は輪に並べ、順位は付けない。 */
  function web(links) {
    const nos = [...new Set(links.flatMap((l) => l.pair))].sort((a, b) => a - b), most = Math.max(1, ...links.map((l) => l.count));
    const at = (no) => { const a = (nos.indexOf(no) / nos.length) * 2 * Math.PI - Math.PI / 2; return [150 + 98 * Math.cos(a), 132 + 112 * Math.sin(a)]; };
    const lines = links.map(({ pair, count }) => { const [[x1, y1], [x2, y2]] = pair.map(at); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${2 + (count / most) * 10}"/>`; });
    const names = nos.map((no) => { const [x, y] = at(no), w = 14 + [...(state.players.find((p) => p.no === no)?.name ?? '')].length * 17; return `<rect x="${x - w / 2}" y="${y - 17}" width="${w}" height="34" rx="4"/><text x="${x}" y="${y + 6}">${name(no)}</text>`; });
    return `<div class="web"><h2>荷物のつながり</h2><svg viewBox="0 0 300 264" role="img" aria-label="だれとだれの間で荷物が届いたか">${lines.join('')}${names.join('')}</svg><p>線が太いほど、たくさん届いた</p></div>`;
  }

  function ending() {
    const { times, jump, shrunk, links } = state.report;
    const first = state.rounds[0].score, last = state.rounds.at(-1).score;
    return `<section class="ending"><header><h1>${times ? `<b>${Number(times.toFixed(1))}倍</b>に伸びた` : `最高記録 <b>${best()}個</b>`}</h1><p>1回目 ${first}個、${ROUNDS}回目 ${last}個</p></header>
      <aside>${bars()}${jump ? `<p class="ask">${jump.to}回目で <b>＋${jump.gain}個</b>。<br>その前の会議で、何を変えた？</p>` : ''}</aside>
      <div class="shrunk"><h2>${shrunk.length ? 'この形、最後は何と呼んでいた？' : '次は、形に呼び名を付けてみる？'}</h2>
        <ul>${shrunk.map((h) => `<li>${shape(h.shape)}<p>${sec(h.first)}<i>→</i><b>${sec(h.latest)}</b></p></li>`).join('')}</ul>${shrunk.length ? '<p>届くまでの秒数</p>' : ''}</div>
      ${web(links)}
      <footer>${act('RESET', '最初に戻る', 'sub')}${act('START', '新しい形でもう一度')}</footer></section>`;
  }

  root.addEventListener('click', ({ target }) => {
    const no = target.closest('[data-no]')?.dataset.no;
    if (no) return net.send('TELLER', { no: Number(no) });
    const action = target.closest('[data-act]')?.dataset.act;
    if (action) net.send(action);
  });
}
