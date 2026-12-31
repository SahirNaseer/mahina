// Draws the app icons (a cycle ring with a marker) without any dependency: node scripts/icons.mjs
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, k)));
for (const n of [180, 192, 512]) {
  const rows = [];
  for (let y = 0; y < n; y++) {
    const row = Buffer.alloc(1 + n * 3);
    for (let x = 0; x < n; x++) {
      const u = (x + .5) / n - .5, v = (y + .5) / n - .5, r = Math.hypot(u, v), a = (Math.atan2(u, -v) / 2 / Math.PI + 1) % 1;
      let c = [67, 47, 86];
      c = mix(c, a < .2 ? [236, 110, 141] : a > .36 && a < .6 ? [143, 211, 200] : [118, 98, 138], (.04 - Math.abs(r - .25)) * n + .5);
      c = mix(c, [255, 255, 255], (.065 - Math.hypot(u - .25 * Math.sin(.28 * 2 * Math.PI), v + .25 * Math.cos(.28 * 2 * Math.PI))) * n + .5);
      c.forEach((w, i) => { row[1 + x * 3 + i] = Math.round(w); });
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(new URL(`../public/icons/icon-${n}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]));
}
