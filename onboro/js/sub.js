/** 潜水艦の断面図。乗組員の部屋が並び、浸水すると本当に水位が上がる。ルールは知らない。 */
import { esc } from '../static/framework/kit/ui.js';

export const COLORS = ['#ff6b4a', '#ffc53d', '#4fc3e8', '#8bd450', '#f48fb8', '#b79bff', '#ff9d3c', '#5fe0b7'];
export const colorOf = (no) => COLORS[(no - 1) % COLORS.length];

const LEFT = 372, RIGHT = 1300, FLOOR = 642, TOP = 338, BOTTOM = 668;
const HULL = 'M248 512C250 340 420 288 620 288H1080C1300 288 1410 400 1430 500C1410 622 1300 714 1080 714H620C420 714 250 690 248 512Z';
const ROOM = 'M300 508C304 372 450 334 630 334H1070C1250 334 1345 420 1362 500C1345 600 1250 668 1070 668H630C450 668 304 646 300 508Z';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const rivets = () => {
  let dots = '';
  for (let x = 440; x <= 1220; x += 52) dots += `<circle cx="${x}" cy="311" r="5"/><circle cx="${x}" cy="691" r="5"/>`;
  return dots;
};

const SCENE = `<svg viewBox="150 60 1330 760" role="img" aria-label="潜水艦の断面図">
  <defs>
    <clipPath id="inside"><path d="${ROOM}"/></clipPath>
    <linearGradient id="paint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e5603b"/><stop offset=".55" stop-color="#c43f2b"/><stop offset="1" stop-color="#7f2426"/></linearGradient>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe2a0"/><stop offset="1" stop-color="#c98c4c"/></linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fd6e0" stop-opacity=".78"/><stop offset="1" stop-color="#0c5f80" stop-opacity=".9"/></linearGradient>
    <linearGradient id="beam"><stop offset="0" stop-color="#fff3b8" stop-opacity=".55"/><stop offset="1" stop-color="#fff3b8" stop-opacity="0"/></linearGradient>
  </defs>
  <g class="tail"><g class="screw"><path d="M218 505q-34 -90 0 -96q30 10 6 96zM218 519q-34 90 0 96q30 -10 6 -96z" fill="#d9a441" stroke="#1b2a30" stroke-width="7"/></g><rect x="214" y="496" width="46" height="32" rx="8" fill="#8c6a2c" stroke="#1b2a30" stroke-width="7"/></g>
  <path class="beam" d="M1424 470L1900 330V690L1424 528Z" fill="url(#beam)"/>
  <g stroke="#1b2a30" stroke-width="8" stroke-linejoin="round">
    <path d="M850 200V118h56" fill="none" stroke-width="30" stroke-linecap="round"/><path d="M850 200V118h56" fill="none" stroke="#d9a441" stroke-width="15" stroke-linecap="round"/>
    <path d="M688 292l18 -92q4 -16 22 -16h176q18 0 22 16l18 92z" fill="url(#paint)"/>
    <circle cx="776" cy="238" r="24" fill="#ffe9a8"/><circle cx="860" cy="238" r="24" fill="#ffe9a8"/>
    <path d="M330 372L232 316l28 130z" fill="#a83328"/><path d="M330 640l-98 58 26 -128z" fill="#7f2426"/>
    <path d="${HULL}" fill="url(#paint)"/>
    <ellipse cx="1420" cy="500" rx="16" ry="34" fill="#fff3b8"/>
  </g>
  <g fill="#7a2222" opacity=".75">${rivets()}</g>
  <path d="${ROOM}" fill="url(#wall)" stroke="#1b2a30" stroke-width="8"/>
  <g clip-path="url(#inside)">
    <g fill="none" stroke="#a9713a" stroke-width="14"><path d="M300 372H1400"/><path d="M470 334v38M1010 334v38"/></g>
    <g fill="none" stroke="#7fae97" stroke-width="9"><path d="M300 398H700v-60M1400 398H880v-60"/></g>
    <rect x="280" y="${FLOOR}" width="1120" height="60" fill="#6d4726"/><path d="M280 ${FLOOR}H1400" stroke="#1b2a30" stroke-width="7"/>
    <g class="walls"></g><g class="crew"></g>
    <path class="flood" fill="url(#water)"/><path class="foam" fill="none" stroke="#e9fffb" stroke-width="7" stroke-linecap="round"/>
  </g>
  <path d="${ROOM}" fill="none" stroke="#1b2a30" stroke-width="8"/>
  <g class="patches" stroke="#1b2a30" stroke-width="6" stroke-linejoin="round">
    <g transform="rotate(-11 1180 302)"><rect x="1112" y="286" width="140" height="30" fill="#c99a5b"/><path d="M1126 301h.1M1238 301h.1" stroke-width="10" stroke-linecap="round"/></g>
    <g transform="rotate(28 470 694)"><rect x="410" y="676" width="116" height="34" rx="17" fill="#f6d7b0"/><rect x="450" y="676" width="36" height="34" fill="#e8b98a"/></g>
    <g transform="rotate(7 900 700)"><rect x="830" y="682" width="150" height="28" fill="#a87a45"/></g>
  </g>
  <g class="names"></g>
</svg>`;

/** 乗組員。手の形は class で切り替える（hold: 穴を押さえる、yell: 叫ぶ、swim: 浮く）。 */
const figure = (p) => `<g class="sailor">
    <g class="legs" stroke="#1b2a30" stroke-width="13" stroke-linecap="round"><path d="M-14 -26V-4"/><path d="M14 -26V-4"/></g>
    <path d="M-30 -26q-4 -52 30 -52t30 52z" fill="#fff8e8" stroke="#1b2a30" stroke-width="6"/>
    <path d="M-29 -44H29M-26 -58H26" stroke="${colorOf(p.no)}" stroke-width="8"/>
    <g class="arms down" fill="none" stroke="#1b2a30" stroke-width="12" stroke-linecap="round"><path d="M-28 -62q-20 14 -14 32"/><path d="M28 -62q20 14 14 32"/></g>
    <g class="arms up" fill="none" stroke="#1b2a30" stroke-width="12" stroke-linecap="round"><path d="M-26 -64q-22 -40 -8 -88"/><path d="M26 -64q22 -40 8 -88"/></g>
    <circle cy="-104" r="35" fill="#ffd9b5" stroke="#1b2a30" stroke-width="6"/>
    <path d="M-36 -112q-2 -36 36 -36t36 36q-36 -12 -72 0z" fill="${colorOf(p.no)}" stroke="#1b2a30" stroke-width="6" stroke-linejoin="round"/><circle cy="-150" r="9" fill="#fff8e8" stroke="#1b2a30" stroke-width="5"/>
    <g class="eyes" fill="#1b2a30"><circle cx="-13" cy="-102" r="5"/><circle cx="13" cy="-102" r="5"/></g>
    <path class="mouth" d="M-9 -88q9 8 18 0" fill="none" stroke="#1b2a30" stroke-width="5" stroke-linecap="round"/><ellipse class="yawp" cy="-84" rx="12" ry="11" fill="#8c1f2b" stroke="#1b2a30" stroke-width="4"/>
  </g>`;

export class SubView {
  constructor(el) {
    this.el = el;
    el.innerHTML = `<div class="rays"></div><div class="bubbles">${Array.from({ length: 22 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--s:${6 + (i * 7) % 22}px;--d:${5 + (i * 13) % 9}s;--w:${-(i * 1.7)}s"></i>`).join('')}</div><div class="fish"><i></i><i></i><i></i></div><div class="bed"></div><div class="boat">${SCENE}</div>`;
    const q = (s) => el.querySelector(s);
    Object.assign(this, { boat: q('.boat'), crew: q('.crew'), walls: q('.walls'), names: q('.names'), flood: q('.flood'), foam: q('.foam') });
    this.water = 0; this.to = 0; this.roll = 0; this.lean = 0; this.kick = 0; this.sailors = new Map();
    requestAnimationFrame((t) => this.frame(t));
  }

  /** players: [{ no, name, className }]。部屋の数は人数に合わせる。 */
  setCrew(players) {
    const key = players.map((p) => `${p.no}${p.name}`).join('|');
    if (key !== this.key) {
      this.key = key;
      const n = Math.max(1, players.length), w = (RIGHT - LEFT) / n;
      this.scale = Math.min(1.25, Math.max(0.72, w / 175));
      this.walls.innerHTML = Array.from({ length: n - 1 }, (_, i) => { const x = LEFT + w * (i + 1); return `<path d="M${x} 330V430M${x} 600V660" stroke="#1b2a30" stroke-width="16"/><path d="M${x} 330V430M${x} 600V660" stroke="#a9713a" stroke-width="6"/>`; }).join('');
      this.crew.innerHTML = players.map((p, i) => `<g class="post" data-no="${p.no}" data-x="${LEFT + w * (i + 0.5)}">
        <g class="spray" fill="none" stroke="#5fd6e0" stroke-width="13" stroke-linecap="round"><path d="M0 -300q-10 120 -66 290M0 -300q4 130 0 300M0 -300q12 120 70 290"/></g>
        <path class="crack" d="M-26 -318l14 12 -6 18 18 -8 12 20 6 -22 22 4 -14 -20 10 -16 -24 6 -12 -14 -6 18z" fill="#0d3947" stroke="#1b2a30" stroke-width="5"/>${figure(p)}</g>`).join('');
      this.names.innerHTML = players.map((p, i) => `<text x="${LEFT + w * (i + 0.5)}" y="762" text-anchor="middle" style="fill:${colorOf(p.no)}">${esc(p.name)}</text>`).join('');
      this.sailors = new Map([...this.crew.children].map((g) => [Number(g.dataset.no), g]));
    }
    for (const p of players) this.sailors.get(p.no)?.setAttribute('class', `post ${p.className ?? ''}`);
  }

  set({ water, depth, dir = 0 }) {
    this.to = water;
    this.lean = dir;
    this.el.style.setProperty('--light', (1 - depth / 3000).toFixed(3));
  }

  bump(power) { this.kick = calm ? 0 : power; }

  frame(t) {
    requestAnimationFrame((next) => this.frame(next));
    if (document.hidden) return;
    this.water += (this.to - this.water) * 0.05;
    this.roll += (this.lean * 9 - this.roll) * 0.05;
    this.kick *= 0.93;
    const s = t / 1000, sway = calm ? 0 : Math.sin(s * 0.9) * 1.3, shake = this.kick > 0.05 ? Math.sin(t * 0.09) * this.kick : 0;
    this.boat.style.transform = `translate(${shake * 7}px, ${(calm ? 0 : Math.sin(s * 1.3) * 7) + shake * 4}px) rotate(${this.roll + sway + shake * 0.7}deg)`;
    const y = BOTTOM - (BOTTOM - TOP) * Math.min(100, this.water) / 100, tilt = -(this.roll + sway) * Math.PI / 180, dry = this.water < 0.4;
    let line = '';
    for (let x = 280; x <= 1400; x += 40) line += `${line ? 'L' : 'M'}${x} ${(y + Math.tan(tilt) * (x - 840) + Math.sin(x / 70 + s * 3) * (5 + this.kick * 3)).toFixed(1)}`;
    this.flood.setAttribute('d', dry ? '' : `${line}V720H280Z`);
    this.foam.setAttribute('d', dry ? '' : line);
    // 水が胸まで来たら、立っていられずに浮く
    const floor = Math.min(FLOOR, y + 78 * (this.scale ?? 1));
    for (const g of this.sailors.values()) {
      const float = floor < FLOOR - 2, up = Math.max(floor, TOP + 150 * this.scale) + (float ? Math.sin(s * 2.4 + Number(g.dataset.no)) * 6 : 0);
      g.setAttribute('transform', `translate(${g.dataset.x} ${FLOOR})`);
      g.lastElementChild.setAttribute('transform', `translate(0 ${up - FLOOR}) scale(${this.scale}) rotate(${float ? Math.sin(s * 1.7 + Number(g.dataset.no)) * 9 : 0})`);
    }
  }
}
