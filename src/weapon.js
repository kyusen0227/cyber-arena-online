// 4種類の銃の形と、自分視点での構え・反動・リロードの動き
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Bag } from './world.js';
import { canvas, tex, flashTex, panel } from './textures.js';
import { MechView } from './mech.js';
import { WEAPONS } from './config.js';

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
// 銃ごとの違い。hg=ハンドガードの先端、tip=銃口の位置、left=左手を添える位置
const LOOK = {
  rifle: { shell: 0xffffff, accent: 0x38d9ff, hg: 0.51, tip: 0.72, left: -0.345 },
  scatter: { shell: 0xff9a52, accent: 0xffb04a, hg: 0.43, tip: 0.6, left: -0.31 },
  smg: { shell: 0x6f86ad, accent: 0x6dffa8, hg: 0.34, tip: 0.53, left: -0.265 },
  burst: { shell: 0xd9ccff, accent: 0xb794ff, hg: 0.56, tip: 0.84, left: -0.37 },
};
export function buildGun(type = 'rifle', team) {
  const K0 = LOOK[type], accent = team ?? K0.accent, E = K0.hg, c = { color: K0.shell };
  const B = new Bag(), G = new THREE.Group(), OR = 0xff8a3a;
  // 下部フレーム、上部フレーム、白い外装
  B.add('poly', side([[-0.07, -0.005], [-0.075, 0.035], [0.215, 0.035], [0.215, -0.02], [0.15, -0.04], [0.06, -0.04], [0.04, -0.015]], 0.046));
  B.add('steel', side([[-0.1, 0.035], [-0.1, 0.07], [-0.085, 0.086], [0.25, 0.086], [0.25, 0.035]], 0.04));
  B.add('shell', side([[-0.095, 0.03], [-0.095, 0.058], [-0.06, 0.082], [0.1, 0.082], [0.125, 0.064], [0.23, 0.064], [0.23, 0.02], [0.17, 0.02], [0.15, 0.0], [0.03, 0.0], [0.0, 0.022]], 0.054, 0.004), 0, 0, 0, c);
  B.add('poly', box(0.058, 0.02, 0.075), 0, 0.069, -0.165); // 排莢口
  // ハンドガード
  const wide = type === 'scatter' ? 0.066 : 0.056, fins = Math.floor((E - 0.285) / 0.043);
  B.add('shell', side([[0.235, 0.012], [0.235, 0.07], [0.25, 0.082], [E - 0.02, 0.082], [E, 0.068], [E, 0.034], [E - 0.04, 0.012]], wide, 0.006), 0, 0, 0, c);
  B.add('poly', side([[0.24, 0.0], [0.24, 0.02], [E - 0.04, 0.02], [E - 0.06, 0.0]], 0.046, 0.004));
  for (const q of [-1, 1]) for (let i = 0; i < fins; i++) B.add('poly', box(0.004, 0.014, 0.03), q * wide * 0.49, 0.056, -0.275 - i * 0.043, { rx: 0.35 });
  for (const q of [-1, 1]) { B.add('glow', box(0.003, 0.005, E - 0.29), q * wide * 0.508, 0.031, -(0.25 + E) / 2 + 0.01, { color: accent }); B.add('poly', box(0.004, 0.018, 0.045), q * 0.0285, 0.035, -0.07); B.add('steel', new THREE.CylinderGeometry(0.006, 0.006, 0.062, 12), 0, 0.012, q > 0 ? -0.02 : -0.19, { rz: Math.PI / 2 }); B.add('glow', box(0.003, 0.012, 0.012), q * 0.0285, 0.05, -0.02, { color: OR }); }
  // 銃身と銃口
  const hole = (x, y, rad) => B.add('poly', cyl(rad, rad, 0.004), x, y, -K0.tip + 0.0105, { color: 0x000000 });
  const pipe = (x, y, rad, from = E - 0.01) => B.add('steel', cyl(rad, rad, K0.tip - 0.012 - from), x, y, -(from + K0.tip - 0.012) / 2);
  if (type === 'scatter') { // 横並びの太い2本の銃身
    for (const x of [-0.0175, 0.0175]) { pipe(x, 0.052, 0.0165); B.add('poly', cyl(0.02, 0.02, 0.03, 14), x, 0.052, -K0.tip + 0.028); hole(x, 0.052, 0.0135); }
    B.add('poly', box(0.05, 0.016, 0.1), 0, 0.03, -E - 0.045); B.add('glow', box(0.04, 0.004, 0.02), 0, 0.074, -E - 0.06, { color: accent });
  } else if (type === 'smg') { // 太い消音器
    B.add('poly', cyl(0.026, 0.026, K0.tip - E - 0.02, 10), 0, 0.05, -(E + K0.tip) / 2); for (let i = 0; i < 3; i++) B.add('steel', cyl(0.0272, 0.0272, 0.006, 10), 0, 0.05, -E - 0.045 - i * 0.045); hole(0, 0.05, 0.011);
    B.add('poly', side([[0.27, 0.005], [0.31, 0.005], [0.306, -0.075], [0.28, -0.078]], 0.028, 0.005)); // 前の握り
  } else {
    pipe(0, 0.05, type === 'burst' ? 0.0095 : 0.011); B.add('steel', cyl(0.016, 0.016, 0.02), 0, 0.05, -E - 0.01);
    B.add('poly', cyl(0.019, 0.021, 0.085, 8), 0, 0.05, -K0.tip + 0.055); for (let i = 0; i < 3; i++) B.add('steel', box(0.044, 0.007, 0.009), 0, 0.05, -K0.tip + 0.08 - i * 0.021); hole(0, 0.05, 0.0095);
    if (type === 'burst') { for (const q of [-1, 1]) B.add('steel', cyl(0.0035, 0.0035, 0.2, 8), q * 0.017, 0.066, -E - 0.08); B.add('poly', box(0.046, 0.03, 0.022), 0, 0.055, -E - 0.17); B.add('glow', box(0.05, 0.005, 0.008), 0, 0.055, -E - 0.17, { color: accent }); }
  }
  // 上部レール
  B.add('poly', box(0.022, 0.008, E + 0.05), 0, 0.09, -(E - 0.11) / 2); for (let i = 0; i < Math.floor((E + 0.05) / 0.02); i++) B.add('poly', box(0.026, 0.006, 0.011), 0, 0.0965, 0.07 - i * 0.02);
  // 銃床は別部品。自分視点では肩の後ろに隠れるので表示しない
  const Q = new Bag();
  Q.add('steel', cyl(0.014, 0.014, 0.12), 0, 0.05, 0.14);
  Q.add('shell', side([[-0.14, 0.075], [-0.31, 0.078], [-0.325, 0.07], [-0.33, -0.05], [-0.315, -0.058], [-0.285, -0.052], [-0.2, 0.0], [-0.14, 0.015]], 0.042, 0.005, [[-0.19, 0.022], [-0.29, -0.022], [-0.29, 0.03], [-0.2, 0.034]]), 0, 0, 0, c); Q.add('poly', side([[-0.326, 0.077], [-0.342, 0.072], [-0.346, -0.05], [-0.33, -0.058]], 0.044, 0.004));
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
  if (type === 'scatter') { // ドラム弾倉
    M.add('poly', side([[0.075, 0.0], [0.14, 0.0], [0.14, -0.05], [0.075, -0.05]], 0.034, 0.003)); M.add('poly', new THREE.CylinderGeometry(0.062, 0.062, 0.064, 28), 0, -0.098, -0.108, { rz: Math.PI / 2 }); M.add('steel', new THREE.CylinderGeometry(0.03, 0.03, 0.07, 20), 0, -0.098, -0.108, { rz: Math.PI / 2 });
    for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; M.add('glow', box(0.0665, 0.01, 0.01), 0, -0.098 + Math.sin(t) * 0.045, -0.108 + Math.cos(t) * 0.045, { color: OR }); }
  } else if (type === 'smg') { // まっすぐ長い弾倉
    M.add('poly', side([[0.085, 0.0], [0.135, 0.0], [0.143, -0.195], [0.095, -0.2]], 0.028, 0.003)); M.add('glow', side([[0.108, -0.03], [0.116, -0.03], [0.124, -0.18], [0.116, -0.18]], 0.0295, 0.0005), 0, 0, 0, { color: OR });
  } else {
    M.add('poly', side([[0.068, 0.0], [0.145, 0.0], [0.158, -0.09], [0.178, -0.15], [0.108, -0.162], [0.085, -0.09]], 0.032, 0.004)); M.add('glow', side([[0.118, -0.03], [0.128, -0.03], [0.15, -0.13], [0.14, -0.132]], 0.0335, 0.0005), 0, 0, 0, { color: OR }); M.add('steel', side([[0.104, -0.158], [0.184, -0.146], [0.186, -0.156], [0.106, -0.169]], 0.037, 0.002));
  }
  const mag = mesh(M); mag.position.y = -0.03; G.add(mag);
  const K = new Bag(); K.add('steel', box(0.012, 0.018, 0.06), 0.027, 0.069, -0.16); K.add('steel', box(0.022, 0.01, 0.012), 0.04, 0.069, -0.14); const bolt = mesh(K); G.add(bolt);
  return { group: G, mag, bolt, stock, left: K0.left, muzzle: new THREE.Vector3(0, 0.05, -K0.tip), eject: new THREE.Vector3(0.035, 0.07, -0.16) };
}

// 遠くから見る銃。同じ形のまま、本体と弾倉の2つにまとめる。aMat=[粗さ, 金属らしさ, 発光]。同じ銃と色なら形を使い回す
const SLIM = {}; let slimMat;
function slimMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat;varying vec3 vMt;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvMt=aMat;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMt;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vMt.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMt.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vMt.z;diffuseColor.rgb*=1.-step(.01,vMt.z);');
  };
  return m;
}
function slimGeo(root, skip) {
  const list = [], c = new THREE.Color(); root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
  root.traverse(o => {
    if (!o.isMesh || o.material.transparent) return; for (let p = o; p; p = p.parent) if (p === skip) return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)), m = o.material, n = g.attributes.position.count, glow = m.userData.glow, C = g.attributes.color, a = new Float32Array(n * 3); g.deleteAttribute('uv');
    for (let i = 0; i < n; i++) { c.setRGB(C.getX(i), C.getY(i), C.getZ(i)); if (!glow) c.multiply(m.color); C.setXYZ(i, c.r, c.g, c.b); a.set(glow ? [1, 0, m.color.r] : [m.roughness * (m.roughnessMap ? 0.5 : 1), m.metalness, 0], i * 3); } g.setAttribute('aMat', new THREE.BufferAttribute(a, 3)); list.push(g);
  });
  return list.length ? mergeGeometries(list) : null;
}
export function buildSlimGun(type, team) {
  const S = SLIM[type + team] ||= (() => { const r = buildGun(type, team), q = { body: slimGeo(r.group, r.mag), mag: slimGeo(r.mag), at: r.mag.position.clone(), r: { left: r.left, muzzle: r.muzzle, eject: r.eject } }; r.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); return q; })();
  const G = new THREE.Group(), mk = g => { const m = new THREE.Mesh(g, slimMat ||= slimMaterial()); m.userData.keep = true; return m; }, mag = mk(S.mag); mag.position.copy(S.at); G.add(mk(S.body), mag); return { group: G, mag, ...S.r };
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

const PALM = new THREE.Vector3(-0.3, 0.13, -0.16);
export class ViewModel {
  lightFrom(world) { const L = world.look; this.scene.environment = world.envMap; this.scene.environmentIntensity = L.env * 0.8; this.sun.position.copy(world.sun.position); this.sun.color.set(L.sun); this.sun.intensity = L.sunK; this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.skyK; }
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
    this.sun = new THREE.DirectionalLight(); this.hemi = new THREE.HemisphereLight(); this.scene.add(this.sun, this.hemi);
    this.root = new THREE.Group(); this.scene.add(this.root); this.hold = new THREE.Group(); this.root.add(this.hold);
    this.guns = {};
    this.right = arm(hand(-1, [0.95, 0.95, 0.6])); this.right.position.set(0.006, -0.05, 0.052); this.right.rotation.set(0.5, 0.12, -1.35); this.hold.add(this.right);
    this.left = arm(hand(1, [0.5, 1.15, 0.9])); this.left.scale.setScalar(1.12); this.right.scale.setScalar(1.08); this.leftHome = { p: new THREE.Vector3(-0.012, -0.024, 0), r: new THREE.Euler(0.42, -0.62, 0.42 + Math.PI) }; this.hold.add(this.left);
    // 残弾を表示する小さな画面
    this.dc = canvas(128, 64, () => {}); this.dt = tex(this.dc, { srgb: true, repeat: false }); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.02), new THREE.MeshBasicMaterial({ map: this.dt, color: new THREE.Color(1.7, 1.7, 1.7) })); scr.position.set(-0.031, 0.056, 0.012); scr.rotation.set(0, -Math.PI / 2 + 0.55, 0); this.ammoShown = -1;
    const ret = canvas(128, 128, g => { g.strokeStyle = g.fillStyle = '#ff5a3a'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.stroke(); for (let i = 0; i < 4; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 2); g.fillRect(-3, 40, 6, 16); g.restore(); } g.beginPath(); g.arc(64, 64, 5.5, 0, 7); g.fill(); });
    this.reticle = new THREE.Mesh(new THREE.PlaneGeometry(0.0195, 0.0195), new THREE.MeshBasicMaterial({ map: tex(ret, { srgb: true, repeat: false }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(2, 2, 2) })); this.reticle.position.set(0, SIGHT_Y, -0.084);
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: flashTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(3, 2.4, 1.7) })); 
    this.flash2 = this.flash.clone(); this.flash2.scale.set(0.55, 1, 1); this.flash2.rotation.y = Math.PI / 2; 
    this.light = new THREE.PointLight(0xffb060, 0, 3, 2); this.parts = [scr, this.reticle, this.flash, this.flash2, this.light];
    this.mech = new MechView(this.scene);
    this.shells = []; const sg = new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 8), sm = new THREE.MeshStandardMaterial({ color: 0xe0a848, metalness: 1, roughness: 0.25 }); for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(sg, sm); m.visible = false; this.scene.add(m); this.shells.push({ m, v: new THREE.Vector3(), t: 0 }); } this.si = 0;
    Object.assign(this, { ads: 0, fl: 0, kz: 0, kv: 0, kr: 0, krv: 0, kx: 0, sx: 0, sy: 0, bob: 0, spr: 0, land: 0, low: 0, boltT: 0, draw: 0, side: 0, skl: 0, palm: 0 }); this.setGun('rifle');
  }
  setGun(type) {
    if (this.type === type) return; if (this.r) this.hold.remove(this.r.group); this.type = type; this.W = WEAPONS[type];
    const r = this.r = this.guns[type] ||= buildGun(type); r.stock.visible = false; this.hold.add(r.group); r.group.add(...this.parts); this.leftHome.p.z = r.left; this.ammoShown = -1;
    this.flash.position.copy(r.muzzle); this.flash.position.z -= 0.03; this.flash2.position.copy(r.muzzle); this.flash2.position.z -= 0.11; this.light.position.copy(r.muzzle);
  }
  fire() { const k = this.W.kick; this.fl = 1; this.kv += 2.3 * k * (1 - this.ads * 0.35); this.krv += 7 * k * (1 - this.ads * 0.72); this.kx = (Math.random() - 0.5) * 0.03 * (1 - this.ads * 0.7); this.boltT = 1; this.flash.rotation.z = Math.random() * 6.3; this.flash.scale.setScalar((0.7 + Math.random() * 0.55) * (this.type === 'scatter' ? 1.5 : this.type === 'smg' ? 0.6 : 1));
    const s = this.shells[this.si++ % this.shells.length], q = this.root.quaternion; s.t = 0.7; s.m.visible = true; this.r.group.updateWorldMatrix(true, false); s.m.position.copy(this.r.group.localToWorld(this.r.eject.clone())); s.v.set(1.5 + Math.random(), 1.2 + Math.random() * 0.8, 0.25).applyQuaternion(q); s.m.rotation.set(Math.random() * 6, Math.random() * 6, 0); }
  spawn(type) { this.setGun(type); this.draw = 1; this.ads = 0; }
  update(dt, a, look, cam, aspect) {
    const big = this.big = a.mech > 0; this.mech.g.visible = big; this.root.visible = !big;
    if (big) { this.cam.aspect = aspect; this.cam.fov = 54; this.cam.updateProjectionMatrix(); this.cam.position.copy(cam.position); this.cam.quaternion.copy(cam.quaternion); this.ads = 0; this.draw = 1; this.land = Math.max(0, this.land - dt * 3); this.mech.update(dt, a, look, cam, 54, aspect); this.bob = this.mech.bob; for (const s of this.shells) s.m.visible = false; return; }
    this.setGun(a.weapon);
    this.cam.aspect = aspect; this.cam.fov = lerp(54, this.type === 'burst' ? 36 : 42, this.ads); this.cam.updateProjectionMatrix(); this.cam.position.copy(cam.position); this.cam.quaternion.copy(cam.quaternion); this.root.position.copy(cam.position); this.root.quaternion.copy(cam.quaternion);
    const rl = a.reload > 0 ? 1 - a.reload / this.W.reload : -1, sp = Math.hypot(a.vx, a.vz), ex = (r) => Math.min(1, dt * r);
    this.ads += ((a.cmd.ads && rl < 0 && !a.sk ? 1 : 0) - this.ads) * ex(15); this.spr += ((a.sprinting && rl < 0 ? 1 : 0) - this.spr) * ex(9); this.low += ((a.slide > 0 ? 1 : 0) - this.low) * ex(10); this.draw = Math.max(0, this.draw - dt * 2.4); this.land = Math.max(0, this.land - dt * 4);
    // ばねで戻る反動
    this.kv += (-this.kz * 420 - this.kv * 30) * dt; this.kz += this.kv * dt; this.krv += (-this.kr * 380 - this.krv * 26) * dt; this.kr += this.krv * dt; this.kx *= Math.exp(-dt * 14);
    this.sx += (clamp(-look.dx * 0.0011, -0.05, 0.05) - this.sx) * ex(10); this.sy += (clamp(look.dy * 0.0011, -0.05, 0.05) - this.sy) * ex(10);
    this.bob += (a.air || a.slide > 0 ? 0 : sp) * dt * 1.35; const mv = Math.min(1, sp / 7) * (a.air ? 0 : 1) * (1 - this.ads * 0.88), t = performance.now() / 1000, A = this.ads, h = 1 - A, S = this.spr, d = smooth(0, 1, this.draw);
    const H = this.hold, side = clamp(a.cmd.r, -1, 1); this.side += (side - this.side) * ex(8);
    H.position.set(lerp(0.15, 0, A) + Math.cos(this.bob) * 0.0085 * mv * (1 + S) + this.sx * 0.35 * h + this.kx * 0.15, lerp(-0.178, -SIGHT_Y, A) - Math.abs(Math.sin(this.bob)) * 0.011 * mv * (1 + S * 0.8) + Math.sin(t * 1.5) * 0.0016 * h + this.sy * 0.25 * h - this.land * 0.035 - d * 0.28 + clamp(a.vy, -6, 6) * -0.0022 * h, lerp(-0.4, -0.2, A) + this.kz * 0.5);
    H.rotation.set(this.kr * 0.12 + this.sy * 1.0 * h - d * 0.9, this.sx * 1.2 * h + this.kx * 0.5 + S * 0.62, -this.side * 0.045 * h + this.sx * 1.1 * h + S * 0.28 + this.low * 0.32);
    H.position.x -= S * 0.03; H.position.y -= S * 0.035 + this.low * 0.02; H.rotation.x -= S * 0.22;
    // スキル中は銃を下げる。光線のときは左手を前に出す
    this.skl += ((a.sk ? 1 : 0) - this.skl) * ex(13); this.palm += ((a.sk?.k === 'beam' ? 1 : 0) - this.palm) * ex(13); const Z = this.skl;
    H.position.y -= Z * 0.11; H.position.x += Z * 0.05; H.rotation.x -= Z * 0.32; H.rotation.z -= Z * 0.2;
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
    if (this.palm > 0.01) { const P = this.palm; L.position.lerp(PALM, P); L.rotation.x = lerp(L.rotation.x, 1.55, P); L.rotation.y = lerp(L.rotation.y, 0.25, P); L.rotation.z = lerp(L.rotation.z, 0.3, P); }
    this.boltT = Math.max(0, this.boltT - dt * 16); this.r.bolt.position.z = Math.max(pull * 0.06, Math.sin(this.boltT * Math.PI) * 0.045);
    this.fl = Math.max(0, this.fl - dt * 20); const on = this.fl > 0.05; this.flash.visible = this.flash2.visible = on; this.flash.material.opacity = this.fl * (1 - A * 0.55); this.light.intensity = this.fl * 2.4; this.reticle.material.opacity = smooth(0.55, 0.95, A);
    for (const s of this.shells) if (s.t > 0) { s.t -= dt; s.v.y -= 9 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 22; s.m.rotation.z += dt * 15; if (s.t <= 0) s.m.visible = false; }
    const am = rl >= 0 ? -2 : a.ammo; if (am !== this.ammoShown) { this.ammoShown = am; const g = this.dc.getContext('2d'); g.fillStyle = '#04080c'; g.fillRect(0, 0, 128, 64); g.fillStyle = am < 0 ? '#ffb04a' : am <= this.W.mag * 0.27 ? '#ff5a3a' : '#7fe9ff'; g.font = '800 46px Rajdhani,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(am < 0 ? '···' : String(am).padStart(2, '0'), 64, 34); this.dt.needsUpdate = true; }
  }
  muzzleWorld(cam, out) { if (this.big) return this.mech.muzzleWorld(this.cam, cam, out); // 画角の違いを補正して、画面上の銃口と弾道の始点を合わせる
    this.r.group.updateWorldMatrix(true, false); this.cam.updateMatrixWorld(); const p = this.r.group.localToWorld(this.r.muzzle.clone()).project(this.cam); p.z = 0.5; p.unproject(cam).sub(cam.position).normalize(); return out.copy(cam.position).addScaledVector(p, 0.9);
  }
}
