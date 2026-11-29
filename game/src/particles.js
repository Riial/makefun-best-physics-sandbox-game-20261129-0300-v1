// particles.js — dust, propeller wash, leaves, debris, balloon pop and
// splash. Capped at 300, degraded to 120 when chaos peaks (performance).
// The spawn randomness is a seedable RNG: staged screenshots seed it so
// the same seed gives the same debris every render; live play leaves it
// on Math.random.
import { createRandom } from './rng.js';
let rng = Math.random;
export function setParticleSeed(seed) {
  const r = createRandom(seed);
  rng = () => r.next();
}
export function makeParticles() {
  return { list: [], cap: 300 };
}

export function spawnBurst(ps, kind, x, y, n = 10, vx0 = 0, vy0 = 0) {
  for (let i = 0; i < n; i++) {
    if (ps.list.length >= ps.cap) return;
    const a = rng() * Math.PI * 2;
    const sp = 20 + rng() * 90;
    ps.list.push({
      kind, x, y,
      vx: vx0 + Math.cos(a) * sp, vy: vy0 + Math.sin(a) * sp - 20,
      life: 0.5 + rng() * 0.7, age: 0,
      size: kind === 'debris' ? 4 + rng() * 5 : 2 + rng() * 4,
      rot: rng() * Math.PI, vr: (rng() - 0.5) * 6,
    });
  }
}

export function spawnDustRing(ps, x, y, n = 14) {
  for (let i = 0; i < n; i++) {
    if (ps.list.length >= ps.cap) return;
    const a = Math.PI + (rng() - 0.5) * 1.6;
    ps.list.push({
      kind: 'dust', x: x + (rng() - 0.5) * 30, y,
      vx: Math.cos(a) * (40 + rng() * 90), vy: -10 - rng() * 30,
      life: 0.6 + rng() * 0.5, age: 0, size: 5 + rng() * 7,
      rot: 0, vr: 0,
    });
  }
}

export function updateParticles(ps, dt, wind) {
  for (const p of ps.list) {
    p.age += dt;
    p.vy += 260 * dt; // dust and debris fall
    if (p.kind === 'leaf') { p.vx += (wind * 0.5 - p.vx) * dt; p.vy = -12 + Math.sin(p.age * 6) * 18; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  }
  ps.list = ps.list.filter((p) => p.age < p.life);
  if (ps.list.length > 220) ps.cap = 120; else ps.cap = 300;
}

export function drawParticles(ctx, ps) {
  for (const p of ps.list) {
    const t = 1 - p.age / p.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, t * 0.85);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === 'dust') { ctx.fillStyle = '#cbb98f'; ctx.beginPath(); ctx.arc(0, 0, p.size * t, 0, Math.PI * 2); ctx.fill(); }
    else if (p.kind === 'debris') { ctx.fillStyle = '#8a6a44'; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); }
    else if (p.kind === 'pop') { ctx.fillStyle = '#d94f3d'; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size); }
    else if (p.kind === 'leaf') { ctx.fillStyle = '#7fae5a'; ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2); ctx.fill(); }
    else if (p.kind === 'splash') { ctx.fillStyle = '#9fd4e8'; ctx.beginPath(); ctx.arc(0, 0, p.size * t, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
}
