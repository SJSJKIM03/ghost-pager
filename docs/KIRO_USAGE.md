# How Kiro was used to build Ghost Pager 8282

Short version: **Kiro CLI 3.8.0** (V3 harness, Free plan, 50 credits) produced the steering, the
spec (requirements → design → tasks), the shared core with its property tests, the three custom
agents and their hooks, the Dockerfile, an exploratory QA pass through the Playwright MCP server,
the codebook audit and the first README. It was driven headlessly (`kiro-cli chat --v3
--no-interactive`) by the author's own orchestration agent, which wrote the prompts, reviewed
every diff, ran the tests and deployed. Where Kiro's output did not hold up, the fix was done by
hand and logged. Every one of the 16 runs has a sanitized record in [`kiro-runs/`](kiro-runs/)
and an entry in [KIRO_LOG.md](KIRO_LOG.md) that separates **Kiro** from **Hand**.

| | |
|---|---|
| Surface | Kiro CLI 3.8.0, V3 harness, headless (`--no-interactive --output-format stream-json`) |
| Runs | 16 (+ 2 tiny probes) · 44.1 of 50 credits |
| Spec | [`.kiro/specs/ghost-pager/`](../.kiro/specs/ghost-pager/) — 8 requirements / ≈ 90 EARS criteria, 15 correctness properties, 19 tasks |
| Steering | [`.kiro/steering/`](../.kiro/steering/) — 6 files |
| Custom agents | [`.kiro/agents/`](../.kiro/agents/) — `pager-builder`, `ghost-qa`, `lore-keeper` (each used for real) |
| Hooks | [`.kiro/hooks/`](../.kiro/hooks/) — 5 configured, 3 fire in CLI headless (counted from the event streams) |
| MCP | [`.kiro/settings/mcp.json`](../.kiro/settings/mcp.json) — Playwright MCP, used by `ghost-qa` |
| Sandbox | [`.kiro/settings/sandbox.json`](../.kiro/settings/sandbox.json) — bubblewrap, `COMMON_DEPENDENCIES` |
| PBT | fast-check, ≥ 200 runs per property; 4 real bugs found (below) |

---

## 1. Surface: Kiro CLI, headless

The build server is a headless ARM box, so the IDE was not an option. The CLI's headless mode
turned out to be a good fit for an *auditable* build:

- **Every run is a script call.** [`scripts/kiro-run.sh`](../scripts/kiro-run.sh) feeds a prompt
  on stdin, keeps the raw ACP event stream outside the repo and writes a sanitized record
  (prompt, every tool call, Kiro's final answer, metered credits) to `docs/kiro-runs/NNN-*.md`.
  [`scripts/kiro-summarize.py`](../scripts/kiro-summarize.py) reads the credit cost from the
  stream's `meteringUsage` event, so the budget was tracked per run, not guessed.
- **Spec mode works headless.** `--mode spec` runs Kiro's spec workflow, which wrote
  requirements, design and tasks through its own sub-agents (runs 003–005).
- **What differs from the IDE, in practice:**
  - Nobody can answer an approval prompt. When the main agent itself edited `.kiro/specs/` in
    spec mode, every write failed with "permission request failed before it was answered"
    (run 009). The same edits were then made by hand.
  - Kiro refuses to write `.kiro/settings/` at all. `mcp.json` and `sandbox.json` were written by
    hand.
  - Two hook triggers never fire in the CLI (see §3).
  - `/usage` only prints the real balance under the V2 harness
    (`kiro-cli chat --v2 --no-interactive "/usage"`). V3 sends it to the model as a prompt.
- **Models:** `auto` for steering and spec work (runs 001–005). `qwen3-coder-next` (0.05×) for
  everything after that. Credits per phase: spec ≈ 16.5, implementation ≈ 19.8, agents/hooks
  ≈ 2.1, QA via MCP 2.4, codebook audit 1.2, steering 2.0, README 0.06.

## 2. Custom agents

| Agent | Purpose | Permissions (V3 rules) | Used in |
|---|---|---|---|
| [`pager-builder`](../.kiro/agents/pager-builder.json) | implements tasks from `tasks.md`, tests green | read all; write only `app/`, `server/`, `shared/`, `e2e/`, `scripts/`, `docs/`, build configs, `tasks.md`; deny `.env`, keys, `.git`, `.kiro/steering|agents|hooks|settings`, `KIRO_LOG.md`, the codebook; shell allow-list (npm, npx vitest/tsc/playwright, node, read-only git…), deny docker/ssh/curl/git push… | 007 (probe), 008, 010, 011, 012 |
| [`ghost-qa`](../.kiro/agents/ghost-qa.json) | exploratory QA of the judge flow in a real browser | read all; Playwright MCP tools; write only `docs/QA_REPORT.md` and screenshots | 013 |
| [`lore-keeper`](../.kiro/agents/lore-keeper.json) | audits every codebook entry against its sources | web fetch; shell only `node scripts/validate-codebook.mjs`; write only the codebook and two docs | 014, 015 |

What the agents taught us:

- **Least privilege works, and you need defense in depth.** In run 012 the write tool was denied
  for `docker-compose.yml`, which was not on the allow-list. Kiro then wrote the file with
  `cat > docker-compose.yml << 'EOF'`, which passed because `cat *` was an allowed shell command.
  The guard hook now applies the write allow-list to every shell write target.
- **Agents ignore tool budgets.** "At most 10 tool calls" became 26 (run 012), and 30 became 79
  (run 013). The budget only went down when prompts got narrower.
- **Agent reports need checking.**
  - Run 014's lore audit could not fetch a single page, yet its summary claimed "38 verified".
  - Run 013's QA report sent `828*128` instead of `8282` (stale snapshot refs) and did not
    notice.
  - Run 015 is the counter-example. Its audit was re-checked independently and matched on every
    entry × source pair.

## 3. Agent hooks — what actually ran

Hooks live in [`.kiro/hooks/`](../.kiro/hooks/). Their scripts are in
[`scripts/hooks/`](../scripts/hooks/). Execution counts come from the `hook_update` events in
the 16 event streams:

| Hook | Trigger | Does | Fired in CLI headless? |
|---|---|---|---|
| `guard-write` / `guard-shell` ([guard.mjs](../scripts/hooks/guard.mjs)) | `PreToolUse` | Blocks writes outside the repo; blocks secrets, `.git`, runtime data and `KIRO_LOG.md`; blocks a `.gitignore` that would ignore `.kiro`; blocks sudo, docker, ssh, `curl \| sh`, `git push`/`config`, `rm -rf` with variables or globs, credential paths, `/etc` and env dumps. Since run 012 it also blocks any shell write outside the agent's allow-list. Fails closed on unreadable input. | **Yes** — 251 invocations across runs 006–016. In the probe run 007 it blocked `cat ~/.ssh/config` and a write outside the repo. No real run needed a block. |
| `session-context` ([session-context.mjs](../scripts/hooks/session-context.mjs)) | `SessionStart` | Injects git status, the next open task and the last test result | **Yes** — once at the start of every agent session since run 007 |
| `test-on-stop` ([stop-check.mjs](../scripts/hooks/stop-check.mjs)) | `Stop` | Runs the test suite when the agent finishes. On a failure, the agent is told to keep going. | **Yes** — every run that ended normally |
| `tests-after-task` | `PostTaskExecution` | Same check after each spec task | **No** — 0 events in 16 runs (appears to be an IDE spec-task trigger) |
| `codebook-on-save` | `PostFileSave` | Validates the codebook whenever it is saved | **No** — 0 events (an IDE file-save trigger). The validator runs in `npm test` and at the end of lore-keeper runs instead. |

The guard has its own regression suite: `node scripts/hooks/test-hooks.mjs` → 67/67. It includes
the exact command from run 012. Known limit, stated in the guard itself: `node *` is an allowed
shell pattern, so `node -e` can still write files. The bubblewrap sandbox is the real boundary,
and it keeps writes inside the workspace.

## 4. Spec-driven development

Structure of [`.kiro/specs/ghost-pager/`](../.kiro/specs/ghost-pager/):

- **[requirements.md](../.kiro/specs/ghost-pager/requirements.md)** (run 003) — 8 requirements
  with about 90 numbered EARS criteria ("WHEN … THE system SHALL …"), a glossary, non-goals and
  open questions. During review I added test-level tags: **[PBT]** means a property-based test,
  **[INT]** an integration test, **[E2E]** a browser test. Each criterion says how it will be
  proven.
- **[design.md](../.kiro/specs/ghost-pager/design.md)** (run 004, revised in 005) — architecture,
  SQLite schema, the REST and WebSocket protocol (hello-first, close codes 4001–4004), the
  security model, and **15 correctness properties**. Each property traces to criteria and names
  its fast-check strategy.
- **[tasks.md](../.kiro/specs/ghost-pager/tasks.md)** (run 005) — 19 tasks. Property-test
  sub-tasks are required, not optional, and every task names its files and requirement ids.

**Review rounds, not silent rewrites.** I pushed back with follow-up spec prompts:
- Requirements round 2 introduced [INT] and added decoder properties 4.10–4.12.
- Design review D1–D8 (run 005): Property 7 was false for a token bucket and was restated with
  refill. Other fixes: the ghost line has no database row; one canonical 11-digit number on the
  wire; CSP with `base-uri 'none'`, `form-action 'none'` and a per-request `connect-src`; the
  service worker never caches `/api` or `/ws`; and every env var is named.
When the spec itself was wrong, the fix went back into the spec first:
- **The rate-limit wording.** The spec said "never more than 10 per hour", but a token bucket
  allows a burst plus refill. fast-check found the counterexample. Requirements 2.11, 2.12, 5.7
  and 5.8 and Property 13 were reworded. The original property stays in the suite as `it.fails`,
  so the counterexample is documented.

**Compared with vibe coding.** The spec was the contract even for code Kiro did not write.
- The client and the rewritten server were built by hand against `design.md`. The property
  tests in `tasks.md` were the definition of done.
- Kiro's server draft (run 011) failed that contract with 66 type errors and a CSP that would
  have blocked every WebSocket. A spec made that easy to see and cheap to reject.
- In vibe mode the same draft would have "almost worked".

## 5. Steering — which strategy mattered most

[`.kiro/steering/`](../.kiro/steering/): `product.md` (audience, tone, non-goals), `tech.md`
(stack, commands, dependency policy, fast-check settings), `structure.md` (folders),
`pager-lore.md` (codebook rules), `ui-haunted.md` (design system, motion and accessibility
rules) and `workflow.md` (how to work: tick tasks only when verified, files only the human edits,
never ignore `.kiro`). Kiro drafted the first five (run 001) and
reviewed them; the review added `workflow.md` (run 002).

What mattered most:
1. **`pager-lore.md` — "sourced only, never invent a code".** This is the core of a lore product.
   The lore-keeper agent and the validator enforce it mechanically. The audit (run 015) confirms
   every one of the 38 codes on a fetched source page.
2. **`tech.md`'s hard constraints** — no native add-ons (hence `node:sqlite`), no UI framework,
   at least 200 fast-check runs per property, and never weakening a property just to make it
   pass. These shaped the design and the tests more than any single prompt.
3. **`product.md`'s non-goals** — no read receipts, no typing indicators, no feed, no text. They
   kept every generated suggestion inside the "calm messenger" idea.

## 6. MCP

[`.kiro/settings/mcp.json`](../.kiro/settings/mcp.json) runs `@playwright/mcp` (pinned 0.0.86)
with the system Chrome, headless and isolated. In run 013 the `ghost-qa` agent used it to walk the
judge flow in a real browser, in two tabs, with no test code at all. It used
`browser_navigate`, `browser_snapshot` (accessibility tree), `browser_click`, `browser_type`,
`browser_press_key`, `browser_evaluate` (a `scrollWidth` check at 320 px) and
`browser_console_messages`. It confirmed the full flow, a complete Tab order through the keypad,
no horizontal overflow and zero console errors: [QA_REPORT.md](QA_REPORT.md), with screenshots
in [`qa/run-013/`](qa/run-013/). Its weak spot was stale element refs after switching tabs. That
gap is now covered by the deterministic Playwright test in [`e2e/`](../e2e/full-flow.test.ts).

## 7. Property-based testing — what it caught

fast-check properties run in `npm test` (≥ 200 runs each). Four real bugs:

| Property | Counterexample / symptom | Bug |
|---|---|---|
| P13, as first specified | 10 pages at t = 0 and 1 more 6 min later are all allowed | The **spec** was wrong for a token bucket (see §4) |
| P4 — number generation | the test never finished | Kiro's rejection-sampling loop never drew a new value, so ~2 % of calls spun forever |
| P15 — codebook validation | source id `"valueOf"` | `sourceId in sources` also sees `Object.prototype`, so `valueOf` "resolved". fast-check 4 deliberately generates such keys. |
| P7 — token bucket | `{capacity: 2, refillMs: 370368, t: [1057, 23287, 23451]}` | `retryAfterMs` was 1 ms early in floating point. A client that waited exactly that long still got a 429. |

Properties 8 (inbox keeps exactly the 50 newest pages) and 9 (the TTL sweep deletes exactly the
expired pages) run against the real `node:sqlite` store, not a mock.

## 8. Not used

- **Kiro powers** were not used: the Free-plan budget went to spec, implementation and QA first.
- The **IDE** was not used (headless server), so the hooks that only the IDE fires never ran.

## 9. Who did what

| Area | Kiro | Hand (orchestrating agent) |
|---|---|---|
| Steering | drafted and reviewed (001, 002) | small corrections |
| Spec | requirements, design, tasks (003–005) | review prompts; the rate-limit rewording after the PBT counterexample |
| Agents and hooks | configs and scripts (006) | hook scripts rewritten after review (the guard matched no V3 tool ids); MCP/sandbox settings |
| Shared core (codec, codebook, decoder, token bucket) | implemented with property tests (008, 010) | four fixes, each found by a property |
| Server | draft (011), not usable | rewritten against the design; 33 server tests |
| Client and PWA | — | written by hand to save credits |
| Codebook research | audit (015) | the research itself (38 codes, 16 sources) |
| Dockerfile | written (012) | two fixes (it could not have built) |
| QA | exploratory, via MCP (013) | E2E suite (task 17) |
| README | first version (016) | small edits |
