// 해수욕장의 소품들: 코트, 대여소, 모닥불, 발사대, 부표, 야자수, 가로등, 갈매기, 게, 비치볼, 비치체어/타올
import * as THREE from 'three';
import { heightAt, SWIM_FREE, SWIM_TUBE } from './terrain.js';
import { SHAPES, genPoints, iconCanvas } from './shapes.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const PLACES = {
  court: { cx: 30, cz: 18, w: 16, d: 9 },       // 네트는 x = cx 에 z 방향으로 놓임
  hut: { x: 20, z: 38 },
  fire: { x: -14, z: 30 },
  launcher: { x: -8, z: 8 },
  tower: { x: 56, z: 12 },
  spawn: { x: 0, z: 22 }
};

// 미니게임 구역: 비치체어/타올/조개/공 같은 것이 들어오지 않도록 비워 둠
export const PHOTO = { x: -42, z: 5 };   // 포토존(하트 구조물) 중심
export const MINI_ZONES = [{ x: 7, z: 41, r: 8 }, { x: 46, z: 38, r: 11 }, { x: -59, z: 21, r: 20 }, { x: PHOTO.x, z: PHOTO.z + 3, r: 9 }, { x: 47, z: 5, r: 9 }, { x: -27, z: 39, r: 14 }, { x: -31, z: 9, r: 6 }, { x: -51.5, z: 47, r: 7 }, { x: 66, z: 30, r: 11 }];
export const inMiniZone = (x, z, m = 0) => MINI_ZONES.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + m);

export const SPOT_COLORS = [0xff5d73, 0xffb703, 0x06d6a0, 0x118ab2, 0xc77dff, 0xff8fab, 0xf77f00, 0x4cc9f0, 0x80ed99, 0xef476f];

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const MAT = {
  wood: std(0x8a5a35), woodDark: std(0x5a3a22), white: std(0xf4f1ea), pole: std(0xd9d4c6, { roughness: 0.5 }),
  yellow: std(0xffd21f, { roughness: 0.4 }), red: std(0xe5484d), rope: std(0xefe6d0), stone: std(0x8d8a84, { roughness: 1 }),
  leaf: std(0x3f8f4a, { side: THREE.DoubleSide }), trunk: std(0x9c7a52), metal: std(0x55575c, { metalness: 0.6, roughness: 0.4 })
};

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  return m;
}

function textTexture(text, w, h, bg, fg, font = 'bold 54px "Malgun Gothic","Noto Sans KR",sans-serif', border = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = border; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font;
  const lines = text.split('\n');
  const lh = h / (lines.length + 1);
  lines.forEach((ln, i) => {
    // 글자가 판에 맞도록 폭에 따라 글꼴 크기를 줄임
    let size = parseInt(/(\d+)px/.exec(font)[1], 10);
    const fam = font.replace(/\d+px/, '{S}px');
    g.font = fam.replace('{S}', size);
    while (g.measureText(ln).width > w - 56 && size > 16) { size -= 2; g.font = fam.replace('{S}', size); }
    g.fillText(ln, w / 2, lh * (i + 1));
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const SHOP_SIGNS = [];   // 밤에 불이 꺼지는 가게·대여소 간판 재질
export function sign(text, { w = 2.2, h = 1.0, bg = '#17395c', fg = '#ffffff', font, post = true, shop = false } = {}) {
  const g = new THREE.Group();
  const tex = textTexture(text, 512, Math.round(512 * h / w), bg, fg, font);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
  if (shop) SHOP_SIGNS.push(face.material);
  face.position.z = 0.04;
  const back = box(w + 0.1, h + 0.1, 0.06, MAT.woodDark);
  // 앞뒤 양면에 같은 글자를 씀
  const face2 = new THREE.Mesh(face.geometry, face.material);
  face2.position.z = -0.04; face2.rotation.y = Math.PI;
  g.add(back, face, face2);
  if (post) {
    g.add(cyl(0.05, 0.05, 1.4, MAT.woodDark, -w / 2 + 0.2, -h / 2 - 0.5, -0.02), cyl(0.05, 0.05, 1.4, MAT.woodDark, w / 2 - 0.2, -h / 2 - 0.5, -0.02));
  }
  g.userData.face = face;
  return g;
}

// ── 비치볼 ──
function ballTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const cols = [pick(['#ff4d6d', '#ff5d73']), '#ffffff', '#ffd23f', '#ffffff', '#3a86ff', '#ffffff'];
  const n = 6;
  for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect((i * 512) / n, 0, 512 / n + 1, 256); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function createBeachBall(radius = 0.32) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.45 }));
  m.userData.radius = radius;
  return m;
}

// ── 비치체어 / 비치타올 (사람마다 하나씩 생기는 '내 자리') ──
export function createSpot(kind, color, withUmbrella = true) {
  const g = new THREE.Group();
  const fabric = std(color, { roughness: 0.9 });
  const white = MAT.white;
  if (kind === 'chair') {
    // 낮고 뒤로 젖혀진 접이식 비치체어: 알루미늄 프레임 + 줄무늬 캔버스 시트 + 나무 팔걸이
    const alu = std(0xcfd3d8, { roughness: 0.35, metalness: 0.5 });
    const wood = std(0xb07a46, { roughness: 0.7 });
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const tube = (p1, p2, r, mat) => {
      const d = p2.clone().sub(p1), len = d.length();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
      m.position.copy(p1).add(p2).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      return m;
    };
    const stripeTex = (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.fillRect(0, 0, 64, 128);
      x.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) x.fillRect(0, 10 + i * 32, 64, 12);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    })();
    const canvasMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.95 });
    const slab = (p1, p2, w, th) => {
      const d = p2.clone().sub(p1), len = d.length();
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, th, len), canvasMat);
      m.position.copy(p1).add(p2).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(V(0, 0, 1), d.normalize());
      return m;
    };
    // 앞(+z)이 바라보는 쪽. 좌석 앞모서리 → 엉덩이 → 등받이 위
    const F = V(0, 0.34, 0.36), H = V(0, 0.20, -0.12), T = V(0, 0.80, -0.56);
    g.add(slab(F, H, 0.56, 0.03), slab(H, T, 0.56, 0.03));
    // 헤드 쿠션
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.18), MAT.white);
    pillow.position.set(0, 0.7, -0.48); pillow.quaternion.setFromUnitVectors(V(0, 0, 1), T.clone().sub(H).normalize());
    pillow.position.add(V(0, 0.045, 0.03));
    g.add(pillow);
    for (const sx of [-0.3, 0.3]) {
      // 좌석 옆 프레임(앞→엉덩이→등받이)
      g.add(tube(V(sx, 0.34, 0.36), V(sx, 0.20, -0.12), 0.017, alu));
      g.add(tube(V(sx, 0.20, -0.12), V(sx, 0.82, -0.58), 0.017, alu));
      // 앞다리 / 뒷다리
      g.add(tube(V(sx, 0.34, 0.36), V(sx, 0.0, 0.5), 0.017, alu));
      g.add(tube(V(sx, 0.20, -0.12), V(sx, 0.0, -0.46), 0.017, alu));
      // 등받이 지지대
      g.add(tube(V(sx, 0.62, -0.42), V(sx, 0.0, -0.46), 0.014, alu));
      // 나무 팔걸이 + 지지 기둥
      g.add(tube(V(sx * 1.08, 0.5, 0.28), V(sx * 1.08, 0.46, -0.22), 0.028, wood));
      g.add(tube(V(sx, 0.34, 0.36), V(sx * 1.08, 0.5, 0.28), 0.014, alu));
      g.add(tube(V(sx, 0.2, -0.12), V(sx * 1.08, 0.46, -0.2), 0.014, alu));
      // 발 끝 받침(모래에 박히지 않게)
      g.add(tube(V(sx, 0.01, 0.5), V(sx, 0.01, 0.38), 0.02, MAT.pole));
    }
    g.add(tube(V(-0.3, 0.34, 0.36), V(0.3, 0.34, 0.36), 0.015, alu));
    g.userData.sit = new THREE.Vector3(0, 0.2, -0.04);
  } else {
    const tex = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256;
      const x = c.getContext('2d');
      x.fillStyle = '#' + new THREE.Color(color).getHexString(); x.fillRect(0, 0, 128, 256);
      x.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 6; i++) x.fillRect(0, 20 + i * 40, 128, 12);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const towel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.03, 1.9), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    towel.position.y = 0.025;
    g.add(towel);
    g.userData.lie = new THREE.Vector3(0, 0.03, 0.75);   // 발 위치(바다 쪽 = -z 월드)
  }
  if (withUmbrella) {
    const uc = pick(SPOT_COLORS);
    const u = new THREE.Group();
    u.add(cyl(0.03, 0.03, 2.3, MAT.pole, 0, 1.15, 0));
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.55, 12, 1, true), new THREE.MeshStandardMaterial({ color: uc, roughness: 0.8, side: THREE.DoubleSide }));
    canopy.position.y = 2.2;
    const stripe = new THREE.Mesh(new THREE.ConeGeometry(1.36, 0.56, 12, 1, true, 0, Math.PI / 6), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    stripe.position.y = 2.2;
    u.add(canopy, stripe);
    u.position.set(kind === 'chair' ? 0.1 : 0.9, 0, kind === 'chair' ? -0.8 : -0.4);
    u.rotation.z = 0.12;
    g.add(u);
    canopy.material.transparent = true; stripe.material.transparent = true;
    g.userData.umbrella = [canopy.material, stripe.material, u];
  }
  g.userData.kind = kind;
  return g;
}

// ── 야자수 ──
function palm(h = 5 + Math.random() * 2) {
  const g = new THREE.Group();
  const lean = rnd(-0.18, 0.18);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, h, 8), MAT.trunk);
  trunk.position.y = h / 2;
  trunk.rotation.z = lean;
  g.add(trunk);
  const top = new THREE.Group();
  top.position.set(-Math.sin(lean) * h, Math.cos(lean) * h, 0);
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 3.4, 1, 4), MAT.leaf);
    const pos = leaf.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) { const y = pos.getY(k) + 1.7; pos.setZ(k, -0.18 * y * y * 0.3); pos.setX(k, pos.getX(k) * (1 - y / 4)); }
    leaf.geometry.computeVertexNormals();
    leaf.geometry.translate(0, 1.7, 0);
    const a = (i / 9) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.y = a;
    leaf.rotation.x = 1.05 + Math.random() * 0.25;
    holder.add(leaf);
    top.add(holder);
  }
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), std(0x6b4a2a)); c.position.set(rnd(-0.2, 0.2), -0.15, rnd(-0.2, 0.2)); top.add(c); }
  g.add(top);
  g.userData.top = top;
  return g;
}

export function buildWorld(scene, fx) {
  const group = new THREE.Group();
  scene.add(group);
  const circles = [];   // {x,z,r}
  const boxes = [];     // {minx,maxx,minz,maxz}
  const lamps = [];     // 밤에 켜지는 것들
  const nightLights = []; // {light, base}
  const palms = [];
  const placeY = (o, x, z, dy = 0) => { o.position.set(x, heightAt(x, z) + dy, z); return o; };

  // ── 보드워크 + 가로등 ──
  {
    const bw = new THREE.Group();
    const plank = new THREE.MeshStandardMaterial({ color: 0x9a6b42, roughness: 0.9 });
    const len = 190;
    for (let z = 45; z < 49; z += 0.5) bw.add(box(len, 0.1, 0.46, plank, 0, 0, z - 45));
    bw.position.set(0, heightAt(0, 45) + 0.12, 45);
    // 난간
    bw.add(box(len, 0.08, 0.1, MAT.white, 0, 0.9, 4.0));
    bw.add(box(len, 0.06, 0.08, MAT.white, 0, 0.5, 4.0));
    for (let x = -len / 2; x <= len / 2; x += 3) bw.add(box(0.1, 1.0, 0.1, MAT.white, x, 0.45, 4.0));
    group.add(bw);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x4a4a40 });
    const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,230,160,1)'); gr.addColorStop(1, 'rgba(255,230,160,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    for (let x = -84; x <= 84; x += 14) {
      const lamp = new THREE.Group();
      lamp.add(cyl(0.07, 0.1, 4.2, MAT.metal, 0, 2.1, 0));
      lamp.add(box(0.9, 0.05, 0.05, MAT.metal, 0, 4.1, 0));
      const bulbs = [];
      for (const sx of [-0.4, 0.4]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), bulbMat.clone());
        b.position.set(sx, 3.95, 0);
        lamp.add(b);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        s.scale.set(2.6, 2.6, 1);
        s.position.copy(b.position);
        lamp.add(s);
        bulbs.push({ b, s });
      }
      placeY(lamp, x, 44.4, 0.1);
      group.add(lamp);
      lamps.push({ bulbs });
      circles.push({ x, z: 44.4, r: 0.22 });
    }
  }

  // ── 야자수 ──
  for (let i = 0; i < 30; i++) {
    const x = rnd(-86, 86), z = rnd(50, 54);
    const p = palm();
    placeY(p, x, z);
    p.rotation.y = rnd(0, 6.28);
    group.add(p); palms.push(p);
    circles.push({ x, z, r: 0.4 });
  }
  for (let i = 0; i < 8; i++) {   // 해변 가장자리 야자수
    const side = i < 4 ? -1 : 1;
    const x = side * rnd(70, 84), z = rnd(18, 40);
    const p = palm(4.5 + Math.random() * 2);
    placeY(p, x, z); group.add(p); palms.push(p);
    circles.push({ x, z, r: 0.4 });
  }

  // ── 바위 (오른쪽 끝 해안) ──
  for (let i = 0; i < 9; i++) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(0.7, 1.8), 0), MAT.stone);
    const x = rnd(66, 84), z = rnd(-6, 6);
    r.scale.y = rnd(0.55, 0.9);
    placeY(r, x, z, 0.1);
    r.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
    group.add(r);
    circles.push({ x, z, r: 1.1 });
  }

  // ── 부표 줄 (흰색 = 튜브 없이 갈 수 있는 한계, 빨강 = 튜브 한계) ──
  const buoyLines = [];
  function buoyLine(d, color, radius, step) {
    const n = Math.floor(176 / step) + 1;
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(radius, 12, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }), n);
    const stripes = new THREE.InstancedMesh(new THREE.SphereGeometry(radius * 1.02, 12, 8, 0, Math.PI * 2, 0.9, 0.55), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), n);
    const pts = [];
    for (let i = 0; i < n; i++) pts.push(new THREE.Vector3(-88 + i * step, 0, -d));
    group.add(mesh, stripes);
    // 줄
    const lg = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, 0.0, p.z)));
    const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xf1e8d0 }));
    group.add(line);
    buoyLines.push({ mesh, stripes, pts, line, radius });
  }
  buoyLine(SWIM_FREE, 0xff7a1a, 0.34, 3);
  buoyLine(SWIM_TUBE, 0xe5232d, 0.55, 5);
  const dummy = new THREE.Object3D();
  function updateBuoys(time) {
    for (const bl of buoyLines) {
      const pa = bl.line.geometry.attributes.position;
      bl.pts.forEach((p, i) => {
        const y = 0.05 + Math.sin(time * 1.3 + p.x * 0.4 + p.z) * 0.07 + Math.sin(time * 0.9 - p.z * 0.6) * 0.06;
        dummy.position.set(p.x, y + bl.radius * 0.4, p.z);
        dummy.rotation.set(Math.sin(time + i) * 0.15, 0, Math.cos(time * 1.1 + i) * 0.15);
        dummy.updateMatrix();
        bl.mesh.setMatrixAt(i, dummy.matrix);
        bl.stripes.setMatrixAt(i, dummy.matrix);
        pa.setY(i, y + bl.radius * 0.5);
      });
      bl.mesh.instanceMatrix.needsUpdate = true; bl.stripes.instanceMatrix.needsUpdate = true; pa.needsUpdate = true;
    }
  }
  // 부표 팻말
  {
    const s1 = sign('여기까지!\n튜브 없이는 더 못 가요', { w: 3.4, h: 1.4, bg: '#e5232d', font: 'bold 50px "Malgun Gothic",sans-serif', post: false });
    s1.position.set(0, 1.4, -SWIM_FREE); s1.rotation.y = 0;
    const pole = cyl(0.06, 0.06, 1.8, MAT.woodDark, 0, 0.5, -SWIM_FREE - 0.1);
    s1.position.y = 1.7;
    group.add(s1, pole);
  }

  // ── 밤의 수영 금지 줄 (밤에만 보임) ──
  const nightRope = new THREE.Group();
  {
    nightRope.position.set(0, heightAt(0, 3) + 0.02, 3.2);
    nightRope.visible = false;
    group.add(nightRope);
  }

  // ── 비치발리볼 코트 ──
  const court = { ...PLACES.court };
  court.minX = court.cx - court.w / 2; court.maxX = court.cx + court.w / 2;
  court.minZ = court.cz - court.d / 2; court.maxZ = court.cz + court.d / 2;
  court.netX = court.cx;
  {
    const cg = new THREE.Group();
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2 });
    const y0 = 0.025;
    const L = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), lineMat); m.position.set(x, heightAt(x, z) + y0, z); cg.add(m); };
    L(court.w, 0.1, court.cx, court.minZ); L(court.w, 0.1, court.cx, court.maxZ);
    L(0.1, court.d, court.minX, court.cz); L(0.1, court.d, court.maxX, court.cz);
    // 모래를 살짝 밝게 깐 코트 바닥
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(court.w - 0.1, court.d - 0.1), new THREE.MeshStandardMaterial({ color: 0xf6e6b8, roughness: 1, transparent: true, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(court.cx, heightAt(court.cx, court.cz) + 0.012, court.cz);
    cg.add(floor);
    // 네트 기둥 + 네트
    const ny = heightAt(court.cx, court.cz);
    for (const z of [court.minZ - 0.4, court.maxZ + 0.4]) {
      cg.add(cyl(0.07, 0.07, 2.6, MAT.pole, court.cx, ny + 1.3, z));
      circles.push({ x: court.cx, z, r: 0.28 });
    }
    const netTex = (() => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2;
      for (let x = 0; x <= 256; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); }
      for (let y = 0; y <= 64; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(1, 1); return t;
    })();
    const netLen = court.d + 0.8;
    const net = new THREE.Mesh(new THREE.PlaneGeometry(netLen, 1.0), new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.2 }));
    net.rotation.y = Math.PI / 2;
    net.position.set(court.cx, ny + 1.93, court.cz);
    cg.add(net);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, netLen), MAT.white);
    tape.position.set(court.cx, ny + 2.43, court.cz);
    cg.add(tape);
    // ── 점수판 (상호작용하면 점수내기 모드) ──
    {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sb = { x: court.cx, z: court.maxZ + 2.8, canvas: cv, tex, me: 0, opp: 0, on: false, msg: '' };
      sb.draw = () => {
        const g = cv.getContext('2d');
        g.fillStyle = '#143a52'; g.fillRect(0, 0, 512, 320);
        g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 304);
        g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = 'bold 44px "Malgun Gothic",sans-serif';
        g.fillText('🏐 점수판', 256, 66);
        g.font = 'bold 30px "Malgun Gothic",sans-serif'; g.fillStyle = '#9fd8ff'; g.fillText('나', 120, 118); g.fillStyle = '#ffd9a0'; g.fillText('상대', 392, 118);
        g.font = 'bold 120px "Malgun Gothic",sans-serif';
        g.fillStyle = '#ffffff'; g.fillText(String(sb.me), 120, 232); g.fillText(String(sb.opp), 392, 232); g.fillStyle = '#ffe066'; g.fillText(':', 256, 224);
        g.font = 'bold 26px "Malgun Gothic",sans-serif'; g.fillStyle = sb.on ? '#7ee0a0' : '#c7d3de';
        g.fillText(sb.msg || (sb.on ? '점수내기 진행 중' : '점수내기 대기 중'), 256, 290);
        tex.needsUpdate = true;
      };
      sb.set = (me, opp, on, msg = '') => { sb.me = me; sb.opp = opp; sb.on = on; sb.msg = msg; sb.draw(); };
      sb.draw();
      const sg2 = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 });
      const bw = 2.4, bh = 1.5;
      sg2.add(box(bw + 0.14, bh + 0.14, 0.1, MAT.woodDark, 0, 2.3, 0));
      const f1 = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat); f1.position.set(0, 2.3, 0.06); sg2.add(f1);
      const f2 = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat); f2.position.set(0, 2.3, -0.06); f2.rotation.y = Math.PI; sg2.add(f2);
      sg2.add(cyl(0.07, 0.08, 3.2, MAT.woodDark, -bw / 2 + 0.15, 1.6, 0), cyl(0.07, 0.08, 3.2, MAT.woodDark, bw / 2 - 0.15, 1.6, 0));
      sg2.position.set(sb.x, heightAt(sb.x, sb.z), sb.z); sg2.rotation.y = -Math.PI / 2;
      group.add(sg2); circles.push({ x: sb.x, z: sb.z, r: 1.3 });
      court.scoreboard = sb;
    }
    group.add(cg);
    // 네트 충돌(관람객이 가로질러 가지 않도록)
    boxes.push({ minx: court.cx - 0.2, maxx: court.cx + 0.2, minz: court.minZ - 0.5, maxz: court.maxZ + 0.5 });
  }

  // ── 튜브 대여소 ──
  const hut = { ...PLACES.hut };
  {
    const g = new THREE.Group();
    const hy = heightAt(hut.x, hut.z);
    g.add(box(6.4, 0.2, 3.6, MAT.wood, 0, 0.1, 0));                       // 데크
    g.add(box(6, 2.6, 0.2, std(0xf3e9d0), 0, 1.5, 1.6));                   // 뒷벽
    g.add(box(0.2, 2.6, 3.0, std(0xf3e9d0), -2.9, 1.5, 0.1), box(0.2, 2.6, 3.0, std(0xf3e9d0), 2.9, 1.5, 0.1));
    g.add(box(6, 1.0, 0.5, std(0x2fb7c9), 0, 0.7, -1.2));                  // 카운터
    g.add(box(6.2, 0.1, 0.8, MAT.white, 0, 1.25, -1.2));
    // 줄무늬 차양
    for (let i = 0; i < 10; i++) {
      const s = box(0.64, 0.08, 3.2, i % 2 ? MAT.white : std(0xffc21a), -2.9 + i * 0.645, 3.0, -0.2);
      s.rotation.x = 0.16;
      g.add(s);
    }
    for (const x of [-3, 3]) g.add(cyl(0.07, 0.07, 3.0, MAT.pole, x, 1.5, -1.65));
    // ── 대여소 안쪽 꾸미기 ──
    {
      const wood = std(0xb07a46, { roughness: 0.8 }), woodD = MAT.woodDark;
      // 줄무늬 러그
      const rugC = [0x2fb7c9, 0xffffff, 0xff7a59, 0xffffff, 0xffc21a];
      rugC.forEach((c, i) => g.add(box(0.56, 0.02, 1.9, std(c, { roughness: 1 }), -1.12 + i * 0.56, 0.21, 0.35)));
      // 뒷벽 선반 2단
      for (const y of [1.0, 1.75]) g.add(box(2.7, 0.05, 0.36, wood, 0, y, 1.3));
      for (const x of [-1.3, 1.3]) g.add(box(0.05, 0.8, 0.3, woodD, x, 1.4, 1.3));
      // 아래 선반: 밀짚모자 + 꽃목걸이
      for (let i = 0; i < 3; i++) {
        const hx = -1.0 + i * 0.5, hat = new THREE.Group();
        hat.add(cyl(0.21, 0.21, 0.02, std(0xe9c978, { roughness: 1 }), 0, 0, 0, 16), cyl(0.11, 0.13, 0.12, std(0xe9c978, { roughness: 1 }), 0, 0.07, 0, 14), cyl(0.133, 0.137, 0.035, std(0xe5484d), 0, 0.035, 0, 14));
        hat.position.set(hx, 1.045 + 0.01, 1.3); hat.rotation.x = -0.12; g.add(hat);
      }
      [0xff6f91, 0xffb703, 0xc77dff, 0x4cc9f0].forEach((c, i) => {
        const lei = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 8, 16), std(c, { roughness: 0.7 }));
        lei.rotation.x = Math.PI / 2; lei.position.set(0.55 + i * 0.22, 1.05, 1.3); g.add(lei);
      });
      // 위 선반: 선글라스(여러 색) + 선크림
      [0x222222, 0xff4d6d, 0x1b6ca8, 0xffc21a, 0x222222].forEach((c, i) => {
        const gl = new THREE.Group(), m = std(c, { roughness: 0.25, metalness: 0.3 });
        for (const s2 of [-1, 1]) { const l = cyl(0.055, 0.055, 0.015, std(0x111118, { roughness: 0.15 }), s2 * 0.07, 0, 0, 12); l.rotation.x = Math.PI / 2; gl.add(l); const r = new THREE.Mesh(new THREE.TorusGeometry(0.057, 0.008, 6, 14), m); gl.add(r); r.position.x = s2 * 0.07; }
        gl.add(box(0.05, 0.01, 0.01, m, 0, 0.01, 0));
        gl.position.set(-1.05 + i * 0.32, 1.8, 1.28); gl.rotation.x = -0.2; g.add(gl);
      });
      for (let i = 0; i < 3; i++) g.add(cyl(0.045, 0.045, 0.16, std(i % 2 ? 0xff9f1c : 0xffd166), 1.0 + i * 0.1, 1.85, 1.3, 10));
      // 벽걸이 튜브 (벽에 납작하게 걸림 — 밖으로 튀어나오지 않음)
      [-2.0, -2.0].forEach((x, i) => {
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 10, 22), std(i ? 0xff7a59 : 0xffd21f, { roughness: 0.4 }));
        t.position.set(x + (i ? 0.1 : 0), 1.25 + i * 0.75, 1.38); g.add(t);
      });
      // 가격표 칠판
      const board = sign('대여 목록\n튜브 · 선글라스\n모자 · 꽃목걸이\n1회 = 5분', { w: 1.15, h: 0.95, bg: '#1f3a33', fg: '#f4f1ea', font: 'bold 44px "Malgun Gothic",sans-serif', post: false, shop: true });
      board.position.set(2.05, 1.7, 1.46); board.rotation.y = Math.PI; g.add(board);
      // 왼쪽 벽에 기댄 서프보드
      [0xff5d73, 0x2fb7c9].forEach((c, i) => {
        const sb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), std(c, { roughness: 0.4 }));
        sb.scale.set(0.2, 2.0, 0.045); sb.position.set(-2.62 + i * 0.05, 1.15 + i * 0.02, -0.1 + i * 0.5); sb.rotation.z = 0.09 + i * 0.03; g.add(sb);
        g.add(box(0.012, 1.4, 0.052, MAT.white, sb.position.x, sb.position.y, sb.position.z));
        g.children[g.children.length - 1].rotation.z = sb.rotation.z;
      });
      // 카운터 위 소품: 계산대, 벨, 선크림, 조개 장식
      g.add(box(0.5, 0.2, 0.35, std(0x2b2f36), 1.9, 1.4, -1.15), box(0.34, 0.14, 0.02, std(0x7ee0b5, { emissive: 0x1a5a3a }), 1.9, 1.56, -1.3));
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0xf2c14e, { metalness: 0.6, roughness: 0.3 })); bell.position.set(-1.9, 1.3, -1.15); g.add(bell);
      g.add(cyl(0.11, 0.11, 0.02, std(0xf2c14e, { metalness: 0.6, roughness: 0.3 }), -1.9, 1.3, -1.15, 14));
      for (let i = 0; i < 3; i++) g.add(cyl(0.05, 0.055, 0.2 - i * 0.02, std([0xff9f1c, 0x4cc9f0, 0xff6f91][i]), -0.3 + i * 0.16, 1.37 - i * 0.01, -1.15, 10));
      // 아이스박스 + 의자 + 화분
      g.add(box(0.66, 0.38, 0.4, std(0x2f6fb3), -1.95, 0.4, 0.95), box(0.7, 0.06, 0.44, MAT.white, -1.95, 0.62, 0.95));
      g.add(cyl(0.2, 0.2, 0.05, wood, 1.4, 0.62, 0.55, 14), cyl(0.025, 0.025, 0.4, MAT.pole, 1.4, 0.4, 0.55, 6));
      g.add(cyl(0.2, 0.15, 0.3, std(0xc9663a), 2.3, 0.36, 0.7, 12));
      for (let i = 0; i < 5; i++) { const lf = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 4), MAT.leaf); lf.position.set(2.3, 0.85, 0.7); lf.rotation.set(rnd(-0.6, 0.6), i * 1.25, rnd(-0.7, 0.7)); lf.rotation.order = 'YXZ'; g.add(lf); }
      // 처마 아래 전구 줄 (밤에도 빛남)
      for (const lz of [-0.8, 0.7]) {
        const pts = [];
        for (let i = 0; i <= 18; i++) { const x = -2.8 + i * (5.6 / 18); pts.push(new THREE.Vector3(x, 2.78 - Math.sin(i / 18 * Math.PI) * 0.22, lz)); }
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2a2a2a })));
        pts.forEach((p, i) => { if (i % 2) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: [0xffd166, 0xff8fab, 0x7ee0ff][i % 3] })); b.position.copy(p).add(new THREE.Vector3(0, -0.05, 0)); g.add(b); } });
      }
    }
    const sg = sign('해수욕장 대여소\n튜브 · 선글라스 · 모자', { w: 3.6, h: 1.1, bg: '#ffc21a', fg: '#0b3a5a', font: 'bold 56px "Malgun Gothic",sans-serif', post: false, shop: true });
    sg.position.set(0, 3.9, -1.9);
    g.add(sg);
    const closed = sign('영업 종료\n내일 06:00', { w: 2.2, h: 0.9, bg: '#b3121b', font: 'bold 54px "Malgun Gothic",sans-serif', post: false });
    closed.position.set(0, 1.7, -1.5);
    closed.visible = false;
    g.add(closed);
    hut.closed = closed;
    g.position.set(hut.x, hy, hut.z);
    group.add(g);
    // 충돌
    boxes.push({ minx: hut.x - 3.1, maxx: hut.x + 3.1, minz: hut.z - 1.6, maxz: hut.z + 2.0 });
    hut.front = new THREE.Vector3(hut.x, 0, hut.z - 3.2);   // 이 앞에서 상호작용
    const l = new THREE.PointLight(0xffd9a0, 0, 14, 1.8);
    l.position.set(hut.x, hy + 3, hut.z - 1.2);
    group.add(l);
    // (대여소는 밤에 문을 닫아서 불을 켜지 않아요)
  }

  // ── 모닥불 ──
  const nightOnly = [], nightCircles = [];   // 밤에만 생기는 것들 (캠프파이어·불꽃놀이·스파클러)
  const mark = (c0, k0) => { nightOnly.push(...group.children.slice(c0)); for (const c of circles.slice(k0)) { c.r0 = c.r; nightCircles.push(c); } };
  let _c0 = group.children.length, _k0 = circles.length;
  const fire = { ...PLACES.fire, lit: false, level: 0 };
  {
    const g = new THREE.Group();
    const fy = heightAt(fire.x, fire.z);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), MAT.stone);
      s.position.set(Math.cos(a) * 1.0, 0.15, Math.sin(a) * 1.0);
      s.scale.y = 0.7; s.rotation.set(rnd(0, 3), rnd(0, 3), 0);
      g.add(s);
    }
    for (let i = 0; i < 5; i++) {
      const l = cyl(0.1, 0.1, 1.2, MAT.woodDark, 0, 0.25, 0, 8);
      l.rotation.set(Math.PI / 2 - 0.35, (i / 5) * Math.PI * 2, 0);
      l.position.set(Math.cos((i / 5) * 6.28) * 0.15, 0.22, Math.sin((i / 5) * 6.28) * 0.15);
      g.add(l);
    }
    const emberTex = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20), new THREE.MeshBasicMaterial({ color: 0x331208 }));
    emberTex.rotation.x = -Math.PI / 2; emberTex.position.y = 0.05;
    g.add(emberTex);
    fire.embers = emberTex;
    g.position.set(fire.x, fy, fire.z);
    group.add(g);
    circles.push({ x: fire.x, z: fire.z, r: 1.2 });
    const l = new THREE.PointLight(0xff8a30, 0, 24, 1.6);
    l.position.set(fire.x, fy + 1.0, fire.z);
    group.add(l);
    fire.light = l;
    const sg = sign('캠프파이어', { w: 2.6, h: 0.6, bg: '#4a2a14', font: 'bold 46px "Malgun Gothic",sans-serif' });
    sg.position.set(fire.x + 3.8, fy + 1.4, fire.z + 3.4); sg.rotation.y = -0.6;
    group.add(sg);
    fire.seats = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      fire.seats.push(new THREE.Vector3(fire.x + Math.cos(a) * 2.0, 0, fire.z + Math.sin(a) * 2.0));
    }
  }

  // ── 불꽃놀이 발사대 ──
  mark(_c0, _k0); _c0 = group.children.length; _k0 = circles.length;

  // ── 캠프파이어 주변 감성 꾸미기 (글자 없음): 전구 줄, 종이 등불, 유리병 촛불, 체크 담요, 꽃, 유목 ──
  {
    const fx0 = fire.x, fz0 = fire.z, ty = (x, z) => heightAt(x, z);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd98a });
    const bulbGeo = new THREE.SphereGeometry(0.06, 8, 6);
    const poleMat = std(0x5a4030, { roughness: 0.9 });
    const poles = [];
    for (let i = 0; i < 7; i++) {   // 뒤쪽 반원(육지 쪽)에 기둥을 세워 전구 줄을 걸어요
      const a = Math.PI * (0.05 + i * 0.15) + Math.PI * 0.0;
      const x = fx0 + Math.cos(a) * 7.2, z = fz0 + Math.abs(Math.sin(a)) * 7.2 + 0.5;
      const pole = cyl(0.06, 0.08, 3.0, poleMat, x, ty(x, z) + 1.5, z, 6); group.add(pole);
      poles.push(new THREE.Vector3(x, ty(x, z) + 2.9, z));
    }
    for (let i = 0; i < poles.length - 1; i++) {
      const A = poles[i], B = poles[i + 1], n = 12;
      for (let k = 0; k <= n; k++) {
        const t = k / n, b = new THREE.Mesh(bulbGeo, bulbMat);
        b.position.lerpVectors(A, B, t); b.position.y -= Math.sin(t * Math.PI) * 0.38 + 0.02; b.scale.setScalar(k % 2 ? 0.8 : 1.1); group.add(b);
      }
    }
    // 종이 등불 (바닥)
    const lanternCols = [0xffb48a, 0xffd98a, 0xffa0b4, 0xfff0c0];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2, rr = 4.4 + (i % 3) * 0.7, x = fx0 + Math.cos(a) * rr, z = fz0 + Math.sin(a) * rr;
      const L = new THREE.Group();
      L.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 10, 1, true), new THREE.MeshBasicMaterial({ color: lanternCols[i % 4], side: THREE.DoubleSide })));
      L.add(cyl(0.18, 0.18, 0.02, poleMat, 0, -0.17, 0, 10), cyl(0.18, 0.18, 0.02, poleMat, 0, 0.17, 0, 10));
      L.position.set(x, ty(x, z) + 0.2, z); group.add(L);
    }
    // 유리병 속 촛불
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.55, rr = 3.2, x = fx0 + Math.cos(a) * rr, z = fz0 + Math.sin(a) * rr;
      const J = new THREE.Group();
      J.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.35, roughness: 0.1 })));
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe9a8 })); f.scale.y = 1.6; f.position.y = -0.02; J.add(f);
      J.position.set(x, ty(x, z) + 0.12, z); group.add(J);
    }
    // 체크무늬 담요 (모닥불 둘레)
    const plaid = (c1, c2) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = c1; g.fillRect(0, 0, 64, 64); g.fillStyle = c2; for (let i = 0; i < 64; i += 16) { g.globalAlpha = 0.55; g.fillRect(i, 0, 8, 64); g.fillRect(0, i, 64, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    [[0.9, '#c96a5a', '#f4d9c8'], [2.7, '#5b7fa6', '#e8e2d0'], [4.9, '#7a9a6a', '#f1e6c8']].forEach(([a, c1, c2]) => {
      const x = fx0 + Math.cos(a) * 3.9, z = fz0 + Math.sin(a) * 3.9;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.2), new THREE.MeshStandardMaterial({ map: plaid(c1, c2), roughness: 1 }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = a; m.position.set(x, ty(x, z) + 0.03, z); group.add(m);
    });
    // 들꽃 화분과 억새
    const petal = [0xffc2d4, 0xfff0a8, 0xe6d4ff, 0xffffff];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 1.1, x = fx0 + Math.cos(a) * 5.6, z = fz0 + Math.sin(a) * 5.6, y0 = ty(x, z);
      group.add(cyl(0.2, 0.15, 0.3, std(0xc08a5a), x, y0 + 0.15, z, 8));
      for (let k = 0; k < 6; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: petal[(i + k) % 4], roughness: 0.7 })); f.position.set(x + rnd(-0.14, 0.14), y0 + 0.42 + rnd(0, 0.18), z + rnd(-0.14, 0.14)); group.add(f); }
    }
    for (let i = 0; i < 5; i++) {
      const a = 3.6 + i * 0.35, x = fx0 + Math.cos(a) * 8.6, z = fz0 + Math.sin(a) * 8.6;
      for (let k = 0; k < 7; k++) { const bl = cyl(0.01, 0.02, 1.2, std(0xe9d9a8), x + rnd(-0.2, 0.2), ty(x, z) + 0.6, z + rnd(-0.2, 0.2), 4); bl.rotation.z = rnd(-0.25, 0.25); bl.rotation.x = rnd(-0.25, 0.25); group.add(bl); const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), std(0xfff2d8)); tuft.scale.y = 2.2; tuft.position.copy(bl.position).add(new THREE.Vector3(Math.sin(bl.rotation.z) * -0.6, 0.55, 0)); group.add(tuft); }
    }
    // 유목(떠내려온 나무)
    for (const a of [2.2, 5.4]) {
      const x = fx0 + Math.cos(a) * 6.4, z = fz0 + Math.sin(a) * 6.4, dw = cyl(0.12, 0.18, 1.7, std(0xb9a58a, { roughness: 1 }), x, ty(x, z) + 0.15, z, 7);
      dw.rotation.z = Math.PI / 2; dw.rotation.y = a; group.add(dw);
    }
    // 따뜻한 은은한 불빛 (밤에 켜져요)
    const wl = new THREE.PointLight(0xffc27a, 0, 16, 1.7); wl.position.set(fx0, ty(fx0, fz0) + 3.2, fz0 + 3.5); group.add(wl); nightLights.push({ light: wl, base: 9 });
  }
  _c0 = group.children.length; _k0 = circles.length;
  const launcher = { ...PLACES.launcher, cool: 0, shape: 'sphere', icons: [] };
  {
    const g = new THREE.Group();
    g.add(box(2.2, 0.5, 1.2, MAT.woodDark, 0, 0.25, 0));
    for (let i = 0; i < 6; i++) {
      const t = cyl(0.1, 0.11, 0.9, MAT.metal, -0.85 + i * 0.34, 0.9, 0, 10);
      t.rotation.x = -0.18;
      g.add(t);
    }
    const sg = sign('불꽃놀이', { w: 2.0, h: 0.6, bg: '#1a1240', fg: '#ffd166', font: 'bold 50px "Malgun Gothic",sans-serif' });
    sg.position.set(0, 1.9, 0.9);
    g.add(sg);
    g.position.set(launcher.x, heightAt(launcher.x, launcher.z), launcher.z);
    group.add(g);
    circles.push({ x: launcher.x, z: launcher.z, r: 1.3 });

    // 모양 고르는 아이콘 판들: 발사대 옆에 한 줄로
    const rail = box(SHAPES.length * 1.15 + 0.3, 0.1, 0.12, MAT.woodDark, 0, 0.55, 0);
    const bx0 = launcher.x + 3.0, bz = launcher.z + 0.4;
    const rg = new THREE.Group(); rg.add(rail);
    rg.position.set(bx0 + (SHAPES.length - 1) * 0.575, heightAt(bx0, bz), bz);
    group.add(rg);
    SHAPES.forEach((sh, i) => {
      const x = bx0 + i * 1.15;
      const ig = new THREE.Group();
      ig.add(cyl(0.035, 0.035, 0.6, MAT.pole, 0, 0.3, 0));
      const tex = new THREE.CanvasTexture(iconCanvas(sh.id, 128)); tex.colorSpace = THREE.SRGBColorSpace;
      const board = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      board.position.set(0, 1.05, 0.02);
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ color: 0xffd166, toneMapped: false }));
      frame.position.set(0, 1.05, 0.0);
      const back = box(0.9, 0.9, 0.04, MAT.woodDark, 0, 1.05, -0.03);
      ig.add(back, frame, board);
      ig.position.set(x, heightAt(x, bz), bz);
      group.add(ig);
      launcher.icons.push({ id: sh.id, label: sh.label, x, z: bz, frame, group: ig });
    });
  }
  launcher.select = (id) => {
    launcher.shape = id;
    for (const ic of launcher.icons) { ic.frame.visible = ic.id === id; ic.group.scale.setScalar(ic.id === id ? 1.12 : 1); }
  };
  launcher.select('sphere');
  const rockets = [];
  function launchRocket(sound, shape = 'sphere') {
    const colors = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xc77dff, 0xff9f1c, 0xffffff];
    const r = {
      pos: new THREE.Vector3(launcher.x + rnd(-0.8, 0.8), heightAt(launcher.x, launcher.z) + 1.4, launcher.z),
      vel: new THREE.Vector3(rnd(-9, 9), rnd(19, 23), rnd(-34, -26)),
      color: pick(colors), t: 0, fuse: rnd(1.5, 1.9), kind: Math.random() < 0.3 ? 1 : 0, shape
    };
    if (shape !== 'sphere') { r.vel.x = rnd(-3, 3); r.fuse = 1.75; r.kind = 0; }
    rockets.push(r);
    sound?.launch?.();
  }
  function updateRockets(dt, camPos, sound, flash) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      r.vel.y -= 6 * dt;
      r.pos.addScaledVector(r.vel, dt);
      fx.rocketTrail(r.pos);
      if (r.t >= r.fuse) {
        if (r.shape && r.shape !== 'sphere') {
          const face = Math.atan2(camPos.x - r.pos.x, camPos.z - r.pos.z);
          fx.explodeShape(r.pos, r.color, genPoints(r.shape), face, 21);
        } else fx.explode(r.pos, r.color, r.kind);
        const dist = r.pos.distanceTo(camPos);
        sound?.boom?.(Math.min(1, 40 / Math.max(dist, 10)), Math.min(dist / 340, 0.9));
        flash?.(r.pos, r.color);
        rockets.splice(i, 1);
      }
    }
  }

  mark(_c0, _k0);   // 불꽃놀이 발사대·모양 판까지만 (밤 전용)
  // ── 라이프가드 타워 ──
  {
    const g = new THREE.Group();
    const T = PLACES.tower;
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = cyl(0.1, 0.1, 3, MAT.white, x, 1.5, z); l.rotation.z = -x * 0.08; g.add(l); }
    g.add(box(3.0, 0.15, 3.0, MAT.white, 0, 2.9, 0));
    g.add(box(2.6, 1.3, 2.6, std(0xff7a59), 0, 3.65, 0));
    g.add(box(3.4, 0.15, 3.4, MAT.white, 0, 4.4, 0));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 0.9, 4), std(0xffffff)); roof.rotation.y = Math.PI / 4; roof.position.y = 4.95; g.add(roof);
    const win = box(1.6, 0.6, 0.05, std(0x9ad3f0, { roughness: 0.2 }), 0, 3.8, -1.31); g.add(win);
    const flag = box(0.9, 0.5, 0.03, std(0xe5232d), 0.5, 5.7, 0); g.add(box(0.05, 1.2, 0.05, MAT.pole, 0, 5.6, 0), flag);
    const ladder = box(0.6, 3, 0.08, MAT.white, 0, 1.5, 1.4); ladder.rotation.x = -0.25; g.add(ladder);
    g.position.set(T.x, heightAt(T.x, T.z), T.z);
    g.rotation.y = 0;
    group.add(g);
    circles.push({ x: T.x, z: T.z, r: 2.0 });
  }

  // ── 갈매기 (낮에만) ──
  const gulls = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), MAT.white); body.scale.set(1, 0.7, 1.9);
    const wingGeo = new THREE.PlaneGeometry(0.9, 0.28);
    const wl = new THREE.Mesh(wingGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide })); wl.position.x = -0.5;
    const wr = wl.clone(); wr.position.x = 0.5;
    const wlg = new THREE.Group(); wlg.add(wl); const wrg = new THREE.Group(); wrg.add(wr);
    g.add(body, wlg, wrg);
    g.userData = { r: rnd(20, 55), cx: rnd(-50, 50), cz: rnd(-10, 5), h: rnd(9, 22), sp: rnd(0.12, 0.25), ph: rnd(0, 6.28), wl: wlg, wr: wrg };
    gulls.push(g); group.add(g);
  }

  // ── 게 (젖은 모래 위를 옆걸음) ──
  const crabs = [];
  const CRAB_N = 12;   // 해안 왼쪽 끝부터 바위 있는 오른쪽 끝까지 고르게 흩어 놓음
  for (let i = 0; i < CRAB_N; i++) {
    const g = new THREE.Group();
    const m = std(0xe2573b);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), m); body.scale.set(1.4, 0.7, 1);
    g.add(body);
    for (const s of [-1, 1]) {
      const claw = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), m); claw.position.set(s * 0.22, 0.05, 0.1); g.add(claw);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), std(0x111111)); eye.position.set(s * 0.06, 0.1, 0.09); g.add(eye);
    }
    g.userData = { x: -80 + (i + Math.random()) / CRAB_N * 162, z: rnd(1.5, 4.5), vx: 0, wait: rnd(0, 3), cool: 0 };
    placeY(g, g.userData.x, g.userData.z, 0.08);
    crabs.push(g); group.add(g);
  }

  // ── 모래성 ──
  const castles = [];
  const sticks = [];
  {
    const sand = std(0xd8bb82, { roughness: 1 });
    const sandDark = std(0xbf9f68, { roughness: 1 });
    const mk = (x, z, sc, rot) => {
      const g = new THREE.Group();
      const tower = (tx, tz, r, h) => {
        const t = new THREE.Group();
        t.add(cyl(r * 0.9, r * 1.05, h, sand, 0, h / 2, 0, 14));
        const n = 7;
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; t.add(box(r * 0.5, r * 0.45, r * 0.38, sand, Math.cos(a) * r * 0.78, h + r * 0.2, Math.sin(a) * r * 0.78)); t.children[t.children.length - 1].rotation.y = -a; }
        t.position.set(tx, 0, tz); g.add(t);
      };
      g.add(cyl(1.5, 1.7, 0.3, sand, 0, 0.15, 0, 20));
      g.add(box(1.7, 0.7, 1.7, sand, 0, 0.55, 0));
      for (const [tx, tz] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) tower(tx, tz, 0.3, 1.15);
      tower(0, 0, 0.5, 1.55);
      // 성문 + 창문
      g.add(box(0.36, 0.5, 0.06, sandDark, 0, 0.55, 0.86));
      const door = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12, 0, Math.PI), sandDark); door.position.set(0, 0.8, 0.865); g.add(door);
      for (const sx of [-0.2, 0.2]) g.add(box(0.1, 0.16, 0.05, sandDark, sx, 1.7, 0.5));
      // 깃발
      g.add(cyl(0.012, 0.012, 0.6, MAT.pole, 0, 2.1, 0));
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ color: pick([0xff4d6d, 0xffd166, 0x4cc9f0]), side: THREE.DoubleSide }));
      flag.position.set(0.15, 2.3, 0); g.add(flag);
      // 조개껍데기 장식
      for (let i = 0; i < 6; i++) { const a = rnd(0, 6.28), r = rnd(1.3, 1.9); const sh = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), MAT.white); sh.scale.set(1, 0.4, 1); sh.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r); g.add(sh); }
      g.scale.setScalar(sc); g.rotation.y = rot;
      placeY(g, x, z, -0.02);
      group.add(g);
      circles.push({ x, z, r: 1.55 * sc });
      castles.push({ x, z, r: 2.6 * sc });
    };
    mk(-4, 11, 1.2, 0.2); mk(-20, 21, 0.9, -0.5); mk(62, 21, 1.0, 0.9);
    // 나뭇가지
    const stickMat = std(0x6e4a2a, { roughness: 1 });
    const makeStick = () => {
      const g = new THREE.Group();
      const a = cyl(0.02, 0.026, 0.95, stickMat, 0, 0, 0, 6); a.rotation.z = Math.PI / 2 - 0.06;
      const b = cyl(0.012, 0.018, 0.34, stickMat, 0.22, 0.05, 0, 5); b.rotation.z = Math.PI / 2 - 0.6; b.position.set(0.08, 0.06, 0);
      g.add(a, b); return g;
    };
    const spots = [[-2.5, 13.5], [-21.5, 19.5], [60.5, 23.5], [14, 14]];
    for (const [x, z] of spots) {
      const m = makeStick(); m.rotation.y = rnd(0, 6.28);
      placeY(m, x, z, 0.04); group.add(m);
      sticks.push({ mesh: m, held: false });
    }
    sticks.make = makeStick;
  }

  // ── 조개 (열면 행운의 한마디) ──
  const shells = [];
  {
    const shellTex = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = '#f7dfe4'; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = '#e8aebb'; x.lineWidth = 6;
      for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(64, 128); x.lineTo(64 + i * 22, 0); x.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const mat = new THREE.MeshStandardMaterial({ map: shellTex, roughness: 0.5 });
    const inner = new THREE.MeshStandardMaterial({ color: 0xffeef2, roughness: 0.3 });
    const makeShell = () => {
      const g = new THREE.Group();
      const half = () => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat);
        m.scale.set(1.05, 0.55, 0.92);
        return m;
      };
      const bottom = half(); bottom.material = inner; bottom.rotation.x = 0;
      const lid = new THREE.Group(); const lm = half(); lm.position.z = 0.2; lid.add(lm); lid.position.z = -0.2;   // 경첩은 뒤쪽
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, emissive: 0x666666 }));
      pearl.position.set(0, 0.04, 0.0); pearl.visible = false;
      const slip = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.07), new THREE.MeshBasicMaterial({ color: 0xfff6d6, side: THREE.DoubleSide }));
      slip.rotation.x = -Math.PI / 2; slip.position.set(0, 0.1, 0.02); slip.visible = false;
      g.add(bottom, lid, pearl, slip);
      g.userData = { lid, pearl, slip, open: 0, opened: false };
      return g;
    };
    for (let i = 0; i < 10; i++) {
      let x = 0, z = 0;
      for (let k = 0; k < 40; k++) {
        x = rnd(-70, 70); z = rnd(8, 40);
        if (x > court.minX - 3 && x < court.maxX + 3 && z > court.minZ - 3 && z < court.maxZ + 3) continue;
        if (Math.hypot(x - PLACES.fire.x, z - PLACES.fire.z) < 6 || Math.hypot(x - PLACES.launcher.x, z - PLACES.launcher.z) < 6) continue;
        if (castles.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 1)) continue;
        if (inMiniZone(x, z)) continue;
        break;
      }
      const g = makeShell(); g.rotation.y = rnd(0, 6.28);
      placeY(g, x, z, 0.02); group.add(g);
      shells.push({ mesh: g, x, z, gone: false, t: 0 });
    }
    shells.make = makeShell;
  }

  _c0 = group.children.length; _k0 = circles.length;
  // ── 스파클러 상자 (밤) ──
  const sparklerBox = { x: PLACES.launcher.x - 3.4, z: PLACES.launcher.z + 0.4 };
  {
    const g = new THREE.Group();
    g.add(box(0.9, 0.35, 0.55, std(0x7a2f2f), 0, 0.18, 0));
    g.add(box(0.92, 0.05, 0.57, std(0xb23a3a), 0, 0.37, 0));
    for (let i = 0; i < 9; i++) { const w = cyl(0.008, 0.008, 0.45, MAT.metal, -0.3 + (i % 3) * 0.3 + rnd(-0.03, 0.03), 0.58, -0.12 + Math.floor(i / 3) * 0.12, 4); w.rotation.z = rnd(-0.2, 0.2); g.add(w); }
    const sg = sign('스파클러', { w: 1.4, h: 0.4, bg: '#1a1240', fg: '#ffd166', font: 'bold 46px "Malgun Gothic",sans-serif' });
    sg.position.set(0, 1.35, 0); g.add(sg);
    placeY(g, sparklerBox.x, sparklerBox.z, 0);
    group.add(g);
    circles.push({ x: sparklerBox.x, z: sparklerBox.z, r: 0.6 });
  }

  // ── 야광 상점 (밤 전용, 대여소 옆): 야광팔찌 · 야광봉 · 야광 글라스 ──
  const glowShop = { x: hut.x - 6.5, z: hut.z };
  glowShop.front = new THREE.Vector3(glowShop.x, 0, glowShop.z - 2.6);
  {
    const g = new THREE.Group();
    const wood = std(0x2a2038, { roughness: 0.8 });
    g.add(box(3.0, 1.0, 0.9, wood, 0, 0.5, 0.2));
    g.add(box(3.2, 0.08, 1.1, std(0x120c20, { roughness: 0.6 }), 0, 1.04, 0.2));
    for (const sx of [-1.45, 1.45]) g.add(cyl(0.05, 0.05, 2.6, wood, sx, 1.3, -0.3, 8));
    g.add(box(3.3, 0.1, 1.4, std(0x1b1230, { roughness: 0.7 }), 0, 2.6, -0.1));
    const cols = [0xff4fd8, 0x39ffe0, 0xffe83a, 0x7dff4f, 0x6aa8ff];
    for (let i = 0; i < 10; i++) {   // 카운터에 놓인 야광봉들
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8), new THREE.MeshBasicMaterial({ color: cols[i % 5] }));
      m.position.set(-1.1 + i * 0.24, 1.3, -0.05); m.rotation.z = (i % 2 ? 1 : -1) * 0.25; g.add(m);
    }
    for (let i = 0; i < 6; i++) {   // 처마에 걸린 네온 고리
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 18), new THREE.MeshBasicMaterial({ color: cols[i % 5] }));
      r.position.set(-1.35 + i * 0.54, 2.45, -0.78); g.add(r);
    }
    const sg = sign('야광 상점\n팔찌 · 야광봉 · 글라스', { w: 3.0, h: 0.9, bg: '#1a1240', fg: '#7affd9', font: 'bold 50px "Malgun Gothic",sans-serif', post: false });
    sg.position.set(0, 2.05, -0.82); sg.rotation.y = Math.PI; g.add(sg);
    const gl = new THREE.PointLight(0xb388ff, 9, 10, 1.6); gl.position.set(0, 2.2, -1.2); g.add(gl);
    g.position.set(glowShop.x, heightAt(glowShop.x, glowShop.z), glowShop.z);
    group.add(g);
    boxes.push({ minx: glowShop.x - 1.7, maxx: glowShop.x + 1.7, minz: glowShop.z - 0.8, maxz: glowShop.z + 0.9 });
  }

  mark(_c0, _k0);
  // ── 밤 행사 홍보 포스터 (낮에도 보여요): 캠프파이어 · 불꽃놀이 · 스파클러 ──
  {
    const POS = [
      { t: '캠프파이어', sub: '밤에만 활활!', ico: '🔥', a: '#3a1a08', b: '#e8590c' },
      { t: '불꽃놀이', sub: '밤하늘에 펑!', ico: '🎆', a: '#0b1030', b: '#5a3fa8' },
      { t: '스파클러', sub: '반짝반짝 흔들어요', ico: '✨', a: '#1a1240', b: '#c0467a' }
    ];
    const pg = new THREE.Group(), PX = 4, PZ = 43.6;
    for (const x of [-2.1, 2.1]) pg.add(box(0.16, 2.9, 0.16, MAT.woodDark, x, 1.45, 0));
    pg.add(box(4.6, 2.5, 0.12, MAT.woodDark, 0, 1.7, -0.02));
    POS.forEach((P, i) => {
      const c = document.createElement('canvas'); c.width = 320; c.height = 470; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 470); gr.addColorStop(0, P.a); gr.addColorStop(1, P.b); g.fillStyle = gr; g.fillRect(0, 0, 320, 470);
      g.fillStyle = 'rgba(255,255,255,0.85)'; for (let k = 0; k < 26; k++) { g.beginPath(); g.arc((k * 97) % 320, (k * 53) % 200, 1.2 + (k % 3) * 0.8, 0, 7); g.fill(); }
      g.strokeStyle = '#ffd166'; g.lineWidth = 8; g.strokeRect(10, 10, 300, 450);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '150px sans-serif'; g.fillText(P.ico, 160, 190);
      g.fillStyle = '#ffd166'; g.font = 'bold 54px "Malgun Gothic",sans-serif'; g.fillText(P.t, 160, 322);
      g.fillStyle = '#fff'; g.font = 'bold 28px "Malgun Gothic",sans-serif'; g.fillText(P.sub, 160, 380);
      g.fillStyle = '#ffd166'; g.font = 'bold 26px "Malgun Gothic",sans-serif'; g.fillText('밤 7시 ~ 아침 6시', 160, 424);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.94), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      m.position.set(1.5 - i * 1.5, 1.7, -0.09); m.rotation.y = Math.PI; pg.add(m);
    });
    placeY(pg, PX, PZ, 0); group.add(pg);
    circles.push({ x: PX - 2.1, z: PZ, r: 0.3 }, { x: PX + 2.1, z: PZ, r: 0.3 });
  }
  // ── 수영 안내 포스터 (뒤쪽): 수영 가능 시간 · 야간 수영 금지 ──
  {
    const POS = [
      { t: '수영 가능 시간', sub: '06:00 – 19:00', ico: '🏊', a: '#0b3a6a', b: '#2a8fd0', foot: '안전하게 즐겨요' },
      { t: '야간 수영 금지', sub: '19:00 – 06:00', ico: '🚫', a: '#4a0b10', b: '#c4262e', foot: '밤에는 바다에 들어가지 마요' }
    ];
    const pg = new THREE.Group(), PX = -6, PZ = 43.6;
    for (const x of [-1.5, 1.5]) pg.add(box(0.16, 2.9, 0.16, MAT.woodDark, x, 1.45, 0));
    pg.add(box(3.3, 2.5, 0.12, MAT.woodDark, 0, 1.7, -0.02));
    POS.forEach((P, i) => {
      const c = document.createElement('canvas'); c.width = 320; c.height = 470; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 470); gr.addColorStop(0, P.a); gr.addColorStop(1, P.b); g.fillStyle = gr; g.fillRect(0, 0, 320, 470);
      g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(10, 10, 300, 450);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '150px sans-serif'; g.fillText(P.ico, 160, 190);
      g.fillStyle = '#ffffff'; g.font = 'bold 44px "Malgun Gothic",sans-serif'; g.fillText(P.t, 160, 322);
      g.fillStyle = '#ffe08a'; g.font = 'bold 40px "Malgun Gothic",sans-serif'; g.fillText(P.sub, 160, 382);
      g.fillStyle = '#ffffff'; g.font = 'bold 22px "Malgun Gothic",sans-serif'; g.fillText(P.foot, 160, 428);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.94), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      m.position.set(0.75 - i * 1.5, 1.7, -0.09); m.rotation.y = Math.PI; pg.add(m);
    });
    placeY(pg, PX, PZ, 0); group.add(pg);
    circles.push({ x: PX - 1.5, z: PZ, r: 0.3 }, { x: PX + 1.5, z: PZ, r: 0.3 });
  }
  // ── 해변 마을 배경 (보드워크 뒤편) ──
  const winMats = [];
  {
    const winMat = new THREE.MeshStandardMaterial({ color: 0x9ccbe8, roughness: 0.2, metalness: 0.2, emissive: 0xffd27a, emissiveIntensity: 0 });
    winMats.push(winMat);
    const frameMat = std(0xf4f1ea);
    const shopDefs = [
      ['해변 카페', 0xffd8c2, 0xe5484d, '커피 · 빙수'], ['편의점', 0xdff3e4, 0x2f9e6e, '24시 편의점'], ['서핑 샵', 0xcfe9f7, 0x1b6ca8, 'SURF SHOP'],
      ['아이스크림', 0xffe6f0, 0xff6f91, '아이스크림'], ['치킨 & 맥주', 0xfff0c2, 0xf29e1f, '치킨 · 맥주'], ['조개구이', 0xf2e3d0, 0x7a5a3a, '조개구이 · 회'],
      ['민박', 0xe3dcf7, 0x7a5ac8, '바다 민박'], ['튜브 마트', 0xd9f0ff, 0x118ab2, '물놀이 용품'], ['꽃게 식당', 0xffe3d6, 0xd9482b, '꽃게 식당'],
      ['베이커리', 0xfff1d6, 0xb5651d, '갓 구운 빵'], ['분식집', 0xffe8e0, 0xd62828, '떡볶이 · 김밥'], ['기념품점', 0xe0f4f1, 0x2a9d8f, '바다 기념품'], ['피자 하우스', 0xfdebd0, 0xc0392b, '화덕 피자'],
      ['자전거 대여', 0xe5f0d8, 0x588157, '바이크 렌탈'], ['오락실', 0xe9e0f7, 0x6a4c93, '게임 · 펀치'], ['약국', 0xe8f4fa, 0x3a86a8, '약 · 건강'], ['해산물 시장', 0xdcefff, 0x1d4e89, '싱싱 해산물'],
      ['꽃집', 0xffe6ee, 0xe56b9a, '바다 꽃집'], ['서점', 0xf1e8dc, 0x6d4c41, '책 · 문구'], ['와플 가게', 0xfff0cc, 0xe09f3e, '와플 · 커피']
    ];
    let x = -82, i = 0;
    while (x < 84 && i < shopDefs.length) {
      const [name, wall, roofC, tag] = shopDefs[i % shopDefs.length];
      const w = rnd(7, 10), h = rnd(4.2, 7.5) + (i % 3 === 2 ? 3.2 : 0), d = rnd(6, 8), z = 66 + rnd(-2, 3);
      const b = new THREE.Group();
      b.add(box(w, h, d, std(wall, { roughness: 0.9 }), 0, h / 2, 0));
      // 지붕 (경사)
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, w * 0.62, 1.6, 4, 1), std(roofC, { roughness: 0.7 }));
      roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w * 1.05); roof.position.y = h + 0.8; b.add(roof);
      // 1층 차양(줄무늬) + 간판
      const aw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.12, 1.6), std(roofC)); aw.position.set(0, 3.0, -d / 2 - 0.7); aw.rotation.x = 0.22; b.add(aw);
      for (let k = -3; k <= 3; k += 2) { const st = box(w * 0.9 / 7, 0.13, 1.62, MAT.white); st.position.set(k * w * 0.9 / 7, 3.0, -d / 2 - 0.7); st.rotation.x = 0.22; b.add(st); }
      // (뒷배경 가게는 이름 간판 없음)
      // 문 + 창문들
      b.add(box(1.3, 2.3, 0.1, std(0x5a3a22), -w * 0.28, 1.15, -d / 2 - 0.03));
      const cols = Math.max(2, Math.floor(w / 2.6));
      for (let f = 0; f < Math.floor(h / 3.1); f++) for (let c = 0; c < cols; c++) {
        if (f === 0 && c === 0) continue;
        const wx = -w / 2 + (c + 0.5) * w / cols;
        const wy = f === 0 ? 1.5 : 1.5 + f * 3.1;
        b.add(box(1.5, 1.3, 0.1, frameMat, wx, wy, -d / 2 - 0.03));
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.1), winMat); gl.position.set(wx, wy, -d / 2 - 0.09); gl.rotation.y = Math.PI; b.add(gl);
      }
      // 입구 앞 파라솔 / 테이블
      if (i % 2 === 0) {
        b.add(cyl(0.05, 0.05, 2.2, MAT.pole, w * 0.2, 1.1, -d / 2 - 2.2), cyl(1.1, 0.1, 0.3, std([0xff6f91, 0xffd166, 0x4cc9f0][i % 3]), w * 0.2, 2.3, -d / 2 - 2.2, 12), cyl(0.5, 0.5, 0.05, MAT.white, w * 0.2, 0.75, -d / 2 - 2.2, 12));
      }
      b.position.set(x + w / 2, heightAt(0, 46), z);
      group.add(b);
      boxes.push({ minx: x - 0.2, maxx: x + w + 0.2, minz: z - d / 2 - 3, maxz: z + d });
      x += w + rnd(1.2, 4); i++;
    }
    // 등대
    const lh = new THREE.Group();
    const seg = 5;
    for (let k = 0; k < seg; k++) lh.add(cyl(1.5 - k * 0.12, 1.62 - k * 0.12, 2.4, std(k % 2 ? 0xe5484d : 0xf4f1ea), 0, 1.2 + k * 2.4, 0, 16));
    lh.add(cyl(1.35, 1.2, 0.3, MAT.metal, 0, 12.1, 0, 16), cyl(0.85, 0.85, 1.4, std(0xfff2b0, { emissive: 0xffdd77, emissiveIntensity: 0.9 }), 0, 12.95, 0, 12), cyl(0.05, 1.3, 1.0, std(0xe5484d), 0, 14.1, 0, 12));
    lh.position.set(-58, heightAt(0, 46), 90); group.add(lh);
    // 뒷산 + 나무
    const hillMat = std(0x6fae5a, { roughness: 1 }), hillMat2 = std(0x5a9a52, { roughness: 1 });
    for (const [hx, hz, hr, hh, m] of [[-60, 140, 55, 28, hillMat], [20, 155, 70, 36, hillMat2], [85, 135, 50, 24, hillMat], [-120, 150, 60, 30, hillMat2], [140, 150, 60, 30, hillMat2]]) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m);
      hill.scale.y = hh / hr; hill.position.set(hx, heightAt(0, 46) - 1, hz); group.add(hill);
    }
    // 마을 뒤 키 큰 나무(침엽수 + 야자수)
    for (let k = 0; k < 70; k++) {
      const tx = rnd(-86, 86), tz = rnd(76, 112);
      const t = new THREE.Group();
      const th = rnd(5, 10);
      t.add(cyl(0.2, 0.3, th * 0.3, MAT.trunk, 0, th * 0.15, 0, 6));
      for (let c = 0; c < 3; c++) { const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2 - c * 0.55, th * 0.45, 8), std(c % 2 ? 0x2f7d46 : 0x3a8f50)); cone.position.y = th * 0.3 + c * th * 0.22; t.add(cone); }
      t.position.set(tx, heightAt(0, 46), tz); group.add(t);
    }
    // 보드워크 위 벤치 + 쓰레기통 + 아이스크림 수레
    for (let bx = -76; bx <= 76; bx += 19) {
      if (bx === -57) continue;   // 샤워실 옆 벤치는 없앴어요
      const bn = new THREE.Group();
      bn.add(box(1.8, 0.08, 0.5, MAT.wood, 0, 0.45, 0), box(1.8, 0.45, 0.07, MAT.wood, 0, 0.8, 0.22), box(0.08, 0.45, 0.5, MAT.metal, -0.8, 0.22, 0), box(0.08, 0.45, 0.5, MAT.metal, 0.8, 0.22, 0));
      bn.position.set(bx, heightAt(0, 47) + 0.12, 47.6); bn.rotation.y = 0; group.add(bn);
      const bin = cyl(0.26, 0.22, 0.75, std(0x2f6f4f), bx + 2.2, heightAt(0, 47) + 0.5, 47.6, 10); group.add(bin);
      circles.push({ x: bx, z: 47.6, r: 0.9 }, { x: bx + 2.2, z: 47.6, r: 0.3 });
    }
    const cart = new THREE.Group();
    cart.add(box(1.6, 0.8, 0.9, std(0xfff2cf), 0, 0.9, 0), box(1.7, 0.08, 1.0, std(0xff6f91), 0, 1.35, 0), cyl(0.06, 0.06, 1.7, MAT.pole, -0.7, 1.7, 0.4, 6), cyl(0.06, 0.06, 1.7, MAT.pole, 0.7, 1.7, 0.4, 6));
    const cc = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.25, 14, 1, false, 0, Math.PI * 2), std(0xff6f91)); cc.position.set(0, 2.55, 0.4); cc.scale.z = 0.8; cart.add(cc);
    for (const wx of [-0.6, 0.6]) { const wh = cyl(0.3, 0.3, 0.06, MAT.metal, wx, 0.3, 0.5, 14); wh.rotation.z = Math.PI / 2; cart.add(wh); }
    for (let k = 0; k < 3; k++) { const ic = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 8), std(0xf2d49b)); ic.rotation.x = Math.PI; ic.position.set(-0.4 + k * 0.4, 1.55, -0.1); cart.add(ic); const sc = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), std([0xff8fab, 0x80ed99, 0xfff1a8][k])); sc.position.set(-0.4 + k * 0.4, 1.75, -0.1); cart.add(sc); }
    cart.position.set(36, heightAt(0, 47) + 0.12, 47.3); cart.rotation.y = Math.PI; group.add(cart);
    circles.push({ x: 36, z: 47.3, r: 1.2 });
  }

  // ── 풀 덤불(뒤쪽 모래언덕) ──
  {
    const geo = new THREE.ConeGeometry(0.12, 0.7, 4);
    const inst = new THREE.InstancedMesh(geo, std(0x7aa24a), 500);
    const d = new THREE.Object3D();
    for (let i = 0; i < 500; i++) {
      const x = rnd(-88, 88), z = rnd(51.5, 58);
      d.position.set(x, heightAt(x, z) + 0.3, z);
      d.rotation.set(rnd(-0.3, 0.3), rnd(0, 6), rnd(-0.3, 0.3));
      d.scale.setScalar(rnd(0.7, 1.6));
      d.updateMatrix(); inst.setMatrixAt(i, d.matrix);
    }
    group.add(inst);
  }

  // ── 안내 팻말 ──
  {
    // (수영 안내는 뒤쪽 포스터로 옮겼어요)
  }


  // ── 포토존: 바다 가까이 흰색 하트 구조물 + 두 마리가 앉는 흰 벤치 + 촬영 카메라 ──
  const photo = (() => {
    const X0 = PHOTO.x, Z0 = PHOTO.z;
    const g = new THREE.Group();
    const white = std(0xffffff, { roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.32 });
    const whiteSoft = std(0xf7f4ee, { roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0.28 });
    const whiteMats = [white, whiteSoft];
    const deckY = heightAt(X0, Z0 + 1.6) + 0.07;
    const glowMats = [];
    // 데크(흰 나무 바닥)
    const deck = box(7.4, 0.2, 5.0, whiteSoft, X0, deckY - 0.1, Z0 + 1.6); g.add(deck);
    for (let i = -3; i <= 3; i++) g.add(box(0.015, 0.005, 5.0, std(0xd9d4c6), X0 + i * 0.95, deckY + 0.003, Z0 + 1.6));
    // 하트 (속이 빈 틀)
    const heartPts = (sc, cx = 0, cy = 0) => {
      const pts = [];
      for (let i = 0; i < 96; i++) {
        const t = (i / 96) * Math.PI * 2;
        const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        pts.push(new THREE.Vector2(cx + x * sc, cy + (y + 2.5) * sc));
      }
      return pts;
    };
    const S = 1.9 / 17;
    const outer = new THREE.Shape(heartPts(S));
    const hole = new THREE.Path(heartPts(S * 0.68, 0, 0.06).reverse());
    outer.holes.push(hole);
    const heartGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.3, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 8 });
    heartGeo.translate(0, 0, -0.15);
    const heart = new THREE.Mesh(heartGeo, white);
    const tipY = (-17 + 2.5) * S;                      // 하트 아래 뾰족한 끝의 y
    const baseH = 0.55;
    heart.position.set(X0, deckY + baseH - tipY, Z0);
    g.add(heart);
    // 하트를 받치는 받침대
    g.add(box(1.5, baseH, 0.7, white, X0, deckY + baseH / 2, Z0), box(1.9, 0.12, 0.95, whiteSoft, X0, deckY + 0.06, Z0));
    // 하트 가장자리를 따라 작은 전구(밤에 켜짐)
    const bulbGeo = new THREE.SphereGeometry(0.055, 8, 6);
    for (let i = 0; i < 44; i++) {
      const t = (i / 44) * Math.PI * 2;
      const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const m = new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffd98a, emissiveIntensity: 0.08, roughness: 0.4 });
      glowMats.push(m);
      const b = new THREE.Mesh(bulbGeo, m);
      b.position.set(X0 + x * S * 0.99, heart.position.y + (y + 2.5) * S * 0.99, Z0 + 0.2);
      g.add(b);
    }
    // 흰 꽃 장식(하트 아래쪽)
    const petal = std(0xffffff, { roughness: 0.6 }), pink = std(0xffc4d6, { roughness: 0.6 }), leafM = std(0x4a9a55, { roughness: 0.8 });
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + rnd(-1.15, 1.15) + (Math.random() < 0.5 ? 0 : 0);
      const R = rnd(0.2, 0.9);
      const fx = X0 + Math.sin(a) * R * 1.05 + rnd(-0.1, 0.1), fy = deckY + baseH + 0.12 + Math.abs(Math.cos(a)) * 0.0 + rnd(0, 0.35);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(rnd(0.07, 0.13), 8, 6), Math.random() < 0.72 ? petal : pink);
      fl.position.set(fx, fy, Z0 + rnd(0.18, 0.4)); g.add(fl);
      if (i % 3 === 0) { const lf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), leafM); lf.scale.set(1.5, 0.5, 1); lf.position.set(fx + rnd(-0.12, 0.12), fy - 0.06, Z0 + rnd(0.18, 0.4)); g.add(lf); }
    }
    // 화분(양옆)
    for (const sx of [-2.6, 2.6]) {
      g.add(cyl(0.3, 0.24, 0.5, white, X0 + sx, deckY + 0.25, Z0 + 0.2, 14));
      for (let k = 0; k < 7; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(rnd(0.16, 0.26), 8, 6), leafM); l.position.set(X0 + sx + rnd(-0.22, 0.22), deckY + 0.6 + rnd(0, 0.45), Z0 + 0.2 + rnd(-0.2, 0.2)); g.add(l); }
      for (let k = 0; k < 5; k++) { const fl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), k % 2 ? petal : pink); fl.position.set(X0 + sx + rnd(-0.25, 0.25), deckY + 0.75 + rnd(0, 0.5), Z0 + 0.38 + rnd(-0.1, 0.1)); g.add(fl); }
      circles.push({ x: X0 + sx, z: Z0 + 0.2, r: 0.45 });
    }
    // 흰 벤치 (3인용, 등받이 없음 — 카메라 쪽/바다 쪽 어느 방향으로도 앉을 수 있음)
    const BZ = Z0 + 2.0, BY = deckY;
    // 2×2 좌석: 벤치 두 줄(뒤줄·앞줄), 한 줄에 두 명
    const ROW_Z = [BZ - 0.5, BZ + 0.5];
    ROW_Z.forEach((rz, row) => {
      const lift = row === 0 ? 0.32 : 0;   // 뒷줄은 계단처럼 높아서 얼굴이 다 보여요
      const bench = new THREE.Group();
      bench.add(box(2.2, 0.08, 0.5, white, 0, 0.41, 0));
      bench.add(box(2.15, 0.05, 0.36, whiteSoft, 0, 0.34, 0));
      for (const bx of [-0.97, 0.97]) { bench.add(box(0.1, 0.4, 0.44, white, bx, 0.2, 0)); bench.add(box(0.14, 0.06, 0.56, white, bx, 0.47, 0)); }
      bench.position.set(X0, BY + lift, rz);
      g.add(bench);
      if (lift) { g.add(box(2.2, lift, 0.5, whiteSoft, X0, BY + lift / 2, rz)); }
      boxes.push({ minx: X0 - 1.2, maxx: X0 + 1.2, minz: rz - 0.3, maxz: rz + 0.3, soft: true });   // soft: 카메라는 통과
    });
    boxes.push({ minx: X0 - 0.8, maxx: X0 + 0.8, minz: Z0 - 0.4, maxz: Z0 + 0.4, soft: true });
    // 앉는 자리 세 곳 (루트 좌표)
    const seatTop = BY + 0.45;
    const seats = [];
    ROW_Z.forEach((rz, row) => [-0.55, 0.55].forEach((dx) => seats.push({ kind: 'bench', row, col: dx, x: X0 + dx, tx: X0 + dx, z: rz + 0.02, y: seatTop - 0.1 + (row === 0 ? 0.32 : 0), npc: null })));
    // 한 줄에 한두 명이면 가운데로 모여 앉아요
    const arrange = (dt) => {
      for (let row = 0; row < 2; row++) {
        const rs = seats.filter((s) => s.row === row), occ = rs.filter((s) => s.npc || s.player);
        for (const s of rs) s.tx = X0 + s.col;
        if (occ.length === 1) occ[0].tx = X0;
        else if (occ.length === 2) { occ[0].tx = X0 - 0.55; occ[1].tx = X0 + 0.55; }
        for (const s of rs) s.x += (s.tx - s.x) * (1 - Math.exp(-6 * dt));
      }
    };
    // 촬영 카메라 (삼각대) — 벤치에서 정면 7m
    const CZ = Z0 + 8.2;
    const tri = new THREE.Group();
    const dark = std(0x2b2d33, { roughness: 0.5, metalness: 0.3 });
    const legTop = new THREE.Vector3(0, 1.28, 0);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + Math.PI / 2;
      const bot = new THREE.Vector3(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
      const d = bot.clone().sub(legTop), len = d.length();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, len, 6), dark);
      leg.position.copy(legTop).add(bot).multiplyScalar(0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      tri.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), dark); foot.position.copy(bot).setY(0.02); tri.add(foot);
    }
    tri.add(cyl(0.06, 0.05, 0.1, dark, 0, 1.3, 0, 10));          // 헤드
    tri.add(cyl(0.012, 0.012, 0.3, dark, 0.13, 1.2, 0.05, 5));    // 팬 핸들
    tri.children[tri.children.length - 1].rotation.z = 1.0;
    const body = box(0.3, 0.2, 0.16, std(0x2b2d33, { roughness: 0.45, metalness: 0.2 }), 0, 1.44, 0);
    const bodyTop = box(0.3, 0.05, 0.16, std(0xdad8d2, { roughness: 0.4, metalness: 0.4 }), 0, 1.565, 0);
    const lens = cyl(0.075, 0.085, 0.2, std(0x1b1c20, { roughness: 0.4 }), 0, 1.44, -0.17, 16); lens.rotation.x = Math.PI / 2;
    const ring = cyl(0.082, 0.082, 0.03, std(0x777b84, { roughness: 0.3, metalness: 0.6 }), 0, 1.44, -0.2, 16); ring.rotation.x = Math.PI / 2;
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), new THREE.MeshStandardMaterial({ color: 0x1a3a66, roughness: 0.1, metalness: 0.6 }));
    glass.position.set(0, 1.44, -0.272); glass.rotation.y = Math.PI;
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x552222, emissive: 0xff2a2a, emissiveIntensity: 0.0 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), lampMat); lamp.position.set(0.11, 1.5, -0.085);
    tri.add(body, bodyTop, lens, ring, glass, lamp);
    tri.position.set(X0, heightAt(X0, CZ), CZ);
    g.add(tri);
    circles.push({ x: X0, z: CZ, r: 0.5 });
    // 바닥 표시: 카메라 앞 촬영 위치
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    mark.rotation.x = -Math.PI / 2; mark.position.set(X0, heightAt(X0, CZ - 1.4) + 0.03, CZ - 1.4); g.add(mark);
    // 밤에 하트 앞을 은은하게 비추는 조명
    const light = new THREE.PointLight(0xfff0d6, 0, 13, 1.6); light.position.set(X0, deckY + 3.2, Z0 + 3.2); g.add(light);
    nightLights.push({ light, base: 14 });
    group.add(g);
    return {
      x: X0, z: Z0, seats, arrange, deckY, bench: { x: X0, z: BZ }, camObj: { x: X0, z: CZ },
      // 사진을 찍는 시점 (하트와 벤치가 한 화면에 들어오게)
      view: { px: X0, py: 1.55, pz: CZ - 0.35, tx: X0, ty: deckY + 1.55, tz: Z0 + 0.6, fov: 44 },
      glowMats, whiteMats, lampMat, countdown: false, flashT: 0
    };
  })();

  // ── 비치볼 ──
  const balls = [];
  function spawnBall() {
    for (let tries = 0; tries < 30; tries++) {
      const x = rnd(-50, 55), z = rnd(7, 36);
      if (x > court.minX - 3 && x < court.maxX + 3 && z > court.minZ - 3 && z < court.maxZ + 3) continue;
      if (Math.hypot(x - fire.x, z - fire.z) < 5) continue;
      if (inMiniZone(x, z)) continue;
      const m = createBeachBall();
      m.position.set(x, heightAt(x, z) + 0.32, z);
      const b = { mesh: m, pos: m.position, vel: new THREE.Vector3(), carried: false, inGame: false, radius: 0.32 };
      balls.push(b); group.add(m);
      return b;
    }
  }
  const BALL_COUNT = 4;
  for (let i = 0; i < BALL_COUNT; i++) spawnBall();

  // ── 밤/낮 반영 ──
  function setNight(n, isNight) {
    for (const l of lamps) for (const { b, s } of l.bulbs) {
      b.material.color.setRGB(0.3 + n * 0.7, 0.3 + n * 0.62, 0.25 + n * 0.4);
      s.material.opacity = n * 0.9;
    }
    for (const nl of nightLights) nl.light.intensity = nl.base * n;
    for (const wm of winMats) wm.emissiveIntensity = n * 0.9;
    for (const wmat of photo.whiteMats) wmat.emissiveIntensity = 0.04 + 0.3 * (1 - n);
    for (const gm of photo.glowMats) gm.emissiveIntensity = 0.08 + n * 1.8;
    for (const m of SHOP_SIGNS) m.emissiveIntensity = 0.25 * (1 - n) + 0.01;   // 가게·대여소는 밤에 불 꺼짐
    nightRope.visible = isNight;
    for (const o of nightOnly) o.visible = isNight;
    for (const c of nightCircles) c.r = isNight ? c.r0 : 0;
    hut.closed.visible = isNight;
    if (court.sign) court.sign.userData.face.material.emissiveIntensity = 0.25 + n * 0.5;
  }

  // ── 프레임 업데이트 ──
  const tmp = new THREE.Vector3();
  function update(dt, time, night, camPos, sound, flash) {
    updateBuoys(time);
    photo.lampMat.emissiveIntensity = photo.countdown ? (Math.sin(time * 16) > 0 ? 2.5 : 0.1) : (Math.sin(time * 2.2) > 0.8 ? 1.2 : 0.1);
    // 갈매기
    for (const g of gulls) {
      const u = g.userData;
      const a = time * u.sp + u.ph;
      g.position.set(u.cx + Math.cos(a) * u.r, u.h + Math.sin(time * 0.7 + u.ph) * 1.5, u.cz + Math.sin(a) * u.r * 0.6);
      g.rotation.y = -a - Math.PI / 2;
      const flap = Math.sin(time * 6 + u.ph) * 0.6;
      u.wl.rotation.z = flap; u.wr.rotation.z = -flap;
      g.visible = night < 0.6;
    }
    // 게
    for (const c of crabs) {
      const u = c.userData;
      u.wait -= dt;
      if (u.wait <= 0) { u.vx = (Math.random() < 0.5 ? -1 : 1) * rnd(0.3, 1.1); u.wait = rnd(0.5, 2.5); if (Math.random() < 0.4) u.vx = 0; }
      u.x = THREE.MathUtils.clamp(u.x + u.vx * dt, -80, 82);
      c.position.set(u.x, heightAt(u.x, u.z) + 0.08, u.z);
      c.rotation.y = Math.PI / 2 * Math.sign(u.vx || 1);
      c.visible = night < 0.9;
    }
    // 야자수 살랑
    for (let i = 0; i < palms.length; i++) { const t = palms[i].userData.top; if (t) t.rotation.z = Math.sin(time * 0.8 + i) * 0.03; }
    // 모닥불
    fire.level += ((fire.lit ? 1 : 0) - fire.level) * Math.min(1, dt * 2);
    if (fire.level > 0.02) {
      fx.fire(tmp.set(fire.x, heightAt(fire.x, fire.z) + 0.2, fire.z), dt, fire.level);
      fire.light.intensity = fire.level * (38 + Math.sin(time * 17) * 5 + Math.sin(time * 9.3) * 4);
      fire.embers.material.color.setRGB(0.6 + Math.sin(time * 5) * 0.15, 0.15, 0.03);
    } else { fire.light.intensity = 0; fire.embers.material.color.setRGB(0.15, 0.06, 0.03); }
    updateRockets(dt, camPos, sound, flash);
  }

  return {
    group, circles, boxes, court, hut, fire, launcher, photo, balls, spawnBall, setNight, update,
    glowShop, launchRocket, rockets, nightRope, palms, crabs, castles, sticks, shells, sparklerBox
  };
}
