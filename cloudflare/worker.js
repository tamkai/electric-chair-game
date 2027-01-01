/** Cloudflare 版の入口。振り分けは土台（party-box）が受け持つ。 */
import { createWorker } from 'party-box/worker';

export { Room } from './room.js';
export { ElevatorRoom } from './elevator-room.js';
export { SympathyRoom } from './sympathy-room.js';
export { MonosashiRoom } from './monosashi-room.js';
export { HamariRoom } from './hamari-room.js';
export { HitorichigaiRoom } from './hitorichigai-room.js';
export { HitsujiRoom } from './hitsuji-room.js';
export { HakoRoom } from './hako-room.js';
export { OnboroRoom } from './onboro-room.js';
export { NimotsuRoom } from './nimotsu-room.js';
export { YamawakeRoom } from './yamawake-room.js';

// アドレスの先頭 -> 部屋。build.mjs の置き場所と wrangler.jsonc の routes も同じ名前
export default createWorker({ apps: { 'denki-isu': 'ROOM', yokubari: 'ELEVATOR_ROOM', sympathy: 'SYMPATHY_ROOM', monosashi: 'MONOSASHI_ROOM', hamari: 'HAMARI_ROOM', hitorichigai: 'HITORICHIGAI_ROOM', hitsuji: 'HITSUJI_ROOM', nekodamashi: 'HAKO_ROOM', onboro: 'ONBORO_ROOM', nimotsu: 'NIMOTSU_ROOM', yamawake: 'YAMAWAKE_ROOM' }, home: 'denki-isu' });
