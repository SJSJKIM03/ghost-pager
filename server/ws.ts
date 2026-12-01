/**
 * WebSocket endpoint /ws (design: WebSocket Protocol; requirements 3.1–3.3, 3.7, 3.16, 5.6, 8.4).
 * The first message must be {type:"hello", token} within the hello timeout; the token never
 * appears in the URL. Afterwards the server only pushes; client messages are ignored.
 */
import type { FastifyInstance } from 'fastify'
import type { Config } from './config.js'
import type { PagerRow, PagerStore } from './db.js'
import type { Ghost } from './ghost.js'
import type { Hub } from './hub.js'
import { pagerForToken } from './middleware/auth.js'

export const WS_MAX_MESSAGE_BYTES = 256

export const CLOSE = {
  badToken: 4001,
  helloTimeout: 4002,
  tooLarge: 4003,
  destroyed: 4004,
  internal: 1011,
} as const

export interface WsDeps {
  store: PagerStore
  hub: Hub
  ghost: Ghost
  now: () => number
  config: Pick<Config, 'helloTimeoutMs' | 'pingIntervalMs'>
}

function byteLength(data: unknown): number {
  if (Buffer.isBuffer(data)) return data.length
  if (Array.isArray(data)) return data.reduce((n: number, b: Buffer) => n + b.length, 0)
  if (data instanceof ArrayBuffer) return data.byteLength
  return Buffer.byteLength(String(data))
}

export function registerWs(app: FastifyInstance, d: WsDeps): void {
  app.get('/ws', { websocket: true }, (socket) => {
    let pager: PagerRow | null = null
    let ping: ReturnType<typeof setInterval> | null = null

    const fail = (code: number, message: string) => {
      try {
        socket.send(JSON.stringify({ type: 'error', code, message }))
      } catch {
        /* ignore */
      }
      socket.close(code, message)
    }

    const helloTimer = setTimeout(() => {
      if (!pager) fail(CLOSE.helloTimeout, 'hello timeout')
    }, d.config.helloTimeoutMs)

    const onMessage = (data: unknown, isBinary: boolean) => {
      if (isBinary || byteLength(data) > WS_MAX_MESSAGE_BYTES) {
        fail(CLOSE.tooLarge, 'message too large')
        return
      }
      if (pager) return // the server only pushes after hello
      let msg: { type?: unknown; token?: unknown }
      try {
        msg = JSON.parse(String(data)) as typeof msg
      } catch {
        fail(CLOSE.helloTimeout, 'expected hello')
        return
      }
      if (!msg || msg.type !== 'hello') {
        fail(CLOSE.helloTimeout, 'expected hello')
        return
      }
      const found = pagerForToken(d.store, msg.token)
      if (!found) {
        fail(CLOSE.badToken, 'bad or expired token')
        return
      }
      clearTimeout(helloTimer)
      pager = found
      const now = d.now()
      d.store.touch(found.id, now)
      d.hub.register(found.id, socket)
      socket.send(JSON.stringify({ type: 'ready', pagerNumber: found.pagerNumber, pages: d.store.inbox(found.id, now) }))
      d.ghost.welcome(found.id) // no-op after the first time (requirement 5.6)
      ping = setInterval(() => {
        try {
          socket.ping()
        } catch {
          /* closing */
        }
      }, d.config.pingIntervalMs)
    }

    // A bug in one connection's handler must never take the whole process down.
    socket.on('message', (data: unknown, isBinary: boolean) => {
      try {
        onMessage(data, isBinary)
      } catch (err) {
        app.log.error({ msg: (err as Error).message }, 'ws handler error')
        fail(CLOSE.internal, 'internal error')
      }
    })

    socket.on('close', () => {
      clearTimeout(helloTimer)
      if (ping) clearInterval(ping)
      if (pager) d.hub.unregister(pager.id, socket)
    })
    socket.on('error', () => {
      /* close follows */
    })
  })
}
