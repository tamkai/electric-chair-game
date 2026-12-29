/**
 * みんなで見るエレベーターの3D舞台。
 *
 * ルールは知らない。「乗せる」「積み荷を見せる」「落とす」「上がる」といった
 * 演出の命令だけを受け取る。命令を出すのは show.js。
 */
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, MathUtils, Mesh, MeshBasicMaterial,
  PlaneGeometry, PointLight, RepeatWrapping, RoundedBoxGeometry, SRGBColorSpace, SphereGeometry, TorusGeometry, Vector3,
} from '../../static/framework/kit/3d/three.js';
import { esc } from '../../static/framework/kit/ui.js';
import { Character, GOLD, angleTo, goldBar, paint } from './models.js';
import { View, damp, rand, reducedMotion, tryCreate } from '../../static/framework/kit/3d/view.js';

const SLOT = 1.34;        // 1人分の幅
const CAGE_H = 4.0;       // かごの高さ
const DEPTH = 2.2;
const STOREY = 8;         // 1階分の高さ
const SHAFT = 5;          // 同時に置く階の数
const smooth = (t) => t * t * (3 - 2 * t);
const back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

const mesh = (geometry, material, x = 0, y = 0, z = 0, parent = null) => {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent?.add(m);
  return m;
};

/** 昇降路のタイル壁。 */
function tileTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0f5a57';
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 4; col++) {
      const x = col * 64 + (row % 2) * 32, y = row * 32;
      g.fillStyle = `hsl(${175 + (row * 7 + col * 5) % 6} 62% ${24 + ((row * 13 + col * 29) % 5) * 1.1}%)`;
      g.fillRect(x + 1.5, y + 1.5, 61, 29);
      g.fillStyle = 'rgba(255,255,255,.07)';
      g.fillRect(x + 1.5, y + 1.5, 61, 4);
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export class ElevatorStage extends View {
  /** inset: 文字を重ねるために空けておく上下の割合（0〜1）。 */
  constructor(host, { inset = { top: 0, bottom: 0 }, ...options } = {}) {
    super(host, options);
    this.inset = inset;
    this.side = 0;          // 右側を文字の板でふさぐ割合
    this.riders = new Map();
    this.travel = 0;        // 上がった高さ
    this.focus = null;      // カメラが寄る相手
    this.follow = 0;        // 落ちる人を追って下を見る量
    this.alarm = 0;
    this.cageY = 0; this.cageTilt = 0; this.sag = 0;
    this.debris = [];
    this.labels = document.createElement('div');
    this.labels.className = 'stage-labels';
    host.append(this.labels);
    this.buildShaft();
    this.cage = new Group();
    this.scene.add(this.cage);
    this.setCast([]);
    const cam = this.key.shadow.camera;
    Object.assign(cam, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 30 });
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.03;
    this.start();
  }

  /* --- 組み立て --- */

  buildShaft() {
    const texture = tileTexture();
    texture.repeat.set(17, SHAFT * STOREY / 2);
    this.wallTexture = texture;
    const wall = mesh(new PlaneGeometry(34, SHAFT * STOREY), paint('#ffffff', { rough: 0.5 }).clone(), 0, 0, -2.6, this.scene);
    wall.material.map = texture;

    const brass = paint('#d99a2b', { rough: 0.35, metal: 0.6 });
    const stone = paint('#e8dcc0', { rough: 0.8 });
    const carpet = paint('#c93426', { rough: 0.95 });
    const door = paint('#f0a53a', { glow: 0.3 });
    this.storeys = Array.from({ length: SHAFT }, () => {
      const g = new Group();
      mesh(new BoxGeometry(34, 0.34, 0.24), brass, 0, -0.34, -2.5, g);
      mesh(new BoxGeometry(34, 0.1, 0.34), stone, 0, -0.1, -2.5, g);
      const ledges = [-1, 1].map((side) => {
        const l = new Group();
        mesh(new BoxGeometry(14, 0.44, DEPTH + 0.6), stone, side * 7, -0.24, -0.5, l);
        mesh(new BoxGeometry(14, 0.06, 1.3), carpet, side * 7, 0.01, -0.1, l);
        mesh(new BoxGeometry(14, 0.12, 0.08), brass, side * 7, -0.06, 0.82, l);
        for (const x of [2.1, 6.4]) { // 奥の部屋の明かりがもれる入口
          mesh(new BoxGeometry(1.7, 2.5, 0.1), door, side * x, 1.25, -2.5, l);
          mesh(new CylinderGeometry(0.85, 0.85, 0.1, 32, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), door, side * x, 2.5, -2.5, l);
          const arch = mesh(new TorusGeometry(0.92, 0.1, 12, 32, Math.PI), brass, side * x, 2.5, -2.45, l);
          arch.castShadow = true;
          for (const s of [-1, 1]) mesh(new BoxGeometry(0.2, 2.5, 0.24), brass, side * x + s * 0.92, 1.25, -2.45, l);
        }
        g.add(l);
        return { side, l };
      });
      this.scene.add(g);
      return { g, ledges };
    });
  }

  /** 人数に合わせて、かごを作り直す。 */
  buildCage(n) {
    this.cage.clear();
    const w = this.width = Math.max(3, n) * SLOT + 0.5;
    const brass = GOLD(), wood = paint('#7d2f22', { rough: 0.55 }), plank = paint('#b3442e', { rough: 0.7 });
    const half = w / 2;
    // 床は1人1枚。落ちる人の床だけが抜ける
    this.panels = Array.from({ length: n }, (_, i) => {
      const hinge = new Group();
      hinge.position.set(this.slotX(i, n), 0, -DEPTH / 2);
      const board = mesh(new RoundedBoxGeometry(SLOT - 0.03, 0.14, DEPTH, 2, 0.03), i % 2 ? plank : paint('#c5533a', { rough: 0.7 }), 0, -0.07, DEPTH / 2, hinge);
      board.castShadow = true;
      this.cage.add(hinge);
      return { hinge, angle: 0, to: 0 };
    });
    mesh(new BoxGeometry(w, 0.24, 0.16), brass, 0, -0.1, DEPTH / 2 + 0.06, this.cage);
    mesh(new BoxGeometry(w, 0.24, 0.16), brass, 0, -0.1, -DEPTH / 2 - 0.06, this.cage);
    mesh(new RoundedBoxGeometry(w + 0.36, 0.3, DEPTH + 0.36, 3, 0.08), wood, 0, CAGE_H, 0, this.cage).castShadow = true;
    mesh(new RoundedBoxGeometry(w + 0.5, 0.12, DEPTH + 0.5, 3, 0.05), brass, 0, CAGE_H - 0.18, 0, this.cage);
    for (const x of [-half, half]) {
      for (const z of [-DEPTH / 2, DEPTH / 2]) mesh(new CylinderGeometry(0.075, 0.075, CAGE_H, 16), brass, x, CAGE_H / 2, z, this.cage).castShadow = true;
      mesh(new BoxGeometry(0.06, 0.06, DEPTH), brass, x, 1, 0, this.cage);
    }
    const bars = Math.round(w / 0.42);
    for (let i = 1; i < bars; i++) mesh(new CylinderGeometry(0.022, 0.022, CAGE_H, 6), brass, -half + i * w / bars, CAGE_H / 2, -DEPTH / 2, this.cage);
    for (const y of [0.9, 2.9]) mesh(new BoxGeometry(w, 0.05, 0.05), brass, 0, y, -DEPTH / 2, this.cage);
    const lights = Math.max(3, n);
    this.bulbs = Array.from({ length: lights }, (_, i) =>
      mesh(new SphereGeometry(0.1, 16, 12), new MeshBasicMaterial({ color: '#ffe9ad' }), this.slotX(i, lights), CAGE_H - 0.28, DEPTH / 2 + 0.16, this.cage));
    this.lamp = new PointLight('#ffe2a8', 6, 9, 1.6);
    this.lamp.position.set(0, CAGE_H - 0.7, 0.9);
    this.cage.add(this.lamp);

    // ワイヤー3本と滑車。切れるときは1本ずつ
    const steel = paint('#cfd6d6', { rough: 0.35, metal: 0.6 });
    mesh(new TorusGeometry(0.34, 0.09, 12, 32), brass, 0, CAGE_H + 0.5, 0, this.cage);
    this.cables = [-0.2, 0, 0.2].map((x) => {
      const cable = new Group();
      cable.position.set(x, CAGE_H + 0.75, 0);
      mesh(new CylinderGeometry(0.035, 0.035, 14, 8), steel, 0, 7, 0, cable);
      this.cage.add(cable);
      return { cable, cut: false, v: 0 };
    });
    for (const { ledges } of this.storeys) ledges.forEach(({ side, l }) => { l.position.x = side * (half + 0.22); });
  }

  slotX(i, n = this.riders.size) { return (i - (n - 1) / 2) * SLOT; }

  /** 乗る人の顔ぶれ。変わったときだけ作り直す。 */
  setCast(players) {
    const key = players.map((p) => `${p.id}:${p.char}:${p.name}`).join();
    if (key === this.castKey) return;
    this.castKey = key;
    this.interrupt();
    for (const r of this.riders.values()) { this.scene.remove(r.who.group); r.label.remove(); }
    this.riders.clear();
    this.buildCage(players.length);
    players.forEach((p, i) => {
      const who = new Character(p.char);
      const label = document.createElement('div');
      label.className = 'rider';
      label.style.setProperty('--c', who.cast.color);
      label.innerHTML = `<b class="say" hidden></b><b class="count" hidden></b><span class="who">${esc(p.name)}</span>`;
      this.labels.append(label);
      this.scene.add(who.group);
      who.group.visible = false;
      this.riders.set(p.id, { id: p.id, who, label, slot: this.slotX(i, players.length), panel: this.panels[i], x: 0, y: 0, z: 0, spin: 0, aboard: false, gone: false, walk: null });
    });
  }

  /* --- 状態の反映 --- */

  /** 始まる前の顔見せ。新しく来た人は手を挙げる。 */
  lineUp(players, { focus = null } = {}) {
    const known = new Set([...this.riders.values()].map((r) => `${r.id}:${r.who.cast.id}`));
    const key = this.castKey;
    this.setCast(players);
    if (key !== this.castKey || !this.lined) {
      this.clear();
      this.lined = true;
      for (const r of this.riders.values()) {
        r.aboard = true; r.x = r.slot;
        r.who.group.visible = true;
        if (known.has(`${r.id}:${r.who.cast.id}`)) continue;
        r.who.pose = 'cheer';
        setTimeout(() => { if (r.who.pose === 'cheer' && this.lined) r.who.pose = 'idle'; }, 1500);
      }
    }
    for (const r of this.riders.values()) if (focus) r.who.pose = r.id === focus ? 'cheer' : 'idle';
    this.focus = this.riders.get(focus) ?? null;
  }

  /** 次の階の準備。全員おろして、床とワイヤーを直す。 */
  clear() {
    this.interrupt();
    this.cageY = 0;
    this.travel = Math.ceil(this.travel / STOREY - 0.01) * STOREY; // 上がる途中で止められても、階の高さにそろえる
    this.lined = false;
    this.focus = null; this.follow = 0; this.alarm = 0; this.sag = 0; this.cageTilt = 0; this.podium = false;
    for (const d of this.debris) this.scene.remove(d.mesh);
    this.debris = [];
    for (const c of this.cables) { c.cut = false; c.cable.position.y = CAGE_H + 0.75; c.cable.rotation.z = 0; }
    for (const p of this.panels) p.to = 0;
    for (const r of this.riders.values()) {
      Object.assign(r, { aboard: false, gone: false, walk: null, y: 0, z: 0, spin: 0 });
      r.who.group.visible = false;
      r.who.group.scale.setScalar(1);
      r.who.pose = 'idle'; r.who.moodTo = 0; r.who.wobble = 0;
      r.who.load.set(0); r.who.load.setCovered(false, { animate: false });
      this.count(r.id, null); this.say(r.id, null);
    }
  }

  /** 布をかぶせたお宝を持って乗ってくる。 */
  board(id, { animate = true } = {}) {
    const r = this.riders.get(id);
    if (!r || r.aboard) return;
    r.aboard = true;
    const { who } = r;
    who.group.visible = true;
    who.pose = animate ? 'walk' : 'carry';
    who.arm = 2.6;
    who.load.setCovered(true, { animate: false });
    const side = r.slot < 0 ? -1 : 1;
    r.walk = animate ? { from: side * (this.width / 2 + 4.6), at: 0, time: 1.1 + Math.abs(side * (this.width / 2) - r.slot) * 0.16 } : null;
    if (!animate) r.x = r.slot;
  }

  /** やっぱり考え直す人は、いったん降りる。 */
  leave(id) {
    const r = this.riders.get(id);
    if (!r?.aboard) return;
    r.aboard = false;
    r.walk = null;
    r.who.group.visible = false;
    this.say(id, null);
  }

  say(id, text) {
    const el = this.riders.get(id)?.label.querySelector('.say');
    if (!el || el.textContent === (text ?? '')) return;
    el.textContent = text ?? '';
    el.hidden = !text;
  }

  count(id, n) {
    const el = this.riders.get(id)?.label.querySelector('.count');
    if (!el) return;
    el.hidden = n === null;
    el.textContent = n ?? '';
  }

  /* --- 演出 --- */

  /**
   * 少ない人から順に中身を見せ、重すぎたら重い人から落とす。
   * on(場面, 値) で、文字と音を担当する側に進み具合を伝える。
   */
  reveal({ picks, limit, result, riders, underdogs = [] }, on = () => {}) {
    return this.play(async ({ wait, tween }) => {
      for (const id of result.order) { // 途中から見た画面でも、全員が乗っているところから始める
        const r = this.riders.get(id);
        this.board(id, { animate: false });
        Object.assign(r, { walk: null, x: r.slot });
        r.who.pose = 'carry';
      }
      on('start');
      await wait(1.1);
      let total = 0;
      for (const [i, id] of result.order.entries()) {
        const r = this.riders.get(id);
        const left = result.order.length - i;
        this.focus = r;
        await wait(left <= 2 ? 0.75 : 0.4); // 最後の2人はためる
        r.who.load.setCovered(false);
        r.who.load.set(picks[id]);
        r.who.squash = 0.2;
        r.who.pose = picks[id] >= 7 ? 'strain' : 'carry';
        this.count(id, picks[id]);
        total += picks[id];
        this.sag = Math.min(1, total / limit) * 0.35;
        on('open', { id, count: picks[id], total, index: i });
        if (total > limit) this.alarm = 1;
        await wait(0.55 + picks[id] * 0.035);
      }
      this.focus = null;
      await wait(0.7);

      if (!result.falls.length) {
        on('safe', { total });
        for (const id of result.order) { const w = this.riders.get(id).who; w.pose = 'cheer'; this.say(id, null); }
        this.sag = 0;
        await wait(1.7);
        await this.honor({ picks, result, underdogs, wait }, on);
        return;
      }

      on('over', { total });
      for (const id of result.order) this.riders.get(id).who.moodTo = 1;
      this.shake = 0.25;
      await wait(0.9);
      for (const c of this.cables) { // ブチ、ブチ、ブチッ
        c.cut = true; c.v = 2;
        this.shake = 0.7;
        this.cageTilt = rand(0.02, 0.035) * (Math.random() < 0.5 ? -1 : 1);
        on('snap');
        await wait(0.42);
        this.shake = 0.2;
      }
      const from = this.cageY;
      on('drop');
      await tween(0.24, (t) => { this.cageY = from - 0.75 * t * t; });
      this.shake = 1;
      await wait(0.16);
      this.shake = 0;
      this.cageTilt = 0;

      for (const [k, group] of result.falls.entries()) {
        const fallers = group.map((id) => this.riders.get(id));
        this.focus = fallers[Math.floor(fallers.length / 2)];
        on('worst', { ids: group, first: k === 0 });
        for (const r of fallers) { r.who.wobble = 1; r.who.pose = 'strain'; }
        await wait(k === 0 ? 1.35 : 0.9);
        on('fall', { ids: group });
        fallers.forEach((r) => {
          r.panel.to = 1.9;
          r.who.pose = 'fall';
          r.gone = true;
          this.count(r.id, null); this.say(r.id, null);
          this.scatter(r, picks[r.id]);
          r.who.load.set(0);
        });
        await tween(0.12, () => {}); // 一瞬だけ宙に浮く
        const y0 = this.cageY, spins = fallers.map(() => rand(-3.5, 3.5));
        await tween(1.35, (t) => {
          const d = 15 * t * t;
          this.follow = Math.min(10, Math.max(0, d - 0.4));
          fallers.forEach((r, i) => { r.y = y0 - d; r.spin = spins[i] * t; r.z = 0.5 * t; });
        });
        fallers.forEach((r) => { r.who.group.visible = false; });
        on('crash');
        this.shake = 0.9;
        await wait(0.3);
        this.shake = 0;
        this.follow = 0;
        total -= group.reduce((sum, id) => sum + picks[id], 0);
        on('lighter', { total });
        const y1 = this.cageY;
        await tween(0.5, (t) => { this.cageY = y1 + (k === result.falls.length - 1 ? -y1 : 0.12) * back(t); }); // 軽くなって浮く
        this.sag = Math.min(1, total / limit) * 0.35;
      }
      this.focus = null;
      this.alarm = 0;
      for (const id of riders) {
        const w = this.riders.get(id).who;
        w.moodTo = 0; w.wobble = 0; w.pose = 'cheer';
      }
      on('settled', { total, riders });
      await wait(1.5);
      await this.honor({ picks, result, underdogs, wait }, on);
    });
  }

  /** 得点が増える人の紹介。最下位の人は欲ばり王より倍率が高いので、そちらだけを見せる。 */
  async honor({ picks, result, underdogs, wait }, on) {
    const king = result.king && !underdogs.includes(result.king) ? result.king : null;
    for (const [step, ids] of [['king', king ? [king] : []], ['underdog', underdogs]]) {
      if (!ids.length) continue;
      this.focus = this.riders.get(ids[0]);
      for (const id of ids) {
        const r = this.riders.get(id);
        r.who.pose = 'cheer';
        this.count(id, `${picks[id]}×${result.times[id]}`);
        this.say(id, null);
        for (let i = 0; i < 14; i++) this.toss(new Vector3(r.slot, 2.2, 0.4), new Vector3(rand(-2, 2), rand(2, 5), rand(0, 2)), true);
      }
      on(step, { id: ids[0], ids });
      await wait(1.9);
    }
    this.focus = null;
  }

  /** 途中で開き直した画面に、結果のあとの様子だけを見せる。 */
  showResult({ picks, result }) {
    this.clear();
    for (const id of result.order) {
      const r = this.riders.get(id);
      if (!result.riding.includes(id)) { r.gone = true; r.panel.to = 1.9; continue; }
      this.board(id, { animate: false });
      r.who.load.setCovered(false, { animate: false });
      r.who.load.set(picks[id], { drop: false });
      r.who.pose = 'cheer';
      this.count(id, picks[id]);
    }
    if (result.falls.length) this.cables.forEach((c) => { c.cut = true; c.cable.position.y = 60; });
  }

  /** 次の階へ。残った人を乗せたまま上がる。 */
  ride(storeys = 1, seconds = 2.3) {
    return this.play(async ({ tween, wait }) => {
      this.focus = null; this.follow = 0; this.alarm = 0;
      for (const c of this.cables) { c.cut = false; c.cable.position.y = CAGE_H + 0.75; c.cable.rotation.z = 0; }
      for (const r of this.riders.values()) this.count(r.id, null);
      const from = this.travel, y = this.cageY;
      await tween(seconds, (t) => { this.travel = from + STOREY * storeys * smooth(t); this.cageY = y * (1 - t); });
      this.travel = from + STOREY * storeys;
      await wait(0.25);
    });
  }

  /** 表彰。順位の高い人ほど高い金塊の台に乗る。 */
  celebrate(ranking, winners, on = () => {}) {
    return this.play(async ({ wait }) => {
      this.podium = true;
      const steps = [2.0, 1.25, 0.7, 0.35];
      const scores = [...new Set(ranking.map((p) => p.score))];
      ranking.forEach((p) => {
        const r = this.riders.get(p.id), place = scores.indexOf(p.score);
        const high = steps[place] ?? 0.13;
        Object.assign(r, { aboard: true, gone: false, walk: null, x: r.slot, y: high, z: 0, spin: 0 });
        r.who.group.visible = true;
        r.who.pose = winners.includes(p.id) ? 'cheer' : place <= 2 ? 'idle' : 'sad';
        r.who.load.set(0); r.who.load.setCovered(false, { animate: false });
        for (let k = 0; k * 0.13 < high - 0.02; k++) {
          for (const x of [-0.31, 0.31]) {
            const bar = goldBar();
            bar.position.set(r.slot + x * 0.98, (k + 0.5) * 0.13, 0);
            bar.scale.set(0.98, 1, 2.6);
            this.scene.add(bar);
            this.debris.push({ mesh: bar, still: true });
          }
        }
      });
      on('winner');
      for (let k = 0; k < 7; k++) {
        const r = this.riders.get(winners[k % winners.length]);
        for (let i = 0; i < 12; i++) this.toss(new Vector3(r.slot, r.y + 1.7, 0.2), new Vector3(rand(-2.6, 2.6), rand(3, 6), rand(0, 2.4)), true);
        await wait(0.55);
      }
    });
  }

  /** 落ちる人が持っていた金塊をばらまく。 */
  scatter(r, n) {
    const at = r.who.group.position;
    for (let i = 0; i < n; i++) this.toss(new Vector3(at.x, at.y + r.who.top + i * 0.13, 0), new Vector3(rand(-1.3, 1.3), rand(0.5, 3), rand(0.2, 1.8)));
  }

  toss(from, velocity, small = false) {
    if (this.debris.length > 220) return;
    const bar = goldBar();
    bar.castShadow = false;
    bar.position.copy(from);
    if (small) bar.scale.setScalar(rand(0.25, 0.42));
    this.scene.add(bar);
    this.debris.push({ mesh: bar, v: velocity, spin: new Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)) });
  }

  /* --- 毎フレーム --- */

  cameraGoal() {
    const { aspect, fov } = this.camera;
    const tanV = Math.tan(MathUtils.degToRad(fov / 2));
    const insetTop = this.lobbyTop || this.inset.top;
    const free = 1 - insetTop - this.inset.bottom;
    const drift = reducedMotion ? 0 : Math.sin(this.now * 0.3) * 0.25;
    const tall = CAGE_H + 1.5;
    const whole = Math.max((this.width / 2 + 0.55) / (tanV * aspect * (1 - this.side)), tall / 2 / (tanV * free));
    let d = whole, x = 0, y = CAGE_H / 2 - 0.2 + this.cageY * 0.8, rate = 3;
    if (this.focus) {
      // 横長では少しだけ寄る。縦長の画面では1人が大きく見えるまで寄る
      const near = Math.max(1.9 / (tanV * aspect), 2.2 / (tanV * free));
      d = MathUtils.lerp(whole, Math.min(whole, near), aspect < 1 ? 0.8 : 0.5);
      x = this.focus.slot * (aspect < 1 ? 1 : 0.62);
      y = 1.7 + this.cageY * 0.8;
      rate = 4.2;
    }
    x += this.side * d * tanV * aspect;
    if (this.follow) { y -= this.follow; rate = 11; }
    const shift = (this.inset.bottom - insetTop) / 2 * d * tanV * 2; // 文字で隠れる分だけずらす
    return { eye: new Vector3(x * 0.8 + drift, y + 0.75 - shift, d + DEPTH / 2), look: new Vector3(x, y - shift, 0), rate };
  }

  update(dt) {
    const t = this.now;
    const half = SHAFT / 2;
    this.storeys.forEach(({ g }, i) => {
      g.position.y = MathUtils.euclideanModulo(i * STOREY - this.travel + STOREY * half, SHAFT * STOREY) - STOREY * half;
    });
    this.wallTexture.offset.y = MathUtils.euclideanModulo(this.travel / 2, 1);

    const bounce = Math.sin(t * 1.4) * 0.018;
    this.sagNow = damp(this.sagNow ?? 0, this.sag, 6, dt);
    this.tiltNow = damp(this.tiltNow ?? 0, this.cageTilt, 14, dt);
    this.cage.position.y = this.cageY - this.sagNow + bounce;
    this.cage.rotation.z = this.tiltNow;
    const flash = this.alarm ? 0.5 + 0.5 * Math.sin(t * 13) : 0;
    this.lampColor ??= { calm: new Color('#ffe2a8'), alarm: new Color('#ff2d16') };
    this.lamp.color.copy(this.lampColor.calm).lerp(this.lampColor.alarm, this.alarm ? 0.9 : 0);
    this.lamp.intensity = this.alarm ? 6 + flash * 26 : 6;
    this.bulbs.forEach((b) => b.material.color.set(this.alarm ? (flash > 0.5 ? '#ff3a1e' : '#5a130b') : '#ffe9ad'));

    for (const p of this.panels) {
      p.v = ((p.v ?? 0) + (p.to - p.angle) * 170 * dt) * Math.exp(-9 * dt); // ばねで揺れながら開く
      p.angle += p.v * dt;
      p.hinge.rotation.x = p.angle;
    }
    for (const c of this.cables) {
      if (!c.cut || c.cable.position.y > 40) continue;
      c.v += 30 * dt;
      c.cable.position.y += c.v * dt;
      c.cable.rotation.z = Math.sin(c.v * 1.4) * 0.22;
    }

    for (const r of this.riders.values()) {
      const g = r.who.group;
      if (!g.visible) continue;
      let face = 0;
      if (r.walk) {
        r.walk.at = Math.min(1, r.walk.at + dt / r.walk.time);
        r.x = MathUtils.lerp(r.walk.from, r.slot, r.walk.at);
        face = r.walk.at < 0.94 ? Math.sign(r.slot - r.walk.from) * 1.15 : 0;
        if (r.walk.at >= 1) { r.walk = null; r.who.pose = 'carry'; }
      }
      const inCage = Math.abs(r.x) < this.width / 2;
      const base = r.gone ? r.y : (inCage ? this.cage.position.y : 0) + r.y;
      g.position.set(r.x, base - (inCage && !r.gone ? Math.sin(this.tiltNow) * -r.x : 0), r.z);
      g.rotation.y = angleTo(g.rotation.y, face, 1 - Math.exp(-12 * dt));
      g.rotation.z = r.spin + (inCage && !r.gone ? this.tiltNow : 0);
      r.who.update(dt, t);
    }

    this.debris = this.debris.filter((d) => {
      if (d.still) return true;
      d.v.y -= 11 * dt;
      d.mesh.position.addScaledVector(d.v, dt);
      d.mesh.rotation.x += d.spin.x * dt; d.mesh.rotation.y += d.spin.y * dt; d.mesh.rotation.z += d.spin.z * dt;
      if (d.mesh.position.y > -18) return true;
      this.scene.remove(d.mesh);
      return false;
    });
  }

  afterCamera() {
    if (!this.size) return;
    this.labels.classList.toggle('is-away', this.follow > 1);
    for (const r of this.riders.values()) {
      const show = r.who.group.visible && !r.gone && !r.walk;
      r.label.hidden = !show;
      if (!show) continue;
      const p = r.who.group.position;
      const top = this.toScreen(new Vector3(p.x, p.y + r.who.top + r.who.load.height + 0.16, 0));
      const foot = this.toScreen(new Vector3(p.x, p.y - (this.podium ? r.y : 0) - 0.32, DEPTH / 2));
      r.label.style.transform = `translate(${top.x.toFixed(1)}px,${top.y.toFixed(1)}px)`;
      r.label.style.setProperty('--foot', `${(foot.y - top.y).toFixed(1)}px`);
    }
    // 名前と吹き出しが、となりの人とぶつからない幅に収める
    const a = this.toScreen(new Vector3(0, 0, 0)).x, b = this.toScreen(new Vector3(SLOT, 0, 0)).x;
    this.labels.style.setProperty('--slot', `${(b - a).toFixed(1)}px`);
  }
}

export const createElevator = (host, options) => tryCreate(() => new ElevatorStage(host, options), host);
