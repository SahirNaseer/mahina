> purpose: Mahina — private period cycle tracker web app; data stays on the phone, no login or sync
> aliases: mahina, period tracker, cycle tracker, ovulation tracker, menstrual

# Mahina — agent context

Installable web app for one person on one phone: period, next period, ovulation and
fertile window, daily log, history, optional PIN, backup file. English and Roman Urdu.
Asked for in a voice note on 2026-12-30; Sahir chose "private phone app, no login, no sync".

## Stack & commands

- Plain HTML/CSS/JS in `public/`, no build step, no dependencies.
- run: `npm run dev` (http://localhost:4173)
- test: `npm test`
- deploy: `npm run deploy` (needs `npx wrangler login` once). Live: https://mahina.techlogs.workers.dev
- hosting: Sahir's own Cloudflare account, free plan, static assets only; account subdomain `techlogs`
  is shared by all future apps: `<app>.techlogs.workers.dev`. The techlogs.co domain is in a different account.
- `js/cycle.js` predictions (pure) · `js/data.js` data shape and backup checks ·
  `js/vault.js` encryption · `js/store.js` IndexedDB · `js/app.js` screens · `js/i18n.js` text

## Conventions / hard rules

- Health data never leaves the phone: no server, analytics, fonts or scripts from elsewhere.
  The CSP in `index.html` and `_headers` enforces it.
- Real cycle data and backup files never go in this folder.
- Ovulation is always shown as an estimate with a range and the "not contraception" line.
- Build DOM with `h()`; never `innerHTML` with user text.
- Changed anything in `public/`? Raise `VERSION` in `public/sw.js`, or phones keep the old copy.
- Every text goes in `i18n.js` in both languages.
- Do not change the web address after people start using it: saved data belongs to the address.

## Versions

- v1.0.0 (tag, 2026-12-31): first release, live and installed on an Android phone; not yet tried on an iPhone.
- Home folder: `~/Downloads/Mahina` (moved from `agentic-os/cycle-tracker` on 2026-12-31).
