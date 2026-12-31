import * as C from './cycle.js';
import { FLOW, MOODS, SYMPTOMS, PAIN, empty, clean, pack } from './data.js';
import * as store from './store.js';
import * as vault from './vault.js';
import { t, setLang, nDays, has } from './i18n.js';

/* ---------- small helpers ---------- */
const $ = s => document.querySelector(s);
const add = (el, kids) => { for (const k of kids.flat(9)) if (k != null && k !== false) el.append(k); return el; };
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  }
  return add(el, kids);
}
function s(tag, props = {}, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  return add(el, kids);
}
const fmt = (n, o = { day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(n * 864e5);
const full = n => fmt(n, { weekday: 'long', day: 'numeric', month: 'long' });
const dated = n => fmt(n, { day: 'numeric', month: 'short', year: 'numeric' });
const btn = (label, onclick, cls = 'btn') => h('button', { type: 'button', cls, onclick }, label);

/* ---------- state ---------- */
let data = null, key = null, tab = 'today', month = null, hiddenAt = 0, installEvt = null, locked = false;
let queue = Promise.resolve();
const bus = 'BroadcastChannel' in window ? new BroadcastChannel('mahina') : null;
if (bus) bus.onmessage = () => location.reload();
const today = () => C.todayDay();

function persist() {
  const snap = pack(structuredClone(data)), k = key;
  queue = queue.then(async () => {
    await store.save(k ? await vault.seal(k, snap) : { enc: 0, data: snap });
    bus?.postMessage(1);
    return true;
  }).catch(e => { console.error(e); toast(t('saveFail')); return false; });
  return queue;
}
const commit = () => { const p = persist(); render(); return p; };
function tryPeriods(r) {
  if (r.error) { toast(t('e_' + r.error, { d: r.near == null ? '' : fmt(r.near) })); return false; }
  data.periods = r.periods; commit(); return true;
}

/* ---------- toast and sheets ---------- */
let toastTimer;
function toast(msg, action, fn) {
  const el = $('#toast');
  el.replaceChildren(h('span', {}, msg), action ? btn(action, () => { el.hidden = true; fn(); }, 'link') : '');
  el.hidden = false;
  // Keep it above any open dialog, which sits in the browser's top layer.
  if (el.showPopover) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { if (el.matches(':popover-open')) el.hidePopover(); el.hidden = true; }, action ? 7000 : 4500);
}
function sheet(title, build) {
  const d = h('dialog', { cls: 'sheet', 'aria-label': title });
  const close = () => d.close();
  d.addEventListener('close', () => { d.remove(); if (!locked) render(); });
  d.addEventListener('click', e => { if (e.target === d) close(); });
  add(d, [h('div', { cls: 'sheet-in' }, h('header', {}, h('h2', {}, title), h('button', { type: 'button', cls: 'x', 'aria-label': t('close'), onclick: close }, '×')), build(close))]);
  document.body.append(d); d.showModal();
  return d;
}
function form(fields, submit, onsubmit) {
  const err = h('p', { cls: 'err', role: 'alert' });
  const b = h('button', { cls: 'btn main' }, submit);
  return h('form', { novalidate: true, onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; b.disabled = true;
    try { const m = await onsubmit(new FormData(e.target), e.target); if (m) err.textContent = m; } finally { b.disabled = false; }
  } }, fields, err, b);
}
const field = (label, input, hint) => h('label', { cls: 'field' }, h('span', {}, label), input, hint && h('small', {}, hint));
const dateIn = (name, value = '') => h('input', { type: 'date', name, value, max: C.toIso(today()) });
const pinIn = (name, auto) => h('input', { type: 'password', name, inputmode: 'numeric', maxlength: '8', autocomplete: 'off', autofocus: auto });

/* ---------- shell ---------- */
const ICON = {
  today: 'M12 4a8 8 0 1 0 8 8M12 4a8 8 0 0 1 5 1.8', calendar: 'M5 6h14v13H5zM5 10h14M9 4v3M15 4v3',
  history: 'M5 7h13M5 12h9M5 17h11', settings: 'M5 8h8M17 8h2M5 16h2M11 16h8M15 6v4M9 14v4',
};
function render() {
  if (!data) return;
  setLang(data.settings.lang);
  const fc = C.forecast(data.periods, data.settings, today());
  const view = { today: viewToday, calendar: viewCalendar, history: viewHistory, settings: viewSettings }[tab](fc);
  const y = scrollY;
  $('#app').replaceChildren(h('main', { cls: 'view ' + tab }, view), h('nav', { 'aria-label': 'Main' }, Object.keys(ICON).map(k =>
    h('button', { type: 'button', 'aria-current': tab === k ? 'page' : null, onclick: () => { tab = k; month = null; render(); scrollTo(0, 0); } },
      s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: ICON[k] })), t(k)))));
  scrollTo(0, y);
}

/* ---------- today ---------- */
function headline(fc) {
  if (!fc.last) return [t('noData'), t('noDataSub')];
  const n = fc.next[0], left = n.start - today();
  if (fc.ongoing) return [t('periodDay', { n: fc.day }), t('nextPeriod') + ': ' + t('about', { d: fmt(n.start) })];
  if (fc.late) return [fc.late === 1 ? t('late1') : t('lateN', { n: fc.late }), t('expectedOn', { d: fmt(n.start) })];
  return [t('dayN', { n: fc.day }), left === 0 ? t('dueToday') : left === 1 ? t('tomorrow') : t('inDays', { n: left })];
}
function ring(fc) {
  const R = 124, total = fc.last ? Math.max(fc.avg, fc.day) : fc.avg, [big, small] = headline(fc);
  const at = (i, r = R) => { const a = i / total * 2 * Math.PI - Math.PI / 2; return [150 + r * Math.cos(a), 150 + r * Math.sin(a)]; };
  const arc = (a, b, cls) => {
    a = Math.max(0, a); b = Math.min(total, b); if (b <= a) return null;
    if (b - a >= total) return s('circle', { cx: 150, cy: 150, r: R, class: cls });
    const [x, y] = at(a + .12), [u, v] = at(b - .12);
    return s('path', { d: `M${x} ${y}A${R} ${R} 0 ${(b - a) / total > .5 ? 1 : 0} 1 ${u} ${v}`, class: cls });
  };
  const g = [s('circle', { cx: 150, cy: 150, r: R, class: 'track' })];
  if (fc.last) {
    const L = fc.last, o = fc.next[0].ov, end = C.shownEnd(L, true, today(), fc.periodLen);
    if (data.settings.fertile) g.push(arc(o.from - L.s, o.to - L.s + 1, 'a-fertile'));
    if (L.e == null) g.push(arc(0, fc.periodLen, 'a-expected'));
    g.push(arc(0, end - L.s + 1, 'a-period'));
    if (data.settings.fertile) { const [x, y] = at(o.day - L.s + .5); g.push(s('circle', { cx: x, cy: y, r: 6, class: 'a-ov' })); }
    const [x, y] = at(fc.day - .5); g.push(s('circle', { cx: x, cy: y, r: 13, class: 'a-now' }));
  }
  return h('div', { cls: 'ring' }, s('svg', { viewBox: '0 0 300 300', 'aria-hidden': 'true' }, g.filter(Boolean)), h('div', { cls: 'ring-text' }, h('h1', {}, big), h('p', {}, small)));
}
function viewToday(fc) {
  const now = today(), iso = C.toIso(now), out = [h('p', { cls: 'date' }, full(now)), ring(fc)];
  const canEnd = fc.last && fc.last.e == null && fc.ongoing;
  out.push(h('div', { cls: 'actions' },
    canEnd ? btn(t('endedToday'), () => markDay('end', now), 'btn main')
      : !fc.ongoing && btn(t('startedToday'), () => markDay('start', now), 'btn main'),
    btn(t('otherDay'), () => { tab = 'calendar'; render(); }, 'btn'),
    btn(t(data.days[iso] ? 'editToday' : 'logToday'), () => daySheet(now), 'btn')));
  if (fc.needsEnd) out.push(h('section', { cls: 'nudge' }, h('p', {}, t('whenEnd')), btn(t('setEnd'), () => endSheet(fc.last), 'btn small')));
  if (fc.last) {
    const n = fc.next[0], row = (k, a, b, c) => h('div', { cls: 'fact ' + c }, h('dt', {}, t(k)), h('dd', {}, a, h('small', {}, b)));
    const o = now > n.ov.to && fc.next[1] ? n.ov : n.ov;
    out.push(h('dl', { cls: 'facts' },
      fc.late ? row('nextPeriod', t('anyDay'), t('expectedOn', { d: fmt(n.start) }), 'f-period')
        : row('nextPeriod', fmt(n.start, { weekday: 'short', day: 'numeric', month: 'short' }), t('between', { a: fmt(n.lo), b: fmt(n.hi) }), 'f-period'),
      data.settings.fertile && row('ovulation', o.day < now ? t('passed', { d: fmt(o.day) }) : t('about', { d: fmt(o.day) }), t('between', { a: fmt(o.lo), b: fmt(o.hi) }), 'f-ov'),
      data.settings.fertile && row('fertileWin', t('range', { a: fmt(o.from), b: fmt(o.to) }), '', 'f-fertile')));
    if (data.settings.fertile) out.push(h('p', { cls: 'fine' }, t('estimate')));
    if (fc.late >= 5) out.push(h('p', { cls: 'fine' }, t('lateNote')));
  }
  const lb = data.settings.lastBackup, entries = data.periods.length + Object.keys(data.days).length;
  if (entries >= 3 && (!lb || now - C.toDay(lb) >= 30)) out.push(h('section', { cls: 'nudge' }, h('p', {}, t('backupNudge')), btn(t('backupNow'), backupSheet, 'btn small')));
  return out;
}
function markDay(kind, day) {
  const before = structuredClone(data.periods);
  if (tryPeriods((kind === 'start' ? C.startPeriod : C.endPeriod)(data.periods, day))) {
    toast(t('saved'), t('undo'), () => { data.periods = before; commit(); });
    return true;
  }
}
function endSheet(p) {
  sheet(t('setEnd'), close => form([h('p', {}, t('isStart') + ': ' + dated(p.s)), field(t('lastDay'), h('input', { type: 'date', name: 'e', min: C.toIso(p.s), max: C.toIso(today()) }))], t('save'), f => {
    const e = C.toDay(f.get('e')), i = data.periods.findIndex(x => x.s === p.s), nx = data.periods[i + 1];
    if (!Number.isFinite(e)) return t('e_date');
    if (e < p.s) return t('e_order');
    if (e > today()) return t('e_future');
    if (e - p.s >= C.MAX_PERIOD) return t('e_long');
    if (nx && e >= nx.s) return t('e_overlap', { d: fmt(nx.s) });
    data.periods[i] = { ...data.periods[i], e }; commit(); close();
  }));
}

/* ---------- calendar ---------- */
function viewCalendar(fc) {
  const now = today(), base = new Date(now * 864e5);
  month ??= base.getUTCFullYear() * 12 + base.getUTCMonth();
  const cur = base.getUTCFullYear() * 12 + base.getUTCMonth();
  const y = Math.floor(month / 12), mo = month % 12, first = Date.UTC(y, mo, 1) / 864e5, len = Date.UTC(y, mo + 1, 1) / 864e5 - first;
  const lead = (new Date(first * 864e5).getUTCDay() + 6) % 7, m = C.marks(data.periods, fc, now, data.settings.fertile);
  const go = d => () => { month += d; render(); };
  const cells = Array.from({ length: len }, (_, i) => {
    const d = first + i, k = m.get(d), log = !!data.days[C.toIso(d)];
    const b = h('button', { type: 'button', cls: `cell ${k ?? ''}${k && m.get(d - 1) === k ? ' joinl' : ''}${k && m.get(d + 1) === k ? ' joinr' : ''}${d === now ? ' now' : ''}${d > now ? ' future' : ''}`,
      'aria-label': full(d) + (k ? ', ' + t(k) : '') + (log ? ', ' + t('logged') : ''), 'aria-current': d === now ? 'date' : null, onclick: () => daySheet(d) }, h('span', {}, String(i + 1)), log && h('i', {}));
    if (!i) b.style.gridColumnStart = lead + 1;
    return b;
  });
  return [h('header', { cls: 'cal-head' }, h('button', { type: 'button', cls: 'x', 'aria-label': t('prevMonth'), onclick: go(-1) }, '‹'),
    h('h1', {}, fmt(first, { month: 'long', year: 'numeric' })), h('button', { type: 'button', cls: 'x', 'aria-label': t('nextMonth'), onclick: go(1), disabled: month >= cur + 12 }, '›')),
  h('div', { cls: 'grid dow', 'aria-hidden': 'true' }, [5, 6, 7, 8, 9, 10, 11].map(d => h('span', {}, fmt(d - 1 + 0, { weekday: 'short' }).slice(0, 2)))),
  h('div', { cls: 'grid' }, cells),
  h('ul', { cls: 'legend' }, ['period', 'expected', ...(data.settings.fertile ? ['fertile', 'ovulation'] : []), 'logged'].map(k => h('li', { cls: 'k-' + k }, h('b', {}), t(k)))),
  month !== cur && btn(t('goToday'), () => { month = null; render(); }),
  data.settings.fertile && h('p', { cls: 'fine' }, t('estimate'))];
}

/* ---------- one day ---------- */
function daySheet(d) {
  const iso = C.toIso(d), now = today();
  sheet(full(d), close => {
    const fc = C.forecast(data.periods, data.settings, now), k = C.marks(data.periods, fc, now, data.settings.fertile).get(d);
    if (d > now) return [h('p', { cls: 'lead' }, k ? t(k) : t('nothing')), h('p', {}, t('futureDay'))];
    const at = data.periods.find(p => p.s === d), ends = data.periods.find(p => p.e === d);
    const inside = data.periods.filter(p => p.s <= d).at(-1), lastEnd = inside && C.shownEnd(inside, inside === data.periods.at(-1), now, fc.periodLen);
    const mine = inside && d <= lastEnd ? inside : null;
    const act = kind => { if (markDay(kind, d)) close(); };
    const cur = () => data.days[iso] ?? {};
    const put = (name, v) => {
      const n = { ...cur() };
      if (v == null || v.length === 0) delete n[name]; else n[name] = v;
      if (Object.keys(n).length) data.days[iso] = n; else delete data.days[iso];
      persist();
    };
    const chip = (label, on, toggle) => { const b = h('button', { type: 'button', cls: 'chip', 'aria-pressed': String(on), onclick: () => toggle(b) }, label); return b; };
    const one = (name, list) => h('fieldset', {}, h('legend', {}, t(name)), h('div', { cls: 'chips' }, list.map(v => chip(t(v), cur()[name] === v, b => {
      const on = cur()[name] !== v; put(name, on ? v : null);
      for (const x of b.parentNode.children) x.setAttribute('aria-pressed', String(on && x === b));
    }))));
    const many = (name, list, box) => list.map(v => chip(v.startsWith('c:') ? v.slice(2) : t(v), (cur()[name] ?? []).includes(v), b => {
      const a = cur()[name] ?? [], on = !a.includes(v);
      put(name, on ? [...a, v] : a.filter(x => x !== v)); b.setAttribute('aria-pressed', String(on));
    }));
    const customs = [...new Set([...data.settings.custom.map(x => 'c:' + x), ...(cur().sym ?? []).filter(x => x.startsWith('c:'))])];
    const symBox = h('div', { cls: 'chips' }, many('sym', [...SYMPTOMS, ...customs]));
    const own = h('input', { type: 'text', maxlength: '30', placeholder: t('addOwn'), 'aria-label': t('addOwn') });
    const addOwn = () => {
      const v = own.value.trim(); if (!v) return;
      own.value = '';
      if (data.settings.custom.includes(v) || data.settings.custom.length >= 30) return;
      data.settings.custom.push(v); put('sym', [...(cur().sym ?? []), 'c:' + v]); symBox.append(...many('sym', ['c:' + v]));
    };
    const note = h('textarea', { rows: '3', maxlength: '2000', oninput: e => put('note', e.target.value.trim() ? e.target.value : null) });
    note.value = cur().note ?? '';
    return [h('div', { cls: 'day-actions' },
      at ? h('p', { cls: 'tag' }, t('isStart')) : btn(t('startHere'), () => act('start'), 'btn small'),
      ends ? h('p', { cls: 'tag' }, t('isEnd')) : inside && (mine || d - inside.s < 15) && btn(t('endHere'), () => act('end'), 'btn small'),
      mine && btn(t('remove'), () => { removeP(mine.s); close(); }, 'link')),
    one('flow', FLOW), one('pain', PAIN),
    h('fieldset', {}, h('legend', {}, t('mood')), h('div', { cls: 'chips' }, many('mood', MOODS))),
    h('fieldset', {}, h('legend', {}, t('symptoms')), symBox, h('div', { cls: 'own' }, own, btn(t('add'), addOwn, 'btn small'))),
    field(t('note'), note), btn(t('done'), close, 'btn main')];
  });
}
function removeP(start) {
  const before = data.periods; data.periods = C.removePeriod(before, start); commit();
  toast(t('removed'), t('undo'), () => { data.periods = before; commit(); });
}

/* ---------- history ---------- */
function viewHistory(fc) {
  const cs = C.cycles(data.periods), out = [h('h1', {}, t('history'))];
  const stat = (k, v) => h('div', {}, h('dt', {}, t(k)), h('dd', {}, v));
  out.push(h('dl', { cls: 'stats' }, stat('avgCycle', nDays(fc.avg)), stat('avgPeriod', nDays(fc.periodLen)), fc.count > 1 && stat('varies', fc.min === fc.max ? nDays(fc.min) : `${fc.min}–${fc.max}`)));
  out.push(h('p', { cls: 'fine' }, fc.count >= 3 ? t('fromN', { n: fc.count }) : fc.count === 0 ? t('fromYou') : fc.count === 1 ? t('from1') : t('fromFew', { n: fc.count })));
  const notes = C.healthNotes(data.periods, today());
  if (notes.length) out.push(h('section', { cls: 'doctor' }, h('h2', {}, t('doctor')), h('ul', {}, notes.map(n => h('li', {}, t('h_' + n)))), h('p', {}, t('doctorEnd'))));
  out.push(h('h2', {}, t('cycles')));
  if (!fc.last) out.push(h('p', {}, t('noHistory')));
  else {
    const max = Math.max(35, fc.day, ...cs.map(c => Math.min(c.len, C.MAX_CYCLE)));
    const bar = (p, len, label, extra) => {
      const blood = p.e != null ? p.e - p.s + 1 : fc.periodLen, b = h('span', { cls: 'bar' }), r = h('i', {});
      b.style.width = Math.min(100, len / max * 100) + '%'; r.style.width = Math.min(100, blood / len * 100) + '%';
      if (p.e == null) r.className = 'est';
      b.append(r);
      return h('li', { cls: extra?.off ? 'off' : '' }, h('button', { type: 'button', onclick: () => cycleSheet(p, extra) },
        h('span', { cls: 'row' }, h('span', {}, dated(p.s)), h('strong', {}, label)), b,
        h('small', {}, t('period') + ': ' + (p.e != null ? nDays(blood) : t('endMissing')), extra?.off && ' · ' + t('notCounted'))));
    };
    out.push(h('ol', { cls: 'bars' }, bar(fc.last, Math.max(fc.day, 1), t('current', { n: fc.day }), { current: true }),
      [...cs].reverse().map(c => bar(data.periods.find(p => p.s === c.s), c.len, nDays(c.len), { off: !c.counted, tooLong: c.tooLong }))));
  }
  out.push(btn(t('addPast'), pastSheet));
  return out;
}
function cycleSheet(p, x = {}) {
  sheet(dated(p.s), close => [x.tooLong && h('p', {}, t('gap', { n: C.MAX_CYCLE })),
    h('div', { cls: 'stack' }, btn(t('setEnd'), () => { close(); endSheet(p); }),
      !x.current && !x.tooLong && btn(t(p.x ? 'unskip' : 'skip'), () => { if (p.x) delete p.x; else p.x = true; commit(); close(); }),
      !x.current && !x.tooLong && h('p', { cls: 'fine' }, t('skipHint')),
      btn(t('remove'), () => { removeP(p.s); close(); }, 'link'))]);
}
function pastSheet() {
  sheet(t('addPast'), close => form([field(t('firstDay'), dateIn('s')), field(t('lastDay'), dateIn('e'))], t('save'), f => {
    const r = C.addPeriod(data.periods, C.toDay(f.get('s')), C.toDay(f.get('e')), today());
    if (r.error) return t('e_' + r.error, { d: r.near == null ? '' : fmt(r.near) });
    data.periods = r.periods; commit(); close(); toast(t('saved'));
  }));
}

/* ---------- settings ---------- */
const langPick = (cur, fn) => h('div', { cls: 'seg', role: 'group', 'aria-label': t('language') }, [['en', 'English'], ['ur', 'Roman Urdu']].map(([v, l]) =>
  h('button', { type: 'button', 'aria-pressed': String(cur === v), onclick: () => fn(v) }, l)));
function viewSettings() {
  const S = data.settings, sec = (k, ...x) => h('section', { cls: 'set' }, h('h2', {}, t(k)), x);
  const ios = isIos() && !standalone();
  return [h('h1', {}, t('settings')),
    sec('language', langPick(S.lang, v => { S.lang = v; commit(); })),
    sec('backup', h('p', {}, S.lastBackup ? t('lastBackup', { d: dated(C.toDay(S.lastBackup)) }) : t('never')), h('div', { cls: 'pair' }, btn(t('backupNow'), backupSheet, 'btn main'), btn(t('restore'), pickBackup))),
    sec('privacy', h('p', {}, t(key ? 'pinOn' : 'pinOff')), key ? btn(t('removePin'), async () => { key = null; if (await commit()) toast(t('pinGone')); }) : btn(t('setPin'), pinSheet)),
    sec('needPeriod', form([field(t('usualCycle'), num('c', S.cycleLen, 15, 90)), field(t('usualPeriod'), num('p', S.periodLen, 1, 15))], t('save'), f => {
      const l = lengths(f); if (!l) return t('e_num');
      Object.assign(S, l); commit(); toast(t('saved'));
    }), h('label', { cls: 'switch' }, h('input', { type: 'checkbox', checked: S.fertile, onchange: e => { S.fertile = e.target.checked; commit(); } }), t('showFertile'))),
    (installEvt || ios) && sec('install', h('p', {}, ios ? t('iosFirst') : t('installInfo')), installEvt && btn(t('install'), install)),
    h('section', { cls: 'set' }, btn(t('erase'), eraseSheet, 'btn danger'))];
}
const num = (name, v, min, max) => h('input', { type: 'number', name, value: String(v), min: String(min), max: String(max), inputmode: 'numeric' });
function lengths(f) {
  const c = Number(f.get('c')), p = Number(f.get('p'));
  return Number.isInteger(c) && Number.isInteger(p) && c >= 15 && c <= 90 && p >= 1 && p <= 15 ? { cycleLen: c, periodLen: p } : null;
}
function pinSheet() {
  sheet(t('setPin'), close => form([h('p', {}, t('pinWarn')), field(t('pinNew'), pinIn('a')), field(t('pinAgain'), pinIn('b'))], t('setPin'), async f => {
    const a = f.get('a');
    if (!/^\d{4,8}$/.test(a)) return t('pinShort');
    if (a !== f.get('b')) return t('pinDiff');
    key = await vault.makeKey(a);
    if (await persist()) { close(); toast(t('pinSaved')); } else { key = null; return t('saveFail'); }
  }));
}
function eraseSheet() {
  sheet(t('erase'), close => [h('p', {}, t('eraseAsk')), h('div', { cls: 'pair' }, btn(t('cancel'), close), btn(t('erase'), async () => {
    await queue; await store.wipe(); bus?.postMessage(1); location.reload();
  }, 'btn danger'))]);
}

/* ---------- backup ---------- */
function backupSheet() {
  sheet(t('backupNow'), close => form([h('p', {}, t('backupInfo')), field(t('backupPass'), h('input', { type: 'password', name: 'p', autocomplete: 'new-password' }), t('backupPassHint'))], t('backupNow'), async f => {
    const stamp = C.toIso(today()), p = f.get('p'), body = pack({ ...data, settings: { ...data.settings, lastBackup: stamp } });
    const box = p ? await vault.seal(await vault.makeKey(p), body) : { enc: 0, data: body };
    const file = new File([JSON.stringify({ app: 'mahina', ...box })], `mahina-${stamp}.json`, { type: 'application/json' });
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else throw new Error('download');
    } catch (e) {
      if (e.name === 'AbortError') return;
      const url = URL.createObjectURL(file), a = h('a', { href: url, download: file.name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    data.settings.lastBackup = stamp; commit(); close(); toast(t('backupDone'));
  }));
}
function pickBackup() {
  const i = h('input', { type: 'file', accept: '.json,application/json' });
  i.addEventListener('change', async () => {
    let box;
    try {
      if (i.files[0].size > 2e7) throw new Error('format');
      box = JSON.parse(await i.files[0].text());
      if (box?.app !== 'mahina') throw new Error('format');
      if (!box.enc) return confirmRestore(clean(box.data, today()));
    } catch { return toast(t('badFile')); }
    sheet(t('filePass'), close => form([field(t('filePass'), h('input', { type: 'password', name: 'p', autocomplete: 'off' }))], t('openFile'), async f => {
      let got;
      try { got = await vault.open(box, f.get('p')); } catch { return t('wrongPass'); }
      try { got = clean(got.data, today()); } catch { return t('badFile'); }
      close(); confirmRestore(got);
    }));
  });
  i.click();
}
function confirmRestore(d) {
  const use = async close => { data = d; month = null; tab = 'today'; close?.(); $('#app').hidden = false; if (await commit()) toast(t('restored')); };
  if (!data || !(data.periods.length + Object.keys(data.days).length)) return use();
  sheet(t('restore'), close => [h('p', {}, t('restoreAsk', { p: d.periods.length, n: Object.keys(d.days).length })), h('div', { cls: 'pair' }, btn(t('cancel'), close), btn(t('replace'), () => use(close), 'btn main'))]);
}

/* ---------- first run, lock, start ---------- */
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function install() {
  const e = installEvt; if (!e) return;
  installEvt = null; e.prompt();
  if ($('#install')) $('#install').hidden = true; else if (data) render();
}
function welcome(lang = 'en') {
  setLang(lang);
  $('#app').replaceChildren(h('main', { cls: 'view welcome' }, langPick(lang, welcome), h('h1', {}, t('welcome')), h('p', { cls: 'lead' }, t('welcomeSub')),
    isIos() && !standalone() && h('section', { cls: 'nudge' }, h('p', {}, t('iosFirst'))),
    h('section', { cls: 'nudge', id: 'install', hidden: !installEvt }, h('p', {}, t('installInfo')), btn(t('install'), install, 'btn small')),
    form([field(t('lastStart'), dateIn('s'), t('lastStartHint')), field(t('usualCycle'), num('c', 28, 15, 90), t('usualCycleHint')), field(t('usualPeriod'), num('p', 5, 1, 15))], t('begin'), f => {
      const l = lengths(f), v = f.get('s'), d = C.toDay(v);
      if (!l) return t('e_num');
      if (v && !(d <= today())) return t('e_future');
      data = empty(); Object.assign(data.settings, l, { lang });
      if (v) data.periods = C.startPeriod([], d).periods;
      navigator.storage?.persist?.().catch(() => {});
      commit(); scrollTo(0, 0);
    }), btn(t('haveBackup'), pickBackup, 'link')));
}
function lockScreen(box) {
  locked = true; data = null; key = null;
  document.querySelectorAll('dialog').forEach(d => d.remove());
  setLang(localStorage.getItem('lang'));
  $('#app').replaceChildren(h('main', { cls: 'view lock' }, s('svg', { viewBox: '0 0 300 300', 'aria-hidden': 'true' }, s('circle', { cx: 150, cy: 150, r: 124, class: 'track' })),
    form([field(t('enterPin'), pinIn('p', true))], t('unlock'), async (f, el) => {
      let got;
      try { got = await vault.open(box, f.get('p')); } catch { el.reset(); return t('wrongPin'); }
      data = clean(got.data); key = got.k; locked = false; tab = 'today'; month = null; render();
    }), btn(t('forgot'), () => sheet(t('forgot'), close => [h('p', {}, t('forgotInfo')), h('div', { cls: 'pair' }, btn(t('cancel'), close), btn(t('erase'), async () => { await store.wipe(); location.reload(); }, 'btn danger'))]), 'link')));
  $('input')?.focus();
}
async function start() {
  let box;
  try { box = await store.load(); } catch (e) { console.error(e); welcome(); return toast(t('saveFail')); }
  if (!box) return welcome();
  if (box.enc) return lockScreen(box);
  data = clean(box.data); render();
}
let shownDay = today();
document.addEventListener('visibilitychange', async () => {
  const veil = !!key && document.hidden;
  document.body.classList.toggle('veil', veil);
  if (document.hidden) { hiddenAt = Date.now(); if (data) localStorage.setItem('lang', data.settings.lang); return; }
  if (key && Date.now() - hiddenAt > 60000) { await queue; return lockScreen(await store.load()); }
  if (data && shownDay !== today()) { shownDay = today(); if (!$('dialog')) render(); }
});
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if ($('#install')) $('#install').hidden = false; else if (data && tab === 'settings' && !$('dialog')) render(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
start();
