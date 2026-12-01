/**
 * IP extraction middleware for Ghost Pager 8282.
 * Extracts client IP for rate limiting only; never logs or persists.
 */

import type { FastifyRequest } from 'fastify'

export function extractClientIp(request: FastifyRequest): string {
  // Read from Cloudflare header if present
  const cfIp = request.headers['cf-connecting-ip']
  if (typeof cfIp === 'string' && cfIp.length > 0) {
    return cfIp
  }

  // Read from X-Forwarded-For header, last entry (first can be spoofed)
  const xff = request.headers['x-forwarded-for']
  if (typeof xff === 'string' && xff.length > 0) {
    const parts = xff.split(',').map((s) => s.trim())
    // Return the last (most recent proxy) entry
    if (parts.length > 0) {
      return parts[parts.length - 1]!
    }
  }

  // Fall back to socket remote address
  return request.socket.remoteAddress ?? 'unknown'
}
