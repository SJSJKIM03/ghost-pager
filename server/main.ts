/**
 * Server entry: config from env, SQLite, Fastify, TTL sweeper, graceful shutdown.
 */
import { buildApp, privacyLogger } from './app.js'
import { readConfig } from './config.js'
import { openDb, PagerStore } from './db.js'
import { runSweep } from './sweeper.js'

const config = readConfig()
const db = openDb(config.dbPath)
const store = new PagerStore(db)
const { app, limiters } = await buildApp({ config, store, logger: privacyLogger })

const sweep = () => {
  try {
    const now = Date.now()
    const r = runSweep(db, now)
    for (const l of Object.values(limiters)) l.prune(now)
    if (r.deletedPages || r.deletedPagers) app.log.info(r, 'ttl sweep')
  } catch (err) {
    app.log.error({ msg: (err as Error).message }, 'ttl sweep failed')
  }
}
sweep()
const sweeper = setInterval(sweep, config.sweepIntervalMs)

let closing = false
async function shutdown(signal: string): Promise<void> {
  if (closing) return
  closing = true
  app.log.info({ signal }, 'shutting down')
  clearInterval(sweeper)
  try {
    await app.close()
  } finally {
    db.close()
    process.exit(0)
  }
}
process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))

await app.listen({ port: config.port, host: config.host })
