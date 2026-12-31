// Optional PIN / password encryption: PBKDF2-SHA256 -> AES-256-GCM, all in the browser.
const ITER = 600000;
const b64 = u => { let s = ''; for (const b of new Uint8Array(u)) s += String.fromCharCode(b); return btoa(s); };
const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export async function makeKey(secret, salt = b64(crypto.getRandomValues(new Uint8Array(16))), iter = ITER) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: raw(salt), iterations: iter },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { key, salt, iter };
}
export async function seal(k, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, new TextEncoder().encode(JSON.stringify(obj)));
  return { enc: 1, salt: k.salt, iter: k.iter, iv: b64(iv), ct: b64(ct) };
}
/** Returns {data, k}; throws Error('secret') when the PIN or password is wrong. */
export async function open(box, secret, k) {
  if (!Number.isInteger(box.iter) || box.iter < 1 || box.iter > 5e6) throw new Error('format');
  let bytes;
  try {
    k ??= await makeKey(secret, box.salt, box.iter);
    bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw(box.iv) }, k.key, raw(box.ct));
  } catch { throw new Error('secret'); }
  return { data: JSON.parse(new TextDecoder().decode(bytes)), k };
}
