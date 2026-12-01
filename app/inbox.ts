/**
 * Inbox list (design: app/inbox.ts; requirements 2.6, 3.14–3.16, 9.2).
 * Newest first, at most 50 entries, deduplicated by page id.
 */
import { formatPagerNumber } from '../shared/codec/pager-number.js'
import type { CodebookEntry } from '../shared/codebook/types.js'
import type { Page } from './api-client.js'
import { renderChips } from './decoder-ui.js'

export const GHOST_LINE = '01219971031'
const MAX_PAGES = 50

export function relativeTime(sentAt: number, now: number): string {
  const s = Math.max(0, Math.round((now - sentAt) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return `${d} d ago`
}

/** "012-1997-1031 (the ghost line)", a formatted number, or "unknown". */
export function senderLabel(callback: string | null): string {
  if (!callback) return 'unknown'
  if (callback === GHOST_LINE) return `${formatPagerNumber(callback)} (the ghost line)`
  return formatPagerNumber(callback)
}

export interface Inbox {
  setAll(pages: Page[]): void
  add(page: Page): boolean
  refreshTimes(): void
  clear(): void
}

export function createInbox(opts: {
  list: HTMLOListElement
  empty: HTMLElement
  count: HTMLElement
  onOpenEntry: (entry: CodebookEntry) => void
  onPageBack: (number: string) => void
  now?: () => number
}): Inbox {
  const now = opts.now ?? Date.now
  let pages: Page[] = []

  function row(page: Page): HTMLLIElement {
    const li = document.createElement('li')
    li.className = `page${page.callbackNumber === GHOST_LINE ? ' from-ghost' : ''}`
    li.dataset.id = String(page.id)

    const payload = document.createElement('span')
    payload.className = 'page-payload'
    payload.textContent = page.payload

    const time = document.createElement('time')
    time.className = 'page-time'
    time.dateTime = new Date(page.sentAt).toISOString()
    time.dataset.sentAt = String(page.sentAt)
    time.textContent = relativeTime(page.sentAt, now())
    time.title = new Date(page.sentAt).toLocaleString()

    const from = document.createElement('div')
    from.className = 'page-from'
    if (page.callbackNumber) {
      from.append('from ')
      const num = document.createElement('span')
      num.className = 'num'
      num.textContent = formatPagerNumber(page.callbackNumber)
      from.append(num)
      if (page.callbackNumber === GHOST_LINE) {
        const tag = document.createElement('span')
        tag.className = 'ghost-tag'
        tag.textContent = 'GHOST'
        from.append(tag)
      }
      const back = document.createElement('button')
      back.type = 'button'
      back.className = 'btn btn-small'
      back.textContent = 'Page back'
      back.setAttribute('aria-label', `Page back ${formatPagerNumber(page.callbackNumber)}`)
      const cb = page.callbackNumber
      back.addEventListener('click', () => opts.onPageBack(cb))
      from.append(back)
    } else {
      from.textContent = 'No callback number'
    }

    li.append(payload, time, from)
    const chips = renderChips(page.payload, opts.onOpenEntry)
    if (chips) li.append(chips)
    return li
  }

  function render(): void {
    opts.list.replaceChildren(...pages.map(row))
    opts.empty.hidden = pages.length > 0
    opts.count.textContent = pages.length ? `(${pages.length})` : ''
  }

  return {
    setAll(list) {
      const seen = new Set<number>()
      pages = [...list]
        .sort((a, b) => b.sentAt - a.sentAt || b.id - a.id)
        .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
        .slice(0, MAX_PAGES)
      render()
    },
    add(page) {
      if (pages.some((p) => p.id === page.id)) return false
      pages = [page, ...pages].slice(0, MAX_PAGES)
      opts.list.prepend(row(page))
      while (opts.list.children.length > MAX_PAGES) opts.list.lastElementChild?.remove()
      opts.empty.hidden = true
      opts.count.textContent = `(${pages.length})`
      return true
    },
    refreshTimes() {
      opts.list.querySelectorAll<HTMLTimeElement>('time[data-sent-at]').forEach((t) => {
        t.textContent = relativeTime(Number(t.dataset.sentAt), now())
      })
    },
    clear() {
      pages = []
      render()
    },
  }
}
