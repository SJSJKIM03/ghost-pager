---
inclusion: always
---

# Ghost Pager 8282 — Product

## Pitch

In 1990s Korea, ~15 million people carried a 삐삐 (pager). A pager could only show digits, so users invented a code language: 8282 for 빨리빨리 ("hurry up"), 1004 for 천사 ("angel"), 486 for 사랑해 ("I love you"). Smartphones killed it.

Ghost Pager resurrects it as a **calm messenger for the attention economy**: digits only, max 20 characters, no read receipts, no feeds. You *page*. The other person decides when to page back.

Hackathon: **Kiroween 2026**, category **Resurrection**. Solo student entrant (Jeonbuk National University, Korea).

---

## Audiences

1. **Friends and couples** — playful, low-pressure glanceable messages ("8282" beats a paragraph).
2. **Korean Gen-X / Millennials and their kids** — shared cross-generation code from a lived technology.
3. **Global K-culture fans** — interactive, sourced archive of real Korean digital history.
4. **Digital-wellbeing users** — tiny payloads, cheap phones, bad networks, nothing to doomscroll.

---

## Voice and Tone

- Calm, playful, a little spooky (Halloween Resurrection theme).
- English-first; Korean flavor text woven throughout (삐삐, 빨리빨리, 천사…).
- Never condescending. Never chatty. The UI whispers, then beeps.

---

## MVP Features

- **F1 Instant pager number.** First visit assigns `012-XXXX-XXXX` (no signup). Token stored in `localStorage`. Optional vanity pick if the number is free.
- **F2 Send a page.** Retro keypad (digits + `*` + `#`), message max 20 chars, optional callback number, local address book of recent numbers.
- **F3 Receive in real time.** WebSocket push: WebAudio "삐삐삐" beep, `navigator.vibrate`, LCD backlight glow, 7-segment message scroll. Inbox: 7-day TTL, max 50 pages per pager (oldest evicted first).
- **F4 Codebook decoder.** Tap a received code to see bilingual meaning + "why" + source links. "Compose by feeling": pick a mood, get suggested codes.
- **F5 Haunted UI.** Green phosphor glow, ghost static, glitch on receive. Ghost from 1997 (`012-1997-1031`) pages you on first connect; paging it back returns a sourced code after an eerie delay.
- **F6 Solo-judge demo.** "Open a second pager" opens `/?slot=2` in a new window with its own token; the new pager's address book is pre-filled with the first pager's number.
- **F7 PWA.** Installable (manifest, icons, service worker for app shell), responsive down to 320 px, works on mobile and desktop.
- **F8 Safety and privacy.** Digits-only payload, per-device and per-IP rate limits, size caps, TTL cleanup, server-side validation, no trackers, CSP headers, short privacy note in the UI.

---

## Non-Goals

No accounts, email, or phone numbers. No free-text chat, images, or links. No read receipts, typing indicators, presence, or "last seen". No feeds, likes, or follower counts. No analytics, ads, or third-party trackers.

---

## Judge Walkthrough — Definition of Done

A judge opens the URL on a phone **and** desktop:

1. Gets a pager number instantly (no signup).
2. Ghost `012-1997-1031` pages them within seconds of first connect.
3. Opens a second pager via "Open a second pager" action.
4. Sends `8282` from the second pager to the first.
5. First pager receives it with sound, vibration, and backlight glow.
6. Taps the `8282` chip → codebook entry opens (English + Korean + source).
7. Installs the PWA; reloads; offline app shell still loads.
8. Zero console errors. Keyboard-accessible keypad. Screen reader hears new pages. Sufficient contrast. Motion reduced when OS requests it.
