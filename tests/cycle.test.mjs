import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/js/cycle.js';
import { clean, empty, pack } from '../public/js/data.js';
import { makeKey, seal, open } from '../public/js/vault.js';

const d = C.toDay, S = { cycleLen: 28, periodLen: 5 };
const P = (...a) => a.map(([s, e]) => ({ s: d(s), e: e ? d(e) : null }));
const every = (len, n, start = d('2026-01-01')) => Array.from({ length: n }, (_, i) => ({ s: start + i * len, e: start + i * len + 4 }));

test('dates: leap years, year ends, bad input, local midnight', () => {
  assert.equal(d('2024-03-01') - d('2024-02-28'), 2);
  assert.equal(d('2027-01-01') - d('2026-12-31'), 1);
  assert.equal(C.toIso(d('2026-12-31')), '2026-12-31');
  for (const x of ['2026-02-30', '2026-13-01', 'x', '']) assert.ok(Number.isNaN(d(x)));
  assert.equal(C.toIso(C.todayDay(new Date(2026, 11, 31, 0, 5))), '2026-12-31');
  assert.equal(C.toIso(C.todayDay(new Date(2026, 11, 31, 23, 55))), '2026-12-31');
});
test('first entry uses the given usual length', () => {
  const f = C.forecast(P(['2026-12-20']), S, d('2026-12-31'));
  assert.equal(C.toIso(f.next[0].start), '2027-01-17');
  assert.equal(f.day, 12);
  assert.equal(C.toIso(f.next[0].ov.day), '2027-01-04');
  assert.equal(f.next[0].hi - f.next[0].start, 3);
});
test('regular history: exact average, narrow range, 13 starts ahead', () => {
  const ps = every(30, 7), f = C.forecast(ps, S, ps.at(-1).s + 3);
  assert.equal(f.avg, 30); assert.equal(f.spread, 1); assert.equal(f.next.length, 13);
  assert.equal(f.next[12].start - f.next[11].start, 30);
});
test('irregular history widens the range', () => {
  let s = d('2026-01-01'); const ps = [{ s, e: s + 4 }];
  for (const l of [25, 38, 29, 44, 27]) { s += l; ps.push({ s, e: s + 4 }); }
  assert.ok(C.stats(ps, S).spread >= 7);
});
test('skipped cycles and missed entries stay out of the average', () => {
  const ps = every(28, 5); ps.push({ s: ps[4].s + 60, e: null });
  assert.ok(C.stats(ps, S).avg > 28);
  ps[4].x = true; assert.equal(C.stats(ps, S).avg, 28);
  delete ps[4].x; ps[5].s = ps[4].s + 120; assert.equal(C.stats(ps, S).avg, 28);
});
test('late period: counts days late, keeps the expected date', () => {
  const ps = every(28, 5), today = ps[4].s + 33, f = C.forecast(ps, S, today);
  assert.equal(f.late, 5); assert.equal(f.next[0].start, ps[4].s + 28);
  assert.equal(f.next[1].start, today + 28);
  const m = C.marks(ps, f, today);
  assert.equal(m.get(today), 'expected'); assert.notEqual(m.get(today - 3), 'expected');
});
test('start: new, repeat, correct earlier, correct later, too close, overlap', () => {
  let r = C.startPeriod([], 100); assert.deepEqual(r.periods, [{ s: 100, e: null }]);
  assert.equal(C.startPeriod(r.periods, 100).periods.length, 1);
  assert.deepEqual(C.startPeriod(r.periods, 98).periods, [{ s: 98, e: null }]);
  assert.deepEqual(C.startPeriod(r.periods, 102).periods, [{ s: 102, e: null }]);
  assert.equal(C.startPeriod([{ s: 100, e: 104 }], 107).error, 'close');
  assert.equal(C.startPeriod([{ s: 100, e: 115 }], 112).error, 'overlap');
  assert.equal(C.startPeriod([{ s: 100, e: 104 }], 128).periods.length, 2);
});
test('end and add past period', () => {
  assert.equal(C.endPeriod([{ s: 100, e: null }], 104).periods[0].e, 104);
  assert.equal(C.endPeriod([{ s: 100, e: null }], 140).error, 'nostart');
  assert.equal(C.endPeriod([], 5).error, 'nostart');
  assert.equal(C.addPeriod([], 10, 9, 99).error, 'order');
  assert.equal(C.addPeriod([], 98, 101, 99).error, 'future');
  assert.equal(C.addPeriod([{ s: 20, e: 24 }], 15, 18, 99).error, 'close');
  assert.equal(C.addPeriod([{ s: 50, e: 54 }], 20, 24, 99).periods[0].s, 20);
});
test('open period: ongoing, then asks for its end; does not skew the average', () => {
  const ps = every(28, 3); ps.push({ s: ps[2].s + 28, e: null });
  const s = ps[3].s;
  assert.equal(C.forecast(ps, S, s + 5).ongoing, true);
  const f = C.forecast(ps, S, s + 12);
  assert.equal(f.ongoing, false); assert.equal(f.needsEnd, true); assert.equal(f.periodLen, 5);
  const m = C.marks(ps, f, s + 12);
  assert.equal(m.get(s + 4), 'period'); assert.notEqual(m.get(s + 5), 'period');
});
test('ending today keeps today as a period day; fertility can be hidden', () => {
  const ps = every(28, 4), today = ps[3].s + 4, f = C.forecast(ps, S, today);
  assert.equal(f.ongoing, true);
  assert.equal(C.marks(ps, f, today).get(today), 'period');
  assert.ok(![...C.marks(ps, f, today, false).values()].some(v => v === 'fertile' || v === 'ovulation'));
});
test('short cycles: the fertile range never starts before the cycle', () => {
  const ps = every(16, 5), f = C.forecast(ps, S, ps[4].s);
  assert.ok(f.next[0].ov.from >= ps[4].s && f.next[0].ov.day >= ps[4].s);
});
test('health notes', () => {
  assert.deepEqual(C.healthNotes(every(28, 5), every(28, 5)[4].s + 5), []);
  assert.ok(C.healthNotes(every(19, 4), every(19, 4)[3].s).includes('short'));
  assert.ok(C.healthNotes(every(40, 4), every(40, 4)[3].s).includes('long'));
  assert.ok(C.healthNotes([{ s: 100, e: 107 }], 110).includes('bleed'));
  assert.ok(!C.healthNotes([{ s: 100, e: 106 }], 110).includes('bleed'));
  assert.ok(C.healthNotes([{ s: 100, e: 104 }], 190).includes('absent'));
});
test('backup round trip, plain and with a password', async () => {
  const a = empty(); a.periods = every(28, 3); a.periods[1].x = true;
  a.days['2026-01-02'] = { flow: 'heavy', sym: ['cramps', 'c:Chai craving'], note: 'theek <b>hai</b>' };
  a.settings.custom = ['Chai craving'];
  assert.deepEqual(clean(JSON.parse(JSON.stringify(pack(a)))), a);
  const box = await seal(await makeKey('raaz'), pack(a));
  assert.ok(!JSON.stringify(box).includes('heavy'));
  assert.deepEqual(clean((await open(box, 'raaz')).data), a);
  await assert.rejects(open(box, 'ghalat'), /secret/);
});
test('bad backups are refused', () => {
  const ok = () => pack({ ...empty(), periods: every(28, 2) });
  const bad = [null, {}, [], { v: 2, periods: [], days: {} },
    { ...ok(), periods: [{ s: '2026-02-30', e: null }] },
    { ...ok(), periods: [{ s: '2026-02-10', e: '2026-02-01' }] },
    { ...ok(), periods: [{ s: '2026-02-01', e: null }, { s: '2026-02-04', e: null }] },
    { ...ok(), days: { nope: {} } }];
  for (const b of bad) assert.throws(() => clean(b), /format/);
  assert.throws(() => clean(ok(), d('2025-01-01')), /format/);
});
