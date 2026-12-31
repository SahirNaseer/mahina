// Pure cycle maths: no DOM, no storage, no clock. Days are whole numbers (days since 1970, UTC).
export const DEFAULTS = { cycleLen: 28, periodLen: 5 };
export const LUTEAL = 13;        // ovulation = next start - 13 (a mean luteal phase is about 12.4 days)
export const MIN_GAP = 10;       // two starts closer than this are the same period
export const MAX_PERIOD = 30;    // longest period that can be entered
export const MAX_CYCLE = 90;     // longer gaps are probably a missed entry, so they stay out of averages
const ONGOING = 10;              // an open period counts as "still on" for this many days

export function toDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return NaN;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return new Date(t).toISOString().slice(0, 10) === iso ? t / 864e5 : NaN;
}
export const toIso = n => new Date(n * 864e5).toISOString().slice(0, 10);
export function todayDay(d = new Date()) {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
}

const sorted = ps => [...ps].sort((a, b) => a.s - b.s);

/** Start (or correct the start of) a period on `day`. Returns {periods} or {error, near}. */
export function startPeriod(periods, day) {
  const ps = sorted(periods).map(p => ({ ...p }));
  if (ps.some(p => p.s === day)) return { periods: ps };
  const prev = ps.filter(p => p.s < day).at(-1);
  const next = ps.find(p => p.s > day);
  if (prev && day - prev.s < MIN_GAP) {
    if (prev.e != null && day > prev.e) return { error: 'close', near: prev.s };
    prev.s = day;                                   // inside it: the start was entered too early
  } else if (prev && prev.e != null && day <= prev.e) {
    return { error: 'overlap', near: prev.s };
  } else if (next && next.s - day < MIN_GAP) {
    next.s = day;                                   // just before it: the start was entered too late
  } else {
    ps.push({ s: day, e: null });
  }
  return { periods: sorted(ps) };
}

/** Set the last day of the period that `day` belongs to. */
export function endPeriod(periods, day) {
  const ps = sorted(periods).map(p => ({ ...p }));
  const p = ps.filter(x => x.s <= day).at(-1);
  if (!p || day - p.s >= MAX_PERIOD) return { error: 'nostart' };
  p.e = day;
  return { periods: ps };
}

/** Add a finished past period. */
export function addPeriod(periods, s, e, today) {
  if (!Number.isFinite(s) || !Number.isFinite(e)) return { error: 'date' };
  if (e < s) return { error: 'order' };
  if (e > today) return { error: 'future' };
  if (e - s >= MAX_PERIOD) return { error: 'long' };
  const clash = periods.find(p => Math.abs(p.s - s) < MIN_GAP || (s <= (p.e ?? p.s) && e >= p.s));
  if (clash) return { error: 'close', near: clash.s };
  return { periods: sorted([...periods, { s, e }]) };
}

export const removePeriod = (periods, s) => periods.filter(p => p.s !== s);

/** Completed cycles, oldest first. `counted` says whether it feeds the averages. */
export function cycles(periods) {
  const ps = sorted(periods);
  return ps.slice(0, -1).map((p, i) => {
    const len = ps[i + 1].s - p.s;
    return { s: p.s, e: p.e, len, skipped: !!p.x, tooLong: len > MAX_CYCLE, counted: !p.x && len <= MAX_CYCLE };
  });
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

export function stats(periods, settings = DEFAULTS) {
  const lens = cycles(periods).filter(c => c.counted).map(c => c.len).slice(-6);
  // With little history the usual length the person gave is one more sample.
  const sample = lens.length < 3 ? [settings.cycleLen, ...lens] : lens;
  const w = sample.map((_, i) => i + 1);
  const avg = Math.round(sample.reduce((t, v, i) => t + v * w[i], 0) / w.reduce((x, y) => x + y));
  let spread = 3;
  if (lens.length >= 3) {
    const m = mean(lens);
    const sd = Math.sqrt(lens.reduce((t, v) => t + (v - m) ** 2, 0) / (lens.length - 1));
    spread = Math.min(10, Math.max(1, Math.ceil(sd)));
  } else if (lens.length) {
    spread = Math.min(10, Math.max(3, Math.ceil((Math.max(...sample) - Math.min(...sample)) / 2)));
  }
  const durs = periods.filter(p => p.e != null).sort((a, b) => a.s - b.s).slice(-6).map(p => p.e - p.s + 1);
  return {
    avg, spread, count: lens.length,
    min: lens.length ? Math.min(...lens) : null, max: lens.length ? Math.max(...lens) : null,
    periodLen: durs.length ? Math.max(1, Math.round(mean(durs))) : settings.periodLen,
    periodKnown: durs.length > 0,
  };
}

/** Last day to draw for a period; an unfinished one is estimated. */
export function shownEnd(p, isLast, today, periodLen) {
  if (p.e != null) return p.e;
  if (isLast && today - p.s < ONGOING) return today;
  return Math.min(today, p.s + periodLen - 1);
}

function fertile(nextStart, spread, floor) {
  const day = nextStart - LUTEAL;
  const r = Math.min(5, Math.max(2, spread));
  return { day: Math.max(floor, day), lo: Math.max(floor, day - r), hi: day + r, from: Math.max(floor, day - r - 5), to: day + r };
}

/** Everything the screens need for `today`. */
export function forecast(periods, settings, today, ahead = 13) {
  const ps = sorted(periods).filter(p => p.s <= today);
  const st = stats(ps, settings);
  if (!ps.length) return { ...st, last: null, next: [], past: [], day: null, late: 0, ongoing: false };
  const last = ps.at(-1);
  const due = last.s + st.avg;
  const late = Math.max(0, today - due);
  const next = [];
  let from = last.s;
  for (let k = 0; k < ahead; k++) {
    const start = k === 0 ? due : (k === 1 && late ? today : from) + st.avg;
    const spread = Math.min(10, Math.ceil(st.spread * Math.sqrt(k + 1)));
    const floor = k === 0 ? last.s : from;
    next.push({ start, end: start + st.periodLen - 1, lo: start - spread, hi: start + spread, ov: fertile(start, spread, floor) });
    from = start;
  }
  const past = ps.slice(0, -1).map((p, i) => ({ len: ps[i + 1].s - p.s, ov: fertile(ps[i + 1].s, 2, p.s) }))
    .filter(c => c.len <= MAX_CYCLE);
  const open = last.e == null && today - last.s < ONGOING;
  const ongoing = open || (last.e != null && today <= last.e);
  return { ...st, last, next, past, day: today - last.s + 1, late, ongoing, needsEnd: last.e == null && !open && today - last.s <= 20 };
}

/** Map of day -> 'period' | 'expected' | 'ovulation' | 'fertile'. Logged facts win over estimates. */
export function marks(periods, fc, today, showFertile = true) {
  const m = new Map();
  const put = (a, b, v) => { for (let d = a; d <= b; d++) m.set(d, v); };
  if (showFertile) {
    for (const c of [...fc.past, ...fc.next]) { put(c.ov.from, c.ov.to, 'fertile'); m.set(c.ov.day, 'ovulation'); }
  }
  fc.next.forEach((n, i) => { if (i || !fc.late) put(n.start, n.end, 'expected'); });
  // An overdue period is still expected any day now.
  if (fc.late) put(today, today + fc.periodLen - 1, 'expected');
  const ps = sorted(periods);
  ps.forEach((p, i) => {
    const isLast = i === ps.length - 1, end = shownEnd(p, isLast, today, fc.periodLen);
    if (isLast && p.e == null) put(p.s, p.s + fc.periodLen - 1, 'expected');
    put(p.s, end, 'period');
  });
  return m;
}

/** Gentle "worth asking a doctor" flags. Returns ids. */
export function healthNotes(periods, today) {
  const ps = sorted(periods), out = [];
  if (!ps.length) return out;
  const recent = cycles(ps).filter(c => !c.skipped && !c.tooLong).slice(-6);
  if (recent.some(c => c.len < 21)) out.push('short');
  if (recent.some(c => c.len > 35)) out.push('long');
  const last = ps.at(-1);
  if (ps.slice(-6).some(p => p.e != null && p.e - p.s + 1 > 7)
    || (last.e == null && today - last.s + 1 > 7 && today - last.s < ONGOING)) out.push('bleed');
  if (today - last.s >= 90) out.push('absent');
  return out;
}
