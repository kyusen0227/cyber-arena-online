import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace, PACE } from '../src/pace.js';
// 塗りが重い端末: 1コマ = 固定分 + 塗り × 大きさの2乗
const run = (p, fixed, fill, sec, hz = 60) => { const log = [p.scale]; for (let i = 0; i < sec * 2; i++) { const t = Math.max(1 / hz, fixed + fill * p.scale ** 2); if (p.tick(t)) log.push(+p.scale.toFixed(2)); } return log; };
test('軽い端末では何も変えない', () => assert.deepEqual(run(new Pace(), 0.004, 0.006, 60), [1]));
test('塗りが重い端末では、間に合う所まで下げて止まる', () => { const p = new Pace(), log = run(p, 0.004, 0.027, 20); assert.ok(p.scale < 1 && p.scale >= PACE.min, String(log)); assert.ok(0.004 + 0.027 * p.scale ** 2 <= PACE.slow); });
test('下げても速くならない端末では、元の細かさに戻して続ける', () => { const p = new Pace(), log = run(p, 0, 0, 120, 30); assert.equal(p.scale, 1); assert.equal(log.at(-1), 1); assert.ok(log.length <= 4, String(log)); });
test('計算が重いだけの端末でも、ぼやけたままにしない', () => { const p = new Pace(); run(p, 0.03, 0.001, 60); assert.equal(p.scale, 1); });
test('余裕が続けば少しずつ戻す', () => { const p = new Pace(0.7); run(p, 0.003, 0.005, 60); assert.equal(p.scale, 1); });
test('覚えた値がおかしくても範囲に収める', () => { for (const v of [undefined, null, NaN, 0, 'x', 9, -3, 0.1]) { const s = new Pace(v).scale; assert.ok(s >= PACE.min && s <= 1, `${v} ${s}`); } });
