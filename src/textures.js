// 画像ファイルを使わず、質感をすべて canvas で描く。
import * as THREE from 'three';

let seed = 7;
export const reseed = n => { seed = n; }; // ここから先の乱数を決まった並びにする（誰が見ても同じ景色になる）
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

export function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h); return c;
}
// 画像の細かさ。軽い画質では縦横を半分にする。絵は元の大きさの座標のまま描ける
let K = 1; const kept = new Map();
export function texScale(k) { if (k === K) return false; K = k; for (const s of kept.values()) for (const n in s) s[n].dispose(); kept.clear(); return true; }
const art = (w, h, draw) => canvas(w * K, h * K, g => { g.scale(K, K); draw(g, w, h); });
// 同じ質感は、両方のステージと銃で使い回す
const keep = (id, f) => () => { if (!kept.has(id)) kept.set(id, f()); return { ...kept.get(id) }; };
export function tex(c, { srgb = false, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = K < 1 ? 2 : 8; return t;
}
const grey = v => `rgb(${v | 0},${v | 0},${v | 0})`;

// 高さの濃淡から法線マップを作る
function normalFrom(src, k = 2) {
  const w = src.width, h = src.height, s = src.getContext('2d').getImageData(0, 0, w, h).data;
  return canvas(w, h, g => {
    const im = g.createImageData(w, h), o = im.data, at = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      o[i] = (dx / l * 0.5 + 0.5) * 255; o[i + 1] = (-dy / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
}
// 継ぎ目なく並ぶ染み・汚れ
function blotches(g, w, h, n, r0, r1, col) {
  for (let i = 0; i < n; i++) {
    const x = rnd(0, w), y = rnd(0, h), r = rnd(r0, r1);
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      if (x + ox + r < 0 || x + ox - r > w || y + oy + r < 0 || y + oy - r > h) continue;
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}
function speckle(g, w, h, n, a) {
  for (let i = 0; i < n; i++) { g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 2.5), rnd(1, 2.5)); }
}
const set = (col, hgt, rough, k) => ({ map: tex(col, { srgb: true }), normalMap: tex(normalFrom(hgt, K < 1 ? k * 0.7 : k)), roughnessMap: tex(rough) });

// 神社の質感(shrine-tex.js)でも使う筆
export const brush = { art, set, blotches, speckle, grey, normalFrom, px: n => Math.round(n * K) };

// コンクリートの打ち放しパネル（1枚=4m）
export const concrete = keep('concrete', () => {
  const S = 512, holes = [[64, 64], [192, 64], [64, 192], [192, 192]];
  const seams = (g, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(0, 0, S, S); g.beginPath(); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.stroke(); };
  const each = f => { for (const [x, y] of holes) for (const a of [0, 256]) for (const b of [0, 256]) f(x + a, y + b); };
  const col = art(S, S, g => {
    g.fillStyle = '#85878d'; g.fillRect(0, 0, S, S);
    blotches(g, S, S, 40, 40, 150, 'rgba(40,44,56,0.16)'); blotches(g, S, S, 26, 30, 110, 'rgba(210,205,196,0.13)');
    for (let i = 0; i < 46; i++) { const x = rnd(0, S), l = rnd(60, 320), y = rnd() < 0.5 ? 0 : 256, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(22,26,36,0.3)'); gr.addColorStop(1, 'rgba(22,26,36,0)'); g.fillStyle = gr; g.fillRect(x, y, rnd(2, 12), l); }
    speckle(g, S, S, 5000, 0.07); seams(g, 'rgba(18,20,28,0.85)', 4);
    each((x, y) => { g.fillStyle = 'rgba(20,22,30,0.7)'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); });
  });
  const hgt = art(S, S, g => { g.fillStyle = grey(150); g.fillRect(0, 0, S, S); speckle(g, S, S, 9000, 0.06); seams(g, grey(30), 6); each((x, y) => { g.fillStyle = grey(40); g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }); });
  const ro = art(S, S, g => { g.fillStyle = grey(185); g.fillRect(0, 0, S, S); blotches(g, S, S, 30, 40, 150, 'rgba(60,60,60,0.35)'); speckle(g, S, S, 3000, 0.08); });
  return set(col, hgt, ro, 2.2);
});

// 塗装された金属板（1枚=2m）
export const panel = keep('panel', () => {
  const S = 512;
  const lines = (g, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.strokeRect(0, 0, S, S); g.beginPath(); g.moveTo(0, 340); g.lineTo(S, 340); g.moveTo(300, 340); g.lineTo(300, S); g.moveTo(40, 60); g.lineTo(190, 60); g.lineTo(220, 90); g.lineTo(220, 300); g.stroke(); };
  const bolts = (g, c) => { g.fillStyle = c; for (const [x, y] of [[18, 18], [494, 18], [18, 322], [494, 322], [18, 358], [494, 358], [18, 494], [282, 494], [318, 494], [494, 494]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } };
  const col = art(S, S, g => {
    g.fillStyle = '#c4c8d0'; g.fillRect(0, 0, S, S); blotches(g, S, S, 20, 60, 180, 'rgba(60,66,84,0.14)');
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? '30,34,44' : '240,244,255'},${rnd(0.05, 0.2)})`; g.lineWidth = rnd(0.5, 1.6); const x = rnd(0, S), y = rnd(0, S); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-60, 60), y + rnd(-18, 18)); g.stroke(); }
    for (let i = 0; i < 60; i++) { const gr = rnd(4, 20), x = rnd(0, S), y = rnd() < 0.5 ? 340 : 0; g.fillStyle = 'rgba(52,40,34,0.28)'; g.fillRect(x, y, gr, rnd(2, 8)); }
    lines(g, 'rgba(20,24,34,0.8)', 3); bolts(g, 'rgba(50,55,66,0.9)');
  });
  const hgt = art(S, S, g => { g.fillStyle = grey(140); g.fillRect(0, 0, S, S); lines(g, grey(30), 6); bolts(g, grey(220)); });
  const ro = art(S, S, g => { g.fillStyle = grey(115); g.fillRect(0, 0, S, S); blotches(g, S, S, 30, 30, 140, 'rgba(210,210,210,0.3)'); speckle(g, S, S, 2500, 0.1); });
  return set(col, hgt, ro, 2.6);
});

// 波板（コンテナ。1枚=2m）
export const corrugated = keep('corrugated', () => {
  const S = 512, N = 8;
  const wave = x => { const p = (x / S * N) % 1; return p < 0.35 ? 1 : p < 0.5 ? 1 - (p - 0.35) / 0.15 : p < 0.85 ? 0 : (p - 0.85) / 0.15; };
  const hgt = art(S, S, g => { for (let x = 0; x < S; x++) { g.fillStyle = grey(70 + wave(x) * 130); g.fillRect(x, 0, 1, S); } });
  const col = art(S, S, g => {
    for (let x = 0; x < S; x++) { g.fillStyle = grey(165 + wave(x) * 45); g.fillRect(x, 0, 1, S); }
    blotches(g, S, S, 24, 20, 120, 'rgba(70,46,34,0.22)'); speckle(g, S, S, 2600, 0.08);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(64,36,24,0.3)'; const x = rnd(0, S), y = rnd(0, S); g.fillRect(x, y, rnd(1, 4), rnd(20, 120)); }
  });
  const ro = art(S, S, g => { g.fillStyle = grey(130); g.fillRect(0, 0, S, S); blotches(g, S, S, 30, 20, 120, 'rgba(230,230,230,0.35)'); });
  return set(col, hgt, ro, 5);
});

// 石畳（1枚=4m）
export function paving() {
  const S = 1024, n = 8, c = S / n, tiles = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % 2 === 0 || rnd() < 0.5) tiles.push([x, y]);
  const col = art(S, S, g => {
    g.fillStyle = '#4b505c'; g.fillRect(0, 0, S, S);
    for (const [x, y] of tiles) { g.fillStyle = `rgba(${rnd() < 0.5 ? '20,22,32' : '150,150,160'},${rnd(0.03, 0.16)})`; g.fillRect(x * c, y * c, c, c); }
    blotches(g, S, S, 40, 50, 200, 'rgba(14,16,24,0.2)'); speckle(g, S, S, 16000, 0.07);
    g.strokeStyle = 'rgba(10,11,16,0.9)'; g.lineWidth = 5; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * c, 0); g.lineTo(i * c, S); g.moveTo(0, i * c); g.lineTo(S, i * c); g.stroke(); }
  });
  const hgt = art(S, S, g => {
    g.fillStyle = grey(150); g.fillRect(0, 0, S, S); for (const [x, y] of tiles) { g.fillStyle = grey(rnd(138, 164)); g.fillRect(x * c, y * c, c, c); }
    speckle(g, S, S, 24000, 0.07); g.strokeStyle = grey(50); g.lineWidth = 8; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * c, 0); g.lineTo(i * c, S); g.moveTo(0, i * c); g.lineTo(S, i * c); g.stroke(); }
  });
  const ro = art(S, S, g => { g.fillStyle = grey(150); g.fillRect(0, 0, S, S); blotches(g, S, S, 40, 50, 200, 'rgba(90,90,90,0.4)'); speckle(g, S, S, 8000, 0.08); });
  return set(col, hgt, ro, 2);
}

// ビルの外壁と窓明かり（1枚=12m四方、窓は6列×4階）
export function facade(kind) {
  const S = 1024, nx = 6, ny = 4, cw = S / nx, ch = S / ny, wins = [];
  const warm = ['#ffcf8a', '#ffe2b0', '#ffb765', '#bfe6ff', '#8fd8ff', '#ffc2dc'];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) wins.push({ x, y, on: rnd() < [0.42, 0.3, 0.55][kind], c: warm[Math.floor(rnd(0, warm.length))], b: rnd(0.25, 1), blind: rnd() < 0.5 ? rnd(0.15, 0.7) : 0, man: rnd() < 0.12 });
  const rect = w => kind === 1 ? [w.x * cw + 12, w.y * ch + 86, cw - 24, 96] : kind === 2 ? [w.x * cw + 5, w.y * ch + 20, cw - 10, ch - 40] : [w.x * cw + 30, w.y * ch + 56, cw - 60, 140];
  const col = art(S, S, g => {
    g.fillStyle = ['#575a68', '#45505c', '#33394a'][kind]; g.fillRect(0, 0, S, S);
    blotches(g, S, S, 30, 60, 220, 'rgba(12,14,24,0.24)'); speckle(g, S, S, 9000, 0.06);
    for (let y = 0; y < ny; y++) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y * ch, S, 8); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y * ch + 8, S, 8); }
    for (const w of wins) { const [x, y, a, b] = rect(w); g.fillStyle = '#10131d'; g.fillRect(x - 6, y - 6, a + 12, b + 12); g.fillStyle = '#1b2233'; g.fillRect(x, y, a, b);
      if (kind === 0) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x - 10, y + b + 6, a + 20, 8); for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(16,18,28,0.35)'; g.fillRect(x + rnd(0, a), y + b + 14, rnd(2, 6), rnd(20, 50)); } } }
  });
  const em = art(S, S, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    for (const w of wins) { if (!w.on) continue; const [x, y, a, b] = rect(w); g.globalAlpha = w.b;
      const gr = g.createLinearGradient(0, y, 0, y + b); gr.addColorStop(0, w.c); gr.addColorStop(1, '#3a2230'); g.fillStyle = gr; g.fillRect(x, y, a, b); g.globalAlpha = 1;
      if (w.blind) { g.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < b * w.blind; i += 9) g.fillRect(x, y + i, a, 5); }
      if (w.man) { g.fillStyle = 'rgba(0,0,0,0.8)'; const mx = x + rnd(a * 0.25, a * 0.75); g.beginPath(); g.arc(mx, y + b - 62, 11, 0, 7); g.fill(); g.fillRect(mx - 17, y + b - 50, 34, 50); }
      g.fillStyle = '#05060a'; g.fillRect(x + a / 2 - 3, y, 6, b); }
  });
  const ro = art(S, S, g => { g.fillStyle = grey(200); g.fillRect(0, 0, S, S); for (const w of wins) { const [x, y, a, b] = rect(w); g.fillStyle = grey(40); g.fillRect(x, y, a, b); } });
  return { map: tex(col, { srgb: true }), emissiveMap: tex(em, { srgb: true }), roughnessMap: tex(ro) };
}

// 看板。1枚のアトラスにまとめて描画回数を減らす
export const SIGNS = {};
export function signAtlas() {
  const S = 2048, F = '"Hiragino Sans","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",sans-serif';
  const c = art(S, S, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.textAlign = 'center'; g.textBaseline = 'middle';
    const reg = (id, x, y, w, h) => { SIGNS[id] = { u0: (x + 2) / S, v0: 1 - (y + h - 2) / S, u1: (x + w - 2) / S, v1: 1 - (y + 2) / S, a: w / h }; };
    const fit = (t, max, px, wt = 900) => { do { g.font = `${wt} ${px}px ${F}`; px -= 2; } while (g.measureText(t).width > max && px > 8); };
    const base = (x, y, w, h, bg) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h); };
    const frame = (x, y, w, h, c, m = 12) => { g.strokeStyle = c; g.lineWidth = 7; g.strokeRect(x + m, y + m, w - m * 2, h - m * 2); };
    // 縦長の看板 200x680
    const V = (id, i, t, bg, fg, fr) => { const x = i * 204, y = 0, w = 200, h = 680; base(x, y, w, h, bg); if (fr) frame(x, y, w, h, fr); const n = [...t], s = Math.min(150, (h - 70) / n.length); g.fillStyle = fg; n.forEach((ch, k) => { g.font = `900 ${s * 0.9}px ${F}`; const cy = y + h / 2 + (k - (n.length - 1) / 2) * s; if (ch === 'ー') { g.save(); g.translate(x + w / 2, cy); g.rotate(Math.PI / 2); g.scale(1, -1); g.fillText(ch, 0, 0); g.restore(); } else g.fillText(ch, x + w / 2, cy); }); g.restore(); reg(id, x, y, w, h); };
    V('v0', 0, '電脳酒場', '#2a0410', '#ff4a6e', '#ff8aa0'); V('v1', 1, 'カラオケ', '#04222a', '#4ff0ff', '#d8fbff'); V('v2', 2, '薬', '#06301a', '#63ffa0', '#63ffa0');
    V('v3', 3, '天然温泉', '#33140a', '#ffb04a', null); V('v4', 4, 'ラーメン', '#c22a18', '#fff1d0', '#ffd27a'); V('v5', 5, '未来書店', '#e8ecf4', '#1b2b55', null);
    V('v6', 6, '占い館', '#1c0730', '#d98aff', '#d98aff'); V('v7', 7, 'ゲーム', '#071a3a', '#ffe14a', '#4aa8ff'); V('v8', 8, '駐輪場', '#0d3a7a', '#ffffff', null); V('v9', 9, '夜カフェ', '#21160c', '#ffd9a0', '#a8744a');
    // 横長の看板 680x200
    const H = (id, i, t, sub, bg, fg, fr) => { const x = (i % 3) * 682, y = 690 + Math.floor(i / 3) * 204, w = 678, h = 200; base(x, y, w, h, bg); if (fr) frame(x, y, w, h, fr); g.fillStyle = fg; fit(t, w - 70, sub ? 96 : 120); g.fillText(t, x + w / 2, y + (sub ? 82 : 102)); if (sub) { fit(sub, w - 90, 34, 700); g.fillText(sub, x + w / 2, y + 158); } g.restore(); reg(id, x, y, w, h); };
    H('h0', 0, 'CYBER ARENA', '第七区 駅前広場', '#04141c', '#59e6ff', '#59e6ff'); H('h1', 1, '麺屋 もっふぇる', '深夜五時まで営業', '#8e1f12', '#fff0cf', '#ffcf70'); H('h2', 2, 'ほしぞら薬局', '24時間 OPEN', '#e9fff4', '#0b7a48', null);
    H('h3', 3, 'GAME CENTER', 'メダル・クレーン・対戦台', '#240636', '#ff6ae0', '#7a5cff'); H('h4', 4, '電脳部品 山田屋', 'ジャンク買取', '#f4d23a', '#1d1a10', null); H('h5', 5, '喫茶 ネオン', null, '#1a0d12', '#ffb27a', '#ff6a5a');
    H('h6', 6, '乗り場 → 7', 'PLATFORM', '#0c2a5e', '#ffffff', null); H('h7', 7, 'コインランドリー', '雨の日も安心', '#d6f3ff', '#1670a8', null); H('h8', 8, 'NIGHT MARKET', '毎週土曜', '#0e0e14', '#ffe08a', '#ffe08a');
    // 大型ビジョンと猫のネオン 680x680
    const B = (id, x, draw) => { base(x, 1320, 678, 678, '#020308'); g.translate(x, 1320); draw(); g.restore(); reg(id, x, 1320, 678, 678); };
    const cat = (cx, cy, s, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - s, cy - s * 0.1); g.lineTo(cx - s * 0.86, cy - s * 1.05); g.lineTo(cx - s * 0.38, cy - s * 0.66); g.quadraticCurveTo(cx, cy - s * 0.78, cx + s * 0.38, cy - s * 0.66); g.lineTo(cx + s * 0.86, cy - s * 1.05); g.lineTo(cx + s, cy - s * 0.1); g.bezierCurveTo(cx + s * 1.1, cy + s * 0.95, cx - s * 1.1, cy + s * 0.95, cx - s, cy - s * 0.1); g.stroke(); g.fillStyle = col; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(cx + k * s * 0.42, cy, s * 0.11, s * 0.17, 0, 0, 7); g.fill(); } g.beginPath(); g.moveTo(cx - s * 0.2, cy + s * 0.3); g.quadraticCurveTo(cx - s * 0.08, cy + s * 0.46, cx, cy + s * 0.28); g.quadraticCurveTo(cx + s * 0.08, cy + s * 0.46, cx + s * 0.2, cy + s * 0.3); g.stroke(); };
    B('b0', 0, () => { const gr = g.createLinearGradient(0, 0, 678, 678); gr.addColorStop(0, '#ff5a7a'); gr.addColorStop(0.55, '#8a3cff'); gr.addColorStop(1, '#1b6bff'); g.fillStyle = gr; g.fillRect(0, 0, 678, 678); g.fillStyle = 'rgba(255,255,255,0.14)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(rnd(0, 678), rnd(0, 678), rnd(30, 130), 0, 7); g.fill(); } cat(339, 290, 170, '#fff', 22); g.fillStyle = '#fff'; g.font = `900 92px ${F}`; g.fillText('もっふぇる', 339, 530); g.font = `700 36px ${F}`; g.fillText('ただいま出没中', 339, 612); });
    B('b1', 682, () => cat(339, 350, 250, '#ff6ab8', 26));
    B('b2', 1364, () => { g.fillStyle = '#071320'; g.fillRect(0, 0, 678, 678); g.fillStyle = '#57e0ff'; g.font = `900 120px ${F}`; g.fillText('雨上がり', 339, 190); g.font = `900 210px ${F}`; g.fillText('18℃', 339, 380); g.fillStyle = '#ffb45a'; g.font = `700 54px ${F}`; g.fillText('湿度 82%　風 弱い', 339, 560); });
  });
  const t = tex(c, { srgb: true, repeat: false }); return t;
}

// 甲板の床（1枚=8m）。滑り止めの凹凸と板の継ぎ目
export function deck() {
  const S = 1024, n = 4, c = S / n;
  const seams = (g, col, w) => { g.strokeStyle = col; g.lineWidth = w; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(i * c, 0); g.lineTo(i * c, S); g.stroke(); for (let j = 0; j < 2; j++) { const y = ((j * 2 + (i % 2)) * c) % S; g.beginPath(); g.moveTo(i * c, y); g.lineTo((i + 1) * c, y); g.stroke(); } } };
  const grip = (g, a, b) => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.save(); g.translate(x * 16 + 8, y * 16 + 8); g.rotate((x + y) % 2 ? 0.785 : -0.785); g.fillRect(-5, -1.3, 10, 2.6); g.restore(); } };
  const col = art(S, S, g => {
    g.fillStyle = '#a9b2b8'; g.fillRect(0, 0, S, S); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '70,84,96' : '235,240,240'},${rnd(0.03, 0.13)})`; g.fillRect(i * c, j * c, c, c); }
    grip(g, 'rgba(60,70,80,.13)', 'rgba(255,255,255,.1)'); blotches(g, S, S, 30, 40, 170, 'rgba(64,74,82,0.15)'); blotches(g, S, S, 12, 20, 70, 'rgba(126,84,52,0.14)'); speckle(g, S, S, 12000, 0.05);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(40,46,54,${rnd(0.05, 0.2)})`; g.lineWidth = rnd(1, 4); const x = rnd(0, S), y = rnd(0, S); g.beginPath(); g.arc(x, y, rnd(40, 200), rnd(0, 6), rnd(0, 6)); g.stroke(); }
    seams(g, 'rgba(44,52,62,.85)', 5);
  });
  const hgt = art(S, S, g => { g.fillStyle = grey(140); g.fillRect(0, 0, S, S); grip(g, grey(178), grey(178)); seams(g, grey(20), 8); });
  const ro = art(S, S, g => { g.fillStyle = grey(165); g.fillRect(0, 0, S, S); blotches(g, S, S, 30, 40, 150, 'rgba(90,90,90,0.35)'); speckle(g, S, S, 6000, 0.08); });
  return set(col, hgt, ro, 1.3);
}
// 海上基地の表示板と床の文字。夜の看板と違い、日光を受けて見える。すぐ近くで読むので、いつも細かく描く
export function seaSigns() {
  const S = 1024, F = '"Hiragino Sans","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",sans-serif';
  return tex(canvas(S, S, g => {
    g.clearRect(0, 0, S, S); g.textAlign = 'center'; g.textBaseline = 'middle';
    const reg = (id, x, y, w, h) => { SIGNS[id] = { u0: (x + 2) / S, v0: 1 - (y + h - 2) / S, u1: (x + w - 2) / S, v1: 1 - (y + 2) / S, a: w / h }; };
    const H = (id, i, t, sub, bg, fg) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 132, w = 508, h = 128; g.fillStyle = bg; g.fillRect(x, y, w, h); g.fillStyle = fg; let p = 66; do { g.font = `900 ${p}px ${F}`; p -= 2; } while (g.measureText(t).width > w - 50); g.fillText(t, x + w / 2, y + (sub ? 50 : 66)); if (sub) { g.font = `700 22px ${F}`; g.fillText(sub, x + w / 2, y + 102); } reg(id, x, y, w, h); };
    H('p0', 0, '第三海上プラント', 'OFFSHORE BASE 03', '#0e5f86', '#ffffff'); H('p1', 1, '制御棟', 'CONTROL', '#ffffff', '#12394e'); H('p2', 2, '救命艇', 'LIFEBOAT', '#f2622e', '#ffffff'); H('p3', 3, '頭上注意', 'クレーン作業中', '#f6c52c', '#20222a');
    H('p4', 4, '真水タンク', 'FRESH WATER', '#e9f3f6', '#15748f'); H('p5', 5, '発電 142 MW', '風力 72%　太陽光 28%', '#102a36', '#7df0c8'); H('p6', 6, 'もっふぇる食堂', '本日 海鮮丼', '#ffffff', '#d2492a'); H('p7', 7, '03', null, '#1d2a33', '#ffffff');
    const x = 0, y = 530, w = 490; g.strokeStyle = '#fff'; g.lineWidth = 26; g.beginPath(); g.arc(x + w / 2, y + w / 2, w / 2 - 20, 0, 7); g.stroke(); g.strokeStyle = '#ffc62e'; g.lineWidth = 9; g.beginPath(); g.arc(x + w / 2, y + w / 2, w / 2 - 46, 0, 7); g.stroke(); reg('pad', x, y, w, w); // 塔が中央に立つので、H の字は書かない
  }), { srgb: true, repeat: false });
}

export const softDot = () => tex(canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), { srgb: true, repeat: false });
export const smokeTex = () => tex(canvas(128, 128, g => { for (let i = 0; i < 26; i++) { const x = 64 + rnd(-26, 26), y = 64 + rnd(-26, 26), q = rnd(14, 36), r = g.createRadialGradient(x, y, 0, x, y, q); r.addColorStop(0, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); } }), { srgb: true, repeat: false });
export const flashTex = () => tex(canvas(256, 256, g => { g.translate(128, 128); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { g.save(); g.rotate(i / 9 * 6.283 + rnd(-0.2, 0.2)); const l = rnd(60, 124), w = rnd(8, 18), gr = g.createLinearGradient(0, 0, l, 0); gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -w); g.quadraticCurveTo(l * 0.5, -w * 0.4, l, 0); g.quadraticCurveTo(l * 0.5, w * 0.4, 0, w); g.fill(); g.restore(); } const r = g.createRadialGradient(0, 0, 0, 0, 0, 60); r.addColorStop(0, 'rgba(255,255,245,1)'); r.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = r; g.fillRect(-128, -128, 256, 256); }), { srgb: true, repeat: false });
// 十字に伸びる光
export const starTex = () => tex(canvas(128, 128, g => { g.translate(64, 64); g.globalCompositeOperation = 'lighter'; const r = g.createRadialGradient(0, 0, 0, 0, 0, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,245,220,.55)'); r.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = r; g.fillRect(-64, -64, 128, 128); for (const [a, l, w] of [[0, 62, 3], [Math.PI / 2, 40, 2.4]]) for (const s of [0, Math.PI]) { g.save(); g.rotate(a + s); const q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(1, 'rgba(255,235,200,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -w); g.lineTo(l, 0); g.lineTo(0, w); g.fill(); g.restore(); } }), { srgb: true, repeat: false });
export const holeTex = () => tex(canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(4,4,6,1)'); r.addColorStop(0.25, 'rgba(10,10,14,.9)'); r.addColorStop(0.45, 'rgba(40,40,48,.45)'); r.addColorStop(1, 'rgba(40,40,48,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), { srgb: true, repeat: false });
// 金属のへこみ。ふちの塗装がはげて地金が光る
export const dentTex = () => tex(canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 20); r.addColorStop(0, 'rgba(8,8,10,1)'); r.addColorStop(0.34, 'rgba(26,26,30,.95)'); r.addColorStop(0.42, 'rgba(196,200,206,.95)'); r.addColorStop(0.62, 'rgba(120,124,130,.7)'); r.addColorStop(1, 'rgba(60,60,66,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); g.strokeStyle = 'rgba(190,194,200,.6)'; for (let i = 0; i < 7; i++) { const a = rnd(0, 6.28); g.lineWidth = rnd(0.6, 1.8); g.beginPath(); g.moveTo(32 + Math.cos(a) * 9, 32 + Math.sin(a) * 9); g.lineTo(32 + Math.cos(a) * rnd(13, 26), 32 + Math.sin(a) * rnd(13, 26)); g.stroke(); } }), { srgb: true, repeat: false });
// 爆発の焼け跡
export const scorchTex = () => tex(canvas(256, 256, g => { const r = g.createRadialGradient(128, 128, 8, 128, 128, 118); r.addColorStop(0, 'rgba(8,7,7,.92)'); r.addColorStop(0.45, 'rgba(14,12,12,.66)'); r.addColorStop(1, 'rgba(20,18,18,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); g.translate(128, 128); for (let i = 0; i < 70; i++) { g.save(); g.rotate(rnd(0, 6.283)); const l = rnd(50, 124), q = g.createLinearGradient(20, 0, l, 0); q.addColorStop(0, 'rgba(8,7,7,.34)'); q.addColorStop(1, 'rgba(8,7,7,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(16, -rnd(3, 9)); g.lineTo(l, 0); g.lineTo(16, rnd(3, 9)); g.fill(); g.restore(); } }), { srgb: true, repeat: false });
// 煙のむら。継ぎ目なし
export function noiseTex() {
  const n = 128, h = new Float32Array(n * n); for (const [k, a] of [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]]) { const g = Array.from({ length: k * k }, () => rnd()), m = n / k; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let u = x / m, v = y / m; const i = u | 0, j = v | 0; u -= i; v -= j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (b, c) => g[(c % k) * k + b % k]; h[y * n + x] += a * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v); } }
  const d = new Uint8Array(n * n * 4); h.forEach((v, i) => { d.fill(Math.max(0, Math.min(255, (v - 0.5) * 420 + 128)), i * 4, i * 4 + 3); d[i * 4 + 3] = 255; }); const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
