import { describe, it } from 'vitest'
import * as fc from 'fast-check'
import { createBucket, consume } from './token-bucket.js'

// Property 13 exactly as tasks.md states it: "Ghost rate-limit bucket never allows more than
// 10 events per hour" — checked over ANY one-hour window, with random request times.
// Kiro's version only tested 11 requests at one instant (fc.constant), which can never fail.
const HOUR = 3_600_000

describe('Property 13 (as specified): no one-hour window contains more than 10 allowed events', () => {
  it.fails('fails for a token bucket: refill inside the window allows more (see KIRO_LOG run 008)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 2 * HOUR }), { minLength: 11, maxLength: 40 }),
        (times) => {
          const ts = [...times].sort((a, b) => a - b)
          let state = createBucket(10, HOUR, 0)
          const allowed: number[] = []
          for (const t of ts) {
            const r = consume(state, t)
            state = r.nextState
            if (r.allowed) allowed.push(t)
          }
          for (const a of allowed) {
            const inWindow = allowed.filter((t) => t >= a && t < a + HOUR).length
            if (inWindow > 10) return false
          }
          return true
        },
      ),
      { numRuns: 500, seed: 8282 },
    )
  })
})
