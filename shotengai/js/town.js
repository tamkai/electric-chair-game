/**
 * 真ん中に置いた iPad に映す、商店街の3Dの盤面。ルールは知らず、言われたとおりに見せるだけ。
 * 真上に近い目線なので、どの席からも見える。table=true で、文字がそれぞれの席を向く。
 */
import {
  BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry,
  RoundedBoxGeometry, SRGBColorSpace, SphereGeometry, TorusGeometry, Vector3,
} from '../static/framework/kit/3d/three.js';
import { View, damp, rand } from '../static/framework/kit/3d/view.js';
import { BOARD, LOTS, STREETS, streetLots } from './rules.js';
import { CAST, face } from './faces.js';

const T = 2.2, LANE = 2.95, FONT = '"M PLUS Rounded 1c", sans-serif';
const PAD = ['#ffc2d4', '#c5e59a', '#a9dcf5', '#ffcf94'], DEEP = ['#c4245c', '#4b7d12', '#0b6c9c', '#b45309'];
const mats = new Map();
const mat = (color, o = {}) => { const k = color + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new MeshStandardMaterial({ color, roughness: 0.75, ...o })); return mats.get(k); };
const glow = mat('#ffcf6b', { emissive: '#ff9d2e', emissiveIntensity: 0.3 }), lampRed = mat('#e5202e', { emissive: '#ff2a12', emissiveIntensity: 0.25 });
const geo = new Map();
const G = (k, make) => { if (!geo.has(k)) geo.set(k, make()); return geo.get(k); };
const put = (g, geometry, material, x = 0, y = 0, z = 0) => { const m = new Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const box = (g, w, h, d, m, x, y, z) => { const o = put(g, G('box', () => new BoxGeometry(1, 1, 1)), typeof m === 'string' ? mat(m) : m, x, y, z); o.scale.set(w, h, d); return o; };
const ball = (g, r, m, x, y, z, sy = 1, sz = 1) => { const o = put(g, G('ball', () => new SphereGeometry(1, 18, 12)), typeof m === 'string' ? mat(m) : m, x, y, z); o.scale.set(r, r * sy, r * sz); return o; };
const tube = (g, r, h, m, x, y, z, top = 1) => { const o = put(g, G(`tube${top}`, () => new CylinderGeometry(top, 1, 1, 20)), typeof m === 'string' ? mat(m) : m, x, y, z); o.scale.set(r, h, r); return o; };
const cone = (g, r, h, m, x, y, z) => { const o = put(g, G('cone', () => new ConeGeometry(1, 1, 18)), mat(m), x, y, z); o.scale.set(r, h, r); return o; };
const ring = (g, r, t, m, x, y, z) => put(g, G(`ring${r},${t}`, () => new TorusGeometry(r, t, 10, 26)), typeof m === 'string' ? mat(m) : m, x, y, z);

/** 屋根にのる名物。だいたい幅1におさまる大きさ */
const GOODS = {
  だんご屋: (g) => { ['#ff9fb8', '#fff6e0', '#7fb84a'].forEach((c, i) => ball(g, 0.23, c, -0.38 + i * 0.38, 0.25, 0)); box(g, 1.5, 0.05, 0.05, '#c99a5b', 0.1, 0.25, 0); },
  だがし屋: (g) => { ball(g, 0.3, '#ff5a8a', 0, 0.3, 0); for (const k of [-1, 1]) { const c = cone(g, 0.22, 0.32, '#ffd400', k * 0.42, 0.3, 0); c.rotation.z = k * Math.PI / 2; } },
  おもちゃ屋: (g) => { tube(g, 0.42, 0.14, '#1565d8', 0, 0.34, 0); const c = cone(g, 0.42, 0.28, '#e5202e', 0, 0.14, 0); c.rotation.x = Math.PI; tube(g, 0.06, 0.3, '#ffd400', 0, 0.52, 0); },
  八百屋: (g) => { for (const x of [-0.26, 0, 0.26]) { const c = cone(g, 0.13, 0.75, '#ff7a1a', x, 0.2, 0.05); c.rotation.x = Math.PI / 2; ball(g, 0.1, '#3f9b2f', x, 0.2, -0.38); } },
  パン屋: (g) => { ball(g, 0.42, '#d98a3a', 0, 0.22, 0, 0.6, 0.7); for (const x of [-0.18, 0, 0.18]) box(g, 0.05, 0.04, 0.34, '#fbe3b4', x, 0.47 - Math.abs(x) * 0.15, 0); },
  お茶屋: (g) => { ball(g, 0.33, '#2f7d4f', 0, 0.28, 0, 0.8); ball(g, 0.07, '#ffd400', 0, 0.58, 0); const c = tube(g, 0.07, 0.36, '#2f7d4f', 0.38, 0.36, 0); c.rotation.z = -0.9; ring(g, 0.17, 0.04, '#2b2220', -0.36, 0.32, 0); },
  魚屋: (g) => { ball(g, 0.42, '#3f8fd6', 0, 0.22, 0, 0.5, 0.55); const c = cone(g, 0.24, 0.3, '#2a6cae', 0.5, 0.22, 0); c.rotation.z = Math.PI / 2; ball(g, 0.05, '#fff', -0.26, 0.36, 0.1); },
  すし屋: (g) => { ball(g, 0.42, '#fffdf4', 0, 0.16, 0, 0.45, 0.55); ball(g, 0.48, '#ff6f4e', 0, 0.32, 0, 0.3, 0.55); box(g, 0.13, 0.3, 0.56, '#1d2b22', 0, 0.28, 0); },
  氷屋: (g) => { tube(g, 0.32, 0.25, '#5ec8e8', 0, 0.13, 0, 1.2); ball(g, 0.34, '#f4fcff', 0, 0.36, 0); ball(g, 0.2, '#ff4f70', 0, 0.56, 0); },
  肉屋: (g) => { ball(g, 0.36, '#c9702e', -0.05, 0.24, 0, 0.6, 0.8); const c = tube(g, 0.06, 0.4, '#fff4df', 0.4, 0.26, 0); c.rotation.z = Math.PI / 2; ball(g, 0.1, '#fff4df', 0.6, 0.26, 0); },
  そば屋: (g) => { tube(g, 0.3, 0.26, '#b3202a', 0, 0.14, 0, 1.4); tube(g, 0.37, 0.03, '#a77a4b', 0, 0.28, 0); ball(g, 0.1, '#fff', 0.13, 0.31, 0.06, 0.4); for (const z of [-0.05, 0.05]) box(g, 1, 0.03, 0.03, '#e8c48a', 0.1, 0.34, z - 0.12); },
  喫茶店: (g) => { tube(g, 0.44, 0.05, '#fff', 0, 0.04, 0); tube(g, 0.24, 0.32, '#fff', 0, 0.22, 0, 1.25); tube(g, 0.25, 0.02, '#4a2a17', 0, 0.38, 0); ring(g, 0.13, 0.035, '#fff', 0.36, 0.24, 0); },
};

function awning(g, w, y, z, color, d = 0.42) {
  const a = new Group(); a.position.set(0, y, z); a.rotation.x = 0.5; g.add(a);
  const n = 7; for (let i = 0; i < n; i++) box(a, w / n, 0.05, d, i % 2 ? '#ffffff' : color, -w / 2 + (i + 0.5) * w / n, 0, 0);
}
/** 段階ごとの店。手前（+z）が通り側 */
function shop(name, level, color) {
  const g = new Group(), goods = new Group(); GOODS[name](goods);
  if (level === 1) {
    for (const x of [-0.62, 0.62]) for (const z of [-0.4, 0.35]) tube(g, 0.035, 0.75, '#8a5a34', x, 0.37, z);
    awning(g, 1.45, 0.8, 0, color, 1.0); box(g, 1.2, 0.32, 0.36, '#c98d53', 0, 0.16, 0.36);
    goods.scale.setScalar(0.62); goods.position.set(0, 0.32, 0.42);
  } else {
    const floors = level - 1, h = 0.62, w = 1.62, wall = ['#fff3dc', '#ffe8c4', '#fff7ea'][floors - 1];
    for (let f = 0; f < floors; f++) {
      const sw = w - f * 0.14, y = f * h; box(g, sw, h, 1.05 - f * 0.08, wall, 0, y + h / 2, -0.1);
      for (const x of f ? [-0.48, 0, 0.48] : [-0.5, 0.5]) box(g, 0.28, 0.3, 0.04, glow, x, y + 0.36, 0.44 - f * 0.04);
      if (!f) box(g, 0.36, 0.46, 0.04, '#7a4522', 0, 0.23, 0.44);
      if (f) for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) ball(g, 0.075, lampRed, x * (sw / w), y + 0.02, 0.52, 1.2);
    }
    const top = floors * h, tw = w - (floors - 1) * 0.14;
    box(g, tw + 0.14, 0.12, 1.2 - (floors - 1) * 0.08, color, 0, top + 0.06, -0.1);
    if (level === 4) { box(g, tw + 0.26, 0.05, 1.24, mat('#ffc928', { metalness: 0.35, roughness: 0.35 }), 0, top + 0.02, -0.1); }
    awning(g, w, 0.56, 0.62, color);
    goods.scale.setScalar([0.8, 1, 1.5][floors - 1]); goods.position.set(0, top + 0.12, -0.1);
  }
  g.add(goods); g.userData = { goods, spin: level === 4, level };
  return g;
}

function plate(w, h, draw, px = 128) {
  const c = document.createElement('canvas'); c.width = w * px; c.height = h * px;
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  const m = new Mesh(new PlaneGeometry(w, h), new MeshStandardMaterial({ map: t, roughness: 0.9, transparent: true })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  m.userData.draw = (...a) => { const g = c.getContext('2d'); g.setTransform(px, 0, 0, px, 0, 0); g.clearRect(0, 0, w, h); draw(g, ...a); t.needsUpdate = true; };
  return m;
}
const text = (g, s, x, y, size, color, weight = 800, max) => { g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, max); };
const round = (g, x, y, w, h, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
/** 箱の面の順 +x -x +y -y +z -z に置く目と、その目を上にする回転 */
const SIDES = [3, 4, 1, 6, 2, 5], UP = { 1: [0, 0], 6: [Math.PI, 0], 2: [-Math.PI / 2, 0], 5: [Math.PI / 2, 0], 3: [0, Math.PI / 2], 4: [0, -Math.PI / 2] };
function die() {
  const ms = SIDES.map((n) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fffdf5'; g.fillRect(0, 0, 128, 128); g.fillStyle = n === 1 ? '#e5202e' : '#1d1917'; for (const [x, y] of PIPS[n]) { g.beginPath(); g.arc(64 + x * 33, 64 + y * 33, n === 1 ? 24 : 13, 0, 7); g.fill(); } const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return new MeshStandardMaterial({ map: t, roughness: 0.35 }); });
  const m = new Mesh(new RoundedBoxGeometry(0.95, 0.95, 0.95, 3, 0.12), ms); m.castShadow = true; m.visible = false; return m;
}

export const SKY = [
  { bg: '#8ccf9b', sun: '#fff3d6', power: 1.7, env: 0.4, lamp: 0.2, lawn: '#6fae5c', pave: '#f3dfbd' },
  { bg: '#d9774f', sun: '#ffb066', power: 1.8, env: 0.42, lamp: 0.9, lawn: '#9fa85a', pave: '#f0bf8f' },
  { bg: '#1c2350', sun: '#7f95ff', power: 0.75, env: 0.24, lamp: 2.2, lawn: '#33507a', pave: '#7a78a8' },
];

export class Town extends View {
  static get dusk() { return SKY[1]; }
  constructor(host) {
    super(host, { background: SKY[0].bg, fov: 32 });
    this.table = false; this.focus = null; this.poster = false; this.sky = { ...SKY[0], c: ['bg', 'sun', 'lawn', 'pave'].reduce((o, k) => ({ ...o, [k]: new Color(SKY[0][k]) }), {}) }; this.want = SKY[0];
    this.key.position.set(5, 12, 4); this.key.shadow.mapSize.set(1536, 1536);
    Object.assign(this.key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 }); this.key.shadow.camera.updateProjectionMatrix(); this.key.shadow.bias = -0.0008; this.key.shadow.normalBias = 0.03;
    this.moving = []; this.shops = {}; this.tiles = []; this.arcades = {}; this.marks = [];
    this.build();
    this.start();
  }
  spot(i) { // マスの中心と、通り側を中心に向ける回転
    const side = Math.floor(i / 4), j = i % 4, a = 2 * T, k = j * T;
    return [[a - k, a, Math.PI], [-a, a - k, Math.PI / 2], [-a + k, -a, 0], [a, -a + k, -Math.PI / 2]][side];
  }
  /** マスの前の道。角だけ少し外に出して、となりの店と重ならないようにする */
  lane(i) { const m = i % 4 ? LANE : LANE + 0.45, c = (v) => Math.max(-m, Math.min(m, v)), [x, z] = this.spot(i); return [c(x), c(z)]; }
  /** こまの立つ位置 */
  stand(i, p = 0) {
    const [x, z] = this.lane(i), off = [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]][p];
    return new Vector3(x + off[0], 0.1, z + off[1]);
  }
  build() {
    const s = this.scene;
    this.lawn = new MeshStandardMaterial({ color: SKY[0].lawn, roughness: 1 }); this.pave = new MeshStandardMaterial({ color: SKY[0].pave, roughness: 0.95 });
    const lawn = new Mesh(new PlaneGeometry(60, 60), this.lawn); lawn.rotation.x = -Math.PI / 2; lawn.position.y = -0.12; lawn.receiveShadow = true; s.add(lawn);
    const base = new Mesh(new RoundedBoxGeometry(5 * T + 0.5, 0.12, 5 * T + 0.5, 2, 0.05), this.pave); base.position.y = -0.06; base.receiveShadow = true; s.add(base);
    // 真ん中の広場
    const road = plate(7, 7, (g) => { round(g, 0.05, 0.05, 6.9, 6.9, 0.4, '#e9a27e'); g.strokeStyle = '#ffffff66'; g.lineWidth = 0.03; for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo(0.05, i * 0.3); g.lineTo(6.95, i * 0.3); g.stroke(); } for (let r = 0; r < 24; r++) for (let i = 0; i < 12; i++) { const x = i * 0.6 + (r % 2) * 0.3; g.beginPath(); g.moveTo(x, r * 0.3); g.lineTo(x, (r + 1) * 0.3); g.stroke(); } round(g, 1.15, 1.15, 4.7, 4.7, 0.5, '#fff2d2'); });
    road.position.y = 0.012; road.userData.draw(); s.add(road);
    for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, r = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), d = rand(6.6, 8.6) / r, x = Math.cos(a) * d, z = Math.sin(a) * d, h = rand(0.7, 1.25); tube(s, 0.09, 0.5, '#8a5a34', x, 0.1, z); ball(s, 0.5 * h, i % 5 === 0 ? '#f7a1b5' : i % 3 ? '#4f9a49' : '#6fb352', x, 0.55 + 0.2 * h, z, 1.05); }
    BOARD.forEach((b, i) => {
      const [x, z, r] = this.spot(i), g = new Group(); g.position.set(x, 0, z); s.add(g);
      if (b.kind === 'lot') {
        g.rotation.y = r;
        const pad = box(g, T - 0.08, 0.06, T - 0.08, mat(PAD[b.street]), 0, 0.0, 0);
        const rope = new Group(); g.add(rope); for (const px of [-0.7, 0.7]) for (const pz of [-0.8, 0.1]) tube(rope, 0.04, 0.35, '#fff', px, 0.2, pz); for (const pz of [-0.8, 0.1]) box(rope, 1.4, 0.03, 0.03, '#e5202e', 0, 0.32, pz); for (const px of [-0.7, 0.7]) box(rope, 0.03, 0.03, 0.9, '#e5202e', px, 0.32, -0.35);
        const label = plate(2.0, 0.62, (c, d) => { round(c, 0.02, 0.02, 1.96, 0.58, 0.12, d.color || '#ffffff'); text(c, b.name, 1.0, 0.21, 0.27, d.color ? '#fff' : DEEP[b.street], 900, 1.85); text(c, d.note, 1.0, 0.45, 0.2, d.color ? '#fff' : '#1d1917', 800, 1.85); });
        label.position.set(0, 0.05, 0.74); g.add(label);
        // 左右の列は、ひとり用の向きだと横書きが入らないので、縦書きの札にする
        const tall = plate(0.64, 2.0, (c, d) => { round(c, 0.02, 0.02, 0.6, 1.96, 0.12, d.color || '#ffffff'); const n = [...b.name], h = Math.min(0.36, 1.4 / n.length); n.forEach((ch, k) => text(c, ch === 'ー' ? '｜' : ch, 0.32, 0.26 + k * h, 0.31, d.color ? '#fff' : DEEP[b.street], 900)); text(c, d.note.replace(/^\S+ /, ''), 0.32, 1.78, 0.21, d.color ? '#fff' : '#1d1917', 900, 0.54); });
        tall.position.set(0, 0.05, 0.74); tall.rotation.z = -r; g.add(tall); this.tiles[i] = { g, label, tall, rope, pad, r };
      } else {
        box(g, T - 0.08, 0.06, T - 0.08, '#fff6e2', 0, 0, 0);
        const c = new Group(), sx = Math.sign(x), sz = Math.sign(z); c.position.set(sx * 0.15, 0, sz * 0.15 - 0.2); g.add(c); this.corner(c, b.kind);
        const label = plate(2.0, 0.5, (t) => { round(t, 0.02, 0.02, 1.96, 0.46, 0.12, '#1d1917'); text(t, b.name, 1.0, 0.26, 0.3, '#ffd400', 900); }); label.position.set(0, 0.05, 0.78); label.userData.draw(); g.add(label); this.tiles[i] = { g, label, r: 0, corner: true };
      }
    });
    this.pawns = CAST.map((c, p) => {
      const g = new Group(); g.position.copy(this.stand(0, p)); s.add(g);
      tube(g, 0.4, 0.16, c.color, 0, 0.08, 0); tube(g, 0.36, 0.05, '#fff', 0, 0.18, 0);
      const f = plate(0.72, 0.72, (x, img) => { x.save(); x.beginPath(); x.arc(0.36, 0.36, 0.35, 0, 7); x.clip(); x.drawImage(img, 0, 0, 0.72, 0.72); x.restore(); }, 256); f.position.y = 0.212; g.add(f);
      const img = new Image(); img.onload = () => f.userData.draw(img); img.src = `data:image/svg+xml,${encodeURIComponent(face(p, 'happy'))}`;
      g.visible = false; return g;
    });
    this.dice = [die(), die()]; s.add(...this.dice);
    this.ringMat = new MeshStandardMaterial({ color: '#ffd400', emissive: '#ffb300', emissiveIntensity: 0.9 });
    for (let i = 0; i < 6; i++) { const m = new Mesh(new TorusGeometry(0.46, 0.08, 8, 32), this.ringMat); m.rotation.x = Math.PI / 2; m.visible = false; s.add(m); this.marks.push(m); }
  }
  corner(c, kind) {
    if (kind === 'station') { box(c, 1.5, 0.7, 0.8, '#fff3dc', 0, 0.35, -0.2); box(c, 1.7, 0.12, 1.0, '#c4452d', 0, 0.76, -0.2); tube(c, 0.24, 0.08, '#fff', 0, 0.86, -0.2); box(c, 0.03, 0.02, 0.16, '#1d1917', 0, 0.91, -0.27); box(c, 0.12, 0.02, 0.03, '#1d1917', 0.05, 0.91, -0.2); }
    if (kind === 'lottery') { box(c, 1.2, 0.3, 0.6, '#e5202e', 0, 0.15, -0.1); const d = tube(c, 0.42, 0.5, '#ffd400', 0, 0.7, -0.2, 1); d.rotation.z = Math.PI / 2; this.drum = d; ball(c, 0.1, '#fff', 0.45, 0.35, 0.25); ball(c, 0.1, '#ff5a8a', 0.2, 0.35, 0.28); }
    if (kind === 'gossip') { tube(c, 0.42, 0.4, '#a9a39a', 0, 0.2, -0.1); tube(c, 0.33, 0.02, '#2a6cae', 0, 0.41, -0.1); for (const x of [-0.5, 0.5]) box(c, 0.07, 1.0, 0.07, '#8a5a34', x, 0.5, -0.1); box(c, 1.3, 0.08, 0.7, '#6f4527', 0, 1.02, -0.1); }
    if (kind === 'shrine') { for (const x of [-0.5, 0.5]) tube(c, 0.08, 1.0, '#e5402e', x, 0.5, -0.1); box(c, 1.55, 0.12, 0.18, '#e5402e', 0, 1.03, -0.1); box(c, 1.2, 0.08, 0.1, '#e5402e', 0, 0.8, -0.1); box(c, 1.62, 0.06, 0.24, '#1d1917', 0, 1.12, -0.1); }
  }

  turnLabels() {
    for (const t of this.tiles) { // ひとり用は手前向き、テーブル用は外側の席向き
      const to = t.corner ? 0 : this.table ? Math.PI : -t.r; t.label.rotation.z = to;
      if (t.corner) continue;
      const vertical = Math.abs(Math.sin(t.r)) > 0.5 && !this.table; t.label.visible = !vertical; t.tall.visible = vertical;
    }
  }
  /** 店の様子を盤面に合わせる。look(i) は { owner, level, note } */
  sync(look, animate = true) {
    for (const i of LOTS) {
      const d = look(i), t = this.tiles[i], key = `${d.owner}/${d.level}`, had = this.shops[i];
      const note = d.note; if (t.note !== note || t.owner !== d.owner) { t.note = note; t.owner = d.owner; for (const m of [t.label, t.tall]) m.userData.draw({ color: d.owner === null ? null : CAST[d.owner].color, note }); }
      t.rope.visible = d.owner === null;
      if (had?.key === key) continue;
      if (had) t.g.remove(had.g);
      if (d.owner === null) { delete this.shops[i]; continue; }
      const g = shop(BOARD[i].name, d.level, CAST[d.owner].color); g.position.z = -0.38; t.g.add(g); this.shops[i] = { g, key, born: animate ? this.now : -9 };
    }
  }
  arcade(k, on) {
    if (!!this.arcades[k] === on) return;
    if (!on) { this.scene.remove(this.arcades[k]); delete this.arcades[k]; return; }
    const g = new Group(), [x, z, r] = this.spot(streetLots(k)[1]); g.position.set(x, 0, z); g.rotation.y = r;
    const gold = mat('#ffc928', { metalness: 0.4, roughness: 0.3, emissive: '#ff9d00', emissiveIntensity: 0.25 }), w = 3 * T;
    for (const e of [-1, 1]) { box(g, w, 0.12, 0.1, gold, 0, 0.06, e * (T / 2)); box(g, 0.1, 0.12, T, gold, e * w / 2, 0.06, 0); tube(g, 0.07, 1.7, gold, e * (w / 2), 0.85, -T / 2); }
    box(g, w, 0.05, 0.05, gold, 0, 1.68, -T / 2); for (let i = 0; i < 13; i++) ball(g, 0.13, i % 2 ? lampRed : glow, -w / 2 + (i + 0.5) * w / 13, 1.5, -T / 2, 1.2);
    this.scene.add(g); this.arcades[k] = g;
  }
  setDay(day, days) { this.want = SKY[Math.min(2, Math.floor((day - 1) / days * 3))]; }
  setPos(pos) { pos.forEach((i, p) => { this.pawns[p].visible = true; this.pawns[p].position.copy(this.stand(i, p)); }); }
  mark(list) { this.marks.forEach((m, k) => { m.visible = k < list.length; if (m.visible) { const [x, z] = this.lane(list[k]); m.position.set(x, 0.12, z); } }); }
  look3(i) { this.focus = i; }

  tween(sec, step) { return new Promise((done) => this.moving.push({ t: 0, sec, step, done })); }
  async roll(dice, speed = 1) {
    this.mark([]);
    await Promise.all(this.dice.map((d, k) => {
      const [rx, rz] = UP[dice[k]], from = new Vector3(rand(-2, 2), 4, 3), to = new Vector3(k ? 0.8 : -0.8, 0.5, rand(-0.25, 0.25)), sx = rand(8, 12), sz = rand(-9, 9); d.visible = true;
      return this.tween((0.85 + k * 0.12) / speed, (t) => { const e = 1 - (1 - t) ** 2; d.position.lerpVectors(from, to, e); d.position.y = 0.5 + Math.abs(Math.cos(t * 7.85)) * 2.6 * (1 - t) ** 1.4; const q = (1 - t) ** 1.6; d.rotation.set(rx + sx * q, 0, rz + sz * q); });
    }));
  }
  hideDice() { this.dice.forEach((d) => { d.visible = false; }); this.mark([]); }
  async walk(p, from, k, onStep, speed = 1) {
    for (let j = 1; j <= k; j++) {
      const a = this.pawns[p].position.clone(), b = this.stand((from + j) % BOARD.length, p);
      await this.tween(0.2 / speed, (t) => { this.pawns[p].position.lerpVectors(a, b, t); this.pawns[p].position.y = 0.1 + Math.sin(t * Math.PI) * 0.7; }); onStep?.(j);
    }
  }

  update(dt) {
    this.moving = this.moving.filter((m) => { m.t = Math.min(1, m.t + dt / m.sec); m.step(m.t); if (m.t >= 1) m.done(); return m.t < 1; });
    for (const s of Object.values(this.shops)) {
      const t = Math.min(1, (this.now - s.born) / 0.7), b = t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; s.g.scale.set(0.3 + 0.7 * b, Math.max(0.02, b), 0.3 + 0.7 * b);
      if (s.g.userData.spin) s.g.userData.goods.rotation.y = this.now * 0.9;
    }
    this.marks.forEach((m, i) => { m.scale.setScalar(1 + Math.sin(this.now * 6 + i) * 0.1); });
    if (this.drum) this.drum.rotation.x = this.now * 0.6;
    const k = this.sky, w = this.want; for (const n of ['bg', 'sun', 'lawn', 'pave']) k.c[n].lerp(new Color(w[n]), 1 - Math.exp(-1.5 * dt)); for (const n of ['power', 'env', 'lamp']) k[n] = damp(k[n], w[n], 1.5, dt);
    this.scene.background.copy(k.c.bg); this.key.color.copy(k.c.sun); this.key.intensity = k.power; this.scene.environmentIntensity = k.env; this.lawn.color.copy(k.c.lawn); this.pave.color.copy(k.c.pave); glow.emissiveIntensity = k.lamp; lampRed.emissiveIntensity = k.lamp;
  }
  cameraGoal() {
    if (this.poster) { const a = Math.sin(this.now * 0.12) * 0.5; return { eye: new Vector3(Math.sin(a) * 15, 13, Math.cos(a) * 15), look: new Vector3(0, 0, 0.6), rate: 1.2 }; }
    const asp = this.size ? this.size.w / this.size.h : 1, far = 23.4 / Math.min(1, asp), tilt = this.table ? 0.001 : 0.3;
    const f = this.focus === null ? null : this.stand(this.focus), look = new Vector3(f ? f.x * 0.12 : 0, 0, (f ? f.z * 0.12 : 0) - (this.table ? 0 : 0.35)), d = f ? far * 0.93 : far;
    return { eye: new Vector3(look.x, d * Math.cos(tilt), look.z + d * Math.sin(tilt)), look, rate: 3.5 };
  }
}
