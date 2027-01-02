// BGM。楽器の音を先に作っておき(Bank)、譜面(score.js)を少し先まで予約しながら鳴らす(Deck, Music)
import { Kit, hz, Off, seeded, render } from './synth.js';
import { SONGS, barNotes, stepSec, lengthOf, levelOf } from './score.js';
const SWARM = [-19, -11, -5, 0, 6, 12, 18];
// 楽器。[長さ(秒), 左右の数, 作る高さ(音程のない音は空), 作り方]
const MAKE = {
  kick: [0.42, 1, null, k => { const d = k.drive(2.2, k.gain(0.95)); k.osc('sine', 175, k.env(d, 0.001, 0.36), { to2: 47, dt: 0.085 }); k.ns(k.fil('bandpass', 3400, k.env(k.o, 0.0005, 0.016, 0.7), 0.8)); }],
  snare: [0.42, 2, null, k => { const d = k.drive(1.6); k.osc('triangle', 260, k.env(d, 0.001, 0.13, 0.8), { to2: 176, dt: 0.04 }); k.ns(k.fil('highpass', 1500, k.env(d, 0.001, 0.19, 0.62))); for (const s of [-1, 1]) k.ns(k.fil('bandpass', 2300 + s * 500, k.env(k.pan(s * 0.8), 0.002, 0.36, 0.3)), 0.01 + s * 0.004); }],
  clap: [0.36, 2, null, k => { for (const [t, p, d] of [[0, -0.5, 0.03], [0.011, 0.5, 0.03], [0.023, 0, 0.26]]) k.ns(k.fil('bandpass', 1500, k.env(k.pan(p), 0.001, d, 0.9, t), 1.1), t); }],
  hat: [0.07, 1, null, k => { const e = k.env(k.fil('highpass', 7600), 0.0005, 0.05, 0.6); k.ns(e); for (const f of [3170, 4230, 5390, 7010]) k.osc('square', f, k.gain(0.09, e)); }],
  open: [0.3, 1, null, k => { const e = k.env(k.fil('highpass', 6800), 0.001, 0.26, 0.5); k.ns(e); for (const f of [3170, 4230, 5390, 7010]) k.osc('square', f, k.gain(0.09, e)); }],
  ride: [0.7, 2, null, k => { const e = k.env(k.fil('highpass', 4200), 0.001, 0.62, 0.34); k.ns(k.gain(0.35, e)); [2210, 2890, 3530, 4720, 6130].forEach((f, i) => k.osc('square', f, k.gain(0.13, k.pan(i % 2 ? 0.5 : -0.5, e)))); }],
  crash: [2.4, 2, null, k => { for (const s of [-1, 1]) k.ns(k.sweep(k.fil('bandpass', 1, k.env(k.pan(s * 0.9), 0.002, 2.2, 0.75), 0.4), 8200, 4200, 2, 0), 0.02 + s * 0.01); k.osc('sine', 78, k.env(k.drive(1.5), 0.002, 0.7, 0.7), { to2: 31, dt: 0.5 }); }],
  tom: [0.6, 1, [36, 44], (k, f) => { const d = k.drive(1.8); k.osc('sine', f * 2.1, k.env(d, 0.001, 0.5), { to2: f, dt: 0.07 }); k.ns(k.fil('lowpass', 900, k.env(d, 0.001, 0.07, 0.6))); }],
  rise: [3.4, 2, null, k => { for (const s of [-1, 1]) { const g = k.gain(0, k.pan(s * 0.7)); g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.6, 3.3); g.gain.linearRampToValueAtTime(0, 3.38); const l = k.sweep(k.fil('bandpass', 1, g, 1.3), 500, 9000, 3.3); k.ns(l, 0.02 + s * 0.01); k.osc('sawtooth', 110, k.gain(0.08, l), { to2: 880, dt: 3.3, det: s * 12 }); } }],
  bass: [0.95, 1, [28, 33, 38, 43], (k, f) => { const d = k.drive(2.6, k.gain(0.8)), l = k.sweep(k.fil('lowpass', 1, k.env(d, 0.002, 0.9, 0.85, 0, 0.4), 5), 2700, 380, 0.22); for (const s of [-8, 8]) k.osc('sawtooth', f, k.gain(0.42, l), { det: s }); k.osc('square', f * 2, k.gain(0.12, l)); k.osc('sine', f, k.env(k.o, 0.002, 0.9, 0.34, 0, 0.5)); }],
  reese: [2.9, 1, [28, 33, 38, 43], (k, f) => { const d = k.drive(1.7, k.fil('highpass', 75, k.gain(0.62))), l = k.fil('lowpass', 620, d, 2); l.frequency.setValueAtTime(900, 0); l.frequency.exponentialRampToValueAtTime(330, 1.2); l.frequency.linearRampToValueAtTime(700, 2.8); for (const s of [-17, 2, 15]) k.osc('sawtooth', f * 2, k.gain(0.3, l), { det: s }); k.osc('sine', f, k.env(k.o, 0.006, 2.8, 0.5, 0, 0.7)); }],
  saw: [0.75, 2, [57, 62, 67, 72], (k, f) => { const l = k.sweep(k.fil('lowpass', 1, k.env(k.o, 0.002, 0.7, 1, 0, 0.3), 1), 9000, 1700, 0.3); SWARM.forEach((d, i) => k.osc('sawtooth', f, k.gain(0.13, k.pan((i % 2 ? 1 : -1) * i / 7, l)), { det: d })); }],
  pad: [3.2, 2, [57, 62, 67, 72], (k, f) => { const g = k.gain(0), l = k.fil('lowpass', 900, g); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.9, 0.5); g.gain.setValueAtTime(0.9, 2.2); l.frequency.setValueAtTime(700, 0); l.frequency.linearRampToValueAtTime(1900, 2.6); SWARM.forEach((d, i) => k.osc('sawtooth', f, k.gain(0.12, k.pan((i % 2 ? 1 : -1) * (0.3 + i / 10), l)), { det: d * 0.8 })); k.osc('triangle', f / 2, k.gain(0.16, l)); }],
  lead: [1.9, 2, [64, 69, 74, 79, 84], (k, f) => { const d = k.drive(1.7, k.gain(0.75)), l = k.fil('lowpass', 1, k.env(d, 0.006, 1.8, 0.8, 0, 0.55), 1.4); k.sweep(l, 7400, 3000, 0.4); for (const [s, p] of [[-9, -0.6], [0, 0], [9, 0.6]]) k.osc('sawtooth', f, k.gain(0.26, k.pan(p, l)), { det: s, vib: 16 }); k.osc('square', f / 2, k.gain(0.16, l), { vib: 16 }); }],
  pluck: [0.42, 1, [57, 62, 67, 72, 77, 82], (k, f) => { const l = k.sweep(k.fil('lowpass', 1, k.env(k.o, 0.001, 0.36, 0.9), 6), 5200, 500, 0.13); k.osc('sawtooth', f, k.gain(0.3, l)); k.osc('square', f, k.gain(0.2, l), { det: 9 }); }],
  bell: [2, 2, [66, 71, 76, 81], (k, f) => { for (const s of [-1, 1]) { const o = k.osc('sine', f, k.env(k.pan(s * 0.5), 0.002, 1.9, 0.42), { det: s * 5 }), m = k.env(k.o, 0.001, 0.7, f * 1.3); m.disconnect(); m.connect(o.frequency); k.osc('sine', f * 2, m); k.osc('triangle', f, k.env(k.pan(s * 0.3), 0.004, 1.2, 0.16)); } }],
  gtr: [1.5, 2, [40, 45, 50], (k, f) => { for (const s of [-1, 1]) { const cab = k.fil('highpass', 95, k.fil('peaking', 1500, k.fil('lowpass', 4300, k.pan(s * 0.85, k.gain(0.42)), 0.9), 0.9), 0.8), d = k.drive(9, cab), e = k.env(d, 0.002, 1.4, 0.5, 0, 0.25); for (const [r, v] of [[1, 1], [1.4983, 0.75], [2, 0.5]]) k.osc('sawtooth', f * r, k.gain(0.34 * v, e), { det: s * 7 + r }); k.ns(k.fil('bandpass', 2400, k.env(d, 0.001, 0.02, 0.25))); } }],
};
// 和の楽器。大太鼓、当たり鉦、三味線、琴、笛。神社の曲が来たときに初めて作る
const WA = {
  taiko: [1, 1, [36, 43], (k, f) => { const d = k.drive(1.6, k.gain(0.9)); k.osc('sine', f * 1.75, k.env(d, 0.001, 0.85, 0.95), { to2: f, dt: 0.05 }); k.osc('sine', f * 2.7, k.env(d, 0.001, 0.24, 0.34), { to2: f * 1.6, dt: 0.05 }); k.ns(k.fil('lowpass', 1300, k.env(d, 0.0008, 0.07, 0.75))); k.ns(k.fil('bandpass', 3000, k.env(k.o, 0.0005, 0.02, 0.35), 0.8)); }],
  kane: [0.2, 1, null, k => { const e = k.env(k.fil('highpass', 2200), 0.0005, 0.17, 0.5); for (const [f, v] of [[2480, 0.5], [3910, 0.4], [5630, 0.3], [7340, 0.2]]) k.osc('triangle', f, k.gain(v, e)); k.ns(k.fil('bandpass', 6000, k.env(k.o, 0.0005, 0.012, 0.5), 1)); }],
  sham: [0.55, 1, [52, 57, 62, 67, 72], (k, f) => { const b = k.fil('peaking', 1150, k.fil('highpass', 170, k.gain(0.8)), 1.1); b.gain.value = 9; const d = k.drive(2.4, b), l = k.sweep(k.fil('lowpass', 1, k.env(d, 0.0008, 0.42, 0.85), 2.2), 6800, 900, 0.2); k.osc('sawtooth', f * 1.02, k.gain(0.36, l), { to2: f, dt: 0.03 }); k.osc('square', f, k.gain(0.14, l), { det: 6 }); k.ns(k.fil('bandpass', 1900, k.env(k.o, 0.0005, 0.028, 0.9), 0.9)); k.osc('sine', 210, k.env(k.o, 0.0005, 0.05, 0.3), { to2: 120, dt: 0.04 }); }],
  koto: [1, 1, [57, 62, 67, 72, 77, 82], (k, f) => { const e = k.env(k.o, 0.001, 0.95, 0.62); k.osc('triangle', f * 1.012, k.gain(0.62, e), { to2: f, dt: 0.04 }); for (const [r, v, d] of [[2, 0.3, 0.4], [3.01, 0.2, 0.22], [4.02, 0.12, 0.14], [6.05, 0.08, 0.07]]) k.osc('sine', f * r, k.env(k.o, 0.0008, d, v)); k.ns(k.fil('bandpass', 2600, k.env(k.o, 0.0005, 0.016, 0.42), 1.2)); }],
  fue: [1.9, 1, [69, 74, 79, 84], (k, f) => { const e = k.env(k.o, 0.028, 1.8, 0.62, 0, 0.62); k.osc('sine', f * 0.955, k.gain(0.8, e), { to2: f, dt: 0.06, vib: 30 }); k.osc('sine', f * 1.93, k.gain(0.24, e), { to2: f * 2, dt: 0.06, vib: 30 }); k.osc('triangle', f * 2.95, k.gain(0.07, e), { to2: f * 3, dt: 0.06, vib: 30 }); k.ns(k.fil('bandpass', f * 2, k.gain(0.5, e), 5)); k.ns(k.fil('bandpass', f * 1.5, k.env(k.o, 0.004, 0.08, 0.3), 1.2)); }],
};
// 混ぜる量。[音量, 通り道, 残響へ, やまびこへ, 余韻(秒)]
const MIX = {
  kick: [0.47, 'drum', 0, 0, 0.3], snare: [0.67, 'drum', 0.1, 0, 0.3], clap: [1.28, 'drum', 0.14, 0, 0.3], hat: [1.13, 'drum', 0, 0, 0.1], open: [0.8, 'drum', 0.02, 0, 0.2], ride: [0.9, 'drum', 0, 0, 0.5], crash: [0.27, 'drum', 0.2, 0, 1], tom: [0.28, 'drum', 0.12, 0, 0.4], rise: [0.24, 'drum', 0.2, 0, 0.1],
  taiko: [0.35, 'drum', 0.2, 0, 0.5], kane: [0.34, 'drum', 0.1, 0, 0.12], sham: [0.44, 'syn', 0.12, 0.08, 0.06], koto: [0.46, 'syn', 0.2, 0.22, 0.35], fue: [0.37, 'top', 0.3, 0.2, 0.12],
  bass: [0.28, 'bass', 0, 0, 0.03], reese: [0.25, 'bass', 0, 0, 0.06], gtr: [0.42, 'bass', 0.05, 0, 0.05], saw: [0.48, 'syn', 0.16, 0.1, 0.12], pad: [0.2, 'syn', 0.3, 0, 0.5], pluck: [0.5, 'syn', 0.1, 0.28, 0.1], lead: [0.42, 'top', 0.18, 0.2, 0.14], bell: [0.36, 'top', 0.34, 0.25, 0.8],
};
const PAN = { hat: 0.18, open: -0.2, kane: 0.3, sham: -0.22 };
// 楽器を1つずつ作る。鳴らす直前ではなく、ここで重い計算を済ませる
async function build(rate, set, bank) {
  const C = Off(), noise = seeded(new C(1, 8, rate), 1.9);
  await Promise.all(Object.entries(set).map(async ([id, [sec, ch, roots, f]]) => { bank[id] = await Promise.all((roots || [60]).map(async m => { const c = new C(ch, Math.ceil(sec * rate), rate); f(new Kit(c, noise), hz(m)); return [m, await render(c)]; })); })); return bank;
}
export const makeWa = (rate, bank) => build(rate, WA, bank);
export async function makeBank(rate) {
  const C = Off(), bank = await build(rate, MAKE, {});
  const v = seeded(new C(1, 8, rate), 3.4).getChannelData(0), ir = new C(2, 8, rate).createBuffer(2, Math.ceil(rate * 1.7), rate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; lp += (v[i + k * Math.floor(rate * 1.7)] - lp) * (0.75 - t * 0.35); d[i] = t < 0.014 ? 0 : lp * Math.exp(-t * 3.9) * 0.9; } } bank.ir = ir;
  return bank;
}
// 1曲ぶんの通り道。曲を替えるときは、これごと入れ替える
export class Deck {
  constructor(c, bank, name, to, t0) {
    Object.assign(this, { c, bank, name, S: SONGS[name], bar: 0, t: t0, ends: false }); const G = (v, n) => { const g = c.createGain(); g.gain.value = v; if (n) g.connect(n); return g; }; const low = c.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 32; low.connect(to); this.out = G(this.S.vol, low);
    const drum = G(1, this.out), pump = this.pump = G(1, this.out), top = G(1, this.out), br = this.bright = c.createBiquadFilter(); br.frequency.value = this.S.calm ? 5200 : 9000; br.connect(pump);
    const verb = c.createConvolver(); verb.normalize = true; verb.buffer = bank.ir; verb.connect(G(1.6, pump)); this.verb = G(1, verb);
    const dl = c.createDelay(2), fb = G(0.36, dl), hp = c.createBiquadFilter(); dl.delayTime.value = stepSec(this.S) * 3; hp.type = 'bandpass'; hp.frequency.value = 1900; hp.Q.value = 0.5; dl.connect(hp); hp.connect(fb); hp.connect(G(0.8, pump)); this.echo = G(1, dl);
    this.lane = {}; const bus = { drum, bass: pump, syn: br, top }; for (const [id, [v, b, vb, ec]] of Object.entries(MIX)) { const g = G(v, null); let to2 = bus[b]; if (PAN[id] && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = PAN[id]; p.connect(to2); to2 = p; } g.connect(to2); if (vb) g.connect(G(vb, this.verb)); if (ec) g.connect(G(ec, this.echo)); this.lane[id] = g; }
  }
  note(t, [, id, m, l, v]) {
    const B = this.bank[id]; if (!B) return; // まだできていない楽器は鳴らさない
    const c = this.c, s = c.createBufferSource(), g = c.createGain(), len = l * stepSec(this.S), off = MIX[id][4]; let b = B[0]; if (m != null) for (const q of B) if (Math.abs(q[0] - m) < Math.abs(b[0] - m)) b = q;
    s.buffer = b[1]; if (m != null) s.playbackRate.value = 2 ** ((m - b[0]) / 12); g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + len); g.gain.linearRampToValueAtTime(0, t + len + off); s.connect(g); g.connect(this.lane[id]); s.start(t); s.stop(t + len + off + 0.01);
    if (id === 'kick') { const p = this.pump.gain; p.setTargetAtTime(this.S.calm ? 0.75 : 0.42, t, 0.004); p.setTargetAtTime(1, t + 0.05, 0.06); } // ドラムに合わせて伴奏が沈む
  }
  // until秒まで予約する。modeは小節の頭で読む
  run(until, mode) {
    while (!this.ends && this.t < until) {
      if (this.S.next && this.bar >= lengthOf(this.S)) { this.ends = true; break; }
      const st = stepSec(this.S), N = this.pend ||= barNotes(this.name, this.bar, mode()).sort((a, b) => a[0] - b[0]);
      while (N.length && this.t + N[0][0] * st < until) { const n = N.shift(); this.note(this.t + n[0] * st, n); }
      if (N.length) break; if (this.t + 16 * st - 0.01 > until) break; this.t += 16 * st; this.bar++; this.pend = null;
    }
  }
  // 画面が重くて予約が間に合わなかったとき、まとめて鳴らさずに先へ飛ぶ
  skip(now) { if (this.ends) return false; const next = !this.pend ? 0 : this.pend.length ? this.pend[0][0] : 16, late = now - this.t - next * stepSec(this.S); if (late > 0.04) { this.t += late + 0.06; return true; } return false; }
  stop(t, fade) { this.ends = true; const g = this.out.gain; g.setTargetAtTime(0, t, fade / 4); setTimeout(() => this.out.disconnect(), (fade + 0.5) * 1000); }
}
const AHEAD = 0.3;
export class Music {
  constructor() { this.vol = 0.6; this.all = 0.7; this.on = true; this.want = null; this.deck = null; this.m = { heat: 0, final: false, mech: false }; this.soft = false; this.key = 0; }
  // 音を出せるようになったら一度だけ呼ばれる
  open(c) {
    if (this.c || !Off()) return; this.c = c; this.gain = c.createGain(); this.gain.gain.value = 0; this.dip = c.createGain(); this.wall = c.createBiquadFilter(); this.wall.frequency.value = 20000; this.wall.Q.value = 0.3; this.wall.connect(this.dip); this.dip.connect(this.gain); this.gain.connect(c.destination); this.level();
    makeBank(c.sampleRate).then(b => { this.bank = b; this.begin(0.06); }, () => { this.broken = true; }); this.timer = setInterval(() => this.tick(), 60);
  }
  get silent() { return !this.on || !this.vol || !this.all || !this.bank; }
  level() { if (this.gain) this.gain.gain.setTargetAtTime(this.on && !this.hid ? this.vol * this.all * 0.85 : 0, this.c.currentTime, 0.06); }
  set({ vol = this.vol, all = this.all, on = this.on }) { Object.assign(this, { vol, all, on }); this.level(); }
  hide(h) { if (this.hid === h) return; this.hid = h; this.level(); if (!h && this.deck) this.deck.skip(this.c.currentTime); }
  // 曲を替える。holdなら溜めだけ鳴らして、dropで頭から始める
  play(name, { hold = false, fade = 0.9 } = {}) { if (this.want === name && !hold && !this.held) return; this.want = name; this.held = hold; this.key = 0; this.m = { heat: 0, final: false, mech: false }; if (!this.bank) return; this.deck?.stop(this.c.currentTime, fade); this.deck = null; this.begin(0.05); }
  begin(wait) {
    if (!this.bank || !this.want) return; if (SONGS[this.want].wa && !this.wa) { this.wa = true; makeWa(this.c.sampleRate, this.bank).catch(() => {}); }
    const t = this.c.currentTime + wait; this.deck = new Deck(this.c, this.bank, this.want, this.wall, t); if (!this.held) return;
    const D = this.deck; D.ends = true; D.note(t, [0, 'crash', null, 8, 0.5]); D.note(t, [0, 'rise', null, 24, 0.9]); for (const m of [52, 59, 64]) D.note(t, [0, 'pad', m + (SONGS[this.want].up || 0), 26, 1.2]);
  }
  drop() { if (!this.held) return; this.held = false; if (!this.bank) return; this.deck?.stop(this.c.currentTime, 0.12); this.deck = null; this.begin(0.03); }
  // 毎フレームの様子。激しさは自然に冷めていく
  feel(dt, { add = 0, final, mech, soft }) { const m = this.m; m.heat = Math.min(1, Math.max(0, m.heat - dt * 0.07) + add); m.final = final; m.mech = mech; if (soft !== this.soft && this.c) { this.soft = soft; this.wall.frequency.cancelScheduledValues(this.c.currentTime); this.wall.frequency.setTargetAtTime(soft ? 520 : 20000, this.c.currentTime, soft ? 0.12 : 0.25); } }
  duck(k) { if (!this.c) return; const g = this.dip.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - k, t, 0.01); g.setTargetAtTime(1, t + 0.18, 0.22); }
  tick() {
    const D = this.deck; if (!D || this.held || this.hid || this.c.state !== 'running') return; const t = this.c.currentTime; D.skip(t);
    D.run(t + AHEAD, () => { if (this.m.final) this.key = 2; return { level: levelOf(this.m), mech: this.m.mech, key: D.S.calm || D.S.next ? 0 : this.key }; });
    if (D.ends && D.S.next) { if (t > D.t + 1.2) { this.deck = null; const n = D.S.next; D.stop(t, 1); this.want = n; this.begin(0.1); } }
  }
}
