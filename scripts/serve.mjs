// Local preview: node scripts/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../public/', import.meta.url)), port = +(process.argv[2] ?? 4173);
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
  try { const f = join(root, /[\\/]$/.test(p) ? p + 'index.html' : p); if (!f.startsWith(root)) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': type[extname(f)] ?? 'text/plain', 'cache-control': 'no-store' }).end(b); }
  catch { r.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
