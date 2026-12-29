/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、ひとり用の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { Countdown, esc, render } from '../static/framework/kit/ui.js';
import { animal, colorOf } from './flock.js';
import { MAX_CPU, MAX_PLAYERS, MIN_PLAYERS, ROLE_NAME, TALK_MINUTES, deckFor } from './game.js';
import { sounds } from './sound.js';
import { REVEAL } from './timing.js';
import { cards, claimText } from './words.js';

const LAST = 3; // 発表の最後の段階

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<div class="sky" aria-hidden="true"><i class="orb"></i><i class="hill"></i></div><header></header><div class="view" aria-live="polite"></div><ul class="flock"></ul><footer></footer><div class="timer" hidden></div>';
  const [, header, view, flock, footer, timer] = root.children;
  const qr = url && `<div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div>`;
  const countdown = new Countdown(timer, () => net.send('TICK'));
  let state = null, last = {}, step = LAST, waits = [], cpuTimer = null;

  const net = connect({
    onState(next) {
      const first = !state;
      state = next;
      clearTimeout(cpuTimer);
      const tick = () => { net.send('TICK'); cpuTimer = setTimeout(tick, 3000); };
      if (state.cpuIn !== null) cpuTimer = setTimeout(tick, state.cpuIn * 1000 + 50);
      const key = `${state.phase}:${state.round}`, done = state.players.filter((p) => p.done && !p.cpu).length;
      const claims = JSON.stringify(state.players.map((p) => p.claim));
      if (key !== last.key) { root.dataset.phase = state.phase; enter(first); }
      else if (done > last.done || claims !== last.claims) sounds.pop();
      last = { key, done, claims };
      countdown.set(state.timer);
      draw();
    },
  });

  function enter(first) {
    waits.forEach(clearTimeout);
    waits = [];
    step = LAST;
    if (state.phase === 'NIGHT') sounds.night();
    if (state.phase === 'TALK') sounds.morning();
    if (state.phase === 'VOTE') sounds.vote();
    if (state.phase !== 'RESULT' || first) return; // 開き直したときは、最後の画面から
    step = 0;
    sounds.vote();
    const { expelled, outcome } = state.result;
    const go = [
      () => (expelled.length ? sounds.expel() : sounds.drum()),
      () => (!expelled.length ? sounds.drum() : outcome === 'caught' ? sounds.wolf() : sounds.sheep()),
      () => (['caught', 'peace'].includes(outcome) ? sounds.win() : sounds.lose()),
    ];
    waits = [REVEAL.expel, REVEAL.unmask, REVEAL.all].map((ms, i) => setTimeout(() => { step = i + 1; go[i](); draw(); }, ms));
  }

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const deck = (list) => `<ul class="deck" aria-label="使っているカード">${list.map(([role, n]) => `<li data-role="${role}">${ROLE_NAME[role]}<b>${n}</b></li>`).join('')}</ul>`;

  function draw() {
    render(header, state.phase === 'LOBBY' ? '' : `<b>${state.round}日目</b>${act('RESET', '最初に戻る', 'link')}`);
    const [body, foot] = { LOBBY: lobby, NIGHT: night, TALK: talk, VOTE: voting, RESULT: result }[state.phase]();
    render(view, body);
    render(footer, foot);
    root.dataset.step = state.phase === 'RESULT' ? step : '';
    root.dataset.outcome = state.phase === 'RESULT' && step === LAST ? state.result.outcome : '';
    drawFlock();
  }

  /** 1匹ずつ描き直す。だれかのふきだしが増えても、ほかの羊は動かない。 */
  function drawFlock() {
    const list = state.players.filter((p) => (state.phase === 'LOBBY' ? p.online : p.playing || p.online));
    root.style.setProperty('--n', Math.max(5, list.length));
    for (const li of [...flock.children]) if (!list.some((p) => String(p.no) === li.dataset.no)) li.remove();
    for (const p of list) {
      let li = flock.querySelector(`[data-no="${p.no}"]`);
      if (!li) { li = document.createElement('li'); li.dataset.no = p.no; li.style.setProperty('--c', colorOf(p.no)); flock.append(li); }
      const look = lookOf(p), wins = p.wins - (step < LAST && state.result?.winners.includes(p.no) ? 1 : 0); // 勝ち数で結果が先に分からないように
      li.className = look.className ?? '';
      render(li, `${look.top ?? ''}${animal(p.no, look.mood, look.role)}<span class="name">${esc(p.name)}${wins ? `<b aria-label="${wins}勝">★${wins}</b>` : ''}</span><small>${look.note ?? ''}</small>`);
    }
  }

  function lookOf(p) {
    const { phase, result: r } = state;
    if (phase === 'LOBBY') return { mood: 'happy' };
    if (!p.playing) return { mood: 'asleep', note: '次の夜から', className: 'waiting' };
    const away = p.online ? '' : '切断中';
    if (phase === 'NIGHT') return { mood: 'asleep', note: away || (p.done ? '行動ずみ' : ''), className: p.done ? 'done' : '' };
    const said = p.claim && claimText(p.claim, name);
    const bubble = said ? `<p class="bubble">${said[0]}です${said[1] ? `<span>${said[1]}</span>` : ''}</p>` : '';
    if (phase === 'TALK') return { mood: 'awake', top: bubble, note: away };
    if (phase === 'VOTE') return { mood: 'awake', top: bubble, note: p.done ? '投票ずみ' : away, className: p.done ? 'done' : '' };
    const votes = state.players.filter((v) => v.vote === p.no).length, out = r.expelled.includes(p.no);
    const target = p.vote === undefined ? '投票なし' : p.vote === null ? '→ いない' : `→ ${name(p.vote)}`;
    if (step < LAST) {
      const shown = step >= 2 && out;
      return { mood: out && step ? 'sad' : 'awake', role: shown ? p.role : 'sheep', top: `<p class="votes">${votes}票</p>`, note: shown ? ROLE_NAME[p.role] : target, className: step && out ? 'out' : step ? 'dim' : '' };
    }
    const won = r.winners.includes(p.no);
    return { mood: won ? 'happy' : 'sad', role: p.role, top: `<p class="votes">${won ? '勝ち' : '負け'}</p>`, note: p.dealt === p.role ? ROLE_NAME[p.role] : `${ROLE_NAME[p.dealt]} → ${ROLE_NAME[p.role]}`, className: won ? 'won' : 'lost' };
  }

  function lobby() {
    const here = state.players.filter((p) => p.online), missing = MIN_PLAYERS - here.length, cpus = here.filter((p) => p.cpu).length;
    const { talk: minutes, traitor } = state.options;
    const count = Math.max(MIN_PLAYERS, here.length), list = deckFor(count, traitor);
    return [`<section class="title"><h1 class="logo">ひつじのふり</h1><p class="lead">ひと晩で決着する人狼ゲーム</p>
        <ol class="rules"><li><b>夜</b>、自分の正体をスマホで見て、1回だけ動く</li><li><b>朝</b>、話し合ってオオカミを探す。うそをついてもいい</li><li><b>投票</b>でオオカミを追い出せば、ヒツジの勝ち</li></ol>
        ${deck(Object.entries(ROLE_NAME).map(([role]) => [role, list.filter((r) => r === role).length]).filter(([, n]) => n))}<p class="tiny">${count}人なら${count + 2}枚。1枚ずつ配り、残りの2枚は場に伏せる</p></section>
      <section class="join">${qr ? `<h2>スマホで読み取って参加</h2>${qr}<p class="url">${esc(url.replace(/^https?:\/\//, ''))}</p>` : ''}</section>`,
    `<div class="options"><button type="button" class="toggle" data-option="talk" aria-pressed="true"><b>話し合い ${minutes}分</b><small>押すと切り替え</small></button>
      <button type="button" class="toggle" data-option="traitor" aria-pressed="${traitor}"><b>裏切り者</b><small>4人から入る</small></button>
      <div class="cpu"><span>CPU ${cpus}人</span>${act('REMOVE_CPU', '−', 'round', `aria-label="CPUを減らす" ${cpus ? '' : 'disabled'}`)}${act('ADD_CPU', '＋', 'round', `aria-label="CPUを増やす" ${cpus < MAX_CPU && here.length < MAX_PLAYERS ? '' : 'disabled'}`)}</div></div>
      ${act('START', missing > 0 ? `あと${missing}人` : `${here.length}人で始める`, 'main', missing > 0 ? 'disabled' : '')}`];
  }

  const progress = () => { const all = state.players.filter((p) => p.playing); return `<p class="count"><b>${all.filter((p) => p.done).length}</b>/${all.length}人</p>`; };

  const night = () => [`<h1>夜になりました</h1><p class="hint">スマホのカードを指で押さえて、自分だけ正体を見る。全員が1人ずつ選ぶ</p>${deck(state.deck)}`, `${progress()}${act('SKIP', '待たずに朝にする', 'sub')}`];

  const talk = () => ['<h1>オオカミはだれ？</h1><p class="hint">話し合って探す。言ったことは、スマホからふきだしに出せる</p>', `${deck(state.deck)}${act('EXTEND', '1分のばす', 'sub')}${act('SKIP', '投票へ進む')}`];

  const voting = () => ['<h1>追い出すのはだれ？</h1><p class="hint">スマホで投票。最多の人が追い出される。同じ数なら全員、1票ずつに割れたらだれも追い出さない</p>', `${progress()}${act('SKIP', '締め切る', 'sub')}`];

  function result() {
    const { expelled, outcome, center, winners } = state.result, names = expelled.map(name).join('と');
    const nobody = state.players.filter((p) => p.vote === null).length;
    if (step === 0) return [`<h1>投票の結果</h1><p class="hint">${nobody ? `「オオカミはいない」に${nobody}票` : '票が集まったのは…'}</p>`, ''];
    if (step < LAST) {
      if (!expelled.length) return ['<h1>だれも追い出さない</h1><p class="hint">オオカミは、いたのか、いなかったのか…</p>', ''];
      if (step === 1) return [`<h1>追い出されるのは、${names}</h1><p class="hint">その正体は…</p>`, ''];
      const caught = state.players.filter((p) => expelled.includes(p.no) && p.role === 'wolf');
      return [`<h1>${caught.length ? `${caught.map((p) => esc(p.name)).join('と')}はオオカミだった！` : 'オオカミではなかった…'}</h1><p class="hint">&nbsp;</p>`, ''];
    }
    const [title, note] = {
      caught: ['ヒツジの勝ち！', `${names}を追い出して、オオカミを見つけた`],
      escaped: ['オオカミの勝ち！', expelled.length ? `追い出された${names}は、オオカミではなかった` : 'だれも追い出さず、オオカミが残った'],
      peace: ['全員の勝ち！', 'オオカミは1匹もいなかった。だれも追い出さなくて正解'],
      wrong: [winners.length ? '裏切り者だけの勝ち' : '全員の負け…', `オオカミはいなかったのに、${names}を追い出してしまった`],
    }[outcome];
    return [`<h1>${title}</h1><p class="hint">${note}</p><ul class="log">${log().map((line) => `<li>${line}</li>`).join('')}<li>場に伏せた2枚は${cards(center)}</li></ul>`, act('START', 'もう一度、夜へ')];
  }

  /** 夜に起きたこと。いちばん盛り上がる種明かしなので、順に全部見せる。 */
  function log() {
    const lines = [], who = (role) => state.players.filter((p) => p.playing && p.dealt === role);
    for (const p of who('seer')) lines.push(p.night ? `占い師の${esc(p.name)}は${p.night.target ? `${name(p.night.target)}を占った（${ROLE_NAME[p.night.roles[0]]}）` : `場の2枚を見た（${cards(p.night.roles)}）`}` : `占い師の${esc(p.name)}は、だれも占わなかった`);
    for (const p of who('thief')) lines.push(p.night?.target ? `怪盗の${esc(p.name)}は、${name(p.night.target)}の<b>${ROLE_NAME[p.role]}</b>を取った` : `怪盗の${esc(p.name)}は、入れかえなかった`);
    const sharp = who('sheep').filter((p) => state.players.some((w) => w.no === p.night?.target && w.role === 'wolf'));
    if (sharp.length) lines.push(`夜の勘でオオカミを当てたのは${sharp.map((p) => esc(p.name)).join('と')}`);
    return lines;
  }

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b) return;
    const { act: action, option } = b.dataset;
    if (option === 'talk') net.send('OPTIONS', { talk: TALK_MINUTES[(TALK_MINUTES.indexOf(state.options.talk) + 1) % TALK_MINUTES.length] });
    else if (option) net.send('OPTIONS', { [option]: !state.options[option] });
    else net.send(action);
  });
}
