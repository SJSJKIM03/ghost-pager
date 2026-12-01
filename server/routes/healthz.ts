/**
 * Health check route for Ghost Pager 8282.
 * GET /healthz - Returns { ok: true }
 */

import type { FastifyInstance } from 'fastify'

export function registerHealthzRoute(app: FastifyInstance): void {
  app.get('/healthz', (request, reply) => {
    reply.code(200).send({ ok: true })
  })
}
