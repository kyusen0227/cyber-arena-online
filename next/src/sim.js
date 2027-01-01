// 試合そのもの。画面・音・通信に依存せず、起きたことは emit() で知らせる。
import { MOVE, WEAPONS, CLASSES, SKILL, MATCH, DIFFICULTY, BOT_NAMES } from './config.js';
import { buildMap } from './map-data.js';
import { Physics } from './physics.js';
import { Nav } from './nav.js';
import { BotBrain } from './bots.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const TICK = 1 / 60;
export const newCmd = () => ({ f: 0, r: 0, jump: false, sprint: false, crouch: false, slide: false, fire: false, ads: false, reload: false, skill: false });

export class Sim {
  constructor({ difficulty = 'normal', playerName = 'PLAYER', human = true, cls: pCls = 'esper', weapon: pWpn = 'rifle', seed = (Math.random() * 1e9) | 0, emit = () => {}, roster = null, remote = false, stage = 'station' } = {}) {
    this.emit = emit;
    this.seed = seed >>> 0;
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.map = buildMap(stage); this.stage = this.map.stage;
    this.phys = new Physics(this.map.solids);
    this.nav = remote ? null : new Nav(this.phys, this.map.bounds); // 参加者の端末ではCPUを動かさない
    this.clock = 0;
    this.score = [0, 0];
    this.time = MATCH.time;
    this.phase = 'countdown';
    this.count = MATCH.countdown;
    this.actors = [];
    const cls = ['esper', 'support', 'assassin', 'tank', 'assassin', 'esper'], wpn = ['rifle', 'rifle', 'smg', 'scatter', 'smg', 'burst'];
    this.domes = [];
    for (let i = 0; i < MATCH.perTeam * 2; i++) {
      const P = roster ? roster[i] : human && i === 0 ? { name: playerName, cls: pCls, weapon: pWpn } : null, me = !!P;
      const a = { id: i, team: i < MATCH.perTeam ? 0 : 1, human: me, cls: me && Object.hasOwn(CLASSES, P.cls) ? P.cls : cls[i], weapon: me && Object.hasOwn(WEAPONS, P.weapon) ? P.weapon : wpn[i], charge: 0,
        name: me ? P.name : (BOT_NAMES[human && !roster ? i - 1 : i] || 'CPU' + i), cmd: newCmd(),
        kills: 0, deaths: 0, shots: 0, hits: 0, heads: 0, streak: 0, best: 0 };
      this.actors.push(a);
      if (!me && !remote) a.brain = new BotBrain(this, a);
    }
    for (const a of this.actors) this.spawn(a);
  }
  rand() { // mulberry32。種を固定すればテストで再現できる
    let t = this.seed = (this.seed + 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  spawn(a) {
    const list = this.map.spawns[a.team];
    let best = list[0], bs = -Infinity;
    for (const s of list) {
      let score = this.rand();
      for (const o of this.actors) if (o !== a && o.alive) {
        const d = Math.hypot(o.x - s.x, o.z - s.z);
        score += o.team === a.team ? (d < 1.5 ? -50 : 0) : Math.min(d, 40) * 0.2;
      }
      if (score > bs) { bs = score; best = s; }
    }
    if (a.next) { a.cls = a.next.cls; a.weapon = a.next.weapon; a.next = null; } // 装備の変更は復帰時に反映
    a.maxHp = CLASSES[a.cls].hp;
    Object.assign(a, { x: best.x, y: best.y, z: best.z, yaw: best.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, air: false,
      hp: a.maxHp, alive: true, ammo: WEAPONS[a.weapon].mag, sk: null, cloak: 0, skHeld: true, burstN: 0, reload: 0, fireT: 0, bloom: 0, slide: 0, slideCd: 0, sx: 0, sz: 0,
      low: false, eyeH: MOVE.eye, hurtT: 99, protect: MATCH.protect, respawn: 0, stepD: 0, coyote: 0, jumpBuf: 0, recoil: 0 });
    a.brain?.reset(); a.hist = []; if (a.inq) a.spawnHold = a.gen = ((a.gen || 0) % 250) + 1;
    this.emit('spawn', { a });
  }
  // 途中参加はCPUと交代し、抜けた席はCPUが引き継ぐ
  takeSeat(a, { name, cls, weapon }) {
    Object.assign(a, { brain: null, human: true, name, inq: [], ack: 0, tb: 0, dry: 0, cmd: newCmd(), kills: 0, deaths: 0, shots: 0, hits: 0, heads: 0, streak: 0, best: 0, charge: 0, next: { cls, weapon } });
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
      return { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k, z: p.z + (n.z - p.z) * k, low: p.low };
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
    if (this.keepPast) for (const a of this.actors) { const H = a.hist ||= []; H.push({ t: this.clock, x: a.x, y: a.y, z: a.z, low: a.low }); while (H[0].t < this.clock - 0.5) H.shift(); }
    if (this.time <= 0) this.finish();
  }
  tick(a, dt) {
    this.skills(a, dt);
    if (this.phase === 'end') return;
    if (a.sk?.k === 'meteor') this.meteor(a, dt); else this.move(a, dt);
    if (this.phase !== 'end' && a.alive) this.combat(a, dt);
  }
  finish() {
    this.phase = 'end';
    this.emit('end', { winner: this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1 });
  }

  move(a, dt) {
    const c = a.cmd, P = this.phys;
    a.slideCd = Math.max(0, a.slideCd - dt); a.slide = Math.max(0, a.slide - dt);
    const len = Math.hypot(c.f, c.r), sn = Math.sin(a.yaw), cs = Math.cos(a.yaw);
    const dx = len > 0.05 ? (-sn * c.f + cs * c.r) / Math.max(1, len) : 0;
    const dz = len > 0.05 ? (-cs * c.f - sn * c.r) / Math.max(1, len) : 0;
    const beam = a.sk?.k === 'beam';
    if (c.slide && !beam && a.slide <= 0 && a.slideCd <= 0 && !a.air && len > 0.2) {
      a.slide = MOVE.slideTime; a.slideCd = MOVE.slideCd + MOVE.slideTime;
      a.sx = dx / (Math.hypot(dx, dz) || 1); a.sz = dz / (Math.hypot(dx, dz) || 1);
      this.emit('slide', { a });
    }
    // 頭上がふさがっている間は立ち上がらない
    a.low = a.slide > 0 || (c.crouch && !a.air) || (a.low && P.blocked(a.x, a.z, a.y));
    a.sprinting = c.sprint && c.f > 0.3 && !c.ads && !a.low && !c.fire;
    if (a.slide > 0) {
      const s = MOVE.slideSpeed * (0.55 + 0.45 * a.slide / MOVE.slideTime);
      a.vx = a.sx * s; a.vz = a.sz * s;
    } else {
      const s = (a.sprinting ? MOVE.sprint : MOVE.walk) * (c.ads ? MOVE.adsMul : 1) * (a.low ? MOVE.crouchMul : 1) *
        CLASSES[a.cls].speed * (a.cloak > 0 ? SKILL.cloak.speed : 1) * (beam ? SKILL.beam.slow : 1);
      const k = Math.min(1, (a.air ? 3 : len > 0.05 ? 13 : 11) * dt);
      a.vx += (dx * s - a.vx) * k; a.vz += (dz * s - a.vz) * k;
    }
    a.coyote = a.air ? Math.max(0, a.coyote - dt) : 0.12;
    a.jumpBuf = c.jump && !beam ? 0.12 : Math.max(0, a.jumpBuf - dt);
    if (a.jumpBuf > 0 && a.coyote > 0) {
      a.vy = MOVE.jump; a.air = true; a.slide = 0; a.coyote = a.jumpBuf = 0;
      this.emit('jump', { a });
    }
    const h = a.low ? MOVE.crouchHeight : MOVE.height;
    const nx = a.x + a.vx * dt, nz = a.z + a.vz * dt;
    if (!P.blocked(nx, a.z, a.y, h)) a.x = nx; else { a.vx = 0; if (Math.abs(a.sx) > 0.7) a.slide = 0; }
    if (!P.blocked(a.x, nz, a.y, h)) a.z = nz; else { a.vz = 0; if (Math.abs(a.sz) > 0.7) a.slide = 0; }

    const g = P.ground(a.x, a.z, a.y);
    a.vy -= MOVE.gravity * dt;
    let ny = a.y + a.vy * dt;
    if (a.vy > 0) { const top = P.ceiling(a.x, a.z, a.y, h); if (ny + h > top) { ny = top - h; a.vy = 0; } }
    if (ny <= g || (!a.air && a.vy <= 0 && a.y - g <= MOVE.step)) { // 階段では浮かずに吸い付く
      if (a.air && a.vy < -5) this.emit('land', { a, v: -a.vy });
      ny = g; a.vy = 0; a.air = false;
    } else a.air = true;
    a.y = ny;
    const eye = a.slide > 0 ? MOVE.slideEye : a.low ? MOVE.crouchEye : MOVE.eye;
    a.eyeH += (eye - a.eyeH) * Math.min(1, dt * 14);

    const sp = Math.hypot(a.vx, a.vz);
    if (!a.air && a.slide <= 0) { a.stepD += sp * dt; if (a.stepD > (a.sprinting ? 2.6 : 2.1)) { a.stepD = 0; if (!a.low) this.emit('step', { a }); } }
  }

  combat(a, dt) {
    const c = a.cmd;
    a.fireT = Math.max(0, a.fireT - dt); a.protect = Math.max(0, a.protect - dt); a.hurtT += dt;
    a.bloom = Math.max(0, a.bloom - dt * 0.05);
    if (a.hurtT > MATCH.regenDelay && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + MATCH.regenRate * dt);
    if (a.sk) return;
    const W = WEAPONS[a.weapon];
    if (a.burstN > 0) { // 3点バーストの残り
      if (a.fireT <= 0) { a.burstN = a.ammo > 0 ? a.burstN - 1 : 0; if (a.ammo > 0) this.shoot(a, a.burstN > 0 ? W.gap : W.interval - W.gap * (W.burst - 1)); }
      return;
    }
    if (a.reload > 0) {
      a.reload -= dt;
      if (a.reload <= 0) { a.reload = 0; a.ammo = W.mag; this.emit('reloaded', { a }); }
      return;
    }
    if ((c.reload && a.ammo < W.mag) || (c.fire && a.ammo <= 0)) { a.reload = W.reload; this.emit('reload', { a }); return; }
    if (c.fire && a.fireT <= 0) { a.burstN = W.burst - 1; this.shoot(a, W.burst > 1 ? W.gap : W.interval); }
  }
  spread(a) {
    const W = WEAPONS[a.weapon], m = a.cmd.ads ? 0.3 : 1;
    return (a.cmd.ads ? W.spreadAds : W.spreadHip) + a.bloom * m +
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
        m.v += (head ? W.head : W.body) * f; m.n++; if (head) m.heads++; sum.set(hit, m);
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
    if (head) a.heads++;
    if (kind === a.weapon) a.charge = Math.min(100, a.charge + Math.min(v, e.hp) * SKILL.perDamage);
    e.hp -= v; e.hurtT = 0;
    e.brain?.hurtBy(a);
    const dead = e.hp <= 0;
    this.emit('hit', { a, e, v, head, at, dead });
    if (!dead) return;
    Object.assign(e, { hp: 0, alive: false, streak: 0, respawn: MATCH.respawn, reload: 0, slide: 0, sk: null, cloak: 0, burstN: 0 }); e.deaths++;
    a.kills++; a.streak++; a.best = Math.max(a.best, a.streak); this.score[a.team]++;
    this.emit('kill', { a, e, head, kind });
    if (this.score[a.team] >= MATCH.target) this.finish();
  }

  // ---- スキル ----
  skills(a, dt) {
    const was = a.charge, press = a.cmd.skill && !a.skHeld; a.skHeld = a.cmd.skill;
    if (!a.sk && a.cloak <= 0) a.charge = Math.min(100, a.charge + SKILL.perSec * dt);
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
      const p = this.past(e, a.vt), x = p.x - o.x, y = p.y + (p.low ? 0.6 : 0.95) - o.y, z = p.z - o.z, t = x * d.x + y * d.y + z * d.z;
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
    a.sk = null; a.vx = a.vy = a.vz = 0; this.emit('boom', { a, at: c, r: M.radius });
    for (const e of this.actors) {
      if (!e.alive || e.team === a.team) continue;
      const t = { x: e.x, y: e.y + 0.9, z: e.z }, d = Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z); if (d > M.radius || !this.phys.clear(c, t)) continue;
      const u = { x: (t.x - c.x) / (d || 1), y: (t.y - c.y) / (d || 1), z: (t.z - c.z) / (d || 1) }; if (this.domeHit(c, u, a.team).t < d) continue;
      this.damage(e, a, Math.round(M.dmg - (M.dmg - M.min) * d / M.radius), { kind: 'meteor' });
    }
  }
}
