// 서핑보드와 바나나보트: 모델 + 모래사장 선착장(바나나보트 · 안내 팻말 · 서핑보드 거치대)
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { createAnimal, FUR_PALETTE } from './animal.js';
import { sign } from './world.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const rnd = (a, b) => a + Math.random() * (b - a);

export const DOCK = { x: 46, z: 3.4 };      // 모래사장 쪽 안내 팻말·보드 거치대 자리
export const BB = { x: 46, zBanana: -6.5 };   // 바나나보트가 떠서 기다리는 얕은 바다 자리

// ── 서핑보드: 길이는 로컬 z 방향 ──
const BOARD_COLORS = [0x2ec4d6, 0xff6b6b, 0xffc93c, 0x7bd88f, 0xb388ff, 0xff9f68];
export function createSurfboard(color = BOARD_COLORS[Math.floor(Math.random() * BOARD_COLORS.length)]) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), std(color, { roughness: 0.35 }));
  top.scale.set(0.3, 0.05, 0.92); g.add(top);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), std(0xffffff, { roughness: 0.4 }));
  stripe.scale.set(0.07, 0.055, 0.9); stripe.position.y = 0.003; g.add(stripe);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), std(0x333840));
  fin.position.set(0, -0.1, -0.62); fin.rotation.x = -0.3; g.add(fin);
  g.userData.len = 1.84;
  return g;
}

// ── 바나나보트: 로컬 +z 가 앞. 4명이 일렬로 앉음 ──
export function createBananaBoat() {
  const g = new THREE.Group();
  const L = 2.6, R = 0.36;
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => {
    const z = -L + (i / 12) * 2 * L;
    return new THREE.Vector3(0, 0.55 * (z / L) ** 2, z);
  }));
  const bananaMat = std(0xffd21f, { roughness: 0.35 });
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, R, 12), bananaMat));
  // 양 끝 꼭지(바나나 꼭지: 갈색)
  for (const s of [-1, 1]) {
    const p = curve.getPoint(s > 0 ? 1 : 0);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(R * 0.92, 12, 10), std(0x6b4a2a, { roughness: 0.7 }));
    tip.scale.set(1, 1, 0.55); tip.position.copy(p).add(new THREE.Vector3(0, 0.04, s * (R * 0.5))); g.add(tip);
  }
  // 줄무늬 띠(바나나 껍질 선) + 손잡이 고리
  const stripeMat = std(0xe6b800, { roughness: 0.45 });
  for (const s of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.025, 6), stripeMat);
    line.position.x = s * (R * 0.98); g.add(line);
  }
  const seats = [];
  const gripMat = std(0xf3f0ea, { roughness: 0.6 });
  for (let i = 0; i < 5; i++) {
    const z = 1.9 - i * 0.95;                       // 0번 자리가 맨 앞
    const y = 0.55 * (z / L) ** 2 + R;
    for (const sx of [-1, 1]) {
      const grip = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 12), gripMat);
      grip.position.set(sx * (R + 0.02), y - 0.08, z + 0.2); grip.rotation.y = Math.PI / 2; g.add(grip);
    }
    seats.push({ z, y });
  }
  g.userData.seats = seats;
  return g;
}

// 모래사장의 안내 팻말 + 서핑보드 거치대
export function createDock(scene, world) {
  const root = new THREE.Group(); scene.add(root);
  const sg = sign('🍌 바나나보트\n모터보트가 신나게 끌어줘요!', { w: 2.6, h: 1.1, bg: '#ffe066', fg: '#7a4b00', font: 'bold 48px "Malgun Gothic",sans-serif' });
  sg.position.set(DOCK.x - 2.2, heightAt(DOCK.x - 2.2, DOCK.z + 0.5) + 1.6, DOCK.z + 0.5); root.add(sg);
  world.circles.push({ x: DOCK.x - 2.2, z: DOCK.z + 0.5, r: 0.4 });
  // 서핑보드 거치대 (대여소에서 빌리는 보드도 이 색들)
  const rack = new THREE.Group();
  const wood = std(0x8a5a35, { roughness: 0.85 });
  rack.add(new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 0.5), wood));
  rack.children[0].position.set(0, 0.05, 0);
  for (const sx of [-1.4, 1.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 0.1), wood); p.position.set(sx, 0.65, 0); rack.add(p); }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.08, 0.08), wood); bar.position.set(0, 1.0, 0.1); rack.add(bar);
  BOARD_COLORS.slice(0, 5).forEach((c, i) => {
    const b = createSurfboard(c); b.scale.setScalar(0.95);
    b.rotation.set(-1.35, 0, 0); b.position.set(-1.1 + i * 0.55, 1.0, 0.13 + i * 0.015); rack.add(b);
  });
  const rx = (world.hut ? world.hut.x + 6.8 : DOCK.x + 3.2), rz = (world.hut ? world.hut.z - 0.8 : DOCK.z + 0.5);   // 서핑보드 거치대: 대여소 옆
  rack.position.set(rx, heightAt(rx, rz), rz); root.add(rack);
  world.circles.push({ x: rx - 1.2, z: rz, r: 0.5 }, { x: rx, z: rz, r: 0.5 }, { x: rx + 1.2, z: rz, r: 0.5 });
  return { root };
}

// ── 작은 모터보트: 로컬 +z 가 앞. 뒤쪽(-z)에 견인 고리, 가운데 운전석 ──
export function createMotorBoat() {
  const g = new THREE.Group();
  const hullShape = new THREE.Shape([[0, -1.9], [0.62, -0.7], [0.74, 1.35], [-0.74, 1.35], [-0.62, -0.7]].map(([x, y]) => new THREE.Vector2(x, y)));
  const lower = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 0.2, bevelEnabled: false }), std(0xd9342f, { roughness: 0.45 }));
  lower.rotation.x = -Math.PI / 2;                      // 모양의 y(-)가 앞(+z)이 되도록
  const upper = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 0.32, bevelEnabled: false }), std(0xfbfaf6, { roughness: 0.4 }));
  upper.rotation.x = -Math.PI / 2; upper.position.y = 0.2; upper.scale.set(1.03, 1.03, 1);
  g.add(lower, upper);
  const deck = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 0.02, bevelEnabled: false }), std(0xc9b48a, { roughness: 0.9 }));
  deck.rotation.x = -Math.PI / 2; deck.position.y = 0.5; deck.scale.set(0.9, 0.9, 1); g.add(deck);
  // 운전석 + 계기판 + 앞유리
  g.add(box3(0.9, 0.26, 0.5, std(0xf4f1ea), 0, 0.64, -0.3));
  g.add(box3(0.9, 0.34, 0.22, std(0xf4f1ea), 0, 0.7, 0.42));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.42), new THREE.MeshStandardMaterial({ color: 0xbfe6f5, transparent: true, opacity: 0.4, roughness: 0.1, side: THREE.DoubleSide }));
  glass.position.set(0, 1.1, 0.5); glass.rotation.x = -0.35; g.add(glass);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 6, 14), std(0x222428)); wheel.position.set(0, 0.98, 0.36); wheel.rotation.x = 1.0; g.add(wheel);
  // 뒤쪽 선외기 엔진 + 견인 고리
  g.add(box3(0.26, 0.5, 0.3, std(0x2b2d33, { metalness: 0.3 }), 0, 0.5, -1.95));
  g.add(box3(0.06, 0.45, 0.1, std(0x888d96, { metalness: 0.6 }), 0, 0.12, -2.05));
  const hitch = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 12), std(0x888d96, { metalness: 0.7 })); hitch.position.set(0, 0.62, -1.55); g.add(hitch);
  g.userData.hitch = new THREE.Vector3(0, 0.62, -1.55);
  g.userData.driver = new THREE.Vector3(0, 0.5, -0.32);   // 앉는 위치(루트)
  // 작은 깃발
  g.add(box3(0.02, 0.5, 0.02, std(0x666a72), 0.36, 1.1, -0.55));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), new THREE.MeshBasicMaterial({ color: 0xffc21a, side: THREE.DoubleSide })); flag.position.set(0.47, 1.28, -0.55); g.add(flag);
  return g;
}
function box3(w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
