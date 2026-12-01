/**
 * Builds the Fastify app: security headers, REST API, WebSocket, static PWA (design: Architecture).
 * Everything time- or randomness-dependent is injected so tests are deterministic.
 */
import fs from 'node:fs'
import path from 'node:path'
import fastifyStatic from '@fastify/static'
import fastifyWebsocket from '@fastify/websocket'
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify'
import raw from '../shared/codebook/codebook.json' with { type: 'json' }
import type { CodebookEntry } from '../shared/codebook/types.js'
import { validateCodebook } from '../shared/codebook/validate-codebook.js'
import type { Config } from './config.js'
import { PagerStore } from './db.js'
import { cryptoRandom, Ghost, type Random } from './ghost.js'
import { Hub } from './hub.js'
import { registerSecurityHeaders } from './middleware/security-headers.js'
import { createLimiters, type Limiters } from './rate-limits.js'
import { registerApi } from './routes/api.js'
import { registerWs } from './ws.js'

export interface BuildOptions {
  config: Config
  store: PagerStore
  now?: () => number
  random?: Random
  setTimer?: (fn: () => void, ms: number) => unknown
  entries?: readonly CodebookEntry[]
  logger?: FastifyServerOptions['logger']
}

export interface Built {
  app: FastifyInstance
  hub: Hub
  ghost: Ghost
  limiters: Limiters
}

/** Logs method, path and status only: never bodies, headers, tokens or IP addresses (8.7). */
export const privacyLogger: FastifyServerOptions['logger'] = {
  level: 'info',
  serializers: {
    req: (req: { method?: string; url?: string }) => ({ method: req.method, url: (req.url ?? '').split('?')[0] }),
    res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
  },
}

export async function buildApp(o: BuildOptions): Promise<Built> {
  const now = o.now ?? Date.now
  const random = o.random ?? cryptoRandom
  const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms).unref())
  const entries = o.entries ?? validateCodebook(raw).entries

  const app = Fastify({
    logger: o.logger ?? false,
    bodyLimit: 1024, // requirement 8.3
    trustProxy: false, // client IP is read explicitly in middleware/ip.ts
    // Strict validation: Fastify's defaults silently strip unknown fields and coerce types.
    ajv: { customOptions: { removeAdditional: false, coerceTypes: false, useDefaults: false } },
  })

  const hub = new Hub()
  const limiters = createLimiters(o.config.rate)
  const ghost = new Ghost({
    store: o.store,
    hub,
    limiter: limiters.ghostByPager,
    entries,
    now,
    setTimer,
    random,
    welcomeDelay: o.config.ghostWelcomeDelayMs,
    replyDelay: o.config.ghostReplyDelayMs,
  })

  app.setErrorHandler((err: { validation?: unknown; statusCode?: number; message?: string }, _req, reply) => {
    if (err.validation) return reply.code(400).send({ error: 'invalid request' })
    if (err.statusCode === 413) return reply.code(413).send({ error: 'payload too large' })
    if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
      return reply.code(err.statusCode).send({ error: 'bad request' })
    }
    app.log.error({ msg: err.message }, 'unhandled error')
    return reply.code(500).send({ error: 'internal server error' })
  })

  app.addHook('onClose', async () => ghost.stop())
  registerSecurityHeaders(app)
  await app.register(fastifyWebsocket, { options: { maxPayload: 4096 } })
  registerApi(app, { store: o.store, hub, ghost, limiters, now })
  registerWs(app, { store: o.store, hub, ghost, now, config: o.config })

  const staticDir = o.config.staticDir ? path.resolve(o.config.staticDir) : null
  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    await app.register(fastifyStatic, {
      root: staticDir,
      prefix: '/',
      index: ['index.html'],
      setHeaders(res, filePath) {
        // @fastify/static 11 passes the FastifyReply here.
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.header('Cache-Control', 'public, max-age=31536000, immutable')
        } else if (/\.(woff2|png|svg)$/.test(filePath)) {
          res.header('Cache-Control', 'public, max-age=604800')
        } else if (filePath.endsWith('.html')) {
          // no-transform: Cloudflare must not inject its analytics beacon or JS-detection script
          // (both third-party, and both blocked by our CSP, which would log console errors).
          res.header('Cache-Control', 'no-cache, no-transform')
        } else {
          res.header('Cache-Control', 'no-cache')
        }
      },
    })
    // SPA fallback: unknown GET navigations get the app shell; API misses stay JSON 404s.
    app.setNotFoundHandler((req, reply) => {
      const wantsHtml = (req.headers.accept ?? '').includes('text/html')
      if (req.method === 'GET' && wantsHtml && !req.url.startsWith('/api/') && req.url !== '/ws') {
        return reply.header('Cache-Control', 'no-cache, no-transform').sendFile('index.html')
      }
      return reply.code(404).send({ error: 'not found' })
    })
  } else {
    app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'not found' }))
  }

  return { app, hub, ghost, limiters }
}
