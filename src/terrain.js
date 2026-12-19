// 지형(모래사장 + 바다 밑바닥)과 바다 물 셰이더
//  좌표계: 바다는 -z 쪽, 육지는 +z 쪽. 해안선은 z = 0 근처, 북쪽(-z)이 수평선.
import * as THREE from 'three';

export const WORLD = { minX: -88, maxX: 88, maxZ: 54, minZ: -62 };

// 육지는 완만한 오르막, 바다는 점점 깊어지는 경사
export function heightAt(x, z) {
  if (z >= 0) return 0.012 * Math.min(z, 46);
  const d = -z;
  return -(0.05 * d + 0.0012 * d * d);
}
// 낚시 부두: 바위 쪽 끝(동쪽)에서 바다로 뻗은 나무 데크. 데크 위에서는 물에 잠기지 않고 걸어요.
export const PIER = { x0: 59.3, x1: 61.7, z0: -13.5, z1: 6 };
export function deckY(x, z) {
  if (x < PIER.x0 || x > PIER.x1 || z < PIER.z0 || z > PIER.z1) return null;
  return Math.max(heightAt(x, z) + 0.02, Math.min(0.5, (6 - z) * 0.1));
}
export const depthAt = (x, z) => Math.max(0, -heightAt(x, z));
// 수영 가능 거리(해안선에서 d 미터)
export const SWIM_FREE = 18;   // 튜브 없이 갈 수 있는 한계 (흰 부표 줄)
export const SWIM_TUBE = 52;   // 튜브가 있을 때 한계 (빨간 부표 줄)

// ── 모래 텍스처 ──
function sandTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e9d6a6';
  g.fillRect(0, 0, 256, 256);
  const img = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 34;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 1.1;
  }
  g.putImageData(img, 0, 0);
  // 큰 얼룩
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,245,215' : '190,160,110'},0.05)`;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 30, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set(190, 60);
  return t;
}

export function buildTerrain(scene) {
  const W = 640, Dp = 200;      // 가로로 아주 길게(끝이 보이지 않도록), z 해상도는 1m
  const segX = 64, segZ = 200;
  const geo = new THREE.PlaneGeometry(W, Dp, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const dry = new THREE.Color(0xf0dcae), wet = new THREE.Color(0xb59d70), under = new THREE.Color(0xd9c58f), grass = new THREE.Color(0xc9c48a);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // 평면 중심을 옮겨서 z 범위를 [-130, 70] 으로 맞춥니다.
    const zz = pos.getZ(i) - 30;
    pos.setZ(i, zz);
    pos.setY(i, heightAt(x, zz));
    if (zz >= 0) {
      // 해안선 근처는 젖은 모래, 안쪽은 마른 모래, 뒤쪽은 풀 섞인 색
      const wetK = 1 - THREE.MathUtils.smoothstep(zz, 0.5, 7);
      c.copy(dry).lerp(wet, wetK * 0.85).lerp(grass, THREE.MathUtils.smoothstep(zz, 40, 60));
    } else {
      c.copy(wet).lerp(under, THREE.MathUtils.smoothstep(-zz, 0, 14));
    }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: sandTexture(), vertexColors: true, roughness: 1, metalness: 0 }));
  mesh.name = 'terrain';
  scene.add(mesh);
  return mesh;
}

// ── 바다 ──
const WATER_VERT = /* glsl */`
uniform float uTime;
varying vec3 vWorld;
varying float vWave;
float terrainH(float z){ float d = -z; return z >= 0.0 ? 0.012 * min(z, 46.0) : -(0.05 * d + 0.0012 * d * d); }
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  float depth = max(0.0, -terrainH(w.z));
  float amp = 0.02 + smoothstep(0.0, 4.0, depth) * 0.13;
  float h = sin(w.x * 0.33 + uTime * 1.1 + w.z * 0.2) * 0.5
          + sin(w.z * 0.55 - uTime * 1.4 + w.x * 0.1) * 0.35
          + sin((w.x + w.z) * 0.8 + uTime * 2.0) * 0.15;
  h += sin(w.z * 0.6 - uTime * 1.25) * 0.45 * smoothstep(0.0, 7.0, depth);
  // 해안선 밀려오는 파도(스와시)
  float swash = 0.5 + 0.5 * sin(uTime * 0.6 + w.x * 0.06) * sin(uTime * 0.37 + w.x * 0.21 + 1.3);
  w.y = 0.02 + swash * 0.03 + h * amp;
  vWorld = w.xyz;
  vWave = h;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const WATER_FRAG = /* glsl */`
precision highp float;
uniform float uTime, uFogNear, uFogFar, uNight;
uniform vec3 uSunDir, uSunColor, uShallow, uDeep, uSky, uFog;
varying vec3 vWorld;
varying float vWave;
float terrainH(float z){ float d = -z; return z >= 0.0 ? 0.012 * min(z, 46.0) : -(0.05 * d + 0.0012 * d * d); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
void main(){
  float th = terrainH(vWorld.z);
  float wd = vWorld.y - th;            // 물 깊이(수직)
  if (wd < 0.0) discard;
  float bedDepth = max(0.0, -th);

  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
  vec3 n = normalize(cross(dx, dy));
  if (n.y < 0.0) n = -n;
  vec2 q = vWorld.xz;
  n.xz += 0.06 * vec2(sin(q.x * 1.7 + uTime * 1.3 + q.y * 0.9), cos(q.y * 1.9 - uTime * 1.1 + q.x * 0.7));
  n = normalize(n);

  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);

  vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 7.0, bedDepth));
  col = mix(col, uSky, fres * 0.65);

  // 햇빛 반짝임
  vec3 R = reflect(-uSunDir, n);
  float spec = pow(max(dot(R, V), 0.0), 140.0) * (1.0 - uNight * 0.2);
  col += uSunColor * spec * 1.3;

  // 거품: 해안선 + 파도 마루
  float fn = noise(q * 1.3 + vec2(uTime * 0.4, -uTime * 0.2));
  float shoreFoam = smoothstep(0.30, 0.0, wd) * (0.55 + 0.45 * fn);
  float bands = smoothstep(0.55, 1.0, sin(vWorld.z * 1.1 - uTime * 1.25 + noise(q * 0.4) * 3.0)) * smoothstep(5.0, 0.4, bedDepth) * smoothstep(0.0, 0.4, bedDepth) * 0.3;
  float crest = smoothstep(0.62, 0.95, vWave) * smoothstep(1.0, 4.0, bedDepth) * (0.3 + 0.7 * fn) * 0.5;
  float lightK = 0.4 + 0.6 * (1.0 - uNight);
  float foam = clamp((shoreFoam + bands + crest) * lightK, 0.0, 1.0);
  vec3 foamCol = mix(vec3(1.0), uSky * 0.9 + 0.1, uNight * 0.7);
  col = mix(col, foamCol, foam);

  float alpha = mix(0.5, 0.95, smoothstep(0.0, 2.5, bedDepth)) * smoothstep(0.0, 0.1, wd);
  alpha = max(alpha, foam * 0.9);

  float dist = length(cameraPosition - vWorld);
  float f = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFog, f);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function buildWater(scene) {
  const geo = new THREE.PlaneGeometry(700, 190, 300, 130);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -95 + 6);
  const mat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    extensions: { derivatives: true },
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.8) },
      uShallow: { value: new THREE.Color(0x58d6c9) },
      uDeep: { value: new THREE.Color(0x0b5aa0) },
      uSky: { value: new THREE.Color(0xbfe3f5) },
      uFog: { value: new THREE.Color(0xbfe3f5) },
      uFogNear: { value: 60 },
      uFogFar: { value: 175 },
      uNight: { value: 0 }
    }
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.name = 'water';
  scene.add(mesh);
  return mesh;
}

// 파도가 몰려오는 해안선의 현재 z (소리/연출용 근사)
export function waterEdgeZ() { return 0.6; }

// 바다 셰이더와 같은 식으로 계산한, 파도(스와시)가 모래 위로 올라와 있는 가장자리 z (x, 시간에 따라 달라짐)
export function washEdgeZ(x, time) {
  let z = 1.5;
  for (let i = 0; i < 2; i++) {
    let h = Math.sin(x * 0.33 + time * 1.1 + z * 0.2) * 0.5 + Math.sin(z * 0.55 - time * 1.4 + x * 0.1) * 0.35 + Math.sin((x + z) * 0.8 + time * 2.0) * 0.15;
    const swash = 0.5 + 0.5 * Math.sin(time * 0.6 + x * 0.06) * Math.sin(time * 0.37 + x * 0.21 + 1.3);
    z = Math.max(0, (0.02 + swash * 0.03 + h * 0.02) / 0.012);
  }
  return z;
}
