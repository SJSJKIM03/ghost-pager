/**
 * Ghost Pager 8282 — client entry (design: app/main.ts).
 * Wires the slot store, API, socket session, LCD, keypad, inbox, decoder sheet,
 * compose-by-feeling, second pager, mute, destroy and the offline banner.
 */
import './styles/global.css'
import './styles/haunted.css'
import { formatPagerNumber, parsePagerNumber } from '../shared/codec/pager-number.js'
import { validateMessage } from '../shared/codec/message.js'
import { ApiError, createApi, type Page } from './api-client.js'
import { audioContext, getToneSchedule, playTones } from './audio.js'
import { createCompose } from './compose.js'
import { createEntrySheet, meaningsText } from './decoder-ui.js'
import { createInbox, GHOST_LINE, senderLabel } from './inbox.js'
import { createKeypad, insertCode } from './keypad.js'
import { createLcd } from './lcd.js'
import { describe, PagerSession } from './power-on.js'
import { openSecondPager } from './second-pager.js'
import { createSlotStore, parseSlot } from './slot-store.js'
import type { ReadyEvent } from './socket.js'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

const slot = parseSlot(location.search)
const store = createSlotStore(slot)
const api = createApi(store)

const device = $<HTMLElement>('#device')
const lcd = createLcd($('#lcd'))
const powerPanel = $<HTMLElement>('#power-panel')
const livePanel = $<HTMLElement>('#live-panel')
const powerBtn = $<HTMLButtonElement>('#power')
const myNumber = $<HTMLOutputElement>('#my-number')
const toInput = $<HTMLInputElement>('#to')
const bookList = $<HTMLDataListElement>('#address-book')
const statusLine = $<HTMLElement>('#form-status')
const attach = $<HTMLInputElement>('#attach')
const announcer = $<HTMLElement>('#announcer')
const secondBtn = $<HTMLButtonElement>('#second-pager')
const muteBtn = $<HTMLButtonElement>('#mute')
const destroyBtn = $<HTMLButtonElement>('#destroy')
const offline = $<HTMLElement>('#offline')

if (slot > 1) {
  $('#slot-badge').textContent = `PAGER ${slot}`
  document.title = `Pager ${slot} · Ghost Pager 8282`
}

// ---------------------------------------------------------------- keypad and send
const keypad = createKeypad({
  keypad: $('#keypad'),
  output: $<HTMLOutputElement>('#message'),
  counter: $('#counter'),
  clear: $<HTMLButtonElement>('#clear'),
  form: $<HTMLFormElement>('#send-form'),
})

function setStatus(text: string, kind: '' | 'ok' | 'err' = ''): void {
  statusLine.textContent = text
  statusLine.className = `form-status${kind ? ` ${kind}` : ''}`
}

function refreshAddressBook(): void {
  const opts = store.getAddressBook().map((n) => {
    const o = document.createElement('option')
    o.value = formatPagerNumber(n)
    return o
  })
  const ghost = document.createElement('option')
  ghost.value = formatPagerNumber(GHOST_LINE)
  ghost.label = 'the ghost line'
  bookList.replaceChildren(...opts, ghost)
}

let cooldownUntil = 0
let cooldownTimer: ReturnType<typeof setInterval> | null = null
function startCooldown(ms: number): void {
  cooldownUntil = Date.now() + ms
  keypad.setEnabled(false)
  const tick = () => {
    const left = Math.ceil((cooldownUntil - Date.now()) / 1000)
    if (left <= 0) {
      if (cooldownTimer) clearInterval(cooldownTimer)
      cooldownTimer = null
      keypad.setEnabled(true)
      setStatus('')
      return
    }
    setStatus(`Easy — too many pages. Try again in ${left}s.`, 'err')
  }
  tick()
  if (cooldownTimer) clearInterval(cooldownTimer)
  cooldownTimer = setInterval(tick, 500)
}

keypad.onSubmit(async () => {
  const to = parsePagerNumber(toInput.value)
  const message = keypad.get()
  if (!to) {
    setStatus('Enter a pager number like 012-1234-5678.', 'err')
    toInput.focus()
    return
  }
  if (!validateMessage(message)) {
    setStatus('Type 1–20 digits, * or # with the keypad.', 'err')
    return
  }
  if (to === store.getPagerNumber()) {
    setStatus('That is your own number — open a second pager to try it alone.', 'err')
    return
  }
  keypad.setEnabled(false)
  setStatus('Sending…')
  try {
    const res = await api.sendPage(to, message, attach.checked)
    keypad.set('')
    store.remember(to)
    refreshAddressBook()
    if (res.ghost) {
      lcd.show('SENT', 'THE GHOST IS LISTENING')
      setStatus('Paged the ghost line. It answers in a few seconds…', 'ok')
    } else {
      lcd.show('SENT', `TO ${formatPagerNumber(to)}`)
      setStatus(`Paged ${formatPagerNumber(to)}. No read receipts — they call back when they want.`, 'ok')
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      lcd.show('NO SUCH', 'PAGER NOT FOUND')
      setStatus(`No pager answers at ${formatPagerNumber(to)}.`, 'err')
    } else if (err instanceof ApiError && err.status === 429) {
      startCooldown(err.retryAfterMs ?? 30_000)
      return
    } else if (err instanceof ApiError && err.status === 400) {
      setStatus('That message or number was not accepted.', 'err')
    } else {
      setStatus(describe(err), 'err')
    }
  } finally {
    if (Date.now() >= cooldownUntil) keypad.setEnabled(true)
  }
})

$('#use-ghost').addEventListener('click', () => {
  toInput.value = formatPagerNumber(GHOST_LINE)
  if (!keypad.get()) keypad.set('8282')
  $<HTMLButtonElement>('#send').focus()
})

toInput.addEventListener('blur', () => {
  const n = parsePagerNumber(toInput.value)
  if (n) toInput.value = formatPagerNumber(n)
})

// ---------------------------------------------------------------- codebook sheet, compose
const sheet = createEntrySheet($<HTMLDialogElement>('#entry-sheet'), $('#sheet-body'), (code) => {
  keypad.set(insertCode(keypad.get(), code))
  setStatus(`Added ${code}. Choose who to page, then SEND.`, 'ok')
  toInput.focus()
})

createCompose({
  moods: $('#moods'),
  list: $<HTMLUListElement>('#mood-codes'),
  onPick: (entry) => {
    keypad.set(insertCode(keypad.get(), entry.code))
    setStatus(`Added ${entry.code} — ${entry.en}`, 'ok')
  },
})

// ---------------------------------------------------------------- inbox and receive
const inbox = createInbox({
  list: $<HTMLOListElement>('#inbox'),
  empty: $('#inbox-empty'),
  count: $('#inbox-count'),
  onOpenEntry: (entry) => sheet.open(entry),
  onPageBack: (number) => {
    toInput.value = formatPagerNumber(number)
    setStatus(`Paging back ${formatPagerNumber(number)} — type a code, then SEND.`)
    $<HTMLElement>('#keypad').querySelector<HTMLButtonElement>('[data-key="1"]')?.focus()
  },
})

function announce(page: Page): void {
  const meanings = meaningsText(page.payload)
  announcer.textContent = `New page from ${senderLabel(page.callbackNumber)}: ${page.payload.split('').join(' ')}${meanings ? ` — ${meanings}` : ''}`
}

function ring(page: Page): void {
  lcd.showGlitch()
  lcd.scrollMessage(page.payload, page.callbackNumber ? `FROM ${formatPagerNumber(page.callbackNumber)}` : 'NO CALLBACK')
  lcd.applyBacklight()
  lcd.setBell(true)
  $('#led').classList.add('blink')
  setTimeout(() => $('#led').classList.remove('blink'), 4000)
  if (!store.getMuted()) {
    const ctx = audioContext()
    if (ctx) playTones(ctx, getToneSchedule())
  }
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate([100, 50, 100, 50, 100])
    } catch {
      /* unsupported */
    }
  }
  device.classList.toggle('haunted', page.callbackNumber === GHOST_LINE)
  announce(page)
}

// ---------------------------------------------------------------- session
function showLive(number: string | null): void {
  powerPanel.hidden = true
  livePanel.hidden = false
  secondBtn.hidden = false
  destroyBtn.hidden = false
  myNumber.textContent = number ? formatPagerNumber(number) : '012-····-····'
}

function showOff(sub = 'POWER OFF'): void {
  device.dataset.state = 'off'
  powerPanel.hidden = false
  livePanel.hidden = true
  secondBtn.hidden = true
  destroyBtn.hidden = true
  lcd.show('', sub)
  inbox.clear()
  renderPowerHint()
}

/**
 * A returning user (token already in this slot) gets the same number back on POWER (5.12), so the
 * power panel says so and hides the vanity picker, which only applies to a brand-new pager.
 * Nothing is connected or unlocked here: POWER is still required (5.4).
 */
function renderPowerHint(): void {
  const hasToken = !!store.getToken()
  const stored = hasToken ? store.getPagerNumber() : null
  $('.power-hint').textContent = !hasToken
    ? 'Tap POWER to get your own pager number. No sign-up.'
    : stored
      ? `Welcome back. Tap POWER to switch ${formatPagerNumber(stored)} back on. Same number; pages that arrived meanwhile are waiting.`
      : 'Welcome back. Tap POWER to switch your pager back on.'
  $<HTMLDetailsElement>('.vanity').hidden = hasToken
}

const vanityInput = $<HTMLInputElement>('#vanity')
const session = new PagerSession(store, api, {
  onConnecting: () => {
    device.dataset.state = 'connecting'
    lcd.show('-- -- --', 'CONNECTING')
  },
  onRegistered: (number) => {
    lcd.show(number.slice(3), 'NEW NUMBER')
    vanityInput.value = ''
    $<HTMLDetailsElement>('.vanity').open = false
  },
  onError: (message) => {
    device.dataset.state = 'off'
    lcd.show('ERROR', 'TAP POWER TO RETRY')
    powerPanel.hidden = false
    setStatus(message, 'err')
    $('.power-hint').textContent = message
  },
}, () => vanityInput.value)

session.socket.addEventListener('ready', (ev) => {
  const { pagerNumber, pages } = (ev as CustomEvent<ReadyEvent>).detail
  if (/^012\d{8}$/.test(pagerNumber)) store.setPagerNumber(pagerNumber)
  const number = store.getPagerNumber()
  device.dataset.state = 'on'
  showLive(number)
  inbox.setAll(pages)
  lcd.startFlicker()
  lcd.show(number ? number.slice(3) : 'READY', number ? `MY NO. ${formatPagerNumber(number)}` : 'READY')
  if (!toInput.value) {
    const first = store.getAddressBook()[0]
    if (first) toInput.value = formatPagerNumber(first)
  }
})

session.socket.addEventListener('page', (ev) => {
  const page = (ev as CustomEvent<Page>).detail
  if (inbox.add(page)) ring(page)
})

session.socket.addEventListener('state', (ev) => {
  const s = (ev as CustomEvent<string>).detail
  if (s === 'connecting' && device.dataset.state === 'on') device.dataset.state = 'connecting'
  if (s === 'open') device.dataset.state = 'on'
})

session.socket.addEventListener('pager-destroyed', () => {
  store.clearSlot()
  showOff('PAGER DESTROYED')
  setStatus('This pager has been destroyed.')
})

powerBtn.addEventListener('click', () => void session.powerOn())

// ---------------------------------------------------------------- header actions
secondBtn.addEventListener('click', () => {
  const slotOpened = openSecondPager(store.getPagerNumber())
  setStatus(`Opened pager ${slotOpened} in a new window. Power it on, then page this number.`, 'ok')
})

function renderMute(): void {
  const muted = store.getMuted()
  muteBtn.setAttribute('aria-pressed', String(muted))
  muteBtn.title = muted ? 'Unmute beeps' : 'Mute beeps'
  muteBtn.querySelector('.sr-only')!.textContent = muted ? 'Beeps muted' : 'Mute beeps'
}
muteBtn.addEventListener('click', () => {
  store.setMuted(!store.getMuted())
  renderMute()
})
renderMute()

$('#copy-number').addEventListener('click', async () => {
  const n = store.getPagerNumber()
  if (!n) return
  try {
    await navigator.clipboard.writeText(formatPagerNumber(n))
    setStatus('Number copied.', 'ok')
  } catch {
    setStatus(formatPagerNumber(n))
  }
})

destroyBtn.addEventListener('click', async () => {
  if (!confirm('Destroy this pager? Its number and all its pages are deleted from the server.')) return
  try {
    await api.destroy()
  } catch (err) {
    if (!(err instanceof ApiError && (err.status === 401 || err.status === 404))) {
      setStatus(describe(err), 'err')
      return
    }
  }
  session.powerOff()
  store.clearSlot()
  showOff('PAGER DESTROYED')
})

// ---------------------------------------------------------------- clock, offline, PWA
const tickClock = () => lcd.setClock(new Date())
tickClock()
setInterval(() => {
  tickClock()
  inbox.refreshTimes()
}, 15_000)

function renderOnline(): void {
  offline.hidden = navigator.onLine
}
window.addEventListener('online', renderOnline)
window.addEventListener('offline', renderOnline)
renderOnline()

refreshAddressBook()
showOff(store.getToken() ? 'TAP POWER' : 'POWER OFF')

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* offline shell is a nice-to-have */
    })
  })
}
