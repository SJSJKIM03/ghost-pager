/**
 * LCD rendering and haunted effects (design: app/lcd.ts; requirements 3.6, 5.3, 5.9–5.11).
 * Font stack "DSEG7 Classic", "DSEG14 Classic", monospace: digits from DSEG7, `*` falls back
 * to DSEG14 and `#` to monospace (neither DSEG font has `#`).
 */

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

export interface Lcd {
  show(text: string, sub?: string): void
  scrollMessage(text: string, sub?: string): void
  showGlitch(): void
  applyBacklight(ms?: number): void
  startFlicker(): void
  setClock(date: Date): void
  setBell(on: boolean): void
}

export function createLcd(root: HTMLElement): Lcd {
  const text = root.querySelector<HTMLElement>('#lcd-text')!
  const sub = root.querySelector<HTMLElement>('#lcd-sub')!
  const line = root.querySelector<HTMLElement>('.lcd-line')!
  const clock = root.querySelector<HTMLElement>('#lcd-clock')!
  const bell = root.querySelector<HTMLElement>('#lcd-bell')!
  let backlightTimer: ReturnType<typeof setTimeout> | null = null

  function reset(): void {
    text.classList.remove('scrolling')
    text.style.removeProperty('--marquee-from')
    text.style.removeProperty('--marquee-to')
    text.style.removeProperty('--marquee-duration')
    text.style.transform = ''
  }

  // Words (SENT, ERROR…) use the 14-segment font: 7 segments turn "SENT" into "5Ent".
  const setText = (value: string) => {
    text.textContent = value
    text.classList.toggle('alpha', /[A-Za-z]/.test(value))
  }

  const lcd: Lcd = {
    show(value, subText) {
      reset()
      setText(value)
      if (subText !== undefined) sub.textContent = subText
    },

    scrollMessage(value, subText) {
      reset()
      setText(value)
      if (subText !== undefined) sub.textContent = subText
      if (prefersReducedMotion()) return
      // Scroll in from the right; if it fits, stop at the left edge, otherwise scroll through.
      const available = line.clientWidth
      const needed = text.scrollWidth
      const from = `${available}px`
      const to = needed > available ? `${available - needed - 8}px` : '0px'
      const distance = available + Math.max(0, needed - available)
      text.style.setProperty('--marquee-from', from)
      text.style.setProperty('--marquee-to', to)
      text.style.setProperty('--marquee-duration', `${Math.max(1.4, distance / 160)}s`)
      void text.offsetWidth // restart the animation
      text.classList.add('scrolling')
    },

    showGlitch() {
      if (prefersReducedMotion()) return
      root.classList.remove('glitch')
      void root.offsetWidth
      root.classList.add('glitch')
      setTimeout(() => root.classList.remove('glitch'), 320)
    },

    applyBacklight(ms = 6000) {
      root.classList.add('backlight')
      if (backlightTimer) clearTimeout(backlightTimer)
      backlightTimer = setTimeout(() => root.classList.remove('backlight'), ms)
    },

    startFlicker() {
      if (!prefersReducedMotion()) root.classList.add('flicker')
    },

    setClock(date) {
      const hh = String(date.getHours()).padStart(2, '0')
      const mm = String(date.getMinutes()).padStart(2, '0')
      clock.textContent = `${hh}:${mm}`
    },

    setBell(on) {
      bell.classList.toggle('on', on)
    },
  }
  return lcd
}
