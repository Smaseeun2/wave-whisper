// 해변 미니게임 3종: 수박 깨기 / 튜브 고리 던지기 / 깃발 달리기
// 밤에도 열려요. 최고 기록은 localStorage 에 저장.
import * as THREE from 'three';
import { stripKeys } from './keys.js';
import { heightAt } from './terrain.js';
import { sign, inMiniZone } from './world.js';

const BEST_KEY = 'beach-mg-best';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const tri = (x) => Math.abs((((x % 2) + 2) % 2) - 1);        // 0..1..0 삼각파 (미터 바늘)
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });

// 반으로 갈라진 수박 한 쪽: 초록 껍질(아래) · 하얀 테두리 · 빨간 속살(위) · 작은 검은 씨
export function setMelonWedges(h, n) { h.userData.wedges.forEach((g, i) => { g.visible = i < n; }); }
export function makeMelonHalf(R = 0.5) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const cg = c.getContext('2d');
  cg.fillStyle = '#3d9a45'; cg.fillRect(0, 0, 128, 64); cg.fillStyle = '#1f5f2c';
  for (let i = 0; i < 128; i += 16) { cg.beginPath(); cg.moveTo(i, 0); cg.lineTo(i + 8, 0); cg.lineTo(i + 12, 64); cg.lineTo(i + 4, 64); cg.fill(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const h = new THREE.Group();
  // 5조각(피자처럼): 한 입씩 먹으면 조각이 하나씩 없어져요 (userData.wedges)
  const NW = 5, w = Math.PI * 2 / NW;
  const rindMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, side: THREE.DoubleSide });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xeaf3d2, roughness: 0.6 }), fleshMat = new THREE.MeshStandardMaterial({ color: 0xe8284f, roughness: 0.35 }), seedMat = new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 0.5 });
  h.userData.wedges = [];
  for (let i = 0; i < NW; i++) {
    const a = i * w, g = new THREE.Group();
    const rind = new THREE.Mesh(new THREE.SphereGeometry(R, 8, 12, a, w, 0, Math.PI / 2), rindMat); rind.rotation.x = Math.PI;   // 둥근 쪽이 아래로
    const ts = Math.PI - a - w;
    const rim = new THREE.Mesh(new THREE.CircleGeometry(R * 0.995, 8, ts, w), rimMat); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.0015;
    const flesh = new THREE.Mesh(new THREE.CircleGeometry(R * 0.88, 8, ts, w), fleshMat); flesh.rotation.x = -Math.PI / 2; flesh.position.y = 0.003;
    const mid = new THREE.Mesh(new THREE.CircleGeometry(R * 0.3, 6, ts, w), new THREE.MeshStandardMaterial({ color: 0xff5f7e, roughness: 0.35 })); mid.rotation.x = -Math.PI / 2; mid.position.y = 0.0045;
    g.add(rind, rim, flesh, mid);
    // 잘린 옆면(속이 꽉 찬 수박처럼 빨간 속살 + 흰 껍질 띠)
    for (const ph of [a, a + w]) {
      const ps = new THREE.Group(); ps.rotation.y = ph + Math.PI;
      const wr = new THREE.Mesh(new THREE.CircleGeometry(R * 0.995, 14, Math.PI * 1.5, Math.PI / 2), rimMat); wr.material = new THREE.MeshStandardMaterial({ color: 0xeaf3d2, roughness: 0.6, side: THREE.DoubleSide });
      const fr = new THREE.Mesh(new THREE.CircleGeometry(R * 0.88, 14, Math.PI * 1.5, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8284f, roughness: 0.35, side: THREE.DoubleSide })); fr.position.z = 0.002; const fr2 = fr.clone(); fr2.position.z = -0.002;
      ps.add(wr, fr, fr2); g.add(ps);
    }
    for (let k = 0; k < 3; k++) {
      const ph = a + w * (0.25 + k * 0.25), rr = R * (k === 1 ? 0.45 : 0.64);
      const seed = new THREE.Mesh(new THREE.SphereGeometry(R * 0.04, 6, 4), seedMat); seed.scale.set(0.7, 0.35, 1.2);
      seed.position.set(-Math.cos(ph) * rr, 0.008, -Math.sin(ph) * rr); seed.rotation.y = ph; g.add(seed);
    }
    h.add(g); h.userData.wedges.push(g);
  }
  return h;
}

let marks_near = () => false;
// 시작 신호: 호루라기 + 가운데 큰 글자 ("시작!")
function startCue(sound, text = '시작!') {
  sound.whistle?.();
  let el = document.getElementById('mg-go');
  if (!el) { el = document.createElement('div'); el.id = 'mg-go'; document.body.appendChild(el); }
  el.textContent = text; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
export function createMinigames({ scene, world, fx, sound, player, isNight, toast, giveMelon, onSay, onTrip, onCape }) {
  const $ = (s) => document.querySelector(s);
  const el = { melon: $('#mg-melon'), hpbar: $('#mg-hpbar'), hp: $('#mg-hp'), box: $('#mg'), title: $('#mg-title'), sub: $('#mg-sub'), score: $('#mg-score'), label: $('#mg-label'), meterWrap: $('#mg-meterwrap'), zone: $('#mg-zone'), needle: $('#mg-needle'), ticks: $('#mg-ticks'), btn: $('#mg-btn'), hint: $('#mg-hint') };
  let best = {};
  try { best = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {}; } catch { /* 무시 */ }
  const saveBest = () => { try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* 무시 */ } };

  const root = new THREE.Group(); scene.add(root);
  const gy = (x, z) => heightAt(x, z);
  const frameOf = (st) => { const f = new THREE.Vector3(st.f[0], 0, st.f[1]).normalize(); return { f, r: new THREE.Vector3(-f.z, 0, f.x) }; };
  const at = (st, l, d) => { const { f, r } = frameOf(st); return new THREE.Vector3(st.x + r.x * l + f.x * d, 0, st.z + r.z * l + f.z * d); };
  const col = (hex) => new THREE.Color(hex);

  // ── 공용: 스테이션 팻말 + 서는 자리 표시 ──
  function station(st, title, sub, color, opt = {}) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(st.x, gy(st.x, st.z) + 0.05, st.z); root.add(ring);
    const { r, f } = frameOf(st);
    const s = sign(title + '\n' + sub, { w: 2.5, h: 1.1, bg: '#' + new THREE.Color(color).multiplyScalar(0.55).getHexString(), fg: '#ffffff', font: 'bold 52px "Malgun Gothic",sans-serif' });
    const lat = opt.lat ?? 2.0, fwd = opt.fwd ?? 0;
    const sx = st.x + r.x * lat + f.x * fwd, sz = st.z + r.z * lat + f.z * fwd;
    if (opt.scale) s.scale.setScalar(opt.scale);
    s.position.set(sx, gy(sx, sz) + 1.75 * (opt.scale || 1), sz); s.rotation.y = Math.atan2(-st.f[0], -st.f[1]);
    root.add(s); world.circles.push({ x: sx, z: sz, r: 0.4 });
    st.ring = ring; root.add(g); return g;
  }
  const put = (o, x, z, dy = 0) => { o.position.set(x, gy(x, z) + dy, z); return o; };

  // ── HUD ──
  let meter = { on: false, t: 0, speed: 1, v: 0 };
  function showHud(title) { el.box.hidden = false; el.title.textContent = title; }
  function setMeter(label, speed, zone, ticks) {
    meter = { on: true, t: Math.random() * 2, speed, v: 0 };
    el.meterWrap.style.display = 'block'; el.btn.style.display = 'inline-block'; el.label.textContent = label;
    if (zone) { el.zone.style.display = 'block'; el.zone.style.left = (zone[0] - zone[1] / 2) * 100 + '%'; el.zone.style.width = zone[1] * 100 + '%'; } else el.zone.style.display = 'none';
    el.ticks.innerHTML = '';
    for (const tk of ticks || []) { const d = document.createElement('i'); d.style.left = tk * 100 + '%'; el.ticks.appendChild(d); }
  }
  function hideMeter() { meter.on = false; el.meterWrap.style.display = 'none'; el.btn.style.display = 'none'; el.label.textContent = ''; }

  // ── 진행 상태 ──
  let cur = null;           // 진행 중인 게임
  const api = { get active() { return !!cur; }, get freeze() { return !!cur && cur.freeze; }, get camYaw() { return cur && cur.freeze ? player.yaw + Math.PI : null; } };
  function begin(game) {
    if (cur) return;
    cur = game; game.freeze = game.id !== 'flag' && game.id !== 'treasure';
    if (game.freeze) { const st = game.st; player.pos.x = st.x; player.pos.z = st.z; player.vel.set(0, 0, 0); player.yaw = Math.atan2(st.f[0], st.f[1]); }
    showHud(game.name); el.hint.textContent = game.id === 'flag' ? '' : game.id === 'treasure' ? '' : stripKeys('Space / E / 버튼 / 클릭 으로 멈추기 · Esc 그만두기');
    el.score.textContent = ''; el.sub.textContent = '';
    game.start();
  }
  function end() {
    if (cur && cur.cleanup) cur.cleanup();
    { const pl = document.getElementById('mg-dig'); if (pl && (cur?.id !== 'treasure')) pl.hidden = true; el.score.style.visibility = ''; el.score.style.height = ''; }
    cur = null; meter.on = false; el.box.hidden = true; el.box.classList.remove('top'); hideMeter();
  }
  function finish(key, value, text, higherBetter = true) {
    const old = best[key];
    const isBest = old === undefined || (higherBetter ? value > old : value < old);
    if (isBest) { best[key] = value; saveBest(); }
    cur.phase = 'result'; cur.timer = 3.0; hideMeter();
    el.box.classList.add('top');   // 결과 창은 화면 위쪽에
    el.title.textContent = cur.name + ' 결과'; el.sub.textContent = text + (isBest ? '  🎉 최고 기록!' : '');
    el.hint.textContent = '';
    if (isBest) { fx.confetti(new THREE.Vector3(player.pos.x, 1.6, player.pos.z), 50); sound.cheer(0.7); } else sound.ding();
  }
  const bestText = (key, fmt) => (best[key] === undefined ? '' : ' · 최고 ' + fmt(best[key]));

  api.press = () => { if (!cur) return; if (cur.id === 'treasure') { if (cur.phase === 'play') cur.onDig(); return; } if (cur.phase === 'meter' && meter.on) cur.onPress(meter.v); else if (cur.phase === 'smash') cur.onHit(); };
  window.addEventListener('pointerdown', (e) => { if (cur && cur.phase === 'smash' && !(e.target.closest && e.target.closest('#mg'))) cur.onHit(); });
  api.cancel = () => { if (cur) end(); };
  el.btn.addEventListener('click', (e) => { e.stopPropagation(); api.press(); });
  el.box.addEventListener('pointerdown', (e) => { if (e.target !== el.btn) api.press(); });

  // ───────── 1) 수박 깨기: 연타 속도로 깨는 시간을 겨뤄요 ─────────
  const melon = (() => {
    const st = { x: 7, z: 41, f: [0, -1] };
    station(st, '🍉 수박 깨기', '연타! 빨리 깨요', 0x2fb35a);
    const T = at(st, 0, 3.0), ty = gy(T.x, T.z);
    const HITS = 28, LIMIT = 20;
    const g = new THREE.Group(); root.add(g);
    const wood = std(0xb07a46);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 1.1), wood); top.position.set(T.x, ty + 0.8, T.z); g.add(top);
    for (const sx of [-0.62, 0.62]) for (const sz of [-0.42, 0.42]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), wood); l.position.set(T.x + sx, ty + 0.4, T.z + sz); g.add(l); }
    world.circles.push({ x: T.x, z: T.z, r: 0.9 });
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const cg = c.getContext('2d');
    cg.fillStyle = '#3d9a45'; cg.fillRect(0, 0, 128, 64); cg.fillStyle = '#1f5f2c';
    for (let i = 0; i < 128; i += 16) { cg.beginPath(); cg.moveTo(i, 0); cg.lineTo(i + 8, 0); cg.lineTo(i + 12, 64); cg.lineTo(i + 4, 64); cg.fill(); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const R = 0.5;
    const whole = new THREE.Mesh(new THREE.SphereGeometry(R, 22, 16), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }));
    whole.scale.set(1.2, 1, 1); g.add(whole);
    // 금(균열): 맞을수록 하얀 선이 늘어남
    const cracks = new THREE.Group(); whole.add(cracks);
    const crackMat = new THREE.MeshBasicMaterial({ color: 0xfff6d0 });
    for (let k = 0; k < 10; k++) {
      const cr = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2 + Math.random() * 0.18, 0.02), crackMat);
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.2) * 1.1;
      cr.position.set(Math.cos(a) * Math.cos(b) * R, Math.sin(b) * R, Math.sin(a) * Math.cos(b) * R);
      cr.lookAt(cr.position.clone().multiplyScalar(2)); cr.rotateZ(Math.random() * 3); cr.visible = false; cracks.add(cr);
    }
    const halves = [];
    for (const sd of [-1, 1]) {
      const h = makeMelonHalf(R); h.scale.x = 1.2; h.userData.sd = sd; h.visible = false; g.add(h); halves.push(h);
    }
    const stickG = new THREE.CylinderGeometry(0.045, 0.045, 1.6, 6); stickG.translate(0, 0.8, 0);
    const stick = new THREE.Mesh(stickG, std(0x9a6b3a)); g.add(stick);
    const melonY = ty + 0.85 + R, tableTop = ty + 0.85 + R * 0.12;
    let s = null, swing = 0;
    function reset() {
      whole.visible = true; whole.position.set(T.x, melonY, T.z); whole.rotation.set(0, 0, 0); whole.scale.set(1.2, 1, 1);
      halves.forEach((h) => { h.visible = false; }); cracks.children.forEach((c2) => { c2.visible = false; });
      stick.visible = false; swing = 0;
    }
    reset();
    function paintHp(frac) { el.hp.style.width = clamp(frac, 0, 1) * 100 + '%'; el.melon.style.transform = `scale(${1 + (1 - frac) * 0.0}) rotate(${(Math.random() - 0.5) * 14}deg)`; }
    const game = {
      id: 'melon', name: '🍉 수박 깨기', st,
      start() {
        s = { hp: HITS, t: 0 }; reset(); this.phase = 'count'; this.timer = 1.6;
        el.melon.hidden = false; el.hpbar.hidden = false; paintHp(1);
        el.sub.textContent = `연타로 ${HITS}번 두드리면 깨져요!${bestText('melon', (v) => v + '초')}`; el.score.textContent = '준비…';
        el.btn.style.display = 'inline-block'; el.btn.textContent = '두드려!!';
      },
      cleanup() { reset(); el.melon.hidden = true; el.hpbar.hidden = true; el.btn.textContent = '멈추기!'; },
      onHit() {
        if (this.phase !== 'smash') return;
        s.hp--; swing = 0.001; player.hitT = 0.35;
        const frac = s.hp / HITS; paintHp(frac);
        const n = Math.floor((1 - frac) * cracks.children.length); cracks.children.forEach((c2, idx) => { c2.visible = idx < n; });
        whole.rotation.z = (Math.random() - 0.5) * 0.25; whole.rotation.x = (Math.random() - 0.5) * 0.2; whole.scale.set(1.2 * (1 + 0.06), 0.94, 1.06);
        sound.hit(0.45 + (1 - frac) * 0.4);
        const p = new THREE.Vector3(T.x, melonY + 0.3, T.z); fx.sparkle(p, col(0x7be08a), 2);
        if (s.hp <= 0) this.smash();
      },
      smash() {
        this.phase = 'broke'; this.timer = 2.2;
        const tt = +s.t.toFixed(2);
        whole.visible = false; stick.visible = false;
        const p = new THREE.Vector3(T.x, melonY, T.z);
        // 반으로 갈라져 테이블 위에 속살이 위로 보이게 놓여요 (떨어지지 않아요)
        halves.forEach((h) => { h.visible = true; h.position.set(T.x, tableTop + R * 0.98, T.z); h.rotation.set(0, 0, 0); h.userData.open = 0; });
        sound.hit(1.2); sound.cheer(0.5); fx.sparkle(p, col(0xff3355), 22); fx.sparkle(p, col(0x7be08a), 10); fx.confetti(p, 20);
        s.final = tt;
      },
      tick(dt) {
        if (this.phase === 'count') {
          this.timer -= dt; el.score.textContent = this.timer > 0.5 ? '준비…' : '시작!';
          if (this.timer <= 0) { this.phase = 'smash'; el.score.textContent = '⏱ 0.00'; stick.visible = true; startCue(sound); }
        } else if (this.phase === 'smash') {
          s.t += dt; el.score.textContent = '⏱ ' + s.t.toFixed(2);
          if (s.t >= LIMIT) { cleanupFail(); return; }
        } else if (this.phase === 'broke') {
          this.timer -= dt;
          for (const h of halves) { h.userData.open = Math.min(1, (h.userData.open || 0) + dt * 2.4); const e = 1 - Math.pow(1 - h.userData.open, 3); h.position.x = T.x + h.userData.sd * (0.05 + e * 0.62); h.position.y = tableTop + R * 0.98 + Math.sin(e * Math.PI) * 0.12; h.rotation.z = -h.userData.sd * (1 - e) * 0.5; }
          if (this.timer <= 0) { el.melon.hidden = true; el.hpbar.hidden = true; if (giveMelon) giveMelon(); finish('melon', s.final, `${s.final.toFixed(2)}초 만에 수박을 깼어요! 🍉`, false); }
        }
        // 막대 휘두르기 + 수박 원상복구
        if (this.phase === 'smash' || this.phase === 'count') {
          if (swing > 0) { swing += dt; if (swing > 0.16) swing = 0; }
          const k = swing > 0 ? Math.sin(swing / 0.16 * Math.PI) : 0;
          stick.position.set(T.x + 0.9, melonY + 0.2 + k * 0.0, T.z + 0.15); stick.rotation.set(0, 0, 1.0 - k * 0.9 + 0.0);
          stick.position.x = T.x + 0.35 + (1 - k) * 0.6; stick.position.y = melonY + 0.35 - k * 0.1;
          whole.rotation.z *= 0.8; whole.rotation.x *= 0.8; whole.scale.lerp(new THREE.Vector3(1.2, 1, 1), 0.25);
        }
      }
    };
    function cleanupFail() {
      game.phase = 'result'; game.timer = 2.6; el.melon.hidden = true; el.hpbar.hidden = true; hideMeter();
      el.title.textContent = '🍉 수박 깨기 결과'; el.sub.textContent = `${LIMIT}초 안에 못 깼어요. 더 빨리 두드려요!`; el.score.textContent = ''; sound.fail?.();
    }
    return game;
  })();

  // ───────── 2) 튜브 고리 던지기 ─────────
  const ring = (() => {
    const st = { x: 46, z: 42, f: [0, -1] };
    station(st, '🛟 고리 던지기', '막대에 쏙!', 0xff7a59, { lat: 0, fwd: 10.6, scale: 1.4 });
    const PEGS = [[-2.2, 4.6, 20], [2.2, 4.6, 20], [0, 6.4, 30], [-1.9, 8.4, 50], [1.9, 8.4, 50]];
    const pegCol = { 20: 0x4cc9f0, 30: 0xffc21a, 50: 0xff4d6d };
    const g = new THREE.Group(); root.add(g);
    for (const p of PEGS) {
      const P = at(st, p[0], p[1]), y = gy(P.x, P.z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.1, 18), std(pegCol[p[2]])); base.position.set(P.x, y + 0.05, P.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 8), std(0xf4f1ea)); pole.position.set(P.x, y + 0.5, P.z);
      const s2 = sign(String(p[2]), { w: 0.5, h: 0.3, bg: '#' + pegCol[p[2]].toString(16).padStart(6, '0'), post: false, font: 'bold 80px sans-serif' });
      s2.position.set(P.x, y + 1.05, P.z); s2.rotation.y = Math.atan2(-st.f[0], -st.f[1]); g.add(base, pole, s2);
      p.push(P);
    }
    const rings = [];
    const ringGeo = new THREE.TorusGeometry(0.24, 0.05, 8, 20);
    let s = null;
    const game = {
      id: 'ring', name: '🛟 튜브 고리 던지기', st,
      start() { s = { n: 0, total: 0, lat: 0 }; nextThrow(); startCue(sound); },
      cleanup() { for (const r of rings) g.remove(r.m); rings.length = 0; if (s && s.fly) { g.remove(s.fly.m); } },
      onPress(v) {
        if (s.stage === 'angle') {
          s.lat = (v - 0.5) * 2 * 3.0; s.stage = 'power'; sound.pickup();
          const tk = PEGS.filter((p) => Math.abs(p[0] - s.lat) < 1.0).map((p) => (p[1] - 3.5) / 6.5);
          el.sub.textContent = `${s.n} / 5 · 이제 힘!`; setMeter('던지는 힘', 1.15 + s.n * 0.1, null, tk);
        } else {
          const d = 3.5 + v * 6.5; hideMeter(); this.phase = 'fly'; this.timer = 0; player.hitT = 0.35;
          const A = at(st, 0, 0.5), B = at(st, s.lat, d);
          const m = new THREE.Mesh(ringGeo, std([0xffd21f, 0xff7a59, 0x4cc9f0, 0xff6f91, 0x80ed99][s.n % 5], { roughness: 0.4 })); m.rotation.x = Math.PI / 2; g.add(m);
          s.fly = { m, A, B, d }; sound.pickup();
        }
      },
      tick(dt) {
        if (this.phase === 'fly') {
          this.timer += dt; const f = s.fly, k = clamp(this.timer / 0.9, 0, 1);
          const x = f.A.x + (f.B.x - f.A.x) * k, z = f.A.z + (f.B.z - f.A.z) * k;
          const y = gy(x, z) + 1.4 + (1 - k) * 0.2 + 4 * 1.6 * k * (1 - k) - k * 1.2;
          f.m.position.set(x, y, z); f.m.rotation.z += dt * 9;
          if (k >= 1) {
            f.m.position.y = gy(x, z) + 0.06; f.m.rotation.set(Math.PI / 2, 0, 0); rings.push(f);
            let hit = null, dm = 0.62;
            for (const p of PEGS) { const dd = Math.hypot(p[3].x - x, p[3].z - z); if (dd < dm) { dm = dd; hit = p; } }
            if (hit) { s.total += hit[2]; f.m.position.set(hit[3].x, gy(hit[3].x, hit[3].z) + 0.2 + Math.random() * 0.05, hit[3].z); fx.sparkle(f.m.position, col(0xffe066), 12); sound.ding(); toast(`쏙! +${hit[2]}`, 1200); } else { sound.land(true); toast('아쉬워요!', 900); }
            el.score.textContent = '점수 ' + s.total; s.fly = null; this.phase = 'react'; this.timer = 0;
          }
        } else if (this.phase === 'react') {
          this.timer += dt; if (this.timer > 1.0) nextThrow();
        }
      }
    };
    function nextThrow() {
      s.n++;
      if (s.n > 5) { finish('ring', s.total, `고리 5개로 ${s.total}점!`); return; }
      game.phase = 'meter'; s.stage = 'angle'; el.sub.textContent = `${s.n} / 5 · 먼저 방향!${bestText('ring', (v) => v + '점')}`;
      setMeter('던지는 방향', 0.85 + s.n * 0.08, null, PEGS.map((p) => (p[0] / 3.0) * 0.5 + 0.5));
    }
    return game;
  })();

  // ───────── 4) 깃발 달리기 ─────────
  const flag = (() => {
    const S = { x: -60, z: 36 };
    const st = { x: S.x, z: S.z, f: [0, -1] };
    station(st, '🏁 깃발 달리기', '깃발 5개를 찍어요', 0xffc21a);
    const FL = [[-50, 30], [-68, 25], [-50, 19], [-68, 13], [-58, 6]];
    const colors = [0xff4d6d, 0xffc21a, 0x4cc9f0, 0x80ed99, 0xc77dff];
    const flags = FL.map(([x, z], i) => {
      const g = new THREE.Group(); put(g, x, z);
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 6), std(0xf4f1ea)).translateY(1.3));
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), std(colors[i], { side: THREE.DoubleSide })); cl.position.set(0.45, 2.3, 0); g.add(cl);
      const rg = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 24), new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.06; g.add(rg);
      g.userData = { cl, rg }; root.add(g); return g;
    });
    const LIMIT = 60;   // 처음엔 1분 안에 다 찍어야 성공
    let s = null;
    function paint() { flags.forEach((g, i) => { const on = s && i === s.idx, done = s && i < s.idx; g.userData.rg.visible = on || (!s); g.userData.rg.material.opacity = on ? 0.9 : 0.35; g.visible = true; g.userData.cl.material.opacity = 1; g.scale.setScalar(done ? 0.7 : 1); g.children[0].material.color.set(done ? 0x888888 : 0xf4f1ea); }); }
    paint();
    const game = {
      id: 'flag', name: '🏁 깃발 달리기', st,
      start() { s = { idx: 0, t: 0 }; this.phase = 'count'; this.timer = 3.0; this.freeze = true; el.sub.textContent = '준비…'; el.score.textContent = ''; paint(); sound.ding(); },
      cleanup() { s = null; paint(); },
      tick(dt) {
        if (this.phase === 'count') {
          this.timer -= dt; el.score.textContent = Math.ceil(this.timer) + '';
          if (this.timer <= 0) { this.phase = 'run'; this.freeze = false; el.score.textContent = `⏱ 0.00 / ${LIMIT}초`; el.sub.textContent = `깃발 1 / 5 · ${LIMIT}초 안에 달려요! (Shift)`; startCue(sound); }
        } else if (this.phase === 'run') {
          s.t += dt; el.score.textContent = `⏱ ${s.t.toFixed(2)} / ${LIMIT}초`;
          if (s.t >= LIMIT) {   // 시간 초과: 실패 (기록은 저장하지 않아요)
            this.freeze = false; cur.phase = 'result'; cur.timer = 3.0; hideMeter();
            el.title.textContent = cur.name + ' 결과'; el.sub.textContent = `시간 초과! ${LIMIT}초 안에 깃발 ${s.idx} / 5개를 찍었어요`; el.hint.textContent = '';
            sound.fail?.(); return;
          }
          const [fx2, fz2] = FL[s.idx];
          if (Math.hypot(player.pos.x - fx2, player.pos.z - fz2) < 1.4) {
            sound.pickup(); fx.sparkle(new THREE.Vector3(fx2, gy(fx2, fz2) + 1.5, fz2), col(colors[s.idx]), 12); s.idx++; paint();
            if (s.idx >= FL.length) { this.freeze = false; finish('flag', +s.t.toFixed(2), `${s.t.toFixed(2)}초 만에 완주!`, false); } else el.sub.textContent = `깃발 ${s.idx + 1} / 5`;
          }
        }
      }
    };
    api.flagTarget = () => (cur && cur.id === 'flag' && cur.phase === 'run' && s ? FL[s.idx] : null);
    return game;
  })();

  // ───────── 4) 보물찾기: 네모난 모래밭에서 1분 안에 묻힌 보물 5개를 파내요 ─────────
  const treasure = (() => {
    const TEST_HINT = true;   // 테스트용 힌트(보라색 원). 필요 없어지면 false
    const FX = 65, FZ = 31, W = 18, D = 14, N = 5, LIMIT = 60, DIG_R = 1.1;
    const st = { x: FX, z: FZ - D / 2 - 1.6, f: [0, 1] };
    station(st, '🧭 보물찾기', '1분 안에 보물 5개!', 0xe0a526);
    const field = new THREE.Group(); root.add(field);
    // 모래밭 바닥 + 밧줄 울타리 (입구는 바다 쪽 가운데)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: 0xe9d3a0, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(FX, gy(FX, FZ) + 0.02, FZ); floor.visible = false;   // 바닥 색 없음 (울타리만)
    const post = std(0x6b4a2b), rope = new THREE.MeshStandardMaterial({ color: 0xe6d3a3, roughness: 1 });
    const corners = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
    const sides = [[[-W / 2, -D / 2], [-1.6, -D / 2]], [[1.6, -D / 2], [W / 2, -D / 2]], [[W / 2, -D / 2], [W / 2, D / 2]], [[W / 2, D / 2], [-W / 2, D / 2]], [[-W / 2, D / 2], [-W / 2, -D / 2]]];
    const poleAt = (x, z) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.0, 6), post); p.position.set(FX + x, gy(FX + x, FZ + z) + 0.5, FZ + z); field.add(p); };
    for (const [x, z] of corners) poleAt(x, z); poleAt(-1.6, -D / 2); poleAt(1.6, -D / 2);
    for (const [[x1, z1], [x2, z2]] of sides) {
      const len = Math.hypot(x2 - x1, z2 - z1), r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5), rope);
      const mx = FX + (x1 + x2) / 2, mz = FZ + (z1 + z2) / 2; r.position.set(mx, gy(mx, mz) + 0.8, mz);
      r.rotation.z = Math.PI / 2; r.rotation.y = -Math.atan2(z2 - z1, x2 - x1); field.add(r);
    }
    const inField = (x, z) => Math.abs(x - FX) < W / 2 && Math.abs(z - FZ) < D / 2;
    // 파진 모래: 링 대신, 가장자리가 부드럽게 번지는 어두운 구덩이 + 한쪽에 쌓인 모래 더미
    const pitTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(186,158,112,1)'); gr.addColorStop(0.55, 'rgba(205,181,137,0.95)'); gr.addColorStop(0.82, 'rgba(222,203,164,0.55)'); gr.addColorStop(1, 'rgba(232,215,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const pitGeo = new THREE.CircleGeometry(0.62, 20), pitMat = new THREE.MeshBasicMaterial({ map: pitTex, transparent: true, depthWrite: false });
    const lumpGeo = new THREE.SphereGeometry(0.16, 8, 6), lumpMat = new THREE.MeshStandardMaterial({ color: 0xe8d7ae, roughness: 1 });
    const bowlGeo = new THREE.SphereGeometry(0.4, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bowlMat = new THREE.MeshStandardMaterial({ color: 0x7a5a30, roughness: 1, side: THREE.BackSide });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc933, roughness: 0.3, metalness: 0.6, emissive: 0x6a4500, emissiveIntensity: 0.4 }), woodMat = std(0x8a5a2b);
    // 상자 속 물건 (랜덤): kind 'good' 좋아하는 것 · 'bad' 싫어하는 것 · 'gem' · 'paper' · 'key'
    const realWood = new THREE.MeshStandardMaterial({ color: 0x7a1fa2, roughness: 0.4, metalness: 0.2 }), realGold = new THREE.MeshStandardMaterial({ color: 0xfff08a, roughness: 0.2, metalness: 0.8, emissive: 0xffc933, emissiveIntensity: 0.9 });
    const LOOT = [
      { ico: '💎', name: '다이아 보석', kind: 'gem', w: 2, msg: '반짝반짝 다이아 보석이다!', say: '우와 반짝반짝!' },
      { ico: '📜', name: '꽝 쪽지', kind: 'paper', w: 3, msg: '쪽지에는 "꽝"이라고 쓰여 있어요', say: '꽝이래...' },
      { ico: '🗝️', name: '열쇠', kind: 'key', w: 2, msg: '낡은 열쇠를 찾았어요. 어디에 쓰는 걸까요?', say: '이 열쇠 뭐지?' },
      { ico: '📜', name: '메롱 쪽지', kind: 'paper', w: 3, msg: '쪽지에는 "메롱~ 😛"이라고 쓰여 있어요', say: '메롱이라니!' },
      { ico: '🐟', name: '싱싱한 물고기', kind: 'good', w: 3, msg: '수달이 제일 좋아하는 싱싱한 물고기!', say: '냠냠! 최고야!' },
      { ico: '🐚', name: '조개', kind: 'good', w: 2, msg: '맛있는 조개가 나왔어요', say: '조개다! 좋아!' },
      { ico: '🦐', name: '새우', kind: 'good', w: 2, msg: '통통한 새우가 나왔어요', say: '새우다! 맛있겠다' },
      { ico: '🪨', name: '반질반질한 돌', kind: 'good', w: 2, msg: '수달이 좋아하는 반질반질한 돌!', say: '내가 좋아하는 돌!' },
      { ico: '👢', name: '낡은 장화', kind: 'bad', w: 2, msg: '냄새나는 낡은 장화가 나왔어요', say: '으엑 냄새!' },
      { ico: '🛍️', name: '비닐 쓰레기', kind: 'bad', w: 2, msg: '바다를 더럽히는 비닐 쓰레기예요', say: '이건 싫어!' },
      { ico: '🧴', name: '샴푸 거품', kind: 'bad', w: 1, msg: '미끈미끈 샴푸 병이 나왔어요', say: '미끈미끈 싫어!' },
      { ico: '🕷️', name: '커다란 거미', kind: 'bad', w: 1, msg: '으악, 거미가 튀어나왔어요!', say: '으악 거미!' }
    ];
    const pickLoot = () => { let r = Math.random() * LOOT.reduce((a, b) => a + b.w, 0); for (const l of LOOT) { r -= l.w; if (r <= 0) return l; } return LOOT[1]; };
    const emojiSprite = (ico) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.font = '96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ico, 64, 70); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); sp.scale.setScalar(0.9); sp.renderOrder = 9; return sp; };
    const makeChest = (real = false) => { const c = new THREE.Group(); c.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.3), woodMat), { }), Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.32), goldMat), { })); c.children[0].position.y = 0.13; c.children[1].position.y = 0.29; const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.46, 10, 1, false, 0, Math.PI), woodMat); const hinge = new THREE.Group(); hinge.position.set(0, 0.26, -0.15); lid.position.set(0, 0.04, 0.15); lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2; hinge.add(lid); c.add(hinge); c.userData.hinge = hinge; if (real) { c.traverse((o) => { if (o.isMesh && o.material === woodMat) o.material = realWood; if (o.isMesh && o.material === goldMat) o.material = realGold; }); c.scale.setScalar(1); c.userData.big = 1.6; } return c; };
    let s = null; const marks = [];
    const digBtn = document.createElement('div'); digBtn.id = 'mg-dig'; digBtn.hidden = true; document.body.appendChild(digBtn);   // 위쪽에 시간만 (버튼 아님)
    const vib = (ms) => { try { if (matchMedia('(pointer: coarse)').matches && navigator.vibrate) navigator.vibrate(ms); } catch { /* 무시 */ } };
    // ── 진짜 보물상자: 보물찾기 구역이 아니라 맵 안 "맨 모래바닥"에 묻혀요. 게임이 끝나도 남아 있어요 ──
    const real = { on: false, x: 0, z: 0, found: false, opened: false, cool: 0, hint: null, chest: null, pits: [], t: 0, open: 0, spT: 0, sp: null };
    const bareSpot = (x, z) => {
      if (Math.abs(x - FX) < W / 2 + 4 && Math.abs(z - FZ) < D / 2 + 4) return false;
      if (Math.hypot(x - player.pos.x, z - player.pos.z) < 6) return false;
      if (inMiniZone(x, z)) return false;
      if (world.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 2)) return false;
      if ((world.boxes || []).some((b) => x > b.minx - 2 && x < b.maxx + 2 && z > b.minz - 2 && z < b.maxz + 2)) return false;
      for (const arr of [world.shells, world.sticks]) if (arr && arr.some((o) => !o.gone && !o.held && o.mesh && Math.hypot(o.mesh.position.x - x, o.mesh.position.z - z) < 2)) return false;
      return true;
    };
    function spawnReal() {
      if (real.on || real.done) return;
      let x = 0, z = 0, g = 0; do { x = (Math.random() - 0.5) * 130; z = 10 + Math.random() * 30; } while (g++ < 300 && !bareSpot(x, z));
      real.on = true; real.x = x; real.z = z; real.found = false; real.opened = false; real.cool = 0;
      if (TEST_HINT) {   // [테스트용] 묻힌 곳을 보라색 원으로 표시 (잘 되면 이 표시를 없앨 예정)
        real.hint = new THREE.Mesh(new THREE.CircleGeometry(DIG_R, 28), new THREE.MeshBasicMaterial({ color: 0xc43bff, transparent: true, opacity: 0.55, depthWrite: false }));
        real.hint.rotation.x = -Math.PI / 2; real.hint.position.set(x, gy(x, z) + 0.05, z); root.add(real.hint);
      }
    }
    const qSprite = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.font = '900 104px "Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.strokeStyle = '#3b2a12'; g.strokeText('?', 64, 70); g.fillStyle = '#ffd54a'; g.fillText('?', 64, 70);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); sp.scale.setScalar(0.42); sp.visible = false; sp.renderOrder = 10; root.add(sp); return sp;
    })();
    function digReal(px, pz) {   // 묻힌 곳 근처에서 점프해 착지할 때마다 땅이 패여요
      const g0 = gy(px, pz), ang = Math.random() * Math.PI * 2;
      const pit = new THREE.Mesh(pitGeo, pitMat); pit.rotation.x = -Math.PI / 2; pit.rotation.z = ang; pit.position.set(px, g0 + 0.03, pz); pit.scale.setScalar(0.8); root.add(pit); real.pits.push(pit);
      for (let k = 0; k < 5; k++) { const a2 = ang + (k - 2) * 0.5, rr = 0.5 + Math.random() * 0.2, lump = new THREE.Mesh(lumpGeo, lumpMat); lump.position.set(px + Math.cos(a2) * rr, g0 + 0.04, pz + Math.sin(a2) * rr); lump.scale.set(0.7 + Math.random() * 0.6, 0.4 + Math.random() * 0.3, 0.7 + Math.random() * 0.5); root.add(lump); real.pits.push(lump); }
      sound.hit?.(0.4); fx.sparkle(new THREE.Vector3(px, g0 + 0.2, pz), col(0xe9d3a0), 8); vib(50);
      real.hits = (real.hits || 0) + 1;
      if (real.hits >= 3) {
        real.found = true; real.t = 0; real.chest = makeChest(true); real.chest.position.set(real.x, gy(real.x, real.z) + 0.03, real.z); real.chest.scale.setScalar(0.01); root.add(real.chest);
        sound.ding(); fx.sparkle(new THREE.Vector3(real.x, gy(real.x, real.z) + 0.6, real.z), col(0xfff08a), 26); vib([80, 40, 80, 40, 240]);
        toast('진짜 보물상자를 찾았어요! 가까이서 열어 보세요', 2800);
      }
    }
    function openReal() {
      real.opened = true; real.done = true; real.open = 0; real.spT = 0;
      const p = new THREE.Vector3(real.x, gy(real.x, real.z) + 0.6, real.z);
      sound.shell?.(); fx.sparkle(p, col(0xffe08a), 30); fx.confetti(p, 60); sound.cheer(0.8); vib([100, 50, 100, 50, 100, 50, 300]);
      real.sp = emojiSprite('🌈'); real.sp.scale.setScalar(1.3); real.sp.position.copy(p); root.add(real.sp);
      if (onCape) onCape(); toast('🌈 무지개 망토를 얻었어요! 24시간 동안 입을 수 있어요', 4200); if (onSay) onSay('우와! 무지개 망토다!');
    }
    api.realCands = (px, pz) => {
      if (!real.on || real.opened) return null;
      const d = Math.hypot(real.x - px, real.z - pz);
      if (real.found) return d < 2.0 ? { score: -4, label: '보물상자 열기', enabled: true, always: true, run: openReal } : null;
      return null;   // 파기 버튼은 없고, 가까이 가면 머리 위에 ? 가 떠요 → 점프하면 땅이 패여요
    };
    api.realTick = (dt) => {
      if (!real.on) return;
      // 묻힌 곳 근처: 머리 위에 ? 가 떠요
      { const d = Math.hypot(real.x - player.pos.x, real.z - player.pos.z), show = !real.found && d < 2.6;
        qSprite.visible = show; if (show) qSprite.position.set(player.pos.x, gy(player.pos.x, player.pos.z) + 1.6 + player.jumpY + Math.sin(performance.now() / 260) * 0.06, player.pos.z);
        // 점프 착지 감지
        if (real.wasAir && player.onGround && !real.found && d < DIG_R + 0.3) digReal(player.pos.x, player.pos.z);
        real.wasAir = !player.onGround; }
      if (real.hint) { real.hint.visible = !real.found; real.hint.material.opacity = 0.4 + 0.25 * Math.sin(performance.now() / 250); }
      if (!real.found) { real.cool -= dt; if (real.cool <= 0 && Math.hypot(real.x - player.pos.x, real.z - player.pos.z) < 0.85) { real.cool = 2.5; if (onTrip) onTrip(); } }
      if (real.chest) {
        real.t += dt; real.chest.scale.setScalar(Math.min(1, real.t * 3) * (real.chest.userData.big || 1));
        if (real.opened) { real.open = Math.min(1, real.open + dt * 3); real.chest.userData.hinge.rotation.x = -real.open * 1.9; if (real.sp) { real.spT += dt; real.sp.position.y = gy(real.x, real.z) + 0.5 + Math.min(1, real.spT * 1.6) * 0.9; real.sp.material.opacity = real.spT > 2.2 ? Math.max(0, 1 - (real.spT - 2.2) * 2) : 1; if (real.spT > 3.2) { real.sp.removeFromParent(); real.sp = null; } } }
      }
    };
    const game = {
      id: 'treasure', name: '🧭 보물찾기', st,
      start() {
        const list = []; let guard = 0;
        while (list.length < N && guard++ < 200) {
          const x = FX + (Math.random() - 0.5) * (W - 2.4), z = FZ + (Math.random() - 0.5) * (D - 2.4);
          if (list.every((q) => Math.hypot(q.x - x, q.z - z) > 2.6)) list.push({ x, z, found: false });
        }
        s = { t: LIMIT, list, fat: 0, pant: 0, found: 0, opened: 0, gems: 0, loot: [], beep: 0, vibT: 0 };
        this.phase = 'play'; startCue(sound);
        el.box.hidden = true; digBtn.hidden = false;   // 안내 칸 없이 파기 버튼만
        this.paintScore();
      },
      paintScore() { const t = Math.max(0, Math.ceil(s.t)); const near = marks.some((m) => m.chest && !m.opened && Math.hypot(m.cx - player.pos.x, m.cz - player.pos.z) < 2.0); digBtn.textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}  ·  💎 ${s.opened} / ${N}`; },
      onDig() {
        if (this.phase !== 'play') return;
        const px = player.pos.x, pz = player.pos.z;
        // 가까이 있는 닫힌 상자가 있으면 먼저 열어요
        const box = marks.find((m) => m.chest && !m.opened && Math.hypot(m.cx - px, m.cz - pz) < 2.0);
        if (box) { this.openChest(box); return; }
        if (s.pant > 0) { if (onSay && s.pantSay <= 0) { onSay('헉헉... 잠깐 쉴게'); s.pantSay = 1.4; } return; }   // 숨이 차서 못 파요
        if (!inField(px, pz)) { toast('울타리 안쪽 모래밭에서 파 주세요', 1600); return; }
        if (marks.some((m) => !m.chest && Math.hypot(m.x - px, m.z - pz) < 0.5)) { toast('이미 판 자리예요', 1200); return; }
        const g0 = gy(px, pz), ang = Math.random() * Math.PI * 2;
        const pit = new THREE.Mesh(pitGeo, pitMat); pit.rotation.x = -Math.PI / 2; pit.rotation.z = ang; pit.position.set(px, g0 + 0.03, pz); root.add(pit);
        const objs = [pit];
        for (let k = 0; k < 7; k++) {   // 퍼낸 모래가 한쪽에 소복이
          const a2 = ang + (k - 3) * 0.38, rr = 0.55 + Math.random() * 0.22, lump = new THREE.Mesh(lumpGeo, lumpMat);
          lump.position.set(px + Math.cos(a2) * rr, g0 + 0.04, pz + Math.sin(a2) * rr); lump.scale.set(0.8 + Math.random() * 0.7, 0.45 + Math.random() * 0.3, 0.8 + Math.random() * 0.6); root.add(lump); objs.push(lump);
        }
        marks.push({ x: px, z: pz, objs });
        s.fat += 1; if (s.fat >= 4) { s.pant = 3.2; s.fat = 0; s.pantSay = 0; vib([120, 60, 120]); if (onSay) onSay('헉헉... 힘들어!'); }   // 너무 연속으로 파면 헉헉
        sound.hit?.(0.35); fx.sparkle(new THREE.Vector3(px, g0 + 0.25, pz), col(0xe9d3a0), 10); vib(40);
        const tr = s.list.find((q) => !q.found && Math.hypot(q.x - px, q.z - pz) < DIG_R);
        if (tr) {
          tr.found = true; s.found++;
          const ch = makeChest(); ch.position.set(tr.x, g0 + 0.03, tr.z); ch.scale.setScalar(0.01); root.add(ch);
          marks.push({ x: 1e9, z: 1e9, cx: tr.x, cz: tr.z, objs: [ch], chest: ch, t: 0, opened: false });
          sound.ding(); fx.sparkle(new THREE.Vector3(tr.x, g0 + 0.5, tr.z), col(0xffd54a), 18);
          vib([60, 40, 60, 40, 200]); toast('보물상자를 찾았어요! 가까이서 열어 보세요', 2200);
        }
        this.paintScore();
      },
      openChest(m) {
        m.opened = true; s.opened++;
        const loot = api.forceKey ? LOOT.find((q) => q.kind === 'key') : pickLoot(); s.loot.push(loot);
        const p = new THREE.Vector3(m.cx, gy(m.cx, m.cz) + 0.5, m.cz);
        m.open = 0; sound.shell?.(); fx.sparkle(p, col(0xfff2b0), 14);
        const sp = emojiSprite(loot.ico); sp.position.copy(p); root.add(sp); m.objs.push(sp); m.sp = sp; m.spT = 0;
        if (loot.kind === 'gem') { s.gems++; fx.confetti(p, 30); sound.cheer(0.5); vib([80, 40, 80, 40, 240]); }
        else if (loot.kind === 'good') { fx.sparkle(p, col(0xff9ecb), 14); sound.cheer(0.35); vib(80); }
        else if (loot.kind === 'bad') { sound.fail?.(); vib([200, 60, 200]); }
        else { sound.ding?.(); }
        if (loot.kind === 'key') spawnReal();   // 열쇠: 맵 어딘가 맨 모래바닥에 진짜 상자가 묻혀요 (안내 글 없음)
        else toast(`${loot.ico} ${loot.msg}`, 2800);
        if (onSay) onSay(loot.say);
        this.paintScore();
        this.checkEnd();
      },
      checkEnd() { if (s.opened >= N) setTimeout(() => { if (cur === this && this.phase === 'play') this.done(); }, 2200); },
      done() { this.phase = 'result'; const left = Math.max(0, Math.ceil(s.t)); const val = s.opened * 1000 + s.gems * 100 + left; digBtn.hidden = true; el.box.hidden = false; el.box.classList.add('top'); el.hpbar.hidden = true; hideMeter(); finish('treasure', val, s.opened >= N ? `보물상자 ${N}개를 모두 열었어요! 다이아 ${s.gems}개 💎` : `보물상자 ${s.opened}개를 열었어요 (다이아 ${s.gems}개)`); },
      cleanup() { for (const m of marks) for (const o of m.objs) o.removeFromParent(); marks.length = 0; digBtn.hidden = true; s = null; },
      tick(dt) {
        if (this.phase !== 'play' || !s) return;
        s.t -= dt; s.fat = Math.max(0, s.fat - dt * 0.5); s.pantSay = Math.max(0, (s.pantSay || 0) - dt);
        if (s.pant > 0) { s.pant -= dt; player.vel.multiplyScalar(0.85); if (s.pant <= 0 && onSay) onSay('휴, 다시 파자!'); }
        this.paintScore();
        if (s.t <= 0) { this.done(); return; }
        // 가장 가까운 보물까지의 거리로 열기(0~1)를 계산 → 막대 · 소리 · 진동
        let d = 1e9; for (const q of s.list) if (!q.found) d = Math.min(d, Math.hypot(q.x - player.pos.x, q.z - player.pos.z));
        const c = inField(player.pos.x, player.pos.z) ? clamp(1 - d / 7, 0, 1) : 0;   // (화면 표시 없이 소리·진동으로만 알려줘요)
        if (c > 0.1) {
          s.beep -= dt; if (s.beep <= 0) { s.beep = 1.1 - c * 0.95; sound.detect?.(c); }
          s.vibT -= dt; if (s.vibT <= 0) { s.vibT = 0.9 - c * 0.65; vib(Math.round(20 + c * 160)); }   // 가까울수록 길고 잦게 진동
        }
      }
    };
    api.debugTreasure = () => s; api.debugReal = () => real;
    marks_near = () => marks.some((m) => m.chest && !m.opened && Math.hypot(m.cx - player.pos.x, m.cz - player.pos.z) < 2.0);
    api.treasureTick = (dt) => { api.realTick?.(dt); for (const m of marks) if (m.chest) { m.t += dt; m.chest.scale.setScalar(Math.min(1, m.t * 3) * (m.chest.userData.big || 1)); if (m.opened) { m.open = Math.min(1, (m.open || 0) + dt * 3); m.chest.userData.hinge.rotation.x = -m.open * 1.9; if (m.sp) { m.spT += dt; m.sp.position.y = gy(m.cx, m.cz) + 0.5 + Math.min(1, m.spT * 1.6) * 0.9; m.sp.material.opacity = m.spT > 2.2 ? Math.max(0, 1 - (m.spT - 2.2) * 2) : 1; } } } };
    return game;
  })();

  const games = [melon, ring, flag, treasure];
  for (const g of games) { g.phase = 'idle'; }

  // ── 상호작용 후보 ──
  api.cands = (px, pz) => {
    const out = [];
    if (!cur || cur.phase !== 'play') { const rc = api.realCands?.(px, pz); if (rc) out.push(rc); }
    const night = isNight();
    if (cur) {
      if (cur.id === 'treasure' && cur.phase === 'play') { out.push({ score: -5, label: marks_near() ? '상자 열기' : '모래 파기', enabled: true, always: true, run: () => cur.onDig() }); out.push({ score: 5, label: '그만두기', enabled: true, always: true, run: () => end() }); }
      if (cur.id === 'flag' && cur.phase !== 'result') out.push({ score: 5, label: '🏁 달리기 그만두기', enabled: true, run: () => end() });
      return out;
    }
    for (const g of games) {
      const d = Math.hypot(px - g.st.x, pz - g.st.z);
      if (d > 2.4) continue;
      const bv = best[g.id === 'melon' ? 'melon' : g.id];
      const tail = bv === undefined ? '' : g.id === 'treasure' ? '' : g.id === 'flag' || g.id === 'melon' ? ` (최고 ${bv}초)` : ` (최고 ${bv}점)`;
      out.push({ score: d / 2.4 * 0.4, label: g.name + ' 시작' + tail, enabled: true, run: () => begin(g) });
    }
    return out;
  };

  api.update = (dt, time) => {
    if (meter.on) {
      meter.t += dt * meter.speed; meter.v = tri(meter.t);
      el.needle.style.left = meter.v * 100 + '%';
    }
    // 서는 자리 링: 살짝 숨쉬기
    api.treasureTick?.(dt);
    for (const g of games) if (g.st.ring) g.st.ring.material.opacity = 0.55 + Math.sin(time * 2.4) * 0.25;
    if (!cur) return;
    // 시간·점수는 화면 위쪽 알약으로 (보물찾기는 자체 알약 사용)
    const pill = document.getElementById('mg-dig');
    if (cur.id !== 'treasure' && pill) {
      const t = el.score.textContent;
      if (cur.phase !== 'result' && t) { pill.textContent = t; pill.hidden = false; el.score.style.visibility = 'hidden'; el.score.style.height = '0'; }
      else { pill.hidden = true; el.score.style.visibility = ''; el.score.style.height = ''; }
    }
    if (cur.phase === 'result') { cur.timer -= dt; if (cur.timer <= 0) end(); return; }
    if (cur.tick) cur.tick(dt);
    // 서 있는 게임에서는 자리 이탈 방지
    if (cur && cur.freeze) { player.vel.set(0, 0, 0); }
  };
  api.press0 = api.press;
  return api;
}
