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
const rollGrade = () => { let r = Math.random() * GRADES.reduce((a, x) => a + x.p, 0); for (const x of GRADES) { if ((r -= x.p) < 0) return x; } return GRADES[0]; };

export function makeFish(color, size = 1) {
  const g = new THREE.Group();
  const m = std(color, { roughness: 0.5, metalness: 0.15 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), m); body.scale.set(1.9, 0.8, 0.7); g.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 4), m); tail.rotation.z = Math.PI / 2; tail.position.x = -0.36; g.add(tail);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 3), m); fin.position.set(0, 0.14, 0); g.add(fin);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), std(0x111111)); eye.position.set(0.24, 0.04, 0.09); g.add(eye);
  const eye2 = eye.clone(); eye2.position.z = -0.09; g.add(eye2);
  g.scale.setScalar(size);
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
    stored.slice(-6).forEach((f, i) => { const o = makeFish(GRADES.find((x) => x.g === f.g).color, 0.55); o.rotation.set(0.2, i * 1.1, 1.2 + (i % 2) * 0.3); o.position.set(Math.sin(i * 2) * 0.08, 0.3 + i * 0.012, Math.cos(i * 2) * 0.08); inBucket.add(o); });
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
    stored, S
  };

  function stopFishing(silent) {
    if (S.st === 'off') return;
    S.st = 'off'; rod.removeFromParent(); bobber.visible = false; line.visible = false;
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
  function hook() {
    if (S.st !== 'bite') return;
    const G = rollGrade();
    S.fish = { g: G.g, name: G.names[Math.floor(Math.random() * G.names.length)] };
    stopFishing(true);
    S.fishMesh = makeFish(G.color, G.size * 1.4); S.fishMesh.rotation.set(0, Math.PI / 2, 0); S.fishMesh.position.set(0, 0.02, 0.12);
    avatar.holdSlot.add(S.fishMesh);
    sound.ding?.(); fx.splash(new THREE.Vector3(player.pos.x, 0.1, player.pos.z - 4.2), 14, 1.2);
    if (G.g === 'S' || G.g === 'SS' || G.g === 'SSS') { sound.cheer?.(0.7); fx.confetti(new THREE.Vector3(player.pos.x, 1.8, player.pos.z), G.g === 'S' ? 20 : 50); }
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
    else if (S.st === 'bite') { S.bite -= dt; if (S.bite <= 0) { S.st = 'wait'; S.wait = rnd(3, 6); toast('놓쳤어요', 1400); } }
    const dip = S.st === 'bite' ? -0.08 + Math.sin(time * 30) * 0.03 : Math.sin(time * 2) * 0.015;
    bobber.position.set(player.pos.x, 0.03 + dip, player.pos.z - 4.2);
    rod.updateMatrixWorld(true);
    const tip = rod.localToWorld(new THREE.Vector3(0, 0, 1.75));
    const a = lineGeo.attributes.position; a.setXYZ(0, tip.x, tip.y, tip.z); a.setXYZ(1, bobber.position.x, bobber.position.y, bobber.position.z); a.needsUpdate = true;
  };
  void heightAt; void world;
  return api;
}
