// 수달 해수욕장 서버: 정적 파일 + 접속자 위치 동기화(WebSocket /ws)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8081;
const MAX_PLAYERS = 40;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const BLOCK = new Set(['server.js', 'package.json', 'package-lock.json', 'render.yaml', 'README.md']);

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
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
const players = new Map();   // id → 상태
let nextId = 1;
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);

wss.on('connection', (ws) => {
  if (players.size >= MAX_PLAYERS) { ws.close(1013, 'full'); return; }
  const id = nextId++;
  ws.id = id; ws.alive = true;
  players.set(id, null);
  ws.send(JSON.stringify({ t: 'hi', id }));
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data) => {
    let m; try { m = JSON.parse(data.toString()); } catch { return; }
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
      e: Array.isArray(m.e) ? [num(m.e[0], 0, 3) | 0, num(m.e[1], 0, 1)] : 0,
      c: Array.isArray(m.c) ? [num(m.c[0], 0, 6) | 0, num(m.c[1], 0, 1)] : 0
    });
  });
  ws.on('close', () => { players.delete(id); });
  ws.on('error', () => { players.delete(id); });
});

// 10Hz 로 모두에게 전체 상태 전송 (자기 자신 제외는 클라이언트가 id 로 처리)
setInterval(() => {
  const list = [...players.values()].filter(Boolean);
  const msg = JSON.stringify({ t: 'w', p: list });
  for (const ws of wss.clients) if (ws.readyState === 1) ws.send(msg);
}, 100);

// 끊긴 연결 정리
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { players.delete(ws.id); ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
}, 20000);

server.listen(PORT, () => console.log(`수달 해수욕장 http://localhost:${PORT}`));
