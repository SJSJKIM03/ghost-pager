/**
 * Security headers on every response (design: Security; requirements 8.1, 8.2).
 * connect-src names the request's own host for ws:/wss: — computed from the Host header.
 * (Review fix: Kiro's draft built it from the client IP headers, which would have blocked
 * every WebSocket in production.)
 */
import type { FastifyInstance } from 'fastify'

const HOST_RE = /^[a-z0-9.-]{1,253}(:\d{1,5})?$/i

export function contentSecurityPolicy(host: string | undefined): string {
  const safeHost = host && HOST_RE.test(host) ? host.toLowerCase() : null
  const connect = safeHost ? `'self' ws://${safeHost} wss://${safeHost}` : "'self'"
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    `connect-src ${connect}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

export function registerSecurityHeaders(app: FastifyInstance): void {
  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('Content-Security-Policy', contentSecurityPolicy(request.headers.host))
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('X-Frame-Options', 'DENY')
    reply.header('Referrer-Policy', 'no-referrer')
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
    reply.header('Cross-Origin-Opener-Policy', 'same-origin')
    if (request.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store')
    return payload
  })
}
