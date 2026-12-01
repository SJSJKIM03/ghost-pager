# Implementation Plan: Ghost Pager 8282

## Overview

Implementation covers 19 top-level tasks organized into two build phases: a server phase (Tasks 1–10) and a client/PWA phase (Tasks 11–19). Shared pure modules are built first so both server and client can import from them. Checkpoint A gates the transition from server to client work; Checkpoint B gates final E2E validation. All property tests are required and use fast-check with at least 200 runs.

## Tasks

- [x] 1. Project Scaffolding
  - [x] 1.1 Create `package.json` with `"type": "module"`, all runtime/dev dependencies, and npm scripts: `dev`, `build`, `start`, `typecheck`, `test`, `test:e2e`.
    - Files: `package.json`
    - _Requirements: none_
  - [x] 1.2 Add `tsconfig.json` (strict, ESNext, paths for `shared/`), `tsconfig.app.json`, `tsconfig.server.json`, `tsconfig.node.json`.
    - Files: `tsconfig*.json`
    - _Requirements: none_
  - [x] 1.3 Add `vite.config.ts` with dev proxy for `/api` and `/ws` to Fastify, and esbuild server bundle config.
    - Files: `vite.config.ts`
    - _Requirements: none_
  - [x] 1.4 Add `vitest.config.ts` targeting `**/*.test.ts` and `**/*.property.test.ts`; configure fast-check seed logging.
    - Files: `vitest.config.ts`
    - _Requirements: none_
  - [x] 1.5 Create directory skeleton: `app/`, `server/`, `shared/codec/`, `shared/validation/`, `shared/codebook/`, `shared/rate-limit/`, `e2e/`, `scripts/`.
    - Files: directory structure
    - _Requirements: none_

- [x] 2. Shared Codec — Pager Number
  - [x] 2.1 Implement `parsePagerNumber`, `formatPagerNumber`, `isReserved`, `generateRandomSuffix` in `shared/codec/pager-number.ts`.
    - Files: `shared/codec/pager-number.ts`
    - _Requirements: 1.1, 1.2, 1.3, 1.7_
  - [x] 2.2 Write unit tests in `shared/codec/pager-number.test.ts`: valid/invalid inputs, ghost line, all-same-digit cases.
    - Files: `shared/codec/pager-number.test.ts`
    - _Requirements: 1.1, 1.2, 1.3, 1.7_
  - [x] 2.3 Write property test for Property 1: Pager-number round-trip.
    - **Property 1: Pager-number round-trip**
    - **Validates: Requirements 1.1, 1.3**
    - Files: `shared/codec/pager-number.property.test.ts`
    - _Requirements: 1.1, 1.3_
  - [x] 2.4 Write property test for Property 2: Parse rejects all non-matching inputs.
    - **Property 2: Parse rejects all non-matching inputs**
    - **Validates: Requirements 1.1, 8.6**
    - Files: `shared/codec/pager-number.property.test.ts`
    - _Requirements: 1.1, 8.6_
  - [x] 2.5 Write property test for Property 3: Reserved numbers never escape the reserve check.
    - **Property 3: Reserved numbers never escape the reserve check**
    - **Validates: Requirements 1.7**
    - Files: `shared/codec/pager-number.property.test.ts`
    - _Requirements: 1.7_
  - [x] 2.6 Write property test for Property 4: `generateRandomSuffix` never produces a reserved suffix.
    - **Property 4: `generateRandomSuffix` never produces a reserved suffix**
    - **Validates: Requirements 1.4, 1.7**
    - Files: `shared/codec/pager-number.property.test.ts`
    - _Requirements: 1.4, 1.7_

- [x] 3. Shared Codec — Message Validation
  - [x] 3.1 Implement `validateMessage` and `normalizeMessage` in `shared/codec/message.ts`.
    - Files: `shared/codec/message.ts`
    - _Requirements: 2.1, 2.2, 8.5_
  - [x] 3.2 Write unit tests in `shared/codec/message.test.ts`.
    - Files: `shared/codec/message.test.ts`
    - _Requirements: 2.1, 2.2_
  - [x] 3.3 Write property test for Property 5: `validateMessage` accepts exactly the valid charset and length.
    - **Property 5: `validateMessage` accepts exactly the valid charset and length**
    - **Validates: Requirements 2.1, 8.5**
    - Files: `shared/codec/message.property.test.ts`
    - _Requirements: 2.1, 8.5_
  - [x] 3.4 Write property test for Property 6: `normalizeMessage` is idempotent.
    - **Property 6: `normalizeMessage` is idempotent**
    - **Validates: Requirements 2.1**
    - Files: `shared/codec/message.property.test.ts`
    - _Requirements: 2.1_
  - [x] 3.5 Re-export validation helpers from `shared/validation/index.ts`.
    - Files: `shared/validation/index.ts`
    - _Requirements: 2.1, 8.5, 8.6_

- [x] 4. Shared Codebook — Types, Validator, Decoder
  - [x] 4.1 Define TypeScript types in `shared/codebook/types.ts` mirroring `codebook.json` schema.
    - Files: `shared/codebook/types.ts`
    - _Requirements: 4.6, 4.7_
  - [x] 4.2 Implement `validateCodebook` in `shared/codebook/validate-codebook.ts`.
    - Files: `shared/codebook/validate-codebook.ts`
    - _Requirements: 4.8_
  - [x] 4.3 Write unit tests in `shared/codebook/validate-codebook.test.ts`: valid codebook passes; schema violations throw.
    - Files: `shared/codebook/validate-codebook.test.ts`
    - _Requirements: 4.8_
  - [x] 4.4 Write property test for Property 14: `validateCodebook` throws on duplicate codes.
    - **Property 14: `validateCodebook` throws on duplicate codes**
    - **Validates: Requirements 4.8**
    - Files: `shared/codebook/validate-codebook.property.test.ts`
    - _Requirements: 4.8_
  - [x] 4.5 Write property test for Property 15: `validateCodebook` throws on unresolved source id.
    - **Property 15: `validateCodebook` throws on unresolved source id**
    - **Validates: Requirements 4.8**
    - Files: `shared/codebook/validate-codebook.property.test.ts`
    - _Requirements: 4.8_
  - [x] 4.6 Implement `decodeMessage` (two-pass: split on separators, then greedy longest-match scan) in `shared/codebook/decoder.ts`.
    - Files: `shared/codebook/decoder.ts`
    - _Requirements: 4.1, 4.2, 4.10, 4.11, 4.12_
  - [x] 4.7 Write unit tests in `shared/codebook/decoder.test.ts`: fixture payloads `"8282"`, `"8282*1004"`, `"99999"` (no match), and a longest-match case.
    - Files: `shared/codebook/decoder.test.ts`
    - _Requirements: 4.1, 4.2_
  - [x] 4.8 Write property test for Property 10: Decoder soundness — match code equals payload substring.
    - **Property 10: Decoder soundness — match code equals payload substring**
    - **Validates: Requirements 4.10**
    - Files: `shared/codebook/decoder.property.test.ts`
    - _Requirements: 4.10_
  - [x] 4.9 Write property test for Property 11: Decoder completeness — codes joined by `*` decode to exactly those codes.
    - **Property 11: Decoder completeness — codes joined by `*` decode to exactly those codes**
    - **Validates: Requirements 4.11**
    - Files: `shared/codebook/decoder.property.test.ts`
    - _Requirements: 4.11_
  - [x] 4.10 Write property test for Property 12: Decoder non-overlap — no two matches share a character position.
    - **Property 12: Decoder non-overlap — no two matches share a character position**
    - **Validates: Requirements 4.12**
    - Files: `shared/codebook/decoder.property.test.ts`
    - _Requirements: 4.12_

- [x] 5. Shared Rate-Limit — Token Bucket
  - [x] 5.1 Implement `createBucket` and `consume` in `shared/rate-limit/token-bucket.ts`.
    - Files: `shared/rate-limit/token-bucket.ts`
    - _Requirements: 2.11, 2.12, 5.8, 8.7_
  - [x] 5.2 Write unit tests in `shared/rate-limit/token-bucket.test.ts`: full bucket allows C calls; (C+1)-th denied; refill after window allows again.
    - Files: `shared/rate-limit/token-bucket.test.ts`
    - _Requirements: 2.11, 2.12_
  - [x] 5.3 Write property test for Property 7: Token-bucket rate invariants (all four sub-properties).
    - **Property 7: Token-bucket rate invariants**
    - **Validates: Requirements 2.11, 2.12, 8.7**
    - Files: `shared/rate-limit/token-bucket.property.test.ts`
    - _Requirements: 2.11, 2.12, 8.7_
  - [x] 5.4 Write property test for Property 13: Ghost bucket obeys the token-bucket bound.
    - **Property 13: Ghost bucket obeys the token-bucket bound**
    - **Validates: Requirements 5.8, 8.7**
    - Files: `shared/rate-limit/token-bucket.property.test.ts`
    - _Requirements: 5.8, 8.7_

- [x] 6. Server — Database Layer and TTL Sweeper
  - [x] 6.1 Write `server/db.ts`: open `DatabaseSync` from `DB_PATH` env var (default `./ghost.db`), run DDL (`CREATE TABLE IF NOT EXISTS` for `pagers` and `pages` plus all indexes), export the `db` instance.
    - Files: `server/db.ts`
    - _Requirements: 1.9, 3.11_
  - [x] 6.2 Write `server/sweeper.ts` implementing `runSweep(db, now)`.
    - Files: `server/sweeper.ts`
    - _Requirements: 3.9, 3.11, 3.12_
  - [x] 6.3 Write unit tests in `server/sweeper.test.ts` using `:memory:` SQLite.
    - Files: `server/sweeper.test.ts`
    - _Requirements: 3.9, 3.11, 3.12_
  - [x] 6.4 Write property test for Property 9: TTL sweep deletes exactly pages with `sent_at < cutoff`.
    - **Property 9: TTL sweep deletes exactly the pages with `sent_at < cutoff`**
    - **Validates: Requirements 3.9, 3.12**
    - Files: `server/sweeper.property.test.ts`
    - _Requirements: 3.9, 3.12_
  - [x] 6.5 Write property test for Property 8: Inbox eviction keeps exactly the N newest pages.
    - **Property 8: Inbox eviction keeps exactly the N newest pages**
    - **Validates: Requirements 3.10**
    - Files: `server/sweeper.property.test.ts`
    - _Requirements: 3.10_

- [x] 7. Server — REST Routes, Auth, Security Headers, Rate Limits
  - [x] 7.1 Write `server/middleware/security-headers.ts`: Fastify `onSend` hook; CSP computed per-request using `request.hostname` for `ws://<host> wss://<host>`; also sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`.
    - Files: `server/middleware/security-headers.ts`
    - _Requirements: 8.1, 8.2_
  - [x] 7.2 Write `server/middleware/auth.ts`: extract `Authorization: Bearer <token>` header, SHA-256 hash lookup in `pagers` table, attach pager row to request; return 401 on failure.
    - Files: `server/middleware/auth.ts`
    - _Requirements: 1.11_
  - [x] 7.3 Write `server/middleware/ip.ts`: extract client IP from `CF-Connecting-IP` → `X-Forwarded-For` → `socket.remoteAddress`; never log or persist the IP.
    - Files: `server/middleware/ip.ts`
    - _Requirements: 8.7_
  - [x] 7.4 Write `server/routes/pagers.ts`: `POST /api/pagers` (register with optional vanity, IP rate limit, return token once) and `DELETE /api/pagers/me` (auth, cascade delete, push WS close 4004).
    - Files: `server/routes/pagers.ts`
    - _Requirements: 1.1, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.12, 8.12_
  - [x] 7.5 Write `server/routes/pages.ts`: `POST /api/pages` (auth, validate `to` and `payload`, token+IP rate limits, Ghost-line branch returning 202 and calling `handleGhostPage`, recipient lookup 404, inbox cap eviction, insert, hub push) and `GET /api/inbox` (auth, newest-first pages).
    - Files: `server/routes/pages.ts`
    - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.11, 2.12, 3.3, 3.10, 3.16, 5.7_
  - [x] 7.6 Write `server/routes/healthz.ts`: `GET /healthz` returns `{ ok: true }`.
    - Files: `server/routes/healthz.ts`
    - _Requirements: 8.9_
  - [x] 7.7 Write integration tests in `server/routes/pagers.test.ts` and `server/routes/pages.test.ts` using Fastify `inject` and `:memory:` SQLite: registration, vanity (happy + conflict), token issuance (1.8 [INT]), send + inbox, ghost-line branch returns 202, security headers present (8.1 [INT]), IP rate limit 429.
    - Files: `server/routes/pagers.test.ts`, `server/routes/pages.test.ts`
    - _Requirements: 1.8, 2.7, 8.1, 8.3, 8.5, 8.6, 1.12_

- [x] 8. Server — WebSocket Hub and Ghost Scheduler
  - [x] 8.1 Write `server/hub.ts`: `Map<number, Set<WebSocket>>` with `register`, `unregister`, and `push` methods.
    - Files: `server/hub.ts`
    - _Requirements: 3.3_
  - [x] 8.2 Write `server/ws-handler.ts`: handle `/ws` upgrade; 5-second hello timeout; validate `hello` frame; register in hub; send `ready` with inbox; set up 25 s ping; handle close codes 4001–4004; enforce 256-byte message size limit.
    - Files: `server/ws-handler.ts`
    - _Requirements: 3.1, 3.2, 3.7, 3.16, 5.12, 8.4_
  - [x] 8.3 Write integration test `server/ws-handler.test.ts` using an in-process WebSocket client: hello timeout fires close 4002 (3.2 [INT]); valid hello receives `ready`; incoming page is pushed.
    - Files: `server/ws-handler.test.ts`
    - _Requirements: 3.1, 3.2, 3.7_
  - [x] 8.4 Write `server/ghost.ts`: `scheduleWelcome` and `handleGhostPage` with injected `sendFn` and `clock`.
    - Files: `server/ghost.ts`
    - _Requirements: 5.6, 5.7, 5.8_
  - [x] 8.5 Write unit tests in `server/ghost.test.ts`: welcome fires exactly once; ghost reply picks sourced (non-folk) entry and excludes most-recent; rate limit bucket respected.
    - Files: `server/ghost.test.ts`
    - _Requirements: 5.6, 5.7, 5.8_

- [x] 9. Server Entry Point, Build, and Start
  - [x] 9.1 Write `server/app.ts`: create Fastify instance; register `@fastify/websocket`, `@fastify/static`; register all middleware and routes; export `buildApp`.
    - Files: `server/app.ts`
    - _Requirements: 8.1, 8.9_
  - [x] 9.2 Write `server/main.ts`: call `buildApp`, start TTL sweeper interval (60 s), listen on `PORT`.
    - Files: `server/main.ts`
    - _Requirements: 3.12, 8.9_
  - [x] 9.3 Verify `npm run build` produces `dist/server/main.js` via esbuild and `dist/app/` via Vite; fix any build config issues.
    - Files: `vite.config.ts`, `package.json`
    - _Requirements: none_
  - [x] 9.4 Verify `npm run typecheck` exits clean across all packages; fix any type errors.
    - Files: all TypeScript source files
    - _Requirements: none_

- [x] 10. Checkpoint A: Server Complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Client — Slot Store and API Client
  - [x] 11.1 Write `app/slot-store.ts` implementing `SlotStore` interface (all getters/setters, `clearSlot`).
    - Files: `app/slot-store.ts`
    - _Requirements: 1.10, 1.13, 3.14, 6.3_
  - [x] 11.2 Write `app/api-client.ts` with `register`, `destroy`, `sendPage`, `getInbox` using `fetch` with `Authorization: Bearer` header.
    - Files: `app/api-client.ts`
    - _Requirements: 1.11, 2.10_
  - [x] 11.3 Write `app/socket.ts`: connect to `/ws`, send hello, dispatch DOM events on `ready`/`page`/`error`, reconnect with exponential backoff + jitter (1 s base, 30 s cap, ±20% jitter), handle close codes 4001/4004.
    - Files: `app/socket.ts`
    - _Requirements: 3.1, 3.8, 5.12_

- [x] 12. Client Shell — Power-on Ritual, LCD, Keypad, Haunted CSS
  - [x] 12.1 Write `app/index.html`: root HTML shell, link to `app/main.ts`, register service worker, include Web App Manifest link.
    - Files: `app/index.html`
    - _Requirements: 7.1, 7.2_
  - [x] 12.2 Write `app/styles/global.css`: define all `--ghost-*` CSS custom properties from requirement 5.1; global reset; `@font-face` declarations for DSEG7 Classic Bold and DSEG14 Classic Bold from `app/public/fonts/`.
    - Files: `app/styles/global.css`
    - _Requirements: 5.1, 5.2, 5.3_
  - [x] 12.3 Write `app/power-on.ts`: dark shell with POWER button; on click unlock AudioContext, check/clear slot token, call `register` if needed, open WebSocket, transition UI; handle `slot-expired` event (clear slot, re-register).
    - Files: `app/power-on.ts`
    - _Requirements: 5.4, 5.5, 5.12_
  - [x] 12.4 Write `app/lcd.ts`: render LCD element using font stack `"DSEG7 Classic", "DSEG14 Classic", monospace`; `scrollMessage`, `showGlitch`, `applyBacklight`, `startFlicker`; check `prefers-reduced-motion` in all animation functions.
    - Files: `app/lcd.ts`
    - _Requirements: 3.6, 5.3, 5.9, 5.10, 5.11_
  - [x] 12.5 Write `app/keypad.ts`: 3×4 grid of `<button>` elements (1–9, *, 0, #) plus Send and Clear; `aria-label` on each key; min 48×48 px touch targets; `document.keydown` handler for 0–9/*/#/Backspace/Enter.
    - Files: `app/keypad.ts`
    - _Requirements: 2.3, 2.4, 9.1, 9.3, 9.5_
  - [x] 12.6 Write `app/audio.ts`: implement `getToneSchedule` (pure, returns three 2800 Hz descriptors) and `playTones`.
    - Files: `app/audio.ts`
    - _Requirements: 3.4_
  - [x] 12.7 Write unit test `app/audio.test.ts`: assert `getToneSchedule` returns exactly 3 descriptors, frequencies ≈2800 Hz, durations ≈90 ms, gaps ≈70 ms, gain ≤ 0.2.
    - Files: `app/audio.test.ts`
    - _Requirements: 3.4_
  - [x] 12.8 Write `app/main.ts`: read `?slot=N`, initialize `SlotStore`, mount all UI modules.
    - Files: `app/main.ts`
    - _Requirements: 1.13, 6.3_
  - [x] 12.9 Write `app/styles/haunted.css`: phosphor flicker animation, glitch-burst keyframe (≈300 ms), backlight glow fade-in, `prefers-reduced-motion` override block.
    - Files: `app/styles/haunted.css`
    - _Requirements: 5.9, 5.10, 5.11_

- [x] 13. Client — Receive Flow (Inbox, Tones, Vibration, Aria-live)
  - [x] 13.1 Write `app/inbox.ts`: render inbox list; prepend new pages on socket `page` event; call `scrollMessage`/`showGlitch`/`applyBacklight` on receipt; call `navigator.vibrate([100,50,100,50,100])` if available; call `playTones` unless muted; show `callbackNumber` or "No callback number".
    - Files: `app/inbox.ts`
    - _Requirements: 2.6, 3.4, 3.5, 3.6, 3.14, 3.15_
  - [x] 13.2 Add `aria-live="polite"` region to inbox; on new page announce "New page from \<number or 'unknown'\>: \<payload\> — \<decoded meanings\>".
    - Files: `app/inbox.ts`
    - _Requirements: 9.2_
  - [x] 13.3 Wire mute toggle: render persistent mute button; read/write `ghost-pager:slot{N}:muted` via `SlotStore`; suppress audio (not vibration/visual) when muted.
    - Files: `app/inbox.ts`, `app/slot-store.ts`
    - _Requirements: 3.14, 3.15_

- [x] 14. Client — Codebook Decoder UI and Compose by Feeling
  - [x] 14.1 Write `app/decoder-ui.ts`: after each received page call `decodeMessage`; render each `Match` as `<button class="chip">`; on click open `<dialog>` with English meaning, Korean meaning, mechanism explanation (both languages), `note` if present, "unverified folk usage" label if `status === 'folk'`, source hyperlinks.
    - Files: `app/decoder-ui.ts`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.9_
  - [x] 14.2 Write `app/compose.ts`: "Compose by feeling" panel; group `CodebookEntry` items by `moods`; each mood tag is a button; clicking entry copies its code to keypad message field; display all 14 mood tag buttons.
    - Files: `app/compose.ts`
    - _Requirements: 4.5, 4.6_
  - [x] 14.3 Add address book UI: read recent numbers from `SlotStore.getAddressBook()`; display as suggestions when addressing a new page; update address book on successful send.
    - Files: `app/keypad.ts` or `app/address-book.ts`
    - _Requirements: 2.9_

- [x] 15. Client — Second Pager, Destroy Pager, Privacy Note
  - [x] 15.1 Write `app/second-pager.ts`: "Open a second pager" button; find next free slot (lowest N ≥ 2 where token is absent); write current pager number into new slot's address book in localStorage before `window.open`; call `window.open('/?slot=' + N, '_blank')`.
    - Files: `app/second-pager.ts`
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [x] 15.2 Write destroy-pager action: call `api-client.destroy()`, call `SlotStore.clearSlot()`, return UI to pre-power-on state.
    - Files: `app/power-on.ts` or `app/destroy-pager.ts`
    - _Requirements: 8.12_
  - [x] 15.3 Add privacy note ("No accounts · digits only · pages vanish after 7 days · no trackers") visible at all times without hiding behind a modal or link.
    - Files: `app/index.html` or `app/main.ts`
    - _Requirements: 8.10_
  - [x] 15.4 Add offline indicator: listen for `navigator.onLine` changes; when offline show "Sending and receiving requires a network connection" banner.
    - Files: `app/main.ts` or `app/offline.ts`
    - _Requirements: 7.3_

- [x] 16. PWA — Manifest, Icons, Service Worker
  - [x] 16.1 Write `app/public/icons/icon.svg`: original pixel-ghost-on-pager SVG design (no trademarks).
    - Files: `app/public/icons/icon.svg`
    - _Requirements: 7.1_
  - [x] 16.2 Write `scripts/gen-icons.sh`: use ImageMagick to rasterize `icon.svg` into `icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png` (180×180); commit the PNGs.
    - Files: `scripts/gen-icons.sh`, `app/public/icons/*.png`
    - _Requirements: 7.1_
  - [x] 16.3 Write `app/manifest.webmanifest`: `name`, `short_name`, `theme_color` (`#1a1a1f`), `background_color`, icons (192, 512, maskable), `start_url`, `display: standalone`.
    - Files: `app/manifest.webmanifest`
    - _Requirements: 7.1, 7.5_
  - [x] 16.4 Write `scripts/gen-precache.ts`: read Vite manifest (`dist/app/.vite/manifest.json`), emit a `precache-urls.ts` module listing all JS/CSS/font asset paths for the service worker.
    - Files: `scripts/gen-precache.ts`
    - _Requirements: 7.2_
  - [x] 16.5 Write `app/sw.ts`: cache-first for same-origin GET navigations and static assets (using precache list from `scripts/gen-precache.ts`); never intercept `/api/**` or `/ws`; offline fallback to cached `index.html`; version cache by build hash; delete old caches on activate.
    - Files: `app/sw.ts`
    - _Requirements: 7.2, 7.3_

- [x] 17. Playwright E2E Tests
  - [x] 17.1 Configure Playwright in `playwright.config.ts`: `webServer` starts `dist/server/main.js` on a free port with `TEST_SQLITE=:memory:`, relaxed rate-limit env vars, `PW_CHROMIUM_PATH` for system Chrome.
    - Files: `playwright.config.ts`
    - _Requirements: none_
  - [x] 17.2 Write `e2e/full-flow.test.ts` with two browser contexts in one test: (1) first visit assigns pager number instantly; (2) ghost welcome arrives within 5 s; (3) "Open a second pager" opens `?slot=2` with pre-filled address book; (4) send `8282` from slot 2, slot 1 receives with backlight; (5) tap `8282` chip, codebook entry opens; (6) PWA installability prompt visible; (7) keyboard-accessible keypad; (8) aria-live announcement on receipt; (9) unknown recipient shows error; (10) destroy pager returns to pre-power-on state.
    - Files: `e2e/full-flow.test.ts`
    - _Requirements: 1.1, 2.7, 4.3, 5.4, 5.6, 6.1, 6.4, 6.5, 7.5, 8.12, 9.1, 9.2_

- [x] 18. Dockerfile and README
  - [x] 18.1 Write `Dockerfile`: `FROM node:22-alpine`; non-root user; copy `dist/` and `package.json`; `npm ci --omit=dev`; `HEALTHCHECK CMD wget -qO- http://localhost:${PORT:-8080}/healthz`; `CMD ["node", "dist/server/main.js"]`; no native add-ons.
    - Files: `Dockerfile`, `.dockerignore`, `docker-compose.yml`
    - _Requirements: 8.9_
  - [x] 18.2 Write `README.md`: sections for local dev (`npm run dev`), build, start, test, Docker build/run, environment variable reference.
    - Files: `README.md`
    - _Requirements: none_

- [x] 19. Checkpoint B: Client and E2E Complete
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked as Checkpoint have no sub-tasks; they are verification gates only.
- Each task references specific requirements for traceability.
- Property tests validate universal correctness properties and are required (not optional).
- Unit tests validate specific examples and edge cases.
- Build and typecheck verification tasks (9.3, 9.4) are integration-level gates for the server build.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "3.2", "3.3", "3.4", "3.5", "4.2", "5.2", "5.3", "5.4"] },
    { "id": 3, "tasks": ["4.3", "4.4", "4.5", "4.6"] },
    { "id": 4, "tasks": ["4.7", "4.8", "4.9", "4.10"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["6.2", "7.2", "7.3", "8.1"] },
    { "id": 7, "tasks": ["6.3", "6.4", "6.5", "7.1", "7.4", "8.4"] },
    { "id": 8, "tasks": ["7.5", "7.6", "8.2"] },
    { "id": 9, "tasks": ["7.7", "8.3", "8.5", "9.1"] },
    { "id": 10, "tasks": ["9.2"] },
    { "id": 11, "tasks": ["9.3", "9.4"] },
    { "id": 12, "tasks": ["10"] },
    { "id": 13, "tasks": ["11.1", "11.2", "11.3"] },
    { "id": 14, "tasks": ["12.1", "12.2", "12.3", "12.4", "12.5", "12.6", "12.8", "12.9"] },
    { "id": 15, "tasks": ["12.7", "13.1", "13.2", "13.3", "14.1", "14.2", "15.1", "15.3"] },
    { "id": 16, "tasks": ["14.3", "15.2", "15.4", "16.1", "16.2", "16.3", "16.4"] },
    { "id": 17, "tasks": ["16.5", "17.1"] },
    { "id": 18, "tasks": ["17.2", "18.1", "18.2"] },
    { "id": 19, "tasks": ["19"] }
  ]
}
```

### Implementation notes (added by the human lead, 2026-12-01)

- Tasks 1–5 and 18 were implemented by Kiro (`pager-builder`). The other tasks were
  implemented by hand against this spec, after Kiro's server draft (run 011) did not typecheck,
  and to save credits on the client. Every case is in `docs/KIRO_LOG.md`.
- File layout differs from the task text in a few places. The behavior and the tests are as
  specified.
  - `server/routes/api.ts` replaces `pagers.ts` / `pages.ts` / `healthz.ts`.
  - `server/ws.ts` replaces `ws-handler.ts`.
  - The integration tests are `server/api.test.ts` and `server/ws.test.ts`.
  - The precache list comes from a small Vite plugin (`vite.config.ts`) feeding `app/sw.js`,
    instead of `scripts/gen-precache.ts` + `app/sw.ts`.
- Not in the original tasks, added later: an optional vanity-number field on the power panel
  (requirements 1.5–1.7 from the client side) and the keypad property test
  (`app/keypad.property.test.ts`).
