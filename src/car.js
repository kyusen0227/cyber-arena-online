// 車。走り方、ぶつかり方、乗り降り。描画には触れない（見た目は car-view.js）。
// 向きは人と同じで、前が (-sin, -cos)。席は [右, 上, 後ろ]
import { CAR, PLANE, MOVE, ROAM } from './config.js';
import { fly, spotOn, above, bail } from './plane.js';
import { WATER } from './field.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; }, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), STILL = Object.freeze({ f: 0, r: 0 });
export const at = (c, [x, y, z], out = {}) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); out.x = c.x + k * x + s * z; out.y = c.y + y - z * Math.sin(c.pitch) + x * Math.sin(c.roll); out.z = c.z - s * x + k * z; return out; };
const local = (c, p) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z; return [k * dx - s * dz, s * dx + k * dz]; };

export function makeCars(spots) { return spots.map((p, id) => { const kind = p.kind || 'car', c = { id, kind, spec: kind === 'plane' ? PLANE : CAR, home: p, at: p.at, riders: (kind === 'plane' ? PLANE : CAR).seats.map(() => null) }; park(c); return c; }); }
function park(c) { const p = c.home; Object.assign(c, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, vx: 0, vy: 0, vz: 0, u: 0, steer: 0, pitch: 0, roll: 0, air: false, lost: false, spin: 0, flew: 0, turnIn: false, hp: c.spec.hp, gone: 0, idle: 0, skid: 0, ahead: 0, behind: 0, from: null, last: null, noise: 0, bump: 0, used: false, brakeOn: false, safe: { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, safeT: 0 }); }
// いま使ってよい車か。街の車はいつでも、拠点の車は取り返してから
const open = (S, c) => c.at === 'town' || c.kind === 'plane' || S.sites.some(s => s.id === c.at && s.own === 0) || c.used;
export const shown = (S, c) => c.gone <= 0 && open(S, c);
// すぐ乗れる車
export function nearCar(S, a) { if (!a.alive || a.ride || a.hop || a.mech > 0 || a.sk || a.nadeH > 0) return null; let best = null, d = CAR.near; for (const c of S.cars) if (shown(S, c) && !c.riders[0] && !c.air && Math.abs(c.y - a.y) < 1.6) { const [x, z] = local(c, a), q = Math.hypot(Math.max(0, Math.abs(x) - 0.95), Math.max(0, Math.abs(z) - 2.1)); if (q < d) { d = q; best = c; } } return best; }

export function getIn(S, a, c, seat) {
  if (a.cloak > 0) S.uncloak?.(a); c.riders[seat] = a; c.used = true; c.idle = 0; Object.assign(a, { ride: c, seat, slide: 0, air: false, hop: null, cue: null, sprinting: false, low: true, vx: 0, vz: 0, vy: 0, look: 0, eyeT: 9 }); if (!seat) { a.yaw = c.yaw; a.pitch = -0.16; a.seenYaw = a.yaw; a.seenPitch = a.pitch; } if (a.brain) { a.brain.path = null; } pin(a); S.emit('ride', { a, c, seat });
}
function pin(a) { const c = a.ride; (c.kind === 'plane' ? spotOn : at)(c, c.spec.seats[a.seat], a); const k = a.seat ? 0.3 : 1; a.vx = c.vx * k; a.vz = c.vz * k; a.vy = 0; a.air = false; a.low = true; a.eyeH = MOVE.crouchEye; }
// 降りる。ドアの横から順に、立てる所を探す
export function getOut(S, a, why = '') {
  const c = a.ride; if (!c) return; c.riders[a.seat] = null; a.ride = null; a.low = false; const P = S.phys, s = a.seat % 2 ? -1 : 1;
  if (c.kind === 'plane' && a.alive && above(S, c) > 3) { bail(a); const o = a.seat === 1 ? -7 : a.seat === 2 ? 7 : 0; Object.assign(a, { vx: c.vx * 0.7 + Math.cos(c.yaw) * o, vz: c.vz * 0.7 - Math.sin(c.yaw) * o, vy: Math.max(0, c.vy * 0.5) + 2, eyeH: MOVE.eye, low: false }); a.y = Math.max(a.y, c.y); a.jam = a.swim = a.sink = 0; S.emit('leaveCar', { a, c, why: why || 'jump' }); return; } // 空では、落下傘で離れる
  for (const [x, z] of [[1.55 * s, 0], [1.55 * s, 1.2], [-1.55 * s, 0], [-1.55 * s, 1.2], [1.7 * s, -1.4], [0, 2.8], [0, -2.9]]) { const p = at(c, [x, 0, z]), y = P.ground(p.x, p.z, c.y + 0.5); if (Math.abs(y - c.y) > 1.6 || y < ROAM.deep + 0.3 || P.blocked(p.x, p.z, y) || S.actors.some(o => o !== a && o.alive && !o.away && !o.ride && dist(o, p) < 0.7)) continue; Object.assign(a, { x: p.x, y, z: p.z }); break; }
  Object.assign(a, { vx: c.vx * 0.3, vz: c.vz * 0.3, vy: why === 'wreck' ? 5 : 0, air: why === 'wreck', eyeH: MOVE.eye, slide: 0 }); if (why !== 'wreck') { a.vx = a.vz = 0; } if (a.safe) Object.assign(a.safe, { x: a.x, y: a.y, z: a.z }); a.jam = a.swim = a.sink = 0; a.brain?.reset?.(); S.emit('leaveCar', { a, c, why });
}
function wreck(S, c) { const on = c.riders.filter(Boolean); S.emit('wreck', { c, mine: on.includes(S.me), at: { x: c.x, y: c.y, z: c.z } });
  if (c.lost && !on.length) S.splash(S.me, { x: c.x, y: c.y + 0.9, z: c.z }, PLANE.bomb, 'plane');
  for (const a of on) { getOut(S, a, 'wreck'); a.hp = Math.max(1, a.hp - CAR.blast); a.hurtT = 0; a.protect = Math.max(a.protect, 1.2); } park(c); c.gone = CAR.again; }
export function hurtCar(S, c, v) { if (c.gone > 0) return; c.hp -= v; if (c.hp <= 0) wreck(S, c); }

// 体の3か所の丸で、壁や木に当たるかを調べる
const RING = [-1.25, 0, 1.25];
const hits = (S, c, x, z, yaw, r = CAR.r) => { const s = Math.sin(yaw), k = Math.cos(yaw), rise = Math.sin(c.pitch); for (const o of RING) { const px = x + s * o, pz = z + k * o; if (S.phys.blocked(px, pz, c.y - rise * o + 0.12, 1.3, r)) return true; for (const q of S.cars) if (q !== c && shown(S, q) && Math.abs(q.y - c.y) < 1.5) for (const e of RING) if (Math.hypot(q.x + Math.sin(q.yaw) * e - px, q.z + Math.cos(q.yaw) * e - pz) < r + 0.9) return true; } return false; };
const turn = (S, c, d, r) => { if (hits(S, c, c.x, c.z, c.yaw + d, r) && !hits(S, c, c.x, c.z, c.yaw, r)) return; for (const a of c.riders) if (a?.seat) a.yaw += d; c.yaw += d; };
export function drive(S, c, cmd, dt) {
  const P = S.phys, hand = !!cmd.jump, f = cmd.f || 0, wet = c.y < WATER - 0.25, top = wet ? CAR.wade : CAR.speed; c.steer += (clamp(cmd.r || 0, -1, 1) - c.steer) * Math.min(1, dt * 9);
  if (!c.air) { // 曲がる。止まっていれば曲がらず、速いほどゆるく曲がる
    const g = clamp(Math.abs(c.u) / 5, 0, 1) * Math.sign(c.u) * (1 - 0.42 * clamp(Math.abs(c.u) / CAR.speed, 0, 1)) * (hand ? 1.35 : 1), yaw = c.yaw - c.steer * CAR.turn * g * dt; turn(S, c, yaw - c.yaw);
  }
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); let u = -sn * c.vx - cs * c.vz, w = cs * c.vx - sn * c.vz;
  if (!c.air) {
    if (f > 0.05) u += u < -0.5 ? CAR.brake * f * dt : CAR.accel * f * (1 - clamp(u / top, 0, 1) ** 2) * dt; else if (f < -0.05) u += u > 0.5 ? CAR.brake * f * dt : CAR.accel * 0.8 * f * (1 - clamp(-u / CAR.back, 0, 1)) * dt; else u -= Math.sign(u) * Math.min(Math.abs(u), 3.2 * dt);
    if (hand) u -= Math.sign(u) * Math.min(Math.abs(u), 10 * dt); if (Math.abs(u) > top) u -= Math.sign(u) * Math.min(Math.abs(u) - top, 14 * dt); u -= Math.sin(c.pitch) * 5 * dt * (Math.abs(u) > 0.3 || f ? 1 : 0);
    const k = Math.exp(-(hand ? 1.7 : 8.5) * dt), lost = Math.abs(w) * (1 - k); w *= k; u += Math.sign(u) * lost * 0.5; c.skid = Math.abs(w);
  } else c.skid = 0;
  c.u = u; c.vx = -sn * u + cs * w; c.vz = -cs * u - sn * w;
  // 進む。ふさがれていたら、壁に沿ってすべるか、はね返る
  const nx = c.x + c.vx * dt, nz = c.z + c.vz * dt, r = hits(S, c, c.x, c.z, c.yaw) ? CAR.r * 0.55 : CAR.r, sp = Math.hypot(c.vx, c.vz);
  if (!hits(S, c, nx, nz, c.yaw, r)) { c.x = nx; c.z = nz; } else {
    // 角をかすめただけなら、車体を横へずらして通す
    const side = f || sp > 2 ? [0.1, -0.1, 0.22, -0.22].map(k => k * Math.min(1, dt * 60)).find(k => !hits(S, c, nx + cs * k, nz - sn * k, c.yaw, r)) : undefined; let imp = sp;
    if (side !== undefined) { imp = sp * 0.35; c.x = nx + cs * side; c.z = nz - sn * side; c.vx *= 1 - 2.5 * dt; c.vz *= 1 - 2.5 * dt; turn(S, c, -Math.sign(side) * Math.sign(c.u) * 0.9 * dt, r); } else {
      const okx = Math.abs(c.vx) > 0.2 && !hits(S, c, nx, c.z, c.yaw, r), okz = Math.abs(c.vz) > 0.2 && !hits(S, c, c.x, nz, c.yaw, r), along = (x, z) => turn(S, c, clamp(wrap(Math.atan2(-x, -z) + (c.u < 0 ? Math.PI : 0) - c.yaw), -2.4 * dt, 2.4 * dt), r);
      if (okx && (!okz || Math.abs(c.vx) > Math.abs(c.vz))) { imp = Math.abs(c.vz); c.x = nx; c.vz *= -0.1; c.vx *= 1 - 1.2 * dt; along(c.vx, 0); } else if (okz) { imp = Math.abs(c.vx); c.z = nz; c.vx *= -0.1; c.vz *= 1 - 1.2 * dt; along(0, c.vz); } else { c.vx *= -0.28; c.vz *= -0.28; if (f > 0) c.ahead += dt; else if (f) c.behind += dt; }
    }
    if (imp > CAR.soft && c.bump <= 0) { c.bump = 0.35; S.emit('crash', { c, v: imp }); hurtCar(S, c, (imp - CAR.soft) * CAR.crash); if (c.gone > 0) return; }
  }
  c.bump = Math.max(0, c.bump - dt); lay(S, c, dt);
  if (!c.from || dist(c, c.from) > 1.5) { c.from = { x: c.x, z: c.z }; c.ahead = c.behind = 0; } const stuck = c.ahead > 0.9 && c.behind > 0.9; // 前にも後ろにも進めない
  if (stuck || c.y < ROAM.deep - 0.2 || P.terrain.at(c.x, c.z) < ROAM.deep && c.y < ROAM.deep + 0.55) { const from = { x: c.x, y: c.y, z: c.z }, deep = c.y < WATER - 0.6; Object.assign(c, c.safe, { vx: 0, vz: 0, vy: 0, u: 0, from: null, last: null, air: false }); if (c.riders[0] && deep) S.emit('splash', { a: c.riders[0], from, deep }); hurtCar(S, c, deep ? 50 : 0); return; } // 深い水に落ちたり、はまったりしたら、少し前の場所へ戻す
  if (!c.air && c.y > WATER - 0.2 && (c.safeT -= dt) <= 0 && !hits(S, c, c.x, c.z, c.yaw)) { c.safeT = 0.5; if (!c.last || dist(c, c.last) > 5) { if (c.last) Object.assign(c.safe, c.last); c.last = { x: c.x, y: c.y, z: c.z, yaw: c.yaw }; } }
}
const WHEELS = [[-0.8, -1.3], [0.8, -1.3], [-0.8, 1.3], [0.8, 1.3]], G = [0, 0, 0, 0];
// 4つの車輪の下の高さから、車体の高さと傾きを決める。坂の上で速ければ、そのまま飛び出す
function lay(S, c, dt) {
  const P = S.phys, s = Math.sin(c.yaw), k = Math.cos(c.yaw); WHEELS.forEach(([x, z], i) => { const h = c.y - z * Math.sin(c.pitch) + x * Math.sin(c.roll); G[i] = P.ground(c.x + k * x + s * z, c.z - s * x + k * z, h + 0.1, 0.15); });
  const front = (G[0] + G[1]) / 2, back = (G[2] + G[3]) / 2, g = (front + back) / 2, e = Math.min(1, dt * (c.air ? 3 : 14)), up = -c.vx * s - c.vz * k;
  if (!c.air || c.y - g < 0.5) { c.pitch += (clamp(Math.atan2(front - back, 2.6), -0.7, 0.7) - c.pitch) * e; c.roll += (clamp(Math.atan2((G[1] + G[3] - G[0] - G[2]) / 2, 1.6), -0.5, 0.5) - c.roll) * e; }
  c.vy -= MOVE.gravity * dt; const ny = c.y + c.vy * dt;
  if (ny <= g || !c.air && c.y - g < 0.16) { if (c.air && c.vy < -4) S.emit('carLand', { c, v: -c.vy }); c.air = false; c.y = g > c.y ? Math.min(g, c.y + Math.max(8 * dt, (g - c.y) * Math.min(1, dt * 20))) : g; c.vy = clamp(up * Math.sin(c.pitch), -12, 7); } else { c.air = true; c.y = ny; }
}

// 機体ごとの動き。乗り手の視点は、動かしている間だけ伝える
const move = (S, c, cmd, dt, look) => c.kind === 'plane' ? fly(S, c, cmd, dt, look, hurtCar) : drive(S, c, cmd, dt);
// 乗っている人の1回分。運転手は車を動かし、後ろの人は撃つ
export function rideTick(S, a, dt) {
  const c = a.ride, cmd = a.cmd;
  if (a.seat === 0) {
    if (a.seenYaw !== undefined && Math.abs(wrap(a.yaw - a.seenYaw)) + Math.abs(a.pitch - a.seenPitch) > 1e-4) a.eyeT = 0; else a.eyeT += dt; // 視点を動かしていない間は、車の向きへ戻していく
    if (cmd.fire && !a.hornOn) S.emit('horn', { c, a }); if (cmd.fire) c.noise = Math.max(c.noise, 1.2); a.hornOn = cmd.fire;
    move(S, c, cmd, dt, c.air && a.eyeT < 0.35 ? { yaw: a.yaw, pitch: a.pitch } : null); if (a.ride !== c) return; const tilt = c.kind === 'plane' ? c.pitch * 0.6 - 0.2 : -0.16; if (a.eyeT > 0.7 && Math.abs(c.u) > 1) { a.yaw += wrap(c.yaw - a.yaw) * Math.min(1, dt * 4.5); a.pitch += (tilt - a.pitch) * Math.min(1, dt * 2); } a.pitch = clamp(a.pitch, -0.9, 0.5); a.seenYaw = a.yaw; a.seenPitch = a.pitch;
  }
  pin(a); if (a.seat === 0) a.cmd = STILL; else { cmd.nade = cmd.skill = cmd.jump = false; } S.skills(a, dt); if (a.alive) S.combat(a, dt); a.cmd = cmd;
}

// 車のまわりのこと。乗り降りの合図、仲間の乗りこみ、体当たり、乗り捨てた車の片づけ
export function carStep(S, dt) {
  const m = S.me, use = !!m.cmd.use, hit = use && !S.useOn; S.useOn = use; S.car = nearCar(S, m);
  if (hit && m.alive) { if (m.ride) { const c = m.ride, sky = c.kind === 'plane', free = !c.air && Math.abs(c.u) < CAR.hop, sea = sky && free && S.phys.terrain.at(c.x, c.z) < ROAM.deep + 0.3; if (sky && c.air && above(S, c) > PLANE.jump) { c.lost = true; for (const a of [...c.riders]) if (a) getOut(S, a); } else if (sea) S.emit('afloat', { c }); else if (sky && c.air) S.emit('afloat', { c, low: true }); else if (free) for (const a of [...c.riders]) { if (a) getOut(S, a); } else c.brakeOn = true; } else if (S.car) { const c = S.car; getIn(S, m, c, 0); } }
  const R = m.ride; if (R?.brakeOn) { R.vx *= Math.exp(-6 * dt); R.vz *= Math.exp(-6 * dt); if (Math.hypot(R.vx, R.vz) < CAR.hop) { R.brakeOn = false; for (const a of [...R.riders]) if (a) getOut(S, a); } }
  for (const a of S.mates) { // 仲間は、近ければ続けて乗る。離れていて見えなければ、先に乗っていたことにする
    if (a.ride) { if (!m.ride && a.ride) getOut(S, a); continue; } if (!m.ride || !a.alive || a.chute || a.mech > 0 || a.hop || a.sk) { a.seatT = 0; continue; } const d = dist(a, m), i = m.ride.riders.findIndex((r, j) => j && !r); if (i < 0) continue;
    a.seatT = (a.seatT || 0) + dt; if (d < 13 && Math.abs(a.y - m.y) < 4 && a.seatT > 0.35 + (a.id % 2) * 0.3 || a.seatT > 1.2 && !S.seen(a)) { a.seatT = 0; getIn(S, a, m.ride, i); }
  }
  for (const c of S.cars) {
    if (c.gone > 0) { c.gone -= dt; if (c.gone <= 0 && dist(c, m) < 9) c.gone = 1; continue; } if (!open(S, c)) continue; const on = c.riders[0];
    if (!on) { if (Math.hypot(c.vx, c.vz) > 0.05 || c.air) move(S, c, { jump: c.kind !== 'plane', brake: true }, dt); if (c.gone > 0) continue; if (c.used && (c.idle += dt) > c.spec.idle && dist(c, m) > 60) park(c); } else c.idle = 0;
    const sp = Math.hypot(c.vx, c.vz); if (on && (sp > 5 || c.noise > 0) && (c.ear = (c.ear || 0) - dt) <= 0) { c.ear = 0.8; for (const e of S.actors) if (e.alive && e.team && !e.away && e.brain && dist(e, c) < CAR.loud && c.y - e.y < PLANE.hide) e.brain.hear({ x: c.x, y: c.y, z: c.z }); } c.noise = Math.max(0, c.noise - dt); // エンジンの音で気づかれる
    for (const e of S.actors) { // 人とぶつかる。速ければはね、遅ければ押しのける
      if (!e.alive || e.away || e.ride || e.hop || Math.abs(e.x - c.x) > 3.2 || Math.abs(e.z - c.z) > 3.2 || e.y > c.y + 1.25 || e.y < c.y - 1.4) continue; const big = e.mech > 0 ? 0.5 : 0, [x, z] = local(c, e), ox = (c.kind === 'plane' ? 0.9 : 1.3) + big - Math.abs(x), oz = 2.4 + big - Math.abs(z); if (ox <= 0 || oz <= 0) continue; e.carT = Math.max(0, (e.carT || 0) - dt * 2);
      if (on && e.team !== on.team && sp > CAR.ram && !(S.clock - (e.ramT ?? -9) < 0.7)) { e.ramT = S.clock; S.emit('ram', { c, e, v: sp }); S.damage(e, on, Math.round(sp * CAR.ramDmg), { kind: 'car' }); if (big) { c.vx *= -0.3; c.vz *= -0.3; hurtCar(S, c, 60); } else if (e.alive) { e.vx = c.vx * 0.9; e.vz = c.vz * 0.9; e.vy = 4.5; e.air = true; e.kb = 0.5; } if (c.gone > 0) break; }
      const side = ox < oz, k = Math.sign(side ? x : z) || 1, px = side ? k * ox : e.brain ? (Math.sign(x) || 1) * 2 * dt : 0, pz = side ? e.brain ? (Math.sign(z) || 1) * 2 * dt : 0 : k * oz, p = at(c, [x + px, 0, z + pz]); if (!S.phys.blocked(p.x, p.z, e.y, MOVE.height, 0.3)) { e.x = p.x; e.z = p.z; }
    }
  }
}
