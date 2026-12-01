/**
 * TTL sweeper for Ghost Pager 8282.
 * Deletes expired pages (7 days) and inactive pagers (30 days).
 */

import type { DatabaseSync } from 'node:sqlite'

const PAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
const PAGER_INACTIVITY_MS = 30 * 24 * 60 * 60 * 1000 // 30 days

/**
 * Deletes pages older than 7 days and pagers inactive for 30+ days.
 * now: Unix ms (injected for deterministic tests).
 * Returns counts of deleted rows for logging / test assertions.
 */
export function runSweep(db: DatabaseSync, now: number): { deletedPages: number; deletedPagers: number } {
  const pageCutoff = now - PAGE_TTL_MS
  const pagerCutoff = now - PAGER_INACTIVITY_MS

  // Delete old pages
  const pageResult = db.exec(`DELETE FROM pages WHERE sent_at < ?`, [pageCutoff])
  const deletedPages = pageResult.changes

  // Delete inactive pagers (cascades to their remaining pages)
  const pagerResult = db.exec(`DELETE FROM pagers WHERE last_seen < ?`, [pagerCutoff])
  const deletedPagers = pagerResult.changes

  return { deletedPages, deletedPagers }
}
