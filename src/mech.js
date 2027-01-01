// 大型機メック。形と動き、操縦席からの見た目、中央に出るオーバーコア。
// 人のスーツと同じ作り方と材質を使い、1体を1回で描く。正面は -Z。
import * as THREE from 'three';
import { Forge, profile } from './suit.js';
import { suitMaterial, suitUniforms } from './suit-mat.js';
import { makeBones, reach } from './pose.js';
import { FacePlate } from './face.js';
import { softDot } from './textures.js';
import { TEAM, MECH } from './config.js';

const V = (...a) => new THREE.Vector3(...a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, HALF = Math.PI / 2;
const THIGH = 0.62, SHIN = 0.66, HIP = 1.25, LEG = 0.38, ANKLE = 0.17, SHO = 2.05, ARM = 0.9, ELB = 1.5;
const C = { body: 0xc79a3c, pale: 0xd9d4c6, dark: 0x2c3036, mid: 0x565c63, steel: 0xa3a9ae, black: 0x17191d, glass: 0x1b2a33 };
const M = (m, c, b, o) => ({ m, c, b, ...o }), body = b => M('armor', C.body, b), dark = b => M('armor', C.dark, b), mid = b => M('armor', C.mid, b), steel = b => M('steel', C.steel, b), team = b => M('team', 0xffffff, b), glow = b => M('glow', 0xffffff, b), black = b => M('rubber', C.black, b);

// 縞の警告帯。斜めに切った薄い板を並べる
function hazard(F, n, w, h, x, y, z, b, side = false) { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * w; F.box(side ? 0.008 : w * 0.5, h, side ? w * 0.5 : 0.008, x + (side ? 0 : o), y, z + (side ? o : 0), M('armor', C.black, b), side ? 0.5 : 0, 0, side ? 0 : 0.5, 0.002); } }

// 右腕の砲。(x,y,z) はひじ
function cannon(F, x, y, z, a, b) {
  F.box(0.3, 0.34, 0.66, x, y, z - 0.26, body(a), 0, 0, 0, 0.05); F.box(0.315, 0.1, 0.5, x, y + 0.02, z - 0.24, dark(a), 0, 0, 0, 0.02); F.box(0.11, 0.06, 0.4, x, y + 0.19, z - 0.24, dark(a), 0, 0, 0, 0.02); F.box(0.34, 0.38, 0.09, x, y, z - 0.5, mid(a), 0, 0, 0, 0.03);
  F.cyl(0.19, 0.19, 0.2, x + 0.17, y + 0.1, z - 0.02, dark(a), 0, 0, HALF, 20); F.cyl(0.15, 0.15, 0.22, x + 0.18, y + 0.1, z - 0.02, team(a), 0, 0, HALF, 20); F.cyl(0.05, 0.05, 0.25, x + 0.18, y + 0.1, z - 0.02, steel(a), 0, 0, HALF, 10);
  for (const s of [-1, 1]) { F.cyl(0.026, 0.026, 0.5, x + s * 0.1, y - 0.16, z - 0.62, steel(a), HALF, 0, 0, 8); F.box(0.07, 0.07, 0.1, x + s * 0.1, y - 0.16, z - 0.84, dark(b), 0, 0, 0, 0.01); }
  F.cyl(0.125, 0.125, 0.34, x, y, z - 0.68, dark(b), HALF, 0, 0, 20); for (let i = 0; i < 4; i++) F.ring(0.126, 0.012, x, y, z - 0.57 - i * 0.075, steel(b)); F.cyl(0.085, 0.095, 0.42, x, y, z - 0.98, steel(b), HALF, 0, 0, 20);
  F.cyl(0.135, 0.12, 0.2, x, y, z - 1.2, dark(b), HALF, 0, 0, 20); for (const s of [-1, 1]) { F.box(0.29, 0.06, 0.045, x, y, z - 1.2 + s * 0.045, black(b), 0, 0, 0, 0.008); } F.ring(0.1, 0.008, x, y, z - 1.302, glow(b)); F.cyl(0.088, 0.088, 0.02, x, y, z - 1.3, black(b), HALF, 0, 0, 20);
}
// 左腕の拳。指は3本、親指は内側。in=内側の向き
function fist(F, x, y, z, a, b, inn = 1) {
  F.box(0.34, 0.36, 0.5, x, y, z - 0.24, body(a), 0, 0, 0, 0.06); F.box(0.37, 0.39, 0.12, x, y, z - 0.38, team(a), 0, 0, 0, 0.03); F.box(0.16, 0.08, 0.3, x, y + 0.19, z - 0.14, dark(a), 0, 0, 0, 0.02); for (const s of [-1, 1]) { F.cyl(0.032, 0.032, 0.34, x + s * 0.14, y + 0.17, z - 0.44, steel(a), HALF, 0, 0, 10); F.cyl(0.03, 0.03, 0.3, x + s * 0.13, y - 0.16, z - 0.46, steel(a), HALF, 0, 0, 10); }
  F.cyl(0.12, 0.12, 0.16, x, y, z - 0.53, mid(a), HALF, 0, 0, 16); F.box(0.36, 0.32, 0.2, x, y, z - 0.66, dark(b), 0, 0, 0, 0.05); F.box(0.3, 0.09, 0.2, x, y + 0.15, z - 0.67, body(b), 0, 0, 0, 0.03);
  for (const i of [-1, 0, 1]) { const q = x + i * 0.122; F.cyl(0.06, 0.06, 0.11, q, y + 0.09, z - 0.78, steel(b), 0, 0, HALF, 12); F.box(0.108, 0.15, 0.17, q, y + 0.075, z - 0.84, mid(b), 0.1, 0, 0, 0.03); F.box(0.104, 0.19, 0.12, q, y - 0.075, z - 0.855, dark(b), -0.12, 0, 0, 0.03); F.box(0.06, 0.05, 0.02, q, y + 0.08, z - 0.93, steel(b), 0.1, 0, 0, 0.006); }
  F.box(0.12, 0.13, 0.24, x + inn * 0.2, y - 0.07, z - 0.72, mid(b), 0, inn * 0.35, 0, 0.03);
}

const MODELS = {};
export const mechModel = detail => MODELS[detail] ||= build(detail);
function build(detail) {
  const F = new Forge(detail), hull = profile([[1.44, 0, 0.02, 0.34, 0.3, 0.34, 5], [1.54, 0, 0, 0.47, 0.42, 0.44, 6], [1.74, 0, -0.03, 0.54, 0.58, 0.48, 7], [1.96, 0, -0.03, 0.56, 0.63, 0.5, 7], [2.14, 0, 0, 0.53, 0.54, 0.48, 6.5], [2.36, 0, 0.05, 0.45, 0.35, 0.42, 6], [2.46, 0, 0.06, 0.38, 0.27, 0.36, 5], [2.5, 0, 0.06, 0.28, 0.18, 0.26, 4]]);
  const bones = [[-1, 0, HIP, 0], [0, 0, 1.42, 0], [1, 0, 2.5, 0.1], [1, -ARM, SHO, 0], [3, -ARM, ELB, 0.04], [4, -ARM, ELB, -0.5], [1, ARM, SHO, 0], [6, ARM, ELB, 0.04], [7, ARM, ELB, -0.5], [0, -LEG, HIP, 0.02], [9, -LEG, HIP - THIGH, 0.02], [10, -LEG, HIP - THIGH - SHIN, 0.02], [0, LEG, HIP, 0.02], [12, LEG, HIP - THIGH, 0.02], [13, LEG, HIP - THIGH - SHIN, 0.02]].map(([parent, ...at]) => ({ parent, at }));
  for (const b of bones) b.pos = b.parent < 0 ? b.at : b.at.map((v, i) => v - bones[b.parent].at[i]);
  // ---- 腰と脚。ひざは後ろへ曲がる ----
  F.box(0.56, 0.24, 0.44, 0, 1.25, 0.02, dark(0), 0, 0, 0, 0.05); F.box(0.3, 0.3, 0.5, 0, 1.2, 0, mid(0), 0, 0, 0, 0.05); F.box(0.2, 0.2, 0.05, 0, 1.16, -0.26, body(0), 0.2, 0, 0, 0.02); F.cyl(0.33, 0.36, 0.1, 0, 1.41, 0, steel(0), 0, 0, 0, 28); F.ring(0.34, 0.022, 0, 1.42, 0, black(1), HALF);
  F.both(() => {
    const x = LEG, K = HIP - THIGH, A = K - SHIN;
    F.cyl(0.18, 0.18, 0.34, x, HIP, 0.02, dark(12), 0, 0, HALF, 22); F.cyl(0.11, 0.11, 0.37, x, HIP, 0.02, steel(12), 0, 0, HALF, 16); F.box(0.22, 0.5, 0.3, x, HIP - 0.3, 0.02, mid(12), 0, 0, 0, 0.05);
    F.box(0.33, 0.44, 0.15, x + 0.01, HIP - 0.27, -0.13, body(12), 0.04, 0, 0, 0.04); F.box(0.07, 0.36, 0.3, x + 0.14, HIP - 0.29, 0.03, body(12), 0, 0, 0, 0.03); F.box(0.02, 0.11, 0.2, x + 0.178, HIP - 0.25, 0.03, team(12), 0, 0, 0, 0.005);
    F.cyl(0.045, 0.045, 0.34, x, HIP - 0.34, 0.21, dark(12), 0.06, 0, 0, 12); F.cyl(0.024, 0.024, 0.3, x, HIP - 0.5, 0.22, steel(13), 0.06, 0, 0, 10);
    F.cyl(0.14, 0.14, 0.3, x, K, 0.02, dark(13), 0, 0, HALF, 20); F.cyl(0.085, 0.085, 0.34, x, K, 0.02, steel(13), 0, 0, HALF, 14); F.box(0.17, 0.46, 0.2, x, K - 0.3, 0.02, mid(13), 0, 0, 0, 0.04);
    F.box(0.3, 0.42, 0.14, x, K - 0.3, -0.11, body(13), -0.03, 0, 0, 0.04); F.box(0.315, 0.07, 0.16, x, K - 0.2, -0.11, dark(13), 0, 0, 0, 0.015); F.cyl(0.04, 0.04, 0.3, x + 0.07, K - 0.3, 0.16, steel(13), 0, 0, 0, 10); F.cyl(0.04, 0.04, 0.3, x - 0.07, K - 0.3, 0.16, steel(13), 0, 0, 0, 10);
    F.cyl(0.095, 0.095, 0.25, x, A, 0.02, dark(14), 0, 0, HALF, 16); F.box(0.26, 0.11, 0.32, x, A - 0.07, 0, body(14), 0, 0, 0, 0.03); F.box(0.3, 0.06, 0.38, x, A - 0.14, 0, black(14), 0, 0, 0, 0.02);
    for (const s of [-1, 1]) { F.box(0.13, 0.1, 0.27, x + s * 0.09, A - 0.1, -0.28, mid(14), 0.16, -s * 0.16, 0, 0.03); F.box(0.14, 0.05, 0.28, x + s * 0.09, A - 0.145, -0.28, black(14), 0.05, -s * 0.16, 0, 0.015); } F.box(0.15, 0.09, 0.2, x, A - 0.11, 0.24, mid(14), -0.2, 0, 0, 0.03); F.box(0.16, 0.05, 0.2, x, A - 0.145, 0.24, black(14), -0.05, 0, 0, 0.015);
  });
  // ---- 胴。前に操縦席、後ろに機関部 ----
  F.tube(hull, mid(1), 36, 18);
  F.plate(hull, { y: [1.58, 1.92], a: 0, w: [22, 34], off: 0.012, t: 0.035, bev: 0.014, nu: 14 }, body(1)); F.both(() => { F.plate(hull, { y: [1.56, 2.02], a: 62, w: 24, off: 0.012, t: 0.03, bev: 0.014 }, body(1)); F.plate(hull, { y: [2.05, 2.42], a: 64, w: 25, off: 0.012, t: 0.028, bev: 0.012 }, body(1)); F.plate(hull, { y: [1.58, 2.3], a: 118, w: 24, off: 0.01, t: 0.028, bev: 0.014 }, dark(1)); });
  F.plate(hull, { y: [2.0, 2.37], a: 0, w: [33, 29], off: 0.006, t: 0.02, bev: 0.01, crown: 0.02, nu: 14, nv: 10 }, M('visor', C.glass, 1)); for (const [y0, y1] of [[1.965, 1.995], [2.375, 2.41]]) F.plate(hull, { y: [y0, y1], a: 0, w: 36, off: 0.006, t: 0.045, bev: 0.008, nu: 14, nv: 2 }, dark(1));
  F.both(() => { F.plate(hull, { y: [1.97, 2.4], a: [37, 33], w: 3.2, off: 0.006, t: 0.045, bev: 0.008, nu: 2, nv: 10 }, dark(1)); F.cyl(0.055, 0.065, 0.05, 0.36, 1.72, -0.645, dark(1), HALF, 0, 0, 16); F.cyl(0.042, 0.042, 0.055, 0.36, 1.72, -0.652, glow(1), HALF, 0, 0, 16); });
  hazard(F, 9, 0.06, 0.075, 0, 1.86, -0.697, 1); for (let i = 0; i < 3; i++) F.box(0.34, 0.02, 0.06, 0, 1.47 + i * 0.034, -0.33 - i * 0.03, black(1), 0, 0, 0, 0.005);
  F.box(0.34, 0.07, 0.3, 0, 2.5, 0.1, body(1), 0, 0, 0, 0.025); F.cyl(0.05, 0.06, 0.05, 0.1, 2.555, 0.12, dark(2), 0, 0, 0, 14); F.cyl(0.036, 0.036, 0.07, 0.1, 2.6, 0.12, glow(2), 0, 0, 0, 12); F.cyl(0.008, 0.012, 0.42, -0.12, 2.72, 0.2, steel(1), -0.15, 0, 0, 6);
  F.box(0.74, 0.5, 0.3, 0, 2.0, 0.56, dark(1), 0, 0, 0, 0.05); F.box(0.6, 0.12, 0.26, 0, 2.28, 0.54, body(1), 0, 0, 0, 0.03); for (let i = 0; i < 5; i++) F.box(0.46, 0.03, 0.03, 0, 1.86 + i * 0.07, 0.715, mid(1), 0.5, 0, 0, 0.006); F.cyl(0.13, 0.13, 0.66, 0, 1.66, 0.52, team(1), 0, 0, HALF, 20); for (const s of [-1, 1]) F.cyl(0.137, 0.137, 0.05, s * 0.2, 1.66, 0.52, dark(1), 0, 0, HALF, 20);
  F.both(() => { F.cyl(0.055, 0.055, 0.46, 0.27, 2.42, 0.62, steel(1), -0.12, 0, 0, 14); F.cyl(0.066, 0.066, 0.12, 0.27, 2.34, 0.63, dark(1), -0.12, 0, 0, 14); F.cyl(0.043, 0.043, 0.02, 0.27, 2.645, 0.593, black(1), -0.12, 0, 0, 12);
    // 肩。チームの色が一番よく見える場所
    F.cyl(0.17, 0.17, 0.36, 0.68, SHO, 0, dark(1), 0, 0, HALF, 20); F.box(0.4, 0.36, 0.6, ARM + 0.02, SHO + 0.19, 0, team(1), 0, 0, -0.1, 0.07); F.box(0.42, 0.08, 0.64, ARM + 0.03, SHO + 0.4, 0, body(1), 0, 0, -0.1, 0.03); F.box(0.43, 0.06, 0.62, ARM + 0.01, SHO + 0.03, 0, dark(1), 0, 0, -0.1, 0.02); for (const z of [-1, 1]) F.cyl(0.03, 0.03, 0.02, ARM + 0.225, SHO + 0.2, z * 0.2, steel(1), 0, 0, HALF - 0.1, 10);
    F.cyl(0.14, 0.14, 0.26, ARM, SHO - 0.04, 0, dark(6), 0, 0, HALF, 18); F.box(0.2, 0.42, 0.24, ARM, SHO - 0.29, 0.02, mid(6), 0, 0, 0, 0.04); F.cyl(0.03, 0.03, 0.34, ARM, SHO - 0.3, 0.17, steel(6), 0, 0, 0, 10); F.cyl(0.13, 0.13, 0.3, ARM, ELB, 0.04, dark(7), 0, 0, HALF, 18); F.cyl(0.08, 0.08, 0.33, ARM, ELB, 0.04, steel(7), 0, 0, HALF, 14); });
  cannon(F, ARM, ELB, 0.04, 7, 8); fist(F, -ARM, ELB, 0.04, 4, 5);
  // 操縦席の窓に映す顔
  const solve = (y, x) => { let a = -1.2, b = 1.2; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (hull(y, m)[0] < x) a = m; else b = m; } return (a + b) / 2; };
  const face = new THREE.PlaneGeometry(1, 1, 10, 10), p = face.attributes.position, sz = 0.36; for (let i = 0; i < p.count; i++) { const x = -p.getX(i) * sz, y = 2.17 + p.getY(i) * sz, q = hull(y, solve(y, x), 0.032); p.setXYZ(i, q[0], q[1], q[2]); } face.computeVertexNormals(); { const at = bones[1].at; face.translate(-at[0], -at[1], -at[2]); }
  return { geometry: F.build(bones, 0.046), bones, face, muzzle: V(0, 0, -0.8) };
}

const t0 = V(), t1 = V(), t2 = V(), pole = V(0, 0, 1), qu = new THREE.Quaternion(), ql = new THREE.Quaternion();
const drop = t => t < 0.4 ? (1 - t / 0.4) * 15 : 0; // 落ちてくるときの高さ
export class MechBody {
  constructor(scene, a, friendly, detail = 1, face = '') {
    const S = mechModel(detail), g = this.g = new THREE.Group(); Object.assign(this, { scene, a, team: a.team, S, ph: 0, sp: 0, f: 0, r: 0, land: 0, kick: 0, fl: 0, hit: 0, pn: 9, bent: 0, air: 0, pitch: 0, yaw: a.yaw, wreck: null, t: 0 });
    this.U = suitUniforms(TEAM[a.team].color, friendly ? 0.45 : 1.3); this.J = makeBones(S.bones, g); g.updateMatrixWorld(true);
    const m = this.mesh = new THREE.SkinnedMesh(S.geometry, suitMaterial(this.U)); m.boundingSphere = new THREE.Sphere(V(0, 1.4, 0), 3); m.castShadow = m.receiveShadow = true; g.add(m); m.bind(new THREE.Skeleton(this.J), new THREE.Matrix4());
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: MechBody.dot ||= softDot(), color: new THREE.Color(6, 4, 2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); this.flash.position.copy(S.muzzle); this.J[8].add(this.flash);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ map: MechBody.dot, color: 0, transparent: true, opacity: 0.55, depthWrite: false })); this.shadow.rotation.x = -HALF; this.shadow.position.y = 0.025; g.add(this.shadow);
    this.face = new FacePlate(this.J[1], S.face, this.U); this.face.set(face); scene.add(g); this.update(0.016);
  }
  fire() { this.kick = this.fl = 1; } punch() { this.pn = 0; } hurt() { this.hit = 1; }
  muzzleWorld(out) { this.J[8].updateWorldMatrix(true, false); return this.J[8].localToWorld(out.copy(this.S.muzzle)); }
  // 乗り捨てられた機体。ひざをついて、上から消えていく。壊されたときは早く崩れる
  leave(why, at, yaw) { this.wreck = { t: 0, x: at.x, y: at.y, z: at.z, yaw, fast: why === 'break' }; this.U.uBase.value = at.y; }
  update(dt) {
    const a = this.a, W = this.wreck, J = this.J, g = this.g, U = this.U, ex = k => Math.min(1, dt * k); this.t += dt;
    this.kick = Math.max(0, this.kick - dt * 3.4); this.fl = Math.max(0, this.fl - dt * 9); this.hit = Math.max(0, this.hit - dt * 7); this.pn += dt; U.uHit.value = this.hit * 0.6; this.flash.material.opacity = this.fl; this.flash.visible = this.fl > 0.02; this.flash.scale.setScalar(0.8 + this.fl * 1.3);
    const boot = a.boot > 0 && !W ? MECH.boot - a.boot : 9, x = W || a, yaw = W ? W.yaw : a.yaw, up = drop(boot); g.position.set(x.x, x.y + up, x.z);
    if (W) { W.t += dt; U.uGone.value = clamp((W.t - (W.fast ? 0.15 : 0.9)) / (W.fast ? 0.6 : 0.8), 0, 1.2); this.shadow.material.opacity = 0.55 * (1 - clamp(U.uGone.value, 0, 1)); U.uGuard.value = 0; } else U.uGuard.value = a.protect > 0 && boot > 0.4 ? 0.4 : 0;
    const vx = W || boot < 9 ? 0 : a.vx, vz = W || boot < 9 ? 0 : a.vz, sn = Math.sin(yaw), cs = Math.cos(yaw), sp = Math.hypot(vx, vz); this.sp += (sp - this.sp) * ex(10); const mv = clamp(this.sp / 5, 0, 1);
    this.f += ((sp > 0.3 ? (-sn * vx - cs * vz) / sp : 1) - this.f) * ex(8); this.r += ((sp > 0.3 ? (cs * vx - sn * vz) / sp : 0) - this.r) * ex(8);
    const wasAir = this.air; this.air += ((a.air && !W ? 1 : 0) - this.air) * ex(a.air ? 9 : 18); if (wasAir > 0.5 && !a.air && !this.down) { this.land = 1; } this.down = !a.air; if (boot > 0.4 && this.pb <= 0.4) this.land = 1.6; this.pb = boot; this.land = Math.max(0, this.land - dt * 2.6);
    this.ph = (this.ph + dt * mv * (1.35 + this.sp * 0.065)) % 1; const kneel = W ? smooth(0, 0.7, W.t) : boot < 9 ? 1 - smooth(0.55, MECH.boot, boot) : 0; this.bent += (kneel - this.bent) * ex(14);
    // 腰の高さ、揺れ、傾き
    const bob = Math.cos(this.ph * Math.PI * 4) * 0.045 * mv, hipY = HIP - 0.1 - bob - smooth(0, 1, this.land) * 0.26 - this.bent * 0.36 + this.air * 0.06 + Math.sin(this.t * 1.6) * 0.008, sway = Math.sin(this.ph * Math.PI * 2) * 0.05 * mv;
    g.rotation.set(0, yaw, 0); const H = J[0], B = J[1]; H.position.set(sway, hipY, 0.02); this.pitch += ((W ? -0.5 * kneel : a.pitch) - this.pitch) * ex(16); const pb = clamp(this.pitch * 0.35, -0.22, 0.22), pn = this.pn, wind = smooth(0, 0.1, pn) * (1 - smooth(0.1, 0.17, pn)), hit = smooth(0.1, 0.18, pn) * (1 - smooth(0.3, 0.75, pn));
    B.rotation.set(pb - mv * 0.07 * this.f - this.land * 0.1 - this.kick * 0 + this.kick * 0.07, wind * 0.3 - hit * 0.42, -sway * 0.5 - this.r * mv * 0.04, 'YXZ');
    // 足。地面をとらえている間は後ろへ、残りは持ち上げて前へ運ぶ
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, p = (this.ph + i * 0.5) % 1, st = p < 0.5, k = st ? p / 0.5 : (p - 0.5) / 0.5, A = 0.5 * mv * (1 - this.air), along = st ? lerp(A, -A, k) : lerp(-A, A, smooth(0, 1, k)), lift = st ? 0 : Math.sin(k * Math.PI) * 0.24 * mv, tx = s * (LEG + this.bent * 0.05) + this.r * along, ty = ANKLE + lift * (1 - this.air) + this.air * (0.3 + s * 0.05), tz = 0.02 - this.f * along - s * 0.04 - this.air * 0.1;
      t0.set(s * LEG, hipY, 0.02); t1.set(tx, ty, tz); reach(t0, t1, pole, THIGH, SHIN, -1, qu, ql); const U0 = J[i ? 12 : 9], L0 = J[i ? 13 : 10], F0 = J[i ? 14 : 11]; U0.quaternion.copy(qu); L0.quaternion.copy(qu).invert().multiply(ql); F0.quaternion.copy(ql).invert(); F0.rotateX(st ? 0 : -Math.sin(k * Math.PI) * 0.45 * mv * this.f - this.air * 0.35);
    }
    // 腕。砲は狙う向きに合わせ、左の拳は突き出す
    const aim = W ? -0.5 * kneel - 0.3 * kneel : this.pitch, rest = Math.sin(this.ph * Math.PI * 4) * 0.02 * mv; J[6].rotation.set(0.12 - this.kick * 0.3, 0, 0.03); J[7].rotation.set(aim - pb - 0.12 + this.kick * 0.36 + rest, 0.04, 0); J[8].position.z = this.S.bones[8].pos[2] + this.kick * this.kick * 0.2;
    J[3].rotation.set(0.05 - wind * 0.7 + hit * 1.35 + rest, 0, -0.06); J[4].rotation.set((aim - pb) * 0.5 - 0.05 + wind * 0.5 - hit * 1.25, -0.06 - hit * 0.25, 0); J[2].rotation.y = this.t * 3;
    this.shadow.position.y = 0.025 - up; this.shadow.visible = up < 14; return W ? W.t < 1.9 : true;
  }
  dispose() { this.scene.remove(this.g); this.face.dispose(); this.flash.material.dispose(); this.shadow.geometry.dispose(); this.shadow.material.dispose(); this.mesh.skeleton.dispose(); this.mesh.material.dispose(); }
}

// 操縦席からの見た目。右に砲、左に拳、画面のふちに窓枠
export class MechView {
  constructor(scene, color = TEAM[0].color) {
    const F = new Forge(1); cannon(F, 0, 0, 0, 1, 2); fist(F, 0, 0, 0, 3, 4);
    // 窓枠と計器盤。位置は画面の形に合わせて毎回決める
    F.both(() => { F.box(0.03, 1.2, 0.04, 0, 0, 0, M('armor', C.mid, 5), 0, 0, 0, 0.008); F.box(0.008, 1.2, 0.02, -0.017, 0, 0.008, M('rubber', C.black, 5), 0, 0, 0, 0.002); });
    F.box(3, 0.09, 0.12, 0, 0, 0, M('armor', C.dark, 7), 0.5, 0, 0, 0.015); F.box(3, 0.014, 0.05, 0, 0.046, -0.03, M('rubber', C.black, 7), 0.5, 0, 0, 0.004); for (const s of [-1, 1]) { F.box(0.1, 0.006, 0.006, s * 0.13, 0.05, 0.004, glow(7), 0.5, 0, 0, 0.002); for (let i = 0; i < 4; i++) F.cyl(0.006, 0.006, 0.02, s * (0.3 + i * 0.026), 0.046, 0.01, i % 2 ? steel(7) : M('armor', C.body, 7), 0.5, 0, 0, 10); }
    const bones = [[-1, 0, 0, 0], [0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], [3, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]].map(([parent, ...at]) => ({ parent, at, pos: at })); bones[5].mir = 6;
    const g = this.g = new THREE.Group(); this.U = suitUniforms(color, 0.12); this.J = makeBones(bones, g); g.updateMatrixWorld(true); const m = this.mesh = new THREE.SkinnedMesh(F.build(bones, 0.04), suitMaterial(this.U)); m.frustumCulled = false; g.add(m); m.bind(new THREE.Skeleton(this.J), new THREE.Matrix4());
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: MechBody.dot ||= softDot(), color: new THREE.Color(5, 3.2, 1.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); this.flash.position.set(0, 0, -1.4); this.J[2].add(this.flash);
    g.visible = false; scene.add(g); Object.assign(this, { kick: 0, fl: 0, pn: 9, bob: 0, sx: 0, sy: 0, land: 0 });
  }
  reset(team) { this.U.uTeam.value.set(TEAM[team].color); Object.assign(this, { kick: 0, fl: 0, pn: 9, land: 0 }); }
  fire() { this.kick = this.fl = 1; } punch() { this.pn = 0; }
  update(dt, a, look, cam, fov, aspect) {
    const g = this.g, J = this.J, ex = k => Math.min(1, dt * k), sp = Math.hypot(a.vx, a.vz), mv = a.air ? 0 : clamp(sp / 6, 0, 1); g.position.copy(cam.position); g.quaternion.copy(cam.quaternion);
    this.kick = Math.max(0, this.kick - dt * 2.6); this.fl = Math.max(0, this.fl - dt * 10); this.pn += dt; this.land = Math.max(0, this.land - dt * 3); this.bob += sp * dt * 0.72; this.sx += (clamp(-look.dx * 0.0014, -0.06, 0.06) - this.sx) * ex(7); this.sy += (clamp(look.dy * 0.0014, -0.06, 0.06) - this.sy) * ex(7);
    const h = Math.tan(fov * Math.PI / 360), w = h * aspect, nar = clamp(aspect / 1.6, 0.42, 1), up = a.boot > 0 ? smooth(0.5, 0, a.boot) : 1, step = Math.abs(Math.sin(this.bob)) * 0.016 * mv, side = Math.cos(this.bob) * 0.012 * mv, k = this.kick * this.kick, pn = this.pn, wind = smooth(0, 0.1, pn) * (1 - smooth(0.1, 0.16, pn)), hit = smooth(0.1, 0.17, pn) * (1 - smooth(0.28, 0.75, pn)), drop = (1 - up) * 0.5 + step + this.land * 0.05;
    J[1].position.set(0.56 * nar + side + this.sx * 0.6, -0.47 - drop + this.sy * 0.5, -0.5 + k * 0.1); J[1].rotation.set(k * 0.1 + this.sy * 0.6 + (1 - up) * -0.5, 0.05 + this.sx * 0.8, 0); J[2].position.z = k * 0.22;
    J[3].position.set(lerp(-0.56, -0.34, hit) * nar + side + this.sx * 0.6 - wind * 0.04, -0.5 - drop + this.sy * 0.5 + hit * 0.04 + wind * 0.02, -0.42 + wind * 0.28 - hit * 0.3); J[3].rotation.set(0.1 + this.sy * 0.6 - (1 - up) * 0.5 + wind * 0.12 + hit * 0.34, -0.1 + this.sx * 0.8 - hit * 0.24, hit * 0.2);
    const d = 0.62; J[6].position.set(w * d + 0.02, 0, -d); J[5].position.set(-w * d - 0.02, 0, -d); J[6].rotation.set(0, 0, 0.16); J[5].rotation.set(0, 0, -0.16); J[7].position.set(0, -h * d - 0.03 - step * 0.2, -d);
    this.flash.material.opacity = this.fl; this.flash.visible = this.fl > 0.02; this.flash.scale.setScalar(0.35 + this.fl * 0.4); this.U.uHit.value = 0; this.U.uGone.value = 0;
  }
  muzzleWorld(vcam, cam, out) { this.J[2].updateWorldMatrix(true, false); vcam.updateMatrixWorld(); const p = this.J[2].localToWorld(V(0, 0, -1.34)).project(vcam); p.z = 0.5; p.unproject(cam).sub(cam.position).normalize(); return out.copy(cam.position).addScaledVector(p, 1.6); }
}

// 中央のオーバーコア。床の輪に入ると乗れる。遠くからは光の柱で見える
export class CoreView {
  constructor(scene) {
    const g = this.g = new THREE.Group(), glow = (k, op = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb454).multiplyScalar(k), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }); this.k = 0;
    const c = new THREE.CylinderGeometry(0.5, 0.9, 40, 24, 8, true); c.translate(0, 20, 0); const n = c.attributes.position, col = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) col.fill((1 - n.getY(i) / 40) ** 2, i * 3, i * 3 + 3); const fade = new Float32Array(n.count * 4); for (let i = 0; i < n.count; i++) fade.set([1, 1, 1, col[i * 3]], i * 4); c.setAttribute('color', new THREE.BufferAttribute(fade, 4)); this.col = new THREE.Mesh(c, glow(0.9)); this.col.material.vertexColors = true;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 64), glow(2.2)); this.fill = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 64, 1), glow(0.35)); for (const m of [this.ring, this.fill]) m.rotation.x = -HALF;
    const o = new THREE.OctahedronGeometry(0.2); o.scale(0.7, 1.5, 0.7); this.bits = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(o, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc069).multiplyScalar(2.4), fog: false, transparent: true })); g.add(m); return m; });
    this.col.userData.k = 0.9; this.ring.userData.k = 2.2; this.fill.userData.k = 0.35; g.add(this.col, this.ring, this.fill); g.visible = false; scene.add(g);
  }
  // k=0 なし / 予告では細く、出ると太く光る
  update(dt, t, core, at, live, bright, cam) {
    if (this.bright !== bright) { this.bright = bright; for (const m of [this.col, this.ring, this.fill]) { m.material.blending = bright ? THREE.NormalBlending : THREE.AdditiveBlending; m.material.color.set(bright ? 0xff8408 : 0xffb454).multiplyScalar(bright ? 1.1 : m.userData.k); } } // 明るい空では足し算の光が白く飛ぶ
    const warn = live && !core.on && core.rider < 0 && core.t <= MECH.warn ? 0.25 + 0.3 * (1 - core.t / MECH.warn) : 0; this.k += ((live && core.on ? 1 : warn) - this.k) * Math.min(1, dt * 5); const k = this.k, g = this.g; g.visible = k > 0.01; if (!g.visible) return;
    g.position.set(at.x, at.y + 0.03, at.z); const on = core.on ? 1 : 0, beat = 0.85 + Math.sin(t * 5) * 0.15; this.col.scale.set(0.35 + 0.65 * k, 1, 0.35 + 0.65 * k); this.col.material.opacity = (bright ? 0.8 : 0.5) * k * beat * (0.12 + 0.88 * smooth(4, 16, Math.hypot(cam.position.x - at.x, cam.position.z - at.z))); this.ring.scale.setScalar(at.r); this.fill.scale.setScalar(at.r * (on ? 1 : 0.6 + 0.4 * ((t * 0.7) % 1))); this.ring.material.opacity = k * beat; this.fill.material.opacity = k * (bright ? 0.4 : 0.7);
    this.bits.forEach((m, i) => { const q = t * 1.5 + i * HALF, r = at.r - 0.28; m.visible = core.on; m.position.set(Math.cos(q) * r, 1.15 + Math.sin(t * 2.4 + i) * 0.18, Math.sin(q) * r); m.rotation.y = t * 2 + i; m.scale.setScalar(smooth(0.4, 1, k)); });
  }
}
