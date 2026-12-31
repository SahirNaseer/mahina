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
- live: https://mahina.techlogs.co
- deploy: `npm run to-site` copies `public/` into `~/Downloads/agentic-os/techlogs-site/apps/mahina`; commit and
  push that repo (ShayanShokat/techlogs-site, `main`) and its GitHub workflow publishes it. No Cloudflare login needed.
- hosting: Shayan's Cloudflare account (owns techlogs.co), Worker `mahina`. Shayan agreed on 2026-12-31.
  Static files, plus `apps/mahina/worker.js` in that repo, which only redirects http to https.
- old address: https://mahina.techlogs.workers.dev, in Sahir's own account, shows only the "moved" notice in `moved/`
  (`npm run deploy-notice`). Its `sw.js` replaces the app on phones that installed it there. No real data was ever saved there.
- `js/cycle.js` predictions (pure) · `js/data.js` data shape and backup checks ·
  `js/vault.js` encryption · `js/store.js` IndexedDB · `js/app.js` screens · `js/i18n.js` text

## Conventions / hard rules

- Health data never leaves the phone: no server, analytics, fonts or scripts from elsewhere.
  The CSP in `index.html` and `_headers` enforces it.
- Real cycle data and backup files never go in this folder.
- Ovulation is always shown as an estimate with a range and the "not contraception" line.
- Build DOM with `h()`; never `innerHTML` with user text.
- Every finished change goes to GitHub (`SahirNaseer/mahina`, `main`) in the same session, without asking: run
  `npm test`, commit, push, then check GitHub has the commit. Sahir asked for this on 2027-01-01. The repo is public,
  so check the diff for personal data first.
- Changed anything in `public/`? Raise `VERSION` in `public/sw.js`, or phones keep the old copy.
- Every text goes in `i18n.js` in both languages.
- Do not change the web address after people start using it: saved data belongs to the address.

## Versions

- v1.0.0 (tag, 2026-12-31): first release, live and installed on an Android phone; not yet tried on an iPhone.
- 2026-12-31: v1.0.0 moved to mahina.techlogs.co (same files, new address).
- Home folder: `~/Downloads/Mahina` (moved from `agentic-os/cycle-tracker` on 2026-12-31).
