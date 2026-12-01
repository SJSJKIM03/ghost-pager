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
function tokensAt(tokens: number, capacity: number, refillMs: number, elapsedMs: number): number {
  return Math.min(capacity, tokens + (elapsedMs / refillMs) * capacity)
}

export function consume(state: BucketState, now: number): ConsumeResult {
  // Calculate elapsed time, treating backwards clock as zero
  const elapsed = Math.max(0, now - state.lastRefillMs)
  const updatedTokens = tokensAt(state.tokens, state.capacity, state.refillMs, elapsed)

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
    let retryAfterMs = Math.max(1, Math.ceil((tokensNeeded / state.capacity) * state.refillMs))
    // Hand fix (found by Property 7, KIRO_LOG): the closed form can land 1 ms early in floating
    // point (0.9999999999999999 tokens at the promised time). Step forward with the exact same
    // refill formula until a retry at now + retryAfterMs is guaranteed to be allowed.
    while (tokensAt(updatedTokens, state.capacity, state.refillMs, retryAfterMs) < 1) retryAfterMs++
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
