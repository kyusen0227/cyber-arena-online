// タイトル・装備・結果の画面で使う計算の試験
import './three-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, WEAPONS } from '../src/config.js';
import { STAGES } from '../src/map-data.js';
const THREE = await import('three');
const { frameFor, SPOTS } = await import('../src/showcase.js');
const { clsStats, gunStats, mvp, UNIFORM, tagHtml } = await import('../src/kit.js');
const { slot } = await import('../src/hud.js');

test('どの画面の形でも、姿が枠に収まる', () => {
  for (const [W, H, r] of [[1440, 900, { x: 700, y: 40, w: 420, h: 820 }], [390, 664, { x: 0, y: 70, w: 390, h: 250 }], [750, 342, { x: 320, y: 8, w: 200, h: 326 }], [1024, 768, { x: 500, y: 100, w: 90, h: 600 }]]) {
    const f = frameFor(r, W, H, 2, 1.3, 5.2), cam = new THREE.PerspectiveCamera(f.fov, W / H, 0.05, 100); cam.setViewOffset(W, H, f.dx, f.dy, W, H); cam.position.set(0, 1, 5.2); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    for (const [x, y] of [[0, 0], [0, 2], [-0.65, 1], [0.65, 1]]) { const p = new THREE.Vector3(x, y, 0).project(cam), px = (p.x + 1) / 2 * W, py = (1 - p.y) / 2 * H; assert.ok(px >= r.x - 1 && px <= r.x + r.w + 1 && py >= r.y - 1 && py <= r.y + r.h + 1, `${W}x${H} (${x},${y}) → ${px.toFixed(0)},${py.toFixed(0)}`); }
  }
  const z = frameFor({ x: 0, y: 0, w: 0, h: 0 }, 390, 664, 2, 1.3, 5.2); assert.ok(Object.values(z).every(Number.isFinite) && z.fov < 100);
});

test('すべてのステージに立つ場所がある', () => { for (const k of Object.keys(STAGES)) assert.ok(SPOTS[k], k); });
test('オープンワールドのタイトルで立つ場所は、地面の上で、物に埋まらない', async () => {
  const { buildField } = await import('../src/field.js'), { FieldPhysics } = await import('../src/terrain.js'), M = buildField(), P = new FieldPhysics(M.solids, M.terrain), [x, y, z] = SPOTS.roam.at; assert.ok(Math.abs(P.ground(x, z, y + 0.5) - y) < 0.05, String(P.ground(x, z, y + 0.5))); assert.ok(!P.blocked(x, z, y));
});
test('ゲームパッドのメニューボタンは、押した瞬間だけ数える', async () => {
  const { Input } = await import('../src/input.js'), pads = [null, { buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }], me = {}, hit = () => Input.prototype.menu.call(me), B = pads[1].buttons; Object.defineProperty(globalThis.navigator, 'getGamepads', { configurable: true, value: () => pads });
  assert.equal(hit(), false); B[9].pressed = true; assert.deepEqual([hit(), hit()], [true, false]); B[9].pressed = false; hit(); B[8].pressed = true; assert.equal(hit(), true); pads[1] = null; assert.equal(hit(), false);
});

test('性能の棒はゲームの数値から計算され、0から1に収まる', () => {
  for (const k in CLASSES) { assert.match(UNIFORM[k], /^#[0-9a-f]{6}$/); for (const s of clsStats(k)) assert.ok(s.k > 0 && s.k <= 1 && s.label && s.v !== undefined, k + s.label); }
  for (const k in WEAPONS) for (const s of gunStats(k)) assert.ok(s.k > 0 && s.k <= 1, k + s.label);
  assert.equal(clsStats('tank')[0].v, 130); assert.equal(clsStats('tank')[0].k, 1); assert.equal(gunStats('smg').find(s => s.label === '弾数').v, 40);
});

test('一番活躍した人を選ぶ', () => {
  const a = (name, kills, deaths, hits) => ({ name, kills, deaths, hits }); assert.equal(mvp([a('x', 3, 1, 9), a('y', 5, 4, 2)]).name, 'y'); assert.equal(mvp([a('x', 5, 5, 9), a('y', 5, 4, 2)]).name, 'y'); assert.equal(mvp([a('x', 5, 4, 1), a('y', 5, 4, 2)]).name, 'y'); assert.equal(mvp([a('x', 0, 0, 0)]).name, 'x');
});

test('名前に記号が入っていても、タグが壊れない', () => { const h = tagHtml({ title: '<img src=x onerror=1>', sub: '"a"&b', color: '#ffffff' }); assert.ok(!h.includes('<img')); assert.ok(h.includes('&lt;img')); });

test('目印は、ほかの目印や照準と重ならない所へずれる', () => {
  const H = 720, aim = { px: 640, py: 360, w: 26, tall: 26 }, hit = (a, b) => Math.abs(a.px - b.px) < (a.w + b.w) / 2 - 0.2 && Math.abs(a.py - b.py) < (a.tall + b.tall) / 2 - 0.2;
  assert.equal(slot(350, 350, 300, 60, 54, [aim], H), 350, '離れていれば、そのまま');
  assert.ok(slot(362, 362, 640, 60, 54, [aim], H) < 360 - 39, '照準の上にあるときは、上へよける');
  assert.ok(slot(362, 420, 640, 60, 54, [aim], H) > 360 + 39, 'もう下に出ているときは、下のまま。行ったり来たりしない');
  // 左上の地図の裏に入るときは、画面の外へ出さずに、地図の下へ
  const map = { px: 90, py: 105, w: 150, tall: 210 }; assert.ok(Math.abs(slot(120, 120, 80, 60, 54, [map], H) - 237) < 1);
  // 3つの目印がどの向きに並んでも、重ならない
  for (let a = 0; a < 1280; a += 37) for (let b = -60; b <= 60; b += 15) for (const y of [140, 300, 355, 420, 580]) {
    const used = [aim, map]; for (const [dx, dy, w] of [[0, 0, 55], [b, 9, 94], [-b, -14, 94]]) { const px = Math.max(50, Math.min(1230, a + dx)), py = slot(y + dy, y + dy, px, w, 54, used, H), me = { px, py, w, tall: 54 }; for (const u of used) assert.ok(!hit(me, u), `${a} ${b} ${y} ${dx}`); assert.ok(py > 26 && py < H - 26); used.push(me); }
  }
  assert.equal(slot(50, 50, 50, 40, 54, [{ px: 50, py: 50, w: 100, tall: 100 }], 100), 50, '空きがなければ、そのまま');
});
