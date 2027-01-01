/** 山分け会議の部屋。ルールは yamawake/js/game.js にあり、ここは接続とつなぐだけ。 */
import { BaseRoom, isHost } from 'party-box/room';
import { handle, newRoom, viewFor } from '../yamawake/js/game.js';

export class YamawakeRoom extends BaseRoom {
  emptyRoom() { return newRoom(); }

  here(online) { return Object.keys(this.room.players).filter((id) => online.has(id)); }

  handle(who, type, data) { return handle(this.room, who, type, data, { host: isHost(who), here: this.here(this.online()) }); }

  stateFor(online) {
    const here = this.here(online);
    return (who) => viewFor(this.room, who, { here });
  }
}
