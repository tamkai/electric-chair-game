/**
 * スマホの操作画面。
 * 役職が分かることは、カードを指で押さえている間しか画面に出さない。
 * 押さえていないときの画面は、どの役職でもまったく同じにする（のぞかれても、操作の様子でもばれないように）。
 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { Countdown, esc, render, renderForm } from '../static/framework/kit/ui.js';
import { animal, colorOf } from './flock.js';
import { MAX_NAME, MAX_PLAYERS, ROLE_NAME } from './game.js';
import { REVEAL } from './timing.js';
import { NIGHT_TEXT, claimText, nightResult } from './words.js';

const CLAIM_ROLES = ['sheep', 'seer', 'thief', 'wolf', 'traitor'];
const SEER_SEES = ['sheep', 'wolf', 'thief', 'seer'], THIEF_TAKES = ['sheep', 'wolf', 'seer', 'traitor'];

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="timer" hidden></div><button type="button" class="card" hidden></button><div class="panel"><h1>つないでいます…</h1></div>';
  const [timer, card, panel] = root.children;
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  // 時間切れは親機が知らせる。親機が閉じていても止まらないよう、スマホも少し遅れて知らせる
  const countdown = new Countdown(timer, () => setTimeout(() => net.send('TICK'), 1500));
  let state = null, key = null, editing = false, holding = false, held = false, looked = false, chosen, draft = null, wait = null;

  const net = connect({
    onState(next) {
      const first = !state;
      state = next;
      const now = `${state.phase}:${state.round}`;
      if (now !== key) {
        editing = held = false; draft = null; chosen = undefined;
        if (state.phase === 'NIGHT') looked = false;
        if (['NIGHT', 'VOTE'].includes(state.phase) && state.me?.playing) vibrate(80);
        clearTimeout(wait);
        holding = state.phase === 'RESULT' && !first; // 大きい画面より先に、結果を見せない
        if (holding) wait = setTimeout(() => { holding = false; vibrate(120); draw(); }, REVEAL.all);
      }
      key = now;
      root.dataset.phase = state.phase;
      countdown.set(state.timer);
      draw();
    },
  });

  const mine = () => state.players.find((p) => p.no === state.me?.no);
  const name = (no) => esc(state.players.find((p) => p.no === no)?.name ?? '');
  const others = () => state.players.filter((p) => p.playing && p.no !== state.me.no);

  function draw() {
    drawCard(mine());
    renderForm(panel, view(mine()) + (state.host_client_id === null ? '<p class="notice">大きい画面（親機）が開いていません。開き直すと続けられます。</p>' : ''));
  }

  const say = (title, note = '', extra = '') => `<h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}`;
  const button = (action, label, kind = 'link', extra = '') => `<button type="button" class="btn btn-${kind}" data-act="${action}" ${extra}>${label}</button>`;
  const picker = (label) => `<div class="pick" role="group" aria-label="${label}">${others().map((p) => choice(p.no, `${animal(p.no)}<span>${esc(p.name)}</span>`, p.no)).join('')}</div>`;
  const choice = (value, label, no) => `<button type="button" data-pick="${value}" aria-pressed="${chosen === value}" ${no ? `style="--c:${colorOf(no)}"` : 'class="none"'}>${label}</button>`;

  /** 押さえている間だけ表になるカード。裏のときの HTML には、役職の手がかりを入れない。 */
  function drawCard(player) {
    card.hidden = !player?.playing || !['NIGHT', 'TALK', 'VOTE'].includes(state.phase) || !!draft;
    root.toggleAttribute('data-looked', looked);
    const { me } = state, open = held && !card.hidden;
    card.classList.toggle('open', open);
    if (!open) { render(card, `<b>${looked ? 'もう一度見る' : 'あなたの正体'}</b><span>指で押さえている間だけ見える</span>`); return; }
    const found = nightResult(me, name), text = state.phase === 'NIGHT' && !me.seen ? NIGHT_TEXT[me.role] : '';
    render(card, `<span class="face">${animal(me.no, 'awake', me.role)}</span><strong>${ROLE_NAME[me.role]}</strong>${text ? `<span>${text}</span>` : ''}${found ? `<em>${found}</em>` : ''}`);
  }

  function view(me) {
    if (!me) {
      if (state.players.filter((p) => p.online).length >= MAX_PLAYERS) return say('満員です', `一度に遊べるのは${MAX_PLAYERS}人までです。`);
      return nameForm('参加する');
    }
    if (state.phase === 'LOBBY') return editing ? nameForm('決定') : say(`${esc(me.name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', `<div class="big">${animal(me.no, 'happy')}</div>${button('edit', '名前を変える')}`);
    if (!me.playing) return say('次の夜から参加できます', '少し待っていてください。', `<div class="big">${animal(me.no, 'asleep')}</div>`);
    return { NIGHT: night, TALK: talk, VOTE: voting, RESULT: result }[state.phase](me);
  }

  function night(me) {
    if (me.done) return `${say('選びました', 'カードを押さえると、夜の結果が見えます。全員が選ぶと朝になります。')}`;
    if (!looked) return `${say('まず、正体を見る', '周りの人に見えないように、カードを押さえてください。')}`;
    return `<h2>1人選ぶ</h2>${picker('選ぶ人')}${choice('none', '人を選ばない')}${button('night', 'これに決める', 'main', chosen === undefined ? 'disabled' : '')}`;
  }

  function talk(me) {
    if (draft) return claimForm();
    const said = me.claim && claimText(me.claim, name);
    return `<h2>話し合い</h2><p>声で話すだけでも、大きい画面にふきだしを出してもかまいません。うそもありです。</p>
      ${said ? `<p class="bubble">${said[0]}です${said[1] ? `<span>${said[1]}</span>` : ''}</p>${button('claim', '言いなおす', 'sub')}${button('unsay', 'ふきだしを消す')}` : button('claim', 'ふきだしを出す', 'main')}`;
  }

  /** 言う役職 → だれの話か → 何だったか、の順に選ぶ。 */
  function claimForm() {
    const { role, target, roles } = draft;
    const row = (field, list, on) => `<div class="chips">${list.map(([value, label]) => `<button type="button" data-field="${field}" data-value="${value}" aria-pressed="${on === String(value)}">${label}</button>`).join('')}</div>`;
    const named = (list) => list.map((r) => [r, ROLE_NAME[r]]);
    let more = '', ready = !!role;
    if (role === 'seer' || role === 'thief') {
      const sees = role === 'seer' ? SEER_SEES : THIEF_TAKES, many = target === 'none' ? (role === 'seer' ? 2 : 0) : 1;
      more = `<h2>${role === 'seer' ? '占った相手は？' : '入れかえた相手は？'}</h2>${row('target', [...others().map((p) => [p.no, esc(p.name)]), ['none', role === 'seer' ? '場の2枚' : '入れかえていない']], target)}`;
      if (target) for (let i = 0; i < many; i++) more += `<h2>${many > 1 ? `${i + 1}枚目は？` : role === 'seer' ? '見えた正体は？' : '取ったカードは？'}</h2>${row(`role${i}`, named(sees), roles[i])}`;
      ready = !!target && roles.filter(Boolean).length === many;
    }
    return `<h1>何と言う？</h1><p>うそもありです。</p>${row('role', named(CLAIM_ROLES), role)}${more}${button('say', '大きい画面に出す', 'main', ready ? '' : 'disabled')}${button('cancel', 'やめる')}`;
  }

  function voting(me) {
    const voted = state.me.voted;
    if (me.done && !editing) return `${say('投票しました', `${voted.target === null ? '「オオカミはいない」' : `<b>${name(voted.target)}</b>`}に入れました。全員が入れると開票します。`)}${button('edit', '変える', 'sub')}`;
    return `<h1>追い出すのは？</h1>${picker('投票する人')}${choice('none', 'オオカミはいない')}${button('vote', '投票する', 'main', chosen === undefined ? 'disabled' : '')}`;
  }

  function result(me) {
    if (holding) return say('開票中…', '大きい画面を見てください。', `<div class="big">${animal(me.no)}</div>`);
    const won = state.result.winners.includes(me.no), robbed = me.dealt !== me.role && me.dealt !== 'thief';
    return say(won ? 'あなたの勝ち！' : 'あなたの負け…', robbed ? `夜のうちに、怪盗に入れかえられていました。はじめは${ROLE_NAME[me.dealt]}、最後は<b>${ROLE_NAME[me.role]}</b>です。` : `最後の正体は<b>${ROLE_NAME[me.role]}</b>です。`, `<div class="big">${animal(me.no, won ? 'happy' : 'sad', me.role)}</div>`);
  }

  const nameForm = (label) => `<h1 class="logo">ひつじのふり</h1><form><label for="name">名前</label><input id="name" name="name" maxlength="${MAX_NAME}" autocomplete="nickname" required placeholder="例：カイ" value="${esc(mine()?.name ?? savedName())}"><button class="btn btn-main">${label}</button></form>`;

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = event.target.querySelector('input').value.trim();
    if (!value) return;
    saveName(value);
    if (!net.send('JOIN', { name: value })) return;
    editing = false;
    draw();
  });

  /* --- 押さえて見る。カードの要素は作りなおさない（押さえている途中で消えると、指を離したことが届かないため） --- */
  const hold = (on) => {
    if (held === on) return;
    held = on;
    if (!on) looked = true;
    draw();
  };
  card.addEventListener('pointerdown', (event) => { card.setPointerCapture(event.pointerId); hold(true); });
  for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => hold(false));
  document.addEventListener('visibilitychange', () => hold(false));
  card.addEventListener('contextmenu', (event) => event.preventDefault());
  card.addEventListener('keydown', (event) => { if ([' ', 'Enter'].includes(event.key)) { event.preventDefault(); hold(true); } });
  for (const type of ['keyup', 'blur']) card.addEventListener(type, () => hold(false));

  root.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b || b.type === 'submit' || b === card) return;
    const { act: action, pick, field, value } = b.dataset;
    const no = chosen === 'none' ? null : chosen;
    if (pick) chosen = pick === 'none' ? 'none' : Number(pick);
    else if (field === 'role') draft = { role: value, target: null, roles: [] };
    else if (field === 'target') draft = { ...draft, target: value, roles: [] };
    else if (field) draft.roles[Number(field.slice(4))] = value;
    else if (action === 'night') net.send('NIGHT', { target: no });
    else if (action === 'vote') { if (net.send('VOTE', { target: no })) editing = false; }
    else if (action === 'edit') editing = true;
    else if (action === 'claim') draft = { role: null, target: null, roles: [] };
    else if (action === 'unsay') net.send('CLAIM', { role: null });
    else if (action === 'cancel') draft = null;
    else if (action === 'say') {
      const { role, target: to, roles } = draft;
      if (net.send('CLAIM', ['seer', 'thief'].includes(role) ? { role, target: to === 'none' ? null : Number(to), roles } : { role })) draft = null;
    }
    draw();
  });
}
