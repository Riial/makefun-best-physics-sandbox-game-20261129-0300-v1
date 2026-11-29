// parts.js — what each part is: size, mass, cost, strength, lift, thrust.
// The toolbar prints these numbers and the simulation uses them raw.
import { PARTS } from './config.js';

export const PART_DEFS = {};
for (const p of PARTS) PART_DEFS[p.id] = p;

export function partCost(id) { return (PART_DEFS[id] || { cost: 0 }).cost; }
export function partMass(id) { return (PART_DEFS[id] || { mass: 0 }).mass; }
export function partStrength(id) { return (PART_DEFS[id] || { strength: 100 }).strength; }
export function partLift(id) { return (PART_DEFS[id] || { lift: 0 }).lift; }
export function partThrust(id) { return (PART_DEFS[id] || { thrust: 0 }).thrust; }
export function partLabel(id) { return (PART_DEFS[id] || { label: id.toUpperCase() }).label; }

// Draw size of a part on the build grid (px). Beams are lines between nodes;
// the rest are boxes/circles centred on their node.
export function partSize(id) {
  switch (id) {
    case 'balloon': return { w: 64, h: 76 };
    case 'gondola': return { w: 56, h: 40 };
    case 'crate': return { w: 34, h: 34 };
    case 'prop': return { w: 44, h: 44 };
    case 'sail': return { w: 52, h: 60 };
    case 'ballast': return { w: 30, h: 30 };
    case 'spring': return { w: 18, h: 44 };
    default: return { w: 24, h: 24 };
  }
}

// A placed part: { id, x, y, ax, ay, angle } — x,y is the anchor node for
// single-point parts; beams/ropes carry both ends (x,y) -> (ax,ay).
export function makePart(id, x, y, ax = null, ay = null, angle = 0) {
  return { id, x, y, ax, ay, angle, broken: false, stress: 0, overSteps: 0 };
}
