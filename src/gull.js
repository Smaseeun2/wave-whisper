// 갈매기 3D 모델 + 새우과자 스틱. 앞쪽(부리)이 +z 방향.
import * as THREE from 'three';

const M = (c, r = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
let mats = null;
function getMats() {
  return mats || (mats = {
    white: M(0xf7f8fa, 0.85), grey: M(0x9aa6b4, 0.8), dark: M(0x20242b, 0.8), beak: M(0xf2b51d, 0.5), red: M(0xe0382f, 0.5), leg: M(0xe8873c, 0.7), eye: new THREE.MeshBasicMaterial({ color: 0x111111 }), ring: M(0xffd23a, 0.5),
    wing: M(0x9aa6b4, 0.85, { side: THREE.DoubleSide }), wingW: M(0xf7f8fa, 0.85, { side: THREE.DoubleSide }), tip: M(0x20242b, 0.85, { side: THREE.DoubleSide })
  });
}
// 날개 한 장: 안쪽(회색) + 바깥쪽(끝이 검은색) 두 마디
function wingSeg(len, w0, w1, sweep, mat) {
  const sh = new THREE.Shape();
  sh.moveTo(0, -w0 * 0.4); sh.lineTo(len, -w1 * 0.4 + sweep); sh.lineTo(len * 1.02, -w1 * 0.4 + sweep + w1 * 0.2); sh.lineTo(len * 0.7, w1 * 0.6 + sweep * 0.4); sh.lineTo(0, w0 * 0.6); sh.closePath();
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);   // 수평(XZ), 앞이 +z
  return new THREE.Mesh(g, mat);
}

export function makeGull() {
  const m = getMats(), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), m.white); torso.scale.set(0.95, 0.85, 2.0); body.add(torso);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.grey); back.scale.set(1.0, 0.9, 1.9); back.position.y = 0.015; body.add(back);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 8), m.white); tail.rotation.x = -Math.PI / 2 - 0.1; tail.scale.set(1, 1, 0.35); tail.position.set(0, 0.0, -0.4); body.add(tail);
  const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.012, 0.05), m.dark); tailTip.position.set(0, 0, -0.5); body.add(tailTip);
  // 머리·목·부리
  const neck = new THREE.Group(); neck.position.set(0, 0.09, 0.27); body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), m.white); head.position.set(0, 0.05, 0.05); neck.add(head);
  const beakUp = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.17, 8), m.beak); beakUp.rotation.x = Math.PI / 2; beakUp.position.set(0, 0.04, 0.19); beakUp.scale.set(1, 1, 0.8); neck.add(beakUp);
  const hook = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), m.beak); hook.position.set(0, 0.025, 0.265); neck.add(hook);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 4), m.red); dot.position.set(0, 0.018, 0.2); neck.add(dot);
  for (const s of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.005, 6, 12), m.ring); ring.position.set(s * 0.062, 0.075, 0.095); ring.rotation.y = s * 1.2; neck.add(ring);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), m.eye); eye.position.set(s * 0.066, 0.075, 0.095); neck.add(eye);
  }
  // 날개 (어깨 피벗) : 안쪽 → 바깥쪽
  const mkWing = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.1, 0.05, 0.06); body.add(sh);
    const inner = wingSeg(0.34, 0.36, 0.28, 0.05, m.wingW); inner.rotation.y = 0; const iw = new THREE.Group(); iw.add(inner);
    const outer = new THREE.Group(); outer.position.x = 0.34; const op = wingSeg(0.3, 0.26, 0.1, 0.1, m.wing); outer.add(op);
    const tip = wingSeg(0.12, 0.1, 0.03, 0.04, m.tip); tip.position.x = 0.28; outer.add(tip);
    iw.add(outer); iw.scale.x = s; sh.add(iw);
    return { sh, outer };
  };
  const L = mkWing(-1), R = mkWing(1);
  // 다리 (접어서 몸 아래로)
  const legs = new THREE.Group(); body.add(legs);
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 5), m.leg); l.position.set(s * 0.05, -0.16, 0.02); legs.add(l);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.008, 0.08), m.leg); f.position.set(s * 0.05, -0.245, 0.05); legs.add(f);
  }
  g.userData = { body, neck, head, wl: L.sh, wr: R.sh, wlo: L.outer, wro: R.outer, legs, beakPos: new THREE.Vector3(0, 0.1, 0.28 + 0.26) };
  return g;
}
// 날갯짓: k = 날개 위치(라디안), 바깥마디는 조금 늦게 따라 움직여요
export function flapGull(g, ph, amp = 0.6, tuck = false) {
  const u = g.userData, f = Math.sin(ph) * amp;
  u.wl.rotation.y = 0; u.wr.rotation.y = 0; u.wl.scale.setScalar(1); u.wr.scale.setScalar(1); u.wlo.rotation.y = 0; u.wro.rotation.y = 0;   // 접었던 날개 펴기
  u.wl.rotation.z = f; u.wr.rotation.z = -f;
  u.wlo.rotation.z = f * 0.7 + Math.sin(ph - 0.8) * 0.25; u.wro.rotation.z = -(f * 0.7 + Math.sin(ph - 0.8) * 0.25);
  u.legs.visible = !tuck; u.legs.position.set(0, tuck ? 0.1 : 0, 0);
}

// 새우과자: 짧은 주황색 스틱 (돌돌 말린 줄무늬)
export function makeShrimpStick() {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.2, 10), M(0xf08a2c, 0.8));
  stick.rotation.z = Math.PI / 2; g.add(stick);
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0175, 0.0035, 5, 10), M(0xffb04d, 0.8)); r.rotation.y = Math.PI / 2; r.position.x = -0.07 + i * 0.047; g.add(r); }
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0172, 8, 6), M(0xe27a1f, 0.8)); e.position.x = s * 0.1; e.scale.set(0.6, 1, 1); g.add(e); }
  return g;
}

// 새우과자 봉지: 빨간 과자 봉지 (윗부분 주름 + 흰 라벨)
export function makeSnackBag() {
  const g = new THREE.Group(), red = M(0xd9262c, 0.45), white = M(0xfff4e0, 0.6);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.06), red); g.add(body);
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), red); puff.scale.set(1, 0.5, 0.35); puff.position.y = 0.0; body.add(puff); puff.position.y = 0.0;
  for (const y of [0.15, -0.15]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.075), M(0xa81a20, 0.5)); c.position.y = y; g.add(c); }   // 위·아래 접힌 주름
  const label = new THREE.Mesh(new THREE.CircleGeometry(0.06, 14), white); label.position.set(0, 0, 0.031); g.add(label);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), M(0xf08a2c, 0.6)); dot.position.set(0, 0, 0.033); g.add(dot);
  const label2 = label.clone(); label2.rotation.y = Math.PI; label2.position.z = -0.031; g.add(label2);
  return g;
}

// 땅에 앉아 있을 때: 날개를 몸 옆에 뒤쪽으로 접어요 (바깥 마디는 안쪽으로 한 번 더 꺾어요)
export function foldGull(g) {
  const u = g.userData;
  u.wl.rotation.set(0.0, -Math.PI / 2, 0.55); u.wr.rotation.set(0.0, Math.PI / 2, -0.55);   // 날개 끝이 꼬리 쪽으로, 몸 옆면을 따라 살짝 아래로
  u.wl.scale.setScalar(0.72); u.wr.scale.setScalar(0.72);
  u.wlo.rotation.set(0, 0.5, 0); u.wro.rotation.set(0, -0.5, 0);
  u.legs.visible = true; u.legs.position.set(0, 0, 0);
}
