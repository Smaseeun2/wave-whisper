import * as THREE from 'three';
import { buildTerrain, buildWater, heightAt, deckY, PIER, SWIM_FREE, SWIM_TUBE, WORLD } from './terrain.js';
import { createFishing, GRADES } from './fishing.js';
import { createSky, getHour, hourIsFixed, timeMode, wantedRoom, realRoom } from './sky.js';
import { createFX } from './fx.js';
import { createAnimal, FUR_PALETTE, view } from './animal.js';
import { createMinigames, makeMelonHalf, setMelonWedges } from './minigames.js';
import { buildWorld, createBeachBall, SPOT_COLORS } from './world.js';
import { SHAPES, iconCanvas } from './shapes.js';
import { createDock, createSurfboard } from './ride.js';
import { createBananaRide } from './banana.js';
import { createFood } from './food.js';
import { createExtraSeats, SWING } from './seats.js';
import { createMeteor } from './meteor.js';
import { createBlower } from './blower.js';
import { createShowers } from './shower.js';
import { randomNickname } from './names.js';
import { createSandDraw } from './sanddraw.js';
import { stripKeys } from './keys.js';
import { createNPCs, pickSpotPosition, placeSpot, allSpots } from './npc.js';
import { createVolleyball } from './game.js';
import { showRewardedAd } from './ads.js';
import * as audio from './audio.js';
import { createNet } from './net.js';

const $ = (s) => document.querySelector(s);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = THREE.MathUtils.clamp;
const lerpAngle = (a, b, t) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

const startStatus = $('#start-status');
const enterBtn = $('#btn-enter');
function fail(msg) { startStatus.textContent = msg; startStatus.classList.add('error'); enterBtn.disabled = true; }

const TUBE_MS = 5 * 60 * 1000, TUBE_MAX_MS = 15 * 60 * 1000, TUBE_KEY = 'beach-tube-until';

async function main() {
  // ── 렌더러 ──
  const canvas = $('#scene');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { return fail('이 브라우저에서 WebGL 을 사용할 수 없습니다.'); }
  let lowMode = false;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 700);
  let fxScale = 600;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    fxScale = (h * pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
  window.addEventListener('resize', resize);
  resize();

  // ── 세계 ──
  buildTerrain(scene);
  const water = buildWater(scene);
  const sky = createSky(scene, renderer, water);
  const fx = createFX(scene);
  const world = buildWorld(scene, fx);
  const npcs = createNPCs(scene, world, 9);

  // 번쩍임(불꽃놀이) 조명
  const flash = new THREE.PointLight(0xffffff, 0, 160, 1.2);
  scene.add(flash);
  const doFlash = (pos, color) => { flash.position.copy(pos); flash.color.set(color); flash.intensity = 90; };

  // ── 내 캐릭터와 내 자리 ──
  const avatar = createAnimal({ fur: pick(FUR_PALETTE) });   // 접속할 때마다 털 색이 랜덤
  scene.add(avatar.root);
  const myName = randomNickname();
  avatar.setName(myName);
  // 멀티플레이용: 마지막으로 그려진 동작 기억
  const netMode = { mode: 'idle', speed: 0, tube: false, eat: null, cup: null, mat: null };
  { const upd = avatar.update; avatar.update = (dt, st) => { netMode.mode = st.mode || 'idle'; netMode.speed = st.speed || 0; netMode.eat = st.eat || null; upd(dt, st); }; }
  const spotKind = Math.random() < 0.5 ? 'chair' : 'towel';
  const spotPos = pickSpotPosition(world, npcs.spotPositions, { x0: -10, x1: 12, z0: 20, z1: 27 });
  const spotColor = pick(SPOT_COLORS);
  const mySpot = placeSpot(scene, spotKind, spotColor, spotPos, true);
  // 처음 접속하면 모래사장의 아무 데서나 시작 (건물·구조물과 겹치지 않는 곳)
  const spawn = (() => {
    for (let i = 0; i < 60; i++) {
      const x = rnd(-62, 62), z = rnd(6, 34);
      if (world.boxes.some((b) => x > b.minx - 1.2 && x < b.maxx + 1.2 && z > b.minz - 1.2 && z < b.maxz + 1.2)) continue;
      if (world.circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 1.2)) continue;
      return { x, z };
    }
    return { x: spotPos.x, z: spotPos.z - 8 };
  })();
  const player = {
    pos: new THREE.Vector3(spawn.x, 0, spawn.z),
    vel: new THREE.Vector3(), yaw: Math.PI, vy: 0, jumpY: 0, onGround: true,
    swimming: false, depth: 0, tripT: -1, rest: null, emote: null, emoteT: 0, hitT: 0,
    carry: null, stick: null, sparkler: null, boostT: 0, crabCool: 0, runToggle: false, dashT: 0, trick: null, escort: null, stride: 0, wasWet: false, swimStep: 0
  };
  // 눈에 띄는 곳에 공 하나 보장
  if (world.balls[0]) { const b = world.balls[0]; b.pos.set(player.pos.x + (Math.random() < 0.5 ? -1 : 1) * rnd(4, 7), heightAt(player.pos.x, player.pos.z) + 0.32, player.pos.z - rnd(1, 4)); }

  // 눈에 띄는 곳에 나뭇가지 하나
  { const st = world.sticks[3]; if (st) st.mesh.position.set(player.pos.x + rnd(2, 3.5), heightAt(player.pos.x, player.pos.z) + 0.04, player.pos.z - rnd(1, 2.5)); }

  // 튜브
  let tubeUntil = 0;
  try { tubeUntil = Number(localStorage.getItem(TUBE_KEY) || 0) || 0; } catch { /* 무시 */ }
  const hasTube = () => Date.now() < tubeUntil;

  const feet = () => new THREE.Vector3(player.pos.x, heightAt(player.pos.x, player.pos.z) + 0.1, player.pos.z);

  // 소리 래퍼
  const sound = { ...audio.sfx };

  // ── UI ──
  // 이모티콘 없이 짧고 깔끔하게 보여 줘요
  const plain = (t) => stripKeys(t).replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s{2,}/g, ' ').replace(/^[\s·\-–—]+/, '').trim();
  const ui = {
    toastEl: $('#toast'), promptEl: $('#prompt'),
    toast(msg, ms = 2600) {
      ui.toastEl.textContent = plain(msg); ui.toastEl.classList.add('show');
      clearTimeout(ui._t); ui._t = setTimeout(() => ui.toastEl.classList.remove('show'), ms);
    },
    prompt(label, enabled = true) {
      if (!label) { ui.promptEl.hidden = true; return; }
      ui.promptEl.hidden = false;
      ui.promptEl.querySelector('.label').textContent = plain(label);
      ui.promptEl.classList.toggle('disabled', !enabled);
    }
  };
  const toastThrottle = {};
  const toastOnce = (key, msg, gap = 4000) => { const n = performance.now(); if (!toastThrottle[key] || n - toastThrottle[key] > gap) { toastThrottle[key] = n; ui.toast(msg); } };

  // ── 비치발리볼 ──
  const cheerPulse = { version: 0 };
  const gb = { box: $('#gamebox'), rally: $('#gb-rally'), best: $('#gb-best'), hint: $('#gb-hint') };
  gb.hint.textContent = stripKeys(gb.hint.textContent);
  // 점수내기: 점수판을 눌러 켜면, 한 점이 끝날 때마다 같은 편에서 다시 서브해서 5점 먼저 내는 쪽이 승리
  const match = { on: false, me: 0, opp: 0, target: 5 };
  const board = () => world.court.scoreboard;
  function toggleMatch() {
    if (match.on) { match.on = false; board().set(match.me, match.opp, false, '점수내기 종료'); ui.toast('점수내기를 끝냈어요', 2200); return; }
    match.on = true; match.me = 0; match.opp = 0;
    board().set(0, 0, true, '공을 들고 코트에 들어가요!'); ui.toast(`🏐 점수내기! ${match.target}점 먼저 내면 승리. 공을 들고 코트로 가세요`, 4200); sound.ding();
  }
  const hooks = {
    onServe() { const b = vb.ball; player.carry = null; pickBall(b); b.inGame = true; gb.rally.textContent = '0'; gb.hint.textContent = `${match.me} : ${match.opp} · 다시 서브! Space`; },
    onPointEnd() { return match.on; },
    onStart() { gb.box.hidden = false; gb.rally.textContent = '0'; gb.best.textContent = vb.best; gb.hint.textContent = 'Space(점프 버튼)로 서브!'; ui.toast('🏐 게임 시작! Space 로 서브하세요', 3000); sound.ding(); },
    onRally(n) {
      gb.rally.textContent = n; gb.best.textContent = Math.max(vb.best, n);
      cheerPulse.version++;
      if (n % 3 === 0) sound.cheer(0.5);
    },
    onOver(result, n) {
      if (match.on) {
        if (result === 'win') match.me++; else match.opp++;
        const done = match.me >= match.target || match.opp >= match.target;
        board().set(match.me, match.opp, !done, done ? (match.me > match.opp ? '🏆 내가 이겼어요!' : '😵 상대가 이겼어요') : '');
        if (done) { match.on = false; ui.toast(match.me > match.opp ? `🏆 ${match.me} : ${match.opp} 승리!` : `😵 ${match.me} : ${match.opp} 패배…`, 4200); }
        else ui.toast(`${result === 'win' ? '🎉 득점!' : '아쉬워요!'} ${match.me} : ${match.opp}`, 2400);
        cheerPulse.version++; sound.cheer(result === 'win' ? 0.9 : 0.4);
        gb.hint.textContent = `${match.me} : ${match.opp}`;
        return;
      }
      gb.hint.textContent = result === 'win' ? `🎉 상대가 놓쳤어요! 랠리 ${n}` : `😵 놓쳤어요 · 랠리 ${n}`;
      ui.toast(result === 'win' ? `🎉 득점! 랠리 ${n}회` : `아쉬워요! 랠리 ${n}회`, 3000);
      cheerPulse.version++; sound.cheer(result === 'win' ? 0.9 : 0.4);
    },
    onReturnBall(b) { giveBackBall(b); },
    onStop(silent) { gb.box.hidden = true; }
  };
  const vb = createVolleyball({ scene, world, fx, sound, hooks });
  // 친구가 연 배구에 '같이 하기'로 참여 중인지
  const vg = { on: false, hitCd: 0 };
  const playingVb = () => vb.active || vg.on;
  const CAPE_MS = 24 * 3600 * 1000;
  let spinT = -1;   // 무지개 망토를 얻으면 두 바퀴 빙글빙글
  const mg = createMinigames({ scene, world, fx, sound, player, isNight: () => sky.state.isNight, toast: (m, ms) => ui.toast(m, ms), giveMelon: () => giveMelon(), onSay: (t) => sayOtter(t, 3), onTrip: () => startTrip(), onCape: () => { spinT = 0; try { localStorage.setItem('beach-cape', String(Date.now() + CAPE_MS)); localStorage.setItem('beach-cape-off', '0'); } catch { /* 무시 */ } avatar.setAccessory('cape', true); syncCapeUI(); } });
  // 무지개 망토는 24시간 동안만 입어요 (끝나면 사라져요)
  const capeLeft = () => { try { const v = localStorage.getItem('beach-cape'); if (!v) return 0; if (v === '1') { localStorage.setItem('beach-cape', String(Date.now() + CAPE_MS)); return CAPE_MS; } return Number(v) - Date.now(); } catch { return 0; } };
  const capeOff = () => { try { return localStorage.getItem('beach-cape-off') === '1'; } catch { return false; } };
  // 설정(?)에서 벗고 쓸 수 있어요 (갖고 있는 동안만 보여요)
  const syncCapeUI = () => { const own = capeLeft() > 0; $('#row-cape').hidden = !own; $('#set-cape').checked = !capeOff(); };
  $('#set-cape').addEventListener('change', (e) => { try { localStorage.setItem('beach-cape-off', e.target.checked ? '0' : '1'); } catch { /* 무시 */ } avatar.setAccessory('cape', e.target.checked && capeLeft() > 0); });
  if (capeLeft() > 0) { avatar.setAccessory('cape', !capeOff()); syncCapeUI(); } else { try { localStorage.removeItem('beach-cape'); } catch { /* 무시 */ } }
  setInterval(() => { if (capeLeft() <= 0 && (localStorage.getItem('beach-cape') || avatar.getAccessories().includes('cape'))) { const worn = avatar.getAccessories().includes('cape'); avatar.setAccessory('cape', false); try { localStorage.removeItem('beach-cape'); localStorage.removeItem('beach-cape-off'); } catch { /* 무시 */ } syncCapeUI(); if (worn) ui.toast('🌈 무지개 망토가 사라졌어요 (24시간이 지났어요)', 3600); } }, 15000);

  // ── 공 다루기 ──
  function pickBall(b) {
    if (player.carry) return;
    b.carried = true; b.inGame = false; b.vel.set(0, 0, 0);
    player.carry = b;
    avatar.holdSlot.attach(b.mesh);
    b.mesh.position.set(0, 0, 0); b.mesh.rotation.set(0, 0, 0);
    $('#chip-ball').hidden = false;
  }
  function giveBackBall(b) { if (player.carry === b) return; scene.attach(b.mesh); pickBall(b); }
  function dropBall(throwPower = 2.4) {
    const b = player.carry; if (!b) return;
    scene.attach(b.mesh);
    const f = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    b.pos.set(player.pos.x + f.x * 0.9, heightAt(player.pos.x, player.pos.z) + 0.9, player.pos.z + f.z * 0.9);
    b.vel.set(f.x * throwPower + player.vel.x * 0.5, 2.0, f.z * throwPower + player.vel.z * 0.5);
    b.carried = false; player.carry = null;
    $('#chip-ball').hidden = true;
  }
  function updateBalls(dt) {
    for (const b of world.balls) {
      if (b.carried || b.inGame) continue;
      const depth = Math.max(0, -heightAt(b.pos.x, b.pos.z));
      b.vel.y -= 14 * dt;
      b.pos.addScaledVector(b.vel, dt);
      const gy = heightAt(b.pos.x, b.pos.z) + b.radius;
      if (depth > 0.12) {
        // 물에 뜬 공은 파도에 밀려 천천히 해안으로
        const wy = 0.04 + b.radius * 0.75 + Math.sin(performance.now() / 500 + b.pos.x) * 0.03;
        if (b.pos.y < wy) { if (b.vel.y < -1) { fx.splash(b.pos, 5, 0.5); sound.splash(0.3); } b.pos.y = wy; b.vel.y = Math.max(b.vel.y, 0) * 0.2; }
        b.vel.x *= Math.exp(-1.5 * dt); b.vel.z = b.vel.z * Math.exp(-1.5 * dt) + 0.5 * dt;
      } else if (b.pos.y <= gy) {
        if (b.vel.y < -1.2) { sound.bounce(Math.min(1, -b.vel.y / 6)); }
        b.pos.y = gy; b.vel.y = -b.vel.y * 0.45; if (Math.abs(b.vel.y) < 0.6) b.vel.y = 0;
        const fr = Math.exp(-1.2 * dt); b.vel.x *= fr; b.vel.z *= fr;
      }
      // 플레이어가 부딪히면 굴러감
      if (!player.carry || player.carry !== b) {
        const dx = b.pos.x - player.pos.x, dz = b.pos.z - player.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.75 && b.pos.y < 1.2 && !vb.active) {
          const sp = Math.max(player.vel.length(), 1.0);
          const nx = dx / (d || 1), nz = dz / (d || 1);
          b.vel.x = nx * sp * 1.25 + player.vel.x * 0.3; b.vel.z = nz * sp * 1.25 + player.vel.z * 0.3; b.vel.y = Math.max(b.vel.y, 1.2);
          if (Math.random() < 0.5) sound.bounce(0.4);
        }
      }
      b.pos.x = clamp(b.pos.x, -86, 86); b.pos.z = clamp(b.pos.z, -45, 51);
      b.mesh.rotation.x += b.vel.z * dt / b.radius; b.mesh.rotation.z -= b.vel.x * dt / b.radius;
    }
  }

  // ── 나뭇가지로 모래에 그림 그리기 ──
  const sandDraw = createSandDraw(scene);
  const mouse = { x: 0, y: 0, down: false, has: false };
  const drawPt = { x: 0, z: 0, ok: false, has: false };
  let strokeOpen = false, lastScratch = null;
  const raycaster = new THREE.Raycaster();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.2, 28), new THREE.MeshBasicMaterial({ color: 0x7CFC9a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 6; scene.add(ring);
  function computeDrawPoint() {
    drawPt.has = false;
    if (!player.stick) return;
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((mouse.x - rect.left) / rect.width) * 2 - 1, -((mouse.y - rect.top) / rect.height) * 2 + 1), camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    if (d.y > -0.05) return;
    let gy = heightAt(player.pos.x, player.pos.z), x = 0, z = 0;
    for (let i = 0; i < 3; i++) { const t = (gy - o.y) / d.y; x = o.x + d.x * t; z = o.z + d.z * t; gy = heightAt(x, z); }
    drawPt.x = x; drawPt.z = z; drawPt.has = true;
    drawPt.ok = Math.hypot(x - player.pos.x, z - player.pos.z) <= 2.4 && z > 0.3 && z < 50;   // 바다 가까이도 가능(파도가 지나가면 바로 지워져요)
  }
  // 모래 그림 공유: 내가 그리는 선을 같은 서버의 친구들에게 보내고, 친구의 선도 받아서 그려요
  const dbuf = [];
  const flushDraw = () => { if (dbuf.length) { net.send({ t: 'd', e: 'a', p: dbuf.splice(0, 80) }); } };
  const drawBegin = (x, z) => { sandDraw.begin(x, z); net.send({ t: 'd', e: 'b', x: +x.toFixed(2), z: +z.toFixed(2) }); };
  const drawAdd = (x, z) => { sandDraw.add(x, z); dbuf.push(+x.toFixed(2), +z.toFixed(2)); if (dbuf.length >= 40) flushDraw(); };
  const drawEnd = () => { sandDraw.end(); flushDraw(); net.send({ t: 'd', e: 'e' }); };
  const drawRelease = () => { sandDraw.release(); flushDraw(); net.send({ t: 'd', e: 'r' }); };
  const remoteDraws = new Map();
  let drawFlushT = 0, drawReg = false;
  function netDraw(dt, time) {
    if (!drawReg) {
      drawReg = true;
      net.onDraw((id, m) => {
        let d = remoteDraws.get(id); if (!d) { d = createSandDraw(scene, false); remoteDraws.set(id, d); }
        if (m.e === 'b') d.begin(m.x, m.z);
        else if (m.e === 'a' && m.p) for (let i = 0; i + 1 < m.p.length; i += 2) d.add(m.p[i], m.p[i + 1]);
        else if (m.e === 'e') d.end();
        else if (m.e === 'r') d.release();
      });
    }
    drawFlushT -= dt; if (drawFlushT <= 0) { drawFlushT = 0.12; flushDraw(); }
    for (const [id, d] of remoteDraws) { d.update(dt, time); if (!d.count && !net.remotes.has(id)) remoteDraws.delete(id); }
  }
  function drawStep() {
    if (!mouse.down || !drawPt.has) return;
    if (!drawPt.ok) { if (strokeOpen) { drawEnd(); strokeOpen = false; } return; }
    if (!strokeOpen) { drawBegin(drawPt.x, drawPt.z); strokeOpen = true; lastScratch = { x: drawPt.x, z: drawPt.z }; sound.stepSand(0.35); }
    else {
      drawAdd(drawPt.x, drawPt.z);
      if (Math.hypot(drawPt.x - lastScratch.x, drawPt.z - lastScratch.z) > 0.45) { lastScratch = { x: drawPt.x, z: drawPt.z }; sound.stepSand(0.25); }
    }
  }
  function pickStick(s) {
    if (player.stick || player.carry || player.sparkler) return;
    player.rest = null; player.emote = null;
    s.held = true; player.stick = s; keys.clear(); cam.drawYaw = player.yaw;
    ui.toast(isTouch ? '🪵 나뭇가지를 잡았어요. 화면을 눌러 모래에 그림을 그려 보세요' : '🪵 나뭇가지를 잡았어요. 마우스로 눌러 모래에 그림을 그려 보세요 (E · Q 로 놓기)', 4200);
  }
  function putDownStick() {
    const s = player.stick; if (!s) return;
    mouse.down = false; strokeOpen = false; drawRelease();
    const f = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    s.mesh.scale.setScalar(1); s.mesh.quaternion.identity(); s.mesh.rotation.set(0, rnd(0, 6.28), 0);
    s.mesh.position.set(player.pos.x + f.x * 0.7, heightAt(player.pos.x + f.x * 0.7, player.pos.z + f.z * 0.7) + 0.04, player.pos.z + f.z * 0.7);
    s.held = false; player.stick = null; ring.visible = false; avatar.root.visible = true;
    ui.toast('나뭇가지를 내려놓았어요. 그림은 곧 파도에 쓸려 사라져요', 3000);
  }
  function crabPinch(c) {
    player.crabCool = 3.5; player.boostT = 10;
    player.vy = 7.6; player.onGround = false; player.rest = null; player.emote = null;
    if (player.stick) putDownStick();
    sound.yelp(); fx.sandPuff(feet(), 10, 1);
    const u = c.userData; u.vx = Math.sign(c.position.x - player.pos.x || 1) * 2.6; u.wait = 1.4;
    ui.toast('앗! 꽃게다!', 2400);
  }

  // ── 입력 ──
  const keys = new Set();
  const stick = { x: 0, y: 0 };
  const act = { jump: false };
  const cam = { yaw: Math.PI, pitch: 0.33, dist: 7.0, look: new THREE.Vector3(), skyK: 0, skyPitch: 0.5, skyTimer: 0, skyManual: false, autoYaw: 0, drawK: 0, drawLook: new THREE.Vector3(), drawYaw: 0 };
  let entered = false, adOpen = false, helpOpen = false;
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && helpOpen) { $('#start').hidden = true; helpOpen = false; return; }
    if (!entered || adOpen || helpOpen) return;
    if (e.repeat) { if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); return; }
    if (bb.active && bb.tapKey(e.code, false)) { e.preventDefault(); return; }
    if (food.key(e.code, false)) { e.preventDefault(); return; }
    if (e.code === 'Escape' && mg.active) { mg.cancel(); return; }
    if (e.code === 'Escape' && bb.escape()) return;
    if (e.code === 'Escape' && pz.on) { cancelPhoto(); return; }
    if (mg.freeze) { if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); mg.press(); } return; }
    if (e.code === 'KeyF' && (player.rest || bb.active)) { toggleFP(); return; }
    if (e.code === 'KeyE' || e.code === 'Enter') { runInteraction(); return; }
    if (e.code === 'KeyC') { toggleSky(); return; }
    if (e.code === 'KeyP') { captureReq = true; return; }
    if (e.code === 'KeyX') { doEmote('cheer'); return; }
    if (e.code === 'KeyZ') { doEmote('wave'); return; }
    if (e.code === 'KeyV') { toggleSit(); return; }
    if (e.code === 'KeyB') { toggleLie(); return; }
    if (e.code === 'KeyQ') { if (player.stick) putDownStick(); else if (player.carry && !vb.active) dropBall(); return; }
    if (e.code === 'Escape' && player.stick) { putDownStick(); return; }
    if (e.code === 'Space') { e.preventDefault(); act.jump = true; return; }
    keys.add(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  const joy = $('#joystick');
  if (isTouch) {
    joy.hidden = false;
    const knob = joy.querySelector('.knob'); let jid = null; const R = 56;
    const set = (e) => {
      const r = joy.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy); if (len > R) { dx = dx / len * R; dy = dy / len * R; }
      stick.x = dx / R; stick.y = -dy / R; knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    joy.addEventListener('pointerdown', (e) => { e.preventDefault(); jid = e.pointerId; joy.setPointerCapture(jid); joy.classList.add('active'); set(e); });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === jid) set(e); });
    const end = (e) => { if (e.pointerId !== jid) return; jid = null; stick.x = stick.y = 0; knob.style.transform = ''; joy.classList.remove('active'); };
    joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  }
  // 버튼은 pointerdown 으로 바로 반응해요 (조이스틱을 잡은 채 다른 손가락으로 눌러도 되도록; click 은 멀티터치 때 안 올 수 있어요)
  const tap = (id, fn) => {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(e); });
    el.addEventListener('click', (e) => { if (e.detail === 0) fn(e); });   // 키보드(Enter/Space)로 눌렀을 때
  };
  tap('#btn-fp', () => toggleFP());
  tap('#btn-sit', () => { if (entered && !adOpen) toggleSit(); });
  tap('#btn-lie', () => { if (entered && !adOpen) toggleLie(); });
  tap('#pz-in', () => setPzZoom(pz.zoom * 0.82)); tap('#pz-out', () => setPzZoom(pz.zoom / 0.82));
  tap('#btn-wave', () => { if (entered && !adOpen) doEmote('wave'); });
  tap('#btn-jump', () => { if (entered && !adOpen) act.jump = true; });
  tap('#btn-cheer', () => { if (entered && !adOpen) doEmote('cheer'); });
  tap('#btn-run', (e) => { player.runToggle = !player.runToggle; $('#btn-run').classList.toggle('on', player.runToggle); });

  // 카메라 드래그/휠/핀치
  const ptrs = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.has = true;
    if (player.sparkler) return;
    if (player.stick) { canvas.setPointerCapture(e.pointerId); mouse.down = true; computeDrawPoint(); strokeOpen = false; drawStep(); return; }
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.has = true;
    if (player.sparkler) return;
    if (player.stick) { if (mouse.down) { computeDrawPoint(); drawStep(); } return; }
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2 && pz.on) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); setPzZoom(pz.zoom * (pinch / Math.max(d, 1))); pinch = d; return; }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); cam.dist = clamp(cam.dist * (pinch / Math.max(d, 1)), 2.8, 16); pinch = d; return; }
    cam.yaw -= dx * 0.0052; cam.autoYaw = 0; camTouchT = 3;
    if (cam.skyK > 0.5) cam.skyPitch = clamp(cam.skyPitch - dy * 0.004, 0.1, 1.45);
    else cam.pitch = clamp(cam.pitch + dy * 0.004, 0.05, 1.2);
  });
  const pend = (e) => { ptrs.delete(e.pointerId); if (mouse.down) { mouse.down = false; drawEnd(); strokeOpen = false; } };
  canvas.addEventListener('pointerup', pend); canvas.addEventListener('pointercancel', pend);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (pz.on) { setPzZoom(pz.zoom * (1 + Math.sign(e.deltaY) * 0.08)); return; } cam.dist = clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.08), 2.8, 16); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ── 행동들 ──
  function doEmote(kind) {
    if (player.tripT >= 0 || vb.active && vb.state !== 'over' && kind === 'wave') return;
    if (player.swimming) return;
    player.rest = null; player.emote = kind; player.emoteT = kind === 'cheer' ? 1.7 : 1.8;
    if (kind === 'cheer') { sound.cheer(0.55); fx.confetti(new THREE.Vector3(player.pos.x, heightAt(player.pos.x, player.pos.z) + 1.8, player.pos.z), 14); }
  }
  // ── 수박: 수박 깨기를 끝내면 반쪽을 들고 다닐 수 있고, 먹을 수 있어요 ──
  let fpView = null;
  function toggleFP() {
    if (fpView) { fpView = null; avatar.head.visible = true; $('#btn-fp').classList.remove('on'); return; }
    if (!player.rest && !(bb.active && bb.state.playerState === 'seat')) return;
    fpView = { y0: cam.yaw, p0: cam.pitch }; avatar.head.visible = false; $('#btn-fp').classList.add('on');
    ui.toast('1인칭 시점 (드래그로 둘러보기, 다시 누르면 돌아가요)', 2200);
  }
  let melonHeld = null;
  function giveMelon() {
    if (melonHeld) return;
    const m = makeMelonHalf(0.5); m.scale.setScalar(0.42); m.position.set(0, 0.04, 0.02);
    avatar.holdSlot.add(m);
    melonHeld = { mesh: m, bites: 5, eatT: 0 };
    ui.toast('수박 반쪽을 얻었어요! 들고 다니거나 먹을 수 있어요', 3000);
  }
  function eatMelon() {
    if (!melonHeld || melonHeld.eatT > 0) return;
    melonHeld.eatT = 0.9; sound.pickup?.();
  }
  function melonStep(dt, time) {
    const h = melonHeld; if (!h) return;
    if (h.eatT > 0) {
      h.eatT -= dt;
      h.mesh.position.y = 0.04 + Math.sin(time * 18) * 0.012;
      if (h.eatT <= 0) {
        h.bites--; fx.sparkle(avatar.root.position.clone().add(new THREE.Vector3(0, 0.9, 0)), new THREE.Color(0xff4d6d), 4); sound.hit?.(0.25);
        if (h.bites <= 0) { avatar.holdSlot.remove(h.mesh); melonHeld = null; ui.toast('냠냠! 수박을 다 먹었어요', 2400); }
        else setMelonWedges(h.mesh, h.bites);   // 피자 조각처럼 한 조각씩 없어져요
      }
    }
  }
  function toggleLie() {
    if (player.swimming || player.tripT >= 0 || vb.active) return;
    if (player.rest) { player.rest = null; return; }
    player.rest = { kind: 'lie', spot: null };
  }
  function toggleSit() {
    if (player.swimming || player.tripT >= 0 || vb.active) return;
    if (player.rest) { player.rest = null; return; }
    player.rest = { kind: 'sit', spot: null };
  }

  // 근처 상호작용 후보
  function findInteraction() {
    const px = player.pos.x, pz = player.pos.z;
    const night = sky.state.isNight;
    const cands = [];
    if (mg.active && mg.freeze) return null;
    if (bb.active) return bb.cands(px, pz, night, false)[0];
    if (player.shower) return null;
    if (fishing.active) return fishing.cands(px, pz, night, false)[0];
    if (vg.on) return { score: 0, label: '게임 나가기 (E)', enabled: true, run: leaveVg };
    if (vb.active) {
      cands.push({ score: 0, label: '게임 종료 (E)', enabled: true, run: () => { vb.stop(); if (vb.ball) giveBackBall(vb.ball); } });
      return cands[0];
    }
    if (player.stick) return { score: 0, label: '🪵 나뭇가지 놓기', enabled: true, run: putDownStick };
    // 조개
    for (const sh of world.shells) {
      if (sh.gone || sh.mesh.userData.opened) continue;
      const dsh = Math.hypot(px - sh.x, pz - sh.z);
      if (dsh < 1.7) {
        const wait = 0;
        cands.push({ score: dsh / 1.7 * 0.5, label: '돌로 조개 깨 먹기', enabled: wait <= 0 && !player.stick && !player.sparkler, run: () => openShell(sh) });
      }
    }
    // 스파클러 상자
    { const sb = world.sparklerBox, dsb = Math.hypot(px - sb.x, pz - sb.z);
      if (dsb < 2.4 && night) cands.push({ score: dsb / 2.4 * 0.5, label: night ? (player.sparkler ? '✨ 스파클러를 들고 있어요' : '✨ 스파클러 켜기') : '스파클러는 밤에 켤 수 있어요', enabled: night && !player.sparkler && !player.carry && !player.stick, run: lightSparkler }); }
    // 나뭇가지
    for (const st of world.sticks) {
      if (st.held) continue;
      const ds2 = Math.hypot(px - st.mesh.position.x, pz - st.mesh.position.z);
      if (ds2 < 1.8) cands.push({ score: ds2 / 1.8 * 0.55, label: player.carry ? '공을 내려놓으면 나뭇가지를 잡을 수 있어요' : '나뭇가지로 그림 그리기', enabled: !player.carry, run: () => pickStick(st) });
    }
    { const db = blower.near(px, pz); if (db < 2.6) cands.push({ score: db / 2.6 * 0.5, label: '바람 분사기로 발 털기', enabled: !player.carry && !player.stick && !player.sparkler, run: () => blower.start(player.trips >= 2 ? 14 : 7) }); }
    // 튜브 대여소
    const hf = world.hut.front, dh = Math.hypot(px - hf.x, pz - hf.z);
    if (dh < 4.2 && !night) cands.push({ score: dh / 4.2 * 0.8, label: '대여소 구경하기', enabled: true, run: openRental });   // 밤에는 안내 문구 없음
    if (melonHeld) cands.push({ score: -0.5, label: melonHeld.eatT > 0 ? '냠냠…' : '수박 먹기', enabled: melonHeld.eatT <= 0, run: eatMelon });
    // 야광 상점 (밤에만)
    if (night && world.glowShop) {
      const gf = world.glowShop.front, dg = Math.hypot(px - gf.x, pz - gf.z);
      if (dg < 3.6) cands.push({ score: dg / 3.6 * 0.8, label: '야광 상점 구경하기', enabled: true, run: () => openRental(GLOW_ITEMS) });
    }
    // 불꽃놀이
    const dl = Math.hypot(px - world.launcher.x, pz - world.launcher.z);
    if (dl < 2.4 && night) cands.push({ score: dl / 2.4 * 0.8, label: night ? '🎆 불꽃 쏘기' : '불꽃놀이는 밤에 할 수 있어요', enabled: night, run: launchFirework });
    // 불꽃 모양 아이콘
    if (night) for (const ic of world.launcher.icons) {
      const di = Math.hypot(px - ic.x, pz - ic.z);
      if (di < 0.85) cands.push({ score: di / 0.85 * 0.5, label: `${ic.label} 불꽃 고르기`, enabled: true, run: () => chooseShape(ic.id) });
    }
    cands.push(...fishing.cands(px, pz, night, !!(player.carry || player.stick || player.sparkler)));
    // 샤워실 (한 칸에 한 명)
    { const n = showers.nearest(px, pz); if (n) { const busy = showerBusy().has(n.s.i); const hands = player.carry || player.stick || player.sparkler;
        cands.push({ score: n.d / 3.2 * 0.5, label: busy ? '샤워실 사용 중' : (hands ? '손을 비우고 들어가세요' : '샤워하기'), enabled: !busy && !hands, run: () => enterShower(n.s) }); } }
    // 모닥불
    const df = Math.hypot(px - world.fire.x, pz - world.fire.z);
    if (df < 5.0 && (night || world.fire.lit)) cands.push({ score: df / 5.0 * 0.8, label: world.fire.lit ? '🔥 불 끄기' : (night ? '🔥 불 피우기' : '캠프파이어는 밤에 피울 수 있어요'), enabled: world.fire.lit || night, run: toggleFire });
    // 코트
    const rv = net.vball;
    if (rv && rv.owner !== net.myId && !vb.active && vb.inStartZone(player.pos)) {
      cands.push({ score: 0.05, label: night ? '배구장은 낮에만 열어요 (06–19시)' : (player.carry ? '🏐 공을 내려놓고(Q) 같이 하기' : '🏐 친구와 같이 하기'), enabled: !night && !player.carry, run: joinVg });
    } else if (player.carry && vb.inStartZone(player.pos)) cands.push({ score: 0.1, label: night ? '배구장은 낮에만 열어요 (06–19시)' : '🏐 비치발리볼 시작', enabled: !night, run: startGame });
    else if (!player.carry && Math.hypot(px - world.court.cx, pz - world.court.cz) < 11) cands.push({ score: 0.9, label: '🏐 공을 들고 이 코트에 들어오세요', enabled: false, run: () => {} });
    // 내 자리
    const ds = Math.hypot(px - spotPos.x, pz - spotPos.z);
    if (player.rest?.spot) {
      if (player.rest.spot.kind === 'bench') cands.push({ score: -1, label: pz.on ? '📸 촬영 준비 중… (Esc 취소)' : '📸 사진 찍기 (3초 뒤 촬영)', enabled: !pz.on, run: () => startPhoto(3) });
      cands.push({ score: 0, label: '일어나기', enabled: true, run: () => toggleSpot() });
    } else {
      // 포토존: 벤치(2인) · 카메라
      { const ph = world.photo, dB = Math.hypot(px - ph.bench.x, pz - ph.bench.z), busyHands = player.carry || player.stick || player.sparkler || mg.active;
        if (dB < 3.4) {
          const free = ph.seats.filter((s) => !s.npc).sort((a, b) => Math.hypot(px - a.x, pz - a.z) - Math.hypot(px - b.x, pz - b.z))[0];
          const face = 'cam';   // 바다 쪽에서 다가가면 바다를 보고, 카메라 쪽에서는 카메라를 보고 앉아요
          cands.push({ score: dB / 3.4 * 0.4, label: free ? (face === 'sea' ? '🪑 벤치에 앉기 (최대 4명)' : '🪑 벤치에 앉기 (최대 4명)') : '벤치가 가득 찼어요', enabled: !!free && !busyHands, run: () => toggleSpot(free, face) });
        }
        const dC = Math.hypot(px - ph.camObj.x, pz - ph.camObj.z), dH = Math.hypot(px - ph.x, pz - ph.z);
        if (dC < 2.8 || dH < 4.5) cands.push({ score: dC < 2.8 ? dC / 2.8 * 0.4 : 0.6, label: pz.on ? '📸 촬영 준비 중… (Esc 취소)' : '📸 포토존 카메라 · 8초 뒤 촬영', enabled: !pz.on && !busyHands, run: () => startPhoto(8) });
      }
      if (ds < 2.6) cands.push({ score: ds / 2.6 * 0.45, label: spotKind === 'chair' ? '내 비치체어에 앉기' : '내 타올에 눕기', enabled: true, run: () => toggleSpot(mySpotRef) });
      // 다른 동물의 자리도 주인이 자리를 비웠으면 앉거나 누울 수 있어요
      for (const n of npcs.list) {
        const dn = Math.hypot(px - n.spotPos.x, pz - n.spotPos.z);
        if (dn > 2.2) continue;
        const taken = n.mode === 'rest' || n.mode === 'goHome' || Math.hypot(n.pos.x - n.spotPos.x, n.pos.z - n.spotPos.z) < 1.2;
        cands.push({ score: dn / 2.2 * 0.5, label: taken ? '주인이 쉬고 있는 자리예요' : (n.kind === 'chair' ? '비치체어에 앉기' : '비치타올에 눕기'), enabled: !taken, run: () => toggleSpot({ x: n.spotPos.x, z: n.spotPos.z, kind: n.kind }) });
      }
      for (const s of npcs.spares) {
        const dn = Math.hypot(px - s.spotPos.x, pz - s.spotPos.z);
        if (dn < 2.2) cands.push({ score: dn / 2.2 * 0.5, label: s.kind === 'chair' ? '비치체어에 앉기' : '비치타올에 눕기', enabled: true, run: () => toggleSpot({ x: s.spotPos.x, z: s.spotPos.z, kind: s.kind }) });
      }
    }
    // 점수판
    { const sb = world.court.scoreboard, dsb = Math.hypot(px - sb.x, pz - sb.z);
      if (dsb < 2.8) cands.push({ score: dsb / 2.8 * 0.35, label: night ? '점수판은 낮에만 써요' : (match.on ? '🏐 점수내기 끝내기' : `🏐 점수내기 시작 (${match.target}점 먼저)`), enabled: !night, run: toggleMatch }); }
    // 미니게임
    for (const c of mg.cands(px, pz)) cands.push(c.enabled && !c.always && (player.carry || player.stick || player.rest || player.sparkler) ? { ...c, enabled: false, label: '손을 비우고 앉지 않은 상태에서 시작해요' } : c);
    // 바나나보트
    for (const c of bb.cands(px, pz, night, !!(player.carry || player.stick || player.sparkler || player.escort || mg.active || pz.on || player.rest))) cands.push(c);
    for (const c of food.cands(px, pz, night, !!(player.carry || player.stick || player.sparkler || player.escort || mg.active || pz.on || bb.active))) cands.push(c);
    // 공
    if (!player.carry) {
      let best = null, bd = 2.2;
      for (const b of world.balls) { if (b.carried || b.inGame) continue; const d = Math.hypot(px - b.pos.x, pz - b.pos.z); if (d < bd) { bd = d; best = b; } }
      if (best) cands.push({ score: bd / 2.2 * 0.6, label: '🏐 비치볼 줍기', enabled: true, run: () => { pickBall(best); sound.pickup(); } });
    } else cands.push({ score: 0.95, label: '공 내려놓기 (Q)', enabled: true, run: () => dropBall(1.2) });
    if (!cands.length) return null;
    cands.sort((a, b) => a.score - b.score);
    return cands[0];
  }
  // ── 포토존 촬영: 타이머 후 카메라 시점으로 한 장 찍어 저장 창을 띄움 ──
  const pz = { on: false, t: 0, shown: -1, fire: false, zoom: 1 };
  const pzZoomBox = $('#pz-zoom');
  const setPzZoom = (z) => { pz.zoom = clamp(z, 0.3, 1.5); if (pz.on && pz.t < 3) pz.t = 3; };   // 줌하는 중엔 바로 찍히지 않게 여유를 줘요
  const pzCount = $('#pz-count'), pzFlash = $('#pz-flash');
  const photoCam = new THREE.PerspectiveCamera(40, 1, 0.1, 600);
  function startPhoto(sec) {
    if (pz.on) return;
    pz.on = true; pz.t = sec; pz.shown = -1; pz.zoom = 1; world.photo.countdown = true; pzZoomBox.hidden = false; document.body.classList.add('photoing');
    ui.toast(sec > 4 ? '📸 곧 찍어요!' : '📸 웃어요!', 2600);
  }
  function cancelPhoto() { pz.on = false; pz.fire = false; world.photo.countdown = false; pzCount.hidden = true; pzZoomBox.hidden = true; document.body.classList.remove('photoing'); }
  function updatePhoto(dt) {
    if (!pz.on) return;
    if (player.escort || vb.active || mg.active) { cancelPhoto(); return; }
    pz.t -= dt;
    const n = Math.ceil(pz.t);
    if (n !== pz.shown && n > 0) { pz.shown = n; pzCount.textContent = n; pzCount.hidden = false; pzCount.classList.remove('pop'); void pzCount.offsetWidth; pzCount.classList.add('pop'); sound.pickup(); }
    if (pz.t <= 0) { pz.on = false; pz.fire = true; world.photo.countdown = false; pzCount.hidden = true; pzZoomBox.hidden = true; document.body.classList.remove('photoing'); }
  }
  function setPhotoCam() {
    const v = world.photo.view;
    photoCam.aspect = camera.aspect; photoCam.fov = clamp(v.fov * pz.zoom, 8, 75); photoCam.updateProjectionMatrix();
    photoCam.position.set(v.px, v.py, v.pz); photoCam.lookAt(v.tx, v.ty, v.tz);
  }
  function renderPhoto() {
    pz.fire = false;
    const v = world.photo.view;
    setPhotoCam();
    const was = avatar.root.visible; avatar.root.visible = true;
    renderer.render(scene, photoCam);
    doCapture();
    avatar.root.visible = was;
    pzFlash.classList.remove('go'); void pzFlash.offsetWidth; pzFlash.classList.add('go');
    sound.ding();
  }
  let current = null;
  function runInteraction() { if (current && current.enabled) current.run(); else if (current) toastOnce('dis', current.label); }

  // ref: { x, z, kind } — 내 자리이거나 다른 동물의 빈 자리
  const mySpotRef = { x: spotPos.x, z: spotPos.z, kind: spotKind };
  function toggleSpot(ref = mySpotRef, face = 'cam') {
    if (player.rest?.spot) { player.rest = null; return; }
    player.rest = { kind: ['chair', 'bench', 'pchair', 'mat', 'pbench', 'swing'].includes(ref.kind) ? 'sit' : 'lie', spot: ref, face, yaw: player.yaw };   // yaw: 앉기 전에 보던 방향(돗자리용)
    player.vel.set(0, 0, 0);
    if (ref.kind === 'bench') { player.pos.x = ref.x; player.pos.z = ref.z + (ref.row === 0 ? -0.95 : 0.95); }
    else if (ref.ax !== undefined) { player.pos.x = ref.ax; player.pos.z = ref.az; }
    fx.sparkle(new THREE.Vector3(ref.x, 0.8, ref.z), new THREE.Color(spotColor), 8);
    if (ref.kind !== 'pchair' && ref.kind !== 'mat') ui.toast(ref.kind === 'bench' ? '📸 벤치에 앉았어요 · E 로 사진을 찍어요 (움직이면 일어나요)' : ref.kind === 'pbench' || ref.kind === 'swing' ? '앉았어요 · 움직이면 일어나요' : ref.kind === 'pchair' || ref.kind === 'mat' ? '앉았어요 · 컵라면이 있으면 E 로 먹을 수 있어요 (움직이면 일어나요)' : ref.kind === 'chair' ? '편하게 쉬는 중… 움직이면 일어나요' : '일광욕 중… 움직이면 일어나요', 2600);
  }
  function joinVg() {
    const v = net.vball; if (!v || v.owner === net.myId || vb.active) return;
    vg.on = true; vg.hitCd = 0; player.rest = null; player.emote = null;
    vb.side = v.sd;
    const h = vb.playerHalf();
    player.pos.x = clamp(player.pos.x, h.minX, h.maxX); player.pos.z = clamp(player.pos.z, h.minZ, h.maxZ);
    gb.box.hidden = false; gb.best.textContent = '-'; gb.rally.textContent = v.ra;
    ui.toast('🏐 친구와 같이 해요! 노란 원으로 달려가 Space 로 받아쳐요', 3200); sound.ding();
  }
  function leaveVg(msg) { if (!vg.on) return; vg.on = false; gb.box.hidden = true; if (msg) ui.toast(msg, 2200); }
  // 배구 멀티플레이: 내가 게임을 열었으면 상태를 방송, 친구가 열었으면 구경/같이 하기
  let vpT = 0, vpOn = false, vhReg = false;
  function netVolley(dt, time) {
    if (!vhReg) {
      vhReg = true;
      net.onHit((from) => {   // 같이 하는 친구가 받아침
        if (!vb.active || vb.state !== 'rally' || vb.lastHitter !== 'opp') return;
        const raw = net.raw(from); if (!raw) return;
        if (vb.hit({ x: raw.x, z: raw.z, yaw: raw.r }, 2.5)) fx.sparkle(vb.ball.pos, new THREE.Color(0xfff0a0), 6);
      });
    }
    if (vb.active && net.online) {
      vpT -= dt;
      if (vpT <= 0) { vpT = 0.1; vpOn = true; net.send({ t: 'v', v: vb.snapshot(match.on ? [match.me, match.opp, 1] : [0, 0, 0]) }); }
    } else if (vpOn) { vpOn = false; net.send({ t: 'v', v: null }); }
    const v = net.vball;
    if (!vb.active && v && v.owner !== net.myId) vb.applyRemote(v, dt, time, player.pos); else vb.clearRemote();
    if (vg.on) {
      vg.hitCd = Math.max(0, vg.hitCd - dt);
      if (!v || v.owner === net.myId || vb.active) leaveVg('게임이 끝났어요');
      else if (sky.state.isNight) leaveVg('🌙 밤이 되어 배구장이 닫았어요');
      else {
        gb.rally.textContent = v.ra;
        const sc = v.sc && v.sc[2] ? `${v.sc[0]} : ${v.sc[1]} · ` : '';
        gb.hint.textContent = sc + (v.st === 'serve' ? '친구가 서브해요' : v.st === 'over' ? '잠깐 쉬어요' : (v.lh ? (vb.remote.reach ? '지금! Space 로 받아쳐요!' : '노란 원으로 달려가세요!') : '상대가 받아치는 중…'));
      }
    }
  }
  function startGame() {
    const b = player.carry; if (!b) return;
    player.rest = null; player.emote = null;
    // 코트 안으로 이동
    vb.chooseSide(player.pos);
    const h = vb.playerHalf();
    player.pos.x = clamp(player.pos.x, h.minX, h.maxX); player.pos.z = clamp(player.pos.z, h.minZ, h.maxZ);
    player.yaw = vb.side * Math.PI / 2;     // 네트 방향
    vb.start(b, player.pos);
  }
  function launchFirework() {
    if (world.launcher.cool > 0) return;
    world.launcher.cool = 0.7;
    // 하늘이 보이도록 시점을 위로 (직접 조작하거나 C 로 끌 수 있음)
    cam.skyTimer = 9; cam.skyPitch = Math.max(cam.skyPitch, 0.5);
    if (!cam.skyManual && cam.skyK < 0.5) cam.autoYaw = 1.4;
    let shape = world.launcher.shape;
    if (shape === 'random') shape = SHAPES[Math.floor(Math.random() * (SHAPES.length - 1))].id;
    world.launchRocket(sound, shape);
    const twin = shape === 'sphere' && Math.random() < 0.35;
    if (twin) setTimeout(() => world.launchRocket(sound, 'sphere'), 250);
    net.send({ t: 'fw', shape, twin });
  }
  function toggleSky() {
    cam.skyManual = !cam.skyManual;
    if (!cam.skyManual) cam.skyTimer = 0;
    else cam.autoYaw = 0;
    ui.toast(cam.skyManual ? '🌌 하늘 보기 (드래그로 위아래 · C 로 끄기)' : '시점을 되돌렸어요', 1800);
  }
  function chooseShape(id, quiet) {
    world.launcher.select(id);
    fwSync();
    const sh = SHAPES.find((x) => x.id === id);
    if (!quiet) { ui.toast(`🎆 ${sh.label} 불꽃으로 바꿨어요`, 1600); sound.ding?.(); }
  }
  // 발사대 옆 아이콘 막대(화면)
  const fwbar = $('#fwbar');
  for (const sh of SHAPES) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = sh.id; b.title = sh.label; b.setAttribute('aria-label', sh.label + ' 불꽃');
    const img = document.createElement('img'); img.src = iconCanvas(sh.id, 96, null).toDataURL(); img.alt = '';
    const sp = document.createElement('span'); sp.textContent = sh.label;
    b.append(img, sp);
    b.addEventListener('click', () => chooseShape(sh.id));
    fwbar.append(b);
  }
  function fwSync() {
    for (const b of fwbar.querySelectorAll('button[data-id]')) b.classList.toggle('on', b.dataset.id === world.launcher.shape);
  }
  fwSync();
  function toggleFire() {
    world.fire.lit = !world.fire.lit;
    net.send({ t: 'f', lit: world.fire.lit });
    if (world.fire.lit) { sound.igniteFire(); ui.toast('🔥 캠프파이어가 타오릅니다! 가까이 가면 따뜻해요', 2800); }
    else ui.toast('불을 껐어요', 1800);
  }
  async function rentTube() {
    adOpen = true; keys.clear(); stick.x = stick.y = 0;
    const ok = await showRewardedAd({ seconds: 5 });
    adOpen = false;
    if (!ok) { ui.toast('광고를 끝까지 보면 튜브를 빌릴 수 있어요'); return; }
    const now = Date.now();
    tubeUntil = Math.min(Math.max(now, tubeUntil) + TUBE_MS, now + TUBE_MAX_MS);
    try { localStorage.setItem(TUBE_KEY, String(tubeUntil)); } catch { /* 무시 */ }
    sound.ding(); ui.toast('🛟 노란 튜브를 받았어요! 이제 더 멀리 헤엄칠 수 있어요', 3500);
  }

  // ── 대여소: 튜브 · 선글라스 · 모자 · 꽃목걸이 (광고 1회 = 5분) ──
  const ITEMS = [
    { id: 'tube', icon: '🛟', name: '노란 튜브', desc: '더 멀리 헤엄칠 수 있어요' },
    { id: 'sunglasses', icon: '🕶️', name: '선글라스', desc: '멋쟁이 수달 변신' },
    { id: 'hat', icon: '👒', name: '밀짚모자', desc: '햇살 차단!' },
    { id: 'lei', icon: '🌺', name: '꽃목걸이', desc: '하와이 기분' },
    { id: 'surf', icon: '🏄', name: '서핑보드', desc: '바다 위를 빠르게 서핑해요' }
  ];
  // 밤 야광 상점 (대여소 옆, 밤에만): 야광팔찌 · 야광봉 · 야광 글라스
  const GLOW_ITEMS = [
    { id: 'glowband', icon: '💚', name: '야광팔찌', desc: '두 손목이 반짝반짝' },
    { id: 'glowstick', icon: '🪄', name: '야광봉', desc: '손에 들고 흔들흔들' },
    { id: 'glowglass', icon: '🥽', name: '야광 글라스', desc: '네온빛 안경' }
  ];
  const ALL_ITEMS = [...ITEMS, ...GLOW_ITEMS];
  const ITEMS_KEY = 'beach-items-until';
  const itemUntil = {};
  try { Object.assign(itemUntil, JSON.parse(localStorage.getItem(ITEMS_KEY) || '{}')); } catch { /* 무시 */ }
  const untilOf = (id) => (id === 'tube' ? tubeUntil : (itemUntil[id] || 0));
  const itemOn = (id) => Date.now() < untilOf(id);
  const fmtLeft = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  const rentalEl = $('#rental');
  function closeRental() { rentalEl.hidden = true; adOpen = false; }
  function openRental(items = ITEMS) {
    keys.clear(); stick.x = stick.y = 0; adOpen = true;
    const list = $('#rent-list'); list.textContent = '';
    for (const it of items) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rent-item';
      const left = untilOf(it.id) - Date.now();
      b.classList.toggle('on', left > 0);
      b.innerHTML = `<span class="ic">${it.icon}</span><span><b>${it.name}</b><small>${it.desc}</small></span><span class="st">${left > 0 ? fmtLeft(left) + ' · 연장' : '대여소에서 빌리기'}</span>`;
      b.addEventListener('click', () => { rentalEl.hidden = true; rentItem(it); });
      list.append(b);
    }
    $('#rental h3').textContent = items === ITEMS ? '🏖️ 해수욕장 대여소' : '🌙 야광 상점';
    rentalEl.hidden = false;
    list.querySelector('button').focus();
  }
  rentalEl.querySelector('.rent-close').addEventListener('click', closeRental);
  rentalEl.addEventListener('click', (e) => { if (e.target === rentalEl) closeRental(); });
  async function rentItem(it) {
    adOpen = true;
    const ok = await showRewardedAd({ seconds: 5, label: `${it.icon} ${it.name} 5분 받기` });
    adOpen = false;
    if (!ok) { ui.toast('광고를 끝까지 보면 빌릴 수 있어요'); return; }
    const now = Date.now();
    const next = Math.min(Math.max(now, untilOf(it.id)) + TUBE_MS, now + TUBE_MAX_MS);
    if (it.id === 'tube') { tubeUntil = next; try { localStorage.setItem(TUBE_KEY, String(next)); } catch { /* 무시 */ } }
    else { itemUntil[it.id] = next; try { localStorage.setItem(ITEMS_KEY, JSON.stringify(itemUntil)); } catch { /* 무시 */ } }
    sound.ding();
    ui.toast(it.id === 'tube' ? '🛟 노란 튜브를 받았어요! 이제 더 멀리 헤엄칠 수 있어요' : it.id === 'surf' ? '🏄 서핑보드를 빌렸어요! 바다에 들어가 타 보세요 (5분)' : `${it.icon} ${it.name}를 빌렸어요! 5분 동안 착용해요`, 3500);
    syncItems(true);
  }
  const itemChips = {};
  let itemWas = {};
  function syncItems(force) {
    for (const it of ALL_ITEMS) {
      if (it.id === 'tube') continue;
      const left = untilOf(it.id) - Date.now();
      let el = itemChips[it.id];
      if (it.id === 'glowglass') { avatar.setAccessory(it.id, left > 0); itemWas[it.id] = left > 0; continue; }   // 안경은 화면(칩)에 따로 표시하지 않아요
      if (!el) { el = itemChips[it.id] = document.createElement('div'); el.className = 'chip item'; el.hidden = true; $('#chips').append(el); }
      if (left > 0) { el.hidden = false; el.className = 'chip item ico'; el.textContent = it.icon; el.title = `${it.name} ${fmtLeft(left)}`; }
      else { el.hidden = true; if (itemWas[it.id]) ui.toast(`${it.icon} ${it.name} 대여 시간이 끝났어요`); }
      itemWas[it.id] = left > 0;
      avatar.setAccessory(it.id, left > 0);
    }
  }

  // ── 조개: 열면 행운의 한마디 (한 번 열면 1시간 뒤에 다음 조개) ──
  const FORTUNES = [
    '오늘은 파도가 당신 편이에요 🌊', '뜻밖의 곳에서 반가운 소식이 와요', '작은 용기가 큰 파도를 만들어요',
    '가장 좋은 날은 바로 지금이에요 ☀️', '천천히 가도 바다는 기다려 줘요', '오늘 먹는 간식은 평소보다 두 배 맛있어요 🍦',
    '당신의 웃음이 누군가의 하루를 밝혀요', '좋은 사람과 곧 함께 웃게 될 거예요', '걱정은 모래성처럼, 파도에 맡겨요',
    '반짝이는 행운이 발끝에 와 있어요 ✨', '오늘의 한 걸음이 내일의 모험이 돼요', '바다처럼 넓은 마음이 복을 불러와요',
    '잊고 있던 소원이 슬며시 이루어져요', '쉬어 가는 것도 앞으로 가는 거예요', '오늘은 무엇을 해도 운이 따라요 🍀',
    '당신은 생각보다 훨씬 잘하고 있어요', '조개처럼 단단하게, 진주처럼 빛나게 🦪', '곧 근사한 만남이 찾아와요',
    '행운은 웃는 얼굴을 좋아해요 😊', '오늘 밤엔 별이 당신 소원을 들어줄 거예요 🌟', '밀물처럼 좋은 일이 차오르고 있어요',
    '가볍게 시작하면 의외로 멀리 가요', '오늘의 점심은 기대 이상일 거예요', '작은 친절이 큰 행운으로 돌아와요',
    '당신 곁에는 늘 응원하는 수달이 있어요 🦦', '지금 떠오른 그 생각, 해 봐도 좋아요', '맑은 하늘처럼 마음이 개일 거예요',
    '숨 한 번 크게 쉬면 모든 게 괜찮아져요', '이번 주에 기분 좋은 선물을 받게 돼요 🎁', '꾸준함이 가장 큰 파도를 만들어요',
    '오늘 만난 노을은 내일의 행운이에요 🌅'
  ];
  const SHELL_KEY = 'beach-shell-next';
  let shellNext = 0;
  try { shellNext = Number(localStorage.getItem(SHELL_KEY) || 0) || 0; } catch { /* 무시 */ }
  const fortuneEl = $('#fortune');
  function closeFortune() { fortuneEl.hidden = true; adOpen = false; }
  fortuneEl.querySelector('.fortune-close').addEventListener('click', closeFortune);
  // 조개: 수달처럼 배 위에 올려놓고 돌로 톡톡 깨서 속살을 먹어요 (가끔 진주가 나와요)
  const SH_Z = 0.02;   // 조개·돌을 배 쪽으로 (얼굴에서 멀리)
  function openShell(s) {
    s.gone = true; s.mesh.visible = false;
    player.rest = null; player.emote = null; keys.clear(); stick.x = stick.y = 0;
    const held = s.mesh.clone(true); held.visible = true; held.scale.setScalar(0.9); held.position.set(0, 0.42, 0.47); held.scale.setScalar(1.0); held.rotation.set(1.5, 0, 0);   // 누운 몸(rig)에 붙여서 배 위에 평평하게
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: 0x8a8d94, roughness: 0.9 }));
    avatar.rig.add(held, stone);
    player.shellAct = { t: 0, n: 0, held, stone, cracked: false };
    sound.pickup?.();
  }
  let sayTimer = 0;
  function sayOtter(t, d = 3) { avatar.say(t, d); net.flags.sy = t; sayTimer = d + 0.3; }
  function shellActStep(dt, time) {
    if (sayTimer > 0) { sayTimer -= dt; if (sayTimer <= 0) net.flags.sy = ''; }
    const a = player.shellAct; if (!a) return;
    a.t += dt;
    player.vel.set(0, 0, 0);
    const ph = a.t * 2.6, hitNow = Math.floor(ph);
    const k = ph % 1;   // 돌을 들어 올렸다가 내려찍기
    a.stone.position.set(0.0, 0.42, 0.65 + (a.cracked ? 0.12 : Math.pow(Math.sin(Math.min(1, k) * Math.PI), 1.2) * 0.2));
    if (!a.cracked && hitNow > a.n && a.n < 5) { a.n++; sound.hit?.(0.45); a.held.position.z = 0.47 - 0.012 * (a.n % 2); fx.sparkle(avatar.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), new THREE.Color(0xffffff), 2); }
    if (!a.cracked && a.n >= 5) { a.cracked = true; sound.shell?.(); fx.sparkle(avatar.root.position.clone().add(new THREE.Vector3(0, 0.7, 0)), new THREE.Color(0xfff2b0), 14); a.held.children[1].rotation.x = -0.9; a.held.children[2].visible = Math.random() < 0.12; }
    if (a.t > 3.6) {
      avatar.rig.remove(a.held, a.stone); player.shellAct = null;
      if (Math.random() < 0.12) { sayOtter('어? 진주가 나왔어요!'); fx.confetti(new THREE.Vector3(player.pos.x, 1.6, player.pos.z), 24); sound.cheer?.(0.4); }
      else sayOtter(pick(['냠냠! 조개가 쫄깃해요', '냠냠! 바다 맛이 나요', '냠냠! 오늘의 간식 성공']));
    }
  }
  let shellGlint = 0;
  function updateShells(dt) {
    shellGlint -= dt;
    for (const s of world.shells) {
      if (s.gone) continue;
      const u = s.mesh.userData;
      if (u.opened) {
        s.t += dt; u.open = Math.min(1, u.open + dt * 2.2);
        u.lid.rotation.x = -u.open * 1.2; u.pearl.visible = true;
        u.slip.visible = true; u.slip.position.y = 0.1 + Math.min(0.3, s.t * 0.5); u.slip.rotation.z = Math.sin(s.t * 3) * 0.2;
        if (s.t > 20) { const k = Math.max(0, 1 - (s.t - 20) / 1.5); s.mesh.scale.setScalar(k); if (k <= 0) { s.gone = true; s.mesh.visible = false; } }
      } else if (shellGlint <= 0 && Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 16) {
        fx.sparkle(new THREE.Vector3(s.x, heightAt(s.x, s.z) + 0.25, s.z), new THREE.Color(0xffffff), 1);
      }
    }
    if (shellGlint <= 0) shellGlint = 1.4;
  }

  // ── 스파클러 (밤): 흔들면 불꽃 잔상, 점점 타서 사라짐 ──
  const SPARK_LIFE = 32;
  const sparkLight = new THREE.PointLight(0xffa24a, 0, 9, 1.8); scene.add(sparkLight);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xd6d6e0 });
  const sparkWire = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 6), sparkMat);
  const sparkHead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }));
  sparkWire.visible = sparkHead.visible = false; scene.add(sparkWire, sparkHead);
  const sparkPlane = new THREE.Plane(), sparkHit = new THREE.Vector3();
  function lightSparkler() {
    if (player.sparkler || player.stick || player.carry) return;
    player.rest = null; player.emote = null;
    const h = new THREE.Vector3(player.pos.x, heightAt(player.pos.x, player.pos.z) + 1.0, player.pos.z);
    player.sparkler = { t: 0, tip: h.clone().add(new THREE.Vector3(0, 0.35, 0)), prev: null, snd: 0 };
    sound.igniteFire(); ui.toast(isTouch ? '✨ 스파클러! 화면을 끌어서 흔들어 보세요' : '✨ 스파클러! 마우스를 흔들어 보세요', 3600);
  }
  function endSparkler() {
    player.sparkler = null; sparkWire.visible = sparkHead.visible = false; sparkLight.intensity = 0;
  }
  function updateSparkler(dt, time) {
    const sp = player.sparkler;
    if (!sp) return;
    sp.t += dt;
    const b = sp.t / SPARK_LIFE;
    if (b >= 1) { endSparkler(); ui.toast('✨ 스파클러가 다 탔어요'); return; }
    if (!isNightNow()) { endSparkler(); return; }
    const f = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const hand = new THREE.Vector3(player.pos.x + f.x * 0.35, heightAt(player.pos.x, player.pos.z) + 0.95 + player.jumpY, player.pos.z + f.z * 0.35);
    // 마우스 위치 → 손 앞의 가상 평면 위 점
    let target = hand.clone().add(new THREE.Vector3(0, 0.35, 0)).addScaledVector(f, 0.15);
    if (mouse.has) {
      const rect = canvas.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((mouse.x - rect.left) / rect.width) * 2 - 1, -((mouse.y - rect.top) / rect.height) * 2 + 1), camera);
      sparkPlane.setFromNormalAndCoplanarPoint(tmp.copy(camera.position).sub(hand).normalize(), hand);
      if (raycaster.ray.intersectPlane(sparkPlane, sparkHit)) {
        const off = sparkHit.sub(hand); const L = off.length(); if (L > 1.05) off.multiplyScalar(1.05 / L);
        target = hand.clone().add(off);
      }
    } else target.y += Math.sin(time * 7) * 0.05;
    target.y = Math.max(target.y, heightAt(target.x, target.z) + 0.15);
    const prev = sp.tip.clone();
    sp.tip.lerp(target, 1 - Math.exp(-18 * dt));
    // 궤적: 이동 경로를 따라 불빛 잔상
    const dist = prev.distanceTo(sp.tip), n = Math.min(24, Math.ceil(dist / 0.04));
    const warm = new THREE.Color(1, 0.72 - b * 0.2, 0.3), white = new THREE.Color(1, 0.95, 0.8);
    for (let i = 1; i <= n; i++) fx.trail(tmp.copy(prev).lerp(sp.tip, i / n), Math.random() < 0.4 ? white : warm, 0.2, 0.75 - b * 0.2);
    fx.sparkBurst(sp.tip, 4);
    // 모양: 타서 짧아지는 철사
    const d = sp.tip.clone().sub(hand); if (d.lengthSq() < 1e-4) d.set(0, 1, 0); d.normalize();
    // 철사는 수달 오른손에 꽂혀 있고 끝에서 불꽃이 타요
    const paw = avatar.rightPaw.getWorldPosition(new THREE.Vector3());
    d.copy(sp.tip).sub(paw); const len = Math.max(0.08, d.length()); d.normalize(); const base = paw.clone();
    sparkWire.visible = sparkHead.visible = true;
    sparkWire.scale.set(1, len, 1); sparkWire.position.copy(paw).addScaledVector(d, len / 2);
    sparkWire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    sparkHead.position.copy(sp.tip);
    sparkLight.position.copy(sp.tip); sparkLight.intensity = 5 * (1 - b * 0.5) * (0.7 + Math.random() * 0.6);
    sp.snd -= dt; if (sp.snd <= 0) { sp.snd = 0.05 + Math.random() * 0.08; sound.sparkle(0.8); }
    void base;
  }
  const isNightNow = () => sky.state.isNight;

  // ── 화면 캡처 ──
  let captureReq = false;
  const shotEl = $('#shot');
  function closeShot() { shotEl.hidden = true; adOpen = false; }
  shotEl.querySelector('.shot-close').addEventListener('click', closeShot);
  shotEl.addEventListener('click', (e) => { if (e.target === shotEl) closeShot(); });
  $('#btn-shot').addEventListener('click', () => { if (entered && !adOpen) captureReq = true; });
  // 캡처 → 스타일(기본/필름/즉석) · 닉네임/날짜 표시 선택
  let shotSrc = null, shotDate = new Date(), shotBusy = 0;
  const SHOT_PREF = 'beach-shot-pref';
  const shotPref = { style: 'plain', nick: true, date: true, nickText: '' };
  try { Object.assign(shotPref, JSON.parse(localStorage.getItem(SHOT_PREF) || '{}')); } catch { /* 무시 */ }
  const styleRadios = [...shotEl.querySelectorAll('input[name="shot-style"]')];
  const nickChk = $('#shot-nick'), dateChk = $('#shot-date'), nickInp = $('#shot-nick-text');
  const HAND = '"Nanum Pen Script","Segoe Print","Bradley Hand",sans-serif';
  const loadHand = () => document.fonts.load('40px "Nanum Pen Script"', '가나다abc0123').catch(() => {});
  loadHand();
  styleRadios.forEach((r) => { r.checked = r.value === shotPref.style; });
  nickChk.checked = !!shotPref.nick; dateChk.checked = !!shotPref.date;
  const p2 = (n) => String(n).padStart(2, '0');
  const FONT = '"Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  let noiseTile = null;
  function getNoise() {
    if (noiseTile) return noiseTile;
    const c = document.createElement('canvas'); c.width = c.height = 200;
    const g = c.getContext('2d'), d = g.createImageData(200, 200);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 40; }
    g.putImageData(d, 0, 0); return (noiseTile = c);
  }
  function composeShot(src, o, dt) {
    const w = src.width, h = src.height;
    const nick = o.nick ? (o.nickText ? o.nickText : myName) : '';
    const dateStr = `${dt.getFullYear()}.${p2(dt.getMonth() + 1)}.${p2(dt.getDate())} ${p2(dt.getHours())}:${p2(dt.getMinutes())}`;
    const date = o.date ? dateStr : '';
    let c, g;
    if (o.style === 'film') {
      const band = Math.round(h * 0.11), side = Math.round(w * 0.02);
      c = document.createElement('canvas'); c.width = w + side * 2; c.height = h + band * 2; g = c.getContext('2d');
      g.fillStyle = '#16120f'; g.fillRect(0, 0, c.width, c.height);
      // 스프로킷 구멍
      g.fillStyle = '#efe6cf';
      const hw = band * 0.42, hh = band * 0.3, gap = hw * 1.9;
      for (let x = gap * 0.5; x < c.width; x += gap) for (const y of [band * 0.35 - hh / 2 + hh * 0.3, c.height - band * 0.35 - hh / 2 - hh * 0.3]) { g.beginPath(); g.roundRect(x, y, hw, hh, hh * 0.28); g.fill(); }
      // 사진: 따뜻한 색감 + 비네팅 + 필름 입자
      g.save(); g.beginPath(); g.rect(side, band, w, h); g.clip(); g.translate(side, band);
      g.drawImage(src, 0, 0);
      g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,165,70,0.28)'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(255,214,140,0.07)'; g.fillRect(0, 0, w, h);
      const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(getNoise(), 'repeat'); g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      if (date) {
        const fs = Math.round(h * 0.045); g.font = `bold ${fs}px "Courier New",monospace`; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
        g.shadowColor = 'rgba(255,120,0,0.9)'; g.shadowBlur = fs * 0.5; g.fillStyle = '#ff9a2e';
        g.fillText(`'${String(dt.getFullYear()).slice(2)} ${p2(dt.getMonth() + 1)} ${p2(dt.getDate())}  ${p2(dt.getHours())}:${p2(dt.getMinutes())}`, w - fs * 0.9, h - fs * 0.8);
      }
      g.restore();
      // 필름 가장자리 글자
      const fs2 = Math.round(band * 0.26); g.font = `bold ${fs2}px "Courier New",monospace`; g.textBaseline = 'middle'; g.fillStyle = '#f0a03a'; g.textAlign = 'left';
      g.fillText('▶ 12   OTTER BEACH 400', side + fs2, c.height - band * 0.5 + fs2 * 0.1);
      if (nick) { g.textAlign = 'right'; g.font = `${Math.round(band * 0.4)}px ${HAND}`; g.fillText(nick, c.width - side - fs2, band * 0.8); }
      return c;
    }
    if (o.style === 'instant') {
      const s = Math.min(w, h), pad = Math.round(s * 0.07), bottom = Math.round(s * 0.26), m = Math.round(s * 0.05);
      const cw = s + pad * 2, ch = s + pad + bottom;
      c = document.createElement('canvas'); c.width = cw + m * 2; c.height = ch + m * 2; g = c.getContext('2d');
      g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = m * 0.8; g.shadowOffsetY = m * 0.25;
      g.fillStyle = '#fbf9f3'; g.fillRect(m, m, cw, ch); g.restore();
      const paper = g.createLinearGradient(0, m, 0, m + ch); paper.addColorStop(0, 'rgba(255,255,255,0.6)'); paper.addColorStop(1, 'rgba(230,224,208,0.35)');
      g.fillStyle = paper; g.fillRect(m, m, cw, ch);
      // 정사각형 중앙 크롭 + 살짝 바랜 색
      const sx = (w - s) / 2, sy = (h - s) / 2, px = m + pad, py = m + pad;
      g.save(); g.beginPath(); g.rect(px, py, s, s); g.clip();
      g.drawImage(src, sx, sy, s, s, px, py, s, s);
      g.fillStyle = 'rgba(255,236,205,0.14)'; g.fillRect(px, py, s, s);
      g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,190,120,0.22)'; g.fillRect(px, py, s, s);
      g.globalCompositeOperation = 'source-over';
      const vg = g.createRadialGradient(px + s / 2, py + s / 2, s * 0.4, px + s / 2, py + s / 2, s * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)'); g.fillStyle = vg; g.fillRect(px, py, s, s);
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = Math.max(1, s * 0.004); g.strokeRect(px, py, s, s);
      // 손글씨
      const hand = HAND;
      g.fillStyle = '#3a3a46'; g.textBaseline = 'middle';
      const cy = m + pad + s + bottom * 0.46;
      if (nick && date) {
        g.font = `${Math.round(bottom * 0.3)}px ${hand}`; g.textAlign = 'center'; g.fillText(nick, m + cw / 2, cy - bottom * 0.1);
        g.font = `${Math.round(bottom * 0.2)}px ${hand}`; g.fillStyle = '#6a6a78'; g.fillText(date, m + cw / 2, cy + bottom * 0.2);
      } else if (nick || date) {
        g.font = `${Math.round(bottom * 0.3)}px ${hand}`; g.textAlign = 'center'; g.fillText(nick || date, m + cw / 2, cy);
      }
      return c;
    }
    // 기본
    c = document.createElement('canvas'); c.width = w; c.height = h; g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const lines = [nick && `🦦 ${nick}`, date].filter(Boolean);
    if (lines.length) {
      const fs = Math.max(14, Math.round(h * 0.03)), pad = fs * 0.6;
      g.font = `bold ${fs}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
      const tw = Math.max(...lines.map((t) => g.measureText(t).width)), bh = lines.length * fs * 1.3 + pad;
      g.fillStyle = 'rgba(8,24,48,0.55)'; g.beginPath(); g.roundRect(w - tw - pad * 3, h - bh - pad * 1.2, tw + pad * 2, bh, pad); g.fill();
      g.fillStyle = '#fff'; lines.forEach((t, i) => g.fillText(t, w - tw - pad * 2, h - bh - pad * 1.2 + pad * 0.5 + fs * 0.65 + i * fs * 1.3));
    }
    return c;
  }
  let shotBlob = null;
  // 저장: 이미지 파일(PNG)로 바로 내려받기 (폰에서도 동작하도록 새 링크를 만들어 눌러요)
  $('#shot-save').addEventListener('click', (e) => {
    e.preventDefault();
    if (!shotBlob) return;
    const a = $('#shot-save'), fa = document.createElement('a');
    fa.href = URL.createObjectURL(shotBlob); fa.download = a.download || 'otter-beach.png';
    if ('download' in fa) { document.body.append(fa); fa.click(); setTimeout(() => { fa.remove(); URL.revokeObjectURL(fa.href); }, 5000); ui.toast('이미지로 저장했어요'); }
    else { window.open(fa.href, '_blank'); ui.toast('이미지를 길게 눌러 저장하세요'); }
  });
  function renderShot() {
    if (!shotSrc) return;
    shotPref.style = (styleRadios.find((r) => r.checked) || { value: 'plain' }).value;
    shotPref.nick = nickChk.checked; shotPref.date = dateChk.checked;
    if (document.activeElement !== nickInp) nickInp.value = shotPref.nickText || myName;
    try { localStorage.setItem(SHOT_PREF, JSON.stringify(shotPref)); } catch { /* 무시 */ }
    const my = ++shotBusy;
    const out = composeShot(shotSrc, shotPref, shotDate);
    out.toBlob((blob) => {
      if (!blob || my !== shotBusy) return;
      const url = URL.createObjectURL(blob), a = $('#shot-save');
      if (a._url) URL.revokeObjectURL(a._url);
      a._url = url; a.href = url; shotBlob = blob;
      const d = shotDate;
      a.download = `otter-beach-${shotPref.style}-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.png`;
      $('#shot-img').src = url;
      shotEl.hidden = false;
    }, 'image/png');
  }
  [...styleRadios, nickChk, dateChk].forEach((el) => el.addEventListener('change', renderShot));
  // 닉네임 직접 쓰기: 클릭하면 비우고 새로 입력, 비워 두면 원래 닉네임으로 되돌림
  let nickPrev = '';
  const focusNick = () => { nickChk.checked = true; nickInp.focus(); };
  nickInp.addEventListener('focus', () => { nickPrev = nickInp.value; nickInp.value = ''; nickChk.checked = true; });
  nickInp.addEventListener('input', () => { shotPref.nickText = nickInp.value.trim(); renderShot(); });
  nickInp.addEventListener('blur', () => { if (!nickInp.value.trim()) { nickInp.value = nickPrev; shotPref.nickText = nickPrev === myName ? '' : nickPrev; } renderShot(); });
  nickInp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') nickInp.blur(); });
  nickInp.addEventListener('keyup', (e) => e.stopPropagation());
  // 미리보기에서 닉네임이 있는 쪽을 클릭해도 바로 입력
  $('#shot-img').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const st = shotPref.style;
    if ((st === 'film' && y < 0.1 && x > 0.45) || (st === 'plain' && y > 0.84 && x > 0.55) || (st === 'instant' && y > 0.78)) focusNick();
  });
  function doCapture() {
    captureReq = false;
    const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
    c.getContext('2d').drawImage(canvas, 0, 0);
    shotSrc = c; shotDate = new Date();
    loadHand().then(() => { if (!shotEl.hidden) renderShot(); });
    adOpen = true; keys.clear(); stick.x = stick.y = 0;
    renderShot(); sound.ding?.();
  }

  // 화면 아래 상호작용 버튼은 마우스/터치 클릭으로도 동작
  ui.promptEl.addEventListener('click', () => { if (entered && !adOpen) runInteraction(); });
  ui.promptEl.addEventListener('pointerdown', (e) => e.stopPropagation());

  // ── 시작 버튼 ──
  const startEl = $('#start');
  // 시작 화면: 로딩하는 동안 재미있는 문구가 돌고, 끝나면 서버만 골라서 바로 바다로
  const LOAD_MSGS = ['바닷물 채우는 중…', '모래사장 고르게 펴는 중…', '파라솔 활짝 여는 중…', '비치볼에 바람 넣는 중…', '수달 털 보송보송 말리는 중…', '파도 소리 맞추는 중…', '갈매기들 줄 세우는 중…', '컵라면 물 올리는 중…'];
  const ld = { box: $('#loading'), msg: $('#loading .ld-msg'), bar: $('#loading .ld-bar b'), i: 0, p: 0 };
  ld.timer = setInterval(() => { ld.i = (ld.i + 1) % LOAD_MSGS.length; ld.msg.textContent = LOAD_MSGS[ld.i]; }, 900);
  ld.prog = setInterval(() => { ld.p += (0.92 - ld.p) * 0.06; ld.bar.style.width = (ld.p * 100).toFixed(1) + '%'; }, 120);
  window.__loadDone = () => { clearInterval(ld.timer); clearInterval(ld.prog); ld.bar.style.width = '100%'; ld.msg.textContent = '준비 끝! 서버를 골라 주세요'; ld.box.classList.add('done'); };
  enterBtn.addEventListener('click', () => {
    audio.initAudio(); audio.resumeAudio();
    enterNow();
  });
  function enterNow() {
    startEl.hidden = true; helpOpen = false;
    $('#hud').hidden = false;
    if (!entered) {
      entered = true; cam.dist = 7;
      cam.yaw = player.yaw + Math.PI;
      ui.toast(isTouch ? '조이스틱으로 걸어 보세요 🌊' : 'WASD 로 걸어 보세요 🌊  바다 쪽으로 갈수록 파도 소리가 커져요', 4200);
    }
  }
  // ── 설정 (? 안): 값은 이 기기에 저장돼요 ──
  const store = {
    get(k, d) { try { const v = localStorage.getItem('beach-' + k); return v === null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('beach-' + k, String(v)); } catch { /* 무시 */ } }
  };
  const soundBtn = $('#btn-sound'); let muted = store.get('muted', '0') === '1';
  const setSoundChk = $('#set-sound');
  const syncSound = () => { audio.setMuted(muted); soundBtn.textContent = muted ? '🔇' : '🔊'; setSoundChk.checked = !muted; store.set('muted', muted ? 1 : 0); };
  syncSound();
  soundBtn.addEventListener('click', () => { muted = !muted; syncSound(); });
  setSoundChk.addEventListener('change', () => { muted = !setSoundChk.checked; syncSound(); });
  const slider = (id, key, apply, def = 100) => {
    const el = $(id), out = el.parentElement.querySelector('output');
    el.value = store.get(key, def);
    const run = () => { apply(Number(el.value) / 100); out.textContent = el.value + '%'; store.set(key, el.value); };
    run(); el.addEventListener('input', run);
  };
  slider('#master-vol-input', 'master-vol', audio.setMasterVolume);
  slider('#wave-vol-input', 'wave-vol', audio.setWaveVolume);
  slider('#guitar-vol-input', 'guitar-vol', audio.setGuitarMaster);
  const toggle = (id, key, def, apply) => { const el = $(id); el.checked = store.get(key, def ? '1' : '0') === '1'; apply(el.checked); el.addEventListener('change', () => { apply(el.checked); store.set(key, el.checked ? 1 : 0); }); };
  toggle('#set-names', 'names', true, (v) => { view.names = v; });
  { // 입장 서버 숫자
    const showCounts = () => fetch('/api/rooms', { cache: 'no-store' }).then((r) => r.json()).then((c) => { $('#rp-auto').textContent = realRoom() === 'day' ? '지금은 낮' : '지금은 밤'; $('#rp-day').textContent = `${c.day}명`; $('#rp-night').textContent = `${c.night}명`; }).catch(() => {});
    showCounts(); setInterval(() => { if (!$('#start').hidden) showCounts(); }, 5000);
  }
  { // 입장 서버 선택: 자동 / 낮 서버 / 밤 서버
    const cur = store.get('time', 'auto'); timeMode.v = cur;
    for (const r of document.querySelectorAll('input[name="set-time"]')) {
      r.checked = r.value === cur;
      r.addEventListener('change', () => { if (r.checked) { timeMode.v = r.value; store.set('time', r.value); } });
    }
  }
  toggle('#set-others', 'others', true, (v) => { view.others = v; });
  toggle('#set-low', 'low', false, (v) => { lowMode = v; pixelRatio = v ? 1 : Math.min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(pixelRatio); resize(); });
  $('#btn-help').addEventListener('click', () => { enterBtn.textContent = '계속 놀기'; startEl.classList.remove('first'); startEl.hidden = false; helpOpen = true; });

  // ── 플레이어 물리 ──
  const tmp = new THREE.Vector3();
  const HALF = { x: 86, zMin: -(SWIM_TUBE + 2), zMax: 52 };

  function resolveCollisions(p, r = 0.38) {
    for (const c of world.circles) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m && d > 1e-5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    }
    for (const b of world.boxes) {
      if (p.x > b.minx - r && p.x < b.maxx + r && p.z > b.minz - r && p.z < b.maxz + r) {
        const l = p.x - (b.minx - r), rr = (b.maxx + r) - p.x, t = p.z - (b.minz - r), bt = (b.maxz + r) - p.z;
        const m = Math.min(l, rr, t, bt);
        if (m === l) p.x = b.minx - r; else if (m === rr) p.x = b.maxx + r; else if (m === t) p.z = b.minz - r; else p.z = b.maxz + r;
      }
    }
  }

  const swayNow = () => (npcs.guitarist.playing && Math.hypot(player.pos.x - npcs.guitarist.pos.x, player.pos.z - npcs.guitarist.pos.z) < 14 ? 1 : 0);
  let lastDepthWade = 0;
  // ── 구조대: 튜브 없이 부표를 넘으면 안전요원이 쏜살같이 와서 모래사장으로 데려다 줌 ──
  function makeGuard() {
    const lg = createAnimal({ fur: 0xd9a066 });
    lg.root.visible = false; scene.add(lg.root);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.09, 2.0), new THREE.MeshStandardMaterial({ color: 0xe5312f, roughness: 0.4 }));
    board.position.set(0, 0.0, 0.1);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.095, 2.01), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })); stripe.position.copy(board.position);
    const vest = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.09, 8, 18), new THREE.MeshStandardMaterial({ color: 0xe5312f, roughness: 0.5 })); vest.rotation.x = Math.PI / 2; vest.position.set(0, 0.42, 0);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe5312f, roughness: 0.5 })); cap.position.set(0, 0.99, 0.02);
    const bd = new THREE.Group(); bd.add(board, stripe); board.position.z = 0; stripe.position.z = 0; bd.position.z = 0.1; lg.board = bd;
    lg.root.add(bd, vest, cap);
    return lg;
  }
  const lg = makeGuard();
  const rescue = { phase: 'none', home: new THREE.Vector3(56, 0, 5) };
  function startRescue() {
    player.escort = 'rescue'; rescue.phase = 'come';
    lg.root.visible = true; lg.root.position.copy(rescue.home);
    sound.whistle();
  }
  function rescueUpdate(dt, time) {
    if (rescue.phase === 'none') return;
    const p = player.pos, L = lg.root.position;
    let yaw = lg.root.rotation.y;
    const goto = (tx, tz, sp) => { const dx = tx - L.x, dz = tz - L.z, dd = Math.hypot(dx, dz); if (dd > 0.001) { const st = Math.min(sp * dt, dd); L.x += dx / dd * st; L.z += dz / dd * st; yaw = Math.atan2(dx, dz); } return dd; };
    if (rescue.phase === 'come') {
      // 구조대가 올 때까지: 허우적거리며 아주 느리게만 움직임 (stepPlayer 에서 처리)
      if (goto(p.x, p.z - 0.4, 18) < 0.5) { rescue.phase = 'carry'; sound.whistle(); }
    } else if (rescue.phase === 'carry') {
      // 안전요원의 판 위에 누운 채로 해안까지 실려 감 (안전요원은 판 뒤쪽에 서 있음)
      player.vel.set(0, 0, 0); player.yaw = Math.PI; yaw = 0;
      const d = -p.z; p.z += Math.min(10 * dt, Math.max(0, d - 1.0));
      L.x = p.x; L.z = p.z - 0.4;
      if (-p.z <= 1.05) {
        player.escort = null; rescue.phase = 'leave'; sound.cheer(0.4); avatar.setAccessory('vest', false); avatar.setAccessory('helmet', false);
        ui.toast('🏖️ 안전해요! 튜브를 빌리면 더 멀리 갈 수 있어요', 3600);
      }
    } else if (rescue.phase === 'leave') {
      if (goto(rescue.home.x, rescue.home.z, 18) < 0.6) { rescue.phase = 'none'; lg.root.visible = false; return; }
    }
    lg.board.position.z = rescue.phase === 'carry' ? 0.9 : 0.1;
    L.y = L.z < 0 ? 0.03 + Math.sin(time * 5) * 0.02 : heightAt(L.x, L.z);
    lg.root.rotation.y = yaw;
    lg.update(dt, { mode: 'idle', speed: 0, t: time });
    if (L.z < 0.8 && L.z > -0.4) fx.sparkle(new THREE.Vector3(L.x, 0.2, L.z), new THREE.Color(0xffffff), 1);
  }

  // ── 서핑보드 (대여소에서 빌림) · 바나나보트 (선착장) ──
  createDock(scene, world);
  const surfBoard = createSurfboard(); surfBoard.visible = false; scene.add(surfBoard);
  // 바나나보트: 모터보트가 끌어 주는 30초 어트랙션 (src/banana.js)
  const bb = createBananaRide({ scene, fx, sound, player, avatar, toast: (t, ms) => ui.toast(t, ms), isNight: () => sky.state.isNight, startRescue, getNet: () => net });
  const fishing = createFishing({ scene, world, fx, sound, player, avatar, toast: (m, ms) => ui.toast(m, ms) });
  const showers = createShowers({ scene, world, fx, sound: null });
  const meteor = createMeteor({ scene, camera, sound });
  const blower = createBlower({ scene, world, fx, sound, avatar, player, canvas, camera, toast: (m, ms) => ui.toast(m, ms) });
  const extraSeats = createExtraSeats({ scene, world });   // 보드워크 벤치 + 흔들그네
  // 해변 가게: 돗자리 · 콜라 · 컵라면 (src/food.js)
  const food = createFood({ scene, world, fx, sound, player, avatar, toast: (t, ms) => ui.toast(t, ms), isNight: () => sky.state.isNight, showRewardedAd,
    sit: (s) => toggleSpot(s), setLock: (v) => { adOpen = v; if (v) { keys.clear(); stick.x = stick.y = 0; } } });
  const surfOn = () => itemOn('surf');
  const hasFloat = () => hasTube() || surfOn();
  const surfing = () => surfOn() && !bb.active && !player.escort && !player.rest && player.tripT < 0 && !vb.active && player.depth > 0.4;
  let surfWake = 0, dashWake = 0, wasBB = false, camTouchT = 0, dashFov = 0;
  const toast_dash = () => {};
  function updateSurfBoard(dt, time) {
    if (!(surfOn() && entered && !bb.active && !player.rest && !player.escort)) { surfBoard.visible = false; return; }
    surfBoard.visible = true;
    if (surfing()) {
      if (surfBoard.parent !== scene) scene.add(surfBoard);
      const tr = player.trick, spin1 = tr && tr.k === 1 ? Math.min(1, tr.t / 0.75) * Math.PI * 2 : 0;
      surfBoard.position.set(player.pos.x, 0.03 + Math.sin(time * 1.6 + player.pos.x * 0.3) * 0.04 + player.jumpY * 0.5, player.pos.z);
      surfBoard.rotation.set(0, player.yaw + spin1, 0); surfBoard.scale.setScalar(1);
      const sp = Math.hypot(player.vel.x, player.vel.z);
      surfWake -= dt;
      if (sp > 2.5 && surfWake <= 0) { surfWake = 0.12; fx.splash(new THREE.Vector3(player.pos.x - Math.sin(player.yaw) * 0.8, 0.05, player.pos.z - Math.cos(player.yaw) * 0.8), 2, 0.5); }
    } else {
      if (surfBoard.parent !== avatar.root) avatar.root.add(surfBoard);
      surfBoard.position.set(0.30, 0.46, 0.04); surfBoard.rotation.set(0.04, 0, Math.PI / 2); surfBoard.scale.setScalar(0.62);   // 오른팔 옆에 세워서 끼고 가요 (긴 쪽은 앞뒤로, 폭이 높이)
    }
  }

  function stepPlayer(dt, time) {
    const night = sky.state.isNight;
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    const fwd = tmp.set(-sy, 0, -cy), f = fwd.clone();
    const right = new THREE.Vector3(cy, 0, -sy);
    let kf = 0, kr = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) kf += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) kf -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) kr += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) kr -= 1;
    kf += stick.y; kr += stick.x;
    if (bb.active) { act.jump = false; return; }
    let desired = new THREE.Vector3().addScaledVector(f, kf).addScaledVector(right, kr);
    if (player.stick) {
      // 나뭇가지를 든 동안: A/D 는 몸을 돌리고, W/S 는 앞뒤로 천천히
      player.yaw -= kr * 1.8 * dt;
      desired = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(kf);
    }
    if (desired.lengthSq() > 1) desired.normalize();
    const wantsMove = desired.lengthSq() > 0.01;
    const running = !player.stick && (keys.has('ShiftLeft') || keys.has('ShiftRight') || player.runToggle);

    // 앉아/누워 있다가 움직이면 일어남
    if (wantsMove) food.cancelCola();
    // 배구 코트·미니게임·구조·바나나보트에 입장하면 타올/의자에서 자동으로 일어남
    if (player.rest && (playingVb() || mg.active || bb.active || player.escort)) player.rest = null;
    if (wantsMove && (player.rest || player.emote)) { player.rest = null; if (player.emote && player.emoteT > 0.4) player.emote = null; }

    // 감정표현 / 공치기 / 넘어짐 중에는 못 움직임
    const frozen = !!player.shower || !!player.shellAct || blower.active || fishing.active || player.tripT >= 0 || !!player.rest || (player.emote && player.emoteT > 0) || adOpen || (vb.active && vb.state === 'over') || mg.freeze;
    if (player.emote) { player.emoteT -= dt; if (player.emoteT <= 0) player.emote = null; }
    if (player.hitT > 0) player.hitT -= dt;

    // 지형/물 상태
    const gy = deckY(player.pos.x, player.pos.z) ?? heightAt(player.pos.x, player.pos.z);
    player.depth = Math.max(0, -gy);
    const wasSwim = player.swimming;
    player.swimming = player.depth > 0.95 && player.jumpY < 0.05;

    // 경비원: 밤이 되었거나 튜브가 끝난 채 멀리 있으면 해안으로 데려다 줌
    const d = Math.max(0, -player.pos.z);
    const maxD = night ? 0.35 : (hasFloat() ? SWIM_TUBE : SWIM_FREE + 6);
    if (!player.escort && player.pos.z < 0 && rescue.phase === 'none') {
      if (night && d > maxD + 0.8) { player.escort = 'night'; ui.toast('🌙 해가 졌어요. 안전요원이 해안으로 안내해 드려요', 3600); }
      else if (!night && !hasFloat() && d > SWIM_FREE + 1.5) startRescue();
      else if (!night && !hasFloat() && d > SWIM_FREE - 3) toastOnce('warn', '⚠️ 튜브 없이 깊은 곳은 위험해요', 3500);    }
    rescueUpdate(dt, time);
    if (player.escort && player.escort !== 'rescue') {
      const targetD = player.escort === 'night' ? 0.2 : SWIM_FREE - 2;
      if (d <= targetD) player.escort = null;
      else { player.pos.z += Math.min(2.6 * dt, d - targetD); player.vel.set(0, 0, 0); }
    }

    // 달리기 중 넘어짐 (모래/얕은 물에서만, 게임 중 제외)
    const hSpeed = Math.hypot(player.vel.x, player.vel.z);
    if (!frozen && running && hSpeed > 4.6 && player.onGround && !player.swimming && player.depth < 0.5 && !playingVb() && !player.escort) {
      const hazard = player.carry ? 0.025 : 0.015;
      if (Math.random() < hazard * dt) startTrip();
    }
    if (player.tripT >= 0) {
      player.tripT += dt;
      if (player.tripT > 1.5) player.tripT = -1;
    }

    // 속도
    let maxSpeed = running ? 6.1 : 3.4;
    if (player.swimming) maxSpeed = hasTube() ? 3.4 : 2.3;
    else if (player.depth > 0.05) maxSpeed *= 1 - 0.4 * clamp(player.depth / 0.95, 0, 1);
    if (surfing()) maxSpeed = running ? 6.4 : 5.2;
    if (playingVb()) maxSpeed = 4.2;
    if (player.stick) maxSpeed *= 0.6;
    if (player.boostT > 0) maxSpeed = Math.min(maxSpeed * 2.4, 13);
    const panic = player.escort === 'rescue' && rescue.phase === 'come';
    const dwant = panic ? desired.clone().multiplyScalar(0.6)
      : (frozen || player.escort) ? new THREE.Vector3() : desired.clone().multiplyScalar(maxSpeed);
    const lam = player.tripT >= 0 && player.tripT < 0.85 ? 2.2 : (player.onGround ? 12 : 3);
    player.vel.x += (dwant.x - player.vel.x) * (1 - Math.exp(-lam * dt));
    player.vel.z += (dwant.z - player.vel.z) * (1 - Math.exp(-lam * dt));
    if (player.dashT > 0) {   // 슝! 엄청 빠른 질주 (점점 느려져요)
      player.dashT -= dt; const k = Math.min(1, player.dashT / 1.7), v = 6 + 15 * k * k;
      player.vel.set(Math.sin(player.yaw) * v, 0, Math.cos(player.yaw) * v);
      dashWake -= dt;
      if (dashWake <= 0) { dashWake = 0.035; const bx = player.pos.x - Math.sin(player.yaw) * 0.9, bz = player.pos.z - Math.cos(player.yaw) * 0.9; fx.splash(new THREE.Vector3(bx, 0.08, bz), 5, 1.1 + k); }
    }
    player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt;

    // 한계: 월드 경계, 수영 한계(부표), 밤의 해안선
    player.pos.x = clamp(player.pos.x, -HALF.x, HALF.x);
    player.pos.z = clamp(player.pos.z, HALF.zMin, HALF.zMax);
    if (player.pos.z < -maxD && !player.escort) {
      player.pos.z = -maxD; if (player.vel.z < 0) player.vel.z = 0;
      if (night) toastOnce('night', '🌙 밤에는 바다에 들어갈 수 없어요');
      else toastOnce('limit2', '더 멀리는 위험해요. 빨간 부표까지예요');
    }
    if (playingVb()) {
      const h = vb.playerHalf();
      player.pos.x = clamp(player.pos.x, h.minX, h.maxX); player.pos.z = clamp(player.pos.z, h.minZ, h.maxZ);
    } else {
      // 코트 안은 게임 중에만 들어갈 수 있는 구역이 아님(자유 통행) — 단 네트는 collider
    }
    resolveCollisions(player.pos);
    // 부두 난간: 데크 위에서는 옆·끝으로 떨어지지 않아요 (입구 쪽만 열려 있음)
    if (player.pos.z < PIER.z1 - 3 && player.pos.z > PIER.z0 - 0.4 && player.pos.x > PIER.x0 && player.pos.x < PIER.x1) {
      player.pos.x = clamp(player.pos.x, PIER.x0 + 0.3, PIER.x1 - 0.3); player.pos.z = Math.max(player.pos.z, PIER.z0 + 0.3);
      if (player.pos.z <= PIER.z0 + 0.31 && player.vel.z < 0) player.vel.z = 0;
    }

    // 꽃게에게 집힘 → 깜짝 점프 + 10초 번개 질주 + 빨개진 얼굴
    sandDraw.trample(player.pos.x, player.pos.z, !player.swimming && player.jumpY < 0.3);
    if (player.crabCool > 0) player.crabCool -= dt;
    if (player.boostT > 0) player.boostT = Math.max(0, player.boostT - dt);
    if (player.crabCool <= 0 && !player.swimming && player.jumpY < 0.3 && !player.escort) {
      for (const c of world.crabs) {
        if (!c.visible) continue;
        if (Math.hypot(c.position.x - player.pos.x, c.position.z - player.pos.z) < 0.55) { crabPinch(c); break; }
      }
    }
    avatar.setBlush(Math.min(1, player.boostT / 1.5));

    // 서핑 묘기: 점프 → 보드 한 바퀴 / 공중에서 한 번 더 → 수달이 한 바퀴 돌고 착지하자마자 슝!
    if (!surfing()) { player.trick = null; if (player.dashT > 0) player.dashT = 0; }
    if (act.jump && surfing() && !vb.active && !vg.on) {
      act.jump = false;
      if (!player.trick) { player.trick = { k: 1, t: 0 }; player.vy = 5.2; player.onGround = false; sound.jump(); fx.splash(feet(), 8, 1); }
      else if (player.trick.k === 1) { player.trick = { k: 2, t: 0 }; player.vy = Math.max(player.vy, 5.0); player.onGround = false; sound.jump(); sound.sparkle?.(1); }
    }
    if (player.trick) { player.trick.t += dt; if (player.trick.grace !== undefined && (player.trick.grace -= dt) <= 0) player.trick = null; }
    if (act.jump) {
      act.jump = false;
      if (vb.active) {
        const serving = vb.state === 'serve';
        if (serving && vb.ball.mesh.parent !== scene) scene.attach(vb.ball.mesh);
        const ok = vb.hit({ x: player.pos.x, z: player.pos.z, yaw: player.yaw });
        if (ok) {
          if (serving) { player.carry = null; $('#chip-ball').hidden = true; }
          player.hitT = 0.35; if (player.onGround) player.vy = 3.4;
        } else if (serving) { avatar.holdSlot.attach(vb.ball.mesh); vb.ball.mesh.position.set(0, 0, 0); }
        else if (vb.state === 'rally' && player.onGround) { player.vy = 4.6; sound.jump(); }
      } else if (vg.on) {
        if (vb.remote.reach && vg.hitCd <= 0) { net.send({ t: 'vh' }); vg.hitCd = 0.4; player.hitT = 0.35; if (player.onGround) player.vy = 3.4; sound.hit(1); }
        else if (player.onGround) { player.vy = 4.6; sound.jump(); }
      } else if (!frozen && player.onGround && !player.swimming && !player.stick) {
        player.vy = 5.4; player.rest = null; sound.jump();
        fx.sandPuff(feet(), 4, 0.6);
      }
    }
    if (!player.onGround || player.vy > 0) {
      player.vy -= 15 * dt; player.jumpY += player.vy * dt;
      player.onGround = false;
      if (player.jumpY <= 0) {
        player.jumpY = 0; player.onGround = true;
        if (player.trick && player.trick.k === 2) {   // 착지하자마자 슝!
          player.dashT = 1.7; player.trick = null; sound.whoosh?.(); fx.splash(feet(), 26, 1.8);
          toast_dash();
        } else if (player.trick) { if (player.trick.k === 1 && player.trick.grace === undefined) player.trick.grace = 0.4; else if (player.trick.k !== 1) player.trick = null; }
        if (player.vy < -2) { sound.land(player.depth < 0.1); fx.sandPuff(feet(), 5, 0.7); }
        player.vy = 0;
      }
    }
    if (player.vy > 0) player.onGround = false;

    // 물 소리/연출
    if (player.swimming && !wasSwim) { sound.splash(1); fx.splash(feet(), 14, 1); }
    if (!player.swimming && wasSwim) { sound.splash(0.6); }
    if (player.depth > 0.05 && player.depth <= 0.95 && !player.wasWet) { sound.splash(0.5); fx.splash(feet(), 6, 0.8); }
    player.wasWet = player.depth > 0.05;

    // 발소리
    const sp = Math.hypot(player.vel.x, player.vel.z);
    if (player.onGround && !player.swimming && sp > 0.5 && !frozen) {
      player.stride += sp * dt;
      const stride = (running ? 1.55 : 1.05) * (player.boostT > 0 ? 1.6 : 1);
      if (player.stride > stride) {
        player.stride = 0;
        const z = player.pos.z, vol = clamp(sp / 4, 0.5, 1.2);
        if (z >= 44.5) sound.stepWood(vol);
        else if (player.depth > 0.04) { sound.stepWater(vol); fx.splash(feet(), 3, 0.5); }
        else if (z < 6 && !night) sound.stepWet(vol);
        else { sound.stepSand(vol); if (running || player.boostT > 0) fx.sandPuff(feet(), 2, 0.5); }
      }
    } else if (player.swimming && sp > 0.4) {
      player.swimStep += dt;
      if (player.swimStep > 0.75) { player.swimStep = 0; sound.stepWater(0.45); }
    }

    // 방향
    if (!frozen && sp > 0.3 && !playingVb() && !player.stick) player.yaw = lerpAngle(player.yaw, Math.atan2(player.vel.x, player.vel.z), 1 - Math.exp(-13 * dt));
    else if (playingVb()) player.yaw = lerpAngle(player.yaw, vb.side * Math.PI / 2, 1 - Math.exp(-7 * dt));

    // 아바타 위치/포즈
    const ground = deckY(player.pos.x, player.pos.z) ?? heightAt(player.pos.x, player.pos.z);
    let y = player.swimming ? 0.02 + Math.sin(time * 1.4 + player.pos.x * 0.3) * 0.035 : ground + player.jumpY;
    let mode = 'idle', speedN = Math.min(sp / 3.4, 1.6);
    if (player.tripT >= 0) mode = player.tripT < 0.85 ? 'fall' : 'getup';
    else if (player.rest) {
      mode = player.rest.kind;
      if (player.rest.spot) {
        const sr = player.rest.spot === true ? mySpotRef : player.rest.spot;
        if (sr.kind === 'bench') { avatar.root.position.set(sr.x, sr.y, sr.z); player.yaw = player.rest.face === 'sea' ? Math.PI : 0; }
        else if (sr.kind === 'pchair' || sr.kind === 'pbench' || sr.kind === 'swing') { avatar.root.position.set(sr.x, sr.y, sr.z); player.yaw = sr.yaw; }
        else if (sr.kind === 'mat') { avatar.root.position.set(sr.x, sr.y, sr.z); player.yaw = player.rest.yaw ?? sr.yaw; }   // 돗자리: 서 있던 방향 그대로
        else if (sr.kind === 'chair') { avatar.root.position.set(sr.x, heightAt(sr.x, sr.z) + 0.26, sr.z + 0.1); player.yaw = Math.PI; }   // 의자 시트 위
        else { avatar.root.position.set(sr.x, heightAt(sr.x, sr.z) + 0.03, sr.z - 0.55); player.yaw = Math.PI; }
        avatar.root.rotation.y = player.yaw;
        avatar.update(dt, { mode, speed: 0, t: time, sway: swayNow(), eat: food.eatState() });
        avatar.setTube(false);
        return;
      }
    }
    else if (player.escort === 'rescue' && rescue.phase === 'carry') { mode = 'lie'; y = 0.1; }
    else if (player.shellAct) mode = 'lie';
    else if (player.emote) mode = player.emote;
    else if (player.hitT > 0) mode = 'hit';
    else if (surfing()) { mode = 'surf'; speedN = Math.min(sp / 5, 1.3); y = 0.07 + Math.sin(time * 1.6 + player.pos.x * 0.3) * 0.04 + player.jumpY; }
    else if (player.swimming) { mode = 'swim'; speedN = sp > 0.3 ? Math.min(sp / 2.3, 1.4) : 0; if (player.escort === 'rescue' && rescue.phase === 'come') speedN = 6; }
    else if (!player.onGround) mode = 'jump';
    else if (sp > 0.4) mode = (running || player.boostT > 0) && sp > 4 ? 'run' : 'walk';
    avatar.root.position.set(player.pos.x, y + (blower.active ? blower.lift : 0), player.pos.z);
    let spinOff = 0;
    if (spinT >= 0) { spinT += dt; const k = Math.min(1, spinT / 1.9); spinOff = k * k * (3 - 2 * k) * Math.PI * 4; if (k >= 1) spinT = -1; }
    avatar.root.rotation.y = player.yaw + spinOff + (player.trick && player.trick.k === 2 ? Math.min(1, player.trick.t / 0.8) * Math.PI * 2 : 0);
    if (player.boostT > 0 && (mode === 'run' || mode === 'walk')) speedN = Math.min(speedN * 0.8, 1.6);
    avatar.update(dt, { mode, speed: speedN, t: time, sparkler: !!player.sparkler, sway: mode === 'sit' ? swayNow() : 0, carry: (!!player.carry && !vb.active) || fishing.carryPose || !!melonHeld, snack: food.snackHeld, snackEat: food.snackEating, startle: food.startled, wash: !!player.shower, shellTap: !!player.shellAct && !player.shellAct.cracked, board: surfBoard.visible && surfBoard.parent === avatar.root, hit: 1 - Math.max(player.hitT, 0) / 0.35, vy: player.vy, eat: food.colaActive ? food.eatState() : null });
    avatar.setTube(hasTube());
    { // 내가 하는 행동·든 물건을 다른 접속자에게 알려요
      const f = net.flags, fs = fishing.state;
      f.hs = 0; f.fn = ''; f.fk = 0;
      f.gl = food.gullState();
      if (surfBoard.visible && surfBoard.parent === avatar.root) f.hd = 1;
      else if (surfBoard.visible) { f.hd = 2; f.hs = Math.round(Math.atan2(Math.sin(surfBoard.rotation.y - player.yaw), Math.cos(surfBoard.rotation.y - player.yaw)) * 10); }
      else if (fs === 'wait') f.hd = 7;
      else if (fs === 'bite' || fs === 'reel') f.hd = 8;
      else if (fishing.fishInfo) { f.hd = 9; f.fn = fishing.fishInfo.name; f.fk = Math.max(0, GRADES.findIndex((x) => x.g === fishing.fishInfo.g)); }
      else if (melonHeld) { f.hd = 6; f.hs = melonHeld.bites; }
      else if (food.snackHeld) { f.hd = 10; f.hs = food.snackEating ? 1 : 0; }
      else if (player.sparkler) f.hd = 5;
      else if (player.stick) f.hd = 4;
      else if (player.carry && !vb.active) f.hd = 3;
      else f.hd = 0;
    }
    // 게임 중 공을 든 채 대기(서브 전)
    if (vb.active && vb.state === 'serve' && player.carry) { /* 손에 그대로 */ }
  }

  // ── 샤워: 넘어지기를 2번 하면 흙투성이, 샤워실에서 5초 씻으면 깨끗해져요 ──
  player.trips = 0;
  const showerBusy = () => { const s = new Set(); for (const r of net.remotes.values()) if (r.raw && r.raw.sh) s.add(r.raw.sh - 1); if (player.shower) s.add(player.shower.i); return s; };
  function enterShower(st) {
    if (showerBusy().has(st.i)) return;
    player.shower = { i: st.i, t: 0 }; player.rest = null; player.emote = null; keys.clear(); stick.x = stick.y = 0;
    const p = showers.inside(st); player.pos.set(p.x, 0, p.z); player.vel.set(0, 0, 0); player.yaw = Math.PI;
    ui.toast('샤워 중... 5초', 2400);
  }
  function showerStep(dt) {
    const sh = player.shower; if (!sh) return;
    sh.t += dt;
    const st = showers.stalls[sh.i], p = showers.inside(st);
    player.pos.set(p.x, 0, p.z); player.vel.set(0, 0, 0); player.yaw = Math.PI;
    cam.yaw = lerpAngle(cam.yaw, Math.PI + 0.25, 1 - Math.exp(-4 * dt)); cam.dist += (5.2 - cam.dist) * (1 - Math.exp(-3 * dt));
    if (player.trips >= 2) avatar.setMud(Math.max(0, 1 - sh.t / 5));
    if (sh.t >= 5) {
      player.shower = null; player.trips = 0; avatar.setMud(0);
      const f = showers.front(st); player.pos.set(f.x, 0, f.z); player.yaw = Math.PI;
      ui.toast('깨끗해졌어요', 2200); sound.ding();
    }
  }
  function startTrip() {
    player.trips++;
    if (player.trips === 2) ui.toast('흙투성이가 됐어요. 샤워실에서 씻어요', 3200);
    if (!player.shower) avatar.setMud(player.trips >= 2 ? 1 : player.trips * 0.3);
    player.tripT = 0;
    player.vel.set(Math.sin(player.yaw) * 4.2, 0, Math.cos(player.yaw) * 4.2);
    sound.trip();
    fx.sandPuff(new THREE.Vector3(player.pos.x + Math.sin(player.yaw) * 0.5, heightAt(player.pos.x, player.pos.z) + 0.2, player.pos.z + Math.cos(player.yaw) * 0.5), 14, 1.6);
    if (player.carry) dropBall(3.5);
    toastOnce('trip', pick(['으앗! 넘어졌어요 😵', '앗! 모래에 걸렸어요', '우당탕! 괜찮아요? 🫣', '조심조심! 뛰다가 넘어졌어요']), 2500);
  }

  // ── 카메라 ──
  // 물고기를 잡으면 카메라가 얼굴 쪽으로 돌아왔다가, 움직이면 원래 시야로 돌아가요
  let fishSaved = null;
  function fishCam(dt) {
    if (fishing.tickCam(dt)) {
      if (!fishSaved) fishSaved = { yaw: cam.yaw, dist: cam.dist };
      let d = player.yaw - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const k2 = 1 - Math.exp(-5 * dt);
      cam.yaw += d * k2; cam.dist += (3.3 - cam.dist) * k2; cam.autoYaw = 0; return true;
    }
    if (fishSaved && Math.hypot(player.vel.x, player.vel.z) > 0.3) {
      let d = fishSaved.yaw - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const k2 = 1 - Math.exp(-5 * dt);
      cam.yaw += d * k2; cam.dist += (fishSaved.dist - cam.dist) * k2; cam.autoYaw = 0;
      if (Math.abs(d) < 0.03 && Math.abs(fishSaved.dist - cam.dist) < 0.05) fishSaved = null;
      return true;
    }
    return false;
  }
  function updateCamera(dt) {
    const target = tmp.set(player.pos.x, (player.swimming ? 0.5 : heightAt(player.pos.x, player.pos.z) + player.jumpY * 0.6) + 1.1, player.pos.z);
    if (surfing()) target.y = 1.6 + player.jumpY;   // 서핑 점프: 시야가 아래로 꺼지지 않고 수달을 따라가요
    if (!entered) cam.yaw += dt * 0.1;
    if (cam.skyTimer > 0) cam.skyTimer -= dt;
    const skyWant = (cam.skyManual || cam.skyTimer > 0) && !player.stick;
    cam.drawK += ((player.stick ? 1 : 0) - cam.drawK) * (1 - Math.exp(-4 * dt));
    cam.skyK += ((skyWant ? 1 : 0) - cam.skyK) * (1 - Math.exp(-3 * dt));
    if (fishCam(dt)) { /* 물고기 잡은 연출 카메라 */ }
    else if (cam.autoYaw > 0) { cam.autoYaw -= dt; let d = 0 - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); cam.yaw += d * (1 - Math.exp(-3 * dt)); }
    if (bb.active && bb.state.playerState === 'seat') { target.copy(avatar.root.position); target.y += 0.9; }   // 바나나보트: 내 수달(내 좌석)이 화면 가운데에 오도록
    cam.look.lerp(target, 1 - Math.exp(-10 * dt));
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const px = cam.look.x + Math.sin(cam.yaw) * cp * cam.dist;
    let py = cam.look.y + sp * cam.dist;
    const pz = cam.look.z + Math.cos(cam.yaw) * cp * cam.dist;
    const floorY = Math.max(heightAt(px, pz), 0.0) + (blower.active ? 0.2 : 0.55);
    py = Math.max(py, floorY);
    let cx = clamp(px, -150, 150), cz = clamp(pz, -140, 60), cyy = py;
    // 대여소 같은 큰 건물에 카메라가 파고들면: 건물이 없는 쪽으로 시점을 천천히 돌리고, 그래도 막히면 건물 앞에서 멈춤
    const rayBlock = (ex, ey, ez) => {
      for (const b of world.boxes) {
        if (b.soft || b.maxx - b.minx < 2) continue;
        const m = 0.4;
        for (let i = 1; i <= 16; i++) {
          const k = i / 16;
          const x = cam.look.x + (ex - cam.look.x) * k, z = cam.look.z + (ez - cam.look.z) * k, y = cam.look.y + (ey - cam.look.y) * k;
          if (y < 3.8 && x > b.minx - m && x < b.maxx + m && z > b.minz - m && z < b.maxz + m) return (i - 1) / 16;
        }
      }
      return 1;
    };
    const at = (yaw) => [cam.look.x + Math.sin(yaw) * cp * cam.dist, py, cam.look.z + Math.cos(yaw) * cp * cam.dist];
    let k0 = rayBlock(cx, cyy, cz);
    if (k0 < 0.75) {
      const kL = rayBlock(...at(cam.yaw + 0.5)), kR = rayBlock(...at(cam.yaw - 0.5));
      if (Math.max(kL, kR) > k0) { cam.yaw += (kL >= kR ? 1 : -1) * 2.4 * dt; camTouchT = 3; }
    }
    if (k0 < 1) {
      const kk = Math.max(k0, Math.min(1, 2.0 / cam.dist));
      cx = cam.look.x + (cx - cam.look.x) * kk; cz = cam.look.z + (cz - cam.look.z) * kk; cyy = cam.look.y + (cyy - cam.look.y) * kk;
    }
    if (cam.drawK > 0.003) {
      // 모래 보기: 앞쪽 모래를 위에서 내려다봄
      // 1인칭: 머리 높이에서 발 앞 모래를 내려다봄
      const k = cam.drawK * cam.drawK * (3 - 2 * cam.drawK);
      cam.drawYaw = lerpAngle(cam.drawYaw, player.yaw, 1 - Math.exp(-9 * dt));
      const fx0 = Math.sin(cam.drawYaw), fz0 = Math.cos(cam.drawYaw);
      const hy0 = heightAt(player.pos.x, player.pos.z) + 1.0, pitch = 0.82;
      const ex = player.pos.x + fx0 * 0.12, ez = player.pos.z + fz0 * 0.12;
      const tx = ex + fx0 * Math.cos(pitch) * 5, tz = ez + fz0 * Math.cos(pitch) * 5, ty = hy0 - Math.sin(pitch) * 5;
      cx += (ex - cx) * k; cyy += (hy0 - cyy) * k; cz += (ez - cz) * k;
      camera.position.set(cx, cyy, cz);
      camera.lookAt(cam.look.x + (tx - cam.look.x) * k, cam.look.y + (ty - cam.look.y) * k, cam.look.z + (tz - cam.look.z) * k);
      return;
    }
    if (cam.skyK > 0.003) {
      // 하늘 보기: 아바타 머리 뒤에서 위쪽을 올려다봄
      const k = cam.skyK * cam.skyK * (3 - 2 * cam.skyK);
      const hx = player.pos.x, hz = player.pos.z, hy = (player.swimming ? 0.4 : heightAt(hx, hz)) + 1.3;
      const sx = hx + Math.sin(cam.yaw) * 2.2, sz = hz + Math.cos(cam.yaw) * 2.2, sy = hy + 0.4;
      const cps = Math.cos(cam.skyPitch);
      const tx = sx - Math.sin(cam.yaw) * cps * 30, tz = sz - Math.cos(cam.yaw) * cps * 30, ty = sy + Math.sin(cam.skyPitch) * 30;
      cx += (sx - cx) * k; cyy += (sy - cyy) * k; cz += (sz - cz) * k;
      const lx = cam.look.x + (tx - cam.look.x) * k, ly = cam.look.y + (ty - cam.look.y) * k, lz = cam.look.z + (tz - cam.look.z) * k;
      camera.position.set(cx, cyy, cz); camera.lookAt(lx, ly, lz);
      return;
    }
    camera.position.set(cx, cyy, cz);
    camera.lookAt(cam.look);
    blower.camFP(camera);
    // 앉거나 누웠을 때 1인칭 시점 (수달 눈높이에서 보기, 드래그로 둘러보기)
    const onBoat = bb.active && bb.state.playerState === 'seat';
    const canFP = (!!player.rest && (player.rest.kind === 'sit' || player.rest.kind === 'lie') && !player.shellAct) || onBoat;
    if (fpView && !canFP) { fpView = false; avatar.head.visible = true; $('#btn-fp').classList.remove('on'); }
    $('#btn-fp').hidden = !(entered && canFP);
    if (fpView) {
      const head = avatar.head.getWorldPosition(new THREE.Vector3()), lie = !onBoat && player.rest?.kind === 'lie';
      const yaw = avatar.root.rotation.y + (fpView.y0 - cam.yaw), pit = (lie ? 0.55 : onBoat ? -0.12 : 0.05) + (cam.pitch - fpView.p0);
      const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit));
      camera.position.copy(head).add(new THREE.Vector3(Math.sin(avatar.root.rotation.y), 0.12, Math.cos(avatar.root.rotation.y)).multiplyScalar(0.18));
      if (onBoat) camera.position.y += 0.5;
      camera.position.y = Math.max(camera.position.y + (lie ? 0.25 : 0), heightAt(camera.position.x, camera.position.z) + 0.28);
      camera.lookAt(camera.position.clone().add(dir));
    }
    { const want = player.dashT > 0 ? 18 : 0; dashFov += (want - dashFov) * (1 - Math.exp(-8 * dt)); const f = 55 + dashFov; if (Math.abs(camera.fov - f) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); } }
  }

  // ── 메인 루프 ──
  cam.look.set(player.pos.x, 1.3, player.pos.z);
  let last = performance.now(), nightTick = 0, chipTick = 0, frames = 0, slow = 0, prevNight = null;
  let seenFireN = 0;
  let gullTimer = 6, fireCrackle = 0, guitarOn = false;
  const camPos = camera.position;
  window.addEventListener('visibilitychange', () => { last = performance.now(); });

  const net = createNet({ scene, avatar, myName, makeGuard, getMode: () => netMode, getRoom: wantedRoom, onRoom: (r) => { if (entered) ui.toast(r === 'night' ? '🌙 밤 서버로 옮겨 왔어요' : '☀️ 낮 서버로 옮겨 왔어요', 3200); } });
  net.seatHook = bb.seatHook;
  net.onFirework((m) => { if (!entered) return; world.launchRocket(sound, m.shape); if (m.twin) setTimeout(() => world.launchRocket(sound, 'sphere'), 250); });
  net.onMeteor((m) => { if (sky.state.isNight && entered) meteor.spawn(m); });

  world.swingRemoteUsed = () => { for (const r of net.remotes.values()) if (r.mode === 'sit' && Math.hypot(r.cx - SWING.x, r.cz - SWING.z) < 2.5) return true; return false; };

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const time = now / 1000;

    // 시간/하늘
    const hour = getHour();
    sky.update(hour, player.pos, camPos, time);
    const night = sky.state.night, isNight = sky.state.isNight;
    if (isNight !== prevNight) {
      if (prevNight !== null) {
        if (isNight) { ui.toast('🌙 밤이 되었어요. 바다와 배구장은 닫고 캠프파이어·불꽃놀이가 열려요', 4500); if (vb.active) { vb.stop(); if (vb.ball) giveBackBall(vb.ball); } }
        else { ui.toast('☀️ 아침이 밝았어요. 바다와 배구장이 열렸어요', 4000); world.fire.lit = false; }
      }
      prevNight = isNight;
    }
    if (net.fire.n !== seenFireN) {   // 친구가 캠프파이어를 켜거나 껐어요
      seenFireN = net.fire.n;
      if (world.fire.lit !== net.fire.lit) { world.fire.lit = net.fire.lit; if (entered) { if (net.fire.lit) { sound.igniteFire(); ui.toast('🔥 친구가 캠프파이어를 피웠어요!', 2600); } else ui.toast('친구가 불을 껐어요', 2000); } }
    }
    nightTick -= dt;
    if (nightTick <= 0) { nightTick = 0.25; world.setNight(night, isNight); }

    fishing.update(dt, time);
    blower.update(dt, time);
    // 바다에 들어가도 흙이 씻겨요 (물에 3초쯤 있으면 깨끗)
    if (player.trips > 0 && !player.shower && player.depth > 0.45) {
      player.seaT = (player.seaT || 0) + dt;
      const m0 = player.trips >= 2 ? 1 : player.trips * 0.3;
      avatar.setMud(Math.max(0, m0 * (1 - player.seaT / 3)));
      if (player.seaT >= 3) { player.trips = 0; player.seaT = 0; avatar.setMud(0); }
    } else if (player.seaT) player.seaT = 0;
    showerStep(dt); showers.update(dt, time, showerBusy());
    net.flags.rs = player.escort === 'rescue' ? (rescue.phase === 'carry' ? 2 : 1) : 0; net.flags.sh = player.shower ? player.shower.i + 1 : 0; net.flags.md = player.trips >= 2 ? 1 : 0;
    if (entered) stepPlayer(dt, time);
    else { avatar.root.position.set(player.pos.x, heightAt(player.pos.x, player.pos.z), player.pos.z); avatar.root.rotation.y = player.yaw; avatar.update(dt, { mode: 'idle', speed: 0, t: time }); }

    document.body.classList.toggle('eating', food.eating);
    netMode.tube = hasTube();
    { const mo = food.inv.mat; netMode.mat = mo && !mo.die ? [{ S: 0, M: 1, L: 2 }[mo.kind], +mo.cx.toFixed(1), +mo.cz.toFixed(1)] : null; }
    netMode.cup = food.inv.cur ? [food.inv.cur.noodles, food.inv.cur.bf] : null;
    net.update(dt, time, entered);

    world.launcher.cool = Math.max(0, world.launcher.cool - dt);
    updateBalls(dt);
    vb.update(dt, time, player.pos);
    netVolley(dt, time);
    mg.update(dt, time);
    if (mg.camYaw !== null) cam.yaw = lerpAngle(cam.yaw, mg.camYaw, 1 - Math.exp(-4 * dt));
    bb.update(dt, time);
    food.update(dt, time);
    extraSeats.update(dt, time);
    if (bb.active && bb.camYaw !== null) {
      if (!wasBB) { cam.dist = Math.max(cam.dist, 10.5); cam.pitch = Math.max(cam.pitch, 0.5); }
      if (!wasBB) camTouchT = 0;
      if (camTouchT > 0) camTouchT -= dt; else cam.yaw = lerpAngle(cam.yaw, bb.camYaw, 1 - Math.exp(-2.4 * dt));
    }
    if (bb.active) cam.pitch = Math.max(cam.pitch, 0.45);   // 폰에서 시야가 점점 내려가 친구들이 안 보이는 문제 방지
    wasBB = bb.active;
    updateSurfBoard(dt, time); shellActStep(dt, time); melonStep(dt, time); net.flags.sc = player.shellAct && !player.shellAct.cracked ? 1 : 0;
    meteor.update(dt, sky.state.isNight, entered && !net.online);
    for (const s of [...world.photo.seats, ...(world.extraSeats ? world.extraSeats() : [])]) s.player = player.rest?.spot === s;
    world.photo.arrange(dt);
    updatePhoto(dt);
    npcs.update(dt, time, { night, isNight, game: vb, fireLit: world.fire.lit, cheerPulse, player: player.pos, playerWave: player.emote === 'wave' });
    world.update(dt, time, night, camPos, sound, doFlash);
    flash.intensity *= Math.exp(-5 * dt);
    fx.update(dt, fxScale);

    // 소리: 파도는 바다에 가까울수록 크게
    const distToSea = player.swimming ? 0 : Math.max(0, player.pos.z);
    const prox = 1 - THREE.MathUtils.smoothstep(distToSea, 2, 62);
    audio.updateAmbience({ proximity: prox, underwater: false, time, night });
    // 기타 소리: 연주자와의 거리로 볼륨
    const gt = npcs.guitarist;
    if (gt.playing && !guitarOn) { audio.startGuitar(); guitarOn = true; }
    else if (!gt.playing && guitarOn) { audio.stopGuitar(); guitarOn = false; }
    if (guitarOn) { const d = Math.hypot(player.pos.x - gt.pos.x, player.pos.z - gt.pos.z); const att = Math.exp(-Math.max(0, d - 2) / 6.5); audio.setGuitarVolume(att < 0.01 ? 0 : att, d); }
    // 불꽃 모양 막대
    const nearL = isNight && Math.hypot(player.pos.x - world.launcher.x - 6, player.pos.z - world.launcher.z) < 7;
    fwbar.classList.toggle('show', nearL && entered && !adOpen);
    // 모닥불 탁탁 / 갈매기
    if (world.fire.lit) {
      fireCrackle -= dt;
      if (fireCrackle <= 0) { fireCrackle = rnd(0.08, 0.5); const d = Math.hypot(player.pos.x - world.fire.x, player.pos.z - world.fire.z); sound.firePop(clamp(1 - d / 28, 0, 1)); }
    }
    gullTimer -= dt;
    if (gullTimer <= 0) { gullTimer = rnd(8, 20); if (!isNight && entered) sound.gull(); }

    updateCamera(dt);
    avatar.root.visible = cam.drawK < 0.6;
    updateShells(dt); updateSparkler(dt, time);
    sandDraw.update(dt, time);
    netDraw(dt, time);
    // 나뭇가지: 잡고 있으면 연필처럼 포인터 위치에 끝이 닿음
    if (player.stick) {
      computeDrawPoint();
      ring.visible = drawPt.has;
      if (drawPt.has) {
        ring.position.set(drawPt.x, heightAt(drawPt.x, drawPt.z) + 0.05, drawPt.z);
        ring.material.color.set(drawPt.ok ? 0x7cfc9a : 0xff6b6b);
        const m = player.stick.mesh, tx = player.pos.x - drawPt.x, tz = player.pos.z - drawPt.z, tl = Math.hypot(tx, tz) || 1;
        const dir = new THREE.Vector3(tx / tl * 0.55, 0.83, tz / tl * 0.55).normalize();
        m.scale.setScalar(0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        m.position.set(drawPt.x, heightAt(drawPt.x, drawPt.z) + 0.04, drawPt.z).addScaledVector(dir, 0.235);
      }
    } else ring.visible = false;
    // 카메라 가까이 있는 파라솔은 투명하게 (시야 가림 방지)
    for (const sp of allSpots) {
      const um = sp.userData.umbrella; if (!um) continue;
      const d = camera.position.distanceTo(sp.position);
      const a = clamp((d - 3.5) / 5, 0.12, 1);
      um[0].opacity += (a - um[0].opacity) * Math.min(1, dt * 8); um[1].opacity = um[0].opacity;
    }
    if (pz.on) { setPhotoCam(); renderer.render(scene, photoCam); } else renderer.render(scene, camera);   // 촬영 준비 중에는 카메라 시점으로 보여줘요 (줌 가능)
    if (pz.fire) renderPhoto();
    else if (captureReq) doCapture();

    // HUD
    chipTick -= dt;
    if (chipTick <= 0 && entered) {
      chipTick = 0.25;
      const h = Math.floor(hour), m = Math.floor((hour - h) * 60);
      $('#clock').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${sky.state.label}${hourIsFixed() ? ' (고정)' : ''}`;
      syncItems();
      const left = tubeUntil - Date.now();
      const chip = $('#chip-tube');
      if (left > 0) { chip.hidden = false; chip.title = `튜브 ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`; }
      else if (!chip.hidden) { chip.hidden = true; ui.toast('🛟 튜브 대여 시간이 끝났어요'); }
      // 게임 힌트
      if (vb.active) {
        if (vb.state === 'serve') gb.hint.textContent = 'Space(점프 버튼)로 서브!';
        else if (vb.state === 'rally') gb.hint.textContent = vb.lastHitter === 'opp' ? (vb.reach ? '지금! Space 로 받아쳐요!' : '노란 원으로 달려가세요!') : '상대가 받아치는 중…';
      }
    }
    // 상호작용 프롬프트
    if (entered && !adOpen) {
      current = findInteraction();
      if (current && !bb.active && !food.eating) ui.prompt(current.label, current.enabled); else ui.prompt(null);   // 바나나보트 중에는 전용 패널을 써요
    } else ui.prompt(null);

    // 느린 기기는 해상도를 낮춤
    if (entered && pixelRatio > 1 && !lowMode) {
      frames++; if (dt > 1 / 38) slow++;
      if (frames === 120) { if (slow > 70) { pixelRatio = 1; renderer.setPixelRatio(1); resize(); } frames = 0; slow = 0; }
    }
  }
  requestAnimationFrame(loop);

  startStatus.textContent = `준비 완료 · 내 자리: ${spotKind === 'chair' ? '비치체어' : '비치타올'}`;
  // 처음 보이는 순간 끊기지 않게: 숨어 있는 것(미니게임 물건, 효과 등)까지 미리 셰이더를 컴파일해 둬요
  try {
    const hid = []; scene.traverse((o) => { if (!o.visible && !o.isLight) { hid.push(o); o.visible = true; } });
    renderer.compile(scene, camera);
    for (const o of hid) o.visible = false;
  } catch (e) { /* 컴파일 실패해도 게임은 계속 */ }
  enterBtn.disabled = false; enterBtn.focus(); window.__loadDone?.();

  window.beach = { renderer, npcs, startPhoto,
    net, vg, fishing, drawBegin, drawAdd, drawEnd, drawRelease, remoteDraws, player, world, sky, vb, npcs, cam, avatar, scene, camera, spotPos, spotKind,
    teleport(x, z, yaw) { player.pos.set(x, 0, z); if (yaw !== undefined) player.yaw = yaw; player.vel.set(0, 0, 0); },
    enter() { audio.initAudio(); audio.resumeAudio(); enterNow(); },
    giveTube(min = 5) { tubeUntil = Date.now() + min * 60000; },
    mg, rescue, lg, blower, meteor, bb, giveMelon, eatMelon, food, surfBoard, openRental, openShell, lightSparkler, doCapture, giveItem(id, m = 5) { if (id === 'tube') tubeUntil = Date.now() + m * 60000; else itemUntil[id] = Date.now() + m * 60000; syncItems(); }, get shellNext() { return shellNext; }, set shellNext(v) { shellNext = v; },
    pickStick(i = 3) { pickStick(world.sticks[i]); }, putDownStick, sandDraw, drawPt, crabPinch, mouse, computeDrawPoint, drawStep,
    pickNearestBall() { const b = world.balls[0]; pickBall(b); },
    interact() { runInteraction(); },
    jump() { act.jump = true; },
    forceTrip() { startTrip(); }
  };
}

main().catch((e) => { console.error(e); fail('시작 중 오류: ' + e.message); });
