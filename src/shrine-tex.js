// 神社の質感と文字。画像ファイルは使わず、すべてその場で描く
import * as THREE from 'three';
import { rnd, tex, canvas, SIGNS, brush } from './textures.js';
const { art, set, blotches, speckle, grey, px } = brush;

// 御影石（1枚=2m）。細かい黒と白の粒。石段、灯籠、岩に使う
const mikage = [(g, S) => { // 色
  g.fillStyle = '#b4afa6'; g.fillRect(0, 0, S, S); blotches(g, S, S, 26, 40, 150, 'rgba(70,64,60,0.12)'); blotches(g, S, S, 22, 30, 120, 'rgba(236,226,208,0.13)');
  for (let i = 0; i < 9000; i++) { g.fillStyle = ['rgba(30,28,30,.32)', 'rgba(255,252,244,.3)', 'rgba(150,112,96,.24)'][i % 3]; g.fillRect(rnd(0, S), rnd(0, S), rnd(0.8, 2.6), rnd(0.8, 2.6)); }
}, (g, S) => { g.fillStyle = grey(140); g.fillRect(0, 0, S, S); blotches(g, S, S, 40, 10, 60, 'rgba(220,220,220,.1)'); speckle(g, S, S, 14000, 0.1); }, // 高さ
(g, S) => { g.fillStyle = grey(196); g.fillRect(0, 0, S, S); blotches(g, S, S, 30, 30, 120, 'rgba(110,110,110,.25)'); }]; // ざらつき
export const granite = () => set(...mikage.map(f => art(512, 512, g => f(g, 512))), 1.5);

// 石畳（1枚=石4枚）。継ぎ目も絵に入れる。形のすき間で作ると、遠くでは1ピクセルより細くなり、点線に崩れてちらつく
export function ishidatami() {
  const S = 512, h = S / 2, seam = (g, c, k) => { g.fillStyle = c; for (const i of [0, h, S]) { g.fillRect(i - k / 2, 0, k, S); g.fillRect(0, i - k / 2, S, k); } }, lay = [[['rgba(52,42,34,.11)', 18], ['rgba(50,41,34,.22)', 10], ['rgba(46,38,31,.66)', 5]], [[grey(118), 14], [grey(84), 9], [grey(40), 5]], [[grey(226), 7]]];
  return set(...mikage.map((f, i) => art(S, S, g => { f(g, S); for (const q of lay[i]) seam(g, ...q); })), 1.8);
}

// 石垣（1枚=4m）。大小の石を組んだ壁。近い石と2番目に近い石の差で、目地と石の丸みを作る
export function ishigaki() {
  const n = 9, S = px(512), at = Array.from({ length: n * n }, () => [rnd(0.16, 0.84), rnd(0.2, 0.8), rnd(0.62, 1.12), rnd(-1, 1)]), C = new Uint8ClampedArray(S * S * 4), H = new Uint8ClampedArray(S * S * 4), R = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, q = at[0];
    for (let m = -1; m < 2; m++) for (let k = -1; k < 2; k++) { const p = at[((j + m + n) % n) * n + (i + k + n) % n], X = (i + k + p[0] - u) * 0.76, Y = (j + m + p[1] - v) * 1.22, d = Math.sqrt(X * X + Y * Y); if (d < a) { b = a; a = d; q = p; } else if (d < b) b = d; }
    const e = Math.min(1, Math.max(0, (b - a - 0.02) / 0.17)), top = e * (2 - e), g = (rnd() - 0.5) * 26, t = (q[2] * 142 + g) * (0.2 + 0.8 * top), o = (y * S + x) * 4;
    C[o] = t * (1.04 + q[3] * 0.05); C[o + 1] = t * (1 + q[3] * 0.01); C[o + 2] = t * (0.94 - q[3] * 0.06); H[o] = H[o + 1] = H[o + 2] = 40 + top * 150 + g * 0.5 + q[3] * 12; R[o] = R[o + 1] = R[o + 2] = 205 + g; C[o + 3] = H[o + 3] = R[o + 3] = 255;
  }
  const put = d => canvas(S, S, g => g.putImageData(new ImageData(d, S, S), 0, 0)); return set(put(C), put(H), put(R), 2.6);
}

// 板張り（1枚=2m、板は8枚）
export function planks() {
  const S = 512, n = 8, w = S / n, ends = Array.from({ length: n }, () => [rnd(0, S), rnd(-1, 1)]);
  const seams = (g, c, k) => { g.fillStyle = c; for (let i = 0; i < n; i++) { g.fillRect(i * w - k / 2, 0, k, S); g.fillRect(i * w, ends[i][0], w, k); } };
  const grain = (g, a, k) => { for (let i = 0; i < n * 26; i++) { const x = rnd(0, S), dark = rnd() < 0.7; g.strokeStyle = dark ? `rgba(40,22,10,${rnd(0.05, a)})` : `rgba(255,236,206,${rnd(0.03, a * 0.6)})`; g.lineWidth = rnd(0.6, k); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd(-3, 3), S * 0.3, x + rnd(-3, 3), S * 0.7, x, S); g.stroke(); } };
  const col = art(S, S, g => {
    for (let i = 0; i < n; i++) for (const [y, h, o] of [[0, ends[i][0], 0.6], [ends[i][0], S, -0.5]]) { const t = 188 + (ends[i][1] + o) * 16; g.fillStyle = `rgb(${t},${t * 0.86},${t * 0.7})`; g.fillRect(i * w, y, w, h); }
    grain(g, 0.3, 2.2); for (let i = 0; i < 9; i++) { const x = rnd(0, S), y = rnd(0, S); g.fillStyle = 'rgba(54,28,12,.5)'; g.beginPath(); g.ellipse(x, y, rnd(2, 4), rnd(4, 9), 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(54,28,12,.22)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, rnd(6, 9), rnd(14, 24), 0, 0, 7); g.stroke(); }
    blotches(g, S, S, 16, 30, 120, 'rgba(30,24,20,.14)'); seams(g, 'rgba(20,10,4,.8)', 3);
  });
  const hgt = art(S, S, g => { g.fillStyle = grey(160); g.fillRect(0, 0, S, S); grain(g, 0.34, 2); seams(g, grey(20), 5); });
  const ro = art(S, S, g => { g.fillStyle = grey(150); g.fillRect(0, 0, S, S); blotches(g, S, S, 24, 30, 120, 'rgba(230,230,230,.3)'); });
  return set(col, hgt, ro, 2);
}

// 銅板ぶきの屋根（1枚=2m）。緑青の浮いた板を、下の段ほど手前に重ねる
export function copper() {
  const S = 512, rows = 8, h = S / rows, w = S / 4, each = f => { for (let j = 0; j < rows; j++) for (let i = -1; i < 4; i++) f(i * w + (j % 2) * w / 2, j * h); };
  const col = art(S, S, g => {
    g.fillStyle = '#8fb5a2'; g.fillRect(0, 0, S, S); each((x, y) => { g.fillStyle = `rgba(${rnd() < 0.5 ? '40,66,58' : '206,232,212'},${rnd(0.04, 0.2)})`; g.fillRect(x, y, w, h); });
    for (let i = 0; i < 70; i++) { const x = rnd(0, S), y = Math.floor(rnd(0, rows)) * h, l = rnd(20, 120), q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(${rnd() < 0.5 ? '74,48,34' : '228,246,232'},.34)`); q.addColorStop(1, 'rgba(120,140,120,0)'); g.fillStyle = q; g.fillRect(x, y, rnd(2, 12), l); }
    speckle(g, S, S, 3000, 0.06); each((x, y) => { g.fillStyle = 'rgba(24,40,36,.62)'; g.fillRect(x, y + h - 4, w, 4); g.fillRect(x - 1.5, y, 3, h); });
  });
  const hgt = art(S, S, g => { each((x, y) => { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, grey(90)); q.addColorStop(0.9, grey(190)); q.addColorStop(1, grey(60)); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = grey(60); g.fillRect(x - 2, y, 4, h); }); });
  const ro = art(S, S, g => { g.fillStyle = grey(140); g.fillRect(0, 0, S, S); blotches(g, S, S, 30, 20, 100, 'rgba(230,230,230,.35)'); });
  return set(col, hgt, ro, 2.4);
}

// 玉砂利（1枚=2.5m）
export function gravel() {
  const S = 512, st = Array.from({ length: 3000 }, () => [rnd(0, S), rnd(0, S), rnd(2.6, 7), rnd(0.6, 1), rnd(0, 3.14), rnd(0, 1)]), each = f => { for (const q of st) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const x = q[0] + ox, y = q[1] + oy; if (x > -9 && y > -9 && x < S + 9 && y < S + 9) f(x, y, q); } };
  const oval = (g, x, y, r, k, a) => { g.beginPath(); g.ellipse(x, y, r, r * k, a, 0, 7); g.fill(); };
  const col = art(S, S, g => { g.fillStyle = '#7a746a'; g.fillRect(0, 0, S, S); each((x, y, [, , r, k, a, t]) => { g.fillStyle = 'rgba(30,26,22,.34)'; oval(g, x + 0.9, y + 1.2, r, k, a); const v = 138 + t * 50; g.fillStyle = `rgb(${v},${v * (0.93 + (t * 7 % 1) * 0.05)},${v * (0.84 + (t * 5 % 1) * 0.12)})`; oval(g, x, y, r * 0.93, k, a); g.fillStyle = 'rgba(255,250,238,.16)'; oval(g, x - r * 0.2, y - r * 0.25, r * 0.45, k, a); }); });
  const hgt = art(S, S, g => { g.fillStyle = grey(40); g.fillRect(0, 0, S, S); each((x, y, [, , r, k, a]) => { for (const [s, v] of [[1, 90], [0.78, 150], [0.48, 205]]) { g.fillStyle = grey(v); oval(g, x, y, r * s, k, a); } }); });
  const ro = art(S, S, g => { g.fillStyle = grey(200); g.fillRect(0, 0, S, S); blotches(g, S, S, 20, 30, 120, 'rgba(130,130,130,.3)'); });
  return set(col, hgt, ro, 2.2);
}

// 葉の絵。1枚に6種類（もみじ、笹、落ち葉、杉、下草、すすき）。白っぽく描き、木ごとの色は頂点で付ける
export const CELL = [1 / 3, 1 / 2], LEAF = { maple: [0, 0.5], sasa: [1 / 3, 0.5], chiri: [2 / 3, 0.5], sugi: [0, 0], kusa: [1 / 3, 0], susuki: [2 / 3, 0] };
export function leaves() {
  const H = 256, t = tex(art(H * 3, H * 2, g => {
    const cell = (x, y, f) => { g.save(); g.beginPath(); g.rect(x + 3, y + 3, H - 6, H - 6); g.clip(); g.translate(x + H / 2, y + H / 2); f(); g.restore(); }, tone = (k = 1) => { const v = rnd(150, 255); return `rgb(${v},${v * rnd(0.84, 1) * k},${v * rnd(0.72, 0.96) * k})`; };
    const momiji = (x, y, s) => { g.save(); g.translate(x, y); g.rotate(rnd(0, 6.283)); g.fillStyle = tone(); g.beginPath(); for (let k = 0; k < 5; k++) { const b = (k - 2) * 0.86 - 1.57, l = s * (1 - Math.abs(k - 2) * 0.17); g.lineTo(Math.cos(b) * l, Math.sin(b) * l); g.lineTo(Math.cos(b + 0.43) * s * 0.34, Math.sin(b + 0.43) * s * 0.34); } g.lineTo(0, s * 0.3); g.closePath(); g.fill(); g.restore(); };
    // もみじ。5つの尖った裂片
    cell(0, 0, () => { g.strokeStyle = 'rgb(120,84,60)'; for (let i = 0; i < 5; i++) { g.lineWidth = rnd(1.5, 3); g.beginPath(); g.moveTo(0, 0); const a = i * 1.256 + rnd(-0.3, 0.3); g.quadraticCurveTo(Math.cos(a) * 40, Math.sin(a) * 50, Math.cos(a + 0.3) * 96, Math.sin(a + 0.3) * 96); g.stroke(); }
      for (let i = 0; i < 120; i++) { const a = rnd(0, 6.283), r = Math.sqrt(rnd()) * 106, s = rnd(15, 25); momiji(Math.cos(a) * r, Math.sin(a) * r, s); } });
    // 地面に散った落ち葉
    cell(H * 2, 0, () => { for (let i = 0; i < 30; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.5) / 30) * 108; momiji(Math.cos(a) * r + rnd(-8, 8), Math.sin(a) * r + rnd(-8, 8), rnd(9, 15)); } });
    // すすき。弓なりの茎と、銀色の穂
    cell(H * 2, H, () => { for (let i = 0; i < 26; i++) { const x = rnd(-40, 40), b = rnd(-60, 60); g.strokeStyle = tone(0.9); g.lineWidth = rnd(1.5, 3); g.beginPath(); g.moveTo(x, 126); g.quadraticCurveTo(x + b * 0.2, 60, x + b * 1.3, rnd(-10, 60)); g.stroke(); }
      for (let i = 0; i < 11; i++) { const x = rnd(-34, 34), L = rnd(120, 200), b = -44 + i * 8.8 + rnd(-8, 8), at = t => [x + b * t * t * 1.4, 126 - L * t + 34 * t * t * t]; g.strokeStyle = 'rgb(206,184,132)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, 126); for (let t = 0.1; t <= 1; t += 0.1) g.lineTo(...at(t)); g.stroke(); for (let k = 0; k < 64; k++) { const t = 0.66 + k / 64 * 0.36, [X, Y] = at(t), v = rnd(196, 255), l = (1.02 - t) * 46 + 5, d = 1.57 - Math.sign(b || 1) * rnd(0.05, 0.75); g.strokeStyle = `rgb(${v},${v * 0.94},${v * 0.82})`; g.lineWidth = rnd(0.9, 1.7); g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(d) * l * 0.4, Y + Math.sin(d) * l * 0.3, X + Math.cos(d) * l * 0.7, Y + Math.sin(d) * l); g.stroke(); } } });
    // 笹。細い枝に、細長い葉が何枚も垂れる
    cell(H, 0, () => { const leaf = (x, y, a, l, w) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = tone(); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.2, -w, l * 0.6, -w * 0.8, l, 0); g.bezierCurveTo(l * 0.6, w * 0.8, l * 0.2, w, 0, 0); g.fill(); g.restore(); };
      for (let i = 0; i < 7; i++) { const a = -2.9 + i * 0.44 + rnd(-0.12, 0.12), L = rnd(66, 104), X = Math.cos(a) * L, Y = Math.sin(a) * L * 0.72, at = t => [X * t, 24 + Y * t + 46 * t * t]; g.strokeStyle = 'rgb(150,140,92)'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(0, 24); for (let t = 0.2; t <= 1; t += 0.2) g.lineTo(...at(t)); g.stroke(); for (let k = 0; k < 9; k++) { const t = 0.3 + k * 0.088, [x, y] = at(t); leaf(x, y, 1.57 - Math.sign(X || 1) * rnd(0.15, 0.95) + rnd(-0.2, 0.2), rnd(34, 58), rnd(3.4, 5.4)); } } });
    // 杉の枝。左右へ垂れながら細くなる
    cell(0, H, () => { for (let i = 0; i < 300; i++) { const x = rnd(-1, 1) ** 3 * 0.35 + rnd(-1, 1) * 0.65, y = Math.abs(x) * 46 + rnd(-70, 60) * (1 - Math.abs(x) * 0.8); g.save(); g.translate(x * 116, y); g.rotate(x * 0.9 + rnd(-0.35, 0.35) + 1.57); const v = rnd(110, 250); g.fillStyle = `rgb(${v * 0.96},${v},${v * 0.86})`; const l = rnd(18, 38); g.beginPath(); g.moveTo(0, -2.6); g.lineTo(l, 0); g.lineTo(0, 2.6); g.fill(); g.restore(); } });
    // 下草
    cell(H, H, () => { for (let i = 0; i < 64; i++) { const x = rnd(-90, 90), l = rnd(70, 200) * (1 - Math.abs(x) / 170), b = rnd(-46, 46) + x * 0.24; g.strokeStyle = tone(); g.lineWidth = rnd(2, 5); g.beginPath(); g.moveTo(x, 126); g.quadraticCurveTo(x + b * 0.2, 126 - l * 0.6, x + b, 126 - l); g.stroke(); } });
  }), { srgb: true, repeat: false }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// 扁額、のぼり、屋台の看板、絵馬、酒樽、お札。すぐ近くで読むので、いつも細かく描く
export function shrineSigns() {
  const S = 1024, M = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif CJK JP",serif', F = '"Hiragino Sans","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",sans-serif';
  return tex(canvas(S, S, g => {
    g.clearRect(0, 0, S, S); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const put = (id, x, y, w, h, f) => { SIGNS[id] = { u0: (x + 2) / S, v0: 1 - (y + h - 2) / S, u1: (x + w - 2) / S, v1: 1 - (y + 2) / S, a: w / h }; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
    const fill = (w, h, c) => { g.fillStyle = c; g.fillRect(0, 0, w, h); }, edge = (w, h, c, m, k) => { g.strokeStyle = c; g.lineWidth = k; g.strokeRect(m, m, w - m * 2, h - m * 2); };
    const tate = (t, x, y0, y1, c, font = M, max = 99) => { const n = [...t], s = Math.min(max, (y1 - y0) / n.length); g.fillStyle = c; n.forEach((ch, k) => { g.font = `900 ${s * 0.94}px ${font}`; const y = y0 + (y1 - y0) * (k + 0.5) / n.length; if (ch === 'ー') { g.save(); g.translate(x, y); g.rotate(1.5708); g.scale(1, -1); g.fillText(ch, 0, 0); g.restore(); } else g.fillText(ch, x, y); }); };
    const yoko = (t, x, y, max, p, c, font = F) => { g.fillStyle = c; do { g.font = `900 ${p}px ${font}`; p -= 2; } while (g.measureText(t).width > max); g.fillText(t, x, y); };
    const cat = (x, y, s, c, k) => { g.strokeStyle = g.fillStyle = c; g.lineWidth = k; g.beginPath(); g.moveTo(x - s, y - s * 0.1); g.lineTo(x - s * 0.86, y - s * 1.05); g.lineTo(x - s * 0.38, y - s * 0.66); g.quadraticCurveTo(x, y - s * 0.78, x + s * 0.38, y - s * 0.66); g.lineTo(x + s * 0.86, y - s * 1.05); g.lineTo(x + s, y - s * 0.1); g.bezierCurveTo(x + s * 1.1, y + s * 0.95, x - s * 1.1, y + s * 0.95, x - s, y - s * 0.1); g.stroke(); for (const q of [-1, 1]) { g.beginPath(); g.ellipse(x + q * s * 0.42, y, s * 0.11, s * 0.17, 0, 0, 7); g.fill(); } g.beginPath(); g.moveTo(x - s * 0.2, y + s * 0.3); g.quadraticCurveTo(x - s * 0.08, y + s * 0.46, x, y + s * 0.28); g.quadraticCurveTo(x + s * 0.08, y + s * 0.46, x + s * 0.2, y + s * 0.3); g.stroke(); };
    put('j_gaku', 0, 0, 180, 252, (w, h) => { fill(w, h, '#151012'); edge(w, h, '#d9a33c', 9, 10); edge(w, h, '#8a5f1c', 22, 3); tate('電脳', 122, 42, h - 42, '#f6cf6c', M, 66); tate('大社', 58, 42, h - 42, '#f6cf6c', M, 66); });
    ['必勝祈願', '奉納もっふぇる', '千客万来', '電脳縁日'].forEach((t, i) => put('j_nobori' + i, 184 + i * 106, 0, 102, 400, (w, h) => { fill(w, h, '#fbf5ea'); g.fillStyle = 'rgba(30,20,24,.9)'; g.fillRect(0, 0, w, 20); g.fillRect(0, h - 20, w, 20); tate(t, w / 2, 32, h - 32, '#1c1216', M, 92); }));
    ['たこ焼き', 'りんご飴', '射的', 'お面', '授与所', 'おみくじ'].forEach((t, i) => put('j_mise' + i, 612 + (i % 2) * 206, Math.floor(i / 2) * 86, 202, 82, (w, h) => { const [b, c] = [['#c92f1c', '#fff3d6'], ['#f4b62e', '#3b1608'], ['#1f6f8a', '#ffffff'], ['#f3ead8', '#b3261a'], ['#2a1a14', '#f6cf6c'], ['#f8f1e2', '#1c1216']][i]; fill(w, h, b); edge(w, h, c, 6, 3); yoko(t, w / 2, h / 2 + 3, w - 30, 54, c, i > 3 ? M : F); }));
    // 絵馬。猫の絵と願い事
    [['必勝', '#c2311f'], ['平和', '#1c6c5c'], ['通信良好', '#27479a'], ['世界一周', '#7a3a8c']].forEach(([t, c], i) => put('j_ema' + i, 612 + (i % 2) * 206, 262 + Math.floor(i / 2) * 142, 202, 138, (w, h) => { g.fillStyle = '#e2b878'; g.beginPath(); g.moveTo(4, 42); g.lineTo(w / 2, 4); g.lineTo(w - 4, 42); g.lineTo(w - 4, h - 4); g.lineTo(4, h - 4); g.closePath(); g.fill(); g.strokeStyle = '#a8763c'; g.lineWidth = 5; g.stroke(); cat(58, 88, 30, '#4a2412', 5); yoko(t, 140, 84, 96, 46, c, M); }));
    // 酒樽の薦
    [['電脳', '#b3261a'], ['福猫', '#1f4f8f']].forEach(([t, c], i) => put('j_taru' + i, i * 204, 404, 200, 200, (w, h) => { fill(w, h, '#efe3c4'); g.strokeStyle = 'rgba(150,120,70,.3)'; g.lineWidth = 1.5; for (let k = 0; k < 40; k++) { g.beginPath(); g.moveTo(0, k * 5); g.lineTo(w, k * 5); g.stroke(); } g.fillStyle = c; g.fillRect(0, 8, w, 14); g.fillRect(0, h - 22, w, 14); g.beginPath(); g.arc(w / 2, h / 2, 66, 0, 7); g.fill(); tate(t, w / 2, 40, h - 40, '#fff6e0', M, 62); }));
    put('j_mon', 408, 404, 200, 200, (w, h) => { g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.arc(w / 2, h / 2, 88, 0, 7); g.stroke(); cat(w / 2, h / 2 + 8, 48, '#fff', 9); }); // 幕に染め抜く猫の紋
    // お札。夜に青く光る
    ['急々如律令', '電脳守護札', '接続安全札'].forEach((t, i) => put('j_fuda' + i, i * 112, 608, 108, 300, (w, h) => { g.fillStyle = 'rgba(40,130,150,.34)'; g.fillRect(0, 0, w, h); edge(w, h, '#9ff6ff', 7, 4); edge(w, h, 'rgba(159,246,255,.5)', 15, 2); tate(t, w / 2, 62, h - 30, '#dcfeff', M, 46); cat(w / 2, 44, 15, '#dcfeff', 3); }));
    // 鳥居の柱に彫る奉納者の名前
    ['奉納　駅前第七区商店会', '奉納　第三海上プラント', '奉納　もっふぇる講一同'].forEach((t, i) => put('j_hashira' + i, 340 + i * 52, 608, 48, 410, (w, h) => tate(t, w / 2, 6, h - 6, '#17100f', M, 40)));
    ['御神燈', '電脳祭'].forEach((t, i) => put('j_to' + i, 500 + i * 62, 608, 58, 150, (w, h) => tate(t, w / 2, 8, h - 8, '#2a120a', M, 48)));
    put('j_white', 626, 608, 20, 20, (w, h) => fill(w, h, '#ffffff')); // 布や紙は、この白を頂点の色で染める
    put('j_glow', 626, 634, 124, 124, (w, h) => { const q = g.createRadialGradient(62, 62, 0, 62, 62, 62); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(0.3, 'rgba(255,255,255,.42)'); q.addColorStop(0.65, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    // 提灯の胴。まん中ほど明るい紙に、竹ひごの筋と文字
    [['御神燈', '#ffdca0', '#ff9a3e', '#c4400f'], ['電脳祭', '#fff0c4', '#ffc05a', '#c8641c']].forEach(([t, a, b, c], i) => put('j_ton' + i, 760 + i * 132, 556, 128, 160, (w, h) => { const q = g.createRadialGradient(w / 2, h * 0.56, 6, w / 2, h * 0.54, 92); q.addColorStop(0, a); q.addColorStop(0.5, b); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let y = 9; y < h; y += 9.4) { g.fillStyle = 'rgba(96,24,4,.34)'; g.fillRect(0, y, w, 1.8); g.fillStyle = 'rgba(255,246,214,.14)'; g.fillRect(0, y + 2, w, 2); } tate(t, w / 2, 16, h - 16, '#2a0c06', M, 48); }));
    put('j_ton2', 820, 916, 92, 104, (w, h) => { const q = g.createRadialGradient(w / 2, h * 0.6, 4, w / 2, h * 0.55, 74); q.addColorStop(0, '#e6ffff'); q.addColorStop(0.45, '#6fe2f2'); q.addColorStop(1, '#12788e'); g.fillStyle = q; g.fillRect(0, 0, w, h); cat(w / 2, h * 0.52, 25, '#06343e', 5); });
    // 縄。3本の束をねじった筋。横と縦の端がつながる
    put('j_nawa', 0, 912, 160, 108, (w, h) => { for (let c = -1; c < 6; c += 1 / 15) { const f = c - Math.floor(c), k = 0.3 + 0.7 * Math.sin(f * 3.1416) ** 0.6 * rnd(0.86, 1.06); g.strokeStyle = `rgb(${232 * k},${204 * k},${146 * k})`; g.lineWidth = 3.6; g.beginPath(); g.moveTo(-8, (c + 0.1) * h / 3); g.lineTo(w + 8, (c - 2.1) * h / 3); g.stroke(); } });
    // 授与所の中。棚に並ぶお守りと、招き猫
    put('j_mado', 626, 762, 394, 150, (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffcf86'); q.addColorStop(0.45, '#e59344'); q.addColorStop(1, '#8a431a'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 33) { g.fillStyle = 'rgba(80,30,8,.3)'; g.fillRect(x, 0, 2, h); }
      for (const y of [56, 104, 146]) { g.fillStyle = '#4a200c'; g.fillRect(0, y, w, 5); g.fillStyle = 'rgba(40,14,4,.34)'; g.fillRect(0, y + 5, w, 9); } const C = ['#c4231f', '#f7ead0', '#2b5fae', '#e7ae2c', '#3f8a54', '#8d3f94']; for (let i = 0; i < 21; i++) for (const y of [20, 70]) { const x = 8 + i * 18.4; if (x > 66 && x < 124) continue; g.fillStyle = C[(i + (y > 30) * 2) % 6]; g.fillRect(x, y, 12, 26); g.fillStyle = 'rgba(255,236,190,.8)'; g.fillRect(x + 4, y + 6, 4, 13); g.fillRect(x + 5.4, y - 8, 1.4, 8); }
      for (let i = 0; i < 9; i++) { const x = 10 + i * 42; if (x > 46 && x < 126) continue; g.fillStyle = i % 2 ? '#f4e3bc' : '#a8331c'; g.fillRect(x, 120, 30, 26); g.fillStyle = i % 2 ? '#a8331c' : '#f4e3bc'; g.fillRect(x + 4, 126, 22, 3); }
      g.fillStyle = '#fff8ea'; g.beginPath(); g.ellipse(96, 112, 24, 34, 0, 0, 7); g.fill(); g.beginPath(); g.arc(96, 66, 23, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(96 + s * 21, 62); g.lineTo(96 + s * 20, 34); g.lineTo(96 + s * 4, 46); g.fill(); } g.beginPath(); g.ellipse(122, 62, 8, 18, 0.2, 0, 7); g.fill(); g.fillStyle = '#c4231f'; g.fillRect(74, 84, 44, 6); g.fillStyle = '#e7ae2c'; g.beginPath(); g.arc(96, 93, 6, 0, 7); g.fill(); cat(96, 68, 13, '#3a160a', 2.4); });
    // 明かりのともった格子戸
    put('j_shoji', 626, 916, 190, 104, (w, h) => { const q = g.createRadialGradient(w / 2, h * 0.5, 8, w / 2, h * 0.5, 120); q.addColorStop(0, '#ffe2a8'); q.addColorStop(0.55, '#ffae52'); q.addColorStop(1, '#b8501a'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = '#4a1c0e'; for (let i = 0; i <= 12; i++) g.fillRect(i * (w - 5) / 12, 0, i % 6 ? 3 : 6, h); for (let j = 0; j <= 7; j++) g.fillRect(0, j * (h - 4) / 7, w, 3); });
    put('j_bus', 500, 762, 116, 256, (w, h) => { fill(w, h, '#f4ecd8'); edge(w, h, '#9a7440', 5, 4); tate('大吉', w / 2, 20, 150, '#b3261a', M, 60); g.fillStyle = 'rgba(40,30,30,.6)'; for (let i = 0; i < 6; i++) g.fillRect(20 + i * 14, 166, 4, 70); });
  }), { srgb: true, repeat: false });
}
