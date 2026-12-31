# Mahina

A private period cycle tracker that installs on a phone like an app: https://mahina.techlogs.workers.dev

- Next period, ovulation and fertile window, always with a likely range
- Calendar 12 months ahead, daily log, cycle history
- Optional PIN (entries are encrypted), backup file with an optional password
- Works offline. No account, no server, no tracking: data stays on the phone
- English and Roman Urdu

Ovulation and fertile days are estimates from dates alone. Not a medical device, and not for contraception.

## Development

Plain HTML, CSS and JavaScript, no build step. Needs Node.js for the preview and tests.

```
npm run dev      # http://localhost:4173
npm test
npm run deploy   # Cloudflare, after `npx wrangler login`
```

More detail in [AGENTS.md](AGENTS.md).
