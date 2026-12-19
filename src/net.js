// 멀티플레이: 서버(WebSocket)와 위치를 주고받고, 다른 접속자를 수달로 보여줘요.
// 서버에 연결이 안 되면(로컬 정적 서버 등) 조용히 혼자 노는 모드로 동작해요.
import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { createAnimal, view } from './animal.js';
import { makeCup, makeSticks, makeCan, makeMatMesh } from './food.js';

const clamp1 = (v) => Math.max(-32, Math.min(32, v));
const EAT_KINDS = ['hold', 'noodle', 'sip', 'cola'];

export function createNet({ scene, avatar, myName, makeGuard, getMode, getRoom, onRoom }) {
  const HOME = { x: 56, z: 5 };
  function dropRemote(r) { scene.remove(r.a.root); if (r.mat) scene.remove(r.mat); if (r.guard) { scene.remove(r.guard.root); r.guard = null; } }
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
  const flags = { rs: 0, bj: 0, br: 0, bo: 0, md: 0, sh: 0, sc: 0, sy: '' };
  const meteorHandlers = [];
  let vball = null, fire = { lit: false, n: 0 };
  const hitHandlers = [], drawHandlers = [];
  let boat = null, ws = null, myId = null, retry = 0, sendT = 0, closed = false;
  const chip = document.getElementById('chip-online');

  let room = null, roomCheckT = 0;
  function setCount() { if (chip) { chip.hidden = !ws || ws.readyState !== 1; chip.querySelector('b').textContent = remotes.size + 1; chip.querySelector('i').textContent = room === 'night' ? '밤 서버' : '낮 서버'; } }

  function connect() {
    if (closed) return;
    room = getRoom ? getRoom() : 'day';
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${room}`;
    try { ws = new WebSocket(url); } catch { return; }
    ws.onopen = () => { retry = 0; setCount(); };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'hi') { myId = m.id; return; }
      if (m.t === 'd') { for (const h of drawHandlers) h(m.id, m); return; }
      if (m.t === 'm') { for (const h of meteorHandlers) h(m); return; }
      if (m.t === 'vh') { for (const h of hitHandlers) h(m.from); return; }
      if (m.t !== 'w') return;
      boat = m.b || null; vball = m.v || null; if (m.f) fire = m.f;
      const seen = new Set();
      for (const p of m.p) {
        if (p.id === myId) continue;
        seen.add(p.id);
        let r = remotes.get(p.id);
        if (!r) {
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
      remotes.clear(); setCount(); myId = null;
      if (!closed) setTimeout(connect, Math.min(15000, 1500 * ++retry));
    };
    ws.onerror = () => { /* onclose 에서 처리 */ };
  }
  connect();

  function update(dt, time, entered) {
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
    // 내 상태 전송 (10Hz)
    sendT -= dt;
    if (entered && sendT <= 0 && ws && ws.readyState === 1) {
      sendT = 0.1;
      const p = avatar.root.position, st = getMode();
      ws.send(JSON.stringify({ t: 's', n: myName, f: avatar.fur.getHex(), x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), r: +avatar.root.rotation.y.toFixed(3), m: st.mode, s: +st.speed.toFixed(2), tb: st.tube ? 1 : 0, ac: avatar.getAccessories(), mt: st.mat || 0, bj: flags.bj, br: flags.br, bo: flags.bo, md: flags.md, sh: flags.sh, sc: flags.sc, sy: flags.sy, rs: flags.rs, e: st.eat ? [EAT_KINDS.indexOf(st.eat.kind), +(st.eat.k || 0).toFixed(2)] : 0, c: st.cup ? [st.cup[0], +st.cup[1].toFixed(2)] : 0 }));
    }
    // 다른 접속자 부드럽게 따라가기
    const k = 1 - Math.exp(-dt * 12);
    for (const r of remotes.values()) {
      if (r.tx === undefined) continue;
      const age = Math.min((performance.now() - r.t0) / 1000, 0.3);
      const gx = r.tx + (r.vx || 0) * age, gz = r.tz + (r.vz || 0) * age;
      r.cx += (gx - r.cx) * k; r.cy += (r.ty - r.cy) * k; r.cz += (gz - r.cz) * k;
      let d = r.tr - r.cr; d = Math.atan2(Math.sin(d), Math.cos(d)); r.cr += d * k;
      r.a.root.visible = view.others !== false;
      r.a.root.position.set(r.cx, r.cy, r.cz);
      r.a.root.rotation.y = r.cr;
      const known = ['idle', 'walk', 'run', 'jump', 'swim', 'sit', 'lie', 'cheer', 'wave', 'hit', 'fall', 'getup', 'surf'];
      const ud = r.a.eatSlot.userData;
      const eat = r.eat ? { kind: EAT_KINDS[r.eat[0]] || 'hold', k: r.eat[1] } : null;
      ud.cup.visible = !!eat && eat.kind !== 'cola'; ud.sticks.visible = ud.cup.visible; ud.can.visible = !!eat && eat.kind === 'cola';
      if (r.cup && ud.cup.visible) ud.cup.userData.setLevel(r.cup[0], r.cup[1]);
      r.a.update(dt, { mode: known.includes(r.mode) ? r.mode : 'idle', speed: r.speed, t: time, eat, wash: !!r.raw?.sh, shellTap: !!r.raw?.sc });
      shellProps(r, !!r.raw?.sc, time);
      { const sy = r.raw?.sy || ''; if (sy !== r.syKey) { r.syKey = sy; if (sy) r.a.say(sy, 3); } }
      guardStep(r, dt, time);
      r.a.setTube(r.tube);
      r.a.setMud(r.raw && r.raw.md ? 1 : 0);
      const acs = (r.raw && r.raw.ac) || [], key = acs.join(',');
      if (r.accKey !== key) { r.accKey = key; for (const n of ['hat', 'sunglasses', 'lei', 'vest', 'helmet', 'glowband', 'glowstick', 'glowglass']) r.a.setAccessory(n, acs.includes(n)); }
      const mt = r.raw && r.raw.mt, mkey = mt ? mt.join(',') : '';
      if (r.matKey !== mkey) {
        r.matKey = mkey;
        if (r.mat) { scene.remove(r.mat); r.mat.geometry.dispose(); r.mat = null; }
        if (mt) { const m = makeMatMesh(['S', 'M', 'L'][mt[0]] || 'S'); m.position.set(mt[1], heightAt(mt[1], mt[2]) + 0.02, mt[2]); scene.add(m); r.mat = m; }
      }
    }
  }
  // 조개를 돌로 깨 먹는 모습 (다른 접속자 화면)
  function shellProps(r, on, time) {
    if (on && !r.shellP) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf7dfe4, roughness: 0.5 }));
      sh.scale.set(1.3, 1, 1); sh.position.set(0, 0.5, 0.02);
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: 0x8a8d94, roughness: 0.9 }));
      r.a.root.add(sh, st); r.shellP = { sh, st };
    }
    if (r.shellP) {
      r.shellP.sh.visible = r.shellP.st.visible = on;
      if (on) r.shellP.st.position.set(0.06, 0.66 + Math.pow(Math.sin(((time * 2.6) % 1) * Math.PI), 1.2) * 0.2, 0.02);
    }
  }
  const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const sendBoat = (b) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'b', b })); };
  return { update, flags, sendBoat, send, onHit: (h) => hitHandlers.push(h), onDraw: (h) => drawHandlers.push(h), onMeteor: (h) => meteorHandlers.push(h), get vball() { return vball; }, get fire() { return fire; }, get boat() { return boat; }, get myId() { return myId; }, raw: (id) => remotes.get(id)?.raw || null, get online() { return !!ws && ws.readyState === 1; }, get count() { return remotes.size + 1; }, remotes };
}
