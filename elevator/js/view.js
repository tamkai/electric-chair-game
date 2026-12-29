/** 3D画面の土台。描画、明かり、画質の自動調整、途中で止められる演出。 */
import {
  Color, DirectionalLight, HemisphereLight, MathUtils, NeutralToneMapping, PCFShadowMap, PMREMGenerator,
  PerspectiveCamera, RoomEnvironment, Scene, Vector3, WebGLRenderer,
} from '../../static/js/vendor/three.js';
import { Character, damp, rand } from './models.js';
import { CAST } from './cast.js';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);

class Cancelled extends Error {}

/** どの画面でも同じに見えるよう、明かりはここで決める。 */
function lightUp(renderer, scene) {
  renderer.toneMapping = NeutralToneMapping;
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  pmrem.dispose();
  scene.add(new HemisphereLight('#fff2d8', '#2c6a64', 0.85));
  const key = new DirectionalLight('#fff0d0', 1.65);
  key.position.set(3.5, 7, 9);
  scene.add(key, key.target);
  return key;
}

export class View {
  constructor(host, { background = '#0d4b4a', fov = 30, quality = 2 } = {}) {
    this.host = host;
    this.now = 0;
    this.run = 0;
    this.shake = 0;
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.domElement.className = 'stage-canvas';
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    host.append(this.renderer.domElement);
    this.scene = new Scene();
    this.scene.background = new Color(background);
    this.camera = new PerspectiveCamera(fov, 1, 0.1, 90);
    this.eye = new Vector3();
    this.look = new Vector3();
    this.key = lightUp(this.renderer, this.scene);
    // ?quality=0〜2 で固定できる（端末ごとの見え方を確かめるとき用）
    const fixed = params.get('quality');
    this.autoQuality = fixed === null;
    this.setQuality(fixed === null ? quality : MathUtils.clamp(Number(fixed) || 0, 0, 2));
  }

  /** 中身を組み立て終えたら呼ぶ。 */
  start() {
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(this.host);
    this.resize();
    this.snapCamera();
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** 2: 影つき。1: 影なし。0: 解像度も落とす。 */
  setQuality(q) {
    this.quality = q;
    this.slow = 0;
    const shadows = q === 2;
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      this.renderer.shadowMap.type = PCFShadowMap;
      this.key.castShadow = shadows;
      this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    }
    this.resize();
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.size = { w, h };
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.5, 2][this.quality]));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  snapCamera() {
    const g = this.cameraGoal();
    this.eye.copy(g.eye);
    this.look.copy(g.look);
  }

  /** 進行中の演出を止める。以後の await は Cancelled で抜ける。 */
  interrupt() { this.run++; this.shake = 0; }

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

  frame() {
    const t = performance.now();
    const raw = (t - this.last) / 1000;
    this.last = t;
    const dt = Math.min(raw, 0.1);
    this.now += dt;
    this.watchSpeed(raw);
    this.update(dt);
    const g = this.cameraGoal();
    const rate = g.rate ?? 3;
    for (const [v, to] of [[this.eye, g.eye], [this.look, g.look]]) v.set(damp(v.x, to.x, rate, dt), damp(v.y, to.y, rate, dt), damp(v.z, to.z, rate, dt));
    this.camera.position.copy(this.eye);
    if (this.shake && !reducedMotion) this.camera.position.add(new Vector3(rand(-1, 1), rand(-1, 1), 0).multiplyScalar(this.shake * 0.22));
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();
    this.afterCamera?.();
    this.renderer.render(this.scene, this.camera);
  }

  /** 画面上の位置（px）。 */
  toScreen(point) {
    const p = point.clone().project(this.camera);
    return { x: (p.x + 1) / 2 * this.size.w, y: (1 - p.y) / 2 * this.size.h };
  }

  /** 重い端末では自動で画質を落とす。 */
  watchSpeed(raw) {
    if (!this.autoQuality || raw > 0.5 || document.hidden || this.now < 1.5) return; // タブ復帰と起動直後は数えない
    this.slow = damp(this.slow || 0.016, raw, 1.2, raw);
    if (this.slow > 0.034 && this.quality > 0) this.setQuality(this.quality - 1);
  }
}

/** WebGL が使えない端末では null。呼ぶ側は文字とボタンだけで遊べるようにする。 */
export function tryCreate(make, host) {
  try { return make(); } catch (e) {
    console.warn('3D表示を使えません:', e);
    host.querySelectorAll('.stage-canvas, .stage-labels').forEach((el) => el.remove());
    document.body.classList.add('no-3d');
    return null;
  }
}

/** 全キャラクターの顔写真（data URL）。1枚の画面を使い回して撮る。 */
let photos = null;
export function portraits() {
  if (photos) return photos;
  photos = {};
  try {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(176, 176, false);
    const scene = new Scene();
    lightUp(renderer, scene);
    const camera = new PerspectiveCamera(26, 1, 0.1, 20);
    camera.position.set(0.55, 1.15, 3.1);
    camera.lookAt(0, 0.93, 0);
    for (const { id } of CAST) {
      const who = new Character(id);
      who.blink = 9;
      who.update(0.016, 0);
      scene.add(who.group);
      renderer.render(scene, camera);
      photos[id] = renderer.domElement.toDataURL('image/png');
      scene.remove(who.group);
    }
    renderer.dispose();
    renderer.forceContextLoss();
  } catch (e) { console.warn('顔写真を作れません:', e); }
  return photos;
}
