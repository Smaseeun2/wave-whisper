// 샤워실 3칸: 한 칸에는 한 명만 들어가요. 자주 넘어져 흙투성이가 되면 5초 씻어서 깨끗해져요.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

export const SHOWERS = [-55, -51.5, -48].map((x) => ({ x, z: 47 }));
const W = 1.5, D = 1.6, H = 2.3;
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

function label() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d'); g.fillStyle = '#2c7fb8'; g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#fff'; g.font = 'bold 52px "Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('샤워실', 128, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.45), new THREE.MeshBasicMaterial({ map: t }));
}

export function createShowers({ scene, world, fx, sound }) {
  const wood = std(0xb98a5a), tile = std(0xcfe9f2, { roughness: 0.5 }), metal = std(0xc8ced4, { metalness: 0.6, roughness: 0.3 });
  const stalls = SHOWERS.map((s, i) => {
    const g = new THREE.Group(); g.position.set(s.x, heightAt(s.x, s.z), s.z);
    g.add(box(0.07, H, D, wood, -W / 2, H / 2, 0), box(0.07, H, D, wood, W / 2, H / 2, 0), box(W + 0.14, H, 0.07, tile, 0, H / 2, D / 2), box(W + 0.3, 0.08, D + 0.3, wood, 0, H + 0.04, 0));
    g.add(box(W, 0.04, D, std(0x9fb4be), 0, 0.02, 0));
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), metal); pipe.position.set(0, 1.7, D / 2 - 0.12); g.add(pipe);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.1, 0.07, 14), metal); head.position.set(0, 2.05, D / 2 - 0.3); head.rotation.x = 0.4; g.add(head);
    // 커튼: 비어 있으면 한쪽으로 모여 있고, 사용 중이면 닫혀서 안쪽 실루엣이 비쳐요
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, W + 0.1, 8), metal); rod.rotation.z = Math.PI / 2; rod.position.set(0, 2.1, -D / 2); g.add(rod);
    const cc = document.createElement('canvas'); cc.width = 128; cc.height = 64; const cg = cc.getContext('2d'); cg.fillStyle = '#bfe6f5'; cg.fillRect(0, 0, 128, 64); cg.fillStyle = '#ffffff'; for (let k = 0; k < 8; k++) cg.fillRect(k * 16 + 2, 0, 6, 64);
    const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace;
    const door = new THREE.Mesh(new THREE.PlaneGeometry(W, 1.95, 12, 1), new THREE.MeshStandardMaterial({ map: ct, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }));
    door.position.set(0, 1.1, -D / 2); door.geometry.translate(W / 2, 0, 0); door.position.x = -W / 2; g.add(door);
    const lb = label(); lb.position.set(0, H + 0.4, -D / 2 - 0.16); g.add(lb);
    scene.add(g);
    // 벽은 지나갈 수 없게
    for (const dz of [-0.6, 0, 0.6]) { world.circles.push({ x: s.x - W / 2, z: s.z + dz, r: 0.22 }); world.circles.push({ x: s.x + W / 2, z: s.z + dz, r: 0.22 }); }
    for (const dx of [-0.5, 0, 0.5]) world.circles.push({ x: s.x + dx, z: s.z + D / 2, r: 0.22 });
    return { i, x: s.x, z: s.z, door, busyLocal: false };
  });
  const tmp = new THREE.Vector3();
  const front = (s) => ({ x: s.x, z: s.z - D / 2 - 1.0 });
  return {
    stalls,
    // remoteBusy(i): 다른 접속자가 쓰는 칸인지
    nearest(px, pz) { let best = null, bd = 3.2; for (const s of stalls) { const f = front(s), d = Math.hypot(px - f.x, pz - f.z); if (d < bd) { bd = d; best = s; } } return best ? { s: best, d: bd } : null; },
    front, inside: (s) => ({ x: s.x, z: s.z + 0.05 }),
    update(dt, time, busy) {   // busy: Set of 사용 중인 칸 번호
      for (const s of stalls) {
        const b = busy.has(s.i);
        s.open = (s.open ?? 1) + ((b ? 0 : 1) - (s.open ?? 1)) * (1 - Math.exp(-6 * dt));
        s.door.scale.x = 0.18 + 0.82 * (1 - s.open); s.door.position.x = -W / 2 + s.open * 0.0;
        if (b) { s.t = (s.t || 0) - dt; if (s.t <= 0) { s.t = 0.06; tmp.set(s.x, heightAt(s.x, s.z) + 1.9, s.z + D / 2 - 0.35); fx.splash(tmp, 2, 0.35); } }
      }
    }
  };
}
