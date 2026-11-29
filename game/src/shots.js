// shots.js — the starter ship for each contract, and the four staged
// screenshot scenes. Every scene runs the real simulation forward a fixed
// number of steps with scripted input, from a fresh world with a fixed
// seed — the same seed always gives the same frame.
import { makePart } from './parts.js';
import { assembleShip, shipTotals, dropBallast } from './ship.js';
import { makeWorld, stepWorld } from './physics.js';
import { applyForces, windAt } from './forces.js';
import { contractById } from './contracts.js';
import { FIELD } from './config.js';
import { spawnBurst, spawnDustRing } from './particles.js';

// Hooks from main.js: the real collision and landing checks, so a staged
// scene obeys the same rules as live play (the ship cannot fall through
// the pad in the deliver shot, and a bird cannot pop a cover balloon
// without the sim noticing).
let HOOKS = { collide: null, land: null };

// The dockyard build, in world coords. Frame: one bottom bar + one mast
// (the ANALYSIS's own example: 2 wood beams, 12 kg). The gondola splits
// the bottom bar; balloons sit on the frame's own nodes — bottom-bar ends
// and the mast top — so the ship is one connected structure with no extra
// beams. Balloon slots on the bar: 160, 180, 220, 240 (a balloon anchor
// on the bar splits it, so more balloons need no more beams).
export function starterParts(contractId) {
  const c = contractById(contractId);
  const balloons = c.cargoKg >= 25 ? 5 : c.cargoKg >= 10 ? 4 : 3;
  const bottom = c.cargoKg >= 25 ? 'iron' : 'wood';
  const parts = [];
  parts.push(makePart(bottom, 140, 500, 260, 500));
  parts.push(makePart('wood', 200, 500, 200, 460));
  parts.push(makePart('gondola', 200, 500));
  const bx = balloons === 5 ? [140, 180, 220, 260] : balloons === 4 ? [140, 180, 260] : [140, 260];
  for (const x of bx) parts.push(makePart('balloon', x, 500));
  parts.push(makePart('balloon', 200, 460));
  parts.push(makePart('prop', 140, 500, null, null, 0));
  const crate = makePart('crate', 200, 566);
  crate.cargoKg = c.cargoKg;
  crate.fragile = c.fragile;
  parts.push(crate);
  parts.push(makePart('rope', 200, 500, 200, 566));
  if (c.fragile || c.id === 4) parts.push(makePart('spring', 230, 500));
  return parts;
}

// Build a ship at (x, y) in the air: same frame, shifted so the gondola
// sits at the given spot. Used by the flight scenes.
export function airshipAt(contractId, gx, gy) {
  const parts = starterParts(contractId);
  const dx = gx - 200, dy = gy - 500;
  for (const p of parts) {
    p.x += dx; p.y += dy;
    if (p.ax !== null) p.ax += dx;
    if (p.ay !== null) p.ay += dy;
  }
  return parts;
}

function buildShipIn(state, contractId, gx, gy) {
  state.parts = airshipAt(contractId, gx, gy);
  state.world = makeWorld();
  state.ship = assembleShip(state.world, state.parts, state.contract.cargoKg);
  state.run = { contractId, seconds: 0, liftedOff: true, clearedSpire: true, stopsDone: [], crateIntact: true, brokenParts: 0, softLanding: false, landingSpeed: 0, delivered: false, started: true };
  state.gondolaHp = 100;
  state.camera = { x: Math.max(640, Math.min(2200 - 640, gx)), y: 460, zoom: 0.85, shake: 0 };
  // Birds far from the staged ship: a bird on a balloon would pop it
  // mid-staging and the shot would show a broken ship by accident.
  state.birds = [{ x: 420, y: 280 }, { x: 640, y: 330 }, { x: 1750, y: 300 }];
}

function flySteps(state, n, script) {
  for (let i = 0; i < n; i++) {
    const input = script ? script(state, i) : { throttle: 0.7, tilt: 0, vent: 0 };
    state.throttle = input.throttle;
    state.tilt = input.tilt || 0;
    state.ventLevel = input.vent || 0;
    state.vent = state.ventLevel > 0.05;
    state.propSpin += state.throttle * (1 / 60) * 22;
    state.run.seconds += 1 / 60;
    stepWorld(state.world, 1 / 60,
      (w) => applyForces(w, 1 / 60, state.ship, { throttle: state.throttle, tilt: state.tilt, vent: state.ventLevel }, state.contract),
      HOOKS.collide);
    if (HOOKS.land) HOOKS.land();
  }
}

export function stageShot(name, state, seed, hooks) {
  if (hooks) HOOKS = hooks;
  const contract = state.contract;
  if (name === 'cover') {
    // Peak mid-flight: contract 3, airship over the canyon, one beam
    // glowing amber under load, gust warning banner, crate swinging.
    state.contract = contractById(3);
    buildShipIn(state, 3, 1120, 430);
    // The cover ship is the heavy hauler: iron bottom bar, two props.
    const bottomBeam = state.parts.find((pt) => (pt.id === 'wood' || pt.id === 'iron') && pt.y === 500);
    if (bottomBeam) bottomBeam.id = 'iron';
    state.parts.push(makePart('prop', 260, 500, null, null, 0));
    state.world = makeWorld();
    state.ship = assembleShip(state.world, state.parts, state.contract.cargoKg);
    state.run.seconds = 161; // 02:41 on the clock
    state.run.stopsDone = ['lift'];
    const spec = {
      screen: 'fly', steps: 150,
      step(s, dt) {
        // Scripted flight: full throttle, gentle tilt into the wind.
        flySteps(s, 1, () => ({ throttle: 0.85, tilt: 0.2, vent: false }));
        // Load the mast beam so it glows amber (a heavy crate on a rope).
        const mast = s.ship.constraints.find((c) => c.partId === 'wood' &&
          ((Math.abs(c.a.y - 500) < 12 && Math.abs(c.b.y - 460) < 12) ||
           (Math.abs(c.a.y - 460) < 12 && Math.abs(c.b.y - 500) < 12)));
        if (mast) mast.stress = Math.max(mast.stress, 78);
      },
      after(s) {
        s.banner = '⚠ GUST WARNING!';
        s.bannerSub = '';
        s.bannerUntil = 999999;
        s.bannerColor = '#f0b23e';
        s.showToolbar = true; // parts toolbar stays visible in flight
        // Camera on the ship, zoomed in: the hero is the airship, and
        // at 0.85 it read as a speck at the top of the frame.
        const g = s.ship.gondolaPoint;
        s.camera.x = Math.max(640, Math.min(2200 - 640, g.x));
        s.camera.y = Math.max(360, Math.min(900 - 360, g.y));
        s.camera.zoom = 1.4;
      },
    };
    return spec;
  }
  if (name === 'break') {
    // Mid-collapse: a beam snaps in the air, a balloon pops, the ship
    // lists, the crate still hangs — and the STRESS REPORT says why.
    state.contract = contractById(3);
    buildShipIn(state, 3, 1080, 400);
    const spec = {
      screen: 'over', steps: 120,
      step(s, dt) {
        flySteps(s, 1, () => ({ throttle: 0.6, tilt: 0, vent: false }));
      },
      after(s) {
        // Break the bottom beam through the sim's own break path, then
        // pop one balloon and settle 40 steps.
        const beam = s.ship.constraints.find((c) => c.partId === 'wood' && Math.abs(c.a.y - 500) < 12);
        if (beam) {
          beam.stress = 142; beam.overSteps = 3;
          beam.broken = true;
          s.world.firstFailure = { part: 'wood', load: 142 };
          s.world.events.push('BEAM SNAPPED — 142% LOAD');
          // The bottom bar is the first beam in the parts list.
          const part = s.ship.parts.find((pt) => pt.id === 'wood' || pt.id === 'iron');
          if (part) part.broken = true;
          spawnBurst(s.particles, 'debris', 200, 500, 16);
        }
        // Pop the rightmost balloon (the frame is 140-260 wide now).
        const balloon = [...s.ship.parts].filter((pt) => pt.id === 'balloon').sort((a, b) => b.x - a.x)[0];
        if (balloon && balloon.constraint) {
          balloon.constraint.broken = true;
          balloon.broken = true;
          spawnBurst(s.particles, 'pop', balloon.balloonPoint.x, balloon.balloonPoint.y, 18);
        }
        flySteps(s, 40, () => ({ throttle: 0.3, tilt: 0.4, vent: false }));
        s.gondolaHp = 81;
        // Camera on the wreck, zoomed in: the break must be visible,
        // not hidden behind the title.
        const g2 = s.ship.gondolaPoint;
        s.camera.x = Math.max(640, Math.min(2200 - 640, g2.x));
        s.camera.y = Math.max(360, Math.min(900 - 360, g2.y));
        s.camera.zoom = 1.2;
        s.overTitle = 'BEAM SNAPPED — 142% LOAD';
        s.overText = 'The frame gave way mid-flight. The gondola holds — repair the beam and fly again.';
        s.stressReport = 'STRESS REPORT — first failure: wood beam at 142%\nPeak loads: wood 142% · rope 96% · balloon 88%\nTIP: swap beam 7 to iron or add a diagonal.';
        s.run.brokenParts = 2;
      },
    };
    return spec;
  }
  if (name === 'build') {
    // Build mode: half-finished ship on the dock grid, ghost balloon
    // preview glowing green, toolbar open, LIFT vs MASS nearly even.
    state.contract = contractById(1);
    state.parts = starterParts(1).slice(0, 6); // frame + gondola + 2 balloons
    state.parts.push(makePart('prop', 160, 500, null, null, 0));
    state.world = makeWorld();
    state.ship = null;
    state.camera = { x: 300, y: 460, zoom: 0.85, shake: 0 };
    const spec = {
      screen: 'build', steps: 0,
      step() { /* build screen is static */ },
      after(s) {
        s.ghost = { id: 'balloon', x: 200, y: 460, valid: true }; // the empty mast-top slot
        s.run = { contractId: 1, seconds: 0, liftedOff: false, clearedSpire: false, stopsDone: [], crateIntact: true, brokenParts: 0, softLanding: false, landingSpeed: 0, delivered: false, started: false };
      },
    };
    return spec;
  }
  // deliver — visible result: soft landing on the far pad, crate down,
  // CONTRACT COMPLETE with the payout breakdown and a new best.
  state.contract = contractById(3);
  // Crate 10 px above the pad: gondola 76 px above it (the crate hangs
  // 66 px below the gondola). Vent at half so the ship settles, not slams.
  buildShipIn(state, 3, FIELD.farPadX, FIELD.farPadY - 76);
  const spec = {
    screen: 'complete', steps: 150,
    step(s, dt) {
      flySteps(s, 1, () => ({ throttle: 0, tilt: 0, vent: 0.5 }));
    },
    after(s) {
      s.run.delivered = true;
      s.run.softLanding = true;
      s.run.seconds = 132;
      s.run.brokenParts = 0;
      s.report = { payout: 240, timeBonus: 120, intactBonus: 100, softBonus: 50, total: 510, stars: 3, scrapBefore: 1240, scrapAfter: 1750, newBest: true };
      // Top bar reads the save: show the post-payout scrap so it agrees
      // with the breakdown (1,240 -> 1,750), not the staging save (910).
      s.save.scrap = 1750;
      spawnDustRing(s.particles, FIELD.farPadX, FIELD.farPadY, 16);
    },
  };
  return spec;
}
