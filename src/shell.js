// 가리비 모양 조개: 방사형 줄무늬 + 물결 가장자리 + 경첩 귀. 위·아래 두 껍데기가 뒤쪽에서 열려요.
import * as THREE from 'three';

const R = 0.2, SPAN = 1.05, NR = 9, NP = 28, RIBS = 7;
let valveGeo = null;
function valveGeometry() {
  if (valveGeo) return valveGeo;
  const pos = [], col = [], idx = [];
  const c0 = new THREE.Color(0xf6c9c0), c1 = new THREE.Color(0xe79aa6), c2 = new THREE.Color(0xfff0e6), tmp = new THREE.Color();
  for (let i = 0; i <= NR; i++) {
    for (let j = 0; j <= NP; j++) {
      const u = i / NR, v = j / NP, phi = (v - 0.5) * 2 * SPAN;
      const rib = Math.cos(v * Math.PI * 2 * RIBS * 0.5);               // -1..1 (골)
      const edge = 1 - 0.05 * (1 - rib) * 0.5;                          // 가장자리 물결
      const r = R * u * edge;
      const y = 0.085 * 4 * u * (1 - u * 0.92) * (0.55 + 0.45 * u) * (1 - Math.abs(phi) / (SPAN * 2.4)) + 0.011 * rib * Math.min(1, u * 1.6);
      pos.push(Math.sin(phi) * r, Math.max(0, y), Math.cos(phi) * r);
      const band = 0.5 + 0.5 * Math.sin(u * 26);                         // 나이테 띠
      tmp.copy(c0).lerp(c1, (1 - (rib * 0.5 + 0.5)) * 0.55 + band * 0.12).lerp(c2, u < 0.12 ? 0.6 : 0);
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NP; j++) {
    const a = i * (NP + 1) + j, b = a + 1, c = a + NP + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  valveGeo = g; return g;
}

export function makeShell() {
  const g = new THREE.Group();
  const geo = valveGeometry();
  const outer = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide, flatShading: false });
  const inner = new THREE.MeshStandardMaterial({ color: 0xfff1ee, roughness: 0.25, side: THREE.DoubleSide });
  const ZC = -R * 0.5;                                                   // 껍데기 중심이 원점에 오도록
  const bottom = new THREE.Group(); bottom.position.z = ZC;
  const bm = new THREE.Mesh(geo, outer); bm.scale.y = -1; bottom.add(bm);
  const bIn = new THREE.Mesh(new THREE.CircleGeometry(R * 0.9, 20, Math.PI / 2 - SPAN, SPAN * 2), inner); bIn.rotation.x = -Math.PI / 2; bIn.position.y = -0.004; bottom.add(bIn);
  const lid = new THREE.Group(); lid.position.z = ZC; lid.position.y = 0.006;                    // 경첩은 뒤쪽(-z)
  lid.add(new THREE.Mesh(geo, outer));
  // 경첩 귀 (양쪽 작은 날개)
  const earMat = new THREE.MeshStandardMaterial({ color: 0xeab0ae, roughness: 0.5 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.045), earMat); e.position.set(s * 0.06, 0.0, 0.012); bottom.add(e); }
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, emissive: 0x666666 }));
  pearl.position.set(0, 0.03, 0); pearl.visible = false;
  const slip = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.07), new THREE.MeshBasicMaterial({ color: 0xfff6d6, side: THREE.DoubleSide }));
  slip.rotation.x = -Math.PI / 2; slip.position.set(0, 0.1, 0.02); slip.visible = false;
  g.add(bottom, lid, pearl, slip);
  g.userData = { lid, pearl, slip, open: 0, opened: false };
  return g;
}
