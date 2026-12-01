/**
 * SQLite storage with Node's built-in node:sqlite (design: SQLite Schema; requirements 1.9, 3.9–3.11).
 * All SQL lives here; routes and the WebSocket handler use the PagerStore methods.
 */
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const PAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const PAGER_IDLE_MS = 30 * 24 * 60 * 60 * 1000
export const INBOX_CAP = 50

const SCHEMA = `
CREATE TABLE IF NOT EXISTS pagers (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  pager_number TEXT    NOT NULL UNIQUE,
  token_hash   TEXT    NOT NULL UNIQUE,
  created_at   INTEGER NOT NULL,
  last_seen    INTEGER NOT NULL,
  welcome_sent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_pagers_last_seen ON pagers (last_seen);

CREATE TABLE IF NOT EXISTS pages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  pager_id        INTEGER NOT NULL REFERENCES pagers(id) ON DELETE CASCADE,
  payload         TEXT    NOT NULL,
  callback_number TEXT,
  sent_at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pages_pager_id_sent_at ON pages (pager_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_pages_sent_at          ON pages (sent_at);
`
// pager_number and token_hash are UNIQUE, which already gives them indexes.

export interface PagerRow {
  id: number
  pagerNumber: string
  createdAt: number
  lastSeen: number
  welcomeSent: boolean
}

export interface PageRow {
  id: number
  payload: string
  callbackNumber: string | null
  sentAt: number
}

export function openDb(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true })
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA foreign_keys = ON')
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL')
    db.exec('PRAGMA synchronous = NORMAL')
    db.exec('PRAGMA busy_timeout = 2000')
  }
  db.exec(SCHEMA)
  return db
}

type Row = Record<string, unknown>
const toPager = (r: Row): PagerRow => ({
  id: Number(r.id),
  pagerNumber: String(r.pager_number),
  createdAt: Number(r.created_at),
  lastSeen: Number(r.last_seen),
  welcomeSent: Number(r.welcome_sent) === 1,
})
const toPage = (r: Row): PageRow => ({
  id: Number(r.id),
  payload: String(r.payload),
  callbackNumber: r.callback_number === null || r.callback_number === undefined ? null : String(r.callback_number),
  sentAt: Number(r.sent_at),
})

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed/i.test(err.message)
}

export class PagerStore {
  private readonly q

  constructor(readonly db: DatabaseSync) {
    this.q = {
      insertPager: db.prepare('INSERT INTO pagers (pager_number, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)'),
      byToken: db.prepare('SELECT * FROM pagers WHERE token_hash = ?'),
      byNumber: db.prepare('SELECT * FROM pagers WHERE pager_number = ?'),
      byId: db.prepare('SELECT * FROM pagers WHERE id = ?'),
      touch: db.prepare('UPDATE pagers SET last_seen = ? WHERE id = ?'),
      deletePager: db.prepare('DELETE FROM pagers WHERE id = ?'),
      markWelcome: db.prepare('UPDATE pagers SET welcome_sent = 1 WHERE id = ? AND welcome_sent = 0'),
      trimInbox: db.prepare(
        `DELETE FROM pages WHERE pager_id = ? AND id NOT IN (
           SELECT id FROM pages WHERE pager_id = ? ORDER BY sent_at DESC, id DESC LIMIT ?)`,
      ),
      insertPage: db.prepare('INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)'),
      inbox: db.prepare('SELECT * FROM pages WHERE pager_id = ? AND sent_at >= ? ORDER BY sent_at DESC, id DESC LIMIT ?'),
      allPages: db.prepare('SELECT * FROM pages WHERE pager_id = ? ORDER BY sent_at DESC, id DESC'),
    }
  }

  /** Inserts a pager; throws a UNIQUE violation if the number (or token hash) is taken. */
  createPager(pagerNumber: string, tokenHash: string, now: number): PagerRow {
    const r = this.q.insertPager.run(pagerNumber, tokenHash, now, now)
    return { id: Number(r.lastInsertRowid), pagerNumber, createdAt: now, lastSeen: now, welcomeSent: false }
  }

  findByTokenHash(hash: string): PagerRow | null {
    const r = this.q.byToken.get(hash) as Row | undefined
    return r ? toPager(r) : null
  }

  findByNumber(pagerNumber: string): PagerRow | null {
    const r = this.q.byNumber.get(pagerNumber) as Row | undefined
    return r ? toPager(r) : null
  }

  findById(id: number): PagerRow | null {
    const r = this.q.byId.get(id) as Row | undefined
    return r ? toPager(r) : null
  }

  touch(id: number, now: number): void {
    this.q.touch.run(now, id)
  }

  /** Deletes the pager; its pages go with it (ON DELETE CASCADE). */
  deletePager(id: number): boolean {
    return Number(this.q.deletePager.run(id).changes) > 0
  }

  /** True exactly once per pager: the first caller claims the ghost welcome (requirement 5.6). */
  claimWelcome(id: number): boolean {
    return Number(this.q.markWelcome.run(id).changes) === 1
  }

  /**
   * Stores a page and keeps at most INBOX_CAP pages for the recipient, evicting the oldest
   * first (requirement 3.10). Eviction and insert run in one transaction.
   */
  addPage(pagerId: number, payload: string, callbackNumber: string | null, now: number): PageRow {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.q.trimInbox.run(pagerId, pagerId, INBOX_CAP - 1)
      const r = this.q.insertPage.run(pagerId, payload, callbackNumber, now)
      this.db.exec('COMMIT')
      return { id: Number(r.lastInsertRowid), payload, callbackNumber, sentAt: now }
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
  }

  /** Non-expired pages, newest first, at most INBOX_CAP (requirement 3.16). */
  inbox(pagerId: number, now: number): PageRow[] {
    return (this.q.inbox.all(pagerId, now - PAGE_TTL_MS, INBOX_CAP) as Row[]).map(toPage)
  }

  /** Every stored page of a pager, expired or not (tests and diagnostics). */
  allPages(pagerId: number): PageRow[] {
    return (this.q.allPages.all(pagerId) as Row[]).map(toPage)
  }
}
