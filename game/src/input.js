// input.js — mouse + keyboard, grid snap, rotate, undo/redo, copy,
// mirror. Placement is precise: 8 px snap, 15° rotate (Shift+R = 1°),
// ghost preview green/red, undo stack of 50.
import { GRID, SNAP } from './config.js';

export function createInput(canvas) {
  const input = {
    mouse: { x: 0, y: 0, down: false, right: false },
    keys: {},
    throttle: 0, tilt: 0,
    selected: 'balloon', // toolbar selection
    dragging: null, // { part, startX, startY }
    ghost: null, // { id, x, y, ax, ay, valid }
    altSnap: false,
    undoStack: [], redoStack: [],
    onKey: null, onClick: null, onPlace: null, onErase: null,
  };
  function toGame(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }
  canvas.addEventListener('mousemove', (e) => {
    const p = toGame(e);
    input.mouse.x = p.x; input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toGame(e);
    input.mouse.x = p.x; input.mouse.y = p.y;
    if (e.button === 0) { input.mouse.down = true; if (input.onClick) input.onClick(p.x, p.y); }
    if (e.button === 2) { input.mouse.right = true; if (input.onErase) input.onErase(p.x, p.y); }
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; input.mouse.right = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (input.onZoom) input.onZoom(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.keys[e.key.toLowerCase()] = true;
    input.altSnap = e.altKey;
    if (input.onKey) input.onKey(e.key.toLowerCase(), e);
  });
  window.addEventListener('keyup', (e) => { input.keys[e.key.toLowerCase()] = false; input.altSnap = e.altKey; });
  return input;
}

export function snapToGrid(x, y, free) {
  if (free) return { x: Math.round(x / SNAP) * SNAP, y: Math.round(y / SNAP) * SNAP };
  return { x: Math.round(x / GRID) * GRID, y: Math.round(y / GRID) * GRID };
}

export function pushUndo(input, parts) {
  input.undoStack.push(JSON.stringify(parts));
  if (input.undoStack.length > 50) input.undoStack.shift();
  input.redoStack.length = 0;
}

export function undo(input, parts) {
  if (!input.undoStack.length) return parts;
  input.redoStack.push(JSON.stringify(parts));
  return JSON.parse(input.undoStack.pop());
}

export function redo(input, parts) {
  if (!input.redoStack.length) return parts;
  input.undoStack.push(JSON.stringify(parts));
  return JSON.parse(input.redoStack.pop());
}

// Mirror the whole ship horizontally around its centre x.
export function mirrorParts(parts) {
  const xs = parts.flatMap((p) => [p.x, p.ax].filter((v) => v !== null));
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  return parts.map((p) => ({
    ...p,
    x: 2 * cx - p.x,
    ax: p.ax === null ? null : 2 * cx - p.ax,
    angle: p.angle ? Math.PI - p.angle : 0,
  }));
}
