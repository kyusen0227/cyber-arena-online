// 試合そのもの。画面・音・通信に依存せず、起きたことは emit() で知らせる。
import { MOVE, RIFLE, MATCH, DIFFICULTY, BOT_NAMES } from './config.js';
import { buildMap } from './map-data.js';
import { Physics } from './physics.js';
import { Nav } from './nav.js';
import { BotBrain } from './bots.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const newCmd = () => ({ f: 0, r: 0, jump: false, sprint: false, crouch: false, slide: false, fire: false, ads: false, reload: false });

export class Sim {
  constructor({ difficulty = 'normal', playerName = 'PLAYER', human = true, seed = (Math.random() * 1e9) | 0, emit = () => {} } = {}) {
    this.emit = emit;
    this.seed = seed >>> 0;
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.map = buildMap();
    this.phys = new Physics(this.map.solids);
    this.nav = new Nav(this.phys);
    this.score = [0, 0];
    this.time = MATCH.time;
    this.phase = 'countdown';
    this.count = MATCH.countdown;
    this.actors = [];
    const cls = ['esper', 'support', 'assassin', 'tank', 'assassin', 'esper'];
    for (let i = 0; i < MATCH.perTeam * 2; i++) {
      const me = human && i === 0;
      const a = { id: i, team: i < MATCH.perTeam ? 0 : 1, human: me, cls: cls[i],
        name: me ? playerName : (BOT_NAMES[human ? i - 1 : i] || 'CPU' + i), cmd: newCmd(),
        kills: 0, deaths: 0, shots: 0, hits: 0, heads: 0, streak: 0, best: 0 };
      this.actors.push(a);
      if (!me) a.brain = new BotBrain(this, a);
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
    Object.assign(a, { x: best.x, y: best.y, z: best.z, yaw: best.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, air: false,
      hp: MATCH.hp, alive: true, ammo: RIFLE.mag, reload: 0, fireT: 0, bloom: 0, slide: 0, slideCd: 0, sx: 0, sz: 0,
      low: false, eyeH: MOVE.eye, hurtT: 99, protect: MATCH.protect, respawn: 0, stepD: 0, coyote: 0, jumpBuf: 0, recoil: 0 });
    a.brain?.reset();
    this.emit('spawn', { a });
  }
  eye(a) { return { x: a.x, y: a.y + a.eyeH, z: a.z }; }

  step(dt) {
    if (this.phase === 'end') return;
    if (this.phase === 'countdown') {
      const was = Math.ceil(this.count); this.count -= dt;
      if (Math.ceil(this.count) !== was) this.emit('count', { n: Math.max(0, Math.ceil(this.count)) });
      if (this.count <= 0) this.phase = 'live';
      return;
    }
    this.time = Math.max(0, this.time - dt);
    for (const a of this.actors) {
      if (!a.alive) { a.respawn -= dt; if (a.respawn <= 0) this.spawn(a); continue; }
      a.brain?.update(dt);
      this.move(a, dt);
      this.combat(a, dt);
      if (this.phase === 'end') return;
    }
    if (this.time <= 0) this.finish();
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
    if (c.slide && a.slide <= 0 && a.slideCd <= 0 && !a.air && len > 0.2) {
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
      const s = (a.sprinting ? MOVE.sprint : MOVE.walk) * (c.ads ? MOVE.adsMul : 1) * (a.low ? MOVE.crouchMul : 1);
      const k = Math.min(1, (a.air ? 3 : len > 0.05 ? 13 : 11) * dt);
      a.vx += (dx * s - a.vx) * k; a.vz += (dz * s - a.vz) * k;
    }
    a.coyote = a.air ? Math.max(0, a.coyote - dt) : 0.12;
    a.jumpBuf = c.jump ? 0.12 : Math.max(0, a.jumpBuf - dt);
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
    if (a.hurtT > MATCH.regenDelay && a.hp < MATCH.hp) a.hp = Math.min(MATCH.hp, a.hp + MATCH.regenRate * dt);
    if (a.reload > 0) {
      a.reload -= dt;
      if (a.reload <= 0) { a.reload = 0; a.ammo = RIFLE.mag; this.emit('reloaded', { a }); }
      return;
    }
    if ((c.reload && a.ammo < RIFLE.mag) || (c.fire && a.ammo <= 0)) { a.reload = RIFLE.reload; this.emit('reload', { a }); return; }
    if (c.fire && a.fireT <= 0) this.shoot(a);
  }
  spread(a) {
    return (a.cmd.ads ? RIFLE.spreadAds : RIFLE.spreadHip) + a.bloom * (a.cmd.ads ? 0.3 : 1) +
      Math.min(1, Math.hypot(a.vx, a.vz) / MOVE.sprint) * RIFLE.spreadMove * (a.cmd.ads ? 0.3 : 1) + (a.air ? RIFLE.spreadAir : 0);
  }
  shoot(a) {
    a.fireT = RIFLE.interval; a.ammo--; a.shots++; a.protect = 0;
    const s = this.spread(a), r = Math.sqrt(this.rand()) * s, t = this.rand() * Math.PI * 2;
    const yaw = a.yaw + Math.cos(t) * r, pitch = a.pitch + Math.sin(t) * r, cp = Math.cos(pitch);
    const o = this.eye(a), d = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
    const wall = this.phys.ray(o, d, RIFLE.range);
    let dist = wall ? wall.t : RIFLE.range, hit = null, head = false;
    for (const e of this.actors) {
      if (!e.alive || e.team === a.team) continue;
      const q = this.rayActor(o, d, e);
      if (q && q.t < dist) { dist = q.t; hit = e; head = q.head; }
    }
    const to = { x: o.x + d.x * dist, y: o.y + d.y * dist, z: o.z + d.z * dist };
    a.bloom = Math.min(RIFLE.bloomMax, a.bloom + RIFLE.bloom);
    const k = a.cmd.ads ? 0.62 : 1;
    a.pitch = clamp(a.pitch + RIFLE.kickPitch * k, -1.5, 1.5);
    a.yaw += (this.rand() - 0.5) * 2 * RIFLE.kickYaw * k;
    this.emit('shot', { a, o, d, to, n: hit ? null : wall?.n, hit, head });
    a.brain?.fired();
    for (const b of this.actors) if (b.brain && b.alive && b.team !== a.team) b.brain.hear({ x: a.x, y: a.y, z: a.z });
    if (hit) this.damage(hit, a, head, to);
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
  damage(e, a, head, at) {
    if (e.protect > 0) { this.emit('guard', { a, e, at }); return; }
    const v = head ? RIFLE.head : RIFLE.body;
    a.hits++; if (head) a.heads++;
    e.hp -= v; e.hurtT = 0;
    e.brain?.hurtBy(a);
    const dead = e.hp <= 0;
    this.emit('hit', { a, e, v, head, at, dead });
    if (!dead) return;
    e.hp = 0; e.alive = false; e.deaths++; e.streak = 0; e.respawn = MATCH.respawn; e.reload = 0; e.slide = 0;
    a.kills++; a.streak++; a.best = Math.max(a.best, a.streak); this.score[a.team]++;
    this.emit('kill', { a, e, head });
    if (this.score[a.team] >= MATCH.target) this.finish();
  }
}
