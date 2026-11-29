// config.js — every tuning number, part table, contract table and colour
// in one place. The simulation reads these raw: no hidden numbers anywhere.
export const STEP = 1 / 60; // fixed timestep (seconds)
export const GRAV = 420; // px/s^2, gravity on every point
export const MAX_SPEED = 420; // px/s, velocity clamp (keeps chaos fair)
export const SOLVER_ITERS = 10; // constraint solver passes per step
export const BREAK_STEPS = 3; // steps above 100% stress before a part snaps
export const MAX_MASS = 120; // kg, dock crane limit
export const MAX_PARTS = 12; // parts per ship (dock rack limit — heavy
// contracts need 5 balloons + a 3-beam frame + gondola + prop + crate = 12)
export const THRUST_FORCE = 4200; // force units of one propeller at full throttle
export const LIFT_PER_CELL = 18; // kg of lift per balloon cell
export const WIND_BASE = 6; // m/s base wind, canyon blows left-to-right
export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const WORLD_W = 2200; // canyon length in px
export const WORLD_H = 900; // canyon depth in px
export const GRID = 16; // build grid cell in px
export const SNAP = 8; // placement snap in px

// FIELD — the canyon. groundY(x) is the terrain height; spires are circles.
export const FIELD = {
  dockX: 120, // dockyard centre on the left cliff
  dockTopY: 560, // left cliff top
  farPadX: 2050, // far landing pad centre on the right cliff
  farPadY: 560, // right cliff top
  midPadX: 1120, // middle platform centre
  midPadY: 640,
  riverY: 860, // canyon floor (river — falling in is a fail)
  spires: [
    { x: 700, y: 760, r: 52 }, // sharp rock, pops balloons
    { x: 1520, y: 770, r: 58 },
  ],
};

export function groundY(x) {
  if (x < 250) return FIELD.dockTopY;
  if (x < 420) return FIELD.dockTopY + ((x - 250) / 170) * (FIELD.riverY - FIELD.dockTopY);
  if (x >= 1050 && x <= 1190) return FIELD.midPadY;
  if (x > 1780 && x < 1950) return FIELD.riverY - ((x - 1780) / 170) * (FIELD.riverY - FIELD.farPadY);
  if (x >= 1950) return FIELD.farPadY;
  return FIELD.riverY;
}

// PARTS — id, label, mass kg, scrap cost, strength % (100 = wood baseline),
// lift kg, thrust, and what the toolbar prints. Numbers are the physics.
export const PARTS = [
  { id: 'balloon', label: 'BALLOON', mass: 4, cost: 60, strength: 40, lift: 18, thrust: 0, tip: 'Lift +18 kg · pops on spikes/birds' },
  { id: 'wood', label: 'WOOD BEAM', mass: 6, cost: 20, strength: 100, lift: 0, thrust: 0, tip: 'Stiff beam · strength 100% · cheap' },
  { id: 'iron', label: 'IRON BEAM', mass: 14, cost: 55, strength: 250, lift: 0, thrust: 0, tip: 'Stiff beam · strength 250% · heavy' },
  { id: 'rope', label: 'ROPE', mass: 1, cost: 10, strength: 90, lift: 0, thrust: 0, tip: 'Pulls only · cargo hangs like a pendulum' },
  { id: 'prop', label: 'PROPELLER', mass: 8, cost: 80, strength: 80, lift: 0, thrust: 30, tip: 'Thrust 30 N · needs a beam mount' },
  { id: 'gondola', label: 'GONDOLA', mass: 20, cost: 0, strength: 200, lift: 0, thrust: 0, tip: 'Core of the ship · if it breaks, the run ends' },
  { id: 'crate', label: 'CRATE', mass: 12, cost: 0, strength: 60, lift: 0, thrust: 0, tip: 'Payload · fragile crates break over 8 m/s impact' },
  { id: 'ballast', label: 'BALLAST', mass: 10, cost: 35, strength: 120, lift: 0, thrust: 0, tip: 'B drops sand (3x) · +6 kg lift each' },
  { id: 'sail', label: 'SAIL', mass: 5, cost: 45, strength: 70, lift: 0, thrust: 0, tip: 'Catches wind · tears in gusts over 22 m/s' },
  { id: 'spring', label: 'SPRING', mass: 7, cost: 40, strength: 120, lift: 0, thrust: 0, tip: 'Landing strut · absorbs 40% of impact' },
];

// CONTRACTS — 6 ranked jobs. wind is m/s, gust is peak m/s.
export const CONTRACTS = [
  { id: 1, name: 'First Crossing', cargoKg: 8, fragile: false, wind: 4, gust: 5, stops: ['far'], payout: 100, timePar: 180, win: 'deliver the light crate', lose: 'gondola breaks or crate lost', tip: 'Tutorial: 3 balloons + 1 propeller fly fine.' },
  { id: 2, name: 'Heavy Haul', cargoKg: 25, fragile: false, wind: 8, gust: 12, stops: ['far'], payout: 180, timePar: 180, win: 'deliver both heavy crates', lose: 'gondola breaks or crate lost', tip: 'Needs iron beams + 4 balloons. Iron unlocks here.' },
  { id: 3, name: 'Fragile Glass', cargoKg: 12, fragile: true, wind: 8, gust: 12, stops: ['far'], payout: 240, timePar: 200, win: 'deliver the glass crate intact', lose: 'gondola breaks or crate lost', tip: 'Impact over 8 m/s shatters glass. Spring struts help.' },
  { id: 4, name: 'Two Stops', cargoKg: 10, fragile: false, wind: 9, gust: 14, stops: ['mid', 'far'], payout: 300, timePar: 240, win: 'land soft on both pads', lose: 'gondola breaks or crate lost', tip: 'Touch the middle platform first, then the far pad.' },
  { id: 5, name: 'Storm Run', cargoKg: 25, fragile: false, wind: 14, gust: 22, stops: ['far'], payout: 360, timePar: 150, win: 'deliver the heavy crate in the storm', lose: 'gondola breaks or crate lost', tip: 'Fly between gusts. Sails tear above 22 m/s.' },
  { id: 6, name: 'Night Mail', cargoKg: 9, fragile: false, wind: 10, gust: 16, stops: ['far'], payout: 400, timePar: 180, win: 'deliver the mail crate at night', lose: 'gondola breaks or crate lost', tip: 'Fog cuts sight. Follow the windsock and lamps.' },
];

export const COLORS = {
  skyTop: '#7fa8cf', skyMid: '#a8c4dd', skyLow: '#d9c9a3',
  cliff: '#8a6f56', cliffDark: '#6b5442', rock: '#7d7468',
  river: '#4d7d99', wood: '#a97c50', woodDark: '#7d5a38',
  iron: '#8d97a3', ironDark: '#5d6670', cloth: '#d94f3d',
  clothAlt: '#e8c85a', rope: '#c9b18c', brass: '#c9a227',
  panel: 'rgba(12,18,28,0.82)', panelEdge: '#3a4a5c',
  text: '#f2ead8', dim: '#aab8c4', good: '#7fd07f', warn: '#f0b23e',
  bad: '#ef5b4a', accent: '#ffd34d',
};
