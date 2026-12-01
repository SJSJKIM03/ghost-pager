/** [INT] REST API through Fastify inject on an in-memory database. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hashToken } from './middleware/auth.js'
import { bearer, makeTestApp, register, type TestApp } from './test-helpers.js'

let t: TestApp
beforeEach(async () => {
  t = await makeTestApp({ RATE_REG_IP_PER_HOUR: '5', RATE_SEND_TOKEN_PER_10M: '3', RATE_SEND_IP_PER_10M: '100' })
})
afterEach(async () => {
  await t.close()
})

describe('POST /api/pagers (requirement 1)', () => {
  it('issues a 012 number and a 256-bit token once; stores only the token hash (1.1, 1.8, 1.9)', async () => {
    const { res, json } = await register(t)
    expect(res.statusCode).toBe(201)
    expect(json.pagerNumber).toMatch(/^012\d{8}$/)
    expect(json.token).toMatch(/^[0-9a-f]{64}$/)
    const rows = t.store.db.prepare('SELECT * FROM pagers').all() as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect(rows[0]!.token_hash).toBe(hashToken(json.token))
    expect(JSON.stringify(rows)).not.toContain(json.token)
  })

  it('accepts a free vanity number and refuses a taken or reserved one with 409 (1.5–1.7)', async () => {
    expect((await register(t, { vanity: '12345678' })).json.pagerNumber).toBe('01212345678')
    expect((await register(t, { vanity: '012-1234-5678' })).res.statusCode).toBe(409)
    expect((await register(t, { vanity: '01219971031' })).res.statusCode).toBe(409)
    expect((await register(t, { vanity: '77777777' })).res.statusCode).toBe(409)
    expect((await register(t, { vanity: '1234' })).res.statusCode).toBe(400)
  })

  it('rate-limits registrations per IP with 429 and Retry-After (1.12)', async () => {
    for (let i = 0; i < 5; i++) expect((await register(t, {}, '198.51.100.1')).res.statusCode).toBe(201)
    const { res } = await register(t, {}, '198.51.100.1')
    expect(res.statusCode).toBe(429)
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0)
    expect((await register(t, {}, '198.51.100.2')).res.statusCode).toBe(201)
  })

  it('uses the last X-Forwarded-For hop, not the spoofable first one', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await t.app.inject({ method: 'POST', url: '/api/pagers', payload: {}, headers: { 'x-forwarded-for': `10.0.0.${i}, 192.0.2.9` } })
      expect(res.statusCode).toBe(201)
    }
    const res = await t.app.inject({ method: 'POST', url: '/api/pagers', payload: {}, headers: { 'x-forwarded-for': '10.9.9.9, 192.0.2.9' } })
    expect(res.statusCode).toBe(429)
  })

  it('rejects unknown fields and oversized bodies (8.3, 8.6)', async () => {
    expect((await t.app.inject({ method: 'POST', url: '/api/pagers', payload: { admin: true } })).statusCode).toBe(400)
    const big = await t.app.inject({ method: 'POST', url: '/api/pagers', payload: JSON.stringify({ vanity: 'x'.repeat(4000) }), headers: { 'content-type': 'application/json' } })
    expect(big.statusCode).toBe(413)
  })
})

describe('POST /api/pages and GET /api/inbox (requirements 2, 3)', () => {
  it('delivers a page with the sender number as callback, or anonymously (2.5, 2.6, 3.16)', async () => {
    const a = (await register(t)).json
    const b = (await register(t)).json
    const send = await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: b.pagerNumber, payload: '8282' } })
    expect(send.statusCode).toBe(201)
    const anon = await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: `${b.pagerNumber.slice(0, 3)}-${b.pagerNumber.slice(3, 7)}-${b.pagerNumber.slice(7)}`, payload: '1004', attachCallback: false } })
    expect(anon.statusCode).toBe(201)
    const inbox = await t.app.inject({ method: 'GET', url: '/api/inbox', headers: bearer(b.token) })
    const pages = inbox.json().pages as Array<{ payload: string; callbackNumber: string | null }>
    expect(pages.map((p) => [p.payload, p.callbackNumber])).toEqual([
      ['1004', null],
      ['8282', a.pagerNumber],
    ].sort(() => 0))
  })

  it('rejects anything but 1-20 of 0-9 * # (2.1, 2.2, 8.5)', async () => {
    const a = (await register(t)).json
    const b = (await register(t)).json
    for (const payload of ['', 'hello', '82 82', '123456789012345678901', '<script>']) {
      const res = await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: b.pagerNumber, payload } })
      expect(res.statusCode).toBe(400)
    }
  })

  it('answers 404 for an unknown recipient and 401 without a valid token (1.11, 2.7)', async () => {
    const a = (await register(t)).json
    expect((await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: '01299998888', payload: '8282' } })).statusCode).toBe(404)
    expect((await t.app.inject({ method: 'POST', url: '/api/pages', payload: { to: a.pagerNumber, payload: '8282' } })).statusCode).toBe(401)
    expect((await t.app.inject({ method: 'GET', url: '/api/inbox', headers: bearer('0'.repeat(64)) })).statusCode).toBe(401)
  })

  it('pages to the ghost line return 202 and nothing is stored for the ghost (5.7)', async () => {
    const a = (await register(t)).json
    const res = await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: '012-1997-1031', payload: '8282' } })
    expect(res.statusCode).toBe(202)
    expect(t.store.findByNumber('01219971031')).toBeNull()
  })

  it('rate-limits sending per pager with 429 + Retry-After (2.11)', async () => {
    const a = (await register(t)).json
    const b = (await register(t)).json
    for (let i = 0; i < 3; i++) {
      expect((await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: b.pagerNumber, payload: '8282' } })).statusCode).toBe(201)
    }
    const res = await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: b.pagerNumber, payload: '8282' } })
    expect(res.statusCode).toBe(429)
    expect(res.headers['retry-after']).toBeDefined()
    expect(res.json().retryAfterMs).toBeGreaterThan(0)
  })
})

describe('DELETE /api/pagers/me (8.12) and headers (8.1)', () => {
  it('destroys the pager and its pages', async () => {
    const a = (await register(t)).json
    const b = (await register(t)).json
    await t.app.inject({ method: 'POST', url: '/api/pages', headers: bearer(a.token), payload: { to: b.pagerNumber, payload: '8282' } })
    expect((await t.app.inject({ method: 'DELETE', url: '/api/pagers/me', headers: bearer(b.token) })).statusCode).toBe(204)
    expect(t.store.findByNumber(b.pagerNumber)).toBeNull()
    expect(t.store.db.prepare('SELECT COUNT(*) AS n FROM pages').get()).toEqual({ n: 0 })
    expect((await t.app.inject({ method: 'GET', url: '/api/inbox', headers: bearer(b.token) })).statusCode).toBe(401)
  })

  it('sends CSP and security headers on every response, with connect-src for the request host', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/healthz', headers: { host: 'pager.example.org' } })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ ok: true })
    const csp = String(res.headers['content-security-policy'])
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain('connect-src \'self\' ws://pager.example.org wss://pager.example.org')
    expect(csp).not.toContain('unsafe-inline')
    expect(res.headers['x-frame-options']).toBe('DENY')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    const bad = await t.app.inject({ method: 'GET', url: '/healthz', headers: { host: 'evil.com wss://x' } })
    expect(String(bad.headers['content-security-policy'])).toContain("connect-src 'self';")
  })
})
