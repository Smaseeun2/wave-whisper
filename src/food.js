// 해변 가게(뒤쪽): 돗자리(S/M/L, 10분) · 콜라 · 컵라면(광고 보고 받기) + 파라솔 플라스틱 식탁·의자.
// 컵라면은 돗자리나 플라스틱 식탁 의자에 "앉은 다음" 먹을 수 있어요. (젓가락으로 면 먹기 / 컵 들고 국물 마시기 — 다 먹으면 컵이 사라져요)
import * as THREE from 'three';
import { makeGull, flapGull, foldGull, makeShrimpStick, makeSnackBag } from './gull.js';
import { heightAt } from './terrain.js';
import { createAnimal } from './animal.js';
import { sign, inMiniZone } from './world.js';

export const SHOP = { x: -34, z: 39 };
const rnd = (a, b) => a + Math.random() * (b - a);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const cyl = (rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 12) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); return m; };

export const MAT_KINDS = {
  S: { label: 'S', max: 2, w: 1.7, d: 1.3, colors: ['#ffd166', '#fff6d9'] },
  M: { label: 'M', max: 5, w: 3.0, d: 2.3, colors: ['#3a86ff', '#eaf2ff'] },
  L: { label: 'L', max: 10, w: 5.2, d: 3.6, colors: ['#2fb36d', '#e8f8ee'] }
};
const MAT_MS = 10 * 60 * 1000;

function matTexture(c1, c2) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = c2; g.fillRect(0, 0, 128, 128);
  g.fillStyle = c1;
  for (let i = 0; i < 4; i++) { g.fillRect(i * 32 + 4, 0, 14, 128); g.fillRect(0, i * 32 + 4, 128, 14); }
  g.globalAlpha = 0.45; g.fillStyle = c2; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(i * 32 + 4, j * 32 + 4, 14, 14);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// 컵라면(빨강) · 나무젓가락 · 콜라 캔 모델
export function makeCup() {
  const g = new THREE.Group();
  const red = std(0xe0261f, { roughness: 0.45 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.26, 22, 1, true), red); body.material.side = THREE.DoubleSide; g.add(body);
  // 바닥: 두께 있는 밑판 + 안쪽 바닥면 + 받침 링
  g.add(cyl(0.1, 0.1, 0.016, red, 0, -0.128, 0, 22));
  const floorIn = new THREE.Mesh(new THREE.CircleGeometry(0.099, 22), std(0xc4201a, { side: THREE.DoubleSide })); floorIn.rotation.x = -Math.PI / 2; floorIn.position.y = -0.12; g.add(floorIn);
  const foot = new THREE.Mesh(new THREE.TorusGeometry(0.093, 0.006, 6, 22), red); foot.rotation.x = Math.PI / 2; foot.position.y = -0.136; g.add(foot);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1535, 0.1355, 0.06, 22, 1, true), std(0xfff2c4, { roughness: 0.5, side: THREE.DoubleSide })); band.position.y = 0.01; g.add(band);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.008, 6, 22), std(0xffffff)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.13; g.add(rim);
  // 속: 빨간 국물 + 면(줄무늬 질감) + 건더기(파·계란·고추·어묵)
  const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 22), std(0xb5170e, { roughness: 0.25, emissive: 0x5a0805, emissiveIntensity: 0.5 })); g.add(broth);
  const nt = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#e9cf86'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#c9a85a'; x.lineWidth = 3; for (let i = 0; i < 14; i++) { x.beginPath(); const y0 = i * 9 + 3; x.moveTo(0, y0); for (let k = 1; k <= 8; k++) x.lineTo(k * 16, y0 + (k % 2 ? 5 : -5)); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const noodle = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.05, 22), [std(0xe3c878, { roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: nt, roughness: 0.9 }), std(0xe3c878, { roughness: 0.9 })]); g.add(noodle);
  const tops = new THREE.Group(); g.add(tops);
  const tm = (c) => std(c, { roughness: 0.6 });
  const mk = (geo, mat, x, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, 0, z); m.rotation.y = ry; tops.add(m); return m; };
  const eggW = mk(new THREE.SphereGeometry(0.04, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), tm(0xfffaf0), 0.035, -0.02); eggW.scale.y = 0.6;
  const eggY = mk(new THREE.SphereGeometry(0.022, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), tm(0xffb81c), 0.035, -0.02); eggY.position.y = 0.004;
  for (const [x, z] of [[-0.06, 0.03], [-0.03, 0.07], [0.07, 0.05], [-0.07, -0.04], [0.0, -0.07], [0.02, 0.02]]) mk(new THREE.CylinderGeometry(0.014, 0.014, 0.006, 8), tm(0x3fbf4a), x, z);
  for (const [x, z] of [[-0.02, -0.04], [0.06, -0.05], [0.0, 0.055]]) mk(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 8), tm(0xd91e18), x, z);
  mk(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 12), tm(0xf2c1a7), -0.05, 0.0);
  mk(new THREE.BoxGeometry(0.02, 0.012, 0.02), tm(0xffd23a), 0.075, -0.01);
  g.userData.setLevel = (noodles, bf) => {      // noodles 0..6, bf 0..1(국물 양)
    const bottom = -0.12, surf = bottom + 0.012 + 0.2 * bf;
    broth.visible = bf > 0.01; broth.position.y = surf - 0.005; broth.scale.set(1 + 0.4 * bf, 1, 1 + 0.4 * bf);
    const nf = noodles / 6, th = 0.012 + 0.05 * nf;
    noodle.visible = noodles > 0; noodle.scale.y = th / 0.05; noodle.scale.x = noodle.scale.z = 0.55 + 0.45 * nf;
    const nb = bf > 0.01 ? surf - 0.01 : bottom + 0.004;
    noodle.position.y = nb + th / 2;
    tops.position.y = noodles > 0 ? nb + th : surf + 0.002;
    tops.children.forEach((m, i) => { m.visible = bf > 0.01 && (noodles > 0 ? noodles / 6 > i / tops.children.length * 0.9 : i < 3); m.position.y = noodles > 0 ? 0.0 : -0.0; });
  };
  g.userData.setLevel(6, 1);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(0.15, 18, 0, Math.PI), std(0xf6f6f2, { side: THREE.DoubleSide })); lid.position.set(0, 0.135, 0.1); lid.rotation.x = Math.PI / 2 - 1.0; g.add(lid);
  return g;
}
export function makeSticks() {
  const g = new THREE.Group();
  const wood = std(0xe3c590, { roughness: 0.8 });
  // 가로(x축) 방향: 끝(0,0,0)이 얼굴 가운데를 향하고 손잡이는 -x 쪽
  for (const sy of [-0.012, 0.012]) { const s = box(0.34, 0.012, 0.012, wood, -0.17, sy, 0); s.rotation.z = -sy * 1.6; g.add(s); }
  const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), std(0xf3dfa0, { roughness: 0.9 })); strand.position.set(-0.01, -0.05, 0); strand.visible = false;
  g.add(strand); g.userData.strand = strand;
  return g;
}
export function makeCan() {
  const g = new THREE.Group();
  g.add(cyl(0.065, 0.065, 0.2, std(0xd5121b, { roughness: 0.3, metalness: 0.3 }), 0, 0, 0, 16));
  g.add(cyl(0.062, 0.062, 0.012, std(0xcfd3d8, { roughness: 0.25, metalness: 0.8 }), 0, 0.106, 0, 16));
  g.add(cyl(0.066, 0.066, 0.05, std(0xffffff, { roughness: 0.4 }), 0, 0.01, 0, 16));
  return g;
}

// 돗자리 모양(내 것과 다른 접속자 것이 같게)
export function makeMatMesh(kind) {
  const K = MAT_KINDS[kind];
  const m = new THREE.Mesh(new THREE.BoxGeometry(K.w, 0.035, K.d), new THREE.MeshStandardMaterial({ map: matTexture(K.colors[0], K.colors[1]), roughness: 0.95 }));
  m.material.map.repeat.set(K.w / 1.2, K.d / 1.2);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(K.w + 0.06, 0.02, K.d + 0.06), std(0xffffff, { roughness: 0.9 })); edge.position.y = -0.006; m.add(edge);
  return m;
}

export function createFood({ scene, world, fx, sound, player, avatar, toast, isNight, showRewardedAd, sit, setLock }) {
  const root = new THREE.Group(); scene.add(root);
  const circles = world.circles;
  const gy = (x, z) => heightAt(x, z);
  const plastic = std(0xfafafa, { roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.12 });

  // ───────── 가게 ─────────
  const shop = new THREE.Group();
  shop.position.set(SHOP.x, gy(SHOP.x, SHOP.z), SHOP.z);
  const wood = std(0xb98a55, { roughness: 0.85 }), woodDark = std(0x7a5232, { roughness: 0.9 });
  shop.add(box(5.6, 0.14, 3.6, woodDark, 0, 0.07, 0));
  shop.add(box(5.6, 2.4, 0.12, wood, 0, 1.3, 1.74));                      // 뒷벽
  shop.add(box(0.12, 2.4, 3.6, wood, -2.74, 1.3, 0), box(0.12, 2.4, 3.6, wood, 2.74, 1.3, 0));
  const roofMat = std(0xfff6e6, { roughness: 0.8 });
  const roof = box(6.2, 0.14, 4.4, roofMat, 0, 2.6, -0.1); roof.rotation.x = 0.07; shop.add(roof);
  // 빨강-흰 줄무늬 차양
  const awnTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e5312f'; g.fillRect(i * 16, 0, 16, 32); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.9), new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.9, side: THREE.DoubleSide }));
  awn.position.set(0, 2.32, -2.35); awn.rotation.x = Math.PI / 2 - 0.55; awn.rotation.order = 'XYZ'; shop.add(awn);
  for (const sx of [-2.9, 2.9]) shop.add(cyl(0.05, 0.05, 2.4, woodDark, sx, 1.2, -2.95, 8));
  // 카운터
  shop.add(box(4.8, 1.0, 0.7, wood, 0, 0.64, -1.1), box(5.0, 0.07, 0.95, woodDark, 0, 1.18, -1.15));
  // 진열대(뒷벽): 돗자리 말이, 콜라, 컵라면
  for (const y of [0.95, 1.4, 1.85]) shop.add(box(4.8, 0.05, 0.4, woodDark, 0, y, 1.5));
  const matC = [0xffd166, 0x3a86ff, 0x2fb36d];
  matC.forEach((c, i) => { for (let k = 0; k < 2; k++) { const r = cyl(0.11 + i * 0.03, 0.11 + i * 0.03, 0.7 + i * 0.25, std(c, { roughness: 0.85 }), -1.9 + i * 0.5 + k * 0.28, 1.4 + 0.11 + i * 0.03 + 0.03, 1.5, 14); r.rotation.z = Math.PI / 2; r.rotation.y = 0; shop.add(r); } });
  for (let i = 0; i < 6; i++) { const cn = makeCan(); cn.scale.setScalar(1.1); cn.position.set(0.4 + i * 0.22, 0.95 + 0.12, 1.5); shop.add(cn); const cn2 = makeCan(); cn2.scale.setScalar(1.1); cn2.position.set(0.4 + i * 0.22, 1.4 + 0.12, 1.5); shop.add(cn2); }
  for (let i = 0; i < 9; i++) { const cu = makeCup(); cu.scale.setScalar(0.82); cu.position.set(-0.5 + (i % 5) * 0.34 + (i > 4 ? 0.15 : 0), 1.85 + 0.13 * 0.82 + (i > 4 ? 0.22 : 0), 1.5); shop.add(cu); }
  const sg = sign('🍜 은이네 슈퍼\n돗자리 · 콜라 · 컵라면', { w: 3.2, h: 0.95, bg: '#fff1d0', fg: '#b3261e', font: 'bold 50px "Malgun Gothic",sans-serif', post: false, shop: true });
  sg.position.set(0, 3.25, -2.0); sg.rotation.y = Math.PI; shop.add(sg);
  // 주인(안쪽에 서 있음)
  const vendor = createAnimal({ fur: 0xc9a77a }); vendor.setAccessory('hat', true); vendor.setAccessory('vest', false);
  vendor.root.position.set(0.6, 0.14, 0.25); vendor.root.rotation.y = Math.PI; shop.add(vendor.root);
  root.add(shop);
  world.boxes.push({ minx: SHOP.x - 2.9, maxx: SHOP.x + 2.9, minz: SHOP.z - 1.7, maxz: SHOP.z + 1.9 });
  const counterPt = { x: SHOP.x, z: SHOP.z - 2.7 };

  // ───────── 플라스틱 식탁 + 파라솔 + 의자 ─────────
  const parasolColors = [0xe5312f, 0x2f6fe5, 0xf7f7f2, 0xffd21f];
  const chairColors = [0xffffff, 0xe5312f, 0x2f6fe5, 0xffd21f];
  const tables = [], chairs = [];
  [[SHOP.x + 8.4, SHOP.z - 1.6], [SHOP.x + 12.8, SHOP.z - 1.6], [SHOP.x + 8.4, SHOP.z + 3.0], [SHOP.x + 12.8, SHOP.z + 3.0]].forEach(([tx, tz], ti) => {
    const g = new THREE.Group(); g.position.set(tx, gy(tx, tz), tz);
    g.add(cyl(0.64, 0.64, 0.05, plastic, 0, 0.71, 0, 28), cyl(0.07, 0.09, 0.7, plastic, 0, 0.36, 0, 10), cyl(0.34, 0.38, 0.05, plastic, 0, 0.03, 0, 18));
    g.add(cyl(0.032, 0.032, 2.3, std(0xd9d4c6, { roughness: 0.4 }), 0, 1.15, 0, 8));     // 식탁 구멍에 꽂은 파라솔 기둥
    const pm = std(parasolColors[ti], { roughness: 0.7, side: THREE.DoubleSide, emissive: parasolColors[ti], emissiveIntensity: ti === 2 ? 0.18 : 0.05 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.55, 16, 1, true), pm); cone.position.y = 2.15; g.add(cone);
    g.add(cyl(0.05, 0.05, 0.12, std(0xd9d4c6), 0, 2.46, 0, 8));
    root.add(g);
    circles.push({ x: tx, z: tz, r: 0.72 });
    tables.push({ x: tx, z: tz });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2 + (ti % 2) * 0.35;
      const cx = tx + Math.sin(a) * 1.05, cz = tz + Math.cos(a) * 1.05, yaw = Math.atan2(tx - cx, tz - cz);
      const ch = new THREE.Group(); ch.position.set(cx, gy(cx, cz), cz); ch.rotation.y = yaw;
      const cm = std(chairColors[(ti + k) % 4], { roughness: 0.45, emissive: chairColors[(ti + k) % 4], emissiveIntensity: 0.08 });
      ch.add(box(0.42, 0.045, 0.42, cm, 0, 0.43, 0), box(0.42, 0.34, 0.04, cm, 0, 0.64, -0.2));
      for (const lx of [-0.17, 0.17]) for (const lz of [-0.17, 0.17]) ch.add(cyl(0.018, 0.015, 0.42, cm, lx, 0.21, lz, 6));
      root.add(ch);
      chairs.push({ kind: 'pchair', x: cx, z: cz, y: gy(cx, cz) + 0.43 - 0.1, yaw, ax: cx + Math.sin(a) * 0.75, az: cz + Math.cos(a) * 0.75, table: ti, npc: null, dead: false });
    }
  });

  // ───────── 돗자리 (빌려서 펼침) ─────────
  const inv = { rolled: null, mat: null, cola: 0, cups: 0, cur: null, shrimp: 0 };   // cur: 먹다 만 컵 {noodles, broth}
  let matObj = null;
  function slotsFor(kind, cx, cz, yaw) {
    const K = MAT_KINDS[kind], n = K.max, out = [];
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (let i = 0; i < n; i++) {
      let lx, lz;
      if (n === 2) { lx = i ? 0.42 : -0.42; lz = 0; }
      else { const a = (i / n) * Math.PI * 2 + Math.PI / n; lx = Math.sin(a) * K.w * (n === 5 ? 0.29 : 0.31); lz = Math.cos(a) * K.d * (n === 5 ? 0.27 : 0.28); }
      const x = cx + lx * cos + lz * sin, z = cz - lx * sin + lz * cos;
      const face = n === 2 ? (i ? Math.PI / 2 : -Math.PI / 2) + yaw : Math.atan2(cx - x, cz - z);
      out.push({ kind: 'mat', x, z, y: gy(cx, cz) + 0.03 - 0.12, yaw: face, ax: x + (x - cx) * 0.5 + 0.0, az: z + (z - cz) * 0.5 + (n === 2 ? 0.7 : 0), npc: null, dead: false });
    }
    return out;
  }
  function spreadMat() {
    const kind = inv.rolled; if (!kind) return;
    const K = MAT_KINDS[kind];
    const f = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const cx = player.pos.x + f.x * (K.d / 2 + 0.7), cz = player.pos.z + f.z * (K.d / 2 + 0.7);
    if (cz < 4 || cz > 43 || Math.abs(cx) > 84) { toast('여기에는 펼칠 수 없어요. 모래사장에서 펼쳐 주세요', 2200); return; }
    if (inMiniZone(cx, cz, 0) || (cx > SHOP.x - 4 && cx < SHOP.x + 16 && cz > SHOP.z - 6 && cz < SHOP.z + 6)) { toast('이곳은 비워 둬야 해요. 다른 자리에 펼쳐 주세요', 2200); return; }
    const m = makeMatMesh(kind);
    m.position.set(cx, gy(cx, cz) + 0.02, cz); m.rotation.y = 0;
    root.add(m);
    const slots = slotsFor(kind, cx, cz, 0);
    matObj = { kind, mesh: m, slots, until: Date.now() + MAT_MS, die: 0, cx, cz };
    inv.rolled = null; inv.mat = matObj;
    sound.pickup?.(); fx.sparkle(new THREE.Vector3(cx, 0.3, cz), new THREE.Color(0xffffff), 10);
    toast(`🧺 ${kind} 돗자리를 펼쳤어요! 최대 ${K.max}명 · 10분 (앉으려면 E)`, 3200);
  }
  function removeMat() {
    if (!matObj) return;
    for (const s of matObj.slots) s.dead = true;
    root.remove(matObj.mesh); matObj.mesh.geometry.dispose();
    matObj = null; inv.mat = null;
    toast('🧺 돗자리 대여 시간이 끝났어요', 2600);
  }

  // ───────── 먹기/마시기 ─────────
  const slot = avatar.eatSlot, ud = slot.userData;
  ud.cup = makeCup(); ud.sticks = makeSticks(); ud.can = makeCan();
  ud.strand = ud.sticks.userData.strand;
  for (const o of [ud.cup, ud.sticks, ud.can]) { o.visible = false; slot.add(o); }
  // 김
  const steam = [];
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false })); s.visible = false; slot.add(s); steam.push(s); }
  const eat = { on: false, act: null, k: 0, kind: null };   // act: 진행 중 동작 {kind, t, dur, done}
  const eatSeat = () => { const s = player.rest?.spot; return s && (s.kind === 'mat' || s.kind === 'pchair') ? s : null; };

  function startEating() {
    if (!eatSeat()) return;
    if (!inv.cur) { if (inv.cups <= 0) return; inv.cups--; inv.cur = { noodles: 6, broth: 3, bf: 1 }; sound.pickup?.(); toast('🍜 컵라면 뚜껑을 열었어요!  E: 🥢 면 먹기 · F: 🥣 국물 마시기', 3600); }
    eat.on = true; eat.act = null;
    ud.cup.visible = true; ud.sticks.visible = true; ud.can.visible = false;
    refreshCup();
  }
  function stopEating() { eat.on = false; eat.act = null; ud.cup.visible = false; ud.sticks.visible = false; ud.can.visible = false; for (const s of steam) s.visible = false; }
  function refreshCup() {
    const c = inv.cur; if (!c) return;
    ud.cup.userData.setLevel(c.noodles, c.bf);
  }
  function act(kind) {
    if (eat.act) return;
    if (kind === 'noodle') { if (!inv.cur || inv.cur.noodles <= 0) { toast('면은 다 먹었어요. 국물을 마셔요! (F)', 1600); return; } eat.act = { kind, t: 0, dur: 1.25, done: false }; setTimeout(() => sound.slurp?.(), 350); }
    else if (kind === 'sip') { if (!inv.cur || inv.cur.broth <= 0) { toast('국물도 다 마셨어요. 면을 먹어요! (E)', 1600); return; } eat.act = { kind, t: 0, dur: 1.7, done: false }; setTimeout(() => sound.gulp?.(), 450); }
    else if (kind === 'cola') { eat.act = { kind, t: 0, dur: 1.9, done: false }; ud.can.visible = true; setTimeout(() => sound.gulp?.(), 450); }
  }
  function finishAct() {
    const a = eat.act; if (!a) return;
    if (a.kind === 'noodle') { inv.cur.noodles--; inv.cur.bf = Math.max(0.12, inv.cur.bf - 0.05); sound.pickup?.(); }   // 면을 먹으면 국물도 조금 줄어요
    else if (a.kind === 'sip') { const b0 = inv.cur.broth; inv.cur.broth--; inv.cur.bf = b0 > 1 ? inv.cur.bf * (b0 - 1) / b0 : 0; sound.splash?.(0.12); }   // 국물을 마셔야 텅 비어요
    else if (a.kind === 'cola') { inv.cola--; sound.pickup?.(); }
  }
  function updateEat(dt, time) {
    // 앉아 있지 않으면 컵을 내려놓음(먹던 컵은 보관)
    if (eat.on && !eatSeat()) stopEating();
    if (eat.act) {
      const a = eat.act; a.t += dt;
      if (!a.kah && (a.kind === 'sip' || a.kind === 'cola') && a.t >= a.dur * 0.78) { a.kah = true; sound.kah?.(); }
      if (!a.done && a.t >= a.dur * 0.5) { a.done = true; finishAct(); refreshCup(); }
      if (a.t >= a.dur) {
        const kind = a.kind; eat.act = null;
        if (kind === 'cola') { ud.can.visible = false; toast('🥤 캬~ 시원해요!', 1400); }
        else if (inv.cur && inv.cur.noodles <= 0 && inv.cur.broth <= 0) {
          fx.sparkle(new THREE.Vector3(player.pos.x, 0.9, player.pos.z), new THREE.Color(0xffe3a0), 14); sound.ding?.();
          inv.cur = null; stopEating(); toast('🍜 잘 먹었습니다! 컵이 사라졌어요', 2400);
        }
      }
    }
    // 콜라 마시는 중에는 소품만 보임
    const showSteam = eat.on && inv.cur && (inv.cur.noodles > 0 || inv.cur.broth > 0);
    steam.forEach((s, i) => { s.visible = showSteam && !(eat.act && eat.act.kind === 'sip'); const p = ((time * 0.6 + i / 3) % 1); s.position.set(Math.sin(time * 2 + i * 2) * 0.03, 0.5 + p * 0.28, 0.5); s.material.opacity = 0.35 * (1 - p); s.scale.setScalar(0.8 + p); });
  }
  const placeOf = () => { const k = player.rest?.spot?.kind; return k === 'pchair' ? 1 : k === 'mat' ? 2 : 0; };   // 컵 위치: 1 식탁 위 · 2 돗자리 바닥
  const eatState = () => {
    if (eat.act) return { kind: eat.act.kind, k: Math.min(1, eat.act.t / eat.act.dur), place: placeOf() };
    if (eat.on) return { kind: 'hold', k: 0, place: placeOf() };
    return null;
  };

  // ───────── 가게 메뉴(광고 보고 받기) ─────────
  const shopEl = document.getElementById('shop');
  let shopBusy = false;
  const ITEMS = [
    { id: 'matS', icon: '🧺', name: '돗자리 S', desc: '최대 2명 · 10분 대여', kind: 'S' },
    { id: 'matM', icon: '🧺', name: '돗자리 M', desc: '최대 5명 · 10분 대여', kind: 'M' },
    { id: 'matL', icon: '🧺', name: '돗자리 L', desc: '최대 10명 · 10분 대여', kind: 'L' },
    { id: 'cola', icon: '🥤', name: '콜라', desc: '시원하게 한 캔' },
    { id: 'cup', icon: '🍜', name: '컵라면', desc: '돗자리나 식탁에 앉아서 먹어요' },
    { id: 'shrimp', icon: '🦐', name: '새우과자', desc: '10개 · 들고 있으면 갈매기가 노려요' }
  ];
  function closeShop() { shopEl.hidden = true; setLock(false); }
  function openShop() {
    setLock(true);
    const list = shopEl.querySelector('#shop-list'); list.textContent = '';
    for (const it of ITEMS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rent-item';
      const isMat = !!it.kind, have = isMat ? (inv.rolled || inv.mat) : 0;
      let st = '광고 보고 받기';
      if (isMat && have) st = '이미 빌렸어요';
      else if (it.id === 'cola' && inv.cola) st = `보유 ${inv.cola} · 하나 더`;
      else if (it.id === 'shrimp' && inv.shrimp) st = `보유 ${inv.shrimp} · 더 받기`;
      else if (it.id === 'cup' && (inv.cups || inv.cur)) st = `보유 ${inv.cups + (inv.cur ? 1 : 0)} · 하나 더`;
      b.classList.toggle('on', !!have);
      b.innerHTML = `<span class="ic">${it.icon}</span><span><b>${it.name}</b><small>${it.desc}</small></span><span class="st">${st}</span>`;
      b.addEventListener('click', () => buy(it));
      list.append(b);
    }
    shopEl.hidden = false; list.querySelector('button')?.focus();
  }
  async function buy(it) {
    if (shopBusy) return;
    if (it.kind && (inv.rolled || inv.mat)) { toast('돗자리는 한 번에 하나만 빌릴 수 있어요', 1800); return; }
    shopBusy = true; shopEl.hidden = true;
    const ok = await showRewardedAd({ seconds: 5, label: `${it.icon} ${it.name} 받기` });
    shopBusy = false; setLock(false);
    if (!ok) { toast('광고를 끝까지 보면 받을 수 있어요', 1800); return; }
    sound.ding?.();
    if (it.kind) { inv.rolled = it.kind; toast(`🧺 ${it.kind} 돗자리를 받았어요! 모래사장에서 펼쳐 보세요 (펼치면 10분)`, 3600); }
    else if (it.id === 'shrimp') { inv.shrimp += 10; toast('🦐 새우과자 10개를 받았어요! 하나 들어 보세요 (갈매기 조심!)', 3400); }
    else if (it.id === 'cola') { inv.cola++; toast('🥤 콜라를 받았어요! (아무 데서나 마실 수 있어요)', 2800); }
    else { inv.cups++; toast('🍜 컵라면을 샀어요! 돗자리나 식탁에 앉아서 먹어요', 3400); }
  }
  shopEl.querySelector('.shop-close').addEventListener('click', closeShop);
  shopEl.addEventListener('click', (e) => { if (e.target === shopEl) closeShop(); });

  // ───────── 칩/패널 ─────────
  const chips = document.getElementById('chips');
  const chipEl = { mat: null, cola: null, cup: null };
  for (const k of Object.keys(chipEl)) { const d = document.createElement('div'); d.className = 'chip item ico'; d.hidden = true; chips.append(d); chipEl[k] = d; }
  const panel = document.createElement('div'); panel.id = 'eatpanel'; panel.hidden = true;
  panel.innerHTML = `<div class="ep-btns"><button type="button" class="ep-n primary">면 먹기 <kbd>E</kbd></button><button type="button" class="ep-b primary">국물 <kbd>F</kbd></button></div>
    <button type="button" class="ep-x subtle">그만 먹기</button>`;
  document.body.append(panel);
  panel.querySelector('.ep-n').addEventListener('click', () => act('noodle'));
  panel.querySelector('.ep-b').addEventListener('click', () => act('sip'));
  panel.querySelector('.ep-x').addEventListener('click', () => stopEating());
  const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  let chipTick = 0;
  function renderChips(dt) {
    chipTick -= dt; if (chipTick > 0) return; chipTick = 0.25;
    const m = chipEl.mat;
    if (inv.mat) { m.hidden = false; m.textContent = '🧺'; m.title = `${inv.mat.kind} 돗자리 ${fmt(Math.max(0, inv.mat.until - Date.now()))}`; }
    else if (inv.rolled) { m.hidden = false; m.textContent = '🧺'; m.title = `${inv.rolled} 돗자리 (펼치기 E)`; }
    else m.hidden = true;
    chipEl.cola.hidden = !inv.cola; chipEl.cola.textContent = '🥤'; chipEl.cola.title = `콜라 ×${inv.cola}`;
    const nCup = inv.cups + (inv.cur ? 1 : 0);
    chipEl.cup.hidden = !nCup; chipEl.cup.textContent = '🍜'; chipEl.cup.title = `컵라면 ×${nCup}`;
    panel.hidden = !eat.on;
  }

  // ───────── 새우과자 + 갈매기 도둑 ─────────
  const snack = { held: false, mesh: null, wait: 0, eatT: 0 };
  const thief = { st: 'none', g: null, t: 0, stick: null, landed: false, why: '' };
  const startle = { t: 0 };
  const hv = new THREE.Vector3(), hv2 = new THREE.Vector3();
  function holdSnack() {
    if (snack.held || inv.shrimp <= 0) return;
    snack.held = true; snack.wait = 3.5 + Math.random() * 4.5;
    if (!snack.mesh) { snack.mesh = makeShrimpStick(); snack.mesh.position.set(0, -0.16, 0.0); snack.mesh.rotation.set(0, 0, Math.PI / 2); snack.mesh.scale.setScalar(2.2); }
    if (!snack.bag) { snack.bag = makeSnackBag(); snack.bag.position.set(0, -0.1, 0.07); snack.bag.rotation.set(0, 0.2, 0.15); }
    avatar.leftPaw.add(snack.bag); snack.bag.visible = true;
    snack.mesh.position.set(0, -0.16, 0.0); snack.mesh.rotation.set(0, 0, Math.PI / 2); snack.mesh.scale.setScalar(2.2);   // 갈매기가 물고 갔던 뒤에도 손에 다시 쥐도록 매번 초기화
    avatar.rightPaw.add(snack.mesh); snack.mesh.visible = true; sound.pickup?.();
  }
  function eatSnack() {
    if (!snack.held || snack.eatT > 0) return;
    snack.eatT = 1.6; sound.pickup?.();
  }
  function gullMissed(why) {   // 오는 도중 과자가 없어졌어요: 끊기지 않고 사용자 앞에 사뿐히 내려앉아 빤히 쳐다보다가 날아가요
    if (why === 'steal' || thief.st !== 'in' || !thief.g) return;
    thief.st = 'land'; thief.t = 0; thief.landed = false; thief.why = why;
  }
  function putSnack(why) { snack.eatT = 0; snack.held = false; snack.mesh?.removeFromParent(); snack.bag?.removeFromParent(); gullMissed(why); }
  function startThief() {
    if (!thief.g) { thief.g = makeGull(); thief.g.scale.setScalar(1.7); world.group.add(thief.g); }
    const a = Math.random() * Math.PI * 2;
    thief.g.position.set(player.pos.x + Math.cos(a) * 36, 15, player.pos.z + Math.sin(a) * 36);
    thief.g.visible = true; thief.st = 'in'; thief.t = 0; thief.dir = new THREE.Vector3();
    sound.gull?.();
  }
  function snackStep(dt, time) {
    if (snack.held && snack.eatT > 0) {
      snack.eatT -= dt; const k = 1 - Math.max(0, snack.eatT) / 1.6;
      snack.mesh.scale.setScalar(2.2 * (1 - 0.9 * k)); if (Math.random() < dt * 5) sound.hit?.(0.12);
      if (snack.eatT <= 0) { const st = snack.mesh; st.scale.setScalar(2.2); putSnack('eat'); inv.shrimp = Math.max(0, inv.shrimp - 1); toast('냠냠! 바삭바삭 새우과자', 2400); sound.ding?.(); }
    }
    if (snack.held && !isNight() && thief.st === 'none') { snack.wait -= dt; if (snack.wait <= 0) startThief(); }
    const g = thief.g; if (!g || thief.st === 'none') return;
    thief.t += dt; const u = g.userData;
    if (thief.st === 'in') {
      avatar.rightPaw.getWorldPosition(hv); hv.y += 0.25;
      hv2.copy(hv).sub(g.position); const d = hv2.length();
      const near = Math.min(1, d / 18), sp = 9 + 8 * near;
      hv2.normalize(); g.position.addScaledVector(hv2, Math.min(d, sp * dt)); thief.dir.copy(hv2);
      g.rotation.y = Math.atan2(hv2.x, hv2.z); g.rotation.x = -Math.asin(THREE.MathUtils.clamp(hv2.y, -0.8, 0.8)) * 0.8;
      flapGull(g, time * 12, 0.7); u.neck.rotation.x = 0.25;
      if (d < 0.75 && snack.held) {                                      // 낚아채기! (먹는 중이어도 다 못 먹었으면 뺏겨요)
        const wasEating = snack.eatT > 0; const st = snack.mesh.clone(); putSnack('steal'); inv.shrimp = Math.max(0, inv.shrimp - 1);   // 갈매기는 복제한 과자를 물고 가요 (손의 과자는 그대로 다시 쓸 수 있게)
        const bp = u.beakPos; st.position.set(bp.x, bp.y - 0.03, bp.z - 0.06); st.rotation.set(0, Math.PI / 2, 0); st.scale.setScalar(1.0); u.body.add(st); thief.stick = st;
        thief.st = 'out'; thief.t = 0; thief.dir.set(Math.sin(g.rotation.y) * 0.6, 0.8, Math.cos(g.rotation.y) * 0.6).normalize();
        if (wasEating) { startle.t = 0.9; player.vy = 3.6; player.onGround = false; avatar.say?.('으악!', 1.6); }   // 놀라서 깡충!
        toast(wasEating ? '🐦 으앗! 먹던 새우과자를 낚아채 갔어요!' : `🐦 갈매기가 새우과자를 낚아채 갔어요! (남은 과자 ${inv.shrimp}개)`, 2800); sound.whoosh?.(); sound.gull?.(); fx.sparkle(hv.clone(), new THREE.Color(0xffffff), 8);
      }
      if (thief.t > 25) { thief.st = 'out'; thief.t = 0; }
    } else if (thief.st === 'land') {
      const fx0 = Math.sin(player.yaw), fz0 = Math.cos(player.yaw);
      const tx = player.pos.x + fx0 * 1.5, tz = player.pos.z + fz0 * 1.5, ty = heightAt(tx, tz) + 0.42;
      if (!thief.landed) {
        hv2.set(tx - g.position.x, ty - g.position.y, tz - g.position.z); const d = hv2.length();
        hv2.normalize(); const sp = Math.max(1.6, Math.min(9, d * 1.6));            // 가까워질수록 천천히 (사뿐히)
        g.position.addScaledVector(hv2, Math.min(d, sp * dt));
        g.rotation.y = Math.atan2(hv2.x, hv2.z); g.rotation.x = d > 1.2 ? -Math.asin(THREE.MathUtils.clamp(hv2.y, -0.7, 0.7)) * 0.6 : 0.25;   // 착지 직전엔 코를 들어요
        flapGull(g, time * 14, 0.8); u.neck.rotation.x = 0.1; u.legs.visible = true;
        if (d < 0.08) { thief.landed = true; thief.t = 0; sound.gull?.(); }
      } else {
        g.position.set(tx, ty, tz); g.rotation.x = 0;
        g.rotation.y = Math.atan2(player.pos.x - tx, player.pos.z - tz);              // 사용자를 쳐다봐요
        foldGull(g);                                                                // 날개 접기
        u.neck.rotation.z = Math.sin(thief.t * 2.2) * 0.22; u.neck.rotation.x = 0.05 + Math.max(0, Math.sin(thief.t * 5)) * 0.12;   // 갸웃갸웃
        if (thief.t > 2.4) {                                                           // 다시 날아가요
          thief.st = 'out'; thief.t = 0; u.neck.rotation.z = 0; sound.gull?.();
          const ax = tx - player.pos.x, az = tz - player.pos.z, al = Math.hypot(ax, az) || 1;
          thief.dir.set(ax / al * 0.6, 0.85, az / al * 0.6).normalize();
          toast(thief.why === 'eat' ? '🐦 갈매기가 한발 늦었어요… 과자는 이미 뱃속에!' : '🐦 갈매기가 빈손인 걸 보고 날아갔어요', 2400);
        }
      }
    } else {
      g.position.addScaledVector(thief.dir, 12 * dt); thief.dir.y = Math.min(0.9, thief.dir.y + dt * 0.1);
      g.rotation.y = Math.atan2(thief.dir.x, thief.dir.z); g.rotation.x = -0.35;
      flapGull(g, time * 11, 0.65); u.neck.rotation.x = 0;
      if (thief.t > 4.5) { g.visible = false; thief.st = 'none'; if (thief.stick) { thief.stick.removeFromParent(); thief.stick = null; } g.rotation.x = 0; }
    }
  }
  function update(dt, time) {
    if (startle.t > 0) startle.t -= dt;
    snackStep(dt, time);
    // 돗자리 시간
    if (matObj) {
      if (Date.now() >= matObj.until) {
        matObj.die += dt * 2.2; matObj.mesh.scale.setScalar(Math.max(0.01, 1 - matObj.die));
        if (matObj.die >= 1) { if (player.rest?.spot?.kind === 'mat') player.rest = null; removeMat(); }
        else for (const s of matObj.slots) s.dead = true;
      } else if (matObj.until - Date.now() < 60000 && !matObj.warned) { matObj.warned = true; toast('🧺 돗자리 대여 시간이 1분 남았어요', 2400); }
    }
    if (player.rest?.spot?.dead) player.rest = null;
    updateEat(dt, time);
    vendor.update(dt, { mode: 'idle', speed: 0, t: time });
    renderChips(dt);
  }

  // ───────── 상호작용 / 입력 ─────────
  function cands(px, pz, night, busy) {
    const out = [];
    // 가게 카운터
    const dc = Math.hypot(px - counterPt.x, pz - counterPt.z);
    if (dc < 4.4 && !player.rest) out.push({ score: dc / 4.4 * 0.45, label: night ? '가게는 낮에만 열어요 (06–19시)' : '슈퍼 구경하기', enabled: !night, run: openShop });
    // 돗자리 펼치기
    if (inv.rolled && !player.rest) out.push({ score: 0.8, label: `🧺 ${inv.rolled} 돗자리 펼치기 (최대 ${MAT_KINDS[inv.rolled].max}명 · 10분)`, enabled: !busy, run: spreadMat });
    // 앉기: 돗자리 / 플라스틱 의자
    if (!player.rest) {
      const seats = [...(matObj ? matObj.slots : []), ...chairs, ...(world.fixedSeats || [])].filter((s) => !s.npc && !s.dead);
      let best = null, bd = 1.7;
      for (const s of seats) { const d = Math.hypot(px - s.x, pz - s.z); if (d < bd) { bd = d; best = s; } }
      if (best) out.push({ score: bd / 1.7 * 0.4, label: best.kind === 'mat' ? '🧺 돗자리에 앉기' : best.kind === 'swing' ? '🪢 흔들그네에 앉기' : best.kind === 'pbench' ? '🪑 벤치에 앉기' : '🪑 의자에 앉기', enabled: !busy, run: () => sit(best) });
      else if (matObj) { const dm = Math.hypot(px - matObj.cx, pz - matObj.cz); if (dm < Math.max(matObj.mesh.geometry.parameters.width, 3) && !matObj.slots.some((s) => !s.npc && !s.dead)) out.push({ score: 0.5, label: '🧺 돗자리가 가득 찼어요', enabled: false, run: () => {} }); }
    }
    // 컵라면 먹기: 돗자리/식탁 의자에 앉은 뒤
    const es = eatSeat();
    if (es && !eat.on && (inv.cups > 0 || inv.cur)) out.push({ score: -0.6, label: inv.cur ? '🍜 컵라면 이어서 먹기' : '🍜 컵라면 먹기', enabled: true, run: startEating });
    else if (!es && (inv.cups > 0 || inv.cur) && !player.rest) { const dtbl = Math.min(...tables.map((t) => Math.hypot(px - t.x, pz - t.z)), 99); if (dtbl < 2.6) out.push({ score: 0.55, label: '🍜 컵라면은 의자나 돗자리에 앉아서 먹어요', enabled: false, run: () => {} }); }
    // 새우과자 들기 / 내려놓기
    if (snack.held) { out.push({ score: 0.93, label: snack.eatT > 0 ? '냠냠…' : '🦐 새우과자 먹기', enabled: snack.eatT <= 0, run: eatSnack }); out.push({ score: 0.94, label: '🦐 새우과자 내려놓기', enabled: snack.eatT <= 0, run: () => putSnack('put') }); }
    else if (inv.shrimp > 0 && !eat.on) out.push({ score: 0.95, label: `🦐 새우과자 들기 (${inv.shrimp}개)`, enabled: !busy || !!player.rest, run: holdSnack });
    // 콜라 마시기(어디서나)
    if (inv.cola > 0 && !eat.act && !eat.on) out.push({ score: 0.97, label: '🥤 콜라 마시기', enabled: !busy || !!player.rest, run: () => { act('cola'); } });
    return out;
  }
  function key(code, repeat) {
    if (!eat.on) return false;
    if (code === 'KeyE' || code === 'Enter' || code === 'Digit1') { if (!repeat) act('noodle'); return true; }
    if (code === 'KeyF' || code === 'Digit2') { if (!repeat) act('sip'); return true; }
    if (code === 'Escape') { stopEating(); return true; }
    return false;
  }
  // 앉기 어렵거나 NPC 가 쓰는 모든 자리(의자 + 펼친 돗자리 칸)
  world.extraSeats = () => [...chairs, ...(world.fixedSeats || []), ...(matObj && !matObj.die ? matObj.slots : [])];
  world.shop = { x: SHOP.x, z: SHOP.z, chairs, tables };
  update(0.016, 0);
  function cancelCola() { if (eat.act && eat.act.kind === 'cola') { eat.act = null; ud.can.visible = false; } }
  return { update, cands, key, eatState, cancelCola, get eating() { return eat.on; }, get snackHeld() { return snack.held; }, get snackEating() { return snack.eatT > 0; }, get startled() { return startle.t > 0; },
    // 다른 접속자에게 보낼 내 갈매기 상태: [x,y,z,yaw,코드] 코드 1 접근, 2 착지 중, 3 앉아 쳐다봄, 4 떠남, 5 과자 물고 떠남
    gullState() { const g = thief.g; if (!g || !g.visible || thief.st === 'none') return 0; const p = g.position, st = thief.st; return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +g.rotation.y.toFixed(2), st === 'in' ? 1 : st === 'land' ? (thief.landed ? 3 : 2) : (thief.stick ? 5 : 4)]; }, debugThief() { return { st: thief.st, landed: thief.landed, d: thief.g && thief.st === 'in' ? Math.hypot(thief.g.position.x - player.pos.x, thief.g.position.z - player.pos.z) : null, y: thief.g?.position.y }; }, debugSnack() { snack.wait = 0.1; }, get colaActive() { return !!(eat.act && eat.act.kind === 'cola'); }, inv, seats: () => world.extraSeats(), openShop, spreadMat, startEating, act };
}
