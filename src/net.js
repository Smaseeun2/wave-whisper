// 멀티플레이: 서버(WebSocket)와 위치를 주고받고, 다른 접속자를 수달로 보여줘요.
// 서버에 연결이 안 되면(로컬 정적 서버 등) 조용히 혼자 노는 모드로 동작해요.
import * as THREE from 'three';
import { createAnimal, view } from './animal.js';
import { makeCup, makeSticks, makeCan } from './food.js';

const EAT_KINDS = ['hold', 'noodle', 'sip', 'cola'];

export function createNet({ scene, avatar, myName, getMode }) {
  const remotes = new Map();   // id → { a, tx,ty,tz,tr, mode, speed, name, fur }
  const flags = { bj: 0, br: 0, bo: 0 };
  let boat = null, ws = null, myId = null, retry = 0, sendT = 0, closed = false;
  const chip = document.getElementById('chip-online');

  function setCount() { if (chip) { chip.hidden = !ws || ws.readyState !== 1; chip.querySelector('b').textContent = remotes.size + 1; } }

  function connect() {
    if (closed) return;
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    try { ws = new WebSocket(url); } catch { return; }
    ws.onopen = () => { retry = 0; setCount(); };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'hi') { myId = m.id; return; }
      if (m.t !== 'w') return;
      boat = m.b || null;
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
        r.tx = p.x; r.ty = p.y; r.tz = p.z; r.tr = p.r; r.mode = p.m; r.speed = p.s; r.tube = !!p.tb; r.raw = p; r.eat = p.e || null; r.cup = p.c || null;
      }
      for (const [id, r] of remotes) if (!seen.has(id)) { scene.remove(r.a.root); remotes.delete(id); }
      setCount();
    };
    ws.onclose = () => {
      for (const r of remotes.values()) scene.remove(r.a.root);
      remotes.clear(); setCount(); myId = null;
      if (!closed) setTimeout(connect, Math.min(15000, 1500 * ++retry));
    };
    ws.onerror = () => { /* onclose 에서 처리 */ };
  }
  connect();

  function update(dt, time, entered) {
    // 내 상태 전송 (10Hz)
    sendT -= dt;
    if (entered && sendT <= 0 && ws && ws.readyState === 1) {
      sendT = 0.1;
      const p = avatar.root.position, st = getMode();
      ws.send(JSON.stringify({ t: 's', n: myName, f: avatar.fur.getHex(), x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), r: +avatar.root.rotation.y.toFixed(3), m: st.mode, s: +st.speed.toFixed(2), tb: st.tube ? 1 : 0, bj: flags.bj, br: flags.br, bo: flags.bo, e: st.eat ? [EAT_KINDS.indexOf(st.eat.kind), +(st.eat.k || 0).toFixed(2)] : 0, c: st.cup ? [st.cup[0], +st.cup[1].toFixed(2)] : 0 }));
    }
    // 다른 접속자 부드럽게 따라가기
    const k = 1 - Math.exp(-dt * 12);
    for (const r of remotes.values()) {
      if (r.tx === undefined) continue;
      r.cx += (r.tx - r.cx) * k; r.cy += (r.ty - r.cy) * k; r.cz += (r.tz - r.cz) * k;
      let d = r.tr - r.cr; d = Math.atan2(Math.sin(d), Math.cos(d)); r.cr += d * k;
      r.a.root.visible = view.others !== false;
      r.a.root.position.set(r.cx, r.cy, r.cz);
      r.a.root.rotation.y = r.cr;
      const known = ['idle', 'walk', 'run', 'jump', 'swim', 'sit', 'lie', 'cheer', 'wave', 'hit', 'fall', 'getup', 'surf'];
      const ud = r.a.eatSlot.userData;
      const eat = r.eat ? { kind: EAT_KINDS[r.eat[0]] || 'hold', k: r.eat[1] } : null;
      ud.cup.visible = !!eat && eat.kind !== 'cola'; ud.sticks.visible = ud.cup.visible; ud.can.visible = !!eat && eat.kind === 'cola';
      if (r.cup && ud.cup.visible) ud.cup.userData.setLevel(r.cup[0], r.cup[1]);
      r.a.update(dt, { mode: known.includes(r.mode) ? r.mode : 'idle', speed: r.speed, t: time, eat });
      r.a.setTube(r.tube);
      const onBoat = !!(r.raw && r.raw.bj); if (r.boarded !== onBoat) { r.boarded = onBoat; r.a.setAccessory('vest', onBoat); r.a.setAccessory('helmet', onBoat); }
    }
  }
  const sendBoat = (b) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'b', b })); };
  return { update, flags, sendBoat, get boat() { return boat; }, get myId() { return myId; }, raw: (id) => remotes.get(id)?.raw || null, get online() { return !!ws && ws.readyState === 1; }, get count() { return remotes.size + 1; }, remotes };
}
