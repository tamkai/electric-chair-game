/** スマホの手元に出す、自分のキャラクター1人だけの小さな舞台。 */
import { CylinderGeometry, MathUtils, Mesh, Vector3 } from '../../static/framework/kit/3d/three.js';
import { Character, GOLD, paint } from './models.js';
import { View, damp, tryCreate } from '../../static/framework/kit/3d/view.js';

export class Figure extends View {
  constructor(host) {
    super(host, { background: '#0f5a57', quality: 1, fov: 28 });
    this.stand = new Mesh(new CylinderGeometry(0.85, 0.95, 0.16, 48), paint('#c93426', { rough: 0.9 }));
    this.stand.position.y = -0.08;
    const rim = new Mesh(new CylinderGeometry(0.97, 0.97, 0.06, 48), GOLD());
    rim.position.y = -0.09;
    this.stand.add(rim);
    this.scene.add(this.stand);
    this.tall = 1.75;
    this.turn = 0;
    this.y = 0; this.vy = 0; this.falling = false;
    this.start();
  }

  show(char, { spin = false } = {}) {
    if (char !== this.char) {
      if (this.who) this.scene.remove(this.who.group);
      this.char = char;
      this.who = new Character(char);
      this.who.squash = 0.35;
      this.turn = spin ? -2.4 : 0;
      this.scene.add(this.who.group);
    }
  }

  /** mode: idle（選ぶ前）, carry（本数を選んでいる）, covered（乗った）, cheer, fall */
  set(mode, count = 0) {
    const { who } = this;
    if (!who) return;
    const falling = mode === 'fall';
    if (!falling) { this.y = 0; this.vy = 0; who.group.rotation.z = 0; }
    this.falling = falling;
    who.moodTo = falling || (mode === 'carry' && count >= 9) ? 1 : 0;
    who.pose = { idle: 'idle', cheer: 'cheer', fall: 'fall', sad: 'sad' }[mode] ?? (count >= 7 ? 'strain' : 'carry');
    who.wobble = mode === 'carry' ? Math.max(0, count - 5) / 5 : 0;
    who.load.setCovered(mode === 'covered');
    who.load.set(mode === 'idle' || falling || mode === 'sad' ? 0 : count);
  }

  cameraGoal() {
    const tanV = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    const h = this.tall, d = Math.max((h + 0.5) / 2 / tanV, 1.15 / (tanV * this.camera.aspect));
    return { eye: new Vector3(0, h / 2 + 0.35, d), look: new Vector3(0, h / 2 - 0.08, 0), rate: 5 };
  }

  update(dt) {
    const { who } = this;
    if (!who) return;
    this.turn = damp(this.turn, 0, 4, dt);
    who.group.rotation.y = this.turn + Math.sin(this.now * 0.8) * 0.16;
    if (this.falling) {
      this.vy -= 9 * dt;
      this.y += this.vy * dt;
      if (this.y < -3.2) { this.y = 3.2; this.vy = -3; } // 落ち続ける
      who.group.rotation.z += dt * 2.6;
    }
    this.stand.visible = !this.falling;
    who.group.position.y = this.y;
    this.tall = damp(this.tall, this.falling ? 2.4 : who.top + Math.max(who.load.height, 0.25) + 0.15, 4, dt);
    who.update(dt, this.now);
  }
}

export const createFigure = (host) => tryCreate(() => new Figure(host), host);
