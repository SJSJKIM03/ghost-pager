import { describe, expect, it } from 'vitest'
import { openDb, PAGE_TTL_MS, PAGER_IDLE_MS, PagerStore } from './db.js'
import { runSweep } from './sweeper.js'

describe('runSweep (requirements 3.9, 3.11, 3.12)', () => {
  it('deletes pages older than 7 days and keeps newer ones', () => {
    const store = new PagerStore(openDb(':memory:'))
    const now = 10 * PAGE_TTL_MS
    const p = store.createPager('01211112222', 'a'.repeat(64), now)
    store.addPage(p.id, '8282', null, now - PAGE_TTL_MS - 1)
    store.addPage(p.id, '1004', null, now - PAGE_TTL_MS)
    store.addPage(p.id, '486', null, now)
    expect(runSweep(store.db, now)).toEqual({ deletedPages: 1, deletedPagers: 0 })
    expect(store.allPages(p.id).map((x) => x.payload)).toEqual(['486', '1004'])
  })

  it('deletes pagers idle for 30 days, cascading their pages', () => {
    const store = new PagerStore(openDb(':memory:'))
    const now = 100 * PAGER_IDLE_MS
    const idle = store.createPager('01233334444', 'b'.repeat(64), now - PAGER_IDLE_MS - 1)
    const active = store.createPager('01255556666', 'c'.repeat(64), now)
    store.addPage(idle.id, '8282', null, now)
    const r = runSweep(store.db, now)
    expect(r.deletedPagers).toBe(1)
    expect(store.findById(idle.id)).toBeNull()
    expect(store.findById(active.id)).not.toBeNull()
    expect(store.allPages(idle.id)).toEqual([])
  })

  it('inbox() hides expired pages even before the sweep runs (3.16)', () => {
    const store = new PagerStore(openDb(':memory:'))
    const now = 3 * PAGE_TTL_MS
    const p = store.createPager('01277778888', 'd'.repeat(64), now)
    store.addPage(p.id, '7942', null, now - PAGE_TTL_MS - 5)
    store.addPage(p.id, '0024', null, now - 5)
    expect(store.inbox(p.id, now).map((x) => x.payload)).toEqual(['0024'])
  })

  it('claimWelcome is true exactly once per pager (5.6)', () => {
    const store = new PagerStore(openDb(':memory:'))
    const p = store.createPager('01212121212', 'e'.repeat(64), 0)
    expect(store.claimWelcome(p.id)).toBe(true)
    expect(store.claimWelcome(p.id)).toBe(false)
  })
})
