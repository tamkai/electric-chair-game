/** 残り時間。サーバーから届いた残り秒数を、この端末の時計で数える。端末どうしの時計のずれは関係ない。 */
export class Clock {
  /** onZero は時間切れのあと、次の状態が届くまで2秒おきに呼ぶ（通信が切れていても止まらないように）。 */
  constructor(show, onZero) { Object.assign(this, { show, onZero, end: null, asked: 0 }); setInterval(() => this.run(), 100); }

  set(left) { this.end = left === null ? null : performance.now() + left * 1000; this.asked = 0; this.run(); }

  get left() { return this.end === null ? null : Math.max(0, (this.end - performance.now()) / 1000); }

  run() {
    const { left } = this;
    if (left === null) return;
    this.show(Math.ceil(left));
    if (left > 0 || performance.now() - this.asked < 2000) return;
    this.asked = performance.now();
    this.onZero();
  }
}
