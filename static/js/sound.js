/** 効果音。スマホでは最初のタップまで音が出せないので、そこで有効にする。 */
const FILES = { tick: 'tik.mp3', shock: 'shock.mp3', safe: 'safe.mp3', slot: 'slot.mp3' };

export class Sounds {
  constructor() {
    this.buffers = {};
    this.playing = {};
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    for (const [name, file] of Object.entries(FILES)) {
      fetch(new URL(`../sounds/${file}`, import.meta.url))
        .then((r) => r.arrayBuffer())
        .then((b) => this.ctx.decodeAudioData(b))
        .then((b) => { this.buffers[name] = b; })
        .catch((e) => console.warn('効果音を読み込めません:', file, e));
    }
    const unlock = () => this.ctx.resume();
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
  }

  play(name, { loop = false } = {}) {
    this.stop(name);
    if (!this.buffers[name] || this.ctx.state !== 'running') return;
    const node = this.ctx.createBufferSource();
    node.buffer = this.buffers[name];
    node.loop = loop;
    node.connect(this.ctx.destination);
    node.start();
    this.playing[name] = node;
  }

  stop(name) {
    this.playing[name]?.stop();
    delete this.playing[name];
  }

  stopAll() { Object.keys(this.playing).forEach((n) => this.stop(n)); }
}
