import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const R = new URL('..', import.meta.url).pathname;
test('起動で読む部品は、全部 index.html で先読みしている', () => {
  const seen = new Set(), go = f => { if (seen.has(f)) return; seen.add(f); for (const m of fs.readFileSync(path.join(R, f), 'utf8').matchAll(/(?:^|[;\n}])\s*(?:import|export)\b[^'"`;]*?from\s*['"]([^'"]+)['"]/g)) { const k = m[1]; go(k === 'three' ? 'vendor/three/three.module.min.js' : k.startsWith('three/addons/') ? 'vendor/three/addons/' + k.slice(13) : path.join(path.dirname(f), k)); } };
  go('src/main.js'); const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8'), list = [...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(list.sort(), [...seen].sort()); assert.ok(html.indexOf('importmap') < html.indexOf('modulepreload'));
});
