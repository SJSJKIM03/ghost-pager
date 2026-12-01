/**
 * Token bucket rate limiter for Ghost Pager 8282.
 * Pure functions for creating and consuming tokens.
 */

export interface BucketState {
  tokens: number // current token count (may be fractional)
  lastRefillMs: number // timestamp of last refill, ms since epoch
  capacity: number // max tokens
  refillMs: number // time window in ms for one full refill
}

export interface ConsumeResult {
  allowed: boolean
  retryAfterMs: number // 0 when allowed; ms until at least 1 token when denied
  nextState: BucketState
}

/** Creates an initially full bucket. */
export function createBucket(capacity: number, refillMs: number, now: number = Date.now()): BucketState {
  return {
    tokens: capacity,
    lastRefillMs: now,
    capacity,
    refillMs
  }
}

/**
 * Attempts to consume one token.
 * Refills the bucket proportionally to elapsed time since lastRefillMs.
 * Returns the decision and the next immutable state; never mutates input.
 */
export function consume(state: BucketState, now: number): ConsumeResult {
  // Calculate elapsed time, treating backwards clock as zero
  const elapsed = Math.max(0, now - state.lastRefillMs)
  const refill = (elapsed / state.refillMs) * state.capacity
  const updatedTokens = Math.min(state.capacity, state.tokens + refill)

  if (updatedTokens >= 1) {
    // Can consume one token
    return {
      allowed: true,
      retryAfterMs: 0,
      nextState: {
        ...state,
        tokens: updatedTokens - 1,
        lastRefillMs: now
      }
    }
  } else {
    // Cannot consume, calculate retry time
    const tokensNeeded = 1 - updatedTokens
    const retryAfterMs = Math.ceil((tokensNeeded / state.capacity) * state.refillMs)
    return {
      allowed: false,
      retryAfterMs,
      nextState: {
        ...state,
        tokens: updatedTokens,
        lastRefillMs: now
      }
    }
  }
}
