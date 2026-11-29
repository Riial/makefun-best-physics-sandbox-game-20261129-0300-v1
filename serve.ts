// serve.ts — local static server for the game, for play-testing.
// Node 22, standard library only. Serves game/ on 127.0.0.1, default
// port 8080 (`node serve.ts --port 8123`). Nothing leaves the machine:
// the game makes no network requests, and the server refuses any path
// that climbs out of game/.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = resolve(join(here, 'game'));
const port = Number(process.argv.find((a, i) => a === '--port' && process.argv[i + 1]) ? process.argv[process.argv.indexOf('--port') + 1] : 8080) || 8080;

const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
};

const server = createServer((req, res) => {
  const raw = decodeURIComponent((req.url || '/').split('?')[0]);
  const path = normalize(join(gameDir, raw === '/' ? 'index.html' : raw));
  if (!path.startsWith(gameDir) || !existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found\n');
    return;
  }
  res.writeHead(200, { 'content-type': mime[extname(path)] || 'application/octet-stream' });
  res.end(readFileSync(path));
});

server.listen(port, '127.0.0.1', () => {
  console.log(`SKYHAUL served at http://127.0.0.1:${port} (game/ only)`);
});
