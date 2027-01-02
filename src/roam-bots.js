// オープンワールドのCPU。敵は持ち場を見張り、気づくと仲間に知らせて追ってくる。味方は人のそばについて歩く。
// どちらも、撃ち方や避け方は試合のCPU（bots.js）と同じ。ここでは「どこへ行くか」と「いつ気づくか」だけを決める。
import { BotBrain } from './bots.js';
import { ROAM, PLANE, SKILL, WEAPONS } from './config.js';
import { WATER } from './field.js';

const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// まっすぐ歩いて行けるなら、道は探さない。開けた所ではこれで足りる
const direct = (b, p, big) => { const a = b.a, N = b.sim.nav; return dist(a, p) < 50 && N.straight(a, p, big) ? [{ x: p.x, y: p.y, z: p.z }] : N.path(a, p, big); };

export class GuardBrain extends BotBrain {
  get diff() { if (this.D) return this.D; const d = this.sim.diff, n = Math.min(ROAM.aim.length - 1, (this.squad?.lv || 0) + this.sim.save.round - 1); return this.D = { ...d, err: d.err * ROAM.aim[n], rest: d.rest.map(v => v * ROAM.rest[n]), nade: d.nade * 0.7 }; } // 何人もいるので、1人ずつは試合のCPUより甘くする。はじめの拠点ほど甘い
  route(p, big) { return direct(this, p, big); }
  reset() { super.reset(); Object.assign(this, { spotted: false, wary: 0, stay: this.rnd(0, 5), lookT: this.rnd(0, 2), gaze: this.a.yaw || 0 }); } // spotted=いまの相手を、もう見つけている wary=警戒が残っている秒数 stay=その場にとどまる秒数
  // 組に入って持ち場につく。hot=戦いの最中に来た援軍は、相手のいる方へまっすぐ向かう
  join(squad, post, hot) { this.squad = squad; this.D = null; this.post = post; this.gaze = this.a.yaw; if (hot) this.warn(this.sim.me); }
  get calm() { return !this.target && this.wary <= 0; }
  warn(p) { this.wary = ROAM.calm; if (this.target) return; this.lastSeen = { x: p.x, y: p.y, z: p.z }; this.lostT = 0.5; this.repathT = 0; }
  // ふだんは近くの正面しか見えず、しゃがんだ相手と夜には気づきにくい。警戒すると遠くまで見る
  visible(e) {
    const a = this.a, S = this.sim, dx = e.x - a.x, dz = e.z - a.z, d = Math.hypot(dx, dz), known = this.target === e, calm = this.calm; if (e.cloak > 0 && d > SKILL.cloak.near || e.ride?.kind === 'plane' && e.y - a.y > PLANE.hide) return false; // 高く飛べば気づかれない
    if (d > (known || !calm ? ROAM.alert : (e.low ? ROAM.sneak : ROAM.sight) * (1 - 0.3 * S.night) * (WEAPONS[a.weapon].aimT ? 1.3 : 1))) return false;
    if (!known && Math.abs(wrap(Math.atan2(-dx, -dz) - a.yaw)) > (calm ? 1 : 1.5) && d > (e.low ? 2.2 : 5)) return false;
    return S.phys.clear(S.eye(a), { x: e.x, y: e.y + (e.mech > 0 ? 1.9 : e.low ? 0.7 : 1.35), z: e.z });
  }
  think() { const was = this.target, calm = this.calm; super.think(); const t = this.target; if (!t) return; this.wary = ROAM.calm; this.spotted = true; if (t === was) return; if (calm) this.seenT = -ROAM.notice; this.sim.alarm(this, t); }
  hear(p) { if (this.target) return; const a = this.a, d = dist(p, a); if (d > 46 || this.calm && this.sim.rand() > 0.5) return; this.wary = ROAM.calm; this.alert = { yaw: Math.atan2(a.x - p.x, a.z - p.z), t: 1.4 }; if (d < 32 && this.sim.rand() < 0.3) this.warn(p); }
  hurtBy(e) { super.hurtBy(e); this.wary = ROAM.calm; if (e.alive) this.sim.alarm(this, e); }
  zoneMoved() { } coreOn() { }
  goal() {
    const a = this.a, S = this.sim, Q = this.squad, L = this.lastSeen, weak = a.hp <= a.maxHp * 0.3 && !(a.mech > 0); if (!Q) return a;
    if (Q.storm) return L && this.lostT < 4 && dist(L, a) < 24 ? L : Q.storm; // 襲撃の組は、旗へ押し寄せる
    if (L && this.lostT < 7 && !weak && dist(L, Q) < Q.r + ROAM.leash) return L;
    if (!this.calm) { const P = Q.posts.filter(p => dist(p, a) < 22 && (!weak || !L || dist(p, L) > 14)); return P.length ? P[Math.floor(S.rand() * P.length)] : this.post; } // 見失ったら、近くの持ち場を回って探す
    if (Q.walk) { const w = Q.walk[Q.step % Q.walk.length]; if (dist(w, a) < 5) Q.step++; const t = a.id * 2.1; return { x: w.x + Math.sin(t) * 1.8, y: w.y, z: w.z + Math.cos(t) * 1.8 }; }
    if (this.stay > 0) return a; this.stay = this.rnd(4, 11); const p = this.post; if (dist(p, a) > 7 || S.rand() < 0.5) return p; const t = this.rnd(0, 6.283), r = this.rnd(2, 5); return { x: p.x + Math.sin(t) * r, y: p.y, z: p.z + Math.cos(t) * r };
  }
  update(dt) {
    const a = this.a, c = a.cmd, yaw = a.yaw; this.wary = Math.max(0, this.wary - dt); if (this.squad?.storm) this.wary = Math.max(this.wary, 1); super.update(dt); if (this.target && !this.sim.turns.has(a)) c.fire = c.skill = false; if (!this.calm || a.mech > 0) return; this.spotted = false;
    // 落ち着いている間は、ゆっくり歩き、立ち止まって見回す
    const still = !this.path || this.pi >= this.path.length, pace = this.squad?.walk ? 0.42 : 0.28; c.f *= pace; c.r *= pace; c.sprint = c.jump = c.reload = false; if (still) { this.stay -= dt; if ((this.lookT -= dt) <= 0) { this.lookT = this.rnd(1.6, 4.5); this.gaze = a.yaw + this.rnd(-1.5, 1.5); } a.yaw = yaw + clamp(wrap(this.gaze - yaw), -1.3 * dt, 1.3 * dt); a.pitch *= 1 - Math.min(1, dt * 3); } else { a.yaw = yaw + clamp(wrap(a.yaw - yaw), -3 * dt, 3 * dt); this.gaze = a.yaw; }
  }
}

// 仲間。戦いが始まるまでは撃たず、しゃがめば一緒にしゃがむ。人を置いて先へは行かない
export class BuddyBrain extends BotBrain {
  get diff() { const d = this.sim.diff; return this.D ||= { ...d, err: 0.05, react: 0.5, rest: [0.45, 0.9], burst: [3, 5], nade: 0.2, wary: 0.6, turn: 6.5, scope: 0.8 }; } // 腕前は、難しさによらず同じ
  reset() { super.reset(); this.far = 0; }
  get lead() { return this.sim.me; }
  route(p, big) { return direct(this, p, big); }
  visible(e) { const a = this.a, S = this.sim, d = dist(e, a); if (d > 55) return false; return a.ride ? !(e.cloak > 0 && d > SKILL.cloak.near) && S.phys.clear(S.eye(a), { x: e.x, y: e.y + (e.mech > 0 ? 1.9 : e.low ? 0.7 : 1.35), z: e.z }) : super.visible(e); } // 荷台では、後ろも見張る
  think() { if (this.sim.heat > 0) return super.think(); this.target = null; }
  zoneMoved() { } coreOn() { }
  goal() {
    const a = this.a, S = this.sim, m = this.lead, L = this.lastSeen; if (a.ride || a.chute) return a; if (!S.real) { const H = S.map.homes; return H[Math.floor(S.rand() * H.length)]; } if (!m.alive || m.hop) return a;
    if (L && this.lostT < 5 && a.hp > 35 && dist(L, m) < 30) return L; this.ahd = false; const lead = this.leading, near = Math.abs(a.y - m.y) < 2.5;
    if (lead && near) { const d = dist(a, m), front = -((a.x - m.x) * Math.sin(m.yaw) + (a.z - m.z) * Math.cos(m.yaw)) / (d || 1); if (d > 2.5 && d < 8 && front > 0.5 && Math.hypot(m.vx, m.vz) < 1) return a; const p = this.ahead(); if (p) { this.ahd = true; return p; } }
    if (dist(a, m) < 4.5 && near) return a;
    const at = t => ({ x: m.x + Math.sin(t) * 3, y: m.y, z: m.z + Math.cos(t) * 3 }), p = at(m.yaw + (a.id % 2 ? 0.7 : -0.7)); return S.phys.ground(p.x, p.z, m.y) < m.y - 1.2 ? at(m.yaw) : p; // 斜め後ろ。橋の上などで足場がなければ、真後ろ
  }
  // 静かなときは、姿が見えるように斜め前を歩く。敵の近くや、しゃがんでいる間は、前に出ずに後ろにつく
  get leading() { const S = this.sim, m = this.lead; return S.real && S.heat <= 0 && !m.low && !m.air && !m.cmd.ads && !m.cmd.fire && !(m.mech > 0) && !S.foes(m, ROAM.join.lead); }
  ahead() { const m = this.lead, P = this.sim.phys, N = this.sim.nav, k = this.a.id % 2 ? 1 : -1; for (const [t, r] of this.sim.narrow ? [[0.26, 7.5], [-0.26, 7.5], [0.4, 5]] : [[0.48, 6.5], [0.3, 7.5], [-0.48, 6.5], [0.8, 4.5]]) { const x = m.x + m.vx * 0.9 - Math.sin(m.yaw + t * k) * r, z = m.z + m.vz * 0.9 - Math.cos(m.yaw + t * k) * r, y = P.ground(x, z, m.y + 1); if (Math.abs(y - m.y) < 1.3 && y > WATER && !P.blocked(x, z, y) && P.clear({ x: m.x, y: m.y + 1.3, z: m.z }, { x, y: y + 1.2, z }) && N.straight(m, { x, y, z })) return { x, y, z }; } return null; }
  update(dt) {
    const a = this.a, c = a.cmd, S = this.sim, m = this.lead, d = dist(a, m); a.base = !this.target && (d > 9 || this.slow) ? 1.3 : 1.08; if (S.real && !this.target) { if (this.ahd) this.repathT = Math.min(this.repathT, 0.35); if ((d > 6 || this.ahd) && this.repathT <= 0) this.path = null; } super.update(dt); if (!S.real) { c.f *= 0.3; c.r *= 0.3; c.sprint = false; return; }
    this.slow = false; if (!m.alive || a.mech > 0) return; if (!this.target && this.lostT > 3) { const g = this.ahd && this.leading && this.path?.at(-1), e = g ? dist(a, g) : d - 2, k = clamp(e / (g ? 2 : 5), 0.3, 1); this.slow = !!g && e > 2.5; c.f *= k; c.r *= k; c.sprint = g ? e > 2.5 && c.f > 0.5 : c.sprint && d > 8; if (d < 16 && m.low && !a.air) c.crouch = true; }
    // 人と重なりそうなときと、人が歩く先や狙う先に立っているときは、足場のある側へよける
    const rx = Math.cos(m.yaw), rz = -Math.sin(m.yaw), ox = a.x - m.x, oz = a.z - m.z, s = ox * rx + oz * rz, ahead = ox * rz - oz * rx, busy = m.cmd.fire || m.cmd.ads || Math.hypot(m.vx, m.vz) > 1.5;
    if (Math.abs(a.y - m.y) < 1.5 && (d < 2 || busy && ahead > 0 && ahead < 6 && Math.abs(s) < 1.1)) {
      const first = Math.abs(s) > 0.2 ? Math.sign(s) : a.id % 2 ? 1 : -1, k = [first, -first].find(k => S.phys.ground(a.x + rx * k, a.z + rz * k, a.y) > a.y - 0.6) || 0, x = rx * k + ox / (d || 1) * 0.6, z = rz * k + oz / (d || 1) * 0.6, l = Math.hypot(x, z) || 1, sn = Math.sin(a.yaw), cs = Math.cos(a.yaw);
      if (k) { c.f = (-sn * x - cs * z) / l; c.r = (cs * x - sn * z) / l; c.sprint = false; }
    }
    // 置いていかれたり、がけや建物の下に残されたりしたら、見えない所から追いつく
    this.far = d > ROAM.join.far || (d > 13 || Math.abs(a.y - m.y) > 3) && !this.target && (!this.path || this.pi >= this.path.length) ? this.far + dt : Math.max(0, this.far - dt); if (d > ROAM.join.far && this.far > 0.5 || this.far > ROAM.join.wait) { this.far = 0; S.join(a); }
  }
}
// 仲間のひとこと。二人で口ぶりを変える
export const LINES = {
  start: [['よし、行こうか', '準備はできてる'], ['今日はどこから回る？', 'ついて行くよ']], spot: [['前に敵がいる。しゃがんで近づこう', '見つかる前に、場所を見ておこう'], ['敵の拠点だね', '奥に見張りがいる']],
  scout: [['見回りだ。こっちへ来る', '足音だ。構えておこう'], ['誰か来るよ。敵の見回りだ', '見つかる前に隠れる？']],
  car: [['運転は任せた', 'しっかりつかまってる！'], ['ドライブだ！', '後ろは見張っておくね']], wreck: [['車が…！無事か？', '派手にやったな'], ['びっくりした…', '次はゆっくりね']],
  plane: [['空の輪が見えるか？ 順にくぐろう', '翼の上は任せろ'], ['わあ、高い！', '落とさないでね…']],
  omi: [['広場の西におみくじがあるぞ', '今日の運勢、見ていくか？'], ['おみくじ、引いていこうよ', '広場の西で運だめしできるよ']],
  alarm: [['気づかれた！', '来るぞ！'], ['見つかった。隠れて', '援軍に気をつけて']], take: [['取り返した！', 'この拠点はもう安心だ'], ['やったね', 'ここから復帰できるよ']], chest: [['いいもの出た？', '宝箱だ！'], ['ラッキーだね', 'まだ近くにあるかも']],
  down: [['すまん、やられた', '先に行っててくれ'], ['ごめん、倒れた', 'すぐ戻るね']], back: [['待たせた！', '追いついた'], ['おまたせ', '戻ったよ']], gate: [['砦の門が開いたぞ', 'いよいよだな'], ['赤い砦、行ってみよう', '最後の拠点だね']],
  boss: [['でかい！足を止めるな', '足元の爆発に気をつけろ'], ['メックだ…物陰を使って', 'オーバーコアを取れば互角だよ']], clear: [['俺たちの勝ちだ！', '最高だったな'], ['きれいな景色になったね', 'おつかれさま']], raid: [['拠点が襲われてる！', '戻って守ろう'], ['せっかく取り返したのに', '急ごう']],
  idle: [['静かだな', '腹へったな', 'この道、どこへ続いてるんだ？', '高い所に登ってみないか'], ['風が気持ちいいね', '川の音がする', '少し寄り道しようか', 'あの光、宝箱かも']], night: [['暗くなってきたな', '夜は敵も見えにくい。近づくなら今だ'], ['街の明かりがきれい', '夜は見つかりにくいよ']], dawn: [['朝だ', '明るくなってきた'], ['おはよう', '朝焼けだね']],
};
