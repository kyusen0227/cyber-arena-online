import * as THREE from 'three';
import { VERSION, WEAPONS, CLASSES, SKILL, MATCH, DIFFICULTY, TEAM } from './config.js';
import { Sim } from './sim.js';
import { buildMap } from './map-data.js';
import { World } from './world.js';
import { ViewModel } from './weapon.js';
import { Character, loadModels } from './characters.js';
import { Fx } from './fx.js';
import { Audio3 } from './audio.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Post, QUALITY } from './post.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COARSE = matchMedia('(pointer:coarse)').matches;
const opt = Object.assign({ sens: 1, fov: 78, vol: 0.7, quality: COARSE ? 'low' : 'high', difficulty: 'normal', autoSprint: false, invert: false, fps: false, rain: false, name: 'PLAYER', cls: 'esper', weapon: 'rifle' }, load());
if (!QUALITY[opt.quality]) opt.quality = 'mid'; if (!DIFFICULTY[opt.difficulty]) opt.difficulty = 'normal'; if (!CLASSES[opt.cls]) opt.cls = 'esper'; if (!WEAPONS[opt.weapon]) opt.weapon = 'rifle';
function load() { try { return JSON.parse(localStorage.getItem('ca-next') || '{}'); } catch { return {}; } }
function save() { try { localStorage.setItem('ca-next', JSON.stringify(opt)); } catch { /* 保存できなくても遊べる */ } }

let sim = null, me = null, chars = [], paused = true, state = 'menu', killer = null, shake = 0, hurt = 0, kickBack = 0, dpr = 1, time = 0;
const hud = new Hud(), audio = new Audio3(); audio.vol = opt.vol;
const step = (t, n) => new Promise(ok => { $('loadtxt').textContent = t; $('loadbar').style.transform = `scaleX(${n})`; setTimeout(ok, 30); });

let renderer, scene, cam, world, vm, fx, post, input;
async function boot() {
  await step('街を組み立てています', 0.15);
  renderer = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: opt.quality === 'low' && !COARSE, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(opt.fov, 1, 0.05, 420); cam.rotation.order = 'YXZ'; scene.add(cam);
  world = new World(renderer, scene, buildMap().solids); await step('装備を準備しています', 0.5);
  vm = new ViewModel(scene.environment, world.sun.position); fx = new Fx(scene); post = new Post(renderer, scene, cam, vm); await step('キャラクターを読み込んでいます', 0.7); await loadModels(window.CA_MODELS_URL);
  input = new Input($('cv'), opt, { onPause: () => state === 'play' && pause(), onTab: on => { if (state !== 'play') return; $('board').hidden = !on; if (on) $('board').innerHTML = hud.table(sim, me); } });
  const weather = () => { world.setRain(opt.rain); audio.rain = opt.rain; }; ui(weather); weather(); quality(); addEventListener('resize', size); await step('仕上げています', 0.9); newSim(false); frame(0.016); renderer.compile(vm.scene, vm.cam);
  $('load').hidden = true; $('menu').hidden = false; last = performance.now(); requestAnimationFrame(loop);
}
function quality() { const q = QUALITY[opt.quality]; world.quality(q); post.quality(q, innerWidth, innerHeight); scene.traverse(o => { if (o.material?.isMeshStandardMaterial) o.material.needsUpdate = true; }); scale = 1; size(); }
let scale = 1;
function size() { const w = innerWidth, h = innerHeight; dpr = Math.min(devicePixelRatio, QUALITY[opt.quality].dpr) * scale; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); post.size(w, h, dpr); if (world.refl.on) world.refl.size(w * dpr, h * dpr); }

function newSim(human) { for (const c of chars) c?.dispose(); sim = new Sim({ difficulty: opt.difficulty, playerName: opt.name || 'PLAYER', human, cls: opt.cls, weapon: opt.weapon, emit: onEvent }); me = human ? sim.actors[0] : null; chars = sim.actors.map(a => a === me ? null : new Character(scene, a, a.team === 0)); fx.clear(); }
function startMatch() { audio.start(); newSim(true); state = 'play'; paused = false; killer = null; hurt = 0; $('menu').hidden = $('result').hidden = $('pause').hidden = true; hud.reset(); hud.show(true); hud.kit(me); vm.spawn(me.weapon); input.start(); hud.banner('3', `先に ${MATCH.target} 撃破したチームの勝ち`, 'count', 1100); audio.play('count'); }
function pause() { if (state !== 'play') return; paused = true; state = 'pause'; input.stop(); $('pause').hidden = false; $('board').hidden = true; }
function resume() { state = 'play'; paused = false; $('pause').hidden = true; input.start(); }
function toMenu() { state = 'menu'; paused = false; input.stop(); hud.show(false); $('pause').hidden = $('result').hidden = true; $('menu').hidden = false; newSim(false); }

const tv = V(), tw = V();
function onEvent(k, e) {
  const mine = e.a && e.a === me, inPlay = state === 'play';
  if (k === 'shot') {
    const hitMe = e.rays.some(r => r.hit === me);
    if (mine) { vm.fire(); vm.muzzleWorld(cam, tv); shake = Math.min(1, shake + 0.16); } else if (chars[e.a.id]) { chars[e.a.id].fire(); chars[e.a.id].muzzleWorld(tv); }
    for (const r of e.rays) fx.tracer(tv, r.to, TEAM[e.a.team].color); fx.flash(tv, mine ? 0.55 : 1); if (Math.random() < 0.35) fx.smoke(tv, { x: e.d.x, y: 0.4, z: e.d.z }, 0.22, 0.14);
    if (inPlay) audio.play('shot', mine ? null : e.o, mine, e.a.weapon);
    e.rays.forEach((r, i) => { if (r.n) { fx.impact(r.to, r.n, i < 2); if (inPlay && !i && Math.random() < 0.5) audio.play('impact', r.to); } if (r.dome) { fx.domeHit(r.dome); fx.burst(r.to, null, 4, TEAM[r.dome.team].color, 4); if (inPlay && !i) audio.play('block', r.to); } });
    if (me?.alive && !mine && e.a.team !== me.team && inPlay) { // かすめた弾の音
      tw.set(me.x - e.o.x, me.y + 1.5 - e.o.y, me.z - e.o.z); const t = tw.x * e.d.x + tw.y * e.d.y + tw.z * e.d.z; if (t > 2 && !hitMe) { const d = Math.hypot(tw.x - e.d.x * t, tw.y - e.d.y * t, tw.z - e.d.z * t); if (d < 1.6) { const o = audio.ctx && audio.out(null, 0.2); if (o) audio.ns(o, 'bandpass', 3600, 1100, 0.09, 0.9, 0, 2); } }
    }
  } else if (k === 'hit') {
    chars[e.e.id]?.hurt(); fx.burst(e.at, null, e.head ? 16 : 9, TEAM[e.e.team].color, e.head ? 7 : 5, 1, 0.3);
    if (mine) { hud.hit(e.head, e.dead); if (inPlay) audio.play(e.head ? 'head' : 'hit'); } if (e.e === me) { hurt = Math.min(1, hurt + 0.45); shake = Math.min(1.4, shake + 0.35); hud.from(e.a.x, e.a.z); audio.play('hurt'); }
  } else if (k === 'guard') { if (mine) hud.hit(false, false); fx.burst(e.at, null, 6, 0x88bbff, 4); } else if (k === 'kill') {
    chars[e.e.id]?.kill(e.a); fx.burst({ x: e.e.x, y: e.e.y + 1.1, z: e.e.z }, null, 34, TEAM[e.e.team].color, 8, 1.5, 0.6); if (!me) return; hud.feed(e.a, e.e, e.head, me, e.kind);
    if (mine) { audio.play('kill'); const s = me.streak; hud.banner(s >= 2 ? `${s}連続撃破` : e.head ? 'ヘッドショット' : '撃破', e.e.name, 'kill', 1100); } if (e.e === me) { killer = e.a; audio.play('die'); $('killer').textContent = e.a.name; $('killer').className = 't' + e.a.team; }
  } else if (k === 'spawn') { if (e.a === me) { killer = null; hurt = 0; vm?.spawn(me.weapon); hud.kit(me); if (input) input.dx = input.dy = 0; } else chars[e.a.id]?.revive(); }
  else if (k === 'land') { if (mine) { vm.land = Math.min(1, e.v / 9); } if (inPlay) audio.play('land', mine ? null : e.a, mine); }
  else if (k === 'skill') {
    const c = TEAM[e.a.team].color, at = { x: e.a.x, y: e.a.y + 1, z: e.a.z }; if (inPlay) audio.play('sk_' + e.k, mine ? null : e.a, mine);
    if (e.k === 'assassin') { fx.burst(at, null, 26, 0xa070ff, 5, 1.2, 0.5); for (let i = 0; i < 3; i++) fx.smoke(at, { x: Math.random() - 0.5, y: 0.5, z: Math.random() - 0.5 }, 1.4, 0.4, 0x6a4aa0); } else if (e.k === 'tank') { fx.burst({ x: e.a.x, y: e.a.y + 0.1, z: e.a.z }, null, 24, 0xffa040, 7, 1.4, 0.4); fx.smoke({ x: e.a.x, y: e.a.y + 0.3, z: e.a.z }, { x: 0, y: 0.3, z: 0 }, 2, 0.3); }
    if (mine) { hud.banner(CLASSES[e.k].skill, '', 'skill', 900); shake = Math.min(1, shake + 0.3); if (e.k === 'support') fx.flash(at, 1); }
  } else if (k === 'dome') fx.dome(e.dome, TEAM[e.a.team].color);
  else if (k === 'domeEnd') { if (inPlay) audio.play('domeEnd', e.dome); }
  else if (k === 'dash') { if (inPlay) audio.play('dash', mine ? null : e.a, mine); }
  else if (k === 'boom') { fx.boom(e.at, e.r, TEAM[e.a.team].color); if (inPlay) audio.play('boom', mine ? null : e.at, mine); if (me) { const d = Math.hypot(me.x - e.at.x, me.z - e.at.z); shake = Math.min(1.8, shake + Math.max(0, 1.4 - d / 9)); } }
  else if (k === 'beam') { if (inPlay) audio.play('beam', mine ? null : e.a, mine); }
  else if (k === 'uncloak') { fx.burst({ x: e.a.x, y: e.a.y + 1, z: e.a.z }, null, 14, 0xa070ff, 4); if (inPlay) audio.play('uncloak', mine ? null : e.a, mine); }
  else if (k === 'skillReady') { if (mine && inPlay) audio.play('ready'); }
  else if (k === 'count') { if (!me) return; if (e.n > 0) { hud.banner(String(e.n), `先に ${MATCH.target} 撃破したチームの勝ち`, 'count', 1100); audio.play('count'); } else { hud.banner('GO', '', 'count', 800); audio.play('go'); } }
  else if (k === 'end') { if (!me) { setTimeout(() => state === 'menu' && newSim(false), 1500); return; } finish(e.winner); }
  else if (['step', 'jump', 'slide', 'reload'].includes(k) && inPlay) audio.play(k, mine ? null : e.a, mine);
}
function finish(w) {
  state = 'result'; input.stop(); $('board').hidden = true; audio.play(w === 0 ? 'win' : 'lose'); $('rtitle').textContent = w < 0 ? '引き分け' : w === 0 ? '勝利' : '敗北'; $('result').dataset.w = w; $('rscore').innerHTML = `<b class="t0">${sim.score[0]}</b><i>—</i><b class="t1">${sim.score[1]}</b>`;
  $('rstats').innerHTML = [['撃破', me.kills], ['被撃破', me.deaths], ['命中率', (me.shots ? Math.round(me.hits / me.shots * 100) : 0) + '%'], ['ヘッドショット', me.heads], ['最大連続', me.best]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); $('rtable').innerHTML = hud.table(sim, me); setTimeout(() => { if (state === 'result') { $('result').hidden = false; hud.show(false); } }, 1100);
}

let last = 0, slow = 0, fast = 0, fpsA = 0, fpsN = 0;
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (document.hidden) return; frame(Math.min(0.1, Math.max(0.001, raw)));
  fpsA += raw; fpsN++; if (fpsA > 0.5) { $('fps').textContent = opt.fps ? `${Math.round(fpsN / fpsA)} FPS` : ''; const ms = fpsA / fpsN; fpsA = fpsN = 0; // 重いときは解像度を自動で下げる
    if (state === 'play') { slow = ms > 1 / 48 ? slow + 1 : 0; fast = ms < 1 / 57 ? fast + 1 : 0; if (slow >= 4 && scale > 0.55) { scale = Math.max(0.55, scale - 0.15); slow = 0; size(); } else if (fast >= 20 && scale < 1) { scale = Math.min(1, scale + 0.1); fast = 0; size(); } } }
}
function frame(dt) {
  let look = { dx: 0, dy: 0 };
  if (state !== 'pause') {
    time += dt; if (state === 'play' && me.alive) look = input.apply(me, dt); else if (input) input.dx = input.dy = 0;
    const n = Math.ceil(dt / (1 / 60)); if (state !== 'result' || sim.phase === 'end') for (let i = 0; i < n; i++) sim.step(dt / n);
    for (const c of chars) { if (c) c.near = me?.alive ? Math.hypot(c.a.x - me.x, c.a.y - me.y, c.a.z - me.z) : 99; c?.update(dt); } camera(dt); skillFx(); fx.update(dt); hurt = Math.max(0, hurt - dt * 1.6); shake = Math.max(0, shake - dt * 5);
  }
  world.update(time, cam); audio.listener(cam, cam.rotation.y);
  const gun = !!me && me.alive && state !== 'menu'; if (gun && state !== 'pause') vm.update(dt, me, look, cam, cam.aspect);
  if (me && state !== 'menu') { const px = Math.tan(sim.spread(me)) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2; hud.update(sim, me, dt, px, gun ? vm.ads : 0); tags(); }
  cam.updateMatrixWorld(); if (world.refl.on) world.reflect(renderer, cam, [fx.sp]); post.render(gun, { t: time % 100, hurt, low: me?.alive && me.hp < 40 && state !== 'menu' ? 1 - me.hp / 40 : 0, ads: gun ? vm.ads : 0 });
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
const look0 = V(), lookAt = V();
function camera(dt) {
  if (!me) { const t = time * 0.045 + 0.6; cam.position.set(Math.sin(t) * 13, 11.6 + Math.sin(t * 1.7) * 0.8, Math.cos(t) * 22); cam.up.set(0, 1, 0); lookAt.set(Math.sin(t + 2.6) * 4, 3.2, 0); cam.lookAt(lookAt); fov(58, 1); return; }
  if (!me.alive && killer) { // 倒された場所から相手を見る
    const c = sim.phys.ceiling(me.x, me.z, me.y, 1.2); look0.set(me.x, Math.min(me.y + 2.6, c - 0.3), me.z); cam.position.lerp(look0, Math.min(1, dt * 3)); cam.rotation.z *= 0.9; const q = cam.quaternion.clone(); cam.lookAt(killer.x, killer.y + 1.3, killer.z); const to = cam.quaternion.clone(); cam.quaternion.copy(q).slerp(to, Math.min(1, dt * 5)); fov(60, dt * 4); return;
  }
  const sp = Math.hypot(me.vx, me.vz), b = vm.bob, mv = Math.min(1, sp / 8) * (me.air || me.slide > 0 ? 0 : 1) * (1 - vm.ads * 0.8), s = shake * shake * 0.006; smoothY += (me.y - smoothY) * Math.min(1, dt * (me.air ? 60 : 16)); if (Math.abs(smoothY - me.y) > 1.2) smoothY = me.y;
  cam.position.set(me.x + Math.cos(me.yaw) * Math.cos(b) * 0.014 * mv, smoothY + me.eyeH - Math.abs(Math.sin(b)) * 0.032 * mv - vm.land * 0.1, me.z - Math.sin(me.yaw) * Math.cos(b) * 0.014 * mv); roll += ((me.slide > 0 ? 0.06 : -me.cmd.r * 0.012) - roll) * Math.min(1, dt * 9); cam.rotation.set(me.pitch + (Math.random() - 0.5) * s, me.yaw + (Math.random() - 0.5) * s, roll + (Math.random() - 0.5) * s * 0.6);
  fov(me.sk?.phase === 'dash' ? opt.fov + 20 : vm.ads > 0.02 || me.cmd.ads ? opt.fov + (WEAPONS[me.weapon].adsFov - opt.fov) * vm.ads : opt.fov + (me.slide > 0 ? 9 : me.sprinting ? 5 : 0), dt * 14);
}
let roll = 0, smoothY = 0; function fov(f, k) { const n = cam.fov + (f - cam.fov) * Math.min(1, k); if (Math.abs(n - cam.fov) > 0.01) { cam.fov = n; cam.updateProjectionMatrix(); } }
const tagEls = []; const pv = V();
function tags() { // 味方の名前を頭上に出す
  sim.actors.forEach((a, i) => { if (a === me || a.team !== 0) return; const el = tagEls[i] ||= $('tags').appendChild(document.createElement('div')); pv.set(a.x, a.y + 2.15, a.z).project(cam); const on = a.alive && pv.z < 1 && Math.abs(pv.x) < 1.05 && state === 'play'; el.hidden = !on; if (!on) return; if (el.textContent !== a.name) el.textContent = a.name; el.style.transform = `translate(${((pv.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - pv.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; });
}

function ui(weather) {
  const kit = () => { // 装備の選択。試合中に変えたら次の復帰で切り替わる
    for (const [id, map, key] of [['kcls', CLASSES, 'cls'], ['kwpn', WEAPONS, 'weapon']]) $(id).innerHTML = Object.entries(map).map(([k, v]) => `<label><input type="radio" name="${id}" value="${k}"${opt[key] === k ? ' checked' : ''}><span><b>${v.label}</b>${v.skill ? `<em>${v.skill}</em>` : ''}<small>${v.desc}</small></span></label>`).join('');
    const show = () => { $('kitnow').textContent = `${CLASSES[opt.cls].label} / ${WEAPONS[opt.weapon].label}`; $('kitnote').hidden = state !== 'pause'; }; show(); $('kit').addEventListener('change', e => { opt[e.target.name === 'kcls' ? 'cls' : 'weapon'] = e.target.value; save(); if (me && state === 'pause') me.next = { cls: opt.cls, weapon: opt.weapon }; show(); });
    for (const b of document.querySelectorAll('[data-open=kit]')) b.addEventListener('click', show);
  }; kit();
  const click = (id, f) => $(id).addEventListener('click', () => { audio.start(); audio.play('ui'); f(); }); click('play', startMatch); click('again', startMatch); click('resume', resume); click('quit', toMenu); click('home', toMenu); for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => $(b.dataset.open).showModal()); for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
  const seg = (id, map, key, f) => { $(id).innerHTML = Object.entries(map).map(([k, v]) => `<label><input type="radio" name="${id}" value="${k}"${opt[key] === k ? ' checked' : ''}><span>${v.label}</span></label>`).join(''); $(id).addEventListener('change', e => { opt[key] = e.target.value; save(); f?.(); }); }; seg('diff', DIFFICULTY, 'difficulty'); seg('qual', QUALITY, 'quality', quality);
  const range = (id, key, show, f) => { const i = $(id), o = $(id + 'v'); i.value = opt[key]; o.textContent = show(opt[key]); i.addEventListener('input', () => { opt[key] = +i.value; o.textContent = show(opt[key]); save(); f?.(); }); }; range('sens', 'sens', v => v.toFixed(2)); range('fov', 'fov', v => v + '°'); range('vol', 'vol', v => Math.round(v * 100) + '%', () => { audio.volume = opt.vol; });
  for (const [id, key] of [['asp', 'autoSprint'], ['inv', 'invert'], ['sfps', 'fps'], ['wet', 'rain']]) { $(id).checked = opt[key]; $(id).addEventListener('change', () => { opt[key] = $(id).checked; save(); if (key === 'rain') weather(); }); } $('name').value = opt.name; $('name').addEventListener('input', () => { opt.name = $('name').value.trim().slice(0, 12); save(); }); $('ver').textContent = VERSION; document.body.classList.toggle('touch', COARSE);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
}
if (new URLSearchParams(location.search).has('debug')) window.__ca = { get sim() { return sim; }, get me() { return me; }, get vm() { return vm; }, get chars() { return chars; }, cam: () => cam, world: () => world, renderer: () => renderer, opt, quality, startMatch, pause, frame, state: () => state };

boot().catch(e => { console.error(e); $('loadtxt').textContent = '起動できませんでした: ' + e.message; $('load').classList.add('err'); });
