// 멀티플레이: 서버(WebSocket)와 위치를 주고받고, 다른 접속자를 수달로 보여줘요.
// 서버에 연결이 안 되면(로컬 정적 서버 등) 조용히 혼자 노는 모드로 동작해요.
import { makeShell } from './shell.js';
import { makeShrimpStick, makeSnackBag, makeGull, flapGull, foldGull } from './gull.js';
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { createAnimal, view } from './animal.js';
import { createSurfboard } from './ride.js';
import { makeFish, GRADES } from './fishing.js';
import { makeMelonHalf, setMelonWedges } from './minigames.js';
import { makeCup, makeSticks, makeCan, makeMatMesh } from './food.js';

const clamp1 = (v) => Math.max(-32, Math.min(32, v));
const EAT_KINDS = ['hold', 'noodle', 'sip', 'cola'];

export function createNet({ scene, avatar, myName, makeGuard, getMode, getRoom, onRoom }) {
  const HOME = { x: 56, z: 5 };
  function dropRemote(r) { if (r.gull) { scene.remove(r.gull); r.gull = null; } scene.remove(r.a.root); if (r.mat) scene.remove(r.mat); if (r.guard) { scene.remove(r.guard.root); r.guard = null; } }
  // 다른 사람을 구하러 오는 안전요원: 여러 명이 동시에 구조돼도 각자 한 마리씩
  function guardStep(r, dt, time) {
    const rs = (r.raw && r.raw.rs) || 0;
    if (!rs && !r.guard) return;
    if (!r.guard) { r.guard = makeGuard(); r.guard.root.position.set(HOME.x, 0, HOME.z); r.guard.root.visible = true; }
    const g = r.guard, L = g.root.position; let yaw = g.root.rotation.y;
    const go = (tx, tz, sp) => { const dx = tx - L.x, dz = tz - L.z, dd = Math.hypot(dx, dz); if (dd > 0.001) { const st = Math.min(sp * dt, dd); L.x += dx / dd * st; L.z += dz / dd * st; yaw = Math.atan2(dx, dz); } return dd; };
    if (rs === 1) go(r.cx, r.cz - 0.4, 18);
    else if (rs === 2) { L.x = r.cx; L.z = r.cz - 0.4; yaw = 0; }
    else if (go(HOME.x, HOME.z, 18) < 0.6) { scene.remove(g.root); r.guard = null; return; }
    g.board.position.z = rs === 2 ? 0.9 : 0.1;
    L.y = L.z < 0 ? 0.03 + Math.sin(time * 5) * 0.02 : heightAt(L.x, L.z);
    g.root.rotation.y = yaw; g.update(dt, { mode: 'idle', speed: 0, t: time });
  }
  const remotes = new Map();   // id → { a, tx,ty,tz,tr, mode, speed, name, fur }
  const flags = { rs: 0, bj: 0, br: 0, bo: 0, md: 0, sh: 0, sc: 0, sy: '', hd: 0, hs: 0, fn: '', fk: 0, gl: 0 };
  const meteorHandlers = [], fwHandlers = [];
  let vball = null, fire = { lit: false, n: 0 };
  const hitHandlers = [], drawHandlers = [];
  let boat = null, ws = null, myId = null, retry = 0, sendT = 0, closed = false;
  const chip = document.getElementById('chip-online');

  let room = null, roomCheckT = 0;
  let total = 0, myCh = 0;
  function setCount() { if (chip) { chip.hidden = !ws || ws.readyState !== 1; chip.querySelector('b').textContent = Math.max(total, remotes.size + 1); chip.querySelector('i').textContent = (room === 'night' ? '밤 서버' : '낮 서버') + (myCh > 0 ? ' ' + (myCh + 1) : ''); } }

  function connect() {
    if (closed) return;
    room = getRoom ? getRoom() : 'day';
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${room}`;
    try { ws = new WebSocket(url); } catch { return; }
    ws.onopen = () => { retry = 0; setCount(); };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'hi') { myId = m.id; myCh = m.ch || 0; setCount(); return; }
      if (m.t === 'd') { for (const h of drawHandlers) h(m.id, m); return; }
      if (m.t === 'dh') { for (const [sid, pts] of m.s) { for (const h of drawHandlers) { h(sid, { e: 'b', x: pts[0], z: pts[1] }); h(sid, { e: 'a', p: pts.slice(2) }); h(sid, { e: 'e' }); h(sid, { e: 'r' }); } } return; }
      if (m.t === 'fw') { for (const h of fwHandlers) h(m); return; }
      if (m.t === 'm') { for (const h of meteorHandlers) h(m); return; }
      if (m.t === 'vh') { for (const h of hitHandlers) h(m.from); return; }
      if (m.t !== 'w') return;
      if (typeof m.n === 'number') total = m.n;
      boat = m.b || null; vball = m.v || null; if (m.f) fire = m.f;
      const seen = new Set();
      for (const p of m.p) {
        if (p.id === myId) continue;
        seen.add(p.id);
        let r = remotes.get(p.id);
        if (!r) {
          if (remotes.size >= 40) continue;   // 한 화면에 그리는 친구는 가까운 40명까지
          const a = createAnimal({ fur: p.f });
          a.setName(p.n || '수달');
          a.root.position.set(p.x, p.y, p.z);
          const ud = a.eatSlot.userData;
          ud.cup = makeCup(); ud.sticks = makeSticks(); ud.can = makeCan(); ud.strand = ud.sticks.userData.strand;
          for (const o of [ud.cup, ud.sticks, ud.can]) { o.visible = false; a.eatSlot.add(o); }
          scene.add(a.root);
          r = { a, name: p.n, fur: p.f, cx: p.x, cy: p.y, cz: p.z, cr: p.r };
          remotes.set(p.id, r);
        }
        if (r.name !== p.n) { r.name = p.n; r.a.setName(p.n || '수달'); }
        if (r.fur !== p.f) { r.fur = p.f; r.a.setFur(p.f); }
        {   // 속도를 어림해 두면 빠르게 움직이는 친구(바나나보트 등)도 뒤처져 보이지 않아요
          const now = performance.now();
          if (r.t0 !== undefined && r.tx !== undefined) {
            const ds = (now - r.t0) / 1000;
            if (ds > 0.02 && ds < 0.5) { r.vx = clamp1((p.x - r.tx) / ds); r.vz = clamp1((p.z - r.tz) / ds); } else { r.vx = 0; r.vz = 0; }
          }
          r.t0 = now;
        }
        r.tx = p.x; r.ty = p.y; r.tz = p.z; r.tr = p.r; r.mode = p.m; r.speed = p.s; r.tube = !!p.tb; r.raw = p; r.eat = p.e || null; r.cup = p.c || null;
      }
      for (const [id, r] of remotes) if (!seen.has(id)) { dropRemote(r); remotes.delete(id); }
      setCount();
    };
    ws.onclose = () => {
      for (const r of remotes.values()) { dropRemote(r); }
      remotes.clear(); total = 0; setCount(); myId = null;
      if (!closed) setTimeout(connect, Math.min(15000, 1500 * ++retry));
    };
    ws.onerror = () => { /* onclose 에서 처리 */ };
  }
  connect();

  // 친구가 새우과자를 들고 있을 때 그 친구에게 오는 갈매기도 같이 보여요 (친구 쪽 갈매기 상태를 받아 부드럽게 따라가요)
  const _gv = new THREE.Vector3();
  function remoteGull(r, dt, time) {
    const gl = r.raw && r.raw.gl;
    if (!gl) { if (r.gull) r.gull.visible = false; return; }
    let g = r.gull;
    if (!g) { g = r.gull = makeGull(); g.scale.setScalar(1.7); g.position.set(gl[0], gl[1], gl[2]); g.rotation.order = 'YXZ'; scene.add(g); r.gcode = 0; }
    if (!g.visible) g.position.set(gl[0], gl[1], gl[2]);
    g.visible = view.others !== false;
    const code = gl[4], u = g.userData, k = 1 - Math.exp(-dt * 14);
    g.position.lerp(_gv.set(gl[0], gl[1], gl[2]), k);
    let d = gl[3] - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * k;
    g.rotation.x += ((code === 4 || code === 5 ? -0.35 : code === 2 ? 0.2 : code === 3 ? 0 : -0.1) - g.rotation.x) * k;
    if (code === 3) foldGull(g); else { flapGull(g, time * (code === 2 ? 14 : 12), 0.8); u.legs.visible = code === 2; }
    if (code === 5 && !r.gstick) { const st = makeShrimpStick(); const bp = u.beakPos; st.position.set(bp.x, bp.y - 0.03, bp.z - 0.06); st.rotation.set(0, Math.PI / 2, 0); u.body.add(st); r.gstick = st; }
    if (code !== 5 && r.gstick) { r.gstick.removeFromParent(); r.gstick = null; }
  }
  const FAR2 = 60 * 60, MID2 = 28 * 28; let frameN = 0, skipSeq = 0;
  function update(dt, time, entered) {
    frameN++;
    // 서버(낮/밤)가 바뀌어야 하면 옮겨 가요 (자동 모드에서는 일몰·일출 때 저절로 바뀜)
    roomCheckT -= dt;
    if (roomCheckT <= 0) {
      roomCheckT = 0.5;
      if (getRoom && ws && room && getRoom() !== room) {
        const next = getRoom();
        const w = ws; ws = null; w.onclose = null; w.close();
        for (const r of remotes.values()) { dropRemote(r); }
        remotes.clear(); boat = null; vball = null; fire = { lit: false, n: 0 }; myId = null; retry = 0;
        connect(); if (onRoom) onRoom(next);
      }
    }
    // 내 상태 전송 (20Hz)
    sendT -= dt;
    if (entered && sendT <= 0 && ws && ws.readyState === 1) {
      sendT = 0.05;
      const p = avatar.root.position, st = getMode();
      ws.send(JSON.stringify({ t: 's', n: myName, f: avatar.fur.getHex(), x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), r: +avatar.root.rotation.y.toFixed(3), m: st.mode, s: +st.speed.toFixed(2), tb: st.tube ? 1 : 0, ac: avatar.getAccessories(), mt: st.mat || 0, bj: flags.bj, br: flags.br, bo: flags.bo, md: flags.md, sh: flags.sh, sc: flags.sc, sy: flags.sy, hd: flags.hd, hs: flags.hs, gl: flags.gl, fn: flags.fn, fk: flags.fk, rs: flags.rs, e: st.eat ? [EAT_KINDS.indexOf(st.eat.kind), +(st.eat.k || 0).toFixed(2), st.eat.place || 0] : 0, c: st.cup ? [st.cup[0], +st.cup[1].toFixed(2)] : 0 }));
    }
    // 다른 접속자 부드럽게 따라가기
    const k = 1 - Math.exp(-dt * 12);
    for (const [rid, r] of remotes) {
      if (r.tx === undefined) continue;
      const age = Math.min((performance.now() - r.t0) / 1000, 0.3);
      const gx = r.tx + (r.vx || 0) * age, gz = r.tz + (r.vz || 0) * age;
      r.cx += (gx - r.cx) * k; r.cy += (r.ty - r.cy) * k; r.cz += (gz - r.cz) * k;
      let d = r.tr - r.cr; d = Math.atan2(Math.sin(d), Math.cos(d)); r.cr += d * k;
      r.a.root.visible = view.others !== false;
      r.a.root.position.set(r.cx, r.cy, r.cz);
      r.a.root.rotation.y = r.cr;
      const seat = api.seatHook ? api.seatHook(rid) : null;   // 바나나보트에 같이 탄 사람은 보트 자리에 앉혀요
      if (seat) { r.a.root.position.copy(seat.pos); r.a.root.rotation.set(0, seat.yaw, seat.roll || 0, 'YXZ'); r.cx = seat.pos.x; r.cy = seat.pos.y; r.cz = seat.pos.z; r.mode = 'sit'; }
      remoteGull(r, dt, time);
      // 접속자가 많아도 끊기지 않게: 멀리 있는 친구는 숨기고, 중간 거리는 동작 갱신을 절반으로 줄여요
      let rdt = dt;
      { const me = avatar.root.position, ddx = r.cx - me.x, ddz = r.cz - me.z, dd2 = ddx * ddx + ddz * ddz;
        if (dd2 > FAR2 && !seat) { r.a.root.visible = false; r.accDt = 0; continue; }
        if (dd2 > MID2 && !seat) { r.accDt = (r.accDt || 0) + dt; if ((frameN + (r.skip = r.skip ?? (skipSeq++ & 1))) & 1) continue; rdt = r.accDt; r.accDt = 0; } else r.accDt = 0; }
      const known = ['idle', 'walk', 'run', 'jump', 'swim', 'sit', 'lie', 'cheer', 'wave', 'hit', 'fall', 'getup', 'surf'];
      const ud = r.a.eatSlot.userData;
      const eat = r.eat ? { kind: EAT_KINDS[r.eat[0]] || 'hold', k: r.eat[1], place: r.eat[2] || 0 } : null;
      ud.cup.visible = !!eat && eat.kind !== 'cola'; ud.sticks.visible = ud.cup.visible; ud.can.visible = !!eat && eat.kind === 'cola';
      if (r.cup && ud.cup.visible) ud.cup.userData.setLevel(r.cup[0], r.cup[1]);
      r.a.update(rdt, { mode: known.includes(r.mode) ? r.mode : 'idle', speed: r.speed, t: time, eat, wash: !!r.raw?.sh, shellTap: !!r.raw?.sc, sparkler: r.raw?.hd === 5, board: r.raw?.hd === 1, snack: r.raw?.hd === 10, snackEat: r.raw?.hd === 10 && r.raw?.hs === 1, carry: [3, 6, 7, 8, 9].includes(r.raw?.hd || 0) });
      shellProps(r, !!r.raw?.sc, time);
      heldProps(r, r.raw?.hd || 0, r.raw?.hs || 0, r.raw?.fn || '', r.raw?.fk || 0, time);
      { const sy = r.raw?.sy || ''; if (sy !== r.syKey) { r.syKey = sy; if (sy) r.a.say(sy, 3); } }
      guardStep(r, rdt, time);
      r.a.setTube(r.tube);
      r.a.setMud(r.raw && r.raw.md ? 1 : 0);
      const acs = (r.raw && r.raw.ac) || [], key = acs.join(',');
      if (r.accKey !== key) { r.accKey = key; for (const n of ['hat', 'sunglasses', 'lei', 'vest', 'helmet', 'glowband', 'glowstick', 'glowglass', 'cape']) r.a.setAccessory(n, acs.includes(n)); }
      const mt = r.raw && r.raw.mt, mkey = mt ? mt.join(',') : '';
      if (r.matKey !== mkey) {
        r.matKey = mkey;
        if (r.mat) { scene.remove(r.mat); r.mat.geometry.dispose(); r.mat = null; }
        if (mt) { const m = makeMatMesh(['S', 'M', 'L'][mt[0]] || 'S'); m.position.set(mt[1], heightAt(mt[1], mt[2]) + 0.02, mt[2]); scene.add(m); r.mat = m; }
      }
    }
  }
  // 다른 접속자가 든 물건·하는 행동 (서핑보드 · 공 · 나뭇가지 · 스파클러 · 수박 · 낚싯대 · 잡은 물고기)
  const rodGeo = new THREE.CylinderGeometry(0.012, 0.025, 1.9, 6), rodMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1a });
  function heldProps(r, hd, hs, fn, fk, time) {
    const P = r.hp || (r.hp = {});
    const slot = r.a.holdSlot;
    const want = (key, make, parent) => {
      if (hd === key) { if (!P[key]) { P[key] = make(); parent.add(P[key]); } P[key].visible = true; return P[key]; }
      if (P[key]) P[key].visible = false; return null;
    };
    const bd = (hd === 1 || hd === 2) ? (P.board || (P.board = createSurfboard(0x2fb7c9))) : null;
    if (P.board) P.board.visible = !!bd;
    if (bd) {
      if (hd === 1) { if (bd.parent !== r.a.root) r.a.root.add(bd); bd.position.set(0.30, 0.46, 0.04); bd.rotation.set(0.04, 0, Math.PI / 2); bd.scale.setScalar(0.62); }
      else { if (bd.parent !== r.a.root) r.a.root.add(bd); bd.position.set(0, 0.03 - r.a.root.position.y, 0); bd.rotation.set(0, hs / 10, 0); bd.scale.setScalar(1); }
    }
    want(3, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.5 })); m.position.set(0, 0.08, 0.1); return m; }, slot);
    want(4, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.9, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a3a })); m.rotation.x = Math.PI / 2.4; m.position.set(0.2, -0.1, 0.3); return m; }, r.a.root);
    want(5, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe6a0 })); m.position.set(0.3, 0.75, 0.55); return m; }, r.a.root);
    want(10, () => { const m = makeShrimpStick(); m.position.set(0, -0.16, 0.0); m.rotation.set(0, 0, Math.PI / 2); m.scale.setScalar(2.2); return m; }, r.a.rightPaw);
    { const bg = hd === 10 ? (P.bag || (P.bag = (() => { const b = makeSnackBag(); b.position.set(0, -0.1, 0.07); b.rotation.set(0, 0.2, 0.15); r.a.leftPaw.add(b); return b; })())) : null; if (P.bag) P.bag.visible = !!bg; }
    const mel = want(6, () => { const m = makeMelonHalf(0.5); m.scale.setScalar(0.42); m.position.set(0, 0.04, 0.02); return m; }, slot);
    if (mel) setMelonWedges(mel, Math.max(1, hs));
    // 낚시: 낚싯대 + 찌 + 낚싯줄
    const fishing = hd === 7 || hd === 8;
    if (fishing && !P.rod) {
      const g = new THREE.Group(), rod = new THREE.Mesh(rodGeo, rodMat); rod.rotation.x = Math.PI / 2; rod.position.z = 0.8; g.add(rod); g.rotation.x = -0.75; g.position.set(0, 0.05, 0.05);
      P.rod = g; slot.add(g);
      P.bob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe5312f })); scene.add(P.bob);
      P.lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); P.line = new THREE.Line(P.lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff })); P.line.frustumCulled = false; scene.add(P.line);
    }
    if (P.rod) {
      P.rod.visible = P.bob.visible = P.line.visible = fishing;
      if (fishing) {
        const fy = r.a.root.rotation.y, bx = r.cx + Math.sin(fy) * 4.2, bz = r.cz + Math.cos(fy) * 4.2;
        P.bob.position.set(bx, 0.03 + (hd === 8 ? Math.sin(time * 18) * 0.05 : 0), bz);
        P.rod.updateMatrixWorld(true); const tip = P.rod.localToWorld(new THREE.Vector3(0, 0, 1.75)), a = P.lineGeo.attributes.position;
        a.setXYZ(0, tip.x, tip.y, tip.z); a.setXYZ(1, bx, P.bob.position.y, bz); a.needsUpdate = true;
      }
    }
    // 잡은 물고기를 들고 있는 모습
    const fkey = hd === 9 ? fn + ':' + fk : '';
    if (P.fishKey !== fkey) { if (P.fish) { P.fish.removeFromParent(); P.fish = null; } P.fishKey = fkey; if (hd === 9 && fn) { P.fish = makeFish(fn, fk, 1); P.fish.position.set(0, 0.02, 0.16); slot.add(P.fish); } }
  }
  // 조개를 돌로 깨 먹는 모습 (다른 접속자 화면)
  function shellProps(r, on, time) {
    if (on && !r.shellP) {
      const sh = makeShell(); sh.position.set(0, 0.42, 0.47); sh.rotation.x = 1.5;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: 0x8a8d94, roughness: 0.9 }));
      r.a.rig.add(sh, st); r.shellP = { sh, st };
    }
    if (r.shellP) {
      r.shellP.sh.visible = r.shellP.st.visible = on;
      if (on) r.shellP.st.position.set(0.0, 0.42, 0.65 + Math.pow(Math.sin(((time * 2.6) % 1) * Math.PI), 1.2) * 0.2);
    }
  }
  const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const sendBoat = (b) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'b', b })); };
  const api = { update, flags, sendBoat, send, onHit: (h) => hitHandlers.push(h), onDraw: (h) => drawHandlers.push(h), onMeteor: (h) => meteorHandlers.push(h), onFirework: (h) => fwHandlers.push(h), get vball() { return vball; }, get fire() { return fire; }, get boat() { return boat; }, get myId() { return myId; }, raw: (id) => remotes.get(id)?.raw || null, get online() { return !!ws && ws.readyState === 1; }, get count() { return remotes.size + 1; }, remotes, seatHook: null };
  return api;
}
