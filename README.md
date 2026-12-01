# 📟 Ghost Pager 8282

The 1990s Korean pager (삐삐), back from the dead — a calm, digits-only messenger.

## Pitch

In 1990s Korea about 15 million people carried a pager (peak ≈ 15.2 million subscribers at the end of 1997). With only digits they invented a language: 8282 sounds like 빨리빨리 ("hurry up"), 1004 reads 천사 ("angel"), 486 is 사랑해 ("I love you") by stroke count. Smartphones killed it. Ghost Pager brings it back as a calm messenger for the attention economy: digits only, 20 characters max, no read receipts, no typing indicators, no feed. You don't chat — you page, and the other person decides when to call back. Built for Kiroween 2026 (Resurrection category).

---

## Live app

https://pager.seokju.kim (no signup)

## Screenshots

| A page arriving | Codebook decoder |
|---|---|
| ![Desktop screenshot: page arriving](docs/screenshots/desktop.png) | ![Decoder screenshot: codebook entry](docs/screenshots/decoder.png) |

| Two pagers side by side | Mobile view |
|---|---|
| ![Second pager screenshot: two pagers side by side](docs/screenshots/second-pager.png) | ![Mobile screenshot](docs/screenshots/mobile.png) |

---

## Try it in 30 seconds

1. Open the live app and press POWER — you get a number like 012-4821-7730 instantly.
2. Within a few seconds the ghost line 012-1997-1031 pages you: `8282*1004` ("hurry, angel").
3. Press "Open a second pager": a new window gets its own number, with your first number already in "To".
4. On the second pager tap 8 2 8 2 and SEND.
5. The first pager beeps, vibrates where supported, its LCD backlight glows, and the inbox shows the page with a decoder chip — tap it for the meaning in English and Korean, the reason behind the digits, and the sources.
6. Try "Compose by feeling", or page the ghost line back — it answers.
7. Install it as an app from the browser; the app shell works offline.

---

## Features

- **Instant pager number** — no account, optional vanity number if free.
- **Keypad** — 0–9, * and #, max 20 characters, local address book of recent numbers.
- **Real-time delivery** — WebSocket with synthesized beeps, vibration, backlight glow, and aria-live announcements.
- **Codebook decoder** — 38 pager codes, each with at least one source (news archives, encyclopedia), decoder chips and "compose by feeling".
- **Haunted UI** — green phosphor LCD, ghost static, glitch on new pages; respects prefers-reduced-motion.
- **Ghost from 1997** — pages new users and answers back with sourced codes.
- **Open a second pager** — one person can try both sides.
- **Installable PWA** — offline app shell.

---

## Privacy and safety

- Digits only; no accounts, names, e-mail or phone numbers.
- Device keeps a 256-bit token; server stores only its SHA-256 hash.
- Client IPs used in memory for rate limits, never stored or logged.
- Pages expire after 7 days (max 50 per pager); idle pagers deleted after 30 days.
- "Destroy this pager" deletes everything at once.
- Strict CSP and security headers; no third-party scripts or trackers.

---

## Architecture

```
Browser (Vite + TypeScript PWA, service worker)
         ⇄ HTTPS / WSS ⇄
Cloudflare → Nginx Proxy Manager → one Node 22 container
  (Fastify REST API + WebSocket hub + ghost scheduler + static files) → SQLite
  (node:sqlite, TTL sweeper)
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

---

## Run locally

Node 22.13 or newer.

```bash
npm ci
npm run dev           # Vite on :5173 proxying to the server on :8080
npm run build && npm start    # http://localhost:8080
docker compose up --build
```

---

## Tests

```bash
npm test                     # Vitest: unit, integration, fast-check property tests
npm run build && npm run test:e2e   # Playwright: desktop + mobile (uses installed Chrome)
```

---

## Configuration

| Env var | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | Server port |
| `HOST` | `0.0.0.0` | Server host |
| `DB_PATH` | `./data/ghost.db` | SQLite database path |
| `STATIC_DIR` | `dist/app` | Static files directory |
| `RATE_REG_IP_PER_HOUR` | `10` | New pagers per IP per hour |
| `RATE_SEND_TOKEN_PER_10M` | `20` | Pages per pager per 10 min |
| `RATE_SEND_IP_PER_10M` | `60` | Pages per IP per 10 min |
| `RATE_GHOST_TOKEN_PER_HOUR` | `10` | Ghost replies per pager per hour |
| `GHOST_WELCOME_DELAY_MS` | `2000-3000` | Welcome page delay range (ms) |
| `GHOST_REPLY_DELAY_MS` | `3000-6000` | Ghost reply delay range (ms) |

---

## Built with Kiro

Kiro CLI (headless, 16 logged runs) wrote the steering and the spec (requirements → design → tasks), implemented the shared core with its property tests, configured the custom agents, hooks, MCP and sandbox, wrote the Dockerfile and the first version of this README, ran exploratory QA through the Playwright MCP server, and audited every codebook source. The author's orchestration agent reviewed every diff. It wrote the client and the server by hand where that was cheaper or Kiro's draft did not hold up, and logged every such case, including four bugs that property-based tests caught.

- How Kiro was used: [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md)
- Run-by-run log: [docs/KIRO_LOG.md](docs/KIRO_LOG.md)
- Steering, specs, agents, hooks, settings: [`.kiro/`](.kiro/)

---

## Lore

Every code has a source — [docs/LORE_SOURCES.md](docs/LORE_SOURCES.md); audit: [docs/LORE_AUDIT.md](docs/LORE_AUDIT.md).

---

## License

MIT (`LICENSE`). Credits: DSEG7/DSEG14 fonts by keshikan (SIL Open Font License 1.1); the icon is an original drawing; all sounds are synthesized in the browser. See [docs/ASSETS.md](docs/ASSETS.md).
