// 샤워실 옆 바람 분사기: 1인칭으로 발을 내려다보며, 총처럼 생긴 분사기로 발 사이에 낀 흙을 문질러 날려요.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

export const BLOWER = { x: -42, z: 48 };   // 기계 위치 (서 있는 자리는 x-1.3)
const DECK_TOP = heightAt(0, 45) + 0.12 + 0.05;   // 보드워크 널빤지 윗면 높이
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });

// 권총 모양 분사기 (총구가 -z 쪽)
function makeGun() {
  const g = new THREE.Group(), metal = std(0xc8ced4, { metalness: 0.6, roughness: 0.3 }), body = std(0x2c7fb8), dark = std(0x2b2d33);
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.085, 0.3), body); slide.position.set(0, 0.04, -0.05); g.add(slide);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.16, 12), metal); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.04, -0.27); g.add(barrel);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 12), dark); tip.rotation.x = Math.PI / 2; tip.position.set(0, 0.04, -0.36); g.add(tip);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.17, 0.08), dark); grip.position.set(0, -0.08, 0.06); grip.rotation.x = -0.2; g.add(grip);
  const trig = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.02), metal); trig.position.set(0, -0.02, -0.03); g.add(trig);
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 12, Math.PI), metal); guard.position.set(0, -0.025, -0.03); guard.rotation.y = Math.PI / 2; g.add(guard);
  const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8), dark); hose.rotation.x = Math.PI / 2 - 0.3; hose.position.set(0, -0.0, 0.17); g.add(hose);
  return g;
}

export function createBlower({ scene, world, fx, sound, avatar, player, toast, canvas, camera }) {
  const g = new THREE.Group(); g.position.set(BLOWER.x, heightAt(BLOWER.x, BLOWER.z), BLOWER.z); scene.add(g);
  const metal = std(0xc8ced4, { metalness: 0.6, roughness: 0.3 }), body = std(0x2c7fb8), dark = std(0x2b2d33);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.4), body); post.position.y = 0.65; g.add(post);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.46), metal); top.position.y = 1.35; g.add(top);
  const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16), dark); grill.rotation.x = Math.PI / 2; grill.position.set(0, 0.95, -0.21); g.add(grill);
  const hook = makeGun(); hook.position.set(-0.4, 0.75, -0.05); hook.rotation.set(0, Math.PI / 2, 0.15); hook.scale.setScalar(1.3); g.add(hook);   // 옆면 걸이에 꽂혀 있는 분사기
  const hoseM = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 20, Math.PI * 1.1), dark); hoseM.position.set(-0.3, 0.45, -0.05); hoseM.rotation.y = Math.PI / 2; g.add(hoseM);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const cg = c.getContext('2d');
  cg.fillStyle = '#1f3a33'; cg.fillRect(0, 0, 256, 96); cg.fillStyle = '#fff'; cg.font = 'bold 40px "Malgun Gothic",sans-serif'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText('바람 분사기', 128, 50);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.17), new THREE.MeshBasicMaterial({ map: tx })); sign.position.set(0, 1.12, -0.211); sign.rotation.y = Math.PI; g.add(sign);
  world.circles.push({ x: BLOWER.x, z: BLOWER.z, r: 0.42 });

  const stand = { x: BLOWER.x - 1.3, z: BLOWER.z - 0.15 };
  const lift = DECK_TOP - heightAt(stand.x, stand.z);   // 널빤지 위로 발을 올려요
  const S = { on: false, grains: [], flying: [], hold: false, cd: 0, ptr: null, gun: null, aim: new THREE.Vector3(), prevAim: new THREE.Vector3(), puffT: 0 };
  const gm = std(0x2e1a0c, { roughness: 1 });
  const geo = new THREE.SphereGeometry(1, 7, 6);
  const btn = document.createElement('button'); btn.id = 'blow-hold'; btn.type = 'button'; btn.hidden = true; btn.textContent = '칙~ 불기'; document.body.append(btn);
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); btn.setPointerCapture?.(e.pointerId); S.hold = true; S.ptr = null; });
  for (const t of ['pointerup', 'pointercancel']) btn.addEventListener(t, () => { S.hold = false; });
  canvas?.addEventListener('pointerdown', (e) => { if (!S.on) return; e.stopPropagation(); S.hold = true; S.ptr = { x: e.clientX, y: e.clientY }; }, true);
  window.addEventListener('pointermove', (e) => { if (S.on && S.hold && S.ptr) S.ptr = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('pointerup', (e) => { if (S.on && S.ptr) { S.hold = false; S.ptr = null; } });
  window.addEventListener('keydown', (e) => {
    if (!S.on) return;
    if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); S.hold = true; S.ptr = null; }
    else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) stop(false);
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'KeyE') S.hold = false; });
  window.addEventListener('blur', () => { S.hold = false; });

  const camPos = () => new THREE.Vector3(stand.x, DECK_TOP + 0.62, stand.z + 0.22);
  const lookPos = () => new THREE.Vector3(stand.x, DECK_TOP + 0.03, stand.z - 0.1);

  function start(n) {
    S.on = true; S.hold = false; S.cd = 0; S.ptr = null;
    player.rest = null; player.emote = null; player.vel.set(0, 0, 0);
    player.pos.set(stand.x, 0, stand.z); player.yaw = Math.PI;
    avatar.setFirstPerson?.(true);
    avatar.root.position.set(stand.x, DECK_TOP, stand.z); avatar.root.rotation.y = Math.PI; avatar.root.updateMatrixWorld(true);
    for (let i = 0; i < n; i++) {   // 발등과 발가락 사이에 낀 흙 알갱이
      const m = new THREE.Mesh(geo, gm), foot = i % 2 ? 1 : -1, k = (i / 2) | 0, nn = Math.ceil(n / 2);
      const toe = nn > 1 ? k / (nn - 1) : 0.5;
      m.scale.setScalar(0.022 + ((i * 7) % 4) * 0.006);
      m.position.set(foot * 0.15 + ((i * 0.37) % 1 - 0.5) * 0.12, 0.1 + ((i * 0.53) % 1) * 0.02, 0.0 + toe * 0.22);
      m.userData = { base: m.position.clone(), prog: 0 }; avatar.root.add(m); S.grains.push(m);
    }
    S.gun = makeGun(); scene.add(S.gun);
    btn.hidden = false; document.body.classList.add('blowing');
    toast('분사기로 발의 흙을 문질러 날려 보세요 (화면을 누른 채 움직이기)', 3200);
  }
  function stop(done) {
    if (!S.on) return;
    S.on = false; btn.hidden = true; document.body.classList.remove('blowing');
    avatar.setFirstPerson?.(false);
    for (const m of S.grains) m.removeFromParent(); S.grains.length = 0;
    if (S.gun) { scene.remove(S.gun); S.gun = null; }
    if (done) { toast('발이 뽀송해졌어요', 2400); sound.ding?.(); }
  }
  const tmp = new THREE.Vector3(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(DECK_TOP + 0.1));
  function aimPoint() {
    if (S.ptr) {
      ndc.set(S.ptr.x / innerWidth * 2 - 1, -(S.ptr.y / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, tmp)) return tmp.clone();
    }
    // 포인터가 없으면(키보드·버튼) 남은 알갱이 중 가장 가까운 곳을 겨눠요
    const m = S.grains[S.grains.length - 1];
    if (m) { m.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(m.matrixWorld); }
    return new THREE.Vector3(stand.x, DECK_TOP + 0.1, stand.z - 0.1);
  }
  function update(dt, time) {
    for (let i = S.flying.length - 1; i >= 0; i--) {
      const f = S.flying[i]; f.life -= dt; f.v.y -= 5 * dt; f.m.position.addScaledVector(f.v, dt);
      f.m.scale.multiplyScalar(Math.max(0, 1 - dt * 1.2));
      if (f.life <= 0) { f.m.removeFromParent(); S.flying.splice(i, 1); }
    }
    if (!S.on) return;
    player.pos.set(stand.x, 0, stand.z); player.vel.set(0, 0, 0); player.yaw = Math.PI;
    const A = aimPoint();
    S.aim.lerp(A, 1 - Math.exp(-18 * dt));
    // 분사기: 화면 오른쪽 아래에서 겨눈 곳을 향해요
    camera.updateMatrixWorld(true);
    const hp = new THREE.Vector3(0.18, -0.16, -0.38).applyMatrix4(camera.matrixWorld);
    S.gun.position.copy(hp); S.gun.lookAt(S.aim);
    if (!S.hold) return;
    const speed = S.aim.distanceTo(S.prevAim) / Math.max(dt, 0.001); S.prevAim.copy(S.aim);
    S.cd -= dt; if (S.cd <= 0) { S.cd = 0.28; sound.hiss?.(); }
    S.puffT -= dt;
    if (S.puffT <= 0) { S.puffT = 0.05; fx.sandPuff?.(S.aim.clone(), 1, 0.35); }
    // 겨눈 곳 주변 알갱이는 흔들리다가, 문지르면(움직이면) 빨리 떨어져 날아가요
    for (let i = S.grains.length - 1; i >= 0; i--) {
      const m = S.grains[i]; m.updateWorldMatrix(true, false);
      tmp.setFromMatrixPosition(m.matrixWorld);
      if (tmp.distanceTo(S.aim) > 0.085) continue;
      m.userData.prog += dt * (0.8 + Math.min(speed, 1.5) * 2.2);
      m.position.x = m.userData.base.x + Math.sin(time * 70 + i) * 0.003; m.position.z = m.userData.base.z + Math.cos(time * 63 + i) * 0.003;
      if (m.userData.prog >= 0.7) {
        S.grains.splice(i, 1); const wp = tmp.clone(); avatar.root.remove(m); m.position.copy(wp); scene.add(m);
        const dir = wp.clone().sub(S.gun.position).setY(0).normalize();
        S.flying.push({ m, v: new THREE.Vector3(dir.x * 2.5 + (Math.random() - 0.5), 1.4 + Math.random(), dir.z * 2.5 + (Math.random() - 0.5)), life: 0.9 });
        sound.sparkle?.(0.6);
      }
    }
    if (!S.grains.length) stop(true);
  }
  return {
    get active() { return S.on; },
    lift, stand, start, stop, update,
    camFP(cam) { if (!S.on) return false; cam.position.copy(camPos()); cam.lookAt(lookPos()); return true; },
    near(px, pz) { return Math.hypot(px - stand.x, pz - stand.z); }
  };
}
