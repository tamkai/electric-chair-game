/** 潜水艦と海の絵。乗組員が船室に並び、浸水すると本当に水位が上がる。ルールは知らない。 */
import { esc } from '../static/framework/kit/ui.js';

export const COLORS = ['#e2553f', '#f0b429', '#5bb8dc', '#8fbf45', '#ec8fa8', '#9a7bc4', '#ee8a35', '#3fae9c'];
export const CHARACTERS = ['カワウソ', 'ペンギン', 'アザラシ', 'カエル', 'ブタ', 'タコ', 'タヌキ', 'カメ'];
export const colorOf = (no) => COLORS[(no - 1) % COLORS.length];
const img = (name) => new URL(`../img/${name}.webp`, import.meta.url).href;
/** 1枚に4ポーズ。a: ほほえむ、叫ぶ、穴を押さえる、びしょぬれ。b: 大喜び、うれし泣き、得意げ、大あわて。 */
export const crewImage = (no, sheet = '') => img(`crew-${(no - 1) % 8 + 1}${sheet}`);
const POSES = [['hold', 2], ['leaking', 1], ['yell', 1], ['gloom', 3], ['proud', 6], ['panic', 7]]; // 上ほど優先。どれでもなければ 0
const poseOf = (name = '') => POSES.find(([c]) => name.split(' ').includes(c))?.[1] ?? 0;

// 絵（img/sub.webp、1536x1024）の中の船室の位置
const CABIN = { left: 213, right: 1347, top: 445, bottom: 785, round: 96, floor: 778 };
const TALL = 290, WIDE = TALL * 288 / 444; // 乗組員の1コマ
// 海面に出たあと、乗組員が立つ甲板。船体の上のふちの高さ（司令塔をよけた左右）
const DECK = [[300, 334], [380, 304], [440, 291], [500, 286], [620, 280], [690, 296], [1060, 296], [1160, 298], [1220, 315], [1290, 348]];
const deckY = (x) => { const i = Math.max(1, DECK.findIndex(([a]) => a >= x)), [[a, p], [b, q]] = [DECK[i - 1], DECK[i]]; return p + (q - p) * (x - a) / (b - a); };
const deckX = (i, n) => { const left = Math.ceil(n * 0.6), [a, b, k, m] = i < left ? [300, 690, i, left] : [1075, 1285, i - left, n - left]; return a + (b - a) * (k + 0.5) / m; };
const ON_DECK = 0.86;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const SCENE = `<svg viewBox="-20 10 1580 1010" role="img" aria-label="潜水艦の中の様子">
  <defs>
    <clipPath id="cabin"><rect x="${CABIN.left}" y="${CABIN.top}" width="${CABIN.right - CABIN.left}" height="${CABIN.bottom - CABIN.top}" rx="${CABIN.round}"/></clipPath>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd0d2" stop-opacity=".68"/><stop offset="1" stop-color="#1c6a84" stop-opacity=".86"/></linearGradient>
    <linearGradient id="beam"><stop offset="0" stop-color="#fff0b0" stop-opacity=".6"/><stop offset="1" stop-color="#fff0b0" stop-opacity="0"/></linearGradient>
  </defs>
  <path class="beam" d="M1500 480L2050 330V800L1500 650Z" fill="url(#beam)"/>
  <g class="deck"></g>
  <image href="${img('sub')}" width="1536" height="1024"/>
  <g clip-path="url(#cabin)"><g class="crew"></g><path class="flood back" fill="#4aa9b8" opacity=".35"/><path class="flood" fill="url(#water)"/><path class="foam" fill="none" stroke="#fbf6e4" stroke-width="7" stroke-linecap="round" stroke-dasharray="70 9 26 12"/></g>
  <g class="names"></g>
</svg>`;

const figure = (p, poses) => `<g class="sailor">${poses.map((i) => `<svg class="pose p${i}" x="${-WIDE / 2}" y="${-TALL}" width="${WIDE}" height="${TALL}" viewBox="${288 * (i % 4)} 0 288 444"><image href="${crewImage(p.no, i < 4 ? '' : 'b')}" width="1152" height="444"/></svg>`).join('')}</g>`;
const RIP = `<image href="${img('hole')}" x="-40" y="-40" width="80" height="80"/>`;

export class SubView {
  constructor(el) {
    this.el = el;
    el.innerHTML = `<div class="layers">${['deep', 'mid', 'top', 'sky'].map((n) => `<img alt="" src="${img(`sea-${n}`)}">`).join('')}</div><div class="bubbles">${Array.from({ length: 18 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--s:${8 + (i * 7) % 20}px;--d:${6 + (i * 13) % 9}s;--w:${-(i * 1.7)}s"></i>`).join('')}</div><div class="splash"><img alt="" src="${img('splash')}"></div><div class="boat">${SCENE}</div><svg class="tide" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true"><path d="M0 34Q50 4 100 30T200 30T300 30T400 30T500 30T600 30T700 30T800 30T900 30T1000 30T1100 30T1200 30V200H0Z"/></svg>`;
    const q = (s) => el.querySelector(s);
    Object.assign(this, { boat: q('.boat'), crew: q('.crew'), deck: q('.deck'), names: q('.names'), floods: el.querySelectorAll('.flood'), foam: q('.foam'), layers: q('.layers').children });
    this.water = 0; this.to = 0; this.roll = 0; this.lean = 0; this.kick = 0; this.sailors = new Map(); this.jumps = new Map();
    requestAnimationFrame((t) => this.frame(t));
  }

  /** players: [{ no, name, className }]。人数で並ぶ間隔が変わる。 */
  setCrew(players) {
    const key = players.map((p) => `${p.no}${p.name}`).join('|');
    if (key !== this.key) {
      this.key = key;
      const n = Math.max(1, players.length), left = CABIN.left + 24, w = (CABIN.right - CABIN.left - 48) / n;
      this.scale = Math.min(1, Math.max(0.88, w / 180));
      const x = (i) => left + w * (i + 0.5);
      this.crew.innerHTML = players.map((p, i) => `<g class="post" data-no="${p.no}" data-x="${x(i)}">${figure(p, [0, 1, 2, 3, 6, 7])}
        <g class="gash" transform="translate(0 ${-TALL * this.scale + 8})"><g class="spray" fill="none" stroke="#a8e2e2" stroke-width="12" stroke-linecap="round"><path d="M0 0q-20 70 -84 250M0 0q-6 90 -26 270M0 0q8 90 30 270M0 0q20 70 88 250"/></g><g class="crack">${RIP}</g></g></g>`).join('');
      this.deck.innerHTML = players.map((p, i) => { const at = deckX(i, n); return `<g data-no="${p.no}" data-x="${at}" data-y="${deckY(at) + 24}">${figure(p, [4, 5])}</g>`; }).join('');
      this.names.innerHTML = players.map((p, i) => `<text x="${x(i)}" y="992" text-anchor="middle" style="fill:${colorOf(p.no)};font-size:${Math.min(44, (w - 12) / Math.max(1, [...p.name].length))}px">${esc(p.name)}</text>`).join('');
      this.sailors = new Map([...this.crew.children].map((g) => [Number(g.dataset.no), g]));
    }
    for (const p of players) {
      const g = this.sailors.get(p.no);
      g?.setAttribute('class', `post ${p.className ?? ''}`);
      g?.setAttribute('data-pose', poseOf(p.className));
    }
  }

  set({ water, depth, dir = 0 }) {
    this.to = water;
    this.lean = dir;
    const up = 1 - depth / 3000;
    this.layers[1].style.opacity = smooth(0.27, 0.36, up);
    this.layers[2].style.opacity = smooth(0.6, 0.7, up);
    this.el.style.setProperty('--dark', (1 - smooth(0.2, 0.6, up)).toFixed(2));
  }

  /** 甲板の上で高く跳ねる。 */
  jump(no) { this.jumps.set(no, performance.now()); }

  bump(power) { this.kick = calm ? 0 : power; }

  frame(t) {
    requestAnimationFrame((next) => this.frame(next));
    if (document.hidden) return;
    this.water += (this.to - this.water) * 0.05;
    this.roll += (this.lean * 9 - this.roll) * 0.05;
    this.kick *= 0.93;
    const s = t / 1000, sway = calm ? 0 : Math.sin(s * 0.9) * 1.3, shake = this.kick > 0.05 ? Math.sin(t * 0.09) * this.kick : 0;
    this.boat.style.transform = `translate(${shake * 7}px, ${(calm ? 0 : Math.sin(s * 1.3) * 7) + shake * 4}px) rotate(${this.roll + sway + shake * 0.7}deg)`;
    const y = CABIN.bottom - (CABIN.bottom - CABIN.top) * Math.min(100, this.water) / 100, tilt = Math.tan(-(this.roll + sway) * Math.PI / 180), dry = this.water < 0.4;
    const surface = (rise, speed) => {
      let line = '';
      for (let x = 190; x <= 1370; x += 36) line += `${line ? 'L' : 'M'}${x} ${(y - rise + tilt * (x - 780) + Math.sin(x / 62 + s * speed) * (6 + this.kick * 4)).toFixed(1)}`;
      return line;
    };
    for (const g of this.deck.children) {
      const no = Number(g.dataset.no), since = (t - (this.jumps.get(no) ?? -1e9)) / 520, big = since < 1 ? Math.sin(Math.max(0, since) * Math.PI) : 0;
      const hop = Math.abs(Math.sin(s * 4.6 + no * 1.3));
      g.dataset.pose = big || Math.sin(s * 0.9 + no * 2.1) < 0.6 ? 4 : 5;
      g.setAttribute('transform', `translate(${g.dataset.x} ${g.dataset.y - (calm ? 0 : hop * 26) - big * 120}) rotate(${calm ? 0 : Math.sin(s * 4.6 + no * 1.3) * 5}) scale(${ON_DECK})`);
    }
    const front = surface(0, 3);
    this.floods[0].setAttribute('d', dry ? '' : `${surface(9, -2.2)}V820H190Z`);
    this.floods[1].setAttribute('d', dry ? '' : `${front}V820H190Z`);
    this.foam.setAttribute('d', dry ? '' : front);
    // 水が胸まで来たら、立っていられずに浮く
    const size = this.scale ?? 1, up = Math.max(CABIN.top + 250 * size, Math.min(CABIN.floor, y + 150 * size)), float = up < CABIN.floor - 2;
    for (const g of this.sailors.values()) {
      const no = Number(g.dataset.no), hop = g.classList.contains('yell') && !float ? Math.abs(Math.sin(s * 9)) * 10 : 0;
      const breath = 1 + Math.sin(s * 2.6 + no) * 0.012;
      g.setAttribute('transform', `translate(${g.dataset.x} ${CABIN.floor})`);
      const holding = g.classList.contains('hold');
      g.firstElementChild.setAttribute('transform', `translate(0 ${holding ? 0 : up - CABIN.floor - hop + (float ? Math.sin(s * 2.4 + no) * 6 : 0)}) rotate(${float && !holding ? Math.sin(s * 1.7 + no) * 8 : 0}) scale(${size} ${size * breath})`);
    }
  }
}
