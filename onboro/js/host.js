/** 親機。みんなで見る大きい画面。connect は部屋へのつなぎ方（本物の部屋か、ひとり用の部屋）。 */
import { qrSvg } from '../static/framework/kit/room.js';
import { esc, render } from '../static/framework/kit/ui.js';
import { LESSONS, LEVELS, MAX_PLAYERS, MIN_PLAYERS, ZONES } from './game.js';
import { audible, bgm, load, muted, play, soundButton, toggleSound } from './sound.js';
import { COLORS, SubView, colorOf, crewImage } from './sub.js';

const YELL = 1500, BANNER = 2600;
const RISE = 1500, PARTY = 9500; // 海面に出るまでのためと、成績を出すまで喜ぶ時間

const CONFETTI = Array.from({ length: 70 }, (_, i) => `<i style="--x:${(i * 61) % 100}%;--w:${((i * 37) % 40) / 10}s;--d:${3 + (i * 13) % 5 / 2}s;--r:${(i * 97) % 360}deg;background:${COLORS[i % 8]}"></i>`).join('');

export function startHost({ root, connect, url = null }) {
  root.innerHTML = '<div class="sea"></div><div class="hud" hidden><div class="depth"><b></b><span></span><i><u></u></i></div><div class="gauge"><span>浸水</span><b></b><i><u></u></i></div></div><div class="banner" role="status"></div><div class="view"></div><div class="hush" hidden>画面をタップすると、音楽が流れます</div><div class="corner"></div>';
  const [sea, hud, banner, view, hush, corner] = root.children;
  corner.innerHTML = soundButton();
  const sub = new SubView(sea), $ = (s) => hud.querySelector(s);
  let state = null, seen = null, yelling = new Map(), hideBanner = null, breakEnd = 0, panic = false, show = '', shows = [], proud = new Map();

  load(['bgm-lobby', 'bgm-deep', 'bgm-voyage', 'bgm-final', 'bgm-wave', 'bgm-panic', 'bgm-won', 'bgm-sunk',
    'alarm', 'wave', 'leak', 'seal', 'bighole', 'done', 'miss', 'zone', 'win', 'sink']);

  const net = connect({
    onState(next) {
      const first = !state;
      state = next;
      root.dataset.phase = state.phase;
      const { game } = state;
      if (first || !game || (seen ?? 0) > game.events.at(-1)?.seq) seen = game?.events.at(-1)?.seq ?? 0;
      for (const e of game?.events.filter((e) => e.seq > seen) ?? []) { seen = e.seq; happen(e); }
      if (state.phase === 'BREAK') breakEnd = performance.now() + game.breakLeft * 1000;
      draw();
    },
  });

  const who = (no) => state.players.find((p) => p.no === no);
  const tag = (no) => `<b class="who" style="background:${colorOf(no)}">${esc(who(no)?.name ?? '')}</b>`;

  function happen(e) {
    const sound = { done: 'done', miss: 'miss', leak: 'leak', bighole: 'bighole', seal: 'seal', alarm: 'alarm', wave: 'wave', zone: 'zone', win: 'win', sink: 'sink' }[e.type];
    if (e.type !== 'win') play(sound);
    if (e.type === 'win') surface();
    if (e.type === 'cheer') sub.jump(e.no);
    if (e.type === 'lesson') play('zone');
    if (e.type === 'miss') { sub.bump(1.2); yell(e.reader); shout('bad', `「${esc(e.name)}」放置！`, `担当は ${tag(e.no)}、叫んでいたのは ${tag(e.reader)}`); }
    if (e.type === 'leak') sub.bump(0.8);
    if (e.type === 'bighole') { sub.bump(3); shout('bad', '大穴があいた！', `${tag(e.no)}のスマホに、指が4本いる`, 4500); }
    if (e.type === 'wave') { sub.bump(4); shout(e.wet.length ? 'bad' : 'good', e.wet.length ? `${e.wet.length}人がずぶぬれ！` : '全員そろった！', e.wet.length ? `${e.wet.map(tag).join('、')}` : '大波を乗りこえた'); }
    if (e.type === 'done') { proud.set(e.no, performance.now() + YELL); setTimeout(draw, YELL + 50); }
  }

  /** 海面に出る見せ場。ためて、突き破って、みんなで喜ぶ。成績はそのあと。 */
  function surface() {
    const step = (name, at) => shows.push(setTimeout(() => { show = name; if (name === 'burst') { sub.bump(5); play('wave'); play('win'); } draw(); }, at));
    show = 'rise';
    sub.bump(2.5);
    step('burst', RISE);
    step('', RISE + PARTY);
  }
  function endShow() { shows.splice(0).forEach(clearTimeout); show = ''; }

  function yell(no) { yelling.set(no, performance.now() + YELL); setTimeout(draw, YELL + 50); }

  function shout(kind, title, note, ms = BANNER) {
    banner.className = `banner on ${kind}`;
    banner.innerHTML = `<strong>${title}</strong><span>${note}</span>`;
    clearTimeout(hideBanner);
    hideBanner = setTimeout(() => { banner.className = 'banner'; draw(); }, ms);
  }

  function draw() {
    const { game, phase } = state, live = phase === 'PLAY';
    const aboard = state.players.filter((p) => (game && phase !== 'LOBBY' ? p.aboard : p.online));
    const w = game?.wave;
    if (phase !== 'RESULT' && show) endShow();
    root.dataset.show = show;
    const wet = live && !game.practice && game.water >= 60;
    sub.setCrew(aboard.map((p) => ({
      ...p,
      className: [p.leak && 'leaking', p.leak?.big && 'big', p.leak?.held && 'hold', yelling.get(p.no) > performance.now() && 'yell', proud.get(p.no) > performance.now() && 'proud', wet && 'panic', !p.online && 'away', phase === 'RESULT' && !game.result.won && 'gloom', w?.hit && w.wet.includes(p.no) && 'gloom'].filter(Boolean).join(' '),
    })));
    sub.set({ water: phase === 'LOBBY' ? 0 : game.water, depth: phase === 'LOBBY' ? 2400 : game.depth, dir: w?.hit ? w.dir : 0 });
    root.dataset.end = phase === 'RESULT' ? (game.result.won ? 'won' : 'sunk') : '';
    root.toggleAttribute('data-danger', wet);
    score(phase, game);
    root.toggleAttribute('data-practice', !!game?.practice);
    hud.hidden = !game || !!game.practice || phase === 'LOBBY' || phase === 'RESULT';
    if (game) {
      $('.depth b').textContent = `${game.depth}m`;
      $('.depth span').textContent = ZONES[game.zone].name;
      $('.depth u').style.width = `${(game.zone * 100 + game.progress) / ZONES.length}%`;
      $('.gauge b').textContent = `${Math.min(100, Math.round(game.water))}%`;
      $('.gauge u').style.width = `${Math.min(100, game.water)}%`;
    }
    if (w && !w.hit) { banner.className = 'banner on wave'; render(banner, `<strong>大波が来る！</strong><span>どっちに傾ける？ 見張りの ${tag(w.lookout)} に聞け！</span>`); banner._html = null; }
    if (phase === 'RESULT' || (!w && banner.classList.contains('wave'))) banner.className = 'banner'; // 大波の途中で沈んだときも残さない
    render(view, { LOBBY: lobby, BREAK: pause, PLAY: () => (game.practice ? lesson(game.practice) : ''), RESULT: () => (show ? party() : report()) }[phase]());
  }

  /** 状況に合う曲。大波、あふれそう、区間の順に決める。60%を行き来しても、すぐには戻さない。 */
  function score(phase, game) {
    if (phase === 'LOBBY') { panic = false; bgm('bgm-lobby'); return; }
    if (phase === 'RESULT') { panic = false; bgm(game.result.won ? 'bgm-won' : 'bgm-sunk', show ? RISE / 1000 + 5.8 : 5.5); return; }
    if (game.practice) { panic = false; bgm(game.wave && !game.wave.hit ? 'bgm-wave' : 'bgm-lobby'); return; }
    panic = game.water >= (panic ? 50 : 60);
    bgm(game.wave && !game.wave.hit ? 'bgm-wave' : panic ? 'bgm-panic' : ['bgm-deep', 'bgm-voyage', 'bgm-final'][game.zone]);
  }

  const act = (action, label, kind = 'main', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const levels = () => `<div class="levels" role="group" aria-label="船のおんぼろ具合">${LEVELS.map((name, i) => `<button type="button" data-level="${i}" aria-pressed="${state.level === i}">${name}</button>`).join('')}</div>`;

  function lobby() {
    const n = state.players.filter((p) => p.online).length, missing = (state.solo ? 1 : MIN_PLAYERS) - n;
    return `<section class="title"><h1><small>沈むな！</small>おんぼろ潜水艦</h1>
        <p>自分のスマホに出る指示は、たいてい他の人の担当。声に出して伝え、力を合わせて海面を目指す。</p></section>
      ${url ? `<section class="join"><div class="qr" role="img" aria-label="参加用のQRコード">${qrSvg(url)}</div><p><b>スマホで読み取って乗り組む</b><span>${esc(url.replace(/^https?:\/\//, ''))}</span></p></section>` : ''}
      <section class="go">${levels()}${act('START', missing > 0 ? `あと${missing}人` : `${n}人で出航`, 'main', missing > 0 || n > MAX_PLAYERS ? 'disabled' : '')}
        ${state.solo ? '' : act('PRACTICE', state.practiced ? 'もう一度練習する' : 'はじめてなら、練習から（約1分）', 'sub', missing > 0 || n > MAX_PLAYERS ? 'disabled' : '')}</section>`;
  }

  function lesson({ step, left, reading }) {
    const { name, title, text } = LESSONS[step], last = step === LESSONS.length - 1;
    return `<section class="lesson"><ol>${LESSONS.slice(0, -1).map((l, i) => `<li class="${i < step ? 'past' : i === step ? 'now' : ''}">${l.name}</li>`).join('')}</ol>
      <h1>${title}</h1><p>${text}</p>
      <p class="left">${last ? 'まもなく港に戻る' : reading ? '&nbsp;' : left.length ? `まだの人 ${left.map(tag).join(' ')}` : '全員できた！'}</p></section>
      ${last ? '' : act('RESET', '練習をやめる', 'sub skip')}`;
  }

  const party = () => (show === 'burst' ? `<div class="confetti" aria-hidden="true">${CONFETTI}</div><section class="party"><h1>海面に出た！</h1><p>スマホをタップすると、甲板で飛びはねる</p></section>${act('SKIP', '成績を見る', 'sub skip')}` : '');

  function pause() {
    const { zone } = state.game, z = ZONES[zone];
    return `<section class="card"><p>第${zone + 1}区間</p><h1>${z.name}</h1><ul><li>${z.tip}</li><li>${z.news}</li></ul><p class="count"></p></section>`;
  }

  function report() {
    const r = state.game.result, up = r.won && state.level < LEVELS.length - 1;
    return `<section class="report ${r.titles.length > 4 ? 'many' : ''}"><h1>${r.won ? '海面に出た！' : `水深${r.depth}mで沈没…`}</h1>
      <p>${r.seconds}秒で、伝わった指示 <b>${r.done}</b>、放置 <b>${r.missed}</b></p>
      ${r.blame.length && !r.won ? `<div class="blame"><h2>最後に放置されたのは</h2><ul>${r.blame.map((b) => `<li>「${esc(b.name)}を${b.verb}」<span>担当 ${tag(b.owner)}　叫んだ人 ${tag(b.reader)}</span></li>`).join('')}</ul></div>` : ''}
      <ul class="medals">${r.titles.map((t) => `<li style="--c:${colorOf(t.no)}"><i style="background-image:url(${crewImage(t.no, r.won ? 'b' : '')});background-position-x:${r.won ? 200 / 3 : 100}%"></i><small>${esc(who(t.no)?.name ?? '')}</small><strong>${t.title}</strong><span>${t.text}</span></li>`).join('')}</ul>
      <div class="again">${up ? act('HARDER', `「${LEVELS[state.level + 1]}」でもう一度`) : act('START', 'すぐもう一回')}${up ? act('START', '同じ船でもう一度', 'sub') : ''}${act('RESET', '最初に戻る', 'link')}</div></section>`;
  }

  setInterval(() => {
    hush.hidden = audible() || muted();
    const el = view.querySelector('.count');
    if (el) el.textContent = `あと${Math.max(0, Math.ceil((breakEnd - performance.now()) / 1000))}秒で装置が動く`;
  }, 200);

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b) return;
    if ('sound' in b.dataset) { toggleSound(); corner.innerHTML = soundButton(); return; }
    if (b.dataset.level) return net.send('LEVEL', { level: Number(b.dataset.level) });
    if (b.dataset.act === 'PRACTICE') return net.send('START', { practice: true });
    if (b.dataset.act === 'SKIP') { endShow(); return draw(); }
    if (b.dataset.act === 'HARDER') { net.send('LEVEL', { level: state.level + 1 }); return net.send('START'); }
    net.send(b.dataset.act);
  });
}
