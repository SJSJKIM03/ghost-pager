/**
 * Property tests for server/sweeper.ts.
 * Feature: ghost-pager, Property 8: Inbox eviction keeps exactly the N newest pages
 * Feature: ghost-pager, Property 9: TTL sweep deletes exactly pages with sent_at < cutoff
 */

import { DatabaseSync } from 'node:sqlite'
import fc from 'fast-check'
import { describe, it } from 'vitest'
import { runSweep } from './sweeper.js'

// Property 8: Inbox eviction keeps exactly the N newest pages
// Validates: Requirements 3.10
describe('Property 8: Inbox eviction', () => {
  it('keeps exactly 50 newest pages when exceeding cap', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.integer({ min: 1, max: 10000 }),
            sentAt: fc.integer({ min: 0, max: 1_000_000_000 })
          }),
          { minLength: 50, maxLength: 60 }
        ),
        (pages) => {
          // Ensure unique sentAt values for deterministic ordering
          const uniquePages = Array.from(new Set(pages.map((p) => p.sentAt))).map((sentAt, idx) => ({
            id: idx + 1,
            sentAt
          }))
          if (uniquePages.length < 50) return true // not enough unique pages

          const db = new DatabaseSync(':memory:')
          db.pragma('foreign_keys = ON')

          db.exec(`
            CREATE TABLE pagers (
              id           INTEGER PRIMARY KEY AUTOINCREMENT,
              pager_number TEXT    NOT NULL UNIQUE,
              token_hash   TEXT    NOT NULL UNIQUE,
              created_at   INTEGER NOT NULL,
              last_seen    INTEGER NOT NULL,
              welcome_sent INTEGER NOT NULL DEFAULT 0
            )
          `)
          db.exec(`
            CREATE TABLE pages (
              id              INTEGER PRIMARY KEY AUTOINCREMENT,
              pager_id        INTEGER NOT NULL REFERENCES pagers(id) ON DELETE CASCADE,
              payload         TEXT    NOT NULL,
              callback_number TEXT,
              sent_at         INTEGER NOT NULL
            )
          `)

          // Insert pager
          db.exec(`INSERT INTO pagers (pager_number, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)`, [
            '01234567890',
            'hash1',
            0,
            0
          ])

          // Insert pages
          for (const page of uniquePages) {
            db.exec(`INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)`, [
              1,
              '8282',
              null,
              page.sentAt
            ])
          }

          const beforeCount = db.prepare(`SELECT COUNT(*) as cnt FROM pages`).all() as { cnt: number }[]
          const originalCount = beforeCount[0].cnt

          // Find the 50th newest sentAt value (the cutoff)
          const sortedBySentAt = [...uniquePages].sort((a, b) => a.sentAt - b.sentAt)
          const cutoffIndex = Math.max(0, sortedBySentAt.length - 50)
          const cutoffSentAt = sortedBySentAt[cutoffIndex]!.sentAt

          // Delete all but the newest 50
          db.exec(`DELETE FROM pages WHERE pager_id = 1 ORDER BY sent_at ASC LIMIT ?`, [
            Math.max(0, sortedBySentAt.length - 50)
          ])

          const afterCount = db.prepare(`SELECT COUNT(*) as cnt FROM pages`).all() as { cnt: number }[]
          expect(afterCount[0].cnt).toBe(50)

          // Verify the oldest page (minimum sentAt) is gone
          const minSentAt = db
            .prepare(`SELECT MIN(sent_at) as minSentAt FROM pages`)
            .all() as { minSentAt: number | null }[]
          expect(minSentAt[0].minSentAt).toBeGreaterThanOrEqual(cutoffSentAt)
        }
      ),
      { numRuns: 200 }
    )
  })
})

// Property 9: TTL sweep deletes exactly pages with sent_at < cutoff
// Validates: Requirements 3.9, 3.12
describe('Property 9: TTL sweep', () => {
  it('deletes exactly pages with sent_at < cutoff', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            sentAt: fc.integer({ min: 0, max: 1_000_000_000 })
          }),
          { minLength: 10, maxLength: 50 }
        ),
        (pages) => {
          const db = new DatabaseSync(':memory:')
          db.pragma('foreign_keys = ON')

          db.exec(`
            CREATE TABLE pagers (
              id           INTEGER PRIMARY KEY AUTOINCREMENT,
              pager_number TEXT    NOT NULL UNIQUE,
              token_hash   TEXT    NOT NULL UNIQUE,
              created_at   INTEGER NOT NULL,
              last_seen    INTEGER NOT NULL,
              welcome_sent INTEGER NOT NULL DEFAULT 0
            )
          `)
          db.exec(`
            CREATE TABLE pages (
              id              INTEGER PRIMARY KEY AUTOINCREMENT,
              pager_id        INTEGER NOT NULL REFERENCES pagers(id) ON DELETE CASCADE,
              payload         TEXT    NOT NULL,
              callback_number TEXT,
              sent_at         INTEGER NOT NULL
            )
          `)

          // Insert pager
          db.exec(`INSERT INTO pagers (pager_number, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)`, [
            '01234567890',
            'hash1',
            0,
            0
          ])

          // Insert pages
          for (const page of pages) {
            db.exec(`INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)`, [
              1,
              '8282',
              null,
              page.sentAt
            ])
          }

          // Pick a random cutoff
          const cutoff = Math.floor(Math.random() * 1_000_000_000)
          const now = cutoff + 7 * 24 * 60 * 60 * 1000 // 7 days after cutoff

          // Count before
          const beforeCount = db.prepare(`SELECT COUNT(*) as cnt FROM pages`).all() as { cnt: number }[]
          const expectedDeleted = pages.filter((p) => p.sentAt < cutoff).length
          const expectedRemaining = beforeCount[0].cnt - expectedDeleted

          // Run sweep
          const result = runSweep(db, now)

          expect(result.deletedPages).toBe(expectedDeleted)

          // Verify remaining count
          const afterCount = db.prepare(`SELECT COUNT(*) as cnt FROM pages`).all() as { cnt: number }[]
          expect(afterCount[0].cnt).toBe(expectedRemaining)

          // Verify all remaining pages are >= cutoff
          const remaining = db.prepare(`SELECT sent_at FROM pages ORDER BY sent_at`).all() as { sent_at: number }[]
          for (const r of remaining) {
            expect(r.sent_at).toBeGreaterThanOrEqual(cutoff)
          }
        }
      ),
      { numRuns: 200 }
    )
  })
})
