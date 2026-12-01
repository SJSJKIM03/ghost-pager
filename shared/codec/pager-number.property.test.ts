import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { parsePagerNumber, formatPagerNumber, isReserved, generateRandomSuffix } from './pager-number.js'

// Property 1: Pager-number round-trip
// Validates: Requirements 1.1, 1.3
describe('Property 1: Pager-number round-trip', () => {
  it('for any valid input, round-trip produces equal result', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const normalized = parsePagerNumber(input)
        if (normalized !== null) {
          const formatted = formatPagerNumber(normalized)
          const roundTripped = parsePagerNumber(formatted)
          expect(roundTripped).toBe(normalized)
        }
        return true
      }),
      { numRuns: 200 }
    )
  })
})

// Property 2: Parse rejects all non-matching inputs
// Validates: Requirements 1.1, 8.6
describe('Property 2: Parse rejects all non-matching inputs', () => {
  it('returns null for any string that does not match the pattern after normalization', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string().filter(s => !/^012\d{8}$/.test(s.replace(/[-\s]/g, ''))),
          fc.stringMatching(/^012[^0-9]/),
          fc.stringMatching(/[^0-9]/),
          fc.string().filter(s => s.replace(/[-\s]/g, '').length !== 11)
        ),
        (input) => {
          const normalized = parsePagerNumber(input)
          expect(normalized).toBeNull()
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})

// Property 3: Reserved numbers never escape the reserve check
// Validates: Requirement 1.7
describe('Property 3: Reserved numbers never escape the reserve check', () => {
  it('ghost line and all-same-digit numbers are always reserved', () => {
    // Test ghost line
    expect(isReserved('01219971031')).toBe(true)

    // Test all-same-digit suffixes
    for (let i = 0; i <= 9; i++) {
      expect(isReserved(`012${i}${i}${i}${i}${i}${i}${i}${i}`)).toBe(true)
    }
  })
})

// Property 4: generateRandomSuffix never produces a reserved suffix
// Validates: Requirements 1.4, 1.7
describe('Property 4: generateRandomSuffix never produces a reserved suffix', () => {
  it('all generated suffixes pass the reserve check', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1000 }), (count) => {
        const reservedSet = new Set<string>()
        reservedSet.add('19971031')
        for (let i = 0; i <= 9; i++) {
          reservedSet.add(String(i).repeat(8))
        }

        for (let i = 0; i < count; i++) {
          const suffix = generateRandomSuffix()
          const pagerNumber = `012${suffix}`
          expect(isReserved(pagerNumber)).toBe(false)
        }
        return true
      }),
      { numRuns: 200 }
    )
  })
})
