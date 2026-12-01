# Requirements Document

## Introduction

Ghost Pager 8282 is a Kiroween 2026 hackathon entry (category: Resurrection) that
brings back the 1990s Korean 삐삐 (pager) as a calm, digits-only messenger. Users get
a pager number instantly, send and receive short digit codes in real time over WebSocket,
and explore the cultural codebook of Korean pager slang. The product ships eight MVP
features (F1–F8): instant pager number assignment, sending pages, real-time receipt,
a bilingual codebook decoder, a haunted Halloween UI, a solo-judge demo flow, PWA
installability, and safety/privacy controls. All features run in a single Node.js 22
container with a SQLite database and a Vite-built vanilla TypeScript frontend.

Test tags used in acceptance criteria: **[PBT]** = property-based test with fast-check;
**[INT]** = server integration test using Fastify inject or an in-process WebSocket client;
**[E2E]** = Playwright end-to-end browser test.

---

## Glossary

- **Pager**: A virtual device identified by a unique 11-digit number (`012-XXXX-XXXX`). One
  browser slot holds one Pager. The Pager persists until 30 days of inactivity, then it is
  deleted along with its pages.
- **Page**: A single message sent from one Pager to another. A Page carries a payload of
  1–20 characters drawn from the set `{0–9, *, #}` and optionally the sender's callback
  number.
- **Pager number**: The public identifier of a Pager, always 11 digits in the format
  `012-XXXX-XXXX`. Accepted in input with or without dashes or spaces.
- **Slot**: An integer (starting at 1) that scopes a browser tab or window to a specific
  Pager. The URL query parameter `?slot=N` selects slot N. Each Slot stores its own Token
  and pager number in `localStorage` under `ghost-pager:slot{N}:*` keys.
- **Ghost line**: The reserved Pager number `012-1997-1031`, operated by the server. It
  sends a welcome Page to every newly registered Pager and replies to incoming Pages after
  a short delay.
- **Codebook entry**: A single record in `shared/codebook/codebook.json` that pairs a
  digit code with its Korean and English meanings, the mechanism that connects digits to
  meaning, mood tags, and one or more source citations.
- **Token**: A 256-bit cryptographically random value issued once at registration. The
  client stores it in `localStorage` (`ghost-pager:slot{N}:token`). The server stores only
  its SHA-256 hash. The Token authenticates every API request and the first WebSocket
  message; it never appears in a URL.

---

## Requirements

### Requirement 1: Instant Pager Number (F1)

**User Story:** As a first-time visitor, I want a pager number assigned to me instantly
without signing up, so that I can start sending and receiving pages immediately.

#### Acceptance Criteria

1.1. WHEN a client requests pager registration, THE System SHALL issue a unique 11-digit
     pager number in the format `012XXXXXXXX` and return it to the client. [PBT]

1.2. THE System SHALL display the pager number to the user formatted as `012-XXXX-XXXX`.

1.3. THE System SHALL accept pager numbers entered by the user with or without dashes or
     spaces and normalize them to the 11-digit form before processing. [PBT]

1.4. WHEN issuing a pager number, THE System SHALL ensure the number has never been
     assigned to any currently existing Pager. [PBT]

1.5. WHEN a client requests a vanity number whose 8 user-chosen digits are available, THE
     System SHALL assign that number to the Pager.

1.6. IF a requested vanity number is already in use or is a reserved number, THEN THE
     System SHALL refuse the request with an error and not assign any number.

1.7. THE System SHALL treat the following numbers as permanently reserved and refuse to
     assign them: `012-1997-1031` (the Ghost line) and any number whose 8 variable digits
     are all the same digit (e.g. `01200000000` through `01299999999`). [PBT]

1.8. WHEN a Pager is registered, THE System SHALL generate a 256-bit cryptographically
     random Token and return it to the client exactly once. [INT]

1.9. THE System SHALL store only the SHA-256 hash of the Token; the plaintext Token SHALL
     NOT be persisted in the database or logs.

1.10. THE Client SHALL store the Token in `localStorage` under the key
      `ghost-pager:slot{N}:token`, where N is the current Slot number.

1.11. THE System SHALL authenticate every API request using the Token supplied in the
      request and reject requests with a missing or unrecognised Token with HTTP 401.

1.12. WHEN a registration request arrives from an IP that has already registered 10 Pagers
      in the current hour, THE System SHALL return HTTP 429 with a `Retry-After` header. [PBT]

1.13. WHERE the Slot query parameter `?slot=N` is present, THE System SHALL scope all
      `localStorage` reads and writes for that browser context to `ghost-pager:slot{N}:*`
      keys.

---

### Requirement 2: Send a Page (F2)

**User Story:** As a Pager owner, I want to send a digit-code message to another pager
number using a retro keypad, so that I can communicate in the 삐삐 style.

#### Acceptance Criteria

2.1. THE System SHALL accept a Page payload containing only characters from the set
     `{0–9, *, #}`, with a minimum length of 1 and a maximum length of 20 characters. [PBT]

2.2. IF the Page payload contains any character outside `{0–9, *, #}` or has a length
     outside 1–20, THEN THE System SHALL reject the request with HTTP 400 and not store
     or deliver the Page. [PBT]

2.3. THE Client SHALL render a keypad with a 3×4 digit grid (`1–9`, `*`, `0`, `#`) and a
     bottom row containing a Send button and a Clear button, with each key having a minimum
     touch target of 48×48 px.

2.4. THE Client SHALL ensure the keypad can produce only characters from `{0–9, *, #}`, so
     the user cannot enter an invalid payload via the keypad.

2.5. WHEN the sender does not disable "attach my number", THE System SHALL include the
     sender's pager number as the callback field of the Page.

2.6. WHERE the sender disables "attach my number", THE System SHALL send the Page without
     a callback field and SHALL NOT store the sender's pager number anywhere on the page
     record. The recipient's UI SHALL display "No callback number" for such pages.

2.7. WHEN a Page is sent to a pager number that does not exist, THE System SHALL return a
     clear error to the sender. [E2E]

2.8. THE System SHALL NOT reveal whether a pager number exists or not in any response
     other than a direct send-failure error.

2.9. THE Client SHALL maintain a local address book in `localStorage` that records recently
     paged numbers and SHALL present them to the user when addressing a new Page.

2.10. THE Client SHALL send each Page with the sender's Token in the request so the server
      can authenticate the sender and apply per-token rate limits.

2.11. THE System SHALL rate-limit sending per sender Token with a token bucket of capacity
      20, refilled continuously at 20 per 10 minutes (bursts of up to 20 Pages, then about
      2 per minute). WHEN the sender Token's bucket is empty, THE System SHALL reject the send
      request with HTTP 429 and a `Retry-After` header. [PBT]

2.12. THE System SHALL rate-limit sending per sending IP with a token bucket of capacity 60,
      refilled continuously at 60 per 10 minutes. WHEN the sending IP's bucket is empty, THE
      System SHALL reject the send request with HTTP 429 and a `Retry-After` header. [PBT]

      _Changed 2026-12-01 after a property-based test counterexample: the earlier wording
      ("N Pages in the current 10-minute window") described a fixed window, which a token
      bucket does not satisfy (see design Property 13)._

---

### Requirement 3: Receive in Real Time (F3)

**User Story:** As a Pager owner, I want pages delivered to me instantly with a beep,
vibration, and a glowing LCD so that receiving a page feels like holding a real 삐삐.

#### Acceptance Criteria

3.1. WHEN a client establishes a WebSocket connection and sends a valid Token as the first
     message within 5 seconds, THE System SHALL associate that connection with the
     corresponding Pager and begin delivering Pages to it. [E2E]

3.2. IF a WebSocket connection does not send a valid first message within 5 seconds of
     opening, THEN THE System SHALL close the connection. [INT]

3.3. WHEN a Page is stored for a Pager that has open WebSocket connections, THE System
     SHALL push the Page to all such connections immediately.

3.4. WHEN the client receives a Page, THE Client SHALL invoke a pure function that returns
     a tone schedule (an array of `{ frequency: number, startMs: number, durationMs: number, gain: number }`
     descriptors) and pass that schedule to the WebAudio context. The tone schedule for the
     삐삐삐 beep SHALL consist of three tones at approximately 2 800 Hz, each approximately
     90 ms long, separated by approximately 70 ms gaps, with gain at most 0.2. The pure
     function is verified by a unit test; the WebAudio wiring is not tested by automated
     tooling.

3.5. WHEN the client receives a Page and `navigator.vibrate` is available, THE Client SHALL
     call `navigator.vibrate([100, 50, 100, 50, 100])`.

3.6. WHEN the client receives a Page, THE Client SHALL apply a backlight glow to the LCD
     and scroll the message payload in a 7-segment style display.

3.7. THE Server SHALL send a WebSocket ping to every connected client every 25 seconds to
     prevent idle connection drops.

3.8. WHEN a WebSocket connection drops, THE Client SHALL reconnect using exponential
     backoff.

3.9. THE System SHALL store Pages on the server with a TTL of 7 days and SHALL NOT deliver
     or display Pages older than 7 days. [PBT]

3.10. THE System SHALL retain at most 50 Pages per Pager; WHEN storing a Page that would
      exceed this limit, THE System SHALL evict the oldest Page first. [PBT]

3.11. WHEN a Pager has had no activity for 30 consecutive days, THE System SHALL delete the
      Pager record and all associated Pages. Activity is defined as any authenticated API
      call or a successful WebSocket hello; each such event updates the Pager's `last_seen`
      timestamp.

3.12. THE System SHALL run a periodic sweep that deletes all Pages whose TTL has expired. [PBT]

3.13. THE System SHALL NOT send read receipts, delivery receipts, typing indicators, or
      presence information.

3.14. THE Client SHALL display a mute toggle that is visible at all times and SHALL store
      its state in `localStorage` under `ghost-pager:slot{N}:muted`.

3.15. WHILE the mute toggle is active, THE Client SHALL suppress all sounds on Page receipt
      without suppressing vibration or visual effects.

3.16. WHEN a client authenticates via WebSocket hello or retrieves the inbox via API, THE
      System SHALL return all stored non-expired Pages for that Pager ordered newest first,
      so Pages received while the client was offline are not lost.

---

### Requirement 4: Codebook Decoder (F4)

**User Story:** As a user who receives a digit-code page, I want to tap a code and see
its Korean and English meanings with an explanation, so that I can understand the message
and explore the cultural history of pager slang.

#### Acceptance Criteria

4.1. WHEN a received Page payload contains a segment separated by `*` or `#` that exactly
     matches a Codebook entry code, THE Client SHALL display that segment as a tappable
     chip. [PBT]

4.2. WHEN a received Page payload contains a segment longer than 3 digits, THE Client SHALL
     scan for Codebook entry codes of 4 or more digits using a longest-match strategy within
     that segment. [PBT]

4.3. WHEN the user taps a chip, THE Client SHALL display the full Codebook entry including:
     the English meaning, the Korean meaning, the mechanism explanation in both languages,
     any `note` field if present, and hyperlinks to all source URLs.

4.4. WHEN a Codebook entry has `status: "folk"`, THE Client SHALL display an "unverified
     folk usage" label alongside all other entry fields.

4.5. THE Client SHALL provide a "Compose by feeling" mode that lists Codebook entries
     grouped by their mood tags.

4.6. THE System SHALL support exactly these mood tags in the Codebook:
     `love`, `miss`, `hurry`, `urgent`, `come`, `onmyway`, `friends`, `cheer`, `luck`,
     `fun`, `busy`, `angry`, `goodbye`, `thanks`.

4.7. THE System SHALL load Codebook data exclusively from
     `shared/codebook/codebook.json`; neither `app/` nor `server/` SHALL contain a copy
     of the Codebook data.

4.8. THE System SHALL validate Codebook integrity at startup: all codes are unique, every
     source id referenced in an entry exists in the top-level `sources` map, and the JSON
     conforms to the schema. [PBT]

4.9. THE Client SHALL present source links in the Codebook entry view as external hyperlinks
     so users and judges can verify the original sources.

4.10. FOR any Page payload and any match the decoder reports, THE decoded code SHALL equal
      the substring of the payload at the reported start position and length. [PBT]

4.11. FOR any list of Codebook entry codes joined with `*`, the decoder SHALL report exactly
      those codes in left-to-right order with no extra or missing matches. [PBT]

4.12. THE decoder SHALL report matches that do not overlap and are ordered strictly left to
      right by start position. [PBT]

---

### Requirement 5: Haunted UI (F5)

**User Story:** As a user, I want the pager to feel possessed and spooky with a 1997
Halloween aesthetic, so that the experience matches the Kiroween theme and brings the
dead technology back to life with atmosphere.

#### Acceptance Criteria

5.1. THE Client SHALL apply the following CSS custom properties globally:
     `--ghost-body: #1a1a1f`, `--ghost-phosphor: #39ff6a`, `--ghost-glow: #39ff6a40`,
     `--ghost-lcd-bg: #0a1a0d`, `--ghost-accent: #c084fc`, `--ghost-keypad: #2a2a32`,
     `--ghost-keypad-edge: #111118`, `--ghost-text: #d4f5dc`, `--ghost-text-dim: #6b7c6e`.

5.2. THE Client SHALL use `--ghost-accent` only for chip highlights, focus rings, and Ghost
     line messages, and SHALL NOT introduce additional hue variables.

5.3. THE Client SHALL use DSEG7 Classic Bold (self-hosted WOFF2, OFL licensed, served from
     `app/public/fonts/`) for LCD digit characters, falling back to DSEG14 Classic Bold
     (self-hosted WOFF2, same directory) for the `*` character (DSEG7 has no `*` glyph),
     and falling back to the UI monospace font stack for `#` (neither DSEG font includes
     `#`). THE Client SHALL make no external font requests at runtime.

5.4. WHEN the application first loads, THE Client SHALL display only the dark pager shell
     with a glowing POWER button; no pager number, WebSocket connection, or audio context
     SHALL be initialized before the user taps POWER. [E2E]

5.5. WHEN the user taps the POWER button, THE Client SHALL unlock the WebAudio context,
     request pager number assignment, and open the WebSocket connection.

5.6. WHEN a Pager is newly registered, THE System SHALL record a "welcome sent" flag on
     that Pager and, upon its first WebSocket connection, schedule a Page from the Ghost
     line (`012-1997-1031`) containing `8282*1004` to arrive 2–3 seconds later. The welcome
     Page is sent exactly once per Pager regardless of how many times the client connects;
     if the Pager is not connected when the welcome fires, the Page waits in the inbox. [E2E]

5.7. WHEN the user pages the Ghost line (`012-1997-1031`), THE System SHALL respond after a
     delay of 3–6 seconds with a Page containing a randomly selected sourced (non-folk)
     Codebook entry code, chosen uniformly and never repeating the most recent ghost reply
     sent to that Pager. The reply Page SHALL include the Ghost line number as its callback.
     WHEN the Token's ghost bucket (5.8) is empty, THE System SHALL send no ghost reply
     (the Ghost stays silent).

5.8. THE System SHALL rate-limit ghost replies per Token in memory with a token bucket of
     capacity 10, refilled continuously at 10 per hour (bursts of up to 10 replies, then one
     every 6 minutes). [PBT]

5.9. WHILE the LCD display is idle, THE Client SHALL apply a low-opacity phosphor flicker
     animation.

5.10. WHEN a Page arrives, THE Client SHALL apply a glitch burst animation of approximately
      300 ms duration, followed by a backlight glow fade-in and the message scroll.

5.11. WHEN the user's OS has `prefers-reduced-motion: reduce` set, THE Client SHALL disable
      all CSS animations and transitions; messages SHALL appear instantly and backlight glow
      SHALL appear without animation.

5.12. WHEN the slot already holds a stored Token on power-on, THE Client SHALL send a
      WebSocket hello with that existing Token rather than registering a new Pager. IF the
      server responds with close code 4001 (bad token) indicating the Pager has expired,
      THEN THE Client SHALL clear the slot's localStorage keys and register a new Pager.

---

### Requirement 6: Solo-Judge Demo (F6)

**User Story:** As a solo judge or demo user, I want to open a second pager in a new window
pre-filled with the first pager's number, so that I can demonstrate sending and receiving
without needing a second device.

#### Acceptance Criteria

6.1. THE Client SHALL present an "Open a second pager" action to the user. [E2E]

6.2. WHEN the user activates "Open a second pager", THE Client SHALL open `/?slot=2` (or
     the next free slot) in a new browser window.

6.3. THE Client SHALL ensure each Slot uses its own Token and pager number stored under the
     corresponding `ghost-pager:slot{N}:*` keys, keeping Slots isolated from one another.

6.4. WHEN a new Slot window opens, THE Client SHALL pre-populate that Slot's local address
     book with the opener's pager number.

6.5. WHEN the new Slot completes the power-on ritual, THE System SHALL issue it a new,
     independent pager number distinct from all existing numbers. [E2E]

---

### Requirement 7: PWA (F7)

**User Story:** As a user on mobile or desktop, I want to install Ghost Pager as a PWA
so that it launches from my home screen and loads its shell even when offline.

#### Acceptance Criteria

7.1. THE Client SHALL include a Web App Manifest with an application name, icons, and a
     theme color matching the Ghost Pager color palette.

7.2. THE Client SHALL register a service worker that caches the app shell (HTML, CSS, JS,
     fonts) so the application UI loads on a subsequent visit without a network connection.

7.3. WHILE the device is offline, THE Client SHALL display a message indicating that
     sending and receiving Pages requires a network connection.

7.4. THE Client SHALL be responsive and fully usable at viewport widths down to 320 px.

7.5. THE Client SHALL be installable as a PWA on both mobile browsers and desktop browsers
     that support installation. [E2E]

---

### Requirement 8: Safety and Privacy (F8)

**User Story:** As a user and a judge, I want to know that Ghost Pager handles my data
safely and privately, with no trackers, no stored personal information, and clear rate
limits, so that I can trust the service.

#### Acceptance Criteria

8.1. THE System SHALL include a `Content-Security-Policy` header and additional security
     headers (e.g. `X-Content-Type-Options`, `X-Frame-Options`) on every HTTP response.

8.2. THE System SHALL NOT load any third-party scripts, stylesheets, fonts, or tracking
     pixels; all assets SHALL be self-hosted.

8.3. THE System SHALL enforce a maximum JSON body size on all API endpoints and SHALL
     reject requests exceeding that limit with HTTP 413.

8.4. THE System SHALL enforce a maximum WebSocket message size and SHALL close connections
     that exceed it.

8.5. THE System SHALL validate on the server that every Page payload consists only of
     characters from `{0–9, *, #}` and has a length between 1 and 20 characters inclusive,
     rejecting violations with HTTP 400. [PBT]

8.6. THE System SHALL validate on the server that every pager number in a request matches
     the 11-digit `012XXXXXXXX` format (optionally with dashes or spaces), rejecting
     malformed numbers with HTTP 400. [PBT]

8.7. THE System SHALL apply in-memory rate limits and SHALL NOT persist IP addresses to
     any database or log. All limits SHALL be configurable via environment variables with
     the following production defaults:
     - Registration: 10 registrations per IP per hour (`RATE_REG_IP_PER_HOUR`, default 10).
     - Pages sent: 20 per Token per 10 minutes (`RATE_SEND_TOKEN_PER_10M`, default 20),
       60 per IP per 10 minutes (`RATE_SEND_IP_PER_10M`, default 60).
     - Ghost-line replies: 10 per Token per hour (`RATE_GHOST_TOKEN_PER_HOUR`, default 10).
     [PBT]

8.8. WHEN any rate limit is exceeded, THE System SHALL return HTTP 429 with a
     `Retry-After` header indicating when the client may retry.

8.9. THE System SHALL expose a `GET /healthz` endpoint that returns HTTP 200, usable as a
     container health check.

8.10. THE Client SHALL display the following privacy note visibly at all times without
      hiding it behind a modal or secondary link:
      "No accounts · digits only · pages vanish after 7 days · no trackers".

8.11. THE System SHALL NOT collect, store, or transmit analytics data, advertising data,
      or any personal identifiers beyond the pager number and hashed Token required for
      operation.

8.12. THE Client SHALL offer a "Destroy this pager" action that sends a delete request to
      the server, removes the Pager record and all its Pages from the database, clears all
      `ghost-pager:slot{N}:*` keys from localStorage for the current slot, and returns the
      UI to the pre-power-on state.

---

### Requirement 9: Accessibility (F9)

**User Story:** As a user who relies on a keyboard or screen reader, I want Ghost Pager to
be fully keyboard-operable and to announce new pages, so that the product is usable without
a mouse or touch screen.

#### Acceptance Criteria

9.1. THE Client SHALL render every keypad key as a native `<button>` element reachable by
     Tab key; physical keyboard keys `0`–`9`, `*`, and `#` SHALL type the corresponding
     character into the message field, `Backspace` SHALL delete the last character, and
     `Enter` SHALL submit the page. [E2E]

9.2. WHEN a new Page arrives, THE Client SHALL announce it via an `aria-live="polite"`
     region with the text "New page from \<number or 'unknown'\>: \<message\> — \<decoded
     meanings\>". [E2E]

9.3. THE Client SHALL display a visible `:focus-visible` ring on every interactive element
     using `--ghost-accent`.

9.4. All text, LCD characters, and interactive control labels SHALL meet WCAG AA contrast
     ratios (4.5:1 for normal text, 3:1 for large text and UI components) against their
     backgrounds.

9.5. EVERY icon-only control SHALL have an accessible name via `aria-label` or
     `aria-labelledby`.

---

## Out of Scope (Later)

The following stretch goals are acknowledged and explicitly deferred. No requirements are
written for them in this document.

- **S1 — Web Push (VAPID):** Push notifications to wake a background or closed browser
  when a new Page arrives.
- **S2 — Ghost voice mailbox:** Short audio recordings (≤10 s) with a spooky pitch filter,
  auto-deleted after 24 hours.
- **S3 — Pager channels:** Shared group pager numbers so multiple recipients can receive
  the same Page.
- **S4 — Bilingual UI toggle:** A switch that changes all UI chrome from English to Korean,
  with English as the default.

---

## Resolved Design Decisions

The following questions raised during initial requirements drafting are now answered and
encoded in the requirements above.

1. **Pager number uniqueness:** Random 8-digit suffixes are drawn and inserted; a UNIQUE
   constraint conflict triggers a retry, up to 20 attempts before returning an error.

2. **Vanity number race condition:** Vanity claims use a single `INSERT` statement with a
   UNIQUE constraint on the pager number column; the first writer wins and the second
   receives a constraint error, which the server maps to HTTP 409.

3. **Ghost welcome deduplication:** The welcome Page is sent exactly once per Pager,
   controlled by a `welcome_sent` boolean flag on the Pager record (see criterion 5.6).

4. **Next free slot definition:** "Next free slot" means the lowest integer N ≥ 2 for which
   `ghost-pager:slot{N}:token` is absent from `localStorage`.

5. **Address book pre-population for second pager:** The opener writes the new slot's
   address book entry into `localStorage` before calling `window.open`, so no pager number
   appears in the URL.

6. **Ghost reply code selection:** Replies are chosen uniformly from sourced (non-folk)
   entries, never repeating the most recent ghost reply to that Pager (see criterion 5.7).

7. **Anonymous page sender storage:** When "attach my number" is off, the server does not
   store the sender's identity with the page record at all (see criterion 2.6). Rate
   limiting uses the in-memory token bucket only.

8. **WebSocket close codes:** 4001 = bad or expired token, 4002 = hello timeout (no valid
   first message within 5 s), 4003 = message too large, 4004 = pager destroyed server-side.

9. **Inactivity definition:** Activity is any authenticated API call or a successful
   WebSocket hello; each updates `last_seen` on the Pager record (see criterion 3.11).

10. **E2E test environment:** Playwright's `webServer` option starts the compiled server on
    a free port with a temporary SQLite file. Rate limits are set to relaxed values via
    environment variables for the test run.
