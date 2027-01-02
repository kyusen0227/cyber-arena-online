// タグに書く中身。性能はゲームの数値(config.js)から計算するので、調整しても表示がずれない
import { CLASSES, WEAPONS } from './config.js';

export const UNIFORM = { tank: '#e9b23c', assassin: '#a9b4e6', support: '#f0763c', esper: '#d9ae63' }; // 制服の色
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const max = (o, f) => Math.max(...Object.values(o).map(f)), bar = (label, f, o, v, show = f(v), unit = '') => ({ label, v: show, unit, k: f(v) / max(o, f) });
const perSec = W => W.burst / W.interval, power = W => W.body * W.pellets; // 威力は1発（散弾は8発の合計）
export const clsStats = k => { const C = CLASSES[k]; return [bar('体力', c => c.hp, CLASSES, C), bar('速さ', c => Math.round(c.speed * 100), CLASSES, C)]; };
export const gunStats = k => { const W = WEAPONS[k]; return [bar('威力', power, WEAPONS, W, Math.round(power(W)), '/発'), bar('連射', perSec, WEAPONS, W, perSec(W).toFixed(1), '発/秒'), bar('間合い', w => w.pref[1], WEAPONS, W, `${W.pref[0]}〜${W.pref[1]}`, 'm'), bar('弾数', w => w.mag, WEAPONS, W)]; };
// 活躍の度合い。エリア制圧では、守った6秒を1人撃破と同じに数える
export const worth = a => a.kills + (a.cap || 0) / 6;
export const mvp = list => list.slice().sort((a, b) => worth(b) - worth(a) || a.deaths - b.deaths || (b.hits || 0) - (a.hits || 0))[0];
// 服に縫い付けたタグ。top=小さな前置き、sub=横に並べる名前、rows=性能、note=説明、act=押せるときの言葉
export const tagHtml = ({ top, title, sub, rows = [], head, note, act }) => `${top ? `<small>${esc(top)}</small>` : ''}<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}${rows.length ? `<dl>${rows.map(r => `<div><dt>${esc(r.label)}</dt><dd><u><i style="transform:scaleX(${r.k.toFixed(3)})"></i></u></dd><dd>${esc(r.v)}<small>${esc(r.unit || '')}</small></dd></div>`).join('')}</dl>` : ''}${note ? `<p>${head ? `<strong>${esc(head)}</strong>` : ''}${esc(note)}</p>` : ''}${act ? `<em>${esc(act)}</em>` : ''}`;
