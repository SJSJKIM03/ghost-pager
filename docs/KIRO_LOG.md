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
