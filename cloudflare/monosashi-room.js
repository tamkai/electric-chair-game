/** ものさしの部屋。ルールは monosashi/js/game.js にあり、ここは接続とつなぐだけ。 */
import { BaseRoom, isHost } from 'party-box/room';
import { handle, isCpu, newRoom, viewFor } from '../monosashi/js/game.js';

export class MonosashiRoom extends BaseRoom {
  emptyRoom() { return newRoom(); }

  here(online) { return Object.keys(this.room.players).filter((id) => isCpu(id) || online.has(id)); }

  handle(who, type, data) {
    return handle(this.room, who, type, data, { host: isHost(who), here: this.here(this.online()) });
  }

  stateFor(online) {
    const here = this.here(online);
    return (who) => viewFor(this.room, who, { host: isHost(who), here });
  }
}
