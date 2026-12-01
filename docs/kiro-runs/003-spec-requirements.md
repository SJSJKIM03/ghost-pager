# Kiro run 003 — spec-requirements

- **When (KST):** 2026-12-01 18:55:50 → 18:58:27 (2m 37s)
- **Command:** `kiro-cli chat --v3 --no-interactive --output-format stream-json --mode spec --model auto --trust-tools=read,write` (prompt on stdin)
- **Session:** `sess_18efc5fb-8575-4e19-8b73-2afc8afdfe7c`
- **Model (reported):** `auto`
- **Mode (reported):** `spec`
- **Metered credits:** 2.751
- **Exit code / status:** 0 / success

## Prompt

```text
Start a Feature Spec named "ghost-pager" (Requirements-First workflow). Files go in .kiro/specs/ghost-pager/.

Inputs: docs/PRODUCT_BRIEF.md (the product brief), the steering files in .kiro/steering/, and the existing sourced codebook data in shared/codebook/codebook.json (already researched; do not change it).

This turn: write ONLY requirements.md, then stop so I (the tech lead) can review it before design. I am not available to answer clarifying questions mid-turn, so do not ask them; use the decisions below and list any remaining assumptions in an "Open questions / assumptions" section at the end of requirements.md.

Scope: MVP features F1-F8 from the brief. Stretch S1-S4 go in a short "Out of scope (later)" section, no requirements for them.

Format: an introduction, a glossary (Pager, Page, Pager number, Slot, Ghost line, Codebook entry, Token), then numbered requirements, each with a user story and EARS acceptance criteria (WHEN/WHILE/IF/WHERE ... THE <system> SHALL ...). Number every criterion (e.g. 3.4) so design and tasks can trace to it.
Mark every criterion that should be verified by a property-based test with the tag [PBT] and every one that needs an end-to-end browser test with [E2E].

Decisions already made (encode them as requirements, do not re-decide):
- Pager number: 11 digits, always "012" + 8 digits, displayed 012-XXXX-XXXX. Input is accepted with or without dashes/spaces. Numbers are issued at random, never reused while the pager exists. Optional vanity: the user may request the 8 digits; reserved or taken numbers are refused.
- Reserved numbers: the ghost line 012-1997-1031 and any number whose 8 digits are all the same digit.
- Token: 256-bit random, returned once at registration, kept in localStorage under a slot-scoped key; the server stores only its SHA-256 hash. Every API call and the first WebSocket message authenticate with it. The token never appears in a URL.
- Message: 1-20 characters from 0-9, * and # only. The server validates and rejects anything else; the client keypad cannot produce anything else.
- Callback: a page carries the sender's pager number as its callback by default; the sender may switch "attach my number" off, and then the page arrives without a callback (like an anonymous 1990s page).
- Delivery: a page is stored, then pushed over WebSocket to every open connection of the recipient. Paging an unknown number returns a clear error (do not reveal anything else). No read receipts, no delivery receipts, no typing indicators, no presence.
- Inbox: the server keeps a page for 7 days and at most 50 pages per pager (oldest evicted first). A periodic sweep deletes expired pages; pagers unused for 30 days are deleted with their pages.
- Ghost: shortly (about 2-3 s) after a newly registered pager first connects, the ghost line pages it with "8282*1004" (historically, "8282 1004" — hurry, angel — sent 1994 lovers running to phone booths). Paging the ghost line gets a reply from the ghost after 3-6 s with a random sourced code from the codebook. Ghost replies are rate limited.
- Second pager: an "Open a second pager" action opens /?slot=2 (next free slot) in a new window; slots have separate tokens and numbers on the same device; the new pager's address book is pre-filled with the opener's number.
- Codebook decoder: a received message is split on * and #; a segment that exactly matches a code decodes to that entry; inside longer segments only codes of 4+ digits are recognised, preferring the longest match. The UI shows matches as chips that open the entry (English + Korean meaning, why, note, sources). Folk entries (status "folk") show an "unverified folk usage" label. "Compose by feeling" lists entries by mood tag.
- Audio/vibration/glow on receive, power-on ritual, reduced motion, mute toggle: as described in the brief and ui-haunted steering.
- Rate limits (in memory only, never persisted, IPs never stored on disk): registration per IP; pages per token and per IP; ghost-line pages per token. Exceeding a limit returns HTTP 429 with a Retry-After header. Pick sensible numbers and state them.
- Security: CSP and security headers on every response, no third-party requests, JSON body size cap, WebSocket message size cap, idle WebSocket closed if no valid hello within 5 s, server ping every 25 s.
- PWA: manifest, icons, service worker that caches the app shell so a reload works offline (sending/receiving needs the network, and the UI says so).
- Accessibility: keyboard-operable keypad, aria-live announcement of new pages, WCAG AA contrast, visible focus, prefers-reduced-motion respected.
- Privacy note visible in the UI; no analytics or trackers.

Properties I expect to see tagged [PBT] (add more if you find them): message normalization/validation (only allowed characters, max 20, idempotent); pager number parse/format round trip and rejection of malformed input; decoder soundness (every reported match is really at that position) and completeness for *-joined codebook codes; rate-limiter never allows more events than capacity plus refill over any time window; inbox never exceeds 50 and keeps the newest; TTL sweep removes exactly the expired pages; issued numbers are unique, well-formed and never reserved; codebook integrity (schema, unique codes, every source id resolves).
```

## Tool calls (18)

| # | tool | kind | target | status |
|---|------|------|--------|--------|
| 1 | Read File | read | <repo>/docs/PRODUCT_BRIEF.md | completed |
| 2 | List Directory | search | {"path": "<repo>/.kiro/steering", "explanation": null, "depth": null} | completed |
| 3 | Read File | read | <repo>/.kiro/steering/ui-haunted.md | completed |
| 4 | Read File | read | <repo>/.kiro/steering/pager-lore.md | completed |
| 5 | Read File | read | <repo>/shared/codebook/codebook.json | completed |
| 6 | Read File | read | <repo>/.kiro/steering/product.md | completed |
| 7 | Read File | read | <repo>/.kiro/steering/structure.md | completed |
| 8 | Create spec directory | execute | {"command": "mkdir -p <repo>/.kiro/specs/ghost-pager", "description": "Create spec directory… | failed |
| 9 | Sub-agent: feature-requirements-first-workflow |  | {"name": "feature-requirements-first-workflow", "prompt": "Write requirements.md for a Feature Spec named \"ghost-pager… | completed |
| 10 | Update Session Information |  | {"title": "Ghost Pager requirements.md", "description": "Writing the requirements document for the ghost-pager spec, co… | completed |
| 11 | Create spec directory | execute | {"command": "mkdir -p <repo>/.kiro/specs/ghost-pager", "description": "Create spec directory… | failed |
| 12 | List Directory | search | {"path": "<repo>/.kiro", "explanation": null, "depth": null} | completed |
| 13 | List Directory | search | {"path": "<repo>/.kiro/specs", "explanation": null, "depth": null} | completed |
| 14 | Write File | edit | <repo>/.kiro/specs/ghost-pager/.config.kiro | completed |
| 15 | Write File | edit | <repo>/.kiro/specs/ghost-pager/requirements.md | completed |
| 16 | Validate Spec Format |  | {"filePath": "<repo>/.kiro/specs/ghost-pager/requirements.md"} | completed |
| 17 | Validate Spec Format |  | {"filePath": "<repo>/.kiro/specs/ghost-pager/requirements.md"} | completed |
| 18 | Read File | read | <repo>/.kiro/specs/ghost-pager/requirements.md | completed |

## Final response from Kiro

Now let me read the remaining steering files for full context before writing.
Now I have everything I need. Let me write the requirements document.
The requirements document is at `.kiro/specs/ghost-pager/requirements.md` and passes format validation with no issues. Here's what it contains:

**Structure:** Introduction → Glossary → 8 requirement sections (F1–F8) → Out of scope → Open questions

**Coverage summary:**

| Feature | Criteria | [PBT] | [E2E] |
|---|---|---|---|
| F1 Instant pager number | 1.1–1.13 | 1.1, 1.3, 1.4, 1.7, 1.8, 1.12 | — |
| F2 Send a page | 2.1–2.12 | 2.1, 2.2, 2.11, 2.12 | 2.7 |
| F3 Receive in real time | 3.1–3.15 | 3.2, 3.9, 3.10, 3.12 | 3.1, 3.4 |
| F4 Codebook decoder | 4.1–4.9 | 4.1, 4.2, 4.7, 4.8 | — |
| F5 Haunted UI | 5.1–5.11 | 5.8 | 5.4, 5.6 |
| F6 Solo-judge demo | 6.1–6.5 | — | 6.1, 6.5 |
| F7 PWA | 7.1–7.5 | — | 7.5 |
| F8 Safety and privacy | 8.1–8.11 | 8.5, 8.6, 8.7 | — |

**All decisions from your brief are encoded**, including the exact rate limits (10/IP/hr registration; 20/token/10 min + 60/IP/10 min pages; 3/token/hr ghost replies), the exact reserved number rules, the decoder longest-match algorithm, the ghost timing windows, and the WebSocket hello timeout.

**10 open questions** are listed for things that need a design decision: vanity number race condition, ghost welcome deduplication, slot "free" definition, ghost reply code selection, 30-day inactivity definition, WebSocket close code vocabulary, DSEG14 subsetting, and E2E test fixture strategy.

## stderr (tail)

```text
[denied] tool permission approval is not supported in non-interactive mode. Use --trust-tools=run_command to auto-approve this tool, or --trust-all-tools to auto-approve every tool.
[denied] tool permission approval is not supported in non-interactive mode. Use --trust-tools=run_command to auto-approve this tool, or --trust-all-tools to auto-approve every tool.
```
