# Architecture

The full design, with traceability to every requirement, is the spec:
[`.kiro/specs/ghost-pager/design.md`](../.kiro/specs/ghost-pager/design.md). This page is the
one-screen summary.

```
 Browser (PWA)                                 one container: ghost-pager (Node 22)
 ┌───────────────────────────────┐            ┌──────────────────────────────────────────┐
 │ app/  Vite + TypeScript, CSS  │  HTTPS     │ Fastify                                  │
 │  LCD · keypad · inbox ·       │ ─────────► │  /api/*   REST  (JSON, 1 KB body limit)   │
 │  decoder · compose · sound    │            │  /ws      WebSocket hub (hello-first)     │
 │ slot store (localStorage)     │  WSS       │  /*       static PWA (dist/app)           │
 │ service worker: app shell     │ ◄────────► │ Ghost scheduler (012-1997-1031)           │
 └───────────────────────────────┘            │ Token-bucket limiters (memory only)       │
        ▲                                      │ TTL sweeper (60 s)                        │
        │ Cloudflare (proxied DNS, TLS)        │        │                                 │
        │  → Nginx Proxy Manager (TLS)         │        ▼                                 │
        └──────────────────────────────────────│ SQLite via node:sqlite  (/data volume)    │
                                               └──────────────────────────────────────────┘
 shared/  — used by both sides: number codec, message validation, codebook + decoder, token bucket
```

## Shared core (`shared/`)

| Module | What it guarantees (property-tested) |
|---|---|
| `codec/pager-number.ts` | `012-XXXX-XXXX` ⇄ 11 digits round-trips; random suffixes are uniform and never reserved (rejection sampling with `crypto.getRandomValues`) |
| `codec/message.ts` | a payload is 1–20 characters of `0-9 * #`, nothing else |
| `codebook/validate-codebook.ts` | every entry cites at least one existing source; folk entries are labeled |
| `codebook/decoder.ts` | finds the known codes inside a payload: longest match first, never overlapping |
| `rate-limit/token-bucket.ts` | in any window `[a, b]`, allowed ≤ capacity + (b − a)·capacity/refill; a retry after `retryAfterMs` is always allowed |

## Server (`server/`)

- `app.ts` — `buildApp()` wires everything. The clock, the randomness and the timers are
  injected, so tests are deterministic. It uses strict AJV (unknown fields are rejected, not
  stripped). The logger records only method, path and status: no bodies, tokens or IPs.
- `routes/api.ts`

  | Method | Path | Result |
  |---|---|---|
  | `POST` | `/api/pagers` `{vanity?}` | `201 {pagerNumber, token}` · `409` if the number is taken or reserved · `429` (per IP) |
  | `POST` | `/api/pages` `{to, payload, attachCallback?}` | `201` · `202` for the ghost line (nothing is stored) · `400` / `401` / `404` / `429` with `Retry-After` |
  | `GET` | `/api/inbox` | non-expired pages, newest first (≤ 50) |
  | `DELETE` | `/api/pagers/me` | `204` — the pager and all its pages are deleted, its sockets get `4004` |
  | `GET` | `/healthz` | `{ok: true}` |

- `ws.ts` — the token never appears in a URL. The first frame must be `{type:"hello", token}`
  within 5 s. The server replies `{type:"ready", pagerNumber, pages}` and from then on only
  pushes `{type:"page", …}`. Close codes: `4001` bad token, `4002` no hello, `4003` frame
  > 256 bytes, `4004` pager destroyed, `1011` internal error (one socket only, never the process).
- `ghost.ts` — the first connection of a new pager schedules `8282*1004` from 012-1997-1031
  after 2–3 s. This happens exactly once, through an atomic `welcome_sent` claim. Paging the
  ghost line schedules a reply after 3–6 s: a random sourced code, never the same as the last
  one, at most 10 per hour per pager.
- `db.ts` + `sweeper.ts` — two tables. Each inbox keeps at most 50 pages: the eviction and the
  insert run in one transaction. Every 60 s the sweeper deletes pages older than 7 days and
  pagers idle for 30 days.

```sql
pagers(id, pager_number UNIQUE, token_hash UNIQUE, created_at, last_seen, welcome_sent)
pages (id, pager_id → pagers ON DELETE CASCADE, payload, callback_number NULL, sent_at)
```

## Client (`app/`)

Vanilla TypeScript modules: `slot-store` (one localStorage namespace per `?slot=N`),
`api-client`, `socket` (hello protocol, reconnects with backoff, gives up on 4001/4004),
`power-on`, `lcd`, `keypad` (pure `applyKey`/`insertCode`), `audio` (a pure tone schedule + a
WebAudio player — no sound files), `inbox`, `decoder-ui` (DOM API only, never `innerHTML`),
`compose`, `second-pager`, `main`. Fonts are self-hosted DSEG7/DSEG14 (OFL). The service worker
precaches the app shell. The list is generated at build time by a small Vite plugin. It serves
navigations network-first with the cached shell as the offline fallback, and never touches
`/api`, `/ws` or `/healthz`.

## Security and privacy

- No accounts and no PII. The device keeps a 256-bit random token; the server stores only its
  SHA-256 hash.
- Client IPs (`CF-Connecting-IP`, else the last `X-Forwarded-For` hop, else the socket) live
  only in the in-memory rate limiters, capped LRU maps. They are never written or logged.
- Rate limits, all token buckets:
  - 10 new pagers per IP per hour
  - 20 pages per pager per 10 min
  - 60 pages per IP per 10 min
  - 10 ghost replies per pager per hour
- CSP:
  - `default-src 'none'`; `'self'` only for scripts, styles, fonts and images
  - `connect-src` names the request's own host for `ws:`/`wss:`
  - `frame-ancestors`, `base-uri` and `form-action` set to `'none'`
  - no `unsafe-inline`
- Other headers: `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a
  Permissions-Policy, and COOP.
- Container: non-root, read-only root filesystem, `cap_drop: ALL`, `no-new-privileges`, 256 MB,
  no published host port ([`deploy/compose.server.yml`](../deploy/compose.server.yml)).

## Tests

| Layer | Tool | Where |
|---|---|---|
| Unit + property (fast-check, ≥ 200 runs) | Vitest | `shared/**`, `server/*.test.ts` (Properties 8/9 against real SQLite), `app/audio.test.ts`, `app/keypad.property.test.ts` |
| Integration [INT] | Vitest + Fastify `inject` + a real `ws` client | `server/api.test.ts`, `server/ws.test.ts` |
| End to end [E2E] | Playwright (system Chrome), desktop + Pixel 7 | `e2e/full-flow.test.ts` |
| Exploratory | Kiro `ghost-qa` agent + Playwright MCP | `docs/QA_REPORT.md` |
