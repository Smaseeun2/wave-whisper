// 비치발리볼 미니게임: 공을 들고 코트에 들어가 상대(수달)와 랠리를 이어 가는 게임
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { createAnimal } from './animal.js';

const G = 9.0;           // 살짝 느린 중력 (공이 둥실 뜸)
const BR = 0.32;         // 공 반지름
const NET_H = 2.43;
const REACH = 2.2;       // 받아칠 수 있는 거리
const rnd = (a, b) => a + Math.random() * (b - a);

export function createVolleyball({ scene, world, fx, sound, hooks }) {
  const court = world.court;
  const opp = createAnimal({ fur: 0x7d8a96 });
  opp.root.visible = false;
  scene.add(opp.root);
  const oppPos = new THREE.Vector3(court.cx + 4, 0, court.cz);
  let oppHitT = 0;

  // 공 그림자 + 착지 표시
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.visible = false; shadow.renderOrder = 2;
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.visible = false; marker.renderOrder = 2;
  scene.add(shadow, marker);

  const vb = {
    active: false, state: 'off', rally: 0, best: 0, result: '', ball: null, lastHitter: null,
    landing: null, oppDecided: false, oppMiss: false, hitCooldown: 0, overT: 0,
    reach: false, oppAnim: 'idle', opp, oppPos, side: 1      // side: +1 = 내가 왼쪽(−x) 편, −1 = 오른쪽(+x) 편
  };
  try { vb.best = Number(localStorage.getItem('beach-vb-best') || 0) || 0; } catch { /* 무시 */ }

  const playerHalf = () => vb.side > 0
    ? { minX: court.minX + 0.6, maxX: court.netX - 0.7, minZ: court.minZ + 0.6, maxZ: court.maxZ - 0.6 }
    : { minX: court.netX + 0.7, maxX: court.maxX - 0.6, minZ: court.minZ + 0.6, maxZ: court.maxZ - 0.6 };
  vb.playerHalf = playerHalf;
  vb.chooseSide = (p) => { vb.side = p.x < court.netX ? 1 : -1; };
  // 내 쪽 / 상대 쪽 x 범위
  const oppRange = (m0, m1) => (vb.side > 0 ? [court.netX + m0, court.maxX - m1] : [court.minX + m1, court.netX - m0]);
  const myRange = (m0, m1) => (vb.side > 0 ? [court.minX + m1, court.netX - m0] : [court.netX + m0, court.maxX - m1]);
  const onOppSide = (x) => (x - court.netX) * vb.side > 0;

  function inStartZone(p) {
    return p.x > court.minX - 1.5 && p.x < court.maxX + 1.5 && Math.abs(p.x - court.netX) > 0.5 && p.z > court.minZ - 1.2 && p.z < court.maxZ + 1.2;
  }
  vb.inStartZone = inStartZone;

  // 코트 바닥판은 평평(중앙 높이)이라 바다 쪽 절반은 모래보다 살짝 떠 있음 → 표시들이 그 밑에 가려지지 않게 높이를 맞춤
  const floorY = heightAt(court.cx, court.cz) + 0.012;
  function groundY(x, z) {
    const g = heightAt(x, z);
    const inCourt = x > court.minX - 0.2 && x < court.maxX + 0.2 && z > court.minZ - 0.2 && z < court.maxZ + 0.2;
    return inCourt ? Math.max(g, floorY) : g;
  }

  function predictLanding(b) {
    const y0 = b.pos.y - BR, vy = b.vel.y;
    const t = (vy + Math.sqrt(Math.max(vy * vy + 2 * G * y0, 0))) / G;
    return { x: b.pos.x + b.vel.x * t, z: b.pos.z + b.vel.z * t, t };
  }

  // 목표 지점에 T초 뒤 도착하도록 발사. 네트를 넘도록 필요하면 T 를 늘립니다.
  function launch(b, target, T0) {
    const from = b.pos;
    let T = T0, vx = 0, vy = 0, vz = 0;
    for (let i = 0; i < 12; i++) {
      vx = (target.x - from.x) / T; vz = (target.z - from.z) / T;
      vy = (BR - from.y + 0.5 * G * T * T) / T;
      const tc = (court.netX - from.x) / (vx || 1e-6);
      if (tc <= 0 || tc >= T) break;
      const yAt = from.y + vy * tc - 0.5 * G * tc * tc;
      if (yAt > NET_H + BR + 0.4) break;
      T += 0.1;
    }
    b.vel.set(vx, vy, vz);
    b.landing = predictLanding(b);
  }

  function setBallVisual(b) { b.mesh.position.copy(b.pos); }

  vb.start = (ball, playerPos) => {
    vb.chooseSide(playerPos);
    vb.active = true; vb.state = 'serve'; vb.rally = 0; vb.ball = ball;
    ball.inGame = true; ball.carried = true;
    vb.lastHitter = null; vb.result = '';
    oppPos.set(court.netX - vb.side * 4, 0, court.cz);
    oppPos.x = court.netX + (vb.side > 0 ? 4 : -4);
    opp.root.visible = true;
    fx.sparkle(new THREE.Vector3(oppPos.x, 1, oppPos.z), new THREE.Color(0xfff0a0), 14);
    hooks.onStart?.();
  };
  // 점수내기: 한 점이 끝나면 같은 편에서 다시 서브
  vb.nextServe = () => {
    const b = vb.ball; if (!b) return;
    b.inGame = true; b.carried = true; b.vel?.set?.(0, 0, 0);
    vb.state = 'serve'; vb.rally = 0; vb.lastHitter = null; vb.result = ''; vb.landing = null;
    vb.oppDecided = false; vb.oppMiss = false; vb.hitCooldown = 0; vb.overT = 0; vb.reach = false;
    marker.visible = false; shadow.visible = false;
    oppPos.x = court.netX + (vb.side > 0 ? 4 : -4); oppPos.z = court.cz;
    hooks.onServe?.();
  };
  vb.stop = (silent) => {
    vb.active = false; vb.state = 'off'; opp.root.visible = false; marker.visible = false; shadow.visible = false;
    if (vb.ball) { vb.ball.inGame = false; }
    hooks.onStop?.(silent);
  };

  // 서브 / 받아치기. holdPos: 공이 손에 있을 때의 위치
  vb.hit = (playerPos, slack = 0) => {
    const b = vb.ball;
    if (!vb.active || !b || vb.hitCooldown > 0) return false;
    const [ta, tb] = oppRange(1.6, 1.0);
    const tgt = { x: rnd(Math.min(ta, tb), Math.max(ta, tb)), z: rnd(court.minZ + 1.0, court.maxZ - 1.0) };
    if (vb.state === 'serve') {
      b.carried = false;
      b.pos.set(playerPos.x + Math.sin(playerPos.yaw) * 0.5, 1.5, playerPos.z + Math.cos(playerPos.yaw) * 0.5);
      launch(b, tgt, 1.5);
      vb.state = 'rally'; vb.lastHitter = 'player'; vb.rally = 1; vb.oppDecided = false; vb.oppMiss = false; vb.hitCooldown = 0.4;
      sound.hit(0.9); hooks.onRally?.(vb.rally);
      return true;
    }
    if (vb.state !== 'rally' || vb.lastHitter !== 'opp') return false;
    const dx = b.pos.x - playerPos.x, dz = b.pos.z - playerPos.z;
    if (Math.hypot(dx, dz) > REACH + slack || b.pos.y > 3.2 || onOppSide(b.pos.x)) return false;
    launch(b, tgt, rnd(1.25, 1.6));
    vb.lastHitter = 'player'; vb.rally++; vb.oppDecided = false; vb.oppMiss = false; vb.hitCooldown = 0.35;
    sound.hit(1);
    fx.sparkle(b.pos, new THREE.Color(0xfff0a0), 6);
    hooks.onRally?.(vb.rally);
    return true;
  };

  function finish(result) {
    vb.state = 'over'; vb.overT = 2.4; vb.result = result;
    if (vb.rally > vb.best) { vb.best = vb.rally; try { localStorage.setItem('beach-vb-best', String(vb.best)); } catch { /* 무시 */ } }
    marker.visible = false;
    if (result === 'win') { sound.win(); fx.confetti(new THREE.Vector3(court.cx, 1.5, court.cz), 70); }
    else sound.fail();
    hooks.onOver?.(result, vb.rally);
  }

  vb.update = (dt, time, player) => {
    vb.hitCooldown = Math.max(0, vb.hitCooldown - dt);
    // 상대 애니메이션
    let oppMode = 'idle', oppSpeed = 0;
    if (vb.active) {
      const b = vb.ball;
      if (vb.state === 'serve') {
        // 공은 플레이어 손에 (main 에서 부모 연결)
      } else if (vb.state === 'rally' && b) {
        // 물리
        b.vel.y -= G * dt;
        b.pos.addScaledVector(b.vel, dt);
        b.mesh.rotation.x += b.vel.z * dt * 1.5; b.mesh.rotation.z -= b.vel.x * dt * 1.5;
        // 상대 코트 쪽으로 오는 공 → 상대가 따라가서 받아침
        if (vb.lastHitter === 'player') {
          const L = b.landing || predictLanding(b);
          const to = new THREE.Vector3(L.x - oppPos.x, 0, L.z - oppPos.z);
          const d = to.length();
          if (d > 0.15) { to.normalize(); oppPos.addScaledVector(to, Math.min(6.5 * dt, d)); oppMode = 'run'; oppSpeed = 1.3; }
          { const [a0, a1] = oppRange(0.8, 0.4); oppPos.x = THREE.MathUtils.clamp(oppPos.x, Math.min(a0, a1), Math.max(a0, a1)); }
          oppPos.z = THREE.MathUtils.clamp(oppPos.z, court.minZ + 0.4, court.maxZ - 0.4);
          const dist = Math.hypot(b.pos.x - oppPos.x, b.pos.z - oppPos.z);
          if (!vb.oppDecided && b.vel.y < 0 && b.pos.y < 1.6 && onOppSide(b.pos.x)) {
            if (dist < 1.9) {
              vb.oppDecided = true;
              const p = THREE.MathUtils.clamp(0.93 - vb.rally * 0.022, 0.38, 0.93);
              if (Math.random() < p) {
                const [m0, m1] = myRange(1.6, 1.2);
                const tgt = { x: rnd(Math.min(m0, m1), Math.max(m0, m1)), z: rnd(court.minZ + 1.0, court.maxZ - 1.0) };
                launch(b, tgt, rnd(1.35, 1.75));
                vb.lastHitter = 'opp'; vb.rally++; oppHitT = 0.4;
                sound.hit(0.9); fx.sparkle(b.pos, new THREE.Color(0xfff0a0), 5);
                hooks.onRally?.(vb.rally);
              } else { vb.oppMiss = true; }
            }
          }
        }
        // 땅에 닿음
        const gy = heightAt(b.pos.x, b.pos.z) + BR;
        if (b.pos.y <= gy && b.vel.y < 0) {
          b.pos.y = gy; sound.bounce(1); fx.sandPuff(b.pos, 5, 0.8);
          if (vb.state === 'rally') {
            // 마지막으로 공을 친 쪽이 득점: 내가 쳤는데 상대 코트에 떨어지면 승리, 상대가 쳤는데 내 코트에 떨어지면 패배
            finish(vb.lastHitter === 'player' ? 'win' : 'lose');
            b.vel.set(b.vel.x * 0.3, 2.2, b.vel.z * 0.3);
          }
        }
        // 착지 예상 표시 (내 코트로 오는 공일 때)
        if (vb.lastHitter === 'opp' && vb.state === 'rally') {
          const L = predictLanding(b);
          marker.visible = true;
          marker.position.set(L.x, groundY(L.x, L.z) + 0.05, L.z);
          marker.scale.setScalar(1 + 0.08 * Math.sin(time * 10));
        } else marker.visible = false;
        // 손 닿는 거리 표시
        vb.reach = vb.lastHitter === 'opp' && Math.hypot(b.pos.x - player.x, b.pos.z - player.z) <= REACH && b.pos.y < 3.2 && !onOppSide(b.pos.x);
      } else if (vb.state === 'over' && b) {
        b.vel.y -= G * dt; b.pos.addScaledVector(b.vel, dt);
        const gy = heightAt(b.pos.x, b.pos.z) + BR;
        if (b.pos.y <= gy) { b.pos.y = gy; b.vel.multiplyScalar(0.5); b.vel.y = Math.abs(b.vel.y) * 0.4; }
        vb.overT -= dt;
        if (vb.overT <= 0) {
          if (hooks.onPointEnd?.(vb.result)) vb.nextServe();
          else { hooks.onReturnBall?.(b); vb.stop(false); }
        }
      }
      if (b) {
        if (vb.state !== 'serve') setBallVisual(b);
        // 공 그림자
        shadow.visible = vb.state !== 'serve';
        shadow.position.set(b.pos.x, groundY(b.pos.x, b.pos.z) + 0.04, b.pos.z);
        const h = Math.max(b.pos.y - BR, 0);
        shadow.scale.setScalar(Math.max(0.35, 1 - h * 0.12));
        shadow.material.opacity = Math.max(0.1, 0.34 - h * 0.04);
      }
      if (oppHitT > 0) { oppHitT -= dt; oppMode = 'hit'; }
      if (vb.state === 'over') oppMode = vb.result === 'win' ? 'idle' : 'cheer';
    }
    // 상대 아바타 갱신
    opp.root.position.set(oppPos.x, heightAt(oppPos.x, oppPos.z), oppPos.z);
    if (vb.ball) opp.root.rotation.y = Math.atan2(vb.ball.pos.x - oppPos.x, vb.ball.pos.z - oppPos.z) + (vb.active ? 0 : 0);
    opp.update(dt, { mode: oppMode, speed: oppSpeed, t: time, hit: 1 - Math.max(oppHitT, 0) / 0.4 });
  };

  // ── 멀티플레이: 다른 접속자가 연 게임 구경 / 같이 하기 ──
  vb.snapshot = (scoreArr) => {
    if (!vb.active || !vb.ball) return null;
    const b = vb.ball, p = new THREE.Vector3(); b.mesh.getWorldPosition(p);
    return { st: vb.state, lh: vb.lastHitter === 'opp' ? 1 : 0, ra: vb.rally, sd: vb.side, bi: Math.max(0, world.balls.indexOf(b)), b: [p.x, p.y, p.z], v: [b.vel.x, b.vel.y, b.vel.z], o: [oppPos.x, oppPos.z], sc: scoreArr || [0, 0, 0] };
  };
  const R = vb.remote = { on: false, s: null, ball: null, vel: new THREE.Vector3(), tgt: new THREE.Vector3(), age: 0, reach: false, lh: false, oppMoved: 0 };
  vb.clearRemote = () => {
    if (!R.on) return;
    R.on = false; R.reach = false; R.s = null;
    if (R.ball) { R.ball.inGame = false; R.ball.vel.set(0, 0, 0); }
    R.ball = null;
    if (!vb.active) { opp.root.visible = false; marker.visible = false; shadow.visible = false; }
  };
  vb.applyRemote = (s, dt, time, ppos) => {
    if (!s || vb.active) { vb.clearRemote(); return; }
    const ball = world.balls[s.bi];
    if (!ball || ball.carried) { vb.clearRemote(); return; }
    if (R.ball && R.ball !== ball) { R.ball.inGame = false; }
    const fresh = !R.on || R.s === null;
    if (R.s !== s) { R.s = s; R.age = 0; R.vel.set(s.v[0], s.v[1], s.v[2]); R.tgt.set(s.b[0], s.b[1], s.b[2]); }
    R.on = true; R.ball = ball; ball.inGame = true; ball.carried = false;
    if (ball.mesh.parent !== scene) scene.attach(ball.mesh);
    vb.side = s.sd; R.lh = s.lh === 1;
    R.age += dt;
    const flying = s.st !== 'serve';
    const age = Math.min(R.age, 0.4);
    const ex = R.tgt.x + (flying ? R.vel.x * age : 0), ez = R.tgt.z + (flying ? R.vel.z * age : 0);
    const ey = R.tgt.y + (flying ? R.vel.y * age - 0.5 * G * age * age : 0);
    if (fresh) ball.pos.set(ex, ey, ez); else ball.pos.lerp(new THREE.Vector3(ex, Math.max(ey, BR), ez), 1 - Math.exp(-14 * dt));
    ball.vel.set(R.vel.x, R.vel.y - (flying ? G * age : 0), R.vel.z);
    ball.mesh.position.copy(ball.pos);
    if (flying) { ball.mesh.rotation.x += ball.vel.z * dt * 1.5; ball.mesh.rotation.z -= ball.vel.x * dt * 1.5; }
    // 상대 수달
    const dx = s.o[0] - oppPos.x, dz = s.o[1] - oppPos.z, d = Math.hypot(dx, dz);
    oppPos.x += dx * (1 - Math.exp(-10 * dt)); oppPos.z += dz * (1 - Math.exp(-10 * dt));
    opp.root.visible = true;
    opp.root.position.set(oppPos.x, heightAt(oppPos.x, oppPos.z), oppPos.z);
    opp.root.rotation.y = Math.atan2(ball.pos.x - oppPos.x, ball.pos.z - oppPos.z);
    opp.update(dt, { mode: s.st === 'over' ? 'cheer' : (d > 0.25 ? 'run' : 'idle'), speed: d > 0.25 ? 1.3 : 0, t: time });
    // 그림자 / 착지 표시
    shadow.visible = s.st !== 'serve';
    shadow.position.set(ball.pos.x, groundY(ball.pos.x, ball.pos.z) + 0.04, ball.pos.z);
    const h = Math.max(ball.pos.y - BR, 0);
    shadow.scale.setScalar(Math.max(0.35, 1 - h * 0.12)); shadow.material.opacity = Math.max(0.1, 0.34 - h * 0.04);
    if (R.lh && s.st === 'rally') {
      const L = predictLanding(ball);
      marker.visible = true; marker.position.set(L.x, groundY(L.x, L.z) + 0.05, L.z); marker.scale.setScalar(1 + 0.08 * Math.sin(time * 10));
    } else marker.visible = false;
    R.reach = R.lh && s.st === 'rally' && !!ppos && Math.hypot(ball.pos.x - ppos.x, ball.pos.z - ppos.z) <= REACH && ball.pos.y < 3.2 && !onOppSide(ball.pos.x);
  };

  return vb;
}
