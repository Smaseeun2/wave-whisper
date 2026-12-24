// 나뭇가지로 모래에 그림 그리기: 선(홈 + 양옆 모래 둔덕)을 지면에 얹고, 놓은 뒤 1분 동안 서서히 사라짐
import * as THREE from 'three';
import { heightAt, washEdgeZ } from './terrain.js';

const MAX_PTS = 500, MAX_STROKES = 70;
const HOLD = 40, FADE = 20;      // 놓은 뒤 유지 40초 + 서서히 사라짐 20초 = 약 1분

function strip(color, opacity, width, dy, order) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PTS * 2 * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(MAX_PTS * 2 * 3).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const idx = [];
  for (let i = 0; i < MAX_PTS - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  geo.setDrawRange(0, 0);
  const mat = new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = order;
  mesh.userData = { width, dy, base: opacity };
  return mesh;
}

// shortcut: 남이 그린 선(wet=false)은 우리 쪽 파도로 지우지 않아요 (파도 시간이 접속자마다 달라서 멀쩡한 선이 사라졌어요)
export function createSandDraw(scene, wet = true) {
  const strokes = [];
  let cur = null, pen = false;   // pen: 그리는 중(파도에 지워져도 이어서 그려요)

  function rebuild(s) {
    const n = s.pts.length;
    for (const m of [s.berm, s.groove]) {
      const pos = m.geometry.attributes.position.array, { width, dy } = m.userData;
      for (let i = 0; i < n; i++) {
        const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(n - 1, i + 1)], p = s.pts[i];
        let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const hw = width / 2;
        for (let k = 0; k < 2; k++) {
          const sg = k ? -1 : 1, x = p.x - dz * hw * sg, z = p.z + dx * hw * sg;
          const o = (i * 2 + k) * 3;
          pos[o] = x; pos[o + 1] = heightAt(x, z) + dy; pos[o + 2] = z;
        }
      }
      m.geometry.attributes.position.needsUpdate = true;
      m.geometry.setDrawRange(0, Math.max(0, n - 1) * 6);
    }
  }

  function begin(x, z) {
    pen = true;
    cur = { pts: [{ x, z }, { x: x + 0.02, z }], berm: strip(0xfff1cf, 0.4, 0.17, 0.035, 2), groove: strip(0xa8895a, 0.5, 0.062, 0.045, 3), t0: null, age: 0, steps: 0, inside: false, fac: 1 };
    scene.add(cur.berm, cur.groove); strokes.push(cur); rebuild(cur);
    while (strokes.length > MAX_STROKES) remove(strokes[0]);
  }
  function add(x, z) {
    if (!cur && pen) { if (wet && washEdgeZ(x, clock) + 0.05 > z) return; begin(x, z); return; }
    if (!cur || cur.pts.length >= MAX_PTS) return;
    if (wet && washEdgeZ(x, clock) + 0.05 > z) return;   // 물이 닿은 자리는 그려지지 않아요
    const l = cur.pts[cur.pts.length - 1];
    if (Math.hypot(x - l.x, z - l.z) < 0.05) return;
    cur.pts.push({ x, z }); rebuild(cur);
  }
  function end() { cur = null; pen = false; }
  function remove(s) {
    scene.remove(s.berm, s.groove);
    for (const m of [s.berm, s.groove]) { m.geometry.dispose(); m.material.dispose(); }
    const i = strokes.indexOf(s); if (i >= 0) strokes.splice(i, 1);
  }
  // 나뭇가지를 놓으면 호출: 아직 시간이 시작되지 않은 선들의 타이머를 시작
  function release() { cur = null; pen = false; for (const s of strokes) if (s.t0 === null) s.t0 = 0; }
  // 밟기: 선 위로 올라설 때마다 한 번씩 세어, 세 번 밟히면 완전히 지워짐
  function trample(x, z, active = true) {
    for (const s of strokes) {
      if (s === cur) continue;
      let near = false;
      if (active) for (const p of s.pts) { if (Math.abs(p.x - x) < 0.3 && Math.abs(p.z - z) < 0.3 && Math.hypot(p.x - x, p.z - z) < 0.3) { near = true; break; } }
      if (near && !s.inside) s.steps++;
      s.inside = near;
    }
  }
  let clock = 0;
  // 파도가 지나간 자리는 바로 지워요: 젖은 점을 빼고 남은 마른 구간들로 선을 나눔
  function wash() {
    for (const s of strokes.slice()) {
      const wet = s.pts.map((p) => p.z < washEdgeZ(p.x, clock));
      if (!wet.includes(true)) continue;
      const runs = []; let run = null;
      s.pts.forEach((p, i) => { if (wet[i]) { run = null; } else { if (!run) { run = []; runs.push(run); } run.push(p); } });
      const wasCur = s === cur;
      const lastDry = !wet[wet.length - 1];
      remove(s);
      if (wasCur) cur = null;
      runs.forEach((pts, k) => {
        if (pts.length < 2) return;
        const n = { pts, berm: strip(0xfff1cf, 0.4, 0.17, 0.035, 2), groove: strip(0xa8895a, 0.5, 0.062, 0.045, 3), t0: s.t0, age: s.age, steps: s.steps, inside: false, fac: s.fac };
        scene.add(n.berm, n.groove); strokes.push(n); rebuild(n);
        if (wasCur && lastDry && k === runs.length - 1) cur = n;
      });
    }
  }
  function update(dt, time = clock + dt) {
    clock = time; if (wet) wash();
    for (let i = strokes.length - 1; i >= 0; i--) {
      const s = strokes[i];
      s.fac += (Math.max(0, 1 - s.steps / 3) - s.fac) * (1 - Math.exp(-10 * dt));
      if (s.steps >= 3 && s.fac < 0.03) { remove(s); continue; }
      let k = 1;
      if (s.t0 !== null) {
        s.t0 += dt;
        k = s.t0 < HOLD ? 1 : 1 - (s.t0 - HOLD) / FADE;
        if (k <= 0) { remove(s); continue; }
      }
      k *= s.fac;
      s.berm.material.opacity = s.berm.userData.base * k; s.groove.material.opacity = s.groove.userData.base * k;
    }
  }
  return { begin, add, end, release, update, trample, get count() { return strokes.length; }, get points() { return strokes.reduce((a, s) => a + s.pts.length, 0); }, get drawing() { return !!cur; } };
}
