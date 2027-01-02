// 自分視点での銃と手。構え・反動・リロードの動き
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Bag } from './world.js';
import { canvas, tex, flashTex } from './textures.js';
import { buildGun, mesh, box, facet, SIGHT_Y } from './gun.js';
import { MechView } from './mech.js';
import { nadeModel } from './nade.js';
import { WEAPONS, GRENADE, TEAM } from './config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const tv = new THREE.Vector3();
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// 手袋をした手。指は関節ごとに角度を付ける
function hand(s, curl, spread = 0) {
  const B = new Bag(), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  B.add('glove', new RoundedBoxGeometry(0.084, 0.03, 0.088, 3, 0.013)); B.add('poly', new RoundedBoxGeometry(0.066, 0.012, 0.05, 2, 0.005), 0, 0.017, 0.006);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0205, l = [0.032, 0.036, 0.034, 0.027][i]; let y = 0, z = -0.042, a = curl[0] + i * spread;
    for (let k = 0; k < 3; k++) { const L = l * (k ? 0.72 : 1), r = 0.0105 - k * 0.0009; const dy = -Math.sin(a) * L, dz = -Math.cos(a) * L; B.add('glove', cap(r, L * 0.8), x, y + dy / 2, z + dz / 2, { rx: Math.PI / 2 - a }); if (k < 2) B.add('poly', new RoundedBoxGeometry(0.017 - k * 0.002, 0.007, L * (k ? 0.72 : 0.6), 1, 0.003), x, y + dy / 2 + Math.cos(a) * 0.01, z + dz / 2 - Math.sin(a) * 0.01, { rx: -a }); if (k < 2) B.add('sleeve', new THREE.TorusGeometry(r * 0.98, 0.0022, 5, 12), x, y + dy, z + dz, { rx: -a }); y += dy; z += dz; a += curl[k + 1] ?? curl[1]; }
  }
  B.add('glove', cap(0.0125, 0.035), s * 0.045, -0.012, -0.004, { rz: s * 0.5, rx: 0.7 }); B.add('glove', cap(0.011, 0.028), s * 0.056, -0.034, -0.03, { rx: 1.15, rz: s * 0.15 }); B.add('poly', new RoundedBoxGeometry(0.01, 0.026, 0.018, 1, 0.004), s * 0.0605, -0.03, -0.026, { rx: 1.15, rz: s * 0.15 }); B.add('poly', new RoundedBoxGeometry(0.05, 0.007, 0.018, 1, 0.003), 0, 0.0165, -0.032);
  return B;
}
function arm(B) { // 手首から肘
  B.add('glove', new THREE.CylinderGeometry(0.036, 0.033, 0.05, 18), 0, -0.002, 0.065, { rx: Math.PI / 2 }); B.add('poly', new THREE.CylinderGeometry(0.0385, 0.0385, 0.014, 18), 0, -0.002, 0.085, { rx: Math.PI / 2 });
  B.add('sleeve', new THREE.CylinderGeometry(0.052, 0.034, 0.42, 20), 0, -0.006, 0.3, { rx: Math.PI / 2 }); for (const z of [0.29, 0.33, 0.37]) B.add('sleeve', new THREE.TorusGeometry(0.036 + (z - 0.1) * 0.045, 0.004, 6, 20), 0, -0.006, z);
  // 前腕の防具。前後2枚の面取りした筒と、上に重ねた板。どの向きから見えても形が分かるようにする
  const X = { rx: Math.PI / 2 }, ring = (m, r, l, z, o) => B.add(m, facet(r, r, l, 8), 0, -0.004, z, { ...X, ...o });
  B.add('shell', facet(0.0455, 0.0435, 0.03, 8), 0, -0.004, 0.146, X); B.add('shell', facet(0.052, 0.0475, 0.07, 8), 0, -0.004, 0.213, X); B.add('poly', facet(0.0455, 0.044, 0.06, 8), 0, -0.004, 0.175, X); ring('poly', 0.0445, 0.01, 0.13); ring('poly', 0.0535, 0.012, 0.252); ring('glow', 0.0468, 0.005, 0.169, { color: 0x38d9ff });
  for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8 * Math.PI * 2, C = Math.cos(t), S = Math.sin(t), at = r => [S * r, -0.004 + C * r]; if (i % 2) { const [x, y] = at(0.0468); B.add('shell', new RoundedBoxGeometry(0.026, 0.006, 0.046, 1, 0.002), x, y, 0.214, { rz: -t, color: 0xaeb6c4 }); const [a, b] = at(0.0503); B.add('poly', box(0.014, 0.0015, 0.004), a, b, 0.202, { rz: -t }); B.add('poly', box(0.014, 0.0015, 0.004), a, b, 0.21, { rz: -t }); } else for (const z of [0.19, 0.236]) { const [x, y] = at(z > 0.2 ? 0.0471 : 0.0455); B.add('steel', new THREE.CylinderGeometry(0.0034, 0.0034, 0.004, 6), x, y, z, { rz: -t }); } }
  return mesh(B);
}

const FLASH = { scatter: 1.5, smg: 0.6, sniper: 1.9, lmg: 1.05 }, HAND = { p: new THREE.Vector3(0.006, -0.05, 0.052), r: new THREE.Euler(0.5, 0.12, -1.35) }, KNOB = new THREE.Vector3(0.088, 0.092, 0.055);
const PALM = new THREE.Vector3(-0.3, 0.13, -0.16), COCK = new THREE.Vector3(-0.42, 0.11, -0.1), THROW = new THREE.Vector3(-0.27, 0.17, -0.3); // 投げる手の、振りかぶった所と離す所
export class ViewModel {
  lightFrom(world) { const L = world.look; this.scene.environment = world.envMap; this.scene.environmentIntensity = L.env * 0.8; this.sun.position.copy(world.sun.position); this.sun.color.set(L.sun); this.sun.intensity = this.sunK = L.sunK; this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.skyK; }
  constructor() {
    this.lift = 0; // 縦に持ったスマホで、下のボタンに隠れないように銃を持ち上げる高さ
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
    this.sun = new THREE.DirectionalLight(); this.hemi = new THREE.HemisphereLight(); this.scene.add(this.sun, this.hemi);
    this.root = new THREE.Group(); this.scene.add(this.root); this.hold = new THREE.Group(); this.root.add(this.hold);
    this.guns = {};
    this.right = arm(hand(-1, [0.95, 0.95, 0.6])); this.right.position.copy(HAND.p); this.right.rotation.copy(HAND.r); this.hold.add(this.right);
    this.left = arm(hand(1, [0.5, 1.15, 0.9])); this.left.scale.setScalar(1.12); this.right.scale.setScalar(1.08); this.leftHome = { p: new THREE.Vector3(-0.012, -0.024, 0), r: new THREE.Euler(0.42, -0.62, 0.42 + Math.PI) }; this.hold.add(this.left); this.nades = TEAM.map(t => { const m = nadeModel(t.color); m.position.set(0, -0.046, -0.048); m.rotation.set(0.5, 0, 0.3); m.visible = false; this.left.add(m); return m; });
    // 残弾を表示する小さな画面
    this.dc = canvas(128, 64, () => {}); this.dt = tex(this.dc, { srgb: true, repeat: false }); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.02), new THREE.MeshBasicMaterial({ map: this.dt, color: new THREE.Color(1.7, 1.7, 1.7) })); scr.position.set(-0.0365, 0.056, 0.01); scr.rotation.set(0, -Math.PI / 2 + 0.55, 0); this.ammoShown = -1;
    const ret = canvas(128, 128, g => { g.strokeStyle = g.fillStyle = '#ff5a3a'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 2); g.fillRect(-3, 40, 6, 16); g.restore(); } g.beginPath(); g.arc(64, 64, 5.5, 0, 7); g.fill(); });
    this.reticle = new THREE.Mesh(new THREE.PlaneGeometry(0.0195, 0.0195), new THREE.MeshBasicMaterial({ map: tex(ret, { srgb: true, repeat: false }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(2, 2, 2) })); this.reticle.position.set(0, SIGHT_Y, -0.084);
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: flashTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(3, 2.4, 1.7) })); 
    this.flash2 = this.flash.clone(); this.flash2.scale.set(0.55, 1, 1); this.flash2.rotation.y = Math.PI / 2; 
    this.light = new THREE.PointLight(0xffb060, 0, 3, 2); this.parts = [scr, this.reticle, this.flash, this.flash2, this.light];
    this.mech = new MechView(this.scene);
    this.shells = []; const sg = new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 8), sm = new THREE.MeshStandardMaterial({ color: 0xe0a848, metalness: 1, roughness: 0.25 }); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(sg, sm); m.visible = false; this.scene.add(m); this.shells.push({ m, v: new THREE.Vector3(), t: 0 }); } this.si = 0;
    Object.assign(this, { ads: 0, fl: 0, kz: 0, kv: 0, kr: 0, krv: 0, kx: 0, sx: 0, sy: 0, bob: 0, spr: 0, land: 0, low: 0, boltT: 0, draw: 0, side: 0, skl: 0, palm: 0, scoped: 0, shellT: 0, nd: 0, tossT: 0 }); this.setGun('rifle');
  }
  setGun(type) {
    if (this.type === type) return; if (this.r) this.hold.remove(this.r.group); this.type = type; this.W = WEAPONS[type];
    const r = this.r = this.guns[type] ||= buildGun(type); r.stock.visible = false; this.hold.add(r.group); r.group.add(...this.parts); this.leftHome.p.z = r.left; this.ammoShown = -1;
    this.flash.position.copy(r.muzzle); this.flash.position.z -= 0.03; this.flash2.position.copy(r.muzzle); this.flash2.position.z -= 0.11; this.light.position.copy(r.muzzle);
  }
  fire() { const k = this.W.kick; this.fl = 1; this.kv += 2.3 * k * (1 - this.ads * 0.35); this.krv += 7 * k * (1 - this.ads * 0.72); this.kx = (Math.random() - 0.5) * 0.03 * (1 - this.ads * 0.7); this.boltT = 1; this.flash.rotation.z = Math.random() * 6.3; this.flash.scale.setScalar((0.7 + Math.random() * 0.55) * (FLASH[this.type] || 1)); if (this.W.aimT) this.shellT = 0.5; else this.eject(); }
  eject() {
    const s = this.shells[this.si++ % this.shells.length], q = this.root.quaternion; s.t = 0.7; s.m.visible = true; this.r.group.updateWorldMatrix(true, false); s.m.position.copy(this.r.group.localToWorld(this.r.eject.clone())); s.v.set(1.5 + Math.random(), 1.2 + Math.random() * 0.8, 0.25).applyQuaternion(q); s.m.rotation.set(Math.random() * 6, Math.random() * 6, 0); }
  toss() { this.tossT = 1; }
  spawn(type) { this.tossT = this.nd = 0; this.setGun(type); this.draw = 1; this.ads = 0; }
  update(dt, a, look, cam, aspect) {
    const big = this.big = a.mech > 0; this.mech.g.visible = big; this.root.visible = !big;
    if (big) { this.cam.aspect = aspect; this.cam.fov = 54; this.cam.updateProjectionMatrix(); this.cam.position.copy(cam.position); this.cam.quaternion.copy(cam.quaternion); this.ads = 0; this.draw = 1; this.land = Math.max(0, this.land - dt * 3); this.mech.update(dt, a, look, cam, 54, aspect); this.bob = this.mech.bob; for (const s of this.shells) s.m.visible = false; return; }
    this.setGun(a.weapon); const W = this.W; if (this.shellT > 0 && (this.shellT -= dt) <= 0) this.eject();
    this.cam.aspect = aspect; this.cam.fov = lerp(54, this.type === 'burst' ? 36 : W.aimT ? 30 : 42, this.ads); this.cam.updateProjectionMatrix(); this.cam.position.copy(cam.position); this.cam.quaternion.copy(cam.quaternion); this.root.position.copy(cam.position); this.root.quaternion.copy(cam.quaternion);
    const rl = a.reload > 0 ? 1 - a.reload / this.W.reload : -1, sp = Math.hypot(a.vx, a.vz), ex = (r) => Math.min(1, dt * r);
    this.ads += ((a.cmd.ads && rl < 0 && !a.sk && !(a.nadeH > 0) ? 1 : 0) - this.ads) * ex(W.aimT ? 10 : 15); this.spr += ((a.sprinting && rl < 0 ? 1 : 0) - this.spr) * ex(9); this.low += ((a.slide > 0 ? 1 : 0) - this.low) * ex(10); this.draw = Math.max(0, this.draw - dt * 2.4); this.land = Math.max(0, this.land - dt * 4);
    // ばねで戻る反動
    this.kv += (-this.kz * 420 - this.kv * 30) * dt; this.kz += this.kv * dt; this.krv += (-this.kr * 380 - this.krv * 26) * dt; this.kr += this.krv * dt; this.kx *= Math.exp(-dt * 14);
    this.sx += (clamp(-look.dx * 0.0011, -0.05, 0.05) - this.sx) * ex(10); this.sy += (clamp(look.dy * 0.0011, -0.05, 0.05) - this.sy) * ex(10);
    this.bob += (a.air || a.slide > 0 ? 0 : sp) * dt * 1.35; const mv = Math.min(1, sp / 7) * (a.air ? 0 : 1) * (1 - this.ads * 0.88), t = performance.now() / 1000, A = this.ads, h = 1 - A, S = this.spr, d = smooth(0, 1, this.draw);
    const H = this.hold, side = clamp(a.cmd.r, -1, 1); this.side += (side - this.side) * ex(8);
    H.position.set(lerp(0.15, 0, A) + Math.cos(this.bob) * 0.0085 * mv * (1 + S) + this.sx * 0.35 * h + this.kx * 0.15, lerp(-0.178, -SIGHT_Y, A) - Math.abs(Math.sin(this.bob)) * 0.011 * mv * (1 + S * 0.8) + Math.sin(t * 1.5) * 0.0016 * h + this.sy * 0.25 * h - this.land * 0.035 - d * 0.28 + clamp(a.vy, -6, 6) * -0.0022 * h, lerp(-0.4, -0.2, A) + this.kz * 0.5);
    H.rotation.set(this.kr * 0.12 + this.sy * 1.0 * h - d * 0.9, this.sx * 1.2 * h + this.kx * 0.5 + S * 0.62, -this.side * 0.045 * h + this.sx * 1.1 * h + S * 0.28 + this.low * 0.32);
    H.position.y += this.lift * h; H.position.x -= S * 0.03; H.position.y -= S * 0.035 + this.low * 0.02; H.rotation.x -= S * 0.22;
    // スキル中は銃を下げる。光線のときは左手を前に出す
    this.skl += ((a.sk ? 1 : 0) - this.skl) * ex(13); this.palm += ((a.sk?.k === 'beam' ? 1 : 0) - this.palm) * ex(13); const Z = this.skl;
    H.position.y -= Z * 0.11; H.position.x += Z * 0.05; H.rotation.x -= Z * 0.32; H.rotation.z -= Z * 0.2;
    const was = this.tossT; this.tossT = Math.max(0, this.tossT - dt / 0.42); this.nd += ((a.nadeH > 0 || this.tossT > 0.45 ? 1 : 0) - this.nd) * ex(15); const N = this.nd; H.position.y -= N * 0.075; H.position.x += N * 0.035; H.rotation.x -= N * 0.2; H.rotation.z -= N * 0.16; this.sun.intensity = this.sunK * (1 - N * 0.85); // 投げる間は銃を下げる。持ち上げた腕の装甲が日光でまぶしく光るので、光も弱める
    // リロード: 傾ける → 弾倉を落とす → 新しい弾倉 → ボルトを引く
    const L = this.left, hm = this.leftHome; L.position.copy(hm.p); L.rotation.copy(hm.r); const mag = this.r.mag; mag.visible = true; mag.position.set(0, -0.03, 0); mag.rotation.set(0, 0, 0); let pull = 0;
    if (rl >= 0) {
      const tilt = smooth(0, 0.14, rl) * (1 - smooth(0.86, 1, rl)); H.rotation.z += tilt * 0.5; H.rotation.x += tilt * 0.3; H.rotation.y += tilt * 0.22; H.position.y += tilt * 0.035; H.position.x -= tilt * 0.03;
      const away = smooth(0.1, 0.24, rl) * (1 - smooth(0.7, 0.8, rl) ), at = new THREE.Vector3(-0.012, -0.175, -0.12), low = new THREE.Vector3(-0.1, -0.42, 0.02);
      if (rl < 0.3) { const f = smooth(0.14, 0.3, rl); mag.position.y = -0.03 - f * f * 0.5; mag.rotation.x = f * 0.5; if (rl > 0.28) mag.visible = false; L.position.lerpVectors(hm.p, low, smooth(0.1, 0.3, rl)); }
      else if (rl < 0.58) { const f = smooth(0.32, 0.56, rl); L.position.lerpVectors(low, at, f); mag.position.set(lerp(-0.088, 0, f), -0.03 + lerp(-0.245, 0, f), lerp(0.14, 0, f)); mag.rotation.x = (1 - f) * 0.4; }
      else if (W.aimT) L.position.lerpVectors(at, hm.p, smooth(0.6, 0.74, rl)); // ボルトは右手で引く
      else if (rl < 0.84) { const f = smooth(0.58, 0.68, rl), b = new THREE.Vector3(0.045, 0.085, -0.13); L.position.lerpVectors(at, b, f); pull = smooth(0.68, 0.74, rl) * (1 - smooth(0.76, 0.79, rl)); L.position.z += pull * 0.06; }
      else L.position.lerpVectors(new THREE.Vector3(0.045, 0.085, -0.13), hm.p, smooth(0.84, 0.97, rl));
      L.rotation.x += away * 0.35; L.rotation.z -= away * 0.25; if (rl > 0.54 && rl < 0.62) H.position.y += Math.sin((rl - 0.54) / 0.08 * Math.PI) * 0.014;
    }
    // 1発ごとのボルト操作。右手を柄に掛け、引いて戻す
    const Rt = this.right, u = !W.aimT ? 0 : rl >= 0 ? Math.max(0, (rl - 0.62) * W.reload + 0.12) : a.fireT > 0 && a.shots ? W.interval - a.fireT : 0, grab = smooth(0.2, 0.34, u) * (1 - smooth(0.86, 1.05, u)), back = smooth(0.42, 0.53, u) * (1 - smooth(0.68, 0.8, u)); Rt.position.lerpVectors(HAND.p, KNOB, grab); Rt.rotation.set(HAND.r.x + grab * 0.35, HAND.r.y + grab * 0.3, HAND.r.z + grab * 0.95);
    if (grab > 0) {
      Rt.position.z += back * 0.075; pull = Math.max(pull, back * 1.25);
      if (rl < 0) { H.rotation.x += grab * 0.12 - back * 0.05; H.rotation.y += grab * 0.16; H.rotation.z += grab * 0.42; H.position.x -= grab * 0.05; H.position.y += grab * 0.035; }
      else { H.rotation.x -= grab * 0.16; H.position.y -= grab * 0.03; H.position.z -= grab * 0.05; } // 装填中はもう傾いているので、手が大きく映らないように離す
    }
    if (this.type === 'lmg') mag.rotation.z += Math.sin(this.boltT * Math.PI) * 0.03; this.scoped = W.aimT ? smooth(0.8, 0.94, A) : 0; this.root.visible = this.scoped < 0.5; // のぞき込んだら銃を消し、スコープの画面に替える
    if (this.palm > 0.01) { const P = this.palm; L.position.lerp(PALM, P); L.rotation.x = lerp(L.rotation.x, 1.55, P); L.rotation.y = lerp(L.rotation.y, 0.25, P); L.rotation.z = lerp(L.rotation.z, 0.3, P); }
    for (const [i, m] of this.nades.entries()) m.visible = i === a.team && a.nadeH > 0;
    if (a.nadeH > 0 || was > 0) { // 左手で持ち上げ、前へ振り抜いて戻す
      const p = 1 - this.tossT, up = a.nadeH > 0 ? smooth(0, GRENADE.wind * 0.9, a.nadeH) : 1, f = a.nadeH > 0 ? 0 : smooth(0, 0.3, p), back = a.nadeH > 0 ? 0 : smooth(0.42, 1, p), k = up * (1 - back); tv.lerpVectors(COCK, THROW, f); tv.x += (1 - Math.min(1, aspect)) * (0.26 - f * 0.1); tv.y -= (1 - Math.min(1, aspect)) * (1 - f) * 0.1; tv.y += Math.sin(t * 2.2) * 0.002 - back * 0.2; L.position.lerp(tv, k); L.rotation.x = lerp(L.rotation.x, lerp(1.0, 0.25, f), k); L.rotation.y = lerp(L.rotation.y, lerp(0.25, -0.15, f), k); L.rotation.z = lerp(L.rotation.z, lerp(1.35, 0.7, f), k);
    }
    this.boltT = Math.max(0, this.boltT - dt * 16); this.r.bolt.position.z = Math.max(pull * 0.06, W.aimT ? 0 : Math.sin(this.boltT * Math.PI) * 0.045);
    this.fl = Math.max(0, this.fl - dt * 20); const on = this.fl > 0.05; this.flash.visible = this.flash2.visible = on; this.flash.material.opacity = this.fl * (1 - A * 0.55); this.light.intensity = this.fl * 2.4; this.reticle.material.opacity = smooth(0.55, 0.95, A);
    for (const s of this.shells) if (s.t > 0) { s.t -= dt; s.v.y -= 9 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 22; s.m.rotation.z += dt * 15; if (s.t <= 0) s.m.visible = false; }
    const am = rl >= 0 ? -2 : a.ammo; if (am !== this.ammoShown) { this.ammoShown = am; const g = this.dc.getContext('2d'); g.fillStyle = '#04080c'; g.fillRect(0, 0, 128, 64); g.fillStyle = am < 0 ? '#ffb04a' : am <= this.W.mag * 0.27 ? '#ff5a3a' : '#7fe9ff'; g.font = '800 46px Rajdhani,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(am < 0 ? '···' : String(am).padStart(2, '0'), 64, 34); this.dt.needsUpdate = true; }
  }
  // 左手の先。投げた玉が手から出て見えるようにする
  palmWorld(cam, out) { this.left.updateWorldMatrix(true, false); this.cam.updateMatrixWorld(); const p = this.left.localToWorld(out.set(0, -0.046, -0.048)).project(this.cam); p.z = 0.5; p.unproject(cam).sub(cam.position).normalize(); const d = p.clone(); return out.copy(cam.position).addScaledVector(d, 0.55); }
  muzzleWorld(cam, out) { if (this.big) return this.mech.muzzleWorld(this.cam, cam, out); // 画角の違いを補正して、画面上の銃口と弾道の始点を合わせる
    this.r.group.updateWorldMatrix(true, false); this.cam.updateMatrixWorld(); const p = this.r.group.localToWorld(this.r.muzzle.clone()).project(this.cam); p.z = 0.5; p.unproject(cam).sub(cam.position).normalize(); return out.copy(cam.position).addScaledVector(p, 0.9);
  }
}
