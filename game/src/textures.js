// textures.js — material textures drawn once at boot into offscreen
// canvases (seeded RNG, so every run looks the same). Wood grain, balloon
// cloth with seams, riveted iron, rope twist. Never drawn per-frame.
import { createRandom } from './rng.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function makeWoodTexture(seed) {
  const r = createRandom(seed);
  const c = canvas(96, 96), x = c.getContext('2d');
  x.fillStyle = '#a97c50'; x.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 26; i++) {
    x.strokeStyle = `rgba(90,58,28,${0.12 + r.next() * 0.25})`;
    x.lineWidth = 1 + r.next() * 2;
    x.beginPath();
    const y = r.next() * 96;
    x.moveTo(0, y);
    for (let px = 0; px <= 96; px += 12) x.lineTo(px, y + Math.sin(px * 0.2 + i) * 2);
    x.stroke();
  }
  for (let i = 0; i < 8; i++) {
    x.fillStyle = 'rgba(70,44,20,0.5)';
    x.beginPath(); x.arc(r.next() * 96, r.next() * 96, 1.5 + r.next() * 2, 0, Math.PI * 2); x.fill();
  }
  x.strokeStyle = '#7d5a38'; x.lineWidth = 3; x.strokeRect(1, 1, 94, 94);
  return c;
}

export function makeBalloonTexture(seed) {
  const r = createRandom(seed + 7);
  const c = canvas(96, 96), x = c.getContext('2d');
  x.fillStyle = '#d94f3d'; x.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 6; i++) {
    x.fillStyle = i % 2 ? '#e8c85a' : '#c23e2f';
    x.fillRect(i * 16, 0, 16, 96);
  }
  x.strokeStyle = 'rgba(60,20,10,0.55)'; x.lineWidth = 2;
  for (let i = 0; i <= 6; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, 96); x.stroke(); }
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(255,255,255,${0.03 + r.next() * 0.06})`;
    x.fillRect(r.next() * 96, r.next() * 96, 3, 3);
  }
  return c;
}

export function makeIronTexture(seed) {
  const r = createRandom(seed + 13);
  const c = canvas(96, 96), x = c.getContext('2d');
  x.fillStyle = '#8d97a3'; x.fillRect(0, 0, 96, 96);
  for (let i = 0; i < 300; i++) {
    x.fillStyle = `rgba(40,48,58,${0.05 + r.next() * 0.12})`;
    x.fillRect(r.next() * 96, r.next() * 96, 2, 2);
  }
  x.strokeStyle = '#5d6670'; x.lineWidth = 2;
  x.strokeRect(2, 2, 92, 92);
  x.fillStyle = '#3f4750';
  for (const [px, py] of [[10, 10], [86, 10], [10, 86], [86, 86], [48, 48]]) {
    x.beginPath(); x.arc(px, py, 4, 0, Math.PI * 2); x.fill();
  }
  return c;
}

export function makeRopeTexture(seed) {
  const r = createRandom(seed + 21);
  const c = canvas(32, 32), x = c.getContext('2d');
  x.fillStyle = '#c9b18c'; x.fillRect(0, 0, 32, 32);
  x.strokeStyle = '#9a825e'; x.lineWidth = 3;
  for (let i = -2; i < 6; i++) {
    x.beginPath(); x.moveTo(i * 8, 0); x.lineTo(i * 8 + 12, 32); x.stroke();
  }
  return c;
}

// Pre-render the canyon backdrop once (parallax layers), reused per frame.
export function makeBackdrop(seed, w, h) {
  const r = createRandom(seed + 31);
  const c = canvas(w, h), x = c.getContext('2d');
  // Far mountains
  x.fillStyle = '#8fa8c4';
  x.beginPath(); x.moveTo(0, h);
  for (let px = 0; px <= w; px += 80) x.lineTo(px, h * 0.42 + r.range(-40, 40));
  x.lineTo(w, h); x.closePath(); x.fill();
  // Near ridge
  x.fillStyle = '#6d8299';
  x.beginPath(); x.moveTo(0, h);
  for (let px = 0; px <= w; px += 60) x.lineTo(px, h * 0.62 + r.range(-30, 30));
  x.lineTo(w, h); x.closePath(); x.fill();
  // Clouds
  x.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 9; i++) {
    const cx = r.next() * w, cy = r.next() * h * 0.3, s = 26 + r.next() * 42;
    x.beginPath(); x.ellipse(cx, cy, s, s * 0.36, 0, 0, Math.PI * 2); x.fill();
  }
  return c;
}
