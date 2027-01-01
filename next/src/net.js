// PeerJS でつなぐ。部屋を作った人の端末へ、参加者が直接つながる。
const PREFIX = 'ca-next-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 読み違えやすい文字は使わない
export const CODE_LEN = 5;
export const normCode = s => String(s || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(CODE_LEN)), n => ABC[n % ABC.length]).join('');
export const netError = { network: 'つなぐためのサーバーに届きませんでした。通信状態を確かめてください。', missing: 'その合言葉の部屋が見つかりません。文字と、部屋が開いているかを確かめてください。', timeout: '時間内につながりませんでした。別の回線（Wi-Fi とモバイル通信など）も試してください。', full: 'その部屋は満員です。', version: 'ゲームの版が違います。ふたりともページを再読み込みしてください。', closed: 'ホストが部屋を閉じました。', lost: '接続が切れました。' };

let loading;
function load() {
  return loading ||= new Promise((ok, ng) => { const s = document.createElement('script'); s.src = new URL('../vendor/peerjs/peerjs.min.js', import.meta.url).href; s.onload = ok; s.onerror = () => { loading = null; ng(new Error('network')); }; document.head.append(s); });
}
async function peer(id) {
  await load(); const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('signal'), o = { debug: 0, ...(local ? { host: location.hostname, port: +location.port, path: '/sig', secure: false } : {}) };
  return id ? new window.Peer(id, o) : new window.Peer(o);
}
// 確実に届く道（文字列）と、遅れないことを優先する道（バイナリ）を1本の接続に通す
function wrap(c) {
  const L = { on: {}, send: s => { if (c.open) c.send(s); }, fast: b => { if (ch?.readyState === 'open') { if (ch.bufferedAmount < 65536) ch.send(b); } else if (c.open && (c.dataChannel?.bufferedAmount || 0) < 65536) c.send(b); }, close: () => { dead = true; c.close(); } }; let ch = null, dead = false;
  try { ch = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 200, ordered: false, maxRetransmits: 0 }); ch.binaryType = 'arraybuffer'; ch.onmessage = e => L.on.bin?.(e.data); } catch { ch = null; }
  c.on('data', d => typeof d === 'string' ? L.on.text?.(d) : d instanceof ArrayBuffer && L.on.bin?.(d)); const gone = () => { if (!dead) { dead = true; L.on.close?.(); } }; c.on('close', gone); c.on('error', gone); return L;
}
export async function openRoom(onLink) {
  for (let n = 0; n < 6; n++) {
    const code = newCode(), p = await peer(PREFIX + code), why = await new Promise(ok => { p.on('open', () => ok('')); p.on('error', e => ok(e.type || 'network')); setTimeout(() => ok('timeout'), 12000); });
    if (!why) {
      let closed = false; p.on('connection', c => c.on('open', () => onLink(wrap(c)))); p.on('disconnected', () => setTimeout(() => { if (!closed && !p.destroyed && p.disconnected) p.reconnect(); }, 2000)); // 試合は続くので、あとから入れるようにつなぎ直す
      return { code, close: () => { closed = true; setTimeout(() => p.destroy(), 400); } };
    }
    p.destroy(); if (why !== 'unavailable-id') throw new Error(why === 'timeout' ? 'timeout' : 'network');
  }
  throw new Error('network');
}
export async function joinRoom(code) {
  const p = await peer(); return new Promise((ok, ng) => {
    const fail = w => { clearTimeout(t); p.destroy(); ng(new Error(w)); }, t = setTimeout(() => fail('timeout'), 15000); let done = false;
    p.on('error', e => { if (!done) fail(e.type === 'peer-unavailable' ? 'missing' : 'network'); });
    p.on('open', () => { const c = p.connect(PREFIX + code, { reliable: true, serialization: 'raw' }); c.on('open', () => { done = true; clearTimeout(t); const L = wrap(c), close = L.close; L.close = () => { close(); setTimeout(() => p.destroy(), 100); }; ok(L); }); });
  });
}
