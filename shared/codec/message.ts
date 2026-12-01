/**
 * Message codec for Ghost Pager 8282.
 * Validates and normalizes page payloads.
 */

const VALID_CHARSET = /^[0-9*#]+$/

/** Returns true iff input is 1–20 characters drawn from {0-9, *, #}. */
export function validateMessage(input: string): boolean {
  if (input.length < 1 || input.length > 20) {
    return false
  }
  return VALID_CHARSET.test(input)
}

/**
 * Returns the input unchanged (the charset contains no normalizable variation).
 * Idempotent: normalizeMessage(normalizeMessage(x)) === normalizeMessage(x).
 */
export function normalizeMessage(input: string): string {
  return input
}
