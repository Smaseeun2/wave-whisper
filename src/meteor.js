// 별똥별: 밤에 가끔 화면 윗부분에 나타났다 떨어져요. 떨어지는 동안 화면 안에 있으면 소원을 빌 수 있어요.
import * as THREE from 'three';

export function createMeteor({ scene, camera, sound }) {
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,246,200,0.9)'); gr.addColorStop(1, 'rgba(255,240,180,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const N = 16, trail = [];
  const grp = new THREE.Group(); grp.visible = false; scene.add(grp);
  for (let i = 0; i < N; i++) {
    const m = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false });
    const s = new THREE.Sprite(m); s.renderOrder = 8; grp.add(s); trail.push(s);
  }
  const S = { on: false, t: 0, dur: 1.9, a: new THREE.Vector3(), b: new THREE.Vector3(), head: new THREE.Vector3(), wished: false, next: 10 };
  const tmp = new THREE.Vector3();
  function spawn() {
    // 화면 윗부분의 한 점에서 시작해서 비스듬히 떨어져요 (항상 화면 안에서 시작)
    const nx = (Math.random() * 1.2 - 0.6), ny = 0.35 + Math.random() * 0.45, dir = Math.random() < 0.5 ? -1 : 1;
    const A = new THREE.Vector3(nx, ny, 0.5).unproject(camera), B = new THREE.Vector3(nx + dir * (0.45 + Math.random() * 0.25), ny - (0.28 + Math.random() * 0.2), 0.5).unproject(camera);
    const o = camera.position, dA = A.sub(o).normalize().multiplyScalar(320), dB = B.sub(o).normalize().multiplyScalar(320);
    S.a.copy(o).add(dA); S.b.copy(o).add(dB);
    S.on = true; S.t = 0; S.wished = false; grp.visible = true; sound.meteor?.();
  }
  const inView = (p) => { tmp.copy(p).project(camera); return tmp.z < 1 && Math.abs(tmp.x) < 0.98 && Math.abs(tmp.y) < 0.98; };
  return {
    get active() { return S.on; },
    // 지금 소원을 빌 수 있나: 별똥별이 화면 안에서 떨어지는 중이고 아직 안 빌었을 때
    get wishable() { return S.on && !S.wished && S.t < S.dur && inView(S.head); },
    wish() { S.wished = true; sound.meteorWish?.(); },
    spawn,
    update(dt, night, allowSpawn) {
      if (!night) { S.on = false; grp.visible = false; S.next = 8 + Math.random() * 10; return; }
      if (!S.on) { if (allowSpawn) { S.next -= dt; if (S.next <= 0) { S.next = 25 + Math.random() * 40; spawn(); } } return; }
      S.t += dt;
      const k = S.t / S.dur;
      if (k >= 1.25) { S.on = false; grp.visible = false; return; }
      for (let i = 0; i < N; i++) {
        const kk = Math.max(0, Math.min(1, k - i * 0.022));
        trail[i].position.lerpVectors(S.a, S.b, kk * kk * 0.4 + kk * 0.6);
        const fade = (1 - i / N) * Math.min(1, (1.25 - k) * 3) * (k - i * 0.022 > 0 ? 1 : 0);
        trail[i].material.opacity = fade * (i === 0 ? 1 : 0.7); trail[i].scale.setScalar((i === 0 ? 20 : 15 * (1 - i / N) + 2));
      }
      S.head.copy(trail[0].position);
    }
  };
}
