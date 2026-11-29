// main.js — boot, fixed-step loop, screens (title / build / fly / pause /
// over / complete), collision, win/lose, and the ?shot= staging hook.
// The game is fully playable: build, launch, fly, deliver, crash, repair.
import { STEP, GRAV, FIELD, groundY, CONTRACTS, CANVAS_W, CANVAS_H, WORLD_W, GRID } from './config.js';
import { createRandom } from './rng.js';
import { makeWorld, stepWorld, pointVelocity, clampSpeeds } from './physics.js';
import { applyForces, windAt, nextGustIn, liftVersusMass } from './forces.js';
import { assembleShip, shipTotals, shipState, findFirstFailure, dropBallast } from './ship.js';
import { makePart, partCost, partMass } from './parts.js';
import { contractById, contractObjectives, scoreDelivery, awardStars, scrapEarned, unlockedParts } from './contracts.js';
import { loadSave, saveProgress, totalStars } from './save.js';
import { createInput, snapToGrid, pushUndo, undo, redo, mirrorParts } from './input.js';
import { createRenderer } from './render.js';
import { makeParticles, spawnBurst, spawnDustRing, updateParticles, setParticleSeed } from './particles.js';
import { playThud, playCrack, playPop, playCreak, playChime, playClick, startHum, setHum, stopHum, setMuted } from './audio.js';
import { stageShot, starterParts } from './shots.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 7);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const save = loadSave();
const rng = createRandom(SEED);
const renderer = createRenderer(canvas, SEED);
const input = createInput(canvas);
const particles = makeParticles();

const state = {
  screen: 'title',
  world: makeWorld(),
  ship: null,
  parts: [],
  contract: contractById(save.contract || 1),
  run: null,
  camera: { x: 300, y: 460, zoom: 0.85, shake: 0 },
  time: 0,
  throttle: 0,
  tilt: 0,
  vent: false, ventLevel: 0,
  propSpin: 0,
  wind: 0,
  help: false,
  ghost: null,
  dragStart: null,
  birds: [],
  particles, // shared with shots.js (spawnBurst in staged scenes)
  save, // staged shots set save.scrap so the HUD agrees with the payout
  overTitle: '', overText: '', stressReport: '', report: null,
  shotSteps: 0, shotFrozen: false, paints: 0,
};
window.__skyhaul = state; // play-test hook (read-only from outside)

// ---------- run / state ----------

function newRun(contractId) {
  return {
    contractId, seconds: 0, liftedOff: false, clearedSpire: false,
    stopsDone: [], crateIntact: true, brokenParts: 0, softLanding: false,
    landingSpeed: 0, delivered: false, started: false,
  };
}

function startBuild(contractId) {
  state.contract = contractById(contractId);
  state.parts = starterParts(contractId);
  state.run = newRun(contractId);
  state.world = makeWorld();
  state.ship = null;
  state.screen = 'build';
  state.camera = { x: 300, y: 460, zoom: 0.85, shake: 0 };
  state.help = false;
  state.overTitle = ''; state.report = null;
  input.undoStack.length = 0; input.redoStack.length = 0;
}

function launch() {
  const totals = shipTotals({ parts: state.parts });
  if (!state.parts.some((p) => p.id === 'gondola')) {
    state.run = state.run || newRun(state.contract.id);
    flashBanner('NO GONDOLA — the ship needs its core', '#ef5b4a', 2);
    return;
  }
  state.world = makeWorld();
  state.ship = assembleShip(state.world, state.parts, state.contract.cargoKg);
  state.run = newRun(state.contract.id);
  state.run.started = true;
  state.gondolaHp = 100;
  state.screen = 'fly';
  state.throttle = 0;
  startHum();
  playClick();
}

function backToBuild(repairAll) {
  if (repairAll) for (const p of state.parts) { p.broken = false; p.stress = 0; }
  state.world = makeWorld();
  state.ship = null;
  state.screen = 'build';
  stopHum();
}

// ---------- banners ----------

let banner = null, bannerUntil = 0, bannerColor = '#f0b23e';
function flashBanner(text, color, seconds) {
  banner = text; bannerColor = color || '#f0b23e'; bannerUntil = state.time + seconds;
}

// ---------- collision ----------

function collideWorld(world) {
  const ship = state.ship;
  if (!ship) return;
  for (const p of world.points) {
    // Ground / cliffs
    const gy = groundY(p.x);
    if (p.y > gy - 2) {
      const v = pointVelocity(p);
      const speed = Math.hypot(v.x, v.y);
      p.y = gy - 2;
      if (v.y > 0) p.py = p.y + v.y * STEP * 0.4; // bounce damped
      p.x -= (p.x - p.px) * 0.3; // ground friction
      if (speed > 90 && p.kind !== 'foot') onImpact(p, speed);
    }
    // Spires: sharp rock pops balloons, cracks beams
    for (const s of FIELD.spires) {
      const dx = p.x - s.x, dy = p.y - (s.y - 20);
      const d = Math.hypot(dx, dy);
      if (d < s.r) {
        const nx = dx / (d || 1), ny = dy / (d || 1);
        p.x = s.x + nx * s.r; p.y = (s.y - 20) + ny * s.r;
        if (p.kind === 'balloon') popBalloon(p);
        else if (Math.hypot(pointVelocity(p).x, pointVelocity(p).y) > 120) onImpact(p, 140);
      }
    }
    // River: crate in the water is lost
    if (p.kind === 'crate' && p.y > FIELD.riverY - 4 && p.x > 420 && p.x < 1780) {
      if (state.run && state.run.crateIntact) {
        state.run.crateIntact = false;
        spawnBurst(particles, 'splash', p.x, FIELD.riverY, 16);
        failRun('CRATE LOST TO THE RIVER', 'The cargo sank. Repair and retry — the scrap stays.');
      }
    }
    // Birds: a balloon that touches a bird pops
    if (p.kind === 'balloon') {
      for (const b of state.birds) {
        if (Math.hypot(p.x - b.x, p.y - b.y) < 34) popBalloon(p);
      }
    }
  }
}

function onImpact(p, speed) {
  const ship = state.ship;
  if (!ship) return;
  const hard = speed > 200;
  state.camera.shake = Math.min(10, speed / 30);
  playThud(speed / 60);
  spawnDustRing(particles, p.x, groundY(p.x), hard ? 18 : 8);
  if (p.kind === 'crate') {
    state.run.landingSpeed = speed;
    if (state.contract.fragile && speed > 112) {
      state.run.crateIntact = false;
      spawnBurst(particles, 'debris', p.x, p.y, 14);
      flashBanner('GLASS SHATTERED — over 8 m/s impact', '#ef5b4a', 2.5);
    }
  }
  if (p.kind === 'gondola') {
    state.gondolaHp = Math.max(0, (state.gondolaHp ?? 100) - Math.round(speed / 12));
    if (state.gondolaHp <= 0) failRun('GONDOLA DESTROYED', 'The core broke on impact. Repair and retry — the scrap stays.');
  }
  if (p.kind === 'foot') {
    // Spring strut absorbs 40%: soft landing reads the foot impact.
    state.run.landingSpeed = speed * 0.6;
  }
}

function popBalloon(p) {
  const ship = state.ship;
  if (!ship) return;
  for (const c of ship.constraints) {
    if (c.broken) continue;
    if ((c.a === p || c.b === p) && c.partId === 'balloon') {
      c.broken = true;
      const part = ship.parts.find((pt) => pt.balloonPoint === p);
      if (part) part.broken = true;
      spawnBurst(particles, 'pop', p.x, p.y, 18);
      playPop();
      state.world.events.push('BALLOON POPPED');
      break;
    }
  }
}

function failRun(title, text) {
  if (state.screen !== 'fly') return;
  state.screen = 'over';
  state.overTitle = title;
  state.overText = text;
  const fail = findFirstFailure(state.world);
  if (fail) {
    const loads = fail.peakLoads.map((l) => `${l.part} ${l.load}%`).join(' · ');
    state.stressReport = `STRESS REPORT — first failure: ${fail.first.part} at ${fail.first.load}%\nPeak loads: ${loads}\nTIP: swap the failed part to iron or add a diagonal.`;
  } else {
    state.stressReport = '';
  }
  state.run.brokenParts = state.ship ? state.ship.parts.filter((p) => p.broken).length : 0;
  save.streak = 0; saveProgress(save);
  stopHum();
  playCrack();
}

function completeRun() {
  const run = state.run;
  run.delivered = true;
  const score = scoreDelivery(run);
  const stars = awardStars(run);
  const scrapBefore = save.scrap;
  const earned = scrapEarned(run, save.streak);
  save.scrap += earned;
  save.stars[run.contractId] = Math.max(save.stars[run.contractId] || 0, stars);
  const newBest = score.total > save.best;
  if (newBest) save.best = score.total;
  save.streak = (save.streak || 0) + 1;
  if (save.contract === run.contractId && save.contract < 6) save.contract++;
  saveProgress(save);
  state.report = { ...score, stars, scrapBefore, scrapAfter: save.scrap, newBest };
  state.screen = 'complete';
  stopHum();
  playChime();
}

// ---------- flight step ----------

function flightStep(dt) {
  const run = state.run;
  const ship = state.ship;
  if (!ship) return;
  run.seconds += dt;
  // Input -> throttle / vent / tilt. Venting is progressive: holding ↓
  // vents more gas over ~1.5 s (lift down to 40%), releasing refills the
  // valve fast — tap to sink a little, hold to drop. A binary vent fell
  // out of the sky and slammed the dock (gondola 43% in the first test).
  const keys = input.keys;
  state.throttle = (keys[' '] || keys['arrowup']) ? 1 : 0;
  state.ventLevel = Math.max(0, Math.min(1, (state.ventLevel || 0) + (keys['arrowdown'] ? dt * 0.7 : -dt * 1.5)));
  state.vent = state.ventLevel > 0.05;
  state.tilt = (keys['arrowleft'] ? -1 : 0) + (keys['arrowright'] ? 1 : 0);
  state.propSpin += state.throttle * dt * 22;
  setHum(state.throttle * 0.8);
  stepWorld(state.world, dt,
    (w) => applyForces(w, dt, ship, { throttle: state.throttle, tilt: state.tilt, vent: state.ventLevel || 0 }, state.contract),
    collideWorld);
  // Creak when any beam is over 70% stress
  const hot = ship.constraints.find((c) => !c.broken && c.stress > 70);
  if (hot && Math.random() < 0.1) playCreak(hot.stress / 100);
  // Break events already logged by physics; crack sound on new breaks
  if (state.world.brokenCount > (state._broke || 0)) {
    state._broke = state.world.brokenCount;
    playCrack();
    state.camera.shake = Math.max(state.camera.shake, 4);
    const last = state.world.events[state.world.events.length - 1];
    if (last) spawnBurst(particles, 'debris', ship.gondolaPoint.x, ship.gondolaPoint.y, 10);
  }
  // Objectives
  const s = shipState(ship);
  if (s.y < 480) run.liftedOff = true;
  if (s.x > 800) run.clearedSpire = true;
  // Landings
  checkLanding(s);
  // Camera follows the gondola
  state.camera.x = Math.max(640, Math.min(WORLD_W - 640, s.x));
  state.camera.y = Math.max(360, Math.min(900 - 360, s.y));
  state.camera.shake *= 0.88;
  // Birds drift with the wind
  for (const b of state.birds) {
    b.x += (state.wind * 0.4 + 12) * dt;
    if (b.x > WORLD_W) b.x = 100;
  }
  updateParticles(particles, dt, state.wind);
}

function checkLanding(s) {
  const run = state.run;
  const g = state.ship.gondolaPoint;
  if (!g) return;
  // The ship lands on its LOWEST part (the crate hangs 66 px below the
  // gondola, the spring feet 44 px) — the gondola itself never touches.
  const lowest = state.ship.points.reduce((m, p) => Math.max(m, p.y), -Infinity);
  const vy = Math.abs(s.vy);
  // Middle platform (contract 4, first stop)
  if (run.contractId === 4 && !run.stopsDone.includes('mid')
    && Math.abs(g.x - FIELD.midPadX) < 70 && Math.abs(lowest - FIELD.midPadY) < 14 && vy < 150) {
    run.stopsDone.push('mid');
    flashBanner('STOP 1 DONE — middle platform', '#7fd07f', 2);
    playChime();
  }
  // Far pad
  if (Math.abs(g.x - FIELD.farPadX) < 90 && Math.abs(lowest - FIELD.farPadY) < 14 && vy < 200) {
    if (run.contractId === 4 && !run.stopsDone.includes('mid')) {
      flashBanner('STOP AT THE MIDDLE PLATFORM FIRST', '#f0b23e', 2);
      return;
    }
    if (!run.delivered) {
      run.softLanding = vy < 112;
      run.stopsDone.push('far');
      run.brokenParts = state.ship.parts.filter((p) => p.broken).length;
      completeRun();
    }
  }
  // Gondola in the river
  if (g.y > FIELD.riverY - 4 && g.x > 420 && g.x < 1780) {
    spawnBurst(particles, 'splash', g.x, FIELD.riverY, 20);
    failRun('DITCHED IN THE RIVER', 'The airship went down in the canyon. Repair and retry — the scrap stays.');
  }
}

// ---------- build mode ----------

function buildClick(x, y) {
  // Toolbar hit?
  if (x >= 8 && x <= 176 && y >= 66 && y <= 626) {
    const idx = Math.floor((y - 94) / 52);
    if (idx >= 0 && idx < 10) {
      const partId = ['balloon', 'wood', 'iron', 'rope', 'prop', 'gondola', 'crate', 'ballast', 'sail', 'spring'][idx];
      const unlocked = unlockedParts(state.contract.id, totalStars(save));
      if (!unlocked.includes(partId)) { flashBanner('LOCKED — finish earlier contracts', '#f0b23e', 2); return; }
      input.selected = partId;
      playClick();
    }
    return;
  }
  // World click: place the selected part (beams/ropes need a drag)
  const w = worldFromScreen(x, y);
  const snapped = snapToGrid(w.x, w.y, input.altSnap);
  // Clicking a broken part repairs it (free).
  const broken = state.parts.find((p) => p.broken && Math.hypot(p.x - snapped.x, p.y - snapped.y) < 26);
  if (broken) {
    broken.broken = false; broken.stress = 0;
    playClick();
    flashBanner(`${broken.id.toUpperCase()} REPAIRED`, '#7fd07f', 1.5);
    return;
  }
  const id = input.selected;
  if (id === 'wood' || id === 'iron' || id === 'rope') {
    state.dragStart = snapped;
    return;
  }
  placeSingle(id, snapped);
}

function buildRelease(x, y) {
  if (!state.dragStart) return;
  const w = worldFromScreen(x, y);
  const end = snapToGrid(w.x, w.y, input.altSnap);
  const start = state.dragStart;
  state.dragStart = null;
  const len = Math.hypot(end.x - start.x, end.y - start.y);
  if (len < 24 || len > 260) { flashBanner('Beam too short or too long (24–260 px)', '#f0b23e', 2); return; }
  placePart(input.selected, start.x, start.y, end.x, end.y);
}

function placeSingle(id, at) {
  if (id === 'gondola' && state.parts.some((p) => p.id === 'gondola')) {
    flashBanner('Only one gondola per ship', '#f0b23e', 2);
    return;
  }
  if (id === 'crate') {
    // A crate hangs from the nearest node above it on a rope.
    const above = nearestNode(at.x, at.y - 60, 90);
    if (!above) { flashBanner('Place a crate under a beam or node', '#f0b23e', 2); return; }
    pushUndo(input, state.parts);
    const crate = makePart('crate', at.x, at.y);
    crate.cargoKg = state.contract.cargoKg;
    crate.fragile = state.contract.fragile;
    state.parts.push(crate);
    state.parts.push(makePart('rope', above.x, above.y, at.x, at.y));
    playClick();
    return;
  }
  placePart(id, at.x, at.y);
}

function placePart(id, x, y, ax = null, ay = null) {
  if (state.parts.length >= 12) { flashBanner('PARTS 12/12 — the dock rack is full', '#f0b23e', 2); return; }
  const totals = shipTotals({ parts: state.parts });
  const cost = partCost(id);
  if (save.scrap < cost) { flashBanner(`Need ${cost} scrap (have ${save.scrap})`, '#f0b23e', 2); return; }
  if (totals.mass + partMass(id) > 120 && id !== 'balloon') {
    flashBanner('MASS 120 kg — the dock crane refuses', '#f0b23e', 2);
    return;
  }
  pushUndo(input, state.parts);
  save.scrap -= cost;
  state.parts.push(makePart(id, x, y, ax, ay, id === 'prop' ? 0 : 0));
  playClick();
}

function nearestNode(x, y, maxD) {
  let best = null, bd = maxD;
  for (const p of state.parts) {
    for (const [px, py] of [[p.x, p.y], [p.ax, p.ay]]) {
      if (px === null) continue;
      const d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = { x: px, y: py }; }
    }
  }
  return best;
}

function worldFromScreen(sx, sy) {
  const cam = state.camera;
  return {
    x: cam.x + (sx - CANVAS_W / 2) / cam.zoom,
    y: cam.y + (sy - CANVAS_H / 2) / cam.zoom,
  };
}

function screenFromWorld(wx, wy) {
  const cam = state.camera;
  return {
    x: (wx - cam.x) * cam.zoom + CANVAS_W / 2,
    y: (wy - cam.y) * cam.zoom + CANVAS_H / 2,
  };
}

// ---------- keyboard ----------

input.onKey = (key, e) => {
  // M does two jobs by screen: mirror in build mode, mute everywhere else.
  if (key === 'm') {
    if (state.screen === 'build') {
      pushUndo(input, state.parts);
      state.parts = mirrorParts(state.parts);
      playClick();
      flashBanner('SHIP MIRRORED', '#7fd07f', 1.5);
    } else {
      save.muted = !save.muted; setMuted(save.muted); saveProgress(save);
    }
    return;
  }
  if (key === 'h') { state.help = !state.help; return; }
  if (key === 'p' && state.screen === 'fly') { state.screen = 'pause'; stopHum(); return; }
  if (key === 'p' && state.screen === 'pause') { state.screen = 'fly'; startHum(); return; }
  if (key === 'escape') {
    if (state.screen === 'pause' || state.screen === 'build' || state.screen === 'over' || state.screen === 'complete') {
      state.screen = 'title'; stopHum();
    }
    return;
  }
  if (key === 'enter') {
    if (state.screen === 'title') { startBuild(save.contract || 1); return; }
    if (state.screen === 'build') { launch(); return; }
    if (state.screen === 'over') { backToBuild(true); return; }
    if (state.screen === 'complete') { startBuild(Math.min(6, save.contract || 1)); return; }
  }
  if (key === ' ' && state.screen === 'build') { e.preventDefault(); launch(); return; }
  if (key === 'b' && state.screen === 'fly' && state.ship) {
    if (dropBallast(state.ship)) { flashBanner('BALLAST DROPPED — +6 kg lift', '#7fd07f', 1.5); playClick(); }
    return;
  }
  if (state.screen !== 'build') return;
  // Build-mode keys
  const sel = ['balloon', 'wood', 'iron', 'rope', 'prop', 'gondola', 'crate', 'ballast', 'sail', 'spring'];
  const num = parseInt(key, 10);
  if (num >= 1 && num <= 9) { input.selected = sel[num - 1]; return; }
  if (key === '0') { input.selected = sel[9]; return; }
  if (key === 'z' && (e.ctrlKey || e.metaKey)) { state.parts = undo(input, state.parts); return; }
  if (key === 'y' && (e.ctrlKey || e.metaKey)) { state.parts = redo(input, state.parts); return; }
  if (key === 'r') {
    // Rotate the propeller under the cursor (or the last prop).
    const prop = [...state.parts].reverse().find((pt) => pt.id === 'prop');
    if (prop) { prop.angle = (prop.angle || 0) + (e.shiftKey ? Math.PI / 180 : Math.PI / 12); playClick(); }
    return;
  }
  if (key === 'c') {
    const w = worldFromScreen(input.mouse.x, input.mouse.y);
    const near = state.parts.find((pt) => Math.hypot(pt.x - w.x, pt.y - w.y) < 30);
    if (near) {
      pushUndo(input, state.parts);
      state.parts.push({ ...near, x: near.x + 32, ax: near.ax === null ? null : near.ax + 32 });
      playClick();
    }
    return;
  }
  if (key === 'x') {
    const w = worldFromScreen(input.mouse.x, input.mouse.y);
    const i = state.parts.findIndex((pt) => Math.hypot(pt.x - w.x, pt.y - w.y) < 30);
    if (i >= 0) { pushUndo(input, state.parts); state.parts.splice(i, 1); playClick(); }
    return;
  }
};

input.onClick = (x, y) => {
  if (state.screen === 'title') {
    // Click a contract row on the title screen.
    const cy = y;
    if (cy > 500 && cy < 640) {
      const idx = Math.floor((cy - 500) / 24);
      if (idx >= 0 && idx < 6) { startBuild(idx + 1); return; }
    }
    startBuild(save.contract || 1);
    return;
  }
  if (state.screen === 'build') { buildClick(x, y); return; }
  if (state.screen === 'over' || state.screen === 'complete') return;
};

input.onErase = (x, y) => {
  if (state.screen !== 'build') return;
  const w = worldFromScreen(x, y);
  const i = state.parts.findIndex((p) => Math.hypot(p.x - w.x, p.y - w.y) < 30);
  if (i >= 0) { pushUndo(input, state.parts); state.parts.splice(i, 1); playClick(); }
};

canvas.addEventListener('mouseup', (e) => {
  if (state.screen === 'build' && state.dragStart) buildRelease(e.offsetX, e.offsetY);
});

// ---------- HUD data ----------

function uiData() {
  const totals = state.ship ? shipTotals(state.ship) : shipTotals({ parts: state.parts });
  const run = state.run || newRun(state.contract.id);
  const objectives = contractObjectives({ ...run, contractId: state.contract.id, stopsDone: run.stopsDone || [] });
  return {
    contract: state.contract,
    save, scrap: save.scrap, best: save.best,
    starsTotal: totalStars(save),
    haul: state.report ? state.report.total : 0,
    streak: save.streak || 0,
    totals, partCount: state.parts.length,
    objectives,
    wind: state.wind, gustIn: nextGustIn(state.time), nextGust: state.contract.gust * 14,
    windFn: (t) => windAt(t, state.contract),
    time: state.time,
    timer: fmtTime(run.seconds),
    events: state.world ? state.world.events : [],
    // The banner can come from the live game (module banner) or from a
    // staged shot (state.banner, set by shots.js after()).
    banner: state.banner ? (state.time < (state.bannerUntil || Infinity) ? state.banner : null) : (banner && state.time < bannerUntil ? banner : null),
    bannerSub: state.bannerSub || (banner && state.time < bannerUntil ? '' : null),
    bannerColor: state.bannerColor || bannerColor,
    showToolbar: !!state.showToolbar,
    gondolaHp: state.gondolaHp ?? 100,
    screen: state.screen,
    selectedPart: input.selected,
    unlocked: unlockedParts(state.contract.id, totalStars(save)),
    toolbar: true,
    report: state.report,
    overTitle: state.overTitle, overText: state.overText,
    stressReport: state.stressReport,
  };
}

function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

// ---------- main loop ----------

let last = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!last) last = now;
  let dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  // In shot mode the clock is frozen: the balloon bob, prop spin, wind
  // and gust timeline all read state.time, and a free-running clock made
  // two renders of the same seed differ.
  if (!state.shotFrozen) state.time += dt;
  state.wind = windAt(state.time, state.contract);
  if (banner && state.time >= bannerUntil) banner = null;
  if (!state.shotFrozen && state.screen === 'fly') {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) { flightStep(STEP); acc -= STEP; n++; }
    if (n === 5) acc = 0;
  } else if (state.screen === 'build') {
    // The build screen shows the ship being built: re-assemble it from
    // the parts every frame (cheap at <=12 parts) so every place, delete,
    // mirror, undo and repair is visible at once. The world is fresh each
    // frame here — the sim only runs in flight, where launch() builds a
    // new world anyway.
    state.world = makeWorld();
    state.ship = assembleShip(state.world, state.parts, state.contract.cargoKg);
    // Ghost preview follows the mouse in build mode.
    const w = worldFromScreen(input.mouse.x, input.mouse.y);
    const snapped = snapToGrid(w.x, w.y, input.altSnap);
    if (state.dragStart) {
      state.ghost = { id: input.selected, x: state.dragStart.x, y: state.dragStart.y, ax: snapped.x, ay: snapped.y, valid: true };
    } else if (input.selected === 'wood' || input.selected === 'iron' || input.selected === 'rope') {
      state.ghost = null;
    } else {
      state.ghost = { id: input.selected, x: snapped.x, y: snapped.y, valid: true };
    }
    updateParticles(particles, dt, state.wind);
  }
  // Birds: three flocks drifting with the wind (shared with collision).
  if (state.birds.length === 0) {
    for (let i = 0; i < 3; i++) state.birds.push({ x: 900 + i * 260, y: 300 + i * 46 });
  }
  const ui = uiData();
  renderer.draw({ world: state.world, ship: state.ship, particles, camera: state.camera, ui, screen: state.screen, time: state.time, wind: state.wind, throttle: state.throttle, propSpin: state.propSpin, ghost: state.ghost, birds: state.birds });
  if (state.help) drawHelp(ctx);
  if (SHOT) {
    state.paints++;
    if (state.paints >= 2 && !window.__shotReady) window.__shotReady = true;
  }
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(10,14,22,0.85)';
  ctx.fillRect(240, 120, 800, 480);
  ctx.strokeStyle = '#3a4a5c'; ctx.strokeRect(240.5, 120.5, 800, 480);
  ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 28px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('HOW TO FLY SKYHAUL', 270, 140);
  ctx.fillStyle = '#f2ead8'; ctx.font = '17px system-ui, sans-serif';
  const lines = [
    'BUILD: pick a part (1–0), click to place. Drag for beams and ropes.',
    'R rotate 15° · Shift+R 1° · Alt free place · Ctrl+Z undo · C copy · M mirror · X delete.',
    'Watch LIFT vs MASS: the ship only flies when lift beats mass.',
    'LAUNCH: SPACE or Enter. SPACE / ↑ throttle · ↓ vent gas to sink.',
    '← / → tilt the ship · B drop ballast (+6 kg lift, 3x per flight).',
    'Land soft on the far pad: under 8 m/s keeps glass crates whole.',
    'A beam over 100% stress for 3 steps snaps. Read the STRESS REPORT,',
    'reinforce the failed part, and fly again. P pause · H help · M mute.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, 270, 190 + i * 30));
  ctx.fillStyle = '#aab8c4';
  ctx.fillText('H to close', 270, 190 + lines.length * 30 + 10);
}

// ---------- boot ----------

function boot() {
  // Seed the birds.
  for (let i = 0; i < 3; i++) state.birds.push({ x: 900 + i * 260, y: 300 + i * 46 });
  if (SHOT) {
    // Staged screenshot: build the scene, run its fixed steps, freeze.
    const spec = stageShot(SHOT, state, SEED, {
      collide: collideWorld,
      land: () => { if (state.ship) checkLanding(shipState(state.ship)); },
    });
    state.shotSteps = spec.steps;
    for (let i = 0; i < spec.steps; i++) {
      if (spec.step) spec.step(state, STEP);
    }
    state.shotFrozen = true;
    state.screen = spec.screen;
    // Determinism: the staging steps spawn a variable number of
    // particles (landing bounces), which shifts the seeded RNG and made
    // the visible burst differ between loads. Clear the staging
    // particles and re-seed, so after() always spawns the same burst.
    state.particles.list.length = 0;
    setParticleSeed(SEED);
    if (spec.after) spec.after(state);
    // The HUD wind/timeline read state.time: match it to the sim's end
    // state (deterministic) instead of leaving it at 0.
    state.time = state.world.time;
    state.wind = windAt(state.time, state.contract);
  }
  requestAnimationFrame(frame);
}

boot();
