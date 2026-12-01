/**
 * Keypad (design: app/keypad.ts; requirements 2.3, 2.4, 9.1, 9.3, 9.5).
 * The keypad can only produce 0-9, * and #; the message never exceeds 20 characters.
 */

export const MAX_MESSAGE = 20
const KEY_RE = /^[0-9*#]$/

/** Pure: apply one key press to a message. */
export function applyKey(message: string, key: string): string {
  if (key === 'Backspace') return message.slice(0, -1)
  if (!KEY_RE.test(key) || message.length >= MAX_MESSAGE) return message
  return message + key
}

/** Pure: insert a code, separated by `*` when the message is not empty (pager convention). */
export function insertCode(message: string, code: string): string {
  const joined = message.length === 0 ? code : message.endsWith('*') || message.endsWith('#') ? message + code : `${message}*${code}`
  return joined.replace(/[^0-9*#]/g, '').slice(0, MAX_MESSAGE)
}

export interface Keypad {
  get(): string
  set(value: string): void
  onSubmit(handler: () => void): void
  onKey(handler: () => void): void
  setEnabled(enabled: boolean): void
}

export function createKeypad(opts: {
  keypad: HTMLElement
  output: HTMLOutputElement
  counter: HTMLElement
  clear: HTMLButtonElement
  form: HTMLFormElement
}): Keypad {
  let message = ''
  let submitHandler: () => void = () => {}
  let keyHandler: () => void = () => {}
  let enabled = true

  function render(): void {
    opts.output.textContent = message
    opts.counter.textContent = `${message.length}/${MAX_MESSAGE}`
  }

  function press(key: string): void {
    if (!enabled) return
    const next = applyKey(message, key)
    if (next !== message) {
      message = next
      render()
      keyHandler()
    }
  }

  function flash(key: string): void {
    const btn = opts.keypad.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)
    if (!btn) return
    btn.classList.add('pressed')
    setTimeout(() => btn.classList.remove('pressed'), 90)
  }

  opts.keypad.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-key]')
    if (btn?.dataset.key) press(btn.dataset.key)
  })

  // Clear: tap removes one character, long press clears all.
  let holdTimer: ReturnType<typeof setTimeout> | null = null
  let cleared = false
  opts.clear.addEventListener('pointerdown', () => {
    cleared = false
    holdTimer = setTimeout(() => {
      message = ''
      render()
      cleared = true
    }, 550)
  })
  const cancelHold = () => {
    if (holdTimer) clearTimeout(holdTimer)
    holdTimer = null
  }
  opts.clear.addEventListener('pointerup', cancelHold)
  opts.clear.addEventListener('pointerleave', cancelHold)
  opts.clear.addEventListener('click', () => {
    if (!cleared) press('Backspace')
    cleared = false
  })

  opts.form.addEventListener('submit', (ev) => {
    ev.preventDefault()
    if (enabled) submitHandler()
  })

  // Physical keyboard: digits, *, #, Backspace, Enter — unless the user is typing in a field.
  document.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return
    const target = ev.target as HTMLElement | null
    const typing = target?.closest('input, textarea, select, [contenteditable="true"], dialog[open]')
    if (typing) return
    if (KEY_RE.test(ev.key) || ev.key === 'Backspace') {
      ev.preventDefault()
      press(ev.key)
      flash(ev.key)
    } else if (ev.key === 'Enter' && !target?.closest('button, a, summary')) {
      ev.preventDefault()
      if (enabled) submitHandler()
    }
  })

  render()
  return {
    get: () => message,
    set: (value) => {
      message = value.replace(/[^0-9*#]/g, '').slice(0, MAX_MESSAGE)
      render()
    },
    onSubmit: (h) => {
      submitHandler = h
    },
    onKey: (h) => {
      keyHandler = h
    },
    setEnabled: (on) => {
      enabled = on
      opts.keypad.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        b.disabled = !on
      })
    },
  }
}
