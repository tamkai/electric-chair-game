/** ひとり用の部屋。通信せずに、この画面の中だけで game.js を動かす。 */
import { handle, newRoom, step, viewFor } from './game.js';

export class LocalRoom {
  constructor() {
    this.room = newRoom();
    this.clients = [];
    this.cpus = [];
    let last = performance.now(), shown = 0;
    setInterval(() => {
      const t = performance.now(), dt = Math.min(0.3, (t - last) / 1000); // タブを離れている間は止まる
      last = t;
      if (document.hidden) return;
      const changed = step(this.room, dt, this.here());
      if (changed || t - shown > 1000) { shown = t; this.show(); }
      this.onTick?.(dt);
    }, 100);
  }

  here() { return [...this.cpus, ...this.clients.map((c) => c.id)]; }

  show() { for (const c of this.clients) c.show(); }

  act(id, type, data = {}) {
    if (handle(this.room, id, type, data, { host: id.startsWith('HOST-'), here: this.here(), min: 1 })) this.show();
    return true;
  }

  /** RoomConnection と同じ形（send と onState）でつなぐ。 */
  connect(id) {
    return ({ onState }) => {
      const client = { id, show: () => onState(structuredClone({ ...viewFor(this.room, id, { here: this.here() }), solo: true, host_client_id: 'HOST-1' })) };
      this.clients.push(client);
      queueMicrotask(client.show);
      return { send: (type, data) => this.act(id, type, data) };
    };
  }
}
