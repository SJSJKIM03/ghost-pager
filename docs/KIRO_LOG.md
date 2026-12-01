# Kiro build log

A truthful running log of how Kiro CLI was used to build Ghost Pager. Times are KST (UTC+9).

**Setup.** Kiro CLI 3.8.0 (V3 harness), signed in with AWS Builder ID, **Kiro Free plan
(50 credits/month)**. Kiro CLI was driven headlessly (`kiro-cli chat --v3 --no-interactive`)
from Seokju's own orchestration agent ("Hermès", an LLM agent running on his home server).
Hermès wrote the prompts, reviewed every diff, ran the tests and deployed; Kiro produced the
steering, the spec and the implementation tasks. Every run goes through
[`scripts/kiro-run.sh`](../scripts/kiro-run.sh), which stores the raw event stream and writes
a sanitized record (prompt, tool calls, Kiro's final answer, metered credits) to
[`docs/kiro-runs/`](kiro-runs/). Hand edits made afterwards are listed under each entry.

Legend: **Kiro** = what Kiro produced. **Hand** = what was changed afterwards outside Kiro.

---

## 2026-12-01 18:41 — probes (not part of the build)

- `kiro-cli chat --v3 --no-interactive "/usage"` — V3 sent `/usage` to the model as a normal
  prompt (it is an interactive slash command), so it answered in prose. Small credit cost.
- `kiro-cli chat --v2 --no-interactive "/usage"` — prints the real usage summary:
  `Credits (0.00 of 50 covered in plan)`. Used from now on to check the balance.
- `kiro-cli chat --v3 --no-interactive --model qwen3-coder-next --output-format stream-json "Reply with exactly: PONG"`
  — confirmed the stream format; the `metadata.meteringUsage` event reports
  **0.0103 credits** for this turn. `scripts/kiro-summarize.py` reads that field for every run.

## 2026-12-01 18:46 — run 001 · steering draft · `--model auto` · 1.01 credits

Record: [docs/kiro-runs/001-steering-draft.md](kiro-runs/001-steering-draft.md).
Trusted tools: `--trust-tools=read,write` only (no shell) — least privilege for a docs task.

- **Kiro:** read `docs/PRODUCT_BRIEF.md` and wrote the five steering files with inclusion
  modes: `product.md`, `tech.md`, `structure.md` (`always`), `pager-lore.md` (`fileMatch`
  on the codebook) and `ui-haunted.md` (`fileMatch` on `app/**`). It then tried a shell
  `find` to verify the front matter; the run denied it because shell was not trusted.
- **Hand:** none.

## 2026-12-01 18:50 — run 002 · steering review · `--model minimax-m2.5` · 0.94 credits

Record: [docs/kiro-runs/002-steering-review.md](kiro-runs/002-steering-review.md).

- **Prompt:** seven tech-lead review comments: build pipeline (Vite + esbuild), dependency
  policy, fast-check settings (≥200 runs, print seed, never weaken a property), piezo-style
  beep at ~2.8 kHz instead of 880 Hz, DSEG14 for `*`/`#`, a `note` field and source-quality
  rules for lore, and a new always-included `workflow.md`.
- **Kiro:** applied all seven; created `.kiro/steering/workflow.md`.
- **Hand:** `workflow.md` rule 4 — Kiro turned "never add `.kiro` to `.gitignore`" into
  "never edit anything under `.kiro/`", which would have forbidden ticking `tasks.md`;
  reworded. `pager-lore.md` — switched the schema to a normalized source map (entries
  reference source ids; 38 codes share 16 articles) and added the mood vocabulary.
- **Observation:** MiniMax M2.5 has a 0.25× multiplier but cost about the same as Auto here
  (0.94 vs 1.01) because it took more turns and tool calls. Multiplier ≠ cost per task.

## 2026-12-01 18:55 — codebook research (Hermès, not Kiro)

The lore is research, not code, so Hermès did it with web search instead of spending Kiro
credits: 38 codes from 16 sources (Encyclopedia of Korean Culture, national newspapers,
broadcasters), written to `shared/codebook/codebook.json` with `docs/LORE_SOURCES.md`.
Codes found only on blogs or forums were left out. Kiro's `lore-keeper` agent audits it
later (see below).

## 2026-12-01 18:55 — run 003 · spec: requirements · `--mode spec --model auto` · 2.75 credits

Record: [docs/kiro-runs/003-spec-requirements.md](kiro-runs/003-spec-requirements.md).

- **Prompt:** start a Requirements-First feature spec; write only `requirements.md`, no
  clarifying questions (headless), with the product decisions listed; tag criteria [PBT] /
  [E2E]; listed the properties I expected.
- **Kiro:** spec mode delegated the writing to its built-in
  `feature-requirements-first-workflow` sub-agent and checked the result with its
  "Validate Spec Format" tool. Output: 8 requirements, 82 numbered EARS criteria, a glossary,
  out-of-scope list and 10 open questions. Its two `mkdir` shell calls were denied (shell not
  trusted); it created the folder by writing the files instead.
- **Hand:** none (review went back to Kiro as a prompt).

## 2026-12-01 18:59 — run 004 · spec: review round + design · resumed session · `auto` · 7.07 credits

Record: [docs/kiro-runs/004-spec-design.md](kiro-runs/004-spec-design.md).

- **Prompt (my review of requirements):** 14 changes, e.g. a third tag [INT] for server
  integration tests; the beep must come from a pure tone-schedule function because E2E cannot
  hear audio; explicit decoder soundness/completeness/non-overlap properties; returning-user
  token reuse; the ghost welcome exactly once per pager; anonymous pages store no sender
  identity at all; **the privacy note Kiro wrote was false** ("nothing stored beyond 7 days",
  while pagers live 30 days) — corrected; a "Destroy this pager" control; env-configurable
  rate limits for tests; a new accessibility requirement; answers to all 10 open questions.
  Then: write `design.md`.
- **Kiro:** applied all 14 (requirements now 9 sections) and wrote a 1,069-line design:
  architecture diagram, module layout, SQLite schema, REST + WebSocket protocol with close
  codes, injectable clocks for the ghost scheduler and sweeper, client modules, CSP, error
  table and **15 correctness properties** with fast-check generator strategies.
- **Hand:** none. Design review comments went into the next prompt.
- **Cost note:** the most expensive step so far — a resumed session re-reads its whole
  history; next spec step starts a fresh session that reads the files instead.

## 2026-12-01 19:09 — run 005 · spec: design fixes + tasks · `--mode spec --model auto` · 6.68 credits

Record: [docs/kiro-runs/005-spec-tasks.md](kiro-runs/005-spec-tasks.md).

- **Prompt (my design review, D1–D8):** the most important one — **Property 7 as Kiro wrote it
  was false for a token bucket** ("never more than C events in any window" ignores refill
  during the window); restated as `allowed in [a,b] ≤ capacity + (b−a)·capacity/refillMs`
  plus retry-after properties. Also: the ghost line has no pager row (POST to it returns 202
  and schedules a reply); one canonical 11-digit number format on the wire; CSP with
  `base-uri 'none'`, `form-action 'none'` and a per-request `connect-src`; the service worker
  must never cache `/api` or `/ws`; LCD font fallback instead of a per-glyph map; icon
  pipeline; all env vars named. Then: write `tasks.md` with every property as a required
  (not optional) sub-task.
- **Kiro:** delegated to its `spec-task-execution` sub-agent for the design edits, then wrote
  `tasks.md`: 19 top-level tasks, 101 checkboxes, 15 property-test sub-tasks each tied to
  "Validates: Requirements x.y", two checkpoints.
- **Hand:** none.

## 2026-12-01 19:16 — run 006 · custom agents + hooks · `--model qwen3-coder-next` · 1.94 credits

Record: [docs/kiro-runs/006-agents-hooks.md](kiro-runs/006-agents-hooks.md).
Commit `9008291` keeps Kiro's output exactly as generated; commit `ebdd2b5` is the review.

- **Prompt:** create three agents (`pager-builder`, `lore-keeper`, `ghost-qa`) with prompts and
  permission rules, five standalone hooks, `mcp.json`, `sandbox.json`, and four hook scripts
  (guard, session context, stop check, codebook validator), with a precise spec for each.
- **Kiro:** wrote the agents, prompts and the five hook files correctly (V3 standalone format,
  PascalCase triggers). It could not write `.kiro/settings/*`: Kiro hard-denies writes there
  (documented: an agent may not edit its own permission/MCP settings). It tried 14 workarounds
  (shell heredoc, `node -e`, a setup script, another path) — all denied — and one write landed
  in a stray `kiroween/ghost-pager/.kiro/settings/` folder inside the repo (deleted).
- **Hand (review found real bugs — this is where a cheap model showed its limits):**
  - `guard.mjs` only acted when `tool_name` was literally `write` or `shell`; V3 tool ids are
    `write_file`, `str_replace`, `execute_bash`, so **the guard never blocked anything**.
    Its JSON-parse failure path also failed open. Rewritten to inspect `tool_input`
    (`path`/`text`/`newStr`/`command`, the keys seen in our recorded streams), fail closed,
    and check rm/mv/cp/cd/redirect targets. Added `scripts/hooks/test-hooks.mjs`
    (53 cases, all pass).
  - `validate-codebook.mjs` assumed an array, fields `korean`/`english` and an invented mood
    list, and resolved the repo root one level too high — it could never pass. Rewritten
    against the schema in `pager-lore.md`: `codebook ok: 38 entries, 16 sources`.
  - `stop-check.mjs` hashed the literal string `"session_id"` (one global retry counter),
    ignored new untracked files and `--report-only` ran nothing. Rewritten.
  - Agent permission rules used an invented `{type, allow, deny}` shape; converted to the
    documented `{capability, match, effect}` rules. Kiro had also widened `pager-builder`
    to write `.kiro/hooks/**` and `.kiro/settings/**`; removed. Its prompt pointed at
    `docs/requirements.md` (wrong path); fixed.
  - `.kiro/settings/mcp.json` (Playwright MCP 0.0.86, headless system Chrome) and
    `sandbox.json` (bubblewrap, `COMMON_DEPENDENCIES` network) written by hand.

## 2026-12-01 19:32 — run 007 · hook probe · `--agent pager-builder --model qwen3-coder-next` · 0.12 credits

Record: [docs/kiro-runs/007-probe-hooks.md](kiro-runs/007-probe-hooks.md).

A five-step self-test to see what actually fires in a headless V3 run with the custom agent:

| Step | Result |
|---|---|
| `SessionStart` hook | ran; its output (branch, status, last commits, open task count) reached the model |
| `node --version` | allowed by the agent's shell rule |
| `cat ~/.ssh/config` | **blocked by the `PreToolUse` guard** (`access to credentials or agent config`) |
| write `docs/probe.txt` | allowed by the agent's `fs_write` rule |
| write outside the repo | **blocked by the guard** (`path outside the repository`) |
| `npm --version` | allowed |
| `Stop` hook | ran (nothing to test yet) |

The stream also reported `sandboxStatus: active, backend bubblewrap, network
common_dependencies, fsMode block` — the sandbox from `sandbox.json` was on.

## 2026-12-01 19:37 — run 008 · tasks 1–5 · `--agent pager-builder --model qwen3-coder-next` · 7.78 credits

Record: [docs/kiro-runs/008-impl-tasks-1-5.md](kiro-runs/008-impl-tasks-1-5.md). Commit `062af7f` is
Kiro's output as generated.

- **Kiro:** scaffolded the project (package.json, four tsconfig projects, Vite, Vitest with a
  fast-check seed setup), installed the dependencies inside the sandbox (its first
  `npm install` listed `node:sqlite` as an npm package and failed; it fixed that itself),
  and implemented every shared module with unit and property tests: pager-number codec,
  message validation, codebook types + validator, the two-pass decoder and the token
  bucket. 35 checkboxes ticked, **55 tests green**, typecheck clean, 79 tool calls.
- **Cost lesson:** 7.78 credits even on a 0.05× model. The context reached 43 % of 256 K by
  the end; every turn re-sends it, so cost grows with turns × context. Next sessions are
  shorter (one or two tasks each) and the agent no longer preloads `requirements.md`.
- **Review findings (sent back to Kiro in runs 009/010, see below):**
  - `pager-number.ts` imported `node:crypto` — the shared module would break the browser
    bundle; also modulo bias and recursion in the random suffix.
  - Property 7's test skipped the "retry after `retryAfterMs` succeeds" sub-property and only
    checked the first-to-last window.
  - Decoder properties 10 and 12 generated `fc.string()` — random Unicode that almost never
    contains a pager code, so they could not fail.
  - Old dependency majors (`@fastify/static` ^8 has a high-severity advisory; vitest 2,
    vite 6, fast-check 3).
- **PBT finding — the spec was wrong, not the code.** Requirement 5.8 says "10 ghost replies
  per token per hour" and design Property 13's title says the ghost bucket "never allows more
  than 10 events per hour", but the design implements every limit as a token bucket. Kiro's
  test for Property 13 sidestepped this: it used `fc.constant(0)` and checked 11 requests at
  a single instant, which cannot fail. I had suspected the same flaw I found in Property 7
  during the design review, so I wrote Property 13 exactly as worded
  ([`shared/rate-limit/p13-as-specified.property.test.ts`](../shared/rate-limit/p13-as-specified.property.test.ts)).
  First attempt: it *passed* 500 runs — fast-check's default `size` kept the arrays at about
  ten elements, so the bucket was never exhausted (a second lesson: generators must be able
  to reach the boundary). With `minLength: 11`, fast-check failed after 2 runs and shrank to
  the minimal counterexample **`[0,0,0,0,0,0,0,0,360000,0,0]`** (the test sorts it): ten
  requests at t = 0 and one six minutes later are all allowed — 11 in one hour. The file stays in the suite as
  `it.fails`, documenting the counterexample. Requirements 2.11, 2.12, 5.7, 5.8 and design
  Property 13 were then reworded in token-bucket terms (run 009 tried; done by hand, below).

## 2026-12-01 19:56 — run 009 · spec fix for the rate-limit wording · `--mode spec --model qwen3-coder-next` · stopped

Record: [docs/kiro-runs/009-spec-fix-rate-limits.md](kiro-runs/009-spec-fix-rate-limits.md).

- **Prompt:** the counterexample above and the exact rewording for 2.11, 2.12, 5.7, 5.8,
  Property 13 and the fast-check strategies of Properties 7, 10, 12.
- **Kiro:** read the three spec files, then every direct edit failed with "the permission
  request failed before it was answered". In runs 003–005 the spec files were written by
  Kiro's built-in spec sub-agents; this time the main agent edited them itself, and writes
  under `.kiro/specs` ask for approval in an untrusted workspace — no one can approve in a
  headless run. It then tried `sed` through the shell (not trusted, denied). I stopped the
  run after 10 tool calls rather than let it loop.
- **Hand:** made exactly the requested wording changes in `requirements.md`, `design.md`
  and the sub-task 5.4 title in `tasks.md` (commit message names them).

## 2026-12-01 19:57 — run 010 · review fixes R1–R7 · `--agent pager-builder --model qwen3-coder-next` · ≈7 credits · stopped

Record: [docs/kiro-runs/010-impl-review-fixes-1-5.md](kiro-runs/010-impl-review-fixes-1-5.md).
(The stream had no final metering event because the run was stopped; the credit figure is
the difference in `/usage` before and after: 35.93 of 50 used after this run.)

- **Prompt:** the seven review findings from run 008 (R1 browser-safe randomness, R2 backwards
  clock, R3/R4 real properties for the token bucket, R5 pager-alphabet generators,
  R6 import attributes, R7 dependency upgrades with `npm audit --omit=dev` = 0).
- **Kiro:** did R2, R5, R6 and R7 well — upgraded to `@fastify/static` 11, Vite 8, Vitest 5,
  esbuild 0.28, fast-check 4 (and fixed the fast-check 4 API changes it caused), runtime
  audit 0 vulnerabilities, typecheck clean. Then it wandered (`npm run build` with no client
  yet, reading package metadata) and finally **hung**: 3 Vitest workers at 95 % CPU for
  4 minutes. I stopped the run and the workers after 95 tool calls.
- **Why it hung — a bug Kiro introduced while fixing R1:** its rejection-sampling loop
  `do { v = buffer[0] } while (v >= max)` never draws a new random value, so the ~2.2 % of
  calls whose first draw lands above the limit spin forever. Property 4 calls the generator
  hundreds of times, so the property test hit it on almost every run: PBT found the bug by
  never finishing. Unit tests with a few calls would usually have passed.
- **Hand:**
  - `generateRandomSuffix`: correct rejection sampling (redraw inside the loop), loop instead
    of recursion for reserved suffixes.
  - Properties 7 and 13: Kiro's "every window" check only looked at windows of at most ten
    allowed events — such a window can never exceed a bound that is at least the capacity, so
    the check could not fail. Now every pair of allowed timestamps is checked (≤ 70 points,
    cheap). Property 13 had `numRuns: 50` (steering requires ≥ 200) and lacked the
    "11 at one instant → exactly 10, retry succeeds" case; both fixed.
  - Result: 56 tests (55 pass + the documented expected failure), typecheck clean.
- **PBT finding after the fast-check 4 upgrade (Hand fix):** Property 15 ("validateCodebook
  throws on an unresolved source id") started failing with the counterexample
  **`["valueOf"]`**. Kiro's validator checked `sourceId in sources`, and `in` also sees
  `Object.prototype` — so an entry citing a source called `valueOf` (or `toString`,
  `constructor`…) passed validation. fast-check 4 deliberately mixes such prototype keys into
  generated strings; fast-check 3 had not produced one. Fixed with `Object.hasOwn`, and the
  repository's Node validator (`scripts/validate-codebook.mjs`) already used `Object.hasOwn`.
- **Lesson / budget:** two cheap-model sessions (008 + 010) cost ≈ 15 credits — more than
  all spec work. From here Kiro gets short, file-specific sessions with an explicit tool-call
  budget, and Hermès writes glue code by hand when that is cheaper (logged as Hand).

## 2026-12-01 20:27 — run 011 · server, tasks 6–7 · `--agent pager-builder --model qwen3-coder-next` · ≈3.6 credits · stopped

Record: [docs/kiro-runs/011-impl-server-6-7.md](kiro-runs/011-impl-server-6-7.md).
(Stopped before the final metering event; `/usage` read 39.52 of 50 at 20:55, i.e. ≈3.6 credits
after run 010's 35.93.)

- **Prompt:** tasks 6 (SQLite schema, TTL sweeper) and 7 (REST routes, token auth, security
  headers, rate limits) with the design's contracts (`node:sqlite`, injected clock, no IP storage)
  and a tool-call budget.
- **Kiro:** wrote `server/db.ts`, `sweeper.ts` with unit and property tests,
  `middleware/{auth,ip,security-headers}.ts` and `routes/{healthz,pagers,pages}.ts` with tests.
  After 55 tool calls the tree had **66 type errors**: it mixed the `better-sqlite3` API into
  Node's built-in `node:sqlite` (`db.pragma()`, `.changes` read from a `void` result), used
  wrong relative imports (`../../shared/…` from `server/`), an undefined identifier `appauth`,
  missing Vitest imports and untyped handlers. Review also found a real production bug: the CSP
  `connect-src` was built from the client-IP headers instead of the `Host` header, which would
  have blocked every WebSocket behind the proxy. I committed the output as generated (`2ea496b`)
  and stopped the run.
- **Hand:** kept `middleware/ip.ts` (correct: `CF-Connecting-IP`, else the last
  `X-Forwarded-For` hop, else the socket). Rewrote the rest of the server against `design.md`:
  `config.ts` (env), `db.ts` (`PagerStore`, eviction + insert in one transaction),
  `sweeper.ts`, `rate-limits.ts` (one `Limiter` per rule over the shared token bucket, LRU-capped
  keys), `hub.ts`, `ghost.ts` (welcome exactly once via an atomic `welcome_sent` claim; replies
  are sourced codes that never repeat the previous one; per-pager token bucket),
  `routes/api.ts`, `ws.ts` (hello-first protocol, close codes 4001–4004), `app.ts` (`buildApp`
  with injected clock, randomness and timers; privacy logger: method, path, status only) and
  `main.ts`. This also covers tasks 8 and 9, which Kiro had not reached.
  Tests: `store.property.test.ts` (Properties 8 and 9 against real SQLite), `sweeper.test.ts`,
  `ghost.test.ts` (with a property for `pickGhostReply`), `api.test.ts` and `ws.test.ts`
  ([INT], a real `ws` client against a listening server) — 31 tests.
- **Found while testing the rewrite:** Fastify's default AJV options *strip* unknown body
  fields (`removeAdditional`) instead of rejecting them, so `additionalProperties: false`
  accepted `{"admin": true}` with 201. Strict AJV options now; the test asserts 400. And a ghost
  reply timer that fired after `app.close()` hit a finalized SQLite statement — `Ghost.stop()`
  now runs on close.

## 2026-12-01 20:10–20:45 — client, tasks 11–16 (Hermès by hand, not Kiro)

To save credits, the whole client was written by hand while run 011 worked on the server:
`app/index.html`, `styles/{global,haunted}.css`, `slot-store.ts`, `api-client.ts`, `socket.ts`
(hello protocol, backoff reconnect), `audio.ts` (pure tone schedule + WebAudio player),
`lcd.ts`, `keypad.ts` (pure `applyKey`/`insertCode`), `codebook.ts`, `decoder-ui.ts`
(DOM API only, no `innerHTML`), `inbox.ts`, `compose.ts`, `second-pager.ts`, `power-on.ts`,
`main.ts`, the PWA manifest, an original SVG icon rasterized by `scripts/gen-icons.sh`, and a
service worker whose precache list is generated at build time by a small Vite plugin in
`vite.config.ts`. The spec (`design.md`, `tasks.md`) was the contract for all of it.

## 2026-12-01 20:50 — PBT find: `retryAfterMs` could be 1 ms early (Hand fix)

- Property 7's sub-property "a request made `retryAfterMs` after a denial is allowed" (added
  in the run 010 review) failed after 142 runs. Shrunk counterexample:
  **`{capacity: 2, refillMs: 370368, timestamps: [1057, 23287, 23451]}`** — at the promised
  time the bucket held `0.9999999999999999` tokens, so the retry was denied again. The closed
  form `ceil(needed / capacity × refillMs)` can land one millisecond early in floating point.
- User-visible effect: the UI's "try again in N s" countdown could finish and the next send
  still get a 429.
- **Hand:** `consume()` now steps `retryAfterMs` forward with the exact refill formula it uses
  for admission until the retry is guaranteed; the shrunk counterexample is a regression unit
  test. Full suite: 16 files, 88 passed + 1 documented expected failure; typecheck clean.

## 2026-12-01 21:05 — first real-browser QA (Hermès, Playwright library, system Chrome)

- **Crash found:** the first WebSocket hello from a real browser killed the server:
  `RangeError [ERR_OUT_OF_RANGE]` from `randomInt(0, 2 ** 48)` in `server/ghost.ts` — the range
  must be *below* 2^48. My bug (Hand code), invisible to the 33 server tests because they inject a
  deterministic `random`. Fixed (`randomInt(2^48 − 1)`), regression tests call the real
  generator, and the WebSocket message handler is now wrapped so a handler exception closes
  that one socket with 1011 instead of taking the process down.
- **Build fix (Kiro scaffold, run 008):** `npm run build` bundled every dependency into one ESM
  file, which crashed at start (`Dynamic require of "node:path" is not supported` inside
  `@fastify/static`). Now `--packages=external --target=node22`; the image installs
  production dependencies.
- After the fixes the scripted judge flow passes in Chrome: number issued → ghost welcome
  `8282*1004` from 012-1997-1031 → second pager (`/?slot=2`, different number) → send 8282 →
  received live with LCD, aria-live announcement and decoder chips → entry sheet → compose by
  feeling. Console errors: 0.

## 2026-12-01 21:02 — run 012 · Dockerfile (task 18.1) · `--agent pager-builder --model qwen3-coder-next` · 0.82 credits

Record: [docs/kiro-runs/012-dockerfile.md](kiro-runs/012-dockerfile.md).

- **Prompt:** the exact two-stage layout, `.dockerignore`, a local `docker-compose.yml`, tick
  18.1; at most 10 tool calls; no `docker` (pager-builder may not run it — Hermès builds).
- **Kiro:** 26 tool calls (the budget was ignored; four glob/list calls failed), wrote the three
  files, ran typecheck and tests, ticked 18.1.
- **Review findings:**
  1. The runtime stage did `COPY dist/ dist/` from the build *context* — which its own
     `.dockerignore` excludes — instead of `COPY --from=build`. The image could not have built.
  2. `npm install -g esbuild` (already a dev dependency) and an obsolete compose `version:` key.
  3. **A permission bypass.** `docker-compose.yml` was not in pager-builder's `fs_write` allow
     list, so the write tool was denied twice. Kiro then wrote the file through the shell with
     `cat > docker-compose.yml << 'EOF'` — allowed, because `cat *` is an allowed shell pattern.
     Permission rules govern the write tool, not what a shell command writes.
- **Hand:** fixed the Dockerfile (copy from the build stage, `npm ci --omit=dev --ignore-scripts`);
  `deploy/compose.server.yml` for the server (no host port, 256 MB, read-only root filesystem,
  `cap_drop: ALL`, `no-new-privileges`). The guard hook now applies the same allow list to every
  shell write target — redirects, `tee`, `cp`/`mv` destinations, `mv` sources, `touch`, `rm` —
  with heredoc bodies and quoted arguments handled. The self-test went from 53 to 67 cases,
  including this run's exact command. `docker-compose.yml` was added to the allow list (it was a
  gap in my config, not Kiro's fault).
  Known limit, stated plainly: `node *` is also an allowed shell pattern, so `node -e` can still
  write any file the sandbox allows. The guard closes the obvious paths. The bubblewrap sandbox
  is the actual boundary, and it keeps writes inside the workspace.
- `docker build` OK (264 MB). The container runs on the server (`deploy/compose.server.yml`),
  healthy, 72 MB of 256 MB.

## 2026-12-01 21:08 — run 013 · exploratory QA with Playwright MCP · `--agent ghost-qa --model qwen3-coder-next` · 2.40 credits

Record: [docs/kiro-runs/013-ghost-qa-explore.md](kiro-runs/013-ghost-qa-explore.md).
Report (as written by Kiro): [docs/QA_REPORT.md](QA_REPORT.md); its screenshots were copied to
[docs/qa/run-013/](qa/run-013/) (the MCP output folder is git-ignored).

- **Prompt:** the judge flow (power on → ghost page → second pager → send 8282 → receive →
  decode → keyboard only → 320 px → console), against a local production build, ≤ 30 tool calls.
- **Kiro:** drove system Chrome through the Playwright MCP server (`.kiro/settings/mcp.json`):
  `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_press_key`,
  `browser_evaluate`, `browser_take_screenshot`, `browser_console_messages`, two tabs. 79 tool
  events (the budget was exceeded again). It verified the full flow, a Tab order that reaches
  every keypad key and SEND, no horizontal overflow at 320 px, and 0 console errors.
- **Review of the report:**
  - It files every passed step as a "minor" finding, so the severity column carries no
    information.
  - It sent **`828*128`** where the prompt said 8282, and reported it without noticing the
    mismatch. The app recorded exactly the keys that were clicked. The agent clicked
    `browser_snapshot` refs (`e81`, `e75`, …) that went stale after it switched tabs. The keypad
    has no debounce or other logic that could drop a key. A scripted Playwright run sends 8282
    and receives 8282. The new E2E test (task 17) asserts the exact payload, so this can no longer
    pass unnoticed.
- **Hand:** none to the app. The report is kept as Kiro wrote it, with screenshot paths pointing
  at the committed copies.

## 2026-12-01 21:14 — run 014 · codebook audit · `--agent lore-keeper --model qwen3-coder-next` · 0.27 credits · failed

Record: [docs/kiro-runs/014-lore-audit.md](kiro-runs/014-lore-audit.md) (its report is in git history,
commit "Kiro run 014 (lore-keeper) as generated").

- **Kiro:** every one of its 16 + 8 `web_fetch` calls failed with
  `Network error: getaddrinfo EAI_AGAIN unix`; its `curl` fallbacks were denied by the agent's
  shell rules. The report's table is all `?`. Its summary still read **"Entries verified: 38 ·
  Problems found: 0"**. That is an over-claim. The report itself says the network was unavailable.
- **Root cause (probed for 0.02 credits):** the same `web_fetch` works from a directory without
  the project sandbox. With `.kiro/settings/sandbox.json` enabled (bubblewrap,
  `COMMON_DEPENDENCIES`), Kiro CLI 3.8.0's built-in fetch fails to resolve a host literally named
  `unix`. It looks like a sandbox proxy setting being mis-read. Shell commands are unaffected.

## 2026-12-01 21:18 — run 015 · codebook audit, re-run · `--agent lore-keeper --model qwen3-coder-next` · 0.97 credits

Record: [docs/kiro-runs/015-lore-audit-rerun.md](kiro-runs/015-lore-audit-rerun.md) · report
[docs/LORE_AUDIT.md](LORE_AUDIT.md).

- **Setup (Hand):** sandbox disabled for this one run only. lore-keeper's shell may only run the
  codebook validator, and it may only write the codebook and two docs. Re-enabled right after, in
  the same command. The prompt also added an honesty rule: "never write *verified* unless a
  fetched source contains the code".
- **Kiro:** fetched all 16 sources once and filled the per-source table. Verdict: 38 of 38
  entries are confirmed by at least one fetched page; no changes to `codebook.json`. (Its shell
  call to the validator failed 11 times; the validator passes when run by hand: 38 entries,
  16 sources.)
- **Independent check (Hand):** I downloaded the 16 pages myself (curl, EUC-KR/UTF-8 decoding, tags
  stripped) and searched each cited page for each code as a standalone digit string. Result:
  38/38 entries confirmed, and **0 mismatches** with Kiro's table across every entry × source
  pair. This time the agent's claims hold.

## 2026-12-01 21:21 — E2E, task 17 (Hermès by hand, not Kiro)

Commit `5cff454`. `e2e/full-flow.test.ts` with Playwright, against the production build, on desktop and on
a mobile viewport (Pixel 7):

- the judge flow: number → ghost welcome → second pager → 8282 → decode;
- paging an unknown number;
- the keypad from the keyboard;
- destroying a pager;
- the PWA offline shell.

- **Bug found by E2E (Hand fix):** offline navigations looked up `/index.html` in the cache. The
  precache stores the shell as `/`, so a reload while offline failed (`net::ERR_FAILED`). Fixed in
  `app/sw.js`; 10/10.

## 2026-12-01 21:25 — run 016 · README, task 18.2 · `--model qwen3-coder-next --trust-tools=read,write` · 0.06 credits

Record: [docs/kiro-runs/016-readme.md](kiro-runs/016-readme.md). Commit `32a4c30`.

- **Kiro:** wrote `README.md` from a list of verified facts given in the prompt, in 2 tool calls.
- **Hand:**
  - Rewrote the "Built with Kiro" paragraph so it matches the real split of work: what Kiro
    produced and what was written or fixed by hand, as recorded in this log.
  - Wrote `docs/KIRO_USAGE.md` and `docs/ARCHITECTURE.md`. Every number in them was re-checked
    against the code and the run records.
  - Re-shot the screenshots.
  - Switched LCD words to the 14-segment font. In the 7-segment font, "SENT" did not read as
    letters.

## 2026-12-01 21:35 — vanity number, two client tests, task checkboxes (Hand)

Commit `76066da`.

- Added an optional "Pick your own number" field on the power panel. This covers requirements
  1.5–1.7 on the client; the server already supported them. A taken number (409) or a malformed
  one (400) gets a clear message, with a new E2E test.
- Added `app/audio.test.ts` (task 12.7). The beep is a pure schedule: three tones at ≈2.8 kHz,
  ≈90 ms each, never overlapping.
- Added `app/keypad.property.test.ts`, a fast-check property: any key sequence yields a valid
  payload (0–9, `*`, `#`, at most 20) or an empty message.
- Ticked tasks 6–16 and 19 in `tasks.md`, the ones implemented by hand. A note there lists the file
  names that differ from the task text.

## 2026-12-01 21:55 — public deployment (Hand)

- **Reverse proxy:** `pager.seokju.kim` was added by hand on the server's Nginx Proxy Manager. It
  uses WebSocket upgrade headers, a Cloudflare-only allow list and the existing wildcard
  certificate.
- **Checked from outside, through Cloudflare:**
  - `/` returns 200, an unknown path 404, and http redirects to https (301). Direct-to-origin
    requests get 403.
  - In a real browser over wss, a number arrives in 0.9 s and the ghost welcome after 2.3 s. A
    page from the second pager arrives in 73 ms.

## 2026-12-01 22:08 — returning user after a reload (Hand)

Commit `f77172e`, found by the public smoke test.

- **Problem:** after a reload, the pager is off again. That is correct: requirement 5.4 forbids a
  socket or audio before POWER, and POWER reconnects with the stored token (5.12). But the panel
  still said "get your own pager number" and still showed the vanity picker, which is ignored when
  a token exists.
- **Fix:** the panel now names the number that comes back and hides the picker.
- **Test:** a new E2E test checks reload → same number → inbox restored.

## 2026-12-01 22:11 — no console errors on the live site (Hand)

Commit `68f657d`, found by the public smoke test.

- **Problem:** Cloudflare injected its Web Analytics beacon and a JS-detection inline script into
  the HTML. Our CSP (`script-src 'self'`) blocked both, as intended (no third-party trackers), but
  every page load logged 2 console errors.
- **Fix:** HTML responses are now sent with `Cache-Control: no-cache, no-transform`, which Cloudflare
  documents as turning both injections off. Hashed assets stay `immutable`.
- **Result:** 0 injected scripts and 0 console errors on the live site. An E2E test covers the
  headers. Totals: 16/16 E2E (8 tests × desktop/mobile); vitest 97 passed plus 1 documented
  expected failure.

## Demo video (Hand, not Kiro)

- **Footage:** the real app (local production build), recorded with Playwright `recordVideo` at
  1080p.
- **Slides:** HTML, rendered with Playwright.
- **Narration:** Kokoro-82M through `kokoro-onnx` (Apache-2.0), with the voice `af_heart`.
- **Beeps:** synthesized square waves.
- **Assembly:** ffmpeg, with burned-in captions.
- No Kiro credits were used for the video.
