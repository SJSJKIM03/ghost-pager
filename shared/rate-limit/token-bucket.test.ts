import { describe, it, expect } from 'vitest'

import { createBucket, consume } from './token-bucket.js'

describe('createBucket', () => {
  it('creates an initially full bucket', () => {
    const bucket = createBucket(10, 60000, 1000000)
    expect(bucket.tokens).toBe(10)
    expect(bucket.capacity).toBe(10)
    expect(bucket.refillMs).toBe(60000)
  })
})

describe('consume', () => {
  it('allows when bucket is full', () => {
    const bucket = createBucket(10, 60000, 1000000)
    const result = consume(bucket, 1000000)
    
    expect(result.allowed).toBe(true)
    expect(result.retryAfterMs).toBe(0)
    expect(result.nextState.tokens).toBe(9)
  })

  it('denies when bucket is empty and calculates retry time', () => {
    const bucket = createBucket(10, 60000, 1000000)
    
    // Drain the bucket - all at same timestamp
    let state = bucket
    for (let i = 0; i < 10; i++) {
      const result = consume(state, 1000000)
      expect(result.allowed).toBe(true)
      state = result.nextState
    }
    
    // 11th attempt should be denied
    const result = consume(state, 1000000)
    expect(result.allowed).toBe(false)
    expect(result.retryAfterMs).toBeGreaterThan(0)
    expect(result.nextState.tokens).toBeLessThan(1)
  })

  it('refills tokens over time', () => {
    // Use fixed timestamp for deterministic test
    const baseTime = 1000000
    
    // Start with full bucket
    const bucket = createBucket(10, 60000, baseTime) // 10 tokens per 60 seconds
    
    // Drain all tokens at baseTime
    let state = bucket
    for (let i = 0; i < 10; i++) {
      const result = consume(state, baseTime)
      state = result.nextState
    }
    
    // After 6000ms (10% of 60000), we should have 1 token BEFORE consuming
    // The 11th consume happens, which consumes 1 token, leaving 0
    const result = consume(state, baseTime + 6000)
    expect(result.allowed).toBe(true)
    // 10% of 10 = 1 token added, consumed = 0 remaining
    expect(result.nextState.tokens).toBe(0)
  })

  it('capped at capacity', () => {
    const baseTime = 1000000
    const bucket = createBucket(5, 1000, baseTime)
    
    // Consume one token
    let state = bucket
    const result1 = consume(state, baseTime)
    expect(result1.allowed).toBe(true)
    state = result1.nextState
    
    // After waiting a long time, refill should be (10000/1000) * 5 = 50 tokens
    // But capped at capacity 5, so we have 5
    // Then we consume 1, leaving 4
    const result2 = consume(state, baseTime + 10000)
    expect(result2.allowed).toBe(true)
    expect(result2.nextState.tokens).toBe(4) // 5 (capped) - 1 consumed = 4
  })
})

describe('regression: retryAfterMs must not land early in floating point', () => {
  it('fast-check counterexample {capacity:2, refillMs:370368, t:[1057,23287,23451]}', () => {
    let s = createBucket(2, 370368, 1_000_000)
    let denied: { now: number; retryAfterMs: number } | null = null
    for (const t of [1057, 23287, 23451]) {
      const r = consume(s, 1_000_000 + t)
      s = r.nextState
      if (!r.allowed) denied = { now: 1_000_000 + t, retryAfterMs: r.retryAfterMs }
    }
    expect(denied).not.toBeNull()
    expect(consume(s, denied!.now + denied!.retryAfterMs).allowed).toBe(true)
  })
})
