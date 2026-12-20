// 해변을 오가는 다른 관람객(NPC) 동물들 — 1단계에서는 가짜 방문객, 나중에 실제 접속자로 대체됩니다.
import * as THREE from 'three';
import { createAnimal, FUR_PALETTE } from './animal.js';
import { heightAt, SWIM_FREE } from './terrain.js';
import { createSpot, SPOT_COLORS, inMiniZone, PHOTO } from './world.js';
import { randomNickname } from './names.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const lerpAngle = (a, b, t) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };

export function pickSpotPosition(world, taken, area = { x0: -62, x1: 62, z0: 9, z1: 36 }) {
  const { court, fire, hut, launcher } = world;
  for (let i = 0; i < 80; i++) {
    const x = rnd(area.x0, area.x1), z = rnd(area.z0, area.z1);
    if (x > court.minX - 4 && x < court.maxX + 4 && z > court.minZ - 4 && z < court.maxZ + 4) continue;
    if (Math.hypot(x - fire.x, z - fire.z) < 7) continue;
    if (Math.abs(x - hut.x) < 6 && z < hut.z + 4) continue;
    if (Math.hypot(x - launcher.x, z - launcher.z) < 5) continue;
    if (inMiniZone(x, z, 2)) continue;
    if ((world.castles || []).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 1.5)) continue;
    if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < 4.5)) continue;
    return new THREE.Vector3(x, 0, z);
  }
  return new THREE.Vector3(rnd(area.x0, area.x1), 0, rnd(area.z0, area.z1));
}

export const allSpots = [];

export function placeSpot(scene, kind, color, pos, withUmbrella = true) {
  const g = createSpot(kind, color, withUmbrella);
  allSpots.push(g);
  g.position.set(pos.x, heightAt(pos.x, pos.z), pos.z);
  g.rotation.y = Math.PI;     // 바다(-z)를 바라보도록
  scene.add(g);
  return g;
}

export function createNPCs(scene, world, count = 8) {
  const list = [];
  const taken = [];
  for (let i = 0; i < count; i++) {
    const animal = createAnimal({ fur: pick(FUR_PALETTE) });
    const spotPos = pickSpotPosition(world, taken);
    taken.push(spotPos);
    const kind = Math.random() < 0.5 ? 'chair' : 'towel';
    const spot = placeSpot(scene, kind, pick(SPOT_COLORS), spotPos, Math.random() < 0.7);
    const n = {
      animal, spot, spotPos, kind,
      pos: new THREE.Vector3(spotPos.x + rnd(-2, 2), 0, spotPos.z + rnd(-2, 2)),
      yaw: rnd(0, 6.28), target: null, mode: 'idle', timer: rnd(0.5, 4), speed: 0,
      cheerT: 0, cheerDelay: 0, face: null, swimmer: Math.random() < 0.5, role: 'free'
    };
    animal.setName(randomNickname());
    if (Math.random() < 0.45) animal.setAccessory('sunglasses', true);
    if (Math.random() < 0.35) animal.setAccessory('hat', true);
    if (Math.random() < 0.25) animal.setAccessory('lei', true);
    animal.root.position.copy(n.pos);
    scene.add(animal.root);
    list.push(n);
  }

  // ── 주인 없는 여분 자리: (입장한 동물 수 + 4) 가 되도록 비치타올/비치체어를 더 깔아 둠 ──
  const spares = [];
  const sparesWanted = (count + 1 + 4) - (count + 1);   // 내 자리 포함 전체 자리 = 동물 수(NPC+나) + 4
  for (let i = 0; i < sparesWanted; i++) {
    const spotPos = pickSpotPosition(world, taken);
    taken.push(spotPos);
    const kind = i % 2 ? 'chair' : 'towel';
    const spot = placeSpot(scene, kind, pick(SPOT_COLORS), spotPos, Math.random() < 0.7);
    spares.push({ spotPos, kind, spot });
  }

  // ── 기타 치는 동물: 불이 켜지면 멀리서 걸어와 앉아 연주 ──
  const gAnimal = createAnimal({ fur: 0xe2b98a, belly: 0xfff1d8, guitar: true });
  gAnimal.setName(randomNickname());
  gAnimal.root.visible = false;
  scene.add(gAnimal.root);
  const gSeat = new THREE.Vector3(world.fire.x + Math.cos(0.95) * 2.3, 0, world.fire.z + Math.sin(0.95) * 2.3);
  const guitarist = { state: 'away', timer: 0, pos: new THREE.Vector3(), yaw: 0, playing: false, animal: gAnimal };
  const FAR_START = new THREE.Vector3(world.fire.x - 78, 0, world.fire.z - 6);
  function updateGuitarist(dt, time, ctx) {
    const g = guitarist, A = gAnimal;
    const want = ctx.isNight && ctx.fireLit;
    let mode = 'idle', speed = 0;
    g.playing = false;
    if (g.state === 'away') {
      if (want) { g.timer += dt; if (g.timer > 5) { g.state = 'coming'; g.pos.copy(FAR_START); g.yaw = Math.PI / 2; A.root.visible = true; } }
      else g.timer = 0;
    }
    if (g.state === 'coming' || g.state === 'leaving') {
      const tgt = g.state === 'coming' ? gSeat : FAR_START;
      const to = new THREE.Vector3(tgt.x - g.pos.x, 0, tgt.z - g.pos.z), d = to.length();
      if (g.state === 'coming' && !want) g.state = 'leaving';
      if (d < 0.25) {
        if (g.state === 'coming') g.state = 'playing';
        else { g.state = 'away'; g.timer = 0; A.root.visible = false; }
      } else {
        to.normalize();
        g.pos.addScaledVector(to, 3.1 * dt);
        g.yaw = lerpAngle(g.yaw, Math.atan2(to.x, to.z), 1 - Math.exp(-6 * dt));
        mode = 'walk'; speed = 0.9;
      }
    }
    if (g.state === 'playing') {
      if (!want) { g.state = 'leaving'; }
      else {
        g.pos.copy(gSeat);
        g.yaw = lerpAngle(g.yaw, Math.atan2(world.fire.x - g.pos.x, world.fire.z - g.pos.z), 1 - Math.exp(-5 * dt));
        mode = 'guitar'; g.playing = true;
      }
    }
    if (A.root.visible) {
      A.root.position.set(g.pos.x, heightAt(g.pos.x, g.pos.z), g.pos.z);
      A.root.rotation.y = g.yaw;
      A.update(dt, { mode, speed, t: time });
    }
  }

  const inWater = (p) => -heightAt(p.x, p.z) > 0.95;

  // ── 해변의 다양한 활동: 구멍가게 구경, 포토존 포즈, 모래성 옆에 앉기, 바다 보며 멍, 조깅, 춤 ──
  const seaFace = (x, z) => new THREE.Vector3(x, 0, z - 20);
  function tryActivity(n, night) {
    const pickA = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const acts = ['seaSit', 'jog', 'dance'];
    if (!night) acts.push('hut', 'hut', 'photo', 'photo', 'castle', 'seaSit', 'wade');
    else acts.push('stars', 'stars');
    const a = pickA(acts);
    n.act = null; n.fast = false;
    if (a === 'hut') {
      const h = world.hut; n.target = new THREE.Vector3(h.x + rnd(-2.2, 2.2), 0, h.z - rnd(3.4, 4.4));
      n.act = { anim: 'idle', face: new THREE.Vector3(h.x, 0, h.z), dur: rnd(5, 9), wave: true };
    } else if (a === 'photo') {   // 벤치 옆 데크에 서서 사진 찍는 쪽(+z)을 보고 포즈
      const side = Math.random() < 0.5 ? -1 : 1, ph = world.photo;
      n.target = new THREE.Vector3(PHOTO.x + side * rnd(1.9, 3.1), 0, PHOTO.z + rnd(0.9, 2.6));
      n.act = { anim: Math.random() < 0.5 ? 'cheer' : 'wave', face: new THREE.Vector3(ph.camObj.x + side * 0.6, 0, ph.camObj.z), dur: rnd(3.5, 6) };
    } else if (a === 'castle' && (world.castles || []).length) {
      const c = pickA(world.castles), ang = rnd(0, 6.28);
      n.target = new THREE.Vector3(c.x + Math.cos(ang) * (c.r + 1.1), 0, c.z + Math.sin(ang) * (c.r + 1.1));
      n.act = { anim: 'sit', face: new THREE.Vector3(c.x, 0, c.z), dur: rnd(9, 16) };
    } else if (a === 'seaSit' || a === 'stars') {
      const x = THREE.MathUtils.clamp(n.pos.x + rnd(-14, 14), -60, 60);
      n.target = new THREE.Vector3(x, 0, rnd(3.2, 5.5));
      n.act = { anim: 'sit', face: seaFace(x, 4), dur: rnd(10, 22), look: a === 'stars' };
    } else if (a === 'wade') {
      const x = THREE.MathUtils.clamp(n.pos.x + rnd(-14, 14), -60, 60);
      n.target = new THREE.Vector3(x, 0, -rnd(0.1, 0.5));
      n.act = { anim: 'idle', face: seaFace(x, 0), dur: rnd(5, 10), wave: true };
    } else if (a === 'jog') {
      const dir = n.pos.x > 0 ? -1 : 1;
      n.target = new THREE.Vector3(THREE.MathUtils.clamp(n.pos.x + dir * rnd(35, 70), -70, 70), 0, rnd(2.8, 5));
      n.fast = true; n.act = { anim: 'idle', dur: 0.1 };
    } else if (a === 'dance') {
      n.act = { anim: 'cheer', dur: rnd(4, 7), face: null }; n.mode = 'act'; n.actT = n.act.dur; return true;
    } else return false;
    n.mode = 'walk'; n.timer = 0; return true;
  }

  function chooseDay(n) {
    if (Math.random() < 0.38 && tryActivity(n, false)) return;
    n.act = null; n.fast = false;
    const r = Math.random();
    if (r < 0.28) { n.target = new THREE.Vector3(rnd(-70, 70), 0, rnd(5, 40)); n.mode = 'walk'; n.timer = 0; return; }
    if (r < 0.52) { n.target = n.kind === 'chair' ? n.spotPos.clone().add(new THREE.Vector3(0, 0, 0.1)) : n.spotPos.clone().add(new THREE.Vector3(0, 0, -0.55)); n.mode = 'goHome'; return; }
    if (r < 0.88 && n.swimmer) {
      const d = rnd(0.5, 11);
      n.target = new THREE.Vector3(THREE.MathUtils.clamp(n.pos.x + rnd(-12, 12), -75, 75), 0, -d);
      n.mode = 'walk'; n.swimTrip = true; return;
    }
    if (r >= 0.88 && tryBench(n)) return;
    n.mode = 'idle'; n.timer = rnd(2, 6);
  }
  // 포토존 벤치: 빈 자리에 앉았다 가요 (두 자리)
  function tryBench(n) {
    const free = [...world.photo.seats, ...(world.extraSeats ? world.extraSeats() : [])].filter((s) => !s.npc && !s.player && !s.dead);
    if (!free.length) return false;
    const seat = free[Math.floor(Math.random() * free.length)];
    seat.npc = n; n.benchSeat = seat;
    n.target = new THREE.Vector3(seat.ax ?? seat.x, 0, seat.az ?? seat.z + 0.95); n.mode = 'walk';
    return true;
  }
  function releaseBench(n) { if (n.benchSeat) { n.benchSeat.npc = null; n.benchSeat = null; } }

  let wavePrev = false;
  function update(dt, time, ctx) {
    const { night, isNight, game, fireLit, cheerPulse } = ctx;
    for (let idx = 0; idx < list.length; idx++) {
      const n = list[idx];
      const A = n.animal;

      // 역할 배정: 게임이 시작되면 앞쪽 몇 마리는 코트 주변으로 응원하러 갑니다.
      const wantSpectate = game.active && idx < 4;
      if (wantSpectate && n.role !== 'spectate') {
        n.role = 'spectate';
        const c = world.court;
        const side = idx % 2 === 0 ? 1 : -1;
        n.target = new THREE.Vector3(c.cx + (idx - 1.5) * 2.4, 0, side > 0 ? c.maxZ + 2.2 : c.minZ - 2.2);
        n.face = new THREE.Vector3(c.cx, 0, c.cz);
        n.mode = 'walk';
      } else if (!wantSpectate && n.role === 'spectate') { n.role = 'free'; n.mode = 'idle'; n.timer = 0.2; n.face = null; }

      if (n.benchSeat && (wantSpectate || isNight)) releaseBench(n);
      if (n.benchSeat && n.benchSeat.dead) { releaseBench(n); n.mode = 'idle'; n.timer = 0.5; }
      // 밤: 물에서 나오고, 모닥불이 있으면 둘러앉음
      if (isNight && n.role !== 'night') {
        n.role = 'night';
        if (fireLit && idx < 5) { const s = world.fire.seats[idx % world.fire.seats.length]; n.target = s.clone(); n.mode = 'walk'; n.sitAtFire = true; n.face = new THREE.Vector3(world.fire.x, 0, world.fire.z); }
        else if (inWater(n.pos) || n.pos.z < 3) { n.target = new THREE.Vector3(n.pos.x, 0, rnd(6, 14)); n.mode = 'walk'; n.sitAtFire = false; }
        else { n.mode = 'idle'; n.timer = rnd(2, 6); }
      } else if (!isNight && n.role === 'night') { n.role = 'free'; n.mode = 'idle'; n.timer = rnd(0.2, 2); n.face = null; n.sitAtFire = false; }
      if (isNight && fireLit && n.role === 'night' && !n.sitAtFire && idx < 5 && n.mode === 'idle') {
        n.target = world.fire.seats[idx % world.fire.seats.length].clone(); n.mode = 'walk'; n.sitAtFire = true; n.face = new THREE.Vector3(world.fire.x, 0, world.fire.z);
      }
      if (isNight && !fireLit && n.sitAtFire) { n.sitAtFire = false; n.mode = 'idle'; n.timer = 1; n.face = null; }

      // 응원 동작
      if (cheerPulse.version !== n.lastPulse) {
        n.lastPulse = cheerPulse.version;
        if (n.role === 'spectate') { n.cheerDelay = Math.random() * 0.5; n.cheerT = 1.5; }
      }
      if (n.cheerDelay > 0) n.cheerDelay -= dt;

      // 가까이 온 사용자에게 손 흔들어 인사
      if (ctx.player && n.waveT > 0) n.waveT -= dt;
      if (ctx.player && !n.waveT && (n.mode === 'idle' || n.mode === 'rest' || n.mode === 'act') && n.role === 'free' && !n.hiT) {
        const dx = ctx.player.x - n.pos.x, dz = ctx.player.z - n.pos.z;
        if (dx * dx + dz * dz < 30 && Math.random() < dt * 0.25) { n.hiT = 2.4; n.waveT = 25 + Math.random() * 20; }
      }
      let animMode = 'idle', speed = 0;
      // 사용자가 인사(Z)하면 가까이 있는 NPC가 잠깐 뒤 인사를 받아 줘요
      if (ctx.playerWave && !wavePrev && ctx.player) {
        const dx = ctx.player.x - n.pos.x, dz = ctx.player.z - n.pos.z;
        if (dx * dx + dz * dz < 12 * 12 && n.mode !== 'rest' && !(n.mode === 'walk' && n.role === 'spectate')) n.replyIn = 0.3 + Math.random() * 1.0 + Math.hypot(dx, dz) * 0.05;
      }
      if (n.replyIn > 0) {
        n.replyIn -= dt;
        if (n.replyIn <= 0) { n.replyIn = 0; n.hiT = 2.8; n.waveT = 8; if (n.mode === 'walk' || n.mode === 'goHome') { n.mode = 'idle'; n.timer = 3.2; n.fast = false; n.act = null; n.benchSeat && releaseBench(n); n.sitAtFire = false; } }
      }
      if (n.hiT > 0) {
        n.hiT -= dt;
        if (n.mode === 'idle' || n.mode === 'act' || n.mode === 'watch') { animMode = 'wave'; n.yaw = lerpAngle(n.yaw, Math.atan2(ctx.player.x - n.pos.x, ctx.player.z - n.pos.z), 1 - Math.exp(-7 * dt)); }
      }
      if (n.cheerT > 0 && n.cheerDelay <= 0) {
        n.cheerT -= dt; animMode = 'cheer';
        if (n.face) n.yaw = lerpAngle(n.yaw, Math.atan2(n.face.x - n.pos.x, n.face.z - n.pos.z), 1 - Math.exp(-8 * dt));
      } else if (n.mode === 'walk' || n.mode === 'goHome') {
        const to = new THREE.Vector3(n.target.x - n.pos.x, 0, n.target.z - n.pos.z);
        const dist = to.length();
        if (dist < 0.3) {
          if (n.benchSeat) { n.mode = 'rest'; n.timer = rnd(10, 25); n.rest = 'sit'; }
          else if (n.mode === 'goHome') { n.mode = 'rest'; n.timer = rnd(8, 20); n.rest = n.kind === 'chair' ? 'sit' : 'lie'; }
          else if (n.sitAtFire) { n.mode = 'rest'; n.timer = 9999; n.rest = 'sit'; }
          else if (n.role === 'spectate') { n.mode = 'watch'; n.timer = 9999; }
          else if (n.act && !n.fast) { n.mode = 'act'; n.actT = n.act.dur; }
          else { n.mode = 'idle'; n.timer = rnd(2, 6); }
          n.swimTrip = false; n.fast = false;
        } else {
          const swimming = inWater(n.pos);
          const sp = swimming ? 1.3 : (n.role === 'spectate' || n.fast ? 3.0 : 1.9);
          to.normalize();
          // 낮에 바다로 가는 NPC는 수영 한계 안쪽에서만
          let nx = n.pos.x + to.x * sp * dt, nz = n.pos.z + to.z * sp * dt;
          nz = Math.max(nz, -(SWIM_FREE - 3));
          if (isNight) nz = Math.max(nz, 3);
          n.pos.x = nx; n.pos.z = nz;
          if (game.active) {   // 게임 중에는 응원하는 동물도, 지나가는 동물도 코트 안으로 못 들어와요
            const c = world.court, m = 0.9;
            if (n.pos.x > c.minX - m && n.pos.x < c.maxX + m && n.pos.z > c.minZ - m && n.pos.z < c.maxZ + m) {
              const dl = n.pos.x - (c.minX - m), dr = c.maxX + m - n.pos.x, dt2 = n.pos.z - (c.minZ - m), db = c.maxZ + m - n.pos.z, mn = Math.min(dl, dr, dt2, db);
              if (mn === dt2) n.pos.z = c.minZ - m; else if (mn === db) n.pos.z = c.maxZ + m; else if (mn === dl) n.pos.x = c.minX - m; else n.pos.x = c.maxX + m;
            }
          }
          n.yaw = lerpAngle(n.yaw, Math.atan2(to.x, to.z), 1 - Math.exp(-7 * dt));
          speed = swimming ? 0.5 : sp / 3.4;
          animMode = swimming ? 'swim' : (sp > 2.5 ? 'run' : 'walk');
          if (swimming) animMode = 'swim';
        }
      } else if (n.mode === 'rest') {
        n.timer -= dt; animMode = n.rest;
        if (n.rest === 'lie' || n.rest === 'sit') {
          if (n.benchSeat) n.yaw = lerpAngle(n.yaw, n.benchSeat.yaw ?? 0, 1 - Math.exp(-5 * dt));
          else if (n.sitAtFire && n.face) n.yaw = lerpAngle(n.yaw, Math.atan2(n.face.x - n.pos.x, n.face.z - n.pos.z), 1 - Math.exp(-5 * dt));
          else n.yaw = lerpAngle(n.yaw, n.rest === 'lie' ? Math.PI : Math.PI, 1 - Math.exp(-5 * dt));
        }
        if (n.timer <= 0) { n.mode = 'idle'; n.timer = 0.5; releaseBench(n); }
      } else if (n.mode === 'act') {   // 하던 활동 하기: 앉기/춤/손 흔들기 등
        n.actT -= dt; const a = n.act || { anim: 'idle' };
        animMode = a.anim;
        if (a.wave && n.actT > 0 && Math.floor(n.actT * 0.45) % 2 === 0 && n.actT < a.dur - 1.5) animMode = 'wave';
        if (a.look) animMode = 'sit';
        if (a.face) n.yaw = lerpAngle(n.yaw, Math.atan2(a.face.x - n.pos.x, a.face.z - n.pos.z), 1 - Math.exp(-5 * dt));
        if (n.actT <= 0 || n.role === 'spectate' || (isNight && n.role !== 'night')) { n.mode = 'idle'; n.timer = rnd(0.5, 2); n.act = null; }
      } else if (n.mode === 'watch') {
        animMode = 'idle';
        if (n.face) n.yaw = lerpAngle(n.yaw, Math.atan2(n.face.x - n.pos.x, n.face.z - n.pos.z), 1 - Math.exp(-6 * dt));
      } else { // idle
        n.timer -= dt;
        if (inWater(n.pos)) animMode = 'swim';
        if (n.timer <= 0) {
          if (isNight) {   // 밤에도 모래사장을 어슬렁어슬렁 돌아다녀요
            if (!n.sitAtFire && Math.random() < 0.3 && tryActivity(n, true)) { /* 밤 활동 */ }
            else if (!n.sitAtFire && Math.random() < 0.6) { n.target = new THREE.Vector3(THREE.MathUtils.clamp(n.pos.x + rnd(-18, 18), -70, 70), 0, rnd(6, 40)); n.mode = 'walk'; n.timer = 0; }
            else { n.mode = 'idle'; n.timer = rnd(2, 5); }
          } else chooseDay(n);
        }
      }

      // 높이
      const gy = heightAt(n.pos.x, n.pos.z);
      const sw = animMode === 'swim' || (inWater(n.pos) && animMode !== 'cheer');
      let y = sw ? 0 : gy;
      if (animMode === 'sit' && n.kind === 'chair' && !n.sitAtFire) y = gy + 0.28;
      A.root.position.set(n.pos.x, y, n.pos.z);
      if (n.mode === 'rest' && n.rest === 'lie' && !n.sitAtFire) A.root.position.set(n.spotPos.x, heightAt(n.spotPos.x, n.spotPos.z) + 0.03, n.spotPos.z - 0.55);
      if (n.mode === 'rest' && n.rest === 'sit' && n.kind === 'chair' && !n.sitAtFire) A.root.position.set(n.spotPos.x, heightAt(n.spotPos.x, n.spotPos.z) + 0.26, n.spotPos.z + 0.1);
      if (n.benchSeat && n.mode === 'rest') A.root.position.set(n.benchSeat.x, n.benchSeat.y, n.benchSeat.z);
      A.root.rotation.y = n.yaw;
      A.update(dt, { mode: sw ? 'swim' : animMode, speed, t: time + idx * 3.1, sway: (n.sitAtFire && guitarist.playing && animMode === 'sit') ? 1 : 0 });
    }
    wavePrev = !!ctx.playerWave;
  }

  function updateAll(dt, time, ctx) { update(dt, time, ctx); updateGuitarist(dt, time, ctx); }
  return { list, spares, update: updateAll, spotPositions: taken, guitarist };
}
