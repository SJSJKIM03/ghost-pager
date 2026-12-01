/**
 * Authentication middleware for Ghost Pager 8282.
 * Extracts Bearer token, validates against database, attaches pager to request.
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { createHash } from 'node:crypto'

export interface AuthenticatedRequest extends FastifyRequest {
  pager?: {
    id: number
    pager_number: string
    token_hash: string
    created_at: number
    last_seen: number
    welcome_sent: number
  }
}

export const appauth: import('fastify').FastifyRequestDecorator = function (request: FastifyRequest): void {
  // This is just a type decorator, the actual logic is in registerAuthMiddleware
}

export function registerAuthMiddleware(app: FastifyInstance): void {
  app.addHook('preHandler', (request, reply, done) => {
    // Skip auth for /healthz and static files
    if (request.url === '/healthz' || request.url.startsWith('/_') || request.url.startsWith('/favicon')) {
      done()
      return
    }

    const authHeader = request.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      reply.code(401).send({ error: 'unauthorized' })
      return
    }

    const token = authHeader.slice(7)
    const tokenHash = createHash('sha256').update(token).digest('hex')

    const db = (app as any).db as import('node:sqlite').DatabaseSync
    const pager = db
      .prepare(`SELECT id, pager_number, token_hash, created_at, last_seen, welcome_sent FROM pagers WHERE token_hash = ?`)
      .get(tokenHash) as any

    if (!pager) {
      reply.code(401).send({ error: 'unauthorized' })
      return
    }

    // Attach pager to request for route handlers
    ;(request as AuthenticatedRequest).pager = pager
    done()
  })
}
