// physics.js — hand-rolled Verlet point physics. No engine: points,
// distance constraints (beam / rope / spring), a Gauss-Seidel solver,
// stress tracking and breaking. Deterministic for a fixed step count.
import { STEP, GRAV, MAX_SPEED, SOLVER_ITERS, BREAK_STEPS } from './config.js';

export function makePoint(x, y, mass, kind = 'node') {
  return { x, y, px: x, py: y, ax: 0, ay: 0, mass, kind, sleep: 0 };
}

export function makeConstraint(a, b, rest, kind, strength, partId = null) {
  // kind: 'beam' | 'rope' | 'spring'. strength is the break limit in %.
  return { a, b, rest, kind, strength, partId, stress: 0, overSteps: 0, broken: false };
}

export function makeWorld() {
  return {
    points: [], constraints: [], events: [], time: 0, stepCount: 0,
    brokenCount: 0, maxStress: 0, firstFailure: null,
  };
}

export function addPoint(world, x, y, mass, kind) {
  const p = makePoint(x, y, mass, kind);
  world.points.push(p);
  return p;
}

export function addConstraint(world, a, b, kind, strength, partId) {
  const rest = Math.hypot(b.x - a.x, b.y - a.y);
  const c = makeConstraint(a, b, rest, kind, strength, partId);
  world.constraints.push(c);
  return c;
}

// One fixed step: reset forces (gravity), apply forces, integrate, solve,
// collide, break. Order matters: forces run before integration.
export function stepWorld(world, dt, forces, collide) {
  const dt2 = dt * dt;
  for (const p of world.points) {
    p.ax = 0; p.ay = GRAV;
  }
  if (forces) forces(world, dt);
  for (const p of world.points) {
    if (p.sleep > 2) continue; // sleeping body: skip integration
    const vx = (p.x - p.px) * 0.995;
    const vy = (p.y - p.py) * 0.995;
    p.px = p.x; p.py = p.y;
    p.x += vx + p.ax * dt2;
    p.y += vy + p.ay * dt2;
  }
  solveConstraints(world);
  clampSpeeds(world);
  if (collide) collide(world);
  breakOverstressed(world);
  world.time += dt;
  world.stepCount++;
}

export function solveConstraints(world) {
  for (let iter = 0; iter < SOLVER_ITERS; iter++) {
    for (const c of world.constraints) {
      if (c.broken) continue;
      const { a, b } = c;
      let dx = b.x - a.x, dy = b.y - a.y;
      let dist = Math.hypot(dx, dy) || 0.0001;
      // Rope pulls only: slack rope does nothing.
      if (c.kind === 'rope' && dist <= c.rest) { c.stress = 0; continue; }
      const stiff = c.kind === 'spring' ? 0.35 : c.kind === 'rope' ? 0.9 : 1.0;
      const diff = (dist - c.rest) / dist;
      // Stress %: strain vs the part's break strain (wood breaks at 4%
      // stretch, iron at 10%). Computed on the final solver pass.
      const strain = Math.abs(dist - c.rest) / c.rest;
      const breakStrain = 0.04 * (c.strength / 100);
      c.stress = Math.min(999, (strain / breakStrain) * 100);
      const wSum = a.mass + b.mass;
      const wa = (b.mass / wSum) * stiff, wb = (a.mass / wSum) * stiff;
      const ox = dx * diff, oy = dy * diff;
      a.x += ox * wa; a.y += oy * wa;
      b.x -= ox * wb; b.y -= oy * wb;
    }
  }
}

// Break rule: stress over 100% for BREAK_STEPS steps in a row snaps the
// part. Breaking first removes energy instead of letting it explode.
export function breakOverstressed(world) {
  for (const c of world.constraints) {
    if (c.broken) continue;
    if (c.stress > 100) {
      c.overSteps++;
      if (c.overSteps >= BREAK_STEPS) {
        c.broken = true;
        world.brokenCount++;
        const load = Math.round(c.stress);
        if (!world.firstFailure) {
          world.firstFailure = { part: c.partId || c.kind, load };
        }
        world.events.push(`${(c.partId || c.kind).toUpperCase()} SNAPPED — ${load}% LOAD`);
        if (world.events.length > 6) world.events.shift();
      }
    } else {
      c.overSteps = 0;
    }
    if (c.stress > world.maxStress) world.maxStress = c.stress;
  }
}

// Clamp every point's velocity so a chaotic frame can never explode.
export function clampSpeeds(world) {
  for (const p of world.points) {
    const vx = p.x - p.px, vy = p.y - p.py;
    const sp = Math.hypot(vx, vy);
    const max = MAX_SPEED * STEP;
    if (sp > max) {
      const k = max / sp;
      p.px = p.x - vx * k; p.py = p.y - vy * k;
    }
  }
}

export function pointVelocity(p) {
  return { x: (p.x - p.px) / STEP, y: (p.y - p.py) / STEP };
}

export function worldEnergy(world) {
  let e = 0;
  for (const p of world.points) {
    const v = pointVelocity(p);
    e += 0.5 * p.mass * (v.x * v.x + v.y * v.y);
  }
  return e;
}
