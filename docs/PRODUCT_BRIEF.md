# Ghost Pager 8282 — Product Brief

> This is the human-written brief that seeded the Kiro steering files and the
> `.kiro/specs/ghost-pager/` spec. Kiro turned it into EARS requirements, a design
> and a task plan; the code was then built task by task from that spec.

Hackathon: **Kiroween 2026**, category **Resurrection** ("Bring your favorite dead
technology back to life"). Solo student entrant (Jeonbuk National University, Korea).

## 1. Pitch

In 1990s Korea, around fifteen million people carried a 삐삐 (pager). A pager could only
show digits, so people invented a language out of numbers: 8282 for 빨리빨리 ("hurry up"),
1004 for 천사 ("angel"), 486 for 사랑해 ("I love you"), and many more. Smartphones killed it.

**Ghost Pager** brings the pager back from the dead as a *calm messenger for the attention
economy*: digits only, at most 20 characters, no read receipts, no typing indicators, no
feeds. You do not chat, you *page*. Then the other person decides when to page back.

## 2. Audience

- Friends and couples who want playful, low-pressure, glanceable messages ("8282" beats a
  three-paragraph text).
- Korean Gen-X / Millennials (the original pager generation) and their kids: a shared
  cross-generation code.
- Global K-culture fans: an interactive, sourced archive of a real slice of Korean digital
  history.
- Digital wellbeing: tiny payloads, works on cheap phones and bad networks, nothing to
  doomscroll.

## 3. MVP features (must ship, polished)

- **F1 Instant pager number.** First visit issues a unique pager number styled
  `012-XXXX-XXXX` (no signup, no personal data). The device keeps a secret token in
  `localStorage`. Optional vanity pick of the 8 digits if that number is free.
- **F2 Send a page.** Big retro keypad: digits plus `*` and `#` like the originals,
  message max 20 characters, optional callback number, sent to a pager number. A local
  address book remembers recent numbers.
- **F3 Receive in real time.** WebSocket push. The pager beeps (WebAudio-synthesized
  "삐삐삐"), vibrates (`navigator.vibrate` where supported), the LCD backlight glows and the
  message scrolls on a 7-segment style LCD. Inbox of recent pages (server TTL 7 days,
  max 50 per pager, oldest evicted first).
- **F4 Codebook decoder.** Tap a received code to see its meaning(s) in English and
  Korean plus the "why" (sound-alikes, stroke counts, shapes), with source links.
  "Compose by feeling": pick a mood, get suggested codes. Curated JSON codebook with sources.
- **F5 Haunted UI (Halloween).** The pager is possessed: green phosphor glow, ghost static,
  a subtle glitch when a page arrives, a dark "1997" mood. On first open, a **ghost from
  1997 pages you**, so a solo judge immediately sees the receive flow. Paging the ghost's
  number gets an answer. Respect `prefers-reduced-motion`.
- **F6 Solo-judge demo flow.** A visible "Open a second pager" action opens another pager
  (new number) in a new tab/window so one person can send and receive alone. The second
  pager already knows the first pager's number.
- **F7 PWA.** Installable (manifest, icons, service worker for the app shell), works on
  mobile and desktop, responsive down to 320 px wide.
- **F8 Safety and privacy.** Digits-only payloads (kills most abuse), per-device and
  per-IP rate limits, size caps, TTL cleanup, server-side input validation, no third-party
  trackers, a short privacy note in the UI, CSP and security headers.

### Stretch (only after the MVP is deployed and tested)

- S1 Web Push (VAPID) for background pages.
- S2 Ghost voice mailbox (음성사서함): ≤10 s recording with a spooky pitch filter, deleted
  after 24 h. Only if abuse controls are solid.
- S3 Pager "channels" for small groups.
- S4 Bilingual UI toggle (English default, Korean flavor text everywhere).

### Non-goals

No accounts, e-mail or phone numbers. No free-text chat, images or links. No read receipts,
typing indicators, presence or "last seen". No feeds, likes or follower counts. No analytics,
ads or third-party trackers.

## 4. Experience notes

- **Power-on ritual.** Browsers block audio until the user interacts. The first screen is
  the dark pager with a glowing POWER button. Pressing it unlocks WebAudio, issues the pager
  number, connects the WebSocket, and a couple of seconds later the ghost pages you.
- **The ghost line.** A reserved number, `012-1997-1031` (1997, Halloween), belongs to the
  ghost. New pagers receive one ghost page shortly after they first connect. Paging the
  ghost line returns a sourced code after a short, eerie delay.
- **Second pager.** "Open a second pager" opens `/?slot=2` in a new window. Each slot keeps
  its own token in `localStorage` (slot-scoped keys), so two tabs on one device are two
  different pagers. The new pager's address book is pre-filled with the first pager.
- **Paging flow.** Like calling a 1997 paging service: enter the pager number, then the
  message digits, then send. `*` works as a separator (e.g. a callback number then a code).
- **Decoding.** Each received page shows recognised codes as chips; tapping a chip opens
  the codebook entry (meaning in English and Korean, the reason, sources).

## 5. Lore rules (non-negotiable)

- Every code in the codebook needs at least one source URL (news article, encyclopedia,
  museum, archive). If a code cannot be sourced, leave it out or mark it `folk` with a
  visible "unverified folk usage" label. Never invent codes.
- Meanings are bilingual (English + Korean) and explain the mechanism (sound-alike digit
  readings, stroke counts, visual shapes).

## 6. Technical decisions (tech lead)

- Node.js 22 LTS, TypeScript in strict mode, ES modules everywhere.
- Backend: Fastify 5 with `@fastify/websocket` and `@fastify/static`. SQLite through the
  built-in `node:sqlite` module (`DatabaseSync`), so there are no native add-ons to compile.
- Frontend: Vite + vanilla TypeScript and plain CSS, no UI framework. Self-hosted
  OFL-licensed fonts only. WebAudio synthesis for every sound (no audio files needed).
- `shared/`: pure TypeScript used by both sides: message/number codec and validation, the
  codebook and decoder, rate-limit math. Pure functions so they can be property-tested.
- Tests: Vitest + fast-check property-based tests for the shared logic and server units;
  Playwright end-to-end test with two browser contexts (send on one, receive on the other).
- One container serves the static app, the REST API under `/api`, and the WebSocket at
  `/ws`. Port from `PORT` (default 8080). `GET /healthz` for health checks. Non-root user,
  256 MB memory budget, SQLite file on a volume.
- Production sits behind a TLS reverse proxy and Cloudflare: Cloudflare drops idle
  WebSockets after ~100 s, so the server pings every 25 s and the client reconnects with
  backoff. Client IP comes from `CF-Connecting-IP` / `X-Forwarded-For` set by the proxy.
- Secrets never go into the repo. The token is a 256-bit random value; only its SHA-256
  hash is stored. Rate-limit buckets live in memory only; IP addresses are not persisted.
- The WebSocket must not carry the token in the URL (proxies log URLs): the client sends
  it in the first message.

## 7. Quality bar

A judge opens the URL on a phone and on a desktop: gets a number, the ghost page arrives,
opens a second pager, sends 8282, receives it with sound, vibration and glow, decodes it,
installs the PWA, reloads, and the offline shell still loads. Zero console errors. Keyboard
accessible keypad, screen-reader announcements for new pages, sufficient contrast, motion
reduced when the OS asks for it.
