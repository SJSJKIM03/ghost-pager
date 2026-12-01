/**
 * Pager number codec for Ghost Pager 8282.
 * Normalizes, formats, validates pager numbers in 012XXXXXXXX format.
 */

const GHOST_LINE = '01219971031'
const RESERVED_SUFFIXES = ['00000000', '11111111', '22222222', '33333333', '44444444', '55555555', '66666666', '77777777', '88888888', '99999999']

/** Normalizes a formatted number to 11-digit string. Returns null if invalid. */
export function parsePagerNumber(input: string): string | null {
  // Strip all dashes and spaces
  const normalized = input.replace(/[-\s]/g, '')
  
  // Must be exactly 11 characters
  if (normalized.length !== 11) {
    return null
  }
  
  // Must start with 012
  if (!normalized.startsWith('012')) {
    return null
  }
  
  // All remaining characters must be digits
  if (!/^\d+$/.test(normalized)) {
    return null
  }
  
  return normalized
}

/** Formats an 11-digit normalized number as "012-XXXX-XXXX". */
export function formatPagerNumber(raw: string): string {
  // Assumes raw is a valid 11-digit string starting with 012
  return `${raw.slice(0, 3)}-${raw.slice(3, 7)}-${raw.slice(7, 11)}`
}

/** Returns true if the normalized 11-digit number is permanently reserved. */
export function isReserved(normalized: string): boolean {
  // Check if it's the ghost line
  if (normalized === GHOST_LINE) {
    return true
  }
  
  // Extract the 8-digit suffix
  const suffix = normalized.slice(3, 11)
  
  // Check if all 8 digits are the same
  if (RESERVED_SUFFIXES.includes(suffix)) {
    return true
  }
  
  return false
}

/**
 * Returns a random 8-digit suffix string (zero-padded, range 00000000-99999999)
 * that is NOT an all-same-digit value and NOT "19971031".
 * Uses crypto.getRandomValues internally; callers must still check DB uniqueness.
 */
export function generateRandomSuffix(): string {
  // Rejection sampling: 2^32 is not a multiple of 10^8, so values at or above the largest
  // multiple of 10^8 below 2^32 (4 200 000 000) are redrawn to avoid modulo bias.
  // Hand fix (KIRO_LOG run 010): Kiro's loop re-read the same buffer without drawing a new
  // value, so a first draw >= the limit (~2.2 % of calls) looped forever.
  const RANGE = 100_000_000
  const LIMIT = Math.floor(0x1_0000_0000 / RANGE) * RANGE
  const buffer = new Uint32Array(1)
  for (;;) {
    globalThis.crypto.getRandomValues(buffer)
    const value = buffer[0]!
    if (value >= LIMIT) continue
    const suffix = String(value % RANGE).padStart(8, '0')
    if (RESERVED_SUFFIXES.includes(suffix) || suffix === GHOST_LINE.slice(3)) continue
    return suffix
  }
}
