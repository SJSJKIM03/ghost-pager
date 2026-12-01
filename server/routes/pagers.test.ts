/**
 * Integration tests for server/routes/pagers.ts
 * Tests registration, vanity, token issuance, and security headers.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import Fastify from 'fastify'
import { registerApi } from '../db.js'
import { registerSecurityHeaders } from '../middleware/security-headers.js'
import { randomUUID } from 'node:crypto'
import { createHash } from 'node:crypto'

describe('POST /api/pagers', () => {
  let app: Fastify
  let db: import('node:sqlite').DatabaseSync

  beforeEach(() => {
    app = Fastify()
    db = new (require('node:sqlite').DatabaseSync)(':memory:')
    
    // Setup DB schema
    db.exec('PRAGMA foreign_keys = ON')
    db.exec(`
      CREATE TABLE pagers (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        pager_number TEXT    NOT NULL UNIQUE,
        token_hash   TEXT    NOT NULL UNIQUE,
        created_at   INTEGER NOT NULL,
        last_seen    INTEGER NOT NULL,
        welcome_sent INTEGER NOT NULL DEFAULT 0
      )
    `)
    db.exec(`
      CREATE TABLE pages (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        pager_id        INTEGER NOT NULL REFERENCES pagers(id) ON DELETE CASCADE,
        payload         TEXT    NOT NULL,
        callback_number TEXT,
        sent_at         INTEGER NOT NULL
      )
    `)

    // Register API plugin
    const hub = {
      push: (_pagerId: number, _msg: any) => {},
      closePager: (_pagerId: number, _code: number) => {}
    }
    const ghost = {
      handleGhostPage: (_senderPagerId: number, _senderPagerNumber: string) => {}
    }

    registerApi(app, {
      db,
      now: () => Date.now(),
      config: {
        rateRegIpPerHour: 10,
        rateSendTokenPer10M: 20,
        rateSendIpPer10M: 60,
        rateGhostTokenPerHour: 10
      },
      hub,
      ghost
    })

    // Register security headers
    registerSecurityHeaders(app)
  })

  it('registers a new pager with random number', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: {}
    })

    expect(response.statusCode).toBe(201)
    const body = JSON.parse(response.body)

    expect(body.pagerNumber).toMatch(/^012-\d{4}-\d{4}$/)
    expect(body.token).toMatch(/^[a-f0-9]{64}$/) // 256-bit hex

    // Verify pager was stored
    const pagerNumber = body.pagerNumber.replace(/-/g, '')
    const pager = db.prepare('SELECT * FROM pagers WHERE pager_number = ?').get(pagerNumber)
    expect(pager).toBeDefined()
    expect(pager!.pager_number).toBe(pagerNumber)
    expect(pager!.token_hash.length).toBe(64) // SHA-256 hex
  })

  it('rejects reserved vanity numbers', async () => {
    // Ghost line
    let response = await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: { vanity: '012-1997-1031' }
    })
    expect(response.statusCode).toBe(400)

    // All-same-digit suffix
    response = await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: { vanity: '012-0000-0000' }
    })
    expect(response.statusCode).toBe(400)

    response = await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: { vanity: '012-9999-9999' }
    })
    expect(response.statusCode).toBe(400)
  })

  it('accepts a valid vanity number', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: { vanity: '012-1234-5678' }
    })

    expect(response.statusCode).toBe(201)
    const body = JSON.parse(response.body)
    expect(body.pagerNumber).toBe('012-1234-5678')
  })

  it('returns 409 for duplicate vanity number', async () => {
    // First registration
    await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: { vanity: '012-1234-5678' }
    })

    // Second registration with same vanity
    const response = await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: { vanity: '012-1234-5678' }
    })

    expect(response.statusCode).toBe(409)
    const body = JSON.parse(response.body)
    expect(body.error).toBe('pager number taken')
  })

  it('returns 200 on healthz before auth', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/healthz'
    })

    expect(response.statusCode).toBe(200)
    const body = JSON.parse(response.body)
    expect(body.ok).toBe(true)
  })

  it('returns 401 on API request without token', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/inbox'
    })

    expect(response.statusCode).toBe(401)
  })

  it('includes security headers on all responses', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: {}
    })

    expect(response.statusCode).toBe(201)
    expect(response.headers['content-security-policy']).toContain("default-src 'none'")
    expect(response.headers['content-security-policy']).toContain("script-src 'self'")
    expect(response.headers['content-security-policy']).toContain("connect-src 'self'")
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['x-frame-options']).toBe('DENY')
    expect(response.headers['referrer-policy']).toBe('no-referrer')
    expect(response.headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=()')
  })

  it('returns 429 when IP rate limit exceeded', async () => {
    // Register 10 times (the limit is 10 per hour)
    for (let i = 0; i < 10; i++) {
      const response = await app.inject({
        method: 'POST',
        url: '/api/pagers',
        body: {}
      })
      expect(response.statusCode).toBe(201)
    }

    // 11th request should be rate limited
    const response = await app.inject({
      method: 'POST',
      url: '/api/pagers',
      body: {}
    })

    expect(response.statusCode).toBe(429)
    const body = JSON.parse(response.body)
    expect(body.error).toBe('rate limit')
    expect(body.retryAfterMs).toBeGreaterThan(0)
    expect(response.headers['retry-after']).toBeDefined()
  })
})

describe('DELETE /api/pagers/me', () => {
  let app: Fastify
  let db: import('node:sqlite').DatabaseSync
  let token: string

  beforeEach(() => {
    app = Fastify()
    db = new (require('node:sqlite').DatabaseSync)(':memory:')
    
    db.exec('PRAGMA foreign_keys = ON')
    db.exec(`
      CREATE TABLE pagers (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        pager_number TEXT    NOT NULL UNIQUE,
        token_hash   TEXT    NOT NULL UNIQUE,
        created_at   INTEGER NOT NULL,
        last_seen    INTEGER NOT NULL,
        welcome_sent INTEGER NOT NULL DEFAULT 0
      )
    `)
    db.exec(`
      CREATE TABLE pages (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        pager_id        INTEGER NOT NULL REFERENCES pagers(id) ON DELETE CASCADE,
        payload         TEXT    NOT NULL,
        callback_number TEXT,
        sent_at         INTEGER NOT NULL
      )
    `)

    // Register a pager first
    const pagerNumber = '01212345678'
    token = randomUUID() + randomUUID()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    
    db.prepare('INSERT INTO pagers (pager_number, token_hash, created_at, last_seen) VALUES (?, ?, ?, ?)').run(
      pagerNumber, tokenHash, Date.now(), Date.now()
    )

    const hub = {
      push: (_pagerId: number, _msg: any) => {},
      closePager: (_pagerId: number, _code: number) => {}
    }
    const ghost = {
      handleGhostPage: (_senderPagerId: number, _senderPagerNumber: string) => {}
    }

    registerApi(app, {
      db,
      now: () => Date.now(),
      config: {
        rateRegIpPerHour: 10,
        rateSendTokenPer10M: 20,
        rateSendIpPer10M: 60,
        rateGhostTokenPerHour: 10
      },
      hub,
      ghost
    })
  })

  it('deletes the current pager', async () => {
    const response = await app.inject({
      method: 'DELETE',
      url: '/api/pagers/me',
      headers: {
        authorization: `Bearer ${token}`
      }
    })

    expect(response.statusCode).toBe(204)

    // Verify pager is deleted
    const pager = db.prepare('SELECT * FROM pagers WHERE pager_number = ?').get('01212345678')
    expect(pager).toBeUndefined()
  })

  it('returns 401 with invalid token', async () => {
    const response = await app.inject({
      method: 'DELETE',
      url: '/api/pagers/me',
      headers: {
        authorization: 'Bearer invalidtoken'
      }
    })

    expect(response.statusCode).toBe(401)
  })

  it('returns 401 without token', async () => {
    const response = await app.inject({
      method: 'DELETE',
      url: '/api/pagers/me'
    })

    expect(response.statusCode).toBe(401)
  })
})
