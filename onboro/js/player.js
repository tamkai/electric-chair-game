/** スマホの操作画面。上に指示、下に自分の装置。水漏れの穴は装置の上に重なる。 */
import { saveName, savedName } from '../static/framework/kit/room.js';
import { esc, render, renderForm } from '../static/framework/kit/ui.js';
import { Holes, Panel } from './controls.js';
import { BREAK, MAX_NAME, MAX_PLAYERS, TROUBLES, ZONES } from './game.js';
import { load, play, soundButton, toggleSound } from './sound.js';
import { CHARACTERS, colorOf, crewImage } from './sub.js';
import { Tilt } from './tilt.js';
import { DIR_NAME } from './words.js';

// 選んだキャラを、次に遊ぶときも使う（保存できない端末では、毎回選ぶ）
const KEY = 'onboro-character';
const remember = (no) => { try { localStorage.setItem(KEY, no); } catch { /* 保存できなくても遊べる */ } };
const recall = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export function startPlayer({ root, connect }) {
  root.innerHTML = '<div class="bilge"></div><section class="order" aria-live="polite"></section><section class="desk"><div class="devices"></div><div class="holes"></div></section><section class="panel"><h1>つないでいます…</h1></section><div class="flash" aria-hidden="true"></div>';
  const [bilge, order, desk, panel, flash] = root.children;
  const send = (type, data) => net.send(type, data);
  const devices = new Panel(desk.firstChild, send), holes = new Holes(desk.lastChild, send);
  const tilt = new Tilt((dir) => { send('TILT', { dir }); draw(); });
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  let state = null, editing = false, seen = null, fuse = null, pressed = 0;

  root.addEventListener('pointerdown', () => tilt.ask());
  root.addEventListener('click', () => tilt.ask()); // iPhone は click でないと許可を求められないことがある
  // 長押しのメニューや、2本指の拡大で操作が途切れないように
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  desk.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  addEventListener('gesturestart', (e) => e.preventDefault());

  load(['leak', 'seal', 'horn']);

  const net = connect({
    onState(next) {
      const first = !state;
      state = next;
      root.dataset.phase = state.phase;
      root.toggleAttribute('data-won', !!state.game?.result?.won);
      const { game, me } = state, last = game?.events.at(-1)?.seq ?? 0;
      if (first || seen > last) seen = last;
      for (const e of game?.events.filter((e) => e.seq > seen) ?? []) { seen = e.seq; if (me?.aboard) happen(e); }
      draw();
    },
  });

  function happen(e) {
    const mine = e.no === state.me.no, read = e.reader === state.me.no;
    if (e.type === 'done') {
      if (mine) { devices.glow(e.control); play('good'); }
      if (read) blink('good', '伝わった！');
    }
    if (e.type === 'miss' && (mine || read)) { vibrate(200); blink('bad', mine ? `${e.name}は、あなたの担当！` : '間に合わなかった…'); }
    if (['leak', 'bighole'].includes(e.type) && mine) { vibrate([120, 60, 120]); play('leak'); }
    if (e.type === 'seal' && mine) { play('seal'); blink('good', 'ふさがった！'); }
    if (e.type === 'ready' && mine) { play('good'); vibrate(60); blink('good', 'ヨシ！'); }
    if (e.type === 'dark') { vibrate([60, 40, 60]); play('dark'); blink('bad', '停電！'); }
    if (e.type === 'flicker') { vibrate([30, 250, 30, 250, 30]); play('flicker'); }
    if (e.type === 'wrong' && mine) { devices.glow(e.control, 'oops'); vibrate(90); play('wrong'); blink('bad', 'それじゃない！'); }
    if (e.type === 'light') play('good');
    if (e.type === 'swap' && mine) { vibrate([40, 30, 40]); play('swap'); blink('bad', '名札が入れ替わった！'); }
    if (e.type === 'lesson') play('good');
    if (e.type === 'win') vibrate([0, 1400, 500]); // ためのあと、海面を突き破るときに震える
    if (e.type === 'alarm') vibrate([80, 60, 80]);
    if (e.type === 'wave') { const wet = e.wet.includes(state.me.no); vibrate(wet ? 400 : 60); blink(wet ? 'bad' : 'good', wet ? 'ずぶぬれ！' : '乗りこえた！'); }
  }

  function blink(kind, text) {
    flash.className = 'flash';
    void flash.offsetWidth;
    flash.textContent = text;
    flash.className = `flash on ${kind}`;
  }

  const say = (title, note = '', extra = '') => `<h1>${title}</h1>${note ? `<p>${note}</p>` : ''}${extra}`;
  const button = (action, label, kind = 'main') => `<button type="button" class="btn btn-${kind}" data-act="${action}">${label}</button>`;

  function draw() {
    if (!state) return;
    const { me, game, phase } = state, check = phase === 'BREAK', live = (check || phase === 'PLAY') && me?.aboard && game.mine;
    root.toggleAttribute('data-live', !!live);
    root.style.setProperty('--c', me ? colorOf(me.no) : '');
    bilge.style.height = `${live ? Math.min(100, game.water) : 0}%`;
    order.hidden = desk.hidden = !live;
    root.toggleAttribute('data-dark', !!live && game.dark);
    root.toggleAttribute('data-flicker', !!live && game.flicker);
    panel.hidden = !!live;
    if (!live) { holes.set(null); renderForm(panel, waiting()); return; }
    devices.set(`${state.voyage}:${game.zone}`, game.mine.controls, game.trouble);
    devices.check(check ? game.mine.checked : null);
    holes.set(game.mine.leak);
    if (check) drawCheck(game); else drawOrder(game);
  }

  /** 出航前の点検。区間の説明と今日の故障も、手元だけで分かるようにする。 */
  function drawCheck({ zone, mine, breakLeft, trouble }) {
    const z = ZONES[zone], left = mine.controls.length - mine.checked.length, t = TROUBLES.find((x) => x.id === trouble);
    order.className = 'order check';
    fuse = { id: 'break', end: performance.now() + breakLeft * 1000, total: BREAK };
    render(order, `<small>第${zone + 1}区間　${z.name}</small><strong>${left ? '名前を叫んで<em>全部さわる！</em>' : '点検<em>ヨシ！</em>'}</strong><small>${z.news}</small>${t ? `<small class="trouble">${t.name}　${t.text}</small>` : ''}<div class="fuse"><i></i></div>`);
  }

  function drawOrder({ wave: w, mine, practice, flicker }) {
    order.className = `order ${w ? 'wave' : ''} ${w?.dir && !w.hit ? 'known' : ''} ${mine.order?.shouted ? 'shouted' : ''}`;
    if (w) {
      fuse = w.hit ? null : { id: 'wave', end: performance.now() + w.left * 1000, total: w.total };
      const lookout = w.lookout === state.me.no, dir = tilt.works ? tilt.dir : pressed;
      const lean = tilt.works
        ? `<div class="level" data-dir="${dir}"><i></i><span>${dir ? `${DIR_NAME[dir]}に傾けている` : 'スマホを左右に傾ける'}</span></div>`
        : `<div class="lean">${[-1, 1].map((d) => `<button type="button" data-lean="${d}" aria-pressed="${dir === d}">${d < 0 ? '◀ 左' : '右 ▶'}</button>`).join('')}</div>`;
      const call = lookout ? (state.solo ? `<button type="button" class="call" data-act="SHOUT">「${DIR_NAME[w.dir]}に傾けろ！」と叫ぶ</button>` : '<small>見張りはあなた！ みんなに叫べ</small>') : '';
      render(order, w.hit ? '<strong>ザッパーン！</strong>' : `<small>大波が来る！</small><strong>${w.dir ? `${w.dir < 0 ? '◀ ' : ''}${DIR_NAME[w.dir]}に傾けろ！${w.dir > 0 ? ' ▶' : ''}` : '見張りに、向きを聞け！'}</strong>${call}${lean}<div class="fuse"><i></i></div>`);
      return;
    }
    pressed = 0;
    const o = mine.order;
    if (practice && (!o || practice.reading)) { fuse = null; render(order, coach(practice, mine)); return; }
    const warn = '<small class="at" style="--c:#ffc53d">停電しそう！ 名札を見ておく</small>';
    if (!o) { fuse = null; render(order, flicker ? warn : '<small>次の指示を待っている…</small>'); return; }
    fuse = { id: o.id, end: performance.now() + o.left * 1000, total: o.total };
    // 停電のあいだだけ、だれの装置かを教える。名札が読めないので、呼ばれた人だけが手探りすればよい
    const at = o.at && (o.at === state.me.no ? 'あなた' : state.players.find((p) => p.no === o.at)?.name);
    render(order, `${at ? `<small class="at" style="--c:${colorOf(o.at)}">${esc(at)}のところ</small>` : flicker ? warn : '<small>声に出して読む</small>'}<strong>${esc(o.name)}を<em>${o.verb}</em></strong>${state.solo ? `<button type="button" class="call" data-act="SHOUT" ${o.shouted ? 'disabled' : ''}>${o.shouted ? '叫んだ！' : 'みんなに叫ぶ'}</button>` : ''}<div class="fuse"><i></i></div>`);
  }

  /** 練習中の、手元の説明。 */
  function coach({ step, reading, left }, { leak }) {
    const say = (small, big = '') => `<small>${small}</small>${big ? `<strong>${big}</strong>` : ''}`;
    if (step === 4) return say('大きい画面を見て', '準備よし！');
    if (reading) return say('大きい画面を見て', '次の練習');
    if (step === 0) return left.includes(state.me.no) ? say('下にあるのが、自分の装置', 'どれか動かす') : say('ほかの人を待っている…', 'できた！');
    if (step === 1) return say('ほかの人の声を聞いて、呼ばれたら動かす', '伝わった！');
    if (step === 2) return leak ? say('輪がいっぱいになるまで', '穴を指で押さえる') : say('ほかの人を待っている…', 'ふさがった！');
    return say('もうすぐ大波が来る');
  }

  /** 自分のキャラ。pose は 0 ほほえむ、3 びしょぬれ。 */
  const face = (pose, sheet) => `<i class="me" style="background-image:url(${crewImage(state.me.no, sheet)});background-position-x:${pose * 100 / 3}%"></i>`;

  function waiting() {
    const { me, game, phase } = state, others = state.players.filter((p) => p.online).length;
    const closed = state.host_client_id === null ? '<p class="notice">大きい画面（親機）が開いていません。</p>' : '';
    if (!me && others >= MAX_PLAYERS) return say('満員です', `乗れるのは${MAX_PLAYERS}人まで。大きい画面で応援してください。`);
    if (!me || editing) {
      return `${say('名前を書いて乗り組む', 'スマホは縦に持ち、画面の自動回転はオフに。音を出すと、もっと楽しい。')}
        <form><input name="name" maxlength="${MAX_NAME}" required autocomplete="nickname" aria-label="名前" value="${esc(me?.name ?? savedName())}">${button('join', '乗り組む').replace('type="button"', 'type="submit"')}</form>${closed}`;
    }
    if (phase === 'LOBBY') return `${say(`${esc(me.name)}、乗船！`, 'キャラを選んで、出航を待つ。')}${cast()}${try_it()}<div class="row">${button('edit', '名前を変える', 'link')}${soundButton()}</div>${closed}`;
    if (phase === 'RESULT' && me.aboard) {
      const r = game.result, t = r.titles.find((x) => x.no === me.no);
      const medal = t ? `<div class="medal"><small>あなたは</small><strong>${t.title}</strong><span>${t.text}</span></div>` : '', again = `${medal}${button('START', 'すぐもう一回')}${closed}`;
      return r.won ? `<button type="button" class="hop" data-act="CHEER">${face(0, 'b')}<b>タップで飛びはねる！</b></button>${say('海面に出た！')}<div class="after">${again}</div>` : `${face(3)}${say('沈没…')}${again}`;
    }
    if (game?.practice) return say('いまは練習中', '本番から乗り組みます。');
    return say('次の区間から乗り組みます', '大きい画面で応援してください。');
  }

  /** キャラ選び。ほかの人が使っているものは、名前を出して選べなくする。 */
  const cast = () => `<div class="cast" role="group" aria-label="キャラ">${CHARACTERS.map((name, i) => {
    const no = i + 1, by = state.players.find((p) => p.no === no && p.online), mine = no === state.me.no;
    return `<button type="button" data-pick="${no}" aria-pressed="${mine}" style="--c:${colorOf(no)}" ${by && !mine ? 'disabled' : ''}><i style="background-image:url(${crewImage(no)})"></i><span>${by && !mine ? esc(by.name) : name}</span></button>`;
  }).join('')}</div>`;

  const try_it = () => `<div class="level" data-dir="${tilt.dir}"><i></i><span>${tilt.works ? '縦に持ち、左右に傾けてみる。画面が回る人は、自動回転をオフに' : '傾きが使えない端末では、大波のときにボタンが出る'}</span></div>`;

  let cheered = 0;
  function cheer(b) {
    const t = performance.now();
    if (t - cheered < 350) return;
    cheered = t;
    send('CHEER');
    play('good');
    vibrate(30);
    b.firstElementChild.animate([{ translate: '0 0' }, { translate: '0 -34%', rotate: '6deg', easing: 'ease-in' }, { translate: '0 0' }], { duration: 340, easing: 'ease-out' });
  }

  let last = 0;
  (function frame(t = 0) {
    requestAnimationFrame(frame);
    holes.frame();
    root.style.setProperty('--lean', `${-tilt.angle}deg`);
    if (fuse && t - last > 60) {
      last = t;
      const left = Math.max(0, (fuse.end - performance.now()) / 1000);
      order.style.setProperty('--left', `${100 * left / fuse.total}%`);
      order.toggleAttribute('data-hurry', left < 4);
    }
  })();
  let worked = false;
  setInterval(() => { if (tilt.works !== worked) { worked = tilt.works; draw(); } }, 300);

  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = new FormData(e.target).get('name').trim();
    if (!name) return;
    saveName(name);
    editing = false;
    send('JOIN', { name, no: Number(recall()) || undefined });
  });
  root.addEventListener('pointerdown', ({ target }) => {
    const lean = target.closest('[data-lean]');
    if (!lean) return;
    pressed = Number(lean.dataset.lean);
    send('TILT', { dir: pressed });
    draw();
  });
  root.addEventListener('click', ({ target }) => {
    if (target.closest('[data-sound]')) { toggleSound(); draw(); return; }
    const pick = target.closest('[data-pick]');
    if (pick) { const no = Number(pick.dataset.pick); remember(no); send('PICK', { no }); play('good'); return; }
    const b = target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'CHEER') return cheer(b);
    if (b.dataset.act === 'edit') { editing = true; draw(); } else if (b.dataset.act !== 'join') send(b.dataset.act);
  });
}
