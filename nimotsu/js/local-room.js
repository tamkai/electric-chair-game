/** のぞき見版の部屋。通信せずに、この画面の中だけで game.js を動かす。 */
import { handle, newRoom, repair, viewFor } from './game.js';

export class LocalRoom {
  constructor() { this.room = newRoom(); this.clients = []; }

  here() { return this.clients.map((c) => c.id).filter((id) => this.room.players[id]); }

  leave(id) { this.clients = this.clients.filter((c) => c.id !== id); delete this.room.players[id]; for (const c of this.clients) c.show(); }

  act(id, type, data = {}) {
    if (handle(this.room, id, type, data, { host: id.startsWith('HOST-'), here: this.here() })) { repair(this.room, this.here()); for (const c of this.clients) c.show(); }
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
