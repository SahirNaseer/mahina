// The shape of the saved data, and a strict check for anything read from a backup file.
import { toDay, toIso, DEFAULTS, MAX_PERIOD, MIN_GAP } from './cycle.js';

export const FLOW = ['spotting', 'light', 'medium', 'heavy'];
export const MOODS = ['calm', 'happy', 'sad', 'irritable', 'anxious'];
export const SYMPTOMS = ['cramps', 'headache', 'backache', 'bloating', 'tender', 'acne', 'tired', 'nausea', 'cravings', 'sleep'];
export const PAIN = ['none', 'mild', 'moderate', 'severe'];

export const empty = () => ({
  v: 1, periods: [], days: {},
  settings: { ...DEFAULTS, lang: 'en', fertile: true, custom: [], lastBackup: null },
});

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const int = (x, lo, hi, d) => (Number.isInteger(x) && x >= lo && x <= hi ? x : d);
const text = (x, max) => (typeof x === 'string' ? x.trim().slice(0, max) : '');

/** Returns clean data or throws Error('format'). Unknown fields are dropped. */
export function clean(raw, today = Infinity) {
  if (!isObj(raw) || raw.v !== 1 || !Array.isArray(raw.periods) || !isObj(raw.days)) throw new Error('format');
  const out = empty(), s = isObj(raw.settings) ? raw.settings : {};
  out.settings = {
    cycleLen: int(s.cycleLen, 15, 90, DEFAULTS.cycleLen),
    periodLen: int(s.periodLen, 1, 15, DEFAULTS.periodLen),
    lang: s.lang === 'ur' ? 'ur' : 'en',
    fertile: s.fertile !== false,
    custom: [...new Set((Array.isArray(s.custom) ? s.custom : []).map(x => text(x, 30)).filter(Boolean))].slice(0, 30),
    lastBackup: Number.isFinite(toDay(s.lastBackup)) ? s.lastBackup : null,
  };
  const ps = raw.periods.map(p => {
    if (!isObj(p)) throw new Error('format');
    const a = toDay(p.s), b = p.e == null ? null : toDay(p.e);
    if (!Number.isFinite(a) || a > today) throw new Error('format');
    if (b !== null && (!Number.isFinite(b) || b < a || b > today || b - a >= MAX_PERIOD)) throw new Error('format');
    return { s: a, e: b, ...(p.x === true ? { x: true } : {}) };
  }).sort((x, y) => x.s - y.s);
  ps.forEach((p, i) => {
    if (i && (p.s - ps[i - 1].s < MIN_GAP || p.s <= (ps[i - 1].e ?? -Infinity))) throw new Error('format');
  });
  out.periods = ps;
  for (const [k, d] of Object.entries(raw.days)) {
    if (!Number.isFinite(toDay(k)) || !isObj(d)) throw new Error('format');
    const day = {};
    if (FLOW.includes(d.flow)) day.flow = d.flow;
    if (PAIN.includes(d.pain)) day.pain = d.pain;
    const pick = (list, ok) => [...new Set(Array.isArray(list) ? list.filter(ok) : [])];
    const mood = pick(d.mood, x => MOODS.includes(x));
    const sym = pick(d.sym, x => SYMPTOMS.includes(x) || (typeof x === 'string' && x.startsWith('c:') && x.length <= 32)).slice(0, 60);
    if (mood.length) day.mood = mood;
    if (sym.length) day.sym = sym;
    if (typeof d.note === 'string' && d.note.trim()) day.note = d.note.slice(0, 2000);
    if (Object.keys(day).length) out.days[k] = day;
  }
  return out;
}

/** In memory, period days are numbers; on disk they are readable dates. */
export const pack = d => ({ ...d, periods: d.periods.map(p => ({ ...p, s: toIso(p.s), e: p.e == null ? null : toIso(p.e) })) });
