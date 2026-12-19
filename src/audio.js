// 전부 WebAudio 로 합성하는 소리: 파도(거리별 볼륨), 모래 발소리, 물 첨벙, 공, 응원, 불꽃놀이, 모닥불, 어쿠스틱 기타
let ctx = null, master = null, noiseBuf = null, brownBuf = null;
let muted = false;
let blowWind = null;
const ocean = {};
const amb = {};

function makeBuffers() {
  const sr = ctx.sampleRate;
  noiseBuf = ctx.createBuffer(1, sr * 2, sr);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // 갈색 잡음(낮고 묵직함) — 반복 이음새 없이 4초
  brownBuf = ctx.createBuffer(1, sr * 4, sr);
  const b = brownBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < b.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
  // 처음/끝을 이어 붙여 루프가 매끄럽게
  const f = Math.floor(sr * 0.3);
  for (let i = 0; i < f; i++) { const k = i / f; b[b.length - f + i] = b[b.length - f + i] * (1 - k) + b[i] * k; }
}

function loopSource(buf) {
  const s = ctx.createBufferSource();
  s.buffer = buf; s.loop = true;
  s.start(0, Math.random() * 1.5);
  return s;
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9 * masterVol;
  master.connect(ctx.destination);
  makeBuffers();

  // ── 파도: 낮은 울림(rumble) + 부서지는 거품(hiss) ──
  ocean.out = ctx.createGain(); ocean.out.gain.value = 0; ocean.out.connect(master);
  ocean.lp = ctx.createBiquadFilter(); ocean.lp.type = 'lowpass'; ocean.lp.frequency.value = 18000; ocean.lp.connect(ocean.out);
  ocean.rumble = ctx.createGain(); ocean.rumble.gain.value = 0.5;
  const rb = ctx.createBiquadFilter(); rb.type = 'lowpass'; rb.frequency.value = 420;
  loopSource(brownBuf).connect(rb).connect(ocean.rumble).connect(ocean.lp);
  ocean.hiss = ctx.createGain(); ocean.hiss.gain.value = 0;
  const hb = ctx.createBiquadFilter(); hb.type = 'bandpass'; hb.frequency.value = 2400; hb.Q.value = 0.5;
  loopSource(noiseBuf).connect(hb).connect(ocean.hiss).connect(ocean.lp);
  ocean.hiss2 = ctx.createGain(); ocean.hiss2.gain.value = 0;
  const hb2 = ctx.createBiquadFilter(); hb2.type = 'highpass'; hb2.frequency.value = 3500;
  loopSource(noiseBuf).connect(hb2).connect(ocean.hiss2).connect(ocean.lp);
}

export function resumeAudio() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
let masterVol = 1;
export function setMasterVolume(v) { masterVol = Math.max(0, v); if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9 * masterVol, ctx.currentTime, 0.05); }
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.9 * masterVol, ctx.currentTime, 0.05); }
export function isMuted() { return muted; }

// 매 프레임: proximity 0(내륙 멀리)~1(물가), underwater 여부, 시간, 밤 정도
let waveVol = 1;
export function setWaveVolume(v) { waveVol = Math.max(0, v); }
export function updateAmbience({ proximity, underwater, time, night }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  // 기본 파도 소리는 항상 들리고(0.22), 바다에 가까울수록 커집니다.
  const vol = 0.22 + 0.78 * Math.pow(proximity, 1.3);
  const swell = 0.62 + 0.25 * Math.sin(time * 0.62) + 0.13 * Math.sin(time * 0.27 + 1.3);
  const crash = Math.pow(Math.max(0, Math.sin(time * 0.62 - 0.4)), 3);   // 파도가 부서지는 순간
  ocean.out.gain.setTargetAtTime(vol * 0.3 * waveVol, t, 0.15);
  ocean.rumble.gain.setTargetAtTime(0.35 + 0.65 * swell, t, 0.2);
  ocean.hiss.gain.setTargetAtTime((0.05 + 0.2 * crash) * (0.4 + 0.6 * proximity), t, 0.08);
  ocean.hiss2.gain.setTargetAtTime((0.02 + 0.07 * crash) * proximity, t, 0.08);
  ocean.lp.frequency.setTargetAtTime(underwater ? 380 : 18000, t, 0.08);
}

// ── 짧은 소리 도우미 ──
function noiseHit({ dur = 0.1, type = 'bandpass', freq = 2000, q = 0.8, vol = 0.3, attack = 0.004, pan = 0, rate = 1, freqEnd, buf }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = buf || noiseBuf;
  s.playbackRate.value = rate;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g);
  let out = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
  out.connect(master);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
}
function tone({ freq = 440, freqEnd, dur = 0.2, vol = 0.1, type = 'sine', delay = 0, attack = 0.01 }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

// 모터보트 엔진: 톱니파 + 저역 잡음 루프 (level 0 이면 꺼짐, speed 는 m/s)
const motor = { on: false };
function motorUpdate(level, speed) {
  if (!ctx) return;
  if (!motor.on) {
    if (level <= 0) return;
    motor.on = true;
    motor.out = ctx.createGain(); motor.out.gain.value = 0; motor.out.connect(master);
    motor.lp = ctx.createBiquadFilter(); motor.lp.type = 'lowpass'; motor.lp.frequency.value = 500; motor.lp.connect(motor.out);
    motor.o1 = ctx.createOscillator(); motor.o1.type = 'sawtooth'; motor.o1.frequency.value = 55;
    motor.o2 = ctx.createOscillator(); motor.o2.type = 'square'; motor.o2.frequency.value = 27.5;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    motor.o1.connect(motor.lp); motor.o2.connect(g2).connect(motor.lp);
    motor.o1.start(); motor.o2.start();
    motor.nz = ctx.createGain(); motor.nz.gain.value = 0;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.6;
    loopSource(noiseBuf).connect(nf).connect(motor.nz).connect(motor.out);
  }
  const t = ctx.currentTime, k = Math.min(1, speed / 16);
  motor.o1.frequency.setTargetAtTime(52 + 78 * k, t, 0.15);
  motor.o2.frequency.setTargetAtTime(26 + 39 * k, t, 0.15);
  motor.lp.frequency.setTargetAtTime(380 + 900 * k, t, 0.2);
  motor.nz.gain.setTargetAtTime(0.04 + 0.12 * k, t, 0.2);
  motor.out.gain.setTargetAtTime(muted || level <= 0 ? 0 : (0.09 + 0.08 * k) * level, t, 0.25);
  if (level <= 0 && motor.out.gain.value < 0.002) { motor.o1.stop(); motor.o2.stop(); motor.on = false; }
}

export const sfx = {
  // 후루룩: 올라가는 대역 잡음 + 떨림
  slurp() { noiseHit({ dur: 0.75, type: 'bandpass', freq: 600, freqEnd: 2600, q: 2.2, vol: 0.22, attack: 0.06 }); noiseHit({ dur: 0.4, type: 'bandpass', freq: 1500, freqEnd: 900, q: 3, vol: 0.12, attack: 0.02 }); tone({ freq: 900, freqEnd: 1500, dur: 0.5, vol: 0.02, type: 'sine', delay: 0.05 }); },
  // 꿀꺽꿀꺽: 낮게 떨어지는 소리 3번
  gulp() { [0, 0.28, 0.56].forEach((d) => { tone({ freq: 260, freqEnd: 110, dur: 0.17, vol: 0.2, type: 'sine', delay: d, attack: 0.01 }); noiseHit({ dur: 0.09, type: 'lowpass', freq: 500, vol: 0.12, buf: brownBuf }); }); },
  // 캬~: 숨 섞인 소리가 올라갔다 내려감
  kah() { tone({ freq: 330, freqEnd: 250, dur: 0.6, vol: 0.09, type: 'sawtooth', attack: 0.05 }); noiseHit({ dur: 0.55, type: 'bandpass', freq: 1400, q: 0.9, vol: 0.1, attack: 0.05 }); },
  motor(level, speed) { motorUpdate(level, speed); },
  // 모래를 밟는 소리: 바삭 + 사각
  stepSand(vol = 1) {
    noiseHit({ dur: 0.11, type: 'bandpass', freq: 2600 + Math.random() * 900, q: 0.7, vol: 0.096 * vol, rate: 0.8 + Math.random() * 0.4 });
    noiseHit({ dur: 0.07, type: 'lowpass', freq: 500, q: 0.5, vol: 0.072 * vol, attack: 0.003, buf: brownBuf });
  },
  stepWet(vol = 1) {
    noiseHit({ dur: 0.16, type: 'bandpass', freq: 1400, q: 0.6, vol: 0.084 * vol, rate: 0.7 + Math.random() * 0.3 });
    noiseHit({ dur: 0.1, type: 'lowpass', freq: 350, q: 0.5, vol: 0.072 * vol, buf: brownBuf });
  },
  stepWood(vol = 1) {
    noiseHit({ dur: 0.06, type: 'lowpass', freq: 700, q: 1, vol: 0.12 * vol, attack: 0.002, buf: brownBuf });
    tone({ freq: 150 + Math.random() * 30, freqEnd: 90, dur: 0.09, vol: 0.054 * vol, type: 'triangle' });
  },
  stepWater(vol = 1) {
    noiseHit({ dur: 0.28, type: 'bandpass', freq: 900, freqEnd: 2200, q: 0.9, vol: 0.12 * vol, attack: 0.02 });
  },
  whistle() { tone({ freq: 2500, freqEnd: 2700, dur: 0.16, vol: 0.05, type: 'square' }); tone({ freq: 2500, freqEnd: 2750, dur: 0.28, vol: 0.05, type: 'square', delay: 0.22 }); },
  jump() { noiseHit({ dur: 0.08, type: 'lowpass', freq: 600, vol: 0.12, buf: brownBuf }); tone({ freq: 300, freqEnd: 520, dur: 0.12, vol: 0.04, type: 'sine' }); },
  land(sand = true) { noiseHit({ dur: 0.14, type: sand ? 'lowpass' : 'bandpass', freq: sand ? 700 : 1200, vol: 0.28, buf: brownBuf }); },
  trip() {
    noiseHit({ dur: 0.35, type: 'lowpass', freq: 900, vol: 0.4, attack: 0.01, buf: brownBuf });
    noiseHit({ dur: 0.25, type: 'bandpass', freq: 2000, q: 0.6, vol: 0.18 });
    tone({ freq: 520, freqEnd: 180, dur: 0.3, vol: 0.07, type: 'triangle' });   // "으앗!"
  },
  splash(vol = 1) {
    noiseHit({ dur: 0.55, type: 'bandpass', freq: 700, freqEnd: 2800, q: 0.7, vol: 0.34 * vol, attack: 0.03 });
    noiseHit({ dur: 0.4, type: 'highpass', freq: 3000, vol: 0.12 * vol, attack: 0.02 });
  },
  bounce(vol = 1) { tone({ freq: 150, freqEnd: 70, dur: 0.16, vol: 0.28 * vol, type: 'sine', attack: 0.004 }); noiseHit({ dur: 0.06, type: 'lowpass', freq: 600, vol: 0.12 * vol, buf: brownBuf }); },
  hit(vol = 1) { tone({ freq: 210, freqEnd: 95, dur: 0.14, vol: 0.35 * vol, type: 'sine', attack: 0.003 }); noiseHit({ dur: 0.07, type: 'bandpass', freq: 1800, vol: 0.2 * vol }); },
  pickup() { tone({ freq: 520, freqEnd: 780, dur: 0.12, vol: 0.07, type: 'sine' }); },
  ding() { tone({ freq: 880, dur: 0.5, vol: 0.09 }); tone({ freq: 1320, dur: 0.6, vol: 0.07, delay: 0.08 }); },
  // 꽃게에게 집혔을 때 "앗!"
  yelp() {
    tone({ freq: 620, freqEnd: 1250, dur: 0.16, vol: 0.1, type: 'triangle' });
    tone({ freq: 900, freqEnd: 520, dur: 0.22, vol: 0.08, type: 'triangle', delay: 0.14 });
    noiseHit({ dur: 0.08, type: 'bandpass', freq: 3000, q: 1, vol: 0.12 });
  },
  // 조개가 열리는 소리 / 스파클러 지글거림
  shell() { tone({ freq: 700, freqEnd: 1400, dur: 0.12, vol: 0.06, type: 'sine' }); tone({ freq: 1180, dur: 0.5, vol: 0.05, delay: 0.1 }); tone({ freq: 1760, dur: 0.6, vol: 0.04, delay: 0.2 }); },
  sparkle(v = 1) { noiseHit({ dur: 0.05, type: 'highpass', freq: 5200 + Math.random() * 2500, q: 0.6, vol: 0.05 * v }); },
  // 별똥별: 아주 작고 맑은 소리 (볼륨 5% 고정)
  meteor() {
    tone({ freq: 2637, freqEnd: 3520, dur: 0.6, vol: 0.025, type: 'sine', attack: 0.02 });
    tone({ freq: 3951, dur: 0.7, vol: 0.025, delay: 0.12, type: 'sine', attack: 0.02 });
  },
  // 슝! 서핑 대시: 바람을 가르는 소리
  whoosh() { noiseHit({ dur: 0.9, type: 'bandpass', freq: 3600, freqEnd: 500, q: 1.4, vol: 0.2, attack: 0.04 }); noiseHit({ dur: 0.5, type: 'highpass', freq: 6000, freqEnd: 2000, q: 0.5, vol: 0.09 }); tone({ freq: 180, freqEnd: 760, dur: 0.35, vol: 0.06, type: 'sawtooth' }); },
  // 낚아챘다! 줄이 팽팽해지는 소리 + 뾰롱
  hook() { noiseHit({ dur: 0.18, type: 'bandpass', freq: 2400, freqEnd: 5200, q: 3, vol: 0.12 }); tone({ freq: 520, freqEnd: 1040, dur: 0.14, vol: 0.09, type: 'square' }); tone({ freq: 1320, dur: 0.3, vol: 0.08, delay: 0.12, type: 'triangle' }); tone({ freq: 1760, dur: 0.4, vol: 0.06, delay: 0.2, type: 'sine' }); },
  // 바람 부는 소리: 누르고 있는 동안 계속 "후우—" 하는 바람 (살짝 세기가 일렁여요)
  windOn() {
    if (!ctx || muted || blowWind) return;
    const t = ctx.currentTime, s = loopSource(noiseBuf);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.45;
    const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 2600;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.18);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 3.1; lg.gain.value = 120; lfo.connect(lg).connect(f.frequency); lfo.start(t);
    s.connect(f).connect(f2).connect(g).connect(master);
    blowWind = { s, g, lfo };
  },
  windOff() {
    if (!ctx || !blowWind) return;
    const { s, g, lfo } = blowWind; blowWind = null; const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(g.gain.value, 0.0002), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    s.stop(t + 0.3); lfo.stop(t + 0.3);
  },
  // 보물 탐지음: 가까울수록 높고 빠르게 (c: 0~1)
  detect(c = 0) { tone({ freq: 420 + c * 900, dur: 0.09, vol: 0.05, type: 'triangle' }); },
  // 호루라기: 높은 음이 떨리며 "삐익—"
  whistle() {
    if (!ctx || muted) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(2850, t); o.frequency.linearRampToValueAtTime(3100, t + 0.5);
    lfo.frequency.value = 36; lg.gain.value = 180; lfo.connect(lg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.03); g.gain.setValueAtTime(0.16, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    o.connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + 0.65); lfo.stop(t + 0.65);
    noiseHit({ dur: 0.55, type: 'bandpass', freq: 3000, q: 1.2, vol: 0.05, attack: 0.03 });
  },
  hiss() { noiseHit({ dur: 0.3, type: 'highpass', freq: 3000, freqEnd: 6500, q: 0.7, vol: 0.14 }); },
  // 아쉬운 소리: 뿌~ 뿌~ 뿌우~ (내려가는 세 음)
  miss() { [[392, 349], [349, 311], [294, 196]].forEach(([f, e], i) => tone({ freq: f, freqEnd: e, dur: i === 2 ? 0.7 : 0.28, vol: 0.085, type: 'triangle', delay: i * 0.3, attack: 0.03 })); },
  fail() { tone({ freq: 330, freqEnd: 180, dur: 0.4, vol: 0.09, type: 'triangle' }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.35, vol: 0.08, delay: i * 0.09, type: 'triangle' })); },
  // 응원: 여러 사람이 "와~" 하는 소리 (모음 포먼트)
  cheer(vol = 1, pan = 0) {
    if (!ctx || muted) return;
    [[700, 1.0], [1150, 0.7], [2500, 0.25]].forEach(([f, k]) => noiseHit({ dur: 0.9, type: 'bandpass', freq: f * (0.95 + Math.random() * 0.1), freqEnd: f * 1.08, q: 4, vol: 0.2 * vol * k, attack: 0.18, pan, rate: 1.2 }));
    for (let i = 0; i < 4; i++) tone({ freq: 330 + Math.random() * 260, freqEnd: 420 + Math.random() * 300, dur: 0.7, vol: 0.012 * vol, type: 'sawtooth', attack: 0.15, delay: Math.random() * 0.1 });
  },
  clapSoft(vol = 1) { noiseHit({ dur: 0.07, type: 'bandpass', freq: 1700, q: 0.8, vol: 0.18 * vol }); },
  // 불꽃놀이
  launch(vol = 1) { tone({ freq: 420, freqEnd: 1700, dur: 0.9, vol: 0.05 * vol, type: 'sine', attack: 0.05 }); noiseHit({ dur: 0.9, type: 'bandpass', freq: 1500, q: 1, vol: 0.06 * vol, attack: 0.1 }); },
  boom(vol = 1, delay = 0) {
    if (!ctx || muted) return;
    setTimeout(() => {
      noiseHit({ dur: 1.1, type: 'lowpass', freq: 600, freqEnd: 90, q: 0.6, vol: 0.7 * vol, attack: 0.005, buf: brownBuf });
      tone({ freq: 90, freqEnd: 35, dur: 0.6, vol: 0.4 * vol, type: 'sine', attack: 0.004 });
      for (let i = 0; i < 6; i++) setTimeout(() => noiseHit({ dur: 0.05, type: 'highpass', freq: 4000, vol: 0.12 * vol }), 150 + i * 70 + Math.random() * 60);
    }, delay * 1000);
  },
  firePop(vol = 1) {
    noiseHit({ dur: 0.04, type: 'bandpass', freq: 1800 + Math.random() * 3000, q: 1.5, vol: (0.05 + Math.random() * 0.12) * vol, attack: 0.001 });
  },
  igniteFire() { noiseHit({ dur: 0.5, type: 'bandpass', freq: 600, freqEnd: 3000, q: 0.8, vol: 0.28, attack: 0.05 }); },
  // 갈매기: "끼-룩 끼-룩" (높은 소리가 올라갔다 뚝 떨어지는 울음을 두세 번)
  gull() {
    if (!ctx || muted) return;
    const f = 1700 + Math.random() * 300, n = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const d = i * 0.34;
      tone({ freq: f * 0.9, freqEnd: f * 1.25, dur: 0.12, vol: 0.06, type: 'sawtooth', attack: 0.02, delay: d });
      tone({ freq: f * 1.25, freqEnd: f * 0.55, dur: 0.22, vol: 0.055, type: 'sawtooth', attack: 0.01, delay: d + 0.11 });
      tone({ freq: f * 2.5, freqEnd: f * 1.1, dur: 0.2, vol: 0.02, type: 'triangle', attack: 0.01, delay: d + 0.11 });
    }
  }
};


// ───────── 어쿠스틱 기타 (Karplus-Strong 줄 튕김 합성) ─────────
const noteCache = new Map();
function pluck(midi) {
  if (noteCache.has(midi)) return noteCache.get(midi);
  const sr = ctx.sampleRate, f = 440 * Math.pow(2, (midi - 69) / 12);
  const len = Math.floor(sr * 3.0), N = Math.max(2, Math.round(sr / f));
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
  const ring = new Float32Array(N);
  let prev = 0;
  for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; prev = prev * 0.55 + r * 0.45; ring[i] = prev; }   // 부드러운 피크
  const decay = 0.9972 + Math.min(0.0022, (midi - 40) * -0.00002 + 0.0014);
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const k = i % N, k2 = (i + 1) % N;
    d[i] = ring[k];
    ring[k] = (ring[k] + ring[k2]) * 0.5 * decay;
    if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
  }
  for (let i = 0; i < len; i++) d[i] = d[i] / (peak || 1) * (1 - i / len * 0.15);
  noteCache.set(midi, buf);
  return buf;
}
const guitar = { on: false, timer: 0, next: 0, step: 0, measure: 0, out: null, vol: 0 };
const CHORDS = [
  [48, 52, 55, 60, 64, 67],   // C
  [45, 52, 57, 60, 64, 69],   // Am
  [41, 48, 53, 57, 60, 65],   // F
  [43, 50, 55, 59, 62, 67]    // G
];
const PATTERN = [0, 2, 3, 4, 3, 2, 4, 3];
const BPM = 72, EIGHTH = 60 / BPM / 2;
function ensureGuitarBus() {
  if (guitar.out) return;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.5;
  const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 210; body.gain.value = 4; body.Q.value = 1;
  const out = ctx.createGain(); out.gain.value = 0;
  const delay = ctx.createDelay(1); delay.delayTime.value = 0.21;
  const fb = ctx.createGain(); fb.gain.value = 0.28;
  const wet = ctx.createGain(); wet.gain.value = 0.22;
  const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2200;
  lp.connect(body); body.connect(out); body.connect(delay); delay.connect(dlp); dlp.connect(fb); fb.connect(delay); dlp.connect(wet); wet.connect(out);
  out.connect(master);
  guitar.in = lp; guitar.out = out;
}
function playNote(midi, when, vel) {
  const s = ctx.createBufferSource(); s.buffer = pluck(midi);
  const g = ctx.createGain(); g.gain.value = vel;
  s.connect(g).connect(guitar.in);
  s.start(when);
  s.stop(when + 3.0);
}
function scheduleGuitar() {
  if (!guitar.on || !ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (guitar.next < now) guitar.next = now + 0.05;
  while (guitar.next < now + 0.35) {
    const chord = CHORDS[guitar.measure % CHORDS.length];
    const i = guitar.step % 8;
    const humanize = (Math.random() - 0.5) * 0.012;
    if (i === 0) { playNote(chord[0], guitar.next + humanize, 0.9); playNote(chord[2], guitar.next + 0.02, 0.35); }
    else playNote(chord[PATTERN[i]], guitar.next + humanize, (i % 2 ? 0.45 : 0.6) + Math.random() * 0.1);
    guitar.next += EIGHTH;
    guitar.step++;
    if (guitar.step % 8 === 0) guitar.measure++;
  }
}
export function startGuitar() {
  if (!ctx || guitar.on) return;
  ensureGuitarBus();
  guitar.on = true; guitar.step = 0; guitar.measure = 0; guitar.next = ctx.currentTime + 0.2;
  guitar.timer = setInterval(scheduleGuitar, 60);
}
export function stopGuitar() {
  guitar.on = false;
  clearInterval(guitar.timer);
  if (guitar.out) guitar.out.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
}
// 0~1 (연주자와의 거리로 계산해서 넣음)
let guitarMaster = 1;
export function setGuitarMaster(v) { guitarMaster = Math.max(0, v); }
export function setGuitarVolume(v, dist = 0) {
  if (!ctx || !guitar.out) return;
  guitar.out.gain.setTargetAtTime(muted ? 0 : v * 0.07 * guitarMaster, ctx.currentTime, 0.3);
  // 멀어질수록 고음이 줄어 먹먹하게 들림
  if (guitar.in) guitar.in.frequency.setTargetAtTime(Math.max(700, 3600 - dist * 110), ctx.currentTime, 0.3);
}
export const GUITAR_EIGHTH = EIGHTH;
