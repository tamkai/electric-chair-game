/** 手元の装置。形ごとに動かし方が違う（はじく、上げ下げ、回す、連打、引く）。値はこの端末が正で、操作が済んだときだけ知らせる。 */
import { esc } from '../static/framework/kit/ui.js';
import { play } from './sound.js';

const buzz = (ms) => navigator.vibrate?.(ms);
const img = (name, x, y, w, h) => `<image href="${new URL(`../img/${name}.webp`, import.meta.url).href}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
const ART = {
  switch: `<svg viewBox="0 0 120 120"><rect x="44" y="26" width="56" height="68" rx="14" class="base"/><rect x="63" y="38" width="18" height="44" rx="9" class="slot"/><text x="20" y="34">入</text><text x="20" y="102">切</text><g class="move">${img('toggle', 42, 0, 60, 68)}</g></svg>`,
  lever: `<svg viewBox="0 0 120 120"><rect x="57" y="8" width="18" height="104" rx="9" class="slot"/><path d="M44 21H88M44 60H88M44 99H88" class="mark"/><text x="22" y="30">3</text><text x="22" y="69">2</text><text x="22" y="108">1</text><g class="move">${img('knob', 32, -19, 68, 38)}</g></svg>`,
  valve: `<svg viewBox="0 0 120 120"><g class="move">${img('valve', 6, 6, 108, 108)}</g></svg>`,
  pump: `<svg viewBox="0 0 120 120"><g class="move">${img('pump', 14, 2, 92, 76)}</g><rect x="28" y="66" width="64" height="48" rx="10" class="base"/><rect x="44" y="64" width="32" height="10" rx="5" class="slot"/></svg>`,
  rope: `<svg viewBox="0 0 120 120"><g class="move"><path d="M60 -90V8" class="cord"/>${img('rope', 20, 0, 80, 92)}</g></svg>`,
};
const STATE = { switch: ['切', '入'], valve: ['閉', '開'], lever: { 1: '1', 2: '2', 3: '3' }, pump: '連打', rope: '下に引く' };

export class Panel {
  constructor(el, send) {
    this.el = el;
    this.send = send;
  }

  /** 区間が変わったときだけ作り直す。操作の途中で消えないように。 */
  set(key, controls, trouble) {
    if (key === this.key) { this.rename(controls); return; }
    this.key = key;
    this.el.dataset.count = controls.length;
    this.el.replaceChildren(...controls.map((c) => this.make({ ...c }, trouble)));
  }

  /** 名札だけが変わったとき。 */
  rename(controls) {
    for (const c of controls) {
      const plate = this.find(c.id)?.querySelector('.plate');
      plate?.classList.toggle('moved', !!c.moved);
      if (!plate || plate.textContent === c.name) continue;
      plate.textContent = c.name;
      plate.animate?.([{ translate: '0 -60px', rotate: '-30deg' }, { translate: '0 0', rotate: '0deg' }], { duration: 450, easing: 'cubic-bezier(.2, 1.6, .4, 1)' });
    }
  }

  find(id) { return this.el.querySelector(`[data-id="${id}"]`); }

  /** 点検でさわった装置に印をつける。点検でなければ null。 */
  check(ids) { for (const el of this.el.children) { el.classList.toggle('todo', !!ids && !ids.includes(Number(el.dataset.id))); el.classList.toggle('checked', !!ids?.includes(Number(el.dataset.id))); } }

  glow(id, name = 'nice') {
    const el = this.find(id);
    if (!el) return;
    el.classList.remove('nice', 'oops');
    void el.offsetWidth;
    el.classList.add(name);
  }

  make(c, trouble) {
    const flip = trouble === 'flip' && c.kind === 'lever', TURN = trouble === 'rust' ? 600 : 300;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `device ${c.kind}`;
    el.dataset.id = c.id;
    el.innerHTML = `<span class="plate ${c.moved ? 'moved' : ''}">${esc(c.name)}</span>${flip ? ART.lever.replace('>3<', '>x<').replace('>1<', '>3<').replace('>x<', '>1<') : ART[c.kind]}<span class="state"></span>`;
    const move = el.querySelector('.move'), label = el.querySelector('.state');
    let start = null;
    const show = () => {
      label.textContent = Array.isArray(STATE[c.kind]) || c.kind === 'lever' ? STATE[c.kind][c.value] : STATE[c.kind];
      el.dataset.value = c.value;
      if (c.kind === 'switch') move.style.transform = c.value ? '' : 'translateY(120px) scaleY(-1)';
      if (c.kind === 'lever') move.style.transform = `translateY(${[99, 60, 21][(flip ? 4 - c.value : c.value) - 1]}px)`;
      if (c.kind === 'valve') move.style.transform = '';
      if (c.kind === 'pump' || c.kind === 'rope') move.style.transform = '';
    };
    const commit = (value) => { c.value = value; show(); this.send('SET', { id: c.id, value }); };
    const angle = (e) => { const r = el.querySelector('svg').getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
    const levelAt = (e) => { const r = el.querySelector('svg').getBoundingClientRect(); const v = Math.max(1, Math.min(3, 3 - Math.floor((e.clientY - r.top) / (r.height / 3)))); return flip ? 4 - v : v; };

    el.addEventListener('pointerdown', (e) => {
      if (start) return;
      el.setPointerCapture(e.pointerId);
      start = { id: e.pointerId, y: e.clientY, angle: angle(e), sum: 0, notch: 0, from: c.value };
      el.classList.add('held');
      if (!this.el.querySelector('.lit')) el.classList.add('lit'); // 停電中に照らされるのは、先にさわった1つだけ
      if (c.kind === 'switch') { play('click'); buzz(15); commit(1 - c.value); }
      if (c.kind === 'pump') { play('thump'); buzz(15); move.style.transform = 'translateY(26px)'; this.send('SET', { id: c.id, value: 1 }); }
      if (c.kind === 'lever' && levelAt(e) !== c.value) { play('tick'); c.value = levelAt(e); show(); }
    });
    el.addEventListener('pointermove', (e) => {
      if (start?.id !== e.pointerId) return;
      if (c.kind === 'lever' && levelAt(e) !== c.value) { play('tick'); buzz(10); c.value = levelAt(e); show(); }
      if (c.kind === 'rope' && !start.done) {
        const pull = Math.max(0, Math.min(46, (e.clientY - start.y) * 0.6));
        move.style.transform = `translateY(${pull}px)`;
        if (pull >= 38) { start.done = true; play('horn'); buzz(60); commit(1); move.style.transform = 'translateY(46px)'; }
      }
      if (c.kind === 'valve' && !start.done) {
        const now = angle(e), turn = ((now - start.angle + 540) % 360) - 180;
        start.angle = now;
        start.sum += turn;
        move.style.transform = `rotate(${start.sum}deg)`;
        if (Math.floor(Math.abs(start.sum) / 45) > start.notch) { start.notch++; play('tick'); buzz(8); }
        if (Math.abs(start.sum) >= TURN) { start.done = true; play('click'); buzz(40); commit(1 - c.value); }
      }
    });
    const up = (e) => {
      if (start?.id !== e.pointerId) return;
      const { from } = start;
      start = null;
      el.classList.remove('held', 'lit');
      // 途中の段で決まらないよう、レバーは指を離したときに知らせる
      if (c.kind === 'lever' && c.value !== from) { play('click'); commit(c.value); }
      show();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('keydown', (e) => {
      if (!['Enter', ' '].includes(e.key) || (e.repeat && c.kind !== 'pump')) return;
      e.preventDefault();
      play('click');
      commit(c.kind === 'lever' ? c.value % 3 + 1 : ['switch', 'valve'].includes(c.kind) ? 1 - c.value : 1);
    });
    show();
    return el;
  }
}

/** 水漏れの穴。全部を同時に押さえている指の数を知らせる。 */
export class Holes {
  constructor(el, send) { this.el = el; this.send = send; this.id = null; }

  set(leak) {
    if ((leak?.id ?? null) === this.id) { if (leak) this.sync(leak); return; }
    this.id = leak?.id ?? null;
    this.el.replaceChildren();
    this.count = 0;
    if (!leak) return;
    this.leak = leak;
    const fingers = new Map();
    const tell = () => { const n = new Set(fingers.values()).size; if (n === this.count) return; this.count = n; this.at = performance.now(); this.send('HOLD', { count: n }); };
    this.el.append(...leak.holes.map(([x, y], i) => {
      const hole = document.createElement('button');
      hole.type = 'button';
      hole.className = 'hole';
      hole.setAttribute('aria-label', '水漏れの穴。押さえ続ける');
      hole.style.cssText = `left:${x * 100}%;top:${y * 100}%`;
      hole.innerHTML = `<svg viewBox="-60 -60 120 120"><g class="jet"><path d="M0 0L-52 -40M0 0L-12 -66M0 0L40 -52M0 0L64 -4M0 0L38 46M0 0L-22 60M0 0L-62 18"/></g>${img('hole', -46, -46, 92, 92)}<ellipse class="finger" rx="25" ry="29"/><circle class="track" r="50"/><circle class="done" r="50" pathLength="100"/></svg>`;
      const let_go = (e) => { if (fingers.delete(e.pointerId)) { hole.classList.toggle('plugged', [...fingers.values()].includes(i)); tell(); } };
      hole.addEventListener('pointerdown', (e) => { hole.setPointerCapture(e.pointerId); fingers.set(e.pointerId, i); hole.classList.add('plugged'); play('thump'); buzz(20); tell(); });
      hole.addEventListener('pointermove', (e) => { // 指がずれたら水が出る
        if (!fingers.has(e.pointerId)) return;
        const r = hole.getBoundingClientRect();
        if (Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) > r.width * 0.8) let_go(e);
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) hole.addEventListener(type, let_go);
      hole.addEventListener('keydown', (e) => { if (e.key === ' ' && !e.repeat) { fingers.set('key', i); hole.classList.add('plugged'); tell(); } });
      hole.addEventListener('keyup', (e) => { if (e.key === ' ') { fingers.delete('key'); hole.classList.remove('plugged'); tell(); } });
      return hole;
    }));
    this.sync(leak);
  }

  sync(leak) { this.leak = leak; this.base = leak.done; this.at = performance.now(); }

  /** ふさがり具合の輪。サーバーの返事を待たずに進める。 */
  frame() {
    if (this.id === null) return;
    const full = this.count >= this.leak.holes.length, dt = (performance.now() - this.at) / 1000;
    const done = Math.max(0, Math.min(1, (this.base + (full ? dt : -dt * 1.5)) / this.leak.need));
    this.el.style.setProperty('--done', 100 * done);
  }
}
