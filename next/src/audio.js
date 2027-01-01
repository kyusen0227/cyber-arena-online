// 効果音と環境音をすべてその場で合成する
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Audio3 {
  constructor() { this.vol = 0.7; this.raining = false; this.place = 'station'; this.ctx = null; this.n = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; comp.release.value = 0.14; this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 2; this.noise = c.createBuffer(1, len, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // ビルの谷間の残響
    const ir = c.createBuffer(2, c.sampleRate * 1.5, c.sampleRate); for (let k = 0; k < 2; k++) { const b = ir.getChannelData(k); for (let i = 0; i < b.length; i++) { const t = i / c.sampleRate; b[i] = (Math.random() * 2 - 1) * Math.exp(-t * 5.5) * (t < 0.012 ? 0 : 1) * (1 + (Math.abs(t - 0.11 - k * 0.02) < 0.006 ? 3 : 0)); } }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.5; this.vg = vg.gain; this.verb.connect(vg); vg.connect(this.master);
    this.ambient();
  }
  set volume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  set rain(on) { this.raining = on; if (this.rainGain) this.rainGain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.3); }
  // ステージごとの環境音。街は低いうなり、海は波と風。開けた海では残響を減らす
  stage(id) { this.place = id; if (!this.ctx) return; const t = this.ctx.currentTime, sea = id === 'sea'; this.cityG.setTargetAtTime(sea ? 0 : 0.05, t, 0.4); this.seaG.setTargetAtTime(sea ? 0.11 : 0, t, 0.4); this.vg.setTargetAtTime(sea ? 0.14 : 0.5, t, 0.2); }
  waves() {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.master); this.seaG = g.gain;
    for (const [type, f, v, hz] of [['lowpass', 420, 1, 0.13], ['bandpass', 1100, 0.5, 0.087], ['highpass', 3800, 0.1, 0.13]]) { const n = c.createBufferSource(), l = c.createBiquadFilter(), q = c.createGain(), o = c.createOscillator(), k = c.createGain(); n.buffer = this.noise; n.loop = true; l.type = type; l.frequency.value = f; q.gain.value = v; o.frequency.value = hz; k.gain.value = v * 0.7; o.connect(k); k.connect(q.gain); n.connect(l); l.connect(q); q.connect(g); n.start(); o.start(); }
  }
  ambient() {
    this.waves(); const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.master); this.cityG = g.gain; this.stage(this.place);
    const src = (type, f, v) => { const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; const q = c.createGain(); q.gain.value = v; n.connect(l); l.connect(q); q.connect(g); n.start(); return q; }; this.rainGain = src('highpass', 5200, this.raining ? 0.35 : 0).gain; src('lowpass', 170, 2.4);
    for (const [f, v] of [[55, 0.35], [82.4, 0.2], [110.3, 0.12]]) { const o = c.createOscillator(), q = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.frequency.value = 260; l.frequency.value = 0.05 + Math.random() * 0.06; lg.gain.value = v * 0.5; q.gain.value = v; l.connect(lg); lg.connect(q.gain); o.connect(lp); lp.connect(q); q.connect(g); o.start(); l.start(); }
  }
  listener(cam, yaw) { this.lp = cam.position; this.ly = yaw; }
  out(at, vol, wet, far = 45) { // 位置から左右と距離を付ける
    const c = this.ctx, g = c.createGain(); let v = vol, pan = 0, dull = 18000; if (at && this.lp) { const dx = at.x - this.lp.x, dz = at.z - this.lp.z, d = Math.hypot(dx, dz, (at.y ?? 0) - this.lp.y); v *= 1 / (1 + (d / (far * 0.22)) ** 1.5); if (d > 0.5) pan = clamp((Math.cos(this.ly) * dx - Math.sin(this.ly) * dz) / d, -1, 1) * 0.8; dull = clamp(16000 / (1 + d * 0.11), 900, 16000); }
    if (v < 0.004) return null; g.gain.value = v; const l = c.createBiquadFilter(); l.frequency.value = dull; const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pan; g.connect(l); l.connect(p); p.connect(this.master); if (wet) { const w = c.createGain(); w.gain.value = wet; p.connect(w); w.connect(this.verb); } return g;
  }
  ns(o, type, f1, f2, dur, v, delay = 0, q = 0.7) { if (!o || this.n > 70) return; const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f); f.connect(g); g.connect(o); this.n++; s.onended = () => this.n--; s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  tn(o, type, f1, f2, dur, v, delay = 0) { if (!o || this.n > 70) return; const c = this.ctx, t = c.currentTime + delay, s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f1, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(g); g.connect(o); this.n++; s.onended = () => this.n--; s.start(t); s.stop(t + dur + 0.02); }
  play(k, at, me, v) {
    if (!this.ctx || this.ctx.state !== 'running') return; const r = 0.96 + Math.random() * 0.08; let o;
    switch (k) {
      case 'shot': o = this.out(at, me ? 0.62 : 0.9, me ? 0.22 : 0.45, 70);
        if (v === 'scatter') { this.ns(o, 'lowpass', 2600 * r, 160, 0.34, 1.25); this.ns(o, 'highpass', 2200, 1200, 0.05, 0.6); this.tn(o, 'sine', 150 * r, 34, 0.24, 1.3); if (me) { this.ns(o, 'bandpass', 1700, 1200, 0.05, 0.3, 0.3, 3); this.ns(o, 'bandpass', 2600, 1800, 0.05, 0.3, 0.42, 3); } break; }
        if (v === 'smg') { this.ns(o, 'bandpass', 1900 * r, 700, 0.07, 0.85, 0, 0.8); this.tn(o, 'sine', 240 * r, 80, 0.06, 0.65); if (me) this.ns(o, 'bandpass', 5000, 3800, 0.02, 0.18, 0.035, 3); break; }
        if (v === 'burst') { this.ns(o, 'highpass', 3000 * r, 1800, 0.03, 0.7); this.ns(o, 'bandpass', 1900 * r, 420, 0.16, 0.95, 0, 0.7); this.tn(o, 'sine', 210 * r, 52, 0.12, 0.95); this.tn(o, 'sawtooth', 900 * r, 180, 0.05, 0.2); break; }
        this.ns(o, 'highpass', 2600 * r, 1500, 0.035, 0.7); this.ns(o, 'bandpass', 1500 * r, 380, 0.13, 0.95, 0, 0.6); this.tn(o, 'sine', 190 * r, 48, 0.11, 0.95); this.tn(o, 'square', 620 * r, 120, 0.035, 0.16); if (me) this.ns(o, 'bandpass', 4200, 3400, 0.03, 0.16, 0.055, 3); break;
      case 'block': o = this.out(at, 0.34, 0.3, 40); this.tn(o, 'sine', 1300 * r, 520, 0.16, 0.5); this.ns(o, 'bandpass', 3600, 1800, 0.06, 0.4, 0, 3); break;
      case 'ready': o = this.out(null, 0.3, 0.3); this.tn(o, 'triangle', 660, 660, 0.12, 0.5); this.tn(o, 'triangle', 990, 990, 0.26, 0.5, 0.09); break;
      case 'sk_tank': o = this.out(at, 0.6, 0.35, 70); this.ns(o, 'bandpass', 300, 1900, 0.55, 1); this.tn(o, 'sawtooth', 70, 260, 0.5, 0.4); break;
      case 'dash': o = this.out(at, 0.7, 0.35, 70); this.ns(o, 'bandpass', 2400, 500, 0.6, 1.1); this.tn(o, 'sawtooth', 300, 70, 0.5, 0.45); break;
      case 'boom': o = this.out(at, 1, 0.7, 90); this.tn(o, 'sine', 110, 24, 0.7, 1.5); this.ns(o, 'lowpass', 2200, 70, 0.9, 1.5); this.ns(o, 'highpass', 2600, 1300, 0.1, 0.5); break;
      case 'sk_assassin': o = this.out(at, 0.4, 0.6, 40); this.tn(o, 'sine', 620, 90, 0.5, 0.7); this.ns(o, 'bandpass', 3200, 300, 0.5, 0.6, 0, 1.4); break;
      case 'uncloak': o = this.out(at, 0.34, 0.5, 40); this.tn(o, 'sine', 120, 640, 0.22, 0.6); this.ns(o, 'bandpass', 500, 3000, 0.2, 0.5, 0, 1.4); break;
      case 'sk_support': o = this.out(at, 0.5, 0.6, 60); [330, 495, 660].forEach((f, n) => this.tn(o, 'triangle', f, f * 1.01, 0.8, 0.4, n * 0.07)); this.tn(o, 'sine', 90, 180, 0.5, 0.7); break;
      case 'domeEnd': o = this.out(at, 0.34, 0.5, 50); this.tn(o, 'triangle', 660, 220, 0.4, 0.5); break;
      case 'sk_esper': o = this.out(at, 0.5, 0.4, 70); this.tn(o, 'sawtooth', 90, 820, 0.45, 0.35); this.tn(o, 'sine', 300, 1900, 0.45, 0.4); break;
      case 'beam': o = this.out(at, 0.8, 0.6, 90); this.tn(o, 'sawtooth', 130, 88, 1.1, 0.6); this.tn(o, 'square', 262, 176, 1.1, 0.22); this.ns(o, 'bandpass', 1900, 900, 1.1, 1, 0, 0.8); this.tn(o, 'sine', 70, 34, 0.5, 1.2); break;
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
      case 'hit': o = this.out(null, 0.34); this.ns(o, 'bandpass', 3100, 2400, 0.03, 0.8, 0, 2); this.tn(o, 'triangle', 1150, 880, 0.05, 0.5); break;
      case 'head': o = this.out(null, 0.38); this.tn(o, 'triangle', 1750, 1650, 0.11, 0.6); this.tn(o, 'sine', 2620, 2600, 0.14, 0.3); this.ns(o, 'highpass', 5000, 4000, 0.03, 0.5); break;
      case 'kill': o = this.out(null, 0.42, 0.2); this.tn(o, 'sine', 110, 42, 0.22, 1); this.tn(o, 'triangle', 660, 660, 0.09, 0.35, 0.03); this.tn(o, 'triangle', 990, 990, 0.2, 0.35, 0.1); break;
      case 'hurt': o = this.out(null, 0.5); this.ns(o, 'lowpass', 900, 200, 0.12, 1); this.tn(o, 'sine', 130, 60, 0.13, 0.9); break;
      case 'die': o = this.out(null, 0.6, 0.5); this.tn(o, 'sawtooth', 220, 32, 0.9, 0.5); this.ns(o, 'lowpass', 1200, 90, 0.8, 0.8); break;
      case 'step': o = this.out(at, me ? 0.1 : 0.34, 0.1, 26); this.ns(o, 'lowpass', 520 * r, 180, 0.07, 1); this.ns(o, 'bandpass', 2600 * r, 1700, 0.05, 0.32, 0.012, 1.2); break;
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
