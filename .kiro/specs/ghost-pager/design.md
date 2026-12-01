# Design Document — Ghost Pager 8282

## Overview

Ghost Pager runs as a single Node.js 22 process that serves the Vite-built frontend as
static files, exposes a REST API under `/api`, and handles real-time delivery through a
single WebSocket endpoint at `/ws`. The server owns a SQLite database via `node:sqlite
DatabaseSync`, an in-memory connection hub that maps pager IDs to live WebSocket sockets,
a Ghost scheduler that fires welcome and reply pages, and a TTL sweeper that cleans up
expired pages and inactive pagers. The browser side reads its slot index from `?slot=N`,
scopes all `localStorage` reads and writes to `ghost-pager:slot{N}:*`, sends the token
only in the WebSocket hello message and in the `Authorization: Bearer` header on REST calls,
and reconnects with exponential backoff when the socket drops.

```mermaid
flowchart TD
    subgraph Browser["Browser (Vite app)"]
        SlotStore["slot-store.ts\n(localStorage slot{N}:*)"]
        APIClient["api-client.ts\n(Bearer token header)"]
        SocketClient["socket.ts\n(hello → token, reconnect backoff)"]
        UI["UI modules\n(keypad, lcd, inbox, decoder-ui, compose)"]
        SW["Service Worker\n(cache-first: shell; network-first: /api /ws)"]
    end

    subgraph Fastify["Fastify process"]
        REST["REST /api\n(POST /pagers, POST /pages,\nGET /inbox, DELETE /pagers/me,\nGET /healthz)"]
        WSEndpoint["WebSocket /ws\n(hello, ready, page, ping)"]
        Static["@fastify/static\n(dist/app → /)"]
        Hub["In-memory Hub\nMap‹pagerId → Set‹WS socket››"]
        Ghost["Ghost Scheduler\n(welcome, ghost replies)"]
        Sweeper["TTL Sweeper\n(expired pages, inactive pagers)"]
    end

    SQLite[("SQLite\n(pagers, pages)")]

    SlotStore --> APIClient
    SlotStore --> SocketClient
    APIClient -- "HTTP /api\nAuthorization: Bearer token" --> REST
    SocketClient -- "WS /ws\nhello{token}" --> WSEndpoint
    UI --> APIClient
    UI --> SocketClient

    REST --> SQLite
    WSEndpoint --> Hub
    WSEndpoint --> SQLite
    Hub -- "push page frame" --> SocketClient
    Ghost -- "push via Hub" --> Hub
    Ghost --> SQLite
    Sweeper --> SQLite
    Static --> SW
```

---

## Architecture

The system is a single Fastify 5 process. At startup it opens a SQLite database, validates
and loads the codebook, creates in-memory rate-limit maps, starts the TTL sweeper interval,
and begins listening on `PORT` (default 8080). Fastify registers three top-level handlers:
`@fastify/static` for the Vite-built frontend, `@fastify/websocket` for `/ws`, and the
REST routes under `/api`. The in-memory Hub is a `Map<number, Set<WebSocket>>` keyed by
pager DB row ID, owned by the server module and passed into route handlers and the Ghost
scheduler by dependency injection.

---

## Module Layout

| Directory | Responsibility |
|---|---|
| `server/` | Fastify application entry point, route handlers, WebSocket handler, Ghost scheduler, TTL sweeper, in-memory hub, IP extraction middleware |
| `app/` | Vite entry point, all client UI modules, service worker, Web App Manifest, icons |
| `shared/codec/` | Pure pager-number and message codec: format, parse, reserve check, random suffix generation, message validation and normalization |
| `shared/validation/` | Re-exported validation helpers used by both server route guards and client-side input gates |
| `shared/codebook/` | TypeScript types for the codebook schema, `validateCodebook`, and the `decodeMessage` decoder |
| `shared/rate-limit/` | Pure token-bucket state machine: `createBucket`, `consume` |
| `e2e/` | Playwright end-to-end tests (two browser contexts, Playwright `webServer`) |

---

## Components and Interfaces

This section is covered in depth by **Shared Pure Modules** and **Client Architecture**
below. The boundary between components follows the dependency rule: `app/` and `server/`
import from `shared/`; `shared/` imports nothing from either side.

Key interfaces that cross component boundaries:

- `BucketState` / `ConsumeResult` — shared rate-limit contract between `shared/rate-limit/`
  and `server/` rate-limit maps.
- `Match` — the decoder output interface shared between `shared/codebook/decoder.ts` and
  `app/decoder-ui.ts`.
- `Page` (WebSocket and REST) — the JSON shape transported between server routes, the
  WebSocket push handler, and all inbox / display modules in `app/`.
- `SlotStore` — the interface between `app/main.ts` and every module that needs
  slot-scoped persistence.

---

## Data Models

This section is covered in depth by **SQLite Schema** and **Shared Pure Modules** (types)
below. The canonical TypeScript data types are:

- `Codebook`, `CodebookEntry`, `CodebookSource` — defined in `shared/codebook/types.ts`
  and mirroring `codebook.json`.
- `BucketState` — defined in `shared/rate-limit/token-bucket.ts`; held only in memory.
- `Match` — defined in `shared/codebook/decoder.ts`.
- Database rows for `pagers` and `pages` — defined by the DDL in **SQLite Schema**.

---

## Shared Pure Modules

### `shared/codec/pager-number.ts`

All functions are pure. No I/O, no randomness except `generateRandomSuffix` which is
documented separately.

**Normalization algorithm** (used by `parsePagerNumber`):
1. Strip all `-` (hyphen) and ` ` (space) characters from the input.
2. If the result is not exactly 11 characters, return `null`.
3. If the result does not start with `012`, return `null`.
4. If any remaining character is not a digit `0–9`, return `null`.
5. Return the 11-character string.

**Reserved-number rules** (→ 1.7):
- Ghost line: normalized value equals `01219971031` exactly.
- All-same-digit suffix: the 8-character suffix (characters 3–10) consists entirely of one
  repeated digit — i.e. `suffix[0] === suffix[1] === … === suffix[7]`.

```ts
// shared/codec/pager-number.ts

/** Normalizes a formatted number to 11-digit string. Returns null if invalid. */
export function parsePagerNumber(input: string): string | null

/** Formats an 11-digit normalized number as "012-XXXX-XXXX". */
export function formatPagerNumber(raw: string): string

/** Returns true if the normalized 11-digit number is permanently reserved. */
export function isReserved(normalized: string): boolean

/**
 * Returns a random 8-digit suffix string (zero-padded, range 00000000–99999999)
 * that is NOT an all-same-digit value and NOT "19971031".
 * Uses crypto.getRandomValues internally; callers must still check DB uniqueness.
 */
export function generateRandomSuffix(): string
```

`formatPagerNumber` requires a valid 11-digit string beginning with `012`; it inserts
dashes at positions 3 and 7 to produce `012-XXXX-XXXX` (→ 1.2).

`generateRandomSuffix` retries in a tight loop on the rare collision with a reserved
suffix. The statistical probability of needing more than 3 retries is negligible (11 cases
out of 10^8 possible suffixes).

---

### `shared/codec/message.ts`

```ts
// shared/codec/message.ts

const VALID_CHARSET = /^[0-9*#]+$/

/** Returns true iff input is 1–20 characters drawn from {0-9, *, #}. */
export function validateMessage(input: string): boolean

/**
 * Returns the input unchanged (the charset contains no normalizable variation).
 * Idempotent: normalizeMessage(normalizeMessage(x)) === normalizeMessage(x).
 */
export function normalizeMessage(input: string): string
```

`normalizeMessage` currently returns the input unchanged because the charset `{0–9, *, #}`
has no equivalent representations (no Unicode variants, no case folding). The function
exists so callers have a stable contract to program against and so the idempotence property
(P6) is mechanically verifiable (→ 2.1).

---

### `shared/codebook/types.ts`

Mirrors the JSON schema defined in `pager-lore.md` exactly.

```ts
// shared/codebook/types.ts

export type MechanismType = 'sound' | 'strokes' | 'shape' | 'mixed'

export type MoodTag =
  | 'love' | 'miss' | 'hurry' | 'urgent' | 'come' | 'onmyway'
  | 'friends' | 'cheer' | 'luck' | 'fun' | 'busy' | 'angry'
  | 'goodbye' | 'thanks'

export interface CodebookSource {
  title:     string
  publisher: string
  url:       string
  accessed:  string   // YYYY-MM-DD
}

export interface CodebookEntry {
  code:      string
  ko:        string
  en:        string
  mechanism: MechanismType
  why:       { en: string; ko: string }
  moods:     MoodTag[]
  status:    'sourced' | 'folk'
  sources:   string[]   // ids into Codebook.sources
  note?:     string
}

export interface Codebook {
  version:  number
  updated:  string   // YYYY-MM-DD
  sources:  Record<string, CodebookSource>
  entries:  CodebookEntry[]
}
```

`MoodTag` is an exhaustive union of the 14 permitted values (→ 4.6). Any value outside
this union fails TypeScript compilation.

---

### `shared/codebook/validate-codebook.ts`

```ts
// shared/codebook/validate-codebook.ts

/**
 * Parses and validates an unknown value as a Codebook.
 * Throws an Error with a descriptive message on:
 *   - JSON schema violation (missing required fields, wrong types)
 *   - Duplicate entry codes
 *   - Any entry.sources id that is not a key in the top-level sources map
 * Returns the validated Codebook on success.
 */
export function validateCodebook(data: unknown): Codebook
```

The server calls this once at startup and crashes if it throws, ensuring the application
never runs with a corrupt codebook (→ 4.8). The check is a pure function so it can be
driven by property tests with generated bad inputs (P14, P15).

---

### `shared/codebook/decoder.ts`

```ts
// shared/codebook/decoder.ts

export interface Match {
  code:  string
  entry: CodebookEntry
  start: number   // inclusive byte/char offset in payload
  end:   number   // exclusive byte/char offset in payload
}

/**
 * Decodes a page payload against the given entry list.
 * Returns matches in left-to-right order, non-overlapping.
 */
export function decodeMessage(payload: string, entries: CodebookEntry[]): Match[]
```

**Two-pass algorithm:**

*Pass 1 — split on separators.* Tokenise the payload by splitting on `*` and `#` while
tracking byte offsets of each segment relative to the payload. For each segment, test
whether the segment itself is an exact key in an entry map (keyed by `code`). If it
matches, record a `Match` for the full segment extent.

*Pass 2 — greedy longest-match scan.* For any segment that produced no exact match in
Pass 1 AND has length > 3, run a left-to-right scan. At each position `i`, try every
code of length ≥ 4 that fits within the segment; take the longest that matches.
Advance `i` to `i + match.length` on a hit; otherwise advance by 1. This scan
only considers codes of 4 or more digits (→ 4.2).

**Non-overlap proof:** Each match recorded in Pass 1 covers exactly the segment between
two separator characters or segment boundaries; no two such segments share a character.
Each match recorded in Pass 2 advances `i` past the match extent before looking for
the next match; the cursor never moves backward. Therefore matches from either pass
cannot share a character position, satisfying the invariant in criterion 4.12.

The entry map is built outside the function (once at app startup / server startup) and
passed in, keeping the function pure and fast.

---

### `shared/rate-limit/token-bucket.ts`

```ts
// shared/rate-limit/token-bucket.ts

export interface BucketState {
  tokens:       number   // current token count (may be fractional)
  lastRefillMs: number   // timestamp of last refill, ms since epoch
  capacity:     number   // max tokens
  refillMs:     number   // time window in ms for one full refill
}

export interface ConsumeResult {
  allowed:       boolean
  retryAfterMs:  number   // 0 when allowed; ms until at least 1 token when denied
  nextState:     BucketState
}

/** Creates an initially full bucket. */
export function createBucket(capacity: number, refillMs: number): BucketState

/**
 * Attempts to consume one token.
 * Refills the bucket proportionally to elapsed time since lastRefillMs.
 * Returns the decision and the next immutable state; never mutates input.
 */
export function consume(state: BucketState, now: number): ConsumeResult
```

**Token-bucket math:**

On each call to `consume`, the elapsed time since `lastRefillMs` is computed as
`elapsed = now - state.lastRefillMs`. The number of tokens to add is
`refill = (elapsed / state.refillMs) * state.capacity`, clamped so the total does not
exceed `capacity`. The updated token count is `updated = Math.min(capacity, tokens + refill)`.
If `updated >= 1`, subtract 1 and return `allowed: true` with `retryAfterMs: 0`. Otherwise
return `allowed: false` with `retryAfterMs = Math.ceil((1 - updated) / capacity * refillMs)`.
No timers, no I/O; the caller passes `now` so tests can inject deterministic clocks.

The server keeps one `BucketState` per active token (send limits) and one per IP
(registration and send limits) in `Map` objects; ghost-reply limits use a separate
per-token map (→ 8.7). States are never written to SQLite; they are lost on restart,
which is acceptable (→ 8.7: "in-memory rate limits").

---

## SQLite Schema

```sql
CREATE TABLE pagers (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  pager_number TEXT    NOT NULL UNIQUE,
  token_hash   TEXT    NOT NULL UNIQUE,
  created_at   INTEGER NOT NULL,   -- Unix ms
  last_seen    INTEGER NOT NULL,   -- Unix ms; updated on every authenticated request
  welcome_sent INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_pagers_pager_number ON pagers (pager_number);
CREATE INDEX idx_pagers_token_hash   ON pagers (token_hash);
CREATE INDEX idx_pagers_last_seen    ON pagers (last_seen);

CREATE TABLE pages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  pager_id        INTEGER NOT NULL REFERENCES pagers(id) ON DELETE CASCADE,
  payload         TEXT    NOT NULL,
  callback_number TEXT,            -- NULL when sender chose anonymous (→ 2.6)
  sent_at         INTEGER NOT NULL -- Unix ms
);

CREATE INDEX idx_pages_pager_id_sent_at ON pages (pager_id, sent_at DESC);
CREATE INDEX idx_pages_sent_at          ON pages (sent_at);
```

**Index rationale:**

- `idx_pagers_pager_number` — lookup in POST /api/pages recipient check and vanity claim.
- `idx_pagers_token_hash` — authenticate every API request and WebSocket hello; O(1) lookup.
- `idx_pagers_last_seen` — TTL sweeper scans for pagers with `last_seen < cutoff`; without
  this index the sweep is a full table scan.
- `idx_pages_pager_id_sent_at` — inbox query (`WHERE pager_id = ? ORDER BY sent_at DESC
  LIMIT 50`) and eviction check (`WHERE pager_id = ? ORDER BY sent_at ASC LIMIT 1`).
- `idx_pages_sent_at` — TTL sweeper deletes by `sent_at < cutoff`; covers all pagers at once.

`callback_number` is nullable. When the sender disables "attach my number", the server
inserts `NULL` for `callback_number` and never stores the sender's identity on the page
row (→ 2.6). The pager_number column enforces uniqueness at the DB level, used as the
single winner in a vanity-claim race (→ resolved design decision 2 in requirements.md).

---

## REST API

All endpoints that require auth expect the header `Authorization: Bearer <token>` where
`<token>` is the 256-bit hex token. Missing or unrecognised tokens return 401 (→ 1.11).
All request bodies are JSON; the server enforces a maximum body size of 1 KB and returns
413 on violation (→ 8.3).

| Method | Path | Auth | Request body | Response body | Status codes |
|---|---|---|---|---|---|
| `POST` | `/api/pagers` | — | `{ vanity?: string }` | `{ pagerNumber: string; token: string }` | 201, 400 (bad vanity format), 409 (vanity taken), 429 (IP rate limit → 1.12), 500 |
| `DELETE` | `/api/pagers/me` | ✓ | — | — | 204, 401, 404 (pager not found) |
| `POST` | `/api/pages` | ✓ | `{ to: string; payload: string; attachCallback?: boolean }` | `{ id: number }` | 201, 202 (Ghost-line response), 400 (validation), 401, 404 (recipient unknown → 2.7), 429 (token or IP rate limit → 2.11, 2.12), 500 |
| `GET` | `/api/inbox` | ✓ | — | `{ pages: Page[] }` newest-first | 200, 401 |
| `GET` | `/healthz` | — | — | `{ ok: true }` | 200 |

**`Page` object** (used in inbox and WebSocket push):
```ts
{
  id:             number
  payload:        string
  callbackNumber: string | null
  sentAt:         number   // Unix ms
}
```

> **Number format in API and WebSocket payloads:** Every pager number field (`pagerNumber`, `callbackNumber`, `to`) carries the normalized 11-digit form (`012XXXXXXXX`). Only the UI layer calls `formatPagerNumber` to render `012-XXXX-XXXX` to the user.

**POST /api/pagers** flow:
1. Extract IP; check registration bucket for that IP. Deny with 429 + `Retry-After` if
   exhausted (→ 1.12).
2. If `vanity` is supplied, validate it with `parsePagerNumber` and reject with 400 if
   malformed; attempt a single `INSERT`; map UNIQUE constraint error to 409.
3. If no vanity, generate a suffix with `generateRandomSuffix`, attempt `INSERT`; on
   UNIQUE conflict retry up to 20 times, then 500 (→ resolved decision 1).
4. Generate 256-bit token via `crypto.getRandomValues`; compute SHA-256 hash; store hash
   only (→ 1.9); return plaintext token to client.

**POST /api/pages** flow:
1. Authenticate sender via token hash; 401 on failure.
2. `parsePagerNumber(to)` — 400 on null.
3. `validateMessage(payload)` — 400 on failure (→ 8.5).
4. Check per-token send bucket and per-IP send bucket; deny with 429 if either is
   exhausted (→ 2.11, 2.12).
5. If `to` normalises to `01219971031` (the Ghost line): skip recipient lookup and inbox storage, return 202, and call `handleGhostPage` asynchronously. The Ghost's welcome pages and replies are normal stored pages whose `callback_number` is `01219971031`, so the user can page the Ghost back. Otherwise: look up recipient by pager number; return 404 if not found (→ 2.7).
6. Enforce 50-page inbox cap: if the recipient's page count is ≥ 50, delete the oldest
   page row before inserting the new one (→ 3.10).
7. Insert the page row with `callback_number = sender.pager_number` if `attachCallback`
   is `true` (default), otherwise `NULL` (→ 2.6).
8. Update `last_seen` on sender's pager record (→ 3.11).
9. Push the page to all live WebSocket connections for the recipient via the Hub.

**DELETE /api/pagers/me** flow:
1. Authenticate. Delete the pager row (cascades to all page rows via ON DELETE CASCADE).
2. Remove the in-memory rate-limit buckets for this token.
3. Push WS close code 4004 to all open connections for this pager (→ WS close codes).

---

## WebSocket Protocol

All messages are JSON-encoded text frames.

**Upgrade:** `GET /ws` — no auth in the URL. The token travels only in the first message
(→ tech rules: "never put the token in a URL").

### Message Types

| Direction | Type | Shape |
|---|---|---|
| client → server | `hello` | `{ type: "hello"; token: string }` |
| server → client | `ready` | `{ type: "ready"; pagerNumber: string; pages: Page[] }` |
| server → client | `page` | `{ type: "page"; id: number; payload: string; callbackNumber: string \| null; sentAt: number }` |
| server → client | `error` | `{ type: "error"; code: number; message: string }` (precedes close) |

**Connection flow:**

1. Client opens `GET /ws`.
2. Server starts a 5-second hello timeout. If no valid `hello` arrives within 5 s, the
   server sends `{ type: "error", code: 4002, message: "hello timeout" }` and closes with
   code 4002 (→ 3.2).
3. Client sends `{ type: "hello", token: "<256-bit hex token>" }`.
4. Server looks up the pager by token hash. If not found or deleted, sends
   `{ type: "error", code: 4001, message: "bad or expired token" }` and closes with 4001.
5. Server cancels the timeout, registers the socket in the Hub, updates `last_seen`.
6. Server sends `{ type: "ready", pagerNumber: "012-XXXX-XXXX", pages: [...] }` with the
   full inbox (newest first, up to 50 pages, all within TTL) so offline pages are not lost
   (→ 3.16).
7. If this pager has `welcome_sent = 0`, the Ghost scheduler schedules a welcome page
   (→ 5.6).
8. Server sends a WebSocket ping frame every 25 s (→ 3.7). These are protocol-level ping
   frames, not JSON messages; most WebSocket clients handle the pong automatically.
9. When a new page arrives for this pager (via POST /api/pages or ghost reply), the server
   looks up the pager's sockets in the Hub and sends a `page` message on each.

### Close Codes

| Code | Meaning | Client action |
|---|---|---|
| 4001 | Bad or expired token | Clear `ghost-pager:slot{N}:token` from localStorage; re-register (→ 5.12) |
| 4002 | Hello timeout (no valid first message within 5 s) | Reconnect with backoff |
| 4003 | Message too large (incoming frame exceeded 256 bytes) | Reconnect with backoff |
| 4004 | Pager destroyed server-side | Show "pager destroyed" UI; do not reconnect |

### Client Reconnect Strategy

Starting delay: 1 000 ms. On each failure, double the delay up to a cap of 30 000 ms.
Apply ±20% uniform jitter to every delay before sleeping (→ 3.8). Do not reconnect after
close code 4004.

---

## Ghost Scheduler and TTL Sweeper

Both are implemented as plain objects with injected clock arguments — no `setInterval` or
`setTimeout` stored on the objects themselves. The server's startup code wires real timers
calling these objects; tests pass deterministic `now` values directly.

### Ghost Scheduler

```ts
// server/ghost.ts

/**
 * Called when a pager first connects (welcome_sent === 0).
 * Schedules a page from 012-1997-1031 to pagerId arriving 2–3 s after connectedAt.
 * Sets welcome_sent = 1 on the pager after firing to prevent duplicates (→ 5.6).
 *
 * sendFn: (pagerId: number, payload: string) => void — inserts the page and pushes via hub
 * clock: () => number — returns current Unix ms (injected so tests can skip the delay)
 */
export function scheduleWelcome(
  pagerId: number,
  connectedAt: number,
  sendFn: (pagerId: number, payload: string) => void,
  clock: () => number
): void

/**
 * Called when a client pages 012-1997-1031.
 * Checks the ghost-reply rate-limit bucket for the sender's token (→ 5.8).
 * Selects a sourced (non-folk) entry from the codebook, excluding the most recent
 * ghost reply sent to this pager (→ 5.7).
 * Fires sendFn 3–6 s after the call (random within range).
 *
 * bucketState: current ghost-reply bucket for senderToken; returns updated state.
 */
export function handleGhostPage(
  senderPagerId: number,
  senderToken: string,
  clock: () => number,
  sendFn: (pagerId: number, payload: string, callbackNumber: string) => void,
  bucketState: BucketState
): { fired: boolean; nextBucketState: BucketState }
```

`scheduleWelcome` uses the real `setTimeout` (via the server's timer injection) with a
random delay drawn from `[2000, 3000)` ms. For tests, the caller passes a `clock` and a
`sendFn` spy; the test fires `sendFn` directly without waiting.

Ghost-reply code selection (→ 5.7):
1. Filter codebook entries to `status === 'sourced'`.
2. Retrieve the most recently sent ghost reply code for `senderPagerId` from an in-memory
   Map (populated on each ghost reply).
3. Exclude that code from the candidate list. If only one sourced code exists, skip the
   exclusion.
4. Pick uniformly at random using `crypto.getRandomValues`.

### TTL Sweeper

```ts
// server/sweeper.ts

/**
 * Deletes pages older than 7 days and pagers inactive for 30+ days.
 * now: Unix ms (injected for deterministic tests).
 * Returns counts of deleted rows for logging / test assertions.
 */
export function runSweep(
  db: DatabaseSync,
  now: number
): { deletedPages: number; deletedPagers: number }
```

SQL executed:
```sql
DELETE FROM pages  WHERE sent_at  < ?;   -- ? = now - 7 * 24 * 60 * 60 * 1000
DELETE FROM pagers WHERE last_seen < ?;  -- ? = now - 30 * 24 * 60 * 60 * 1000
```

The pager delete cascades to all its remaining pages via ON DELETE CASCADE. The sweeper
is called by a `setInterval` every 60 seconds in the server entry point; tests call it
directly with synthetic `now` values.

---

## Client Architecture

### `app/main.ts`

Entry point. Reads `N` from `new URL(location.href).searchParams.get('slot') ?? '1'`.
Imports `SlotStore` initialized with `N`. Instantiates all UI modules passing the store.
Mounts the POWER button handler from `power-on.ts`.

### `app/slot-store.ts`

Encapsulates all `localStorage` access behind typed getters and setters. Key prefix
`ghost-pager:slot{N}:`.

```ts
export interface SlotStore {
  getToken(): string | null
  setToken(token: string): void
  clearSlot(): void
  getMuted(): boolean
  setMuted(muted: boolean): void
  getAddressBook(): string[]      // list of pager numbers
  setAddressBook(book: string[]): void
  getPagerNumber(): string | null
  setPagerNumber(n: string): void
}
```

`clearSlot` removes all keys under the slot prefix — used by "Destroy this pager"
(→ 8.12) and after close code 4001 (→ 5.12).

### `app/api-client.ts`

Thin fetch wrapper. Reads the token from `SlotStore` and attaches
`Authorization: Bearer <token>` to every request. Throws typed errors for 4xx/5xx.

```ts
export async function register(vanity?: string): Promise<{ pagerNumber: string; token: string }>
export async function destroy(): Promise<void>
export async function sendPage(to: string, payload: string, attachCallback: boolean): Promise<{ id: number }>
export async function getInbox(): Promise<{ pages: Page[] }>
```

### `app/socket.ts`

Manages the single WebSocket connection per slot. Responsibilities:
1. Connects to `/ws`, sends `{ type: "hello", token }` immediately.
2. Handles `ready`, `page`, and `error` messages; dispatches custom DOM events.
3. Calls the server's ping handler (pong) automatically via native WS protocol.
4. On close (any code except 4001 and 4004), schedules reconnect with exponential
   backoff + jitter (→ 3.8). On 4001, fires `slot-expired` event. On 4004, fires
   `pager-destroyed` event.

### `app/audio.ts`

```ts
export interface ToneDescriptor {
  frequency:  number   // Hz
  startMs:    number   // ms after play() call
  durationMs: number   // ms
  gain:       number   // 0–1
}

/**
 * Returns the 삐삐삐 tone schedule: three tones at ~2 800 Hz,
 * each ~90 ms long, separated by ~70 ms gaps, gain ≤ 0.2.
 * Pure; no side effects. Unit-tested (→ 3.4).
 */
export function getToneSchedule(): ToneDescriptor[]

/**
 * Schedules the descriptors onto the given AudioContext.
 * Not tested by automated tooling (requires real AudioContext).
 */
export function playTones(ctx: AudioContext, schedule: ToneDescriptor[]): void
```

`getToneSchedule` returns exactly:
```ts
[
  { frequency: 2800, startMs:   0, durationMs: 90, gain: 0.18 },
  { frequency: 2800, startMs: 160, durationMs: 90, gain: 0.18 },
  { frequency: 2800, startMs: 320, durationMs: 90, gain: 0.18 },
]
```
(start offsets: 0, 90+70=160, 160+90+70=320.)

### `app/lcd.ts`

`app/lcd.ts` renders the 7-segment display using the font stack `"DSEG7 Classic", "DSEG14 Classic", monospace` applied to the LCD element. DSEG7 handles digits 0–9; the browser falls back to DSEG14 for `*` (DSEG7 has no `*` glyph) and to the monospace fallback for `#` (neither DSEG font includes `#`). No per-glyph CSS class map is needed. Exposes:

- `scrollMessage(el: HTMLElement, text: string): void` — animates the payload scrolling
  across the LCD element.
- `showGlitch(el: HTMLElement): void` — applies the 300 ms glitch-burst CSS animation (→ 5.10).
- `applyBacklight(el: HTMLElement): void` — adds the backlight glow CSS class.
- `startFlicker(el: HTMLElement): void` — starts the idle phosphor flicker animation (→ 5.9).

All animation functions check `window.matchMedia('(prefers-reduced-motion: reduce)')` and
skip animations if set, making effects appear instantly (→ 5.11).

### `app/keypad.ts`

Renders a 3×4 grid of `<button>` elements plus Send and Clear (→ 2.3). Each button has
`aria-label` equal to its character (→ 9.5). Minimum touch target enforced via CSS
(`min-width: 48px; min-height: 48px` — → 2.3).

Keyboard handler on `document.keydown`:
- `0–9`, `*`, `#` → append character to the message field.
- `Backspace` → remove last character.
- `Enter` → trigger send (→ 9.1).

### `app/decoder-ui.ts`

Calls `decodeMessage(payload, entries)` after every page receipt. For each `Match`,
renders a `<button class="chip">` around the matched substring. On chip click, opens an
entry sheet (a `<dialog>`) showing: English meaning, Korean meaning, mechanism explanation
in both languages, `note` if present, "unverified folk usage" label if `status === 'folk'`
(→ 4.4), and hyperlinks to all source URLs (→ 4.9).

### `app/compose.ts`

Renders the "Compose by feeling" panel. Groups `CodebookEntry` items by their `moods`
array (→ 4.5). Each mood tag renders as a button; clicking it shows all entries with that
mood. Clicking an entry copies its code to the keypad message field.

### `app/inbox.ts`

Renders the inbox list. Each `Page` row shows: payload, decoded chips, callback number
(or "No callback number" when `null` → 2.6), and time. When a new page arrives via
socket, prepends it to the list. Maintains an `aria-live="polite"` region that announces
"New page from \<callbackNumber ?? 'unknown'\>: \<payload\> — \<decoded meanings\>"
(→ 9.2).

### `app/power-on.ts`

Renders the initial dark screen with the POWER button (→ 5.4). On click:
1. Calls `AudioContext.resume()` to unlock audio.
2. Checks `SlotStore.getToken()`. If a token exists, skip registration and proceed to
   WebSocket hello (→ 5.12).
3. If no token (or close code 4001 cleared it), call `api-client.register()`, store the
   returned token and pager number in the SlotStore.
4. Open the WebSocket connection via `socket.ts`.
5. Transition the UI to the live pager view.

If the server responds to the hello with close code 4001, the socket module fires
`slot-expired`; `power-on.ts` handles this by calling `SlotStore.clearSlot()` and
repeating from step 3 (→ 5.12).

### `app/second-pager.ts`

Implements the "Open a second pager" action (→ 6.1–6.4):
1. Find the next free slot N ≥ 2: the lowest N where
   `localStorage.getItem('ghost-pager:slotN:token') === null` (→ resolved decision 4).
2. Write the current pager's number into the new slot's address book:
   `localStorage.setItem('ghost-pager:slot{N}:addressBook', JSON.stringify([currentNumber]))`
   before `window.open` so it arrives before the new window initialises (→ resolved
   decision 5).
3. Call `window.open('/?slot=' + N, '_blank')`.

### Service Worker (`app/sw.ts`)

**PWA icons:** The source is `app/public/icons/icon.svg` — an original pixel-ghost-on-pager design with no trademarks. `scripts/gen-icons.sh` uses ImageMagick to rasterize it once into `icon-192.png`, `icon-512.png`, `maskable-512.png`, and `apple-touch-icon.png` (180×180). The resulting PNGs are committed to the repository. No build-time icon generation runs in CI.

Cache strategy:
- **Cache-first** for same-origin GET navigations and static assets: `index.html`, all JS/CSS chunks, and fonts (`app/public/fonts/*.woff2`). Versioned by a cache name that includes a build hash. On activate, delete old caches (→ 7.2).
- **The service worker never intercepts `/api/**` or `/ws`** — the inbox must never be served from cache. All API and WebSocket traffic goes directly to the network.
- **Offline fallback:** when a navigation request fails (no network), serve the cached `index.html`; the client's offline-detection code then shows the "requires network" banner (→ 7.3).
- The precache URL list is generated at build time by `scripts/gen-precache.ts` (a small script that reads Vite's manifest); no Workbox dependency.

---

## Security

### Content-Security-Policy

The CSP header value is computed per request so `connect-src` names the actual host:

```
Content-Security-Policy:
  default-src 'none';
  script-src 'self';
  style-src 'self';
  font-src 'self';
  img-src 'self' data:;
  connect-src 'self' ws://<host> wss://<host>;
  manifest-src 'self';
  worker-src 'self';
  frame-ancestors 'none';
  base-uri 'none';
  form-action 'none'
```

`<host>` is replaced at runtime with the value of the request's `Host` header
(e.g. `ws://localhost:8080 wss://localhost:8080`). No blanket `ws:` or `wss:` wildcard.
No `unsafe-inline` or `unsafe-eval` (→ 8.1, 8.2).

### Additional Security Headers

```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
```

All headers are set via a Fastify `onSend` hook applied globally.

### Body and Message Size Caps

- **JSON body limit:** 1 024 bytes on all `/api` routes. Fastify's built-in `bodyLimit`
  option; returns 413 on violation (→ 8.3).
- **WebSocket message limit:** 256 bytes. Checked in the `message` event handler; if the
  frame exceeds 256 bytes, the server sends close code 4003 and closes the socket (→ 8.4).

### Client IP Extraction

The server reads the client IP in a request decorator applied before all route handlers:

```ts
function extractIp(request: FastifyRequest): string {
  return (
    request.headers['cf-connecting-ip'] as string
    ?? (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim()
    ?? request.socket.remoteAddress
    ?? 'unknown'
  )
}
```

The extracted IP is used only for in-memory rate-limit bucket lookups and is never logged
or persisted (→ 8.7).

---

## Error Handling

| Scenario | Code / Close | Server behavior | Client behavior |
|---|---|---|---|
| Unknown recipient in POST /api/pages | HTTP 404 | Returns `{ error: "recipient not found" }` | Show inline error "Pager not found" (→ 2.7) |
| Invalid payload (bad charset or length) | HTTP 400 | Returns `{ error: "invalid payload" }` | Show inline error "Invalid message" (→ 2.2) |
| Token or IP rate limit exceeded | HTTP 429 | Returns `{ error: "rate limit", retryAfterMs: N }` with `Retry-After` header | Show countdown timer "Try again in Xs" (→ 2.11, 2.12, 8.8) |
| Server error | HTTP 500 | Returns `{ error: "internal server error" }` | Show generic "Something went wrong" banner |
| WS: bad / expired token | Close 4001 | Sends error message then closes | `SlotStore.clearSlot()`; re-register on next power-on (→ 5.12) |
| WS: hello timeout | Close 4002 | Sends error message then closes | Reconnect with backoff |
| WS: message too large | Close 4003 | Closes immediately | Reconnect with backoff |
| WS: pager destroyed server-side | Close 4004 | Sent on DELETE /api/pagers/me cascade | Show "This pager has been destroyed." UI; do not reconnect |
| Vanity number taken | HTTP 409 | Returns `{ error: "pager number taken" }` | Show "That number is taken" error |
| Offline (service worker) | — | — | Show "Sending and receiving requires a network connection" banner (→ 7.3) |

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Pager-number round-trip

*For any* string that `parsePagerNumber` accepts as valid, applying `formatPagerNumber`
to the result produces a string from which `parsePagerNumber` extracts an equal normalized
form — i.e., `parsePagerNumber(formatPagerNumber(parsePagerNumber(input)!)) === parsePagerNumber(input)`.

**Validates: Requirements 1.1, 1.3**

fast-check strategy: `fc.string()` biased toward digit strings with and without dashes and
spaces; also `fc.stringMatching(/^012[0-9 -]{8,13}$/)` for well-formed inputs.

---

### Property 2: Parse rejects all non-matching inputs

*For any* string that does not match the pattern `^012\d{8}$` after stripping dashes and
spaces, `parsePagerNumber` returns `null`.

**Validates: Requirements 1.1, 8.6**

fast-check strategy: `fc.string()` with `fc.filter` removing the 11-digit `012...`
pattern; also explicitly generate strings with wrong prefix, wrong length, non-digit chars.

---

### Property 3: Reserved numbers never escape the reserve check

*For any* normalized pager number that is `01219971031` (the ghost line) or whose
8-digit suffix is an all-same-digit string (`00000000` through `99999999` in steps of
`11111111`), `isReserved` returns `true`.

**Validates: Requirements 1.7**

fast-check strategy: `fc.constantFrom(...['01200000000','01211111111',...,'01299999999','01219971031'])`;
also `fc.string()` to verify non-reserved numbers return `false`.

---

### Property 4: `generateRandomSuffix` never produces a reserved suffix

*For any* call to `generateRandomSuffix`, the returned 8-character suffix is not an
all-same-digit string and is not `'19971031'`.

**Validates: Requirements 1.4, 1.7**

fast-check strategy: `fc.integer({ min: 1, max: 1000 })` as a call-count; call the
function that many times; assert all results pass `!isReserved('012' + suffix)`.

---

### Property 5: `validateMessage` accepts exactly the valid charset and length

*For any* string of length 1–20 composed solely of characters `{0–9, *, #}`,
`validateMessage` returns `true`. *For any* string that is empty, longer than 20
characters, or contains a character outside `{0–9, *, #}`, `validateMessage` returns
`false`.

**Validates: Requirements 2.1, 8.5**

fast-check strategy: `fc.stringOf(fc.constantFrom(...'0123456789*#'.split('')), { minLength: 1, maxLength: 20 })` for valid; `fc.string()` with filter for invalid.

---

### Property 6: `normalizeMessage` is idempotent

*For any* string `s`, `normalizeMessage(normalizeMessage(s)) === normalizeMessage(s)`.

**Validates: Requirements 2.1**

fast-check strategy: `fc.string()` unrestricted.

---

### Property 7: Token-bucket rate invariants

*For any* bucket with capacity `C` and refill window `W` ms, and any non-decreasing
sequence of request timestamps, the following all hold:

- For any window `[a, b]` within the timestamp sequence, the number of allowed requests
  with timestamps in `[a, b]` is at most `C + (b - a) * C / W`.
- With zero elapsed time (`b - a = 0`), at most `C` requests are allowed consecutively.
- `retryAfterMs > 0` exactly when a request is denied (`allowed === false`).
- A request submitted at time `t + retryAfterMs` after a denial at time `t` is allowed.

**Validates: Requirements 2.11, 2.12, 8.7**

fast-check strategy: `fc.integer({ min: 1, max: 20 })` for capacity; `fc.integer({ min: 1000, max: 600_000 })` for refillMs; sorted arrays of non-negative timestamps with `minLength: capacity + 1` (via `fc.chain`; the default `size` would keep arrays too short to exhaust the bucket); drive `consume` for each timestamp and verify all four sub-properties, the bound for every window between allowed timestamps.

---

### Property 8: Inbox eviction keeps exactly the N newest pages

*For any* ordered list of pages with distinct `sent_at` timestamps, after inserting a
page that causes the count to exceed 50, the resulting list has exactly 50 entries and
the entry with the minimum `sent_at` from the original list is absent.

**Validates: Requirements 3.10**

fast-check strategy: `fc.array(fc.record({ id: fc.integer(), sentAt: fc.integer() }), { minLength: 50, maxLength: 60 })` with unique `sentAt` via `fc.uniqueArray`.

---

### Property 9: TTL sweep deletes exactly the pages with `sent_at < cutoff`

*For any* set of pages with arbitrary `sent_at` values and a cutoff timestamp `T`,
`runSweep` with `now = T + 7days` deletes exactly the pages with `sent_at < T` and
leaves all pages with `sent_at >= T` intact.

**Validates: Requirements 3.9, 3.12**

fast-check strategy: `fc.array(fc.record({ sentAt: fc.integer() }))` with an arbitrary
`now`; run on an in-memory SQLite (`:memory:`); assert row counts before and after.

---

### Property 10: Decoder soundness — match code equals payload substring

*For any* page payload and any `Match` returned by `decodeMessage`, the property
`match.code === payload.slice(match.start, match.end)` holds.

**Validates: Requirements 4.10**

fast-check strategy: payloads over the pager alphabet `{0-9, *, #}` (length 0–20) and
code-dense payloads built from codebook codes mixed with random pager characters (plain
`fc.string()` almost never contains a code); pass the real entry list; iterate over
returned matches.

---

### Property 11: Decoder completeness — codes joined by `*` decode to exactly those codes

*For any* non-empty array of codebook entry codes, joining them with `*` and passing the
result to `decodeMessage` produces matches whose `code` fields in order equal the original
array, with no extra or missing matches.

**Validates: Requirements 4.11**

fast-check strategy: `fc.array(fc.constantFrom(...entries.map(e => e.code)), { minLength: 1, maxLength: 10 })`.

---

### Property 12: Decoder non-overlap — no two matches share a character position

*For any* page payload, for every pair of distinct matches `(a, b)` returned by
`decodeMessage`, the ranges `[a.start, a.end)` and `[b.start, b.end)` do not intersect.

**Validates: Requirements 4.12**

fast-check strategy: the same pager-alphabet and code-dense payloads as P10; check every pair of matches in the output.

---

### Property 13: Ghost bucket obeys the token-bucket bound

*For any* non-decreasing sequence of request timestamps against the ghost-reply bucket
(capacity 10, refill window 3 600 000 ms): the number of allowed requests in any window
`[a, b]` is at most `10 + (b − a) · 10 / 3 600 000`; 11 requests at one instant allow
exactly 10; and a retry made `retryAfterMs` after a denial is allowed.

The earlier wording ("never allows more than 10 events per hour") was false for a token
bucket. fast-check counterexample: ten requests at t = 0 and one at t = 360 000 ms are all
allowed — 11 within one hour (`shared/rate-limit/p13-as-specified.property.test.ts`, kept as
`it.fails`). Requirements 2.11, 2.12, 5.7 and 5.8 were reworded in token-bucket terms.

**Validates: Requirements 5.8, 8.7**

fast-check strategy: same as P7 with fixed `capacity = 10, refillMs = 3_600_000`; 11–40
timestamps within two hours. Arrays must be longer than the capacity: fast-check's default
`size` keeps arrays at about ten elements, so a shorter generator never exhausts the bucket.

---

### Property 14: `validateCodebook` throws on duplicate codes

*For any* codebook where two entries share the same `code` value,
`validateCodebook` throws an `Error`.

**Validates: Requirements 4.8**

fast-check strategy: `fc.array(fc.string(), { minLength: 2 })` as codes; construct a
minimal codebook JSON with the first code duplicated.

---

### Property 15: `validateCodebook` throws on unresolved source id

*For any* codebook entry that references a source id absent from the top-level `sources`
map, `validateCodebook` throws an `Error`.

**Validates: Requirements 4.8**

fast-check strategy: construct a valid codebook then add an entry whose `sources` array
contains a randomly generated id not present in `sources`.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | TCP port the Fastify server listens on |
| `DB_PATH` | `./ghost.db` | SQLite file path; `":memory:"` is valid (used in tests) |
| `RATE_REG_IP_PER_HOUR` | `10` | Max registrations per IP per hour |
| `RATE_SEND_TOKEN_PER_10M` | `20` | Max pages sent per token per 10 minutes |
| `RATE_SEND_IP_PER_10M` | `60` | Max pages sent per IP per 10 minutes |
| `RATE_GHOST_TOKEN_PER_HOUR` | `10` | Max ghost replies per token per hour |
| `GHOST_WELCOME_DELAY_MS` | `2000-3000` | Random range (ms) for welcome-page delay |
| `GHOST_REPLY_DELAY_MS` | `3000-6000` | Random range (ms) for ghost-reply delay |

Tests shorten `GHOST_WELCOME_DELAY_MS` and `GHOST_REPLY_DELAY_MS` to small values (e.g. `0-10`) to avoid slow test runs.

---

## Testing Strategy

### Unit tests (`*.test.ts`)

Colocated with the module they test. Pure functions, synchronous, no test infrastructure.
Examples:
- `shared/codec/pager-number.test.ts` — specific valid and invalid inputs to
  `parsePagerNumber` and `formatPagerNumber`; the ghost line and all-same-digit cases for
  `isReserved`.
- `shared/codebook/decoder.test.ts` — fixture payloads: `"8282"`, `"8282*1004"`,
  `"99999"` (no match), `"10102351004"` (longest-match scan).
- `app/audio.test.ts` — `getToneSchedule()` returns exactly three descriptors with
  frequencies ≈2800 Hz, durations ≈90 ms, gaps ≈70 ms, gain ≤ 0.2 (→ 3.4).
- `server/sweeper.test.ts` — specific `sent_at` and `last_seen` values on an in-memory
  SQLite; assert row counts.

### Property tests (`*.property.test.ts`)

Colocated with the module. All use **fast-check** with `{ numRuns: 200 }`. Failures print
seed and shrunk counterexample (enabled by fast-check's default verbose mode). Covers
P1–P15 above.

Tag format in test file comments:
`// Feature: ghost-pager, Property N: <property title>`

### Integration tests (`*.test.ts` in `server/`)

Use Fastify's `app.inject()` for HTTP routes and an in-process `ws` WebSocket client for
the WebSocket protocol. Each test creates a fresh in-memory SQLite (`':memory:'`). Covers:
- Registration (random and vanity), token issuance (1.8 [INT]).
- Send and inbox retrieval.
- Hello timeout: advance synthetic clock by 6 s, assert close code 4002 (3.2 [INT]).
- Security headers present on every response (8.1).
- IP rate limiting: inject 11 registration requests from same IP, assert 429 on 11th.
- Ghost scheduler: call `scheduleWelcome` with a spy `sendFn`; call `sendFn` directly
  without real timer; assert the welcome page is stored and pushed.

### E2E tests (`e2e/`)

Playwright with `webServer` that starts `dist/server/main.js` on a free port with:
- `TEST_SQLITE=:memory:` — fresh DB per test run.
- `RATE_REG_IP_PER_HOUR=1000` — relaxed rate limits so tests don't hit limits.
- `RATE_SEND_TOKEN_PER_10M=1000`, `RATE_SEND_IP_PER_10M=1000`.
- `PW_CHROMIUM_PATH` pointing to system Chrome.

Each E2E test opens **two browser contexts** in a single test (send on context A, receive
on context B). Covers the full judge walkthrough:
1. First visit → pager number assigned → no signup (→ 1.1 [E2E via F1]).
2. Ghost welcome page arrives within 5 s of first connect (→ 5.6 [E2E]).
3. "Open a second pager" → new window with `?slot=2`, pre-filled address book (→ 6.1–6.4 [E2E]).
4. Send `8282` from slot 2 → slot 1 receives with sound/vibration/backlight (→ F3 [E2E]).
5. Tap `8282` chip → codebook entry opens (→ 4.3 [E2E]).
6. PWA installability prompt visible (→ 7.5 [E2E]).
7. Keyboard-accessible keypad (→ 9.1 [E2E]).
8. Screen reader aria-live announcement on page receipt (→ 9.2 [E2E]).
9. Unknown recipient error on send (→ 2.7 [E2E]).
10. Destroy pager → UI returns to pre-power-on state (→ 8.12 [E2E]).
