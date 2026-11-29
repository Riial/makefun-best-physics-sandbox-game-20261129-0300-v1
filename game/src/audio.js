// audio.js — WebAudio synth sounds, no audio files. Thud scales with
// impact speed, creak follows stress, the propeller hum follows throttle.
let ctx = null;
let muted = false;
let humNodes = null;

export function setMuted(m) { muted = m; if (humNodes) stopHum(); }

function ac() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

function noiseBuffer(c, seconds) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export function playThud(strength) {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(70, t);
  o.frequency.exponentialRampToValueAtTime(38, t + 0.18);
  g.gain.setValueAtTime(Math.min(0.6, 0.15 + strength * 0.05), t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.25);
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.12);
  const ng = c.createGain();
  ng.gain.setValueAtTime(Math.min(0.4, strength * 0.03), t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  n.connect(ng).connect(c.destination); n.start(t);
}

export function playCrack() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.15);
  const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1200;
  const g = c.createGain();
  g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  n.connect(f).connect(g).connect(c.destination); n.start(t);
}

export function playPop() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const n = c.createBufferSource(); n.buffer = noiseBuffer(c, 0.2);
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(900, t);
  f.frequency.exponentialRampToValueAtTime(200, t + 0.18);
  const g = c.createGain();
  g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  n.connect(f).connect(g).connect(c.destination); n.start(t);
}

export function playCreak(level) {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(90 + level * 60, t);
  o.frequency.linearRampToValueAtTime(70 + level * 40, t + 0.3);
  g.gain.setValueAtTime(0.03 + level * 0.05, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.35);
}

export function playChime() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  [523, 659, 784].forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * 0.12);
    g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.12 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.5);
    o.connect(g).connect(c.destination); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.55);
  });
}

export function playClick() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.value = 1200;
  g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.06);
}

export function startHum() {
  const c = ac(); if (!c || humNodes) return;
  const o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
  o.type = 'sawtooth'; o.frequency.value = 55;
  lfo.type = 'sine'; lfo.frequency.value = 11; lg.gain.value = 8;
  lfo.connect(lg); lg.connect(o.frequency);
  g.gain.value = 0.0;
  o.connect(g).connect(c.destination); o.start(); lfo.start();
  humNodes = { o, g, lfo };
}

export function setHum(level) {
  if (humNodes) humNodes.g.gain.value = Math.min(0.12, level * 0.12);
}

export function stopHum() {
  if (!humNodes) return;
  try { humNodes.o.stop(); humNodes.lfo.stop(); } catch { /* already stopped */ }
  humNodes = null;
}
