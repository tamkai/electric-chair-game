/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、のぞき見版の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render } from '../static/framework/kit/ui.js';
import { MAX_PLAYERS, MIN_PLAYERS } from './game.js';
import { sounds } from './sound.js';

const STAMP = 1700, VERDICT = 3600; // 賛否の公開まで / 結果の発表まで（ミリ秒）

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<header></header><div class="say" aria-live="polite"></div><div class="board"></div><div class="sea"></div><footer></footer>';
  const [header, say, board, sea, footer] = root.children;
  const qr = url && `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div>`;
  let state = null, last = {}, step = 0, waits = [];

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.round}:${state.talk}`;
      const placed = state.items.map((item) => item.to).join();
      if (key !== last.key) { root.dataset.phase = state.phase; enter(); }
      else if (placed !== last.placed) sounds.place();
      last = { key, placed };
      draw();
    },
  });

  /** 場面の始まり。発表は step が進むたびに描き足す。 */
  function enter() {
    waits.forEach(clearTimeout);
    step = 0;
    const later = (ms, run) => setTimeout(() => { step++; run(); draw(); }, ms);
    waits = [];
    if (state.phase === 'TALK') sounds.open();
    if (state.phase === 'VOTE') sounds.call();
    if (state.phase === 'REVEAL') {
      sounds.drum();
      waits = [later(STAMP, sounds.stamp), later(VERDICT, state.passed ? sounds.passed : sounds.sink)];
    }
    if (state.phase === 'RESULT') waits = [later(seats().length * 500 + 900, state.passed ? sounds.passed : () => {})];
  }

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const seats = () => state.players.filter((p) => p.seated);
  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const head = (title, note = '') => `<h1>${title}</h1>${note && `<p>${note}</p>`}`;

  function draw() {
    const [text, main, foot] = { LOBBY: lobby, TALK: talking, VOTE: voting, REVEAL: reveal, RESULT: result }[state.phase]();
    render(header, state.phase === 'LOBBY' ? '' : `<b>${state.round}回戦</b><span>${state.talk}回目の案</span>${act('RESET', '最初に戻る', 'link')}`);
    render(say, text);
    render(board, main);
    render(sea, ['LOBBY', 'RESULT'].includes(state.phase) ? '' : water());
    render(footer, foot);
  }

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length;
    return [`<h1 class="logo">山分け会議</h1>`, `
      <ol class="rules">
        <li><b>お宝の値打ちは、人によって違う。</b>自分の値打ちは、自分のスマホにしか出ない</li>
        <li><b>議長が、みんなの分け方を決める。</b>賛成が過半数なら成立。否決されると、お宝が1つ沈む</li>
        <li class="bind"><b>自分のほしい物は、自分から言えない。</b>聞かれたら答えていい。ウソでもいい</li>
        <li><b>ほかの人の分は、いくらでも口を出せる。</b>「その壺、カイに合うと思う」</li>
      </ol>
      ${qr ? `<section class="join"><h2>スマホで読み取って参加</h2>${qr}<p>${esc(url.replace(/^https?:\/\//, ''))}</p></section>` : ''}`,
    `<ul class="names">${here.map((p) => `<li>${esc(p.name)}</li>`).join('') || `<li class="none">${MIN_PLAYERS}〜${MAX_PLAYERS}人で遊べます</li>`}</ul>${act('START', missing > 0 ? `あと${missing}人` : `${here.length}人で始める`, 'main', missing > 0 ? 'disabled' : '')}`];
  }

  const thing = (item, extra = '') => `<li class="thing ${item.next ? 'next' : ''} ${extra}"><i>${item.icon}</i><span>${item.name}</span>${item.by ? `<small>${name(item.by)}のすすめ</small>` : ''}${item.next && !extra ? '<em>次に沈む</em>' : ''}</li>`;

  /** 1人ずつの取り分。 */
  const pads = (mark = () => '', kind = () => '') => `<ul class="pads" style="--n:${seats().length}">${seats().map((p) => `
    <li class="pad ${p.no === state.chair ? 'chair' : ''} ${p.online ? '' : 'away'} ${kind(p)}"><h2>${esc(p.name)}${p.no === state.chair ? '<small>議長</small>' : ''}</h2>
    <ul>${state.items.filter((item) => item.to === p.no && !item.sunk).map((item) => thing(item, state.phase === 'REVEAL' && step >= 2 && !state.passed && item.next ? 'sinking' : '')).join('')}</ul>${mark(p)}</li>`).join('')}</ul>`;

  function water() {
    const left = state.items.filter((item) => !item.sunk && !item.to), sunk = state.items.filter((item) => item.sunk);
    return `<div class="boat"><h2>まだ決まっていないお宝</h2><ul>${left.map((item) => thing(item)).join('') || '<li class="none">ぜんぶ行き先が決まりました</li>'}</ul></div>
      ${sunk.length ? `<div class="deep"><h2>沈んだ</h2><ul>${sunk.map((item) => `<li title="${item.name}"><i>${item.icon}</i></li>`).join('')}</ul></div>` : ''}`;
  }

  function talking() {
    const away = !state.players.find((p) => p.no === state.chair)?.online;
    return [head(`議長は<mark>${name(state.chair)}</mark>`, '自分のほしい物は、自分から言えない。議長の分は、ほかの人がすすめる'),
      pads(), `<p>${away ? '議長の接続が切れています。' : '全部の行き先が決まったら、議長のスマホから採決します'}</p>${away ? act('PASS_CHAIR', '次の人を議長にする') : ''}`];
  }

  function voting() {
    const done = seats().filter((p) => p.done).length, all = seats().length;
    return [head('この分け方に、賛成？反対？', '否決なら「次に沈む」お宝が海に沈み、次の人が議長になる'), pads((p) => (p.done ? '<p class="done">投票した</p>' : '')),
      `<p class="count"><b>${done}</b>/${all}人が投票</p>${seats().some((p) => !p.done && !p.online) && done ? act('CLOSE', '切れている人を待たずに締め切る', 'sub') : ''}`];
  }

  function reveal() {
    const yes = seats().filter((p) => p.vote).length, no = seats().filter((p) => p.vote === false).length, lost = state.items.find((item) => item.next);
    const stamp = (p) => (step < 1 ? '<p class="done">？</p>' : p.vote === null ? '' : `<p class="stamp ${p.vote ? 'yes' : 'no'} ${step === 1 ? 'fresh' : ''}">${p.vote ? '賛成' : '反対'}</p>`);
    const title = step < 1 ? head('せーの…') : step < 2 ? head(`賛成${yes}、反対${no}`)
      : state.passed ? head('<mark>成立！</mark>', `賛成${yes}、反対${no}。それぞれの本当の値打ちは…`)
        : head(`否決！　${lost.icon}${lost.name}が沈む`, `賛成${yes}、反対${no}。過半数に届きませんでした`);
    const final = !state.passed && state.items.filter((item) => !item.sunk).length === 1;
    return [title, pads(stamp), step < 2 ? '' : act('NEXT', state.passed || final ? '本当の値打ちを見る' : '次の人が議長になる')];
  }

  /** 全員の本当の値打ち。いちばんの食いちがいを見出しにする。 */
  function result() {
    const people = seats(), best = Math.max(...people.map((p) => p.gain));
    const gaps = state.items.flatMap((item, i) => {
      const owner = state.passed && !item.sunk && people.find((p) => p.no === item.to);
      return owner ? people.filter((p) => p !== owner).map((p) => ({ item, owner, other: p, had: owner.worth[i], want: p.worth[i] })) : [];
    });
    const gap = gaps.sort((a, b) => (b.want - b.had) - (a.want - a.had))[0];
    const title = step < 1 ? head('全員の、本当の値打ち') : !state.passed ? head('全部、海に沈みました…', '全員0です。本当の値打ちは、こうでした')
      : gap.want > gap.had ? head(`${gap.item.icon}${gap.item.name}、${esc(gap.owner.name)}には<mark>${gap.had}</mark>。${esc(gap.other.name)}には<mark>${gap.want}</mark>！`, '色がついているのが、もらった物です') : head('見事な山分け！', '全部のお宝が、いちばんほしい人に届きました');
    return [title, `<table style="--m:${state.items.length}"><thead><tr><th></th>${state.items.map((item) => `<th class="${item.sunk ? 'sunk' : ''}"><i>${item.icon}</i>${item.sunk ? '沈んだ' : item.name}</th>`).join('')}<th>もらった分</th>${state.round > 1 ? '<th>これまで</th>' : ''}</tr></thead>
      <tbody>${people.map((p, row) => `<tr style="--i:${row}"><th>${esc(p.name)}</th>${p.worth.map((n, i) => `<td class="${state.items[i].sunk ? 'sunk' : state.passed && state.items[i].to === p.no ? 'got' : ''}">${n}</td>`).join('')}<td class="gain ${best && p.gain === best ? 'best' : ''}">${p.gain}</td>${state.round > 1 ? `<td class="gain">${p.score}</td>` : ''}</tr>`).join('')}</tbody></table>`,
    step < 1 ? '' : act('START', '同じメンバーで、もう1回', 'main', state.players.filter((p) => p.online).length < MIN_PLAYERS ? 'disabled' : '')];
  }

  root.addEventListener('click', ({ target }) => {
    const action = target.closest('[data-act]')?.dataset.act;
    if (action) net.send(action);
  });
}
