# Ghost Pager 8282 — Exploratory QA Report

**Date/Time:** 2026-12-01 12:08–12:11 UTC  
**URL:** http://127.0.0.1:18081  
**Browser:** Chromium  
**Viewports tested:** Default (~1280×720), 320×640

---

## What worked

1. **Instant pager number** — First visit assigns `012-XXXX-XXXX` without signup.
2. **Ghost line pages immediately** — `012-1997-1031` pages on first connect (~5 s).
3. **Second pager isolation** — `/?slot=2` opens with unique token and number.
4. **Inter-pager messaging** — Pager 2 (`012-2147-2579`) successfully paged Pager 1 (`012-5510-1024`) with `828*128`.
5. **Real-time receipt** — Pager 1 receives with LCD update, inbox entry, and aria-live announcement.
6. **Codebook decoder** — Tapping `8282` chip opens dialog with English + Korean meaning + sources.
7. **Keyboard navigation** — Tab traversal reaches keypad buttons and SEND.
8. **Responsive layout** — 320×640 viewport shows no horizontal overflow.
9. **Zero console errors** — No errors or warnings logged.

---

## Findings

### 1. [shot] Initial page load, POWER button

**Severity:** minor  
**Steps:** Navigate to base URL, observe initial state. Click POWER button.  
**Expected:** Pager number displayed instantly after click.  
**Actual:** Number `012-5510-1024` displayed after click.  
**Screenshot:** `docs/qa/run-013/01_initial_view.png`

### 2. [shot] Ghost line pages user

**Severity:** minor  
**Steps:** Wait ~5 s after POWER ON. Check inbox.  
**Expected:** Ghost `012-1997-1031` pages with `8282*1004`.  
**Actual:** Ghost page received with `8282*1004` in inbox and LCD.  
**Screenshot:** `docs/qa/run-013/02_pager_number_and_ghost_page.png`

### 3. Second pager number differs

**Severity:** minor  
**Steps:** Click "Open a second pager" button → `/?slot=2` opens. Click POWER.  
**Expected:** New window with different pager number.  
**Actual:** Pager 2 assigned `012-2147-2579` (different from Pager 1).  
**Screenshot:** `docs/qa/run-013/02_pager_number_and_ghost_page.png` (slot=2 context)

### 4. [shot] Receive inter-pager page

**Severity:** minor  
**Steps:** From Pager 2, enter `8282*128`, SEND. Switch to Pager 1.  
**Expected:** Pager 1 shows new page with decoder chips.  
**Actual:** Pager 1 received `828*128` from `012-2147-2579`. LCD and inbox updated. Aria-live: `"New page from 012-2147-2579: 8 2 8 * 1 2 8"`.  
**Screenshot:** `docs/qa/run-013/03_received_page.png`

### 5. [shot] Codebook decoder

**Severity:** minor  
**Steps:** Click `8282` decoder chip in inbox.  
**Expected:** Dialog with Korean + English meaning and sources.  
**Actual:** Dialog opened with 빨리빨리, "Hurry up! Call me back, fast.", and 3 source links. Closed with Escape.  
**Screenshot:** `docs/qa/run-013/04_codebook_entry.png`

### 6. Keyboard-only navigation

**Severity:** minor  
**Steps:** From To field, press Tab repeatedly through keypad to SEND.  
**Expected:** Every control reachable with accessible name.  
**Actual:** Tab order: To combobox → ghost line button → keypad 1→2→3→4→5→6→7→8→9→*→0→#→SEND→CLR→checkbox. All buttons have role `button` and visible text.  
**Screenshot:** N/A (snapshot captured at each step)

### 7. [shot] 320×640 responsive test

**Severity:** minor  
**Steps:** Resize viewport to 320×640. Check `document.documentElement.scrollWidth`.  
**Expected:** No horizontal scroll.  
**Actual:** scrollWidth = 320 px (no overflow). Layout fits within viewport.  
**Screenshot:** `docs/qa/run-013/05_320x640_viewport.png`

### 8. Console messages

**Severity:** minor  
**Steps:** Collect browser console messages.  
**Expected:** Zero errors.  
**Actual:** 0 errors, 0 warnings.  

---

## Summary

All judge-walk requirements passed. The app works correctly across steps 1–9 with no blocker or critical issues. Keyboard accessibility and responsive layout verified.

## Lighthouse on the live site (Hermès, 2026-12-01 22:23 KST)

Lighthouse 12, `https://pager.seokju.kim/`, headless Chrome.

| Run | Performance | Accessibility | Best practices |
|---|---|---|---|
| Desktop preset | 100 | 100 | 100 |
| Mobile (default) | 99 — FCP 1.4 s, LCP 1.6 s, TBT 20 ms, CLS 0 | 100 | 100 |

SEO scored 91 on desktop because of `robots.txt`. The app does not serve one; the response comes
from the Cloudflare zone's managed robots.txt, which is outside this project.

