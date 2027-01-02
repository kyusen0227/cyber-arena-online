// 射撃練習。一人で60秒、次々に出る的を撃つ。的は撃ち返さない。
// 的の場所は、いま自分から見える床の中から選ぶので、どのステージでも、どこに立っていても遊べる。
import { Sim } from './sim.js';
import { RANGE, WEAPONS } from './config.js';
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
export class RangeSim extends Sim {
  constructor(o) {
    super({ ...o, mode: 'team', human: true, emit: () => {} }); this.emit = o.emit || (() => {});
    Object.assign(this, { mode: 'range', target: Infinity, time: RANGE.time, level: RANGE.levels[o.difficulty] || RANGE.levels.normal, me: this.actors[0] }); this.core.t = Infinity; this.nadeCd = RANGE.nade;
    this.actors = [this.me, ...this.actors.slice(3, 3 + RANGE.targets)]; this.actors.forEach((a, i) => { a.id = i; a.brain = null; if (i) { a.cls = ['tank', 'assassin', 'support', 'esper'][i % 4]; a.name = '的'; a.human = false; } });
    for (const a of this.actors) this.spawn(a);
  }
  // 人が歩いて行ける床。灯籠や屋台の上のような、立てるはずのない所に的を出さない
  get floors() { if (!this.walk) { const q = [this.nav.nearest(this.map.range)], on = new Set(q); while (q.length) for (const l of q.pop().links) if (!on.has(l.n)) { on.add(l.n); q.push(l.n); } this.walk = [...on]; } return this.walk; }
  get far() { return Math.max(12, Math.min(WEAPONS[this.me.weapon].aimT ? RANGE.scope : RANGE.far, WEAPONS[this.me.weapon].pref[1] * 1.3)); } // 的の一番遠い距離。武器の間合いに合わせる
  coreStep() { }
  spawn(a) {
    if (!this.me) return super.spawn(a); // 親の組み立ての途中
    if (a === this.me) { super.spawn(a); const s = this.map.zones[0], q = this.map.range; Object.assign(a, { ...q, yaw: Math.atan2(q.x - s.x, q.z - s.z), protect: 0 }); return; }
    const at = this.place(a); super.spawn(a); const r = this.rand(), L = this.level; Object.assign(a, { ...at, hp: RANGE.hp, maxHp: RANGE.hp, protect: 0, age: 0, lost: 0, act: r < L.move ? 'side' : r < L.move + L.duck ? 'duck' : 'still', flip: 0, side: this.rand() < 0.5 ? -1 : 1 }); a.yaw = Math.atan2(a.x - this.me.x, a.z - this.me.z); this.emit('spawn', { a });
  }
  // 見える床を探す。遠い床ほど広いので、遠くばかりにならないように間引く。なるべく正面から選び、見つからなければ向きの条件をゆるめる
  place(a) {
    const m = this.me, N = this.floors, eye = this.eye(m), far = this.far, near = far * 0.25; let spare = null;
    for (let i = 0; i < 400; i++) {
      const n = N[Math.floor(this.rand() * N.length)], dx = n.x - m.x, dz = n.z - m.z, d = Math.hypot(dx, dz); if (d < near || d > far || this.rand() * d > far * 0.37 || !this.phys.clear(eye, { x: n.x, y: n.y + 1.2, z: n.z }) || this.actors.some(o => o !== a && o !== m && o.alive && Math.hypot(o.x - n.x, o.z - n.z) < 3)) continue;
      spare = { x: n.x, y: n.y, z: n.z }; if (Math.abs(wrap(Math.atan2(-dx, -dz) - m.yaw)) < (i < 250 ? 0.75 : 1.5)) return spare;
    }
    return spare || { ...this.map.points[0] };
  }
  tick(a, dt) {
    if (a === this.me) { a.charge = 0; a.skHeld = true; return super.tick(a, dt); }
    const m = this.me, c = a.cmd; a.age += dt; a.hurtT += dt; c.f = c.r = 0; c.crouch = c.jump = false; a.yaw = Math.atan2(a.x - m.x, a.z - m.z);
    a.lost = this.phys.clear(this.eye(m), { x: a.x, y: a.y + 1.2, z: a.z }) ? 0 : a.lost + dt; if (a.lost > 2.5 || a.age > 14) { this.spawn(a); return; } // 見えなくなった的は出し直す
    if ((a.flip -= dt) <= 0) { a.flip = 0.5 + this.rand() * 0.9; if (a.act === 'side') a.side *= -1; else a.side = this.rand() < 0.5 ? -1 : 1; }
    if (a.act === 'side') { const x = a.x + Math.cos(a.yaw) * a.side, z = a.z - Math.sin(a.yaw) * a.side; if (this.phys.blocked(x, z, a.y) || a.y - this.phys.ground(x, z, a.y) > 0.6) a.side *= -1; c.r = a.side * this.level.speed; if (this.level.jump && !a.air && this.rand() < dt * 0.35) c.jump = true; } else if (a.act === 'duck') c.crouch = a.side > 0;
    this.move(a, dt);
  }
  damage(e, a, v, o = {}) {
    const was = e.alive; super.damage(e, a, v, o); if (!was || e.alive) return; e.respawn = RANGE.again;
    const quick = Math.max(0, Math.round(RANGE.quick * (1 - e.age / RANGE.slow))), pt = RANGE.kill + (o.head ? RANGE.head : 0) + quick; this.score[0] += pt; this.emit('point', { a, e, pt, head: !!o.head });
  }
  get bestKey() { return `${this.me.weapon}-${Object.keys(RANGE.levels).find(k => RANGE.levels[k] === this.level)}`; }
}
export const rangeKeys = () => Object.keys(WEAPONS).flatMap(w => Object.keys(RANGE.levels).map(l => `${w}-${l}`));
