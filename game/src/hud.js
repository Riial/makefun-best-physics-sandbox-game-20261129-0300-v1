// hud.js — the 8 HUD blocks, drawn on canvas so they ride along into the
// screenshots. Key numbers are big (HAUL 44 px, banners 56 px) so the
// frame still reads at a 300 px thumbnail.
import { COLORS } from './config.js';
import { PARTS } from './config.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function text(ctx, s, x, y, size, color, weight = 'bold', align = 'left') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(s, x, y);
}

function fmt(n) { return n.toLocaleString('en-US'); }

// The whole HUD. `ui` carries: contract, save, totals, haul, best, streak,
// objectives, wind, gustIn, timer, events, banner, gondolaHp, screen,
// selectedPart, unlocked, stressLegend, scrap, mode.
export function drawHud(ctx, ui) {
  const W = 1280;
  // 1 — Progression top bar
  panel(ctx, 0, 0, W, 34);
  text(ctx, `SKYHAUL  ·  CONTRACT ${ui.contract.id}/6  ·  STARS ${ui.starsTotal}/18  ·  SCRAP ${fmt(ui.scrap)}`, 12, 7, 19, COLORS.text);
  text(ctx, `HAUL ${fmt(ui.haul)}  (BEST ${fmt(ui.best)})${ui.streak >= 2 ? '  ×1.5 STREAK' : ''}`, W - 12, 4, 24, COLORS.accent, 'bold', 'right');
  // 2 — WIN / LOSE printed on screen
  panel(ctx, 0, 34, W, 24);
  text(ctx, `WIN ${ui.contract.win}   ·   LOSE ${ui.contract.lose}`, 12, 39, 15, COLORS.dim);
  text(ctx, ui.timer, W - 12, 37, 17, COLORS.text, 'bold', 'right');
  // 8 — The moment: big event banner
  if (ui.banner) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    panel(ctx, 390, 76, 500, 64);
    ctx.restore();
    text(ctx, ui.banner, 640, 84, 40, ui.bannerColor || COLORS.warn, 'bold', 'center');
    if (ui.bannerSub) text(ctx, ui.bannerSub, 640, 122, 16, COLORS.dim, 'bold', 'center');
  }
  // 4 — Objective list with checkmarks (right top)
  drawObjectives(ctx, ui);
  // 5 — Wind / hazard panel (right, under objectives)
  drawWindPanel(ctx, ui);
  // 6 — Economy / resources (bottom left). Three short lines: the old
  // second line ran past the panel's right edge (PARTS .. GONDOLA 100%).
  panel(ctx, 8, 640, 300, 72);
  text(ctx, `LIFT ${ui.totals.lift} kg  /  MASS ${ui.totals.mass} kg`, 18, 648, 22, ui.totals.flies ? COLORS.good : COLORS.bad);
  text(ctx, `PARTS ${ui.partCount}/12  ·  MASS ${ui.totals.mass}/120 kg`, 18, 672, 15, COLORS.dim);
  text(ctx, `GONDOLA ${ui.gondolaHp}%`, 18, 692, 15, ui.gondolaHp > 50 ? COLORS.good : COLORS.bad);
  // 7 — Systems legend + controls (bottom centre). Two short lines: the
  // old single line ran past the panel (P pause was cut off).
  panel(ctx, 316, 640, 664, 72);
  text(ctx, 'LMB place · R rotate 15° · Shift+R 1° · Ctrl+Z undo · C copy · M mirror', 326, 648, 14, COLORS.dim);
  text(ctx, 'SPACE throttle · ↓ vent · B ballast · P pause · H help', 326, 672, 14, COLORS.dim);
  text(ctx, 'STRESS  ', 326, 694, 13, COLORS.text);
  stressChip(ctx, 390, 692, COLORS.good, '<50%');
  stressChip(ctx, 460, 692, COLORS.warn, '50–80%');
  stressChip(ctx, 540, 692, COLORS.bad, '>80% SNAP');
  // Event log (bottom right, above the wind panel)
  if (ui.events && ui.events.length) {
    panel(ctx, 988, 560, 284, 72);
    ui.events.slice(-3).forEach((e, i) => text(ctx, e, 998, 566 + i * 22, 14, i === 2 ? COLORS.warn : COLORS.dim));
  }
  // Build toolbar (left side) — only on the build screen
  if ((ui.screen === 'build' || ui.showToolbar) && ui.toolbar) drawToolbar(ctx, ui);
}

function stressChip(ctx, x, y, color, label) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 16, 16);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(label, x + 20, y + 1);
}

export function drawObjectives(ctx, ui) {
  panel(ctx, 988, 66, 284, 118);
  text(ctx, 'OBJECTIVES', 1000, 72, 15, COLORS.accent);
  ui.objectives.forEach((o, i) => {
    text(ctx, o.done ? '☑' : '☐', 1000, 94 + i * 22, 16, o.done ? COLORS.good : COLORS.dim);
    text(ctx, o.label, 1024, 95 + i * 22, 14, o.done ? COLORS.good : COLORS.text);
  });
}

export function drawWindPanel(ctx, ui) {
  panel(ctx, 988, 192, 284, 118);
  text(ctx, 'WIND', 1000, 198, 15, COLORS.accent);
  const dir = ui.wind >= 0 ? '→' : '←';
  text(ctx, `WIND ${dir} ${Math.abs(Math.round(ui.wind / 14))} m/s`, 1000, 220, 20, COLORS.text);
  text(ctx, `GUST IN ${Math.max(0, Math.ceil(ui.gustIn))}s  ·  NEXT ${Math.round(ui.nextGust / 14)} m/s`, 1000, 246, 14, COLORS.warn);
  // 30 s gust timeline
  ctx.fillStyle = '#22303f'; ctx.fillRect(1000, 268, 260, 26);
  for (let i = 0; i < 30; i++) {
    const t = ui.time + i;
    const w = ui.windFn ? ui.windFn(t) : 0;
    const h = Math.max(2, (w / 320) * 24);
    ctx.fillStyle = w > 240 ? COLORS.bad : w > 160 ? COLORS.warn : COLORS.good;
    ctx.fillRect(1000 + i * 8.6, 292 - h, 7, h);
  }
  text(ctx, 'HAZARDS: SPIRE · BIRDS — pop balloons', 1000, 298, 11, COLORS.dim);
}

function drawToolbar(ctx, ui) {
  panel(ctx, 8, 66, 168, 560);
  text(ctx, `BUILD  ·  ${ui.partCount} PARTS`, 16, 72, 14, COLORS.accent);
  let y = 94;
  for (const p of PARTS) {
    const locked = ui.unlocked && !ui.unlocked.includes(p.id);
    const sel = ui.selectedPart === p.id;
    ctx.fillStyle = sel ? 'rgba(255,211,77,0.25)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(14, y, 156, 48);
    ctx.strokeStyle = sel ? COLORS.accent : COLORS.panelEdge;
    ctx.strokeRect(14.5, y + 0.5, 156, 48);
    text(ctx, `${p.label}${locked ? '  🔒' : ''}`, 22, y + 4, 13, locked ? COLORS.dim : COLORS.text);
    const stat = p.lift ? `LIFT +${p.lift} kg` : p.thrust ? `THRUST ${p.thrust} N` : p.strength ? `STR ${p.strength}%` : '';
    text(ctx, stat, 22, y + 20, 12, COLORS.dim);
    text(ctx, `${p.mass} kg  ·  ${p.cost} scrap`, 22, y + 34, 11, COLORS.dim);
    y += 52;
  }
  text(ctx, 'Ghost: green = ok, red = blocked', 16, y + 4, 12, COLORS.dim);
}
