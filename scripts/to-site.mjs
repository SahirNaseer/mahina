// Copies public/ into the techlogs-site repo, which publishes mahina.techlogs.co on push.
// Usage: npm run to-site [-- <path to techlogs-site>]
import { cpSync, existsSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = resolve(process.argv[2] ?? join(homedir(), 'Downloads/agentic-os/techlogs-site'));
if (!existsSync(join(site, 'apps/mahina/wrangler.jsonc'))) throw new Error(`No apps/mahina in ${site}`);
const to = join(site, 'apps/mahina/public');
rmSync(to, { recursive: true, force: true });
cpSync(fileURLToPath(new URL('../public', import.meta.url)), to, { recursive: true });
console.log(`Copied to ${to}. Commit and push techlogs-site to publish.`);
