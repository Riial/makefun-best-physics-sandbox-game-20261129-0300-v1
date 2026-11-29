// render.js — draw the canyon, the dockyard, the ship and the HUD.
// Textures and the backdrop are made once at boot; per frame we draw
// shapes, stress colours and particles. Camera follows the gondola.
import { COLORS, FIELD, groundY, CANVAS_W, CANVAS_H, WORLD_W } from './config.js';
import { makeWoodTexture, makeBalloonTexture, makeIronTexture, makeBackdrop } from './textures.js';
import { drawParticles } from './particles.js';
import { drawHud } from './hud.js';

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const woodTex = makeWoodTexture(seed);
  const balloonTex = makeBalloonTexture(seed);
  const ironTex = makeIronTexture(seed + 3);
  const backdrop = makeBackdrop(seed, 1600, 720);
  const woodPat = ctx.createPattern(woodTex, 'repeat');
  const balloonPat = ctx.createPattern(balloonTex, 'repeat');
  const ironPat = ctx.createPattern(ironTex, 'repeat');
  return {
    ctx,
    draw(state) {
      const { world, ship, particles, camera, ui } = state;
      ctx.save();
      // Screen shake: offset decays fast, dies when paused.
      const sh = camera.shake || 0;
      // Deterministic shake: a hash of state.time, not Math.random —
      // a random offset made two renders of the same seed differ.
      const shx = sh > 0.2 ? Math.sin(state.time * 127.1) * 0.5 * sh : 0;
      const shy = sh > 0.2 ? Math.sin(state.time * 311.7) * 0.5 * sh : 0;
      const zoom = camera.zoom || 0.85;
      ctx.translate(CANVAS_W / 2 + shx, CANVAS_H / 2 + shy);
      ctx.scale(zoom, zoom);
      ctx.translate(-camera.x, -camera.y);
      drawSky(ctx, camera, backdrop);
      drawTerrain(ctx, state);
      drawDockyard(ctx, world.time, state.wind);
      drawShip(ctx, ship, world, state);
      drawParticles(ctx, particles);
      ctx.restore();
      drawHud(ctx, ui);
      if (state.screen === 'title') drawTitle(ctx, ui);
      if (state.screen === 'pause') drawPause(ctx);
      if (state.screen === 'over') drawEnd(ctx, ui, false);
      if (state.screen === 'complete') drawEnd(ctx, ui, true);
      if (state.screen === 'build') drawBuildGrid(ctx, state);
    },
  };

  function drawSky(ctx, camera, backdrop) {
    const g = ctx.createLinearGradient(0, camera.y - 500, 0, camera.y + 500);
    g.addColorStop(0, COLORS.skyTop); g.addColorStop(0.6, COLORS.skyMid); g.addColorStop(1, COLORS.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(camera.x - 800, camera.y - 500, 1600, 1000);
    const px = camera.x * 0.3 % 1600;
    ctx.drawImage(backdrop, camera.x - 800 - px, camera.y - 360, 1600, 720);
    ctx.drawImage(backdrop, camera.x - 800 - px + 1600, camera.y - 360, 1600, 720);
  }

  function drawTerrain(ctx, state) {
    const time = state.time;
    const birds = state.birds || [];
    // Cliffs
    ctx.fillStyle = COLORS.cliff;
    ctx.beginPath();
    ctx.moveTo(0, 900); ctx.lineTo(0, FIELD.dockTopY); ctx.lineTo(250, FIELD.dockTopY);
    ctx.lineTo(420, FIELD.riverY); ctx.lineTo(1780, FIELD.riverY);
    ctx.lineTo(1950, FIELD.farPadY); ctx.lineTo(WORLD_W, FIELD.farPadY);
    ctx.lineTo(WORLD_W, 900); ctx.closePath(); ctx.fill();
    ctx.fillStyle = COLORS.cliffDark;
    ctx.beginPath();
    ctx.moveTo(0, 900); ctx.lineTo(0, FIELD.dockTopY + 40); ctx.lineTo(250, FIELD.dockTopY + 40);
    ctx.lineTo(420, FIELD.riverY); ctx.lineTo(1780, FIELD.riverY);
    ctx.lineTo(1950, FIELD.farPadY + 40); ctx.lineTo(WORLD_W, FIELD.farPadY + 40);
    ctx.lineTo(WORLD_W, 900); ctx.closePath(); ctx.fill();
    // Mid platform
    ctx.fillStyle = COLORS.rock;
    ctx.fillRect(1050, FIELD.midPadY, 140, 220);
    ctx.fillStyle = '#a89878';
    ctx.fillRect(1050, FIELD.midPadY, 140, 10);
    // River with animated waves
    ctx.fillStyle = COLORS.river;
    ctx.fillRect(420, FIELD.riverY, 1360, 40);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const wx = 450 + ((i * 173 + time * 30) % 1300);
      ctx.beginPath(); ctx.moveTo(wx, FIELD.riverY + 12); ctx.lineTo(wx + 26, FIELD.riverY + 12); ctx.stroke();
    }
    // Spires
    for (const s of FIELD.spires) {
      ctx.fillStyle = COLORS.rock;
      ctx.beginPath(); ctx.moveTo(s.x - s.r, s.y + 130); ctx.lineTo(s.x, s.y - s.r - 30);
      ctx.lineTo(s.x + s.r, s.y + 130); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8e4da';
      ctx.beginPath(); ctx.moveTo(s.x - 14, s.y - s.r + 8); ctx.lineTo(s.x, s.y - s.r - 30);
      ctx.lineTo(s.x + 14, s.y - s.r + 8); ctx.closePath(); ctx.fill();
    }
    // Far pad + lamps
    ctx.fillStyle = '#c9b18c';
    ctx.beginPath(); ctx.ellipse(FIELD.farPadX, FIELD.farPadY, 90, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a4a5c';
    ctx.font = 'bold 26px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('H', FIELD.farPadX, FIELD.farPadY - 4);
    for (const dx of [-80, 80]) {
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.arc(FIELD.farPadX + dx, FIELD.farPadY - 26, 7, 0, Math.PI * 2); ctx.fill();
    }
    // Birds (hazard + life) — positions owned by main.js so the
    // collision check and the drawing always agree.
    ctx.strokeStyle = '#2c3440'; ctx.lineWidth = 2;
    for (const b of birds) {
      const bx = b.x, by = b.y + Math.sin(time * 0.9 + b.x * 0.01) * 6;
      ctx.beginPath(); ctx.moveTo(bx - 9, by); ctx.quadraticCurveTo(bx, by - 7, bx + 9, by); ctx.stroke();
    }
  }

  function drawDockyard(ctx, time, wind) {
    const x0 = 60, y0 = FIELD.dockTopY;
    // Scaffolding
    ctx.strokeStyle = '#6b4e33'; ctx.lineWidth = 5;
    ctx.strokeRect(x0, y0 - 150, 150, 150);
    ctx.beginPath(); ctx.moveTo(x0, y0 - 75); ctx.lineTo(x0 + 150, y0 - 150); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0, y0 - 150); ctx.lineTo(x0 + 150, y0 - 75); ctx.stroke();
    // Crate stack
    ctx.fillStyle = '#a97c50';
    ctx.fillRect(x0 + 160, y0 - 30, 30, 30); ctx.fillRect(x0 + 190, y0 - 30, 30, 30);
    ctx.fillRect(x0 + 175, y0 - 60, 30, 30);
    ctx.strokeStyle = '#7d5a38'; ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 160, y0 - 30, 30, 30); ctx.strokeRect(x0 + 190, y0 - 30, 30, 30);
    // Flag
    ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x0 + 30, y0 - 150); ctx.lineTo(x0 + 30, y0 - 210); ctx.stroke();
    const wave = Math.sin(time * 3) * 4;
    ctx.fillStyle = '#d94f3d';
    ctx.beginPath(); ctx.moveTo(x0 + 30, y0 - 210); ctx.lineTo(x0 + 78, y0 - 200 + wave);
    ctx.lineTo(x0 + 30, y0 - 190); ctx.closePath(); ctx.fill();
    // Windsock
    const sx = 330, sy = y0;
    ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 90); ctx.stroke();
    const tilt = Math.min(1, Math.abs(wind) / 200) * (wind >= 0 ? 1 : -1);
    ctx.save(); ctx.translate(sx, sy - 90); ctx.rotate(tilt * 0.9);
    ctx.fillStyle = '#e8683a';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(46, -4); ctx.lineTo(46, 4); ctx.lineTo(0, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawShip(ctx, ship, world, state) {
    if (!ship || !ship.parts) return;
    const g = ship.gondolaPoint;
    if (g) {
      // Ground shadow reads altitude.
      const gy = groundY(g.x);
      const h = Math.max(0, gy - g.y);
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0, 0.25 - h / 1600)})`;
      ctx.beginPath(); ctx.ellipse(g.x, gy + 6, 70, 10, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const part of ship.parts) {
      if (part.broken) continue;
      drawPart(ctx, part, ship, state);
    }
  }

  function stressColor(s) {
    return s > 80 ? COLORS.bad : s > 50 ? COLORS.warn : COLORS.good;
  }

  function drawPart(ctx, part, ship, state) {
    const t = state.time;
    switch (part.id) {
      case 'wood': case 'iron': {
        const a = part.a, b = part.b;
        if (!a || !b) break;
        const w = part.id === 'iron' ? 12 : 10;
        ctx.save();
        ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
        ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        ctx.fillStyle = part.id === 'iron' ? ironPat : woodPat;
        ctx.fillRect(-len / 2, -w / 2, len, w);
        ctx.restore();
        // Stress glow: the force is visible on the beam itself.
        const s = part.constraint ? part.constraint.stress : 0;
        if (s > 20) {
          ctx.strokeStyle = stressColor(s);
          ctx.globalAlpha = 0.25 + Math.min(0.6, s / 160);
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          ctx.globalAlpha = 1;
        }
        break;
      }
      case 'rope': {
        const a = part.a, b = part.b;
        if (!a || !b) break;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const rest = part.constraint ? part.constraint.rest : dist;
        const sag = dist < rest ? (rest - dist) * 0.35 : 0;
        ctx.strokeStyle = '#c9b18c'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag, b.x, b.y);
        ctx.stroke();
        const s = part.constraint ? part.constraint.stress : 0;
        if (s > 50) {
          ctx.strokeStyle = stressColor(s); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        break;
      }
      case 'balloon': {
        const top = part.balloonPoint, anchor = part.a;
        if (!top || !anchor) break;
        const inflate = 1 + Math.sin(t * 1.6 + part.x) * 0.02;
        ctx.save();
        ctx.translate(top.x, top.y);
        ctx.scale(inflate, inflate);
        ctx.fillStyle = balloonPat;
        ctx.beginPath(); ctx.ellipse(0, 0, 26, 32, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(60,20,10,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, 26, 32, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(0, 32); ctx.stroke();
        ctx.restore();
        // Ropes from balloon to anchor
        ctx.strokeStyle = '#c9b18c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(top.x - 14, top.y + 22); ctx.lineTo(anchor.x, anchor.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(top.x + 14, top.y + 22); ctx.lineTo(anchor.x, anchor.y); ctx.stroke();
        break;
      }
      case 'gondola': {
        const p = part.point; if (!p) break;
        ctx.save(); ctx.translate(p.x, p.y);
        ctx.fillStyle = woodPat;
        ctx.beginPath(); ctx.roundRect(-28, -20, 56, 40, 8); ctx.fill();
        ctx.strokeStyle = '#5d4023'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-28, -20, 56, 40, 8); ctx.stroke();
        ctx.fillStyle = '#bfe3f2';
        ctx.beginPath(); ctx.arc(-8, -4, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(10, -4, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd34d';
        ctx.beginPath(); ctx.arc(0, 12, 4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        break;
      }
      case 'prop': {
        const p = part.point; if (!p) break;
        const spin = (state.propSpin || 0) + p.x;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle || 0);
        ctx.strokeStyle = '#3f4750'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        const a = spin * (state.throttle > 0 ? 1 : 0.2);
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * -20, Math.sin(a) * -20); ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(Math.cos(a + Math.PI / 2) * -20, Math.sin(a + Math.PI / 2) * -20);
        ctx.lineTo(Math.cos(a + Math.PI / 2) * 20, Math.sin(a + Math.PI / 2) * 20); ctx.stroke();
        ctx.fillStyle = '#c9a227';
        ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        break;
      }
      case 'crate': {
        const p = part.point; if (!p) break;
        ctx.save(); ctx.translate(p.x, p.y);
        ctx.fillStyle = '#b98a56';
        ctx.fillRect(-17, -17, 34, 34);
        ctx.strokeStyle = '#7d5a38'; ctx.lineWidth = 2;
        ctx.strokeRect(-17, -17, 34, 34);
        ctx.beginPath(); ctx.moveTo(-17, -17); ctx.lineTo(17, 17); ctx.moveTo(17, -17); ctx.lineTo(-17, 17); ctx.stroke();
        if (part.fragile) {
          ctx.fillStyle = '#fff'; ctx.font = 'bold 8px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.fillText('GLASS', 0, 4);
        }
        ctx.restore();
        break;
      }
      case 'sail': {
        const p = part.point; if (!p) break;
        const billow = Math.min(26, Math.abs(state.wind || 0) * 0.09);
        ctx.fillStyle = '#efe6c8';
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 30); ctx.quadraticCurveTo(p.x + billow, p.y, p.x, p.y + 30);
        ctx.quadraticCurveTo(p.x - billow * 0.4, p.y, p.x, p.y - 30); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#8a7a55'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 30); ctx.lineTo(p.x, p.y + 30); ctx.stroke();
        break;
      }
      case 'ballast': {
        const p = part.point; if (!p) break;
        ctx.fillStyle = '#7d7468';
        ctx.fillRect(p.x - 15, p.y - 15, 30, 30);
        ctx.fillStyle = '#e8c85a';
        ctx.fillRect(p.x - 12, p.y + 4, 24, 8);
        break;
      }
      case 'spring': {
        const a = part.a, b = part.b;
        if (!a || !b) break;
        ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 3;
        ctx.beginPath();
        const n = 5;
        for (let i = 0; i <= n; i++) {
          const px = a.x + (b.x - a.x) * (i / n) + (i % 2 ? 6 : -6);
          const py = a.y + (b.y - a.y) * (i / n);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        break;
      }
      default: break;
    }
  }

  function drawBuildGrid(ctx, state) {
    const { camera } = state;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1;
    const zoom = camera.zoom || 0.85;
    const left = camera.x - CANVAS_W / 2 / zoom, top = camera.y - CANVAS_H / 2 / zoom;
    for (let x = Math.floor(left / 16) * 16; x < left + CANVAS_W / zoom; x += 16) {
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + CANVAS_H / zoom); ctx.stroke();
    }
    for (let y = Math.floor(top / 16) * 16; y < top + CANVAS_H / zoom; y += 16) {
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + CANVAS_W / zoom, y); ctx.stroke();
    }
    ctx.restore();
    // Ghost preview
    const g = state.ghost;
    if (g) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = g.valid ? '#7fd07f' : '#ef5b4a';
      if (g.id === 'wood' || g.id === 'iron' || g.id === 'rope') {
        ctx.strokeStyle = g.valid ? '#7fd07f' : '#ef5b4a'; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(g.ax, g.ay); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(g.x, g.y, 26, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawTitle(ctx, ui) {
    ctx.fillStyle = 'rgba(10,14,22,0.55)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 92px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('SKYHAUL', 640, 120);
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('CANYON FERRY WORKS', 640, 224);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('6 contracts · 10 parts · wind you can read', 640, 268);
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Build a balloon airship. Fly the cargo across. Land it soft.', 640, 330);
    ctx.fillStyle = COLORS.accent;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('CLICK A CONTRACT TO BUILD  ·  H for help', 640, 420);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`BEST HAUL ${ui.best.toLocaleString('en-US')}  ·  STARS ${ui.starsTotal}/18  ·  SCRAP ${ui.scrap.toLocaleString('en-US')}`, 640, 470);
  }

  function drawPause(ctx) {
    ctx.fillStyle = 'rgba(10,14,22,0.6)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 56px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('PAUSED', 640, 300);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('P to resume · Esc for the menu', 640, 380);
  }

  function drawEnd(ctx, ui, won) {
    // The end text lives on the LEFT half (centred at x=480): the
    // 64 px centred titles ran into the right HUD panels and covered
    // the ship. The fail screen keeps the middle of the frame clear so
    // the broken ship itself is visible.
    ctx.fillStyle = won ? 'rgba(10,14,22,0.55)' : 'rgba(10,14,22,0.45)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    if (won && ui.report) {
      ctx.fillStyle = COLORS.accent;
      ctx.font = 'bold 56px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(`CONTRACT COMPLETE ${'★'.repeat(ui.report.stars)}`, 480, 150);
      ctx.fillStyle = COLORS.text;
      ctx.font = 'bold 26px system-ui, sans-serif';
      const r = ui.report;
      ctx.fillText(`DELIVERY ${r.payout}  +  TIME ${r.timeBonus}  +  INTACT ${r.intactBonus}  +  SOFT ${r.softBonus}  =  ${r.total}`, 480, 240);
      ctx.fillText(`SCRAP ${r.scrapBefore.toLocaleString('en-US')}  →  ${r.scrapAfter.toLocaleString('en-US')}`, 480, 284);
      if (r.newBest) {
        ctx.fillStyle = COLORS.accent;
        ctx.fillText(`NEW BEST ${r.total.toLocaleString('en-US')}!`, 480, 330);
      }
      ctx.fillStyle = COLORS.dim;
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('ENTER for the next contract · R to repair and retry', 480, 400);
    } else {
      ctx.fillStyle = COLORS.bad;
      ctx.font = 'bold 44px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(ui.overTitle || 'CONTRACT FAILED', 640, 80);
      ctx.fillStyle = COLORS.text;
      ctx.font = '22px system-ui, sans-serif';
      ctx.fillText(ui.overText || 'The gondola broke. The scrap stays — only time is lost.', 480, 140);
      if (ui.stressReport) {
        ctx.fillStyle = COLORS.warn;
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.textAlign = 'left';
        const lines = ui.stressReport.split('\n');
        lines.forEach((ln, i) => ctx.fillText(ln, 340, 420 + i * 28));
      }
      // REPAIR & RETRY button (Enter does the same thing).
      ctx.fillStyle = '#2c6e3f';
      ctx.beginPath(); ctx.roundRect(490, 530, 300, 52, 10); ctx.fill();
      ctx.fillStyle = COLORS.text; ctx.font = 'bold 24px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('REPAIR & RETRY', 640, 545);
      ctx.fillStyle = COLORS.dim;
      ctx.font = '20px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('ENTER to repair and retry · Esc for the menu', 640, 610);
    }
  }
}
