import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const D = new URL('../src/', import.meta.url);

// GLSL の pow は、底がわずかでもマイナスだと値が決まらない。多くの GPU で「計算不能」になり、環境光やにじみを通して画面が真っ黒になる。
// 0 になるはずの計算も丸め誤差でマイナスになるので、底は max か clamp で 0 以上にそろえる
test('描画の式の pow は、底がマイナスにならない', () => {
  let n = 0;
  for (const f of fs.readdirSync(D).filter(f => f.endsWith('.js'))) {
    const t = fs.readFileSync(new URL(f, D), 'utf8');
    for (const m of t.matchAll(/(?<![\w.])pow\(/g)) {
      let i = m.index + 4, d = 0, a = ''; for (; i < t.length; i++) { const c = t[i]; if (c === ',' && !d) break; if (c === '(') d++; if (c === ')') d--; a += c; }
      const ok = /^(max|clamp)\(/.test(a) || /^1\.-clamp\(/.test(a) || a === 's' && /\bs=max\(/.test(t) || /^L\*\.\d+$/.test(a); n++;
      assert.ok(ok, `${f}:${t.slice(0, m.index).split('\n').length} pow(${a}, …)`);
    }
  }
  assert.ok(n > 10, '式が見つからない');
});
