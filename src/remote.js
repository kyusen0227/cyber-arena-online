// 参加者の端末で動く試合。自分は先に動かしてホストの答えで直し、ほかの人は少し前の記録をなめらかにつなぐ。
import { Sim, TICK, newCmd } from './sim.js';
import { CLASSES, SKILL, MECH, MOVE } from './config.js';
import { quantInput, packInputs, readSnap, readEvent, cleanKit } from './protocol.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
const MINE = new Set(['shot', 'jump', 'slide', 'land', 'step', 'reload', 'reloaded', 'shell', 'swing', 'pin', 'nade', 'clink']); // 自分の分は手元で先に鳴らす
const KEEP = new Set(['spawn', 'kill', 'dome', 'domeEnd', 'end']); // 遅れて届いても必ず反映するもの

export class RemoteSim extends Sim {
  constructor({ id, stage, mode, gen = 0, actors, send, emit, now = () => performance.now() / 1000 }) {
    super({ stage, mode, remote: true, human: false, emit: () => {} });
    Object.assign(this, { remote: true, out: emit, id, send, now, snaps: [], evq: [], hist: [], seq: 0, acc: 0, unsent: 0, off: null, jit: 0.02, rt: 0, gen, pend: {}, ex: 0, ey: 0, ez: 0, silent: false, predicted: 0 });
    actors.forEach((q, i) => Object.assign(this.actors[i], cleanKit(q), { name: q.name, human: q.human }));
    for (const a of this.actors) { a.maxHp = CLASSES[a.cls].hp; a.rstep = 0; }
    this.me = this.actors[id]; this.pos = { x: this.me.x, y: this.me.y, z: this.me.z }; this.prev = { ...this.pos };
    this.emit = (k, e) => { if (this.silent) return; if (e.a === this.me && MINE.has(k)) this.out(k, e); };
  }
  onSnap(buf) {
    const s = readSnap(buf); if (!s) return; const last = this.snaps.at(-1); if (last && s.t <= last.t && s.phase === last.phase) return; // 古いものは捨てる
    const d = s.t - this.now(); // 到着のばらつきを測り、遅らせる量を決める
    if (this.off === null || Math.abs(d - this.off) > 0.5) this.off = d; else { this.jit = mix(this.jit, Math.abs(d - this.off), 0.05); this.off = mix(this.off, d, 0.06); }
    this.snaps.push(s); while (this.snaps.length > 2 && this.snaps[1].t < this.rt - 0.3) this.snaps.shift();
    Object.assign(this, { phase: this.ended ? 'end' : s.phase === 'end' ? 'live' : s.phase, count: s.count, time: s.time, score: s.score, core: s.core }); if (this.zone && s.zone) this.zone = { ...s.zone, i: Math.min(s.zone.i, this.map.zones.length - 1) };
    s.actors.forEach((q, i) => { const a = this.actors[i]; for (const k of ['kills', 'deaths', 'heads', 'best', 'streak', 'shots', 'hits', 'human', 'cap']) a[k] = q[k]; });
    if (!this.began) { this.began = true; this.me.yaw = s.actors[this.id].yaw; }
    if (s.own) this.reconcile(s.own);
  }
  onEvents(list) { for (const q of list) { if (Array.isArray(q) && this.evq.length < 2000) this.evq.push(q); } this.pump(); }

  // ホストが計算した「ack 番までの自分」から、まだ届いていない入力をやり直す
  reconcile(own) {
    if (own.gen !== this.gen) return; // 復帰の前後で食い違う間は、知らせがそろうまで待つ
    const a = this.me, was = { ...this.pos }, yaw = a.yaw, pitch = a.pitch, cmd = a.cmd, live = a.alive, ch = a.charge;
    Object.assign(a, own.st); this.hist = this.hist.filter(i => i.s > own.ack);
    this.silent = true; if (a.alive && this.phase === 'live') for (const i of this.hist) this.own(i); this.silent = false;
    a.yaw = yaw; a.pitch = pitch; a.cmd = cmd; this.pos = { x: a.x, y: a.y, z: a.z };
    if (ch < 100 && a.charge >= 100) this.out('skillReady', { a });
    const dx = was.x - a.x, dy = was.y - a.y, dz = was.z - a.z, d = Math.hypot(dx, dy, dz); this.predicted = d;
    if (d > 3 || !live) { this.ex = this.ey = this.ez = 0; this.prev = { ...this.pos }; } else { this.ex += dx; this.ey += dy; this.ez += dz; this.prev.x -= dx; this.prev.y -= dy; this.prev.z -= dz; }
  }
  own(i) { // 入力1つ分だけ自分を進める
    const a = this.me; a.cmd = i.cmd; a.yaw = i.yaw; a.pitch = i.pitch;
    if (a.mech > 0) { this.mechTick(a, TICK); return; }
    if (a.cloak > 0) a.cloak = Math.max(0.001, a.cloak - TICK); // 解けるかどうかはホストが決める
    if (a.sk?.k === 'beam') { a.sk.t += TICK; if (a.sk.phase === 'charge' && a.sk.t >= SKILL.beam.charge) { a.sk.phase = 'fire'; a.sk.t = 0; } else if (a.sk.phase === 'fire' && a.sk.t >= SKILL.beam.time) a.sk = null; }
    if (a.sk?.k === 'meteor') this.meteor(a, TICK); else this.move(a, TICK);
    this.combat(a, TICK);
  }
  shoot(a, next) {
    if (!this.silent) { const c = a.cloak; super.shoot(a, next); a.cloak = c; return; }
    const yaw = a.yaw, pitch = a.pitch, seed = this.seed; super.shoot(a, next); a.yaw = yaw; a.pitch = pitch; this.seed = seed;
  }
  damage() { } // 当たったかどうかはホストが決める
  blast(a) { a.sk = null; a.vx = a.vy = a.vz = 0; }
  uncloak() { }
  toss(a) { if (!this.silent) super.toss(a); } // やり直しの計算では、二重に投げない
  clink(q, v) { this.out('clink', { a: q.a, at: { x: q.x, y: q.y, z: q.z }, v }); }
  pop(q) { if (q.t < -1.5) this.nades = this.nades.filter(o => o !== q); } // 爆発はホストの知らせを待つ
  punch() { }
  mechEnd(a) { a.mech = Math.max(a.mech, 0.001); } // 降りるのはホストの知らせを待つ

  step(dt) {
    const a = this.me, c = a.cmd; this.clock += dt;
    a.x = this.pos.x; a.y = this.pos.y; a.z = this.pos.z;
    for (const k of ['slide', 'skill', 'jump', 'reload', 'fire', 'nade']) if (c[k]) this.pend[k] = true; // 一瞬の入力も次の計算まで覚えておく
    this.acc = Math.min(0.1, this.acc + dt); this.time = this.phase === 'live' ? Math.max(0, this.time - dt) : this.time;
    this.rt = Math.max(this.rt, this.now() + (this.off ?? 0) - clamp(0.07 + this.jit * 2, 0.08, 0.25)); if (this.rt > (this.snaps.at(-1)?.t ?? 0) + 1) this.rt = this.snaps.at(-1)?.t ?? 0;
    while (this.acc >= TICK) {
      this.acc -= TICK; this.prev = { ...this.pos };
      const held = { ...c }; Object.assign(c, this.pend); this.pend = {};
      const i = quantInput(a, ++this.seq, this.rt, this.gen); this.hist.push(i); if (this.hist.length > 120) this.hist.shift();
      if (a.alive && this.phase === 'live' && !this.ended) { const y = a.yaw - i.yaw, p = a.pitch - i.pitch; this.own(i); a.yaw += y; a.pitch += p; }
      a.cmd = Object.assign(c, held); this.pos = { x: a.x, y: a.y, z: a.z };
      if (++this.unsent >= 2) { this.unsent = 0; this.send(packInputs(this.hist.slice(-8))); } // 抜けても困らないよう直近8個を重ねて送る
    }
    const k = this.acc / TICK, e = Math.exp(-dt * 12); this.ex *= e; this.ey *= e; this.ez *= e;
    a.x = mix(this.prev.x, this.pos.x, k) + this.ex; a.y = mix(this.prev.y, this.pos.y, k) + this.ey; a.z = mix(this.prev.z, this.pos.z, k) + this.ez;
    if (!a.alive) a.respawn = Math.max(0, a.respawn - dt);
    this.domes = this.domes.filter(d => (d.t -= dt) > -0.5); this.nadeStep(dt);
    this.others(dt); this.pump();
  }
  others(dt) {
    const S = this.snaps; if (!S.length) return; let i = S.length - 1; while (i > 0 && S[i].t > this.rt) i--;
    const p = S[i], n = S[i + 1] || p, k = n === p ? 0 : clamp((this.rt - p.t) / (n.t - p.t), 0, 1);
    this.actors.forEach((a, j) => {
      if (a === this.me) return; const u = p.actors[j], w = n.actors[j], far = Math.hypot(w.x - u.x, w.z - u.z) > 3 || u.alive !== w.alive, m = far ? 0 : k;
      Object.assign(a, { x: mix(u.x, w.x, m), y: mix(u.y, w.y, m), z: mix(u.z, w.z, m), vx: mix(u.vx, w.vx, m), vy: u.vy, vz: mix(u.vz, w.vz, m), yaw: turn(u.yaw, w.yaw, m), pitch: mix(u.pitch, w.pitch, m), alive: u.alive, low: u.low, air: u.air, sprinting: u.sprinting, reload: u.reload, protect: u.protect, slide: u.slide, nadeH: u.nadeH, cloak: u.cloak, hp: u.hp, mech: u.mech, armor: u.armor, boot: u.boot });
      a.cmd.ads = u.ads; a.sk = u.sk ? { ...u.sk, t: u.sk.t + Math.max(0, this.rt - p.t) } : null; a.eyeH += ((a.mech > 0 ? MECH.eye : a.low ? MOVE.crouchEye ?? 1 : MOVE.eye) - a.eyeH) * Math.min(1, dt * 14);
      if (a.alive && !a.air && !a.slide) { a.rstep += Math.hypot(a.vx, a.vz) * dt; if (a.rstep > (a.sprinting ? 2.6 : 2.1)) { a.rstep = 0; if (!a.low) this.out('step', { a }); } }
    });
  }
  // 自分に関わる出来事はすぐ、ほかは相手の動きと同じだけ遅らせて起こす
  pump() {
    const keep = []; const q = this.evq; this.evq = [];
    for (const m of q) {
      let e; try { const [t, k, id, d] = m, mine = id === this.id || ['hit', 'guard', 'kill'].includes(k) && d?.[0] === this.id || ['count', 'end', 'dome', 'domeEnd', 'zone', 'zoneOwn', 'nade'].includes(k) || k === 'boom' && !!d?.[2]; // グレネードは、よける時間が減らないようすぐ見せる
        if (!mine && t > this.rt) { keep.push(m); continue; } if (id === this.id && MINE.has(k)) continue; if (!mine && t < this.rt - 1.5 && !KEEP.has(k)) continue;
        e = readEvent(this, m);
        if (k === 'spawn') { const a = e.a; Object.assign(a, cleanKit(e), { name: e.name }); a.maxHp = CLASSES[a.cls].hp;
          if (a === this.me) { this.gen = e.gen; Object.assign(a, { ...e.pos, yaw: e.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, alive: true, hp: a.maxHp, sk: null, cloak: 0, mech: 0, armor: 0, boot: 0, kb: 0, nadeH: 0, nadeCd: 0, cmd: newCmd() }); this.pos = { ...e.pos }; this.prev = { ...e.pos }; this.hist = []; this.ex = this.ey = this.ez = 0; } }
        else if (k === 'nade') this.nades.push(e.q); else if (k === 'boom' && e.nade) this.nades = this.nades.filter(q => q.a !== e.a);
        else if (k === 'dome') { e.dome.r = SKILL.dome.radius; this.domes.push(e.dome); } else if (k === 'domeEnd') { if (!e.dome) continue; e.dome.t = 0; }
        else if (k === 'end') { this.ended = true; this.phase = 'end'; }
      } catch { continue; } // 壊れた知らせは無視する
      this.out(m[1], e);
    }
    this.evq = keep.concat(this.evq);
  }
}
