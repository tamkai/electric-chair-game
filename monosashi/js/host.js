/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、ひとり用の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render, renderForm } from '../static/framework/kit/ui.js';
import { MAX_CPU, MAX_PLAYERS, MAX_QUESTION, MIN_PLAYERS, ROUNDS, dramaOf, heartsFor } from './game.js';
import { colorOf, heart, pencil } from './pencils.js';
import { sounds } from './sound.js';

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<header></header><div class="view" aria-live="polite"></div><section class="ruler" aria-label="ものさし"><div class="tags"><svg aria-hidden="true"></svg><ul></ul></div><div class="scale"></div></section><footer></footer><div class="drama" aria-live="assertive" hidden></div>';
  const [header, view, ruler, footer, drama] = root.children;
  const [tags, scale] = ruler.children, [pins, tagList] = tags.children;
  scale.innerHTML = Array.from({ length: 11 }, (_, i) => `<i style="left:${at(i * 10 || 1)}%">${i * 10 || 1}</i>`).join('') + '<span class="low"></span><span class="high"></span>';
  const qr = url && `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div>`;
  let state = null, writing = false, chosen = null, last = {}, holding = false, cpuTimer = null;

  const net = connect({
    onState(next) {
      const first = !state;
      state = next;
      clearTimeout(cpuTimer);
      // 通信が切れていて届かなくても止まらないよう、進むまで送り直す
      const tick = () => { net.send('TICK'); cpuTimer = setTimeout(tick, 3000); };
      if (state.cpuIn !== null) cpuTimer = setTimeout(tick, state.cpuIn * 1000 + 50);
      const played = state.last && state.last.seq !== last.seq;
      last.seq = state.last?.seq;
      if (played && !first) showDrama(state.last);
      else if (!holding) refresh();
    },
  });

  /** 出したカードの数字を、ひと呼吸おいて見せる。その間、うしろの画面は前のまま。 */
  function showDrama(card) {
    holding = true;
    chosen = null;
    const lost = card.ok ? '' : `<div class="passed"><p>もっと小さい人がいた！</p><ul>${card.passed.map((c) => `<li>${pencil(c.no, 'sad')}<b>${c.number}</b><span>${name(c.no)}</span></li>`).join('')}</ul></div>`;
    drama.innerHTML = `<div class="card">${pencil(card.no, card.ok ? 'done' : 'sad')}<p>${name(card.no)}が出した</p><h2>${card.word ? esc(card.word) : '（口で伝えた言葉）'}</h2><strong>${card.number}</strong></div><p class="verdict">${card.ok ? 'セーフ！' : 'はやい！'}</p>${lost}`;
    drama.className = `drama ${card.ok ? 'safe' : 'miss'}`;
    drama.hidden = false;
    sounds.put();
    setTimeout(card.ok ? sounds.safe : sounds.miss, 1300);
    setTimeout(() => { holding = false; drama.hidden = true; refresh(); }, dramaOf(card));
  }

  function refresh() {
    const key = `${state.phase}:${state.round}:${state.question?.text}`;
    const ready = state.players.filter((p) => p.card?.ready && !p.cpu).length;
    if (key !== last.key) { writing = false; chosen = null; root.dataset.phase = state.phase; if (last.key || state.phase !== 'LOBBY') enter(); }
    else if (state.phase === 'WORD' && ready > last.ready) sounds.pop();
    Object.assign(last, { key, ready });
    draw();
  }

  function enter() {
    if (state.phase === 'WORD') sounds.ask();
    if (state.phase === 'PLAY') sounds.open();
    if (state.phase === 'RESULT') (state.hearts <= 0 ? sounds.lose : state.history.at(-1).missed ? sounds.open : sounds.perfect)();
    if (state.phase === 'GAME_OVER' && state.hearts > 0) sounds.win();
  }

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const hearts = () => `<span class="hearts" role="img" aria-label="ハート 残り${state.hearts}">${Array.from({ length: state.maxHearts }, (_, i) => heart(i < state.hearts)).join('')}</span>`;
  const ask = () => `<h1 class="question">${esc(state.question.text)}</h1>`;

  function draw() {
    render(header, state.phase === 'LOBBY' ? '' : `<b>${state.options.rounds > 1 ? `${state.round}回戦<small>／${state.options.rounds}</small>` : '1回勝負'}</b>${hearts()}${act('RESET', '最初に戻る', 'link')}`);
    const [body, foot] = { LOBBY: lobby, WORD: wording, PLAY: playing, RESULT: result, GAME_OVER: gameOver }[state.phase]();
    render(view, body);
    renderForm(footer, writing ? ownForm() : foot);
    ruler.hidden = state.phase === 'LOBBY' || state.phase === 'GAME_OVER';
    scale.querySelector('.low').textContent = state.question?.low ?? '';
    scale.querySelector('.high').textContent = state.question?.high ?? '';
    const placed = state.players.filter((p) => p.card && p.card.state !== 'hand').sort((a, b) => a.card.number - b.card.number);
    root.classList.toggle('placed', placed.length > 0);
    if (render(tagList, placed.map((p) => `<li class="${p.card.state}" data-no="${p.no}" data-at="${p.card.number}" style="--c:${colorOf(p.no)}"><b>${p.card.number}</b><span>${p.card.word ? esc(p.card.word) : '…'}</span><small>${esc(p.name)}</small></li>`).join(''))) layout();
  }

  /** 札を数字の近くに立て、数字の位置まで線を引く。混み合ったら左右にずらし、それでも遠くなるなら段を増やす。 */
  function layout() {
    const width = tags.clientWidth, list = [...tags.querySelectorAll('li')];
    if (!width) return;
    const height = Math.max(0, ...list.map((li) => li.offsetHeight)) + 8;
    const cards = list.map((li) => ({ li, x: at(Number(li.dataset.at)) / 100 * width, w: li.offsetWidth }));
    let rows = 1;
    if (spread(cards, 1, width) > width * 0.07) rows = 2; // 段を増やすと上の手札が隠れるので、入りきるなら2段まで
    while (spread(cards, rows, width) === Infinity) rows++;
    const total = rows * height + 16;
    for (const c of cards) { c.li.style.left = `${c.left}px`; c.li.style.bottom = `${c.row * height + 16}px`; }
    pins.setAttribute('viewBox', `0 0 ${width} ${total}`);
    pins.innerHTML = cards.map((c) => `<path class="${c.li.className}" d="M${c.left + c.w / 2} ${total - c.row * height - 20}L${c.x} ${total}"/>`).join('');
    tags.style.height = `${total}px`;
  }
  new ResizeObserver(layout).observe(tags);
  document.fonts?.ready.then(layout);

  const crowd = (moodOf, note = () => '') => `<ul class="people">${state.players.filter((p) => p.online || p.card).map((p) => `<li class="${note(p) ? 'done' : ''}">${pencil(p.no, moodOf(p))}<span>${esc(p.name)}</span></li>`).join('')}</ul>`;

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length;
    const cpus = here.filter((p) => p.cpu).length;
    const { rounds, easy } = state.options;
    return [`
      <section class="title"><h1 class="logo">ものさし</h1>
        <ol class="rules"><li>ひとりずつ、<b>1〜100の秘密の数字</b>が届く</li><li>数字は言わず、お題に沿った<b>言葉</b>で伝える</li><li>話し合って、全員で<b>小さい順</b>に出せたら成功</li></ol>
      </section>
      <section class="join">${qr ? `<h2>スマホで読み取って参加</h2>${qr}<p class="url">${esc(url.replace(/^https?:\/\//, ''))}</p>` : ''}</section>
      ${here.length ? crowd(() => 'idle') : '<p class="people">参加した人がここに並びます</p>'}`,
    `<div class="options"><button type="button" class="toggle" data-option="rounds" aria-pressed="true"><b>${rounds > 1 ? `${rounds}回戦` : '1回勝負'}</b><small>押すと切り替え</small></button>
      <button type="button" class="toggle" data-option="easy" aria-pressed="${easy}"><b>やさしい</b><small>ハートを2つ増やす</small></button>
      <div class="cpu"><span>CPU ${cpus}人</span>${act('REMOVE_CPU', '−', 'round', `aria-label="CPUを減らす" ${cpus ? '' : 'disabled'}`)}${act('ADD_CPU', '＋', 'round', `aria-label="CPUを増やす" ${cpus < MAX_CPU && here.length < MAX_PLAYERS ? '' : 'disabled'}`)}</div>
      ${missing > 0 ? '' : `<p class="start-hearts">ハート ${heartsFor(here.length, easy)}つ</p>`}</div>
      ${act('START', missing > 0 ? `あと${missing}人` : `${here.length}人で始める`, 'main', missing > 0 ? 'disabled' : '')}`];
  }

  function wording() {
    const cards = state.players.filter((p) => p.card), done = cards.filter((p) => p.card.ready).length;
    return [`${ask()}<p class="hint">自分の数字がどのくらいか、お題に沿った言葉をスマホに書く。数字を言うのは禁止</p>${crowd((p) => (p.card?.ready ? 'done' : 'idle'), (p) => p.card?.ready)}`,
      `${act('SKIP', '別のお題にする', 'sub')}${act('WRITE', 'お題を自分で書く', 'sub')}<p class="count"><b>${done}</b>/${cards.length}人</p>${act('OPEN', done < cards.length ? '残りは口で言う' : '始める', 'main', done ? '' : 'disabled')}`];
  }

  function playing() {
    const hand = state.players.filter((p) => p.card?.state === 'hand');
    if (chosen && !hand.some((p) => p.no === chosen)) chosen = null;
    return [`${ask()}<p class="hint">話し合って、いちばん小さいと思った人がスマホで出す${hand.some((p) => p.cpu) ? '。CPUは、しばらく待つと自分から出す' : ''}</p><ul class="hand">${hand.map((p) => `<li><button type="button" class="${chosen === p.no ? 'on' : ''} ${p.online ? '' : 'away'}" data-card="${p.no}" aria-pressed="${chosen === p.no}" style="--c:${colorOf(p.no)}"><span>${p.card.word ? esc(p.card.word) : '（口で言う）'}</span><small>${esc(p.name)}${p.online ? '' : '・切断中'}</small></button></li>`).join('')}</ul>`,
      chosen ? `<p>${name(chosen)}のスマホが使えないときは、ここから出せます</p>${act('CANCEL', 'やめる', 'sub')}${act('PLAY_FOR', `${name(chosen)}のカードを出す`)}` : `<p class="count">のこり <b>${hand.length}</b>枚</p>`];
  }

  function result() {
    const { missed, healed } = state.history.at(-1);
    const over = state.hearts <= 0, final = over || state.round >= state.options.rounds;
    const headline = over ? 'ハートがなくなった…' : missed ? `${missed}回まちがえた` : 'ぴったり小さい順！';
    const note = over ? '残りの数字は、ものさしのとおり' : missed ? '赤い札が、早く出したカード。点線の札が、飛ばされたカード' : healed ? 'ごほうびに、ハートが1つ戻った' : 'まちがいなし';
    return [`<p class="question tiny">${esc(state.question.text)}</p><h1 class="headline">${headline}</h1><p class="hint">${note}</p>`,
      final ? act('NEXT', '結果を見る') : act('WRITE', '次のお題を自分で書く', 'sub') + act('NEXT', '次のお題へ')];
  }

  function gameOver() {
    const won = state.hearts > 0, total = state.history.reduce((sum, h) => sum + h.missed, 0);
    return [`<div class="ending"><h1 class="headline">${!won ? 'ざんねん、ここまで' : total ? '全員でクリア！' : 'ノーミスでクリア！'}</h1>
      ${crowd(() => (won ? 'done' : 'sad'))}
      <ol class="history">${state.history.map((h) => `<li><span>${esc(h.text)}</span><b>${h.missed ? `まちがい ${h.missed}` : 'ぴったり'}</b></li>`).join('')}</ol></div>`,
    act('START', 'もう一度')];
  }

  const ownForm = () => `<form><input name="question" maxlength="${MAX_QUESTION}" required aria-label="お題" placeholder="例：この会社で大変な仕事"><button class="btn btn-main">これを出す</button>${act('CANCEL', 'やめる', 'sub')}</form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = new FormData(event.target).get('question').trim();
    if (question && net.send(state.phase === 'WORD' ? 'SKIP' : 'NEXT', { question })) writing = false;
  });

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b || b.type === 'submit' || holding) return;
    const { act: action, option, card } = b.dataset;
    if (card) { chosen = chosen === Number(card) ? null : Number(card); draw(); return; }
    if (option === 'rounds') net.send('OPTIONS', { rounds: ROUNDS[(ROUNDS.indexOf(state.options.rounds) + 1) % ROUNDS.length] });
    else if (option) net.send('OPTIONS', { [option]: !state.options[option] });
    else if (action === 'WRITE' || action === 'CANCEL') { writing = action === 'WRITE'; chosen = null; draw(); footer.querySelector('input')?.focus(); }
    else net.send(action, action === 'PLAY_FOR' ? { no: chosen } : {});
  });
}

/** 数字 → ものさしの左からの位置（%）。 */
function at(number) { return 3 + (number - 1) / 99 * 94; }

/** 札を rows 段に順に振り分け、重ならない位置 left を決める。いちばん大きくずれた幅を返す（入りきらなければ Infinity）。 */
function spread(cards, rows, width) {
  let worst = 0;
  for (let row = 0; row < rows; row++) {
    const line = cards.filter((_, i) => i % rows === row);
    let edge = 0;
    for (const c of line) { c.row = row; c.left = Math.max(edge, c.x - c.w / 2); edge = c.left + c.w + 6; }
    edge = width;
    for (const c of line.reverse()) { c.left = Math.min(c.left, edge - c.w); edge = c.left - 6; if (c.left < 0 && line.length > 1) return Infinity; }
    for (const c of line) worst = Math.max(worst, Math.abs(c.left + c.w / 2 - c.x));
  }
  return worst;
}
