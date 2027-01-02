// 効果音と環境音。よく鳴る音は sfx.js で作っておいたものを再生し、残りはその場で合成する
import { makeSfx } from './sfx.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 作っておいた音の大きさ。[自分, ほかの人, 残響(自分), 残響(ほかの人), 届く距離]
export const LV = {
  rifle: [0.5, 0.7, 0.16, 0.4, 80], scatter: [0.66, 0.85, 0.2, 0.45, 85], smg: [0.46, 0.62, 0.13, 0.36, 75], burst: [0.52, 0.7, 0.16, 0.42, 85], rl_rifle: [0.3, 0.3, 0.04, 0.1, 22], rl_scatter: [0.5, 0.4, 0.04, 0.1, 22], rl_smg: [0.3, 0.3, 0.04, 0.1, 22], rl_burst: [0.3, 0.3, 0.04, 0.1, 22],
  sniper: [0.72, 0.95, 0.3, 0.6, 130], lmg: [0.5, 0.7, 0.16, 0.42, 88], rl_sniper: [0.32, 0.3, 0.04, 0.1, 22], rl_lmg: [0.26, 0.28, 0.04, 0.1, 24], bolt: [0.3, 0.26, 0.05, 0.1, 22],
  pump: [0.26, 0.26, 0.05, 0.1, 24], dry: [0.3, 0.3, 0, 0, 20], hit: [0.62, 0.62, 0, 0, 0], head: [0.6, 0.6, 0.04, 0, 0], kill: [0.44, 0.44, 0.12, 0, 0], assist: [0.36, 0.36, 0.1, 0, 0], hurt: [0.6, 0.6, 0, 0, 0], die: [0.5, 0.5, 0.3, 0, 0], whiz: [0.4, 0.4, 0, 0.1, 0], stone: [0.5, 0.5, 0, 0.15, 34], metal: [0.42, 0.42, 0, 0.2, 38],
  pin: [0.34, 0.3, 0.04, 0.1, 22], toss: [0.3, 0.3, 0.04, 0.1, 22], clink: [0.5, 0.5, 0.05, 0.25, 40],
  boom: [0.66, 0.85, 0.35, 0.5, 100], cannon: [0.66, 0.9, 0.3, 0.45, 100], punch: [0.75, 0.9, 0.2, 0.35, 75], mstep: [0.3, 0.6, 0.1, 0.25, 55], mland: [0.7, 0.85, 0.3, 0.4, 90], step: [0.12, 0.7, 0, 0.12, 30], wstep: [0.095, 0.56, 0, 0.12, 30], splash: [0.085, 0.5, 0.02, 0.14, 30], kon: [0.4, 0.4, 0, 0.45, 34], land: [0.3, 0.42, 0, 0.12, 26],
};
// ステージごとの環境音の大きさ。街は低いうなり、海は波と風、神社は葉ずれ。verb=残響の量で、開けた場所ほど少ない
const AIR = { station: { city: 0.05, verb: 0.5 }, sea: { sea: 0.11, verb: 0.14 }, shrine: { wood: 0.05, verb: 0.26 }, roam: { wood: 0.03, verb: 0.2 } }, FOOT = { wood: 'wstep', water: 'splash' }, rnd = (a, b) => a + Math.random() * (b - a);
export class Audio3 {
  constructor() { this.vol = 0.7; this.raining = false; this.place = 'station'; this.bed = {}; this.ctx = null; this.n = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; comp.release.value = 0.14; this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(comp); const lim = c.createDynamicsCompressor(); for (const [q, v] of [['threshold', -4], ['knee', 0], ['ratio', 20], ['attack', 0.001], ['release', 0.08]]) lim[q].value = v; comp.connect(lim); lim.connect(c.destination); // 爆発が重なっても割れないようにする
    const len = c.sampleRate * 2; this.noise = c.createBuffer(1, len, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // ビルの谷間の残響
    const ir = c.createBuffer(2, c.sampleRate * 1.5, c.sampleRate); for (let k = 0; k < 2; k++) { const b = ir.getChannelData(k); for (let i = 0; i < b.length; i++) { const t = i / c.sampleRate; b[i] = (Math.random() * 2 - 1) * Math.exp(-t * 5.5) * (t < 0.012 ? 0 : 1) * (1 + (Math.abs(t - 0.11 - k * 0.02) < 0.006 ? 3 : 0)); } }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.5; this.vg = vg.gain; this.verb.connect(vg); vg.connect(this.master);
    this.ambient(); makeSfx(c.sampleRate).then(b => { this.bank = b; }, () => {}); // できるまでは、その場の合成で鳴らす
  }
  set volume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  set rain(on) { this.raining = on; if (this.rainGain) this.rainGain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.3); }
  // ステージが替わったとき。pond=池の大きさの半分。池があれば、水音と夕方の音も鳴らす
  stage(id, pond) {
    this.place = id; this.pond = pond; this.cue = null; if (!this.ctx) return; const t = this.ctx.currentTime, A = AIR[id]; if (pond || id === 'roam') this.woods(); if (id === 'roam') this.fields();
    for (const k in this.bed) this.bed[k].setTargetAtTime(A[k] || 0, t, 0.4); this.vg.setTargetAtTime(A.verb, t, 0.2); if (!pond) this.brook?.g.setTargetAtTime(0, t, 0.2);
  }
  // ざらざらした音をゆっくり揺らして、波や風にする。[種類, 高さ, 大きさ, 揺れの速さ]
  air(id, list) {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.master); this.bed[id] = g.gain;
    for (const [type, f, v, hz] of list) { const n = c.createBufferSource(), l = c.createBiquadFilter(), q = c.createGain(), o = c.createOscillator(), k = c.createGain(); n.buffer = this.noise; n.loop = true; l.type = type; l.frequency.value = f; q.gain.value = v; o.frequency.value = hz; k.gain.value = v * 0.7; o.connect(k); k.connect(q.gain); n.connect(l); l.connect(q); q.connect(g); n.start(); o.start(); }
  }
  // 葉ずれとせせらぎ。せせらぎは、小さな泡の音を重ねた、つなぎ目のない4秒
  woods() {
    if (this.bed.wood) return; this.air('wood', [['bandpass', 480, 0.7, 0.07], ['bandpass', 2600, 0.3, 0.11], ['highpass', 5200, 0.1, 0.17]]);
    const c = this.ctx, R = c.sampleRate, n = R * 4, b = c.createBuffer(1, n, R), d = b.getChannelData(0), s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner?.();
    for (let i = 0; i < 150; i++) { const at = Math.floor(rnd(0, n)), f = 420 * 2 ** rnd(0, 2.3), L = R * (0.006 + 7 / f), v = 0.08 + Math.random() ** 2 * 0.5; for (let k = 0, q = 0; k < L * 4; k++) { q += f * (1 + k / L * 0.1) / R * 6.2832; d[(at + k) % n] += Math.sin(q) * Math.exp(-k / L) * Math.min(1, k / 30) * v; } }
    s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); if (p) g.connect(p); (p || g).connect(this.master); s.start(); this.brook = { g: g.gain, p: p?.pan };
  }
  // オープンワールドだけで使う音。滝の水音と、夜の虫。虫は、3匹が少しずつずれて鳴く、つなぎ目のない6秒
  fields() {
    if (this.bed.fall) return; this.air('fall', [['lowpass', 700, 1, 0.31], ['bandpass', 1900, 0.5, 0.43], ['highpass', 5000, 0.12, 0.37]]);
    const c = this.ctx, R = c.sampleRate, n = R * 6, b = c.createBuffer(2, n, R), s = c.createBufferSource(), g = c.createGain(); for (const [f, gap, len, v, p, t0] of [[4350, 1.5, 0.95, 0.5, 0.25, 0.1], [3820, 1.2, 0.5, 0.34, 0.8, 0.5], [5100, 2, 1.3, 0.22, 0.55, 0.9]]) for (let t = t0; t < 6; t += gap) for (let i = 0, L = len * R; i < L; i++) { const q = i / L, w = Math.sin(i / R * f * 6.2832) * (0.5 + 0.5 * Math.sin(i / R * 34 * 6.2832)) ** 2 * Math.min(1, q * 6) * (1 - q) ** 0.7 * v, k = (Math.floor(t * R) + i) % n; b.getChannelData(0)[k] += w * (1 - p); b.getChannelData(1)[k] += w * p; }
    s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.master); s.start(); this.bed.bug = g.gain;
  }
  // 場所と時刻に合わせて、まわりの音を混ぜる。o は roam-ui.js が0.25秒ごとに作る。鳥やカモメは、ときどき鳴く
  wild(o) {
    if (this.ctx?.state !== 'running' || !this.bed.fall || !this.lp) return; const t = this.ctx.currentTime, set = (g, v) => g?.setTargetAtTime(v, t, 0.5), C = this.cry ||= { bird: t + 2, gull: t + 5, cicada: t + 4 }, by = (r, h) => { const a = rnd(0, 6.283), d = rnd(r * 0.5, r); return { x: this.lp.x + Math.sin(a) * d, y: this.lp.y + h, z: this.lp.z + Math.cos(a) * d }; };
    set(this.bed.sea, o.sea * 0.11); set(this.bed.fall, o.fall * 0.16); set(this.brook?.g, o.river * 0.1); set(this.bed.city, o.city * 0.05); set(this.bed.wood, o.wood * 0.045); set(this.bed.bug, o.night * (1 - o.town) * (1 - o.sea * 0.8) * 0.04);
    if (t > C.bird) { C.bird = t + rnd(2.5, 9); if (o.night < 0.3 && Math.random() > o.town * 0.7) this.bird(by(26, 6)); } if (t > C.gull) { C.gull = t + rnd(9, 22); if (o.port && o.night < 0.4) this.gull(by(40, 14)); } if (t > C.cicada) { C.cicada = t + rnd(7, 15); if (o.dusk) this.cicada(by(38, 8)); }
  }
  // 小鳥。短い声を2〜5回。高さの動きは、そのたびに変える
  bird(at) { const o = this.out(at, 0.12, 0.35, 90), f = rnd(2300, 3900), n = Math.floor(rnd(2, 6)), up = Math.random() < 0.5; for (let i = 0; i < n; i++) { const k = f * rnd(0.94, 1.06), d = i * rnd(0.11, 0.17); this.tn(o, 'sine', k * (up ? 0.8 : 1.25), k, 0.075, 0.6, d); if (i % 2) this.tn(o, 'sine', k * 1.18, k * 0.94, 0.06, 0.4, d + 0.05); } }
  gull(at) { const o = this.out(at, 0.1, 0.4, 130), n = Math.floor(rnd(2, 5)), f = rnd(980, 1240); for (let i = 0; i < n; i++) { const d = i * 0.36; this.tn(o, 'sawtooth', f * 0.8, f * 1.3, 0.1, 0.2, d); this.tn(o, 'sawtooth', f * 1.3, f * 0.86, 0.26, 0.26, d + 0.07); this.tn(o, 'triangle', f * 2.6, f * 1.7, 0.24, 0.16, d + 0.07); } }
  // 池に近いほど水音が大きい。ヒグラシと遠くの鐘は、ときどき聞こえる
  dusk(t) {
    const C = this.cue ||= { at: 0, cicada: t + 2.5, bell: t + 9 }; if (t < C.at) return; C.at = t + 0.2;
    const q = this.lp, [w, h] = this.pond, dx = clamp(q.x, -w, w) - q.x, dz = clamp(q.z, -h, h) - q.z, d = Math.hypot(dx, dz, q.y - 1.6); this.brook.g.setTargetAtTime(0.055 / (1 + (d / 5) ** 2), t, 0.2); this.brook.p?.setTargetAtTime(d > 0.5 ? clamp((Math.cos(this.ly) * dx - Math.sin(this.ly) * dz) / d, -1, 1) * 0.7 : 0, t, 0.2);
    if (t > C.cicada) { C.cicada = t + rnd(6, 15); this.cicada(); } if (t > C.bell) { C.bell = t + rnd(75, 120); this.bell(); }
  }
  // ヒグラシ。高い音を細かく切り、だんだん遅く、低くする
  cicada(at) {
    const o = this.out(at || { x: rnd(27, 50), y: 9, z: rnd(-36, 36) }, 0.17, 0.5, 120); if (!o) return; const c = this.ctx, g = c.createGain(), f = rnd(3900, 4700), n = Math.round(rnd(26, 40)), t0 = c.currentTime + 0.05; g.gain.value = 0; g.connect(o); let t = t0;
    for (let i = 0; i < n; i++) { const q = i / n, s = 0.082 + q * 0.05, v = Math.min(1, (i + 1) / 5) * (1 - q) ** 0.6; g.gain.setTargetAtTime(v, t, 0.008); g.gain.setTargetAtTime(v * 0.12, t + s * 0.45, 0.014); t += s; } g.gain.setTargetAtTime(0, t, 0.03);
    for (const [r, v] of [[1, 0.7], [1.012, 0.25], [0.5, 0.06], [2, 0.12]]) { const s = c.createOscillator(), k = c.createGain(); s.frequency.setValueAtTime(f * r * 1.02, t0); s.frequency.linearRampToValueAtTime(f * r * 0.93, t); k.gain.value = v; s.connect(k); k.connect(g); s.start(t0); s.stop(t + 0.2); }
  }
  // 遠くの鐘。わずかにずれた2つの音を重ねて、うなりを出す
  bell() {
    const o = this.out({ x: 60, y: 20, z: -14 }, 0.25, 0.7, 320), c = this.ctx, t = c.currentTime + 0.02; if (!o) return;
    for (const [f, v, d] of [[110, 1, 7], [110.9, 0.7, 7], [220.6, 0.5, 4.5], [262, 0.34, 3.4], [330, 0.2, 2.2], [523, 0.12, 1.2], [742, 0.06, 0.6]]) { const s = c.createOscillator(), g = c.createGain(); s.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.4, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0004, t + d); s.connect(g); g.connect(o); s.start(t); s.stop(t + d + 0.05); }
  }
  ambient() {
    this.air('sea', [['lowpass', 420, 1, 0.13], ['bandpass', 1100, 0.5, 0.087], ['highpass', 3800, 0.1, 0.13]]); const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.master); this.bed.city = g.gain; this.stage(this.place, this.pond);
    const src = (type, f, v) => { const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; const q = c.createGain(); q.gain.value = v; n.connect(l); l.connect(q); q.connect(g); n.start(); return q; }; this.rainGain = src('highpass', 5200, this.raining ? 0.35 : 0).gain; src('lowpass', 170, 2.4);
    for (const [f, v] of [[41.2, 0.35], [82.4, 0.2], [123.5, 0.1]]) { const o = c.createOscillator(), q = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.frequency.value = 260; l.frequency.value = 0.05 + Math.random() * 0.06; lg.gain.value = v * 0.5; q.gain.value = v; l.connect(lg); lg.connect(q.gain); o.connect(lp); lp.connect(q); q.connect(g); o.start(); l.start(); }
  }
  listener(cam, yaw) { this.lp = cam.position; this.ly = yaw; if (this.pond && this.ctx?.state === 'running') this.dusk(this.ctx.currentTime); }
  out(at, vol, wet, far = 45) { // 位置から左右と距離を付ける
    const c = this.ctx, g = c.createGain(); let v = vol, pan = 0, dull = 18000; if (at && this.lp) { const dx = at.x - this.lp.x, dz = at.z - this.lp.z, d = Math.hypot(dx, dz, (at.y ?? 0) - this.lp.y); v *= 1 / (1 + (d / (far * 0.22)) ** 1.5); if (d > 0.5) pan = clamp((Math.cos(this.ly) * dx - Math.sin(this.ly) * dz) / d, -1, 1) * 0.8; dull = clamp(16000 / (1 + d * 0.11), 900, 16000); }
    if (v < 0.004) return null; g.gain.value = v; const l = c.createBiquadFilter(); l.frequency.value = dull; const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pan; g.connect(l); l.connect(p); p.connect(this.master); if (wet) { const w = c.createGain(); w.gain.value = wet; p.connect(w); w.connect(this.verb); } return g;
  }
  ns(o, type, f1, f2, dur, v, delay = 0, q = 0.7) { if (!o || this.n > 70) return; const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f); f.connect(g); g.connect(o); this.n++; s.onended = () => this.n--; s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  tn(o, type, f1, f2, dur, v, delay = 0) { if (!o || this.n > 70) return; const c = this.ctx, t = c.currentTime + delay, s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f1, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(g); g.connect(o); this.n++; s.onended = () => this.n--; s.start(t); s.stop(t + dur + 0.02); }
  // 作っておいた音を鳴らす。続けて同じ音にならないように選ぶ
  smp(id, at, me, { rate = 1, vol = 1, delay = 0 } = {}) {
    const B = this.bank?.[id]; if (!B) return false; const L = LV[id.replace(/F$/, '')]; if (this.n > 70) return true; const o = this.out(at, L[me ? 0 : 1] * vol, L[me ? 2 : 3], L[4] || 45); if (!o) return true;
    const s = this.ctx.createBufferSource(), last = (this.picked ||= {})[id]; let i = Math.floor(Math.random() * B.length); if (i === last) i = (i + 1) % B.length; this.picked[id] = i; s.buffer = B[i]; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); s.connect(o); this.n++; s.onended = () => { this.n--; }; s.start(this.ctx.currentTime + delay); if (me && /^rl_|^bolt/.test(id)) this.rl = s; return true;
  }
  // 運転している間のエンジン音と、横すべりの音。k=速さの割合 gas=踏み込み skid=横すべりの速さ。降りたら null を渡す
  engine(s) {
    if (this.ctx?.state !== 'running') return; const c = this.ctx, t = c.currentTime; if (!s) { if (this.mot?.on) { this.mot.on = false; this.mot.g.setTargetAtTime(0, t, 0.12); this.mot.sk.setTargetAtTime(0, t, 0.05); } return; }
    const M = this.mot ||= (() => {
      const g = c.createGain(), lp = c.createBiquadFilter(), osc = [[1, 'sawtooth', 0.34], [0.5, 'square', 0.22], [2.01, 'triangle', 0.16]].map(([r, type, v]) => { const o = c.createOscillator(), q = c.createGain(); o.type = type; q.gain.value = v; o.connect(q); q.connect(lp); o.start(); return [o.frequency, r]; }); g.gain.value = 0; lp.frequency.value = 400; lp.connect(g); g.connect(this.master);
      const hiss = (type, f, q) => { const n = c.createBufferSource(), l = c.createBiquadFilter(), k = c.createGain(); n.buffer = this.noise; n.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; k.gain.value = 0; n.connect(l); l.connect(k); n.start(); return k; }, road = hiss('lowpass', 420, 0.5), skid = hiss('bandpass', 1150, 5); road.connect(g); skid.connect(this.master); return { g: g.gain, lp: lp.frequency, osc, road: road.gain, sk: skid.gain };
    })(); M.on = true; const sky = s.sky, gear = sky ? 0.3 + s.k * 0.7 : s.k < 0.28 ? s.k / 0.28 : s.k < 0.6 ? 0.35 + (s.k - 0.28) / 0.32 * 0.65 : 0.5 + (s.k - 0.6) / 0.4 * 0.5, f = sky ? 58 + s.k * 34 + s.gas * 5 : 38 + gear * 62 + s.gas * 9; for (const [q, r] of M.osc) q.setTargetAtTime(f * r, t, 0.06);
    M.lp.setTargetAtTime(s.wind ? 24 : 260 + gear * 520 + s.gas * 420, t, 0.08); M.g.setTargetAtTime(0.085 + s.gas * 0.05 + s.k * 0.03, t, 0.08); M.road.setTargetAtTime(s.wind || (sky ? s.air ? 0.5 + s.k * 0.9 : s.k * 0.7 : s.air ? 0 : s.k * 1.1), t, 0.1); M.sk.setTargetAtTime(s.air ? 0 : clamp((s.skid - 2.2) / 7, 0, 1) * 0.16, t, 0.05);
  }
  // 置きかえた音。作れていなければ false を返し、下の合成に任せる
  baked(k, at, me, v) {
    if (this.rl && me && (k === 'board' || k.startsWith('sk_')) || k === 'die') { try { this.rl?.stop(); } catch { /* もう鳴り終わっている */ } this.rl = null; } // 中断したリロードの音は止める
    const S = (id, o) => this.smp(id, at, me, o);
    switch (k) {
      case 'shot': if (!S(me ? v : v + 'F')) return false; if (v === 'scatter' && me) S('pump', { delay: 0.3 }); if (v === 'sniper' && me) S('bolt', { delay: 0.3 }); return true;
      case 'reload': return S('rl_' + v); case 'impact': return S(v === 'metal' ? 'metal' : v === 'water' ? 'splash' : 'stone');
      case 'step': return S(FOOT[v] || k); case 'land': if (FOOT[v]) S(FOOT[v], { vol: 1.6 }); return S(k); case 'jump': if (v === 'water') S('splash'); return false; // 床に合わせた足音
      case 'hit': case 'head': return S(k, { delay: 0.028 }); // 銃声の頭と重ならないよう、少しだけ遅らせる
      case 'boom': return S(k, v === 'nade' ? { rate: 1.28, vol: 0.92 } : undefined);
      case 'kill': case 'assist': return S(k, { delay: 0.04 });
      case 'hurt': case 'die': case 'whiz': case 'cannon': case 'punch': case 'mstep': case 'mland': case 'dry': case 'kon': return S(k);
      case 'pin': case 'toss': return S(k); case 'clink': if (v?.on === 'water') return S('splash', { vol: 2 }); return S(k, { vol: Math.min(1, v.v / 9) });
    } return false;
  }
  play(k, at, me, v) {
    if (!this.ctx || this.ctx.state !== 'running') return; if (this.baked(k, at, me, v)) return; const r = 0.96 + Math.random() * 0.08; let o;
    switch (k) {
      case 'shot': o = this.out(at, me ? 0.62 : 0.9, me ? 0.22 : 0.45, 70);
        if (v === 'scatter') { this.ns(o, 'lowpass', 2600 * r, 160, 0.34, 1.25); this.ns(o, 'highpass', 2200, 1200, 0.05, 0.6); this.tn(o, 'sine', 150 * r, 34, 0.24, 1.3); if (me) { this.ns(o, 'bandpass', 1700, 1200, 0.05, 0.3, 0.3, 3); this.ns(o, 'bandpass', 2600, 1800, 0.05, 0.3, 0.42, 3); } break; }
        if (v === 'smg') { this.ns(o, 'bandpass', 1900 * r, 700, 0.07, 0.85, 0, 0.8); this.tn(o, 'sine', 240 * r, 80, 0.06, 0.65); if (me) this.ns(o, 'bandpass', 5000, 3800, 0.02, 0.18, 0.035, 3); break; }
        if (v === 'burst') { this.ns(o, 'highpass', 3000 * r, 1800, 0.03, 0.7); this.ns(o, 'bandpass', 1900 * r, 420, 0.16, 0.95, 0, 0.7); this.tn(o, 'sine', 210 * r, 52, 0.12, 0.95); this.tn(o, 'sawtooth', 900 * r, 180, 0.05, 0.2); break; }
        this.ns(o, 'highpass', 2600 * r, 1500, 0.035, 0.7); this.ns(o, 'bandpass', 1500 * r, 380, 0.13, 0.95, 0, 0.6); this.tn(o, 'sine', 190 * r, 48, 0.11, 0.95); this.tn(o, 'square', 620 * r, 120, 0.035, 0.16); if (me) this.ns(o, 'bandpass', 4200, 3400, 0.03, 0.16, 0.055, 3); break;
      case 'beep': o = this.out(at, 0.3, 0.1, 40); this.tn(o, 'square', 1900, 1900, 0.045, 0.3); this.tn(o, 'triangle', 2850, 2850, 0.05, 0.4); break;
      case 'clink': o = this.out(at, 0.3, 0.2, 40); this.tn(o, 'triangle', 1480 * r, 1400, 0.12, 0.5); break; case 'pin': case 'toss': o = this.out(at, 0.24); this.ns(o, 'bandpass', 900, 2200, 0.12, 0.6); break;
      case 'block': o = this.out(at, 0.34, 0.3, 40); this.tn(o, 'sine', 1300 * r, 520, 0.16, 0.5); this.ns(o, 'bandpass', 3600, 1800, 0.06, 0.4, 0, 3); break;
      case 'ready': o = this.out(null, 0.3, 0.3); this.tn(o, 'triangle', 660, 660, 0.12, 0.5); this.tn(o, 'triangle', 990, 990, 0.26, 0.5, 0.09); break;
      case 'sk_tank': o = this.out(at, 0.6, 0.35, 70); this.ns(o, 'bandpass', 300, 1900, 0.55, 1); this.tn(o, 'sawtooth', 70, 260, 0.5, 0.4); break;
      case 'dash': o = this.out(at, 0.7, 0.35, 70); this.ns(o, 'bandpass', 2400, 500, 0.6, 1.1); this.tn(o, 'sawtooth', 300, 70, 0.5, 0.45); break;
      case 'boom': o = this.out(at, 1, 0.7, 90); this.tn(o, 'sine', 110, 24, 0.7, 1.5); this.ns(o, 'lowpass', 2200, 70, 0.9, 1.5); this.ns(o, 'highpass', 2600, 1300, 0.1, 0.5); break;
      case 'sk_assassin': o = this.out(at, 0.4, 0.6, 40); this.tn(o, 'sine', 620, 90, 0.5, 0.7); this.ns(o, 'bandpass', 3200, 300, 0.5, 0.6, 0, 1.4); break;
      case 'uncloak': o = this.out(at, 0.34, 0.5, 40); this.tn(o, 'sine', 120, 640, 0.22, 0.6); this.ns(o, 'bandpass', 500, 3000, 0.2, 0.5, 0, 1.4); break;
      case 'sk_support': o = this.out(at, 0.5, 0.6, 60); [330, 495, 660].forEach((f, n) => this.tn(o, 'triangle', f, f * 1.01, 0.8, 0.4, n * 0.07)); this.tn(o, 'sine', 90, 180, 0.5, 0.7); break;
      case 'zone': o = this.out(null, 0.36, 0.5); [392, 523, 784].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.4, 0.4, i * 0.09)); this.tn(o, 'sine', 98, 98, 0.5, 0.6); break;
      case 'zoneGet': o = this.out(null, 0.3, 0.3); this.tn(o, 'triangle', 587, 587, 0.1, 0.5); this.tn(o, 'triangle', 880, 880, 0.24, 0.5, 0.08); break; case 'zoneLost': o = this.out(null, 0.3, 0.3); this.tn(o, 'triangle', 440, 440, 0.1, 0.5); this.tn(o, 'triangle', 311, 311, 0.28, 0.5, 0.1); break;
      case 'domeEnd': o = this.out(at, 0.34, 0.5, 50); this.tn(o, 'triangle', 660, 220, 0.4, 0.5); break;
      case 'sk_esper': o = this.out(at, 0.5, 0.4, 70); this.tn(o, 'sawtooth', 90, 820, 0.45, 0.35); this.tn(o, 'sine', 300, 1900, 0.45, 0.4); break;
      case 'beam': o = this.out(at, 0.8, 0.6, 90); this.tn(o, 'sawtooth', 130, 88, 1.1, 0.6); this.tn(o, 'square', 262, 176, 1.1, 0.22); this.ns(o, 'bandpass', 1900, 900, 1.1, 1, 0, 0.8); this.tn(o, 'sine', 70, 34, 0.5, 1.2); break;
      // 車
      case 'door': o = this.out(at, 0.5, 0.12, 36); this.ns(o, 'lowpass', 900 * r, 180, 0.13, 1.3); this.tn(o, 'sine', 120 * r, 52, 0.12, 0.9); this.ns(o, 'bandpass', 2700, 1800, 0.03, 0.4, 0.05, 3); break;
      case 'ignite': o = this.out(at, 0.34, 0.12, 40); for (let i = 0; i < 4; i++) this.ns(o, 'bandpass', 420, 300, 0.06, 0.8, 0.12 + i * 0.085, 2); this.tn(o, 'sawtooth', 48, 96, 0.34, 0.6, 0.46); this.ns(o, 'lowpass', 700, 240, 0.34, 0.9, 0.46); break;
      case 'horn': o = this.out(at, 0.3, 0.3, 110); for (const [f, t] of [[392, 0], [494, 0], [392, 0.2], [494, 0.2]]) { this.tn(o, 'square', f, f * 0.995, t ? 0.34 : 0.14, 0.2, t); this.tn(o, 'sawtooth', f * 1.003, f, t ? 0.34 : 0.14, 0.16, t); } break;
      case 'crash': { const q = clamp(v / 14, 0.3, 1); o = this.out(at, 0.75 * q, 0.25, 70); this.ns(o, 'lowpass', 2100, 130, 0.3, 1.5); this.tn(o, 'sine', 130 * r, 38, 0.22, 1.2); this.ns(o, 'bandpass', 3100 * r, 1500, 0.22, 0.7, 0.02, 2.4); this.tn(o, 'triangle', 860 * r, 620, 0.18, 0.2, 0.03); break; }
      case 'ram': o = this.out(at, 0.7, 0.2, 60); this.ns(o, 'lowpass', 1200, 120, 0.2, 1.5); this.tn(o, 'sine', 150 * r, 40, 0.2, 1.4); break;
      case 'chute': o = this.out(at, 0.6, 0.25, 60); this.ns(o, 'bandpass', 500 * r, 1500, 0.16, 1.2, 0, 1.2); this.ns(o, 'lowpass', 900, 160, 0.3, 1.5, 0.14); this.tn(o, 'sine', 110, 48, 0.2, 0.8, 0.15); break; // 布が開いて、風をはらむ
      case 'put': o = this.out(at, 0.5, 0.12, 34); this.ns(o, 'lowpass', 900 * r, 240, 0.06, 1); this.tn(o, 'triangle', 210 * r, 120, 0.09, 0.7); this.ns(o, 'bandpass', 2400, 1500, 0.03, 0.4, 0.05, 2); break; // 木づちで打つ音
      case 'unput': o = this.out(at, 0.5, 0.14, 34); for (const [d, f] of [[0, 1900], [0.05, 1300], [0.1, 900]]) this.ns(o, 'bandpass', f * r, f * 0.6, 0.06, 0.8, d, 1.6); this.tn(o, 'triangle', 170 * r, 70, 0.12, 0.5); break;
      case 'no': o = this.out(at, 0.3, 0.05, 20); for (const d of [0, 0.09]) this.tn(o, 'square', 190, 170, 0.05, 0.35, d); break;
      case 'bump': o = this.out(at, 0.4, 0.1, 50); this.ns(o, 'lowpass', 600, 110, 0.18, 1.2); this.tn(o, 'sine', 90, 42, 0.16, 1); break;
      // オープンワールド
      case 'place': o = this.out(null, 0.26, 0.6); [392, 587, 784].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.9 - i * 0.1, 0.34, i * 0.11)); break;
      case 'take': o = this.out(null, 0.4, 0.5); this.tn(o, 'sine', 98, 49, 0.6, 0.9); [392, 494, 587, 784].forEach((f, i) => { this.tn(o, 'triangle', f, f, 0.7, 0.34, i * 0.1); this.tn(o, 'sawtooth', f / 2, f / 2, 0.5, 0.07, i * 0.1); }); [587, 784, 988].forEach(f => this.tn(o, 'triangle', f, f, 1.2, 0.2, 0.46)); break;
      case 'gate': o = this.out(null, 0.5, 0.7); this.tn(o, 'sine', 50, 38, 1.5, 1.1); this.ns(o, 'lowpass', 300, 110, 1.4, 1); [147, 220, 294].forEach((f, i) => this.tn(o, 'sawtooth', f, f * 1.005, 1.3, 0.16, 0.2 + i * 0.05)); this.tn(o, 'triangle', 587, 587, 1, 0.24, 0.55); break;
      case 'boss': o = this.out(null, 0.5, 0.7); [[73, 0], [77.8, 0.02], [110, 0.34], [103.8, 0.36]].forEach(([f, d]) => this.tn(o, 'sawtooth', f, f * 0.98, 0.95, 0.3, d)); this.tn(o, 'sine', 60, 30, 1.1, 1.2); this.ns(o, 'bandpass', 500, 180, 0.9, 0.6, 0, 1); break;
      case 'chest': o = this.out(null, 0.36, 0.35); this.ns(o, 'bandpass', 900, 500, 0.07, 1, 0, 1.6); this.tn(o, 'square', 190, 120, 0.05, 0.3); this.ns(o, 'bandpass', 1600, 2600, 0.16, 0.4, 0.06, 2); [784, 988, 1175, 1568, 1976].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.42, 0.24, 0.12 + i * 0.055)); break;
      case 'chip': o = this.out(null, 0.32, 0.35); [659, 988, 1319].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.34, 0.4, i * 0.07)); this.tn(o, 'sine', 330, 660, 0.3, 0.4); break;
      case 'shake': o = this.out(null, 0.42, 0.25); for (const d of [0, 0.13, 0.26, 0.42, 0.53, 0.66]) { this.ns(o, 'bandpass', 2100 + d * 700, 1500, 0.05, 0.8, d, 4); this.tn(o, 'triangle', 620 + d * 160, 480, 0.04, 0.3, d); } break;
      case 'lot': o = this.out(null, 0.34, 0.6); [587, 622, 784, 880, 1175].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.7, 0.34, i * 0.1)); this.tn(o, 'sine', 294, 294, 1.1, 0.35); this.ns(o, 'highpass', 6000, 8000, 0.3, 0.1, 0.4); break;
      case 'locked': o = this.out(at, 0.5, 0.15, 30); for (const d of [0, 0.13]) { this.ns(o, 'bandpass', 1500, 1100, 0.045, 0.9, d, 3); this.tn(o, 'square', 150, 110, 0.05, 0.4, d); } break;
      case 'rank': o = this.out(null, 0.38, 0.5); [523, 659, 784, 1047, 1319].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.34 + i * 0.1, 0.34, i * 0.075)); this.tn(o, 'sine', 131, 262, 0.6, 0.5); this.ns(o, 'highpass', 5000, 9000, 0.6, 0.12, 0.26); break;
      case 'quest': o = this.out(null, 0.21, 0.5); this.tn(o, 'sine', 659, 659, 0.5, 0.5); this.tn(o, 'sine', 880, 880, 0.7, 0.5, 0.14); this.tn(o, 'triangle', 1760, 1760, 0.3, 0.1, 0.14); break;
      case 'done': o = this.out(null, 0.32, 0.45); [587, 784, 1175].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.42 + i * 0.12, 0.38, i * 0.085)); break;
      case 'ring': { const f = 587 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19][Math.min(8, (v || 1) - 1)] / 12); o = this.out(null, 0.5, 0.4); this.tn(o, 'triangle', f, f, 0.3, 0.5); this.tn(o, 'sine', f * 2, f * 2, 0.4, 0.24, 0.03); break; }
      case 'event': o = this.out(null, 0.32, 0.5); [[554, 0], [740, 0.11], [554, 0.22], [831, 0.33]].forEach(([f, d]) => this.tn(o, 'triangle', f, f, 0.22, 0.42, d)); this.tn(o, 'sine', 110, 110, 0.6, 0.5); break;
      case 'gone': o = this.out(null, 0.26, 0.4); this.tn(o, 'triangle', 440, 440, 0.16, 0.4); this.tn(o, 'triangle', 330, 311, 0.4, 0.4, 0.13); break;
      case 'alarm': o = this.out(at, 0.55, 0.4, 90); for (const d of [0, 0.15]) { this.tn(o, 'square', 880, 1240, 0.11, 0.3, d); this.tn(o, 'triangle', 1760, 2480, 0.11, 0.3, d); } break;
      case 'splash': o = this.out(at, 0.5, 0.25, 40); this.ns(o, 'lowpass', 1500, 180, 0.5, 1.2); this.ns(o, 'bandpass', 1100, 3200, 0.42, 0.7, 0.05, 0.8); this.tn(o, 'sine', 180, 60, 0.22, 0.7); break;
      case 'travel': o = this.out(null, 0.34, 0.6); this.ns(o, 'bandpass', 260, 3400, 0.5, 0.8, 0, 1); this.tn(o, 'sine', 196, 784, 0.42, 0.4); this.tn(o, 'triangle', 784, 784, 0.6, 0.3, 0.4); break;
      case 'pad': o = this.out(at, 0.46, 0.35, 50); this.ns(o, 'bandpass', 420, 2600, 0.36, 0.9, 0, 1); this.tn(o, 'sine', 130, 620, 0.3, 0.7); this.tn(o, 'triangle', 930, 1240, 0.2, 0.2, 0.05); break;
      case 'hanabi': o = this.out(at, 0.9, 0.7, 170); this.tn(o, 'sine', 88, 30, 0.6, 1.3); this.ns(o, 'lowpass', 1400, 90, 0.8, 1); for (let i = 0; i < 9; i++) this.ns(o, 'highpass', 4200, 3000, 0.035, 0.24, 0.25 + Math.random() * 0.7); break;
      // メック
      case 'coreWarn': o = this.out(null, 0.34, 0.4); for (let i = 0; i < 3; i++) this.tn(o, 'triangle', 440, 440, 0.14, 0.5, i * 0.2); break;
      case 'core': o = this.out(null, 0.42, 0.6); [220, 330, 440, 660].forEach((f, i) => this.tn(o, 'sawtooth', f, f * 1.01, 0.9 - i * 0.1, 0.16, i * 0.08)); this.tn(o, 'sine', 55, 110, 0.9, 0.9); break;
      case 'board': o = this.out(at, 0.7, 0.4, 80); this.ns(o, 'bandpass', 3200, 300, 0.42, 1, 0, 0.9); this.tn(o, 'sawtooth', 520, 60, 0.4, 0.3); this.tn(o, 'sawtooth', 48, 130, 0.8, 0.45, 0.55); this.ns(o, 'bandpass', 900, 2600, 0.25, 0.5, 0.7, 2); this.tn(o, 'square', 180, 180, 0.06, 0.3, 0.95); this.tn(o, 'triangle', 660, 660, 0.1, 0.4, 1.2); this.tn(o, 'triangle', 990, 990, 0.24, 0.4, 1.3); break;
      case 'mland': o = this.out(at, 1, 0.5, 90); this.tn(o, 'sine', 90, 26, 0.45, 1.5); this.ns(o, 'lowpass', 1600, 90, 0.5, 1.2); this.ns(o, 'bandpass', 2600, 900, 0.14, 0.5, 0.01, 2); break;
      case 'mstep': o = this.out(at, me ? 0.3 : 0.62, 0.2, 50); this.tn(o, 'sine', 84 * r, 34, 0.18, 1.1); this.ns(o, 'lowpass', 900 * r, 160, 0.14, 0.9); this.ns(o, 'bandpass', 2100 * r, 1300, 0.07, 0.22, 0.03, 3); this.tn(o, 'sawtooth', 210 * r, 300 * r, 0.16, 0.06, 0.12); break;
      case 'cannon': o = this.out(at, me ? 0.8 : 1, 0.6, 90); this.tn(o, 'sine', 150 * r, 30, 0.42, 1.5); this.ns(o, 'lowpass', 3000, 130, 0.45, 1.4); this.ns(o, 'highpass', 2400, 1300, 0.06, 0.6); if (me) { this.ns(o, 'bandpass', 1300, 900, 0.07, 0.35, 0.62, 3); this.tn(o, 'square', 150, 100, 0.06, 0.3, 0.9); } break;
      case 'swing': o = this.out(at, 0.6, 0.2, 50); this.ns(o, 'bandpass', 500, 1700, 0.2, 1, 0, 1); this.tn(o, 'sawtooth', 90, 240, 0.18, 0.3); break;
      case 'punch': o = this.out(at, 0.9, 0.4, 70); this.tn(o, 'sine', 170, 34, 0.26, 1.5); this.ns(o, 'lowpass', 2400, 200, 0.2, 1.2); this.ns(o, 'bandpass', 3000, 1800, 0.05, 0.6, 0, 2); break;
      case 'mend': o = this.out(at, 0.6, 0.4, 60); this.ns(o, 'bandpass', 4200, 900, 0.7, 0.8, 0, 0.8); this.tn(o, 'sawtooth', 160, 34, 0.8, 0.35); break;
      case 'mhit': o = this.out(at, 0.3, 0.2, 40); this.tn(o, 'triangle', 1250 * r, 620, 0.09, 0.5); this.ns(o, 'bandpass', 3400, 2000, 0.05, 0.5, 0, 3); break;
      case 'impact': o = this.out(at, 0.3, 0.2, 30); this.ns(o, 'bandpass', 2400 * r, 800, 0.06, 0.7); this.tn(o, 'triangle', 900 * r, 300, 0.05, 0.2); break;
      case 'whiz': o = this.out(null, 0.2); this.ns(o, 'bandpass', 3600, 1100, 0.09, 0.9, 0, 2); break;
      case 'hit': o = this.out(null, 0.34); this.ns(o, 'bandpass', 3100, 2400, 0.03, 0.8, 0, 2); this.tn(o, 'triangle', 1150, 880, 0.05, 0.5); break;
      case 'head': o = this.out(null, 0.38); this.tn(o, 'triangle', 1750, 1650, 0.11, 0.6); this.tn(o, 'sine', 2620, 2600, 0.14, 0.3); this.ns(o, 'highpass', 5000, 4000, 0.03, 0.5); break;
      case 'assist': o = this.out(null, 0.3, 0.2); this.tn(o, 'triangle', 587, 587, 0.09, 0.35); this.tn(o, 'triangle', 880, 880, 0.18, 0.35, 0.07); break;
      case 'kill': o = this.out(null, 0.42, 0.2); this.tn(o, 'sine', 110, 42, 0.22, 1); this.tn(o, 'triangle', 660, 660, 0.09, 0.35, 0.03); this.tn(o, 'triangle', 990, 990, 0.2, 0.35, 0.1); break;
      case 'hurt': o = this.out(null, 0.5); this.ns(o, 'lowpass', 900, 200, 0.12, 1); this.tn(o, 'sine', 130, 60, 0.13, 0.9); break;
      case 'die': o = this.out(null, 0.6, 0.5); this.tn(o, 'sawtooth', 220, 32, 0.9, 0.5); this.ns(o, 'lowpass', 1200, 90, 0.8, 0.8); break;
      case 'step': o = this.out(at, me ? 0.1 : 0.7, 0.1, 26); this.ns(o, 'lowpass', 520 * r, 180, 0.07, 1); this.ns(o, 'bandpass', 2600 * r, 1700, 0.05, 0.32, 0.012, 1.2); break;
      case 'jump': o = this.out(at, me ? 0.14 : 0.2); this.ns(o, 'bandpass', 700, 1500, 0.09, 0.5); break;
      case 'land': o = this.out(at, me ? 0.3 : 0.3); this.tn(o, 'sine', 105, 45, 0.11, 0.8); this.ns(o, 'lowpass', 1500, 300, 0.1, 0.7); break;
      case 'slide': o = this.out(at, me ? 0.26 : 0.34, 0.1); this.ns(o, 'bandpass', 2200, 700, 0.5, 0.8, 0, 0.8); break;
      case 'reload': o = this.out(at, me ? 0.3 : 0.16); this.ns(o, 'bandpass', 1500, 900, 0.05, 0.8, 0.22, 2); this.tn(o, 'square', 300, 180, 0.03, 0.25, 0.24); this.ns(o, 'bandpass', 900, 1900, 0.05, 0.9, 1.06, 2); this.tn(o, 'square', 190, 120, 0.05, 0.5, 1.08); this.ns(o, 'bandpass', 2600, 1700, 0.05, 0.8, 1.35, 3); this.ns(o, 'bandpass', 1800, 2900, 0.04, 0.9, 1.5, 3); break;
      case 'count': o = this.out(null, 0.3); this.tn(o, 'triangle', 520, 520, 0.1, 0.6); break; case 'go': o = this.out(null, 0.36, 0.3); this.tn(o, 'triangle', 1040, 1040, 0.35, 0.6); this.tn(o, 'triangle', 780, 780, 0.35, 0.4); break;
      case 'ui': o = this.out(null, 0.2); this.tn(o, 'sine', 740, 980, 0.06, 0.6); break;
      case 'win': o = this.out(null, 0.4, 0.4); [523, 659, 784, 1046].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.5, 0.35, i * 0.12)); break; case 'lose': o = this.out(null, 0.4, 0.4); [392, 349, 294, 220].forEach((f, i) => this.tn(o, 'triangle', f, f, 0.55, 0.35, i * 0.16)); break;
    }
  }
}
