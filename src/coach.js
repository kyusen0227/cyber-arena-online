// 初めての人への操作の案内。まだしていない操作を1つずつ出し、できたら次へ進む。できたことは覚えておき、もう出さない
import { CLASSES, WEAPONS } from './config.js';
const LIVE = 11, GAP = 1.1, GIVE = 2; // 1つを出しておく秒数、次までの間、この回数見せたら、しなくても終わりにする
// key = [タッチ, キーボード, ゲームパッド] で押す所。b = 光らせるタッチのボタン
export const STEPS = [
  { k: 'skill', b: 'skill', when: (a, s) => s.mode !== 'range' && a.charge >= 100, ok: a => !!a.sk || a.cloak > 0, key: ['スキル', 'Q', 'RB'], text: a => CLASSES[a.cls].skill + 'を使う' },
  { k: 'reload', b: 'reload', when: a => a.ammo <= WEAPONS[a.weapon].mag * 0.5, ok: a => a.reload > 0, key: ['装填', 'R', 'X'], text: () => '弾を入れ直す' },
  { k: 'move', ok: (a, s, c) => c.went > 5, key: ['左側をなぞる', 'WASD', '左スティック'], text: () => '移動する' },
  { k: 'look', ok: (a, s, c) => c.turned > 1.4, key: ['右側をなぞる', 'マウス', '右スティック'], text: () => '見回す' },
  { k: 'fire', b: 'fire', ok: (a, s, c) => c.shots > 2, key: ['撃つ', '左クリック', 'RT'], text: () => '照準を相手に合わせて撃つ' },
  { k: 'run', ok: (a, s, c) => c.ran > 0.8, key: ['左側を奥までなぞる', 'Shift', '左スティックを奥まで'], text: () => '走る' },
  { k: 'ads', b: 'ads', ok: a => a.cmd.ads, key: ['狙う', '右クリック', 'LT'], text: () => '遠い相手は、構えて狙う' },
  { k: 'nade', b: 'nade', when: a => a.nadeCd <= 0, ok: a => a.nadeH > 0.1, key: ['投げる', 'G', 'LB'], text: () => '長押しで狙い、離すとグレネード' },
  { k: 'slide', b: 'slide', ok: a => a.slide > 0, key: ['滑る', 'C', 'B'], text: () => '走りながら押して、すべり込む' },
  { k: 'jump', b: 'jump', ok: a => a.air, key: ['跳ぶ', 'Space', 'A'], text: () => '台の上へ跳び乗る' },
];
export const cleanTaught = v => Object.fromEntries(STEPS.map(s => [s.k, v && typeof v === 'object' && Number.isFinite(v[s.k]) ? v[s.k] : 0]).filter(e => e[1] > 0));
export class Coach {
  constructor(taught) { this.taught = taught; this.start(); }
  start() { Object.assign(this, { now: null, t: 0, wait: 1.5, went: 0, turned: 0, ran: 0, shots: 0, yaw: null, skip: new Set() }); }
  left(s) { return !(this.taught[s.k] >= GIVE) && !this.skip.has(s.k); }
  // 戻り値は { step, changed }。changed のときは保存する
  tick(dt, a, sim) {
    let changed = false; if (sim.phase !== 'live' || !a.alive || a.mech > 0) { if (this.now) { this.now = null; this.wait = GAP; } this.yaw = null; return { step: null, changed }; }
    this.went += Math.hypot(a.vx, a.vz) * dt; if (this.yaw !== null) this.turned += Math.abs(a.yaw - this.yaw); this.yaw = a.yaw; if (a.sprinting) this.ran += dt; this.shots = Math.max(this.shots, a.shots);
    for (const s of STEPS) if (this.left(s) && s.ok(a, sim, this)) { this.taught[s.k] = 9; changed = true; if (this.now === s) { this.now = null; this.wait = GAP; } }
    if (this.now) { if ((this.t += dt) > LIVE || this.now.when && !this.now.when(a, sim)) { if (this.t > LIVE) { this.taught[this.now.k] = (this.taught[this.now.k] || 0) + 1; this.skip.add(this.now.k); changed = true; } this.now = null; this.wait = GAP; } }
    else if ((this.wait -= dt) <= 0) { this.now = STEPS.find(s => this.left(s) && (!s.when || s.when(a, sim))) || null; this.t = 0; }
    return { step: this.now, changed };
  }
}
