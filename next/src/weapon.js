// ライフルの形と、自分視点での構え・反動・リロードの動き
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Bag } from './world.js';
import { canvas, tex, flashTex, panel } from './textures.js';
import { RIFLE, MOVE } from './config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// 横から見た輪郭(前方, 高さ)を左右に押し出す
function side(pts, w, bevel = 0.003, hole) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); if (hole) s.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(Math.PI / 2); return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, l, s = 18) => { const g = new THREE.CylinderGeometry(a, b, l, s); g.rotateX(-Math.PI / 2); return g; };

let MATS;
function mats() {
  if (MATS) return MATS;
  const p = panel(), std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.2, 2.2, 2.2) }); glow.userData.glow = true;
  return MATS = { shell: std({ color: 0xd9dde4, roughness: 0.42, metalness: 0.25, roughnessMap: p.roughnessMap }), poly: std({ color: 0x23262e, roughness: 0.62, metalness: 0.15, roughnessMap: p.roughnessMap }),
    steel: std({ color: 0x8c93a0, roughness: 0.3, metalness: 0.95 }), glove: std({ color: 0x59606f, roughness: 0.8 }), sleeve: std({ color: 0x2b3142, roughness: 0.92 }), glow };
}
const mesh = bag => { const g = new THREE.Group(); bag.build(mats(), g); return g; };

const SIGHT_Y = 0.136;
export function buildRifle(accent = 0x38d9ff) {
  const B = new Bag(), G = new THREE.Group(), OR = 0xff8a3a;
  // 下部フレーム、上部フレーム、白い外装
  B.add('poly', side([[-0.07, -0.005], [-0.075, 0.035], [0.215, 0.035], [0.215, -0.02], [0.15, -0.04], [0.06, -0.04], [0.04, -0.015]], 0.046));
  B.add('steel', side([[-0.1, 0.035], [-0.1, 0.07], [-0.085, 0.086], [0.25, 0.086], [0.25, 0.035]], 0.04));
  B.add('shell', side([[-0.095, 0.03], [-0.095, 0.058], [-0.06, 0.082], [0.1, 0.082], [0.125, 0.064], [0.23, 0.064], [0.23, 0.02], [0.17, 0.02], [0.15, 0.0], [0.03, 0.0], [0.0, 0.022]], 0.054, 0.004));
  B.add('poly', box(0.058, 0.02, 0.075), 0, 0.069, -0.165); // 排莢口
  // ハンドガード
  B.add('shell', side([[0.235, 0.012], [0.235, 0.07], [0.25, 0.082], [0.49, 0.082], [0.51, 0.068], [0.51, 0.034], [0.47, 0.012]], 0.056, 0.006));
  B.add('poly', side([[0.24, 0.0], [0.24, 0.02], [0.47, 0.02], [0.45, 0.0]], 0.046, 0.004));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { B.add('poly', box(0.004, 0.014, 0.03), s * 0.0275, 0.056, -0.275 - i * 0.043, { rx: 0.35 }); }
  for (const s of [-1, 1]) { B.add('glow', box(0.003, 0.005, 0.22), s * 0.0285, 0.031, -0.37, { color: accent }); B.add('poly', box(0.004, 0.018, 0.045), s * 0.0285, 0.035, -0.07); B.add('steel', new THREE.CylinderGeometry(0.006, 0.006, 0.062, 12), 0, 0.012, s > 0 ? -0.02 : -0.19, { rz: Math.PI / 2 }); B.add('glow', box(0.003, 0.012, 0.012), s * 0.0285, 0.05, -0.02, { color: OR }); }
  // 銃身とマズルブレーキ
  B.add('steel', cyl(0.011, 0.011, 0.14), 0, 0.05, -0.57); B.add('steel', cyl(0.016, 0.016, 0.02), 0, 0.05, -0.52);
  B.add('poly', cyl(0.019, 0.021, 0.085, 8), 0, 0.05, -0.665); for (let i = 0; i < 3; i++) B.add('steel', box(0.044, 0.007, 0.009), 0, 0.05, -0.64 - i * 0.021); B.add('poly', cyl(0.0095, 0.0095, 0.004), 0, 0.05, -0.7095, { color: 0x000000 });
  // 上部レール
  B.add('poly', box(0.022, 0.008, 0.56), 0, 0.09, -0.2); for (let i = 0; i < 28; i++) B.add('poly', box(0.026, 0.006, 0.011), 0, 0.0965, 0.07 - i * 0.02);
  // 銃床は別部品。自分視点では肩の後ろに隠れるので表示しない
  const Q = new Bag();
  Q.add('steel', cyl(0.014, 0.014, 0.12), 0, 0.05, 0.14);
  Q.add('shell', side([[-0.14, 0.075], [-0.31, 0.078], [-0.325, 0.07], [-0.33, -0.05], [-0.315, -0.058], [-0.285, -0.052], [-0.2, 0.0], [-0.14, 0.015]], 0.042, 0.005, [[-0.19, 0.022], [-0.29, -0.022], [-0.29, 0.03], [-0.2, 0.034]])); Q.add('poly', side([[-0.326, 0.077], [-0.342, 0.072], [-0.346, -0.05], [-0.33, -0.058]], 0.044, 0.004));
  const stock = mesh(Q); G.add(stock);
  // グリップ、用心金
  B.add('poly', side([[0.01, -0.005], [-0.045, -0.005], [-0.082, -0.1], [-0.078, -0.112], [-0.032, -0.118], [-0.018, -0.06]], 0.034, 0.007)); B.add('poly', side([[-0.005, -0.012], [0.062, -0.018], [0.058, -0.052], [0.045, -0.058], [0.0, -0.05]], 0.014, 0.002, [[0.004, -0.02], [0.006, -0.043], [0.044, -0.05], [0.052, -0.046], [0.054, -0.024]])); B.add('steel', side([[0.018, -0.015], [0.027, -0.015], [0.026, -0.04], [0.02, -0.042]], 0.008, 0.001));
  // 光学照準器: 枠・台座・つまみ
  const fr = new THREE.Shape(); const rr = (p, w, h, r) => { p.moveTo(-w + r, -h); p.lineTo(w - r, -h); p.quadraticCurveTo(w, -h, w, -h + r); p.lineTo(w, h - r); p.quadraticCurveTo(w, h, w - r, h); p.lineTo(-w + r, h); p.quadraticCurveTo(-w, h, -w, h - r); p.lineTo(-w, -h + r); p.quadraticCurveTo(-w, -h, -w + r, -h); };
  rr(fr, 0.0265, 0.0225, 0.008); const ho = new THREE.Path(); rr(ho, 0.0225, 0.0185, 0.006); fr.holes.push(ho);
  B.add('poly', new THREE.ExtrudeGeometry(fr, { depth: 0.05, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 1 }), 0, SIGHT_Y, -0.1); B.add('poly', box(0.036, 0.014, 0.085), 0, 0.104, -0.075); B.add('steel', new THREE.CylinderGeometry(0.008, 0.008, 0.008, 14), 0.023, 0.104, -0.06, { rz: Math.PI / 2 });
  G.add(mesh(B));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.037), new THREE.MeshStandardMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0.4, depthWrite: false })); glass.position.set(0, SIGHT_Y, -0.085); G.add(glass);
  const M = new Bag(); // 弾倉
  M.add('poly', side([[0.068, 0.0], [0.145, 0.0], [0.158, -0.09], [0.178, -0.15], [0.108, -0.162], [0.085, -0.09]], 0.032, 0.004)); M.add('glow', side([[0.118, -0.03], [0.128, -0.03], [0.15, -0.13], [0.14, -0.132]], 0.0335, 0.0005), 0, 0, 0, { color: OR }); M.add('steel', side([[0.104, -0.158], [0.184, -0.146], [0.186, -0.156], [0.106, -0.169]], 0.037, 0.002));
  const mag = mesh(M); mag.position.y = -0.03; G.add(mag);
  const K = new Bag(); K.add('steel', box(0.012, 0.018, 0.06), 0.027, 0.069, -0.16); K.add('steel', box(0.022, 0.01, 0.012), 0.04, 0.069, -0.14); const bolt = mesh(K); G.add(bolt);
  return { group: G, mag, bolt, stock, muzzle: new THREE.Vector3(0, 0.05, -0.72), eject: new THREE.Vector3(0.035, 0.07, -0.16) };
}

// 手袋をした手。指は関節ごとに角度を付ける
function hand(s, curl, spread = 0) {
  const B = new Bag(), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  B.add('glove', new RoundedBoxGeometry(0.084, 0.03, 0.088, 3, 0.013)); B.add('poly', new RoundedBoxGeometry(0.066, 0.012, 0.05, 2, 0.005), 0, 0.017, 0.006);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0205, l = [0.032, 0.036, 0.034, 0.027][i]; let y = 0, z = -0.042, a = curl[0] + i * spread;
    for (let k = 0; k < 3; k++) { const L = l * (k ? 0.72 : 1), r = 0.0105 - k * 0.0009; const dy = -Math.sin(a) * L, dz = -Math.cos(a) * L; B.add('glove', cap(r, L * 0.8), x, y + dy / 2, z + dz / 2, { rx: Math.PI / 2 - a }); if (!k) B.add('poly', new RoundedBoxGeometry(0.017, 0.007, 0.02, 1, 0.003), x, y + dy / 2 + Math.cos(a) * 0.01, z + dz / 2 - Math.sin(a) * 0.01, { rx: -a }); y += dy; z += dz; a += curl[k + 1] ?? curl[1]; }
  }
  B.add('glove', cap(0.0125, 0.035), s * 0.045, -0.012, -0.004, { rz: s * 0.5, rx: 0.7 }); B.add('glove', cap(0.011, 0.028), s * 0.056, -0.034, -0.03, { rx: 1.15, rz: s * 0.15 });
  return B;
}
function arm(B) { // 手首から肘
  B.add('glove', new THREE.CylinderGeometry(0.036, 0.033, 0.05, 18), 0, -0.002, 0.065, { rx: Math.PI / 2 }); B.add('poly', new THREE.CylinderGeometry(0.0385, 0.0385, 0.014, 18), 0, -0.002, 0.085, { rx: Math.PI / 2 });
  B.add('sleeve', new THREE.CylinderGeometry(0.052, 0.034, 0.42, 20), 0, -0.006, 0.3, { rx: Math.PI / 2 }); for (const z of [0.13, 0.2, 0.3]) B.add('sleeve', new THREE.TorusGeometry(0.036 + (z - 0.1) * 0.045, 0.004, 6, 20), 0, -0.006, z);
  // 前腕の防具。どの向きから見えても形が分かるよう、面取りした筒にする
  B.add('shell', new THREE.CylinderGeometry(0.05, 0.0425, 0.13, 8), 0, -0.004, 0.19, { rx: Math.PI / 2 }); B.add('poly', new THREE.CylinderGeometry(0.0435, 0.0435, 0.012, 8), 0, -0.004, 0.13, { rx: Math.PI / 2 }); B.add('poly', new THREE.CylinderGeometry(0.0515, 0.0515, 0.014, 8), 0, -0.004, 0.254, { rx: Math.PI / 2 }); B.add('glow', new THREE.CylinderGeometry(0.0462, 0.0466, 0.006, 8), 0, -0.004, 0.17, { rx: Math.PI / 2, color: 0x38d9ff });
  return mesh(B);
}

export class ViewModel {
  constructor(env, sunDir) {
    this.scene = new THREE.Scene(); this.scene.environment = env; this.scene.environmentIntensity = 1.0;
    this.cam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
    const sun = new THREE.DirectionalLight(0xffc09a, 2.2); sun.position.copy(sunDir); this.scene.add(sun, new THREE.HemisphereLight(0xa8b4ff, 0x5a4a58, 1.3));
    this.root = new THREE.Group(); this.scene.add(this.root); this.hold = new THREE.Group(); this.root.add(this.hold);
    const r = this.r = buildRifle(); this.hold.add(r.group); r.stock.visible = false;
    this.right = arm(hand(-1, [0.95, 0.95, 0.6])); this.right.position.set(0.006, -0.05, 0.052); this.right.rotation.set(0.5, 0.12, -1.35); this.hold.add(this.right);
    this.left = arm(hand(1, [0.5, 1.15, 0.9])); this.left.scale.setScalar(1.12); this.right.scale.setScalar(1.08); this.leftHome = { p: new THREE.Vector3(-0.012, -0.024, -0.345), r: new THREE.Euler(0.42, -0.62, 0.42 + Math.PI) }; this.hold.add(this.left);
    // 残弾を表示する小さな画面
    this.dc = canvas(128, 64, () => {}); this.dt = tex(this.dc, { srgb: true, repeat: false }); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.02), new THREE.MeshBasicMaterial({ map: this.dt, color: new THREE.Color(1.7, 1.7, 1.7) })); scr.position.set(-0.031, 0.056, 0.012); scr.rotation.set(0, -Math.PI / 2 + 0.55, 0); r.group.add(scr); this.ammoShown = -1;
    const ret = canvas(128, 128, g => { g.strokeStyle = g.fillStyle = '#ff5a3a'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 2); g.fillRect(-3, 40, 6, 16); g.restore(); } g.beginPath(); g.arc(64, 64, 5.5, 0, 7); g.fill(); });
    this.reticle = new THREE.Mesh(new THREE.PlaneGeometry(0.0195, 0.0195), new THREE.MeshBasicMaterial({ map: tex(ret, { srgb: true, repeat: false }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(2, 2, 2) })); this.reticle.position.set(0, SIGHT_Y, -0.084); r.group.add(this.reticle);
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: flashTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(3, 2.4, 1.7) })); this.flash.position.copy(r.muzzle); this.flash.position.z -= 0.03; r.group.add(this.flash);
    this.flash2 = this.flash.clone(); this.flash2.scale.set(0.55, 1, 1); this.flash2.rotation.y = Math.PI / 2; this.flash2.position.z -= 0.08; r.group.add(this.flash2);
    this.light = new THREE.PointLight(0xffb060, 0, 3, 2); this.light.position.copy(r.muzzle); r.group.add(this.light);
    this.shells = []; const sg = new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 8), sm = new THREE.MeshStandardMaterial({ color: 0xe0a848, metalness: 1, roughness: 0.25 }); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(sg, sm); m.visible = false; this.scene.add(m); this.shells.push({ m, v: new THREE.Vector3(), t: 0 }); } this.si = 0;
    Object.assign(this, { ads: 0, fl: 0, kz: 0, kv: 0, kr: 0, krv: 0, kx: 0, sx: 0, sy: 0, bob: 0, spr: 0, land: 0, low: 0, boltT: 0, draw: 0, side: 0 });
  }
  fire() { this.fl = 1; this.kv += 2.3 * (1 - this.ads * 0.35); this.krv += 7 * (1 - this.ads * 0.72); this.kx = (Math.random() - 0.5) * 0.03 * (1 - this.ads * 0.7); this.boltT = 1; this.flash.rotation.z = Math.random() * 6.3; this.flash.scale.setScalar(0.7 + Math.random() * 0.55);
    const s = this.shells[this.si++ % this.shells.length], q = this.root.quaternion; s.t = 0.7; s.m.visible = true; this.r.group.updateWorldMatrix(true, false); s.m.position.copy(this.r.group.localToWorld(this.r.eject.clone())); s.v.set(1.5 + Math.random(), 1.2 + Math.random() * 0.8, 0.25).applyQuaternion(q); s.m.rotation.set(Math.random() * 6, Math.random() * 6, 0); }
  spawn() { this.draw = 1; this.ads = 0; }
  update(dt, a, look, cam, aspect) {
    this.cam.aspect = aspect; this.cam.fov = lerp(54, 42, this.ads); this.cam.updateProjectionMatrix(); this.cam.position.copy(cam.position); this.cam.quaternion.copy(cam.quaternion); this.root.position.copy(cam.position); this.root.quaternion.copy(cam.quaternion);
    const rl = a.reload > 0 ? 1 - a.reload / RIFLE.reload : -1, sp = Math.hypot(a.vx, a.vz), ex = (r) => Math.min(1, dt * r);
    this.ads += ((a.cmd.ads && rl < 0 ? 1 : 0) - this.ads) * ex(15); this.spr += ((a.sprinting && rl < 0 ? 1 : 0) - this.spr) * ex(9); this.low += ((a.slide > 0 ? 1 : 0) - this.low) * ex(10); this.draw = Math.max(0, this.draw - dt * 2.4); this.land = Math.max(0, this.land - dt * 4);
    // ばねで戻る反動
    this.kv += (-this.kz * 420 - this.kv * 30) * dt; this.kz += this.kv * dt; this.krv += (-this.kr * 380 - this.krv * 26) * dt; this.kr += this.krv * dt; this.kx *= Math.exp(-dt * 14);
    this.sx += (clamp(-look.dx * 0.0011, -0.05, 0.05) - this.sx) * ex(10); this.sy += (clamp(look.dy * 0.0011, -0.05, 0.05) - this.sy) * ex(10);
    this.bob += (a.air || a.slide > 0 ? 0 : sp) * dt * 1.35; const mv = Math.min(1, sp / 7) * (a.air ? 0 : 1) * (1 - this.ads * 0.88), t = performance.now() / 1000, A = this.ads, h = 1 - A, S = this.spr, d = smooth(0, 1, this.draw);
    const H = this.hold, side = clamp(a.cmd.r, -1, 1); this.side += (side - this.side) * ex(8);
    H.position.set(lerp(0.15, 0, A) + Math.cos(this.bob) * 0.0085 * mv * (1 + S) + this.sx * 0.35 * h + this.kx * 0.15, lerp(-0.178, -SIGHT_Y, A) - Math.abs(Math.sin(this.bob)) * 0.011 * mv * (1 + S * 0.8) + Math.sin(t * 1.5) * 0.0016 * h + this.sy * 0.25 * h - this.land * 0.035 - d * 0.28 + clamp(a.vy, -6, 6) * -0.0022 * h, lerp(-0.4, -0.2, A) + this.kz * 0.5);
    H.rotation.set(this.kr * 0.12 + this.sy * 1.0 * h - d * 0.9, this.sx * 1.2 * h + this.kx * 0.5 + S * 0.62, -this.side * 0.045 * h + this.sx * 1.1 * h + S * 0.28 + this.low * 0.32);
    H.position.x -= S * 0.03; H.position.y -= S * 0.035 + this.low * 0.02; H.rotation.x -= S * 0.22;
    // リロード: 傾ける → 弾倉を落とす → 新しい弾倉 → ボルトを引く
    const L = this.left, hm = this.leftHome; L.position.copy(hm.p); L.rotation.copy(hm.r); const mag = this.r.mag; mag.visible = true; mag.position.set(0, -0.03, 0); mag.rotation.set(0, 0, 0); let pull = 0;
    if (rl >= 0) {
      const tilt = smooth(0, 0.14, rl) * (1 - smooth(0.86, 1, rl)); H.rotation.z += tilt * 0.5; H.rotation.x += tilt * 0.3; H.rotation.y += tilt * 0.22; H.position.y += tilt * 0.035; H.position.x -= tilt * 0.03;
      const away = smooth(0.1, 0.24, rl) * (1 - smooth(0.7, 0.8, rl) ), at = new THREE.Vector3(-0.012, -0.175, -0.12), low = new THREE.Vector3(-0.1, -0.42, 0.02);
      if (rl < 0.3) { const f = smooth(0.14, 0.3, rl); mag.position.y = -0.03 - f * f * 0.5; mag.rotation.x = f * 0.5; if (rl > 0.28) mag.visible = false; L.position.lerpVectors(hm.p, low, smooth(0.1, 0.3, rl)); }
      else if (rl < 0.58) { const f = smooth(0.32, 0.56, rl); L.position.lerpVectors(low, at, f); mag.position.set(lerp(-0.088, 0, f), -0.03 + lerp(-0.245, 0, f), lerp(0.14, 0, f)); mag.rotation.x = (1 - f) * 0.4; }
      else if (rl < 0.84) { const f = smooth(0.58, 0.68, rl), b = new THREE.Vector3(0.045, 0.085, -0.13); L.position.lerpVectors(at, b, f); pull = smooth(0.68, 0.74, rl) * (1 - smooth(0.76, 0.79, rl)); L.position.z += pull * 0.06; }
      else L.position.lerpVectors(new THREE.Vector3(0.045, 0.085, -0.13), hm.p, smooth(0.84, 0.97, rl));
      L.rotation.x += away * 0.35; L.rotation.z -= away * 0.25; if (rl > 0.54 && rl < 0.62) H.position.y += Math.sin((rl - 0.54) / 0.08 * Math.PI) * 0.014;
    }
    this.boltT = Math.max(0, this.boltT - dt * 16); this.r.bolt.position.z = Math.max(pull * 0.06, Math.sin(this.boltT * Math.PI) * 0.045);
    this.fl = Math.max(0, this.fl - dt * 20); const on = this.fl > 0.05; this.flash.visible = this.flash2.visible = on; this.flash.material.opacity = this.fl * (1 - A * 0.55); this.light.intensity = this.fl * 2.4; this.reticle.material.opacity = smooth(0.55, 0.95, A);
    for (const s of this.shells) if (s.t > 0) { s.t -= dt; s.v.y -= 9 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 22; s.m.rotation.z += dt * 15; if (s.t <= 0) s.m.visible = false; }
    const am = rl >= 0 ? -2 : a.ammo; if (am !== this.ammoShown) { this.ammoShown = am; const g = this.dc.getContext('2d'); g.fillStyle = '#04080c'; g.fillRect(0, 0, 128, 64); g.fillStyle = am < 0 ? '#ffb04a' : am <= 8 ? '#ff5a3a' : '#7fe9ff'; g.font = '800 46px Rajdhani,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(am < 0 ? '···' : String(am).padStart(2, '0'), 64, 34); this.dt.needsUpdate = true; }
  }
  muzzleWorld(cam, out) { // 画角の違いを補正して、画面上の銃口と弾道の始点を合わせる
    this.r.group.updateWorldMatrix(true, false); this.cam.updateMatrixWorld(); const p = this.r.group.localToWorld(this.r.muzzle.clone()).project(this.cam); p.z = 0.5; p.unproject(cam).sub(cam.position).normalize(); return out.copy(cam.position).addScaledVector(p, 0.9);
  }
}
