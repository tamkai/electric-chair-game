/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、ひとり用の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { Countdown, esc, render } from '../static/framework/kit/ui.js';
import { MAX_CPU, MAX_PLAYERS, MIN_PLAYERS, MINUTES, POINTS, ROUNDS } from './game.js';
import { colorOf, sock, tag } from './sock.js';
import { sounds } from './sound.js';
import { REVEAL } from './timing.js';

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<header></header><div class="view" aria-live="polite"></div><ul class="rope"></ul><footer></footer><div class="timer" hidden></div>';
  const [header, view, rope, footer, timer] = root.children;
  const qr = url && `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div>`;
  const countdown = new Countdown(timer, () => net.send('TIMEOUT'));
  let state = null, last = {}, step = 0, waits = [];

  const net = connect({
    onState(next) {
      state = next;
      const key = `${state.phase}:${state.deal}`;
      const count = state.players.reduce((n, p) => n + p.lines.length + p.done, 0);
      const said = state.players.map((p) => p.lines.at(-1)).join();
      if (key !== last.key) { root.dataset.phase = state.phase; enter(last.key?.split(':')[0]); }
      else if (count > last.count || said !== last.said) (state.phase === 'VOTE' ? sounds.peg : sounds.say)();
      last = { key, count, said };
      countdown.set(state.timer);
      draw();
    },
  });

  // CPUの発言は、親機が間をあけて頼む。話しきったCPUは答えない
  setInterval(() => { if (state?.phase === 'TALK' && state.players.some((p) => p.cpu)) net.send('CPU_TALK'); }, 4500);

  /** 場面の始まり。発表は step が進むたびに描き足す。 */
  function enter(from) {
    waits.forEach(clearTimeout);
    waits = [];
    step = 0;
    const later = (ms, run) => waits.push(setTimeout(() => { step++; run(); draw(); }, ms));
    const { phase } = state;
    if (phase === 'DEAL') sounds.deal();
    if (phase === 'TALK') sounds.talk();
    if (phase === 'VOTE') sounds.vote();
    if (phase === 'GAME_OVER') sounds.win();
    if (phase === 'RESULT' && from === 'GUESS') {
      sounds.drum();
      step = 2;
      later(REVEAL.guess, state.result.outcome === 'reversed' ? sounds.escaped : sounds.found);
    } else if (phase === 'GUESS' || phase === 'RESULT') {
      sounds.drum();
      later(REVEAL.accused, sounds.hit);
      later(REVEAL.truth, phase === 'GUESS' ? sounds.found : sounds.escaped);
      if (phase === 'RESULT') later(REVEAL.truth + 1200, () => {});
      const odd = who(state.odd);
      if (phase === 'GUESS' && odd?.cpu) waits.push(setTimeout(() => net.send('CPU_GUESS'), REVEAL.truth + 3500));
    }
  }

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const who = (no) => state.players.find((p) => p.no === no);
  const name = (no) => esc(who(no)?.name ?? '');
  const say = (title, hint = '') => `<div class="say"><h1>${title}</h1>${hint && `<p>${hint}</p>`}</div>`;

  function draw() {
    const { phase } = state;
    render(header, phase === 'LOBBY' ? '' : `<b>${state.round}回戦<small>／${state.options.rounds}</small></b>${act('RESET', '最初に戻る', 'link')}`);
    const [body, foot] = { LOBBY: lobby, DEAL: dealing, TALK: talking, VOTE: voting, GUESS: guessing, RESULT: result, GAME_OVER: gameOver }[phase]();
    render(view, body);
    render(footer, foot);
    drawRope();
  }

  /** 靴下は1人ずつ足したり変えたりする。まとめて描き直すと、全員の動きが最初からになるため。 */
  function drawRope() {
    const { phase, votes, result: res, words } = state;
    const shown = state.players.filter((p) => p.online || p.seated || p.score);
    rope.style.setProperty('--n', shown.length);
    for (const li of [...rope.children]) if (!shown.some((p) => String(p.no) === li.dataset.no)) li.remove();
    for (const p of shown) {
      let li = rope.querySelector(`[data-no="${p.no}"]`);
      if (!li) {
        li = document.createElement('li');
        li.dataset.no = p.no;
        li.innerHTML = '<div class="hang"></div><p class="name"></p><div class="under"></div>';
        rope.append(li);
      }
      const told = step >= 2, scored = phase === 'RESULT' && step >= 3;
      const isOdd = (told && p.no === state.odd), accused = step >= 1 && state.accused?.includes(p.no);
      const won = scored ? res.gains[p.no] : phase === 'GAME_OVER' && state.winners.includes(p.no);
      const lost = scored && p.seated && !won;
      const face = won ? 'happy' : isOdd || (accused && !told) ? 'gasp' : lost ? 'sad' : p.done ? 'happy' : 'idle';
      li.className = [p.done && 'done', isOdd && 'odd', accused && !told && 'accused', won && 'won', !p.online && 'away', phase !== 'LOBBY' && phase !== 'GAME_OVER' && !p.seated && 'waiting'].filter(Boolean).join(' ');
      const [hang, label, under] = li.children;
      render(hang, sock(p.no, face));
      const score = p.score - (phase === 'RESULT' && !scored ? res.gains[p.no] ?? 0 : 0);
      render(label, `<span>${esc(p.name)}</span>${phase === 'LOBBY' ? '' : `<b>${score}<small>点</small></b>`}`);
      render(under, beneath(p, scored, words, votes));
    }
  }

  /** 靴下の下。話しているあいだは発言、発表では入った票とお題。 */
  function beneath(p, scored, words, votes) {
    if (state.phase === 'GAME_OVER' || state.phase === 'LOBBY') return '';
    if (!p.seated) return '<small class="wait">次の回から</small>';
    if (votes) {
      const from = votes.filter(([, to]) => to === p.no);
      const pins = from.map(([by], i) => `<li style="--c:${colorOf(by)};--i:${i}">${name(by)}</li>`).join('');
      const gain = scored && state.result.gains[p.no];
      if (scored && state.players.length > 6) return `${gain ? `<b class="gain">+${gain}</b>` : ''}<small>${from.length}票</small>`; // 人数が多いと、お題の札の場所がなくなる
      return `${gain ? `<b class="gain">+${gain}</b>` : ''}<ul class="pins" aria-label="${from.length}票">${pins}</ul>`;
    }
    return p.lines.map((t, i) => `<q class="${i === p.lines.length - 1 ? 'new' : ''}">${esc(t)}</q>`).reverse().join('');
  }

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length;
    const cpus = here.filter((p) => p.cpu).length, { rounds, minutes } = state.options;
    return [`
      <section class="title"><h1 class="logo">ひとり<i>ち</i>がい</h1>
        <ol class="rules"><li>全員に同じ言葉を配る。でも<b>1人だけ、少し違う</b></li><li>自分がその1人かどうかは、<b>自分にも分からない</b></li><li>話し合って、違う1人に投票</li><li>見つかっても、みんなの言葉を当てたら<b>逆転</b></li></ol>
      </section>
      ${qr ? `<section class="join"><h2>スマホで読み取って参加</h2>${qr}<p class="url">${esc(url.replace(/^https?:\/\//, ''))}</p></section>` : ''}`,
    `<div class="options"><button type="button" class="toggle" data-act="ROUNDS"><b>${rounds}回戦</b><small>押すと変わる</small></button>
      <button type="button" class="toggle" data-act="MINUTES"><b>話し合い${minutes}分</b><small>押すと変わる</small></button>
      <div class="cpu"><span>CPU ${cpus}人</span>${act('REMOVE_CPU', '−', 'round', `aria-label="CPUを減らす" ${cpus ? '' : 'disabled'}`)}${act('ADD_CPU', '＋', 'round', `aria-label="CPUを増やす" ${cpus < MAX_CPU && here.length < MAX_PLAYERS ? '' : 'disabled'}`)}</div></div>
      ${act('START', missing > 0 ? `あと${missing}人` : `${here.length}人で始める`, 'main', missing > 0 ? 'disabled' : '')}`];
  }

  function dealing() {
    const seats = state.players.filter((p) => p.seated), done = seats.filter((p) => p.done).length;
    return [say('スマホで、自分の言葉を見て', 'まわりの人には見せないで。声にも出さないで'),
      `<p class="count"><b>${done}</b>/${seats.length}人が確認</p>${act('TALK', '話し合いを始める', done === seats.length ? 'main' : 'sub')}`];
  }

  const talking = () => [say(`<small>話のきっかけ</small>${esc(state.talk.prompt)}`, `<b>${name(state.talk.first)}</b>から順番に、自分の言葉について少しだけ話そう`),
    `${act('REDEAL', 'お題を配り直す', 'sub')}${act('EXTEND', '1分のばす', 'sub')}${act('PROMPT', '別のきっかけ', 'sub')}${act('VOTE', '投票へ')}`];

  function voting() {
    const seats = state.players.filter((p) => p.seated), done = seats.filter((p) => p.done).length;
    return [say('言葉が違うのは、だれ？', 'スマホで1人を選んで投票。自分かも？と思っても、顔に出さないで'),
      `<p class="count"><b>${done}</b>/${seats.length}人が投票</p>${act('CLOSE', '締め切る', 'sub', seats.some((p) => p.done && !p.cpu) ? '' : 'disabled')}`];
  }

  /** 投票の発表。見つかったとき（GUESS）と、逃げ切ったとき（RESULT）で共通。 */
  function verdict() {
    const { accused, odd } = state;
    if (step < 1) return say('いちばん疑われたのは…');
    const names = accused.map(name).join('と');
    if (step < 2) return accused.length === 1 ? say(names, 'ひとりちがいは、この人？') : say(accused.length ? '票が割れた！' : '票が入らなかった！', '1人にしぼれなかったので…');
    return accused.length === 1 && accused[0] === odd ? say(`<em>${names}</em>が、ひとりちがい！`) : say(`ひとりちがいは、<em>${name(odd)}</em>！`, '見つからずに逃げ切りました');
  }

  function guessing() {
    if (step < 2) return [verdict(), ''];
    return [say(`<em>${name(state.odd)}</em>が、ひとりちがい！`, 'みんなの言葉を当てたら逆転。ほかの人は、まだ言わないで'), who(state.odd)?.cpu ? '' : act('GIVE_UP', '答えずに進む', 'sub')];
  }

  function result() {
    const { outcome, guess } = state.result;
    if (outcome === 'escaped' && step < 3) return [verdict(), ''];
    if (step < 3) return [say(guess ? `「${esc(guess)}」` : '答えは…', guess ? `${name(state.odd)}の答えは、当たっている？` : ''), ''];
    const title = { escaped: `<em>${name(state.odd)}</em>の逃げ切り！`, reversed: `<em>${name(state.odd)}</em>の大逆転！`, caught: 'みんなの勝ち！' }[outcome];
    const note = outcome === 'escaped' ? '' : guess ? `答えは「${esc(guess)}」` : '答えられませんでした';
    const over = state.round >= state.options.rounds;
    return [`${say(title, note)}<div class="tags">${tag(esc(state.words.major), 'みんなの言葉')}${tag(esc(state.words.odd), `${name(state.odd)}の言葉`, 'odd')}</div>`,
      `${outcome === 'escaped' ? '' : act('JUDGE', outcome === 'reversed' ? 'やっぱり、はずれにする' : '当たりにする', 'sub')}${act('NEXT', over ? '優勝者は…' : '次の回へ')}`];
  }

  function gameOver() {
    const { winners } = state;
    return [say(`<em>${winners.map(name).join('と')}</em>の優勝！`, `見つけたら${POINTS.caught}点、逆転で${POINTS.reversed}点、逃げ切りで${POINTS.escaped}点でした`), act('START', 'もう一度')];
  }

  const turn = (list, value) => list[(list.indexOf(value) + 1) % list.length];
  root.addEventListener('click', ({ target }) => {
    const action = target.closest('[data-act]')?.dataset.act;
    if (!action) return;
    if (action === 'ROUNDS') net.send('OPTIONS', { rounds: turn(ROUNDS, state.options.rounds) });
    else if (action === 'MINUTES') net.send('OPTIONS', { minutes: turn(MINUTES, state.options.minutes) });
    else if (action === 'JUDGE') net.send('JUDGE', { ok: state.result.outcome !== 'reversed' });
    else net.send(action);
  });
}
