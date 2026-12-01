/**
 * Pager number codec for Ghost Pager 8282.
 * Normalizes, formats, validates pager numbers in 012XXXXXXXX format.
 */

import { randomFillSync } from 'node:crypto'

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
  const buffer = new Uint32Array(1)
  randomFillSync(buffer)
  
  // Generate a random 8-digit number
  const randomValue = buffer[0] % 100000000
  const suffix = String(randomValue).padStart(8, '0')
  
  // Check if it's reserved; if so, retry
  if (RESERVED_SUFFIXES.includes(suffix) || suffix === '19971031') {
    return generateRandomSuffix()
  }
  
  return suffix
}
