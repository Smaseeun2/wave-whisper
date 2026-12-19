// 낚시 부두: 데크 끝에서 낚시 → D~SSS 등급 물고기 → 양손에 들기(부두 안에서만) → 양동이에 넣고 계속 낚시
import * as THREE from 'three';
import { PIER, deckY, heightAt } from './terrain.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

export const GRADES = [
  { g: 'D', p: 40, color: 0x9aa5ad, size: 0.7, names: ['멸치', '송사리', '피라미'] },
  { g: 'C', p: 26, color: 0x6aa6d6, size: 0.85, names: ['전어', '고등어', '붕어'] },
  { g: 'B', p: 16, color: 0x4cc38a, size: 1.0, names: ['도미', '우럭', '농어'] },
  { g: 'A', p: 10, color: 0xf2b33d, size: 1.15, names: ['광어', '방어', '연어'] },
  { g: 'S', p: 5, color: 0xf06a4f, size: 1.3, names: ['참치', '황새치', '붉은 도미'] },
  { g: 'SS', p: 2.2, color: 0xb35cf0, size: 1.5, names: ['황금 잉어', '철갑상어'] },
  { g: 'SSS', p: 0.8, color: 0xffe066, size: 1.8, names: ['전설의 무지개 고래상어', '용궁의 황금 수달고기'] }
];
const rollGrade = () => { let r = Math.random() * GRADES.reduce((a, x) => a + x.p, 0); for (let i = 0; i < GRADES.length; i++) { if ((r -= GRADES[i].p) < 0) return i; } return 0; };

let SCALE_TEX = null;
function scaleTexture() {
  if (SCALE_TEX) return SCALE_TEX;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 64); g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 2;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { g.beginPath(); g.arc(x * 8 + (y % 2) * 4, y * 8 + 6, 6, Math.PI, 0); g.stroke(); }
  SCALE_TEX = new THREE.CanvasTexture(c); SCALE_TEX.colorSpace = THREE.SRGBColorSpace; return SCALE_TEX;
}
const FISH_SIZE = [0.55, 0.7, 0.85, 1.05, 1.3, 1.6, 2.0];
// k: 0(D)~6(SSS). 등급이 높을수록 크고 디테일(비늘·지느러미·가시·뿔·빛)이 많아져요. 몸은 x 축(머리 +x)으로 길어요.
export function makeFish(k, size = 1) {
  const col = GRADES[k].color, g = new THREE.Group();
  const glow = k >= 5 ? { emissive: col, emissiveIntensity: k === 6 ? 0.55 : 0.3 } : {};
  const m = std(col, { roughness: 0.45, metalness: 0.2, ...glow });
  const lite = std(new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.65), { roughness: 0.5 });
  const dk = std(new THREE.Color(col).multiplyScalar(0.55), { roughness: 0.5, ...glow });
  const bm = k >= 3 ? std(col, { roughness: 0.4, metalness: 0.3, map: scaleTexture(), ...glow }) : m;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 12), bm); body.scale.set(1.9, 0.8, 0.7); g.add(body);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032 + k * 0.004, 8, 6), std(0x111111)); eye.position.set(0.24, 0.05, 0.09); g.add(eye);
  const eye2 = eye.clone(); eye2.position.z = -0.09; g.add(eye2);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, k >= 4 ? 3 : 4), dk); tail.rotation.z = Math.PI / 2; tail.position.x = -0.36; g.add(tail);
  if (k >= 1) { const belly = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), lite); belly.scale.set(1.75, 0.5, 0.66); belly.position.y = -0.05; g.add(belly); }
  if (k >= 2) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 3), dk); fin.position.set(-0.02, 0.15, 0); g.add(fin);
    for (const sz of [-1, 1]) { const pf = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 3), dk); pf.position.set(0.1, -0.04, sz * 0.12); pf.rotation.set(sz * 1.2, 0, 0.5); g.add(pf); }
  }
  if (k >= 4) {   // 갈라진 꼬리 + 등 가시
    const t2 = tail.clone(); t2.rotation.z = Math.PI / 2 + 0.5; t2.position.set(-0.36, 0.06, 0); tail.rotation.z = Math.PI / 2 - 0.5; tail.position.y = -0.06; g.add(t2);
    for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 4), lite); sp.position.set(0.12 - i * 0.1, 0.14 - Math.abs(i - 1.2) * 0.01, 0); g.add(sp); }
  }
  if (k >= 5) {   // 수염 + 머리 지느러미
    for (const sz of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 4), lite); w.position.set(0.33, -0.03, sz * 0.05); w.rotation.set(sz * 0.6, 0, 1.3); g.add(w); }
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), lite); crest.position.set(0.16, 0.2, 0); crest.rotation.z = -0.5; g.add(crest);
  }
  if (k === 6) {   // 전설: 황금 뿔·후광
    for (const sz of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.2, 5), std(0xfff3b0, { emissive: 0xffd24a, emissiveIntensity: 0.8 })); h.position.set(0.2, 0.17, sz * 0.05); h.rotation.set(sz * 0.3, 0, -0.5); g.add(h); }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.012, 8, 36), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.8 })); halo.rotation.y = Math.PI / 2; halo.position.x = 0.05; g.add(halo);
    const aura = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.16, depthWrite: false })); aura.scale.set(1.3, 0.8, 0.8); g.add(aura);
  }
  g.scale.setScalar(FISH_SIZE[k] * size);
  return g;
}

export function createFishing({ scene, world, fx, sound, player, avatar, toast }) {
  // ── 부두 모양 ──
  const wood = std(0xa87a4d), dark = std(0x7a5532);
  const pier = new THREE.Group(); scene.add(pier);
  const cx = (PIER.x0 + PIER.x1) / 2, len = PIER.z1 - PIER.z0;
  // 데크 판: 경사(해변→수평)를 따라 얇은 판을 이어 붙임
  for (let z = PIER.z1; z > PIER.z0; z -= 0.6) {
    const y = deckY(cx, z - 0.3);
    pier.add(box(PIER.x1 - PIER.x0, 0.08, 0.56, (Math.round(z / 0.6) % 2) ? wood : std(0x9a6d42), cx, y - 0.04, z - 0.3));
  }
  for (let z = PIER.z1 - 1; z > PIER.z0; z -= 3) for (const sx of [PIER.x0 + 0.1, PIER.x1 - 0.1]) {
    const y = deckY(cx, z);
    pier.add(box(0.14, 2.0, 0.14, dark, sx, y - 0.95, z));   // 물속으로 박힌 기둥
  }
  // 난간 (양옆, 입구는 열어 둠)
  for (const sx of [PIER.x0 + 0.04, PIER.x1 - 0.04]) {
    for (let z = PIER.z1 - 3; z > PIER.z0; z -= 1.5) { const y = deckY(cx, z); pier.add(box(0.06, 0.9, 0.06, dark, sx, y + 0.45, z)); }
    pier.add(box(0.06, 0.06, len - 3, dark, sx, 1.35, (PIER.z1 - 3 + PIER.z0) / 2));
  }
  pier.add(box(PIER.x1 - PIER.x0, 0.06, 0.06, dark, cx, 1.35, PIER.z0 + 0.05));   // 끝 난간
  // 간판
  { const c = document.createElement('canvas'); c.width = 384; c.height = 120; const g = c.getContext('2d'); g.fillStyle = '#7a5532'; g.fillRect(0, 0, 384, 120); g.fillStyle = '#fff'; g.font = 'bold 52px "Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('낚시 부두', 192, 62);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.56), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); sg.position.set(cx, 2.0, PIER.z1 - 2.5); pier.add(sg);
    for (const sx of [-0.8, 0.8]) pier.add(box(0.08, 1.6, 0.08, dark, cx + sx, 1.2, PIER.z1 - 2.5)); }
  // 양동이
  const BUCKET = { x: PIER.x1 - 0.55, z: -9.6 };
  const bucket = new THREE.Group();
  { const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.21, 0.4, 16, 1, true), std(0x3a86d8, { side: THREE.DoubleSide })); bm.position.y = 0.2; bucket.add(bm);
    const bot = new THREE.Mesh(new THREE.CircleGeometry(0.21, 16), std(0x2a64a8)); bot.rotation.x = -Math.PI / 2; bot.position.y = 0.02; bucket.add(bot);
    const hd = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.012, 6, 20, Math.PI), std(0xdddddd)); hd.position.y = 0.4; bucket.add(hd); }
  bucket.position.set(BUCKET.x, deckY(BUCKET.x, BUCKET.z) + 0.03, BUCKET.z); pier.add(bucket);
  const inBucket = new THREE.Group(); inBucket.position.copy(bucket.position); pier.add(inBucket);
  const stored = [];   // {g, name}
  function renderBucket() {
    inBucket.clear();
    stored.slice(-6).forEach((f, i) => { const o = makeFish(GRADES.findIndex((x) => x.g === f.g), 0.4); o.rotation.set(0.2, i * 1.1, 1.2 + (i % 2) * 0.3); o.position.set(Math.sin(i * 2) * 0.08, 0.3 + i * 0.012, Math.cos(i * 2) * 0.08); inBucket.add(o); });
  }
  // 낚싯대·찌·낚싯줄
  const rod = new THREE.Group();
  { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.025, 1.9, 6), std(0x3b2a1a)); r.rotation.x = Math.PI / 2; r.position.z = 0.8; rod.add(r); rod.rotation.x = -0.75; rod.position.set(0, 0.05, 0.05); }
  const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), std(0xe5312f)); bobber.visible = false; scene.add(bobber);
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff })); line.frustumCulled = false; line.visible = false; scene.add(line);

  const S = { st: 'off', wait: 0, bite: 0, fish: null, fishMesh: null, bt: 0 };
  const onDeck = () => deckY(player.pos.x, player.pos.z) !== null;
  const nearBucket = () => Math.hypot(player.pos.x - BUCKET.x, player.pos.z - BUCKET.z) < 2.6;
  const api = {
    get active() { return S.st !== 'off'; },
    get holding() { return !!S.fish; },
    get carryPose() { return S.st !== 'off' || !!S.fish; },
    stored, S, get R() { return R; },
    debugHold(k) { S.fishMesh?.removeFromParent(); S.fish = { g: GRADES[k].g, name: 'test' }; S.fishMesh = makeFish(k, 1); S.fishMesh.position.set(0, 0.02, 0.16); avatar.holdSlot.add(S.fishMesh); },
  };

  function stopFishing(silent) {
    if (S.st === 'off') return;
    S.st = 'off'; rod.removeFromParent(); bobber.visible = false; line.visible = false; showReel(false);
    if (!silent) toast('낚시를 그만뒀어요', 1600);
  }
  function startFishing() {
    if (S.fish || S.st !== 'off' || !onDeck()) return;
    player.rest = null; player.emote = null; player.vel.set(0, 0, 0); player.yaw = Math.PI;
    avatar.holdSlot.add(rod);
    S.st = 'wait'; S.wait = rnd(3, 7);
    bobber.position.set(player.pos.x, 0.03, player.pos.z - 4.2); bobber.visible = true; line.visible = true;
    sound.splash?.(0.4);
    toast('낚시 시작! 입질이 오면 낚아채요', 2400);
  }
  // ── 스타듀밸리식 낚시 바: 초록 막대(누르고 있으면 올라가고 떼면 내려감)로 움직이는 물고기를 계속 따라가요 ──
  const ui = document.createElement('div'); ui.id = 'fish-ui'; ui.hidden = true;
  ui.innerHTML = '<div class="fu-track"><div class="fu-zone"></div><svg class="fu-fish" viewBox="0 0 40 24" width="30" height="18"><ellipse cx="17" cy="12" rx="13" ry="8" fill="currentColor"/><polygon points="29,12 39,3 39,21" fill="currentColor"/><circle cx="9" cy="10" r="1.8" fill="#111"/></svg></div><div class="fu-prog"><i></i></div>';
  const holdBtn = document.createElement('button'); holdBtn.id = 'fish-hold'; holdBtn.type = 'button'; holdBtn.hidden = true; holdBtn.textContent = '당기기';
  document.body.append(ui, holdBtn);
  const uZone = ui.querySelector('.fu-zone'), uFish = ui.querySelector('.fu-fish'), uProg = ui.querySelector('.fu-prog i');
  const R = { bar: 0.3, v: 0, fish: 0.5, ft: 0.5, fw: 0, prog: 0.3, hold: false, k: 0 };
  const BAR = [0.36, 0.32, 0.28, 0.25, 0.22, 0.19, 0.16], FSP = [0.5, 0.65, 0.8, 1.0, 1.25, 1.5, 1.8];
  const setHold = (v) => { R.hold = v; };
  window.addEventListener('keydown', (e) => { if (S.st === 'reel' && (e.code === 'Space' || e.code === 'KeyE')) { e.preventDefault(); setHold(true); } });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'KeyE') setHold(false); });
  window.addEventListener('blur', () => setHold(false));
  for (const el of [ui, holdBtn]) {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture?.(e.pointerId); setHold(true); });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => setHold(false));
  }
  function showReel(on) { ui.hidden = !on; holdBtn.hidden = !on; document.body.classList.toggle('fishing', on); }
  function hook() {
    if (S.st !== 'bite') return;
    R.k = rollGrade(); R.bar = 0.3; R.v = 0; R.fish = 0.5; R.ft = 0.5; R.fw = 0; R.prog = 0.3; R.hold = false;
    S.st = 'reel';
    uFish.style.color = '#' + new THREE.Color(GRADES[R.k].color).getHexString();
    uZone.style.height = (BAR[R.k] * 100) + '%';
    showReel(true);
    sound.splash?.(0.7); fx.splash(bobber.position, 10, 0.9);
    toast('버튼을 눌러 초록 칸 안에 물고기를 가두세요', 2600);
  }
  function reelStep(dt, time) {
    const k = R.k, size = BAR[k];
    // 막대: 누르면 위로, 떼면 아래로 (바닥에서는 살짝 튕김)
    R.v += (R.hold ? 3.2 : -2.4) * dt; R.v = Math.max(-1.3, Math.min(1.5, R.v));
    R.bar += R.v * dt;
    if (R.bar < size / 2) { R.bar = size / 2; R.v = R.v < -0.4 ? -R.v * 0.35 : 0; }
    if (R.bar > 1 - size / 2) { R.bar = 1 - size / 2; R.v = 0; }
    // 물고기: 이리저리 튀어요 (등급이 높을수록 빠르고 변덕스러움)
    R.fw -= dt; if (R.fw <= 0) { R.fw = rnd(0.35, 1.0) / (0.6 + FSP[k] * 0.5); R.ft = rnd(0.05, 0.95); }
    const d = R.ft - R.fish; R.fish += Math.sign(d) * Math.min(Math.abs(d), FSP[k] * 0.55 * dt * (1 + Math.abs(d) * 1.5));
    const inside = Math.abs(R.fish - R.bar) < size / 2;
    R.prog += (inside ? 0.2 : -(0.16 + k * 0.012)) * dt;
    R.prog = Math.min(1, R.prog);
    uZone.style.bottom = ((R.bar - size / 2) * 100) + '%';
    uFish.style.bottom = (R.fish * 100) + '%'; uFish.style.transform = `translate(-50%, 50%) rotate(${Math.sin(time * 14) * 8}deg)`;
    uProg.style.height = (R.prog * 100) + '%'; uProg.style.background = R.prog > 0.66 ? '#4cc38a' : R.prog > 0.33 ? '#f2b33d' : '#e5312f';
    ui.classList.toggle('in', inside);
    if (R.prog >= 1) landFish(k);
    else if (R.prog <= 0) { showReel(false); S.st = 'wait'; S.wait = rnd(2, 5); toast('놓쳤어요', 1600); sound.fail?.(); }
  }
  function landFish(k) {
    const G = GRADES[k];
    showReel(false);
    S.fish = { g: G.g, name: G.names[Math.floor(Math.random() * G.names.length)] };
    stopFishing(true);
    S.fishMesh = makeFish(k, 1); S.fishMesh.rotation.set(0, 0, 0); S.fishMesh.position.set(0, 0.02, 0.16);   // 가로로 들기 (머리가 옆)
    avatar.holdSlot.add(S.fishMesh);
    sound.ding?.(); fx.splash(new THREE.Vector3(player.pos.x, 0.1, player.pos.z - 4.2), 14, 1.2);
    if (k >= 4) { sound.cheer?.(0.7); fx.confetti(new THREE.Vector3(player.pos.x, 1.8, player.pos.z), k === 4 ? 24 : 60); }
    toast(`${G.g}등급 ${S.fish.name}!`, 3200);
  }
  function toBucket(auto) {
    if (!S.fish) return;
    stored.push(S.fish);
    S.fishMesh?.removeFromParent(); S.fishMesh = null;
    const f = S.fish; S.fish = null; renderBucket(); sound.pickup?.();
    toast(auto ? `부두를 벗어나서 ${f.g}등급 ${f.name}을 양동이에 넣었어요` : `${f.g}등급 ${f.name}을 양동이에 넣었어요`, 2400);
  }
  function summary() {
    if (!stored.length) return '양동이가 비었어요';
    const c = {}; for (const f of stored) c[f.g] = (c[f.g] || 0) + 1;
    return '양동이: ' + GRADES.filter((x) => c[x.g]).map((x) => `${x.g} ${c[x.g]}`).join(' · ');
  }

  api.cands = (px, pz, night, busyHands) => {
    if (S.st === 'bite') return [{ score: -1, label: '지금! 낚아채기', enabled: true, run: hook }];
    if (S.st === 'reel') return [];
    if (S.st === 'wait') return [{ score: -1, label: '기다리는 중... (그만하기)', enabled: true, run: () => stopFishing(false) }];
    if (deckY(px, pz) === null) return [];
    const out = [];
    const nb = Math.hypot(px - BUCKET.x, pz - BUCKET.z) < 2.6;
    if (S.fish) out.push({ score: nb ? 0 : 0.3, label: nb ? '양동이에 넣기' : '물고기를 양동이로 가져가세요', enabled: nb, run: () => toBucket(false) });
    else {
      out.push({ score: 0.2, label: pz > -3 ? '부두 끝쪽에서 낚시할 수 있어요' : '낚시하기', enabled: pz <= -3 && !busyHands, run: startFishing });
      if (nb) out.push({ score: 0.1, label: '양동이 보기', enabled: true, run: () => toast(summary(), 3200) });
    }
    return out;
  };
  api.stop = () => stopFishing(true);

  api.update = (dt, time) => {
    // 부두를 벗어나면 물고기는 양동이로 (부두 안에서만 들 수 있어요)
    if (S.fish && !onDeck()) toBucket(true);
    if (S.st === 'off') return;
    if (!onDeck() || player.swimming || player.tripT >= 0 || player.escort) { stopFishing(true); return; }
    player.yaw = Math.PI;
    if (S.st === 'wait') { S.wait -= dt; if (S.wait <= 0) { S.st = 'bite'; S.bite = 1.5; sound.splash?.(0.5); fx.splash(bobber.position, 6, 0.6); } }
    else if (S.st === 'reel') reelStep(dt, time);
    else if (S.st === 'bite') { S.bite -= dt; if (S.bite <= 0) { S.st = 'wait'; S.wait = rnd(3, 6); toast('놓쳤어요', 1400); } }
    const dip = S.st === 'bite' || S.st === 'reel' ? -0.08 + Math.sin(time * 30) * 0.03 : Math.sin(time * 2) * 0.015;
    bobber.position.set(player.pos.x, 0.03 + dip, player.pos.z - 4.2);
    rod.updateMatrixWorld(true);
    const tip = rod.localToWorld(new THREE.Vector3(0, 0, 1.75));
    const a = lineGeo.attributes.position; a.setXYZ(0, tip.x, tip.y, tip.z); a.setXYZ(1, bobber.position.x, bobber.position.y, bobber.position.z); a.needsUpdate = true;
  };
  void heightAt; void world;
  return api;
}
