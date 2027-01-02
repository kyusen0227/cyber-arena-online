// 車の見た目。屋根のない四輪の荷台車。人のスーツと同じ作り方と材質で、車体と車輪を1回で描く。正面は -Z。
// 走り方は car.js。ここは置いてある車の位置を写し、土ぼこりと煙を足すだけ
import * as THREE from 'three';
import { Forge } from './suit.js';
import { suitMaterial, suitUniforms } from './suit-mat.js';
import { makeBones } from './pose.js';
import { softDot } from './textures.js';
import { PAINTS, STICKERS } from './paint.js';
import { shown } from './car.js';
import { CAR } from './config.js';

const HALF = Math.PI / 2, V = (...a) => new THREE.Vector3(...a), DARK = 0x24272d, M = (m, c, b) => ({ m, c, b }), team = (b = 0) => M('team', 0xffffff, b), dark = (b = 0) => M('armor', DARK, b), mid = (b = 0) => M('armor', 0x4d535b, b), steel = (b = 0) => M('steel', 0xaab0b6, b), black = (b = 0) => M('rubber', 0x17181c, b), seat = M('cloth', 0x3a3130, 0);
export const WHEEL = { r: 0.4, x: 0.8, z: 1.3 }; const TILT = 0.42;
// 2点を結ぶ棒
const bar = (F, a, b, r, o) => { const p = V(...a), d = V(...b).sub(p), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), g = new THREE.CylinderGeometry(r, r, l, F.n(10, 6)); g.applyMatrix4(new THREE.Matrix4().compose(p.addScaledVector(d, l / 2), q, V(1, 1, 1))); F.put(g, o); };
const MODELS = {};
function build(detail) {
  const F = new Forge(detail), { r: R, x: X, z: Z } = WHEEL, bones = [[-1, 0, 0, 0], [0, 0.42, 1.03, -0.46], [0, -0.84, 0.95, 2], [0, -X, R, -Z], [0, -X, R, Z], [0, 0, 0, 0], [0, X, R, -Z], [0, X, R, Z]].map(([parent, ...at]) => ({ parent, at, pos: at })), box = (...a) => F.box(...a);
  // ---- 台と床 ----
  box(1.3, 0.14, 3.7, 0, 0.34, 0, dark(), 0, 0, 0, 0.03); box(1.72, 0.05, 1.56, 0, 0.385, 0, mid(), 0, 0, 0, 0.01); for (const z of [-Z, Z]) F.cyl(0.06, 0.06, 1.5, 0, R, z, steel(), 0, 0, HALF, 10);
  // ---- 前。ボンネット、顔、泥よけ ----
  box(1.2, 0.36, 1.2, 0, 0.72, -1.36, team(), -0.05, 0, 0, 0.09); box(0.46, 0.06, 0.86, 0, 0.915, -1.3, team(), -0.05, 0, 0, 0.03); for (let i = 0; i < 3; i++) box(0.3, 0.02, 0.05, 0, 0.953 - i * 0.007, -1.14 - i * 0.14, black(), -0.05, 0, 0, 0.006);
  box(1.14, 0.3, 0.12, 0, 0.68, -1.95, dark(), 0, 0, 0, 0.03); for (let i = 0; i < 5; i++) box(0.05, 0.22, 0.03, (i - 2) * 0.13, 0.68, -2.02, steel(), 0, 0, 0, 0.008);
  box(1.76, 0.16, 0.16, 0, 0.44, -2.06, dark(), 0, 0, 0, 0.04); bar(F, [-0.52, 0.5, -2.14], [0.52, 0.5, -2.14], 0.032, steel()); bar(F, [-0.46, 0.94, -2.1], [0.46, 0.94, -2.1], 0.032, steel());
  F.both(() => {
    bar(F, [0.52, 0.44, -2.12], [0.46, 0.94, -2.1], 0.032, steel()); F.cyl(0.15, 0.15, 0.08, 0.44, 0.7, -2, steel(), HALF, 0, 0, 20); // 前照灯の枠
    for (const z of [-Z, Z]) { box(0.38, 0.07, 0.66, 0.79, 0.93, z, team(), 0, 0, 0, 0.03); box(0.38, 0.07, 0.36, 0.79, 0.835, z - 0.45, team(), -0.62, 0, 0, 0.03); box(0.38, 0.07, 0.36, 0.79, 0.835, z + 0.45, team(), 0.62, 0, 0, 0.03); box(0.05, 0.34, 0.7, 0.62, 0.74, z, dark(), 0, 0, 0, 0.01); }
    // 横の板と、足をかける段
    box(0.08, 0.5, 1.5, 0.9, 0.66, 0, team(), 0, 0, 0, 0.03); box(0.14, 0.05, 1.3, 0.95, 0.36, 0, steel(), 0, 0, 0, 0.015); bar(F, [0.88, 0.93, -0.72], [0.88, 0.93, 0.74], 0.035, black()); box(0.03, 0.05, 0.16, 0.95, 0.84, 0.44, steel(), 0, 0, 0, 0.01);
    // 風よけの枠と、後ろの太い枠
    bar(F, [0.8, 0.9, -0.84], [0.72, 1.42, -0.6], 0.034, steel()); bar(F, [0.78, 0.5, 0.66], [0.72, 1.56, 0.66], 0.045, dark()); bar(F, [0.72, 1.52, 0.66], [0.74, 0.94, 1.5], 0.036, dark()); F.ball(0.047, 0.72, 1.56, 0.66, dark(), 10); F.ball(0.036, 0.72, 1.42, -0.6, steel(), 10);
    // 座席
    box(0.48, 0.16, 0.5, 0.42, 0.52, 0.16, seat, -0.06, 0, 0, 0.05); box(0.46, 0.56, 0.13, 0.42, 0.83, 0.46, seat, 0.2, 0, 0, 0.05); box(0.48, 0.1, 0.15, 0.42, 1.1, 0.515, team(), 0.2, 0, 0, 0.04); box(0.06, 0.02, 0.12, 0.78, 0.99, -0.5, steel(), 0, 0, 0, 0.01);
    // 荷台の横
    box(0.07, 0.34, 1.42, 0.6, 0.9, 1.36, team(), 0, 0, 0, 0.02); bar(F, [0.6, 1.08, 0.7], [0.6, 1.08, 2.06], 0.028, steel()); box(0.2, 0.12, 0.06, 0.76, 0.66, 2.06, dark(), 0, 0, 0, 0.015);
  });
  bar(F, [-0.72, 1.42, -0.6], [0.72, 1.42, -0.6], 0.034, steel()); bar(F, [-0.72, 1.56, 0.66], [0.72, 1.56, 0.66], 0.045, dark()); for (const x of [-0.45, -0.15, 0.15, 0.45]) F.cyl(0.075, 0.06, 0.09, x, 1.66, 0.63, dark(), HALF, 0, 0, 14);
  // ---- 計器の台、ハンドルの軸、荷台 ----
  box(1.62, 0.2, 0.26, 0, 0.88, -0.76, dark(), 0.1, 0, 0, 0.05); box(0.34, 0.12, 0.05, 0.42, 0.95, -0.63, black(), -0.3, 0, 0, 0.02); box(0.16, 0.26, 0.6, 0, 0.5, -0.2, dark(), 0, 0, 0, 0.04); bar(F, [0, 0.6, -0.2], [0, 0.82, -0.12], 0.014, steel()); F.ball(0.035, 0, 0.83, -0.115, black(), 10); bar(F, [0.42, 0.9, -0.74], [0.42, 1.03, -0.46], 0.025, black());
  box(1.22, 0.05, 1.44, 0, 0.715, 1.36, mid(), 0, 0, 0, 0.01); for (let i = 0; i < 5; i++) box(0.04, 0.014, 1.36, (i - 2) * 0.22, 0.745, 1.36, dark(), 0, 0, 0, 0.004); box(1.5, 0.42, 0.06, 0, 0.9, 0.66, dark(), 0, 0, 0, 0.02); box(1.28, 0.38, 0.07, 0, 0.88, 2.08, team(), 0, 0, 0, 0.02);
  box(1.72, 0.14, 0.14, 0, 0.44, 2.1, dark(), 0, 0, 0, 0.04); F.cyl(0.045, 0.045, 0.3, -0.5, 0.32, 2.1, steel(), HALF, 0, 0, 12); box(0.3, 0.12, 0.012, 0, 0.55, 2.15, M('armor', 0xe8e4d8, 0), 0, 0, 0, 0.004);
  // ---- ハンドルと、旗のついたアンテナ ----
  F.ring(0.18, 0.018, 0.42, 1.03, -0.46, black(1), TILT); box(0.32, 0.03, 0.02, 0.42, 1.03, -0.46, steel(1), TILT, 0, 0, 0.006); F.cyl(0.04, 0.04, 0.03, 0.42, 1.03, -0.46, dark(1), HALF + TILT, 0, 0, 12);
  F.cyl(0.006, 0.01, 1.3, -0.84, 1.6, 2, steel(2), 0, 0, 0, 6); box(0.012, 0.2, 0.34, -0.84, 2.12, 2.17, team(2), 0, 0, 0, 0.004);
  // ---- 車輪 ----
  for (const [b, x, z, s] of [[3, -X, -Z, -1], [4, -X, Z, -1], [6, X, -Z, 1], [7, X, Z, 1]]) {
    F.cyl(R - 0.02, R - 0.02, 0.27, x, R, z, black(b), 0, 0, HALF, 26); F.cyl(R - 0.06, R - 0.06, 0.3, x, R, z, black(b), 0, 0, HALF, 26); const n = detail ? 18 : 10; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; for (const q of [-1, 1]) { const u = t + (q > 0 ? Math.PI / n : 0); F.at(new THREE.BoxGeometry(0.12, 0.035, 0.07), x + q * 0.068, R + Math.cos(u) * (R - 0.018), z + Math.sin(u) * (R - 0.018), M('rubber', 0x202126, b), u); } } // 溝のこまは数が多いので、角を丸めない
   
    F.cyl(0.25, 0.25, 0.305, x, R, z, dark(b), 0, 0, HALF, 22); F.ring(0.245, 0.018, x + s * 0.152, R, z, steel(b), 0, HALF); F.cyl(0.075, 0.085, 0.06, x + s * 0.17, R, z, team(b), 0, 0, HALF, 14); for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2; box(0.03, 0.2, 0.07, x + s * 0.158, R + Math.cos(t) * 0.14, z + Math.sin(t) * 0.14, steel(b), t, 0, 0, 0.01); }
  }
  // ---- 明かり。前と屋根は白、後ろは赤 ----
  const L = []; const lamp = (g, x, y, z, c, rx = 0) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (rx) g.rotateX(rx); g.translate(x, y, z); L.push(g); };
  for (const s of [-1, 1]) { lamp(new THREE.CircleGeometry(0.125, 18).rotateY(Math.PI), s * 0.44, 0.7, -2.045, [0, 0, 1]); lamp(new THREE.PlaneGeometry(0.17, 0.09), s * 0.76, 0.66, 2.095, [1, 0, 0]); } for (const x of [-0.45, -0.15, 0.15, 0.45]) lamp(new THREE.CircleGeometry(0.062, 12).rotateY(Math.PI), x, 1.66, 0.582, [0, 0, 1]);
  return { geometry: F.build(bones, 0.0625), bones, lamps: join(L), decals: decals() };
}
function join(L) { let n = 0; const P = [], C = [], U = [], I = []; for (const g of L) { P.push(...g.attributes.position.array); if (g.attributes.color) C.push(...g.attributes.color.array); U.push(...g.attributes.uv.array); for (const i of g.index.array) I.push(i + n); n += g.attributes.position.count; g.dispose(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }
// ステッカーを貼る面。横の板、ボンネット、後ろの板。1枚の絵の、上が車の左、下が右と後ろ。ボンネットは左右に分けて同じ絵を使う
const SH = 320, SW = 512;
function decals() {
  const at = (g, x, y, w, h) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (x + u.getX(i) * w) / SW, 1 - (y + (1 - u.getY(i)) * h) / SH); return g; };
  return join([at(new THREE.PlaneGeometry(1.42, 0.44).rotateY(-HALF).translate(-0.948, 0.66, 0), 0, 0, 512, 160), at(new THREE.PlaneGeometry(1.42, 0.44).rotateY(HALF).translate(0.948, 0.66, 0), 0, 160, 512, 160), at(new THREE.PlaneGeometry(1.08, 0.335).translate(0, 0.88, 2.124), 0, 160, 512, 160), ...[-1, 1].map(s => at(new THREE.PlaneGeometry(0.82, 0.24).rotateX(-HALF).rotateY(s * HALF).rotateX(-0.05).translate(s * 0.385, 0.914, -1.34), 0, s < 0 ? 0 : 160, 512, 160))]);
}
function art(key) {
  const c = document.createElement('canvas'); c.width = SW; c.height = SH; const g = c.getContext('2d'), S = STICKERS[key], w = 512, h = 160, put = (y, flip) => { g.save(); g.beginPath(); g.rect(0, y, w, h); g.clip(); if (flip && !S.keep) { g.translate(w, y); g.scale(-1, 1); } else g.translate(0, y); S.draw(g, w, h); g.restore(); };
  put(0, false); put(160, true); return c;
}
export const carModel = detail => MODELS[detail] ||= build(detail);

const q0 = new THREE.Quaternion(), ax = V(0, -Math.sin(TILT), Math.cos(TILT)), dot = () => CarView.dot ||= softDot();
export class CarView {
  // 全部の車で、材質とステッカーの絵を1つずつ使い回す
  constructor(scene, detail, paint) {
    this.scene = scene; this.detail = detail; this.model = carModel(detail); this.rough = carModel(0); this.U = suitUniforms(0xffffff, 0.12); this.mat = suitMaterial(this.U); this.L = { uHead: { value: 0.5 }, uTail: { value: 0.5 } }; const L = this.L;
    this.lampMat = new THREE.MeshBasicMaterial({ vertexColors: true }); this.lampMat.onBeforeCompile = s => { Object.assign(s.uniforms, L); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHead,uTail;').replace('#include <color_fragment>', 'diffuseColor.rgb=vColor.r>.5?vec3(1.,.09,.05)*uTail:vec3(1.,.93,.78)*uHead;'); };
    this.tex = new THREE.CanvasTexture(art('none')); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.artMat = new THREE.MeshStandardMaterial({ map: this.tex, transparent: true, roughness: 0.45, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false });
    this.blobMat = new THREE.MeshBasicMaterial({ map: dot(), color: 0, transparent: true, opacity: 0.62, depthWrite: false }); this.poolMat = new THREE.MeshBasicMaterial({ map: dot(), color: new THREE.Color(1, 0.86, 0.6), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }); this.flat = new THREE.PlaneGeometry(1, 1).rotateX(-HALF);
    this.pool = new THREE.Mesh(this.flat, this.poolMat); this.pool.scale.set(6.5, 1, 13); this.pool.position.set(0, 0.07, -8.2); this.list = []; this.puff = 0; this.paint(paint);
  }
  paint(p) { this.U.uTeam.value.set(PAINTS[p.c].c); if (this.key === p.s) return; this.key = p.s; this.tex.image = art(p.s); this.tex.needsUpdate = true; }
  body() {
    const g = new THREE.Group(), J = makeBones(this.model.bones, g), m = new THREE.SkinnedMesh(this.model.geometry, this.mat), blob = new THREE.Mesh(this.flat, this.blobMat); g.rotation.order = 'YXZ'; g.updateMatrixWorld(true); m.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 2.9); m.castShadow = m.receiveShadow = true; m.bind(new THREE.Skeleton(J), new THREE.Matrix4()); blob.scale.set(3, 1, 5.6); blob.position.y = 0.03;
    g.add(m, blob); J[0].add(new THREE.Mesh(this.model.lamps, this.lampMat), new THREE.Mesh(this.model.decals, this.artMat)); // 明かりと絵は、車体の揺れについていく
    this.scene.add(g); return { g, J, m, blob, spin: 0, lean: 0, wag: 0, wv: 0, dip: 0 };
  }
  free(b) { this.scene.remove(b.g); b.m.skeleton.dispose(); }
  clear() { for (const b of this.list) this.free(b); this.list = []; }
  // 車1台の骨を動かす。dt の間に前へ u(m/s) で走る
  move(b, dt, { u = 0, steer = 0, acc = 0 } = {}) {
    const J = b.J; b.spin = (b.spin - u * dt / WHEEL.r) % (Math.PI * 2); b.lean += (Math.max(-0.05, Math.min(0.05, steer * u * 0.0035)) - b.lean) * Math.min(1, dt * 6); b.dip += (Math.max(-0.035, Math.min(0.035, acc * 0.003)) - b.dip) * Math.min(1, dt * 7); for (const i of [3, 4, 6, 7]) { const f = i === 3 || i === 6; J[i].rotation.set(b.spin, f ? -steer * 0.5 : 0, 0, 'YXZ'); J[i].position.y = WHEEL.r - (i < 5 ? -1 : 1) * b.lean * WHEEL.x + (f ? 1 : -1) * b.dip * WHEEL.z * -1; }
    J[1].quaternion.copy(q0.setFromAxisAngle(ax, -steer * 1.7)); b.wv += ((-b.wag) * 90 - b.wv * 3 + acc * 2.2) * Math.min(0.05, dt); b.wag = Math.max(-0.7, Math.min(0.7, b.wag + b.wv * Math.min(0.05, dt))); J[2].rotation.set(b.wag + Math.min(0.5, Math.abs(u) * 0.014), 0, -steer * u * 0.008);
    J[0].rotation.set(b.dip, 0, b.lean); // 車体は、加速で尻が下がり、曲がると外へ傾く
  }
  update(dt, sim, me, cam, night, fx) {
    const L = sim.cars || []; if (this.sim !== sim) { this.clear(); this.sim = sim; this.was = 0; } if (!L.length) return; while (this.list.length < L.length) this.list.push(this.body());
    this.L.uHead.value = 0.55 + night * 2.2; this.L.uTail.value = 0.45 + night * 1.1; const R = me?.ride; let lit = null; this.puff -= dt; const go = this.puff <= 0; if (go) this.puff = 0.055;
    L.forEach((c, i) => {
      const b = this.list[i], far = Math.hypot(c.x - cam.position.x, c.z - cam.position.z); b.g.visible = shown(sim, c) && far < 170; if (!b.g.visible) return; b.m.castShadow = far < 45; b.m.geometry = (far < 24 ? this.model : this.rough).geometry; const v = Math.hypot(c.vx, c.vz), on = c.riders[0]; b.g.position.set(c.x, c.y, c.z); b.g.rotation.set(c.pitch, c.yaw, c.roll); b.blob.visible = !c.air; const acc = dt > 0 ? (c.u - (b.u ?? c.u)) / dt : 0; b.u = c.u; this.move(b, dt, { u: c.u, steer: c.steer, acc: Math.max(-30, Math.min(30, acc)) });
      if (c === R) { lit = b; if (on.cmd.jump || on.cmd.f * c.u < -0.2 || c.brakeOn) this.L.uTail.value = 3.2; }
      if (!go || far > 60) return; const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), s = Math.random() < 0.5 ? -1 : 1, dust = c.air ? 0 : v > 3 ? Math.min(1, v / 20 + c.skid / 8) : 0;
      if (Math.random() < dust) fx.smoke({ x: c.x + cs * 0.8 * s + sn * 1.5, y: c.y + 0.15, z: c.z - sn * 0.8 * s + cs * 1.5 }, { x: -c.vx * 0.06, y: 0.5 + c.skid * 0.05, z: -c.vz * 0.06 }, 0.5 + c.skid * 0.06, 0.1 + Math.min(0.2, c.skid * 0.03), 0xb9a98c);
      if (on && v < 2 && Math.random() < 0.12) fx.smoke({ x: c.x - cs * 0.5 + sn * 2.3, y: c.y + 0.32, z: c.z + sn * 0.5 + cs * 2.3 }, { x: sn * 0.7, y: 0.35, z: cs * 0.7 }, 0.22, 0.12, 0x9a9a9a);
      const k = c.hp / CAR.hp; if (k < 0.5 && Math.random() < (k < 0.25 ? 0.9 : 0.35)) fx.smoke({ x: c.x - sn * 1.3, y: c.y + 1, z: c.z - cs * 1.3 }, { x: c.vx * 0.2, y: 1.7, z: c.vz * 0.2 }, 0.6, k < 0.25 ? 0.42 : 0.26, k < 0.25 ? 0x2c2926 : 0x8a8784); if (k < 0.2 && Math.random() < 0.4) fx.burst({ x: c.x - sn * 1.3, y: c.y + 0.95, z: c.z - cs * 1.3 }, null, 2, 0xffb040, 3, 0.9, 0.35);
    });
    this.poolMat.opacity = lit ? Math.max(0, night - 0.25) * 0.5 : 0; if (lit && this.poolMat.opacity > 0.02) { if (this.pool.parent !== lit.g) lit.g.add(this.pool); } else this.pool.removeFromParent();
  }
  // 主役の前に止めてある車を隠す。戻すのは次の update
  hide(x, z, r) { this.L.uHead.value = Math.min(1, this.L.uHead.value); this.L.uTail.value = Math.min(0.8, this.L.uTail.value); for (const b of this.list) if (Math.hypot(b.g.position.x - x, b.g.position.z - z) < r) b.g.visible = false; }
  dispose() { this.clear(); this.pool.removeFromParent(); for (const m of [this.mat, this.lampMat, this.artMat, this.blobMat, this.poolMat, this.tex, this.flat]) m.dispose(); }
}
