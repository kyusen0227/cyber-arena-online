// CPU の判断。人間と同じ入力(cmd)を作るだけで、特別な能力は持たせない。
import { WEAPONS, SKILL, GRENADE, MECH } from './config.js';

const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class BotBrain {
  constructor(sim, actor) { this.sim = sim; this.a = actor; this.reset(); }
  reset() {
    Object.assign(this, { path: null, pi: 0, target: null, seenT: 0, lostT: 9, thinkT: 0, repathT: 0,
      burst: 0, restT: 0, strafe: 1, strafeT: 0, ex: 0, ey: 0, stuckT: 0, lx: 0, lz: 0, lastSeen: null, scopeT: 0, nadeT: this.rnd(1, 7), lob: null, saw: null, flee: false });
  }
  get diff() { return this.sim.diff; } // 腕前。オープンワールドでは、敵と仲間で変える（roam-bots.js）
  route(p, big) { return this.sim.nav.path(this.a, p, big); }
  rnd(a, b) { return a + this.sim.rand() * (b - a); }

  visible(e) {
    const a = this.a, sim = this.sim;
    const dx = e.x - a.x, dz = e.z - a.z, d = Math.hypot(dx, dz);
    if (d > 70 || (e.cloak > 0 && d > SKILL.cloak.near)) return false;
    const off = Math.abs(wrap(Math.atan2(-dx, -dz) - a.yaw));
    if (off > 1.15 && !(d < 5) && this.target !== e) return false;
    return sim.phys.clear(sim.eye(a), { x: e.x, y: e.y + (e.mech > 0 ? 1.9 : e.low ? 0.7 : 1.35), z: e.z });
  }
  think() {
    const a = this.a, sim = this.sim;
    let best = null, bs = Infinity;
    for (const e of sim.actors) {
      if (!e.alive || e.team === a.team || !this.visible(e)) continue;
      const s = Math.hypot(e.x - a.x, e.z - a.z) * (e === this.target ? 0.7 : 1);
      if (s < bs) { bs = s; best = e; }
    }
    if (best !== this.target) {
      this.scopeT = 0; if (best) { this.seenT = 0; const k = this.diff.err * 2.5; this.ex = this.rnd(-k, k); this.ey = this.rnd(-k, k) * 0.6; }
      this.target = best;
    }
    if (best) { this.lastSeen = { x: best.x, y: best.y, z: best.z }; this.lostT = 0; }
  }
  hear(p) {
    if (this.target) return;
    if (Math.hypot(p.x - this.a.x, p.z - this.a.z) < 30 && this.sim.rand() < 0.3) { this.lastSeen = { ...p }; this.lostT = 0.5; this.repathT = 0; }
  }
  hurtBy(e) {
    if (this.target || !e.alive) return;
    this.lastSeen = { x: e.x, y: e.y, z: e.z }; this.lostT = 0.2; this.repathT = 0;
    this.alert = { yaw: Math.atan2(-(e.x - this.a.x), -(e.z - this.a.z)), t: 0.9 };
  }
  coreOn() { if (this.sim.coreFor(this.a)) { this.path = null; this.repathT = 0; } }
  zoneMoved() { if (!this.sim.coreFor(this.a)) { this.path = null; this.repathT = 0; this.lastSeen = null; this.lostT = 9; } }
  goal() {
    const a = this.a, sim = this.sim;
    if (sim.coreFor(a)) { this.seek = true; return sim.map.mech; }
    if (sim.zone && (a.hp > 35 || a.mech > 0 || sim.inZone(a))) { // エリアへ向かう。着いたら中を動きながら守り、近くで見失った敵だけ追う
      const q = sim.zones[0], L = this.lastSeen; if (L && this.lostT < 3 && Math.hypot(L.x - q.x, L.z - q.z) < q.r + 5) return L; const S = sim.stand[sim.zone.i]; return S[Math.floor(sim.rand() * S.length)];
    }
    if (this.lastSeen && this.lostT < 6 && (a.hp > 35 || a.mech > 0)) return this.lastSeen;
    if (a.hp <= 35 && !a.mech) { // 体力が減ったら味方側へ下がって回復を待つ
      const back = sim.map.points.filter(p => (a.team === 0 ? p.z > a.z - 2 : p.z < a.z + 2));
      if (back.length) return back[Math.floor(sim.rand() * back.length)];
    }
    const ps = sim.map.points;
    return ps[Math.floor(sim.rand() * ps.length)];
  }
  update(dt) {
    const a = this.a, sim = this.sim, D = this.diff, c = a.cmd;
    c.f = c.r = 0; c.fire = c.ads = c.sprint = c.jump = c.crouch = c.slide = c.reload = c.skill = c.nade = false;
    const big = a.mech > 0, W = big ? { pref: MECH.pref, mag: 0, aimT: 0, hold: 1 } : WEAPONS[a.weapon]; if (this.seek && !sim.core.on) { this.seek = false; this.path = null; }
    this.thinkT -= dt; this.repathT -= dt; this.restT -= dt; this.strafeT -= dt; this.lostT += dt;
    if (this.thinkT <= 0) { this.thinkT = 0.12 + sim.rand() * 0.06; this.think(); }
    if (this.target && !this.target.alive) { this.target = null; this.lastSeen = null; this.lostT = 9; }
    if (this.alert && (this.alert.t -= dt) <= 0) this.alert = null;

    const t = this.target;
    let wantYaw = a.yaw, wantPitch = 0, mx = 0, mz = 0;

    // 移動先。戦闘中も経路に沿って少しずつ動く
    const dist = t ? Math.hypot(t.x - a.x, t.z - a.z) : 99;
    if (!this.path || this.pi >= this.path.length || (this.repathT <= 0 && (sim.core.on || this.lastSeen && this.lostT < 6))) {
      if (this.repathT <= 0) {
        this.repathT = 0.9 + sim.rand() * 0.5;
        this.path = this.route(this.goal(), big); this.pi = 0;
      }
    }
    if (this.path && this.pi < this.path.length) {
      while (this.pi < this.path.length - 1) {
        const n = this.path[this.pi];
        if (Math.hypot(n.x - a.x, n.z - a.z) < 0.5 && n.y - a.y < 1) this.pi++; // 下の階の地点は、真上に来たら次へ進んで飛び降りる
        else break;
      }
      let k = this.pi;
      for (let i = Math.min(this.path.length - 1, this.pi + 8); i > this.pi; i--)
        if (!a.air && sim.nav.straight(a, this.path[i], big)) { k = i; break; }
      this.pi = k;
      const n = this.path[this.pi], dx = n.x - a.x, dz = n.z - a.z, l = Math.hypot(dx, dz);
      if (l < 0.4 && this.pi === this.path.length - 1) this.pi++;
      else if (l > 0.01) { mx = dx / l; mz = dz / l; wantYaw = Math.atan2(-mx, -mz); }
    }

    const post = sim.zone && !(a.hp <= 35 && !big) ? sim.zones[0] : null, held = post && sim.inZone(a); // エリア制圧の持ち場
    let sprint = !t && (a.hp > 35 || big) && !(held && this.lostT < 4);
    if (t) {
      this.seenT += dt;
      const eye = sim.eye(a), ty = t.y + (big ? 0.35 : t.mech > 0 ? 1.7 : t.low ? 0.65 : W.aimT ? 1 : 1.2); // メックは足元を狙って爆風を当てる
      // 誤差はゆっくり揺れながら縮む。遠いほど当てにくい
      const k = Math.exp(-dt * 2.2), w = D.err * (W.aimT ? 0.8 : 1) * (1 + Math.hypot(t.vx, t.vz) * 0.06) * Math.sqrt(dt) * 2;
      this.ex = this.ex * k + this.rnd(-w, w); this.ey = this.ey * k + this.rnd(-w, w) * 0.6;
      wantYaw = Math.atan2(-(t.x - a.x), -(t.z - a.z)) + this.ex;
      wantPitch = Math.atan2(ty - eye.y, dist) + this.ey;
      if (this.strafeT <= 0) { this.strafe = sim.rand() < 0.5 ? -1 : 1; this.strafeT = this.rnd(0.4, 1.1); if (!big && sim.rand() < 0.08) c.jump = true; }
      const fx = (t.x - a.x) / (dist || 1), fz = (t.z - a.z) / (dist || 1);
      const push = a.hp < 35 && !big ? -0.8 : dist > W.pref[1] ? 0.8 : dist < W.pref[0] ? -0.5 : 0.1;
      // 壁や段差の外へは動かない。だめなら逆向き、真横だけ、の順に試す
      const far = this.seek || post && !held && (dist > 14 || a.id % 3 === 0) || W.fall && dist > W.fall[1], px = mx, pz = mz; mx = mz = 0;
      if (far && a.hp >= 35) { mx = px; mz = pz; } // 射程の外なら経路どおりに近づく
      else for (const [s, p] of [[1, push], [-1, push], [1, 0], [-1, 0]]) {
        let sx = -fz * this.strafe * s + fx * p, sz = fx * this.strafe * s + fz * p;
        const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
        const nx = a.x + sx * 0.9, nz = a.z + sz * 0.9;
        if (held && !sim.inZone({ x: nx, y: a.y, z: nz })) continue; // 守っている間は外へ出ない
        if (sim.phys.blocked(nx, nz, a.y, big ? MECH.height : undefined, big ? MECH.radius : undefined) || a.y - sim.phys.ground(nx, nz, a.y) > 1) continue;
        this.strafe *= s; mx = sx; mz = sz; break;
      }
      c.ads = !big && dist > (W.aimT ? 6 : 9) && a.weapon !== 'scatter'; if (W.aimT && c.ads && a.hp >= 35 && dist < W.pref[1] && a.fireT < 0.45 && !a.reload) mx = mz = 0; // のぞき込んだら、撃つまで足を止める
    } else if (this.alert) { wantYaw = this.alert.yaw; sprint = false; }

    const run = big ? null : this.dodge(); if (run) { mx = run.x; mz = run.z; c.ads = false; }
    if (!big) { this.throws(dt, t, dist); if (this.lob) { wantYaw = this.lob.yaw; wantPitch = this.lob.pitch; sprint = c.ads = false; } }

    const dy = wrap(wantYaw - a.yaw), dp = wantPitch - a.pitch, tr = D.turn * dt;
    a.yaw = wrap(a.yaw + clamp(dy * Math.min(1, dt * 12), -tr, tr));
    a.pitch = clamp(a.pitch + clamp(dp * Math.min(1, dt * 12), -tr, tr), -1.4, 1.4);

    if (this.lob) { const L = this.lob; L.t += dt; c.nade = L.t < 1 && (Math.abs(wrap(L.yaw - a.yaw)) > 0.03 || Math.abs(L.pitch - a.pitch) > 0.03 || L.t < GRENADE.wind); if (L.t > GRENADE.wind && a.nadeH <= 0) this.lob = null; } // 向きが合ったら離して投げる
    else if (t && this.seenT > D.react && !a.reload && this.restT <= 0 && a.cloak <= 0.5 && dist < (W.fall ? W.fall[1] * 1.5 : 80)) {
      const tol = Math.max(0.035, (big ? 1.2 : 0.55) / Math.max(dist, 1));
      if (Math.abs(wrap(wantYaw - a.yaw)) < tol && Math.abs(wantPitch - a.pitch) < tol) {
        if (this.burst <= 0) this.burst = Math.round(this.rnd(D.burst[0], D.burst[1]) * W.hold);
        c.fire = !W.aimT || dist < 7 || a.aim >= 1 && (this.scopeT += dt) > D.scope; // のぞき込む銃は、相手が気づける間だけ狙い続けてから撃つ
      }
    }
    if (!big) if (a.ammo === 0 || (!t && a.ammo < W.mag * 0.4 && this.lostT > 1.5)) c.reload = true;

    if (mx || mz) { // 世界座標の進行方向を、向いている方向基準の入力へ直す
      const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw);
      c.f = clamp(-sn * mx - cs * mz, -1, 1); c.r = clamp(cs * mx - sn * mz, -1, 1);
    }
    c.sprint = sprint && c.f > 0.6;
    this.skill(t, dist);

    // 引っかかったら跳んで経路を引き直す
    this.stuckT += dt;
    if (this.stuckT > 1) {
      if ((mx || mz) && !t && Math.hypot(a.x - this.lx, a.z - this.lz) < 0.4) { this.path = null; this.repathT = 0; this.lastSeen = null; c.jump = true; }
      this.stuckT = 0; this.lx = a.x; this.lz = a.z;
    }
  }
  skill(t, dist) {
    const a = this.a, c = a.cmd, sim = this.sim; if (a.mech > 0) { c.skill = !!t && a.pnT <= 0 && dist < MECH.fist.range - 0.5 && Math.abs(t.y - a.y) < 1.5; return; }
    if (a.sk?.k === 'meteor') { c.fire = a.sk.t > 0.65; return; }
    if (a.charge < 100 || a.sk || a.cloak > 0) return;
    const hurt = p => p.alive && p.team === a.team && p.hp < p.maxHp * 0.6 && Math.hypot(p.x - a.x, p.z - a.z) < 5;
    if (a.cls === 'tank') c.skill = !!t && dist > 5 && dist < 18 && this.seenT > this.diff.react && sim.phys.ceiling(a.x, a.z, a.y, 1.8) > a.y + 5;
    else if (a.cls === 'esper') c.skill = !!t && dist < 40 && this.seenT > this.diff.react;
    else if (a.cls === 'support') c.skill = (!!t || a.hurtT < 1.5) && sim.actors.some(hurt);
    else c.skill = (!!t && dist > 12) || (a.hp < 45 && a.hurtT < 1);
  }
  // 近くに落ちた敵のグレネードから離れる。気づくまでの間は人と同じくらいにする
  dodge() {
    const a = this.a, sim = this.sim; for (const q of sim.nades) {
      const dx = a.x - q.x, dz = a.z - q.z; if (q.team === a.team || GRENADE.fuse - q.t < this.diff.react + 0.45 || Math.hypot(dx, dz) > GRENADE.radius + 0.6 || Math.abs(a.y - q.y) > 3.5 || !sim.phys.clear({ x: q.x, y: q.y + 0.2, z: q.z }, { x: a.x, y: a.y + 1.2, z: a.z })) continue;
      if (this.saw !== q) { this.saw = q; this.flee = sim.rand() < this.diff.wary; } if (!this.flee) continue;
      let best = null, bs = -Infinity; for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, x = Math.cos(t), z = Math.sin(t); let k = 0; for (const r of [0.8, 1.8, 2.8]) { if (sim.phys.blocked(a.x + x * r, a.z + z * r, a.y) || a.y - sim.phys.ground(a.x + x * r, a.z + z * r, a.y) > 1.5) break; k = r; } const s = Math.hypot(dx + x * k, dz + z * k); if (k && s > bs) { bs = s; best = { x, z }; } }
      if (best) return best;
    }
    return null;
  }
  // 隠れた相手か、まとまっている相手へ投げる。届く角度を、実際に飛ばして探す
  throws(dt, t, dist) {
    const a = this.a, sim = this.sim; if (this.lob || (this.nadeT -= dt) > 0) return; this.nadeT = this.rnd(0.5, 0.9); if (a.nadeCd > 0 || a.sk || a.cloak > 0 || a.air || a.reload > 0 || a.slide > 0) return;
    const L = this.lastSeen, hid = !t && L && this.lostT > 0.35 && this.lostT < 3.5, pack = t && this.seenT > this.diff.react && (t.mech > 0 || sim.actors.some(e => e !== t && e.alive && e.team !== a.team && Math.hypot(e.x - t.x, e.z - t.z) < 4)); if (!hid && !pack || sim.rand() > this.diff.nade) return;
    const p = hid ? L : t, d = Math.hypot(p.x - a.x, p.z - a.z); if (d < 6 || d > 22) return; const was = [a.yaw, a.pitch], yaw = Math.atan2(-(p.x - a.x), -(p.z - a.z)); let best = null, bs = 2.6;
    for (let i = 0; i < 9; i++) { a.yaw = yaw; a.pitch = -0.15 + i * 0.12; const q = sim.lob(a); for (let n = GRENADE.fuse * 60; n > 0; n--) sim.fly(q); const s = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); if (s < bs && sim.phys.clear({ x: q.x, y: q.y + 0.2, z: q.z }, { x: p.x, y: p.y + 1.2, z: p.z })) { bs = s; best = a.pitch; } }
    [a.yaw, a.pitch] = was; if (best === null) return; const e = this.diff.err * 0.7; this.lob = { yaw: yaw + this.rnd(-e, e), pitch: best + this.rnd(-e, e) * 0.5, t: 0 };
  }
  fired() { if (--this.burst <= 0) this.restT = this.rnd(...this.diff.rest); }
}
