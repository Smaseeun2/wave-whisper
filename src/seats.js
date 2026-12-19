// 앉을 수 있는 곳 더하기: 보드워크 벤치(바다를 보고 앉기) + 해변 가장자리의 흰색 흔들그네
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { sign } from './world.js';

export const SWING = { x: -72, z: 24 };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function tube(p1, p2, r, mat) {
  const d = p2.clone().sub(p1), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(p1).add(p2).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return m;
}

export function createExtraSeats({ scene, world }) {
  const seats = [];
  // ── 보드워크 벤치: 등받이가 육지 쪽이라 바다를 보고 앉아요 (한 벤치에 2마리) ──
  const by = heightAt(0, 47) + 0.12 + 0.49 - 0.1;
  for (let bx = -76; bx <= 76; bx += 19) {
    for (const dx of [-0.5, 0.5]) seats.push({ kind: 'pbench', x: bx + dx, z: 47.5, y: by, yaw: Math.PI, ax: bx + dx, az: 46.4, npc: null, dead: false });
  }

  // ── 흰색 흔들그네 ──
  const white = std(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.22 });
  const soft = std(0xf4f1ea, { emissive: 0xffffff, emissiveIntensity: 0.18 });
  const g = new THREE.Group();
  const gy = heightAt(SWING.x, SWING.z);
  g.position.set(SWING.x, gy, SWING.z); g.rotation.y = Math.PI;       // 앞(+z)이 바다(-z)를 봐요
  const H = 2.55, L = 1.55;
  for (const sx of [-1.7, 1.7]) {                                     // 양쪽 A자 다리
    g.add(tube(V(sx, 0, 0.95), V(sx, H, 0), 0.055, white), tube(V(sx, 0, -0.95), V(sx, H, 0), 0.055, white));
  }
  g.add(tube(V(-1.78, H, 0), V(1.78, H, 0), 0.07, white));            // 가로대
  g.add(tube(V(-1.7, 0.12, 0.7), V(-1.7, 0.12, -0.7), 0.03, soft), tube(V(1.7, 0.12, 0.7), V(1.7, 0.12, -0.7), 0.03, soft));
  const pivot = new THREE.Group(); pivot.position.set(0, H, 0); g.add(pivot);
  const sw = new THREE.Group(); sw.position.y = -L; pivot.add(sw);    // 의자 (좌석 윗면 ≈ y=+0.04)
  sw.add(box(1.95, 0.08, 0.6, white, 0, 0, 0.02));
  sw.add(box(1.95, 0.5, 0.06, white, 0, 0.3, -0.3)); sw.children[1].rotation.x = -0.12;
  for (const sx of [-0.98, 0.98]) { sw.add(box(0.07, 0.07, 0.56, white, sx, 0.22, 0.02), box(0.06, 0.24, 0.06, soft, sx, 0.1, 0.22)); }
  const cushion = box(1.7, 0.07, 0.5, std(0xfff7e6, { roughness: 0.9 }), 0, 0.075, 0.03); sw.add(cushion);
  for (const sx of [-0.92, 0.92]) pivot.add(tube(V(sx * 1.0, 0, 0), V(sx, -L + 0.2, 0), 0.012, std(0xcfd3d8, { metalness: 0.6, roughness: 0.3 })));
  const lab = sign('🪢 흔들그네\nE 로 앉아 흔들흔들', { w: 2.0, h: 0.8, bg: '#ffffff', fg: '#3a5a78', font: 'bold 44px "Malgun Gothic",sans-serif' });
  lab.position.set(2.5, 1.5, 1.2); lab.rotation.y = Math.PI * 0.2; g.add(lab);
  scene.add(g);
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.95, 0.95]) world.circles.push({ x: SWING.x + sx, z: SWING.z + sz, r: 0.25 });
  world.circles.push({ x: SWING.x + 2.5 * Math.cos(Math.PI) , z: SWING.z - 1.2, r: 0.3 });

  const swingSeats = [-0.45, 0.45].map((lx) => ({ kind: 'swing', lx, x: 0, z: 0, y: 0, yaw: Math.PI, ax: SWING.x - lx, az: SWING.z - 1.3, npc: null, player: false, dead: false }));
  seats.push(...swingSeats);
  let amp = 0.06, ph = 0;
  const tmp = new THREE.Vector3();
  function update(dt, time) {
    const used = swingSeats.some((s) => s.player || s.npc) || !!world.swingRemoteUsed?.();
    amp += ((used ? 0.34 : 0.05) - amp) * (1 - Math.exp(-(used ? 1.2 : 0.6) * dt));
    ph = (Date.now() / 1000) * (2 * Math.PI / 2.9);   // 모두가 같은 시계로 흔들려서 같은 방향으로 움직여요
    pivot.rotation.x = Math.sin(ph) * amp;
    pivot.updateMatrixWorld(true);
    for (const s of swingSeats) { tmp.set(s.lx, -L + 0.04 - 0.1 + 0.07, 0.03); sw.parent.localToWorld(tmp); sw.localToWorld(tmp.set(s.lx, 0.04 + 0.07 - 0.1, 0.03)); s.x = tmp.x; s.y = tmp.y; s.z = tmp.z; }
  }
  update(0.016, 0);
  world.fixedSeats = seats;
  return { update, seats };
}
