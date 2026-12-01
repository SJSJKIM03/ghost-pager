import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateMessage, normalizeMessage } from './message.js'

// Property 5: validateMessage accepts exactly the valid charset and length
// Validates: Requirements 2.1, 8.5
describe('Property 5: validateMessage accepts exactly the valid charset and length', () => {
  it('accepts 1-20 chars from {0-9, *, #}', () => {
    fc.assert(
      fc.property(
        fc.stringOf(fc.constantFrom(...'0123456789*#'.split('')), { minLength: 1, maxLength: 20 }),
        (input) => {
          expect(validateMessage(input)).toBe(true)
          return true
        }
      ),
      { numRuns: 200 }
    )
  })

  it('rejects empty, too long, or invalid charsets', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.stringOf(fc.constantFrom(...'0123456789*#'.split('')), { maxLength: 0 }),
          fc.stringOf(fc.constantFrom(...'0123456789*#'.split('')), { minLength: 21 }),
          fc.string().filter(s => !/^[0-9*#]+$/.test(s))
        ),
        (input) => {
          expect(validateMessage(input)).toBe(false)
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})

// Property 6: normalizeMessage is idempotent
// Validates: Requirement 2.1
describe('Property 6: normalizeMessage is idempotent', () => {
  it('for any input, normalizeMessage(normalizeMessage(x)) === normalizeMessage(x)', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        expect(normalizeMessage(normalizeMessage(input))).toBe(normalizeMessage(input))
        return true
      }),
      { numRuns: 200 }
    )
  })
})
