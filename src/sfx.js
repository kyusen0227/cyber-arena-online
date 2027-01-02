// 効果音の中身。起動後に一度だけ作っておき、鳴らすときは再生するだけにする。
// 銃声は「弾ける音・体に来る低音・機械の音・余韻」を重ねて作る。own は手元、far はほかの人の銃。
import { Kit, Off, seeded, render } from './synth.js';

// 金属が鳴る音。割り切れない高さを重ねる
const ring = (k, to, f, d, v, t = 0, rs = [1, 1.53, 2.27, 2.91]) => rs.forEach((r, i) => k.osc('sine', f * r, k.env(to, 0.0008, d / (1 + i * 0.5), v / (1 + i * 0.6), t), { t }));
const clack = (k, t, f, v = 1, d = 0.04) => { k.ns(k.fil('bandpass', f, k.env(k.o, 0.0006, d, v, t), 2.2), t); ring(k, k.o, f * 0.62, d * 1.4, v * 0.16, t); };
// 銃声。p: 低音の高さ、胴鳴りの高さと長さ、音の割れ具合、余韻の長さ
const gun = (own, { lo, mid, body, hard, tail, snap = 1, sub = 1, mech = [] }) => (k, r) => {
  // 低音と中音は別々に歪ませる。一緒にすると低音が勝ち、小さなスピーカーで聞こえなくなる
  const d = k.drive(hard, k.gain(0.75)), b = k.drive(1.8, k.gain(0.5 * sub)), T = own ? tail : tail * 1.5;
  for (const s of [-1, 1]) k.ns(k.fil('highpass', 3400, k.env(own ? k.pan(s * 0.5) : k.o, 0.0004, 0.016, own ? 0.85 * snap : 0.45 * snap)), 0.003 * (s + 1));
  k.ns(k.sweep(k.fil('bandpass', 1, k.env(d, 0.0008, body, 2.4), 0.5), mid * 1.25 * r, mid * 0.42, body)); k.ns(k.sweep(k.fil('bandpass', 1, k.env(d, 0.001, body * 0.6, 1.1), 1.2), mid * 2.1 * r, mid * 0.9, body * 0.6), 0.002);
  k.osc('triangle', lo * 7 * r, k.env(d, 0.0005, 0.03, 0.5), { to2: lo * 1.8, dt: 0.028 });
  k.osc('sine', lo * 3.6 * r, k.env(b, 0.0008, 0.05 + 6 / lo, 1.2), { to2: lo * r, dt: 0.035 });
  for (const s of [-1, 1]) { k.ns(k.sweep(k.fil('lowpass', 1, k.env(own ? k.pan(s * 0.9) : k.o, 0.012, T, own ? 0.26 : 0.36), 0.6), 3000, 360, T), 0.011 + s * 0.006); }
  if (own) for (const [t, f, v] of mech) clack(k, t, f * r, v);
};
const RIFLE = { lo: 52, mid: 1500, body: 0.085, hard: 3.2, tail: 0.3, mech: [[0.046, 4100, 0.16]] }, SCATTER = { lo: 38, mid: 1050, body: 0.19, hard: 4.6, tail: 0.55, sub: 1.3, mech: [] };
const SMG = { lo: 78, mid: 2100, body: 0.05, hard: 2.6, tail: 0.17, snap: 0.8, sub: 0.75, mech: [[0.034, 5200, 0.15]] }, BURST = { lo: 60, mid: 1900, body: 0.07, hard: 3.6, tail: 0.28, snap: 1.25, mech: [[0.04, 3500, 0.13]] };
const SNIPER = { lo: 34, mid: 1250, body: 0.17, hard: 5.2, tail: 0.95, snap: 1.7, sub: 1.5 }, LMG = { lo: 50, mid: 1150, body: 0.075, hard: 4.2, tail: 0.24, snap: 0.9, sub: 1.1, mech: [[0.036, 2700, 0.2], [0.058, 4600, 0.1]] };
const MAG = (k, t) => { clack(k, t, 1500, 0.5, 0.05); k.ns(k.fil('bandpass', 700, k.env(k.o, 0.03, 0.16, 0.14, t + 0.03), 0.8), t); }, IN = (k, t) => { clack(k, t, 1100, 0.9, 0.06); k.osc('sine', 150, k.env(k.o, 0.001, 0.07, 0.6, t), { t, to2: 70, dt: 0.06 }); clack(k, t + 0.03, 2300, 0.45); }, BOLT = (k, t) => { clack(k, t, 2500, 0.6, 0.05); clack(k, t + 0.11, 1800, 1, 0.05); ring(k, k.o, 980, 0.09, 0.16, t + 0.11); };
// [長さ(秒), 左右の数, 種類の数, 作り方(道具, 高さのばらつき)]
const MAKE = {
  rifle: [0.5, 2, 3, gun(true, RIFLE)], scatter: [0.85, 2, 2, gun(true, SCATTER)], smg: [0.34, 2, 3, gun(true, SMG)], burst: [0.48, 2, 3, gun(true, BURST)],
  rifleF: [0.6, 1, 2, gun(false, RIFLE)], scatterF: [1, 1, 2, gun(false, SCATTER)], smgF: [0.4, 1, 2, gun(false, SMG)], burstF: [0.56, 1, 2, gun(false, BURST)],
  sniper: [1.3, 2, 2, gun(true, SNIPER)], lmg: [0.44, 2, 3, gun(true, LMG)], sniperF: [1.6, 1, 2, gun(false, SNIPER)], lmgF: [0.52, 1, 2, gun(false, LMG)],
  // リロード。長さは銃ごとの時間に合わせる
  rl_rifle: [1.9, 1, 1, k => { MAG(k, 0.2); IN(k, 1.05); BOLT(k, 1.45); }], rl_burst: [1.9, 1, 1, k => { MAG(k, 0.24); IN(k, 1.0); clack(k, 1.4, 3000, 0.6); BOLT(k, 1.52); }], rl_smg: [1.6, 1, 1, k => { MAG(k, 0.15); IN(k, 0.82); BOLT(k, 1.15); }],
  rl_scatter: [2.05, 1, 1, k => { for (let i = 0; i < 5; i++) { const t = 0.18 + i * 0.25; clack(k, t, 1500 + i * 60, 0.5, 0.04); k.osc('sine', 210, k.env(k.o, 0.001, 0.05, 0.35, t + 0.05), { t: t + 0.05, to2: 120, dt: 0.05 }); } clack(k, 1.55, 1300, 0.9, 0.08); clack(k, 1.72, 1750, 1, 0.07); k.osc('sine', 130, k.env(k.o, 0.001, 0.08, 0.5, 1.72), { t: 1.72, to2: 62, dt: 0.07 }); }],
  rl_sniper: [2.55, 1, 1, k => { clack(k, 0.1, 2100, 0.6, 0.05); MAG(k, 0.34); IN(k, 1.36); BOLT(k, 1.92); clack(k, 2.16, 1400, 0.7, 0.05); }],
  rl_lmg: [3.35, 1, 1, k => { clack(k, 0.14, 1700, 0.7, 0.07); MAG(k, 0.42); k.osc('sine', 95, k.env(k.o, 0.002, 0.14, 0.7, 1.72), { t: 1.72, to2: 48, dt: 0.1 }); IN(k, 1.7); for (let i = 0; i < 6; i++) clack(k, 2 + i * 0.055, 3300 + i * 420 % 1100, 0.3, 0.03); clack(k, 2.42, 1250, 1, 0.08); BOLT(k, 2.78); }],
  bolt: [0.72, 1, 2, (k, r) => { clack(k, 0.02, 2500 * r, 0.5, 0.04); k.ns(k.fil('bandpass', 2900 * r, k.env(k.o, 0.03, 0.1, 0.22, 0.1), 1.4), 0.1); clack(k, 0.2, 1700 * r, 1, 0.06); k.ns(k.fil('bandpass', 2300 * r, k.env(k.o, 0.03, 0.09, 0.2, 0.36), 1.4), 0.36); clack(k, 0.46, 1350 * r, 1, 0.06); clack(k, 0.57, 2300 * r, 0.5, 0.04); }],
  pump: [0.4, 1, 2, (k, r) => { clack(k, 0.02, 1250 * r, 0.8, 0.07); clack(k, 0.17, 1700 * r, 1, 0.06); k.osc('sine', 140, k.env(k.o, 0.001, 0.07, 0.4, 0.17), { t: 0.17, to2: 70, dt: 0.06 }); }],
  dry: [0.1, 1, 1, k => clack(k, 0, 2900, 1, 0.03)],
  // 手応え。銃声に埋もれないよう、銃声の薄い高さに置く
  hit: [0.14, 1, 3, (k, r) => { const d = k.drive(2); k.ns(k.fil('bandpass', 3300 * r, k.env(d, 0.0005, 0.03, 1), 1.3)); k.osc('triangle', 1500 * r, k.env(d, 0.0005, 0.045, 0.8), { to2: 820, dt: 0.04 }); k.osc('sine', 260, k.env(d, 0.001, 0.05, 0.5), { to2: 130, dt: 0.05 }); }],
  head: [0.5, 2, 2, (k, r) => { k.ns(k.fil('highpass', 5200, k.env(k.o, 0.0004, 0.022, 0.8))); ring(k, k.pan(-0.25), 1980 * r, 0.3, 0.6); ring(k, k.pan(0.25), 2640 * r, 0.36, 0.45, 0.004, [1, 1.5, 2.01]); k.osc('triangle', 1500, k.env(k.o, 0.0005, 0.05, 0.7), { to2: 900, dt: 0.04 }); }],
  assist: [0.45, 2, 1, k => { for (const [t, f, p] of [[0, 587.3, -0.25], [0.07, 880, 0.25]]) { ring(k, k.pan(p), f, 0.32, 0.34, t, [1, 2, 3.01]); k.osc('triangle', f, k.env(k.pan(p), 0.002, 0.2, 0.32, t), { t }); } }],
  kill: [0.75, 2, 1, k => { const d = k.drive(2.2, k.gain(0.8)); k.osc('sine', 190, k.env(d, 0.001, 0.24, 1.1), { to2: 44, dt: 0.09 }); k.ns(k.sweep(k.fil('lowpass', 1, k.env(d, 0.001, 0.14, 0.8)), 3600, 300, 0.12)); for (const [t, f, p] of [[0.05, 659.3, -0.3], [0.12, 987.8, 0.3]]) { ring(k, k.pan(p), f, 0.45, 0.42, t, [1, 2, 3.01]); k.osc('triangle', f, k.env(k.pan(p), 0.002, 0.3, 0.4, t), { t }); } }],
  hurt: [0.3, 1, 3, (k, r) => { const d = k.drive(3, k.gain(0.8)), b = k.drive(2, k.gain(0.6)); k.ns(k.sweep(k.fil('lowpass', 1, k.env(d, 0.001, 0.12, 1.2)), 2600 * r, 420, 0.1)); k.osc('sine', 165 * r, k.env(b, 0.001, 0.17, 1.1), { to2: 52, dt: 0.1 }); k.ns(k.fil('bandpass', 2700 * r, k.env(k.o, 0.0005, 0.02, 0.4), 1)); }],
  die: [1.2, 2, 1, k => { const d = k.drive(2.5, k.gain(0.8)); k.osc('sine', 130, k.env(d, 0.002, 0.8, 1), { to2: 28, dt: 0.5 }); for (const s of [-1, 1]) { k.ns(k.sweep(k.fil('lowpass', 1, k.env(k.pan(s * 0.8), 0.003, 1, 0.5)), 2200, 110, 0.9), 0.01 + s * 0.006); k.osc('sawtooth', 220 + s * 3, k.env(k.fil('lowpass', 900, k.pan(s * 0.5)), 0.01, 0.9, 0.22), { to2: 48, dt: 0.9 }); } }],
  whiz: [0.3, 1, 3, (k, r) => { k.ns(k.sweep(k.fil('bandpass', 1, k.env(k.o, 0.03, 0.2, 1), 2.4), 4300 * r, 1100, 0.22)); k.ns(k.fil('highpass', 5000, k.env(k.o, 0.0005, 0.012, 0.8, 0.02)), 0.02); }],
  // 着弾。石はざらつき、金属は鳴る
  stone: [0.28, 1, 3, (k, r) => { k.ns(k.sweep(k.fil('bandpass', 1, k.env(k.o, 0.0005, 0.07, 1), 0.7), 2600 * r, 700, 0.06)); for (let i = 0; i < 4; i++) { const t = 0.04 + i * 0.045 * r; k.ns(k.fil('bandpass', (3000 + i * 700) * r, k.env(k.o, 0.0005, 0.016, 0.3 / (1 + i * 0.5), t), 2), t); } }],
  metal: [0.5, 1, 3, (k, r) => { k.ns(k.fil('bandpass', 3600 * r, k.env(k.o, 0.0005, 0.025, 1), 1)); ring(k, k.o, 1150 * r, 0.3, 0.5, 0, [1, 1.47, 2.09, 2.83, 3.61]); k.osc('sine', 3600 * r, k.env(k.o, 0.01, 0.2, 0.1, 0.02), { t: 0.02, to2: 2100, dt: 0.2 }); }],
  boom: [2.1, 2, 2, (k, r) => { const d = k.drive(4, k.gain(0.8)), b = k.drive(2, k.gain(0.7)); k.osc('sine', 125 * r, k.env(b, 0.002, 1, 1.3), { to2: 25, dt: 0.42 }); k.ns(k.sweep(k.fil('lowpass', 1, k.env(d, 0.001, 0.5, 1.5), 0.6), 6500 * r, 200, 0.5)); k.ns(k.sweep(k.fil('bandpass', 1, k.env(d, 0.001, 0.3, 1), 0.6), 2400 * r, 600, 0.3), 0.004); for (const s of [-1, 1]) { k.ns(k.fil('highpass', 2600, k.env(k.pan(s * 0.7), 0.0005, 0.07, 0.6)), 0.003 * (s + 1)); k.ns(k.sweep(k.fil('lowpass', 1, k.env(k.pan(s * 0.9), 0.05, 1.9, 0.34)), 1500, 90, 1.8), 0.02 + s * 0.013); } for (let i = 0; i < 9; i++) { const t = 0.16 + i * 0.085 * r + (i * 37 % 11) * 0.006; k.ns(k.fil('bandpass', (900 + i * 397 % 2300) * r, k.env(k.pan((i * 53 % 17) / 8.5 - 1), 0.0005, 0.03, 0.17 / (1 + i * 0.16), t), 1.6), t); } }],
  // グレネード: ピンを抜く、投げる、跳ねる
  pin: [0.3, 1, 2, (k, r) => { k.ns(k.fil('bandpass', 4200 * r, k.env(k.o, 0.0005, 0.02, 0.9), 2)); ring(k, k.o, 2900 * r, 0.16, 0.4, 0.05, [1, 1.52, 2.3]); k.ns(k.fil('bandpass', 2600 * r, k.env(k.o, 0.0005, 0.018, 0.6, 0.06), 3), 0.06); }],
  toss: [0.3, 1, 3, (k, r) => { k.ns(k.sweep(k.fil('bandpass', 1, k.env(k.o, 0.05, 0.18, 1), 1.3), 700 * r, 1900, 0.16)); k.ns(k.fil('lowpass', 800, k.env(k.o, 0.004, 0.06, 0.5)), 0.01); }],
  clink: [0.4, 1, 3, (k, r) => { k.ns(k.fil('bandpass', 2400 * r, k.env(k.o, 0.0005, 0.016, 1), 1)); ring(k, k.o, 1480 * r, 0.2, 0.5, 0, [1, 1.58, 2.24, 3.1]); k.osc('sine', 300 * r, k.env(k.o, 0.0005, 0.05, 0.6), { to2: 130, dt: 0.04 }); }],
  cannon: [1.3, 2, 2, (k, r) => { const d = k.drive(5, k.gain(0.8)), b = k.drive(2, k.gain(0.65)); k.osc('sine', 170 * r, k.env(b, 0.001, 0.6, 1.3), { to2: 31, dt: 0.16 }); k.ns(k.sweep(k.fil('lowpass', 1, k.env(d, 0.001, 0.3, 1.5), 0.7), 6000 * r, 260, 0.3)); ring(k, d, 310 * r, 0.25, 0.3); for (const s of [-1, 1]) { k.ns(k.fil('highpass', 3000, k.env(k.pan(s * 0.6), 0.0004, 0.03, 0.8)), 0.003 * (s + 1)); k.ns(k.sweep(k.fil('lowpass', 1, k.env(k.pan(s * 0.9), 0.02, 1.2, 0.26)), 1900, 130, 1.1), 0.02 + s * 0.011); } }],
  punch: [0.7, 2, 1, k => { const d = k.drive(4.5, k.gain(0.7)), b = k.drive(2, k.gain(0.7)); k.osc('sine', 210, k.env(b, 0.001, 0.4, 1.3), { to2: 34, dt: 0.12 }); k.ns(k.sweep(k.fil('lowpass', 1, k.env(d, 0.001, 0.2, 1.1)), 4200, 260, 0.18)); ring(k, k.o, 420, 0.5, 0.4, 0.004, [1, 1.47, 2.3, 3.1]); }],
  mstep: [0.6, 1, 3, (k, r) => { const d = k.drive(3); k.osc('sine', 105 * r, k.env(d, 0.002, 0.28, 1.2), { to2: 32, dt: 0.12 }); k.ns(k.sweep(k.fil('lowpass', 1, k.env(d, 0.001, 0.16, 0.9)), 1700 * r, 170, 0.14)); ring(k, k.o, 520 * r, 0.16, 0.16, 0.02); k.ns(k.sweep(k.fil('bandpass', 1, k.env(k.o, 0.05, 0.22, 0.13, 0.13), 3), 900 * r, 2300 * r, 0.24, 0.13), 0.13); }],
  mland: [1.1, 2, 1, k => { const d = k.drive(4, k.gain(0.85)); k.osc('sine', 120, k.env(d, 0.002, 0.7, 1.3), { to2: 27, dt: 0.2 }); k.ns(k.sweep(k.fil('lowpass', 1, k.env(d, 0.001, 0.4, 1.1)), 2600, 110, 0.4)); ring(k, k.o, 340, 0.5, 0.3, 0.01, [1, 1.6, 2.2, 3.3]); for (let i = 0; i < 6; i++) { const t = 0.12 + i * 0.07; k.ns(k.fil('bandpass', 1400 + i * 611 % 1900, k.env(k.pan((i * 5 % 7) / 3 - 1), 0.0005, 0.03, 0.14, t), 1.6), t); } }],
  // 足音は、かかとと砂の音を重ねる
  step: [0.2, 1, 5, (k, r) => { k.osc('sine', 150 * r, k.env(k.o, 0.002, 0.06, 0.4), { to2: 62, dt: 0.04 }); k.ns(k.sweep(k.fil('bandpass', 1, k.env(k.o, 0.001, 0.06, 1.5), 0.7), 1300 * r, 500, 0.05)); k.ns(k.fil('bandpass', 3100 * r, k.env(k.o, 0.012, 0.07, 0.6, 0.02), 0.9), 0.02); }],
  // 木の床は、床下に響く音。水の中は、水をはねる音
  wstep: [0.26, 1, 4, (k, r) => { k.osc('sine', 128 * r, k.env(k.o, 0.002, 0.12, 0.9), { to2: 86, dt: 0.06 }); k.osc('triangle', 330 * r, k.env(k.o, 0.001, 0.05, 0.4), { to2: 250, dt: 0.04 }); k.ns(k.fil('bandpass', 900 * r, k.env(k.o, 0.001, 0.045, 1.1), 1.2)); k.ns(k.fil('bandpass', 2600 * r, k.env(k.o, 0.008, 0.05, 0.3, 0.02), 1), 0.02); }],
  splash: [0.42, 1, 4, (k, r) => { k.ns(k.sweep(k.fil('bandpass', 1, k.env(k.o, 0.004, 0.17, 1.2), 0.8), 700 * r, 2600, 0.12)); k.ns(k.fil('lowpass', 520, k.env(k.o, 0.002, 0.08, 1))); for (let i = 0; i < 4; i++) { const t = 0.05 + i * 0.055 * r, f = (620 + i * 431 % 700) * r; k.osc('sine', f, k.env(k.o, 0.002, 0.045, 0.34 / (1 + i * 0.4), t), { t, to2: f * 1.7, dt: 0.04 }); } }],
  kon: [0.5, 1, 1, k => { k.osc('sine', 655, k.env(k.o, 0.0006, 0.17, 1), { to2: 610, dt: 0.1 }); k.osc('sine', 1490, k.env(k.o, 0.0005, 0.06, 0.5)); k.osc('triangle', 318, k.env(k.o, 0.001, 0.1, 0.5)); k.ns(k.fil('bandpass', 1900, k.env(k.o, 0.0004, 0.014, 0.9), 1)); }],
  land: [0.34, 1, 2, (k, r) => { const d = k.drive(2); k.osc('sine', 140 * r, k.env(d, 0.001, 0.14, 1), { to2: 46, dt: 0.07 }); k.ns(k.sweep(k.fil('lowpass', 1, k.env(d, 0.001, 0.1, 0.9)), 2200 * r, 280, 0.09)); clack(k, 0.03, 2400 * r, 0.25, 0.05); }],
};
export const IDS = Object.keys(MAKE), lengthOf = id => MAKE[id][0];
// 一番大きいところを 1 にそろえて返す。実際の大きさは audio.js が決める
export async function makeSfx(rate) {
  const C = Off(), noise = seeded(new C(1, 8, rate), 1.9), bank = {};
  await Promise.all(IDS.map(async id => {
    const [sec, ch, n, f] = MAKE[id];
    bank[id] = await Promise.all(Array.from({ length: n }, async (_, i) => {
      const c = new C(ch, Math.ceil(sec * rate), rate); f(new Kit(c, noise, i * 0.271), 1 + (i - (n - 1) / 2) * 0.055); const b = await render(c); let pk = 0;
      for (let q = 0; q < ch; q++) for (const x of b.getChannelData(q)) pk = Math.max(pk, Math.abs(x)); if (pk > 0) for (let q = 0; q < ch; q++) { const d = b.getChannelData(q), e = Math.min(d.length, Math.floor(rate * 0.02)); for (let j = 0; j < d.length; j++) d[j] *= Math.min(1, (d.length - j) / e) / pk; } return b;
    }));
  }));
  return bank;
}
