// contracts.js — the 6 ranked jobs: objectives, stars, scoring and scrap.
// A contract is a goal beyond free play; the HUD prints its WIN and LOSE.
import { CONTRACTS } from './config.js';

export function contractById(id) {
  return CONTRACTS.find((c) => c.id === id) || CONTRACTS[0];
}

export function contractList() { return CONTRACTS; }

// HAUL SCORE = payout + time bonus (<=120) + intact bonus (<=100) +
// soft-landing bonus (<=50). A clean run pays up to 570 on contract 3.
export function scoreDelivery(run) {
  const c = contractById(run.contractId);
  const timeBonus = Math.max(0, Math.round(120 * (1 - run.seconds / (c.timePar * 1.6))));
  const intactBonus = run.brokenParts === 0 ? 100 : run.brokenParts === 1 ? 40 : 0;
  const softBonus = run.softLanding ? 50 : run.landingSpeed < 8 ? 20 : 0;
  const total = c.payout + timeBonus + intactBonus + softBonus;
  return { payout: c.payout, timeBonus, intactBonus, softBonus, total };
}

// Stars: 1 = delivered, 2 = nothing lost, 3 = the contract's time/soft bar.
export function awardStars(run) {
  const c = contractById(run.contractId);
  if (!run.delivered) return 0;
  let stars = 1;
  if (run.brokenParts === 0) stars = 2;
  if (run.brokenParts === 0 && run.seconds <= c.timePar && run.softLanding) stars = 3;
  return stars;
}

// Objectives for the HUD checklist: each has a label and a done flag.
export function contractObjectives(run) {
  const c = contractById(run.contractId);
  const stops = c.stops.map((s) => (s === 'mid' ? 'Land on the middle platform' : 'Land on the far pad'));
  const list = [{ label: 'Lift off', done: run.liftedOff }, { label: 'Clear the spire', done: run.clearedSpire }];
  for (const s of stops) list.push({ label: s, done: run.stopsDone.includes(s === 'Land on the middle platform' ? 'mid' : 'far') });
  list.push({ label: c.fragile ? 'Crate intact (glass)' : 'Crate intact', done: run.crateIntact });
  return list;
}

// Scrap economy: payout + bonuses, ×1.5 streak when contracts land in a
// row without a crash. Unlocks gate parts by contract number.
export function scrapEarned(run, streak) {
  const s = scoreDelivery(run);
  return Math.round(s.total * (streak >= 2 ? 1.5 : 1));
}

export function unlockedParts(contractId, starsTotal) {
  const open = ['balloon', 'wood', 'rope', 'prop', 'gondola', 'crate'];
  if (contractId >= 2 || starsTotal >= 3) open.push('iron', 'sail', 'ballast');
  if (contractId >= 3 || starsTotal >= 6) open.push('spring');
  return open;
}
