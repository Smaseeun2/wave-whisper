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

// 물고기 종류마다 실제 물고기와 비슷한 모양·색 (L/H/W: 몸 길이/높이/폭 배율, c: 등 색, b: 배 색, f: 지느러미 색)
const SP = {
  '멸치': { c: 0x9fb4c4, b: 0xf2f6f8, f: 0xcfdbe3, L: 1.0, H: 0.4, W: 0.38, line: 0x3f78b8, tail: 'fork' },
  '송사리': { c: 0xd9cf9a, b: 0xf7f3d6, f: 0xe9e3b8, L: 0.8, H: 0.45, W: 0.4, tail: 'round', glass: true },
  '피라미': { c: 0x8aa0ae, b: 0xf3efe6, f: 0xe9a35a, L: 0.95, H: 0.5, W: 0.42, band: 0xe9a35a, tail: 'fork' },
  '전어': { c: 0x6f8aa0, b: 0xe8eef2, f: 0xb9c6d0, L: 1.0, H: 0.65, W: 0.45, spots: [0x2e4357, 5, 'side'], tail: 'fork' },
  '고등어': { c: 0x2f7f8f, b: 0xe3ebe8, f: 0x4a6f7a, L: 1.15, H: 0.6, W: 0.5, bars: [0x142c33, [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]], tail: 'fork', finlets: true },
  '붕어': { c: 0x9a7a3a, b: 0xd8c27a, f: 0x8a6a30, L: 0.9, H: 0.95, W: 0.55, tail: 'round', longDorsal: true },
  '도미': { c: 0xe58a8a, b: 0xf6d3d0, f: 0xd96b6b, L: 1.0, H: 0.95, W: 0.5, spots: [0x7fb8e8, 6, 'back'], tail: 'fork', hump: true },
  '우럭': { c: 0x6b4a32, b: 0xb79a78, f: 0x553a27, L: 1.0, H: 0.9, W: 0.6, spots: [0x3a281a, 9, 'side'], tail: 'round', bigMouth: true, spiny: true },
  '농어': { c: 0x7e8f9a, b: 0xe3e8eb, f: 0x6d7d88, L: 1.25, H: 0.65, W: 0.48, tail: 'fork', spiny: true },
  '광어': { c: 0x8a7a55, b: 0xe8e0c8, f: 0x7a6a48, L: 1.25, H: 0.28, W: 1.25, spots: [0x4b3d28, 10, 'top'], tail: 'round', flat: true },
  '방어': { c: 0x4f7fa0, b: 0xe6eef2, f: 0xd6c14a, L: 1.5, H: 0.6, W: 0.5, band: 0xe8c93a, tail: 'fork' },
  '연어': { c: 0x9aa8b2, b: 0xf0b0a0, f: 0xb98f88, L: 1.4, H: 0.62, W: 0.46, spots: [0x2a2f35, 10, 'back'], tail: 'fork' },
  '참치': { c: 0x1d3a66, b: 0xcfd8e4, f: 0x1d3a66, L: 1.6, H: 0.85, W: 0.7, tail: 'moon', finlets: true, yellowFin: true },
  '황새치': { c: 0x30508a, b: 0xcdd6e2, f: 0x24406e, L: 1.5, H: 0.6, W: 0.5, tail: 'moon', bill: true, sail: true },
  '붉은 도미': { c: 0xd9342b, b: 0xf3a79b, f: 0xb82a22, L: 1.3, H: 1.0, W: 0.55, tail: 'fork', hump: true },
  '황금 잉어': { c: 0xf2f0ea, b: 0xfff8e8, f: 0xffffff, L: 1.5, H: 0.7, W: 0.55, koi: [0xff7a1a, 0x1a1a1a], tail: 'fork', whiskers: true },
  '철갑상어': { c: 0x5b6670, b: 0xc9cdd0, f: 0x46505a, L: 1.8, H: 0.45, W: 0.55, scutes: true, tail: 'shark', snout: true, whiskers: true },
  '전설의 무지개 고래상어': { c: 0x2a4a8c, b: 0xc8d8f0, f: 0x1f3a72, L: 2.0, H: 0.65, W: 0.95, spots: [0xffffff, 26, 'back'], tail: 'shark', wide: true, rainbow: true },
  '용궁의 황금 수달고기': { c: 0xffc928, b: 0xfff1b0, f: 0xffa800, L: 1.5, H: 0.9, W: 0.7, tail: 'fork', ears: true, whiskers: true, hump: true }
};
export const speciesOf = (name) => SP[name] || SP['멸치'];

// k: 0(D)~6(SSS). 등급이 높을수록 크고, 지느러미·비늘·가시·빛 같은 디테일이 늘어요. 몸은 x 축(머리 +x)으로 길어요.
export function makeFish(name, k, size = 1) {
  const sp = speciesOf(name), g = new THREE.Group();
  const glow = k >= 5 ? { emissive: sp.c, emissiveIntensity: k === 6 ? 0.45 : 0.22 } : {};
  const mc = std(sp.c, { roughness: 0.4, metalness: 0.25, ...glow }), mb = std(sp.b, { roughness: 0.5 }), mf = std(sp.f, { roughness: 0.6, side: THREE.DoubleSide });
  const black = std(0x111111);
  const a = 0.3 * sp.L, h = 0.13 * sp.H * 2, w = 0.11 * sp.W * 2;   // 몸 반지름 (길이·높이·폭)
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mc); body.scale.set(a, h, w); g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mb); belly.scale.set(a * 0.97, h * 0.55, w * 0.97); belly.position.y = -h * 0.38; g.add(belly);
  if (sp.hump) { const hp = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mc); hp.scale.set(a * 0.35, h * 0.55, w * 0.8); hp.position.set(a * 0.55, h * 0.55, 0); g.add(hp); }
  const rx = (x) => Math.sqrt(Math.max(0, 1 - (x / a) * (x / a)));
  // 줄무늬(세로)
  if (sp.bars) for (const f of sp.bars[1]) { const x = f * a * 1.4, r = rx(x); const bar = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), std(sp.bars[0])); bar.scale.set(0.012, h * r * 1.03, w * r * 1.03); bar.position.set(x, 0.0, 0); const t = bar; t.userData.cap = 1; g.add(t); bar.geometry.translate(0, 0, 0); bar.scale.y = h * r * 0.5 * 1.1; bar.position.y = h * r * 0.55; }
  // 가로 띠 / 옆줄
  if (sp.band || sp.line) { const bd = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 6), std(sp.band || sp.line)); bd.scale.set(a * 0.92, 0.02, w * 1.04); bd.position.y = sp.line ? h * 0.15 : 0; g.add(bd); }
  // 점
  if (sp.spots) {
    const [col, n, where] = sp.spots; const sm = std(col);
    for (let i = 0; i < n; i++) {
      const x = (((i * 0.6180339) % 1) * 1.5 - 0.7) * a, r = rx(x);
      const side = i % 2 ? 1 : -1, yy = where === 'back' ? h * r * 0.7 : where === 'top' ? h * 0.5 : h * r * ((i * 0.37) % 0.8 - 0.3);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(where === 'back' && col === 0xffffff ? 0.028 : 0.022, 6, 5), sm);
      dot.scale.set(1, 1, 0.4);
      if (where === 'top') { dot.position.set(x, h * 1.0 * Math.sqrt(Math.max(0.1, 1 - (x / a) ** 2)), side * w * 0.45 * ((i % 3) + 1) / 3); }
      else dot.position.set(x, yy, side * w * Math.sqrt(Math.max(0.05, 1 - (x / a) ** 2 - (yy / h) ** 2)) * 1.0);
      g.add(dot);
    }
  }
  // 비단잉어 얼룩
  if (sp.koi) { [[0.3, 0.6, sp.koi[0]], [-0.15, 0.7, sp.koi[0]], [-0.5, 0.55, sp.koi[1]], [0.05, 0.3, sp.koi[1]]].forEach(([fx, fz, col], i) => { const p = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), std(col)); p.scale.set(0.09, 0.03, 0.07); p.position.set(fx * a, h * rx(fx * a) * 0.98, (i % 2 ? 1 : -1) * w * 0.25); g.add(p); }); }
  // 눈
  const eyeR = 0.03 + k * 0.004;
  for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 8, 6), black); e.position.set(a * 0.78, h * 0.25, sz * w * 0.78); if (sp.flat) { e.position.set(a * 0.7, h * 1.0, sz * w * 0.22); } g.add(e); }
  // 입·주둥이
  if (sp.bill) { const bl = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.55, 6), std(0x20325a)); bl.rotation.z = -Math.PI / 2; bl.position.x = a + 0.26; g.add(bl); }
  if (sp.snout) { const sn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 6), mc); sn.rotation.z = -Math.PI / 2; sn.position.x = a + 0.1; g.add(sn); }
  if (sp.bigMouth) { const mo = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), black); mo.scale.set(0.05, 0.02, w * 0.5); mo.position.set(a * 0.97, -h * 0.1, 0); g.add(mo); }
  if (sp.wide) { const mo = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), black); mo.scale.set(0.03, 0.02, w * 0.75); mo.position.set(a * 0.99, -h * 0.1, 0); g.add(mo); }
  if (sp.whiskers) for (const sz of [-1, 1]) { const wk = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.002, 0.2, 4), mb); wk.position.set(a * 0.95, -h * 0.25, sz * w * 0.4); wk.rotation.set(sz * 0.7, 0, 1.3); g.add(wk); }
  // 꼬리
  const tx = -a * 0.98;
  if (sp.tail === 'fork' || sp.tail === 'moon') { const open = sp.tail === 'moon' ? 0.75 : 0.5; for (const s2 of [-1, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(h * 0.7, 0.26, 3), mf); t.rotation.z = Math.PI / 2 + s2 * open; t.position.set(tx - 0.1, s2 * h * 0.55, 0); t.scale.set(1, 1, 0.2); g.add(t); } }
  else if (sp.tail === 'shark') { const t1 = new THREE.Mesh(new THREE.ConeGeometry(h * 0.8, 0.4, 3), mf); t1.rotation.z = Math.PI / 2 + 0.55; t1.position.set(tx - 0.14, h * 0.6, 0); t1.scale.set(1, 1, 0.2); const t2 = new THREE.Mesh(new THREE.ConeGeometry(h * 0.45, 0.22, 3), mf); t2.rotation.z = Math.PI / 2 - 0.5; t2.position.set(tx - 0.08, -h * 0.35, 0); t2.scale.set(1, 1, 0.2); g.add(t1, t2); }
  else { const t = new THREE.Mesh(new THREE.ConeGeometry(h * 0.75, 0.22, 4), mf); t.rotation.z = Math.PI / 2; t.position.set(tx - 0.08, 0, 0); t.scale.set(1, 1, 0.25); g.add(t); }
  // 등·가슴 지느러미
  if (!sp.flat) {
    const dn = sp.sail ? 1.8 : 1, df = new THREE.Mesh(new THREE.ConeGeometry(h * 0.45 * dn, h * 1.1 * dn, 3), mf); df.position.set(sp.longDorsal ? 0 : -a * 0.1, h * 1.05, 0); df.scale.set(sp.longDorsal ? 2.2 : 1.2, 1, 0.12); g.add(df);
    for (const sz of [-1, 1]) { const pf = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 3), mf); pf.position.set(a * 0.35, -h * 0.35, sz * w * 0.95); pf.rotation.set(sz * 1.2, 0, 0.7); pf.scale.set(1, 1, 0.25); g.add(pf); }
  } else {   // 광어: 몸 둘레의 얇은 지느러미
    const fr = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 6), mf); fr.scale.set(a * 1.02, 0.012, w * 1.1); fr.position.y = -h * 0.2; g.add(fr);
  }
  if (sp.spiny) for (let i = 0; i < 5; i++) { const sx = a * (0.5 - i * 0.22); const spn = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.09, 4), mf); spn.position.set(sx, h * (1.0 + 0.03), 0); g.add(spn); }
  if (sp.finlets) for (let i = 0; i < 4; i++) { const fl = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 3), sp.yellowFin ? std(0xf2d338) : mf); fl.position.set(-a * (0.55 + i * 0.1), h * 0.5, 0); fl.rotation.z = Math.PI / 2; g.add(fl); }
  if (sp.scutes) for (let i = 0; i < 8; i++) for (const sy of [0.85, -0.2]) { const sc = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.05, 4), std(0x3a424a)); sc.position.set(a * (0.65 - i * 0.18), h * sy * rx(a * (0.65 - i * 0.18)) + (sy > 0 ? 0.02 : 0), w * (sy > 0 ? 0 : 0.85)); if (sy < 0) { const sc2 = sc.clone(); sc2.position.z = -sc.position.z; g.add(sc2); } g.add(sc); }
  if (sp.rainbow) { ['#ff4d4d', '#ffd24d', '#4dff88', '#4db8ff'].forEach((c, i) => { const s7 = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35 })); s7.scale.set(a * 0.7, 0.012, w * 1.02); s7.position.set(-a * 0.05, h * (0.15 + i * 0.2), 0); g.add(s7); }); }
  if (sp.ears) for (const sz of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mc); ear.position.set(a * 0.6, h * 1.15, sz * w * 0.55); g.add(ear); const inr = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), std(0xffb6a0)); inr.position.set(a * 0.62, h * 1.17, sz * w * 0.56); g.add(inr); }
  if (sp.glass) body.material.transparent = true, body.material.opacity = 0.85;
  if (k === 6) {   // 전설: 후광과 기운
    const halo = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.3, h * 1.7), 0.012, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.8 })); halo.rotation.y = Math.PI / 2; halo.position.x = a * 0.3; g.add(halo);
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.12, depthWrite: false })); aura.scale.set(a * 1.5, h * 2.6, w * 2.4); g.add(aura);
  }
  g.scale.setScalar(FISH_SIZE[k] * size);
  return g;
}
const FISH_SIZE = [0.55, 0.7, 0.85, 1.0, 1.15, 1.35, 1.6];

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
  bucket.position.set(BUCKET.x, deckY(BUCKET.x, BUCKET.z) + 0.03, BUCKET.z);
  const inBucket = new THREE.Group();
  const stored = [];   // {g, name}
  function renderBucket() {
    inBucket.clear();
    stored.slice(-6).forEach((f, i) => { const o = makeFish(f.name, GRADES.findIndex((x) => x.g === f.g), 0.4); o.rotation.set(0.2, i * 1.1, 1.2 + (i % 2) * 0.3); o.position.set(Math.sin(i * 2) * 0.08, 0.3 + i * 0.012, Math.cos(i * 2) * 0.08); inBucket.add(o); });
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
    get state() { return S.st; }, get reel() { return R; }, forceGrade: null, setHold: (v) => { R.hold = v; },
    get fishInfo() { return S.fish ? { g: S.fish.g, name: S.fish.name } : null; },
    get holding() { return !!S.fish; },
    get carryPose() { return S.st !== 'off' || !!S.fish; },
    stored, S, tickCam(dt) { if (S.camT > 0) S.camT -= dt; return S.camT > 0; },
    get R() { return R; },
    debugHold(k, i = 0) { S.fishMesh?.removeFromParent(); S.eatT = 20; S.fish = { g: GRADES[k].g, name: GRADES[k].names[i] }; S.fishMesh = makeFish(S.fish.name, k, 1); S.fishMesh.position.set(0, 0.02, 0.16); avatar.holdSlot.add(S.fishMesh); },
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
  const BAR = [0.42, 0.4, 0.37, 0.34, 0.31, 0.27, 0.24], FSP = [0.3, 0.42, 0.55, 0.7, 0.85, 1.0, 1.15];   // 초록 칸은 크게, 물고기는 천천히 (쉬운 난이도)
  const setHold = (v) => { R.hold = v; };
  window.addEventListener('keydown', (e) => { if (S.st === 'reel' && (e.code === 'Space' || e.code === 'KeyE')) { e.preventDefault(); setHold(true); } });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'KeyE') setHold(false); });
  window.addEventListener('blur', () => setHold(false));
  for (const el of [ui, holdBtn]) {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture?.(e.pointerId); setHold(true); });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => setHold(false));
  }
  // 낚아챈 순간 수달 옆에 물고기 아이콘이 톡 튀어나와요
  const icon = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#2c7fb8'; g.stroke();
    g.font = '70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('\u{1F41F}', 64, 70);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); sp.scale.setScalar(0.7); sp.renderOrder = 9; sp.visible = false; return sp;
  })();
  let iconT = 0;
  function showReel(on) {
    if (!on) icon.visible = false; ui.hidden = !on; holdBtn.hidden = !on; document.body.classList.toggle('fishing', on); }
  function hook() {
    if (S.st !== 'bite') return;
    R.k = api.forceGrade ?? rollGrade(); R.bar = BAR[R.k] / 2; R.v = 0; R.fish = 0.08; R.ft = 0.1; R.fw = 0.6; R.prog = 0.4; R.hold = false;   // 바와 물고기 모두 아래에서 시작
    S.st = 'reel'; avatar.root.add(icon); icon.visible = true; iconT = 0; sound.hook?.();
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
    R.fw -= dt; if (R.fw <= 0) { R.fw = rnd(0.5, 1.3) / (0.7 + FSP[k] * 0.4); R.ft = rnd(0.05, 0.95); }
    const d = R.ft - R.fish; R.fish += Math.sign(d) * Math.min(Math.abs(d), FSP[k] * 0.55 * dt * (1 + Math.abs(d) * 1.5));
    const inside = Math.abs(R.fish - R.bar) < size / 2;
    R.prog += (inside ? 0.26 - k * 0.006 : -(0.09 + k * 0.012)) * dt;
    R.prog = Math.min(1, R.prog);
    uZone.style.bottom = ((R.bar - size / 2) * 100) + '%';
    uFish.style.bottom = (R.fish * 100) + '%'; uFish.style.transform = `translate(-50%, 50%) rotate(${Math.sin(time * 14) * 8}deg)`;
    uProg.style.height = (R.prog * 100) + '%'; uProg.style.background = R.prog > 0.66 ? '#4cc38a' : R.prog > 0.33 ? '#f2b33d' : '#e5312f';
    ui.classList.toggle('in', inside);
    if (R.prog >= 1) landFish(k);
    else if (R.prog <= 0) { showReel(false); S.st = 'wait'; S.wait = rnd(2, 5); toast('놓쳤어요', 1600); sound.miss?.(); }
  }
  function landFish(k) {
    const G = GRADES[k];
    showReel(false);
    S.fish = { g: G.g, name: G.names[Math.floor(Math.random() * G.names.length)] };
    stopFishing(true);
    S.camT = 3.2; player.vy = 6.2; player.onGround = false; player.rest = null;   // 폴짝! 그리고 얼굴이 화면 쪽으로
    S.fishMesh = makeFish(S.fish.name, k, 1); S.fishMesh.rotation.set(0, 0, 0); S.fishMesh.position.set(0, 0.02, 0.16);   // 가로로 들기 (머리가 옆)
    S.fishMesh.userData.s0 = S.fishMesh.scale.x; S.eatT = 2.8; avatar.holdSlot.add(S.fishMesh);
    sound.ding?.(); fx.splash(new THREE.Vector3(player.pos.x, 0.1, player.pos.z - 4.2), 14, 1.2);
    if (k >= 4) { sound.cheer?.(0.7); fx.confetti(new THREE.Vector3(player.pos.x, 1.8, player.pos.z), k === 4 ? 24 : 60); }
    toast(`${G.g}등급 ${S.fish.name}!`, 2000);
  }
  // 잡은 물고기는 바로 먹어요 (냠냠)
  function finishEat() {
    if (!S.fish) return;
    const f = S.fish; S.fishMesh?.removeFromParent(); S.fishMesh = null; S.fish = null; S.eatT = 0;
    sound.pickup?.(); { const c = f.name.charCodeAt(f.name.length - 1) - 0xac00, jong = c >= 0 && c % 28 !== 0; toast(`냠냠! ${f.g}등급 ${f.name}${jong ? '을' : '를'} 먹었어요`, 2600); }
  }

  api.cands = (px, pz, night, busyHands) => {
    if (S.st === 'bite') return [{ score: -1, label: '지금! 낚아채기', enabled: true, run: hook }];
    if (S.st === 'reel') return [];
    if (S.st === 'wait') return [{ score: -1, label: '기다리는 중... (그만하기)', enabled: true, run: () => stopFishing(false) }];
    if (deckY(px, pz) === null) return [];
    const out = [];
    if (S.fish) return [];   // 먹는 중
    out.push({ score: 0.2, label: pz > -3 ? '부두 끝쪽에서 낚시할 수 있어요' : '낚시하기', enabled: pz <= -3 && !busyHands, run: startFishing });
    return out;
  };
  api.stop = () => stopFishing(true);

  api.update = (dt, time) => {
    // 잡은 물고기를 한 입씩 먹다가 다 먹으면 사라져요
    if (S.fish) {
      S.eatT = (S.eatT ?? 2.8) - dt;
      if (!onDeck() || S.eatT <= 0) finishEat();
      else if (S.fishMesh) { const k = Math.max(0.08, S.eatT / 2.8), bite = 1 + Math.sin(time * 14) * 0.04; S.fishMesh.scale.setScalar(S.fishMesh.userData.s0 * (0.25 + 0.75 * k) * bite); S.fishMesh.position.y = 0.02 + (1 - k) * 0.12; }
    }
    if (S.st === 'off') return;
    if (!onDeck() || player.swimming || player.tripT >= 0 || player.escort) { stopFishing(true); return; }
    player.yaw = Math.PI;
    if (S.st === 'wait') { S.wait -= dt; if (S.wait <= 0) { S.st = 'bite'; S.bite = 1.5; sound.splash?.(0.5); fx.splash(bobber.position, 6, 0.6); } }
    else if (S.st === 'reel') { reelStep(dt, time); iconT += dt; const pop = Math.min(1, iconT * 5); icon.position.set(0.75, 1.25 + Math.sin(time * 6) * 0.05, 0.2); icon.scale.setScalar(0.7 * (pop < 1 ? 1 + (1 - pop) * 0.8 : 1)); }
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
