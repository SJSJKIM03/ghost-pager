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
