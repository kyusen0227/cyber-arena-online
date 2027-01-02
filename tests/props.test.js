import test from 'node:test';
import assert from 'node:assert/strict';
import './three-hook.mjs';
import { buildMap } from '../src/map-data.js';
import { Physics } from '../src/physics.js';
import { MOVE } from '../src/config.js';
import { PROPS } from '../src/props-data.js';
const { PLACES, prop } = await import('../src/props.js');

test('小物の形が読み出せて、底が床に着き、色の範囲が正しい', () => {
  for (const [k, p] of Object.entries(PROPS)) {
    const g = prop(k); g.computeBoundingBox(); const b = g.boundingBox; assert.ok(Math.abs(b.min.y) < 1e-3 && Math.abs(b.max.y - p.size[1]) < 1e-3, k); assert.equal(g.index.count, p.t * 3); assert.ok(p.t <= 900, k);
    for (const i of g.index.array) assert.ok(i < p.v); for (const c of g.attributes.color.array) assert.ok(c >= 0 && c <= 1);
  }
});
test('小物は人の入れない所か頭の上にあり、隠れ場所にも浮いた物にもならない', () => {
  for (const [id, list] of Object.entries(PLACES)) {
    const map = buildMap(id), ph = new Physics(map.solids);
    list.forEach(([name, x, y, z, ry], i) => {
      const [w, h, d] = PROPS[name].size, at = `${id} ${i} ${name} (${x}, ${z})`; if (y >= MOVE.height) return; // 頭より上
      assert.ok(ph.blocked(x, z, y), at + ' の中心に人が立てる'); assert.ok(h <= MOVE.crouchHeight, at + ' が高い');
      const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), hx = (w * c + d * s) / 2, hz = (w * s + d * c) / 2;
      // 壁や箱にめり込んでいない（中心が箱の外にある）。外枠は手すりより内側なので除く
      for (const b of map.solids) if (b.k !== 'bound' && b.y0 < y + h && b.y1 > y + 0.02) assert.ok(x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1, `${at} が ${b.k} の中にある`);
      // 下に床、箱、別の小物のどれかがある
      const under = y === 0 || name === 'ring' || map.solids.some(b => Math.abs(b.y1 - y) < 0.02 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) || list.some(([n, a, e, q], j) => j !== i && Math.abs(e + PROPS[n].size[1] - y) < 0.25 && Math.hypot(a - x, q - z) < 0.5);
      assert.ok(under, at + ' が浮いている'); assert.ok(x + hx < map.bounds.x + 0.7 && z + hz < map.bounds.z + 0.7 && Math.min(hx, hz) < 0.45, at);
    });
  }
});
