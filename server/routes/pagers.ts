/**
 * Pager registration and destruction routes for Ghost Pager 8282.
 * POST /api/pagers (register), DELETE /api/pagers/me (destroy)
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { randomUUID } from 'node:crypto'
import { createHash } from 'node:crypto'
import type { AuthenticatedRequest } from '../middleware/auth.js'
import { parsePagerNumber, formatPagerNumber, isReserved } from '../../shared/validation/index.js'
import type { BucketState } from '../../shared/rate-limit/token-bucket.js'
import { generateRandomSuffix } from '../../shared/codec/pager-number.js'
import { createBucket, consume } from '../../shared/rate-limit/token-bucket.js'

export interface PagersDependencies {
  db: import('node:sqlite').DatabaseSync
  now: () => number
  config: {
    rateRegIpPerHour: number
  }
  rateLimitBuckets: {
    ipRegistration: Map<string, BucketState>
  }
  hub: {
    closePager: (pagerId: number, code: number) => void
  }
}

export function registerPagersRoutes(app: FastifyInstance, deps: PagersDependencies): void {
  // POST /api/pagers - Register a new pager
  app.post<{ Body: { vanity?: string } }>(
    '/api/pagers',
    {
      bodyLimit: 1024 // 1 KB max body
    },
    (request, reply) => {
      const { db, now, config, rateLimitBuckets } = deps
      const ip = (request as any).ip ?? 'unknown'
      const nowMs = now()

      // Check IP rate limit for registration
      let bucket = rateLimitBuckets.ipRegistration.get(ip)
      if (!bucket) {
        bucket = createBucket(config.rateRegIpPerHour, 60 * 60 * 1000, nowMs)
      }
      const consumeResult = consume(bucket, nowMs)
      if (!consumeResult.allowed) {
        reply.code(429)
          .header('Retry-After', String(Math.ceil(consumeResult.retryAfterMs / 1000)))
          .send({ error: 'rate limit', retryAfterMs: consumeResult.retryAfterMs })
        return
      }
      rateLimitBuckets.ipRegistration.set(ip, consumeResult.nextState)

      const body = request.body as { vanity?: string }
      let pagerNumber: string | null = null

      // Handle vanity number if provided
      if (body.vanity !== undefined) {
        pagerNumber = parsePagerNumber(body.vanity)
        if (pagerNumber === null) {
          reply.code(400).send({ error: 'invalid pager number format' })
          return
        }
        if (isReserved(pagerNumber)) {
          reply.code(400).send({ error: 'pager number reserved' })
          return
        }
      } else {
        // Generate a random suffix
        pagerNumber = null
        let attempts = 0
        while (attempts < 20) {
          attempts++
          const suffix = generateRandomSuffix()
          const candidate = `012${suffix}`
          if (!isReserved(candidate)) {
            pagerNumber = candidate
            break
          }
        }
        if (pagerNumber === null) {
          reply.code(500).send({ error: 'failed to generate pager number' })
          return
        }
      }

      // Check if vanity is taken (only for vanity requests)
      if (body.vanity !== undefined) {
        const existing = db.prepare(`SELECT id FROM pagers WHERE pager_number = ?`).get(pagerNumber) as any
        if (existing) {
          reply.code(409).send({ error: 'pager number taken' })
          return
        }
      }

      // Generate token and hash
      const token = randomUUID() + randomUUID() // 256-bit hex
      const tokenHash = createHash('sha256').update(token).digest('hex')

      // Insert pager
      try {
        const result = db.prepare(
          `INSERT INTO pagers (pager_number, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)`
        ).run(pagerNumber, tokenHash, nowMs, nowMs)
        const pagerId = result.lastInsertRowid as number

        // Format pager number for response
        const formattedNumber = formatPagerNumber(pagerNumber)

        reply.code(201).send({
          pagerNumber: formattedNumber,
          token
        })
      } catch (e) {
        // Unique constraint violation for vanity number
        if (body.vanity !== undefined && (e as Error).message.includes('UNIQUE')) {
          reply.code(409).send({ error: 'pager number taken' })
          return
        }
        reply.code(500).send({ error: 'internal server error' })
      }
    }
  )

  // DELETE /api/pagers/me - Destroy current pager
  app.delete('/api/pagers/me', { preHandler: (request, reply, done) => {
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
  }}, (request, reply) => {
    const { db, hub } = deps
    const pager = (request as AuthenticatedRequest).pager

    if (!pager) {
      reply.code(401).send({ error: 'unauthorized' })
      return
    }

    // Delete pager (cascades to pages)
    db.prepare(`DELETE FROM pagers WHERE id = ?`).run(pager.id)

    // Close all WebSocket connections for this pager
    hub.closePager(pager.id, 4004)

    reply.code(204).send()
  })
}
