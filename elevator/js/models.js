/**
 * キャラクターと金塊の形。モデルのファイルは使わず、すべてコードで作る。
 * 正面は +z。足元が y=0、頭のてっぺんがおよそ y=1.5。
 */
import {
  CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, MathUtils, Mesh,
  MeshStandardMaterial, RoundedBoxGeometry, SphereGeometry, TorusGeometry, Vector2,
} from '../../static/js/vendor/three.js';
import { castOf } from './cast.js';

export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const rand = (a, b) => a + Math.random() * (b - a);

const materials = new Map();
/** 同じ色と質感の素材は使い回す。 */
export function paint(color, { rough = 0.62, metal = 0, glow = 0 } = {}) {
  const key = [color, rough, metal, glow].join();
  if (!materials.has(key)) {
    materials.set(key, new MeshStandardMaterial({
      color, roughness: rough, metalness: metal, side: DoubleSide,
      emissive: glow ? new Color(color) : new Color(0), emissiveIntensity: glow,
    }));
  }
  return materials.get(key);
}
export const GOLD = () => paint('#ffb300', { rough: 0.38, metal: 0.35, glow: 0.04 });
const INK = () => paint('#21181c', { rough: 0.25 });
const WHITE = () => paint('#fff9ee');

function add(parent, geometry, material, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const ball = (r) => new SphereGeometry(r, 28, 20);
const both = (fn) => [-1, 1].map(fn);

/* ---------- 金塊 ---------- */

const BAR = { w: 0.62, h: 0.13, d: 0.3 };
let barGeometry = null;
export function goldBar() {
  if (!barGeometry) {
    barGeometry = new RoundedBoxGeometry(BAR.w, BAR.h, BAR.d, 3, 0.025);
    const p = barGeometry.attributes.position; // 上をすぼめて、のべ棒の形にする
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * 0.88, p.getY(i), p.getZ(i) * 0.76);
    barGeometry.computeVertexNormals();
  }
  const mesh = new Mesh(barGeometry, GOLD());
  mesh.castShadow = true;
  return mesh;
}

/** 頭の上に積んだ金塊。中身を見せたくないときは布をかぶせる。 */
export class Load {
  constructor() {
    this.group = new Group();
    this.bars = [];
    this.sway = 0;
    this.cover = new Group();
    const cloth = paint('#e8412f', { rough: 0.85 });
    const profile = [[0, 0.78], [0.18, 0.76], [0.34, 0.66], [0.4, 0.42], [0.42, 0.18], [0.5, 0]];
    add(this.cover, new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 28), cloth);
    add(this.cover, ball(0.075), GOLD(), [0, 0.82, 0]);
    this.cover.visible = false;
    this.group.add(this.cover);
    this.coverSize = 0;
    this.covered = false;
  }

  get height() { return this.covered ? 0.9 : this.bars.length * BAR.h; }

  /** 本数を合わせる。増えた分は上から落ちてくる。 */
  set(count, { drop = true } = {}) {
    while (this.bars.length > count) this.group.remove(this.bars.pop().mesh);
    for (let added = 0; this.bars.length < count; added++) {
      const i = this.bars.length;
      const mesh = goldBar();
      mesh.rotation.y = rand(-0.16, 0.16);
      this.group.add(mesh);
      this.bars.push({ mesh, y: drop ? (i + 1) * BAR.h + 0.7 + added * 0.45 : (i + 0.5) * BAR.h, v: 0, x: rand(-0.025, 0.025) });
    }
  }

  setCovered(on, { animate = true } = {}) {
    this.covered = on;
    if (!animate) this.coverSize = on ? 1 : 0;
  }

  /** wobble: 体の揺れ。上の段ほど大きくずれて、崩れそうに見せる。 */
  update(dt, t, wobble = 0) {
    this.sway = damp(this.sway, wobble, 5, dt);
    this.bars.forEach((bar, i) => {
      const rest = (i + 0.5) * BAR.h;
      bar.v -= 16 * dt;
      bar.y += bar.v * dt;
      if (bar.y < rest) { bar.y = rest; bar.v = Math.abs(bar.v) > 1.2 ? -bar.v * 0.28 : 0; }
      const lean = (i / 9) ** 1.5 * (this.sway * 0.3 + Math.sin(t * 1.9) * 0.035);
      bar.mesh.position.set(bar.x + lean, bar.y, 0);
      bar.mesh.rotation.z = -lean * 0.5;
      bar.mesh.visible = !this.covered || this.coverSize < 0.5;
    });
    this.coverSize = damp(this.coverSize, this.covered ? 1 : 0, this.covered ? 14 : 20, dt);
    this.cover.visible = this.coverSize > 0.03;
    this.cover.scale.set(this.coverSize, this.coverSize, this.coverSize);
    this.cover.position.y = (1 - this.coverSize) * 1.2;
    this.cover.rotation.z = Math.sin(t * 2.3) * 0.03 + this.sway * 0.2;
  }
}

/* ---------- キャラクターごとの飾り ---------- */

/** 目と口。どのキャラクターも同じ仕組みで、驚くと大きくなる。 */
function face(who, { x = 0.17, y = 0.06, z = 0.385, r = 0.058, mouth = [0, -0.1, 0.42], material = INK(), shine = true } = {}) {
  who.eyes = both((side) => {
    const eye = new Group();
    eye.position.set(side * x, y, z);
    add(eye, ball(r), material, [0, 0, 0], [0, 0, 0], [1, 1.25, 0.6]);
    if (shine) add(eye, ball(r * 0.34), WHITE(), [r * 0.3, r * 0.5, r * 0.52]);
    who.head.add(eye);
    return eye;
  });
  who.mouth = add(who.head, ball(0.06), paint('#7c1f2c'), mouth, [0, 0, 0], [1, 0.35, 0.5]);
}

const BUILD = {
  cat(who, c) {
    const dark = paint('#d96b17');
    both((s) => {
      add(who.head, new ConeGeometry(0.16, 0.27, 4), c, [s * 0.25, 0.4, 0], [0, Math.PI / 4, -s * 0.28]);
      add(who.head, new ConeGeometry(0.09, 0.17, 4), paint('#ffd3c2'), [s * 0.245, 0.385, 0.07], [0, Math.PI / 4, -s * 0.28]);
      for (const k of [-1, 1]) add(who.head, new CapsuleGeometry(0.009, 0.2, 3, 6), WHITE(), [s * 0.38, -0.08 + k * 0.035, 0.27], [0, 0, Math.PI / 2 + s * k * 0.16]);
    });
    add(who.head, ball(0.12), WHITE(), [-0.075, -0.1, 0.36], [0, 0, 0], [1, 0.8, 0.7]);
    add(who.head, ball(0.12), WHITE(), [0.075, -0.1, 0.36], [0, 0, 0], [1, 0.8, 0.7]);
    add(who.head, ball(0.036), paint('#ff6f7d'), [0, -0.035, 0.455]);
    for (const x of [-0.1, 0, 0.1]) add(who.head, new CapsuleGeometry(0.02, 0.12, 4, 8), dark, [x, 0.33, 0.255], [-0.75, 0, x * -1.5]);
    add(who.torso, new TorusGeometry(0.23, 0.035, 10, 32), paint('#2166c9'), [0, 0.5, 0], [Math.PI / 2, 0, 0]);
    add(who.torso, ball(0.065), GOLD(), [0, 0.46, 0.25]);
    add(who.torso, new TorusGeometry(0.22, 0.05, 10, 24, Math.PI * 1.1), c, [0.18, 0.3, -0.36], [0, Math.PI / 2, 0.4]);
    face(who, { mouth: [0, -0.17, 0.42] });
  },
  pig(who, c) {
    const deep = paint('#f0608f');
    add(who.head, new CylinderGeometry(0.135, 0.15, 0.13, 28), deep, [0, -0.05, 0.43], [Math.PI / 2, 0, 0], [1.15, 1, 0.9]);
    both((s) => {
      add(who.head, ball(0.028), paint('#8d2549'), [s * 0.055, -0.05, 0.495], [0, 0, 0], [0.8, 1.3, 0.5]);
      add(who.head, new ConeGeometry(0.15, 0.24, 20), deep, [s * 0.28, 0.35, 0.08], [0.75, 0, -s * 0.5], [1, 1, 0.45]);
    });
    add(who.torso, new TorusGeometry(0.07, 0.025, 8, 20, 5), deep, [0, 0.26, -0.38]);
    face(who, { y: 0.11, x: 0.19, mouth: [0, -0.23, 0.36] });
  },
  penguin(who, c) {
    add(who.torso, ball(0.29), WHITE(), [0, 0.25, 0.11], [0, 0, 0], [0.9, 1.05, 0.95]);
    both((s) => add(who.head, ball(0.24), WHITE(), [s * 0.13, -0.02, 0.21], [0, 0, 0], [0.85, 1.05, 0.9]));
    add(who.head, new ConeGeometry(0.1, 0.2, 20), paint('#ffb020'), [0, -0.07, 0.5], [Math.PI / 2, 0, 0], [1.3, 1, 0.7]);
    add(who.head, new ConeGeometry(0.05, 0.18, 12), c, [0, 0.46, -0.04], [-0.5, 0, 0]);
    who.feet.forEach((f) => { f.children[0].material = paint('#ffb020'); });
    face(who, { x: 0.15, z: 0.41, y: 0.05, mouth: [0, -0.18, 0.4] });
  },
  frog(who, c) {
    who.head.children[0].scale.set(1.14, 0.84, 1);
    add(who.torso, ball(0.27), paint('#d8f0a3'), [0, 0.24, 0.12], [0, 0, 0], [0.9, 1, 0.9]);
    const cheek = paint('#ff9d8a');
    both((s) => {
      add(who.head, ball(0.155), c, [s * 0.23, 0.33, 0.1]);
      add(who.head, ball(0.12), WHITE(), [s * 0.235, 0.35, 0.19]);
      add(who.head, ball(0.05), cheek, [s * 0.36, -0.06, 0.28], [0, 0, 0], [1, 0.7, 0.5]);
    });
    face(who, { x: 0.235, y: 0.355, z: 0.3, mouth: [0, -0.12, 0.4] });
  },
  robot(who, c) {
    who.head.children[0].visible = false;
    who.torso.children[0].visible = false;
    const steel = paint('#a9c4cf', { rough: 0.35, metal: 0.45 });
    const dark = paint('#1d3a42', { rough: 0.2 });
    add(who.head, new RoundedBoxGeometry(0.84, 0.62, 0.66, 4, 0.13), steel, [0, 0.03, 0]);
    add(who.head, new RoundedBoxGeometry(0.66, 0.42, 0.1, 4, 0.05), dark, [0, 0.03, 0.31]);
    add(who.head, new CylinderGeometry(0.02, 0.02, 0.2, 10), steel, [0, 0.43, 0]);
    add(who.head, ball(0.07), paint('#ff4a36', { glow: 0.8 }), [0, 0.55, 0]);
    both((s) => add(who.head, new CylinderGeometry(0.11, 0.11, 0.1, 20), paint('#ff8a2a'), [s * 0.45, 0.03, 0], [0, 0, Math.PI / 2]));
    add(who.torso, new RoundedBoxGeometry(0.58, 0.56, 0.46, 4, 0.11), steel, [0, 0.27, 0]);
    add(who.torso, new RoundedBoxGeometry(0.32, 0.2, 0.06, 3, 0.025), dark, [0, 0.3, 0.22]);
    ['#ff4a36', '#ffd23a', '#5be38a'].forEach((k, i) => add(who.torso, ball(0.033), paint(k, { glow: 0.7 }), [-0.09 + i * 0.09, 0.3, 0.26]));
    face(who, { x: 0.16, y: 0.08, z: 0.36, r: 0.062, mouth: [0, -0.09, 0.36], material: paint('#7dfff0', { glow: 0.9 }), shine: false });
    who.mouth.material = who.eyes[0].children[0].material;
  },
  ghost(who, c) {
    who.head.children[0].visible = false;
    who.torso.children[0].visible = false;
    who.feet.forEach((f) => { f.visible = false; });
    const profile = [[0, 1.12], [0.2, 1.08], [0.35, 0.94], [0.42, 0.72], [0.43, 0.45], [0.46, 0.2], [0.53, -0.02]];
    const g = new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 48);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { // すそを波打たせる
      const a = Math.atan2(p.getZ(i), p.getX(i)), low = Math.max(0, 0.4 - p.getY(i)) / 0.4;
      p.setXYZ(i, p.getX(i) * (1 + Math.cos(a * 7) * 0.09 * low), p.getY(i) + Math.cos(a * 7) * 0.07 * low, p.getZ(i) * (1 + Math.cos(a * 7) * 0.09 * low));
    }
    g.computeVertexNormals();
    add(who.torso, g, c, [0, 0.02, 0]);
    both((s) => add(who.head, ball(0.055), paint('#ffb3ae'), [s * 0.25, -0.08, 0.3], [0, 0, 0], [1, 0.65, 0.4]));
    face(who, { x: 0.14, y: 0.05, z: 0.37, r: 0.07, mouth: [0, -0.12, 0.385] });
    who.mouth.scale.set(1.1, 1, 0.5);
    who.floats = true;
  },
  ninja(who, c) {
    const skin = paint('#ffd2a8');
    add(who.head, ball(0.36), skin, [0, 0.06, 0.1], [0, 0, 0], [1, 0.42, 0.95]);
    add(who.head, new TorusGeometry(0.385, 0.05, 10, 40), paint('#ff4a36'), [0, 0.24, 0], [Math.PI / 2, 0, 0], [1, 1, 1.3]);
    add(who.head, new RoundedBoxGeometry(0.24, 0.12, 0.04, 3, 0.015), paint('#d7dde0', { rough: 0.3, metal: 0.5 }), [0, 0.25, 0.42], [-0.35, 0, 0]);
    both((s) => add(who.head, new CapsuleGeometry(0.04, 0.32, 4, 8), paint('#ff4a36'), [0.08 + s * 0.08, 0.14, -0.5], [0.8 + s * 0.2, 0, s * 0.4], [1, 1, 0.4]));
    add(who.torso, new TorusGeometry(0.31, 0.045, 10, 32), paint('#ff4a36'), [0, 0.2, 0], [Math.PI / 2, 0, 0], [1, 1, 1.2]);
    both((s) => add(who.head, new CapsuleGeometry(0.014, 0.08, 4, 8), INK(), [s * 0.16, 0.155, 0.415], [0, 0, Math.PI / 2 + s * 0.3]));
    face(who, { x: 0.15, y: 0.06, z: 0.42, r: 0.05, mouth: [0, -0.02, 0.44] });
    who.mouth.scale.setScalar(0.001);
    who.quiet = true;
  },
  king(who, c) {
    const skin = paint('#ffd2a8'), fur = WHITE();
    who.head.children[0].material = skin;
    add(who.head, ball(0.3), fur, [0, -0.2, 0.17], [0, 0, 0], [1.1, 0.75, 0.85]);
    both((s) => add(who.head, ball(0.1), fur, [s * 0.09, -0.075, 0.43], [0, 0, s * 0.35], [1.25, 0.5, 0.6]));
    add(who.head, ball(0.06), paint('#ff9d7a'), [0, 0, 0.45]);
    const crown = new Group();
    crown.position.set(0, 0.34, 0);
    add(crown, new CylinderGeometry(0.29, 0.26, 0.15, 32, 1, true), GOLD());
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      add(crown, new ConeGeometry(0.08, 0.17, 4), GOLD(), [Math.sin(a) * 0.27, 0.14, Math.cos(a) * 0.27]);
      add(crown, ball(0.034), paint('#ff3b30', { glow: 0.3 }), [Math.sin(a) * 0.285, 0.01, Math.cos(a) * 0.285]);
    }
    who.head.add(crown);
    add(who.torso, new TorusGeometry(0.24, 0.085, 12, 32), fur, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
    add(who.torso, ball(0.06), GOLD(), [0, 0.42, 0.29]);
    face(who, { y: 0.09, z: 0.385, x: 0.16, mouth: [0, -0.15, 0.44] });
  },
};

/* ---------- 動き ---------- */

// arm: 肩の開き（0で下、πで真上）。squat: しゃがみ。
const POSES = {
  idle: { arm: 0.35, squat: 0 },
  walk: { arm: 0.45, squat: 0 },
  carry: { arm: 2.62, squat: 0.05 },
  strain: { arm: 2.62, squat: 0.16 },
  cheer: { arm: 2.5, squat: 0 },
  fall: { arm: 2.2, squat: 0 },
  sad: { arm: 0.12, squat: 0.14 },
};

export class Character {
  constructor(charId) {
    const cast = castOf(charId);
    const c = paint(cast.color);
    this.cast = cast;
    this.group = new Group();   // 場所と向き
    this.body = new Group();    // 弾み
    this.torso = new Group();
    this.torso.position.y = 0.13;
    const profile = [[0, 0], [0.24, 0.02], [0.33, 0.14], [0.33, 0.3], [0.27, 0.46], [0.18, 0.58], [0, 0.62]];
    add(this.torso, new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 32), c);
    this.head = new Group();
    this.head.position.y = 0.88;
    add(this.head, ball(0.43), c, [0, 0, 0], [0, 0, 0], [1.04, 0.95, 0.98]);
    this.arms = both((side) => {
      const arm = new Group();
      arm.position.set(side * 0.24, 0.46, 0.02);
      const hand = add(arm, new CapsuleGeometry(0.075, 0.26, 6, 14), c, [0, -0.2, 0]);
      hand.name = 'arm';
      this.torso.add(arm);
      return { side, arm };
    });
    this.feet = both((side) => {
      const foot = new Group();
      foot.position.set(side * 0.16, 0.08, 0.05);
      add(foot, ball(0.12), c, [0, 0, 0], [0, 0, 0], [1, 0.66, 1.35]);
      this.body.add(foot);
      return foot;
    });
    this.load = new Load();
    this.body.add(this.torso, this.head, this.load.group);
    this.group.add(this.body);
    BUILD[charId]?.(this, c);
    this.headTop = { cat: 0.42, frog: 0.47, robot: 0.62, king: 0.6, penguin: 0.5 }[charId] ?? 0.42;
    this.pose = 'idle';
    this.mood = 0;       // 0: ふつう 1: 大あわて
    this.moodTo = 0;
    this.phase = rand(0, 6);
    this.squash = 0;
    this.arm = 0.35;
    this.wobble = 0;
    this.blink = rand(1, 4);
  }

  get top() { return this.headTop + 0.88; }

  update(dt, t) {
    const p = POSES[this.pose];
    const time = t + this.phase;
    this.arm = damp(this.arm, p.arm, 11, dt);
    this.squash = damp(this.squash, p.squat, 9, dt);
    this.mood = damp(this.mood, this.moodTo, 9, dt);
    let hop = 0, roll = 0;
    if (this.pose === 'walk') { hop = Math.abs(Math.sin(time * 9)) * 0.09; roll = Math.sin(time * 9) * 0.09; }
    if (this.pose === 'cheer') hop = Math.abs(Math.sin(time * 6.5)) * 0.24;
    if (this.floats) hop += 0.09 + Math.sin(time * 2.4) * 0.05;
    const tremble = this.mood * Math.sin(time * 47) * 0.018;
    const breathe = Math.sin(time * 2.6) * 0.014;
    this.body.position.set(tremble, hop, 0);
    this.body.rotation.z = roll + this.wobble * 0.12;
    this.body.scale.set(1 + this.squash * 0.35 - breathe, 1 - this.squash + breathe, 1 + this.squash * 0.35 - breathe);
    this.head.rotation.z = Math.sin(time * 1.3) * 0.045;
    this.head.rotation.x = this.pose === 'sad' ? 0.42 : 0;
    for (const { side, arm } of this.arms) {
      const flail = this.pose === 'fall' ? Math.sin(time * 26 + side) * 0.75 : this.pose === 'walk' ? Math.sin(time * 9) * 0.35 * side : 0;
      arm.rotation.z = side * this.arm + flail;
      arm.scale.y = 1 + Math.max(0, this.arm - 1.6) * 0.55; // 持ち上げるときは少し伸ばして、頭の上まで届かせる
    }
    this.feet.forEach((foot, i) => {
      const step = this.pose === 'walk' ? Math.sin(time * 9 + i * Math.PI) : this.pose === 'fall' ? Math.sin(time * 24 + i * 3) : 0;
      foot.position.z = 0.05 + step * 0.13;
      foot.position.y = 0.08 + Math.max(0, step) * 0.08;
    });
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = rand(1.6, 5);
    const open = this.blink < 0 && this.mood < 0.3 ? 0.12 : 1 + this.mood * 0.55;
    this.eyes?.forEach((eye) => eye.scale.set(1 + this.mood * 0.35, open, 1));
    if (this.mouth && !this.quiet) {
      const wide = Math.max(this.mood, this.pose === 'cheer' ? 0.7 : 0);
      this.mouth.scale.set(1 + wide * 0.5, 0.35 + wide * 1.5, 0.5);
    }
    this.load.group.position.y = this.top + 0.02;
    this.load.update(dt, time, this.wobble + this.mood * Math.sin(time * 5) * 0.8);
  }
}

export const angleTo = (from, to, k) => from + MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) * k - Math.PI * k;
