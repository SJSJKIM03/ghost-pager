import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import raw from '../shared/codebook/codebook.json' with { type: 'json' }
import type { CodebookEntry } from '../shared/codebook/types.js'
import { openDb, PagerStore } from './db.js'
import { cryptoRandom, delayIn, GHOST_LINE, Ghost, pickGhostReply, WELCOME_PAYLOAD } from './ghost.js'
import { Hub } from './hub.js'
import { Limiter } from './rate-limits.js'

const entries = (raw as { entries: CodebookEntry[] }).entries

function setup(capacity = 10) {
  const store = new PagerStore(openDb(':memory:'))
  const hub = new Hub()
  const timers: Array<() => void> = []
  const clock = { now: 1_000_000 }
  const ghost = new Ghost({
    store,
    hub,
    limiter: new Limiter(capacity, 3_600_000),
    entries,
    now: () => clock.now,
    setTimer: (fn) => timers.push(fn),
    random: () => 0.42,
    welcomeDelay: { min: 2000, max: 3000 },
    replyDelay: { min: 3000, max: 6000 },
  })
  const pager = store.createPager('01200001111', 'f'.repeat(64), clock.now)
  const flush = () => timers.splice(0).forEach((fn) => fn())
  return { store, hub, ghost, pager, clock, flush, timers }
}

describe('cryptoRandom (regression: crashed the server on the first hello)', () => {
  it('returns floats in [0, 1) without throwing', () => {
    for (let i = 0; i < 2000; i++) {
      const r = cryptoRandom()
      expect(r).toBeGreaterThanOrEqual(0)
      expect(r).toBeLessThan(1)
    }
  })

  it('delayIn with the real generator stays inside the configured range', () => {
    for (let i = 0; i < 500; i++) {
      const d = delayIn({ min: 2000, max: 3000 }, cryptoRandom)
      expect(d).toBeGreaterThanOrEqual(2000)
      expect(d).toBeLessThanOrEqual(3000)
    }
  })
})

describe('ghost line (requirements 5.6–5.8)', () => {
  it('welcomes a pager exactly once with 8282*1004 from the ghost line', () => {
    const { store, ghost, pager, flush } = setup()
    expect(ghost.welcome(pager.id)).toBe(true)
    expect(ghost.welcome(pager.id)).toBe(false)
    flush()
    const pages = store.allPages(pager.id)
    expect(pages).toHaveLength(1)
    expect(pages[0]).toMatchObject({ payload: WELCOME_PAYLOAD, callbackNumber: GHOST_LINE })
  })

  it('replies with a sourced code and never repeats the previous reply', () => {
    const { store, ghost, pager, flush } = setup()
    const codes: string[] = []
    for (let i = 0; i < 6; i++) {
      const code = ghost.handleGhostPage(pager.id)
      expect(code).not.toBeNull()
      codes.push(code!)
      flush()
    }
    for (let i = 1; i < codes.length; i++) expect(codes[i]).not.toBe(codes[i - 1])
    const sourced = new Set(entries.filter((e) => e.status === 'sourced').map((e) => e.code))
    for (const c of codes) expect(sourced.has(c)).toBe(true)
    expect(store.allPages(pager.id).every((p) => p.callbackNumber === GHOST_LINE)).toBe(true)
  })

  it('stays silent once the ghost bucket is empty (10 per hour, then one every 6 minutes)', () => {
    const { ghost, pager, clock } = setup(10)
    for (let i = 0; i < 10; i++) expect(ghost.handleGhostPage(pager.id)).not.toBeNull()
    expect(ghost.handleGhostPage(pager.id)).toBeNull()
    clock.now += 6 * 60 * 1000
    expect(ghost.handleGhostPage(pager.id)).not.toBeNull()
  })

  it('does not deliver to a pager destroyed before the reply fires', () => {
    const { store, ghost, pager, flush } = setup()
    ghost.handleGhostPage(pager.id)
    store.deletePager(pager.id)
    expect(() => flush()).not.toThrow()
  })

  it('pickGhostReply: for any random value and previous code, the pick is sourced and differs from previous', () => {
    const sourcedCodes = entries.filter((e) => e.status === 'sourced').map((e) => e.code)
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), fc.constantFrom(...sourcedCodes), (r, prev) => {
        const pick = pickGhostReply(entries, prev, () => r)
        expect(sourcedCodes).toContain(pick)
        expect(pick).not.toBe(prev)
        return true
      }),
      { numRuns: 200 },
    )
  })
})
