import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.document ||= { getElementById: () => null }; const { DRAG, TILT } = await import('../src/input.js');
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
test('指で画面の3分の1をなぞっても、真上や真下までは振れない', () => {
  const deg = (px, k) => px * k * 0.0022 * 180 / Math.PI; assert.ok(deg(844 / 3, DRAG.y) < 45, `縦 ${deg(844 / 3, DRAG.y)}`); assert.ok(deg(195, DRAG.x) > 40, '横は、画面の半分で40度より多く回れる'); assert.ok(TILT > 1.3 && TILT < 1.5);
});
test('縦に持ったスマホのボタンは、46px以上で、重ならず、下から200pxに収まる', () => {
  const rule = css.match(/@media\(max-width:820px\) and \(orientation:portrait\)\{#touch button:not\([^)]*\)\{width:(\d+)px[^]*?\n/), base = +rule[1], B = [...rule[0].matchAll(/button\[data-b=(\w+)\]\{right:(\d+)px;bottom:(\d+)px(?:;width:(\d+)px)?/g)].map(([, k, r, b, w]) => ({ k, d: +(w || base), x: +r + (w || base) / 2, y: +b + (w || base) / 2 })), zoom = +css.match(/360px\) and \(orientation:portrait\)\{#touch button:not\(\[data-b=pause\]\)\{zoom:([.\d]+)/)[1];
  assert.equal(B.length, 7); for (const a of B) { assert.ok(a.d * zoom >= 46, a.k); assert.ok(a.y + a.d / 2 <= 200, a.k); for (const b of B) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= (a.d + b.d) / 2, `${a.k}-${b.k}`); }
});
