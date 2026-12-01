/**
 * Unit tests for server/sweeper.ts
 * Validates TTL sweep behavior.
 */

import { describe, it, expect } from 'vitest'
import { runSweep } from './sweeper.js'

describe('runSweep', () => {
  let db: import('node:sqlite').DatabaseSync

  beforeEach(() => {
    db = new (require('node:sqlite').DatabaseSync)(':memory:')
    // Use exec to set pragma since DatabaseSync doesn't have .pragma() in all Node versions
    db.exec('PRAGMA foreign_keys = ON')
  })

  it('deletes pages older than 7 days', () => {
    // Create tables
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

    // Insert a pager
    db.exec(`INSERT INTO pagers (pager_number, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)`, [
      '01234567890',
      'hash1',
      Date.now(),
      Date.now()
    ])

    // Insert pages: some old (to be deleted), some recent (to be kept)
    const now = Date.now()
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000
    const threeDaysAgo = now - 3 * 24 * 60 * 60 * 1000

    db.exec(`INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)`, [
      1,
      '8282',
      null,
      sevenDaysAgo - 1000 // old - should be deleted
    ])
    db.exec(`INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)`, [
      1,
      '1004',
      '01200000001',
      threeDaysAgo // recent - should be kept
    ])
    db.exec(`INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)`, [
      1,
      '9999',
      '01200000002',
      now // very recent - should be kept
    ])

    // Run sweep
    const result = runSweep(db, now)

    expect(result.deletedPages).toBe(1)

    // Verify old page is gone, recent ones remain
    const remaining = db.prepare(`SELECT COUNT(*) as cnt FROM pages`).all() as { cnt: number }[]
    expect(remaining[0].cnt).toBe(2)
  })

  it('deletes pagers inactive for 30+ days (cascades to pages)', () => {
    // Create tables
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

    const now = Date.now()
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000
    const fiveDaysAgo = now - 5 * 24 * 60 * 60 * 1000

    // Insert two pagers: one old (to be deleted), one recent
    db.exec(`INSERT INTO pagers (pager_number, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)`, [
      '01200000001',
      'hash1',
      thirtyDaysAgo - 1000,
      thirtyDaysAgo - 1000 // old - should be deleted
    ])
    db.exec(`INSERT INTO pagers (pager_number, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)`, [
      '01200000002',
      'hash2',
      fiveDaysAgo,
      fiveDaysAgo // recent - should be kept
    ])

    // Add pages to both
    db.exec(`INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)`, [
      1,
      '8282',
      null,
      thirtyDaysAgo - 500
    ])
    db.exec(`INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)`, [
      2,
      '1004',
      null,
      fiveDaysAgo - 100
    ])

    // Run sweep
    const result = runSweep(db, now)

    expect(result.deletedPagers).toBe(1)
    expect(result.deletedPages).toBe(1) // cascade delete

    // Verify old pager and its page are gone
    const pagersRemaining = db.prepare(`SELECT COUNT(*) as cnt FROM pagers`).all() as { cnt: number }[]
    const pagesRemaining = db.prepare(`SELECT COUNT(*) as cnt FROM pages`).all() as { cnt: number }[]
    expect(pagersRemaining[0].cnt).toBe(1)
    expect(pagesRemaining[0].cnt).toBe(1)
  })

  it('handles empty tables gracefully', () => {
    // Create tables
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

    const now = Date.now()
    const result = runSweep(db, now)

    expect(result.deletedPages).toBe(0)
    expect(result.deletedPagers).toBe(0)
  })
})
