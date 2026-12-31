// One record in IndexedDB. Nothing here (or anywhere in the app) talks to a server.
let dbp;
function db() {
  return dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open('mahina', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbp = undefined; no(r.error); };
  });
}
async function run(mode, fn) {
  const t = (await db()).transaction('kv', mode), q = fn(t.objectStore('kv'));
  return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); });
}
export const load = () => run('readonly', s => s.get('state'));
export const save = v => run('readwrite', s => s.put(v, 'state'));
export const wipe = () => run('readwrite', s => s.clear());
