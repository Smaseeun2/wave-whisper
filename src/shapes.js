// 불꽃놀이 모양: 2D 점 목록(-1~1)으로 만들고, 같은 점으로 아이콘도 그린다.
const TAU = Math.PI * 2;

export const SHAPES = [
  { id: 'sphere', label: '동그란 불꽃' },
  { id: 'heart', label: '하트' },
  { id: 'star', label: '별' },
  { id: 'smile', label: '스마일' },
  { id: 'saturn', label: '토성' },
  { id: 'fish', label: '물고기' },
  { id: 'shell', label: '조개' },
  { id: 'random', label: '랜덤' }
];

const line = (a, b, n, c) => Array.from({ length: n }, (_, i) => ({ x: a[0] + (b[0] - a[0]) * i / n, y: a[1] + (b[1] - a[1]) * i / n, c }));

export function genPoints(id) {
  const P = [];
  if (id === 'heart') {
    for (let i = 0; i < 110; i++) {
      const t = i / 110 * TAU;
      P.push({ x: 16 * Math.pow(Math.sin(t), 3) / 17, y: (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.05 });
    }
  } else if (id === 'star') {
    const v = [];
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.42 : 1, a = -Math.PI / 2 + i / 10 * TAU; v.push([Math.cos(a) * r, -Math.sin(a) * r]); }
    for (let i = 0; i < 10; i++) P.push(...line(v[i], v[(i + 1) % 10], 11));
  } else if (id === 'smile') {
    for (let i = 0; i < 64; i++) { const t = i / 64 * TAU; P.push({ x: Math.cos(t), y: Math.sin(t), c: 0xffd84a }); }
    for (const sx of [-0.36, 0.36]) for (let i = 0; i < 7; i++) { const t = i / 7 * TAU; P.push({ x: sx + Math.cos(t) * 0.07, y: 0.32 + Math.sin(t) * 0.1, c: 0xff8a3a }); }
    for (let i = 0; i <= 26; i++) { const t = Math.PI * (1.12 + 0.76 * i / 26); P.push({ x: Math.cos(t) * 0.58, y: Math.sin(t) * 0.58 + 0.05, c: 0xff8a3a }); }
  } else if (id === 'saturn') {
    for (let i = 0; i < 46; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 0.52; P.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, c: 0xffc24a }); }
    const tilt = 0.4;
    for (let i = 0; i < 84; i++) {
      const t = i / 84 * TAU, x = Math.cos(t) * 1.0, y = Math.sin(t) * 0.27;
      // 앞쪽 고리가 행성을 가리지 않게 뒤쪽 일부만 약하게
      P.push({ x: x * Math.cos(tilt) - y * Math.sin(tilt), y: x * Math.sin(tilt) + y * Math.cos(tilt), c: 0x6fe3ff });
    }
  } else if (id === 'fish') {
    for (let i = 0; i < 70; i++) { const t = i / 70 * TAU; P.push({ x: -0.2 + Math.cos(t) * 0.72, y: Math.sin(t) * 0.4, c: 0x4cc9f0 }); }
    const tail = [[0.46, 0.0], [0.98, 0.42], [0.98, -0.42]];
    for (let i = 0; i < 3; i++) P.push(...line(tail[i], tail[(i + 1) % 3], 9, 0xff9f1c));
    for (let i = 0; i < 6; i++) { const t = i / 6 * TAU; P.push({ x: -0.62 + Math.cos(t) * 0.05, y: 0.1 + Math.sin(t) * 0.05, c: 0xffffff }); }
    for (let i = 0; i < 4; i++) P.push({ x: -0.15 + i * 0.12, y: -0.05 + (i % 2) * 0.1, c: 0x9be7ff });
  } else if (id === 'shell') {
    // 부채꼴 가리비: 물결 모양 가장자리 + 방사형 줄무늬 + 아래 꼭지(경첩)
    const hx = 0, hy = -0.55, R = 1.08, a0 = Math.PI * 0.12, a1 = Math.PI * 0.88, N = 7;
    const edge = (th) => { const k = (th - a0) / (a1 - a0); return R * (0.94 + 0.06 * Math.abs(Math.sin(k * N * Math.PI))); };
    const ptAt = (th, f = 1) => [hx + Math.cos(th) * edge(th) * f, hy + Math.sin(th) * edge(th) * f];
    for (let i = 0; i <= 84; i++) { const th = a0 + (a1 - a0) * i / 84, p = ptAt(th); P.push({ x: p[0], y: p[1], c: 0xffe3b3 }); }
    P.push(...line([hx, hy], ptAt(a0), 8, 0xffe3b3), ...line([hx, hy], ptAt(a1), 8, 0xffe3b3));
    for (let i = 0; i <= N; i++) { const th = a0 + (a1 - a0) * i / N; P.push(...line([hx, hy], ptAt(th, 0.93), 9, 0xffe3b3)); }
    for (let i = 0; i < 9; i++) P.push({ x: -0.2 + i * 0.05, y: hy - 0.07, c: 0xffe3b3 });
  }
  return P;
}

// 아이콘(캔버스): 불꽃 점들을 빛나는 점으로 그림
export function iconCanvas(id, size = 128, bg = '#0b1530') {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, size, size, size * 0.18); g.fill(); }
  let pts, cols = null;
  if (id === 'sphere' || id === 'random') {
    pts = []; const n = id === 'random' ? 0 : 70;
    for (let i = 0; i < n; i++) { const a = i * 2.399, r = Math.sqrt((i + 0.5) / n); pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, c: [0xff4d6d, 0xffd166, 0x4cc9f0, 0x06d6a0, 0xc77dff][i % 5] }); }
    if (id === 'random') {
      g.fillStyle = '#ffd166'; g.font = `bold ${size * 0.62}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('?', size / 2, size / 2 + size * 0.03); g.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.arc(size / 2 + Math.cos(a) * size * 0.4, size / 2 + Math.sin(a) * size * 0.4, size * 0.025, 0, TAU); g.fill(); }
    }
  } else pts = genPoints(id);
  for (const p of pts || []) {
    const col = p.c != null ? '#' + p.c.toString(16).padStart(6, '0') : '#ff7aa8';
    const x = size / 2 + p.x * size * 0.36, y = size / 2 - p.y * size * 0.36;
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = size * 0.05;
    g.beginPath(); g.arc(x, y, size * 0.028, 0, TAU); g.fill();
  }
  return c;
}
