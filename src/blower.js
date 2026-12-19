// 샤워실 옆 윈드 건: 발을 클로즈업해서, 발가락 사이에 낀 흙 알갱이를 바람으로 불어 내요.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

export const BLOWER = { x: -42, z: 48 };   // 기계 위치 (서 있는 자리는 x-1.2)
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });

export function createBlower({ scene, world, fx, sound, avatar, player, toast }) {
  const g = new THREE.Group(); g.position.set(BLOWER.x, heightAt(BLOWER.x, BLOWER.z), BLOWER.z); scene.add(g);
  const metal = std(0xc8ced4, { metalness: 0.6, roughness: 0.3 }), body = std(0x2c7fb8), dark = std(0x2b2d33);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.4), body); post.position.y = 0.65; g.add(post);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.46), metal); top.position.y = 1.35; g.add(top);
  const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16), dark); grill.rotation.x = Math.PI / 2; grill.position.set(0, 0.95, -0.21); g.add(grill);
  // 호스 + 노즐 (발 쪽을 향해요)
  const hose = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 20, Math.PI * 1.2), dark); hose.position.set(-0.28, 0.5, -0.1); hose.rotation.y = Math.PI / 2; g.add(hose);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.28, 10), metal); nozzle.rotation.z = Math.PI / 2; nozzle.position.set(-0.62, 0.2, -0.1); g.add(nozzle);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const cg = c.getContext('2d');
  cg.fillStyle = '#1f3a33'; cg.fillRect(0, 0, 256, 96); cg.fillStyle = '#fff'; cg.font = 'bold 44px "Malgun Gothic",sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText('바람 건', 128, 50);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.17), new THREE.MeshBasicMaterial({ map: tx })); sign.position.set(0, 1.12, -0.211); sign.rotation.y = Math.PI; g.add(sign);
  world.circles.push({ x: BLOWER.x, z: BLOWER.z, r: 0.42 });

  const stand = { x: BLOWER.x - 1.3, z: BLOWER.z - 0.15 };
  const S = { on: false, grains: [], t: 0, hold: false, cd: 0 };
  const gm = std(0x4a2f1a, { roughness: 1 });
  const geo = new THREE.SphereGeometry(1, 6, 5);
  const btn = document.createElement('button'); btn.id = 'blow-hold'; btn.type = 'button'; btn.hidden = true; btn.textContent = '칙~ 불기'; document.body.append(btn);
  const setHold = (v) => { S.hold = v; };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); btn.setPointerCapture?.(e.pointerId); setHold(true); });
  for (const t of ['pointerup', 'pointercancel']) btn.addEventListener(t, () => setHold(false));
  window.addEventListener('keydown', (e) => {
    if (!S.on) return;
    if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); setHold(true); }
    else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) stop(false);
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'KeyE') setHold(false); });
  window.addEventListener('blur', () => setHold(false));

  function start(n) {
    S.on = true; S.t = 0; S.hold = false; S.cd = 0;
    player.rest = null; player.emote = null; player.vel.set(0, 0, 0);
    player.pos.set(stand.x, 0, stand.z); player.yaw = Math.PI;
    for (let i = 0; i < n; i++) {   // 발가락 사이·발등에 낀 흙 알갱이
      const m = new THREE.Mesh(geo, gm), foot = i % 2 ? 1 : -1, r = 0.022 + (i % 3) * 0.01;
      m.scale.setScalar(r);
      m.position.set(foot * 0.15 + ((i * 0.37) % 1 - 0.5) * 0.14, 0.05 + ((i * 0.53) % 1) * 0.07, 0.0 + ((i * 0.71) % 1) * 0.26);
      m.userData.base = m.position.clone(); avatar.root.add(m); S.grains.push(m);
    }
    btn.hidden = false; document.body.classList.add('blowing');
    toast('버튼을 누르고 있으면 바람이 나와요', 2600);
  }
  function stop(done) {
    if (!S.on) return;
    S.on = false; btn.hidden = true; document.body.classList.remove('blowing');
    for (const m of S.grains) m.removeFromParent(); S.grains.length = 0; S.flying = [];
    if (done) { toast('발이 뽀송해졌어요', 2400); sound.ding?.(); }
  }
  S.flying = [];
  const tmp = new THREE.Vector3();
  function update(dt, time) {
    for (let i = S.flying.length - 1; i >= 0; i--) {
      const f = S.flying[i]; f.life -= dt; f.v.y -= 6 * dt; f.m.position.addScaledVector(f.v, dt);
      f.m.scale.multiplyScalar(Math.max(0, 1 - dt * 1.5));
      if (f.life <= 0) { f.m.removeFromParent(); S.flying.splice(i, 1); }
    }
    if (!S.on) return;
    player.pos.set(stand.x, 0, stand.z); player.vel.set(0, 0, 0); player.yaw = Math.PI;
    S.t += dt;
    for (const m of S.grains) { m.position.y = m.userData.base.y + Math.sin(time * 3 + m.userData.base.x * 20) * 0.002; }
    if (S.hold) {
      S.cd -= dt;
      // 노즐에서 발 쪽으로 바람
      tmp.set(BLOWER.x - 0.62, heightAt(BLOWER.x, BLOWER.z) + 0.2, BLOWER.z - 0.1);
      if (Math.random() < dt * 30) fx.sandPuff?.(tmp.clone().lerp(new THREE.Vector3(stand.x, tmp.y, stand.z), Math.random()), 1, 0.5);
      if (S.cd <= 0) {
        S.cd = 0.32; sound.hiss?.();
        const m = S.grains.pop();
        if (m) {   // 알갱이 하나가 휙 날아가요
          avatar.root.remove(m); m.position.copy(m.userData.base).applyMatrix4(avatar.root.matrixWorld); scene.add(m);
          S.flying.push({ m, v: new THREE.Vector3(-3 - Math.random() * 2, 1.2 + Math.random(), -0.5 + Math.random()), life: 0.9 });
        }
        if (!S.grains.length) stop(true);
      }
    }
  }
  return {
    get active() { return S.on; },
    stand, start, stop, update,
    near(px, pz) { return Math.hypot(px - stand.x, pz - stand.z); }
  };
}
