// 육지와 바다를 모두 즐기는 귀여운 수달 — 기본 도형으로 만든 캐릭터와 포즈 애니메이션
import * as THREE from 'three';

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.5)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const SHADOW_TEX = blobTexture();

export const FUR_PALETTE = [0x8a6a4a, 0x6f5a48, 0xb08a5a, 0x9a9a9a, 0xc9a77a, 0x4a3b32, 0xd9a066, 0x7d8a96];

const POM_COLORS = [[0xff4d6d, 0xffffff], [0xffd166, 0xff7a00], [0x4cc9f0, 0xffffff], [0xc77dff, 0xffd1ff], [0x06d6a0, 0xffffff], [0xff5d9e, 0xffe066]];
let POM_MATS = null;
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));

// 화면 설정(닉네임 표시 등) — 모든 수달이 공유
export const view = { names: true };

export function createAnimal({ fur = 0x8a6a4a, belly = 0xf2e2c6, shadow = true, guitar = false } = {}) {
  const root = new THREE.Group();     // 위치/방향
  const rig = new THREE.Group();      // 포즈 회전(넘어짐, 눕기, 수영)
  root.add(rig);

  const mFur = new THREE.MeshStandardMaterial({ color: fur, roughness: 0.95 });
  const mDark = new THREE.MeshStandardMaterial({ color: new THREE.Color(fur).multiplyScalar(0.62), roughness: 0.95 });
  const mBelly = new THREE.MeshStandardMaterial({ color: belly, roughness: 0.95 });
  const mBlack = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.35 });
  const mWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mPink = new THREE.MeshBasicMaterial({ color: 0xf0907c, transparent: true, opacity: 0.55 });
  const mWhisk = new THREE.MeshBasicMaterial({ color: 0xf6efe0 });
  { const [c1, c2] = POM_COLORS[Math.floor(Math.random() * POM_COLORS.length)]; POM_MATS = [new THREE.MeshStandardMaterial({ color: c1, roughness: 0.6, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: c2, roughness: 0.6, side: THREE.DoubleSide })]; }

  const body = new THREE.Group();
  rig.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 18), mFur);
  torso.scale.set(1, 1.12, 0.92);
  torso.position.y = 0.5;
  const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), mBelly);
  tummy.scale.set(0.78, 0.95, 0.5);
  tummy.position.set(0, 0.5, 0.2);
  body.add(torso, tummy);

  // 머리
  const head = new THREE.Group();
  head.position.set(0, 0.98, 0.02);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 20), mFur);
  skull.scale.set(1.05, 0.95, 1);
  head.add(skull);
  const mMuz = mBelly.clone();
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), mMuz);
  muzzle.scale.set(1.3, 0.85, 1);
  muzzle.position.set(0, -0.08, 0.24);
  head.add(muzzle);
  // 얼굴이 빨개지는 효과(놀랐을 때): 머리 위에 붉은 막 + 주둥이 색
  const mBlush = new THREE.MeshBasicMaterial({ color: 0xff2b2b, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const blushMesh = new THREE.Mesh(new THREE.SphereGeometry(0.306, 24, 16), mBlush);
  blushMesh.scale.set(1.05, 0.95, 1); blushMesh.visible = false;
  head.add(blushMesh);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mBlack);
  nose.scale.set(1.3, 0.9, 1);
  nose.position.set(0, -0.015, 0.385);
  head.add(nose);
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.115, 0.07, 0.27);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), mBlack);
    ball.scale.set(1, 1.2, 0.7);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), mWhite);
    shine.position.set(0.012, 0.02, 0.03);
    // '>' '<' 표정(눈 질끈): 평소엔 숨김
    const chev = new THREE.Group();
    for (const sg of [1, -1]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.02, 0.02), mBlack); arm.position.set(0.02 * s, sg * 0.024, 0.045); arm.rotation.z = -sg * 0.62 * -s; chev.add(arm); }
    chev.visible = false; eye.add(chev);
    eye.userData = { ball, shine, chev };
    eye.add(ball, shine);
    head.add(eye);
    eyes.push(eye);
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.045, 14), mPink);
    cheek.position.set(s * 0.2, -0.04, 0.235);
    cheek.rotation.y = s * 0.7;
    head.add(cheek);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), mDark);
    ear.scale.set(1, 1, 0.6);
    ear.position.set(s * 0.22, 0.24, -0.02);
    head.add(ear);
    for (let k = 0; k < 3; k++) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 4), mWhisk);
      w.rotation.z = Math.PI / 2 - s * (k - 1) * 0.22;
      w.rotation.y = s * 0.25;
      w.position.set(s * 0.2, -0.07 + (k - 1) * -0.02, 0.33);
      head.add(w);
    }
  }

  // 팔 / 다리
  const arms = [], legs = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 0.3, 0.7, 0.02);
    p.rotation.order = 'YXZ';
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.14, 4, 10), mFur);
    upper.position.y = -0.11;
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), mDark);
    paw.position.y = -0.24;
    p.add(upper, paw);
    // 응원 술(치어리딩 폼폼): 응원 포즈에서만 보임
    const pom = new THREE.Group();
    pom.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.13, 8), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 })));
    pom.children[0].position.y = -0.04;
    const sgeo = new THREE.BoxGeometry(0.02, 0.3, 0.005); sgeo.translate(0, 0.15, 0);
    for (let k = 0; k < 30; k++) {
      const st = new THREE.Mesh(sgeo, POM_MATS[k % 2]);
      const d = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      st.scale.y = 0.75 + Math.random() * 0.4;
      st.position.y = -0.1;
      pom.add(st);
    }
    pom.position.y = -0.3; pom.visible = false;
    p.add(pom);
    body.add(p);
    arms.push({ p, s, paw, pom });

    const lp = new THREE.Group();
    lp.position.set(s * 0.15, 0.3, 0);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.08, 4, 10), mFur);
    lower.position.y = -0.1;
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), mDark);
    foot.scale.set(1, 0.5, 1.6);
    foot.position.set(0, -0.23, 0.06);
    lp.add(lower, foot);
    body.add(lp);
    legs.push({ p: lp, s });
  }

  // 꼬리
  const tail = new THREE.Group();
  tail.position.set(0, 0.2, -0.28);
  const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.1, 0.5, 12), mFur);
  tailMesh.rotation.x = -Math.PI / 2 - 0.5;
  tailMesh.position.set(0, 0.05, -0.2);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.037, 10, 8), mDark);
  tailTip.position.set(0, -0.07, -0.42);
  tail.add(tailMesh, tailTip);
  body.add(tail);

  // 튜브 (허리) — 노란색 + 흰 줄
  const tube = new THREE.Group();
  const tubeBody = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.11, 14, 32), new THREE.MeshStandardMaterial({ color: 0xffd21f, roughness: 0.4 }));
  tubeBody.rotation.x = Math.PI / 2;
  tube.add(tubeBody);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.113, 10, 8, 0, Math.PI * 2, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    stripe.scale.set(1, 1, 0.35);
    stripe.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
    stripe.rotation.y = -a;
    tube.add(stripe);
  }
  tube.position.y = 0.42;
  tube.visible = false;
  body.add(tube);

  // 어쿠스틱 기타 (guitar 옵션일 때만 — 'guitar' 포즈에서 보임)
  let guitarObj = null;
  if (guitar) {
    guitarObj = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xd49a52, roughness: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.6 });
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 20), wood); lower.rotation.x = Math.PI / 2; lower.position.x = -0.08;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.1, 20), wood); upper.rotation.x = Math.PI / 2; upper.position.x = 0.13;
    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.1), wood); waist.position.x = 0.03;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.045, 0.04), dark); neck.position.set(0.5, 0, 0.0);
    const head2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.035), dark); head2.position.set(0.78, 0, 0);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.052, 16), new THREE.MeshBasicMaterial({ color: 0x1a0d05 })); hole.position.set(0.0, 0, 0.052);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.012), dark); bridge.position.set(-0.13, 0, 0.056);
    const strings = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.014, 0.004), new THREE.MeshBasicMaterial({ color: 0xf0ead6 })); strings.position.set(0.32, 0, 0.058);
    guitarObj.add(lower, upper, waist, neck, head2, hole, bridge, strings);
    guitarObj.position.set(-0.03, 0.46, 0.36);
    guitarObj.rotation.z = 0.32;      // 넥을 살짝 위로
    guitarObj.rotation.y = -0.15;
    guitarObj.visible = false;
    body.add(guitarObj);
  }

  // 공 들기 슬롯
  const holdSlot = new THREE.Group();
  holdSlot.position.set(0, 0.78, 0.42);
  body.add(holdSlot);
  // 음식 소품(컵라면·젓가락·콜라)을 끼우는 자리: 위치/자세는 update 의 st.eat 가 움직임
  const eatSlot = new THREE.Group(); eatSlot.userData = {}; body.add(eatSlot);

  // 그림자
  let shadowMesh = null;
  if (shadow) {
    shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, depthWrite: false }));
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.03;
    shadowMesh.renderOrder = 1;
    root.add(shadowMesh);
  }

  // 현재 관절 값(부드럽게 보간)
  const J = {
    rigX: 0, rigY: 0, rigZ: 0, bodyY: 0, bodyZ: 0, bodyX: 0, headX: 0, headY: 0, bodyYaw: 0,
    aL: [0, 0, 0], aR: [0, 0, 0], lL: 0, lR: 0, tailY: 0, squash: 1
  };
  let walkPhase = 0, swimPhase = 0, blinkT = 2 + Math.random() * 3, blink = 0;
  const seed = Math.random() * 10;

  // st: { mode, speed(0~1.5), t, carry, hit(0~1), air(bool) }
  function update(dt, st) {
    if (acc.cape && acc.cape.visible) { const sp = Math.min(1, (st.speed || 0)); acc.cape.userData.cloth.rest(st.t || 0, sp); }
    if (sayT > 0) { sayT -= dt; if (sayT <= 0 && bubble) bubble.visible = false; }
    if (nameSprite) nameSprite.visible = view.names;
    const t = st.t;
    const speed = st.speed || 0;
    const side = [-1, 1];
    let tg = {
      rigX: 0, rigY: 0, rigZ: 0, bodyY: 0, bodyZ: 0, bodyX: 0, headX: 0, headY: 0, bodyYaw: 0,
      aL: [0, 0, 0], aR: [0, 0, 0], lL: 0, lR: 0, tailY: Math.sin(t * 2 + seed) * 0.12, squash: 1
    };
    let lam = 14;
    const moving = speed > 0.06;
    let mode = st.mode || 'idle';

    if (mode === 'walk' || mode === 'run' || mode === 'idle') {
      if (moving) walkPhase += dt * (6 + speed * 5.5);
      const sw = moving ? Math.sin(walkPhase) * (mode === 'run' ? 1.0 : 0.65) * Math.min(speed, 1.2) : 0;
      tg.lL = sw; tg.lR = -sw;
      // 팔: 다리와 반대로 흔들되 살짝 늦게, 옆으로 약간 벌어지고 안쪽으로 모이며, 달릴 땐 앞으로 굽힘
      const sw2 = moving ? Math.sin(walkPhase - 0.45) * Math.min(speed, 1.2) : 0;
      const amp = mode === 'run' ? 1.15 : 0.75, bias = mode === 'run' ? 0.55 : 0.1;
      const breathe = moving ? 0 : Math.sin(t * 1.6 + seed) * 0.03;
      tg.aL = [-sw2 * amp - bias + breathe, sw2 * 0.22, -0.13 - Math.abs(sw2) * 0.07];
      tg.aR = [sw2 * amp - bias + breathe, sw2 * 0.22, 0.13 + Math.abs(sw2) * 0.07];
      tg.bodyYaw = moving ? Math.sin(walkPhase) * 0.13 : 0;
      tg.bodyY = moving ? Math.abs(Math.sin(walkPhase)) * 0.06 * Math.min(speed, 1.2) : Math.sin(t * 2) * 0.01;
      tg.bodyZ = moving ? Math.sin(walkPhase) * 0.09 : 0;           // 뒤뚱뒤뚱
      tg.bodyX = mode === 'run' ? 0.22 : 0;
      tg.headX = mode === 'run' ? -0.15 : 0;
      tg.tailY = Math.sin(t * (moving ? 7 : 2) + seed) * (moving ? 0.25 : 0.12);
    } else if (mode === 'jump') {
      tg.lL = -0.55; tg.lR = -0.55;
      tg.aL = [-2.5, 0, 0.5]; tg.aR = [-2.5, 0, -0.5];
      tg.squash = st.vy > 0 ? 1.1 : 0.96;
      tg.headX = -0.2;
    } else if (mode === 'swim') {
      lam = 8;
      const prone = speed > 0.12;
      if (prone) {
        swimPhase += dt * (3 + speed * 3);
        tg.rigX = 1.32; tg.rigY = -0.08; tg.rigZ = -0.55;
        tg.aL = [swimPhase, 0, 0.1]; tg.aR = [swimPhase + Math.PI, 0, -0.1];
        tg.lL = Math.sin(swimPhase * 2.6) * 0.5; tg.lR = -Math.sin(swimPhase * 2.6) * 0.5;
        tg.headX = -1.05 + Math.sin(swimPhase) * 0.05;
        tg.bodyZ = Math.sin(swimPhase) * 0.08;
        tg.tailY = Math.sin(swimPhase * 2) * 0.4;
      } else {
        swimPhase += dt * 2.2;
        tg.rigX = 0.12; tg.rigY = -0.38 + Math.sin(t * 2.2) * 0.03;
        tg.aL = [-0.9 + Math.sin(swimPhase) * 0.5, 0, 0.9]; tg.aR = [-0.9 - Math.sin(swimPhase) * 0.5, 0, -0.9];
        tg.lL = Math.sin(swimPhase * 2) * 0.4; tg.lR = -Math.sin(swimPhase * 2) * 0.4;
      }
    } else if (mode === 'fall') {         // 넘어짐: 앞으로 풀썩
      lam = 16;
      tg.rigX = 1.5; tg.rigY = 0.0;
      tg.aL = [-2.2, 0, 0.5]; tg.aR = [-2.2, 0, -0.5];
      tg.lL = 0.25; tg.lR = -0.15;
      tg.headX = -0.7;
    } else if (mode === 'getup') {
      lam = 7;
      tg.rigX = 0.6; tg.aL = [-1.0, 0, 0.3]; tg.aR = [-1.0, 0, -0.3]; tg.headX = 0.1;
    } else if (mode === 'cheer') {
      const b = Math.abs(Math.sin(t * 9));
      tg.bodyY = b * 0.16;
      tg.aL = [-2.7, 0, -(0.55 + Math.sin(t * 9) * 0.25)]; tg.aR = [-2.7, 0, 0.55 + Math.sin(t * 9) * 0.25];   // 머리 위로 V자 (바깥쪽으로 벌림)
      tg.lL = -b * 0.4; tg.lR = -b * 0.4;
      tg.headX = -0.25;
      tg.tailY = Math.sin(t * 12) * 0.5;
    } else if (mode === 'wave') {
      const wv = Math.sin(t * 10) * 0.3;
      tg.aR = [-2.5, 0, 0.62 + wv];       // z 양수 = 바깥쪽(오른팔)
      tg.aL = [-2.5, 0, -(0.62 + wv)];
      tg.headY = 0.15;
    } else if (mode === 'guitar') {
      lam = 9;
      tg.bodyY = -0.17;
      const strum = Math.sin(t * Math.PI * 2 / 0.4167);
      tg.aL = [-1.15 + strum * 0.22, 0.55, 0.05];     // 오른손: 줄 튕기기
      tg.aR = [-1.25, 0.3, 0.0];                      // 왼손: 넥 잡기
      tg.headX = 0.22 + Math.sin(t * 2.2) * 0.08; tg.headY = Math.sin(t * 1.1) * 0.12;
      tg.bodyZ = Math.sin(t * 1.4) * 0.05;
      tg.lL = -1.45; tg.lR = -1.45;
      tg.tailY = Math.sin(t * 2) * 0.2;
    } else if (mode === 'sit') {
      lam = 9;
      tg.bodyY = -0.17;
      tg.lL = -1.45; tg.lR = -1.45;
      tg.aL = [-0.7, 0, 0.12]; tg.aR = [-0.7, 0, -0.12];
      tg.bodyX = -0.05;
      if (st.sway) { const w = Math.sin(t * 3.77) * st.sway; tg.bodyZ = w * 0.16; tg.headY = w * 0.18; tg.tailY = w * 0.5; tg.aL = [-0.7, 0, 0.12 + w * 0.1]; tg.aR = [-0.7, 0, -0.12 + w * 0.1]; }
    } else if (mode === 'lie') {
      lam = 6;
      tg.rigX = -1.5; tg.rigY = 0.06; tg.rigZ = 0;
      tg.aL = [-3.0, 0, 0.25]; tg.aR = [-3.0, 0, -0.25];
      tg.lL = 0.05; tg.lR = -0.05;
      tg.headX = 0.2;
    } else if (mode === 'surf') {
      // 서핑: 무릎을 살짝 굽히고 양팔을 벌려 균형 잡기
      lam = 8;
      const w = Math.sin(t * 3.1) * 0.12 * (0.5 + Math.min(speed, 1.3));
      tg.bodyY = -0.1; tg.bodyX = 0.1 + Math.min(speed, 1.3) * 0.06; tg.bodyZ = Math.sin(t * 2.0) * 0.05 * (1 + speed);
      tg.lL = -0.32; tg.lR = -0.32;
      tg.aL = [-0.15, 0, 1.25 + w]; tg.aR = [-0.15, 0, -1.25 - w];
      tg.headX = -0.05; tg.tailY = Math.sin(t * 4) * 0.25;
    } else if (mode === 'hit') {
      const p = st.hit || 0, k = Math.sin(Math.min(p, 1) * Math.PI);
      tg.aL = [-0.9 - k * 1.7, -0.3, 0.1]; tg.aR = [-0.9 - k * 1.7, 0.3, -0.1];
      tg.bodyY = k * 0.28; tg.lL = -k * 0.5; tg.lR = -k * 0.5;
      tg.headX = -0.2 * k;
      lam = 22;
    }

    if (st.eat) {
      // 먹는 동작: kind = noodle(젓가락으로 면) | sip(컵 들고 국물) | cola(캔 마시기) | hold(들고만 있음), k = 0..1 진행
      const e = st.eat, ud = eatSlot.userData, k = Math.min(1, Math.max(0, e.k || 0)), sn = Math.sin(k * Math.PI);
      const cupLike = ud.cup && ud.cup.visible ? ud.cup : (ud.can && ud.can.visible ? ud.can : null);
      if (e.kind === 'noodle' || e.kind === 'hold') {
        const s = e.kind === 'noodle' ? sn : 0;
        tg.aR = [-1.05, -0.3, -0.1]; tg.aL = [-1.0 - 0.95 * s, 0.15, 0.1];   // 젓가락 든 쪽 팔이 움직여요
        tg.headX = 0.12 * (1 - s) - 0.06 * s + (s > 0.7 ? Math.sin(t * 18) * 0.04 : 0);
        const pl = e.place || 0;   // 0 손 · 1 식탁 위 · 2 돗자리 바닥
        if (ud.cup) { if (pl === 1) ud.cup.position.set(0, 0.62, 0.78); else if (pl === 2) ud.cup.position.set(0, -0.2, 0.72); else ud.cup.position.set(0, 0.36, 0.5); ud.cup.rotation.set(0, 0, 0); }
        if (ud.sticks) { ud.sticks.position.set(0.1, 0.5 + (0.86 - 0.5) * s, 0.5 + (0.32 - 0.5) * s); ud.sticks.rotation.set(0, 0, 0.1 - 0.08 * s); }   // 젓가락은 얼굴과 수평(가로)
        if (ud.strand) ud.strand.visible = e.kind === 'noodle' && s > 0.1 && k < 0.9;
      } else {
        tg.aL = [-1.15 - 0.8 * sn, 0.3, 0.1]; tg.aR = [-1.15 - 0.8 * sn, -0.3, -0.1];
        tg.headX = -0.34 * sn + (sn > 0.7 ? Math.sin(t * 20) * 0.03 : 0);
        { const pl2 = e.place || 0, by = pl2 === 1 ? 0.62 : pl2 === 2 ? -0.2 : 0.36, bz = pl2 === 1 ? 0.78 : pl2 === 2 ? 0.72 : 0.5; if (cupLike) { cupLike.position.set(0, by + (0.84 - by) * sn, bz + (0.43 - bz) * sn); cupLike.rotation.set(-1.05 * sn, 0, 0); } }
        if (ud.sticks) { ud.sticks.position.set(0.2, 0.4, 0.45); ud.sticks.rotation.set(0, 0.3, 0.3); }
        if (ud.strand) ud.strand.visible = false;
      }
    }
    if (st.carry && (mode === 'walk' || mode === 'run' || mode === 'idle' || mode === 'jump')) {
      tg.aL = [-1.15, 0.45, 0.05]; tg.aR = [-1.15, -0.45, -0.05];
    }
    if (st.startle) { tg.aR = [-2.3, 0.0, 0.85]; tg.aL = [-2.3, 0.0, -0.85]; tg.headX = -0.4; }   // 깜짝! 두 팔을 번쩍
    if (st.snack && (mode === 'walk' || mode === 'run' || mode === 'idle' || mode === 'jump' || mode === 'sit')) {   // 새우과자를 든 오른손을 번쩍!
      if (st.snackEat) { const c = Math.abs(Math.sin(t * 9)); tg.aR = [-1.75 - c * 0.12, 0.1, -0.05]; tg.headX = 0.1 + c * 0.14; }   // 입으로 가져가 오독오독
      else tg.aR = [-2.75 + Math.sin(t * 3) * 0.06, 0, 0.5];   // 팔을 몸 바깥쪽으로 비스듬히
      tg.aL = [-1.1, 0.35, 0.12];   // 왼손은 과자 봉지를 들어요
    }
    if (st.shellTap && mode === 'lie') {   // 배 위에 조개를 올리고 돌로 톡톡: 한 손은 조개를 받치고 한 손은 돌을 내려쳐요
      const sw = Math.abs(Math.sin(t * 2.6 * Math.PI * 0.5 * 2));
      tg.aL = [-1.2, 0.35, 0.25]; tg.aR = [-1.35 - sw * 0.55, -0.35, -0.25];
    }
    if (st.wash && mode !== 'swim') {   // 샤워: 두 손으로 몸을 번갈아 쓱쓱 닦기
      const w = Math.sin(t * 9), w2 = Math.sin(t * 9 + 1.6);
      tg.aL = [-1.45 + w * 0.3, 0.45, 0.2 + w2 * 0.2]; tg.aR = [-1.45 - w * 0.3, -0.45, -0.2 - w2 * 0.2];   // 팔을 앞으로 뻗어 가슴 앞에서 비벼요
      tg.bodyZ = w * 0.05; tg.headY = Math.sin(t * 4) * 0.25; tg.headX = 0.15;
    }
    if (st.board && (mode === 'walk' || mode === 'run' || mode === 'idle' || mode === 'jump')) {   // 서핑보드를 몸과 팔 사이에 끼고, 팔은 벌려요
      tg.aR = [-0.45, -0.1, 0.32];   // 보드를 낀 오른팔은 팔꿈치를 살짝 굽혀 보드를 받치고, 왼팔은 걸음에 맞춰 자연스럽게 흔들려요
      if (mode === 'idle') tg.aL = [0.04, 0, -0.12];
    }
    if (st.sparkler && mode !== 'sit' && mode !== 'swim' && mode !== 'fall') {
      tg.aR = [-2.1 + Math.sin(t * 6) * 0.12, 0.3, -0.25];
    }
    // 보간
    for (const k of ['rigX', 'rigY', 'rigZ', 'bodyY', 'bodyZ', 'bodyX', 'headX', 'headY', 'bodyYaw', 'lL', 'lR', 'tailY', 'squash']) J[k] = damp(J[k], tg[k], lam, dt);
    for (let i = 0; i < 3; i++) { J.aL[i] = damp(J.aL[i], tg.aL[i], lam, dt); J.aR[i] = damp(J.aR[i], tg.aR[i], lam, dt); }

    rig.rotation.x = J.rigX; rig.position.y = J.rigY; rig.position.z = J.rigZ;
    rig.scale.set(1 / Math.sqrt(J.squash), J.squash, 1 / Math.sqrt(J.squash));
    body.position.y = J.bodyY; body.rotation.y = J.bodyYaw;
    body.rotation.z = J.bodyZ; body.rotation.x = J.bodyX;
    head.rotation.x = J.headX; head.rotation.y = J.headY;
    arms[0].p.rotation.set(J.aL[0], J.aL[1], J.aL[2]);
    arms[1].p.rotation.set(J.aR[0], J.aR[1], J.aR[2]);
    legs[0].p.rotation.x = J.lL; legs[1].p.rotation.x = J.lR;
    tail.rotation.y = J.tailY;

    // 눈 깜빡임
    blinkT -= dt;
    if (blinkT < 0) { blink = 0.12; blinkT = 2.5 + Math.random() * 3.5; }
    blink = Math.max(0, blink - dt);
    const squint = !!(st.eat && (st.eat.kind === 'sip' || st.eat.kind === 'cola') && st.eat.k > 0.76);
    for (const e of eyes) { e.scale.y = blink > 0 && !squint ? 0.12 : 1; const u = e.userData; u.ball.visible = u.shine.visible = !squint; u.chev.visible = squint; }
    if (guitarObj) guitarObj.visible = mode === 'guitar';
    for (const a of arms) { a.pom.visible = mode === 'cheer'; if (a.pom.visible) { const sc = 1 + Math.sin(t * 18 + a.s) * 0.08; a.pom.scale.set(sc, 1, sc); a.pom.rotation.z = Math.sin(t * 14 + a.s) * 0.25; } }
    if (shadowMesh) shadowMesh.visible = !(mode === 'swim' || mode === 'lie');
  }

  const mMuzBase = mBelly.color.clone(), mMuzRed = new THREE.Color(0xff8a7a);
  function setBlush(v) {
    mBlush.opacity = 0.3 * v; blushMesh.visible = v > 0.01;
    mMuz.color.copy(mMuzBase).lerp(mMuzRed, v * 0.8);
  }
  // 이름표 (머리 위)
  let nameSprite = null;
  function setName(text) {
    if (nameSprite) { head.remove(nameSprite); nameSprite.material.map.dispose(); nameSprite.material.dispose(); }
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.font = 'bold 44px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    const w = Math.min(496, g.measureText(text).width + 56);
    g.fillStyle = 'rgba(10,25,50,0.62)'; g.beginPath(); g.roundRect((512 - w) / 2, 10, w, 76, 38); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 49);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    nameSprite.scale.set(1.1, 0.205, 1); nameSprite.position.set(0, 0.42, 0); nameSprite.renderOrder = 5;
    head.add(nameSprite);
    updateNameY();
  }
  // 수달이 말하는 말풍선 (머리 위)
  let bubble = null, sayT = 0;
  function say(text, dur = 3) {
    if (bubble) { head.remove(bubble); bubble.material.map.dispose(); bubble.material.dispose(); bubble = null; }
    if (!text) { sayT = 0; return; }
    const c = document.createElement('canvas'); c.width = 640; c.height = 180;
    const g = c.getContext('2d');
    g.font = '900 50px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    const w = Math.min(620, g.measureText(text).width + 76);
    g.fillStyle = '#ffffff'; g.strokeStyle = '#2a4a66'; g.lineWidth = 6;
    g.beginPath(); g.roundRect((640 - w) / 2, 10, w, 100, 40); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(300, 108); g.lineTo(320, 160); g.lineTo(346, 108); g.closePath(); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(304, 104, 40, 8);
    g.fillStyle = '#1d3347'; g.strokeStyle = '#1d3347'; g.lineWidth = 3; g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText(text, 320, 62); g.fillText(text, 320, 62);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    bubble.scale.set(1.5, 0.42, 1); bubble.center.set(0.5, 0.0); bubble.position.set(0, ((acc.hat?.visible || acc.helmet?.visible) ? 0.66 : 0.42) + 0.14, 0); bubble.renderOrder = 6;
    head.add(bubble); sayT = dur;
  }
  // 해수욕장 필수 아이템 (대여소에서 5분)
  const acc = {};
  {
    const glass = new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: 0.15, metalness: 0.4 });
    const sg = new THREE.Group();
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), glass); lens.scale.set(1.1, 0.85, 0.28); lens.position.set(s * 0.12, 0.07, 0.32); sg.add(lens);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.22), glass); arm.position.set(s * 0.215, 0.08, 0.22); arm.rotation.y = s * -0.25; sg.add(arm);
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), mWhite); sh.position.set(s * 0.12 + 0.03, 0.095, 0.345); sg.add(sh);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.014), glass); bridge.position.set(0, 0.085, 0.325); sg.add(bridge);
    sg.visible = false; head.add(sg); acc.sunglasses = sg;

    // 야광 아이템 (밤 야광 상점): 야광 글라스 · 야광팔찌 · 야광봉
    const neon = (c) => new THREE.MeshBasicMaterial({ color: c });
    const gg = new THREE.Group();
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.017, 8, 20), neon(0x39ffe0)); rim.scale.set(1.15, 0.9, 1); rim.position.set(s * 0.12, 0.07, 0.335); gg.add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), new THREE.MeshBasicMaterial({ color: 0x7affd9, transparent: true, opacity: 0.35 })); lens.scale.set(1.15, 0.9, 1); lens.position.set(s * 0.12, 0.07, 0.33); gg.add(lens);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.22), neon(0xff4fd8)); arm.position.set(s * 0.215, 0.08, 0.22); arm.rotation.y = s * -0.25; gg.add(arm);
    }
    { const br = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.016, 0.016), neon(0xff4fd8)); br.position.set(0, 0.085, 0.335); gg.add(br); }
    gg.visible = false; head.add(gg); acc.glowglass = gg;
    const bands = [], gcol = [0x7dff4f, 0xff4fd8];
    arms.forEach((a, i) => { const b = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 8, 18), neon(gcol[i])); b.rotation.x = Math.PI / 2; b.position.y = -0.17; b.visible = false; a.p.add(b); bands.push(b); });
    acc.glowband = { get visible() { return bands[0].visible; }, set visible(v) { for (const b of bands) b.visible = v; } };
    const gs = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 10), neon(0xffe83a)); gs.rotation.x = Math.PI / 2; gs.position.set(0, -0.25, 0.14); gs.visible = false;
    const gsCap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 10), new THREE.MeshBasicMaterial({ color: 0xff8a2a })); gsCap.position.y = 0.2; gs.add(gsCap);
    arms[1].p.add(gs); acc.glowstick = gs;

    // 무지개 망토 (보물찾기 진짜 보물): 등 뒤에서 펄럭여요
    const cape = new THREE.Group();
    {
      // 한 장의 천: 어깨에서 등을 감싸며 내려오고, 아래로 갈수록 넓어져요 (세로 무지개 줄무늬 + 위쪽 금빛 띠)
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const cx = cv.getContext('2d');
      const rb = ['#ff5252', '#ff9f43', '#ffe14d', '#5fd068', '#4dabf7', '#5c6bd6', '#b36bd8'];
      rb.forEach((c, k) => { cx.fillStyle = c; cx.fillRect(k * 256 / 7, 0, 256 / 7 + 1, 128); });
      const sh = cx.createLinearGradient(0, 0, 0, 128); sh.addColorStop(0, 'rgba(255,255,255,0.18)'); sh.addColorStop(1, 'rgba(0,0,0,0.12)'); cx.fillStyle = sh; cx.fillRect(0, 0, 256, 128);
      cx.fillStyle = '#ffd34a'; cx.fillRect(0, 0, 256, 11);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const NX = 14, NY = 10, LEN = 0.5;
      const geo = new THREE.PlaneGeometry(1, 1, NX, NY);
      const base = geo.attributes.position.array.slice();
      const uv = geo.attributes.uv.array;
      const pos = geo.attributes.position;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, side: THREE.DoubleSide, emissive: 0x222222 });
      const mesh = new THREE.Mesh(geo, mat); cape.add(mesh);
      cape.userData.cloth = { geo, base, pos, uv, NX, NY, LEN };
      const rest = (t, sp) => {   // t: 시간, sp: 속도(0..1)
        for (let k = 0; k < pos.count; k++) {
          const u = uv[k * 2], v = 1 - uv[k * 2 + 1];            // u 0..1 가로, v 0 어깨 → 1 아랫단
          const w = 0.30 + 0.26 * v; let x = (u - 0.5) * 2 * w;       // 아래로 갈수록 넓어짐
          const sm = Math.min(1, v * 2.2), sm2 = sm * sm * (3 - 2 * sm);
          let y = -v * LEN, z = 0.02 - 0.2 * sm2 + 0.7 * x * x;     // 어깨는 몸에 닿게, 등 곡면 바깥쪽으로 띄워서 몸을 뚫지 않아요
          z -= v * v * (0.05 + sp * 0.5); y += v * v * sp * 0.1;     // 달리면 뒤로 휘날려요 (항상 뒤쪽으로만)
          const wave = (0.5 + 0.5 * Math.sin(t * 5.5 + v * 3.2 + x * 5)) * (0.012 + sp * 0.07) * v;
          z -= wave; x += Math.sin(t * 4 + v * 2.4) * 0.012 * v * (0.4 + sp);
          pos.setXYZ(k, x, y, z);
        }
        pos.needsUpdate = true; geo.computeVertexNormals();
      };
      cape.userData.cloth.rest = rest; rest(0, 0);
    }
    cape.position.set(0, 0.9, -0.2); cape.visible = false; body.add(cape); acc.cape = cape;

    const hat = new THREE.Group();
    const straw = new THREE.MeshStandardMaterial({ color: 0xe9c978, roughness: 0.95 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.025, 28), straw);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.2, 24), straw); crown.position.y = 0.11;
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), straw); top.position.y = 0.21; top.scale.set(1, 0.4, 1);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.256, 0.262, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0xe5484d, roughness: 0.8 })); band.position.y = 0.04;
    hat.add(brim, crown, top, band);
    hat.position.set(0, 0.25, -0.02); hat.rotation.x = -0.1;
    hat.visible = false; head.add(hat); acc.hat = hat;

    const lei = new THREE.Group();
    const cols = [0xff6f91, 0xffb703, 0xffffff, 0xff9f1c, 0xc77dff];
    const petalGeo = new THREE.SphereGeometry(0.036, 8, 6);
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xffd84a, roughness: 0.6 });
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      const front = Math.max(0, Math.cos(a));
      const px = Math.sin(a) * (0.305 + front * 0.015), pz = Math.cos(a) * (0.285 + front * 0.075), py = 0.78 - front * 0.035;
      // 꽃: 꽃잎 5장 + 노란 꽃술, 몸 바깥쪽을 향하게
      const fl = new THREE.Group();
      const pm = new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.6 });
      for (let k = 0; k < 5; k++) {
        const pa = k / 5 * Math.PI * 2, p = new THREE.Mesh(petalGeo, pm);
        p.position.set(Math.cos(pa) * 0.04, Math.sin(pa) * 0.04, 0); p.scale.set(1, 1, 0.45); fl.add(p);
      }
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), centerMat); c.position.z = 0.012; fl.add(c);
      fl.position.set(px, py, pz);
      fl.rotation.y = a; fl.rotation.x = -0.12 * front;
      lei.add(fl);
    }
    lei.visible = false; body.add(lei); acc.lei = lei;

    // 바나나보트용: 빨간 구명조끼 + 노란 헬멧
    const vestRed = new THREE.MeshStandardMaterial({ color: 0xe5312f, roughness: 0.55 });
    const vest = new THREE.Group();
    const vBody = new THREE.Mesh(new THREE.SphereGeometry(0.352, 28, 14, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.6), vestRed);
    vBody.scale.set(1, 1.12, 0.93); vBody.position.y = 0.5; vest.add(vBody);
    const refl = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.4, emissive: 0x555544, emissiveIntensity: 0.3 });
    const vBand = new THREE.Mesh(new THREE.SphereGeometry(0.356, 28, 6, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.07), refl);
    vBand.scale.set(1, 1.12, 0.93); vBand.position.y = 0.5; vest.add(vBand);
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.42, 0.02), refl); zip.position.set(0, 0.5, 0.325); vest.add(zip);
    for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.04), vestRed); st.position.set(sx * 0.19, 0.82, 0.17); st.rotation.z = sx * 0.35; vest.add(st); }
    vest.visible = false; body.add(vest); acc.vest = vest;

    const helmet = new THREE.Group();
    const hy = new THREE.MeshStandardMaterial({ color: 0xffd21f, roughness: 0.35 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.335, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), hy);
    shell.scale.set(1.06, 0.98, 1.04); helmet.add(shell);
    const stripe = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 10, -0.12, 0.24, 0, Math.PI * 0.42), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    stripe.scale.set(1.06, 0.99, 1.04); helmet.add(stripe);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.03, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9), hy);
    visor.position.set(0, 0.13, 0.26); visor.rotation.x = 0.12; helmet.add(visor);
    helmet.position.set(0, 0.09, -0.03); helmet.rotation.x = -0.22;   // 눈이 보이도록 위로 올리고 살짝 뒤로 젖혀 씀
    helmet.visible = false; head.add(helmet); acc.helmet = helmet;
  }
  const accWant = {};
  function setAccessory(name, on) {
    if (!acc[name]) return;
    accWant[name] = !!on;
    for (const k in acc) acc[k].visible = !!accWant[k];
    if (accWant.glowglass) acc.sunglasses.visible = false;
    if (accWant.helmet) acc.hat.visible = false;   // 헬멧을 쓰면 밀짚모자는 숨김
    if (accWant.vest) acc.lei.visible = false;     // 조끼를 입으면 꽃목걸이는 숨김
    updateNameY();
  }
  // 모자·헬멧을 쓰면 닉네임이 가려지지 않게 위로 올려요
  function updateNameY() { if (nameSprite) nameSprite.position.y = (acc.hat?.visible || acc.helmet?.visible) ? 0.66 : 0.42; }
  // ── 흙투성이 (자주 넘어지면 더러워지고 샤워하면 깨끗해져요) ──
  const baseFur = new THREE.Color(fur), baseBelly = new THREE.Color(belly), MUD = new THREE.Color(0x4a2f1a);
  let mud = 0;
  // 입체 덩어리 대신, 털 색이 흙색으로 군데군데 바뀌는 얼룩 (셰이더로 부분만 흙색)
  const uMud = { value: 0 };
  for (const m of [mFur, mDark, mBelly, mMuz]) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uMud = uMud;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMp = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vMp; uniform float uMud;
float mh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float mn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(mh(i), mh(i+vec3(1,0,0)), f.x), mix(mh(i+vec3(0,1,0)), mh(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(mh(i+vec3(0,0,1)), mh(i+vec3(1,0,1)), f.x), mix(mh(i+vec3(0,1,1)), mh(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{ float n = mn(vMp * 9.0) * 0.65 + mn(vMp * 21.0) * 0.35;
  float m = smoothstep(1.0 - uMud * 0.62, 1.0 - uMud * 0.62 + 0.04, n + uMud * 0.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.29, 0.18, 0.10), m * step(0.02, uMud)); }`);
    };
    m.customProgramCacheKey = () => 'mud';
  }
  function applyMud() { uMud.value = mud; }
  function setMud(v) { v = Math.max(0, Math.min(1, v)); if (Math.abs(v - mud) < 0.004) return; mud = v; applyMud(); }
  const getAccessories = () => Object.keys(accWant).filter((k) => accWant[k]);
  function setTube(v) { tube.visible = v; }
  function setFur(hex) {
    baseFur.set(hex); applyMud();
  }

  // 1인칭(발 보기): 몸통·머리·팔·꼬리를 숨기고 다리와 발만 보여요
  function setFirstPerson(on) { for (const ch of body.children) ch.visible = on ? legs.some((l) => l.p === ch) : true; for (const l of legs) l.p.children[0].visible = !on; }   // 발만 보이게 (다리 숨김)
  return { root, rig, update, setMud, setFirstPerson, get rightPaw() { return arms[1].paw; }, get leftPaw() { return arms[0].paw; }, get mud() { return mud; }, getAccessories, say, setTube, setBlush, setName, setAccessory, setFur, holdSlot, eatSlot, tube, head, body, shadowMesh, get fur() { return mFur.color; } };
}
