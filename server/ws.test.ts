/** [INT] WebSocket protocol against a real listening server and a real ws client. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { bearer, makeTestApp, register, type TestApp } from './test-helpers.js'

let t: TestApp
let url: string
const sockets: WebSocket[] = []

beforeEach(async () => {
  t = await makeTestApp()
  await t.app.listen({ port: 0, host: '127.0.0.1' })
  const addr = t.app.server.address()
  url = `ws://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/ws`
})
afterEach(async () => {
  for (const s of sockets.splice(0)) s.terminate()
  await t.close()
})

interface Conn {
  ws: WebSocket
  messages: Array<Record<string, unknown>>
  closed: Promise<number>
  next(type: string, timeoutMs?: number): Promise<Record<string, unknown>>
}

function connect(): Promise<Conn> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    sockets.push(ws)
    const messages: Array<Record<string, unknown>> = []
    const waiters: Array<() => void> = []
    ws.on('message', (data) => {
      messages.push(JSON.parse(String(data)) as Record<string, unknown>)
      waiters.splice(0).forEach((w) => w())
    })
    const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)))
    const next = (type: string, timeoutMs = 2000) =>
      new Promise<Record<string, unknown>>((res, rej) => {
        let settled = false
        const timer = setTimeout(() => {
          settled = true // a timed-out waiter must not consume later messages
          rej(new Error(`no ${type} message`))
        }, timeoutMs)
        const check = () => {
          if (settled) return
          const i = messages.findIndex((m) => m.type === type)
          if (i >= 0) {
            settled = true
            clearTimeout(timer)
            res(messages.splice(i, 1)[0]!)
          } else waiters.push(check)
        }
        check()
      })
    ws.on('open', () => resolve({ ws, messages, closed, next }))
    ws.on('error', reject)
  })
}

describe('WebSocket /ws (requirements 3.1–3.3, 3.16, 5.6, 8.4)', () => {
  it('closes with 4002 when no hello arrives in time (3.2)', async () => {
    const c = await connect()
    expect(await c.closed).toBe(4002)
  })

  it('closes with 4001 for an unknown token (5.12)', async () => {
    const c = await connect()
    c.ws.send(JSON.stringify({ type: 'hello', token: 'a'.repeat(64) }))
    expect(await c.closed).toBe(4001)
  })

  it('closes with 4003 for an oversized message (8.4)', async () => {
    const c = await connect()
    c.ws.send('x'.repeat(300))
    expect(await c.closed).toBe(4003)
  })

  it('hello → ready with the inbox, then the ghost welcome arrives exactly once (3.16, 5.6)', async () => {
    const a = (await register(t)).json
    const c = await connect()
    c.ws.send(JSON.stringify({ type: 'hello', token: a.token }))
    const ready = await c.next('ready')
    expect(ready.pagerNumber).toBe(a.pagerNumber)
    expect(ready.pages).toEqual([])
    const welcome = await c.next('page')
    expect(welcome).toMatchObject({ payload: '8282*1004', callbackNumber: '01219971031' })

    // A second connection gets the welcome from the stored inbox, not a second welcome.
    const c2 = await connect()
    c2.ws.send(JSON.stringify({ type: 'hello', token: a.token }))
    const ready2 = await c2.next('ready')
    expect((ready2.pages as unknown[]).length).toBe(1)
    await expect(c2.next('page', 300)).rejects.toThrow()
  })

  it('pushes a page to every open connection of the recipient in real time (3.3)', async () => {
    const a = (await register(t)).json
    const b = (await register(t)).json
    const tabs = [await connect(), await connect()]
    for (const c of tabs) {
      c.ws.send(JSON.stringify({ type: 'hello', token: b.token }))
      await c.next('ready')
      await c.next('page') // welcome (first tab) or nothing for the second
        .catch(() => undefined)
    }
    const res = await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: b.pagerNumber, payload: '7942' } })
    expect(res.statusCode).toBe(201)
    for (const c of tabs) {
      const page = await c.next('page')
      expect(page).toMatchObject({ payload: '7942', callbackNumber: a.pagerNumber })
    }
  })

  it('the ghost answers a page to 012-1997-1031 (5.7)', async () => {
    const a = (await register(t)).json
    const c = await connect()
    c.ws.send(JSON.stringify({ type: 'hello', token: a.token }))
    await c.next('ready')
    await c.next('page') // welcome
    await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: '01219971031', payload: '8282' } })
    const reply = await c.next('page')
    expect(reply.callbackNumber).toBe('01219971031')
    expect(String(reply.payload)).toMatch(/^[0-9*#]{1,20}$/)
  })

  it('destroying the pager closes its connections with 4004 (8.12)', async () => {
    const a = (await register(t)).json
    const c = await connect()
    c.ws.send(JSON.stringify({ type: 'hello', token: a.token }))
    await c.next('ready')
    await t.app.inject({ method: 'DELETE', url: '/api/pagers/me', headers: bearer(a.token) })
    expect(await c.closed).toBe(4004)
  })
})
