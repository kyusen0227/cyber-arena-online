import * as THREE from 'three';
import { VERSION, WEAPONS, CLASSES, SKILL, MECH, MATCH, MODES, RULES, RANGE, ZONE, GRENADE, DIFFICULTY, TEAM } from './config.js';
import { Sim, newCmd } from './sim.js';
import { RangeSim } from './range.js';
import { RoamSim, loadRoam } from './roam.js';
import { TITLES, loadRec, saveRec, tally, count, skills, addMatch, addRange } from './records.js';
import { drawRecords } from './rec-ui.js';
import { buildMap, STAGES, cleanStage, nextStage } from './map-data.js';
import { World } from './world.js';
import { SeaWorld } from './stage-sea.js';
import { ShrineWorld } from './stage-shrine.js';
import { RoamWorld } from './stage-roam.js';
import { CarView } from './car-view.js';
import { SkyView } from './plane-view.js';
import { loadMade } from './craft.js';
import { CraftView } from './craft-view.js';
import { CraftUi } from './craft-ui.js';
import { PAINTS, STICKERS, cleanPaint } from './paint.js';
import { RoamUi, drawTrip, wipe } from './roam-ui.js';
import { EDGE } from './suit-mat.js';
import { ViewModel } from './weapon.js';
import { LENS } from './gun.js';
import { Character, loadSuits } from './characters.js';
import { MechBody, CoreView, mechModel } from './mech.js';
import { ZoneView } from './zone.js';
import { NadeView } from './nade.js';
import { Fx } from './fx.js';
import { Audio3 } from './audio.js';
import { Music } from './music.js';
import { Input } from './input.js';
import { ASSIST } from './assist.js';
import { Hud, slot } from './hud.js';
import { Coach, cleanTaught } from './coach.js';
import { Post, QUALITY } from './post.js';
import { aoDetail } from './ao.js';
import { texScale } from './textures.js';
import { Pace } from './pace.js';
import { FaceEditor } from './face.js';
import { cleanFace } from './protocol.js';
import { Showcase, SPOTS } from './showcase.js';
import { UNIFORM, clsStats, gunStats, mvp, tagHtml } from './kit.js';
import { HostSession, GuestSession } from './session.js';
import { PROTO } from './protocol.js';
import { openRoom, joinRoom, scanRooms, normCode, netError, CODE_LEN } from './net.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COARSE = matchMedia('(pointer:coarse)').matches;
const opt = Object.assign({ sens: 1, fov: 78, vol: 0.7, bgm: 0.6, bgmOn: 0.6, quality: COARSE ? 'low' : 'high', difficulty: 'normal', autoSprint: false, invert: false, assist: 'mid', buzz: true, radar: true, dmg: true, fps: false, rain: false, hideFaces: false, name: 'PLAYER', cls: 'esper', weapon: 'rifle', stage: 'station', mode: 'team' }, load()); opt.stage = cleanStage(opt.stage); opt.car = cleanPaint(opt.car); if (!Object.hasOwn(RULES, opt.mode)) opt.mode = 'team';
if (!QUALITY[opt.quality]) opt.quality = 'mid'; if (!DIFFICULTY[opt.difficulty]) opt.difficulty = 'normal'; if (!CLASSES[opt.cls]) opt.cls = 'esper'; if (!WEAPONS[opt.weapon]) opt.weapon = 'rifle'; if (!ASSIST[opt.assist]) opt.assist = 'mid';
function load() { try { return JSON.parse(localStorage.getItem('ca-next') || '{}'); } catch { return {}; } }
function save() { try { localStorage.setItem('ca-next', JSON.stringify(opt)); } catch { /* 保存できなくても遊べる */ } }

let face = ''; try { face = cleanFace(localStorage.getItem('ca-next-face')); } catch { /* なくても遊べる */ }
const rec = loadRec(); let tl = tally();
let sim = null, me = null, chars = [], paused = true, state = 'menu', killer = null, shake = 0, hurt = 0, kickBack = 0, dpr = 1, time = 0;
opt.taught = cleanTaught(opt.taught); const coach = new Coach(opt.taught);
const hud = new Hud(), audio = new Audio3(), music = new Music(); audio.vol = opt.vol; music.set({ vol: opt.bgm, all: opt.vol }); music.play('title');
const sound = () => { audio.start(); if (audio.ctx) music.open(audio.ctx); };
const step = (t, n) => new Promise(ok => { $('loadtxt').textContent = t; $('loadbar').style.transform = `scaleX(${n})`; setTimeout(ok, 30); });

let wrecks = [], timed = []; // 乗り捨てられた機体と、少し後に起こす演出
let craftView = null, maker = null; // 自分で作った物の見た目と、その操作
let carView = null, skyView = null, rider = null, chase = 0; // rider=車に乗っている自分の姿 chase=車の後ろから見ている度合い
let coreView, zoneView, nadeView, renderer, scene, cam, world, vm, fx, post, input, hero, roam, kview = 'cls', best = null, netTeam = 0, tabbed = false;
const home = () => opt.mode === 'roam' ? 'roam' : opt.stage, roaming = () => sim?.mode === 'roam';
async function boot() {
  await step('ステージを組み立てています', 0.15); texScale(QUALITY[opt.quality].tex);
  renderer = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: opt.quality === 'low' && !COARSE, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(opt.fov, 1, 0.05, 700); cam.rotation.order = 'YXZ'; scene.add(cam);
  vm = new ViewModel(); fx = new Fx(scene); coreView = new CoreView(scene); zoneView = new ZoneView(scene); nadeView = new NadeView(scene); hero = new Showcase(scene, fx.light); post = new Post(renderer, scene, cam, vm); setStage(home()); await step('装備を準備しています', 0.5); await step('キャラクターを準備しています', 0.7); await loadSuits(detail()); mechModel(detail());
  input = new Input($('cv'), opt, { onPause: () => state === 'play' && pause(), onTab: on => { if (state !== 'play') return; if (roaming()) { if (on) { pause(); tabbed = true; } return; } $('board').hidden = !on; if (on) $('board').innerHTML = hud.table(sim, me); } });
  roam = new RoamUi({ onFoot: () => { vm.spawn(me.weapon); hud.kit(me); }, paint: () => PAINTS[opt.car.c].c, hud, audio, fx, point, quake, resume, rec, buzz: (ms, k) => input.buzz(ms, k), later: (t, f) => timed.push({ t, f }), keep: () => { skills(rec, tl); saveRec(rec); } });
  maker = new CraftUi({ audio, buzz: (ms, k) => input.buzz(ms, k), tip: t => roam.tip(t), view: () => craftView, ask, leave: () => { if (me?.alive) { vm.spawn(me.weapon); hud.kit(me); } }, send: o => o.put ? sim.craft.put(o.put, me) : sim.craft.take(o.cut, me) });
  ui(weather); quality(true); addEventListener('resize', size); await step('仕上げています', 0.9); newSim(false); await post.warm(); frame(0.016);
  $('load').hidden = true; $('menu').hidden = false; last = performance.now(); requestAnimationFrame(loop);
}
const weather = () => { world.setRain(opt.rain); audio.rain = opt.rain && world.id === 'station'; };
const refresh = () => scene.traverse(o => { if (o.material?.isMeshStandardMaterial || o.material?.isMeshLambertMaterial) o.material.needsUpdate = true; });
function quality(first) {
  const q = QUALITY[opt.quality]; if (texScale(q.tex)) { const id = world.id; for (const k in worlds) { worlds[k].drop(); delete worlds[k]; } world = null; setStage(id); } // 画像の細かさが変わったら、ステージを作り直す
  fx.puffs.thin = q.simple; world.quality(q); world.q = opt.quality; aoDetail(opt.quality !== 'low'); post.quality(q, innerWidth, innerHeight); refresh(); if (first !== true) opt.scale = 1; pace.set(opt.scale); size();
}
// 一度作ったステージは残しておき、次からはすぐ切り替える
const worlds = {}, LOOKS = { sea: SeaWorld, shrine: ShrineWorld, roam: RoamWorld }, make = id => worlds[id] ||= Object.assign(new (LOOKS[id] || World)(renderer, scene, id === 'roam' ? null : buildMap(id)), { id });
const fit = w => { if (w.q !== opt.quality) { w.quality(QUALITY[opt.quality]); w.q = opt.quality; refresh(); } };
// 遅い端末では、形作りと材質の準備に数秒かかる。ロビーや結果の画面にいる間に、次に使うステージの分を済ませておく
let soonT = 0; const resting = () => state === 'menu' || state === 'result', soon = id => { clearTimeout(soonT); if (!worlds[id]) soonT = setTimeout(async () => {
  if (!resting()) return; const w = make(id), swap = f => { const now = world; now.leave(); w.enter(); fit(w); const r = f(); w.leave(); now.enter(); return r; }; // 明かりの数で材質の中身が変わるので、いったん入れ替える
  await swap(() => ({ p: post.warm() })).p; if (world === w || worlds[id] !== w || !resting()) return; swap(() => post.render(false, {})); frame(0.001); // 一度描くと、GPU の準備まで済む。すぐ元の絵で上書きするので見えない
}, 400); };
// 時間のかかる準備は、準備中だと見せてから始める。材質がそろうまでは、前の絵のまま待つ
let still = false; async function wait(id, f) { const e = $(id); e.classList.add('wait'); e.ariaBusy = 'true'; await new Promise(ok => requestAnimationFrame(() => setTimeout(ok))); try { f(); still = true; await post.warm(); } finally { still = false; e.classList.remove('wait'); e.ariaBusy = 'false'; } }
function setStage(id) {
  if (world?.id === id) return; world?.leave(); const w = world = make(id); w.enter(); fx.puffs.U.amb.value.fromArray(w.look.air); vm.lightFrom(w); post.look(w.look); EDGE.uEdge.value.fromArray(w.look.edge || [0, 0, 0]); w.say = (k, at) => audio.play(k, at); w.onEnv = () => vm.lightFrom(w); audio.stage(id, w.look.pond); weather(); document.body.classList.toggle('bright', !!w.look.bright || id === 'roam'); document.body.classList.toggle('dusk', !!w.look.dusk);
  fit(w); if (w.refl.on) w.refl.size(innerWidth * dpr, innerHeight * dpr);
}
const pace = new Pace();
function size() { const w = innerWidth, h = innerHeight; dpr = Math.min(devicePixelRatio, QUALITY[opt.quality].dpr) * pace.scale; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); vm.lift = COARSE && w < h ? 0.03 : 0; post.size(w, h, dpr); if (world.refl.on) world.refl.size(w * dpr, h * dpr); }

const kitOf = a => a.cls + a.weapon, detail = () => opt.quality === 'low' ? 0 : 1, body = a => { const c = new Character(scene, a, a.team === (me ? me.team : 0), detail()); c.kit = kitOf(a); c.setFace(faceOf(a)); return c; };
// その人の顔の画像。自分のものか、合言葉の部屋で届いたもの
function faceOf(a) { if (a === me) return face; const m = net?.info()?.members.find(m => m.slot === a.id); return !m ? '' : m.id === net.you ? face : opt.hideFaces ? '' : net.faces.get(m.id) || ''; }
const refaces = () => { for (const c of chars) c?.setFace(faceOf(c.a)); };
function attach(s, m) { for (const c of chars) c?.dispose(); rider?.dispose(); rider = null; chase = 0; setStage(s.stage); if (s.cars) { if (carView && carView.detail !== detail()) { carView.dispose(); carView = null; } carView ||= new CarView(scene, detail(), opt.car); skyView ||= new SkyView(scene); craftView ||= new CraftView(scene); craftView.clear(); } else { carView?.clear(); skyView?.clear(); craftView?.clear(); } sim = s; me = m; chars = s.actors.map(a => a === me ? null : body(a)); fx.clear(); nadeView?.clear(); for (const w of wrecks) w.dispose(); wrecks = []; timed = []; }
function newSim(human) { let s0 = null; const open = opt.mode === 'roam', s = new (open ? RoamSim : human && opt.mode === 'range' ? RangeSim : Sim)({ stage: opt.stage, mode: human ? opt.mode : 'team', save: open && loadRoam(), made: open ? loadMade() : [], difficulty: opt.difficulty, playerName: opt.name || 'PLAYER', human, cls: opt.cls, weapon: opt.weapon, emit: (k, e) => s0 && s0 === sim && onEvent(k, e) }); s0 = s; attach(s, human ? s.actors[0] : null); }
function startMatch() { sound(); newSim(true); begin(); }
function begin(late) { state = 'play'; paused = false; killer = null; hurt = 0; $('menu').hidden = $('result').hidden = $('pause').hidden = true; hud.reset(); coach.start(); tl = tally(); hud.mode(sim.mode); if (sim.mode === 'range') sim.record = rec.range[sim.bestKey] || 0; hud.show(true); hud.kit(me); vm.spawn(me.weapon); input.start(); $('pause').classList.toggle('net', !!net); stir = roaming() ? 0 : 0.75; music.play(sim.stage, { hold: sim.phase === 'countdown', fade: 0.5 }); if (roaming()) { maker.start(sim, me); return roam.start(sim, me); } if (late) return hud.banner('途中から参加', '', '', 1400); hud.banner('3', `${STAGES[sim.stage].label}　${RULES[sim.mode].goal}`, 'count', 1100); audio.play('count'); }
function pause() { if (state !== 'play') return; paused = true; if (net) Object.assign(me.cmd, newCmd()); state = 'pause'; tabbed = false; input.stop(); $('pause').hidden = false; $('board').hidden = true; if (roaming()) { roam.save(); roam.open(); } }
function resume() { state = 'play'; paused = false; $('pause').hidden = true; if (roaming()) roam.close(); input.start(); }
// 遊びを止めて窓を開き、閉じたら続きへ戻る
function ask(id, done) { if (state !== 'play') return; state = 'pause'; paused = true; if (net) Object.assign(me.cmd, newCmd()); input.stop(); const D = $(id); D.addEventListener('close', () => { done(); if (state === 'pause') resume(); }, { once: true }); D.showModal(); }
function toMenu() { leave(); idle(); }
function idle() { maker.stop(); roam.stop(); rule(); state = 'menu'; paused = false; input.stop(); hud.show(false); $('pause').hidden = $('result').hidden = true; $('menu').hidden = false; music.play('title'); newSim(false); }

const tv = V(), tw = V();
// 戦いの激しさを曲に伝える。自分が関わったことほど強い
let stir = 0;
function mood(k, e, mine) {
  const at = e.at || e.to || e.o || e.a, near = me && at ? Math.max(0, 1 - Math.hypot(me.x - at.x, me.z - at.z) / 26) : 0;
  if (k === 'shot') stir += mine ? 0.015 : near * 0.008; else if (k === 'hit') stir += mine ? 0.05 : e.e === me ? 0.1 : 0; else if (k === 'kill') stir += mine || e.e === me ? 0.25 : 0.03;
  else if (k === 'boom' || k === 'shell' || k === 'beam' || k === 'mechEnd' && e.why === 'break') { stir += near * 0.12; if (near > 0.1 || mine) music.duck(mine ? 0.4 : near * 0.55); }
}
function tune(dt) {
  const live = state === 'play' || state === 'pause'; if (live && sim.phase !== 'countdown') music.drop();
  music.feel(dt, { add: stir, final: live && sim.phase === 'live' && (roaming() ? !!sim.boss : sim.time <= (sim.mode === 'range' ? 10 : 60) || Math.max(...sim.score) >= sim.target * 0.75), mech: live && me?.mech > 0, soft: state === 'pause' || state === 'play' && !me.alive }); stir = 0;
}
function onEvent(k, e) {
  const mine = e.a && e.a === me, inPlay = state === 'play' || !!net && state === 'pause'; const assist = !!me && count(tl, k, e, me, roaming() ? sim.clock : sim.time);
  if (document.hidden && !['spawn', 'kill', 'end', 'dome'].includes(k)) return; // 見えていない間は演出を省く
  if (inPlay) mood(k, e, mine); if (me && roaming() && roam.on(k, e)) return;
  if (k === 'shot') {
    const hitMe = e.rays.some(r => r.hit === me);
    if (mine) { vm.fire(); vm.muzzleWorld(cam, tv); shake = Math.min(1, shake + (e.a.weapon === 'sniper' ? 0.5 : 0.16)); } else if (chars[e.a.id]) { chars[e.a.id].fire(); chars[e.a.id].muzzleWorld(tv); }
    for (const r of e.rays) fx.tracer(tv, r.to, TEAM[e.a.team].color, e.a.weapon === 'sniper' ? 2.6 : 1); fx.flash(tv, mine ? 0.55 : 1); if (Math.random() < 0.35) fx.smoke(tv, { x: e.d.x, y: 0.4, z: e.d.z }, 0.22, 0.14);
    if (inPlay) audio.play('shot', mine ? null : e.o, mine, e.a.weapon); hud.radar.ping(e.a);
    e.rays.forEach((r, i) => { if (r.n) { const on = world.kindAt(r.to); fx.impact(r.to, r.n, i < 2, on); if (on === 'water' && !i) world.wet(r.to); if (inPlay && !i && Math.random() < 0.6) audio.play('impact', r.to, false, on); } if (r.dome) { fx.domeHit(r.dome); fx.burst(r.to, null, 4, TEAM[r.dome.team].color, 4); if (inPlay && !i) audio.play('block', r.to); } });
    if (me?.alive && !mine && e.a.team !== me.team && inPlay) { // かすめた弾の音
      tw.set(me.x - e.o.x, me.y + 1.5 - e.o.y, me.z - e.o.z); const t = tw.x * e.d.x + tw.y * e.d.y + tw.z * e.d.z; if (t > 2 && !hitMe) { const d = Math.hypot(tw.x - e.d.x * t, tw.y - e.d.y * t, tw.z - e.d.z * t); if (d < 1.6) audio.play('whiz', { x: me.x - tw.x + e.d.x * t, y: me.y + 1.5, z: me.z - tw.z + e.d.z * t }); }
    }
  } else if (k === 'hit') {
    const big = e.e.mech > 0; chars[e.e.id]?.hurt(); if (big) { fx.burst(e.at, null, 12, 0xffc070, 8, 0.7, 0.4); if (inPlay) audio.play('mhit', e.e === me ? null : e.at); } else fx.burst(e.at, null, e.head ? 16 : 9, TEAM[e.e.team].color, e.head ? 7 : 5, 1, 0.3);
    if (mine && opt.dmg) hud.pop(e.e, e.at, e.v, e.head, e.dead);
    if (mine) { hud.hit(e.head, e.dead); if (inPlay) audio.play(e.head ? 'head' : 'hit'); } if (e.e === me) { hurt = Math.min(1, hurt + (big ? 0.18 : 0.45)); shake = Math.min(1.4, shake + 0.35); hud.from(e.a.x, e.a.z); if (!big) audio.play('hurt'); input.buzz(big ? 25 : 40, 0.55); }
  } else if (k === 'guard') { if (mine) hud.hit(false, false); fx.burst(e.at, null, 6, 0x88bbff, 4); } else if (k === 'kill') {
    chars[e.e.id]?.kill(e.a); fx.burst({ x: e.e.x, y: e.e.y + 1.1, z: e.e.z }, null, 34, TEAM[e.e.team].color, 8, 1.5, 0.6); if (!me) return; if (sim.mode !== 'range') hud.feed(e.a, e.e, e.head, me, e.kind);
    if (mine) { audio.play('kill'); input.buzz(30, 0.35); const s = me.streak; if (!roaming()) hud.banner(s >= 2 ? `${s}連続撃破` : e.head ? 'ヘッドショット' : '撃破', e.e.name, 'kill', 1100); } if (assist && !roaming()) { hud.banner('アシスト', e.e.name, 'kill assist', 900); audio.play('assist'); input.buzz(18, 0.2); } if (e.e === me) { $('banner').className = ''; killer = e.a; audio.play('die'); input.buzz(140, 1); $('kinfo').textContent = e.kind === 'nade' ? GRENADE.label + (e.a.alive ? `、残り体力 ${Math.max(1, Math.ceil(e.a.hp))}` : '') : e.a.mech > 0 ? `メック、残りの装甲 ${Math.ceil(e.a.armor)}` : `${WEAPONS[e.a.weapon].label}、残り体力 ${Math.max(1, Math.ceil(e.a.hp))}`; $('killer').textContent = e.a.name; $('killer').className = 't' + e.a.team; }
  } else if (k === 'spawn') { if (e.a === me) { killer = null; hurt = 0; vm?.spawn(me.weapon); hud.kit(me); if (input) input.dx = input.dy = 0; } else { const i = e.a.id, c = chars[i]; if (c && c.kit !== kitOf(e.a)) { c.dispose(); chars[i] = body(e.a); } chars[i]?.revive(); if (sim.mode === 'range') hud.radar.ping(e.a); } }
  else if (k === 'kit') { if (mine) { vm.spawn(me.weapon); hud.kit(me); audio.play('ready'); hud.note('装備を切り替えた'); } }
  else if (k === 'point') hud.banner(`+${e.pt}`, e.head ? 'ヘッドショット' : '', 'kill', 800);
  else if (mechEvent(k, e, mine, inPlay)) return;
  else if (k === 'zone') { if (!me || !inPlay) return; audio.play('zone'); hud.banner(hud.zoned ? 'エリアが移動' : 'エリア出現', '光る範囲に入って守ろう', 'skill', 1900); hud.zoned = true; }
  else if (k === 'zoneOwn') { if (!me || !inPlay) return; if (e.own === me.team) audio.play('zoneGet'); else if (e.own >= 0) audio.play('zoneLost'); if (e.both) stir += 0.2; }
  else if (k === 'land') { if (mine) { vm.land = vm.mech.land = Math.min(1, e.v / 9); } const on = under(e.a); if (e.a.mech > 0) { stomp(e.a, 1.4); if (inPlay) audio.play('mland', mine ? null : e.a, mine); return; } if (inPlay) audio.play('land', mine ? null : e.a, mine, on); }
  else if (k === 'step' && e.a.mech > 0) { under(e.a); stomp(e.a, mine ? 0.34 : 0.5); if (inPlay) audio.play('mstep', mine ? null : e.a, mine); }
  else if (k === 'skill') {
    const c = TEAM[e.a.team].color, at = { x: e.a.x, y: e.a.y + 1, z: e.a.z }; if (inPlay) audio.play('sk_' + e.k, mine ? null : e.a, mine);
    if (e.k === 'assassin') { fx.burst(at, null, 26, 0xa070ff, 5, 1.2, 0.5); for (let i = 0; i < 3; i++) fx.smoke(at, { x: Math.random() - 0.5, y: 0.5, z: Math.random() - 0.5 }, 1.4, 0.4, 0x6a4aa0); } else if (e.k === 'tank') { fx.burst({ x: e.a.x, y: e.a.y + 0.1, z: e.a.z }, null, 24, 0xffa040, 7, 1.4, 0.4); fx.smoke({ x: e.a.x, y: e.a.y + 0.3, z: e.a.z }, { x: 0, y: 0.3, z: 0 }, 2, 0.3); }
    if (mine) { if (!roaming()) hud.banner(CLASSES[e.k].skill, '', 'skill', 900); shake = Math.min(1, shake + 0.3); if (e.k === 'support') fx.flash(at, 1); }
  } else if (k === 'dome') fx.dome(e.dome, TEAM[e.a.team].color);
  else if (k === 'domeEnd') { if (inPlay) audio.play('domeEnd', e.dome); }
  else if (k === 'dash') { if (inPlay) audio.play('dash', mine ? null : e.a, mine); }
  else if (k === 'boom') { fx.boom(e.at, e.r, TEAM[e.a.team].color, sim.phys.ground(e.at.x, e.at.z, e.at.y)); if (inPlay) audio.play('boom', mine && !e.nade ? null : e.at, mine && !e.nade, e.nade ? 'nade' : ''); if (me) { const d = Math.hypot(me.x - e.at.x, me.z - e.at.z); shake = Math.min(1.8, shake + Math.max(0, 1.4 - d / 9)); } }
  else if (k === 'pin') { if (inPlay) audio.play('pin', mine ? null : e.a, mine); }
  else if (k === 'nade') { const c = chars[e.a.id]; if (mine) { vm.palmWorld(cam, tv); vm.toss(); } else if (c) { c.palmWorld(tv); c.toss(); } nadeView.start(e.q, mine || c ? tv : null); if (inPlay) audio.play('toss', mine ? null : e.a, mine); }
  else if (k === 'clink') { const on = world.kindAt(e.at); if (on === 'water') world.wet(e.at); else if (e.v > 4) fx.burst(e.at, null, 4, 0xffd0a0, 2.5, 0.5, 0.2); if (inPlay) audio.play('clink', e.at, false, { v: e.v, on }); }
  else if (k === 'beam') { if (inPlay) audio.play('beam', mine ? null : e.a, mine); }
  else if (k === 'uncloak') { fx.burst({ x: e.a.x, y: e.a.y + 1, z: e.a.z }, null, 14, 0xa070ff, 4); if (inPlay) audio.play('uncloak', mine ? null : e.a, mine); }
  else if (k === 'skillReady') { if (mine && inPlay) audio.play('ready'); }
  else if (k === 'count') { if (!me) return; if (e.n > 0) { hud.banner(String(e.n), RULES[sim.mode].goal, 'count', 1100); audio.play('count'); } else { hud.banner('GO', '', 'count', 800); audio.play('go'); } }
  else if (k === 'end') { if (!me) { setTimeout(() => state === 'menu' && newSim(false), 1500); return; } finish(e.winner); }
  else if (k === 'reload') { if (inPlay) audio.play(k, mine ? null : e.a, mine, e.a.weapon); }
  else if (k === 'step' || k === 'jump' || k === 'slide') { const on = under(e.a); if (inPlay) audio.play(k, mine ? null : e.a, mine, on); }
}
// 足もとの様子（木の床、水の中）。水の中なら、波紋としぶきも出す
function under(a) { const on = world.foot?.(a) || ''; if (on === 'water') { const big = a.mech > 0; world.wet(a, big ? 2 : 1); if (Math.hypot(a.x - cam.position.x, a.z - cam.position.z) < 16) fx.burst({ x: a.x, y: world.pool?.(a) ?? 0.07, z: a.z }, { x: 0, y: 1, z: 0 }, big ? 12 : 5, 0x4a5a66, big ? 4 : 2.4, 0.6, 0.3); } return on; }
// 近いほど強く揺らす
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches; // 「動きを減らす」設定の人には、地響きの揺れを出さない
const quake = (at, k) => { if (me && state === 'play' && k > 1 && Math.hypot(me.x - at.x, me.z - at.z) < 7) input.buzz(70, 0.8); if (me && !CALM) shake = Math.min(1.8, shake + Math.max(0, k * (1 - Math.hypot(me.x - at.x, me.z - at.z) / 16))); };
const stomp = (a, k) => { quake(a, k); const n = k > 1 ? 9 : 2; for (let i = 0; i < n; i++) { const t = i / n * 6.283 + Math.random(), c = Math.cos(t), s = Math.sin(t); fx.smoke({ x: a.x + c * 0.5, y: a.y + 0.12, z: a.z + s * 0.5 }, { x: c * (k > 1 ? 2.6 : 0.7), y: 0.35, z: s * (k > 1 ? 2.6 : 0.7) }, k > 1 ? 1.1 : 0.55, 0.22, 0xb4aca2); } };
function mechEvent(k, e, mine, inPlay) {
  const play = (n, at) => inPlay && audio.play(n, mine ? null : at, mine), c = e.a && chars[e.a.id], mid = e.a && { x: e.a.x, y: e.a.y + 1.4, z: e.a.z }, shout = (t, sub, cls, ms) => roaming() ? roam.news(t, sub, cls, ms, 1) : hud.banner(t, sub, cls, ms);
  if (k === 'coreWarn') { if (!me || !inPlay) return true; if (!roaming()) hud.banner('オーバーコア', `${MECH.warn}秒後、ステージの中央に出る`, 'skill', 2200); else if (sim.boss) shout('オーバーコアが降りてくる', `${MECH.warn}秒後、砦の中庭に出る`, 'skill', 2200); audio.play('coreWarn'); }
  else if (k === 'core') { const at = sim.map.mech; fx.burst({ x: at.x, y: at.y + 1, z: at.z }, null, 40, 0xffb454, 9, 1.6, 0.7); if (!me || !inPlay) return true; shout('オーバーコア出現', `${roaming() ? '光の' : '中央の'}輪に入るとメックに乗れる`, 'skill', 2200); audio.play('core'); }
  else if (k === 'board') {
    play('board', e.a); const a = e.a; timed.push({ t: 0.4, f: () => { stomp(a, 1.8); fx.debris({ x: a.x, y: a.y + 0.2, z: a.z }, { x: 0, y: 1, z: 0 }, 14, 0x7a756c, 5, 0.07, a.y); if (inPlay) audio.play('mland', mine ? null : a, mine); } });
    if (mine) { vm.mech.reset(a.team); shout('メック起動', `${MECH.time}秒間、乗っていられる`, 'skill', 1800); } else if (me && !a.boss) hud.note(`${a.name} がメックに乗った`);
  } else if (k === 'mechEnd') {
    const at = e.at, w = c?.takeMech() || new MechBody(scene, e.a, e.a.team === (me ? me.team : 0), detail(), faceOf(e.a)); w.leave(e.why, at, e.yaw); w.update(0.001); if (e.why === 'gone') { w.dispose(); return true; } wrecks.push(w); const p = { x: at.x, y: at.y + 1.4, z: at.z };
    if (e.why === 'break') { fx.boom(p, 3.2, TEAM[e.a.team].color, at.y); fx.debris(p, { x: 0, y: 1, z: 0 }, 30, 0xb98c34, 9, 0.17, at.y); quake(at, 1.4); if (inPlay) audio.play('boom', mine ? null : at); if (!me) return true;
      if (e.by === me) { hud.hit(false, true); shout('メック破壊', e.a.name, 'kill', 1300); if (inPlay) audio.play('kill'); } else if (mine) shout('メック大破', '体力はそのまま。すぐに離れよう', '', 1600); hud.note(e.by ? `${e.by.name} が ${e.a.name} のメックを壊した` : `${e.a.name} のメックが壊れた`);
    } else { for (let i = 0; i < 8; i++) { const t = i * 0.785, r = mine ? 1.1 : 0.5; fx.smoke({ x: p.x + Math.cos(t) * r, y: p.y - (mine ? 0.8 : 0), z: p.z + Math.sin(t) * r }, { x: Math.cos(t) * 2, y: 0.5, z: Math.sin(t) * 2 }, mine ? 0.7 : 1.1, mine ? 0.14 : 0.28, 0xc4ccd0); } play('mend', at); if (mine) shout(e.why === 'time' ? 'メック終了' : '降機', '', '', 900); }
  } else if (k === 'swing') { if (mine) vm.mech.punch(); else c?.mech?.punch(); play('swing', e.a); }
  else if (k === 'punch') { fx.burst(e.at, null, 20, 0xffe0b0, 9, 1.3, 0.3); fx.smoke(e.at, { x: 0, y: 0.5, z: 0 }, 1.3, 0.3); fx.flash(e.at, 1); quake(e.at, mine ? 1.2 : 0.9); play('punch', e.at); }
  else if (k === 'shell') {
    if (mine) { vm.mech.fire(); vm.muzzleWorld(cam, tv); shake = Math.min(1.4, shake + 0.75); } else if (c?.mech) { c.mech.fire(); c.mech.muzzleWorld(tv); } else tv.copy(mid);
    fx.tracer(tv, e.to, 0xffc070); fx.flash(tv, mine ? 0.35 : 1.6); for (let i = 0; i < (mine ? 2 : 4); i++) fx.smoke(tv, { x: e.d.x * (2 + i * 1.5), y: 0.4, z: e.d.z * (2 + i * 1.5) }, 0.4 + i * 0.12, mine ? 0.1 : 0.24); play('cannon', e.o);
    if (e.air) return true; tw.set(e.to.x - e.d.x * 0.2, e.to.y - e.d.y * 0.2, e.to.z - e.d.z * 0.2); if (e.dome) { fx.domeHit(e.dome); fx.burst(tw, null, 16, TEAM[e.dome.team].color, 8); if (inPlay) audio.play('block', tw); }
    fx.boom(tw, e.dome ? 1.6 : MECH.gun.radius * 0.7, TEAM[e.a.team].color, sim.phys.ground(tw.x, tw.z, tw.y)); if (e.n) fx.impact(e.to, e.n, false, world.kindAt(e.to)); quake(e.to, 0.7); if (inPlay) audio.play('boom', e.to);
  } else return false; return true;
}
// 壊れかけの機体から煙を出す
let fume = 0; function mechFx(dt) {
  for (const q of timed) if ((q.t -= dt) <= 0) q.f(); timed = timed.filter(q => q.t > 0); wrecks = wrecks.filter(w => w.update(dt) || (w.dispose(), false)); coreView.update(dt, time, sim.core, sim.map.mech, sim.phase === 'live' && !(state === 'menu' && heroAt()), !!world.look.bright, cam); zoneView.update(dt, time, sim, !!me && sim.phase !== 'end' && !heroAt(), world.id === 'sea');
  const r = sim.boss?.mech > 0 ? sim.boss : sim.actors[sim.core.rider], k = r && r.armor / (r.full || MECH.armor); if (!r || !(r.mech > 0) || r === me || k > 0.45 || (fume -= dt) > 0) return; fume = k < 0.2 ? 0.07 : 0.16; const s = Math.random() < 0.5 ? 1 : -1; fx.smoke({ x: r.x + Math.cos(r.yaw) * 0.3 * s + Math.sin(r.yaw) * 0.5, y: r.y + 2.4, z: r.z - Math.sin(r.yaw) * 0.3 * s + Math.cos(r.yaw) * 0.5 }, { x: 0, y: 1.6, z: 0 }, 0.7, 0.34, 0x3a3634); if (k < 0.2) fx.burst({ x: r.x, y: r.y + 1.7, z: r.z }, null, 2, 0xffc060, 5, 1, 0.3);
}
function finish(w) {
  if (sim.mode === 'range') return finishRange(); const fresh = addMatch(rec, me, { win: w === me.team, mode: sim.mode, stage: sim.stage, online: !!net, time: MATCH.time - sim.time }, tl); saveRec(rec); earned(fresh); $('rkit').hidden = true;
  state = 'result'; input.stop(); $('board').hidden = $('pause').hidden = true; const won = w === me.team; if (music.silent) audio.play(won ? 'win' : 'lose'); music.play(w < 0 ? 'title' : won ? 'win' : 'lose', { fade: 0.4 }); $('rtitle').textContent = w < 0 ? '引き分け' : won ? '勝利' : '敗北'; $('result').dataset.w = w < 0 ? -1 : won ? 0 : 1; $('again').textContent = net ? 'ロビーに戻る' : 'もう一度'; $('again').hidden = !!net?.random; $('rnext').hidden = !net?.random; if (net?.random) nextMatch(); $('home').textContent = net ? '部屋を出る' : 'タイトルへ'; $('rscore').innerHTML = `<b class="t0">${Math.floor(sim.score[0])}</b><i>—</i><b class="t1">${Math.floor(sim.score[1])}</b>`;
  $('rstats').innerHTML = [...(sim.zone ? [['制圧', Math.floor(me.cap) + '秒']] : []), ['撃破', me.kills], ['アシスト', tl.assists], ['被撃破', me.deaths], ['命中率', (me.shots ? Math.round(me.hits / me.shots * 100) : 0) + '%'], ['ヘッドショット', me.heads], ...(sim.zone ? [] : [['最大連続', me.best]])].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); $('rtable').innerHTML = hud.table(sim, me); best = mvp(sim.actors); tag('rmvp', { top: ['一番活躍した人', TITLES[titleOf(best)]?.label].filter(Boolean).join('　'), title: best.name + (best === me ? '（あなた）' : ''), sub: `${CLASSES[best.cls].label} / ${WEAPONS[best.weapon].label}`, note: `${sim.zone ? `${Math.floor(best.cap)}秒守り、` : ''}${best.kills}人を倒し、${best.deaths}回倒された` }, best.cls); reveal();
}
const reveal = () => setTimeout(() => { if (state === 'result') { $('result').hidden = false; $('result').scrollTop = 0; hud.show(false); hero.reveal(); } }, 1100);
// 新しく取った称号を結果に出す
const earned = list => { $('rnew').hidden = !list.length; $('rnew').innerHTML = list.length ? `<small>新しい称号</small>${list.map(k => `<b>${TITLES[k].label}</b>`).join('')}` : ''; if (list.length) titles(); };
const titleOf = a => a === me ? rec.title : net?.info()?.members.find(m => m.slot === a.id)?.title || '';
function finishRange() {
  const pts = sim.score[0], n = me.kills, r = addRange(rec, sim.bestKey, pts), lv = sim.bestKey.split('-')[1]; saveRec(rec); earned(r.fresh); state = 'result'; input.stop(); $('board').hidden = $('pause').hidden = true; if (music.silent) audio.play(r.up ? 'win' : 'lose'); music.play(r.up ? 'win' : 'title', { fade: 0.4 });
  $('rtitle').textContent = r.up ? '新記録' : '終了'; $('result').dataset.w = r.up ? 0 : -1; $('again').textContent = 'もう一度'; $('again').hidden = $('rkit').hidden = false; $('rnext').hidden = true; $('home').textContent = 'タイトルへ'; $('rscore').innerHTML = `<b>${pts}</b><small>点</small>`;
  $('rstats').innerHTML = [['倒した数', n], ['命中率', (me.shots ? Math.round(me.hits / me.shots * 100) : 0) + '%'], ['ヘッドショット', me.heads], ['1体にかけた時間', n ? (RANGE.time / n).toFixed(1) + '秒' : 'なし'], [r.up ? 'これまでのベスト' : '自己ベスト', r.old || 'なし']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('rtable').innerHTML = `<table><caption>武器ごとの自己ベスト（${DIFFICULTY[lv].label}）</caption><tbody>${Object.entries(WEAPONS).map(([k, W]) => `<tr class="${k === me.weapon ? 'me' : ''}"><td>${W.label}</td><td>${rec.range[`${k}-${lv}`] || 'まだなし'}</td></tr>`).join('')}</tbody></table>`; best = me; tag('rmvp', { top: TITLES[rec.title]?.label, title: me.name, sub: `${CLASSES[me.cls].label} / ${WEAPONS[me.weapon].label}` }, me.cls); reveal();
}

let last = 0, fpsA = 0, fpsN = 0;
function loop(now) {
  requestAnimationFrame(loop); if (opt.quality === 'low' && now - last < 9.6) return; // 120Hz以上の画面では1コマおきに描き、熱で遅くなるのを防ぐ
  const raw = (now - last) / 1000; last = now; if (document.hidden || still) return;
  fpsA += raw; fpsN++; if (fpsA > 0.5) { $('fps').textContent = opt.fps ? `${Math.round(fpsN / fpsA)} FPS` : ''; $('ping').textContent = net?.rtt != null && state !== 'menu' ? `${Math.round(net.rtt * 1000)} ms` : ''; const ms = fpsA / fpsN; fpsA = fpsN = 0; // 重いときは解像度を自動で下げる
    if (state === 'play' && pace.tick(ms)) { opt.scale = pace.scale; save(); size(); } }
  frame(Math.min(0.1, Math.max(0.001, raw))); // 大きさを変えると画面が消えるので、描くのは必ずそのあと
}
const tag = (id, d, cls) => { $(id).innerHTML = tagHtml(d); $(id).style.setProperty('--c', UNIFORM[cls]); };
// 主役を立たせる枠。装備、結果、タイトルの順に見て、どれも出ていなければ試合の視点に戻す
const heroAt = () => $('car').open ? 'cstand' : $('kit').open ? 'kstand' : state === 'result' && !$('result').hidden ? 'rstand' : state === 'menu' ? 'stand' : '';
function heroFrame(dt, id) {
  const p = id === 'rstand' ? best : opt, r = $(id).getBoundingClientRect(); hero.set({ cls: p.cls, weapon: p.weapon, face: id === 'rstand' ? faceOf(best) : face, team: id === 'rstand' ? best.team : me ? me.team : netTeam, car: id === 'cstand' && carView, gun: id === 'kstand' && kview === 'wpn', world: world.id }); hero.update(dt, cam, { x: r.x, y: r.y, w: r.width, h: r.height }, innerWidth, innerHeight, $('face').open);
}
function frame(dt) {
  tune(dt); let look = { dx: 0, dy: 0 }; if (input?.menu() && !document.querySelector('dialog[open]')) { if (state === 'play') pause(); else if (state === 'pause') resume(); } const at = heroAt(); if (!at) hero.close(cam);
  if (state !== 'pause' || net) {
    time += dt; if (state === 'play' && me.alive) { look = input.apply(me, dt, sim); maker.drive(dt, input); } else if (input) input.dx = input.dy = 0;
    const n = Math.ceil(dt / (1 / 60)); if (sim.remote) sim.step(dt); else for (let i = 0; i < n; i++) sim.step(dt / n); net?.frame(dt);
    for (const c of chars) { if (c) c.near = me?.alive ? Math.hypot(c.a.x - me.x, c.a.y - me.y, c.a.z - me.z) : 99; c?.update(dt); } riding(dt); if (!at) camera(dt); if (sim.cars) { carView.update(dt, sim, me, cam, world.night || 0, fx); skyView.update(dt, time, sim, state === 'menu' ? null : me, PAINTS[opt.car.c].c); craftView.update(time, sim, world); } skillFx(); glints(); nadeFx(dt); mechFx(dt); fx.update(dt, cam); hurt = Math.max(0, hurt - dt * 1.6); shake = Math.max(0, shake - dt * 5);
  }
  if (at) heroFrame(dt, at); if (roaming()) daylight(); if (roaming() && state === 'play') roam.update(dt); world.update(time, cam); audio.listener(cam, cam.rotation.y);
  const gun = !!me && me.alive && !me.ride && !me.craft && state !== 'menu' && !at; if (gun && (state !== 'pause' || net)) vm.update(dt, me, look, cam, cam.aspect);
  if (me && state !== 'menu') { const px = me.mech > 0 ? innerHeight * 0.022 : Math.tan(sim.spread(me)) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2; hud.update(sim, me, dt, px, gun ? vm.ads : 0); aimed(gun ? vm.scoped : 0, px); if (opt.radar) hud.radar.update(dt, sim, me, roaming() && roam.marks()); hud.float(dt, project); tags(); if (state === 'play') { const c = coach.tick(dt, me, sim); if (c.changed) save(); hud.coach(c.step, me, input.touch ? 0 : input.soft ? 2 : 1); } else hud.coach(null); }
  const [hx, , hz] = SPOTS[world.id].at, off = at ? chars.filter(c => c && (c.g.visible || c.mech) && Math.hypot(c.a.x - hx, c.a.z - hz) < 9) : []; for (const c of off) { c.was = c.g.visible; c.g.visible = false; if (c.mech) c.mech.g.visible = false; } if (at && sim.cars) carView.hide(hx, hz, 11); // 主役の前を人が横切らないようにする
  cam.updateMatrixWorld(); if (world.refl.on) world.reflect(renderer, cam, [fx.sp]); post.render(gun, { t: time % 100, hurt: at ? 0 : hurt, low: !at && me?.alive && me.hp < 40 && !(me.mech > 0) && state !== 'menu' ? 1 - me.hp / 40 : 0, ads: gun ? vm.ads * (1 - vm.scoped) : 0 }); for (const c of off) { c.g.visible = c.was; if (c.mech) c.mech.g.visible = true; }
}
// オープンワールドの空と光を、いまの時刻に合わせる
function daylight() { world.setDay(sim.day); world.live.sync(sim, sim.save); const L = world.look; L.bright = world.night < 0.5; post.look(L); fx.puffs.U.amb.value.fromArray(L.air); }
function aimed(k, px) { // スコープの画面に、狙っている先までの距離と、次に撃てるまでを出す
  if (k < 0.01) return hud.scope(0); const o = sim.eye(me), d = sim.aim(me.yaw, me.pitch), W = WEAPONS[me.weapon]; let t = sim.phys.ray(o, d, W.range)?.t ?? Infinity; for (const e of sim.actors) if (e.alive && e.team !== me.team && !(e.cloak > 0)) t = Math.min(t, sim.rayActor(o, d, e)?.t ?? Infinity); hud.scope(k, px, t < W.range ? Math.round(t) : null, 1 - me.fireT / W.interval);
}
const sa = V(), sb = V();
function skillFx() { // 光線とメテオの尾。試合の状態から毎フレーム描く
  for (const a of sim.actors) {
    if (!a.alive || !a.sk) continue; const c = TEAM[a.team].color;
    if (a.sk.k === 'beam') {
      const d = sim.aim(a.yaw, a.pitch), o = sim.eye(a), L = Math.min(SKILL.beam.range, sim.domeHit(o, d, a.team).t); sb.set(o.x + d.x * L, o.y + d.y * L, o.z + d.z * L);
      if (a === me) sa.set(-0.24, -0.17, -0.75).applyQuaternion(cam.quaternion).add(cam.position); else if (chars[a.id]) chars[a.id].palmWorld(sa); else continue;
      const t = a.sk.t, B = SKILL.beam; fx.beam(a.id, sa, sb, a.sk.phase === 'charge' ? -t / B.charge : Math.min(1, t * 12, (B.time - t) * 6), c); if (a.sk.phase === 'fire') { fx.flash(sa, a === me ? 0.15 : 0.5); if (a === me) shake = Math.max(shake, 0.75); }
    } else if (a.sk.phase === 'dash') { sa.set(a.x, a.y + 0.9, a.z); if (a !== me) { fx.burst(sa, null, 7, 0xff9030, 4, 2, 0.45); fx.smoke(sa, { x: 0, y: 0.4, z: 0 }, 1.1, 0.3); } else shake = Math.max(shake, 0.6); }
  }
}
// こちらを狙っている敵のスコープを光らせる。狙われていることに気づけるように
function glints() {
  for (const a of sim.actors) {
    if (!WEAPONS[a.weapon].aimT || a === me || !chars[a.id]) continue; let k = 0;
    if (me?.alive && a.alive && a.team !== me.team && a.cmd.ads && !(a.mech > 0) && !(a.cloak > 0)) { const d = sim.aim(a.yaw, a.pitch), x = cam.position.x - a.x, y = cam.position.y - a.y - a.eyeH, z = cam.position.z - a.z, l = Math.hypot(x, y, z); k = Math.max(0, Math.min(1, ((d.x * x + d.y * y + d.z * z) / l - 0.985) * 90)) * Math.min(1, Math.max(0, l - 6) / 6); }
    const g = chars[a.id].rifle.group; if (k > 0) { g.updateWorldMatrix(true, false); g.localToWorld(sa.copy(LENS)); sb.copy(cam.position).sub(sa); const l = sb.length(); sa.addScaledVector(sb, 0.25 / l); k *= 0.8 + 0.2 * Math.sin(time * 9); } fx.glint(a.id, sa, k); if (k > 0) fx.glints[a.id % fx.glints.length].scale.setScalar(0.55 + sa.distanceTo(cam.position) * 0.035);
  }
}
// グレネードを描き、近くにある敵のものは音と印で知らせる
let beepT = 0; function nadeFx(dt) {
  nadeView.update(dt, sim, state === 'menu' ? null : me, chars, time, !!world.look.bright); const live = me?.alive && state !== 'menu' && !(me.mech > 0), near = live ? sim.nades.filter(q => q.team !== me.team && q.t > 0 && Math.hypot(q.x - me.x, q.z - me.z) < GRENADE.warn && Math.abs(q.y - me.y) < 4) : []; if (me && state !== 'menu') hud.warn(near, me);
  if ((beepT -= dt) <= 0 && near.length) { const q = near.reduce((a, b) => a.t < b.t ? a : b); beepT = q.t < 0.5 ? 0.1 : 0.22; audio.play('beep', q); }
}
const look0 = V(), lookAt = V();
// 車に乗っている間だけ、自分の姿を出す。一度作ったら、装備を変えるまで使い回す
function riding(dt) {
  const on = !!me?.ride && state !== 'menu'; if (on && (!rider || rider.kit !== kitOf(me))) { rider?.dispose(); rider = body(me); } if (rider) { rider.g.visible = on; if (on) rider.update(dt); }
}
// 車の後ろから見る。壁や坂があれば、その手前まで寄る
const eye0 = V(), back0 = V(); function follow(dt, c) {
  const sky = c.kind === 'plane', p = Math.max(-0.9, Math.min(0.5, me.pitch)), d = sim.aim(me.yaw, p), up = sky ? 2.7 : 1.75, o = eye0.set(c.x, c.y + up, c.z), far = (sky ? 11 : 6.6) + (CALM ? 0 : Math.min(1, Math.abs(c.u) / 19) * 0.9); back0.set(-d.x, -d.y + 0.06, -d.z).normalize(); const hit = sim.phys.ray(o, back0, far + 0.4), L = Math.max(1.6, Math.min(far, (hit ? hit.t : 99) - 0.35)); zoomL += (L - zoomL) * (L < zoomL ? 1 : Math.min(1, dt * 4)); const s = shake * shake * 0.05;
  cam.position.copy(o).addScaledVector(back0, zoomL); cam.position.y = Math.max(cam.position.y, sim.phys.terrain.at(cam.position.x, cam.position.z) + 0.35); cam.rotation.set(p + (Math.random() - 0.5) * s * 0.2, me.yaw + (Math.random() - 0.5) * s * 0.2, CALM ? 0 : sky ? c.roll * 0.3 : -c.steer * Math.min(1, Math.abs(c.u) / 19) * 0.03); smoothY = me.y; fov(opt.fov + (CALM ? 0 : Math.min(1, Math.abs(c.u) / 19) * 10), dt * 5);
}
let zoomL = 6;
function camera(dt) {
  if (!me) { const t = time * 0.045 + 0.6; const [mx, my, mz] = world.look.menu; cam.position.set(Math.sin(t) * mx, my + Math.sin(t * 1.7) * 0.8, Math.cos(t) * mz); cam.up.set(0, 1, 0); lookAt.set(Math.sin(t + 2.6) * 4, 3.2, 0); cam.lookAt(lookAt); fov(58, 1); return; }
  if (!me.alive && killer) { // 倒された場所から相手を見る
    const c = sim.phys.ceiling(me.x, me.z, me.y, 1.2); look0.set(me.x, Math.min(me.y + 2.6, c - 0.3), me.z); cam.position.lerp(look0, Math.min(1, dt * 3)); cam.rotation.z *= 0.9; const q = cam.quaternion.clone(); cam.lookAt(killer.x, killer.y + 1.3, killer.z); const to = cam.quaternion.clone(); cam.quaternion.copy(q).slerp(to, Math.min(1, dt * 5)); fov(60, dt * 4); return;
  }
  if (me.alive && me.ride) { if (chase < 1) { chase = Math.min(1, chase + dt * 2.6); if (chase < 0.5) zoomL = 1.6 + chase * 4; } follow(dt, me.ride); return; } chase = 0;
  const sp = Math.hypot(me.vx, me.vz), b = vm.bob, mv = Math.min(1, sp / 8) * (me.air || me.slide > 0 ? 0 : 1) * (1 - vm.ads * 0.8), s = shake * shake * 0.006; smoothY += (me.y - smoothY) * Math.min(1, dt * (me.air ? 60 : 16)); if (Math.abs(smoothY - me.y) > 1.2) smoothY = me.y;
  cam.position.set(me.x + Math.cos(me.yaw) * Math.cos(b) * 0.014 * mv, smoothY + me.eyeH - Math.abs(Math.sin(b)) * 0.032 * mv - vm.land * 0.1, me.z - Math.sin(me.yaw) * Math.cos(b) * 0.014 * mv); roll += ((me.slide > 0 ? 0.06 : -me.cmd.r * 0.012) - roll) * Math.min(1, dt * 9); cam.rotation.set(me.pitch + (Math.random() - 0.5) * s, me.yaw + (Math.random() - 0.5) * s, roll + (Math.random() - 0.5) * s * 0.6);
  fov(me.sk?.phase === 'dash' ? opt.fov + 20 : vm.ads > 0.02 || me.cmd.ads ? opt.fov + (WEAPONS[me.weapon].adsFov - opt.fov) * vm.ads : opt.fov + (me.slide > 0 ? 9 : me.sprinting ? 5 : 0), dt * 14);
}
let roll = 0, smoothY = 0; function fov(f, k) { const n = cam.fov + (f - cam.fov) * Math.min(1, k); if (Math.abs(n - cam.fov) > 0.01) { cam.fov = n; cam.updateProjectionMatrix(); } }
const tagEls = []; const pv = V(), project = (x, y, z) => { pv.set(x, y, z).project(cam); return pv.z < 1 && Math.abs(pv.x) < 1.1 && Math.abs(pv.y) < 1.1 ? { x: (pv.x + 1) / 2 * innerWidth, y: (1 - pv.y) / 2 * innerHeight } : null; };
function tags() { // 味方の名前を頭上に出す
  sim.actors.forEach((a, i) => { const el = tagEls[i] ||= $('tags').appendChild(document.createElement('div')); if (a === me || a.team !== me.team || a.ride && a.ride === me.ride) { el.hidden = true; return; } el.className = 't' + a.team; pv.set(a.x, a.y + (a.mech > 0 ? 3.05 : 2.15), a.z).project(cam); const on = a.alive && pv.z < 1 && Math.abs(pv.x) < 1.05 && state === 'play'; el.hidden = !on; if (!on) return; if (el.textContent !== a.name) el.textContent = a.name; el.style.transform = `translate(${((pv.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - pv.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; }); mark();
}
// 場所の方向と距離。画面の外にあるときは端に出す。used=重ねたくない所（先に置いた目印や、画面の表示）。重なるときは縦にずらす
function point(el, x0, y0, z0, name, dy = 0, used = []) {
  const open = roaming(), W = innerWidth, H = innerHeight, slim = open && input.touch && Math.min(W, H) < 600, pad = W > H ? 540 : 20; // slim=スマホ。画面の外や、横持ちで右のボタンと重なる所では、名前を省いて矢印だけにする。名前と距離は左上の一覧にある
  pv.set(x0, y0, z0).applyMatrix4(cam.matrixWorldInverse); const back = pv.z > -0.1, h = Math.tan(cam.fov * Math.PI / 360), d = Math.max(0.1, Math.abs(pv.z)); let x = pv.x / d / h / cam.aspect, y = pv.y / d / h; if (back) { x = pv.x < 0 ? -9 : 9; y = 0; } if (el.firstChild.textContent !== name) { el.firstChild.textContent = name; el.wide = 0; }
  const wide = open ? name.length * 13 + 16 : el.wide ||= el.offsetWidth, side = Math.min(slim ? 1 : 0.86, 1 - (wide + 12) / W), kx = Math.max(x / (slim && W > H ? Math.max(0.05, 1 - (512 + wide) / W) : side), -x / side), k = Math.max(kx, Math.abs(y) / 0.62, 1), arrow = el.arrow = slim && kx > (el.arrow ? 0.92 : 1); x /= k; y /= k; if (arrow) x = x < 0 ? Math.min(pad, 40) / W - 1 : Math.max(0.05, 1 - pad / W); // 長い名前も、画面の外へはみ出させない
  el.lastChild.textContent = `${Math.round(Math.hypot(me.x - x0, me.z - z0))}m`; el.classList.toggle('edge', k > 1); el.classList.toggle('arrow', arrow); el.classList.toggle('left', x < 0);
  const w = arrow ? 13 : wide, tall = arrow ? 26 : 54, px = (x + 1) / 2 * W, py = (1 - y) / 2 * H + dy, to = slot(py, py + (el.off || 0), px, w, tall, used, H); used.push({ px, py: to, w, tall });
  el.off = (el.off || 0) + (to - py - (el.off || 0)) * 0.3; el.classList.toggle('faint', open && me.cmd.ads && Math.abs(px - W / 2) < w / 2 + 50 && Math.abs(py + el.off - H / 2) < 80); el.style.transform = `translate(${px.toFixed(1)}px,${(py + el.off).toFixed(1)}px) translate(-50%,-50%)`;
}
function mark() {
  if (roaming()) return roam.points(state === 'play' && me.alive);
  const live = state === 'play' && me.alive && sim.phase === 'live', C = sim.core, M = sim.map.mech, soon = !C.on && C.rider < 0 && C.t <= MECH.warn && sim.time > C.t + MECH.last, on = live && (C.on || soon), Z = sim.zone, L = sim.map.zones, go = !!Z && Z.open && Z.t < ZONE.warn, q = Z && L[go ? (Z.i + 1) % L.length : Z.i], near = live && !!Z && (go || !sim.inZone(me, q)), used = [], gap = on && near && Math.hypot(q.x - M.x, q.z - M.z) < 2 ? 27 : 0; // 同じ場所を指すときは、上下に分けて重ねない
  $('mark').hidden = !on; if (on) point($('mark'), M.x, M.y + 2.6, M.z, C.on ? 'オーバーコア' : `オーバーコアまで ${Math.ceil(C.t)}秒`, -gap, used); $('zmark').hidden = !near; if (!near) return; // エリアは、移る少し前から次の場所を教える
  const w = go || !Z.open ? '' : Z.both ? 'both' : Z.own < 0 ? '' : 't' + Z.own; if (hud.last.zm !== w) { hud.last.zm = w; $('zmark').className = w; } point($('zmark'), q.x, q.y + 2.2, q.z, go || !Z.open ? '次のエリア' : Z.both ? '取り合い中' : Z.own === me.team ? '守る' : Z.own < 0 ? 'エリア' : '奪い返す', gap, used);
}

const rule = () => { const m = opt.mode, open = m === 'roam'; $('goal').innerHTML = { zone: '光るエリアを守る。<br>先に100点で勝ち。', range: '一人で撃ち方を練習。<br>60秒で的を倒す。', team: '3対3のチーム戦。<br>先に20撃破で勝ち。', roam: '広い街と野山を歩き回る。<br>敵の拠点を取り返そう。' }[m]; $('stages').hidden = open; $('trip').hidden = !open; $('play').textContent = open ? drawTrip() ? '続きから' : '出発する' : m === 'range' ? '練習する' : '出撃する'; };
// 付けた称号は、装備のタグと部屋の名簿に出す
const titles = () => $('kit').dispatchEvent(new Event('look'));
function ui() {
  // 装備の選択。試合中に変えたら次の復帰で切り替わる。選んだものを真ん中に出す
  const radios = (id, map, on) => { $(id).innerHTML = Object.entries(map).map(([k, v]) => `<label><input type="radio" name="${id}" value="${k}"${on === k ? ' checked' : ''}><span>${v.label}</span></label>`).join(''); };
  const show = () => {
    const C = CLASSES[opt.cls], W = WEAPONS[opt.weapon]; tag('kitbtn', { top: TITLES[rec.title]?.label, title: C.label, sub: W.label, act: '装備を変える' }, opt.cls); tag('tcls', { title: C.label, rows: clsStats(opt.cls), head: C.skill, note: C.desc }, opt.cls); tag('twpn', { title: W.label, rows: gunStats(opt.weapon), note: W.desc }, opt.cls);
    $('kitnote').hidden = state !== 'pause'; $('kitnote').textContent = roaming() ? '街か味方の拠点に着くと切り替わります。' : '変更は、次に復帰したときから使えます。'; $('kit').dataset.view = kview; $('kstand').setAttribute('aria-label', `${kview === 'wpn' ? W.label : C.label}の姿。左右の矢印キーで回せます`); for (const i of $('kview').querySelectorAll('input')) i.checked = i.value === kview;
  };
  // 車の色とステッカー。選ぶとすぐ、置いてある全部の車が変わる
  const thumbs = () => { for (const c of $('cstick').querySelectorAll('canvas')) { const g = c.getContext('2d'); g.fillStyle = '#' + PAINTS[opt.car.c].c.toString(16).padStart(6, '0'); g.fillRect(0, 0, c.width, c.height); STICKERS[c.dataset.s].draw(g, c.width, c.height); } };
  $('cpaint').innerHTML = Object.entries(PAINTS).map(([k, v]) => `<label title="${v.label}"><input type="radio" name="cpaint" value="${k}" aria-label="${v.label}"${opt.car.c === k ? ' checked' : ''}><i style="background:#${v.c.toString(16).padStart(6, '0')}"></i></label>`).join(''); $('cstick').innerHTML = Object.entries(STICKERS).map(([k, v]) => `<label><input type="radio" name="cstick" value="${k}"${opt.car.s === k ? ' checked' : ''}><span><canvas width="160" height="50" data-s="${k}"></canvas>${v.label}</span></label>`).join(''); thumbs();
  $('car').addEventListener('change', e => { opt.car = cleanPaint({ ...opt.car, [e.target.name === 'cpaint' ? 'c' : 's']: e.target.value }); save(); carView?.paint(opt.car); thumbs(); }); document.querySelector('[data-open=car]').addEventListener('click', () => document.body.classList.add('kitting')); $('car').addEventListener('close', () => document.body.classList.remove('kitting'));
  radios('kcls', CLASSES, opt.cls); radios('kwpn', WEAPONS, opt.weapon); radios('kview', { cls: { label: 'キャラクター' }, wpn: { label: '銃' } }, kview); show();
  $('kit').addEventListener('change', e => { const n = e.target.name; if (n === 'kview') { kview = e.target.value; return show(); } kview = n === 'kcls' ? 'cls' : 'wpn'; opt[n === 'kcls' ? 'cls' : 'weapon'] = e.target.value; save(); const k = { cls: opt.cls, weapon: opt.weapon }; if (me && state === 'pause') me.next = k; net?.setKit(kit()); show(); });
  $('kit').addEventListener('look', show); for (const b of document.querySelectorAll('[data-open=kit]')) b.addEventListener('click', () => { kview = 'cls'; show(); document.body.classList.add('kitting'); }); $('kit').addEventListener('close', () => document.body.classList.remove('kitting'));
  for (const id of ['stand', 'kstand', 'rstand', 'cstand']) { // なぞって回す
    const el = $(id); let x = null; el.addEventListener('pointerdown', e => { x = e.clientX; el.setPointerCapture(e.pointerId); hero.grab(true); }); el.addEventListener('pointermove', e => { if (x === null) return; hero.spin((e.clientX - x) * 0.011); x = e.clientX; }); for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { x = null; hero.grab(false); });
    el.addEventListener('keydown', e => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); hero.spin(d * 0.12); } });
  }
  const click = (id, f) => $(id).addEventListener('click', () => { sound(); audio.play('ui'); f(); }); click('play', startMatch); click('again', () => net ? lobby() : startMatch()); click('resume', resume); click('retry', startMatch); click('recbtn', () => { drawRecords($('recbody'), rec, t => { rec.title = t; saveRec(rec); titles(); net?.setKit(kit()); }); $('rec').showModal(); $('rec').scrollTop = 0; }); click('quit', toMenu); click('home', toMenu); for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => $(b.dataset.open).showModal()); for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
  const seg = (id, map, key, f) => { $(id).innerHTML = Object.entries(map).map(([k, v]) => `<label><input type="radio" name="${id}" value="${k}"${opt[key] === k ? ' checked' : ''}><span>${v.short ? `<i class="long">${v.label}</i><i class="short">${v.short}</i>` : v.label}</span></label>`).join(''); $(id).addEventListener('change', e => { opt[key] = e.target.value; save(); f?.(); }); }; const scenery = id => { const go = () => state === 'menu' && newSim(false); if (worlds[home()]) go(); else wait(id, go); }; seg('mode', RULES, 'mode', () => { rule(); if (world.id !== home()) scenery('mode'); }); seg('diff', DIFFICULTY, 'difficulty'); const named = () => { $('stagename').textContent = STAGES[opt.stage].label; }; named(); seg('stage', Object.fromEntries(Object.entries(STAGES).map(([k, v]) => [k, { label: v.short }])), 'stage', () => { named(); scenery('stage'); }); seg('qual', QUALITY, 'quality', () => wait('qual', quality)); seg('aid', ASSIST, 'assist');
  const range = (id, key, show, f) => { const i = $(id), o = $(id + 'v'); i.value = opt[key]; o.textContent = show(opt[key]); i.addEventListener('input', () => { opt[key] = +i.value; o.textContent = show(opt[key]); save(); f?.(); }); }; range('sens', 'sens', v => v.toFixed(2)); range('fov', 'fov', v => v + '°'); range('vol', 'vol', v => Math.round(v * 100) + '%', () => { audio.volume = opt.vol; music.set({ all: opt.vol }); }); range('bgm', 'bgm', v => v ? Math.round(v * 100) + '%' : 'なし', () => { if (opt.bgm) opt.bgmOn = opt.bgm; music.set({ vol: opt.bgm }); });
  addEventListener('keydown', e => { if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.target.matches?.('input:not([type=range]):not([type=radio]):not([type=checkbox]),select')) return; opt.bgm = opt.bgm ? 0 : opt.bgmOn || 0.6; $('bgm').value = opt.bgm; $('bgm').dispatchEvent(new Event('input')); hud.note(opt.bgm ? 'BGM を入れた' : 'BGM を切った'); });
  const TOUCH = ['pointerup', 'keydown', 'click'], wake = () => { sound(); if (audio.ctx?.state === 'running') for (const t of TOUCH) removeEventListener(t, wake); }; for (const t of TOUCH) addEventListener(t, wake); // ブラウザは、触るまで音を出させてくれない
  for (const [id, key] of [['asp', 'autoSprint'], ['inv', 'invert'], ['sfps', 'fps'], ['wet', 'rain'], ['hidef', 'hideFaces'], ['bz', 'buzz'], ['srad', 'radar'], ['sdmg', 'dmg']]) { $(id).checked = opt[key]; $(id).addEventListener('change', () => { opt[key] = $(id).checked; save(); if (key === 'rain') weather(); if (key === 'hideFaces') refaces(); $('radar').hidden = !opt.radar; }); } $('radar').hidden = !opt.radar; $('name').value = opt.name; $('name').addEventListener('input', () => { opt.name = $('name').value.trim().slice(0, 12); save(); }); $('ver').textContent = VERSION; document.body.classList.toggle('touch', COARSE);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); music.hide(document.hidden); background(); }); addEventListener('pagehide', () => { roam.save(); leave(); }); addEventListener('keydown', e => { if (e.code !== 'Tab' || e.repeat || e.defaultPrevented || !tabbed || state !== 'pause' || document.querySelector('dialog[open]')) return; e.preventDefault(); resume(); }); // Tab で開いた地図は、Tab で閉じる
  let sure = 0; $('fresh').addEventListener('click', () => { const b = $('fresh'), back = () => { clearTimeout(sure); sure = 0; b.textContent = '最初からやり直す'; }; if (!sure) { sure = setTimeout(back, 4000); b.textContent = 'もう一度押すと、進み具合が消えます'; return; } back(); wipe(); rule(); newSim(false); }); $('reteach').addEventListener('click', () => { for (const k in opt.taught) delete opt.taught[k]; coach.start(); save(); $('reteach').textContent = '次の試合から、もう一度出ます'; }); $('how').addEventListener('close', () => { $('reteach').textContent = '試合中の案内をもう一度出す'; }); netUi(); faceUi(); rule();
}
// 顔の画像。選ぶとすぐキャラクターに貼り、画面を閉じたときに部屋の相手へ送る
function faceUi() {
  const D = $('face'), msg = (t, bad) => { $('facemsg').textContent = t; $('facemsg').className = bad ? 'bad' : ''; }, put = d => { face = d; try { if (d) localStorage.setItem('ca-next-face', d); else localStorage.removeItem('ca-next-face'); } catch { msg('この端末には保存できませんでした。今回だけ使えます。', true); } draw(); };
  const ed = new FaceEditor($('facecv'), $('facezoom'), put), draw = () => { $('facebtn').textContent = face ? '顔の画像を変える' : '顔の画像を貼る'; $('faceoff').hidden = !face; D.classList.toggle('has', !!ed.img); $('facepick').textContent = face ? '選び直す' : '画像を選ぶ'; }; draw();
  const take = async f => { if (!f) return; msg(''); try { await ed.load(f); } catch { msg('この画像は開けませんでした。JPEG か PNG の画像を選んでください。', true); } draw(); };
  $('facebtn').addEventListener('click', () => { kview = 'cls'; $('kit').dispatchEvent(new Event('look')); msg(''); D.showModal(); if (face && !ed.img) ed.open(face).then(draw, () => {}); });
  $('facepick').addEventListener('click', () => $('facefile').click()); $('facefile').addEventListener('change', e => { take(e.target.files[0]); e.target.value = ''; }); $('faceoff').addEventListener('click', () => { ed.clear(); put(''); msg('顔の画像をはずしました。'); }); D.addEventListener('close', () => net?.setFace(face));
  D.addEventListener('dragover', e => e.preventDefault()); D.addEventListener('drop', e => { e.preventDefault(); take(e.dataTransfer.files[0]); });
}
// ---- オンライン ----
let nextT = 0, names = null, net = null, room = null, busy = 0, ticker = null, hiddenAt = 0;
const say = (t, bad) => { $('netmsg').textContent = t; $('netmsg').className = bad ? 'bad' : ''; };
function leave() { busy++; clearInterval(nextT); names = null; net?.close(); room?.close(); net = room = null; }
function background() { // 画面が隠れると描画が止まるので、別の時計で試合と通信だけを進める
  if (document.hidden && net && !ticker) { hiddenAt = performance.now(); ticker = new Worker(new URL('./ticker.js', import.meta.url)); ticker.onmessage = () => { const t = performance.now(), dt = Math.min(0.25, (t - hiddenAt) / 1000); hiddenAt = t; if (!net) return; if (net.sim) { if (sim.remote) sim.step(dt); else for (let i = Math.ceil(dt * 60); i > 0; i--) sim.step(1 / 60); } net?.frame(dt); }; }
  else if (!document.hidden && ticker) { ticker.terminate(); ticker = null; last = performance.now(); }
}
function playNet(s, id, late) { clearInterval(nextT); $('net').classList.remove('busy'); $('net').close(); sound(); attach(s, s.actors[id]); begin(late); }
function lobby() { net.toLobby(); idle(); drawNet(); $('net').showModal(); }
function closed(why) { const was = state, again = net?.random && state !== 'menu'; net = null; leave(); if (was !== 'menu') idle(); drawNet(); say(netError[why] || netError.lost, true); if (!$('net').open) $('net').showModal(); if (again) quickMatch('ホストが抜けたので、次の部屋を探しています…', 800 + Math.random() * 500); }
async function connect(f, t = 'つないでいます…') { const me0 = ++busy; say(t); $('net').classList.add('busy'); try { await f(() => me0 === busy); } catch (e) { if (me0 === busy) say(netError[e.message] || netError.network, true); } finally { if (me0 === busy || !net) $('net').classList.remove('busy'); drawNet(); } }
const kit = () => ({ cls: opt.cls, weapon: opt.weapon, title: rec.title });
const makeRoom = () => connect(async live => {
  let h = null; const r = await openRoom(l => h ? h.accept(l) : l.close()); if (!live()) return r.close();
  room = r; net = h = new HostSession({ code: r.code, face, name: opt.name, kit: kit(), difficulty: opt.difficulty, stage: opt.stage, mode: opt.mode, onChange: drawNet }); say('');
});
const enterRoom = code => connect(async live => {
  if (code.length !== CODE_LEN) { say(`合言葉は${CODE_LEN}文字です。`, true); return; }
  const link = await joinRoom(code); if (!live()) return link.close(); say('');
  net = new GuestSession({ link, face, name: opt.name, kit: kit(), onChange: drawNet, onClosed: closed, onStart: (mk, late) => { let s = null; s = mk((k, e) => s && s === sim && onEvent(k, e)); playNet(s, s.id, late); } });
});
// ランダムマッチ。決まった名前の部屋すべてに声をかけ、番号の若い部屋から入る。どこにも入れなければ自分が開く
const QUICK = Array.from({ length: 10 }, (_, i) => `rnd${PROTO}-${i}`);
const quickMatch = (t, wait = 0) => connect(async live => {
  await new Promise(ok => setTimeout(ok, wait)); if (!live()) return;
  const s = await scanRooms(QUICK), seen = new Set(); if (!live()) return s.done();
  for (const f of s.found) { seen.add(f.code); if (await enterQuick(f.link, live)) { s.done(f.link); say(''); return; } if (!live()) return s.done(); }
  s.done();
  for (const code of QUICK) {
    if (seen.has(code)) continue; let h = null; const r = await openRoom(l => h ? h.accept(l) : l.close(), code); if (!live()) return r?.close();
    if (r) { room = r; net = h = new HostSession({ code, random: true, stage: opt.stage, name: opt.name, kit: kit(), onChange: drawNet }); say(''); hostStart(); return; }
    let link = null; try { link = await joinRoom(code, 6000); } catch { continue; } // 同時に探していた人に先を越されたら、その部屋へ入る
    if (await enterQuick(link, live)) { say(''); return; } link.close(); if (!live()) return;
  }
  throw new Error('busy');
}, t || '部屋を探しています…');
function enterQuick(link, live) {
  return new Promise(ok => {
    let g = null, inn = false; const enter = () => { if (!inn && live()) { inn = true; net = g; ok(true); } return inn; }, t = setTimeout(() => { if (!inn) { g.close(); ok(false); } }, 5000);
    g = new GuestSession({ link, name: opt.name, kit: kit(), onChange: () => { if (enter()) { clearTimeout(t); drawNet(); } }, onClosed: w => { clearTimeout(t); if (inn) closed(w); else ok(false); }, onStart: (mk, late) => { if (!enter()) return; let s = null; s = mk((k, e) => s && s === sim && onEvent(k, e)); playNet(s, s.id, late); } });
  });
}
function hostStart() { let s = null; s = net.start((k, e) => s && s === sim && onEvent(k, e)); playNet(s, net.members[0].slot); }
function nextMatch() { // 結果を見せたあと、同じ部屋で次の試合を始める
  clearInterval(nextT); setTimeout(() => { if (state === 'result' && net?.random) soon(nextStage(sim.stage)); }, 2500); let n = 12; const show = () => { $('rnext').textContent = n > 0 ? `次の試合まで ${n} 秒` : 'まもなく始まります'; }; show(); nextT = setInterval(() => { n--; show(); if (n <= 0 && net?.host) { clearInterval(nextT); hostStart(); } }, 1000);
}
function news(i) { // 出入りを画面の隅に知らせる
  const now = new Map(i.members.map(m => [m.id, m.name])); if (names && state !== 'menu') { for (const [k, n] of now) if (!names.has(k) && k !== net.you) hud.note(`${n} が参加しました`); for (const [k, n] of names) if (!now.has(k)) hud.note(`${n} が抜けました`); } names = now;
}
function drawNet() {
  const i = net?.info(); netTeam = i?.members.find(q => q.id === net.you)?.team ?? 0; refaces(); const D = $('net'); D.classList.toggle('in', !!i && !i.random); if (i) news(i); $('netclose').textContent = net ? '部屋を出る' : '閉じる'; if (!i) return; if (state === 'menu') soon(i.stage);
  $('roomcode').textContent = i.code; const list = [0, 1].map(t => { const d = document.createElement('div'), h = document.createElement('h3'); h.className = 't' + t; h.textContent = TEAM[t].name; d.append(h); const m = i.members.filter(q => q.team === t); for (let n = 0; n < MATCH.perTeam; n++) { const p = document.createElement('p'), q = m[n], b = document.createElement('b'), s = document.createElement('small'); if (q) { b.textContent = q.name + (q.id === net.you ? '（あなた）' : ''); s.textContent = `${CLASSES[q.cls].label} / ${WEAPONS[q.weapon].label}${q.id === 0 ? '・ホスト' : ''}`; if (q.title) { const e = document.createElement('em'); e.textContent = TITLES[q.title].label; b.append(e); } } else { p.className = 'cpu'; b.textContent = 'CPU'; } p.append(b, s); d.append(p); } return d; });
  $('teams').replaceChildren(...list); $('netstage').textContent = STAGES[i.stage].label; $('nextstage').hidden = $('nextmode').hidden = !net.host; $('netmode').textContent = MODES[i.mode].label; $('netdiff').textContent = DIFFICULTY[i.difficulty]?.label || ''; $('netstart').hidden = !net.host; $('netwait').hidden = net.host; $('netwait').textContent = i.playing ? '試合中です。まもなく入ります…' : 'ホストが始めるのを待っています'; $('swap').disabled = i.playing;
}
function netUi() {
  const click = (id, f) => $(id).addEventListener('click', () => { sound(); audio.play('ui'); f(); }), D = $('net'); click('friends', () => { say(''); drawNet(); D.showModal(); }); click('make', makeRoom); $('joinf').addEventListener('submit', e => { e.preventDefault(); enterRoom(normCode($('code').value)); });
  click('netclose', () => { leave(); D.classList.remove('busy'); drawNet(); D.close(); }); D.addEventListener('cancel', e => { if (net || D.classList.contains('busy')) e.preventDefault(); }); click('swap', () => net?.swap(net.you)); click('netstart', hostStart); click('quick', () => quickMatch()); click('nextstage', () => net?.setStage(nextStage(net.stage))); click('nextmode', () => net?.setMode(net.mode === 'zone' ? 'team' : 'zone'));
  $('diff').addEventListener('change', () => net?.host && !net.random && net.setDifficulty(opt.difficulty)); click('invite', async () => { const url = `${location.origin}${location.pathname}?room=${net.info().code}`; try { if (COARSE && navigator.share) await navigator.share({ title: 'CYBER ARENA ONLINE', text: `合言葉 ${net.info().code} で一緒に遊ぼう`, url }); else { await navigator.clipboard.writeText(url); say('招待リンクをコピーしました。友達に送ってください。'); } } catch (e) { if (e.name !== 'AbortError') say(url); } });
  const q = normCode(new URLSearchParams(location.search).get('room')); if (q) { $('code').value = q; say('「入る」を押すと、この合言葉の部屋に入ります。'); setTimeout(() => D.showModal(), 900); }
}
if (new URLSearchParams(location.search).has('debug')) window.__ca = { get sim() { return sim; }, get me() { return me; }, get vm() { return vm; }, get chars() { return chars; }, cam: () => cam, world: () => world, renderer: () => renderer, opt, quality, startMatch, setStage: id => { opt.stage = id; newSim(false); }, soon, pause, frame, state: () => state, net: () => net, music, audio, rec, roam: () => roam };

boot().catch(e => { console.error(e); $('loadtxt').textContent = '起動できませんでした: ' + e.message; $('load').classList.add('err'); });
