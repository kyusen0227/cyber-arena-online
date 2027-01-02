// 初めての人への操作の案内。まだしていない操作を1つずつ出し、できたら次へ進む。できたことは覚えておき、もう出さない
import { CLASSES, WEAPONS } from './config.js';
const LIVE = 11, GAP = 1.1, GIVE = 2; // 1つを出しておく秒数、次までの間、この回数見せたら、しなくても終わりにする
// key = [タッチ, キーボード, ゲームパッド] で押す所。b = 光らせるタッチのボタン
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), open = f => (a, s, c) => s.mode === 'roam' && f(a, s, c);
export const STEPS = [
  // オープンワールドだけで出す案内。その場に来たときに教える。宝箱と飛び台は街の中にあるので、歩き始めるまでは待つ
  { k: 'chest', when: open((a, s, c) => c.went > 5 && s.chests.some(q => !q.lock && !s.opened.has(q.id) && far(q, a) < 9 && Math.abs(q.y - a.y) < 3)), ok: open((a, s) => s.save.chests > 0), key: ['宝箱', '宝箱', '宝箱'], text: () => 'そばに立っていると開く' },
  { k: 'pad', when: open((a, s, c) => c.went > 5 && s.map.pads.some(p => far(p.from, a) < 11 && Math.abs(p.from.y - a.y) < 2)), ok: open(a => !!a.hop), key: ['飛び台', '飛び台', '飛び台'], text: () => '乗ると、高い所へ飛べる' },
  { k: 'car', b: 'use', when: open((a, s) => !!s.car), ok: a => !!a.ride, key: ['乗る', 'E', 'Y'], text: () => '車に乗る。仲間も一緒に乗る' },
  { k: 'drive', car: true, ok: (a, s, c) => c.drove > 25, key: ['左側をなぞる', 'WASD', '左スティック'], text: () => '上で進み、左右で曲がる' },
  { k: 'brake', b: 'jump', car: true, when: a => Math.hypot(a.vx, a.vz) > 9, ok: a => a.cmd.jump, key: ['止まる', 'Space', 'A'], text: () => '急ブレーキ。曲がりながらで横すべり' },
  { k: 'leave', b: 'use', car: true, when: (a, s, c) => c.drove > 60, ok: a => a.cmd.use, key: ['降りる', 'E', 'Y'], text: () => '車を降りる' },
  { k: 'sneak', b: 'slide', when: open((a, s) => s.sites.some(S => S.on && S.hot <= 0 && far(S, a) < S.r + 26)), ok: open((a, s) => a.low && s.sites.some(S => S.on && far(S, a) < S.r + 30)), key: ['滑る', 'C', 'B'], text: () => '押し続けてしゃがむと、気づかれにくい' },
  { k: 'map', b: 'map', when: open((a, s) => s.clock > 25 && s.heat <= 0), ok: open((a, s) => !!s.mapped), key: ['左上の地図', 'Tab', 'メニュー'], text: () => '地図を開く' },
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
  start() { Object.assign(this, { now: null, t: 0, wait: 1.5, went: 0, turned: 0, ran: 0, drove: 0, shots: 0, yaw: null, skip: new Set() }); }
  left(s) { return !(this.taught[s.k] >= GIVE) && !this.skip.has(s.k); }
  // 戻り値は { step, changed }。changed のときは保存する
  tick(dt, a, sim) {
    let changed = false; if (sim.phase !== 'live' || !a.alive || a.mech > 0) { if (this.now) { this.now = null; this.wait = GAP; } this.yaw = null; return { step: null, changed }; }
    const car = !!a.ride; if (car) this.drove += Math.hypot(a.vx, a.vz) * dt; if (this.now && !!this.now.car !== car) { this.now = null; this.wait = 0.4; } // 車の中では、車の案内だけを出す
    if (!car) this.went += Math.hypot(a.vx, a.vz) * dt; if (this.yaw !== null && !car) this.turned += Math.abs(a.yaw - this.yaw); this.yaw = a.yaw; if (a.sprinting) this.ran += dt; this.shots = Math.max(this.shots, a.shots);
    for (const s of STEPS) if (this.left(s) && (!!s.car === car || s.k === 'car') && s.ok(a, sim, this)) { this.taught[s.k] = 9; changed = true; if (this.now === s) { this.now = null; this.wait = GAP; } }
    if (this.now) { if ((this.t += dt) > LIVE || this.now.when && !this.now.when(a, sim, this)) { if (this.t > LIVE) { this.taught[this.now.k] = (this.taught[this.now.k] || 0) + 1; this.skip.add(this.now.k); changed = true; } this.now = null; this.wait = GAP; } }
    else if ((this.wait -= dt) <= 0) { this.now = STEPS.find(s => this.left(s) && !!s.car === car && (!s.when || s.when(a, sim, this))) || null; this.t = 0; }
    return { step: this.now, changed };
  }
}
