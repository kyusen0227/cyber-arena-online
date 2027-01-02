// 通信で送る形。入力と状態は小さなバイナリ、出来事は JSON で送る。
import { WEAPONS, CLASSES, GRENADE } from './config.js';
import { newCmd } from './sim.js';

export const PROTO = 8, SEND_HZ = 30, MAX_HUMANS = 6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = v => Number.isFinite(v) ? v : 0;
const BITS = ['jump', 'sprint', 'crouch', 'slide', 'fire', 'ads', 'reload', 'skill', 'nade'];
const PHASES = ['countdown', 'live', 'end'], SK = [null, ['meteor', 'rise'], ['meteor', 'dash'], ['beam', 'charge'], ['beam', 'fire']];

export const cleanName = s => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 12) : '') || 'PLAYER';
export const cleanKit = o => ({ cls: Object.hasOwn(CLASSES, o?.cls) ? o.cls : 'esper', weapon: Object.hasOwn(WEAPONS, o?.weapon) ? o.weapon : 'rifle' });

// 顔の画像。自分たちの画面が作る形（小さな JPEG）だけを通し、ほかの形式や長すぎるものは捨てる
export const FACE_SIZE = 128, cleanFace = s => typeof s === 'string' && s.length <= 16000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(s) ? s : '';

// 送る前に丸めておくと、参加者の予測とホストの計算が同じ値から始まる
export function quantInput(a, s, vt, g) {
  const cmd = newCmd(); for (const k of BITS) cmd[k] = !!a.cmd[k];
  cmd.f = Math.round(clamp(a.cmd.f, -1, 1) * 127) / 127; cmd.r = Math.round(clamp(a.cmd.r, -1, 1) * 127) / 127;
  return { s, g, cmd, yaw: Math.fround(a.yaw), pitch: Math.fround(a.pitch), vt };
}
export function packInputs(list) {
  const v = new DataView(new ArrayBuffer(2 + list.length * 21)); v.setUint8(0, 1); v.setUint8(1, list.length); let o = 2;
  for (const i of list) {
    v.setUint32(o, i.s); let b = 0; BITS.forEach((k, n) => { if (i.cmd[k]) b |= 1 << n; }); v.setUint16(o + 4, b); v.setUint8(o + 6, i.g);
    v.setInt8(o + 7, Math.round(i.cmd.f * 127)); v.setInt8(o + 8, Math.round(i.cmd.r * 127)); v.setFloat32(o + 9, i.yaw); v.setFloat32(o + 13, i.pitch); v.setFloat32(o + 17, i.vt); o += 21;
  }
  return v.buffer;
}
export function readInputs(buf) { // 相手から届く値なので、範囲を必ず確かめる
  if (!(buf instanceof ArrayBuffer) || buf.byteLength < 2) return [];
  const v = new DataView(buf), n = v.getUint8(1); if (v.getUint8(0) !== 1 || n > 16 || buf.byteLength !== 2 + n * 21) return [];
  const out = []; let o = 2;
  for (let k = 0; k < n; k++, o += 21) {
    const cmd = newCmd(), b = v.getUint16(o + 4); BITS.forEach((q, i) => { cmd[q] = !!(b & 1 << i); });
    cmd.f = clamp(v.getInt8(o + 7) / 127, -1, 1); cmd.r = clamp(v.getInt8(o + 8) / 127, -1, 1);
    const yaw = v.getFloat32(o + 9), pitch = v.getFloat32(o + 13), vt = v.getFloat32(o + 17);
    if (!Number.isFinite(yaw) || Math.abs(yaw) > 1e5 || !Number.isFinite(pitch) || !Number.isFinite(vt)) return [];
    out.push({ s: v.getUint32(o), g: v.getUint8(o + 6), cmd, yaw, pitch: clamp(pitch, -1.5, 1.5), vt });
  }
  return out;
}

const skCode = s => s ? SK.findIndex(q => q && q[0] === s.k && q[1] === s.phase) : 0;
const SELF = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'slide', 'slideCd', 'sx', 'sz', 'coyote', 'jumpBuf', 'eyeH', 'reload', 'fireT', 'bloom', 'aim', 'charge', 'respawn', 'cloak', 'protect', 'hp', 'hurtT', 'mech', 'armor', 'boot', 'ejT', 'pnT', 'pnW', 'kb', 'nadeH', 'nadeCd'];
const HEAD = 42, ACT = 36, OWN = SELF.length * 8 + 24;
export function packSnap(sim, me) {
  const n = sim.actors.length, v = new DataView(new ArrayBuffer(HEAD + n * ACT + (me ? OWN : 0)));
  v.setUint8(0, 2); v.setUint8(1, n); v.setFloat32(2, sim.clock); v.setFloat32(6, sim.time); v.setUint8(10, PHASES.indexOf(sim.phase)); v.setFloat32(11, sim.count); v.setUint8(15, Math.min(255, sim.score[0])); v.setUint8(16, Math.min(255, sim.score[1])); v.setUint8(17, me ? me.id : 255);
  const C = sim.core, R = sim.actors[C.rider]; v.setUint8(18, R ? R.id : 255); v.setUint8(19, C.on ? 1 : 0); v.setFloat32(20, C.t); v.setFloat32(24, R?.mech || 0); v.setFloat32(28, R?.armor || 0); v.setFloat32(32, R?.boot || 0); // メックは同時に1機だけ
  const Z = sim.zone; v.setUint8(36, Z ? 1 | (Z.open ? 2 : 0) | (Z.both ? 4 : 0) | Z.own + 1 << 3 : 0); v.setUint8(37, Z ? Z.i : 0); v.setFloat32(38, Z ? Z.t : 0);
  let o = HEAD; const q = (at, x, k) => v.setInt16(at, clamp(Math.round(num(x) * k), -32767, 32767));
  for (const a of sim.actors) {
    q(o, a.x, 200); q(o + 2, a.y, 200); q(o + 4, a.z, 200); q(o + 6, a.vx, 200); q(o + 8, a.vy, 200); q(o + 10, a.vz, 200); v.setFloat32(o + 12, a.yaw); q(o + 16, a.pitch, 10000);
    const f = [a.alive, a.low, a.air, a.sprinting, a.cmd.ads, a.reload > 0, a.protect > 0, a.slide > 0, a.cloak > 0, a.human, a.nadeH > 0].reduce((b, t, i) => t ? b | 1 << i : b, 0);
    v.setUint16(o + 18, f); v.setUint8(o + 20, skCode(a.sk)); v.setUint8(o + 21, clamp(Math.round((a.sk?.t || 0) * 100), 0, 255)); v.setUint8(o + 22, clamp(Math.ceil(a.hp), 0, 255));
    v.setUint8(o + 23, Math.min(255, a.kills)); v.setUint8(o + 24, Math.min(255, a.deaths)); v.setUint8(o + 25, Math.min(255, a.heads)); v.setUint8(o + 26, Math.min(255, a.best)); v.setUint8(o + 27, Math.min(255, a.streak)); v.setUint16(o + 28, Math.min(65535, a.shots)); v.setUint16(o + 30, Math.min(65535, a.hits)); v.setUint16(o + 32, Math.min(65535, a.cap)); o += ACT;
  }
  if (me) {
    for (const k of SELF) { v.setFloat64(o, num(me[k])); o += 8; } // 端数が違うと滑り終わりなどが1コマずれる
    v.setUint32(o, me.ack || 0); v.setUint8(o + 4, me.ammo); v.setUint8(o + 5, me.burstN); v.setUint8(o + 6, (me.low ? 1 : 0) | (me.air ? 2 : 0) | (me.skHeld ? 4 : 0)); v.setUint8(o + 7, me.gen || 0); v.setFloat32(o + 8, me.sk?.t || 0);
    const d = me.sk?.d; v.setFloat32(o + 12, d?.x || 0); v.setFloat32(o + 16, d?.y || 0); v.setFloat32(o + 20, d?.z || 0);
  }
  return v.buffer;
}
const mkSk = (c, t, d) => SK[c] ? { k: SK[c][0], phase: SK[c][1], t, tick: 0, d } : null;
export function readSnap(buf) {
  if (!(buf instanceof ArrayBuffer) || buf.byteLength < HEAD) return null;
  const v = new DataView(buf), n = v.getUint8(1), me = v.getUint8(17); if (v.getUint8(0) !== 2 || buf.byteLength !== HEAD + n * ACT + (me < 255 ? OWN : 0)) return null;
  const S = { t: v.getFloat32(2), time: v.getFloat32(6), phase: PHASES[v.getUint8(10)] || 'live', count: v.getFloat32(11), score: [v.getUint8(15), v.getUint8(16)], me, actors: [], own: null };
  const r = v.getUint8(18); S.core = { on: !!v.getUint8(19), t: v.getFloat32(20), rider: r < n ? r : -1 }; const ride = { mech: v.getFloat32(24), armor: v.getFloat32(28), boot: v.getFloat32(32) }, none = { mech: 0, armor: 0, boot: 0 };
  const z = v.getUint8(36); S.zone = z & 1 ? { open: !!(z & 2), both: !!(z & 4), own: clamp((z >> 3) - 1, -1, 1), i: v.getUint8(37), t: v.getFloat32(38) } : null;
  let o = HEAD;
  for (let i = 0; i < n; i++, o += ACT) {
    const f = v.getUint16(o + 18), b = k => !!(f & 1 << k), g = at => v.getInt16(at) / 200;
    S.actors.push({ x: g(o), y: g(o + 2), z: g(o + 4), vx: g(o + 6), vy: g(o + 8), vz: g(o + 10), yaw: v.getFloat32(o + 12), pitch: v.getInt16(o + 16) / 10000, alive: b(0), low: b(1), air: b(2), sprinting: b(3), ads: b(4), reload: b(5) ? 1 : 0, protect: b(6) ? 1 : 0, slide: b(7) ? 0.3 : 0, cloak: b(8) ? 1 : 0, human: b(9), nadeH: b(10) ? 0.3 : 0,
      sk: mkSk(v.getUint8(o + 20), v.getUint8(o + 21) / 100), hp: v.getUint8(o + 22), kills: v.getUint8(o + 23), deaths: v.getUint8(o + 24), heads: v.getUint8(o + 25), best: v.getUint8(o + 26), streak: v.getUint8(o + 27), shots: v.getUint16(o + 28), hits: v.getUint16(o + 30), cap: v.getUint16(o + 32), ...(i === r ? ride : none) });
  }
  if (me < n) {
    const w = S.own = { st: {} }; for (const k of SELF) { w.st[k] = v.getFloat64(o); o += 8; }
    w.ack = v.getUint32(o); w.st.ammo = v.getUint8(o + 4); w.st.burstN = v.getUint8(o + 5); w.st.low = !!(v.getUint8(o + 6) & 1); w.st.air = !!(v.getUint8(o + 6) & 2); w.st.skHeld = !!(v.getUint8(o + 6) & 4); w.gen = v.getUint8(o + 7);
    w.st.sk = mkSk(v.getUint8(HEAD + me * ACT + 20), v.getFloat32(o + 8), { x: v.getFloat32(o + 12), y: v.getFloat32(o + 16), z: v.getFloat32(o + 20) }); w.st.alive = S.actors[me].alive;
  }
  return S;
}

// 出来事: [時刻, 種類, 人の番号, 中身]
const r2 = v => Math.round(v * 100) / 100, pt = p => [r2(p.x), r2(p.y), r2(p.z)], xyz = p => ({ x: p[0], y: p[1], z: p[2] });
export function packEvent(sim, k, e) {
  const t = r2(sim.clock), a = e.a?.id ?? -1, E = d => [t, k, a, d];
  switch (k) {
    case 'step': case 'skillReady': case 'reloaded': case 'clink': case 'pin': return null; // 参加者の端末で作れるもの
    case 'shot': return E([pt(e.o), e.rays.map(r => [...pt(r.to), r.hit ? r.hit.id : -1, r.n ? [r.n.x, r.n.y, r.n.z].map(r2) : 0, r.dome ? r.dome.id : 0])]);
    case 'hit': return E([e.e.id, Math.round(e.v), e.head ? 1 : 0, pt(e.at), e.dead ? 1 : 0]);
    case 'guard': return E([e.e.id, pt(e.at)]);
    case 'kill': return E([e.e.id, e.head ? 1 : 0, e.kind]);
    case 'spawn': return E([pt(e.a), r2(e.a.yaw), e.a.cls, e.a.weapon, e.a.name, e.a.gen || 0]);
    case 'land': return E(r2(e.v));
    case 'skill': return E(e.k);
    case 'dome': return E([e.dome.id, pt(e.dome), r2(e.dome.t), e.dome.team]);
    case 'domeEnd': return E(e.dome.id);
    case 'boom': return E([pt(e.at), e.r, e.nade ? 1 : 0]);
    case 'nade': { const q = e.q; return E([q.x, q.y, q.z, q.vx, q.vy, q.vz].map(Math.fround)); }
    case 'mechEnd': return E([e.why, e.by?.id ?? -1, pt(e.at), r2(e.yaw)]);
    case 'shell': return E([pt(e.o), pt(e.to), e.n ? pt(e.n) : 0, e.hit ? e.hit.id : -1, e.dome ? e.dome.id : 0, e.air ? 1 : 0]);
    case 'punch': return E(pt(e.at));
    case 'zone': return E(e.i);
    case 'zoneOwn': return E([e.own, e.both ? 1 : 0]);
    case 'count': return E(e.n);
    case 'end': return E(e.winner);
    default: return E(0);
  }
}
export function readEvent(sim, [, k, id, d]) {
  const a = sim.actors[id], A = i => sim.actors[i], dome = i => sim.domes.find(q => q.id === i);
  switch (k) {
    case 'shot': { const o = xyz(d[0]), rays = d[1].map(r => { const to = xyz(r), x = to.x - o.x, y = to.y - o.y, z = to.z - o.z, l = Math.hypot(x, y, z) || 1; return { to, d: { x: x / l, y: y / l, z: z / l }, hit: r[3] < 0 ? null : A(r[3]), n: r[4] ? xyz(r[4]) : null, dome: r[5] ? dome(r[5]) : null }; }); return { a, o, rays, d: rays[0].d }; }
    case 'hit': return { a, e: A(d[0]), v: d[1], head: !!d[2], at: xyz(d[3]), dead: !!d[4] };
    case 'guard': return { a, e: A(d[0]), at: xyz(d[1]) };
    case 'kill': return { a, e: A(d[0]), head: !!d[1], kind: d[2] };
    case 'spawn': return { a, pos: xyz(d[0]), yaw: d[1], cls: d[2], weapon: d[3], name: cleanName(d[4]), gen: d[5] };
    case 'land': return { a, v: d };
    case 'skill': return { a, k: d };
    case 'dome': return { a, dome: { id: d[0], ...xyz(d[1]), t: d[2], team: d[3] } };
    case 'domeEnd': return { dome: dome(d) };
    case 'boom': return { a, at: xyz(d[0]), r: d[1], nade: !!d[2] };
    case 'nade': { const n = d.map(Number); if (n.length !== 6 || !n.every(v => Number.isFinite(v) && Math.abs(v) < 500)) throw 0; return { a, q: { a, team: a.team, x: n[0], y: n[1], z: n[2], vx: n[3], vy: n[4], vz: n[5], t: GRENADE.fuse, still: false } }; }
    case 'mechEnd': return { a, why: d[0], by: A(d[1]) || null, at: xyz(d[2]), yaw: d[3] };
    case 'shell': { const o = xyz(d[0]), to = xyz(d[1]), l = Math.hypot(to.x - o.x, to.y - o.y, to.z - o.z) || 1; return { a, o, to, d: { x: (to.x - o.x) / l, y: (to.y - o.y) / l, z: (to.z - o.z) / l }, n: d[2] ? xyz(d[2]) : null, hit: A(d[3]) || null, dome: d[4] ? dome(d[4]) : null, air: !!d[5] }; }
    case 'punch': return { a, at: xyz(d) };
    case 'zone': return { i: d };
    case 'zoneOwn': return { own: d[0], both: !!d[1] };
    case 'count': return { n: d };
    case 'end': return { winner: d };
    default: return { a };
  }
}
