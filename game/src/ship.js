// ship.js — turn a list of placed parts into a live Verlet ship:
// points, constraints, totals, and the first-failure report.
import { addPoint, addConstraint, pointVelocity } from './physics.js';
import { partMass, partStrength } from './parts.js';
import { STEP } from './config.js';

// A placed part becomes points: beams/ropes get two ends, everything else
// one anchor point. Nodes closer than 6 px merge (one anchor, one point).
// A beam also SPLITS at any single-point part sitting on its line (within
// 8 px): the gondola in the middle of a beam, a balloon on a top bar —
// the beam chains through that node, so the ship stays one structure.
// That is what makes a 3-beam frame + balloons a real airship.
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return { d: Math.hypot(px - cx, py - cy), t };
}

export function assembleShip(world, parts, cargoKg) {
  const ship = { parts, points: [], constraints: [], balloonPoints: 0, gondolaPoint: null, cratePoint: null, propPoints: [], nodeMap: new Map() };
  const key = (x, y) => `${Math.round(x / 6)}:${Math.round(y / 6)}`;
  function node(x, y, mass, kind) {
    const k = key(x, y);
    if (ship.nodeMap.has(k)) {
      const pt = ship.nodeMap.get(k);
      pt.mass += mass; // merged anchors share their mass
      return pt;
    }
    const pt = addPoint(world, x, y, mass, kind);
    ship.nodeMap.set(k, pt);
    ship.points.push(pt);
    return pt;
  }
  // Pass 1 — single-point parts: their anchors become nodes first, so
  // beams drawn through them can split at them.
  for (const part of parts) {
    if (part.id === 'gondola') {
      const pt = node(part.x, part.y, partMass('gondola'), 'gondola');
      pt.kind = 'gondola'; // a shared node keeps its first kind — force it
      ship.gondolaPoint = pt; part.point = pt;
    } else if (part.id === 'prop') {
      const pt = node(part.x, part.y, partMass('prop'), 'prop');
      pt.kind = 'prop'; // same: a balloon anchor on this spot must not win
      pt.angle = part.angle || 0;
      ship.propPoints.push(pt); part.point = pt;
    } else if (part.id === 'balloon') {
      // The anchor carries the balloon's own mass (4 kg). The lift is
      // GROSS — it must carry the cell itself plus 18 kg net — so the
      // mass belongs here. A 0.5-mass anchor was yanked at 15120 px/s^2
      // and snapped the frame at 241% stress.
      node(part.x, part.y, partMass('balloon'), 'frame');
    } else if (part.id === 'sail') {
      part.point = node(part.x, part.y, partMass('sail'), 'sail');
    } else if (part.id === 'ballast') {
      const pt = node(part.x, part.y, partMass('ballast'), 'ballast');
      pt.sand = 3; ship.ballastPoint = pt; part.point = pt;
    } else if (part.id === 'spring') {
      node(part.x, part.y, partMass('spring') / 2, 'spring');
    }
  }
  // Pass 2 — beams, ropes and springs, split at nodes on their line.
  for (const part of parts) {
    if (part.id === 'wood' || part.id === 'iron') {
      const a = node(part.x, part.y, partMass(part.id) / 2, 'beam');
      const b = node(part.ax, part.ay, partMass(part.id) / 2, 'beam');
      const chain = [a];
      for (const pt of ship.points) {
        if (pt === a || pt === b) continue;
        const { d, t } = distToSegment(pt.x, pt.y, part.x, part.y, part.ax, part.ay);
        if (d < 8 && t > 0.08 && t < 0.92) chain.push({ pt, t });
      }
      chain.sort((u, v) => (u.t || 0) - (v.t || 0));
      chain.push(b);
      let prev = a;
      for (const item of chain.slice(1)) {
        const next = item.pt || item;
        const c = addConstraint(world, prev, next, 'beam', partStrength(part.id), part.id);
        ship.constraints.push(c);
        prev = next;
      }
      part.constraint = ship.constraints[ship.constraints.length - 1];
      part.a = a; part.b = b;
    } else if (part.id === 'rope') {
      const a = node(part.x, part.y, 0.5, 'rope');
      const b = node(part.ax, part.ay, 0.5, 'rope');
      const c = addConstraint(world, a, b, 'rope', partStrength('rope'), 'rope');
      ship.constraints.push(c);
      part.constraint = c; part.a = a; part.b = b;
    } else if (part.id === 'spring') {
      const a = node(part.x, part.y, partMass('spring') / 2, 'spring');
      const foot = addPoint(world, part.x, part.y + 44, partMass('spring') / 2, 'foot');
      ship.points.push(foot);
      const c = addConstraint(world, a, foot, 'spring', partStrength('spring'), 'spring');
      ship.constraints.push(c);
      part.constraint = c; part.a = a; part.b = foot;
    } else if (part.id === 'balloon') {
      const anchor = node(part.x, part.y, 0, 'frame'); // already made in pass 1
      const top = addPoint(world, part.x, part.y - 58, 0.1, 'balloon'); // visual cell only
      ship.points.push(top);
      ship.balloonPoints++;
      // Rigid mount, not a rope: the cell holds its place above its
      // anchor, so the lift pulls the frame up instead of swinging it.
      const c = addConstraint(world, anchor, top, 'beam', partStrength('balloon'), 'balloon');
      ship.constraints.push(c);
      part.constraint = c; part.a = anchor; part.b = top;
      part.balloonPoint = top;
    } else if (part.id === 'crate') {
      const pt = node(part.x, part.y, cargoKg || partMass('crate'), 'crate');
      pt.cargoKg = cargoKg || 12;
      ship.cratePoint = pt;
      part.point = pt;
    }
  }
  // Pass 3 — the crate hangs from its rope (explicit endpoints from the
  // build click, or the nearest node above it).
  for (const part of parts) {
    if (part.id === 'crate' && part.ax !== null && part.ax !== undefined) {
      const a = node(part.ax, part.ay, 0.5, 'rope');
      const b = part.point;
      const c = addConstraint(world, a, b, 'rope', partStrength('rope'), 'rope');
      ship.constraints.push(c);
      part.ropeConstraint = c; part.a = a; part.b = b;
    }
  }
  return ship;
}

export function shipTotals(ship) {
  let lift = 0, mass = 0, broken = 0;
  for (const part of ship.parts) {
    if (part.broken) { broken++; continue; }
    if (part.id === 'balloon') { lift += 18; continue; }
    mass += part.id === 'crate' ? (part.cargoKg || 12) : partMass(part.id);
  }
  return { lift, mass, broken, flies: lift > mass };
}

// The first part to fail, with its peak load — the STRESS REPORT's core.
export function findFirstFailure(world) {
  if (!world.firstFailure) return null;
  let peak = null;
  for (const c of world.constraints) {
    if (!peak || c.stress > peak.stress) peak = c;
  }
  const loads = world.constraints
    .filter((c) => c.partId)
    .map((c) => ({ part: c.partId, load: Math.round(c.stress) }))
    .sort((a, b) => b.load - a.load)
    .slice(0, 3);
  return { first: world.firstFailure, peakLoads: loads };
}

// Drop one ballast sand load: +6 kg of lift, instantly.
export function dropBallast(ship) {
  const p = ship.ballastPoint;
  if (!p || p.sand <= 0) return false;
  p.sand--;
  p.mass = Math.max(4, p.mass - 6);
  return true;
}

// Ship centre (for the camera) and speed, from the gondola.
export function shipState(ship) {
  const g = ship.gondolaPoint;
  if (!g) return { x: 0, y: 0, vx: 0, vy: 0 };
  const v = pointVelocity(g);
  return { x: g.x, y: g.y, vx: v.x, vy: v.y };
}
