// 실제 시각을 반영한 하늘·태양·달·별·구름·조명
import * as THREE from 'three';

const SUNRISE = 6, SUNSET = 19;

// URL ?hour=21.5 로 시각을 고정해 볼 수 있습니다. (테스트/구경용)
// 테스트용 시간 선택: auto(실제 시각) | day(낮 13시) | night(밤 22시)
export const timeMode = { v: 'auto' };
export function getHour() {
  const q = new URLSearchParams(location.search).get('hour');
  if (q !== null && q !== '' && q !== 'auto' && !Number.isNaN(Number(q))) return ((Number(q) % 24) + 24) % 24;
  const d = new Date();
  const real = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const isDay = real >= SUNRISE && real < SUNSET;
  // 낮 서버: 낮 시간엔 실제 시각 그대로, 밤 시간엔 한낮(13시) 고정 / 밤 서버: 반대
  if (timeMode.v === 'day') return isDay ? real : 13;
  if (timeMode.v === 'night') return isDay ? 22 : real;
  return real;
}
// 지금 시각에 맞는 서버 ('day' | 'night')
export function realRoom() { const d = new Date(); const h = d.getHours() + d.getMinutes() / 60; return h >= SUNRISE && h < SUNSET ? 'day' : 'night'; }
// 내가 들어가 있어야 하는 서버: 자동이면 지금 시각을 따라 바뀜
export const wantedRoom = () => (timeMode.v === 'auto' ? realRoom() : timeMode.v);
export const hourIsFixed = () => { const q = new URLSearchParams(location.search).get('hour'); return q !== null && q !== '' && q !== 'auto'; };

// 해의 각도: 일출~일몰은 0..π, 밤은 π..2π (지평선 아래)
function sunAngle(h) {
  const day = SUNSET - SUNRISE;
  if (h >= SUNRISE && h <= SUNSET) return Math.PI * (h - SUNRISE) / day;
  const night = 24 - day;
  const g = ((h - SUNSET + 24) % 24) / night;
  return Math.PI + Math.PI * g;
}

const C = (hex) => new THREE.Color(hex);
// e = 태양 고도(sin). 구간별 색
const KEYS = [
  { e: -0.30, top: C(0x02050f), hor: C(0x0a1530) },
  { e: -0.10, top: C(0x0b1535), hor: C(0x2a2a58) },
  { e: -0.02, top: C(0x1f2f66), hor: C(0xd0596b) },
  { e: 0.07, top: C(0x3a5fa8), hor: C(0xffa56b) },
  { e: 0.25, top: C(0x3f86d8), hor: C(0xcde7f5) },
  { e: 1.00, top: C(0x2f7fe0), hor: C(0xbfe4f7) }
];
const WATER = [
  { e: -0.15, sh: C(0x16314a), dp: C(0x050c1c) },
  { e: 0.00, sh: C(0x5a6f86), dp: C(0x1c2f58) },
  { e: 0.30, sh: C(0x58d6c9), dp: C(0x0b5aa0) }
];
function sample(keys, e, a, b) {
  if (e <= keys[0].e) return [keys[0][a].clone(), keys[0][b].clone()];
  for (let i = 1; i < keys.length; i++) {
    if (e <= keys[i].e) {
      const k = (e - keys[i - 1].e) / (keys[i].e - keys[i - 1].e);
      return [keys[i - 1][a].clone().lerp(keys[i][a], k), keys[i - 1][b].clone().lerp(keys[i][b], k)];
    }
  }
  const l = keys[keys.length - 1];
  return [l[a].clone(), l[b].clone()];
}

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uTop, uHor, uSunDir, uMoonDir, uSunColor;
uniform float uSunVis, uNight;
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.2, 1.0);
  float t = pow(max(h, 0.0), 0.55);
  vec3 col = mix(uHor, uTop, t);
  col = mix(col, uHor * 0.9, smoothstep(0.0, -0.2, d.y));
  // 해: 후광 + 원반
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 6.0) * 0.18 + pow(sd, 80.0) * 0.5) * uSunVis;
  col = mix(col, uSunColor * 1.6, smoothstep(0.9993, 0.9998, sd) * uSunVis);
  // 달
  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.55, 0.65, 0.9) * pow(md, 40.0) * 0.25 * uNight;
  col = mix(col, vec3(0.95, 0.97, 1.0), smoothstep(0.99955, 0.99975, md) * uNight);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function cloudTexture() {
  // 가장자리가 잘리지 않고 층 진 무늬(밴딩)·점이 생기지 않도록 부드러운 구름 한 장을 그려요 (무작위 없음)
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const puffs = [[0.30, 0.60, 0.17], [0.42, 0.50, 0.21], [0.55, 0.46, 0.23], [0.67, 0.54, 0.19], [0.77, 0.62, 0.14], [0.50, 0.64, 0.20], [0.36, 0.66, 0.13], [0.64, 0.66, 0.14]];
  for (const [px, py, pr] of puffs) {
    const x = px * W, y = py * H, r = pr * W * 0.5;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    for (let i = 0; i <= 8; i++) {   // 부드러운 감쇠(smoothstep)
      const u = i / 8, a = 0.5 * (1 - u * u * (3 - 2 * u));
      grd.addColorStop(u, `rgba(255,255,255,${a.toFixed(3)})`);
    }
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}

export function createSky(scene, renderer, water) {
  // 하늘 돔
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.9, 0.7) }, uSunVis: { value: 1 }, uNight: { value: 0 }
    }
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(460, 32, 16), skyMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  // 별
  const N = 900, sp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    const y = Math.abs(u) * 0.95 + 0.03;
    sp[i * 3] = Math.cos(a) * r * 440; sp[i * 3 + 1] = y * 440; sp[i * 3 + 2] = Math.sin(a) * r * 440;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(sg, starMat);
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  scene.add(stars);

  // 구름
  // 일부 폰에서 구름 그림이 색 픽셀(밴딩)로 보여서 구름 개수를 0 으로 둠. 다시 켜려면 CLOUD_COUNT 를 올리세요.
  const CLOUD_COUNT = 0;
  const cloudTex = CLOUD_COUNT ? cloudTexture() : null;
  const clouds = [];
  for (let i = 0; i < CLOUD_COUNT; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.95 });
    const s = new THREE.Sprite(m);
    const sc = 90 + Math.random() * 120;
    s.scale.set(sc * 2, sc, 1);
    s.position.set((Math.random() - 0.5) * 700, 70 + Math.random() * 70, -60 - Math.random() * 300);
    s.userData.v = 0.6 + Math.random() * 1.2;
    clouds.push(s);
    scene.add(s);
  }

  // 조명
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.4);
  const moon = new THREE.DirectionalLight(0x8fa8ff, 0);
  const hemi = new THREE.HemisphereLight(0xbfe4f7, 0xcdb88a, 1.0);
  scene.add(sun, sun.target, moon, moon.target, hemi);
  scene.fog = new THREE.Fog(0xbfe4f7, 60, 175);

  const state = { hour: 12, e: 1, night: 0, isNight: false, sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), horizon: new THREE.Color(), top: new THREE.Color(), label: '낮' };

  function update(hour, focus, camPos, time) {
    const a = sunAngle(hour);
    const e = Math.sin(a);
    state.hour = hour; state.e = e;
    // 해는 오른쪽(+x)에서 떠서 바다(-z) 쪽 하늘을 지나 왼쪽(-x)으로 집니다.
    state.sunDir.set(Math.cos(a), Math.sin(a), -0.28).normalize();
    state.moonDir.set(-Math.cos(a), -Math.sin(a), -0.35).normalize();
    const night = 1 - THREE.MathUtils.smoothstep(e, -0.12, 0.03);
    state.night = night;
    state.isNight = night > 0.5;
    state.label = night > 0.5 ? '밤' : (e < 0.18 ? (hour < 12 ? '아침' : '노을') : '낮');

    const [top, hor] = sample(KEYS, e, 'top', 'hor');
    state.top.copy(top); state.horizon.copy(hor);
    skyMat.uniforms.uTop.value.copy(top);
    skyMat.uniforms.uHor.value.copy(hor);
    skyMat.uniforms.uSunDir.value.copy(state.sunDir);
    skyMat.uniforms.uMoonDir.value.copy(state.moonDir);
    const warm = 1 - THREE.MathUtils.smoothstep(e, 0.05, 0.4);
    const sunCol = new THREE.Color(1, 0.96, 0.85).lerp(new THREE.Color(1, 0.55, 0.28), warm);
    skyMat.uniforms.uSunColor.value.copy(sunCol);
    skyMat.uniforms.uSunVis.value = THREE.MathUtils.smoothstep(e, -0.08, 0.0);
    skyMat.uniforms.uNight.value = night;
    dome.position.copy(camPos);
    stars.position.copy(camPos);
    starMat.opacity = THREE.MathUtils.clamp((night - 0.45) / 0.5, 0, 1);
    stars.visible = starMat.opacity > 0.02;   // 낮에는 아예 그리지 않음 (일부 모바일 GPU 에서 투명도 0 인 점이 비쳐 보이는 문제 방지)

    // 조명
    const dayK = THREE.MathUtils.smoothstep(e, -0.04, 0.3);
    sun.color.copy(sunCol);
    sun.intensity = 2.5 * dayK;
    sun.position.copy(focus).addScaledVector(state.sunDir, 120);
    sun.target.position.copy(focus);
    moon.intensity = 1.5 * night;
    moon.position.copy(focus).addScaledVector(state.moonDir, 120);
    moon.target.position.copy(focus);
    hemi.color.copy(hor).lerp(top, 0.5).lerp(new THREE.Color(0xffffff), 0.35 * (1 - night)).lerp(new THREE.Color(0x7d93d6), 0.75 * night);
    hemi.groundColor.set(0xcdb88a).lerp(new THREE.Color(0x2b3552), night);
    hemi.intensity = 0.38 + 0.75 * dayK + 0.5 * night;
    renderer.toneMappingExposure = 1.0 + 0.1 * night;

    // 안개/물 색
    scene.fog.color.copy(hor);
    scene.background = null;
    const [sh, dp] = sample(WATER, e, 'sh', 'dp');
    const u = water.material.uniforms;
    u.uSunDir.value.copy(night > 0.5 ? state.moonDir : state.sunDir);
    u.uSunColor.value.copy(night > 0.5 ? new THREE.Color(0.6, 0.7, 1.0) : sunCol);
    u.uShallow.value.copy(sh); u.uDeep.value.copy(dp);
    u.uSky.value.copy(hor.clone().lerp(top, 0.35)); u.uFog.value.copy(hor); u.uNight.value = night;
    u.uTime.value = time;

    // 구름: 느리게 흐르고 하늘색에 물듦
    for (const c of clouds) {
      c.position.x += c.userData.v * 0.016;
      if (c.position.x > 380) c.position.x = -380;
      c.material.color.copy(hor).lerp(new THREE.Color(0xffffff), 0.55 * (1 - night)).multiplyScalar(0.35 + 0.65 * (1 - night * 0.8));
      c.material.opacity = 0.95 - night * 0.5;
    }
  }

  return { state, update, sun, moon, hemi };
}
