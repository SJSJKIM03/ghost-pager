/**
 * REST API (design: REST API; requirements 1.x, 2.x, 3.16, 8.3, 8.5–8.8, 8.12).
 * Every pager number on the wire is the normalized 11-digit form.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { validateMessage } from '../../shared/codec/message.js'
import { generateRandomSuffix, isReserved, parsePagerNumber } from '../../shared/codec/pager-number.js'
import { isUniqueViolation, type PagerRow, type PagerStore } from '../db.js'
import { GHOST_LINE, type Ghost } from '../ghost.js'
import type { Hub } from '../hub.js'
import { authenticate, hashToken, newToken } from '../middleware/auth.js'
import { extractClientIp } from '../middleware/ip.js'
import type { Limiters } from '../rate-limits.js'

export interface ApiDeps {
  store: PagerStore
  hub: Hub
  ghost: Ghost
  limiters: Limiters
  now: () => number
}

const MAX_ALLOCATION_ATTEMPTS = 20

function tooMany(reply: FastifyReply, retryAfterMs: number) {
  return reply
    .code(429)
    .header('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))))
    .send({ error: 'rate limit', retryAfterMs })
}

/** Accepts the 8 user-chosen digits or a full number; returns the normalized number or null. */
export function parseVanity(input: string): string | null {
  const digits = input.replace(/[-\s]/g, '')
  return parsePagerNumber(/^\d{8}$/.test(digits) ? `012${digits}` : digits)
}

export function registerApi(app: FastifyInstance, d: ApiDeps): void {
  function requirePager(req: FastifyRequest, reply: FastifyReply): PagerRow | null {
    const pager = authenticate(d.store, req.headers.authorization)
    if (!pager) {
      void reply.code(401).send({ error: 'unauthorized' })
      return null
    }
    d.store.touch(pager.id, d.now()) // activity keeps the pager alive (requirement 3.11)
    return pager
  }

  app.get('/healthz', async () => ({ ok: true }))

  app.post(
    '/api/pagers',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: { vanity: { type: 'string', maxLength: 20 } },
        },
      },
    },
    async (req, reply) => {
      const gate = d.limiters.registerByIp.take(extractClientIp(req), d.now())
      if (!gate.allowed) return tooMany(reply, gate.retryAfterMs)

      const token = newToken()
      const tokenHash = hashToken(token)
      const { vanity } = (req.body ?? {}) as { vanity?: string }

      if (vanity !== undefined && vanity !== '') {
        const wanted = parseVanity(vanity)
        if (!wanted) return reply.code(400).send({ error: 'invalid pager number' })
        if (isReserved(wanted)) return reply.code(409).send({ error: 'pager number taken' })
        try {
          const pager = d.store.createPager(wanted, tokenHash, d.now())
          return reply.code(201).send({ pagerNumber: pager.pagerNumber, token })
        } catch (err) {
          if (isUniqueViolation(err)) return reply.code(409).send({ error: 'pager number taken' })
          throw err
        }
      }

      for (let attempt = 0; attempt < MAX_ALLOCATION_ATTEMPTS; attempt++) {
        const candidate = `012${generateRandomSuffix()}`
        try {
          const pager = d.store.createPager(candidate, tokenHash, d.now())
          return reply.code(201).send({ pagerNumber: pager.pagerNumber, token })
        } catch (err) {
          if (!isUniqueViolation(err)) throw err
        }
      }
      return reply.code(500).send({ error: 'internal server error' })
    },
  )

  app.delete('/api/pagers/me', async (req, reply) => {
    const pager = requirePager(req, reply)
    if (!pager) return reply
    d.store.deletePager(pager.id)
    d.limiters.sendByPager.forget(String(pager.id))
    d.ghost.forget(pager.id)
    d.hub.closePager(pager.id, 4004, 'pager destroyed')
    return reply.code(204).send()
  })

  app.post(
    '/api/pages',
    {
      schema: {
        body: {
          type: 'object',
          required: ['to', 'payload'],
          additionalProperties: false,
          properties: {
            to: { type: 'string', maxLength: 20 },
            payload: { type: 'string', maxLength: 20 },
            attachCallback: { type: 'boolean' },
          },
        },
      },
    },
    async (req, reply) => {
      const sender = requirePager(req, reply)
      if (!sender) return reply
      const body = req.body as { to: string; payload: string; attachCallback?: boolean }
      const to = parsePagerNumber(body.to)
      if (!to) return reply.code(400).send({ error: 'invalid pager number' })
      if (!validateMessage(body.payload)) return reply.code(400).send({ error: 'invalid payload' })

      const now = d.now()
      const byPager = d.limiters.sendByPager.take(String(sender.id), now)
      if (!byPager.allowed) return tooMany(reply, byPager.retryAfterMs)
      const byIp = d.limiters.sendByIp.take(extractClientIp(req), now)
      if (!byIp.allowed) return tooMany(reply, byIp.retryAfterMs)

      if (to === GHOST_LINE) {
        d.ghost.handleGhostPage(sender.id)
        return reply.code(202).send({})
      }

      const recipient = d.store.findByNumber(to)
      if (!recipient) return reply.code(404).send({ error: 'recipient not found' })

      // Anonymous pages store no sender identity at all (requirement 2.6).
      const callback = body.attachCallback === false ? null : sender.pagerNumber
      const page = d.store.addPage(recipient.id, body.payload, callback, now)
      d.hub.push(recipient.id, { type: 'page', ...page })
      return reply.code(201).send({ id: page.id })
    },
  )

  app.get('/api/inbox', async (req, reply) => {
    const pager = requirePager(req, reply)
    if (!pager) return reply
    return { pages: d.store.inbox(pager.id, d.now()) }
  })
}
