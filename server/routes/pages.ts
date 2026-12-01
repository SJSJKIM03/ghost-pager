/**
 * Page sending and inbox routes for Ghost Pager 8282.
 * POST /api/pages (send), GET /api/inbox (retrieve)
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { createHash } from 'node:crypto'
import type { AuthenticatedRequest } from '../middleware/auth.js'
import type { BucketState } from '../../shared/rate-limit/token-bucket.js'
import { createBucket, consume } from '../../shared/rate-limit/token-bucket.js'
import { parsePagerNumber, formatPagerNumber, validateMessage } from '../../shared/validation/index.js'

export interface PagesDependencies {
  db: import('node:sqlite').DatabaseSync
  now: () => number
  config: {
    rateSendTokenPer10M: number
    rateSendIpPer10M: number
  }
  rateLimitBuckets: {
    tokenSend: Map<string, BucketState>
    ipSend: Map<string, BucketState>
  }
  hub: {
    push: (pagerId: number, msg: { type: 'page'; id: number; payload: string; callbackNumber: string | null; sentAt: number }) => void
  }
  ghost: {
    handleGhostPage: (senderPagerId: number, senderPagerNumber: string) => void
  }
}

export function registerPagesRoutes(app: FastifyInstance, deps: PagesDependencies): void {
  // POST /api/pages - Send a page
  app.post<{ Body: { to: string; payload: string; attachCallback?: boolean } }>(
    '/api/pages',
    {
      bodyLimit: 1024 // 1 KB max body
    },
    { preHandler: (request, reply, done) => {
      const authHeader = request.headers.authorization
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        reply.code(401).send({ error: 'unauthorized' })
        return done(new Error('unauthorized'))
      }

      const token = authHeader.slice(7)
      const tokenHash = createHash('sha256').update(token).digest('hex')

      const db = (app as any).db as import('node:sqlite').DatabaseSync
      const pager = db
        .prepare(`SELECT id, pager_number, token_hash, created_at, last_seen, welcome_sent FROM pagers WHERE token_hash = ?`)
        .get(tokenHash) as any

      if (!pager) {
        reply.code(401).send({ error: 'unauthorized' })
        return done(new Error('unauthorized'))
      }

      // Attach pager to request for route handlers
      ;(request as AuthenticatedRequest).pager = pager
      done()
    }},
    (request, reply) => {
      const { db, now, config, rateLimitBuckets, hub, ghost } = deps
      const senderPager = (request as AuthenticatedRequest).pager
      const nowMs = now()

      if (!senderPager) {
        reply.code(401).send({ error: 'unauthorized' })
        return
      }

      const body = request.body as { to: string; payload: string; attachCallback?: boolean }

      // Validate recipient
      const toPagerNumber = parsePagerNumber(body.to)
      if (toPagerNumber === null) {
        reply.code(400).send({ error: 'invalid pager number format' })
        return
      }

      // Validate payload
      if (!validateMessage(body.payload)) {
        reply.code(400).send({ error: 'invalid payload' })
        return
      }

      // Check rate limits
      const senderTokenHash = senderPager.token_hash

      let tokenBucket = rateLimitBuckets.tokenSend.get(senderTokenHash)
      if (!tokenBucket) {
        tokenBucket = createBucket(config.rateSendTokenPer10M, 10 * 60 * 1000, nowMs)
      }
      const tokenConsume = consume(tokenBucket, nowMs)
      if (!tokenConsume.allowed) {
        reply.code(429)
          .header('Retry-After', String(Math.ceil(tokenConsume.retryAfterMs / 1000)))
          .send({ error: 'rate limit', retryAfterMs: tokenConsume.retryAfterMs })
        return
      }
      rateLimitBuckets.tokenSend.set(senderTokenHash, tokenConsume.nextState)

      const ip = (request as any).ip ?? 'unknown'
      let ipBucket = rateLimitBuckets.ipSend.get(ip)
      if (!ipBucket) {
        ipBucket = createBucket(config.rateSendIpPer10M, 10 * 60 * 1000, nowMs)
      }
      const ipConsume = consume(ipBucket, nowMs)
      if (!ipConsume.allowed) {
        reply.code(429)
          .header('Retry-After', String(Math.ceil(ipConsume.retryAfterMs / 1000)))
          .send({ error: 'rate limit', retryAfterMs: ipConsume.retryAfterMs })
        return
      }
      rateLimitBuckets.ipSend.set(ip, ipConsume.nextState)

      // Handle Ghost line specially
      const isGhostLine = toPagerNumber === '01219971031'
      if (isGhostLine) {
        ghost.handleGhostPage(senderPager.id, formatPagerNumber(senderPager.pager_number))
        reply.code(202).send({ id: 0 })
        return
      }

      // Look up recipient
      const recipient = db.prepare(`SELECT id FROM pagers WHERE pager_number = ?`).get(toPagerNumber) as any
      if (!recipient) {
        reply.code(404).send({ error: 'recipient not found' })
        return
      }

      // Enforce 50-page inbox cap
      const inboxCount = db.prepare(`SELECT COUNT(*) as cnt FROM pages WHERE pager_id = ?`).get(recipient.id) as { cnt: number }
      if (inboxCount.cnt >= 50) {
        db.prepare(`DELETE FROM pages WHERE pager_id = ? ORDER BY sent_at ASC LIMIT 1`).run(recipient.id)
      }

      // Insert page
      const callbackNumber = body.attachCallback !== false ? formatPagerNumber(senderPager.pager_number) : null

      const result = db.prepare(
        `INSERT INTO pages (pager_id, payload, callback_number, sent_at) VALUES (?, ?, ?, ?)`
      ).run(recipient.id, body.payload, callbackNumber, nowMs)

      const pageId = result.lastInsertRowid as number

      // Update sender's last_seen
      db.prepare(`UPDATE pagers SET last_seen = ? WHERE id = ?`).run(nowMs, senderPager.id)

      // Push to WebSocket hub
      hub.push(recipient.id, {
        type: 'page',
        id: pageId,
        payload: body.payload,
        callbackNumber,
        sentAt: nowMs
      })

      reply.code(201).send({ id: pageId })
    }
  )

  // GET /api/inbox - Retrieve inbox
  app.get('/api/inbox', { preHandler: appauth }, (request, reply) => {
    const { db } = deps
    const pager = (request as AuthenticatedRequest).pager

    if (!pager) {
      reply.code(401).send({ error: 'unauthorized' })
      return
    }

    // Get pages newest-first, limit 50
    const pages = db
      .prepare(`SELECT id, payload, callback_number, sent_at FROM pages WHERE pager_id = ? ORDER BY sent_at DESC LIMIT 50`)
      .all(pager.id) as Array<{ id: number; payload: string; callback_number: string | null; sent_at: number }>

    reply.code(200).send({ pages })
  })
}
