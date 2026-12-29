/**
 * 電気椅子ゲームの3D舞台。
 *
 * ゲームのルールは知らない。「この椅子へ歩く」「座る」「結果を見せる」といった
 * 演出の命令だけを受け取る。命令を出すのは director.js。
 */
import {
  ACESFilmicToneMapping, AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry,
  CapsuleGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, EdgesGeometry, FogExp2, Group, HalfFloatType, LatheGeometry, LineBasicMaterial,
  LineSegments, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, Points, RingGeometry, Scene,
  ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer,
  WebGLRenderTarget, mergeGeometries, EffectComposer, RenderPass, UnrealBloomPass, OutputPass,
} from '../../framework/kit/3d/three.js';

const RING = 5;            // 椅子の輪の半径
const SEAT_HIP = 0.86;     // 座ったときの腰の高さ
const STAND_HIP = 1.2;     // 立ったときの腰の高さ
const HOME = { angle: Math.PI, radius: 2.5 }; // 待機位置（中央の手前）

const PAL = {
  night: new Color('#0b0a1c'),
  body: new Color('#141031'),
  edge: new Color('#6a3dff'),
  tube: new Color('#4fdcff'),
  tubeWarm: new Color('#d9b8ff'),
  cyan: new Color('#37e6ff'),
  pink: new Color('#ff4fd0'),
  yellow: new Color('#ffe93d'),
  red: new Color('#ff3b5c'),
};
export const PLAYER_COLORS = [PAL.cyan, PAL.pink];

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const hot = (color, k) => color.clone().multiplyScalar(k);
const smooth = (t) => t * t * (3 - 2 * t);

/** 時計と同じ並び。12が奥、6が手前。 */
const chairAngle = (n) => (n % 12) * (Math.PI / 6);
const onRing = (angle, radius, y = 0) => new Vector3(Math.sin(angle) * radius, y, -Math.cos(angle) * radius);

class Cancelled extends Error {}

/* ---------- 形 ---------- */

function box(w, h, d, x, y, z) {
  return new BoxGeometry(w, h, d).translate(x, y, z);
}

function chairGeometry() {
  const solid = [
    ...[-0.52, 0.52].flatMap((x) => [
      box(0.16, 1.16, 0.16, x, 0.58, 0.46),   // 前脚〜肘掛けの柱
      box(0.16, 2.3, 0.16, x, 1.15, -0.46),   // 後ろ脚〜背もたれの柱
      box(0.2, 0.12, 1.06, x, 1.18, 0),       // 肘掛け
    ]),
    box(0.96, 0.14, 0.96, 0, 0.7, 0),         // 座面
    box(0.9, 0.2, 0.1, 0, 2.12, -0.46),
    box(0.9, 0.2, 0.1, 0, 1.62, -0.46),
    box(0.9, 0.2, 0.1, 0, 1.12, -0.46),
  ];
  const tubes = [
    ...[-0.52, 0.52].flatMap((x) => [
      box(0.045, 0.86, 0.03, x, 0.56, 0.555),
      box(0.045, 1.7, 0.03, x, 1.36, -0.37),
      box(0.045, 1.9, 0.03, x, 1.2, -0.555),
      box(0.05, 0.03, 0.86, x, 1.25, 0),
    ]),
    box(0.72, 0.045, 0.03, 0, 0.7, 0.49),
    box(0.62, 0.05, 0.03, 0, 2.12, -0.4),
    box(0.62, 0.05, 0.03, 0, 1.62, -0.4),
    box(0.62, 0.05, 0.03, 0, 2.12, -0.52),
    box(0.62, 0.05, 0.03, 0, 1.62, -0.52),
  ];
  const edges = mergeGeometries(solid.map((g) => new EdgesGeometry(g)));
  return { solid: mergeGeometries(solid), tubes: mergeGeometries(tubes), edges };
}

/** 輪郭だけが光る素材。ロゴの線画の質感を立体で出す。 */
function rimMaterial(colorA, colorB) {
  return new ShaderMaterial({
    uniforms: {
      a: { value: colorA.clone() }, b: { value: colorB.clone() },
      base: { value: PAL.body.clone() }, zap: { value: 0 },
    },
    vertexShader: `varying vec3 n; varying vec3 v; varying float h;
      void main(){ vec4 p = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix*normal);
      v = normalize(-p.xyz); h = (modelMatrix*vec4(position,1.)).y; gl_Position = projectionMatrix*p; }`,
    fragmentShader: `uniform vec3 a; uniform vec3 b; uniform vec3 base; uniform float zap;
      varying vec3 n; varying vec3 v; varying float h;
      void main(){ float f = pow(1. - abs(dot(normalize(n), normalize(v))), 2.2);
      vec3 rim = mix(a, b, smoothstep(.2, 2.4, h));
      vec3 c = base*1.6 + rim*(.1 + f*2.3);
      c = mix(c, vec3(1.05,1.0,.5)*(1.1 - f), zap);
      gl_FragColor = vec4(c, 1.); }`,
  });
}

/* ---------- 座るキャラクター ---------- */

const POSES = {
  stand: { hip: STAND_HIP, torso: [0, 0, 0], head: [0, 0, 0], arm: [0.1, 0, 0.16], fore: [-0.25, 0, 0], thigh: [0, 0, 0.05], shin: [0, 0, 0] },
  walk: { hip: STAND_HIP, torso: [0.12, 0, 0], head: [-0.08, 0, 0], arm: [0, 0, 0.14], fore: [-0.5, 0, 0], thigh: [0, 0, 0.04], shin: [0.2, 0, 0] },
  sit: { hip: SEAT_HIP, torso: [-0.08, 0, 0], head: [0.1, 0, 0], arm: [-0.45, 0, 0.42], fore: [-1.0, 0, 0], thigh: [-1.5, 0, 0.12], shin: [1.45, 0, 0] },
  nervous: { hip: SEAT_HIP, torso: [0.22, 0, 0], head: [0.3, 0, 0], arm: [-2.35, 0, 0.5], fore: [-1.0, 0, -0.75], thigh: [-1.45, 0, 0.06], shin: [1.3, 0, 0] },
  shock: { hip: SEAT_HIP + 0.24, torso: [-0.35, 0, 0], head: [-0.5, 0, 0], arm: [-0.5, 0, 1.9], fore: [-0.5, 0, 0.5], thigh: [-1.2, 0, 0.75], shin: [0.35, 0, 0] },
  slump: { hip: SEAT_HIP - 0.02, torso: [0.62, 0, 0.12], head: [0.75, 0, 0.2], arm: [-0.5, 0, 0.1], fore: [-0.1, 0, 0], thigh: [-1.45, 0, 0.3], shin: [1.2, 0, 0] },
  cheer: { hip: STAND_HIP, torso: [-0.12, 0, 0], head: [-0.25, 0, 0], arm: [-0.2, 0, 2.6], fore: [-0.2, 0, 0.2], thigh: [0, 0, 0.18], shin: [0, 0, 0] },
};

class Sitter {
  constructor() {
    this.group = new Group();
    this.material = rimMaterial(PAL.cyan, PAL.edge);
    const mesh = (geo) => new Mesh(geo, this.material);
    const limb = (len, r) => {
      const g = new Group();
      const m = mesh(new CapsuleGeometry(r, len, 6, 14));
      m.position.y = -len / 2;
      g.add(m);
      return g;
    };
    this.hip = new Group();
    this.torso = new Group();
    const profile = [[0, -0.2], [0.2, -0.16], [0.3, 0.02], [0.31, 0.2], [0.24, 0.48], [0.17, 0.74], [0.13, 0.95], [0.1, 1.06], [0, 1.08]];
    this.torso.add(mesh(new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 28)));
    this.head = new Group();
    this.head.position.y = 1.0;
    const ring = mesh(new TorusGeometry(0.3, 0.125, 18, 44));
    ring.position.y = 0.36;
    this.head.add(ring);
    this.torso.add(this.head);
    this.arms = [-1, 1].map((side) => {
      const upper = limb(0.46, 0.085);
      const fore = limb(0.5, 0.075);
      upper.position.set(side * 0.2, 0.84, 0);
      fore.position.y = -0.48;
      upper.add(fore);
      this.torso.add(upper);
      return { side, upper, fore };
    });
    this.legs = [-1, 1].map((side) => {
      const thigh = limb(0.5, 0.115);
      const shin = limb(0.5, 0.095);
      const foot = mesh(new SphereGeometry(0.12, 16, 12).scale(1, 0.7, 1.7));
      foot.position.set(0, -0.56, 0.08);
      thigh.position.set(side * 0.15, 0, 0);
      shin.position.y = -0.54;
      shin.add(foot);
      thigh.add(shin);
      this.hip.add(thigh);
      return { side, thigh, shin };
    });
    this.hip.add(this.torso);
    this.group.add(this.hip);
    this.group.scale.setScalar(0.96);
    this.pose = 'stand';
    this.lift = 0;
    this.phase = 0;
    this.speed = 9;
    this.group.visible = false;
    this.hip.position.y = STAND_HIP;
  }

  setColor(color) {
    this.material.uniforms.a.value.copy(color);
    this.material.uniforms.b.value.copy(color).lerp(PAL.edge, 0.55);
  }

  update(dt, t) {
    const p = POSES[this.pose];
    const k = this.speed;
    const to = (obj, x, y, z) => {
      obj.rotation.x = damp(obj.rotation.x, x, k, dt);
      obj.rotation.y = damp(obj.rotation.y, y, k, dt);
      obj.rotation.z = damp(obj.rotation.z, z, k, dt);
    };
    const breathe = Math.sin(t * 2.1) * 0.025;
    let bob = 0;
    if (this.pose === 'walk') {
      this.phase += dt * 11;
      bob = Math.abs(Math.sin(this.phase)) * 0.07;
    }
    if (this.pose === 'cheer') bob = Math.abs(Math.sin(t * 7)) * 0.22;
    const shake = this.pose === 'nervous' ? Math.sin(t * 38) * 0.022 : this.pose === 'shock' ? rand(-0.16, 0.16) : 0;
    this.hip.position.y = damp(this.hip.position.y, p.hip, k, dt);
    this.hip.position.x = shake * 0.5;
    this.lift = damp(this.lift, bob, 18, dt);
    this.group.position.y = this.lift;
    to(this.torso, p.torso[0] + breathe, p.torso[1], p.torso[2] + shake);
    to(this.head, p.head[0], p.head[1] + (this.pose === 'sit' ? Math.sin(t * 0.9) * 0.4 : 0), p.head[2] + shake);
    for (const { side, upper, fore } of this.arms) {
      const swing = this.pose === 'walk' ? Math.sin(this.phase) * 0.55 * side : 0;
      to(upper, p.arm[0] + swing, 0, side * p.arm[2] + shake);
      to(fore, p.fore[0], 0, side * p.fore[2]);
    }
    for (const { side, thigh, shin } of this.legs) {
      const swing = this.pose === 'walk' ? Math.sin(this.phase) * 0.65 * -side : 0;
      to(thigh, p.thigh[0] + swing, 0, side * p.thigh[2] + shake);
      to(shin, p.shin[0] + Math.max(0, -swing) * 0.9, 0, 0);
    }
  }
}

/* ---------- 稲妻 ---------- */

class Bolt {
  constructor(color, segments = 26) {
    this.segments = segments;
    // 直交する2枚の帯で、どの角度から見ても太さが残るようにする
    const verts = (segments + 1) * 4;
    this.geometry = new BufferGeometry();
    this.positions = new BufferAttribute(new Float32Array(verts * 3), 3).setUsage(DynamicDrawUsage);
    this.geometry.setAttribute('position', this.positions);
    const index = [];
    for (let i = 0; i < segments; i++) {
      for (const o of [0, 2]) {
        const a = i * 4 + o;
        index.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      }
    }
    this.geometry.setIndex(index);
    this.mesh = new Mesh(this.geometry, new MeshBasicMaterial({
      color: hot(color, 1.7), side: DoubleSide, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.next = 0;
    this.until = 0;
  }

  /** life 秒のあいだ、from から to へ放電し続ける。 */
  fire(from, to, life, { width = 0.035, jag = 0.32, now }) {
    Object.assign(this, { from, to, width, jag, until: now + life, next: 0 });
    this.mesh.visible = true;
  }

  update(now) {
    if (!this.mesh.visible) return;
    if (now > this.until) { this.mesh.visible = false; return; }
    if (now < this.next) return;
    this.next = now + 0.055;
    const from = typeof this.from === 'function' ? this.from() : this.from;
    const to = typeof this.to === 'function' ? this.to() : this.to;
    const dir = to.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    const u = new Vector3(0, 1, 0).cross(dir);
    if (u.lengthSq() < 0.01) u.set(1, 0, 0);
    u.normalize();
    const v = dir.clone().cross(u);
    let ox = 0, oy = 0;
    for (let i = 0; i <= this.segments; i++) {
      const s = i / this.segments;
      const amp = Math.sin(Math.PI * s) * this.jag * Math.min(1, len / 3);
      ox = ox * 0.55 + rand(-1, 1) * amp;
      oy = oy * 0.55 + rand(-1, 1) * amp;
      const c = from.clone().addScaledVector(dir, s * len).addScaledVector(u, ox).addScaledVector(v, oy);
      const w = this.width * (1 - s * 0.45);
      const put = (j, axis, sign) => this.positions.setXYZ(i * 4 + j, c.x + axis.x * w * sign, c.y + axis.y * w * sign, c.z + axis.z * w * sign);
      put(0, u, 1); put(1, u, -1); put(2, v, 1); put(3, v, -1);
    }
    this.positions.needsUpdate = true;
  }
}

/* ---------- 火花・紙吹雪 ---------- */

class Sparks {
  constructor(count = 260) {
    this.count = count;
    this.pos = new BufferAttribute(new Float32Array(count * 3).fill(-99), 3).setUsage(DynamicDrawUsage);
    this.col = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.grav = new Float32Array(count);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.pos);
    geometry.setAttribute('tint', this.col);
    this.material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { size: { value: 1 } },
      vertexShader: `attribute vec3 tint; varying vec3 c; uniform float size;
        void main(){ c = tint; vec4 p = modelViewMatrix*vec4(position,1.); gl_PointSize = size/max(.5,-p.z); gl_Position = projectionMatrix*p; }`,
      fragmentShader: `varying vec3 c; void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor = vec4(c*smoothstep(.5,.1,d),1.); }`,
    });
    this.points = new Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.cursor = 0;
  }

  burst(origin, colors, n, { speed = 4, up = 3, gravity = 7, life = 1.4 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = this.cursor = (this.cursor + 1) % this.count;
      const a = rand(0, Math.PI * 2), s = rand(0.25, 1) * speed;
      this.pos.setXYZ(i, origin.x, origin.y, origin.z);
      this.vel.set([Math.cos(a) * s, rand(0.2, 1) * up, Math.sin(a) * s], i * 3);
      this.life[i] = rand(0.5, 1) * life;
      this.grav[i] = gravity;
      const c = colors[k % colors.length];
      this.col.setXYZ(i, c.r * 2, c.g * 2, c.b * 2);
    }
  }

  update(dt) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos.setY(i, -99); continue; }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      let y = this.pos.getY(i) + this.vel[i * 3 + 1] * dt;
      if (y < 0.03) { y = 0.03; this.vel[i * 3 + 1] *= -0.4; }
      this.pos.setXYZ(i, this.pos.getX(i) + this.vel[i * 3] * dt, y, this.pos.getZ(i) + this.vel[i * 3 + 2] * dt);
      if (this.life[i] < 0.4) {
        const f = Math.exp(-6 * dt);
        this.col.setXYZ(i, this.col.getX(i) * f, this.col.getY(i) * f, this.col.getZ(i) * f);
      }
    }
    this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}

/* ---------- 舞台 ---------- */

export class Stage {
  /**
   * @param {HTMLElement} host 舞台を敷く要素（position が static でないこと）
   * @param {{lite?: boolean, tilt?: number, inset?: {top: number, bottom: number}, onPick?: (n:number)=>void}} options
   *   lite: スマホ向けの軽い描画。tilt: 全景の見下ろし角（度）。
   *   inset: 文字を重ねるため全景で空けておく上下の割合（0〜1）。
   */
  constructor(host, { lite = false, tilt = 30, inset = { top: 0, bottom: 0 }, onPick = () => {} } = {}) {
    this.host = host;
    this.lite = lite;
    this.inset = inset;
    this.tilt = MathUtils.degToRad(tilt);
    this.onPick = onPick;
    this.now = 0;
    this.run = 0;
    this.dim = 1; this.dimTo = 1;
    this.shake = 0;
    this.shot = 'overview';
    this.pickable = false;
    this.sitting = null;
    this.at = { ...HOME };

    this.renderer = new WebGLRenderer({ antialias: lite, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.setClearColor(PAL.night);
    this.renderer.domElement.className = 'stage-canvas';
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    host.append(this.renderer.domElement);
    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'stage-labels';
    host.append(this.labelLayer);

    this.scene = new Scene();
    this.scene.fog = new FogExp2(PAL.night, 0.032);
    this.camera = new PerspectiveCamera(38, 1, 0.1, 120);
    this.eye = new Vector3(0, 9, 16);
    this.look = new Vector3(0, 0.5, 0);

    this.buildFloor();
    this.buildCoil();
    this.buildChairs();
    this.sitter = new Sitter();
    this.scene.add(this.sitter.group);
    this.bolts = Array.from({ length: 9 }, (_, i) => new Bolt(i % 3 === 2 ? PAL.cyan : PAL.yellow));
    this.bolts.forEach((b) => this.scene.add(b.mesh));
    this.sparks = new Sparks(lite ? 160 : 320);
    this.scene.add(this.sparks.points);

    this.composer = null;
    // ?quality=0〜2 で固定できる（端末ごとの見え方を確かめるとき用）
    const fixed = new URLSearchParams(location.search).get('quality');
    this.autoQuality = fixed === null;
    this.setQuality(fixed === null ? (lite ? 1 : 2) : MathUtils.clamp(Number(fixed) || 0, 0, 2));
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(host);
    this.resize();
    this.snapCamera();
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  dispose() {
    this.run++;
    this.renderer.setAnimationLoop(null);
    this.resizer.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }

  /* --- 組み立て --- */

  buildFloor() {
    // 夜の背景。床の縁と同じ色にして、境目が見えないようにする
    const sky = new Mesh(new SphereGeometry(60, 32, 16), new ShaderMaterial({
      side: DoubleSide, depthWrite: false,
      uniforms: { c1: { value: hot(PAL.edge, 0.13) }, c2: { value: PAL.night } },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float h; uniform vec3 c1; uniform vec3 c2; void main(){ gl_FragColor = vec4(c2*.7 + c1*exp(-abs(h)*9.)*.5, 1.); }',
    }));
    sky.renderOrder = -1;
    this.scene.add(sky);

    const floor = new Mesh(new CircleGeometry(40, 64).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true,
      uniforms: { dim: { value: 1 }, c1: { value: hot(PAL.edge, 0.3) }, c2: { value: PAL.night } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 p; uniform float dim; uniform vec3 c1; uniform vec3 c2;
        void main(){ float r = length(p); float pool = exp(-r*r/38.);
        vec3 c = c2*.7 + c1*pool*dim + c1*.2*smoothstep(8.,40.,r); gl_FragColor = vec4(c, .84 + .16*smoothstep(5.,11.,r)); }`,
    }));
    floor.renderOrder = 1;
    this.floorMat = floor.material;
    this.scene.add(floor);

    const flat = (inner, outer, color, k) => {
      const m = new Mesh(new RingGeometry(inner, outer, 128).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: hot(color, k) }));
      m.position.y = 0.012;
      m.renderOrder = 2;
      this.scene.add(m);
      return m;
    };
    this.outerRing = flat(6.55, 6.62, PAL.cyan, 1.5);
    flat(6.95, 6.97, PAL.edge, 0.9);
    this.innerRing = flat(1.32, 1.36, PAL.edge, 1.6);
  }

  buildCoil() {
    const g = new Group();
    const solid = mergeGeometries([
      new CylinderGeometry(0.95, 1.1, 0.24, 40).translate(0, 0.12, 0),
      new CylinderGeometry(0.3, 0.42, 1.0, 28).translate(0, 0.72, 0),
      new TorusGeometry(0.42, 0.16, 16, 48).rotateX(Math.PI / 2).translate(0, 1.36, 0),
    ].map((x) => x.toNonIndexed()));
    this.coilMat = rimMaterial(PAL.cyan, PAL.edge);
    g.add(new Mesh(solid, this.coilMat));
    const wraps = mergeGeometries(Array.from({ length: 6 }, (_, i) =>
      new TorusGeometry(0.41 - i * 0.016, 0.018, 6, 40).rotateX(Math.PI / 2).translate(0, 0.36 + i * 0.14, 0)));
    this.wrapMat = new MeshBasicMaterial({ color: hot(PAL.tube, 1.2) });
    g.add(new Mesh(wraps, this.wrapMat));
    this.scene.add(g);
    this.coilTop = new Vector3(0, 1.4, 0);
    this.coilCharge = 0;
  }

  buildChairs() {
    const geo = chairGeometry();
    const solidMat = new MeshBasicMaterial({ color: PAL.body });
    this.chairs = new Map();
    for (let n = 1; n <= 12; n++) {
      const angle = chairAngle(n);
      const group = new Group();
      group.position.copy(onRing(angle, RING));
      group.rotation.y = -angle;
      const scale = 0.84 + n * 0.022; // 点数の大きい椅子ほど少し大きい
      const tubeMat = new MeshBasicMaterial({ color: hot(PAL.tube, 1.5) });
      const edgeMat = new LineBasicMaterial({ color: PAL.edge });
      const make = () => {
        const g = new Group();
        g.add(new Mesh(geo.solid, solidMat), new Mesh(geo.tubes, tubeMat), new LineSegments(geo.edges, edgeMat));
        return g;
      };
      const body = make();
      const mirror = make();       // 床への映り込み。床板を半透明にして下に置く
      mirror.scale.y = -1;
      group.add(body, mirror);
      this.scene.add(group);

      const curve = new CatmullRomCurve3([
        onRing(angle, 1.05, 0.05), onRing(angle + 0.14, 2.3, 0.05), onRing(angle - 0.07, 3.5, 0.05), onRing(angle, 4.55, 0.05),
      ]);
      const cableMat = new ShaderMaterial({
        uniforms: { head: { value: -1 }, glow: { value: 0 }, live: { value: 1 }, tint: { value: PAL.tube.clone() }, base: { value: hot(PAL.edge, 0.34) } },
        vertexShader: 'varying float s; void main(){ s = uv.x; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying float s; uniform float head; uniform float glow; uniform float live; uniform vec3 tint; uniform vec3 base;
          void main(){ float d = head - s; float pulse = step(0.,d)*exp(-d*9.);
          gl_FragColor = vec4(base*(.35+.65*live) + tint*(pulse*4. + glow*2.2), 1.); }`,
      });
      const cable = new Mesh(new TubeGeometry(curve, 28, 0.035, 6), cableMat);
      cable.renderOrder = 2;
      this.scene.add(cable);

      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'chair-label';
      label.textContent = n;
      label.dataset.n = n;
      label.disabled = true;
      label.addEventListener('click', () => { if (this.pickable && !this.chairs.get(n).gone) this.onPick(n); });
      this.labelLayer.append(label);

      this.chairs.set(n, {
        n, angle, group, body, mirror, scale, tubeMat, edgeMat, cableMat, label,
        gone: false, size: 1, glow: 0, color: PAL.tube.clone(), colorTo: PAL.tube, boost: 1.5, boostTo: 1.5, rattle: 0,
      });
    }
  }

  /** 2: 発光をにじませる全部入り。1: にじみなし。0: 解像度も落とす。 */
  setQuality(q) {
    this.quality = q;
    this.slow = 0;
    this.composer?.dispose?.();
    this.composer = null;
    this.bloom = null;
    // スマホも性能が足りる限りにじみを使う。重ければ frame() が段階的に落とす
    if (q >= 1) {
      const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: q === 2 ? 4 : 0 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.62, 0.55, 0.55);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.resize();
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.size = { w, h };
    const ratio = Math.min(devicePixelRatio || 1, [1, 1.5, 2][this.quality]);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    this.sparks.material.uniforms.size.value = h * ratio * 0.11;
    this.camera.aspect = w / h;
    const shift = h * (this.inset.bottom - this.inset.top) / 2;
    if (shift) this.camera.setViewOffset(w, h, 0, shift, w, h);
    this.camera.updateProjectionMatrix();
  }

  /* --- 状態の反映（すぐ効く） --- */

  /** 残っている椅子を合わせる。animate なしなら即座に消す。 */
  setRemoved(numbers, { animate = false } = {}) {
    const gone = new Set(numbers);
    for (const c of this.chairs.values()) {
      if (c.gone === gone.has(c.n)) continue;
      c.gone = gone.has(c.n);
      if (c.gone && animate) this.sparks.burst(onRing(c.angle, RING, 1), [c.color, PAL.tubeWarm], 40, { speed: 1.4, up: 5, gravity: 2 });
      if (!animate) c.size = c.gone ? 0 : 1;
    }
  }

  setPickable(on, verb = '選ぶ') {
    this.pickable = on;
    this.labelLayer.classList.toggle('is-pickable', on);
    for (const c of this.chairs.values()) {
      c.label.disabled = !on || c.gone;
      if (on) c.label.setAttribute('aria-label', `${c.n}番のイスを${verb}`);
      else c.label.removeAttribute('aria-label');
    }
  }

  /** marks: { 番号: 'trap' | 'sit' | 'pick' } */
  setMarks(marks, color = PAL.cyan) {
    for (const c of this.chairs.values()) {
      const kind = marks[c.n];
      c.colorTo = kind === 'trap' ? PAL.yellow : kind ? color : PAL.tube;
      c.boostTo = kind ? 2.7 : Object.keys(marks).length ? 0.85 : 1.5;
      c.label.dataset.mark = kind || '';
      if (kind) c.label.style.setProperty('--mark', `#${c.colorTo.getHexString()}`);
    }
  }

  setSitter(color) {
    this.sitter.group.visible = !!color;
    if (color) this.sitter.setColor(color);
  }

  setShot(name, n = null) {
    this.shot = name;
    this.shotChair = n;
    this.labelLayer.classList.toggle('is-close', name !== 'overview');
  }

  setDim(v) { this.dimTo = v; }

  /** 進行中の演出を止める。以後の await は Cancelled で抜ける。 */
  interrupt() {
    this.run++;
    this.shake = 0;
    this.coilCharge = 0;
    this.sitter.material.uniforms.zap.value = 0;
    this.sitter.speed = 9;
    this.bolts.forEach((b) => { b.until = 0; });
    for (const c of this.chairs.values()) { c.rattle = 0; c.cableMat.uniforms.head.value = -1; c.cableMat.uniforms.glow.value = 0; }
  }

  /** 演出を走らせる。途中で interrupt されたら false。 */
  async play(sequence) {
    this.interrupt();
    const run = this.run;
    const check = () => { if (run !== this.run) throw new Cancelled(); };
    const wait = async (s) => { await new Promise((r) => setTimeout(r, s * 1000)); check(); };
    const tween = async (s, step) => {
      const start = performance.now();
      for (;;) {
        const t = Math.min(1, (performance.now() - start) / (s * 1000));
        step(t);
        if (t >= 1) return;
        await new Promise((r) => setTimeout(r, 16));
        check();
      }
    };
    try { await sequence({ wait, tween }); return true; } catch (e) {
      if (e instanceof Cancelled) return false;
      throw e;
    }
  }

  /* --- 演出 --- */

  placeSitter(angle, radius, facing) {
    this.at = { angle, radius };
    const p = onRing(angle, radius);
    this.sitter.group.position.x = p.x;
    this.sitter.group.position.z = p.z;
    if (facing !== undefined) this.sitter.group.rotation.y = facing;
  }

  goHome() {
    this.sitting = null;
    this.sitter.pose = 'stand';
    this.placeSitter(HOME.angle, HOME.radius, 0);
  }

  sitNow(n, pose = 'nervous') {
    this.sitting = n;
    this.sitter.pose = pose;
    this.placeSitter(chairAngle(n), RING + 0.08, -chairAngle(n));
  }

  /** 椅子の前まで歩いて、椅子をのぞき込む。 */
  walkTo(n) {
    return this.play(async ({ tween }) => {
      if (this.sitting) { this.placeSitter(this.at.angle, 3.7); this.sitting = null; }
      const from = { ...this.at };
      const to = { angle: chairAngle(n), radius: 3.75 };
      let turn = (to.angle - from.angle) % (Math.PI * 2);
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      const distance = Math.abs(turn) * 3 + Math.abs(to.radius - from.radius);
      const s = this.sitter;
      s.pose = 'walk';
      let prev = s.group.position.clone();
      await tween(MathUtils.clamp(distance / 5.5, 0.25, 1.5), (t) => {
        const e = smooth(t);
        this.placeSitter(from.angle + turn * e, from.radius + (to.radius - from.radius) * e);
        const d = s.group.position.clone().sub(prev);
        if (d.lengthSq() > 1e-6) s.group.rotation.y = this.turnToward(s.group.rotation.y, Math.atan2(d.x, d.z), 0.3);
        prev = s.group.position.clone();
      });
      s.pose = 'stand';
      const face = Math.atan2(Math.sin(to.angle), -Math.cos(to.angle));
      const start = s.group.rotation.y;
      await tween(0.25, (t) => { s.group.rotation.y = this.turnToward(start, face, smooth(t)); });
    });
  }

  turnToward(from, to, k) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return from + d * k;
  }

  sitDown(n) {
    return this.play(async ({ wait, tween }) => {
      const s = this.sitter;
      const a = chairAngle(n);
      this.placeSitter(a, 3.75);
      const start = s.group.rotation.y;
      s.pose = 'stand';
      await tween(0.28, (t) => { s.group.rotation.y = this.turnToward(start, -a, smooth(t)); });
      s.pose = 'sit';
      this.sitting = n;
      await tween(0.38, (t) => this.placeSitter(a, 3.75 + (RING + 0.08 - 3.75) * smooth(t)));
      this.chairs.get(n).rattle = 0.25;
      await wait(0.9);
      s.pose = 'nervous';
    });
  }

  /** 通電。じらし → 暗転 → 結果。onOutcome は結果が見えた瞬間に呼ぶ。 */
  reveal({ chair, trap, shocked, color, onOutcome = () => {} }) {
    return this.play(async ({ wait, tween }) => {
      this.sitNow(chair, 'nervous');
      this.setShot('close', chair);
      this.setDim(0.5);
      const live = [...this.chairs.values()].filter((c) => !c.gone);
      const seat = this.chairs.get(chair);

      // じらし: 電流が椅子から椅子へ走り、だんだん遅くなる
      let i = live.indexOf(seat);
      const hops = 7;
      for (let h = 0; h < hops; h++) {
        i = (i + 1 + Math.floor(Math.random() * (live.length - 1))) % live.length;
        const c = h % 3 === 1 ? seat : live[i];
        this.coilCharge = (h + 1) / hops;
        c.rattle = 0.16;
        await tween(0.12 + h * 0.035, (t) => { c.cableMat.uniforms.head.value = t * 1.3; });
        c.cableMat.uniforms.head.value = -1;
      }
      this.coilCharge = 0;
      this.setDim(0.12);
      await wait(0.55);

      onOutcome();
      const s = this.sitter;
      const trapped = this.chairs.get(trap);
      if (shocked) {
        const target = () => s.group.position.clone().add(new Vector3(rand(-0.3, 0.3), rand(0.9, 2.3), rand(-0.3, 0.3)));
        s.pose = 'shock';
        s.speed = 26;
        s.material.uniforms.zap.value = 1;
        seat.colorTo = PAL.yellow; seat.boostTo = 2; seat.rattle = 1.5;
        seat.cableMat.uniforms.tint.value.copy(PAL.yellow);
        seat.cableMat.uniforms.glow.value = 1.4;
        this.shake = reducedMotion ? 0 : 0.2;
        this.setDim(0.55);
        const above = onRing(seat.angle, RING + 0.6, 6.5); // 上から落とす。中央から飛ばすとカメラのすぐ前を横切ってまぶしい
        this.bolts.slice(0, 4).forEach((b, k) => b.fire(above, target, 1.5, { now: this.now, width: 0.022 + k * 0.006, jag: 0.6 }));
        this.bolts.slice(4, 8).forEach((b) => b.fire(target, () => onRing(seat.angle + rand(-0.14, 0.14), RING + rand(-0.6, 0.6), rand(0, 2)), 1.7, { now: this.now, width: 0.014, jag: 0.4 }));
        for (let k = 0; k < 6; k++) {
          this.sparks.burst(target(), [PAL.yellow, PAL.tubeWarm], 9, { speed: 4.5, up: 4 });
          if (k % 2 === 0) s.material.uniforms.zap.value = 1; else s.material.uniforms.zap.value = 0.35;
          await wait(0.26);
        }
        s.material.uniforms.zap.value = 0;
        s.speed = 5;
        s.pose = 'slump';
        this.shake = 0;
        seat.cableMat.uniforms.glow.value = 0;
        seat.boostTo = 1.8;
        this.setDim(0.75);
        await wait(0.8);
      } else {
        this.setDim(1.1);
        s.pose = 'cheer';
        this.sitting = null;
        seat.colorTo = color; seat.boostTo = 2.4;
        this.sparks.burst(s.group.position.clone().setY(2), [color, PAL.tubeWarm, PAL.yellow], 90, { speed: 3.2, up: 6.5, gravity: 5, life: 2.2 });
        await tween(0.35, (t) => this.placeSitter(seat.angle, RING + 0.08 - 1.5 * smooth(t), -seat.angle));
        await wait(1.0);
        // 答え合わせ: 本当の仕掛けを光らせてから、座った椅子を撤去する
        this.setShot('overview');
        this.setMarks({ [trap]: 'trap' });
        trapped.cableMat.uniforms.tint.value.copy(PAL.yellow);
        trapped.cableMat.uniforms.glow.value = 0.8;
        trapped.rattle = 0.9;
        this.bolts[0].fire(this.coilTop, () => onRing(trapped.angle, RING, rand(0.8, 2)), 0.9, { now: this.now, width: 0.03 });
        this.setRemoved([...[...this.chairs.values()].filter((c) => c.gone).map((c) => c.n), chair], { animate: true });
        await wait(1.0);
        trapped.cableMat.uniforms.glow.value = 0;
      }
    });
  }

  /** 勝者を中央で祝う。 */
  celebrate(color) {
    return this.play(async ({ wait }) => {
      this.setSitter(color);
      this.sitting = null;
      this.placeSitter(HOME.angle, HOME.radius, 0);
      this.sitter.pose = 'cheer';
      this.setShot('winner');
      this.setDim(1.1);
      for (let k = 0; k < 5; k++) {
        this.sparks.burst(onRing(rand(0, 6.28), 3, 2.6), [color, PAL.yellow, PAL.tubeWarm], 50, { speed: 3, up: 5, gravity: 4, life: 2 });
        await wait(0.7);
      }
    });
  }

  /* --- 毎フレーム --- */

  cameraGoal() {
    const { aspect, fov } = this.camera;
    const tanV = Math.tan(MathUtils.degToRad(fov / 2));
    const drift = reducedMotion ? 0 : Math.sin(this.now * 0.23) * 0.05;
    if (this.shot === 'close' && this.shotChair) {
      const a = chairAngle(this.shotChair);
      const far = Math.max(1, 0.8 / aspect);
      const from = onRing(a, RING).add(onRing(a + Math.PI + 0.5 + drift, 4.6 * far));
      from.y = 2.3;
      return { eye: from, look: onRing(a, RING, 1.35) };
    }
    if (this.shot === 'winner') {
      const far = Math.max(1, 0.8 / aspect);
      return { eye: new Vector3(Math.sin(drift * 4) * 2, 2.1, HOME.radius + 5.4 * far), look: new Vector3(0, 1.5, HOME.radius) };
    }
    if (this.shot === 'lobby') {
      const a = this.now * (reducedMotion ? 0 : 0.07);
      const d = Math.max(12, 9 / (tanV * aspect * 2));
      return { eye: new Vector3(Math.sin(a) * d, 4.2, Math.cos(a) * d), look: new Vector3(0, 0.9, 0) };
    }
    // 全景: 輪と番号がどの縦横比でも収まる距離にする
    const tilt = this.tilt + (aspect < 1 ? 0.12 : 0);
    const halfW = 6.35, halfH = 6.3 * Math.sin(tilt) + 1.5 * Math.cos(tilt);
    const d = Math.max((halfW / (tanV * aspect)), halfH / (tanV * (1 - this.inset.top - this.inset.bottom))) + 2.6 * Math.cos(tilt);
    const swing = drift * 1.3;
    return {
      eye: new Vector3(Math.sin(swing) * d * Math.cos(tilt), Math.sin(tilt) * d + 0.8, Math.cos(swing) * d * Math.cos(tilt)),
      look: new Vector3(0, 0.75, 0.25),
    };
  }

  snapCamera() {
    const g = this.cameraGoal();
    this.eye.copy(g.eye);
    this.look.copy(g.look);
  }

  frame() {
    const t = performance.now();
    const raw = (t - this.last) / 1000;
    this.last = t;
    const dt = Math.min(raw, 0.1);
    this.now += dt;
    this.watchSpeed(raw);

    this.dim = damp(this.dim, this.dimTo, 9, dt);
    this.floorMat.uniforms.dim.value = this.dim;
    this.outerRing.material.color.copy(PAL.cyan).multiplyScalar(1.5 * this.dim);
    this.innerRing.material.color.copy(PAL.edge).lerp(PAL.yellow, this.coilCharge).multiplyScalar(1.6 * this.dim + this.coilCharge * 2);
    this.wrapMat.color.copy(PAL.tube).lerp(PAL.yellow, this.coilCharge).multiplyScalar(1.1 * this.dim + this.coilCharge * 2.4);
    if (this.coilCharge > 0.2 && this.now > (this.nextArc || 0)) {
      this.nextArc = this.now + 0.16;
      const a = rand(0, 6.28);
      this.bolts[8].fire(this.coilTop, onRing(a, 1.3, rand(0.1, 0.6)), 0.12, { now: this.now, width: 0.018, jag: 0.25 });
    }

    for (const c of this.chairs.values()) {
      c.size = damp(c.size, c.gone ? 0 : 1, 6, dt);
      // 勝者を正面から映すとき、手前のイスは邪魔になるので隠す
      c.group.visible = c.size > 0.02 && !(this.shot === 'winner' && c.n >= 5 && c.n <= 7);
      c.body.scale.setScalar(Math.max(0.001, c.scale * c.size));
      c.mirror.scale.copy(c.body.scale);
      c.mirror.scale.y *= -1;
      c.color.lerp(c.colorTo, 1 - Math.exp(-10 * dt));
      c.boost = damp(c.boost, c.boostTo, 9, dt);
      c.tubeMat.color.copy(c.color).multiplyScalar(c.boost * (0.12 + 0.88 * this.dim));
      c.edgeMat.color.copy(PAL.edge).multiplyScalar(0.25 + 0.75 * this.dim);
      c.cableMat.uniforms.live.value = c.gone ? 0 : this.dim;
      c.rattle = Math.max(0, c.rattle - dt);
      const r = c.rattle > 0 && !reducedMotion ? 0.045 : 0;
      c.body.position.set(rand(-r, r), 0, rand(-r, r));
      c.body.rotation.z = rand(-r, r) * 0.6;
    }

    this.sitter.update(dt, this.now);
    this.bolts.forEach((b) => b.update(this.now));
    this.sparks.update(dt);

    const g = this.cameraGoal();
    const rate = this.shot === 'close' ? 3.4 : 2.6;
    this.eye.set(damp(this.eye.x, g.eye.x, rate, dt), damp(this.eye.y, g.eye.y, rate, dt), damp(this.eye.z, g.eye.z, rate, dt));
    this.look.set(damp(this.look.x, g.look.x, rate, dt), damp(this.look.y, g.look.y, rate, dt), damp(this.look.z, g.look.z, rate, dt));
    this.camera.position.copy(this.eye);
    if (this.shake) this.camera.position.add(new Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(this.shake * 0.35));
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();
    this.updateLabels();
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  updateLabels() {
    const { w, h } = this.size || { w: 1, h: 1 };
    for (const c of this.chairs.values()) {
      const p = onRing(c.angle, RING, 2.3 * c.scale + (this.lite ? 0.42 : 0.34)).project(this.camera);
      const show = !c.gone && p.z < 1;
      c.label.style.visibility = show ? 'visible' : 'hidden';
      if (show) c.label.style.transform = `translate(-50%,-50%) translate(${((p.x + 1) / 2 * w).toFixed(1)}px,${((1 - p.y) / 2 * h).toFixed(1)}px)`;
    }
  }

  /** 重い端末では自動で画質を落とす。 */
  watchSpeed(raw) {
    if (!this.autoQuality || raw > 0.5 || document.hidden || this.now < 1.5) return; // タブ復帰と起動直後は数えない
    this.slow = damp(this.slow || 0.016, raw, 1.2, raw);
    if (this.slow > 0.034 && this.quality > 0) this.setQuality(this.quality - 1);
  }
}

/** WebGL が使えない端末では null。呼ぶ側は番号ボタンだけで遊べるようにする。 */
export function createStage(host, options) {
  try { return new Stage(host, options); } catch (e) {
    console.warn('3D表示を使えません:', e);
    host.querySelectorAll('.stage-canvas, .stage-labels').forEach((el) => el.remove());
    return null;
  }
}
