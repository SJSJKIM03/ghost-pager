---
inclusion: always
---

# Ghost Pager 8282 — Tech

## Stack

| Layer | Choice | Version / Notes |
|---|---|---|
| Runtime | Node.js LTS | 22 |
| Language | TypeScript | strict mode, ES modules everywhere |
| Backend framework | Fastify | 5, with `@fastify/websocket` and `@fastify/static` |
| Database | `node:sqlite` `DatabaseSync` | built-in, no native add-ons to compile |
| Frontend build | Vite + vanilla TypeScript | plain CSS, no UI framework |
| Unit / property tests | Vitest + fast-check | — |
| E2E tests | Playwright | — |

---

## npm Scripts

| Script | What it runs |
|---|---|
| `dev` | Vite dev server with proxy for /api and /ws to Fastify started with tsx in watch mode |
| `build` | TypeScript type-check, Vite builds app/ into dist/app, esbuild bundles server/ into dist/server/main.js |
| `start` | Run `node dist/server/main.js` — serves the compiled server and dist/app as static files |
| `typecheck` | `tsc --noEmit` across all packages |
| `test` | Vitest: unit tests (`*.test.ts`) + property tests (`*.property.test.ts`) |
| `test:e2e` | Playwright E2E suite |

---

## Dependencies

### Runtime
- `fastify` — web framework
- `@fastify/websocket` — WebSocket support
- `@fastify/static` — serve static files (frontend build)

### Development
- `typescript` — type checker
- `vite` — frontend bundler
- `vitest` — test runner
- `fast-check` — property-based testing
- `@playwright/test` — E2E testing
- `esbuild` — server bundler (installed with Vite)
- `tsx` — run server in watch mode during dev
- `@types/node` — TypeScript types for Node.js

Any other dependency needs a one-line justification in the task notes; prefer Node built-ins (`node:crypto`, `node:sqlite`).

---

## Deployment Constraints

- **One container**, non-root user. SQLite file on a mounted volume.
- **Memory budget:** 256 MB.
- **Port:** `PORT` env variable, default `8080`.
- **Health check:** `GET /healthz` returns 200.
- **No native add-ons** (why: simplifies the Docker build; `node:sqlite` satisfies this).
- Production sits behind a TLS reverse proxy + Cloudflare. Client IP comes from `CF-Connecting-IP` / `X-Forwarded-For`.

---

## Security Rules

- **CSP and security headers** on every response.
- **No third-party scripts, CDNs, or trackers** (why: privacy promise to users; also eliminates supply-chain risk).
- **Token:** 256-bit random value. Only the SHA-256 hash is stored server-side. Never put the token in a URL (proxies log URLs); the client sends it in the **first WebSocket message**.
- **IP addresses** are never persisted. Rate-limit buckets live in memory only.
- **Rate limits** per device (token) and per IP, enforced in memory.
- **Payload** is digits + `*` + `#` only, max 20 characters (kills most abuse vectors).

---

## WebSocket Rules

- Server sends a **keep-alive ping every 25 s** (why: Cloudflare drops idle WebSockets after ~100 s).
- Client reconnects with **exponential backoff** on disconnect.
- Token sent in the **first message**, never in the WebSocket upgrade URL.

---

## Testing Conventions

- **Property-based tests** with fast-check for every pure function in `shared/`. File name: `*.property.test.ts`.
- **fast-check config:** at least 200 runs per property; failures must print the seed and the shrunk counterexample; never weaken a property just to make it pass — fix the code or ask.
- **Example / unit tests**: `*.test.ts`, colocated next to the code they test.
- **Playwright E2E**: two browser contexts in one test (send on context A, receive on context B). Set `PW_CHROMIUM_PATH` to use a system Chrome instead of downloading browsers (why: keeps CI images small and avoids Playwright browser downloads in constrained environments).

---

## Definition of Done (any task)

- `typecheck` exits clean.
- `test` and `test:e2e` are green.
- No console errors in the browser.
- No secrets in source or build output.
