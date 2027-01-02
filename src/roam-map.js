// オープンワールドの地図の絵。左上のレーダーと、一時停止の画面で同じ絵を使う。上が北（z の小さい方）
import { shown } from './car.js';
import { HALF, WATER, ROADS, PLACES, noise, gap } from './field.js';
import { TEAM } from './config.js';
const PX = 5, N = HALF * 2 * PX, TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SKIP = new Set(['bound', 'mikuji', 'mrack', 'shield', 'eave', 'form', 'lamp', 'guide', 'foot', 'trunk', 'rail', 'rrail', 'post', 'toro', 'bollard', 'pipe', 'desk', 'gate', 'bowl', 'koma', 'hpier', 'tpost', 'pillar', 'fpillar', 'sacred', 'parapet', 'lowwall', 'barrier', 'bag', 'crateS', 'barrel', 'basin', 'ceil', 'vending', 'batt', 'wood']);
const GREEN = { sugi: '#3d6650', broad: '#55864c', sakura: '#e9a9c3', maple: '#cf6a3c', ginkgo: '#ddb44a', palm: '#6c9a58', sacred: '#47774f', dead: '#8d8070' }, STEEL = ['#4b6f8c', '#a5573c', '#b8933f', '#4d7a68'];
const FLOOR = { pave: '#b9afa4', plaza: '#cdb6a2', quay: '#a3a3a6', pad: '#a8a59f', hdeck: '#7b7a80', hstep: '#8c8b90', deck: '#9a948b', pier: '#a58464', redbridge: '#c4553f', terrace: '#bdb3a2', sstair: '#bdb3a2', mstair: '#9a9aa0', cpad: '#b0764f', onsen: '#8fc0c4', planter: '#7f9b62' };
// 地面の色。高さと傾きで、水、砂、草、岩に塗り分け、左上から光を当てた陰を付ける
function land(T) {
  const n = N / 2, c = document.createElement('canvas'), g = c.getContext('2d'), I = g.createImageData(n, n), D = I.data; c.width = c.height = n; const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) {
    const x = (i + 0.5) / n * HALF * 2 - HALF, z = (j + 0.5) / n * HALF * 2 - HALF, y = T.at(x, z), e = 1.6, gx = (T.at(x + e, z) - T.at(x - e, z)) / 2 / e, gz = (T.at(x, z + e) - T.at(x, z - e)) / 2 / e, s = Math.hypot(gx, gz); let q;
    if (y < WATER) q = mix([74, 142, 152], [34, 78, 104], sm(0, 5, WATER - y)); else {
      const w = noise(x / 9, z / 9) * 0.5 + noise(x / 27 + 7, z / 27) * 0.5; q = mix([112, 141, 84], [143, 160, 96], sm(0.3, 0.75, w)); q = mix(q, [158, 166, 118], sm(6, 22, y) * 0.7); q = mix([216, 200, 158], q, sm(0.1, 1.1, y - WATER + w * 0.5)); q = mix(q, [150, 141, 130], sm(0.55, 1.05, s)); const lit = 1 + clamp((gx + gz) * 0.42, -0.42, 0.34), line = Math.abs((y / 4) % 1 - 0.5) > 0.5 - 0.035 * (1 + s * 5) && s > 0.06 ? 0.93 : 1; q = q.map(v => v * lit * line);
    } D[o] = q[0]; D[o + 1] = q[1]; D[o + 2] = q[2]; D[o + 3] = 255;
  } g.putImageData(I, 0, 0); return c;
}
let pic = null;
export function plan(F) {
  if (pic) return pic; const T = F.terrain, c = pic = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = N; g.imageSmoothingQuality = 'high'; g.drawImage(land(T), 0, 0, N, N); g.setTransform(PX, 0, 0, PX, N / 2, N / 2); g.lineJoin = g.lineCap = 'round';
  const way = (w, f, r) => { g.strokeStyle = f; g.lineWidth = w; g.beginPath(); r.p.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.stroke(); }; for (const r of ROADS) way(r.w + 1.1, 'rgba(58,48,44,.5)', r); for (const r of ROADS) way(r.w, r.w > 3.2 ? '#a8a29c' : '#bba684', r);
  const box = (b, f, o = 0) => { g.fillStyle = f; g.fillRect(b.x0 + o, b.z0 + o, b.x1 - b.x0, b.z1 - b.z0); }, L = F.solids.filter(b => !SKIP.has(b.k)).sort((a, b) => a.y1 - b.y1);
  for (const b of L) { if (b.k === 'rock') { g.fillStyle = 'rgba(30,24,30,.3)'; g.beginPath(); g.ellipse(b.x + 0.4, b.z + 0.4, b.w * 0.55, b.d * 0.55, 0, 0, TAU); g.fill(); g.fillStyle = '#a79f94'; g.beginPath(); g.ellipse(b.x, b.z, b.w * 0.52, b.d * 0.52, 0, 0, TAU); g.fill(); continue; }
    if (FLOOR[b.k]) { box(b, FLOOR[b.k]); continue; } const h = b.y1 - T.at(b.x, b.z); if (h < 0.5 || b.k === 'slab' && h < 2) continue; box(b, 'rgba(26,18,30,.42)', Math.min(1.6, 0.25 + h * 0.09)); box(b, /^con/.test(b.k) ? STEEL[Math.abs(Math.round(b.x * 7 + b.z * 3)) % 4] : ['fwall', 'bastion', 'keep', 'fort', 'cover'].includes(b.k) ? h > 6 ? '#a8402f' : '#8c3a30' : b.k === 'hull' ? '#3f4c66' : ['wreck', 'engine', 'scrap', 'rubble', 'mono'].includes(b.k) ? '#7e7a80' : ['hay', 'boat', 'crate', 'log', 'tent', 'kiosk'].includes(b.k) ? '#b98b55' : ['koran', 'honden', 'pagoda', 'shoji'].includes(b.k) ? '#b5493a' : b.k === 'fence' ? '#6b6870' : h > 7 ? '#f6efe4' : h > 2.2 ? '#ddd3c6' : '#c3b9ae'); }
  for (const t of F.things) if (['gable', 'roof'].includes(t.k)) box({ x0: t.x - t.w / 2, x1: t.x + t.w / 2, z0: t.z - t.d / 2, z1: t.z + t.d / 2 }, t.c ? '#' + t.c.toString(16).padStart(6, '0') : '#5b9382');
  for (const t of F.things) if (t.k === 'tree') { const r = 1.5 * (t.s || 1) * (t.v === 'sacred' ? 2.2 : 1); g.fillStyle = 'rgba(26,26,22,.3)'; g.beginPath(); g.arc(t.x + 0.5, t.z + 0.5, r, 0, TAU); g.fill(); g.fillStyle = GREEN[t.v] || GREEN.broad; g.beginPath(); g.arc(t.x, t.z, r, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(t.x - r * 0.28, t.z - r * 0.28, r * 0.5, 0, TAU); g.fill(); }
  return c;
}
// 行ったことのある場所の近くなら、宝箱の位置も分かる
export const known = (sim, c) => sim.save.seen.some(k => gap(PLACES[k], c.x, c.z) < 16);
// まだ引いていないおみくじ。白い札に赤い丸
export function lot(g, x, y, u) { g.fillStyle = '#1c1208'; g.fillRect(x - 3.6 * u, y - 5 * u, 7.2 * u, 10 * u); g.fillStyle = '#fff6e6'; g.fillRect(x - 2.6 * u, y - 4 * u, 5.2 * u, 8 * u); g.fillStyle = '#e0402a'; g.beginPath(); g.arc(x, y - 1 * u, 1.7 * u, 0, TAU); g.fill(); }
// 車の印
// 飛行機。上から見た形
function planeIcon(g, x, y, u) { for (const [c, w] of [['#1c1208', 1.5], ['#fff', 0]]) { g.fillStyle = c; for (const [a, b, e, h] of [[-1.1, -6, 2.2, 12], [-6.6, -2.8, 13.2, 3.2], [-3, 3.9, 6, 2]]) g.fillRect(x + (a - w) * u, y + (b - w) * u, (e + w * 2) * u, (h + w * 2) * u); } }
export function carIcon(g, x, y, u, kind) { if (kind === 'plane') return planeIcon(g, x, y, u); g.fillStyle = '#1c1208'; g.fillRect(x - 6.4 * u, y - 4.6 * u, 12.8 * u, 9.6 * u); g.fillStyle = '#fff'; g.fillRect(x - 5 * u, y - 0.9 * u, 10 * u, 3.2 * u); g.fillRect(x - 2.6 * u, y - 3.4 * u, 5 * u, 2.6 * u); g.fillStyle = '#1c1208'; g.fillRect(x - 1.7 * u, y - 2.6 * u, 3.2 * u, 1.5 * u); for (const s of [-2.9, 2.9]) { g.beginPath(); g.arc(x + s * u, y + 2.5 * u, 1.7 * u, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(x + s * u, y + 2.5 * u, 0.8 * u, 0, TAU); g.fillStyle = '#1c1208'; g.fill(); } }
// 一時停止の地図。動くものを、地図の絵の上に描く。marks=[{x,z,c,k}] k は 'main' 'quest' 'event'
export function drawMap(cv, sim, me, marks) {
  const r = cv.clientWidth, n = Math.round(r * Math.min(2, devicePixelRatio)); if (!n) return; if (cv.width !== n) cv.width = cv.height = n; const g = cv.getContext('2d'), s = n / (HALF * 2), u = n / r, P = (x, z) => [(x + HALF) * s, (z + HALF) * s]; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(plan(sim.map), 0, 0, n, n); g.fillStyle = `rgba(14,18,44,${(0.1 + sim.night * 0.3).toFixed(2)})`; g.fillRect(0, 0, n, n);
  for (const S of sim.sites) { const [x, y] = P(S.flag.x, S.flag.z); g.globalAlpha = 0.2; g.fillStyle = TEAM[S.own].css; g.beginPath(); g.arc(x, y, S.r * s, 0, TAU); g.fill(); g.globalAlpha = 0.8; g.strokeStyle = TEAM[S.own].css; g.lineWidth = 1.5 * u; g.setLineDash(S.own ? [5 * u, 4 * u] : []); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  for (const c of sim.chests) if (!sim.opened.has(c.id) && known(sim, c)) { const [x, y] = P(c.x, c.z), a = 3.4 * u; g.fillStyle = '#1c1208'; g.fillRect(x - a - u, y - a * 0.8 - u, a * 2 + 2 * u, a * 1.6 + 2 * u); g.fillStyle = c.lock ? '#ff9a5c' : '#ffcf4a'; g.fillRect(x - a, y - a * 0.8, a * 2, a * 1.6); g.fillStyle = '#1c1208'; g.fillRect(x - a, y - u * 0.9, a * 2, u); }
  for (const q of sim.lots) { const [x, y] = P(q.x, q.z); lot(g, x, y, u * 1.15); }
  for (const c of sim.cars) if (c !== me.ride && shown(sim, c)) { const [x, y] = P(c.x, c.z); carIcon(g, x, y, u * 0.95, c.kind); }
  const rings = sim.quest?.rings; if (rings) { g.strokeStyle = '#6affc4'; g.lineWidth = 2 * u; for (const q of rings.slice(sim.quest.n)) { const [x, y] = P(q.x, q.z); g.beginPath(); g.arc(x, y, 3 * u, 0, TAU); g.stroke(); } }
  for (const q of marks) { const [x, y] = P(q.x, q.z); g.lineWidth = 2.5 * u; g.strokeStyle = '#1c1208'; g.fillStyle = q.c; g.beginPath(); if (q.k === 'quest') g.arc(x, y, 6.5 * u, 0, TAU); else if (q.k === 'event') g.rect(x - 5.8 * u, y - 5.8 * u, 11.6 * u, 11.6 * u); else { const d = 8.5 * u; g.moveTo(x, y - d); g.lineTo(x + d, y); g.lineTo(x, y + d); g.lineTo(x - d, y); g.closePath(); } g.stroke(); g.fill(); }
  const arrow = (a, k, f) => { const [x, y] = P(a.x, a.z), c = Math.cos(-a.yaw), d = Math.sin(-a.yaw), at = (px, py) => [x + (px * c - py * d) * k * u, y + (px * d + py * c) * k * u]; g.beginPath(); g.moveTo(...at(0, -9)); g.lineTo(...at(6.4, 7)); g.lineTo(...at(0, 3.4)); g.lineTo(...at(-6.4, 7)); g.closePath(); g.lineWidth = 3 * u; g.strokeStyle = '#15111f'; g.stroke(); g.fillStyle = f; g.fill(); };
  for (const a of sim.mates) if (a.alive) arrow(a, 0.75, TEAM[0].css); // 自分の矢印は、名札に隠れないように roam-ui.js が上に重ねる
}
// 地図の上に置く名札の場所。% で返す
export const spot = p => [(p.x + HALF) / (HALF * 2) * 100, (p.z + HALF) / (HALF * 2) * 100];
