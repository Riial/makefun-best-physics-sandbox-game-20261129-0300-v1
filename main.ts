// main.ts — SKYHAUL: Canyon Ferry Works, entry for
// best-physics-sandbox-game-20261129-0300. Node 22, standard library only.
//
// The program hands the game in: it copies game/ and screenshots/ from
// beside this file into /output (or MAKEFUN_OUTPUT_DIR outside the
// grader), then writes /output/dossier.json with buildDossier from the
// vendored make.fun library.
//
// /output belongs to the grader (uid 65534). It is created with mkdirSync
// if it is missing and filled with cpSync — it is never deleted. Deleting
// it here would fail with EACCES and the entry would be rejected, so the
// program only creates and copies, never removes.
import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps for this bounty: only text_max_bytes shapes the
// dossier bytes; the rest refuse an entry the scorer would refuse — more
// than 4 screenshots or one over 256 KiB, more than 993 files in game/
// or 48 MiB of game files in all, or a path under game/ over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
if (!existsSync(gameDir)) throw new Error('game/ is missing from the repo');
if (!existsSync(shotsDir)) throw new Error('screenshots/ is missing from the repo');

mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

try {
  // buildDossier returns the dossier as canonical JSON bytes.
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(`dossier written: ${join(out, 'dossier.json')} (${shots.length} screenshots)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first refusal it meets. Print its words,
  // then the sizes it was measuring, so the reason is visible locally —
  // the grader keeps a run's output, so a local run is where this is read.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(`game/: ${countFiles(join(out, 'game'))} files, ${treeBytes(join(out, 'game')).toLocaleString('en-US')} bytes`);
  for (const name of readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'))) {
    console.error(`screenshots/${name}: ${statSync(join(out, 'screenshots', name)).size.toLocaleString('en-US')} bytes`);
  }
  process.exitCode = 1;
}

function countFiles(dir: string): number {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    n += e.isDirectory() ? countFiles(join(dir, e.name)) : 1;
  }
  return n;
}

function treeBytes(dir: string): number {
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    total += e.isDirectory() ? treeBytes(join(dir, e.name)) : statSync(join(dir, e.name)).size;
  }
  return total;
}
