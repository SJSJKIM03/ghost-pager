import { describe, it, expect } from 'vitest'
import { parsePagerNumber, formatPagerNumber, isReserved, generateRandomSuffix } from './pager-number.js'

describe('parsePagerNumber', () => {
  it('returns null for invalid input', () => {
    expect(parsePagerNumber('')).toBeNull()
    expect(parsePagerNumber('123')).toBeNull()
    expect(parsePagerNumber('0123456789')).toBeNull() // 10 digits
    expect(parsePagerNumber('012345678901')).toBeNull() // 12 digits
    expect(parsePagerNumber('01134567890')).toBeNull() // wrong prefix
    expect(parsePagerNumber('012abcdefg1')).toBeNull() // non-digits
  })

  it('normalizes formatted numbers to 11-digit string', () => {
    expect(parsePagerNumber('012-1234-5678')).toBe('01212345678')
    expect(parsePagerNumber('01212345678')).toBe('01212345678')
    expect(parsePagerNumber('012 1234 5678')).toBe('01212345678')
    expect(parsePagerNumber('012- 1234 -5678')).toBe('01212345678')
  })

  it('handles ghost line format', () => {
    expect(parsePagerNumber('012-1997-1031')).toBe('01219971031')
  })
})

describe('formatPagerNumber', () => {
  it('formats 11-digit numbers as 012-XXXX-XXXX', () => {
    expect(formatPagerNumber('01212345678')).toBe('012-1234-5678')
    expect(formatPagerNumber('01219971031')).toBe('012-1997-1031')
    expect(formatPagerNumber('01200000000')).toBe('012-0000-0000')
  })
})

describe('isReserved', () => {
  it('returns true for ghost line', () => {
    expect(isReserved('01219971031')).toBe(true)
  })

  it('returns true for all-same-digit suffixes', () => {
    expect(isReserved('01200000000')).toBe(true)
    expect(isReserved('01211111111')).toBe(true)
    expect(isReserved('01222222222')).toBe(true)
    expect(isReserved('01233333333')).toBe(true)
    expect(isReserved('01244444444')).toBe(true)
    expect(isReserved('01255555555')).toBe(true)
    expect(isReserved('01266666666')).toBe(true)
    expect(isReserved('01277777777')).toBe(true)
    expect(isReserved('01288888888')).toBe(true)
    expect(isReserved('01299999999')).toBe(true)
  })

  it('returns false for regular numbers', () => {
    expect(isReserved('01212345678')).toBe(false)
    expect(isReserved('01219971032')).toBe(false)
  })
})

describe('generateRandomSuffix', () => {
  it('generates valid 8-digit suffixes', () => {
    for (let i = 0; i < 100; i++) {
      const suffix = generateRandomSuffix()
      expect(suffix).toHaveLength(8)
      expect(suffix).toMatch(/^\d{8}$/)
    }
  })

  it('never generates reserved suffixes', () => {
    const reserved = new Set<string>()
    reserved.add('19971031')
    for (let i = 0; i <= 9; i++) {
      reserved.add(String(i).repeat(8))
    }

    for (let i = 0; i < 100; i++) {
      const suffix = generateRandomSuffix()
      expect(reserved.has(suffix)).toBe(false)
    }
  })
})
