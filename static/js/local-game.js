/**
 * ひとり用。サーバーなしでCPUと対戦する。
 * RoomConnection と同じ形（send と onState）なので、画面側は区別しない。
 * ルールは game/engine.py と同じ。変えるときは両方を直すこと。
 */
const MAX_ROUNDS = 16, WIN_SCORE = 40, MAX_SHOCKS = 3;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);

export class LocalGame {
  constructor({ onState }) {
    this.onState = onState;
    this.me = 'P-you';
    this.cpu = 'P-cpu';
    this.name = 'あなた';
    this.phase = 'LOBBY';
    this.gs = null;
    this.timers = [];
    queueMicrotask(() => this.emit());
  }

  later(seconds, fn) { this.timers.push(setTimeout(fn, seconds * 1000)); }

  emit() {
    const gs = this.gs && structuredClone(this.gs);
    if (gs) {
      gs.viewer_role = gs.attacker_id === this.me ? 'attacker' : 'defender';
      if (gs.viewer_role === 'attacker' && this.phase !== 'RESULT' && this.phase !== 'GAME_OVER') gs.trapped_chair = null;
    }
    this.onState({ phase: this.phase, players: { [this.me]: { player_id: this.me, name: this.name, is_connected: true } }, game_state: gs });
  }

  go(phase) {
    this.phase = phase;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.emit();
    this.cpuMove();
  }

  get open() { return this.gs.chairs.filter((c) => !c.is_removed).map((c) => c.number); }

  send(type, data = {}) {
    this.act(this.me, type, data);
    return true;
  }

  act(who, type, data = {}) {
    const g = this.gs;
    const attacker = g?.attacker_id === who;
    if (type === 'START_GAME' || type === 'REMATCH') return this.start();
    if (type === 'START_ROUND' && this.phase === 'TURN_DECIDE') { g.round_number = 1; return this.go('DEFENSE_SELECT'); }
    if (type === 'SELECT_CHAIR' && this.open.includes(data.chair_number)) {
      if (this.phase === 'DEFENSE_SELECT' && !attacker) g.trapped_chair = data.chair_number;
      else if (this.phase === 'ATTACK_SELECT' && attacker) g.selected_chair = data.chair_number;
      else return;
      return this.emit();
    }
    if (type === 'CONFIRM_SELECTION') {
      if (this.phase === 'DEFENSE_SELECT' && !attacker && g.trapped_chair) return this.go('ATTACK_SELECT');
      if (this.phase === 'ATTACK_SELECT' && attacker && g.selected_chair) return this.go('EXECUTE');
    }
    if (type === 'CHANGE_SEAT' && this.phase === 'EXECUTE' && attacker) { g.selected_chair = null; return this.go('ATTACK_SELECT'); }
    if (type === 'EXECUTE_SHOCK' && this.phase === 'EXECUTE' && !attacker) return this.resolve();
    if (type === 'NEXT_ROUND' && this.phase === 'RESULT') return this.next();
  }

  start() {
    const first = pick([this.me, this.cpu]);
    this.gs = {
      chairs: Array.from({ length: 12 }, (_, i) => ({ number: i + 1, is_removed: false })),
      player1_id: this.me, player2_id: this.cpu, player1_name: this.name, player2_name: 'CPU',
      player1_score: 0, player2_score: 0, player1_shocks: 0, player2_shocks: 0,
      round_number: 0, attacker_id: first, defender_id: first === this.me ? this.cpu : this.me, first_attacker_id: first,
      trapped_chair: null, selected_chair: null, last_result: null, winner_id: null, win_reason: null, round_history: [],
    };
    this.go('TURN_DECIDE');
    this.later(3.6, () => this.act(this.me, 'START_ROUND'));
  }

  resolve() {
    const g = this.gs;
    const p = g.attacker_id === g.player1_id ? 'player1' : 'player2';
    const shocked = g.selected_chair === g.trapped_chair;
    if (shocked) { g[`${p}_score`] = 0; g[`${p}_shocks`]++; } else {
      g[`${p}_score`] += g.selected_chair;
      g.chairs[g.selected_chair - 1].is_removed = true;
    }
    g.last_result = shocked ? 'shock' : 'success';
    g.round_history.push({ round_number: g.round_number, attacker_id: g.attacker_id, chair_number: g.selected_chair, is_shock: shocked, points_gained: shocked ? 0 : g.selected_chair });
    [g.winner_id, g.win_reason] = this.judge();
    this.go('RESULT');
  }

  judge() {
    const g = this.gs;
    const [a, b] = [g.player1_score, g.player2_score];
    const leader = a > b ? g.player1_id : b > a ? g.player2_id : g.first_attacker_id;
    const tie = a === b ? '（同点）' : '';
    if (a >= WIN_SCORE || b >= WIN_SCORE) return [a >= WIN_SCORE ? g.player1_id : g.player2_id, '40点到達'];
    if (g.player1_shocks >= MAX_SHOCKS) return [g.player2_id, '電流3回'];
    if (g.player2_shocks >= MAX_SHOCKS) return [g.player1_id, '電流3回'];
    if (this.open.length <= 1) return [leader, `椅子残り1脚${tie}`];
    if (g.round_number >= MAX_ROUNDS) return [leader, `8ラウンド終了${tie}`];
    if (Math.abs(a - b) > this.open.reduce((s, n) => s + n, 0)) return [leader, '逆転不可能'];
    return [null, null];
  }

  next() {
    const g = this.gs;
    if (g.winner_id) return this.go('GAME_OVER');
    g.round_number++;
    [g.attacker_id, g.defender_id] = [g.defender_id, g.attacker_id];
    Object.assign(g, { trapped_chair: null, selected_chair: null, last_result: null });
    this.go('DEFENSE_SELECT');
  }

  /* CPU。仕掛けは見ずに、点数の高さと気まぐれだけで選ぶ。 */
  taste(power) {
    const bag = this.open.flatMap((n) => Array(Math.ceil(n ** power)).fill(n));
    return pick(bag);
  }

  cpuMove() {
    const g = this.gs;
    if (!g) return;
    const attacking = g.attacker_id === this.cpu;
    if (this.phase === 'DEFENSE_SELECT' && !attacking) {
      this.later(between(2, 3.5), () => {
        this.act(this.cpu, 'SELECT_CHAIR', { chair_number: this.taste(1.2) });
        this.act(this.cpu, 'CONFIRM_SELECTION');
      });
    }
    if (this.phase === 'ATTACK_SELECT' && attacking) {
      // 何脚かの前で迷ってから座る
      const visits = 1 + Math.floor(Math.random() * 3);
      let t = 1.2;
      for (let i = 0; i < visits; i++) {
        this.later(t, () => this.act(this.cpu, 'SELECT_CHAIR', { chair_number: this.taste(0.8) }));
        t += between(2, 3);
      }
      this.later(t, () => this.act(this.cpu, 'CONFIRM_SELECTION'));
    }
    if (this.phase === 'EXECUTE' && !attacking) this.later(between(3.5, 5.5), () => this.act(this.cpu, 'EXECUTE_SHOCK'));
  }
}
