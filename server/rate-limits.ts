/**
 * In-memory rate limiters built on the shared token bucket (requirements 1.12, 2.11, 2.12, 5.8, 8.7).
 * Keys (IPs, pager ids) live only in memory and are never logged or written to disk.
 */
import { consume, createBucket, type BucketState } from '../shared/rate-limit/token-bucket.js'
import type { Config } from './config.js'

export class Limiter {
  private readonly buckets = new Map<string, BucketState>()

  constructor(
    readonly capacity: number,
    readonly refillMs: number,
    private readonly maxKeys = 50_000,
  ) {}

  /** Consumes one token for `key`; returns retryAfterMs (0 when allowed). */
  take(key: string, now: number): { allowed: boolean; retryAfterMs: number } {
    const state = this.buckets.get(key) ?? createBucket(this.capacity, this.refillMs, now)
    const r = consume(state, now)
    this.buckets.delete(key) // re-insert to keep Map order ~ least recently used first
    this.buckets.set(key, r.nextState)
    if (this.buckets.size > this.maxKeys) {
      const oldest = this.buckets.keys().next().value
      if (oldest !== undefined) this.buckets.delete(oldest)
    }
    return { allowed: r.allowed, retryAfterMs: r.retryAfterMs }
  }

  forget(key: string): void {
    this.buckets.delete(key)
  }

  /** Drops buckets that would be full again (they carry no information). */
  prune(now: number): void {
    for (const [key, s] of this.buckets) {
      if (now - s.lastRefillMs >= this.refillMs) this.buckets.delete(key)
    }
  }

  get size(): number {
    return this.buckets.size
  }
}

const HOUR = 60 * 60 * 1000
const TEN_MIN = 10 * 60 * 1000

export interface Limiters {
  registerByIp: Limiter
  sendByPager: Limiter
  sendByIp: Limiter
  ghostByPager: Limiter
}

export function createLimiters(rate: Config['rate']): Limiters {
  return {
    registerByIp: new Limiter(rate.regIpPerHour, HOUR),
    sendByPager: new Limiter(rate.sendTokenPer10m, TEN_MIN),
    sendByIp: new Limiter(rate.sendIpPer10m, TEN_MIN),
    ghostByPager: new Limiter(rate.ghostTokenPerHour, HOUR),
  }
}
