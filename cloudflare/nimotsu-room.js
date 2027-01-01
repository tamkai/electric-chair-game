/** なまえのない荷物の部屋。ルールは nimotsu/js/game.js にあり、ここは接続とつなぐだけ。 */
import { BaseRoom, isHost } from 'party-box/room';
import { handle, newRoom, repair, viewFor } from '../nimotsu/js/game.js';

export class NimotsuRoom extends BaseRoom {
  emptyRoom() { return newRoom(); }

  here(online) { return Object.keys(this.room.players).filter((id) => online.has(id)); }

  /** 戻ってきた人に、伝票を出し直す。 */
  async fetch(request) {
    const response = await super.fetch(request);
    if (repair(this.room, this.here(this.online()))) { await this.save(); this.broadcast(); }
    return response;
  }

  handle(who, type, data) { return handle(this.room, who, type, data, { host: isHost(who), here: this.here(this.online()) }); }

  /** いなくなった人の棚にある形は、だれも送れない。その伝票を出し直す。 */
  onLeft(who, online) { return repair(this.room, this.here(online)); }

  stateFor(online) {
    const here = this.here(online);
    return (who) => viewFor(this.room, who, { here });
  }
}
