// 수달 해수욕장 서버: 정적 파일 + 접속자 위치 동기화(WebSocket /ws)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8081;
const CAP = 30;            // 한 채널(같은 서버 인스턴스)에 최대 30명 — 차면 같은 낮/밤 서버의 다음 채널이 자동으로 열려요
const MAX_TOTAL = 1500;     // 서버 전체 동시 접속 상한
const AOI_IN = 80, AOI_OUT = 105, MAX_SEND = 24;   // 가까운 사람(80m 안)만, 최대 24명까지 전송 (떠날 땐 105m 까지 유지)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const BLOCK = new Set(['server.js', 'package.json', 'package-lock.json', 'render.yaml', 'README.md']);

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/api/rooms') { const cnt = (k) => channels[k].reduce((a, R) => a + R.players.size, 0); res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ day: cnt('day'), night: cnt('night'), channels: { day: channels.day.length, night: channels.night.length } })); return; }
  if (p === '/healthz') { res.writeHead(200); res.end('ok'); return; }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(ROOT, p));
  const rel = path.relative(ROOT, file);
  if (rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep)[0] === 'node_modules' || rel.split(path.sep)[0] === 'tools' || BLOCK.has(rel)) { res.writeHead(404); res.end('not found'); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
// 서버(방)는 두 개: 낮 서버 / 밤 서버. 각 방은 접속자·보트·배구·캠프파이어 상태를 따로 가져요.
let totalConn = 0;
const mkRoom = (kind, idx) => ({ kind, idx, players: new Map(), clients: new Set(), nextId: 1, vball: null, boat: null, fire: { lit: false, n: 0 }, strokes: [] });
const channels = { day: [mkRoom('day', 0)], night: [mkRoom('night', 0)] };
const allRooms = () => [...channels.day, ...channels.night];
const pickRoom = (kind) => {   // 가장 앞 채널부터 채워요
  for (const R of channels[kind]) if (R.players.size < CAP) return R;
  if (totalConn >= MAX_TOTAL) return null;
  const R = mkRoom(kind, channels[kind].length); channels[kind].push(R); return R;
};
// 비어 버린 뒤쪽 채널은 정리해요 (맨 앞 채널은 항상 유지)
setInterval(() => { for (const k of ['day', 'night']) { const a = channels[k]; while (a.length > 1 && a[a.length - 1].players.size === 0) a.pop(); } }, 30000);
const ACC = new Set(['hat', 'sunglasses', 'lei', 'vest', 'helmet', 'glowband', 'glowstick', 'glowglass', 'cape']);
const VST = new Set(['serve', 'rally', 'over']);
const PHASES = new Set(['lobby', 'count', 'run', 'return', 'dock']);
const arr = (a, n, lo, hi) => (Array.isArray(a) ? a.slice(0, n).map((v) => num(v, lo, hi)) : []);
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);

wss.on('connection', (ws, req) => {
  const q = new URL(req.url || '/ws', 'http://x').searchParams.get('room');
  const R = pickRoom(q === 'night' ? 'night' : 'day');
  if (!R) { ws.close(1013, 'full'); return; }
  ws.room = R;
  const { players } = R;
  const id = R.nextId++;
  ws.id = id; ws.alive = true; ws.vis = new Set(); totalConn++;
  players.set(id, null); R.clients.add(ws);
  ws.send(JSON.stringify({ t: 'hi', id, ch: R.idx }));
  if (R.strokes.length) ws.send(JSON.stringify({ t: 'dh', s: R.strokes.map((q) => [q.id, q.pts]) }));
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data) => {
    let m; try { m = JSON.parse(data.toString()); } catch { return; }
    if (m && m.t === 'v') {   // 비치발리볼 상태
      const v = m.v;
      if (!v) { if (R.vball && R.vball.owner === id) R.vball = null; return; }
      if (R.vball && R.vball.owner !== id) return;
      if (!VST.has(v.st)) return;
      R.vball = { owner: id, st: v.st, lh: v.lh ? 1 : 0, ra: num(v.ra, 0, 9999) | 0, sd: v.sd < 0 ? -1 : 1, bi: num(v.bi, 0, 50) | 0, b: arr(v.b, 3, -500, 500), v: arr(v.v, 3, -100, 100), o: arr(v.o, 2, -500, 500), sc: arr(v.sc, 3, 0, 99) };
      return;
    }
    if (m && m.t === 'vh') {   // 같이 하는 친구의 공 치기 → 게임 연 사람에게
      if (!R.vball || R.vball.owner === id) return;
      for (const c of R.clients) if (c.id === R.vball.owner && c.readyState === 1) c.send(JSON.stringify({ t: 'vh', from: id }));
      return;
    }
    if (m && m.t === 'd') {   // 모래 그림: 같은 서버의 다른 접속자에게 그대로 전달
      const out = { t: 'd', id, e: String(m.e).slice(0, 1) };
      if (m.e === 'b') { out.x = num(m.x, -200, 200); out.z = num(m.z, -200, 200); }
      else if (m.e === 'a' && Array.isArray(m.p)) out.p = m.p.slice(0, 80).map((v) => num(v, -200, 200));
      else if (m.e !== 'e' && m.e !== 'r') return;
      // 최근 그림을 기억해 뒀다가 늦게 들어온 사람에게도 보여줘요 (선마다 최대 400점, 방 전체 60개, 70초)
      const now = Date.now(), st = R.strokes;
      while (st.length && now - st[0].t > 70000) st.shift();
      if (m.e === 'b') { st.push({ id, t: now, pts: [out.x, out.z] }); if (st.length > 60) st.shift(); }
      else if (m.e === 'a') { for (let i = st.length - 1; i >= 0; i--) if (st[i].id === id) { if (st[i].pts.length < 800) st[i].pts.push(...out.p); st[i].t = now; break; } }
      const msg = JSON.stringify(out);
      for (const c of R.clients) if (c.id !== id && c.readyState === 1) c.send(msg);
      return;
    }
    if (m && m.t === 'fw') {   // 불꽃놀이: 같은 방 사람들에게도 똑같이 터뜨려 줘요
      const out = JSON.stringify({ t: 'fw', shape: String(m.shape || 'sphere').slice(0, 12), twin: m.twin ? 1 : 0 });
      for (const c of R.clients) if (c.id !== id && c.readyState === 1) c.send(out);
      return;
    }
    if (m && m.t === 'f') { const lit = !!m.lit; if (lit !== R.fire.lit) R.fire = { lit, n: R.fire.n + 1 }; return; }
    if (m && m.t === 'b') {   // 바나나보트 상태
      const b = m.b;
      if (!b || b.ph === 'idle') { if (R.boat && R.boat.owner === id) R.boat = null; return; }
      if (R.boat && R.boat.owner !== id) return;
      if (!PHASES.has(b.ph)) return;
      R.boat = {
        owner: id, ph: b.ph, cd: num(b.cd, 0, 10), N: num(b.N, 0, 5) | 0, cn: num(b.cn, 0, 1e6) | 0, bc: num(b.bc, 0, 1e6) | 0, st: b.st ? 1 : 0, bn: b.bn ? 1 : 0,
        B: arr(b.B, 6, -1000, 1000), M: arr(b.M, 5, -1000, 1000),
        r: (Array.isArray(b.r) ? b.r.slice(0, 5) : []).map((x) => arr(x, 4, -1, 1e6))
      };
      return;
    }
    if (!m || m.t !== 's') return;
    players.set(id, {
      id,
      n: String(m.n ?? '').slice(0, 16),
      f: num(m.f, 0, 0xffffff) | 0,
      x: num(m.x, -400, 400), y: num(m.y, -5, 30), z: num(m.z, -400, 400),
      r: num(m.r, -10, 10),
      m: String(m.m ?? 'idle').slice(0, 10),
      s: num(m.s, 0, 10),
      tb: m.tb ? 1 : 0,
      e: Array.isArray(m.e) ? [num(m.e[0], 0, 3) | 0, num(m.e[1], 0, 1), num(m.e[2], 0, 2) | 0] : 0,
      c: Array.isArray(m.c) ? [num(m.c[0], 0, 6) | 0, num(m.c[1], 0, 1)] : 0,
      bj: m.bj ? 1 : 0, br: m.br ? 1 : 0, bo: m.bo ? 1 : 0,
      md: m.md ? 1 : 0, sc: m.sc ? 1 : 0, hd: num(m.hd, 0, 12) | 0, hs: num(m.hs, -200, 200) | 0, fn: typeof m.fn === 'string' ? m.fn.slice(0, 8) : '', fk: num(m.fk, 0, 6) | 0, sy: typeof m.sy === 'string' ? m.sy.slice(0, 24) : '', rs: num(m.rs, 0, 2) | 0, sh: num(m.sh, 0, 3) | 0,
      gl: Array.isArray(m.gl) ? [num(m.gl[0], -400, 400), num(m.gl[1], -5, 60), num(m.gl[2], -400, 400), num(m.gl[3], -10, 10), num(m.gl[4], 0, 5) | 0] : 0,
      ac: Array.isArray(m.ac) ? m.ac.filter((x) => ACC.has(x)).slice(0, 6) : [],
      mt: Array.isArray(m.mt) ? [num(m.mt[0], 0, 2) | 0, num(m.mt[1], -200, 200), num(m.mt[2], -200, 200)] : 0
    });
  });
  let leftDone = false;
  const gone = () => { if (leftDone) return; leftDone = true; totalConn--; R.clients.delete(ws); players.delete(id); if (R.boat && R.boat.owner === id) R.boat = null; if (R.vball && R.vball.owner === id) R.vball = null; };
  ws.on('close', gone);
  ws.on('error', gone);
});

// 20Hz 로 각 채널 접속자에게 상태 전송. 사람마다 JSON 은 한 번만 만들고, 받는 사람 기준으로 가까운 사람(최대 24명)만 보내요.
setInterval(() => {
  for (const R of allRooms()) {
    if (!R.clients.size) continue;
    const list = [];
    for (const v of R.players.values()) if (v) { v.j = JSON.stringify(v); list.push(v); }
    const total = R.players.size;
    const tail = ',"b":' + JSON.stringify(R.boat) + ',"v":' + JSON.stringify(R.vball) + ',"f":' + JSON.stringify(R.fire) + '}';
    for (const ws of R.clients) {
      if (ws.readyState !== 1) continue;
      const me = R.players.get(ws.id);
      let pick;
      if (list.length <= MAX_SEND + 1 && !me) pick = list;
      else {
        const cand = [];
        for (const v of list) {
          if (v.id === ws.id) continue;
          const d2 = me ? (v.x - me.x) ** 2 + (v.z - me.z) ** 2 : 0;
          const lim = ws.vis.has(v.id) ? AOI_OUT : AOI_IN;
          if (v.bj || d2 < lim * lim) cand.push([d2, v]);
        }
        if (cand.length > MAX_SEND) { cand.sort((a, b) => a[0] - b[0]); cand.length = MAX_SEND; }
        pick = cand.map((c) => c[1]);
        ws.vis = new Set(pick.map((v) => v.id));
      }
      ws.send('{"t":"w","n":' + total + ',"p":[' + pick.map((v) => v.j).join(',') + ']' + tail);
    }
  }
}, 50);

// 별똥별: 밤 서버에서 서버가 정한 시각·하늘 위치로 모두에게 똑같이 떨어뜨려요
setInterval(() => {
  const now = Date.now();
  for (const R of channels.night) {
  if (!R.players.size) continue;
  if (!R.nextMeteor) R.nextMeteor = now + 15000;
  if (now < R.nextMeteor) continue;
  R.nextMeteor = now + 25000 + Math.random() * 40000;
  const msg = JSON.stringify({ t: 'm', az: +(Math.random() * Math.PI * 2).toFixed(3), el: +(0.45 + Math.random() * 0.8).toFixed(3), da: +((Math.random() < 0.5 ? -1 : 1) * (0.1 + Math.random() * 0.08)).toFixed(3), de: +(0.12 + Math.random() * 0.1).toFixed(3) });
  for (const ws of R.clients) if (ws.readyState === 1) ws.send(msg);
  }
}, 1000);

// 끊긴 연결 정리
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { const R = ws.room; R.clients.delete(ws); R.players.delete(ws.id); if (R.boat && R.boat.owner === ws.id) R.boat = null; if (R.vball && R.vball.owner === ws.id) R.vball = null; ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
}, 20000);

server.listen(PORT, () => console.log(`수달 해수욕장 http://localhost:${PORT}`));
