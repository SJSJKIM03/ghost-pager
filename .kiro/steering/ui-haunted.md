---
inclusion: fileMatch
fileMatchPattern: ["app/**"]
---

# Ghost Pager 8282 — Haunted UI Design System

## Concept

A possessed 1997 pager. Dark body, green phosphor LCD, one spectral accent. The UI should feel like hardware, not a web page.

---

## Color Palette (CSS Custom Properties)

```css
:root {
  --ghost-body:        #1a1a1f;   /* dark pager shell */
  --ghost-phosphor:    #39ff6a;   /* green LCD character color */
  --ghost-glow:        #39ff6a40; /* phosphor backlight bloom */
  --ghost-lcd-bg:      #0a1a0d;   /* LCD panel background */
  --ghost-accent:      #c084fc;   /* spectral purple — one accent only */
  --ghost-keypad:      #2a2a32;   /* key face */
  --ghost-keypad-edge: #111118;   /* key shadow / bevel */
  --ghost-text:        #d4f5dc;   /* body text on dark bg */
  --ghost-text-dim:    #6b7c6e;   /* secondary / disabled */
}
```

Use `--ghost-accent` sparingly — chip highlights, focus rings, the ghost's messages. Never introduce additional hue variables.

---

## Typography

- **LCD display:** *DSEG14 Classic* (OFL licensed) — it includes glyphs for `*` and `#`. Self-host the WOFF2 file; no Google Fonts or CDN. If DSEG14 does not cover `*` and `#`, render those characters with the UI font inside the LCD.
- **UI chrome:** a monospace system font stack (`ui-monospace, 'Courier New', monospace`) for labels and keys.
- **Hangul flavor text:** system font stack (no Korean webfont download).
- **No external font requests at runtime.** All font files must be served from the app itself (why: privacy, offline PWA, CSP).

---

## Keypad Layout

3 × 4 digit grid + a bottom row with Send and Clear:

```
[ 1 ] [ 2 ] [ 3 ]
[ 4 ] [ 5 ] [ 6 ]
[ 7 ] [ 8 ] [ 9 ]
[ * ] [ 0 ] [ # ]
[  SEND  ] [ CLR ]
```

- Minimum touch target: **48 × 48 px** per key (why: WCAG 2.5.5 / mobile usability).
- Keys respond to both pointer and keyboard (`Enter` / `Space` when focused).
- `*` acts as a separator between callback number and code, matching original pager conventions.

---

## Power-On Ritual

1. First screen: dark pager, glowing POWER button — nothing else active.
2. User taps POWER → unlocks WebAudio context (browsers require a user gesture), issues pager number, connects WebSocket.
3. A few seconds later the ghost (`012-1997-1031`) sends the first page.

This sequence is mandatory: audio must not play before the power-on gesture (why: browser autoplay policy; also makes the first beep feel earned).

---

## Motion Rules

- **Idle:** subtle phosphor flicker on the LCD — a low-opacity CSS animation simulating screen noise.
- **Page arrives:** short glitch burst (rapid brightness/position jitter, ~300 ms), then backlight glow fades in as the message scrolls.
- **`prefers-reduced-motion: reduce`:** disable all animations and transitions. The message appears instantly; the backlight glow appears without animation. No exceptions.

---

## Sound Rules

- All sounds are **WebAudio-synthesized** (oscillator beeps). No audio files needed, no network requests.
- **삐삐삐** on page receive: square-ish tone around **2.8 kHz**, three beeps of **~90 ms** each with **~70 ms** gaps, fast attack/decay envelope, **master gain at most 0.2** (never painful).
- Sounds only play **after the power-on gesture** (WebAudio context unlocked).
- A **mute toggle** is visible at all times; its state is remembered in `localStorage` (`ghost-pager:slot{N}:muted`).

---

## Vibration Rules

- Call `navigator.vibrate([100, 50, 100, 50, 100])` on page receive (three pulses).
- Guard with feature detection; fail silently where unsupported.

---

## Accessibility

- **Contrast:** all text and LCD characters meet WCAG AA (4.5 : 1 for normal text, 3 : 1 for large/UI text) against their backgrounds.
- **Focus:** visible focus ring on every interactive element using `--ghost-accent`. Never suppress `:focus-visible`.
- **New pages:** announce via an `aria-live="polite"` region so screen readers read incoming messages without interrupting the user.
- **Keypad:** every key has an `aria-label` (e.g. `aria-label="8"`). The keypad is fully operable by keyboard alone.
- **Reduced motion:** see Motion Rules above — this is a hard requirement, not a suggestion.

---

## Privacy Note Placement

A one-line privacy note ("No accounts. Digits only. Nothing stored beyond 7 days.") appears below the LCD, always visible. It is not hidden behind a modal or a "learn more" link (why: F8 requires the note in the UI; judges should see it without hunting).
