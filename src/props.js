// 小物の形を props-data.js から取り出す。頂点に色が付いているので、画像は要らない。
// 当たり判定は持たない。人の背に隠れる物や、歩く所をふさぐ物を置かないこと（tests/props.test.js で調べる）。
import * as THREE from 'three';
import { PROPS } from './props-data.js';

const made = new Map();
// 底の中心が原点。正面は +z
export function prop(name) {
  if (made.has(name)) return made.get(name);
  const { size, v, t, d } = PROPS[name], b = Uint8Array.from(atob(d), c => c.charCodeAt(0)), D = new DataView(b.buffer), P = new Float32Array(v * 3), N = new Float32Array(v * 3), C = new Float32Array(v * 3), I = new Uint16Array(t * 3), c = new THREE.Color();
  for (let i = 0; i < v; i++) {
    for (let k = 0; k < 3; k++) { P[i * 3 + k] = (D.getUint16(i * 6 + k * 2, true) / 65535 - (k === 1 ? 0 : 0.5)) * size[k]; N[i * 3 + k] = D.getInt8(v * 6 + i * 3 + k) / 127; }
    c.setRGB(b[v * 9 + i * 3] / 255, b[v * 9 + i * 3 + 1] / 255, b[v * 9 + i * 3 + 2] / 255, THREE.SRGBColorSpace).toArray(C, i * 3);
  }
  for (let i = 0; i < I.length; i++) I[i] = D.getUint16(v * 12 + i * 2, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(v * 2), 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
  made.set(name, g); return g;
}

// 置き場所 [名前, x, 床の高さ, z, 向き]。180度回した所にも同じ物を置くので、両チームの条件はそろう。
// 人の中心が入れない壁ぎわ（奥行き40cmほど）か、頭より上にだけ置く。
const H = Math.PI / 2, IN = -H; // IN = x が正の壁ぎわで、内側を向く
export const PLACES = {
  station: [
    // 歩道橋の下と、店の並びの足もと
    ['cabinet', 24.74, 0, 10.4, IN], ['bin', 24.66, 0, 11.5, IN + 0.3], ['bag', 24.68, 0, 12.15, 0.4], ['bag', 24.72, 0, 12.7, 2.1], ['bag', 24.66, 0.34, 12.42, 3.9],
    ['lpg', 24.74, 0, 2.3, 0.5], ['lpg', 24.74, 0, 2.82, 1.9], ['carton', 24.7, 0, 3.6, 0.1], ['carton', 24.71, 0.36, 3.66, -0.25], ['tub', 24.66, 0, 4.4, IN],
    ['carton', 24.7, 0, -4.6, H + 0.1], ['tub', 24.66, 0, -5.4, IN], ['tub', 24.68, 0.43, -5.37, IN + 0.12], ['exting', 24.74, 0, -6.4, IN],
    ['cabinet', 24.74, 0, -12.4, IN], ['bag', 24.7, 0, -11.4, 1.2], ['bin', 24.66, 0, -13.5, IN - 0.4],
    ['bin', 24.66, 0, 26.4, IN], ['bag', 24.7, 0, 27.05, 0.2], ['bag', 24.72, 0, 27.55, 2.8], ['lpg', 24.74, 0, 31.6, 0], ['lpg', 24.74, 0, 32.1, 2.2], ['carton', 24.7, 0, 32.9, 0.15],
    ['bag', 24.7, 0, -25.2, 0.8], ['bag', 24.72, 0, -25.75, 2.5], ['carton', 24.7, 0, -29.3, -0.1], ['carton', 24.7, 0, -29.9, 0.2], ['carton', 24.7, 0.36, -29.6, 0.5], ['cabinet', 24.74, 0, -32.2, IN],
    // 端の壁
    ['cabinet', -7.4, 0, 37.74, Math.PI], ['bin', -6.4, 0, 37.66, 2.8], ['bag', -5.8, 0, 37.7, 1], ['tub', 7.6, 0, 37.66, 0], ['carton', 8.4, 0, 37.7, H], ['carton', 7.7, 0.43, 37.7, H + 0.2],
    // 屋台の裏と、自動販売機の横
    ['lpg', -14.9, 0, 29.44, 0.3], ['lpg', -14.4, 0, 29.44, 1.4], ['tub', -13.5, 0, 29.5, 0], ['carton', -13.5, 0.43, 29.48, H], ['bin', -10.42, 0, 9.05, H],
    // 歩道橋の柱の監視カメラ
    ['camera', 18.98, 2.06, 5, IN], ['camera', 18.98, 2.06, -15, IN],
  ],
  sea: [
    // 手すりの救命浮き輪
    ...[-22, -9, 3.5, 24].map(z => ['ring', 28.3, 0.24, z, IN]), ...[-19, 7].map(x => ['ring', x, 0.24, 33.3, Math.PI]),
    // 制御棟の中
    ['exting', -23.3, 0, 13.4, Math.PI], ['tub', -17.05, 0, 13.26, Math.PI], ['carton', -17.05, 0.43, 13.28, H + 0.1], ['tools', -20.64, 0, 9.3, H], ['tub', -20.46, 0, 10.3, H],
    ['carton', -21.48, 0, 9.4, 0.1], ['carton', -21.47, 0, 10, -0.1], ['carton', -21.47, 0.36, 9.7, 0.2],
    // 制御棟の外
    ['cabinet', -15.74, 0, 4, H], ['cabinet', -15.74, 0, 11.6, H], ['exting', -15.78, 0, 12.5, H], ['camera', -27, 2.42, 1.76, Math.PI], ['camera', -15.76, 2.42, 13.2, H],
    // タンクとコンテナのわき
    ['barrel', -20.43, 0, 18.3, 0.4], ['barrel', -20.43, 0, 19, 2], ['jerry', -20.3, 0, 19.66, H], ['barrel', 22.6, 0, 3.37, 1], ['barrel', 23.28, 0, 3.37, 2.6], ['jerry', 21.9, 0, 3.52, Math.PI], ['jerry', 21.48, 0, 3.52, 3.3],
    ['barrel', 23.96, 0, 20.6, 0.7], ['barrel', 23.96, 0, 21.28, 3], ['tub', 19.2, 0, 14.12, 0], ['tools', 18.4, 0, 14, 0.2],
    ['exting', 3, 0, 25, 0], ['tub', -3.6, 0, 25.14, 0], ['carton', -3.6, 0.43, 25.1, H], ['barrel', -14.64, 0, 27.4, 0],
  ],
};
// 置き場所のとおりに並べる。1ステージ分が1回の描画にまとまる
export function furnish(bag, id) {
  for (const [name, x, y, z, ry] of PLACES[id] || []) for (const s of [1, -1]) bag.add('prop', prop(name), x * s, y, z * s, { ry: s > 0 ? ry : ry + Math.PI });
}
