/** 「ねこだまし」の部屋。進行は hako/js/match.js にあり、ここは接続とつなぐだけ。 */
import { BaseRoom, isHost } from 'party-box/room';
import { handle, leave, newRoom, viewFor } from '../hako/js/match.js';

export class HakoRoom extends BaseRoom {
  emptyRoom() { return newRoom(); }

  handle(who, type, data) { return !isHost(who) && handle(this.room, who, type, data, [...this.online()]); }

  onLeft(who) { return leave(this.room, who); }

  stateFor(online) { return (who) => viewFor(this.room, who, [...online]); }
}
