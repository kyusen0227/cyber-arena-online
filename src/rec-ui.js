// 戦績の画面。中身の計算は records.js
import { WEAPONS, DIFFICULTY } from './config.js';
import { PLACES } from './field.js';
import { TITLES, progress } from './records.js';
const pct = (a, b) => b ? Math.round(a / b * 100) : 0, span = s => s >= 3600 ? [(s / 3600).toFixed(1), '時間'] : [Math.floor(s / 60), '分'];
export function drawRecords(el, r, wear) {
  const sums = [['試合', r.matches, '回'], ['勝率', pct(r.wins, r.matches), '%'], ['撃破', r.kills, ''], ['アシスト', r.assists, ''], ['命中率', pct(r.hits, r.shots), '%'], ['最多撃破', r.most, '人'], ['最大連続', r.best, '人'], ['遊んだ時間', ...span(r.time)]];
  const L = Object.entries(DIFFICULTY), got = Object.keys(TITLES).filter(k => r.got[k]), rest = Object.keys(TITLES).filter(k => !r.got[k]).sort((a, b) => progress(r, b) / TITLES[b].n - progress(r, a) / TITLES[a].n); // あと少しのものから並べる
  const R = r.roam, list = L => `<dl class="sums">${L.map(([a, b, u]) => `<div><dt>${a}</dt><dd>${b}<small>${u}</small></dd></div>`).join('')}</dl>`, open = R.time ? `<section><h3>オープンワールド</h3>${list([['取り返した拠点', R.took, ''], ['砦を落とした', R.wins, '回'], ['宝箱', R.chests, '個'], ['依頼', R.quests, '回'], ['乱入', R.events, '回'], ['行った場所', R.seen.length, ` / ${Object.keys(PLACES).length}`], ['最高ランク', Math.max(1, R.rank), ''], ['遊んだ時間', ...span(R.time)]])}</section>` : '';
  el.innerHTML = `${r.matches || R.time ? '' : '<p>試合を終えると、ここに記録がたまります。</p>'}${list(sums)}${open}
<section><h3>称号（${got.length} / ${Object.keys(TITLES).length}）</h3><div class="patches">${got.length ? [...got, ''].map(k => `<label><input type="radio" name="title" value="${k}"${r.title === k ? ' checked' : ''}><b>${k ? TITLES[k].label : 'なし'}</b><span>${k ? TITLES[k].how : '称号を付けない'}</span></label>`).join('') : ''}${rest.map(k => { const T = TITLES[k], n = progress(r, k); return `<div><i class="n">${n} / ${T.n}${T.unit}</i><b>${T.label}</b><span>${T.how}</span><u><i style="transform:scaleX(${(n / T.n).toFixed(3)})"></i></u></div>`; }).join('')}</div></section>
<section><h3>射撃練習の自己ベスト</h3><table><thead><tr><th>武器</th>${L.map(([, d]) => `<th>${d.label}</th>`).join('')}</tr></thead><tbody>${Object.entries(WEAPONS).map(([w, W]) => `<tr><td>${W.label}</td>${L.map(([l]) => `<td>${r.range[`${w}-${l}`] || '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></section><p>記録は、この端末のブラウザにだけ保存されます。</p>`;
  for (const i of el.querySelectorAll('input')) i.addEventListener('change', () => wear(i.value));
}
