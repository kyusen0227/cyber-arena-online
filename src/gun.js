// 6種類の銃の形。下地の機関部に、色の付いた外装、刻印、後ろから見える部品を重ねて作る
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Bag } from './world.js';
import { canvas, tex, panel } from './textures.js';

// 横から見た輪郭(前方, 高さ)を左右に押し出す
let FAR = false; // ほかの人の銃を作る間だけ true。小さな部品と丸みを省く
function side(pts, w, bevel = 0.003, hole, r = 0) { // r = 輪郭の角の丸み
  if (r && !FAR) pts = pts.flatMap((p, i) => { const a = pts.at(i - 1), b = pts[(i + 1) % pts.length], to = q => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(0.45, r / l); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, u = to(a), v = to(b); return [u, [(u[0] + v[0]) / 4 + p[0] / 2, (u[1] + v[1]) / 4 + p[1] / 2], v]; });
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); if (hole) s.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: FAR ? 1 : 2, curveSegments: 8 });
  g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(Math.PI / 2); return g;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, l, s = 18) => { const g = new THREE.CylinderGeometry(a, b, l, s); g.rotateX(-Math.PI / 2); return g; };

// 面をはっきり見せる多角形の筒
export const facet = (a, b, l, n) => { const g = new THREE.CylinderGeometry(a, b, l, n).toNonIndexed(); g.computeVertexNormals(); return g; };

let MATS;
export function mats() {
  if (MATS) return MATS;
  const p = panel(), std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.2, 2.2, 2.2) }); glow.userData.glow = true;
  return MATS = { shell: std({ color: 0xd9dde4, roughness: 0.42, metalness: 0.25, roughnessMap: p.roughnessMap }), poly: std({ color: 0x23262e, roughness: 0.62, metalness: 0.15, roughnessMap: p.roughnessMap }),
    decal: new THREE.MeshStandardMaterial({ vertexColors: true, map: marks(), transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    steel: std({ color: 0x8c93a0, roughness: 0.3, metalness: 0.95 }), glove: std({ color: 0x59606f, roughness: 0.8 }), sleeve: std({ color: 0x2b3142, roughness: 0.92 }), glow };
}
export const mesh = bag => { const g = new THREE.Group(); bag.build(mats(), g); return g; };

export const SIGHT_Y = 0.136;
// 銃ごとの違い。hg=ハンドガードの先端、tip=銃口の位置、left=左手を添える位置、name=刻印の行
const LOOK = {
  rifle: { shell: 0xffffff, accent: 0x38d9ff, hg: 0.51, tip: 0.72, left: -0.345, row: 0 },
  scatter: { shell: 0xff9a52, accent: 0xffb04a, hg: 0.43, tip: 0.6, left: -0.31, row: 1 },
  smg: { shell: 0x6f86ad, accent: 0x6dffa8, hg: 0.34, tip: 0.53, left: -0.265, row: 2 },
  burst: { shell: 0xd9ccff, accent: 0xb794ff, hg: 0.56, tip: 0.84, left: -0.37, row: 3 },
  sniper: { shell: 0x4f8a80, accent: 0xff6a8c, hg: 0.55, tip: 1.08, left: -0.36, row: 4 },
  lmg: { shell: 0xc4503f, accent: 0xffd24a, hg: 0.45, tip: 0.82, left: -0.34, row: 5 },
};
// 刻印と注意書き。1行が1種類の銃で、最後の列は共通の印
function marks() {
  return tex(canvas(512, 384, g => {
    const ink = 'rgba(22,25,34,.86)'; g.textBaseline = 'middle';
    [['CA-01', '突撃銃 5.8粍'], ['CA-03', '散弾銃 12番'], ['CA-02', '短機関銃 4.6粍'], ['CA-04', '三点射 6.5粍'], ['CA-05', '狙撃銃 8.6粍'], ['CA-06', '軽機関銃 7.6粍']].forEach(([a, b], i) => {
      const y = i * 64; g.fillStyle = ink; g.font = '800 40px Rajdhani,sans-serif'; g.fillText(a, 6, y + 24); g.font = '700 15px "Noto Sans JP",sans-serif'; g.fillText(b, 8, y + 52);
      for (let x = 0, k = i * 7 + 3; x < 92; k = k * 31 % 97) { const w = 1.5 + k % 4; g.fillRect(150 + x, y + 10, w, 30); x += w + 2 + k % 3; } g.font = '700 10px Rajdhani,sans-serif'; g.fillText(`NO ${4071 + i * 1389}`, 150, y + 50);
    });
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#1b1e28' : '#ffb454'; g.beginPath(); g.moveTo(272 + i * 28, 0); g.lineTo(300 + i * 28, 0); g.lineTo(272 + i * 28, 28); g.lineTo(244 + i * 28, 28); g.fill(); } g.clearRect(0 + 256, 0, 8, 28); // 注意の縞
    g.strokeStyle = '#ff6a3a'; g.lineWidth = 5; g.beginPath(); g.moveTo(296, 46); g.lineTo(280, 74); g.lineTo(312, 74); g.closePath(); g.stroke(); g.fillStyle = '#ff6a3a'; g.fillRect(294, 54, 4, 10); g.fillRect(294, 67, 4, 4); g.fillStyle = ink; g.font = '700 15px "Noto Sans JP",sans-serif'; g.fillText('安全 確認', 326, 52); g.fillText('装填 注意', 326, 72);
    for (let i = 0; i < 3; i++) { g.fillStyle = ink; g.beginPath(); g.moveTo(270 + i * 22, 96); g.lineTo(282 + i * 22, 96); g.lineTo(294 + i * 22, 110); g.lineTo(282 + i * 22, 124); g.lineTo(270 + i * 22, 124); g.lineTo(282 + i * 22, 110); g.fill(); } // 矢羽根
    g.strokeStyle = 'rgba(40,44,56,.5)'; g.lineWidth = 1.4; for (let i = 0; i < 26; i++) { const x = 270 + Math.random() * 220, y = 142 + Math.random() * 100, l = 8 + Math.random() * 40; g.globalAlpha = 0.25 + Math.random() * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * (0.1 + Math.random() * 0.3)); g.stroke(); } g.globalAlpha = 1; // 使い込んだ擦り傷
  }), { srgb: true, repeat: false });
}
// lite = ほかの人が持つ銃。刻印を省く
export function buildGun(type = 'rifle', team, lite) {
  FAR = !!lite; const K0 = LOOK[type], accent = team ?? K0.accent, E = K0.hg, c = { color: K0.shell, edge: 0.55, uv: 0.24 }, dk = { edge: 1.6, uv: 0.2 }, R = type === 'rifle', S = type === 'scatter', M5 = type === 'smg', T = type === 'burst', N = type === 'sniper', H = type === 'lmg';
  const B = new Bag(), G = new THREE.Group(), OR = 0xff8a3a, both = f => { f(-1); f(1); };
  const bolt5 = (x, y, f, r = 0.0042) => lite || B.add('steel', new THREE.CylinderGeometry(r, r, 0.004, 6), x, y, -f, { rz: Math.PI / 2 }); // 六角のねじ
  const mark = (q, x, y, f, w, h, [u0, v0, u1, v1]) => { if (lite) return; const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv; for (let i = 0; i < 4; i++) a.setXY(i, (a.getX(i) ? u1 : u0) / 512, 1 - (a.getY(i) ? v0 : v1) / 384); B.add('decal', g, q * x, y, -f, { ry: q * Math.PI / 2 }); };
  // 機関部。黒い下側、鉄の上側
  B.add('poly', side([[-0.07, -0.005], [-0.075, 0.035], [0.215, 0.035], [0.215, -0.02], [0.15, -0.04], [0.06, -0.04], [0.04, -0.015]], 0.046, 0.004, null, 0.006), 0, 0, 0, dk);
  B.add('steel', side([[-0.088, 0.03], [-0.088, 0.068], [-0.076, 0.083], [0.25, 0.083], [0.25, 0.03]], 0.04, 0.003, null, 0.005));
  // 後ろから見える所: 銃床を受ける筒、止め輪、引き金具
  B.add('poly', side([[-0.1, 0.018], [-0.1, 0.074], [-0.086, 0.074], [-0.082, 0.01]], 0.045, 0.005, null, 0.008), 0, 0, 0, dk); B.add('steel', cyl(0.0185, 0.0185, 0.014, 28), 0, 0.044, 0.104); B.add('poly', cyl(0.015, 0.015, 0.0165, 24), 0, 0.044, 0.104); B.add('steel', cyl(0.009, 0.009, 0.019, 6), 0, 0.044, 0.104);
  if (!lite) for (let i = 0; i < 10; i++) { const t = i / 10 * Math.PI * 2; B.add('steel', box(0.003, 0.003, 0.012), Math.cos(t) * 0.0192, 0.044 + Math.sin(t) * 0.0192, 0.104, { rz: t }); }
  B.add('steel', side([[-0.108, 0.0745], [-0.108, 0.0825], [-0.08, 0.0825], [-0.08, 0.0745]], 0.05, 0.002, null, 0.003)); both(q => B.add('poly', box(0.012, 0.006, 0.012), q * 0.02, 0.0785, 0.104)); B.add('poly', box(0.058, 0.02, 0.075), 0, 0.069, -0.165); // 排莢口
  const plate = (pts, w, hole, o = c) => B.add('shell', side(pts, w, 0.004, hole, 0.007), 0, 0, 0, o);
  if (R) { // 前後に分かれた外装。継ぎ目から下の鉄が見える
    plate([[-0.092, 0.026], [-0.092, 0.058], [-0.064, 0.081], [0.046, 0.081], [0.06, 0.068], [0.046, 0.02], [0.0, 0.02]], 0.055); plate([[0.053, 0.0], [0.07, 0.066], [0.125, 0.064], [0.23, 0.064], [0.23, 0.02], [0.17, 0.02], [0.15, 0.0]], 0.054, [[0.135, 0.032], [0.215, 0.032], [0.215, 0.05], [0.145, 0.05]]);
    both(q => { bolt5(q * 0.0275, 0.032, -0.078); bolt5(q * 0.027, 0.01, 0.07); B.add('glow', box(0.046, 0.003, 0.06), 0, 0.041, -0.18, { color: accent }); });
  } else if (M5) { // 丸みのある一体の外装と、放熱の溝
    plate([[-0.092, 0.02], [-0.096, 0.056], [-0.07, 0.082], [0.02, 0.086], [0.1, 0.08], [0.13, 0.066], [0.23, 0.066], [0.232, 0.018], [0.16, 0.016], [0.13, -0.004], [0.04, -0.004], [0.0, 0.016]], 0.056, null); both(q => { for (let i = 0; i < 5; i++) B.add('poly', box(0.003, 0.03, 0.006), q * 0.0275, 0.05, 0.062 - i * 0.012, { rx: 0.3 }); bolt5(q * 0.028, 0.008, 0.115); });
  } else if (S) { // 下半分だけの外装。左に予備の弾を並べる
    plate([[-0.092, 0.018], [-0.092, 0.05], [-0.07, 0.06], [0.23, 0.06], [0.23, 0.014], [0.16, 0.014], [0.14, -0.004], [0.03, -0.004], [0.0, 0.016]], 0.055); B.add('steel', side([[-0.07, 0.06], [-0.058, 0.084], [0.225, 0.084], [0.23, 0.06]], 0.046, 0.004, null, 0.005));
    B.add('poly', box(0.006, 0.026, 0.1), -0.03, 0.05, -0.155); for (let i = 0; i < 4; i++) { const z = -0.118 - i * 0.0245; B.add('shell', new THREE.CylinderGeometry(0.0098, 0.0098, 0.036, 14), -0.039, 0.058, z, { color: 0xe8442a }); B.add('steel', new THREE.CylinderGeometry(0.0104, 0.0104, 0.013, 14), -0.039, 0.036, z, { color: 0xffd890 }); B.add('shell', new THREE.CylinderGeometry(0.0074, 0.0098, 0.004, 14), -0.039, 0.078, z, { color: 0xa83420 }); } both(q => bolt5(q * 0.0275, 0.032, -0.072));
  } else if (N) { // 大きく肉を抜いた、細長い外装
    plate([[-0.092, 0.024], [-0.092, 0.05], [-0.066, 0.066], [0.1, 0.066], [0.12, 0.076], [0.23, 0.076], [0.23, 0.01], [0.17, 0.004], [0.15, -0.012], [0.05, -0.012], [0.02, 0.006], [0.0, 0.02]], 0.052, [[0.05, 0.006], [0.14, 0.006], [0.158, 0.02], [0.215, 0.026], [0.215, 0.05], [0.125, 0.05], [0.1, 0.036], [0.05, 0.03]]);
    both(q => { bolt5(q * 0.0262, 0.036, -0.07); bolt5(q * 0.0262, 0.05, 0.06); B.add('steel', box(0.004, 0.004, 0.13), q * 0.0225, 0.022, -0.12, { rx: -0.16 }); B.add('glow', box(0.0525, 0.003, 0.05), 0, 0.058, -0.045, { color: accent }); });
  } else if (H) { // 厚い上ぶたと、左から入る弾の帯
    plate([[-0.092, 0.016], [-0.092, 0.052], [-0.074, 0.062], [0.23, 0.062], [0.23, 0.008], [0.16, 0.008], [0.14, -0.008], [0.03, -0.008], [0.0, 0.014]], 0.06); B.add('shell', side([[-0.04, 0.064], [-0.03, 0.0865], [0.2, 0.0865], [0.226, 0.064]], 0.05, 0.005, null, 0.006), 0, 0, 0, c); both(q => { for (let i = 0; i < 4; i++) B.add('poly', box(0.003, 0.012, 0.022), q * 0.026, 0.0745, -0.01 - i * 0.036, { rx: 0.4 }); bolt5(q * 0.0302, 0.034, -0.072); bolt5(q * 0.0302, 0.002, 0.1); });
    B.add('poly', box(0.014, 0.03, 0.075), -0.034, 0.045, -0.108);
  } else { // 上下2段の細い外装。間に光る蓄電筒を通す
    plate([[-0.092, 0.05], [-0.092, 0.062], [-0.068, 0.083], [0.11, 0.083], [0.13, 0.068], [0.23, 0.068], [0.23, 0.054], [0.02, 0.054], [0.0, 0.05]], 0.055); plate([[-0.092, 0.02], [-0.092, 0.036], [0.02, 0.036], [0.05, 0.03], [0.23, 0.03], [0.23, 0.016], [0.17, 0.016], [0.15, -0.002], [0.03, -0.002], [0.0, 0.02]], 0.055);
    B.add('glow', cyl(0.0085, 0.0085, 0.16, 12), -0.0165, 0.042, -0.13, { color: accent }); for (let i = 0; i < 5; i++) B.add('steel', cyl(0.0112, 0.0112, 0.008, 14), -0.0165, 0.042, -0.062 - i * 0.034); both(q => { bolt5(q * 0.0275, 0.028, -0.075); bolt5(q * 0.0275, 0.009, 0.06); });
  }
  // ハンドガード
  const wide = S ? 0.066 : H ? 0.07 : N ? 0.05 : 0.056, fins = Math.floor((E - 0.285) / 0.043), slot = (E - 0.3) / 2;
  plate([[0.235, 0.012], [0.235, 0.07], [0.25, 0.082], [E - 0.02, 0.082], [E, 0.068], [E, 0.034], [E - 0.04, 0.012]], wide); B.add('poly', side([[0.24, 0.0], [0.24, 0.02], [E - 0.04, 0.02], [E - 0.06, 0.0]], 0.046, 0.004, null, 0.005), 0, 0, 0, dk); if (!lite) for (let f = 0.262; f < E - 0.07; f += 0.02) B.add('poly', box(0.05, 0.006, 0.009), 0, 0.003, -f);
  both(q => {
    if (S) for (let i = 0; i < 6; i++) B.add('poly', box(0.004, 0.05, 0.008), q * wide * 0.5, 0.046, -0.262 - i * 0.024); // 前後に動かす握りの溝
    else for (let i = 0; i < fins; i++) { B.add('poly', box(0.004, 0.015, 0.032), q * wide * 0.49, 0.056, -0.275 - i * 0.043, { rx: 0.35 }); if (T || R || N || H) B.add('steel', box(0.0046, 0.002, 0.03), q * wide * 0.49, 0.0478, -0.272 - i * 0.043, { rx: 0.35 }); }
    B.add('glow', box(0.003, 0.005, E - 0.29), q * wide * 0.508, 0.026, -(0.25 + E) / 2 + 0.01, { color: accent }); B.add('steel', new THREE.CylinderGeometry(0.006, 0.006, 0.062, 12), 0, 0.012, q > 0 ? -0.02 : -0.19, { rz: Math.PI / 2 }); B.add('glow', box(0.003, 0.01, 0.01), q * 0.0285, 0.058, -0.012, { color: OR }); bolt5(q * wide * 0.5, 0.07, 0.258, 0.0036); bolt5(q * wide * 0.5, 0.07, E - 0.02, 0.0036);
    B.add('poly', side([[-0.006, 0.0], [-0.004, 0.012], [0.03, 0.01], [0.032, 0.002]], 0.006, 0.0015, null, 0.003), q * 0.0295, 0.004, 0.02); // 安全装置のつまみ
  });
  B.add('poly', new THREE.BoxGeometry(0.047, 0.027, 0.006), -0.0336, 0.056, 0.0082, { ry: -Math.PI / 2 + 0.55, edge: 1 }); // 残弾の画面の枠
  const L = K0.row * 64, tx = { rifle: [0.0281, 0.05, -0.058, 0.04], scatter: [0.0281, 0.0345, -0.05, 0.036], smg: [0.0286, 0.0135, 0.07, 0.036], burst: [0.0281, 0.0278, -0.035, 0.027], sniper: [0.0266, 0.05, -0.05, 0.03], lmg: [0.0306, 0.038, -0.035, 0.042] }[type]; both(q => {
    mark(q, tx[0], tx[1], tx[2], tx[3], tx[3] / 2, [0, L, 128, L + 64]); mark(q, wide / 2 + 0.0006, 0.066, E - 0.055, 0.03, 0.009, [326, 42, 412, 82]); mark(q, 0.0275, S ? 0.0 + 0.008 : 0.012, 0.125, 0.034, 0.0085, [266, 94, 346, 126]);
    mark(q, 0.0281, 0.045, -0.045, 0.06, 0.03, [266, 138, 500, 246]); if (!S) mark(q, 0.0275, 0.026, 0.2, 0.05, 0.0065, [290, 2, 470, 26]); else mark(q, 0.0281, 0.04, 0.205, 0.04, 0.0065, [290, 2, 470, 26]); mark(q, wide / 2 + 0.0006, 0.045, E - 0.05, 0.07, 0.03, [266, 138, 500, 246]);
  });
  // 銃身と銃口
  const hole = (x, y, rad) => B.add('poly', cyl(rad, rad, 0.004), x, y, -K0.tip + 0.0105, { color: 0x000000 });
  const pipe = (x, y, rad, from = E - 0.01) => B.add('steel', cyl(rad, rad, K0.tip - 0.012 - from), x, y, -(from + K0.tip - 0.012) / 2);
  if (S) { // 横並びの太い2本の銃身
    for (const x of [-0.0175, 0.0175]) { pipe(x, 0.052, 0.0165); B.add('poly', cyl(0.02, 0.02, 0.03, 14), x, 0.052, -K0.tip + 0.028); hole(x, 0.052, 0.0135); }
    B.add('poly', box(0.05, 0.016, 0.1), 0, 0.03, -E - 0.045); B.add('glow', box(0.04, 0.004, 0.02), 0, 0.074, -E - 0.06, { color: accent });
  } else if (M5) { // 太い消音器
    B.add('poly', cyl(0.026, 0.026, K0.tip - E - 0.02, 10), 0, 0.05, -(E + K0.tip) / 2); for (let i = 0; i < 3; i++) B.add('steel', cyl(0.0272, 0.0272, 0.006, 10), 0, 0.05, -E - 0.045 - i * 0.045); hole(0, 0.05, 0.011);
    B.add('poly', side([[0.27, 0.005], [0.31, 0.005], [0.306, -0.075], [0.28, -0.078]], 0.028, 0.005, null, 0.006)); // 前の握り
  } else if (N) { // 長い銃身。先に大きな制退器、下に畳んだ二脚
    pipe(0, 0.05, 0.0125); B.add('steel', cyl(0.0185, 0.0185, 0.03, 12), 0, 0.05, -E - 0.014); if (!lite) for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; B.add('poly', box(0.004, 0.0016, 0.26), Math.cos(t) * 0.0122, 0.05 + Math.sin(t) * 0.0122, -E - 0.2, { rz: t + Math.PI / 2 }); }
    B.add('poly', side([[-0.055, -0.016], [-0.045, 0.019], [0.045, 0.019], [0.055, 0.012], [0.055, -0.012], [0.045, -0.019]], 0.05, 0.005, [[-0.03, -0.009], [-0.03, 0.009], [-0.008, 0.009], [-0.008, -0.009]]), 0, 0.05, -K0.tip + 0.056); both(q => { for (let i = 0; i < 2; i++) B.add('steel', box(0.003, 0.024, 0.01), q * 0.0255, 0.05, -K0.tip + 0.035 + i * 0.028, { rx: 0.35 }); }); hole(0, 0.05, 0.0115);
    both(q => { B.add('steel', cyl(0.0055, 0.0055, 0.24, 10), q * 0.017, 0.008, -E - 0.07); B.add('poly', cyl(0.0085, 0.0085, 0.05, 10), q * 0.017, 0.008, -E - 0.2); }); B.add('poly', box(0.05, 0.022, 0.03), 0, 0.016, -E + 0.035); B.add('glow', box(0.052, 0.004, 0.008), 0, 0.05, -E - 0.032, { color: accent });
  } else if (H) { // 穴の並んだ太い筒で銃身を冷やす
    pipe(0, 0.05, 0.013); const l = K0.tip - E - 0.12, z = -E - l / 2; B.add('poly', facet(0.027, 0.027, l, 8), 0, 0.05, z, { rx: Math.PI / 2, ry: 0 }); const n = Math.floor(l / 0.04); for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { if (lite && k % 2) continue; const t = (k + 0.5) / 8 * Math.PI * 2; B.add('steel', box(0.0105, 0.002, 0.024), Math.cos(t) * 0.0252, 0.05 + Math.sin(t) * 0.0252, -E - 0.024 - i * 0.04, { rz: t + Math.PI / 2, color: 0x5a6070 }); }
    for (const q of [0.006, l - 0.004]) B.add('steel', cyl(0.0292, 0.0292, 0.01, 8), 0, 0.05, -E - q); B.add('poly', cyl(0.016, 0.024, 0.07, 10), 0, 0.05, -K0.tip + 0.047); hole(0, 0.05, 0.0115); B.add('glow', cyl(0.0296, 0.0296, 0.004, 8), 0, 0.05, -E - l / 2, { color: accent });
    both(q => { B.add('steel', cyl(0.006, 0.006, 0.2, 10), q * 0.02, 0.004, -E - 0.06); B.add('poly', box(0.014, 0.01, 0.03), q * 0.02, 0.002, -E - 0.165); }); B.add('poly', box(0.056, 0.024, 0.03), 0, 0.012, -E + 0.03);
  } else {
    pipe(0, 0.05, T ? 0.0095 : 0.011); B.add('steel', cyl(0.016, 0.016, 0.02), 0, 0.05, -E - 0.01);
    B.add('poly', cyl(0.019, 0.021, 0.085, 8), 0, 0.05, -K0.tip + 0.055); for (let i = 0; i < 3; i++) B.add('steel', box(0.044, 0.007, 0.009), 0, 0.05, -K0.tip + 0.08 - i * 0.021); hole(0, 0.05, 0.0095);
    if (T) { both(q => B.add('steel', cyl(0.0035, 0.0035, 0.2, 8), q * 0.017, 0.066, -E - 0.08)); B.add('poly', box(0.046, 0.03, 0.022), 0, 0.055, -E - 0.17); B.add('glow', box(0.05, 0.005, 0.008), 0, 0.055, -E - 0.17, { color: accent }); }
  }
  // 上部レール。角を落とした歯を並べる
  B.add('poly', box(0.02, 0.008, E + 0.05), 0, 0.087, -(E - 0.11) / 2); if (lite) for (let i = 0; i < Math.floor((E + 0.05) / 0.04); i++) B.add('poly', box(0.026, 0.006, 0.022), 0, 0.0935, 0.065 - i * 0.04); else for (let i = 0; i < Math.floor((E + 0.05) / 0.02); i++) B.add('poly', side([[-0.0055, 0], [-0.0055, 0.004], [-0.004, 0.0062], [0.004, 0.0062], [0.0055, 0.004], [0.0055, 0]], 0.026, 0.0018), 0, 0.0905, 0.07 - i * 0.02, { edge: 1.3 });
  // 銃床は別部品。自分視点では肩の後ろに隠れるので表示しない
  const Q = new Bag();
  Q.add('steel', cyl(0.014, 0.014, 0.12), 0, 0.05, 0.14);
  Q.add('shell', side([[-0.14, 0.075], [-0.31, 0.078], [-0.325, 0.07], [-0.33, -0.05], [-0.315, -0.058], [-0.285, -0.052], [-0.2, 0.0], [-0.14, 0.015]], 0.042, 0.005, [[-0.19, 0.022], [-0.29, -0.022], [-0.29, 0.03], [-0.2, 0.034]]), 0, 0, 0, c); Q.add('poly', side([[-0.326, 0.077], [-0.342, 0.072], [-0.346, -0.05], [-0.33, -0.058]], 0.044, 0.004));
  if (N) { Q.add('shell', side([[-0.16, 0.078], [-0.17, 0.094], [-0.26, 0.094], [-0.27, 0.078]], 0.034, 0.005, null, 0.006), 0, 0, 0, c); Q.add('poly', side([[-0.3, -0.05], [-0.312, -0.09], [-0.326, -0.09], [-0.328, -0.05]], 0.022, 0.003)); } // 頬を当てる台と、後ろの足
  const stock = mesh(Q); G.add(stock);
  // グリップ、用心金
  B.add('poly', side([[0.01, -0.005], [-0.045, -0.005], [-0.082, -0.1], [-0.078, -0.112], [-0.032, -0.118], [-0.018, -0.06]], 0.034, 0.007, null, 0.01), 0, 0, 0, dk); B.add('poly', side([[-0.005, -0.012], [0.062, -0.018], [0.058, -0.052], [0.045, -0.058], [0.0, -0.05]], 0.014, 0.002, [[0.004, -0.02], [0.006, -0.043], [0.044, -0.05], [0.052, -0.046], [0.054, -0.024]])); B.add('steel', side([[0.018, -0.015], [0.027, -0.015], [0.026, -0.04], [0.02, -0.042]], 0.008, 0.001));
  // 光学照準器: 枠・台座・つまみ。のぞく穴の大きさはどれもほぼ同じ
  if (N) scopeTube(B, accent, lite, dk); else {
  const fr = new THREE.Shape(), ho = new THREE.Path(), rr = (p, w, h, r) => { p.moveTo(-w + r, -h); p.lineTo(w - r, -h); p.quadraticCurveTo(w, -h, w, -h + r); p.lineTo(w, h - r); p.quadraticCurveTo(w, h, w - r, h); p.lineTo(-w + r, h); p.quadraticCurveTo(-w, h, -w, h - r); p.lineTo(-w, -h + r); p.quadraticCurveTo(-w, -h, -w + r, -h); };
  const ngon = (p, r, n, t0 = 0) => { for (let i = 0; i <= n; i++) { const t = t0 + i / n * Math.PI * 2; p[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r, Math.sin(t) * r); } }, len = T ? 0.1 : 0.05;
  if (M5) { ngon(fr, 0.0265, 28); ngon(ho, 0.0225, 28); } else if (T) { ngon(fr, 0.0285, 8, Math.PI / 8); ngon(ho, 0.0238, 8, Math.PI / 8); } else if (S) { rr(fr, 0.0275, 0.021, 0.003); rr(ho, 0.0238, 0.0175, 0.002); } else { rr(fr, 0.0265, 0.0225, 0.008); rr(ho, 0.0225, 0.0185, 0.006); }
  fr.holes.push(ho); const scope = new THREE.ExtrudeGeometry(fr, { depth: len, bevelSize: 0.0016, bevelThickness: 0.0016, bevelSegments: 1 }); B.add('poly', scope, 0, SIGHT_Y, -0.05 - len); both(q => B.add('poly', box(0.003, 0.012, len * 0.6), q * 0.0275, SIGHT_Y, -0.05 - len / 2)); B.add('glow', box(0.008, 0.0016, 0.004), 0, SIGHT_Y + (M5 ? 0.0278 : T ? 0.0282 : S ? 0.0228 : 0.0243), -0.058, { color: accent });
  B.add('poly', side([[0.03, 0], [0.036, 0.016], [0.114, 0.016], [0.12, 0]], 0.036, 0.003), 0, 0.0965, 0, dk); both(q => B.add('steel', new THREE.CylinderGeometry(0.0075, 0.0075, 0.008, 14), q * 0.02, 0.104, -0.06, { rz: Math.PI / 2 })); B.add('steel', new THREE.CylinderGeometry(0.0065, 0.0075, 0.008, 12), 0.03, SIGHT_Y, -0.075, { rz: Math.PI / 2 });
  }
  G.add(mesh(B));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.044, M5 || T ? 0.044 : 0.035), new THREE.MeshStandardMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0.4, depthWrite: false })); glass.position.set(0, SIGHT_Y, -0.085); if (M5 || T) { glass.geometry.dispose(); glass.geometry = new THREE.CircleGeometry(0.0232, 24); } glass.visible = !N; G.add(glass);
  const M = new Bag(); // 弾倉
  if (type === 'scatter') { // ドラム弾倉
    M.add('poly', side([[0.075, 0.0], [0.14, 0.0], [0.14, -0.05], [0.075, -0.05]], 0.034, 0.003)); M.add('poly', new THREE.CylinderGeometry(0.062, 0.062, 0.064, 28), 0, -0.098, -0.108, { rz: Math.PI / 2 }); M.add('steel', new THREE.CylinderGeometry(0.03, 0.03, 0.07, 20), 0, -0.098, -0.108, { rz: Math.PI / 2 });
    for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; M.add('glow', box(0.0665, 0.01, 0.01), 0, -0.098 + Math.sin(t) * 0.045, -0.108 + Math.cos(t) * 0.045, { color: OR }); }
  } else if (type === 'smg') { // まっすぐ長い弾倉
    M.add('poly', side([[0.085, 0.0], [0.135, 0.0], [0.143, -0.195], [0.095, -0.2]], 0.028, 0.003)); M.add('glow', side([[0.108, -0.03], [0.116, -0.03], [0.124, -0.18], [0.116, -0.18]], 0.0295, 0.0005), 0, 0, 0, { color: OR });
  } else if (N) { // 5発だけの小さな弾倉
    M.add('poly', side([[0.07, 0.0], [0.142, 0.0], [0.15, -0.07], [0.08, -0.082]], 0.03, 0.004, null, 0.005)); M.add('steel', side([[0.078, -0.078], [0.152, -0.066], [0.154, -0.076], [0.08, -0.089]], 0.035, 0.002)); for (let i = 0; i < 3; i++) M.add('glow', box(0.0315, 0.004, 0.03), 0, -0.02 - i * 0.017, -0.11 - i * 0.003, { color: OR });
  } else if (H) { // 弾の帯が入った箱
    for (let i = 0; i < (lite ? 4 : 8); i++) { const t = i / (lite ? 3 : 7), x = -0.036 - Math.sin(t * 2.5) * 0.036, y = 0.08 - t * 0.115; M.add('steel', cyl(0.0062, 0.0062, 0.05, 10), x, y, -0.108, { color: 0xffd890 }); M.add('steel', cyl(0.0022, 0.0055, 0.018, 10), x, y, -0.142, { color: 0xff9a5a }); M.add('poly', box(0.01, 0.0135, 0.012), x, y, -0.1, { rz: t * 1.6 }); } // 箱と一緒に外れる弾の帯
    M.add('poly', side([[0.05, 0.005], [0.168, 0.005], [0.172, -0.09], [0.16, -0.106], [0.062, -0.106], [0.05, -0.09]], 0.086, 0.006, null, 0.008), -0.014, -0.012, 0); M.add('shell', side([[0.066, -0.012], [0.154, -0.012], [0.156, -0.08], [0.066, -0.08]], 0.0885, 0.003, null, 0.006), -0.014, -0.012, 0, { color: K0.shell, edge: 0.6 }); both(q => { for (let i = 0; i < 3; i++) M.add('poly', box(0.003, 0.04, 0.007), -0.014 + q * 0.0445, -0.058, -0.086 - i * 0.024); M.add('glow', box(0.002, 0.006, 0.07), -0.014 + q * 0.0445, -0.03, -0.11, { color: OR }); });
  } else {
    M.add('poly', side([[0.068, 0.0], [0.145, 0.0], [0.158, -0.09], [0.178, -0.15], [0.108, -0.162], [0.085, -0.09]], 0.032, 0.004)); M.add('glow', side([[0.118, -0.03], [0.128, -0.03], [0.15, -0.13], [0.14, -0.132]], 0.0335, 0.0005), 0, 0, 0, { color: OR }); M.add('steel', side([[0.104, -0.158], [0.184, -0.146], [0.186, -0.156], [0.106, -0.169]], 0.037, 0.002));
  }
  const mag = mesh(M); mag.position.y = -0.03; G.add(mag);
  const K = new Bag(); if (N) { K.add('steel', cyl(0.011, 0.011, 0.1, 14), 0.012, 0.072, -0.02); K.add('steel', new THREE.CylinderGeometry(0.0045, 0.0055, 0.05, 12), 0.045, 0.058, 0.004, { rz: 1.15 }); K.add('poly', new THREE.SphereGeometry(0.0115, 16, 12), 0.07, 0.047, 0.004); } else { K.add('steel', box(0.012, 0.018, 0.06), 0.027, 0.069, -0.16); K.add('steel', box(0.022, 0.01, 0.012), 0.04, 0.069, -0.14); } const bolt = mesh(K); G.add(bolt);
  return { group: G, mag, bolt, stock, left: K0.left, muzzle: new THREE.Vector3(0, 0.05, -K0.tip), eject: new THREE.Vector3(0.035, 0.07, -0.16) };
}

// 長い筒のスコープ。後ろが接眼、前が対物
export const LENS = new THREE.Vector3(0, SIGHT_Y, -0.222);
function scopeTube(B, accent, lite, dk) {
  const n = lite ? 12 : 28, y = SIGHT_Y, tube = (m, a, b, l, z, o) => B.add(m, cyl(a, b, l, n), 0, y, z, o);
  tube('poly', 0.0165, 0.0165, 0.2, -0.085); tube('poly', 0.0165, 0.0235, 0.03, 0.012); tube('poly', 0.0245, 0.0245, 0.05, 0.05); tube('poly', 0.029, 0.0165, 0.04, -0.165); tube('poly', 0.029, 0.029, 0.045, -0.2);
  tube('steel', 0.0252, 0.0252, 0.005, 0.073); tube('steel', 0.0298, 0.0298, 0.005, -0.22); tube('glow', 0.0169, 0.0169, 0.003, -0.02, { color: accent }); tube('poly', 0.0205, 0.0205, 0.002, 0.0752, { color: 0x05070c }); tube('glow', 0.0255, 0.0255, 0.001, -0.2225, { color: 0x1b4a66 });
  for (const z of [-0.03, -0.135]) { B.add('poly', side([[-0.011, 0], [-0.008, 0.03], [0.008, 0.03], [0.011, 0]], 0.03, 0.003), 0, 0.096, z, dk); tube('steel', 0.0188, 0.0188, 0.014, z); } // 台座
  B.add('poly', new THREE.CylinderGeometry(0.0105, 0.012, 0.022, 14), 0, y + 0.024, -0.083); B.add('poly', new THREE.CylinderGeometry(0.0105, 0.012, 0.02, 14), 0.024, y, -0.083, { rz: -Math.PI / 2 }); B.add('steel', new THREE.CylinderGeometry(0.0108, 0.0108, 0.003, 14), 0, y + 0.033, -0.083);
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
  const S = SLIM[type + team] ||= (() => { const r = buildGun(type, team, true), q = { body: slimGeo(r.group, r.mag), mag: slimGeo(r.mag), at: r.mag.position.clone(), r: { left: r.left, muzzle: r.muzzle, eject: r.eject } }; r.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); return q; })();
  const G = new THREE.Group(), mk = g => { const m = new THREE.Mesh(g, slimMat ||= slimMaterial()); m.userData.keep = true; return m; }, mag = mk(S.mag); mag.position.copy(S.at); G.add(mk(S.body), mag); return { group: G, mag, ...S.r };
}
