import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { decodeMessage } from './decoder.js'
import type { CodebookEntry } from './types.js'

// Load the real codebook
import codebook from '../codebook/codebook.json' with { type: 'json' }

// Cast to proper type
const entries = codebook.entries as CodebookEntry[]
const codes = entries.map(e => e.code)

// Property 10: Decoder soundness — match code equals payload substring
// Validates: Requirement 4.10
describe('Property 10: Decoder soundness — match code equals payload substring', () => {
  it('for any pager-like payload and match, match.code === payload.slice(match.start, match.end)', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          // Generate payloads over the pager alphabet {0-9, *, #} (length 0-20)
          fc.stringMatching(/^[0-9*#]{0,20}$/),
          // OR generate code-dense payloads (codebook codes mixed with random pager characters)
          fc.array(fc.constantFrom(...codes, '0', '1', '2', '*', '#'), { 
            minLength: 1, 
            maxLength: 20 
          }).map(arr => arr.join(''))
        ),
        (payload) => {
          const matches = decodeMessage(payload, entries)
          for (const match of matches) {
            expect(match.code).toBe(payload.slice(match.start, match.end))
          }
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})

// Property 11: Decoder completeness — codes joined by * decode to exactly those codes
// Validates: Requirement 4.11
describe('Property 11: Decoder completeness — codes joined by * decode to exactly those codes', () => {
  it('for any list of codes joined with *, decoder returns exactly those codes', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...entries.map(e => e.code)), { minLength: 1, maxLength: 10 }),
        (codes) => {
          const payload = codes.join('*')
          const matches = decodeMessage(payload, entries)
          
          expect(matches).toHaveLength(codes.length)
          for (let i = 0; i < codes.length; i++) {
            expect(matches[i].code).toBe(codes[i])
          }
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})

// Property 12: Decoder non-overlap — no two matches share a character position
// Validates: Requirement 4.12
describe('Property 12: Decoder non-overlap — no two matches share a character position', () => {
  it('for any pager-like payload, no two matches overlap', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          // Generate payloads over the pager alphabet {0-9, *, #} (length 0-20)
          fc.stringMatching(/^[0-9*#]{0,20}$/),
          // OR generate code-dense payloads (codebook codes mixed with random pager characters)
          fc.array(fc.constantFrom(...codes, '0', '1', '2', '*', '#'), { 
            minLength: 1, 
            maxLength: 20 
          }).map(arr => arr.join(''))
        ),
        (payload) => {
          const matches = decodeMessage(payload, entries)
          
          for (let i = 0; i < matches.length; i++) {
            for (let j = i + 1; j < matches.length; j++) {
              const a = matches[i]
              const b = matches[j]
              // Check if ranges [a.start, a.end) and [b.start, b.end) intersect
              expect(!(a.start < b.end && b.start < a.end)).toBe(true)
            }
          }
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})
