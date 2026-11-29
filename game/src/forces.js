// forces.js — lift, thrust, wind and drag. Every force is an acceleration
// added to a point: lift and thrust are printed on the toolbar, wind is
// shown by the forecast, windsock and leaves — nothing is hidden.
import { GRAV, THRUST_FORCE, WIND_BASE, LIFT_PER_CELL } from './config.js';
import { partMass } from './parts.js';
import { pointVelocity } from './physics.js';

// Wind speed (m/s, +x = left to right) at world time t for a contract.
// Gusts come as a slow sine swell with a sharper peak every ~25 s.
export function windAt(t, contract) {
  const base = (contract ? contract.wind : WIND_BASE) * 14; // m/s -> px/s
  const gustPeak = (contract ? contract.gust : 8) * 14;
  const swell = Math.sin(t * 0.25) * 0.5 + 0.5;
  const peak = Math.max(0, Math.sin(t * 0.9)) ** 3;
  return base + (gustPeak - base) * (swell * 0.6 + peak * 0.4);
}

export function nextGustIn(t) {
  // seconds until the next gust peak (the HUD counts this down)
  const period = (Math.PI * 2) / 0.9;
  const phase = (t * 0.9) % (Math.PI * 2);
  const peakAt = Math.PI / 2;
  let d = peakAt - phase;
  if (d < 0) d += Math.PI * 2;
  return d / 0.9;
}

// Total lift (kg) the ship's balloons give, vs its total mass (kg).
// The HUD prints this live so the player can do the maths before launch.
export function liftVersusMass(ship) {
  let lift = 0, mass = 0;
  for (const part of ship.parts) {
    if (part.broken) continue;
    if (part.id === 'balloon') { lift += LIFT_PER_CELL; continue; }
    mass += partMassOf(part);
  }
  return { lift, mass, flies: lift > mass };
}

function partMassOf(part) {
  // crate mass comes from the contract, not the table
  if (part.id === 'crate') return part.cargoKg || 12;
  const table = { balloon: 4, wood: 6, iron: 14, rope: 1, prop: 8, gondola: 20, ballast: 10, sail: 5, spring: 7 };
  return table[part.id] || 0;
}

// Apply all forces to the world's points for one step.
export function applyForces(world, dt, ship, input, contract) {
  const wind = windAt(world.time, contract);
  for (const p of world.points) {
    const v = pointVelocity(p);
    // Air drag: balloons catch a lot of air, the frame less.
    const drag = p.kind === 'balloon' ? 0.5 : p.kind === 'sail' ? 0.4 : 0.08;
    p.ax -= v.x * drag;
    p.ay -= v.y * drag * 0.5;
    if (p.kind === 'balloon') {
      // Wind pushes the cell toward wind speed (big sail). The LIFT
      // itself is applied to the anchor below, not to this light point.
      p.ax += (wind - v.x) * 0.35;
    }
    if (p.kind === 'sail') {
      // A sail catches the wind: free thrust downwind, drag upwind.
      p.ax += (wind - v.x) * 0.55;
    }
    if (p.kind === 'prop' && input.throttle > 0) {
      // Propeller thrust along its facing (angle 0 = right, PI = left).
      const dir = Math.cos(p.angle || 0);
      const f = (THRUST_FORCE * input.throttle) / p.mass;
      p.ax += dir * f;
      p.ay += Math.sin(p.angle || 0) * f * 0.4;
    }
    if (p.kind === 'ballast') {
      // Ballast sand drops are instant lift: handled in ship.js.
    }
  }
  // Buoyancy: one cell lifts 18 kg NET. The lift is a FORCE applied to
  // the balloon's ANCHOR (the frame node it hangs from). The force is
  // GROSS: it must carry the cell's own 4 kg plus the 18 kg net, so the
  // anchor carries the cell's mass (see ship.js) and the pull is gentle
  // — a 0.5-mass anchor was yanked at 15120 px/s^2 and snapped the
  // frame at 241% stress. Venting gas (holding ↓) cuts lift to 40% —
  // that is how the ship sinks.
  if (ship && ship.parts) {
    const ventCut = 1 - 0.6 * (input.vent || 0);
    const gross = (LIFT_PER_CELL + partMass('balloon')) * GRAV;
    for (const part of ship.parts) {
      if (part.id !== 'balloon' || part.broken || !part.a) continue;
      part.a.ay -= (gross * ventCut) / part.a.mass;
    }
  }
  // Tilt: leaning the ship with arrow keys shifts the balloon anchors.
  if (input.tilt !== 0 && ship.gondolaPoint) {
    ship.gondolaPoint.ax += input.tilt * 60;
  }
}
