// 파티클: 모래먼지, 물방울, 불, 연기, 불꽃놀이, 색종이
import * as THREE from 'three';

function softTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const TEX = softTexture();

const VERT = /* glsl */`
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vA; varying vec3 vC;
uniform float uScale;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  vA = aAlpha; vC = aColor;
  gl_Position = projectionMatrix * mv;
  if (aAlpha < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // 죽은 입자는 화면 밖으로 (모바일에서 1px 점으로 남는 것 방지)
}`;
const FRAG = /* glsl */`
precision mediump float;
uniform sampler2D uMap;
varying float vA; varying vec3 vC;
void main(){
  if (vA < 0.004) discard;
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vC, t.a * vA);
  #include <colorspace_fragment>
}`;

export class Particles {
  constructor(scene, { max = 1500, additive = false } = {}) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.head = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uMap: { value: TEX }, uScale: { value: 600 } }
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }
  setScale(s) { this.mat.uniforms.uScale.value = s; }
  // opts: color(THREE.Color), size, life, gravity, drag, grow
  spawn(p, v, o) {
    const k = this.head++ % this.max;
    this.pos[k * 3] = p.x; this.pos[k * 3 + 1] = p.y; this.pos[k * 3 + 2] = p.z;
    this.vel[k * 3] = v.x; this.vel[k * 3 + 1] = v.y; this.vel[k * 3 + 2] = v.z;
    const c = o.color;
    this.col[k * 3] = c.r; this.col[k * 3 + 1] = c.g; this.col[k * 3 + 2] = c.b;
    this.size0[k] = o.size ?? 0.2;
    this.size[k] = this.size0[k];
    this.life[k] = this.maxLife[k] = o.life ?? 1;
    this.grav[k] = o.gravity ?? 0;
    this.drag[k] = o.drag ?? 0;
    this.grow[k] = o.grow ?? 0;
    this.alpha[k] = o.alpha ?? 1;
    this.alphaBase = this.alphaBase || new Float32Array(this.max);
    this.alphaBase[k] = this.alpha[k];
  }
  update(dt) {
    const ab = this.alphaBase;
    for (let k = 0; k < this.max; k++) {
      if (this.life[k] <= 0) { this.alpha[k] = 0; continue; }
      this.life[k] -= dt;
      const t = Math.max(this.life[k], 0) / this.maxLife[k];
      const d = Math.exp(-this.drag[k] * dt);
      this.vel[k * 3] *= d; this.vel[k * 3 + 1] = this.vel[k * 3 + 1] * d - this.grav[k] * dt; this.vel[k * 3 + 2] *= d;
      this.pos[k * 3] += this.vel[k * 3] * dt;
      this.pos[k * 3 + 1] += this.vel[k * 3 + 1] * dt;
      this.pos[k * 3 + 2] += this.vel[k * 3 + 2] * dt;
      this.size[k] = this.size0[k] * (1 + this.grow[k] * (1 - t));
      this.alpha[k] = (ab ? ab[k] : 1) * Math.min(1, t * 2.2);
    }
    const a = this.geo.attributes;
    a.position.needsUpdate = a.aColor.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = true;
  }
}

const rnd = (a, b) => a + Math.random() * (b - a);
const V = new THREE.Vector3(), P = new THREE.Vector3();
const SAND = new THREE.Color(0xe6d3a0), SPLASH = new THREE.Color(0xe8f6ff), SMOKE = new THREE.Color(0x777777);

export function createFX(scene) {
  const soft = new Particles(scene, { max: 900, additive: false });   // 먼지·물·연기
  const glow = new Particles(scene, { max: 3200, additive: true });   // 불·불꽃·반짝임

  const fx = {
    soft, glow,
    update(dt, scale) { soft.setScale(scale); glow.setScale(scale); soft.update(dt); glow.update(dt); },

    sandPuff(pos, n = 6, power = 1) {
      for (let i = 0; i < n; i++) {
        V.set(rnd(-1, 1) * power, rnd(0.4, 1.2) * power, rnd(-1, 1) * power);
        soft.spawn(pos, V, { color: SAND, size: rnd(0.35, 0.7), life: rnd(0.5, 0.9), gravity: 1.2, drag: 2.5, grow: 1.5, alpha: 0.5 });
      }
    },
    splash(pos, n = 10, power = 1) {
      for (let i = 0; i < n; i++) {
        V.set(rnd(-1.2, 1.2) * power, rnd(1.5, 3.2) * power, rnd(-1.2, 1.2) * power);
        soft.spawn(pos, V, { color: SPLASH, size: rnd(0.12, 0.28), life: rnd(0.5, 0.9), gravity: 9, drag: 0.5, alpha: 0.85 });
      }
    },
    sparkle(pos, color, n = 8) {
      for (let i = 0; i < n; i++) {
        V.set(rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1));
        glow.spawn(pos, V, { color, size: rnd(0.15, 0.3), life: rnd(0.5, 0.9), gravity: 2.5, drag: 1, alpha: 1 });
      }
    },
    confetti(pos, n = 40) {
      const cols = [0xff5d73, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xc77dff].map((c) => new THREE.Color(c));
      for (let i = 0; i < n; i++) {
        V.set(rnd(-3, 3), rnd(3, 8), rnd(-3, 3));
        glow.spawn(pos, V, { color: cols[i % cols.length], size: rnd(0.14, 0.26), life: rnd(1.2, 2.2), gravity: 6, drag: 0.8, alpha: 1 });
      }
    },
    // 모닥불: 매 프레임 호출. intensity 0..1
    fire(center, dt, intensity = 1) {
      fx._fireAcc = (fx._fireAcc || 0) + dt * 60 * intensity;
      while (fx._fireAcc >= 1) {
        fx._fireAcc -= 1;
        P.set(center.x + rnd(-0.28, 0.28), center.y + 0.15, center.z + rnd(-0.28, 0.28));
        V.set(rnd(-0.2, 0.2), rnd(1.0, 2.0), rnd(-0.2, 0.2));
        const hot = Math.random();
        glow.spawn(P, V, { color: new THREE.Color().setRGB(1, 0.35 + hot * 0.5, 0.05 + hot * 0.2), size: rnd(0.45, 0.8), life: rnd(0.5, 0.9), gravity: -0.5, drag: 0.8, grow: -0.5, alpha: 0.9 });
        if (Math.random() < 0.12) {
          V.set(rnd(-0.6, 0.6), rnd(1.5, 3.5), rnd(-0.6, 0.6));
          glow.spawn(P, V, { color: new THREE.Color(1, 0.7, 0.25), size: 0.1, life: rnd(1.0, 2.0), gravity: -0.2, drag: 0.3, alpha: 1 });
        }
        if (Math.random() < 0.08) {
          P.y += 0.8;
          V.set(rnd(-0.2, 0.2), rnd(0.8, 1.3), rnd(-0.2, 0.2));
          soft.spawn(P, V, { color: SMOKE, size: rnd(0.6, 1.0), life: rnd(1.8, 3), gravity: -0.15, drag: 0.5, grow: 2.2, alpha: 0.22 });
        }
      }
    },
    // 불꽃놀이 폭발
    explode(center, color, kind = 0) {
      // 색은 매번 완전히 랜덤: 두세 가지 색을 섞음
      const hues = [Math.random(), Math.random(), Math.random()];
      const base = new THREE.Color().setHSL(hues[0], 1, 0.6);
      const n = kind === 1 ? 90 : 150;
      for (let i = 0; i < n; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
        let sp = rnd(13, 19);
        if (kind === 1) { // 고리 모양
          const ang = (i / n) * Math.PI * 2; V.set(Math.cos(ang), rnd(-0.1, 0.1), Math.sin(ang)).multiplyScalar(17);
        } else V.set(Math.cos(a) * r, u, Math.sin(a) * r).multiplyScalar(sp);
        const c = new THREE.Color().setHSL((hues[i % (kind === 1 ? 2 : 3)] + rnd(-0.03, 0.03) + 1) % 1, 1, rnd(0.55, 0.68));
        glow.spawn(center, V, { color: c, size: rnd(1.3, 2.1), life: rnd(1.6, 2.4), gravity: 4.2, drag: 1.5, alpha: 1 });
      }
      for (let i = 0; i < 30; i++) { // 반짝이 꼬리
        V.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(rnd(2, 8));
        glow.spawn(center, V, { color: new THREE.Color(1, 0.95, 0.8), size: 0.9, life: rnd(0.6, 1.4), gravity: 3, drag: 1.2, alpha: 1 });
      }
    },
    // 모양 불꽃: points = [{x,y,c?}] (-1~1), facingYaw = 모양이 바라볼 방향(카메라 쪽)
    explodeShape(center, color, points, facingYaw, speed = 20) {
      const base = new THREE.Color().setHSL(Math.random(), 1, 0.62);
      const remap = new Map();
      const cs = Math.cos(facingYaw), sn = Math.sin(facingYaw);
      for (const p of points) {
        const lx = p.x * speed, ly = p.y * speed, lz = rnd(-0.5, 0.5);
        V.set(lx * cs + lz * sn, ly, -lx * sn + lz * cs);
        if (p.c != null && !remap.has(p.c)) remap.set(p.c, new THREE.Color().setHSL(Math.random(), 1, 0.62));
        const c = p.c != null ? remap.get(p.c) : base.clone().offsetHSL(rnd(-0.02, 0.02), 0, rnd(-0.03, 0.08));
        glow.spawn(center, V, { color: c, size: rnd(1.5, 2.0), life: rnd(2.2, 2.7), gravity: 1.2, drag: 1.45, alpha: 1 });
      }
      for (let i = 0; i < 24; i++) {
        V.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(rnd(2, 6));
        glow.spawn(center, V, { color: new THREE.Color(1, 0.95, 0.8), size: 0.8, life: rnd(0.6, 1.2), gravity: 2, drag: 1.2, alpha: 1 });
      }
    },
    // 스파클러: 흔드는 궤적(잔상)과 튀는 불똥
    trail(pos, color, size = 0.22, life = 0.7) {
      V.set(rnd(-0.1, 0.1), rnd(-0.05, 0.15), rnd(-0.1, 0.1));
      glow.spawn(pos, V, { color, size, life, gravity: 0.3, drag: 2, alpha: 1 });
    },
    sparkBurst(pos, n = 3) {
      for (let i = 0; i < n; i++) {
        V.set(rnd(-1, 1), rnd(-0.2, 1.4), rnd(-1, 1)).multiplyScalar(rnd(1.5, 3.2));
        glow.spawn(pos, V, { color: new THREE.Color(1, rnd(0.8, 1), rnd(0.5, 0.85)), size: rnd(0.06, 0.12), life: rnd(0.25, 0.55), gravity: 5, drag: 1.2, alpha: 1 });
      }
    },
    rocketTrail(pos) {
      V.set(rnd(-0.4, 0.4), rnd(-1.5, -0.5), rnd(-0.4, 0.4));
      glow.spawn(pos, V, { color: new THREE.Color(1, 0.75, 0.35), size: 0.9, life: rnd(0.4, 0.8), gravity: 1, drag: 1, alpha: 0.9 });
    }
  };
  return fx;
}
