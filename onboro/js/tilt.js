/** スマホの傾き。right（右が下）を正として、しきい値を超えたら -1 / 1、それ以外は 0 を知らせる。 */
const LEAN = 0.3; // だいたい17度

export class Tilt {
  constructor(onChange) {
    this.onChange = onChange;
    this.works = false; // 傾きを1度でも読めたか。読めない端末にはボタンを出す
    this.dir = 0;
    this.angle = 0;
    this.listen = (e) => {
      if (e.beta === null || e.gamma === null) return;
      this.works = true;
      const rad = Math.PI / 180, right = Math.cos(e.beta * rad) * Math.sin(e.gamma * rad);
      this.angle = Math.asin(right) / rad;
      this.set(right > LEAN ? 1 : right < -LEAN ? -1 : 0);
    };
  }

  /** iPhone は、指で押したときの処理の中で許可を求める必要がある。 */
  async ask() {
    if (this.asked) return;
    this.asked = true;
    try {
      const need = window.DeviceOrientationEvent?.requestPermission;
      if (need && await need.call(DeviceOrientationEvent) !== 'granted') return;
      addEventListener('deviceorientation', this.listen);
    } catch (e) { console.warn('傾きを使えません:', e); this.asked = false; }
  }

  set(dir) {
    if (dir === this.dir) return;
    this.dir = dir;
    this.onChange(dir);
  }
}
