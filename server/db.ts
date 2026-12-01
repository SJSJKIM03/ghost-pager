/**
 * Database layer for Ghost Pager 8282.
 * Uses Node's built-in node:sqlite DatabaseSync.
 */

import type { FastifyInstance } from 'fastify'
import { DatabaseSync } from 'node:sqlite'

const DB_PATH = process.env.DB_PATH ?? './ghost.db'

/**
 * Opens a SQLite database and applies the schema.
 * For file databases: enables foreign_keys and uses WAL mode.
 * For in-memory databases (:memory:): uses default settings.
 * Returns the opened DatabaseSync instance.
 */
export function openDb(path: string = DB_PATH): DatabaseSync {
  const db = new DatabaseSync(path)

  // Enable foreign key support
  db.pragma('foreign_keys = ON')

  // Use WAL mode for file databases (not needed for :memory:)
  if (path !== ':memory:') {
    db.pragma('journal_mode = WAL')
  }

  // Create pagers table
  db.exec(`
    CREATE TABLE IF NOT EXISTS pagers (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      pager_number TEXT    NOT NULL UNIQUE,
      token_hash   TEXT    NOT NULL UNIQUE,
      created_at   INTEGER NOT NULL,
      last_seen    INTEGER NOT NULL,
      welcome_sent INTEGER NOT NULL DEFAULT 0
    )
  `)

  // Create indexes on pagers
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_pagers_pager_number ON pagers (pager_number)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_pagers_token_hash ON pagers (token_hash)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_pagers_last_seen ON pagers (last_seen)
  `)

  // Create pages table
  db.exec(`
    CREATE TABLE IF NOT EXISTS pages (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      pager_id        INTEGER NOT NULL REFERENCES pagers(id) ON DELETE CASCADE,
      payload         TEXT    NOT NULL,
      callback_number TEXT,
      sent_at         INTEGER NOT NULL
    )
  `)

  // Create indexes on pages
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_pages_pager_id_sent_at ON pages (pager_id, sent_at DESC)
  `)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_pages_sent_at ON pages (sent_at)
  `)

  return db
}

/**
 * Fastify plugin that registers the database instance on the app and all routes.
 * Expects deps: { db, now(), config, hub, ghost }
 */
export function registerApi(app: FastifyInstance, deps: {
  db: DatabaseSync
  now: () => number
  config: {
    rateRegIpPerHour: number
    rateSendTokenPer10M: number
    rateSendIpPer10M: number
    rateGhostTokenPerHour: number
  }
  hub: {
    push: (pagerId: number, msg: { type: 'page'; id: number; payload: string; callbackNumber: string | null; sentAt: number }) => void
    closePager: (pagerId: number, code: number) => void
  }
  ghost: {
    handleGhostPage: (senderPagerId: number, senderPagerNumber: string) => void
  }
}): void {
  // Attach deps to app for route handlers to use
  ;(app as any).db = deps.db
  ;(app as any).now = deps.now
  ;(app as any).config = deps.config
  ;(app as any).hub = deps.hub
  ;(app as any).ghost = deps.ghost

  // Initialize rate limit buckets
  const rateLimitBuckets = {
    ipRegistration: new Map<string, import('../../shared/rate-limit/token-bucket.js').BucketState>(),
    tokenSend: new Map<string, import('../../shared/rate-limit/token-bucket.js').BucketState>(),
    ipSend: new Map<string, import('../../shared/rate-limit/token-bucket.js').BucketState>(),
    ghostToken: new Map<string, import('../../shared/rate-limit/token-bucket.js').BucketState>()
  }
  ;(app as any).rateLimitBuckets = rateLimitBuckets

  // Import and register routes
  import('./routes/pagers.js').then(({ registerPagersRoutes }) => {
    registerPagersRoutes(app, {
      db: deps.db,
      now: deps.now,
      config: { rateRegIpPerHour: deps.config.rateRegIpPerHour },
      rateLimitBuckets: { ipRegistration: rateLimitBuckets.ipRegistration },
      hub: deps.hub
    })
  })
  import('./routes/pages.js').then(({ registerPagesRoutes }) => {
    registerPagesRoutes(app, {
      db: deps.db,
      now: deps.now,
      config: {
        rateSendTokenPer10M: deps.config.rateSendTokenPer10M,
        rateSendIpPer10M: deps.config.rateSendIpPer10M
      },
      rateLimitBuckets: {
        tokenSend: rateLimitBuckets.tokenSend,
        ipSend: rateLimitBuckets.ipSend
      },
      hub: deps.hub,
      ghost: deps.ghost
    })
  })
  import('./routes/healthz.js').then(({ registerHealthzRoute }) => {
    registerHealthzRoute(app)
  })
}

// Export a default instance for the server
export const db = openDb()
