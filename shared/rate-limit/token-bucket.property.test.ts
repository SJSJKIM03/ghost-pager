import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { createBucket, consume } from './token-bucket.js'

// Property 7: Token-bucket rate invariants
// Validates: Requirements 2.11, 2.12, 8.7
describe('Property 7: Token-bucket rate invariants', () => {
  it('all four sub-properties hold for any capacity and refill window', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }).chain(capacity => 
          fc.integer({ min: 1000, max: 600000 }).chain(refillMs =>
            fc.array(fc.integer({ min: 0, max: 1000000 }), { 
              minLength: capacity + 1, 
              maxLength: capacity + 50 
            }).map(arr => arr.sort((a, b) => a - b)).map(timestamps => ({ capacity, refillMs, timestamps }))
          )
        ),
        ({ capacity, refillMs, timestamps }) => {
          // Use a fixed base time for deterministic testing
          const baseTime = 1000000
          const bucket = createBucket(capacity, refillMs, baseTime)
          let state = bucket
          let allowedTimestamps: number[] = []
          
          for (let i = 0; i < timestamps.length; i++) {
            const now = baseTime + timestamps[i]
            const result = consume(state, now)
            state = result.nextState
            
            if (result.allowed) {
              allowedTimestamps.push(now)
            }
            
            // Sub-property 1: retryAfterMs > 0 exactly when denied
            expect(result.retryAfterMs > 0).toBe(!result.allowed)
            
            // Sub-property 2: on denial, retryAfterMs is positive
            if (!result.allowed) {
              expect(result.retryAfterMs).toBeGreaterThan(0)
            }
            
            // Sub-property 4: a request made retryAfterMs after a denial is allowed
            if (!result.allowed) {
              const retryTime = now + result.retryAfterMs
              const retryResult = consume(state, retryTime)
              expect(retryResult.allowed).toBe(true)
            }
          }
          
          // Sub-property 3: the bound holds for EVERY window [a, b] between allowed timestamps.
          // Hand fix (KIRO_LOG run 010): Kiro sampled only windows of <= 10 allowed events,
          // which can never exceed a bound of >= capacity, so the check could not fail.
          // At most ~70 timestamps, so all pairs are cheap.
          for (let i = 0; i < allowedTimestamps.length; i++) {
            for (let j = i; j < allowedTimestamps.length; j++) {
              const windowCount = j - i + 1
              const elapsed = allowedTimestamps[j]! - allowedTimestamps[i]!
              const maxExpected = capacity + (elapsed * capacity) / refillMs
              expect(windowCount).toBeLessThanOrEqual(Math.floor(maxExpected + 1e-9))
            }
          }
          
          // Sub-property 4: with zero elapsed time, at most capacity requests are allowed
          const zeroElapsedTimestamps = new Array(capacity + 1).fill(0)
          let zeroState = createBucket(capacity, refillMs, baseTime)
          let zeroAllowed = 0
          for (const _ of zeroElapsedTimestamps) {
            const result = consume(zeroState, baseTime)
            zeroState = result.nextState
            if (result.allowed) {
              zeroAllowed++
            }
          }
          expect(zeroAllowed).toBeLessThanOrEqual(capacity)
          
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})

// Property 13: Ghost bucket obeys the token-bucket bound
// Validates: Requirements 5.8, 8.7
describe('Property 13: Ghost bucket obeys the token-bucket bound', () => {
  it('for random timestamps within 2 hours, any window [a, b] allows at most 10 + (b-a)*10/3600000 requests', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 11, max: 40 }).chain(count =>
          fc.array(fc.integer({ min: 0, max: 7200000 }), { 
            minLength: count, 
            maxLength: count 
          }).map(arr => arr.sort((a, b) => a - b)).map(timestamps => ({ timestamps }))
        ),
        ({ timestamps }) => {
          const baseTime = 1000000
          const bucket = createBucket(10, 3600000, baseTime) // 10 per hour (3600000 ms)
          
          let state = bucket
          let allowedTimestamps: number[] = []
          
          for (let i = 0; i < timestamps.length; i++) {
            const now = baseTime + timestamps[i]
            const result = consume(state, now)
            state = result.nextState
            
            if (result.allowed) {
              allowedTimestamps.push(now)
            }
          }
          
          // Every window [a, b] between allowed timestamps (hand fix, see Property 7 above).
          for (let i = 0; i < allowedTimestamps.length; i++) {
            for (let j = i; j < allowedTimestamps.length; j++) {
              const windowCount = j - i + 1
              const elapsed = allowedTimestamps[j]! - allowedTimestamps[i]!
              const maxExpected = 10 + (elapsed * 10) / 3600000
              expect(windowCount).toBeLessThanOrEqual(Math.floor(maxExpected + 1e-9))
            }
          }

          return true
        }
      ),
      { numRuns: 200 }
    )
  })

  it('11 requests at one instant allow exactly 10, and a retry after retryAfterMs is allowed', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000_000_000 }), (t0) => {
        let state = createBucket(10, 3600000, t0)
        const results = []
        for (let i = 0; i < 11; i++) {
          const r = consume(state, t0)
          state = r.nextState
          results.push(r)
        }
        expect(results.filter((r) => r.allowed)).toHaveLength(10)
        const denied = results[10]!
        expect(denied.allowed).toBe(false)
        expect(consume(state, t0 + denied.retryAfterMs).allowed).toBe(true)
        return true
      }),
      { numRuns: 200 },
    )
  })
})
