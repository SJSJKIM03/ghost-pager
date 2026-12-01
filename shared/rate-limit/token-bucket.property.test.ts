import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { createBucket, consume } from './token-bucket.js'

// Property 7: Token-bucket rate invariants
// Validates: Requirements 2.11, 2.12, 8.7
describe('Property 7: Token-bucket rate invariants', () => {
  it('all four sub-properties hold for any capacity and refill window', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 1000, max: 600000 }),
        fc.array(fc.integer(), { minLength: 1, maxLength: 50 }).map(arr => arr.sort((a, b) => a - b)),
        (capacity, refillMs, timestamps) => {
          // Use a fixed base time for deterministic testing
          const baseTime = 1000000
          const bucket = createBucket(capacity, refillMs, baseTime)
          let state = bucket
          let allowedCount = 0
          
          for (let i = 0; i < timestamps.length; i++) {
            const now = baseTime + timestamps[i]
            const result = consume(state, now)
            state = result.nextState
            
            if (result.allowed) {
              allowedCount++
            }
            
            // Sub-property 1: retryAfterMs > 0 exactly when denied
            expect(result.retryAfterMs > 0).toBe(!result.allowed)
            
            // Sub-property 2: on denial, retryAfterMs is positive
            if (!result.allowed) {
              expect(result.retryAfterMs).toBeGreaterThan(0)
            }
          }
          
          // Sub-property 3: allowed count is bounded by capacity + (time elapsed * capacity / refillMs)
          if (timestamps.length > 1) {
            const elapsed = timestamps[timestamps.length - 1] - timestamps[0]
            const maxExpected = capacity + (elapsed * capacity / refillMs)
            expect(allowedCount).toBeLessThanOrEqual(Math.ceil(maxExpected))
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

// Property 13: Ghost rate-limit bucket never allows more than 10 events per hour
// Validates: Requirements 5.8, 8.7
describe('Property 13: Ghost rate-limit bucket never allows more than 10 events per hour', () => {
  it('11 consume calls within one second results in exactly one denial', () => {
    fc.assert(
      fc.property(
        fc.constant(0), // Use constant to avoid time-based variation
        () => {
          const baseTime = 1000000
          const bucket = createBucket(10, 3600000, baseTime) // 10 per hour
          
          let state = bucket
          let allowedCount = 0
          let deniedCount = 0
          
          // Send 11 requests in rapid succession (all at same time)
          for (let i = 0; i < 11; i++) {
            const result = consume(state, baseTime)
            state = result.nextState
            if (result.allowed) {
              allowedCount++
            } else {
              deniedCount++
            }
          }
          
          expect(allowedCount).toBe(10)
          expect(deniedCount).toBe(1)
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})
