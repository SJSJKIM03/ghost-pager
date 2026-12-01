/**
 * Token authentication (requirements 1.8, 1.9, 1.11).
 * Tokens are 256-bit random hex strings; only their SHA-256 hash is stored.
 */
import { createHash, randomBytes } from 'node:crypto'
import type { PagerRow, PagerStore } from '../db.js'

const TOKEN_RE = /^[0-9a-f]{64}$/

export function newToken(): string {
  return randomBytes(32).toString('hex')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** Looks up the pager for a raw token; null for anything malformed or unknown. */
export function pagerForToken(store: PagerStore, token: unknown): PagerRow | null {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null
  return store.findByTokenHash(hashToken(token))
}

/** Parses `Authorization: Bearer <token>`; returns the pager or null. */
export function authenticate(store: PagerStore, header: string | undefined): PagerRow | null {
  if (!header) return null
  const m = /^Bearer ([0-9a-f]{64})$/.exec(header.trim())
  return m ? pagerForToken(store, m[1]) : null
}
