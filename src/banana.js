// 바나나보트: 모터보트가 끌고 다니는 30초 어트랙션.
//  로비(2~5명, 모두 '준비') → 3초 카운트 → 30초 주행(점점 빨라지고 파도에 튕김, 20초 이후엔 떨어질 수 있음 — ◀▶ 랜덤 연타로 버티기)
//  → 선착장 복귀. 떨어지면 구조대원이 옴. 전원이 떨어지면 즉시 종료.
import * as THREE from 'three';
import { heightAt, SWIM_TUBE, SWIM_FREE } from './terrain.js';
import { createAnimal, FUR_PALETTE } from './animal.js';
import { createBananaBoat, createMotorBoat, BB } from './ride.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const lerpAngle = (a, b, t) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
const turnToward = (a, b, maxStep) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + clamp(d, -maxStep, maxStep); };

const ROPE = 7.5, BOW = 2.95, HITCH_BACK = 1.55;
const RUN_T = 30, DANGER_T = 20, NEED_TAPS = 6, CHAL_T = 2.4;
const CHAL_AT = [21.3, 24.2, 27.1];
const BUMP_AT = [6.2, 10.0, 13.6, 17.2];

export function createBananaRide({ scene, fx, sound, player, avatar, toast, isNight, startRescue }) {
  const root = new THREE.Group(); scene.add(root);
  const banana = createBananaBoat(), motor = createMotorBoat();
  root.add(banana, motor);
  const seatsLocal = banana.userData.seats;
  // 밧줄
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), new THREE.MeshStandardMaterial({ color: 0xf1e8d2, roughness: 0.8 })); root.add(rope);
  // 운전기사
  const driver = createAnimal({ fur: 0xb08a5a }); driver.setAccessory('hat', true); driver.setAccessory('sunglasses', true); driver.setAccessory('vest', true);
  scene.add(driver.root);
  // 같이 타는 친구들(풀)
  const pool = Array.from({ length: 4 }, () => {
    const a = createAnimal({ fur: FUR_PALETTE[Math.floor(Math.random() * FUR_PALETTE.length)] });
    a.setAccessory('vest', true); a.setAccessory('helmet', true); a.root.visible = false; scene.add(a.root); return a;
  });

  // ── 출발 전 대기 자세 ──
  const home = { bx: BB.x, bz: BB.zBanana, yaw: Math.PI };
  const mhome = { x: BB.x, z: BB.zBanana - (BOW + ROPE + HITCH_BACK), yaw: Math.PI };
  const B = { x: home.bx, z: home.bz, yaw: home.yaw, y: 0.12, roll: 0, pitch: 0, speed: 0 };
  const M = { x: mhome.x, z: mhome.z, yaw: mhome.yaw, y: 0.05, speed: 0, roll: 0 };

  const S = {
    phase: 'idle',      // idle | lobby | count | run | return | dock
    t: 0, cd: 0, riders: [], N: 0, joinT: 0,
    wp: null, wpT: 0, hop: 0, bumpI: 0, chalI: 0, ch: null,
    from: null, k: 0, wake: 0, snd: 0, over: false, playerState: 'none'   // none | seat | fly
  };

  // ── 화면 UI ──
  const el = document.createElement('div'); el.id = 'bb'; el.hidden = true;
  el.innerHTML = `<div class="bb-title">🍌 바나나보트 <span class="bb-sub"></span></div>
    <div class="bb-seats"></div>
    <div class="bb-msg"></div>
    <div class="bb-bar" hidden><i></i></div>
    <div class="bb-btns"><button type="button" class="bb-ready primary">✅ 준비</button><button type="button" class="bb-leave subtle">내리기</button></div>`;
  document.body.append(el);
  const q = (s) => el.querySelector(s);
  const ui = { sub: q('.bb-sub'), seats: q('.bb-seats'), msg: q('.bb-msg'), bar: q('.bb-bar'), barI: q('.bb-bar i'), ready: q('.bb-ready'), leave: q('.bb-leave') };
  const cdEl = document.createElement('div'); cdEl.id = 'bb-count'; cdEl.hidden = true; document.body.append(cdEl);

  const api = {
    get active() { return S.playerState !== 'none'; },
    get aboard() { return S.playerState === 'seat'; },
    get busy() { return S.phase !== 'idle'; },
    camYaw: null, camTarget: new THREE.Vector3(),
    freeze: false
  };

  // ── 탑승자 ──
  const me = () => S.riders.find((r) => r.isPlayer);
  function addRider(isPlayer) {
    const order = [2, 1, 3, 0, 4];
    const used = new Set(S.riders.map((r) => r.seat));
    const seat = order.find((s) => !used.has(s));
    let a;
    if (isPlayer) a = avatar;
    else { a = pool.find((p) => !S.riders.some((r) => r.a === p)); }
    const r = { isPlayer, a, seat, ready: false, readyT: isPlayer ? 0 : rnd(0.9, 3.2), state: 'seat', ph: rnd(0, 6), fly: null, gone: 0 };
    S.riders.push(r);
    a.root.visible = true; a.setAccessory('vest', true); a.setAccessory('helmet', true);
    return r;
  }
  const seatWorld = (i, out) => { const s = seatsLocal[i]; out.set(0, s.y - 0.1, s.z); banana.localToWorld(out); return out; };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  function renderUI() {
    if (S.playerState === 'none') { el.hidden = true; cdEl.hidden = true; return; }
    el.hidden = false;
    const n = S.riders.length;
    ui.sub.textContent = S.phase === 'lobby' || S.phase === 'count' ? `${n}/${S.N}명 · 최소 2 · 최대 5` : '';
    let h = '';
    for (let i = 0; i < 5; i++) {
      const r = S.riders.find((x) => x.seat === i);
      if (!r) h += '<span class="bb-s empty">·</span>';
      else if (S.phase === 'run' || S.phase === 'return' || S.phase === 'dock') h += `<span class="bb-s ${r.state === 'seat' ? '' : 'out'}${r.isPlayer ? ' me' : ''}">${r.state === 'seat' ? '🦦' : '💦'}</span>`;
      else h += `<span class="bb-s ${r.ready ? 'ok' : ''}${r.isPlayer ? ' me' : ''}">${r.isPlayer ? '나' : '🦦'}<small>${r.ready ? '✅' : '⏳'}</small></span>`;
    }
    ui.seats.innerHTML = h;
    const inLobby = S.phase === 'lobby' || S.phase === 'count';
    ui.ready.hidden = !inLobby; ui.leave.hidden = !inLobby;
    const mr = me();
    ui.ready.textContent = mr && mr.ready ? '↩ 준비 취소' : '✅ 준비';
    ui.bar.hidden = S.phase !== 'run'; ui.barI.style.width = (clamp(S.t / RUN_T, 0, 1) * 100) + '%';
    let msg = '';
    if (S.phase === 'lobby') msg = n < 2 ? '친구들을 기다리는 중… 🦦' : (mr && mr.ready ? '다른 친구들의 준비를 기다려요' : '모두 타면 [준비]를 눌러요! (E)');
    else if (S.phase === 'count') msg = '곧 출발해요! 꽉 잡아요 🍌';
    else if (S.phase === 'run') msg = S.ch ? '💥 균형! 화살표 방향 키(◀ ▶ / A D)를 연타!' : (S.t >= DANGER_T ? '⚠️ 이제부터 튕겨 떨어질 수 있어요!' : `속도 UP! ${Math.max(0, Math.ceil(RUN_T - S.t))}초`);
    else if (S.phase === 'return') msg = S.over ? '모두 떨어져서 종료!' : '해안으로 돌아가는 중…';
    ui.msg.textContent = msg;
    // 주행 중에는 칸/속도/남은 시간 표시를 모두 숨기고, 균형 잡기(화살표) 때만 패널을 보여요
    const driving = !inLobby;
    for (const e of [q('.bb-title'), ui.seats, ui.msg, ui.bar]) e.style.display = driving ? 'none' : '';
    el.hidden = driving;
    if (S.phase === 'count') { cdEl.hidden = false; const c = Math.max(1, Math.ceil(S.cd)); if (cdEl.textContent !== String(c)) { cdEl.textContent = c; cdEl.classList.remove('pop'); void cdEl.offsetWidth; cdEl.classList.add('pop'); sound.pickup?.(); } }
    else cdEl.hidden = true;
  }

  // ── 흐름 ──
  function board() {
    S.phase = 'lobby'; S.t = 0; S.over = false; S.riders = []; S.ch = null; S.bumpI = 0; S.chalI = 0;
    S.N = 2 + Math.floor(Math.random() * 4); S.joinT = 1.1;
    for (const a of pool) a.root.visible = false;
    addRider(true);
    S.playerState = 'seat';
    player.rest = null; player.emote = null; player.vel.set(0, 0, 0);
    toast('🍌 바나나보트에 탔어요! 구명조끼와 헬멧을 착용했어요', 3000);
    sound.ding?.();
    fx.sparkle(new THREE.Vector3(B.x, 0.8, B.z), new THREE.Color(0xffe066), 10);
  }
  function disband() {   // 출발 전에 내림
    for (const r of S.riders) if (!r.isPlayer) r.a.root.visible = false;
    S.riders = []; S.phase = 'idle'; S.ch = null;
    leaveToShore();
  }
  function leaveToShore() {
    S.playerState = 'none'; api.freeze = false; api.camYaw = null;
    avatar.setAccessory('vest', false); avatar.setAccessory('helmet', false);
    player.pos.set(home.bx + rnd(-1, 1), 0, -1.1); player.vel.set(0, 0, 0); player.yaw = 0;
    renderUI();
  }
  function toggleReady() { const r = me(); if (r && (S.phase === 'lobby' || S.phase === 'count')) { r.ready = !r.ready; sound.pickup?.(); } }
  function leave() { if (S.phase === 'lobby' || S.phase === 'count') disband(); }

  function nextWaypoint() {
    for (let i = 0; i < 12; i++) {
      const x = rnd(-72, 72), z = rnd(-46, -24);
      if (Math.hypot(x - M.x, z - M.z) > 26) return { x, z };
    }
    return { x: clamp(-M.x, -70, 70), z: -34 };
  }
  function bump(big) {
    S.hop = 1;
    B.roll += rnd(-0.25, 0.25);
    sound.splash?.(0.9);
    tmp.set(0, 0, 0); banana.localToWorld(tmp); tmp.y = 0.1; fx.splash(tmp, 12, 1.5);
    // (파도 토스트 문구 제거)
  }
  function startChallenge() {
    // 균형 잡기: 수달이 한쪽(lean -1 왼쪽 ~ +1 오른쪽)으로 쏠리며 허둥대요. 반대쪽 키를 눌러 가운데로 되돌려요.
    S.ch = { t: 4, lean: (Math.random() < 0.5 ? -1 : 1) * 0.42, taps: 0, sweat: 0 };
    bump(true);
    sound.whistle?.();
  }
  function tap(side) {
    if (!S.ch) return;
    S.ch.lean += side === 'L' ? -0.24 : 0.24; S.ch.taps++;
    sound.pickup?.();
  }
  function fling(r, side) {   // 승객을 바다로 날림
    const from = r.isPlayer ? new THREE.Vector3().copy(r.a.root.position) : new THREE.Vector3().copy(r.a.root.position);
    const s = side === 'L' ? -1 : 1;   // L: 보트 기준 왼쪽
    const right = new THREE.Vector3(Math.cos(B.yaw), 0, -Math.sin(B.yaw));
    const vel = right.multiplyScalar(-s * rnd(3.2, 4.6)).add(new THREE.Vector3(Math.sin(B.yaw) * B.speed * 0.5, rnd(4.4, 5.6), Math.cos(B.yaw) * B.speed * 0.5));
    r.state = 'fly'; r.fly = { p: from, v: vel, t: 0 }; r.a.root.rotation.set(0, B.yaw, 0, 'YXZ');
    if (r.isPlayer) S.playerState = 'fly';
  }
  function resolveChallenge(ok, side = 'L') {
    S.ch = null;
    const m = me();
    if (m && m.state === 'seat') {
      if (ok) { toast('✅ 균형 유지! 안 떨어졌어요', 1400); sound.cheer?.(0.4); }
      else { fling(m, side); toast('💦 앗! 떨어졌어요!', 1800); }
    }
    for (const r of S.riders) if (!r.isPlayer && r.state === 'seat' && Math.random() < 0.36) fling(r, Math.random() < 0.5 ? 'L' : 'R');
  }
  const allOut = () => S.riders.every((r) => r.state !== 'seat');

  function land(r) {
    const p = r.fly.p;
    fx.splash(new THREE.Vector3(p.x, 0.05, p.z), 16, 1.6); sound.splash?.(1);
    if (r.isPlayer) {
      S.playerState = 'none'; api.freeze = false; api.camYaw = null;
      player.pos.set(p.x, 0, p.z); player.vel.set(0, 0, 0); player.jumpY = 0; player.vy = 0; player.onGround = true;
      player.yaw = B.yaw;
      r.state = 'out';
      startRescue();
      toast('🛟 구조대원이 오고 있어요!', 2600);
    } else { r.state = 'swim'; r.gone = 1.8; }
  }

  function motorAI(dt, targetSpeed, towards) {
    if (towards) { S.wp = towards; }
    else {
      S.wpT -= dt;
      if (!S.wp || Math.hypot(S.wp.x - M.x, S.wp.z - M.z) < 11 || S.wpT <= 0 || Math.abs(M.x) > 76 || M.z > -20) { S.wp = nextWaypoint(); S.wpT = 7; }
    }
    const want = Math.atan2(S.wp.x - M.x, S.wp.z - M.z);
    const rate = 1.15 * Math.pow(6 / Math.max(6, M.speed), 0.35);
    const prev = M.yaw;
    M.yaw = turnToward(M.yaw, want, rate * dt);
    M.roll += (clamp(-((M.yaw - prev) / Math.max(dt, 1e-3)) * 0.18 * Math.min(M.speed / 10, 1.3), -0.3, 0.3) - M.roll) * (1 - Math.exp(-5 * dt));
    M.speed += (targetSpeed - M.speed) * (1 - Math.exp(-1.3 * dt));
    M.x += Math.sin(M.yaw) * M.speed * dt; M.z += Math.cos(M.yaw) * M.speed * dt;
    M.z = clamp(M.z, -(SWIM_TUBE - 4), -9); M.x = clamp(M.x, -80, 80);
  }
  function rope_follow(dt) {
    const hx = M.x - Math.sin(M.yaw) * HITCH_BACK, hz = M.z - Math.cos(M.yaw) * HITCH_BACK;
    const bx = B.x + Math.sin(B.yaw) * BOW, bz = B.z + Math.cos(B.yaw) * BOW;
    const dx = hx - bx, dz = hz - bz, d = Math.hypot(dx, dz);
    const prev = B.yaw;
    if (d > ROPE) { B.x += dx / d * (d - ROPE); B.z += dz / d * (d - ROPE); }
    B.yaw = lerpAngle(B.yaw, Math.atan2(dx, dz), 1 - Math.exp(-3.2 * dt));
    B.speed = Math.max(0, Math.min(M.speed * 1.05, B.speed + (M.speed - B.speed) * (1 - Math.exp(-2 * dt))));
    const yr = Math.atan2(Math.sin(B.yaw - prev), Math.cos(B.yaw - prev)) / Math.max(dt, 1e-3);
    return yr;
  }

  function placeBoats(dt, time) {
    const idle = S.phase === 'idle' || S.phase === 'lobby' || S.phase === 'count' || (S.phase === 'dock');
    const bobB = Math.sin(time * 1.6) * 0.02 + Math.sin(time * 3.1) * 0.012 * Math.min(1, B.speed / 6);
    const tgtRoll = S.ch ? clamp(S.ch.lean, -1, 1) * 0.3 : 0;
    B.roll += (tgtRoll - B.roll) * (1 - Math.exp(-5 * dt));
    S.hop = Math.max(0, S.hop - dt * 2.2);
    const hopY = Math.sin((1 - S.hop) * Math.PI) * (S.hop > 0 ? 0.55 : 0);
    B.y = 0.12 + bobB + hopY; B.pitch = hopY * 0.35;
    banana.position.set(B.x, B.y, B.z); banana.rotation.set(B.pitch, B.yaw, B.roll, 'YXZ');
    motor.position.set(M.x, 0.05 + Math.sin(time * 2.1 + 1) * 0.02 + Math.min(M.speed / 16, 1) * 0.06, M.z); motor.rotation.set(-Math.min(M.speed / 16, 1) * 0.07, M.yaw, M.roll, 'YXZ');
    banana.updateMatrixWorld(true); motor.updateMatrixWorld(true);
    // 밧줄: 모터보트 고리 → 바나나 앞 끝
    const hitch = tmp.copy(motor.userData.hitch); motor.localToWorld(hitch);
    const bow = tmp2.set(0, 0.35, BOW - 0.1); banana.localToWorld(bow);
    const len = hitch.distanceTo(bow);
    rope.position.copy(hitch).add(bow).multiplyScalar(0.5);
    rope.scale.set(1, len, 1);
    rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bow.clone().sub(hitch).normalize());
    // 운전기사
    const dp = motor.userData.driver.clone(); motor.localToWorld(dp);
    driver.root.position.copy(dp); driver.root.rotation.y = M.yaw;
    driver.update(dt, { mode: 'sit', speed: 0, t: time, sway: S.phase === 'run' ? 0.5 : 0 });
    void idle;
  }

  function updateRiders(dt, time) {
    for (const r of S.riders) {
      if (r.state === 'seat') {
        seatWorld(r.seat, tmp);
        r.a.root.position.copy(tmp);
        let sway = S.phase === 'run' ? Math.min(1.2, M.speed / 8) : 0, lean = 0;
        if (r.isPlayer && S.ch) {
          lean = clamp(S.ch.lean, -1, 1); sway = 2.6;                       // 옆으로 쏠리며 허둥댐
          const rx = -Math.cos(B.yaw), rz = Math.sin(B.yaw);                // 보트 기준 오른쪽
          r.a.root.position.x += rx * lean * 0.5; r.a.root.position.z += rz * lean * 0.5; r.a.root.position.y -= Math.abs(lean) * 0.05;
          S.ch.sweat -= dt;
          if (S.ch.sweat <= 0) { S.ch.sweat = 0.11; tmp2.set(r.a.root.position.x + rx * lean * 0.3, r.a.root.position.y + 1.15, r.a.root.position.z + rz * lean * 0.3); fx.splash(tmp2, 3, 0.45); }   // 땀·물방울
        }
        r.a.root.rotation.set(0, B.yaw, lean * 0.55, 'YXZ');
        r.a.update(dt, { mode: 'sit', speed: 0, t: time + r.ph, sway });
        if (!r.isPlayer) { r.a.setTube(false); }
      } else if (r.state === 'fly') {
        const f = r.fly; f.t += dt; f.v.y -= 15 * dt; f.p.addScaledVector(f.v, dt);
        r.a.root.position.copy(f.p); r.a.root.rotation.y += dt * 4;
        r.a.update(dt, { mode: 'jump', speed: 0, t: time, vy: f.v.y });
        if (f.p.y <= 0.05 && f.v.y < 0) { f.p.y = 0.05; land(r); }
      } else if (r.state === 'swim') {
        r.gone -= dt;
        r.a.root.position.set(r.fly.p.x, 0, r.fly.p.z);
        r.a.update(dt, { mode: 'swim', speed: 0.6, t: time });
        if (r.gone <= 0) { r.state = 'out'; r.a.root.visible = false; fx.sparkle(new THREE.Vector3(r.fly.p.x, 0.3, r.fly.p.z), new THREE.Color(0xffffff), 8); }
      }
    }
  }

  function update(dt, time) {
    sound.motor?.(S.phase === 'count' || S.phase === 'run' || S.phase === 'return' ? 1 : 0, M.speed);
    // 밤이 되면 운행 종료
    if ((S.phase === 'lobby' || S.phase === 'count') && isNight() && S.playerState === 'seat') { toast('🌙 해가 졌어요. 바나나보트는 낮에만 운행해요'); disband(); }
    if (S.phase === 'lobby' || S.phase === 'count') {
      const mr = me();
      if (S.phase === 'lobby') {
        S.joinT -= dt;
        if (S.riders.length < S.N && S.joinT <= 0) { const r = addRider(false); S.joinT = rnd(0.9, 2.1); fx.sparkle(new THREE.Vector3(B.x, 0.8, B.z), new THREE.Color(0xffffff), 6); sound.pickup?.(); void r; }
      }
      for (const r of S.riders) if (!r.isPlayer && !r.ready) { r.readyT -= dt; if (r.readyT <= 0) r.ready = true; }
      const full = S.riders.length >= S.N && S.riders.length >= 2;
      const allReady = full && S.riders.every((r) => r.ready);
      if (S.phase === 'lobby' && allReady) { S.phase = 'count'; S.cd = 3; sound.whistle?.(); }
      else if (S.phase === 'count') {
        if (!allReady) { S.phase = 'lobby'; }
        else { S.cd -= dt; if (S.cd <= 0) { S.phase = 'run'; S.t = 0; S.started = false; S.wp = null; B.speed = 0; M.speed = 0; toast('🍌 출발!', 1400); sound.cheer?.(0.5); } }
      }
      void mr;
    }
    if (S.phase === 'run') {
      // 흰 부표 밖으로 나가는 구간은 시간에 넣지 않고, 바나나보트가 부표를 넘으면 그때부터 30초
      if (!S.started) {
        motorAI(dt, 8, { x: M.x, z: -(SWIM_FREE + 16) });
        if (B.z < -(SWIM_FREE + 3)) { S.started = true; S.t = 0; S.wp = null; }
      } else {
        S.t += dt;
        const u = clamp(S.t / RUN_T, 0, 1);
        motorAI(dt, 7 + 17 * Math.pow(u, 1.15));   // 점점 더 빨라져서 마지막엔 24 m/s
      }
      // 파도에 튕김(20초 전: 구경만) / 20초 이후: 균형 도전
      if (S.started && S.bumpI < BUMP_AT.length && S.t >= BUMP_AT[S.bumpI]) { S.bumpI++; bump(false); }
      if (S.started && S.chalI < CHAL_AT.length && S.t >= CHAL_AT[S.chalI] && !S.ch) { S.chalI++; startChallenge(); }
      if (S.ch) {
        const c = S.ch, m = me();
        c.t -= dt;
        c.lean += Math.sign(c.lean || 1) * (0.5 + 0.12 * (4 - c.t)) * dt;   // 가만히 있으면 점점 더 쏠려요
        const gone = !(m && m.state === 'seat');
        if (!gone && Math.abs(c.lean) >= 1) resolveChallenge(false, c.lean < 0 ? 'L' : 'R');
        else if (gone || (c.taps > 0 && Math.abs(c.lean) < 0.1) || c.t <= 0) resolveChallenge(gone || Math.abs(c.lean) < 0.35, c.lean < 0 ? 'L' : 'R');
      }
      if ((S.started && S.t >= RUN_T) || allOut()) { S.over = allOut(); S.ch = null; S.phase = 'return'; toast(S.over ? '🍌 모두 떨어져서 종료!' : '⏱️ 30초 끝! 해안으로 돌아가요', 2400); sound.whistle?.(); }
    } else if (S.phase === 'return') {
      motorAI(dt, 4.5, { x: mhome.x, z: mhome.z - 6 });
      if (Math.hypot(B.x - home.bx, B.z - home.bz) < 9 || Math.hypot(M.x - mhome.x, M.z - mhome.z) < 7) { S.phase = 'dock'; S.k = 0; S.from = { B: { x: B.x, z: B.z, yaw: B.yaw }, M: { x: M.x, z: M.z, yaw: M.yaw } }; }
    }
    if (S.phase === 'run' || S.phase === 'return') {
      const yr = rope_follow(dt);
      B.roll += clamp(-yr * 0.08 * Math.min(B.speed / 10, 1.4), -0.35, 0.35) * Math.min(1, dt * 6);
      // 물보라
      S.wake -= dt; S.snd -= dt;
      if (M.speed > 2.5 && S.wake <= 0) {
        S.wake = 0.06;
        tmp.set(0, 0, -2.2); motor.localToWorld(tmp); tmp.y = 0.05; fx.splash(tmp, 3, 0.6 + M.speed / 14);
        tmp.set(0, 0, -2.6); banana.localToWorld(tmp); tmp.y = 0.05; fx.splash(tmp, 2, 0.5 + B.speed / 16);
      }
      if (S.snd <= 0 && M.speed > 5) { S.snd = 0.5; sound.splash?.(clamp(M.speed / 18, 0.2, 0.7)); }
    }
    if (S.phase === 'dock') {
      S.k = Math.min(1, S.k + dt / 1.6); const e = S.k * S.k * (3 - 2 * S.k), F = S.from;
      B.x = F.B.x + (home.bx - F.B.x) * e; B.z = F.B.z + (home.bz - F.B.z) * e; B.yaw = F.B.yaw + Math.atan2(Math.sin(home.yaw - F.B.yaw), Math.cos(home.yaw - F.B.yaw)) * e;
      M.x = F.M.x + (mhome.x - F.M.x) * e; M.z = F.M.z + (mhome.z - F.M.z) * e; M.yaw = F.M.yaw + Math.atan2(Math.sin(mhome.yaw - F.M.yaw), Math.cos(mhome.yaw - F.M.yaw)) * e;
      M.speed *= 0.9; B.speed *= 0.9;
      if (S.k >= 1) {
        for (const r of S.riders) if (!r.isPlayer) r.a.root.visible = false;
        const m = me();
        if (m && m.state === 'seat' && S.playerState === 'seat') { toast('🍌 즐거웠어요! 또 타러 오세요', 2200); leaveToShore(); }
        S.riders = []; S.phase = 'idle'; S.over = false;
      }
    }

    placeBoats(dt, time);
    updateRiders(dt, time);

    // 플레이어(탑승 중) 아바타·카메라
    api.freeze = S.playerState !== 'none';
    if (S.playerState === 'seat') {
      const m = me();
      player.rest = null; player.emote = null;
      player.pos.set(B.x, 0, B.z); player.vel.set(0, 0, 0); player.yaw = B.yaw;
      avatar.setTube(false);
      api.camYaw = B.yaw + Math.PI;
      void m;
    } else if (S.playerState === 'fly') {
      const m = me(); if (m && m.fly) player.pos.set(m.fly.p.x, 0, m.fly.p.z);
      api.camYaw = B.yaw + Math.PI;
    }
    renderUI();
  }

  // ── 상호작용 / 입력 ──
  api.cands = (px, pz, night, busyHands) => {
    if (S.playerState !== 'none') {
      if (S.phase === 'lobby' || S.phase === 'count') {
        const mr = me();
        return [{ score: -1, label: mr && mr.ready ? '↩ 준비 취소 (E)' : '✅ 준비 (E) — 모두 준비하면 출발해요', enabled: true, run: toggleReady }];
      }
      return [{ score: -1, label: '🍌 꽉 잡아요!', enabled: false, run: () => {} }];
    }
    const d = Math.hypot(px - B.x, pz - B.z);
    if (d > 11) return [];
    const label = night ? '바나나보트는 낮에만 운행해요 (06–19시)' : (S.phase !== 'idle' ? '🍌 지금은 운행 중이에요 (잠시 기다려요)' : (busyHands ? '손을 비우고 타세요 (공·나뭇가지·스파클러)' : '🍌 바나나보트 타기'));
    return [{ score: d / 11 * 0.45, label, enabled: !night && S.phase === 'idle' && !busyHands, run: board }];
  };
  api.tapKey = (code, repeat) => {
    if (S.playerState === 'none') return false;
    if (code === 'KeyA' || code === 'ArrowLeft') { if (!repeat) tap('L'); return true; }
    if (code === 'KeyD' || code === 'ArrowRight') { if (!repeat) tap('R'); return true; }
    return false;
  };
  api.escape = () => { if (S.playerState === 'seat' && (S.phase === 'lobby' || S.phase === 'count')) { leave(); return true; } return false; };
  ui.ready.addEventListener('click', toggleReady);
  ui.leave.addEventListener('click', leave);
  // 터치: 화면 왼쪽/오른쪽 절반을 누르면 그 방향
  window.addEventListener('pointerdown', (e) => { if (S.ch && e.pointerType === 'touch') tap(e.clientX < innerWidth / 2 ? 'L' : 'R'); });
  api.update = update;
  api.state = S;
  api.parts = { banana, motor, B, M };
  // 초기 배치
  placeBoats(0.016, 0);
  return api;
}
