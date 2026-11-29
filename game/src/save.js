// save.js — localStorage: best score, stars per contract, scrap, unlocks.
// Nothing else persists; the game never needs a server.
const KEY = 'skyhaul-save-v1';

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { best: 0, stars: {}, scrap: 400, contract: 1, streak: 0, muted: false };
    const s = JSON.parse(raw);
    return { best: 0, stars: {}, scrap: 400, contract: 1, streak: 0, muted: false, ...s };
  } catch {
    return { best: 0, stars: {}, scrap: 400, contract: 1, streak: 0, muted: false };
  }
}

export function saveProgress(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ }
}

export function totalStars(save) {
  return Object.values(save.stars || {}).reduce((a, b) => a + b, 0);
}
