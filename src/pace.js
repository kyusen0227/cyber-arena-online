// 解像度の自動調整。重いときは下げ、余裕が続けば戻す。
// 下げても速くならないときは、塗り以外が原因なので元の細かさに戻して、それ以上は触らない（省電力で30コマに抑えられた端末など）。
export const PACE = { slow: 1 / 48, fast: 1 / 57, down: 0.15, up: 0.1, min: 0.55, wait: 4, calm: 20, gain: 0.93, worse: 1.35 };
export class Pace {
  constructor(scale = 1) { this.set(scale); }
  set(scale) { this.scale = Math.max(PACE.min, Math.min(1, Number.isFinite(scale) && scale ? scale : 1)); this.slow = this.fast = this.sum = this.ref = this.stuck = 0; this.from = this.scale; }
  // ms=この0.5秒の、1コマの平均時間(秒)。大きさを変えたら true
  tick(ms) {
    if (this.stuck) { if (ms < this.stuck * PACE.worse) return false; this.stuck = this.ref = 0; } // さらに重くなったら、もう一度だけ考え直す
    if (ms > PACE.slow) { this.slow++; this.sum += ms; } else this.slow = this.sum = 0; this.fast = ms < PACE.fast ? this.fast + 1 : 0;
    if (this.slow >= PACE.wait) {
      const avg = this.sum / this.slow; this.slow = this.sum = 0;
      if (this.ref && this.from - this.scale > PACE.down * 1.5 && avg > this.ref * PACE.gain) { this.scale = this.from; this.stuck = avg; this.ref = 0; return true; }
      if (this.scale <= PACE.min + 1e-6) return false; if (!this.ref) { this.ref = avg; this.from = this.scale; }
      this.scale = Math.max(PACE.min, this.scale - PACE.down); return true;
    }
    if (this.fast >= PACE.calm && this.scale < 1) { this.scale = Math.min(1, this.scale + PACE.up); this.fast = this.ref = 0; return true; }
    return false;
  }
}
