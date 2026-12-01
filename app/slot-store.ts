/**
 * Slot-scoped localStorage access (design: app/slot-store.ts; requirements 1.10, 1.13, 3.14, 6.3).
 * Several pagers can live on one device: slot N keeps its keys under `ghost-pager:slot{N}:`.
 */

export interface SlotStore {
  readonly slot: number
  getToken(): string | null
  setToken(token: string): void
  clearSlot(): void
  getMuted(): boolean
  setMuted(muted: boolean): void
  getAddressBook(): string[]
  setAddressBook(book: string[]): void
  remember(number: string): void
  getPagerNumber(): string | null
  setPagerNumber(n: string): void
}

export const MAX_ADDRESS_BOOK = 12
const NUMBER_RE = /^012\d{8}$/

export function keyFor(slot: number, name: string): string {
  return `ghost-pager:slot${slot}:${name}`
}

/** Parses `?slot=N` (N >= 1); anything else means slot 1. */
export function parseSlot(search: string): number {
  const raw = new URLSearchParams(search).get('slot')
  if (raw === null || !/^\d{1,2}$/.test(raw)) return 1
  const n = Number(raw)
  return n >= 1 ? n : 1
}

/** Lowest slot N >= 2 without a stored token (resolved design decision 4). */
export function nextFreeSlot(storage: Storage): number {
  for (let n = 2; n < 100; n++) {
    if (storage.getItem(keyFor(n, 'token')) === null) return n
  }
  return 99
}

export function createSlotStore(slot: number, storage: Storage = localStorage): SlotStore {
  const k = (name: string) => keyFor(slot, name)

  function readBook(): string[] {
    try {
      const parsed: unknown = JSON.parse(storage.getItem(k('addressBook')) ?? '[]')
      if (!Array.isArray(parsed)) return []
      // localStorage is user-controlled input: keep only well-formed numbers.
      return parsed.filter((x): x is string => typeof x === 'string' && NUMBER_RE.test(x)).slice(0, MAX_ADDRESS_BOOK)
    } catch {
      return []
    }
  }

  return {
    slot,
    getToken: () => {
      const t = storage.getItem(k('token'))
      return t && /^[0-9a-f]{64}$/.test(t) ? t : null
    },
    setToken: (token) => storage.setItem(k('token'), token),
    clearSlot: () => {
      const prefix = `ghost-pager:slot${slot}:`
      const doomed: string[] = []
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i)
        if (key?.startsWith(prefix)) doomed.push(key)
      }
      for (const key of doomed) storage.removeItem(key)
    },
    getMuted: () => storage.getItem(k('muted')) === '1',
    setMuted: (muted) => storage.setItem(k('muted'), muted ? '1' : '0'),
    getAddressBook: readBook,
    setAddressBook: (book) => storage.setItem(k('addressBook'), JSON.stringify(book.slice(0, MAX_ADDRESS_BOOK))),
    remember: (number) => {
      if (!NUMBER_RE.test(number)) return
      const book = [number, ...readBook().filter((n) => n !== number)].slice(0, MAX_ADDRESS_BOOK)
      storage.setItem(k('addressBook'), JSON.stringify(book))
    },
    getPagerNumber: () => {
      const n = storage.getItem(k('pagerNumber'))
      return n && NUMBER_RE.test(n) ? n : null
    },
    setPagerNumber: (n) => storage.setItem(k('pagerNumber'), n),
  }
}
