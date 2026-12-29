/** ゲームが置かれている場所。/denki-isu/play/部屋 なら /denki-isu、直下なら空。 */
export const basePath = () => location.pathname.replace(/\/(play|host)\/[^/]*$/, '');

/** 部屋への常時接続。切れたら自動でつなぎ直す。ゲーム固有のことは知らない。 */
export class RoomConnection {
  constructor(roomId, clientId, { onState, onStatus = () => {} }) {
    Object.assign(this, { roomId, clientId, onState, onStatus });
    this.tries = 0;
    this.open();
    // スマホの画面を消して戻ったときは、待たずにすぐつなぎ直す
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
    addEventListener('online', () => this.wake());
  }

  open() {
    clearTimeout(this.retry);
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = this.ws = new WebSocket(`${scheme}://${location.host}${basePath()}/ws/${encodeURIComponent(this.roomId)}/${encodeURIComponent(this.clientId)}`);
    ws.onopen = () => { this.tries = 0; this.onStatus(true); };
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === 'STATE_UPDATE') this.onState(message.data);
    };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.onStatus(false);
      this.retry = setTimeout(() => this.open(), Math.min(5000, 500 * 2 ** this.tries++));
    };
  }

  wake() {
    if (this.ws.readyState === WebSocket.CLOSED) { this.tries = 0; this.open(); }
  }

  send(type, data = {}) {
    if (this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ type, data }));
    return true;
  }
}
