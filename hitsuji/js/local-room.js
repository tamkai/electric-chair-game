/** ひとり用の部屋。通信せずに、この画面の中だけで game.js を動かす。 */
import { handle, isCpu, newRoom, viewFor } from './game.js';

export class LocalRoom {
  constructor() { this.room = newRoom(); this.clients = []; }

  here() { return Object.keys(this.room.players).filter((id) => isCpu(id) || this.clients.some((c) => c.id === id)); }

  /** RoomConnection と同じ形（send と onState）でつなぐ。 */
  connect(id) {
    const host = id.startsWith('HOST-');
    return ({ onState }) => {
      const client = { id, show: () => onState(structuredClone({ ...viewFor(this.room, id, { host, here: this.here() }), host_client_id: 'HOST-1' })) };
      this.clients.push(client);
      queueMicrotask(client.show);
      return {
        send: (type, data = {}) => {
          if (handle(this.room, id, type, data, { host, here: this.here() })) for (const c of this.clients) c.show();
          return true;
        },
      };
    };
  }
}
