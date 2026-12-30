/**
 * 棚の形を、宛先の名前へはじく動き。
 *
 * 指を上へ動かすと、向いている先の名前が光り、そこまで線が伸びる。離すと飛んでいく。
 * 名前まで運ばなくてよいので速い。離す前に指を戻せば、やめられる。送る前にひと呼吸おけるようにするため。
 */
import { shape } from './shapes.js';

const START = 8, AIM = 30; // 動かし始めとみなす距離と、ねらいが付くまでの距離（px）

export class Flick {
  constructor(panel) { this.panel = panel; this.on = null; }

  start(event, button, s, again) {
    button.setPointerCapture?.(event.pointerId);
    const box = button.getBoundingClientRect();
    this.on = { s, again, button, id: event.pointerId, x: event.clientX, y: event.clientY, home: [box.left + box.width / 2, box.top + box.height / 2], to: null, ghost: null };
    this.panel.querySelector('.picked')?.classList.remove('picked');
    button.classList.add('picked');
    this.panel.querySelector('.targets')?.classList.add('on');
  }

  /** ねらいの名前が変わったら true。 */
  move({ clientX: x, clientY: y }) {
    const { on } = this;
    if (!on) return false;
    if (!on.ghost) {
      if (Math.hypot(x - on.x, y - on.y) < START) return false;
      on.ghost = Object.assign(document.createElement('div'), { className: 'ghost', innerHTML: shape(on.s) });
      on.line = Object.assign(document.createElement('div'), { className: 'aim' });
      document.body.append(on.line, on.ghost);
      on.button.classList.add('away');
    }
    const px = on.home[0] + x - on.x, py = on.home[1] + y - on.y;
    place(on.ghost, px, py);
    const to = this.aim(x, y), changed = to !== on.to;
    if (changed) {
      on.to?.classList.remove('over');
      to?.classList.add('over');
      on.to = to;
      on.ghost.classList.toggle('ready', !!to);
    }
    on.line.hidden = !to;
    if (to) {
      const [tx, ty] = middle(to);
      on.line.style.cssText = `width:${Math.hypot(tx - px, ty - py)}px;transform:translate(${px}px,${py}px) rotate(${Math.atan2(ty - py, tx - px)}rad)`;
    }
    return changed && !!to;
  }

  /** 指が名前の列に入っていれば、いちばん近い名前。手前なら、動かした向きを列まで延ばした先の名前。 */
  aim(x, y) {
    const { on } = this, up = on.y - y;
    if (up < AIM) return null;
    const names = [...this.panel.querySelectorAll('[data-to]')].map((el) => [el, el.getBoundingClientRect()]);
    if (!names.length) return null;
    const edge = Math.max(...names.map(([, b]) => b.bottom)) - 8;
    if (y > edge) { x += ((x - on.x) / up) * (y - edge); y = edge; }
    const far = ([, b]) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
    return names.sort((a, b) => far(a) - far(b))[0][0];
  }

  /** 指を離した。ねらいが付いていれば飛ばし、なければ棚へ戻す。 */
  end(ok) {
    const { s, again, ghost, line, to, home } = this.on, sent = ok && to;
    line?.remove();
    if (ghost) {
      ghost.classList.add(sent ? 'fly' : 'back');
      place(ghost, ...(sent ? middle(to) : home), sent ? 0.35 : 1);
      setTimeout(() => ghost.remove(), 200);
    }
    this.on = null;
    return { s, again, moved: !!ghost, to: sent ? Number(to.dataset.to) : null };
  }

  stop() { if (this.on) { this.end(false); this.panel._html = null; } }
}

const middle = (el) => { const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
const place = (el, x, y, scale = 1) => { el.style.transform = `translate(${x}px,${y}px) scale(${scale})`; };
