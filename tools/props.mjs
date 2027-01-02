// 小物のモデル（GLB）を、ゲームに入れる軽い形へ変える。ゲームの動作には不要で、モデルを足すときだけ使う。
//   準備: 別のフォルダーで npm i @gltf-transform/core @gltf-transform/extensions meshoptimizer sharp
//   実行: node props.mjs <GLBのあるフォルダー> <書き出す src/props-data.js>   （準備したフォルダーに置いて動かす）
// 形は meshoptimizer で数百の三角形に減らし、画像の色と細かい影は頂点の色に焼き込む。画像ファイルは残らない。
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier as S } from 'meshoptimizer';
import sharp from 'sharp';

// 名前: [元のモデル, 仕上がりの高さ(m), 三角形の数の目安, 明るさ]
const LIST = {
  bin: ['metal-garbage-can', 0.86, 420, 1.25], bag: ['trash-bag', 0.56, 260, 1.6], carton: ['worn-cardboard-box', 0.36, 300, 1.1], cabinet: ['green-utility-box', 1.12, 300, 1.15],
  camera: ['mounted-security-camera', 0.24, 300, 1.1], exting: ['red-fire-extinguisher', 0.66, 460, 1.15], lpg: ['small-lpg-cylinder', 0.72, 340, 1.2], tub: ['plastic-storage-bin', 0.43, 260, 1.3],
  barrel: ['blue-steel-barrel', 0.93, 300, 1.15], ring: ['weathered-red-lifebuoy', 0.76, 620, 1.1], buoy: ['lateral-sea-marker-buoy', 6.2, 900, 1.05], jerry: ['red-metal-jerrycan', 0.47, 320, 1.15], tools: ['olive-metal-toolbox', 0.3, 340, 1.2],
};
const [, , dir, out] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
await Promise.all([S.ready, MeshoptDecoder.ready]);
const pixels = async t => { if (!t) return null; const { data, info } = await sharp(Buffer.from(t.getImage())).blur(1.2).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; };
const read = (t, u, v, c) => { const x = Math.min(t.w - 1, Math.floor((u - Math.floor(u)) * t.w)), y = Math.min(t.h - 1, Math.floor((v - Math.floor(v)) * t.h)); return t.d[(y * t.w + x) * 4 + c] / 255; };
const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4, srgb = c => c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;

const all = {};
for (const [name, [file, height, goal, bright]] of Object.entries(LIST)) {
  const doc = await io.read(path.join(dir, file + '.glb')), P = [], N = [], C = [], I = [], key = new Map();
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue; const M = node.getWorldMatrix();
    for (const prim of node.getMesh().listPrimitives()) {
      const a = k => prim.getAttribute(k), pos = a('POSITION'), nor = a('NORMAL'), uv = a('TEXCOORD_0'), mat = prim.getMaterial(), map = await pixels(mat?.getBaseColorTexture()), ao = await pixels(mat?.getOcclusionTexture()), f = mat?.getBaseColorFactor() || [1, 1, 1, 1], to = [], p = [], n = [], t = [];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, p); nor.getElement(i, n); uv?.getElement(i, t);
        const q = [0, 1, 2].map(r => M[r] * p[0] + M[4 + r] * p[1] + M[8 + r] * p[2] + M[12 + r]), m = [0, 1, 2].map(r => M[r] * n[0] + M[4 + r] * n[1] + M[8 + r] * n[2]), L = Math.hypot(...m) || 1;
        const shade = ao && uv ? 0.35 + 0.65 * read(ao, ...t, 0) : 1, c = [0, 1, 2].map(k => Math.min(1, (map && uv ? lin(read(map, ...t, k)) : 1) * f[k] * shade * bright));
        // 画像の切れ目で分かれた点をつなぐ。向きが違う点（角）は分けたままにする
        const id = q.map(v => Math.round(v * 2e4)).join() + '/' + m.map(v => Math.round(v / L * 3)).join(); if (!key.has(id)) { key.set(id, P.length / 3); P.push(...q); N.push(...m.map(v => v / L)); C.push(...c); } to.push(key.get(id));
      }
      const idx = prim.getIndices(); for (let i = 0, k = idx ? idx.getCount() : pos.getCount(); i < k; i++) I.push(to[idx ? idx.getScalar(i) : i]);
    }
  }
  const pos = new Float32Array(P), at = new Float32Array(P.length * 2); for (let i = 0; i < P.length / 3; i++) for (let k = 0; k < 3; k++) { at[i * 6 + k] = N[i * 3 + k]; at[i * 6 + 3 + k] = srgb(C[i * 3 + k]); }
  let [idx, err] = S.simplifyWithAttributes(new Uint32Array(I), pos, 3, at, 6, [0.35, 0.35, 0.35, 0.5, 0.5, 0.5], null, goal * 3, 1, ['Prune', 'Permissive']);
  // 使っている点だけを残し、底の中心を原点にして高さをそろえる
  const use = new Map(), V = []; for (const i of idx) if (!use.has(i)) { use.set(i, V.length); V.push(i); } const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const i of V) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i * 3 + k]); hi[k] = Math.max(hi[k], pos[i * 3 + k]); }
  const s = height / (hi[1] - lo[1]), size = hi.map((h, k) => +((h - lo[k]) * s).toFixed(4)), nv = V.length, buf = Buffer.alloc(nv * 12 + idx.length * 2);
  V.forEach((i, j) => { for (let k = 0; k < 3; k++) { buf.writeUInt16LE(Math.round((pos[i * 3 + k] - lo[k]) / (hi[k] - lo[k]) * 65535), j * 6 + k * 2); buf.writeInt8(Math.round(N[i * 3 + k] * 127), nv * 6 + j * 3 + k); buf.writeUInt8(Math.round(srgb(C[i * 3 + k]) * 255), nv * 9 + j * 3 + k); } }); idx.forEach((i, j) => buf.writeUInt16LE(use.get(i), nv * 12 + j * 2));
  all[name] = { from: file, size, v: nv, t: idx.length / 3, d: buf.toString('base64') }; console.log(name.padEnd(8), `${I.length / 3} → ${idx.length / 3} 三角形`, `点 ${nv}`, size.join(' × '), 'ずれ', err.toFixed(3));
}
fs.writeFileSync(out, `// 小物の形と色。tools/props.mjs が作るので、手で直さない。元のモデルはすべて CC0（作者は README）。
export const PROPS = {\n${Object.entries(all).map(([k, v]) => `  ${k}: { from: '${v.from}', size: [${v.size}], v: ${v.v}, t: ${v.t}, d: '${v.d}' },`).join('\n')}\n};\n`);
console.log('大きさ', (fs.statSync(out).size / 1024).toFixed(0), 'KB');
