/** ひとり用の画面。進行はここ、ルールは rules.js、相手は cpu.js。 */
import { HANDS, RULES, actor, legal, newRound, pickPool, step, viewFor } from './rules.js';
import { Mind, choosePlacement } from './cpu.js';
import { sounds } from './sound.js';

const ME = 0, CPU = 1, WHO = ['あなた', 'CPU'], GOAL = RULES.size;
const app = document.getElementById('app');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const speed = new URLSearchParams(location.search).has('fast') ? 0.02 : 1;
const wait = (ms) => new Promise((done) => setTimeout(done, ms * speed));
const buzz = (p) => navigator.vibrate?.(p);
const one = (list) => list[Math.floor(Math.random() * list.length)];
const at = (x) => (x === GOAL ? 'ゴール' : `${x}番`);

const spike = '<svg viewBox="0 0 40 24" aria-hidden="true"><path d="M1 23 8 3l7 20zM13 23 20 1l7 22zM25 23 32 3l7 20z"/></svg>';
const RULE_HTML = `
  <ol class="how">
    <li>道に罠を2つ、こっそり仕掛けます。</li>
    <li>1つのコマを、2人で交互に<b>1〜3マス</b>進めます。</li>
    <li>止まったマスに罠があると<b>2ダメージ</b>。自分の罠でも痛い！</li>
    <li>相手が選んだマスに<b>「倍！」</b>と言えます。乗って罠なら4ダメージ、無事なら言った人が1ダメージ。降りれば1ダメージだけで、罠があったかは分かりません。</li>
    <li>ライフは5。ゴールすると相手に1ダメージ。そこでライフが多いほうが1本取ります。同じならゴールした人の勝ち。</li>
  </ol>`;

let match, s, mind, pool = [], note = '', picked = 0, pickable = [], marks, story, open = '', busyText = '', bubble = '', flash = null, turnNo = 0, onCell = null, reveal = false;

/* ---------- 画面 ---------- */

const button = (act, label, kind = '') => `<button type="button" class="btn ${kind}" data-act="${act}">${label}</button>`;
const hearts = (n) => (n > 0 ? '<i></i>'.repeat(n) : '') + '<i class="off"></i>'.repeat(Math.max(0, RULES.hp - Math.max(0, n)));

/** 押されたボタンの data-act を返す。 */
function ask(root = app) {
  return new Promise((done) => {
    const on = (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || !root.contains(b)) return;
      root.removeEventListener('click', on);
      sounds.tap();
      done(b.dataset.act);
    };
    root.addEventListener('click', on);
  });
}

function strip(p) {
  const wins = '<i class="on"></i>'.repeat(match.wins[p]) + '<i></i>'.repeat(RULES.wins - match.wins[p]);
  const hp = s ? s.hp[p] : RULES.hp;
  return `<div class="strip p${p} ${s && s.phase !== 'OVER' && s.turn === p ? 'now' : ''}">
    <b>${WHO[p]}</b><span class="wins" role="img" aria-label="${match.wins[p]}本">${wins}</span>
    <span class="hp ${flash?.p === p ? 'hit' : ''}" role="img" aria-label="ライフ${Math.max(0, hp)}">${hearts(hp)}</span>
    <span class="chips" role="img" aria-label="倍の残り${s ? s.doubles[p] : RULES.doubles}回">${'<i>倍</i>'.repeat(s ? s.doubles[p] : RULES.doubles)}</span>
    ${flash?.p === p ? `<em class="${flash.n > 0 ? 'up' : ''}">${flash.n > 0 ? '+' : ''}${flash.n}</em>` : ''}
  </div>`;
}

function cell(x, traps) {
  const mark = marks?.[x], cls = [];
  if (pickable.includes(x)) cls.push('can');
  if (x && picked === x) cls.push('picked');
  if (s?.phase !== 'OVER' && s?.target === x && s.pos !== x && ['REACT', 'ANSWER'].includes(s.phase)) cls.push('aim');
  if (s && x < s.pos) cls.push('past');
  if (mark?.trap) cls.push('sprung');
  const mine = x > 0 && traps[ME].includes(x), theirs = x > 0 && traps[CPU].includes(x);
  const label = x === 0 ? '出発' : x === GOAL ? 'ゴール' : x;
  return `<button type="button" id="c${x}" class="cell ${cls.join(' ')} ${x === GOAL ? 'goal' : ''}" data-cell="${x}" ${pickable.includes(x) ? '' : 'disabled'}
    aria-label="${label}${mine ? '、あなたの罠' : ''}${theirs ? '、CPUの罠' : ''}">
    <span class="no">${label}</span>
    ${mine ? `<span class="trap t0">${spike}</span>` : ''}${theirs ? `<span class="trap t1">${spike}</span>` : ''}
    ${mark ? `<span class="foot p${mark.p}">${mark.text}</span>` : ''}</button>`;
}

function board(traps) {
  // 5列の折り返し。まんなかの段は右から左へ進む
  const order = [0, 1, 2, 3, 4, 9, 8, 7, 6, 5, 10, 11, 12, 13];
  return `<div class="board">${order.map((x) => cell(x, traps)).join('')}<span class="piece" id="piece"></span></div>`;
}

function cards(chosen, pick) {
  return `<div class="hands ${pick ? 'pick' : ''}">${pool.map((h) => {
    const mine = chosen === h, spent = mine && s?.used[ME];
    return `<button type="button" class="hand ${mine ? 'mine' : ''} ${spent ? 'spent' : ''}" data-act="hand:${h}" ${pick ? `aria-pressed="${mine}"` : `aria-expanded="${open === h}"`}>
      <b>${HANDS[h].name}</b>${pick ? `<small>${HANDS[h].text}</small>` : `<small>${mine ? (spent ? '使った' : 'あなたの手') : '説明'}</small>`}</button>`;
  }).join('')}</div>${!pick && open ? `<p class="explain">${HANDS[open].text}</p>` : ''}`;
}

/** 対戦中の画面。actions は下に並べるボタン。 */
function draw(actions = '') {
  const hidden = reveal ? s.traps : [s.traps[ME], s.known[ME].filter((x) => !marks[x]?.trap)];
  app.className = 'play';
  app.innerHTML = `
    ${strip(CPU)}
    <p class="bubble" ${bubble ? '' : 'data-empty'}>${bubble || '&nbsp;'}</p>
    ${board(hidden)}
    <div class="note" aria-live="polite">${note}</div>
    <div class="actions">${actions || (busyText ? `<p class="busy">${busyText}</p>` : '')}</div>
    ${cards(s.hand[ME], false)}
    ${strip(ME)}`;
  place(s.pos, false);
}

function place(x, move = true) {
  const piece = document.getElementById('piece'), c = document.getElementById(`c${x}`);
  if (!piece || !c) return;
  piece.style.transition = move && !calm ? '' : 'none';
  piece.style.left = `${c.offsetLeft + c.offsetWidth / 2}px`;
  piece.style.top = `${c.offsetTop + c.offsetHeight / 2}px`;
}
addEventListener('resize', () => s && place(s.pos, false));

app.addEventListener('click', (e) => {
  const c = e.target.closest('[data-cell]');
  if (c && onCell && !c.disabled) { sounds.tap(); onCell(+c.dataset.cell); }
});

/** 選択肢を出して待つ。裏の手の説明の開け閉めは、ここで済ませる。 */
async function choose(actions) {
  for (;;) {
    draw(typeof actions === 'function' ? actions() : actions);
    const act = await ask();
    if (!act.startsWith('hand:')) return act;
    const h = act.slice(5);
    open = open === h ? '' : h;
  }
}

/* ---------- 準備 ---------- */

async function title() {
  app.className = 'title';
  app.innerHTML = `
    <div class="road" aria-hidden="true">${[0, 0, 1, 0].map((t) => `<i>${t ? spike : ''}</i>`).join('')}<span class="piece"></span></div>
    <h1>罠の<br>一本道</h1>
    <p class="lead">進むか、疑うか。1歩ごとの読み合い。</p>
    ${button('start', 'CPUと勝負する', 'main')}
    <h2>あそびかた</h2>${RULE_HTML}
    <p class="lead">先に2本取った人の勝ち。1本ごとに「裏の手」が3つ出るので、1つをこっそり選びます。</p>`;
  scrollTo(0, 0);
  await ask();
}

async function setup(first) {
  let hand = '', traps = [];
  s = null; marks = null; pickable = []; picked = 0;
  onCell = (x) => {
    traps = traps.includes(x) ? traps.filter((t) => t !== x) : [...traps, x].slice(-RULES.traps);
    show();
  };
  function show() {
    pickable = Array.from({ length: GOAL - 1 }, (_, i) => i + 1);
    const ready = hand && traps.length === RULES.traps;
    const left = RULES.traps - traps.length;
    app.className = 'play setup';
    app.innerHTML = `
      <h2>${match.round}本目　<small>${WHO[first]}が先に動きます</small></h2>
      <p class="step"><b>裏の手</b>を1つ選ぶ。CPUも、この3つから選びます。使えるのは1回だけ。</p>
      ${cards(hand, true)}
      <p class="step"><b>罠</b>を2つ、マスをタップして仕掛ける。</p>
      ${board([traps, []])}
      <div class="actions"><button type="button" class="btn main" data-act="go" ${ready ? '' : 'disabled'}>${ready ? 'これで勝負' : [hand ? '' : '裏の手を選ぶ', left ? `罠をあと${left}つ` : ''].filter(Boolean).join('・')}</button></div>`;
    place(0, false);
  }
  show();
  scrollTo(0, 0);
  for (;;) {
    const act = await ask();
    if (act === 'go') break;
    hand = act.slice(5);
    show();
  }
  onCell = null;
  pickable = [];
  return { hand, traps };
}

/* ---------- 1手ごとの進行 ---------- */

const TALK = ['さて、ここかな。', 'どうする？', 'ふふ。', '止めなくていいの？', '堂々と行くよ。', 'ここは平気……のはず。', '顔に出てるよ？'];

/** 1手を実行し、CPUに見えるものだけを伝えてから、画面で見せる。 */
async function act(a) {
  const p = actor(s), before = viewFor(s, CPU), seen = [];
  const real = a.type === 'fold' || a.type === 'accept' ? { mine: s.traps[s.turn].includes(s.target), theirs: s.traps[1 - s.turn].includes(s.target) } : null;
  const target = s.target, old = { ...s, hp: [...s.hp] };
  const after = step(structuredClone(s), a, (e) => seen.push(e));
  if (!(p === ME && a.type === 'shift')) mind.observe(before, a, seen, p === CPU && a.type === 'peek' ? after.known[CPU] : null);
  if (a.type === 'shift') story.push(`${turnNo}手目：${WHO[p]}が「罠ずらし」。罠を${a.from}番から${a.to}番へ動かしていた。`);
  if (real && a.type === 'fold') {
    const was = real.theirs ? '罠は本当にあった。降りて正解！' : real.mine ? '自分の罠だけがあった。' : '罠はなかった。ハッタリ！';
    story.push(`${turnNo}手目：${WHO[p]}が降りた${target}番。${was}`);
  }
  for (const e of seen) await show(e, after, old);
  s = after;
  picked = 0;
}

async function show(e, after, old) {
  const you = 1 - e.p, name = WHO[e.p];
  const lose = async (p, n) => {
    if (!n) return;
    old.hp[p] += n;
    s = { ...s, hp: [...old.hp] };
    flash = { p, n };
    draw();
    flash = null;
  };
  pickable = [];
  switch (e.type) {
    case 'move':
      turnNo++;
      s = { ...s, target: e.to, phase: 'REACT', turn: e.p };
      sounds.move();
      if (e.p === CPU) bubble = Math.random() < 0.5 ? one(TALK) : '';
      note = `<b>${name}</b>が${e.to - e.from}マス進んで<b>${at(e.to)}</b>へ`;
      draw();
      await wait(500);
      break;
    case 'pass': bubble = e.p === CPU ? one(['どうぞ。', '通すよ。', '……いいよ。']) : bubble; break;
    case 'double':
      if (e.p === CPU) bubble = one(['倍！', '倍だ！', 'そこ、倍で。']);
      s = { ...s, phase: 'ANSWER', doubles: after.doubles };
      note = `<strong class="p${e.p}">${name}「倍！」</strong>`;
      sounds.call(); buzz([60, 60, 120]);
      draw();
      await wait(1000);
      break;
    case 'accept':
      note = `<b>${name}</b>は<b>乗った！</b>`;
      if (e.p === CPU) bubble = one(['乗った。', '受けて立つ。', 'いいね、乗ろう。']);
      draw();
      await wait(700);
      break;
    case 'fold':
      if (e.p === CPU) bubble = one(['……降りる。', 'やめておくよ。']);
      marks[e.at] = { p: e.p, text: '降' };
      note = `<b>${name}</b>は降りた。罠があったかは、まだ秘密。`;
      s = { ...s, pos: e.at, phase: 'MOVE' };
      await lose(e.p, -e.n);
      await wait(1700);
      break;
    case 'safe': case 'trap': {
      s = { ...s, pos: e.at, phase: 'MOVE' };
      draw();
      place(old.pos, false);
      document.getElementById('piece')?.offsetWidth;
      place(e.at);
      document.getElementById(`c${e.at}`).classList.add('tense');
      sounds.beat();
      await wait(e.doubled ? 1500 : 900);
      if (e.type === 'safe') {
        marks[e.at] = { p: e.p, text: turnNo };
        note = e.effect ? `<strong class="p${e.p}">倍返し！</strong>罠はなく、${WHO[you]}に2ダメージ` : `<b>無事。</b>${e.doubled ? `「倍！」と言った${WHO[you]}が1ダメージ` : '罠はなかった'}`;
        (e.effect ? sounds.trick : sounds.safe)();
        if (e.loss) await lose(you, -e.loss); else draw();
        await wait(e.doubled ? 1700 : 900);
      } else {
        marks[e.at] = { p: e.p, text: '罠', trap: true };
        s = { ...s, traps: after.traps };
        const whose = e.mine && e.theirs ? '2人の罠' : e.mine ? `${name}の罠` : `${WHO[you]}の罠`;
        if (e.effect === 'medicine') {
          note = `<strong class="p${e.p}">毒を薬に！</strong>${name}は自分の罠で${after.hp[e.p] - old.hp[e.p]}回復`;
          sounds.trick(); buzz(80);
          await lose(e.p, after.hp[e.p] - old.hp[e.p]);
        } else if (e.effect === 'counter') {
          note = `<strong class="p${e.p}">倍返し！</strong>${whose}の${e.n}ダメージは${WHO[you]}へ`;
          sounds.trick(); buzz([100, 60, 200]);
          await lose(you, -e.n);
        } else {
          note = `<strong class="p${you}">${whose}！</strong>${name}に${e.n}ダメージ`;
          sounds.trap(); buzz([200, 60, 300]);
          await lose(e.p, -e.n);
          if (e.effect === 'tie') {
            await wait(1100);
            note = `<strong class="p${e.p}">道連れ！</strong>${WHO[you]}にも${e.n / 2}ダメージ`;
            sounds.trick();
            await lose(you, -e.n / 2);
          }
        }
        await wait(2200);
      }
      break;
    }
    case 'goal':
      s = { ...s, pos: GOAL, phase: 'MOVE' };
      note = `<b>${name}がゴール！</b>${WHO[you]}に${e.n}ダメージ`;
      sounds.trick();
      await lose(you, -e.n);
      await wait(1900);
      break;
    case 'shackle': note = `<strong class="p${e.p}">足かせ！</strong>次の${WHO[you]}の番は2マスまで`; sounds.call(); draw(); await wait(1600); break;
    case 'peek':
      if (e.p === ME) {
        const k = after.known[ME];
        note = k.length ? `<strong class="p0">のぞき見！</strong>この先の罠は <b>${k.join('番と')}番</b>` : '<strong class="p0">のぞき見！</strong>この先に、CPUの罠はもうない';
      } else note = '<strong class="p1">のぞき見！</strong>CPUに、この先の罠の場所を見られた';
      sounds.call(); draw(); await wait(2200); break;
    case 'spot':
      note = `<strong class="p${e.p}">見破り！</strong>${name}が${e.at}番を指さした……`;
      sounds.beat(); draw();
      document.getElementById(`c${e.at}`).classList.add('tense');
      await wait(1500);
      if (e.hit) { marks[e.at] = { p: you, text: '見', trap: true }; s = { ...s, traps: after.traps }; }
      note = e.hit ? `<strong class="p${e.p}">的中！</strong>罠を消して、${WHO[you]}に${e.n}ダメージ` : `<b>はずれ。</b>${name}に${e.n}ダメージ`;
      (e.hit ? sounds.trap : sounds.safe)();
      await lose(e.hit ? you : e.p, -e.n);
      await wait(2000);
      break;
    case 'stop':
      if (e.p === CPU) bubble = '待った！';
      note = `<strong class="p${e.p}">待った！</strong>${WHO[you]}は${e.at}番以外を選び直し`;
      sounds.call(); draw(); await wait(1700); break;
  }
}

const has = (type) => legal(s).some((a) => a.type === type);

async function myMove() {
  const ways = legal(s).filter((a) => a.type === 'move').map((a) => a.to), h = s.hand[ME];
  const known = s.known[ME].filter((x) => x > s.pos);
  let mode = 'move', from = 0;
  picked = ways.length === 1 ? ways[0] : 0;
  busyText = '';
  const reset = () => {
    pickable = mode === 'move' ? ways : mode === 'spot' ? legal(s).filter((a) => a.type === 'spot').map((a) => a.at)
      : from ? legal(s).filter((a) => a.type === 'shift' && a.from === from).map((a) => a.to) : s.traps[ME].filter(Boolean);
    note = mode === 'move' ? `<b>あなたの番。</b>止まるマスを選ぶ${s.limit ? `（足かせで${s.limit}マスまで）` : ''}${s.banned ? `（${s.banned}番は待った）` : ''}${known.length ? `<br>のぞき見で見た罠：${known.join('番と')}番` : ''}`
      : mode === 'spot' ? '<b>見破り：</b>罠があると思うマスを選ぶ' : from ? `<b>罠ずらし：</b>${from}番の罠の行き先を選ぶ` : '<b>罠ずらし：</b>動かす罠を選ぶ';
  };
  const actions = () => {
    if (mode !== 'move') return button(mode, picked && (mode === 'spot' || from) ? `${picked}番${mode === 'spot' ? 'を指さす' : 'へ動かす'}` : 'マスを選ぶ', picked ? 'main' : 'main" disabled="') + button('cancel', 'やめる');
    const use = ['shackle', 'peek', 'spot', 'shift'].includes(h) && has(h) ? button(`use:${h}`, `「${HANDS[h].name}」を使う`, 'trick') : '';
    return button('go', picked ? `${at(picked)}へ進む` : 'マスを選ぶ', picked ? 'main' : 'main" disabled="') + use;
  };
  let last = '';
  onCell = (x) => {
    if (mode === 'shift' && !from) { from = x; reset(); } else picked = x;
    draw(actions());
  };
  try {
    for (;;) {
      reset();
      last = await choose(actions);
      if (last === 'go') return { type: 'move', to: picked };
      if (last === 'spot') return { type: 'spot', at: picked };
      if (last === 'shift') return { type: 'shift', from, to: picked };
      if (last === 'use:shackle' || last === 'use:peek') return { type: h };
      mode = last === 'cancel' ? 'move' : last.slice(4);
      picked = from = 0;
    }
  } finally { onCell = null; pickable = []; }
}

async function myReact() {
  const options = legal(s).map((a) => a.type);
  if (options.length === 1) { await wait(500); return { type: 'pass' }; }
  busyText = '';
  note = `<b>CPU</b>は<b>${s.target}番</b>に止まるつもり。${s.traps[ME].includes(s.target) ? 'あなたの罠がある！' : ''}`;
  const type = await choose((options.includes('double') ? button('double', `倍！<small>残り${s.doubles[ME]}回</small>`, 'danger') : '')
    + button('pass', '通す', 'main') + (options.includes('stop') ? button('stop', '「待った」を使う', 'trick') : ''));
  return { type };
}

async function myAnswer() {
  busyText = '';
  const can = has('fold'), mine = s.traps[ME].includes(s.target);
  note = `<strong class="p1">CPU「倍！」</strong>${s.target}番に罠はあるのか？${mine ? '（あなたの罠はある）' : ''}`;
  const type = await choose(button('accept', '乗る<small>罠なら4ダメージ、無事ならCPUに1</small>', 'danger')
    + (can ? button('fold', '降りる<small>1ダメージだけ受ける</small>', 'main') : '<p class="busy">ライフが1なので、降りられません</p>'));
  return { type };
}

async function round(first) {
  pool = pickPool(Math.random, match.last);
  match.last = pool;
  const mine = await setup(first);
  const hand = one(pool);
  s = newRound({ traps: [mine.traps, choosePlacement(RULES)], hands: [mine.hand, hand], first });
  mind = new Mind({ me: CPU, pool, rules: RULES, tries: 1200 });
  marks = {}; story = []; note = ''; bubble = 'よろしく。'; open = ''; turnNo = 0; reveal = false; busyText = '';
  while (s.phase !== 'OVER') {
    if (actor(s) === ME) {
      const a = await (s.phase === 'MOVE' ? myMove() : s.phase === 'REACT' ? myReact() : myAnswer());
      if (s.phase === 'MOVE') bubble = '';
      busyText = '';
      await act(a);
      if (a.type === 'shift') { note = `<b>罠ずらし。</b>${a.to}番へ、こっそり動かした`; picked = 0; draw(); await wait(1300); }
    } else {
      busyText = 'CPUが考えています…';
      if (s.phase === 'MOVE') { note = `<b>CPUの番</b>${s.limit ? '（足かせで2マスまで）' : ''}`; bubble = ''; }
      draw();
      // 考える長さは手がかりにならないよう、いつも運まかせ
      await wait(700 + Math.random() * 1100);
      const a = mind.choose(viewFor(s, CPU));
      busyText = '';
      await act(a);
    }
  }
}

async function roundResult() {
  const won = s.winner === ME, used = s.used[CPU];
  match.wins[s.winner]++;
  reveal = true; busyText = ''; pickable = []; bubble = '';
  (won ? sounds.win : sounds.lose)();
  const done = match.wins[s.winner] === RULES.wins;
  const why = s.by === 'ko' ? `${WHO[1 - s.winner]}のライフがなくなった` : s.hp[0] === s.hp[1] ? `ライフは同じ。ゴールした${WHO[s.winner]}の勝ち` : `ライフ ${Math.max(0, s.hp[0])} 対 ${Math.max(0, s.hp[1])}`;
  const left = s.traps[CPU].filter(Boolean).sort((a, b) => a - b);
  app.className = `play result ${won ? 'won' : 'lost'}`;
  app.innerHTML = `
    <h1>${done ? (won ? 'あなたの勝ち！' : 'CPUの勝ち') : `${WHO[s.winner]}が1本！`}</h1>
    <p class="lead">${why}</p>
    ${strip(CPU)}${strip(ME)}
    <div class="truth"><h2>種あかし</h2>
      <ul><li>CPUの裏の手は<b>「${HANDS[s.hand[CPU]].name}」</b>。${used ? '使っていた。' : '使わないまま終わった。'}</li>
      <li>${left.length ? `CPUの罠は<b>${left.join('番と')}番</b>に残っていた。` : 'CPUの罠は、2つとも消えていた。'}</li>
      ${story.map((t) => `<li>${t}</li>`).join('')}</ul></div>
    ${board(s.traps)}
    <div class="actions">${button('next', done ? 'もう一度勝負する' : `${match.round + 1}本目へ`, 'main')}</div>`;
  place(s.pos, false);
  scrollTo(0, 0);
  await ask();
  return done;
}

for (await title(); ;) {
  match = { wins: [0, 0], round: 1, last: [] };
  let first = Math.random() < 0.5 ? ME : CPU;
  for (;;) {
    await round(first);
    first = 1 - s.winner; // 取られたほうが先に動く
    if (await roundResult()) break;
    match.round++;
  }
}
