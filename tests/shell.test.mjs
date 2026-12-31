import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FLOW, MOODS, SYMPTOMS, PAIN } from '../public/js/data.js';
import { has } from '../public/js/i18n.js';
const read = f => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');

test('every module and icon is in the offline list', () => {
  const sw = read('sw.js');
  for (const d of ['js', 'icons']) for (const f of readdirSync(new URL('../public/' + d, import.meta.url))) assert.ok(sw.includes(`'${d}/${f}'`), f);
});
test('every text key used exists', () => {
  const keys = [...read('js/app.js').matchAll(/\bt\('(\w+)'/g)].map(m => m[1]).filter(k => !k.endsWith('_'));
  for (const k of [...keys, ...FLOW, ...MOODS, ...SYMPTOMS, ...PAIN]) assert.ok(has(k), k);
});
test('the app can be installed', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  for (const i of m.icons) {
    const b = readFileSync(new URL('../public/' + i.src, import.meta.url));
    assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes);
  }
  for (const n of ['192x192', '512x512']) assert.ok(m.icons.some(i => i.sizes === n && !i.purpose), n);
});
test('no address outside the app', () => {
  for (const f of ['index.html', 'app.css', 'sw.js', 'js/app.js', 'js/store.js', 'js/vault.js', 'js/data.js', 'js/cycle.js', 'js/i18n.js'])
    assert.deepEqual((read(f).match(/https?:\/\/[^'" ]+/g) ?? []).filter(u => !u.startsWith('http://www.w3.org/')), [], f);
});
