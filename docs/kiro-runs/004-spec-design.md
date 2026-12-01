# Kiro run 004 — spec-design

- **When (KST):** 2026-12-01 18:59:55 → 19:07:59 (8m 4s)
- **Command:** `kiro-cli chat --v3 --no-interactive --output-format stream-json --resume-id sess_18efc5fb-8575-4e19-8b73-2afc8afdfe7c --mode spec --model auto --trust-tools=read,write` (prompt on stdin)
- **Session:** `sess_18efc5fb-8575-4e19-8b73-2afc8afdfe7c`
- **Model (reported):** `auto`
- **Mode (reported):** `spec`
- **Metered credits:** 7.067
- **Exit code / status:** 0 / success

## Prompt

```text
Tech-lead review of requirements.md: good structure and traceability. Apply the changes below to requirements.md, then write design.md, then stop so I can review the design. Still no clarifying questions; answers to your open questions are included here.

A. Requirement changes
1. Add a third verification tag [INT] for server integration tests (Fastify inject / a real ws client against an in-process server). Use it instead of [PBT] on 3.2 (hello timeout) and 1.8 (token issued once), and instead of [E2E] on 3.4: the beep must come from a pure function that returns the tone schedule (frequency, start, duration, gain), which gets a unit test; E2E cannot hear audio.
2. 4.7 is a structural rule, not a property: drop its [PBT] tag.
3. Decoder: add explicit properties: 4.10 soundness — every reported match's code equals the substring of the payload at the reported position [PBT]; 4.11 completeness — for any list of codebook codes joined with "*", the decoder reports exactly those codes in order [PBT]; 4.12 matches never overlap and are reported left to right [PBT].
4. 5.3 fonts: the LCD uses DSEG7 Classic Bold for digits, falling back to DSEG14 Classic Bold for "*" (DSEG7 has no "*") and to the UI monospace font for "#" (neither DSEG font has "#"; I checked the cmaps). Both WOFF2 files and the OFL license are already in app/public/fonts/. No subsetting needed (5-6 KB each).
5. 5.4/5.5 returning users: add 5.12 — WHEN the slot already holds a token, POWER reconnects with that token instead of registering a new pager; IF the server rejects the token (pager expired), THEN the client clears the slot and registers anew.
6. 5.6 ghost welcome: exactly once per pager (a stored flag), not per connection. If the pager is not connected when the welcome fires, the page simply waits in the inbox.
7. 5.7/5.8 ghost replies: choose uniformly from sourced entries, never repeating the previous reply to that pager; the reply's callback is the ghost line. Raise the limit to 10 ghost replies per token per hour (judges will play with it); beyond that the ghost stays silent.
8. Add 3.16 — WHEN a client authenticates (WebSocket hello or GET of the inbox), THE System SHALL return the stored, non-expired inbox newest first, so pages sent while offline are not lost.
9. Anonymous pages: WHEN "attach my number" is off, THE System SHALL NOT store the sender's identity with the page at all (rate limiting is in memory only). The recipient then cannot page back, and the UI says "No callback number".
10. 3.11 inactivity: activity = any authenticated API call or WebSocket hello; each updates last_seen.
11. 8.10 privacy note: the current text is false (pagers live up to 30 days of inactivity). Use: "No accounts · digits only · pages vanish after 7 days · no trackers". Add 8.12 — THE Client SHALL offer "Destroy this pager", which deletes the pager and all its pages on the server and clears the slot.
12. Rate limits must be configurable through environment variables (tests and the demo recording register many pagers from one IP); production defaults stay as written, except ghost replies (10/hour).
13. Add Requirement 9: Accessibility — 9.1 every keypad key is a real button reachable by Tab; physical keys 0-9, *, # type, Backspace deletes, Enter sends; 9.2 an aria-live="polite" region announces each new page as "New page from <number or 'unknown'>: <message> — <decoded meanings>"; 9.3 visible :focus-visible ring on every control; 9.4 WCAG AA contrast for text and LCD digits; 9.5 every icon-only control has an accessible name. Tag the keyboard and announcement criteria [E2E].
14. Answer your open questions inside the document (remove the section or mark each item resolved): random numbers retry on unique-constraint conflict up to 20 times; vanity claim is a single INSERT that fails on the UNIQUE constraint (no race); "next free slot" = lowest N >= 2 without a stored token; the opener writes the new slot's address book in localStorage before opening the window (no number in the URL needed); WebSocket close codes: 4001 bad token, 4002 hello timeout, 4003 message too large, 4004 pager destroyed; E2E starts the built server on a free port with a temporary SQLite file and relaxed rate limits through Playwright's webServer option.

B. design.md (requirements-first design, traceable to criterion numbers)
Cover: architecture overview with a mermaid diagram (one Fastify process: REST /api, WebSocket /ws, static app, SQLite, in-memory hub, ghost scheduler, TTL sweeper); module layout per structure.md; the shared pure modules (pager-number, message, decoder, codebook types + validateCodebook, rate-limit token bucket as a pure state transition with an injected clock, inbox policy); the SQLite schema (pagers, pages; ON DELETE CASCADE; indexes); the REST API (method, path, auth via "Authorization: Bearer <token>", request/response JSON, status codes); the WebSocket protocol (hello/ready/page/error messages, ping, close codes); the ghost and sweeper scheduling with an injectable clock and timers so tests are deterministic; client architecture (slot-scoped storage, api client, socket with backoff + jitter, audio from the pure tone schedule, LCD renderer with scrolling, keypad, decoder chips + entry sheet, compose by feeling, inbox, power-on ritual, service worker strategy, manifest and icons); security headers with the exact CSP; error handling; and a "Correctness properties" section listing each property P1..Pn as a universally quantified statement, the criterion it validates, and the generator strategy you would use with fast-check. End with the testing strategy (unit / property / integration / E2E split and how each runs).
```

## Tool calls (18)

| # | tool | kind | target | status |
|---|------|------|--------|--------|
| 1 | Read File | read | <repo>/.kiro/specs/ghost-pager/requirements.md | completed |
| 2 | Read File | read | <repo>/.kiro/steering/tech.md | completed |
| 3 | Sub-agent: feature-requirements-first-workflow |  | {"name": "feature-requirements-first-workflow", "prompt": "Update the existing requirements document at .kiro/specs/gho… | completed |
| 4 | Update Session Information |  | {"title": "Update ghost-pager requirements.md", "description": "Applying 18 specified changes to the existing requireme… | completed |
| 5 | Write File | edit | <repo>/.kiro/specs/ghost-pager/requirements.md | completed |
| 6 | Validate Spec Format |  | {"filePath": "<repo>/.kiro/specs/ghost-pager/requirements.md"} | completed |
| 7 | Validate Spec Format |  | {"filePath": "<repo>/.kiro/specs/ghost-pager/requirements.md"} | completed |
| 8 | Sub-agent: feature-requirements-first-workflow |  | {"name": "feature-requirements-first-workflow", "prompt": "Write design.md for the ghost-pager feature. The spec direct… | completed |
| 9 | Update Session Information |  | {"title": "Ghost Pager design.md creation", "description": "Writing the complete design document for the ghost-pager fe… | completed |
| 10 | Read File | read | <repo>/shared/codebook/codebook.json | completed |
| 11 | List Directory | search | {"path": "<repo>/.kiro/specs/ghost-pager", "explanation": null, "depth": null} | completed |
| 12 | Prework |  | {"featureName": "ghost-pager", "preworkAnalysis": "1.1 WHEN a client requests pager registration, THE System SHALL issu… | completed |
| 13 | Write File | edit | <repo>/.kiro/specs/ghost-pager/design.md | completed |
| 14 | Validate Spec Format |  | {"filePath": "<repo>/.kiro/specs/ghost-pager/design.md"} | completed |
| 15 | Replace in File | edit | <repo>/.kiro/specs/ghost-pager/design.md | completed |
| 16 | Replace in File | edit | <repo>/.kiro/specs/ghost-pager/design.md | completed |
| 17 | Validate Spec Format |  | {"filePath": "<repo>/.kiro/specs/ghost-pager/design.md"} | completed |
| 18 | Validate Spec Format |  | {"filePath": "<repo>/.kiro/specs/ghost-pager/design.md"} | completed |

## Final response from Kiro

Let me read the current requirements document carefully before making changes.
Good — I have everything I need. I'll update requirements.md first, then write design.md. Both are substantial so I'll run them sequentially.
Requirements updated. Now writing design.md.
Both documents are written and pass format validation. Here's what changed and what's new:

---

**requirements.md — changes applied**

| # | What changed |
|---|---|
| Introduction | Added test-tag legend: [PBT] = fast-check, [INT] = server integration, [E2E] = Playwright |
| 1.8 | `[PBT]` → `[INT]` |
| 2.6 | Expanded: server never stores sender identity on anonymous pages; UI shows "No callback number" |
| 3.2 | `[PBT]` → `[INT]` |
| 3.4 | Replaced E2E-tagged beep criterion with a pure-function contract (`getToneSchedule` returns `ToneDescriptor[]`); unit-tested, not E2E |
| 3.11 | Inactivity = authenticated API call or WebSocket hello; each updates `last_seen` |
| 3.16 | New: inbox returned newest-first so offline pages survive |
| 4.7 | `[PBT]` removed (structural rule, not a property) |
| 4.10–4.12 | Three new decoder correctness properties [PBT]: soundness, completeness, non-overlap |
| 5.3 | DSEG7 for digits, DSEG14 fallback for `*`, monospace for `#`; both WOFF2 already in `app/public/fonts/` |
| 5.6 | Once-per-pager `welcome_sent` flag; waits in inbox if offline |
| 5.7–5.8 | Non-folk entries only, never repeats last reply, ghost callback set, limit raised to 10/hour |
| 5.12 | New: returning-user token reuse; 4001 close triggers re-registration |
| 8.7 | All rate limits env-configurable (`RATE_REG_IP_PER_HOUR`, `RATE_SEND_TOKEN_PER_10M`, `RATE_SEND_IP_PER_10M`, `RATE_GHOST_TOKEN_PER_HOUR`) |
| 8.10 | Privacy note corrected: "No accounts · digits only · pages vanish after 7 days · no trackers" |
| 8.12 | New: "Destroy this pager" clears server + localStorage + resets to pre-power-on |
| Requirement 9 | New Accessibility section (9.1–9.5): keyboard keypad [E2E], aria-live [E2E], focus rings, WCAG AA, icon labels |
| Open questions | Replaced with Resolved Design Decisions (all 10 answered inline) |

---

**design.md — created fresh**

Covers all 15 sections: architecture Mermaid diagram → module layout → all six shared pure modules with full TypeScript signatures → SQLite DDL with indexes → REST API table (5 endpoints) → WebSocket protocol (message types, close codes, backoff formula) → ghost/sweeper with injected clock → all 12 `app/` client modules → exact CSP header → error handling table → 15 correctness properties P1–P15 each with criterion reference and fast-check generator strategy → four-layer testing strategy.
