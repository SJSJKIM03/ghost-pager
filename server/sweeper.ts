/**
 * TTL sweeper (design: TTL Sweeper; requirements 3.9, 3.11, 3.12).
 * Pages older than 7 days and pagers idle for 30 days are deleted; the pager delete cascades.
 * `now` is injected so tests are deterministic; main.ts runs it every 60 s.
 */
import type { DatabaseSync } from 'node:sqlite'
import { PAGE_TTL_MS, PAGER_IDLE_MS } from './db.js'

export function runSweep(db: DatabaseSync, now: number): { deletedPages: number; deletedPagers: number } {
  const pages = db.prepare('DELETE FROM pages WHERE sent_at < ?').run(now - PAGE_TTL_MS)
  const pagers = db.prepare('DELETE FROM pagers WHERE last_seen < ?').run(now - PAGER_IDLE_MS)
  return { deletedPages: Number(pages.changes), deletedPagers: Number(pagers.changes) }
}
