// オープンワールド「ネオンフロンティア」の見た目。朝から夜まで、光と空の色が変わる。
// 地図は field.js、地面は roam-land.js、建物は roam-make.js、飾りは roam-trim.js、材質は roam-mat.js、動く物は roam-live.js。
import * as THREE from 'three';
import { World, Reflection } from './world.js';
import { signAtlas, brush } from './textures.js';
import { layers, noises, leaves, roamSigns } from './roam-tex.js';
import { Pile } from './roam-parts.js';
import { U, solid, leaf, board, air, ground, water, sky, SKYBOX } from './roam-mat.js';
import { lids, charts, landMesh, grassMesh } from './roam-land.js';
import { Trim } from './roam-trim.js';
import { HALF, WATER, field } from './field.js';
import { Live } from './roam-live.js';

const CHUNK = 56, FINE = 62, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// 空の色の移り変わり。[時刻, 真上, 中ほど, 地平線, 太陽の側の地平線, 光, かすみ, 雲]
const DAY = [
  [0, 0x050916, 0x0c1732, 0x1c2c4c, 0x22345a, 0x000000, 0.0036, 0.45], [0.19, 0x0a1230, 0x1c2a58, 0x3c4874, 0x6a5a80, 0x000000, 0.0042, 0.5], [0.245, 0x26407e, 0x7c86b4, 0xc89a98, 0xffb27a, 0xff9a5a, 0.0046, 0.55], [0.3, 0x2c68b8, 0x7fb0dc, 0xb4c8d0, 0xf4d4a4, 0xffd6a0, 0.0038, 0.5],
  [0.4, 0x1e62c4, 0x5fa4e4, 0x9cc4e2, 0xb8d6e8, 0xfff2dc, 0.0028, 0.5], [0.6, 0x1f62be, 0x62a2e0, 0xa0c4e0, 0xc4d6de, 0xfff0d6, 0.0028, 0.5], [0.69, 0x2c5ca6, 0x7c9ccc, 0xc4b4a8, 0xffcf8c, 0xffcf8c, 0.0036, 0.55], [0.75, 0x283a78, 0x8a6a9c, 0xd08470, 0xff9c4c, 0xff8440, 0.0042, 0.6],
  [0.8, 0x121c46, 0x3c3c76, 0x74527a, 0xc4685c, 0x000000, 0.0042, 0.55], [0.86, 0x070c20, 0x10203e, 0x22345a, 0x2e3c66, 0x000000, 0.0038, 0.45], [1, 0x050916, 0x0c1732, 0x1c2c4c, 0x22345a, 0x000000, 0.0036, 0.45],
];
const a3 = new THREE.Color(), b3 = new THREE.Color(), v3 = new THREE.Vector3(), lerp = (c, x, y, t) => c.copy(a3.setHex(x)).lerp(b3.setHex(y), t);

export class RoamWorld extends World {
  constructor(renderer, scene) { const F = field(); super(renderer, scene, { bounds: { x: 1, z: 1 }, solids: [] }); this.ao.b.origin = [9e3, 9e3, 9e3]; this.bounds = F.bounds; this.list = F.solids; this.cells = new Map(); for (const b of F.solids) for (let j = Math.floor(b.z0 / 8); j <= Math.floor(b.z1 / 8); j++) for (let i = Math.floor(b.x0 / 8); i <= Math.floor(b.x1 / 8); i++) { const k = i * 999 + j; this.cells.has(k) ? this.cells.get(k).push(b) : this.cells.set(k, [b]); } }
  build(renderer) {
    const F = this.F = field(), rich = this.rich = brush.px(512) === 512; this.renderer = renderer; this.look = { env: 0.9, exposure: 1.02, bloom: 0.34, threshold: 1, vig: 0.5, sun: 0xfff0d8, sunK: 2.4, sky: 0xbcd8f4, ground: 0x6a6450, skyK: 1.5, menu: [-16, 5.5, 52], grime: 0x6a5a48, air: [0.72, 0.8, 0.86] }; this.mats = {};
    const L = layers(rich), A = { leaf: leaves(), sign: roamSigns(), neon: signAtlas() }; U.tLay.value = L.col; U.tNrm.value = L.nrm; U.tNoi.value = noises(); this.tex = [L.col, L.nrm, U.tNoi.value, A.leaf, A.sign, A.neon]; this.atlas = A;
    const P = new Pile(F.terrain, HALF, CHUNK, this.cover = lids(F.solids)), M = this.made = new Trim(F, P, !rich).run(), C = this.chart = charts(F, M.lights); for (const k in C.P) { U[k].value = C.P[k]; this.tex.push(C.P[k]); }
    this.parts = []; this.fine = []; const kit = this.kit(!rich); this.now = kit; P.build((kind, g, p) => { const m = new THREE.Mesh(g, kit[kind] || kit.solid); m.userData.kind = kind; m.name = kind; m.position.set(p.x, 0, p.z); m.matrixAutoUpdate = false; m.updateMatrix(); const cast = kind === 'solid' || kind === 'leaf'; m.castShadow = cast; m.receiveShadow = cast || kind === 'fine'; m.renderOrder = { solid: 0, fine: 0, leaf: 1, far: 3, sign: 1, neon: 1, air: 8 }[kind]; if (kind === 'fine') this.fine.push(m); this.parts.push(m); this.group.add(m); return m; });
    this.land = landMesh(F.terrain, kit.ground); this.land.userData.kind = 'ground'; this.grass = grassMesh(rich ? 7600 : 2400, rich ? 46 : 30); this.sea = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2), kit.water); this.sea.position.y = WATER; this.sea.renderOrder = 4; this.sea.userData.kind = 'water'; this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 14), kit.sky); this.sky.renderOrder = 6; this.sky.frustumCulled = false; this.sky.userData.kind = 'sky'; this.group.add(this.land, this.grass, this.sea, this.sky); this.parts.push(this.land, this.sea, this.sky);
    this.fog = new THREE.FogExp2(0xbcd8e8, 0.005); this.refl = new Reflection(WATER); this.refl.on = false; const s = this.sun = new THREE.DirectionalLight(0xffffff, 3); Object.assign(s.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 5, far: 220 }); s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0005; s.shadow.normalBias = 0.05; s.shadow.intensity = 0.94; this.hemi = new THREE.HemisphereLight(0xffffff, 0x777766, 1); this.group.add(s, s.target, this.hemi);
    this.pm = new THREE.PMREMGenerator(renderer); this.room = new THREE.Scene(); this.dome = new THREE.Mesh(new THREE.SphereGeometry(50, 20, 12), SKYBOX()); this.base = new THREE.Mesh(new THREE.CircleGeometry(48, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial()); this.base.position.y = -3; this.room.add(this.dome, this.base);
    this.live = new Live(this); this.day = -1; this.setDay(0.7); this.reenv();
  }
  // 画質ごとの材質一式。軽い画質と切り替えても、形はそのまま使う
  kit(low) { const A = this.atlas; return (this.kits ||= {})[low] ||= { solid: solid(low), leaf: leaf(low, A.leaf), far: leaf(low, A.leaf), sign: board(low, A.sign), neon: board(low, A.neon), air: air(A.sign), ground: ground(low), water: water(low), sky: sky(low) }; }
  simple(on) { if (!!this.lite === on) return; this.lite = on; this.now = this.kit(on || !this.rich); for (const m of this.parts) m.material = this.now[m.userData.kind === 'fine' ? 'solid' : m.userData.kind]; this.live.low(on || !this.rich); this.day = -1; this.setDay(this.clock); }
  // 時刻 d=0〜1（0.25 日の出、0.5 正午、0.75 日没）に合わせて、空、光、かすみの色を決める
  setDay(d) {
    this.clock = d; if (Math.abs(d - this.day) < 0.0004) return; this.day = d; let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] <= d) i++; const p = DAY[i], q = DAY[i + 1], t = clamp((d - p[0]) / (q[0] - p[0]), 0, 1), V = U, a = (d - 0.25) * 6.2832; lerp(V.uZen.value, p[1], q[1], t); lerp(V.uMid.value, p[2], q[2], t); lerp(V.uHor.value, p[3], q[3], t); lerp(V.uGlo.value, p[4], q[4], t); lerp(V.uSunC.value, p[5], q[5], t); V.uFog.value.set(p[6] + (q[6] - p[6]) * t, 0.012 * (sm(0.16, 0.25, d) * (1 - sm(0.3, 0.38, d)) + 0.25), p[7] + (q[7] - p[7]) * t);
    V.uSunD.value.set(Math.cos(a), Math.sin(a) * 0.9, 0.46).normalize(); V.uMoon.value.set(-Math.cos(a) * 0.8, Math.max(0.16, -Math.sin(a) * 0.72 + 0.1), -0.42).normalize(); const y = V.uSunD.value.y, up = sm(0, 0.16, y), n = V.uNight.value = this.night = 1 - sm(-0.1, 0.16, y), s = this.sun, lite = this.lite || !this.rich; V.uGlow.value = 1 + n * 0.25; V.uCast.value = V.uLow.value = lite ? 1 : 0;
    this.aim = up > 0.001 ? V.uSunD.value : V.uMoon.value; if (up > 0.001) { s.color.copy(V.uSunC.value); s.intensity = 3.5 * up; } else { s.color.setHex(0xa4bcff); s.intensity = 0.85 * sm(-0.02, -0.16, y); } this.hemi.color.copy(V.uMid.value).lerp(V.uHor.value, 0.4); { const c = this.hemi.color, l = Math.max(c.r, c.g, c.b); c.lerp(b3.setRGB(l, l, l), 0.45 * (1 - n)).lerp(b3.setHex(0x3a5080), 0.55 * n); } this.hemi.groundColor.copy(V.uHor.value).multiply(a3.setHex(0x8a8468)).lerp(b3.setHex(0x1c2238), n * 0.6); this.hemi.intensity = (lite ? 2.5 : 1.25) * (1 + n * 1.9); this.fog.color.copy(V.uHor.value).lerp(V.uGlo.value, 0.25); this.fog.density = V.uFog.value.x; const L = this.look; L.exposure = 1.14 + n * 0.12; L.bloom = 0.3 + n * 0.16; L.threshold = 1; L.sunK = 2.5 * up + 0.5; L.skyK = 1.5; L.sky = V.uMid.value.getHex(); L.sun = s.color.getHex(); L.air = V.uHor.value.toArray().map(v => v * 0.9 + 0.04);
  }
  // 反射に使う、まわりの景色の写し。時刻が変わるにつれて撮り直す
  reenv() { this.base.material.color.copy(U.uHor.value).multiply(a3.setHex(0x8f8a68)).multiplyScalar(0.5).lerp(b3.setRGB(0.02, 0.03, 0.05), this.night * 0.6); const old = this.envRT; this.envRT = this.pm.fromScene(this.room, 0.02, 0.1, 100, { size: this.rich ? 128 : 64 }); this.envMap = this.envRT.texture; if (this.scene.environment === old?.texture) this.scene.environment = this.envMap; old?.dispose(); this.shot = this.clock; this.onEnv?.(this.envMap); }
  quality(q) { this.q = q; this.simple(!!q.simple); this.sun.castShadow = q.shadows; }
  update(t, cam) {
    U.uT.value = t % 3600; const e = cam.getWorldPosition(U.uEye.value), f = cam.getWorldDirection(v3), s = this.sun; this.sky.position.copy(e); this.look.env = 0.9; this.scene.environmentIntensity = this.look.env;
    for (const m of this.fine) m.visible = Math.hypot(m.position.x - e.x, m.position.z - e.z) < FINE; const l = Math.hypot(f.x, f.z) || 1, k = 88 / 2048, cx = e.x + f.x / l * 26, cz = e.z + f.z / l * 26, R = this.axes ||= { m: new THREE.Matrix4(), r: new THREE.Vector3(), u: new THREE.Vector3(), c: new THREE.Vector3() }; R.m.lookAt(this.aim, R.c.set(0, 0, 0), s.up); R.r.setFromMatrixColumn(R.m, 0); R.u.setFromMatrixColumn(R.m, 1); R.c.set(cx, this.F.terrain.at(clamp(cx, -HALF, HALF), clamp(cz, -HALF, HALF)), cz); // 影の範囲は視線の先へずらし、画素の単位で動かして、ちらつきを防ぐ
    const p = R.c.dot(R.r), q = R.c.dot(R.u); R.c.addScaledVector(R.r, Math.round(p / k) * k - p).addScaledVector(R.u, Math.round(q / k) * k - q); s.target.position.copy(R.c); s.position.copy(R.c).addScaledVector(this.aim, 120); this.live.update(t, e, f);
    if (Math.abs(this.clock - this.shot) > (this.rich ? 0.006 : 0.016)) this.reenv();
  }
  near(x, z) { return this.cells.get(Math.floor(x / 8) * 999 + Math.floor(z / 8)) || []; }
  kindAt(p) { const b = this.near(p.x, p.z).find(b => !b.air && p.x > b.x0 - 0.04 && p.x < b.x1 + 0.04 && p.y > b.y0 - 0.04 && p.y < b.y1 + 0.04 && p.z > b.z0 - 0.04 && p.z < b.z1 + 0.04); return b && STEELY.has(b.k) ? 'metal' : 'stone'; }
  foot(a) { if (this.built?.under(a)) return 'wood'; const t = this.near(a.x, a.z).find(b => a.x > b.x0 && a.x < b.x1 && a.z > b.z0 && a.z < b.z1 && Math.abs(b.y1 - a.y) < 0.12); return t ? STEELY.has(t.k) || t.k === 'slab' || t.k === 'mstair' ? 'metal' : WOODY.has(t.k) ? 'wood' : 'stone' : a.y < WATER + 0.35 ? 'water' : 'stone'; }
  wet() { return false; } pool(a) { return Math.max(WATER, a.y) + 0.06; } // pool=しぶきを出す高さ
  reflect() {} setRain() {}
  enter() { super.enter(); this.live.enter?.(); }
  drop() { this.leave(); this.group.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.grass.material.dispose(); for (const k of Object.values(this.kits)) for (const m of Object.values(k)) m.dispose(); for (const t of this.tex) t?.dispose(); this.live.drop?.(); this.ao.t.dispose(); this.envRT.dispose(); this.pm.dispose(); this.sun.dispose(); this.refl.target.dispose(); }
}
const STEELY = new Set(['mstair', 'container', 'containerZ', 'hull', 'gang', 'cabin', 'crate', 'barrel', 'tank', 'gen', 'batt', 'car', 'truck', 'leg', 'rail', 'corr', 'wreck', 'form', 'engine', 'scrap', 'silo', 'dynamo', 'trans', 'pipe', 'fork', 'tractor', 'mast', 'bastion', 'fwall', 'fort', 'fpillar', 'cover', 'pylon', 'post', 'cpad', 'wall', 'vending', 'lowwall']), WOODY = new Set(['koran', 'honden', 'ceil', 'wood', 'pier', 'hay', 'redbridge', 'crateS', 'desk', 'kiosk', 'boat', 'log']);
