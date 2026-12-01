/**
 * Property 8: Inbox eviction keeps exactly the N newest pages (requirement 3.10).
 * Property 9: TTL sweep deletes exactly the pages with sent_at < cutoff (requirements 3.9, 3.12).
 * Both run against the real PagerStore / runSweep on an in-memory node:sqlite database.
 */
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { INBOX_CAP, openDb, PAGE_TTL_MS, PagerStore } from './db.js'
import { runSweep } from './sweeper.js'

function freshStore() {
  const store = new PagerStore(openDb(':memory:'))
  const pager = store.createPager('01200000001', 'h'.repeat(64), 0)
  return { store, pager }
}

describe('Property 8: Inbox eviction keeps exactly the N newest pages', () => {
  it('after any sequence of inserts the inbox holds min(n, 50) pages: exactly the newest ones', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 0, max: 1_000_000 }), { minLength: 1, maxLength: 120 }),
        (sentAts) => {
          const { store, pager } = freshStore()
          // Insert in chronological order, as the server does (sent_at = now at insert time).
          const sorted = [...sentAts].sort((a, b) => a - b)
          for (const t of sorted) store.addPage(pager.id, '8282', null, t)
          const kept = store.allPages(pager.id).map((p) => p.sentAt)
          const expected = sorted.slice(-INBOX_CAP).reverse()
          expect(kept).toEqual(expected)
          expect(kept.length).toBe(Math.min(sorted.length, INBOX_CAP))
          store.db.close()
          return true
        },
      ),
      { numRuns: 200 },
    )
  })

  it('the 51st insert evicts exactly the oldest page', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.integer({ min: 1, max: 1_000_000 }), { minLength: 51, maxLength: 51 }), (sentAts) => {
        const { store, pager } = freshStore()
        const sorted = [...sentAts].sort((a, b) => a - b)
        for (const t of sorted.slice(0, 50)) store.addPage(pager.id, '1004', null, t)
        expect(store.allPages(pager.id)).toHaveLength(50)
        store.addPage(pager.id, '1004', null, sorted[50]!)
        const kept = store.allPages(pager.id).map((p) => p.sentAt)
        expect(kept).toHaveLength(50)
        expect(kept).not.toContain(sorted[0])
        expect(kept).toContain(sorted[50])
        store.db.close()
        return true
      }),
      { numRuns: 200 },
    )
  })
})

describe('Property 9: TTL sweep deletes exactly the pages with sent_at < cutoff', () => {
  it('for any page ages and any now, exactly the expired pages are removed', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 20 * 24 * 3600 * 1000 }), { minLength: 0, maxLength: 49 }),
        fc.integer({ min: 0, max: 20 * 24 * 3600 * 1000 }),
        (sentAts, now) => {
          const { store, pager } = freshStore()
          // Keep the pager itself alive: last_seen = now.
          store.touch(pager.id, now)
          for (const t of sentAts) store.addPage(pager.id, '486', null, t)
          const cutoff = now - PAGE_TTL_MS
          const { deletedPages, deletedPagers } = runSweep(store.db, now)
          const left = store.allPages(pager.id).map((p) => p.sentAt)
          expect(deletedPagers).toBe(0)
          expect(deletedPages).toBe(sentAts.filter((t) => t < cutoff).length)
          expect([...left].sort((a, b) => a - b)).toEqual(sentAts.filter((t) => t >= cutoff).sort((a, b) => a - b))
          store.db.close()
          return true
        },
      ),
      { numRuns: 200 },
    )
  })
})
