// 試合そのもの。画面・音・通信に依存せず、起きたことは emit() で知らせる。
import { MOVE, WEAPONS, CLASSES, SKILL, GRENADE, MECH, MATCH, MODES, ZONE, cleanMode, DIFFICULTY, BOT_NAMES, BOT_GUNS } from './config.js';
import { buildMap } from './map-data.js';
import { Physics } from './physics.js';
import { Nav } from './nav.js';
import { BotBrain } from './bots.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const TICK = 1 / 60;
const STILL = Object.freeze({ f: 0, r: 0 });
export const newCmd = () => ({ f: 0, r: 0, jump: false, sprint: false, crouch: false, slide: false, fire: false, ads: false, reload: false, skill: false, nade: false });

export class Sim {
  constructor(o = {}) {
    const { difficulty = 'normal', seed = (Math.random() * 1e9) | 0, emit = () => {}, remote = false, mode = 'team' } = o;
    this.mode = cleanMode(mode); this.target = MODES[this.mode].target;
    this.emit = emit;
    this.seed = seed >>> 0;
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.setup(o); this.stage = this.map.stage;
    this.zone = this.mode === 'zone' ? { i: 0, t: ZONE.first, own: -1, both: false, open: false } : null; // i=場所 open=得点できる own=制圧中のチーム both=取り合い中
    if (this.zone && this.nav) this.stand = this.map.zones.map(q => this.nav.nodes.filter(n => Math.abs(n.y - q.y) < 0.6 && Math.hypot(n.x - q.x, n.z - q.z) < q.r - 0.8));
    this.clock = 0;
    this.score = [0, 0];
    this.time = MATCH.time;
    this.phase = 'countdown';
    this.count = MATCH.countdown;
    this.nades = []; this.nAcc = 0; this.nadeCd = GRENADE.cd;
    this.domes = []; this.core = { on: false, t: MECH.first, age: 0, rider: -1, go: [true, true] }; // オーバーコアと、いま乗っている人
    this.actors = []; this.people(o); for (const a of this.actors) this.spawn(a);
  }
  // 場所の用意と、人の用意。オープンワールド（roam.js）では別のものに替える
  setup({ stage = 'station', remote = false }) { this.map = buildMap(stage); this.phys = new Physics(this.map.solids); this.nav = remote ? null : new Nav(this.phys, this.map.bounds); } // 参加者の端末ではCPUを動かさない
  people({ playerName = 'PLAYER', human = true, cls: pCls = 'esper', weapon: pWpn = 'rifle', roster = null, remote = false }) {
    const cls = ['esper', 'support', 'assassin', 'tank', 'assassin', 'esper'];
    for (let i = 0; i < MATCH.perTeam * 2; i++) {
      const P = roster ? roster[i] : human && i === 0 ? { name: playerName, cls: pCls, weapon: pWpn } : null, me = !!P;
      const a = { id: i, team: i < MATCH.perTeam ? 0 : 1, human: me, cls: me && Object.hasOwn(CLASSES, P.cls) ? P.cls : cls[i], weapon: me && Object.hasOwn(WEAPONS, P.weapon) ? P.weapon : BOT_GUNS[cls[i]][Math.floor(this.rand() * BOT_GUNS[cls[i]].length)], charge: 0,
        name: me ? P.name : (BOT_NAMES[human && !roster ? i - 1 : i] || 'CPU' + i), cmd: newCmd(),
        kills: 0, deaths: 0, shots: 0, hits: 0, heads: 0, streak: 0, best: 0, cap: 0 };
      this.actors.push(a);
      if (!me && !remote) a.brain = new BotBrain(this, a);
    }
  }
  rand() { // mulberry32。種を固定すればテストで再現できる
    let t = this.seed = (this.seed + 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  spawn(a) {
    if (a.mech > 0) this.mechEnd(a, 'gone');
    const list = (this.phase === 'countdown' ? this.map.line : this.map.spawns)[a.team];
    let best = list[0], bs = -Infinity;
    for (const s of list) {
      let score = this.rand();
      for (const o of this.actors) if (o !== a && o.alive) {
        const d = Math.hypot(o.x - s.x, o.z - s.z);
        score += o.team === a.team ? (d < 1.5 ? -50 : 0) : Math.min(d, 40) * 0.2;
        if (o.team !== a.team && (d < 7 || this.phys.clear(this.eye(o), { x: s.x, y: s.y + 1.3, z: s.z }))) score -= 8 + Math.max(0, 30 - d) * 0.3; // 見えている所には、ほかがある限り復帰させない
      }
      if (score > bs) { bs = score; best = s; }
    }
    this.appear(a, best);
  }
  // plus などは、オープンワールドの強化で変わる値。なければ元のまま（plus=体力 fast=足の速さ quick=装填 wit=スキル arm=グレネード heal=回復の始まり）
  appear(a, best) {
    if (a.next) { a.cls = a.next.cls; a.weapon = a.next.weapon; a.next = null; } // 装備の変更は復帰時に反映
    a.maxHp = Math.round((CLASSES[a.cls].hp + (a.plus || 0)) * (a.tough || 1));
    Object.assign(a, { x: best.x, y: best.y, z: best.z, yaw: best.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, air: false,
      hp: a.maxHp, alive: true, ammo: WEAPONS[a.weapon].mag, sk: null, cloak: 0, skHeld: true, burstN: 0, reload: 0, nadeH: 0, nadeCd: 0, fireT: 0, bloom: 0, aim: 0, slide: 0, slideCd: 0, sx: 0, sz: 0,
      mech: 0, armor: 0, boot: 0, ejT: 0, pnT: 0, pnW: 0, kb: 0, low: false, eyeH: MOVE.eye, hurtT: 99, protect: MATCH.protect, respawn: 0, stepD: 0, coyote: 0, jumpBuf: 0, recoil: 0 });
    a.brain?.reset(); a.hist = []; if (a.inq) a.spawnHold = a.gen = ((a.gen || 0) % 250) + 1;
    this.emit('spawn', { a });
  }
  // 途中参加はCPUと交代し、抜けた席はCPUが引き継ぐ
  takeSeat(a, { name, cls, weapon }) {
    Object.assign(a, { brain: null, human: true, name, inq: [], ack: 0, tb: 0, dry: 0, cmd: newCmd(), kills: 0, deaths: 0, shots: 0, hits: 0, heads: 0, streak: 0, best: 0, cap: 0, charge: 0, next: { cls, weapon } });
    this.spawn(a);
  }
  leaveSeat(a) {
    Object.assign(a, { human: false, inq: null, vt: undefined, cmd: newCmd(), name: BOT_NAMES[a.id] || 'CPU' + a.id, next: null });
    a.brain = new BotBrain(this, a); this.spawn(a);
  }
  // 離れた参加者の入力を、届いた順に 1/60 秒ずつ進める。実時間より速くは進めない
  remoteTicks(a, dt) {
    const q = a.inq; a.tb = Math.min(0.2, a.tb + dt * 1.03);
    if (q.length) a.dry = 0; else if ((a.dry += dt) > 0.4) { a.cmd = newCmd(); if (a.alive && this.phase === 'live') this.tick(a, dt); return; }
    while (q.length > 24) a.ack = q.shift().s;
    while (q.length && a.tb >= TICK - 1e-6) {
      const i = q.shift(); a.tb -= TICK; a.ack = i.s;
      if (!a.alive || a.spawnHold && i.g !== a.spawnHold) continue; // 復帰前に送られた入力は捨てる
      a.cmd = i.cmd; a.yaw = i.yaw; a.pitch = i.pitch; a.vt = i.vt;
      if (this.phase === 'live') this.tick(a, TICK);
      if (this.phase === 'end') return;
    }
  }
  // 撃った人の画面に見えていた時刻の位置へ戻す
  past(e, t) {
    const H = e.hist; if (t === undefined || !H?.length || t >= this.clock) return e;
    t = Math.max(t, this.clock - 0.4);
    for (let i = H.length - 1; i >= 0; i--) if (H[i].t <= t) {
      const p = H[i], n = H[i + 1] || { t: this.clock, x: e.x, y: e.y, z: e.z }, k = Math.min(1, (t - p.t) / (n.t - p.t || 1));
      if (Math.hypot(n.x - p.x, n.z - p.z) > 3) return p;
      return { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k, z: p.z + (n.z - p.z) * k, low: p.low, mech: p.mech };
    }
    return H[0];
  }
  eye(a) { return { x: a.x, y: a.y + a.eyeH, z: a.z }; }

  step(dt) {
    if (this.phase === 'end') return;
    this.clock += dt;
    if (this.phase === 'countdown') {
      for (const a of this.actors) if (a.inq) this.remoteTicks(a, dt);
      const was = Math.ceil(this.count); this.count -= dt;
      if (Math.ceil(this.count) !== was) this.emit('count', { n: Math.max(0, Math.ceil(this.count)) });
      if (this.count <= 0) this.phase = 'live';
      return;
    }
    this.time = Math.max(0, this.time - dt);
    this.domes = this.domes.filter(d => (d.t -= dt) > 0 || (this.emit('domeEnd', { dome: d }), false));
    for (const a of this.actors) {
      if (!a.alive) { a.respawn -= dt; if (a.respawn <= 0) this.spawn(a); if (a.inq) this.remoteTicks(a, dt); continue; }
      if (a.inq) this.remoteTicks(a, dt); else { a.brain?.update(dt); this.tick(a, dt); }
      if (this.phase === 'end') return;
    }
    this.nadeStep(dt); if (this.phase === 'end') return;
    if (this.keepPast) for (const a of this.actors) { const H = a.hist ||= []; H.push({ t: this.clock, x: a.x, y: a.y, z: a.z, low: a.low, mech: a.mech }); while (H[0].t < this.clock - 0.5) H.shift(); }
    this.coreStep(dt); if (this.zone) this.zoneStep(dt); if (this.phase !== 'end' && this.time <= 0) this.finish();
  }
  tick(a, dt) {
    if (a.mech > 0) return this.mechTick(a, dt);
    this.skills(a, dt);
    if (this.phase === 'end') return;
    if (a.sk?.k === 'meteor') this.meteor(a, dt); else this.move(a, dt);
    if (this.phase !== 'end' && a.alive) this.combat(a, dt);
  }
  finish() {
    this.phase = 'end';
    this.score = this.score.map(Math.floor); this.emit('end', { winner: this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1 });
  }

  move(a, dt) {
    const big = a.mech > 0, c = a.boot > 0 ? STILL : a.cmd, P = this.phys, R = big ? MECH.radius : MOVE.radius;
    a.slideCd = Math.max(0, a.slideCd - dt); a.slide = Math.max(0, a.slide - dt);
    const len = Math.hypot(c.f, c.r), sn = Math.sin(a.yaw), cs = Math.cos(a.yaw);
    const dx = len > 0.05 ? (-sn * c.f + cs * c.r) / Math.max(1, len) : 0;
    const dz = len > 0.05 ? (-cs * c.f - sn * c.r) / Math.max(1, len) : 0;
    const beam = a.sk?.k === 'beam';
    if (c.slide && !big && !beam && a.slide <= 0 && a.slideCd <= 0 && !a.air && len > 0.2) {
      a.slide = MOVE.slideTime; a.slideCd = MOVE.slideCd + MOVE.slideTime;
      a.sx = dx / (Math.hypot(dx, dz) || 1); a.sz = dz / (Math.hypot(dx, dz) || 1);
      this.emit('slide', { a });
    }
    // 頭上がふさがっている間は立ち上がらない
    a.low = !big && (a.slide > 0 || (c.crouch && !a.air) || (a.low && P.blocked(a.x, a.z, a.y)));
    a.sprinting = c.sprint && c.f > 0.3 && !a.low && (big || !c.ads && !c.fire);
    if (a.slide > 0) {
      const s = MOVE.slideSpeed * (0.55 + 0.45 * a.slide / MOVE.slideTime);
      a.vx = a.sx * s; a.vz = a.sz * s;
    } else {
      const s = big ? a.sprinting ? MECH.run : MECH.walk : (a.sprinting ? MOVE.sprint : MOVE.walk) * (c.ads ? MOVE.adsMul : 1) * (a.low ? MOVE.crouchMul : 1) *
        CLASSES[a.cls].speed * WEAPONS[a.weapon].speed * (a.fast || 1) * (a.cloak > 0 ? SKILL.cloak.speed : 1) * (beam ? SKILL.beam.slow : 1);
      const k = Math.min(1, (a.kb > 0 ? 0.9 : a.air ? 3 : big ? 7 : len > 0.05 ? 13 : 11) * dt); a.kb = Math.max(0, a.kb - dt); // 殴り飛ばされている間は踏ん張れない
      a.vx += (dx * s - a.vx) * k; a.vz += (dz * s - a.vz) * k;
    }
    a.coyote = a.air ? Math.max(0, a.coyote - dt) : 0.12;
    a.jumpBuf = c.jump && !beam ? 0.12 : Math.max(0, a.jumpBuf - dt);
    if (a.jumpBuf > 0 && a.coyote > 0) {
      a.vy = big ? MECH.jump : MOVE.jump; a.air = true; a.slide = 0; a.coyote = a.jumpBuf = 0;
      this.emit('jump', { a });
    }
    const h = big ? MECH.height : a.low ? MOVE.crouchHeight : MOVE.height;
    const ox = a.x, oz = a.z, nx = a.x + a.vx * dt, foot = big ? R - 0.02 : 0.3; // 大きな体は縁に深く引っかかるので、足元も体の幅で見る
    const w = P.blocked(a.x, a.z, a.y, h, R) ? foot : R; // 台の縁をかすめて落ちると、足は乗らないのに体だけ重なる。その間は細い体で調べ、動けなくなるのを防ぐ
    const free = !big && !c.ads && w === R, ux = a.slide > 0 ? a.sx : dx, uz = a.slide > 0 ? a.sz : dz;
    if (!P.blocked(nx, a.z, a.y, h, w)) a.x = nx; else if (free && Math.abs(ux) > 0.6 && this.slip(a, 'z', ux, uz, h, w, dt)) a.vx *= 0.9; else { a.vx = 0; if (Math.abs(a.sx) > 0.7) a.slide = 0; }
    const nz = a.z + a.vz * dt; // 上で横へずれた分も含める
    if (!P.blocked(a.x, nz, a.y, h, w)) a.z = nz; else if (free && Math.abs(uz) > 0.6 && this.slip(a, 'x', uz, ux, h, w, dt)) a.vz *= 0.9; else { a.vz = 0; if (Math.abs(a.sz) > 0.7) a.slide = 0; }

    let g = P.ground(a.x, a.z, a.y, foot);
    if (g > a.y + 1e-6 && P.blocked(a.x, a.z, g, h, w) && !P.blocked(ox, oz, a.y, h, w)) { a.x = ox; a.z = oz; a.vx = a.vz = 0; g = P.ground(ox, oz, a.y, foot); } // 段に上がると頭や肩がつかえる所へは上がらない
    a.vy -= MOVE.gravity * dt;
    let ny = a.y + a.vy * dt;
    if (a.vy > 0) { const top = P.ceiling(a.x, a.z, a.y, h, foot); if (ny + h > top) { ny = top - h; a.vy = 0; } }
    if (ny <= g || (!a.air && a.vy <= 0 && a.y - g <= MOVE.step)) { // 階段では浮かずに吸い付く
      if (a.air && a.vy < -5) this.emit('land', { a, v: -a.vy });
      ny = g; a.vy = 0; a.air = false;
    } else a.air = true;
    a.y = ny; P.settle?.(a, dt);
    const eye = big ? MECH.eye : a.slide > 0 ? MOVE.slideEye : a.low ? MOVE.crouchEye : MOVE.eye;
    a.eyeH += (eye - a.eyeH) * Math.min(1, dt * (big ? 4 : 14));

    const sp = Math.hypot(a.vx, a.vz);
    if (!a.air && a.slide <= 0) { a.stepD += sp * dt; if (a.stepD > (a.sprinting ? 2.6 : 2.1)) { a.stepD = 0; if (!a.low) this.emit('step', { a }); } }
  }

  // 柱や壁の角に少しかすっただけなら、止めずに横へずらして通す。k=ずらす軸、fwd=進みたい向き、side=横への入力
  slip(a, k, fwd, side, h, w, dt) {
    const P = this.phys, at = (o, f) => k === 'z' ? [a.x + f, a.z + o] : [a.x + o, a.z + f], f = Math.sign(fwd) * 0.3, first = Math.sign(side) || 1;
    for (const o of MOVE.slip) for (const s of Math.abs(side) > 0.35 ? [first] : [first, -first]) {
      if (P.blocked(...at(o * s, 0), a.y, h, w) || P.blocked(...at(o * s, f), a.y, h, w) || !a.air && P.ground(...at(o * s, 0), a.y) < a.y - MOVE.step) continue; // 横が空いていて、その先へ進めて、足場もあるときだけ
      a[k] += s * Math.min(o, MOVE.walk * 0.7 * dt); return true;
    }
    return false;
  }

  combat(a, dt) {
    const c = a.cmd;
    a.fireT = Math.max(0, a.fireT - dt); a.protect = Math.max(0, a.protect - dt); a.hurtT += dt;
    a.bloom = Math.max(0, a.bloom - dt * 0.05);
    if (a.hurtT > MATCH.regenDelay * (a.heal || 1) && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + MATCH.regenRate * dt);
    const W = WEAPONS[a.weapon]; a.aim = !c.ads || a.sk || a.reload > 0 ? 0 : W.aimT ? Math.min(1, a.aim + dt / W.aimT) : 1; // 狙いが定まった度合い
    a.nadeCd = Math.max(0, a.nadeCd - dt); if (a.sk) { a.nadeH = 0; return; }
    if (a.nadeH > 0 || c.nade && a.nadeCd <= 0 && a.burstN <= 0) { this.wind(a, dt); return; }
    if (a.burstN > 0) { // 3点バーストの残り
      if (a.fireT <= 0) { a.burstN = a.ammo > 0 ? a.burstN - 1 : 0; if (a.ammo > 0) this.shoot(a, a.burstN > 0 ? W.gap : W.interval - W.gap * (W.burst - 1)); }
      return;
    }
    if (a.reload > 0) {
      a.reload -= dt;
      if (a.reload <= 0) { a.reload = 0; a.ammo = W.mag; this.emit('reloaded', { a }); }
      return;
    }
    if ((c.reload && a.ammo < W.mag) || (c.fire && a.ammo <= 0)) { a.reload = W.reload * (a.quick || 1); this.emit('reload', { a }); return; }
    if (c.fire && a.fireT <= 0) { a.burstN = W.burst - 1; this.shoot(a, W.burst > 1 ? W.gap : W.interval); }
  }
  spread(a) {
    const W = WEAPONS[a.weapon], k = W.aimT ? a.aim ** 3 : a.cmd.ads ? 1 : 0, m = 1 - 0.7 * k;
    return W.spreadHip + (W.spreadAds - W.spreadHip) * k + (W.settle ? Math.max(0, W.settle - a.bloom) : a.bloom) * m +
      Math.min(1, Math.hypot(a.vx, a.vz) / MOVE.sprint) * W.spreadMove * m + (a.air ? W.spreadAir : 0);
  }
  aim(yaw, pitch) { const c = Math.cos(pitch); return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c }; }
  // 相手チームのドームに外から入る位置までの距離
  domeHit(o, d, team) {
    let best = Infinity, dome = null;
    for (const q of this.domes) {
      if (q.team === team) continue;
      const x = o.x - q.x, y = o.y - q.y, z = o.z - q.z, c = x * x + y * y + z * z - q.r * q.r;
      if (c <= 0) continue; // 中から撃つ弾は止めない
      const b = x * d.x + y * d.y + z * d.z, k = b * b - c;
      if (b < 0 && k > 0 && -b - Math.sqrt(k) < best) { best = -b - Math.sqrt(k); dome = q; }
    }
    return { t: best, dome };
  }
  shoot(a, next) {
    const W = WEAPONS[a.weapon], o = this.eye(a), s = this.spread(a), rays = [], sum = new Map();
    a.fireT = next ?? W.interval; a.ammo--; a.shots++; a.protect = 0;
    if (a.cloak > 0) this.uncloak(a);
    for (let i = 0; i < W.pellets; i++) {
      const r = Math.sqrt(this.rand()) * s, t = this.rand() * Math.PI * 2;
      const d = this.aim(a.yaw + Math.cos(t) * r, a.pitch + Math.sin(t) * r), wall = this.phys.ray(o, d, W.range), q = this.domeHit(o, d, a.team);
      let dist = wall ? wall.t : W.range, n = wall && !wall.solid?.air ? wall.n : null, hit = null, head = false, dome = null;
      if (q.t < dist) { dist = q.t; n = null; dome = q.dome; }
      for (const e of this.actors) {
        if (!e.alive || e.team === a.team) continue;
        const h = this.rayActor(o, d, this.past(e, a.vt));
        if (h && h.t < dist) { dist = h.t; hit = e; head = h.head; n = null; dome = null; }
      }
      const to = { x: o.x + d.x * dist, y: o.y + d.y * dist, z: o.z + d.z * dist };
      rays.push({ d, to, n, hit, dome });
      if (hit) {
        const f = W.fall ? 1 - (1 - W.fall[2]) * clamp((dist - W.fall[0]) / (W.fall[1] - W.fall[0]), 0, 1) : 1;
        const m = sum.get(hit) || { v: 0, n: 0, heads: 0, at: to };
        m.v += (head ? W.head : W.body) * (hit.mech > 0 ? W.armor : f); m.n++; if (head) m.heads++; sum.set(hit, m);
      }
    }
    a.bloom = Math.min(W.bloomMax, a.bloom + W.bloom);
    const k = a.cmd.ads ? 0.62 : 1;
    a.pitch = clamp(a.pitch + W.kickPitch * k, -1.5, 1.5);
    a.yaw += (this.rand() - 0.5) * 2 * W.kickYaw * k;
    this.emit('shot', { a, o, d: rays[0].d, rays });
    a.brain?.fired();
    for (const b of this.actors) if (b.brain && b.alive && b.team !== a.team) b.brain.hear({ x: a.x, y: a.y, z: a.z });
    if (sum.size) a.hits++; // 散弾も1回の射撃として命中率を数える
    for (const [e, m] of sum) this.damage(e, a, Math.round(m.v), { head: m.heads * 2 >= m.n, at: m.at });
  }
  // 頭は球、胴体は縦の円柱として判定する
  rayActor(o, d, e) {
    if (e.mech > 0) return this.rayMech(o, d, e);
    const top = e.low ? 0.95 : 1.42, hy = e.y + (e.low ? 1.08 : 1.62);
    let best = null;
    const hx = o.x - e.x, hyy = o.y - hy, hz = o.z - e.z;
    const b = hx * d.x + hyy * d.y + hz * d.z, c = hx * hx + hyy * hyy + hz * hz - 0.21 * 0.21, q = b * b - c;
    if (q > 0) { const t = -b - Math.sqrt(q); if (t > 0) best = { t, head: true }; }
    const A = d.x * d.x + d.z * d.z;
    if (A > 1e-9) {
      const B = hx * d.x + hz * d.z, C = hx * hx + hz * hz - 0.36 * 0.36, Q = B * B - A * C;
      if (Q > 0) {
        const t = (-B - Math.sqrt(Q)) / A, y = o.y + d.y * t;
        if (t > 0 && y > e.y && y < e.y + top && (!best || t < best.t)) best = { t, head: false };
      }
    }
    return best;
  }
  damage(e, a, v, { head = false, at, kind = a.weapon } = {}) {
    if (!e.alive || this.phase === 'end') return;
    at ||= { x: e.x, y: e.y + 1, z: e.z };
    if (e.protect > 0) { this.emit('guard', { a, e, at }); return; }
    if (e.mech > 0) { // 装甲が体力の代わりに受ける
      if (kind === a.weapon) a.charge = Math.min(100, a.charge + Math.min(v, e.armor) * SKILL.perDamage * 0.5);
      e.armor -= v; e.hurtT = 0; e.brain?.hurtBy(a); this.emit('hit', { a, e, v, head: false, at, dead: false });
      if (e.armor <= 0) { a.charge = Math.min(100, a.charge + MECH.reward); this.mechEnd(e, 'break', a); }
      return;
    }
    if (head) a.heads++;
    if (kind === a.weapon) a.charge = Math.min(100, a.charge + Math.min(v, e.hp) * SKILL.perDamage * (a.wit || 1));
    e.hp -= v; e.hurtT = 0;
    e.brain?.hurtBy(a);
    const dead = e.hp <= 0;
    this.emit('hit', { a, e, v, head, at, dead });
    if (!dead) return;
    Object.assign(e, { hp: 0, alive: false, streak: 0, respawn: MATCH.respawn, reload: 0, nadeH: 0, slide: 0, sk: null, cloak: 0, burstN: 0 }); e.deaths++;
    a.kills++; a.streak++; a.best = Math.max(a.best, a.streak); if (this.mode === 'team') this.score[a.team]++;
    this.emit('kill', { a, e, head, kind });
    if (this.mode === 'team' && this.score[a.team] >= this.target) this.finish();
  }

  // ---- エリア制圧 ----
  get zones() { return this.zone ? [this.map.zones[this.zone.i]] : null; } // いまのエリア
  inZone(a, q = this.map.zones[this.zone.i]) { return Math.abs(a.y - q.y) < ZONE.up && Math.hypot(a.x - q.x, a.z - q.z) < q.r; }
  zoneStep(dt) {
    const Z = this.zone; Z.t -= dt;
    if (Z.t <= 0) { Z.t += ZONE.stay; if (Z.open) Z.i = (Z.i + 1) % this.map.zones.length; Z.open = true; Z.own = -1; Z.both = false; this.emit('zone', { i: Z.i }); for (const a of this.actors) a.brain?.zoneMoved(); }
    if (!Z.open) return;
    const here = this.actors.filter(a => a.alive && this.inZone(a)), n = [0, 1].map(t => here.some(a => a.team === t)), both = n[0] && n[1], own = both || !n[0] && !n[1] ? -1 : n[0] ? 0 : 1;
    if (own !== Z.own || both !== Z.both) { Z.own = own; Z.both = both; this.emit('zoneOwn', { own, both }); }
    if (own < 0) return; this.score[own] = Math.min(this.target, this.score[own] + ZONE.perSec * dt); for (const a of here) a.cap += dt; if (this.score[own] >= this.target) this.finish();
  }

  // ---- スキル ----
  skills(a, dt) {
    const was = a.charge, press = a.cmd.skill && !a.skHeld; a.skHeld = a.cmd.skill;
    if (!a.sk && a.cloak <= 0) a.charge = Math.min(100, a.charge + SKILL.perSec * (a.wit || 1) * dt);
    if (was < 100 && a.charge >= 100) this.emit('skillReady', { a });
    if (a.cloak > 0) { a.cloak -= dt; if (a.cloak <= 0 || press) { this.uncloak(a); return; } }
    for (const q of this.domes) if (q.team === a.team && Math.hypot(a.x - q.x, a.y - q.y, a.z - q.z) < q.r) a.hp = Math.min(a.maxHp, a.hp + SKILL.dome.heal * dt);
    if (a.sk?.k === 'beam') this.beam(a, dt);
    else if (press && !a.sk && a.charge >= 100) this.cast(a);
  }
  cast(a) {
    a.charge = 0; a.protect = 0; a.reload = 0; a.burstN = 0; a.slide = 0;
    if (a.cls === 'tank') a.sk = { k: 'meteor', phase: 'rise', t: 0 };
    else if (a.cls === 'esper') a.sk = { k: 'beam', phase: 'charge', t: 0, tick: 0 };
    else if (a.cls === 'assassin') a.cloak = SKILL.cloak.time;
    else { const dome = { id: this.domeId = (this.domeId || 0) + 1, x: a.x, y: a.y, z: a.z, r: SKILL.dome.radius, t: SKILL.dome.time, team: a.team }; this.domes.push(dome); this.emit('dome', { a, dome }); }
    this.emit('skill', { a, k: a.cls });
  }
  uncloak(a) { a.cloak = 0; this.emit('uncloak', { a }); }
  beam(a, dt) {
    const B = SKILL.beam, s = a.sk; s.t += dt;
    if (s.phase === 'charge') { if (s.t >= B.charge) { s.phase = 'fire'; s.t = s.tick = 0; this.emit('beam', { a }); } return; }
    if (s.t >= B.time) { a.sk = null; return; }
    s.tick -= dt; if (s.tick > 0) return; s.tick += B.tick;
    const o = this.eye(a), d = this.aim(a.yaw, a.pitch), stop = this.domeHit(o, d, a.team).t;
    for (const e of this.actors) {
      if (!e.alive || e.team === a.team) continue;
      const p = this.past(e, a.vt), x = p.x - o.x, y = p.y + (p.mech > 0 ? 1.35 : p.low ? 0.6 : 0.95) - o.y, z = p.z - o.z, t = x * d.x + y * d.y + z * d.z;
      if (t < 0 || t > B.range || t > stop) continue;
      if (Math.hypot(x - d.x * t, (y - d.y * t) * 0.7, z - d.z * t) < B.radius) this.damage(e, a, B.dmg, { kind: 'beam' });
    }
  }
  meteor(a, dt) {
    const M = SKILL.meteor, s = a.sk, P = this.phys; s.t += dt; a.air = true; a.low = a.sprinting = false; a.eyeH += (MOVE.eye - a.eyeH) * Math.min(1, dt * 14);
    if (s.phase === 'rise') {
      a.vx = a.vz = 0; a.vy = 15 * Math.max(0, 1 - s.t / M.rise);
      a.y = Math.min(a.y + a.vy * dt, Math.max(a.y, P.ceiling(a.x, a.z, a.y, MOVE.height) - MOVE.height));
      if (s.t >= M.hover || (s.t >= M.rise && a.cmd.fire)) { s.phase = 'dash'; s.t = 0; s.d = this.aim(a.yaw, Math.min(a.pitch, 0.25)); this.emit('dash', { a }); }
      return;
    }
    a.vx = s.d.x * M.speed; a.vy = s.d.y * M.speed; a.vz = s.d.z * M.speed;
    for (let left = M.speed * dt; left > 0; left -= 0.25) {
      const k = Math.min(left, 0.25), x = a.x + s.d.x * k, y = a.y + s.d.y * k, z = a.z + s.d.z * k, g = P.ground(x, z, a.y);
      const wall = P.blocked(x, z, Math.max(y, g)) || P.ceiling(a.x, a.z, a.y, MOVE.height) < y + MOVE.height;
      if (!wall) { a.x = x; a.z = z; a.y = Math.max(y, g); }
      const near = this.actors.some(e => e.alive && e.team !== a.team && Math.hypot(e.x - a.x, e.z - a.z) < 1.3 && Math.abs(e.y - a.y) < 1.8);
      if (wall || near || y <= g || s.t >= M.time) { this.blast(a); return; }
    }
  }
  blast(a) {
    const M = SKILL.meteor, c = { x: a.x, y: a.y + 0.9, z: a.z };
    a.sk = null; a.vx = a.vy = a.vz = 0; this.emit('boom', { a, at: c, r: M.radius }); this.splash(a, c, M, 'meteor');
  }
  // 爆風。中心から離れるほど弱く、壁と相手のドームで防げる
  splash(a, c, M, kind, team = a.team) {
    for (const e of this.actors) {
      if (!e.alive || e.team === team) continue;
      const t = { x: e.x, y: e.y + (e.mech > 0 ? 1.3 : 0.9), z: e.z }, d = Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z); if (d > M.radius || !this.phys.clear(c, t) && (e.low || !this.phys.clear(c, { ...t, y: e.y + 1.5 }))) continue; // 頭が出ていれば届く
      const u = { x: (t.x - c.x) / (d || 1), y: (t.y - c.y) / (d || 1), z: (t.z - c.z) / (d || 1) }; if (this.domeHit(c, u, team).t < d) continue;
      this.damage(e, a, Math.round((M.dmg - (M.dmg - M.min) * d / M.radius) * (e.mech > 0 && M.armor || 1)), { kind }); if (this.phase === 'end') return;
    }
  }

  // ---- グレネード ----
  // 押している間は振りかぶり、離すと投げる
  wind(a, dt) {
    if (a.nadeH <= 0) { a.reload = 0; this.emit('pin', { a }); } a.nadeH += dt; a.aim = 0; if (a.cmd.nade || a.nadeH < GRENADE.wind) return;
    a.nadeH = 0; a.nadeCd = this.nadeCd * (a.arm || 1); a.fireT = Math.max(a.fireT, 0.35); a.protect = 0; if (a.cloak > 0) this.uncloak(a); this.toss(a);
  }
  lob(a) { const G = GRENADE, d = this.aim(a.yaw, Math.min(1.5, a.pitch + G.lift)); return { a, team: a.team, ...this.eye(a), vx: d.x * G.speed + a.vx * G.run, vy: d.y * G.speed, vz: d.z * G.speed + a.vz * G.run, t: G.fuse, still: false }; }
  toss(a) { const q = this.lob(a); this.nades.push(q); this.emit('nade', { a, q }); }
  // 1/60秒だけ飛ばす。同じ始まりからは、どの端末でも同じ所へ飛ぶ。戻り値は、ぶつかった強さ
  fly(q) {
    if (q.still) return 0; const G = GRENADE; q.vy -= G.gravity * TICK; const v = Math.hypot(q.vx, q.vy, q.vz) || 1e-9, L = v * TICK, d = { x: q.vx / v, y: q.vy / v, z: q.vz / v }, w = this.phys.ray(q, d, L + G.r, this.phys.near(q.x, q.z)), s = this.domeHit(q, d, q.team);
    let n = w?.n, go = w ? w.t : Infinity; if (s.t < Math.min(go, L + G.r)) { go = s.t; const e = s.dome; n = { x: (q.x + d.x * go - e.x) / e.r, y: (q.y + d.y * go - e.y) / e.r, z: (q.z + d.z * go - e.z) / e.r }; }
    const m = n ? Math.max(0, go - G.r) : L; q.x += d.x * m; q.y += d.y * m; q.z += d.z * m; if (!n) return 0;
    const k = q.vx * n.x + q.vy * n.y + q.vz * n.z, hard = -k, up = hard * G.bounce < 1 && n.y > 0.5 ? 0 : hard * G.bounce, f = hard > 1.6 ? G.slide : 0.94; // 弱く落ちたら跳ねずに転がる
    q.vx = (q.vx - n.x * k) * f + n.x * up; q.vy = (q.vy - n.y * k) * f + n.y * up; q.vz = (q.vz - n.z * k) * f + n.z * up; if (n.y > 0.5 && !up && Math.hypot(q.vx, q.vz) < 0.5) q.still = true; return hard;
  }
  nadeStep(dt) {
    if (!this.nades.length) { this.nAcc = 0; return; } this.nAcc += dt;
    while (this.nAcc >= TICK - 1e-9) { this.nAcc -= TICK; for (const q of this.nades) { q.t -= TICK; const v = q.t > -1e-9 ? this.fly(q) : 0; if (v > 1.5) this.clink(q, v); } for (const q of this.nades.filter(q => q.t <= 0)) { this.pop(q); if (this.phase === 'end') return; } }
  }
  clink(q, v) { this.emit('clink', { a: q.a, at: { x: q.x, y: q.y, z: q.z }, v }); }
  pop(q) { const at = { x: q.x, y: q.y + 0.2, z: q.z }; this.nades = this.nades.filter(o => o !== q); this.emit('boom', { a: q.a, at, r: GRENADE.radius, nade: true }); this.splash(q.a, at, GRENADE, 'nade', q.team); }

  // ---- メック ----
  coreStep(dt) {
    const C = this.core, M = this.map.mech; if (C.rider >= 0) return;
    if (!C.on) {
      const was = C.t; C.t -= dt; if (this.time < MECH.last) return; // 終わりぎわには出さない
      if (was > MECH.warn && C.t <= MECH.warn) this.emit('coreWarn', {});
      if (C.t <= 0) { Object.assign(C, { on: true, t: 0, age: 0, go: [0, 1].map(() => this.rand() < this.diff.core) }); this.emit('core', {}); for (const a of this.actors) a.brain?.coreOn(); }
      return;
    }
    C.age += dt; let best = null, bd = M.r;
    for (const a of this.actors) if (a.alive && !a.sk && Math.abs(a.y - M.y) < 1.3) { const d = Math.hypot(a.x - M.x, a.z - M.z); if (d < bd) { bd = d; best = a; } }
    if (best) this.board(best);
  }
  // そのチームで取りに行くCPU。人がいるチームは、しばらく人にゆずる
  coreFor(a) {
    const C = this.core, M = this.map.mech; if (!C.on || !C.go[a.team] || (C.age < MECH.yield && this.actors.some(o => o.team === a.team && o.human))) return false;
    let best = null, bd = Infinity; for (const o of this.actors) if (o.brain && o.alive && o.team === a.team) { const d = Math.hypot(o.x - M.x, o.z - M.z); if (d < bd) { bd = d; best = o; } } return best === a;
  }
  board(a) {
    if (a.cloak > 0) this.uncloak(a); const C = this.core; C.on = false; C.rider = a.id;
    Object.assign(a, { mech: MECH.time, armor: MECH.armor, boot: MECH.boot, protect: MECH.boot, reload: 0, nadeH: 0, burstN: 0, slide: 0, kb: 0, ejT: 0, pnT: 0, pnW: 0, fireT: 0, vx: 0, vz: 0, low: false, skHeld: true });
    this.fit(a); a.brain?.reset(); this.emit('board', { a });
  }
  fit(a) { // 大きくなった体が壁にめり込まない、一番近い場所へずらす
    a.y = this.phys.ground(a.x, a.z, a.y); a.vy = 0; a.air = false; // 跳んで触れたときは床に下ろす
    const free = (x, z) => !this.phys.blocked(x, z, a.y, MECH.height, MECH.radius) && Math.abs(this.phys.ground(x, z, a.y, MECH.radius) - a.y) < 0.05; if (free(a.x, a.z)) return;
    for (let r = 0.15; r < 3; r += 0.15) for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2, x = a.x + Math.cos(t) * r, z = a.z + Math.sin(t) * r; if (free(x, z)) { a.x = x; a.z = z; return; } }
  }
  // why: time=時間切れ break=壊された eject=自分で降りた gone=席が替わった
  mechEnd(a, why, by = null) {
    const at = { x: a.x, y: a.y, z: a.z }; Object.assign(a, { mech: 0, armor: 0, boot: 0, pnW: 0, skHeld: true, fireT: 0.35 }); Object.assign(this.core, { rider: -1, on: false, t: MECH.again });
    if (why !== 'gone') { a.vy = 6.5; a.air = true; a.protect = MECH.safe; } this.emit('mechEnd', { a, why, by, at, yaw: a.yaw });
  }
  mechTick(a, dt) {
    const c = a.cmd, F = MECH.fist; for (const k of ['fireT', 'pnT', 'protect']) a[k] = Math.max(0, a[k] - dt); a.hurtT += dt; if (a.hurtT > MATCH.regenDelay && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + MATCH.regenRate * dt);
    if (a.boot > 0) { this.move(a, dt); a.boot = Math.max(0, a.boot - dt); a.skHeld = true; return; }
    if ((a.mech -= dt) <= 0) { this.mechEnd(a, 'time'); if (!(a.mech > 0)) return; }
    this.move(a, dt);
    a.ejT = c.reload ? a.ejT + dt : 0; if (a.ejT >= MECH.eject) { a.ejT = 0; this.mechEnd(a, 'eject'); if (!(a.mech > 0)) return; }
    const press = (c.skill || c.ads) && !a.skHeld; a.skHeld = c.skill || c.ads;
    if (press && a.pnT <= 0 && a.fireT < MECH.gun.cd - 0.35) { a.pnT = F.cd; a.pnW = F.wind; a.fireT = Math.max(a.fireT, 0.4); a.protect = 0; this.emit('swing', { a }); }
    if (a.pnW > 0 && (a.pnW -= dt) <= 0) { a.pnW = 0; this.punch(a); if (this.phase === 'end') return; }
    if (c.fire && a.fireT <= 0) this.cannon(a);
  }
  rayMech(o, d, e) {
    const x = o.x - e.x, z = o.z - e.z, A = d.x * d.x + d.z * d.z, B = x * d.x + z * d.z, Q = B * B - A * (x * x + z * z - MECH.hitR ** 2); if (A > 1e-9 && Q <= 0) return null;
    const t = A > 1e-9 ? (-B - Math.sqrt(Q)) / A : -1, y = o.y + d.y * t; if (t > 0 && y > e.y && y < e.y + MECH.height) return { t, head: false };
    const u = d.y < 0 ? (e.y + MECH.height - o.y) / d.y : -1; return u > 0 && Math.hypot(x + d.x * u, z + d.z * u) < MECH.hitR ? { t: u, head: false } : null; // 真上から
  }
  cannon(a) {
    const G = MECH.gun, o = this.eye(a), d = this.aim(a.yaw, a.pitch), wall = this.phys.ray(o, d, G.range), q = this.domeHit(o, d, a.team); a.fireT = G.cd; a.protect = 0; a.shots++;
    let dist = wall ? wall.t : G.range, n = wall && !wall.solid?.air ? wall.n : null, hit = null, dome = null; if (q.t < dist) { dist = q.t; n = null; dome = q.dome; }
    for (const e of this.actors) if (e.alive && e.team !== a.team) { const h = this.rayActor(o, d, this.past(e, a.vt)); if (h && h.t < dist) { dist = h.t; hit = e; n = null; dome = null; } }
    const k = Math.max(0, dist - 0.15), to = { x: o.x + d.x * dist, y: o.y + d.y * dist, z: o.z + d.z * dist }, c = { x: o.x + d.x * k, y: o.y + d.y * k, z: o.z + d.z * k };
    this.emit('shell', { a, o, d, to, n, hit, dome, air: !wall || !!wall.solid?.air && !hit && !dome }); a.brain?.fired();
    for (const b of this.actors) if (b.brain && b.alive && b.team !== a.team) b.brain.hear({ x: a.x, y: a.y, z: a.z });
    let any = false;
    for (const e of this.actors) {
      if (!e.alive || e.team === a.team) continue; let r = 0;
      if (e !== hit) { const p = this.past(e, a.vt), t = { x: p.x, y: p.y + (p.mech > 0 ? 1.3 : p.low ? 0.6 : 0.9), z: p.z }; r = Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z); if (r > G.radius || !this.phys.clear(c, t)) continue; if (r > 0.01 && this.domeHit(c, { x: (t.x - c.x) / r, y: (t.y - c.y) / r, z: (t.z - c.z) / r }, a.team).t < r) continue; }
      any = true; this.damage(e, a, Math.round(G.dmg - (G.dmg - G.min) * r / G.radius), { kind: 'shell', at: e === hit ? to : undefined }); if (this.phase === 'end') break;
    }
    if (any) a.hits++;
  }
  punch(a) {
    const F = MECH.fist, fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), o = { x: a.x, y: a.y + 1.4, z: a.z }, at = { x: a.x + fx * 1.9, y: a.y + 1.3, z: a.z + fz * 1.9 }; let n = 0;
    for (const e of this.actors) {
      if (!e.alive || e.team === a.team) continue; const p = this.past(e, a.vt), x = p.x - a.x, z = p.z - a.z, l = Math.hypot(x, z);
      if (l > F.range || Math.abs(p.y - a.y) > F.dy || (l > 0.3 && (x * fx + z * fz) / l < F.cos) || !this.phys.clear(o, { x: p.x, y: p.y + 1, z: p.z })) continue;
      n++; const safe = e.protect > 0; this.damage(e, a, F.dmg, { kind: 'punch' }); if (this.phase === 'end') break; if (safe || !e.alive) continue;
      const k = e.mech > 0 ? 0.25 : 1, ux = x + fx * l, uz = z + fz * l, u = Math.hypot(ux, uz) || 1; e.vx = (u > 0.01 ? ux / u : fx) * F.push * k; e.vz = (u > 0.01 ? uz / u : fz) * F.push * k; if (k === 1) { e.vy = F.up; e.air = true; e.kb = F.stun; e.slide = 0; if (e.sk) e.sk = null; }
    }
    if (n) this.emit('punch', { a, at, n });
  }
}
