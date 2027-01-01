/** 親機。みんなで見る大きい画面。伝票の形は、ここには出さない（見れば済んでしまうため）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render } from '../static/framework/kit/ui.js';
import { advance, chart, spark, valueAt } from './chart.js';
import { Clock } from './clock.js';
import { COURSES, MAX_PLAYERS, MIN_PLAYERS, OPEN_ROUNDS, ROUNDS, TIME, alike } from './game.js';
import { Mood, mark, scene } from './scene.js';
import { shape } from './shapes.js';
import { sounds } from './sound.js';

const sec = (s) => `${Math.max(1, Math.round(s))}秒`;

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<div class="view"></div>';
  const [view] = root.children;
  let state = null, key = '', seen = 0, popped = null, popTimer = null, second = null, metAt = 0;

  const net = connect({
    onState(next) {
      const first = !state;
      state = next;
      const now = `${state.phase}:${state.open}:${state.round}`;
      if (now !== key) {
        if (!first) ({ PLAY: sounds.start, MEET: sounds.stop, LOOK: sounds.meet, REPORT: sounds.report })[state.phase]?.();
        key = now;
        popped = null;
      }
      if (state.last && state.last.seq !== seen && !first && state.last.type !== 'early') pop(state.last);
      seen = state.last?.seq ?? seen;
      root.dataset.phase = state.phase;
      if (state.phase !== 'PLAY') root.removeAttribute('data-hurry');
      if (state.talked !== null) metAt = performance.now() - state.talked * 1000;
      mood.set(state);
      draw();
      clock.set(state.left);
    },
  });

  const mood = new Mood(root, () => draw(), sounds.dark);

  const clock = new Clock((left) => {
    const el = view.querySelector('[data-clock]');
    if (el) el.textContent = left;
    if (state?.phase === 'PLAY') grow();
    root.toggleAttribute('data-hurry', state?.phase === 'PLAY' && left <= 10);
    if (left === second) return;
    second = left;
    if (state?.phase === 'READY' && left <= 3 && left > 0) sounds.count();
    if (state?.phase === 'PLAY' && left <= 10 && left > 0) sounds.tick();
  }, () => net.send('TICK'));

  /** 話し合いを始めてからの時間。進行役の目安で、過ぎても何も起きない。 */
  function talk() {
    const el = view.querySelector('[data-talk]'), s = Math.floor((performance.now() - metAt) / 1000);
    if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  setInterval(talk, 500);

  const elapsed = () => state.chart.length - (clock.left ?? 0);
  function grow() {
    const el = view.querySelector('.chart.live'), t = elapsed(), soFar = view.querySelector('[data-before]');
    if (el) advance(el, state.chart, t);
    if (soFar) soFar.textContent = valueAt(state.chart.before, t);
  }

  function pop(event) {
    popped = event;
    sounds[event.type]();
    clearTimeout(popTimer);
    popTimer = setTimeout(() => { popped = null; draw(); }, 1600);
  }

  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const blind = () => state.rounds.filter((r) => !r.open);
  const best = () => Math.max(0, ...blind().map((r) => r.score));
  /** 見える回のうち、いちばんよかった回。声だけの回とは、これとくらべる。 */
  const seenBest = () => state.rounds.filter((r) => r.open).sort((a, b) => b.score - a.score)[0];
  const nth = () => state.round + OPEN_ROUNDS;
  const title = () => (state.open ? `昼の配達${state.course === 'both' ? ` ${nth()}回目` : ''}` : `夜の配達 ${state.round}回目`);
  const heading = (title, next) => `<header><h1>${title}</h1><span class="talk">話し始めて <b data-talk></b></span>${state.players.filter((p) => p.online).length < MIN_PLAYERS ? act('NEXT', '2人から進めます', 'main', 'disabled') : state.unpicked && (state.phase === 'LOOK' || !state.open) ? act('NEXT', '依頼者を選んでください', 'main', 'disabled') : act('NEXT', next)}</header>`;

  /** 夜に使う荷物の一覧。日が暮れる前にだけ見せる。だれの棚にあるかは、話して確かめる。 */
  function look() {
    const n = state.board.length;
    return `<section class="look">${heading('夜に運ぶ荷物', '夜の配達へ')}
      <p>${state.moved ? '<b>人数が変わったので、並べ直しました。</b>' : ''}自分の棚の形は、何番？　だれが何を持っているか、明るいうちに話そう。<br>夜になると、この一覧は見えない。</p>
      <ol class="${n > 21 ? 'tall' : ''}" style="--cols:${Math.ceil(n / 3)};--wide:${Math.ceil(Math.sqrt(n * 0.9))}">${state.board.map((s, i) => `<li><b>${i + 1}</b>${shape(s)}</li>`).join('')}</ol>${plan()}</section>`;
  }

  /** 次の夜の進め方。依頼者はゲームからは指名せず、だれがなるかはチームが決めて名前を押す。 */
  function plan() {
    const pick = (attr, now, list) => `<span class="course" role="group">${list.map(([v, label]) => `<button type="button" data-${attr}="${v}" aria-pressed="${v === now}">${label}</button>`).join('')}</span>`;
    return `<div class="plan"><div><h2>${state.phase === 'LOOK' ? 1 : state.round + 1}回目の進め方</h2><span>依頼者${pick('takers', state.takers, [['all', '全員'], ['one', '1人'], ['some', '何人か']])}</span><span>伝票の番号${pick('numbers', state.numbers, [[true, 'あり'], [false, 'なし']])}</span></div>
      ${state.takers === 'all' ? '' : `<div class="roles"><p>${state.takers === 'one' ? 'だれが依頼者？' : '依頼者はだれ？'}</p><ul>${state.players.filter((p) => p.online).map((p) => `<li><button type="button" data-no="${p.no}" aria-pressed="${p.taker}">${esc(p.name)}</button></li>`).join('')}</ul></div>`}</div>`;
  }
  /** 進め方の短い名前。 */
  const way = (r) => `依頼者${r.takers ? `${r.takers}人` : '全員'}${r.numbers ? '' : '・番号なし'}`;
  const seat = () => (state.players.length > 2 ? '<p class="seat">この順で、時計回りに座る</p>' : '');
  /** 見える回は短いので、声だけの回と同じ長さに直した数でくらべる。 */
  const same = TIME.open === TIME.play, pace = (r) => Math.round(r.pace);
  const style = (r) => (r.open ? (same ? '各自' : `${TIME.play}秒なら`) : `${r.takers ? `${r.takers}人` : '全員'}${r.numbers ? '' : '<br>番号なし'}`);

  function draw() { render(view, { LOBBY: lobby, READY: ready, PLAY: play, MEET: meet, LOOK: look, REPORT: ending }[state.phase]()); talk(); }

  function lobby() {
    const n = state.players.length, missing = MIN_PLAYERS - n;
    return `<section class="lobby"><div class="intro"><h1>なまえのない荷物</h1>
        <ul class="modes">${state.course === 'blind' ? '' : `<li data-mode="day">${scene('60 190 480 170')}<h2>${mark(false)}昼の配達<small>${TIME.open}秒${state.course === 'both' ? ` × ${OPEN_ROUNDS}回` : ''}</small></h2><p class="why">一人ひとりの成長を、チームで支える</p><p>仲間がほしい形が<b>見える</b>。持っていたら送る。</p></li>`}
          ${state.course === 'open' ? '' : `<li data-mode="night">${scene('680 190 480 170')}<h2>${mark(true)}夜の配達<small>${TIME.play}秒 × ${ROUNDS}回</small></h2><p class="why">チームで、最大の力を出す</p><p>停電で見えない。<b>声で</b>伝えて、送ってもらう。</p></li>`}</ul>
        <p>${state.course === 'open' ? '全員で何個送れるか。' : '<b>スマホの画面を見せるのだけは禁止。</b>ほかは何をしてもいい。'}</p></div>
      <div class="join">${url ? `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div><p>スマホで読み取って参加</p><small>${esc(url.replace(/^https?:\/\//, ''))}</small>` : ''}</div>
      ${n > 1 ? `<div class="roles"><h2>${n}人が参加中</h2>${seat()}<ul class="names">${state.players.map((p) => `<li>${esc(p.name)}</li>`).join('')}</ul></div>` : `<p class="crew">${n ? esc(state.players[0].name) : `${MIN_PLAYERS}〜${MAX_PLAYERS}人で遊べます`}</p>`}
      <div class="go"><div class="course" role="group" aria-label="遊び方">${COURSES.map((c) => `<button type="button" data-course="${c}" aria-pressed="${state.course === c}">${{ both: '昼から夜へ', blind: '夜だけ', open: '昼だけ' }[c]}</button>`).join('')}</div>
        ${act('START', missing > 0 ? `あと${missing}人` : `${n}人で始める`, 'main', missing > 0 ? 'disabled' : '')}</div></section>`;
  }

  function ready() {
    const { open, round, rounds } = state, dark = !open && round === 1;
    const head = mood.falling ? '日が暮れてきた' : dark ? '停電だ！' : `${mark(!open)}${title()}`;
    const note = mood.falling ? '' : open ? (rounds.length ? '棚の形は、さっきと同じ。' : 'スマホに、仲間がほしい形が見える。<br>棚にあったら、その人へはじく。')
      : dark ? 'ここからは夜の配達。使えるのは声だけ。<br>スマホの上の形を声で伝え、棚の形を頼まれたら、その人へ。' : '使えるのは声だけ。';
    const who = state.players.filter((p) => p.taker).map((p) => esc(p.name)).join('、');
    const how = open || mood.falling ? '' : `<p class="how">依頼者は<b>${state.plan.takers ? who : '全員'}</b>　伝票の番号<b>${state.plan.numbers ? 'あり' : 'なし'}</b></p>`;
    return `<section class="ready">${scene()}<h1>${head}</h1><strong ${mood.falling ? '' : 'data-clock'}></strong>${how}<p>${note}</p></section>`;
  }

  /** グラフの名札。[今回, 前回]。 */
  const names = () => { const k = state.open ? nth() : state.round; return [`${k}回目`, `${state.chart.nth}回目`]; };

  function play() {
    const { before } = state.chart, seen = seenBest(), t = elapsed();
    const note = before ? `${names()[1]}のいまごろは <b data-before>${valueAt(before, t)}</b>個`
      : !state.open && (state.round > 1 || state.plan.takers) ? 'この進め方は、はじめて' : state.open ? (state.course === 'open' && state.best ? `この部屋の最高は ${state.best}個` : 'みんなで') : seen ? `昼は ${same ? '' : `${TIME.play}秒なら `}${pace(seen)}個` : 'みんなで';
    const head = popped?.type === 'sent' ? `<span class="parcel">${shape(popped.shape)}</span>` : popped ? '<span class="wrong">ちがう荷物　1個減る</span>' : '';
    return `<section class="play"><header><b>${mark(!state.open)}<span>${title()}${state.open ? '' : `<small>${way(state.plan)}</small>`}</span></b><div class="tally"><strong>${state.score}</strong><span>個</span><p>${note}</p></div><span class="time"><i data-clock></i>秒</span></header>
      ${chart(state.chart, names(), t, head)}</section>`;
  }

  /** 昼の配達の、1人ずつの数。席の順のままで、順位も強調も付けない。棒は人どうしではなく、その人の1回目と2回目をくらべる長さにする。 */
  /** 1人ずつの小さなグラフ。席の順。 */
  const solos = () => `<ul class="solos" style="--cols:${state.race.length <= 2 ? 1 : state.race.length <= 4 ? 2 : 3};--wide:${state.race.length <= 4 ? state.race.length : Math.ceil(state.race.length / 2)}">${state.race.map(({ no, gave, before }, i) => `<li><span>${name(no)}</span><b>${before === null ? gave : `${before}<small>→</small>${gave}`}</b>${spark(state.lines[i], state.chart.length)}</li>`).join('')}</ul>`;

  const each = () => `<ul class="each ${state.race.some((c) => c.before !== null) ? '' : 'once'}">${state.race.map(({ no, gave, before }) => {
    const top = Math.max(1, gave, before ?? 0);
    return `<li><span>${name(no)}</span>${before === null ? `<b>${gave}</b>` : `<div><i style="--w:${before / top}"></i><i style="--w:${gave / top}"></i></div><b>${before}<small>→</small>${gave}</b>`}</li>`;
  }).join('')}</ul>`;

  /** 1回ずつの棒。まだの回は空けておく。 */
  function bars() {
    const seen = seenBest(), list = Array.from({ length: ROUNDS }, (_, i) => blind()[i]);
    if (seen) list.unshift(seen);
    const max = Math.max(1, ...state.rounds.map((r) => r.pace));
    return `<ol class="bars${seen ? ' six' : ''}${blind().some((r) => !r.numbers) ? ' two' : ''}" style="--n:${list.length}">${list.map((r, i) => {
      return `<li class="${r?.open ? 'seen' : r === state.rounds.at(-1) ? 'now' : ''} ${r?.takers ? 'few' : ''}"><div><b>${r ? pace(r) : ''}</b><i style="--h:${r ? r.pace / max : 0}"></i></div><span>${r?.open ? '昼' : seen ? `${i}回` : `${i + 1}回目`}<small>${r ? style(r) : ''}</small></span></li>`;
    }).join('')}</ol>`;
  }

  /** 見える回のあと。1回目のあとはコツを教え合い、2回目のあとは前回からの変化を見る。 */
  function rest() {
    const more = state.openLeft > 0, [now, before] = state.rounds.filter((r) => r.open).map((r) => r.score).reverse();
    const times = before > 0 && now > before ? now / before : null;
    return `<section class="meet rest ${state.lines ? 'solo' : ''}">${heading(more ? 'コツの交換' : '作戦会議', more ? '昼の2回目へ' : '夜の準備へ')}
      <aside><h2>みんなで ${before === undefined ? '' : `${before} → `}${now}個${times ? `<small>${times < 1.05 ? `${now - before}個 伸びた` : `${Number(times.toFixed(1))}倍に伸びた`}</small>` : ''}</h2>${state.lines ? solos() : each()}
        <p>${before === undefined ? '1人ずつの、送った数' : state.lines ? '薄い線が1回目、黒い線が2回目' : '白が1回目、黒が2回目'}${act('LINES', state.lines ? 'グラフを隠す' : 'グラフを出す', 'link')}</p></aside>
      <div class="lines">${chart(state.chart, names())}</div>
      <div class="next">${more ? '<h2>次も、同じ棚でもう1回</h2><p>どうやって見つけた？　どこで止まった？<br>やり方を話して、みんなの数を増やそう。</p>' : '<h2>次は、夜の配達</h2><p>チームの力を、どこまで出せるか。<br>伝票は見えなくなり、使えるのは声だけ。</p>'}</div>
      </section>`;
  }

  function meet() {
    if (state.open) return rest();
    const r = state.rounds.at(-1), nights = blind(), prev = nights.slice(0, -1).findLastIndex((x) => alike(x, r)), diff = prev < 0 ? 0 : r.score - nights[prev].score;
    const known = state.shapes?.filter((s) => s.count).length;
    return `<section class="meet">${heading('作戦会議', `${state.round + 1}回目へ`)}
      <aside><h2>${r.score}個 届いた<small>${way(r)}${diff > 0 ? `　${prev + 1}回目より ${diff}個多い` : ''}</small></h2><div class="trends">${bars()}${chart(state.chart, names())}</div>
        <p>${r.sec === null ? '' : `1個 平均${sec(r.sec)}`}${r.missed ? `　まちがい ${r.missed}回` : ''}</p></aside>
      <div class="known"><h2>これまでに届いた形 <small>${known}／${state.shapes.length}</small></h2>
        <ul style="--cols:${state.shapes.length > 24 ? 7 : state.shapes.length > 12 ? 6 : 4}">${state.shapes.map((s) => (s.count ? `<li>${shape(s.shape)}<small>${sec(s.latest)}</small></li>` : '<li class="unknown">？</li>')).join('')}</ul>
        <p>秒数は、いちばん最近届いたときにかかった時間</p></div>
      ${plan()}</section>`;
  }

  /** だれとだれの間で届いたか（線が太いほど多い）と、1人ずつの数。どちらも席の順で、順位は付けない。 */
  function web({ links, crew }) {
    const nos = [...new Set(links.flatMap((l) => l.pair))].sort((a, b) => a - b), most = Math.max(1, ...links.map((l) => l.count));
    const at = (no) => { const a = (nos.indexOf(no) / nos.length) * 2 * Math.PI - Math.PI / 2; return [150 + 98 * Math.cos(a), 132 + 112 * Math.sin(a)]; };
    const lines = links.map(({ pair, count }) => { const [[x1, y1], [x2, y2]] = pair.map(at); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${2 + (count / most) * 10}"/>`; });
    const names = nos.map((no) => { const [cx, y] = at(no), w = 14 + [...(state.players.find((p) => p.no === no)?.name ?? '')].length * 17, x = Math.min(300 - w / 2, Math.max(w / 2, cx)); return `<rect x="${x - w / 2}" y="${y - 17}" width="${w}" height="34" rx="4"/><text x="${x}" y="${y + 6}">${name(no)}</text>`; });
    return `<div class="web"><h2>送った数と、もらった数</h2><svg viewBox="0 0 300 264" role="img" aria-label="だれとだれの間で荷物が届いたか">${lines.join('')}${names.join('')}</svg>
      <table><thead><tr><th></th><th scope="col">送った</th><th scope="col">もらった</th></tr></thead><tbody>${crew.map((c) => `<tr><th scope="row">${name(c.no)}</th><td>${c.gave}</td><td>${c.got}</td></tr>`).join('')}</tbody></table>
      <p>${blind().length ? `夜の配達${blind().length}回の合計。` : ''}線が太いほど、たくさん届いた</p></div>`;
  }

  function ending() {
    const { times, jump, shrunk, open, back, grown, mixed, total } = state.report;
    if (!blind().length) {
      return `<section class="ending only"><header><h1><b>${open}個</b> 送った</h1><p>${open >= state.best ? 'この部屋の最高記録' : `この部屋の最高は ${state.best}個`}${state.rounds[0].missed ? `　まちがい ${state.rounds[0].missed}回` : ''}</p></header>
        ${web(state.report)}<footer>${act('RESET', '最初に戻る', 'sub')}${act('START', 'もう一度')}</footer></section>`;
    }
    const first = blind()[0].score, last = blind().at(-1).score;
    return `<section class="ending"><header><h1>${times ? `<b>${Number(times.toFixed(1))}倍</b>に伸びた` : mixed ? `夜に <b>${total}個</b> 届いた` : `最高記録 <b>${best()}個</b>`}</h1>${jump ? `<p class="ask">${mixed ? `${jump.to}回目は、同じ進め方の${jump.from}回目より` : `${jump.to}回目で`} <b>＋${jump.gain}個</b>。<br>${mixed ? '何が変わった' : 'その前の会議で、何を変えた'}？</p>` : ''}
        <p>${mixed ? (grown ? `${way(grown)}の回　${grown.from.nth}回目 ${grown.from.score}個 → ${grown.to.nth}回目 ${grown.to.score}個` : '進め方を変えながら、5回運んだ') : `1回目 ${first}個、${ROUNDS}回目 ${last}個`}${mixed || back === null ? '' : `。最高の回は、昼のペースの${Math.round(back * 100)}%`}</p></header>
      <aside>${bars()}</aside>
      <div class="shrunk"><h2>${shrunk.length ? 'この形、最後は何と呼んでいた？' : '次は、形に呼び名を付けてみる？'}</h2>
        ${shrunk.length ? `<ul>${shrunk.map((h) => `<li>${shape(h.shape)}<p>${sec(h.first)}<i>→</i><b>${sec(h.latest)}</b></p></li>`).join('')}</ul><p>届くまでの秒数</p>` : ''}</div>
      ${web(state.report)}
      <footer>${act('RESET', '最初に戻る', 'sub')}${act('START', '新しい形でもう一度')}</footer></section>`;
  }

  root.addEventListener('click', ({ target }) => {
    const no = target.closest('[data-no]')?.dataset.no;
    if (no) return net.send('PICK', { no: Number(no) });
    const { takers, numbers } = target.closest('[data-takers], [data-numbers]')?.dataset ?? {};
    if (takers) return net.send('TAKERS', { mode: takers });
    if (numbers) return net.send('NUMBERS', { on: numbers === 'true' });
    const course = target.closest('[data-course]')?.dataset.course;
    if (course) return net.send('COURSE', { course });
    const action = target.closest('[data-act]')?.dataset.act;
    if (action) net.send(action, action === 'LINES' ? { on: !state.lines } : undefined);
  });
}
