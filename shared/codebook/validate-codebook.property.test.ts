import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateCodebook } from './validate-codebook.js'

// Property 14: validateCodebook throws on duplicate codes
// Validates: Requirement 4.8
describe('Property 14: validateCodebook throws on duplicate codes', () => {
  it('for any codebook with duplicate codes, validateCodebook throws', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string(), { minLength: 2, maxLength: 10 }),
        (codes) => {
          // Ensure at least one duplicate
          if (new Set(codes).size < codes.length) {
            const codebook = {
              version: 1,
              updated: '2026-12-01',
              sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
              entries: codes.map(code => ({
                code,
                ko: 'meaning',
                en: 'meaning',
                mechanism: 'sound' as const,
                why: { en: 'why', ko: 'why' },
                moods: ['hurry'] as const,
                status: 'sourced' as const,
                sources: ['test']
              }))
            }
            expect(() => validateCodebook(codebook)).toThrow(/Duplicate code/)
          }
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})

// Property 15: validateCodebook throws on unresolved source id
// Validates: Requirement 4.8
describe('Property 15: validateCodebook throws on unresolved source id', () => {
  it('for any entry referencing an unknown source, validateCodebook throws', () => {
    fc.assert(
      fc.property(
        fc.string().filter(s => s.length > 0 && !['toString', 'hasOwnProperty', 'constructor'].includes(s)),
        (unknownId) => {
          const codebook = {
            version: 1,
            updated: '2026-12-01',
            sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
            entries: [
              {
                code: '8282',
                ko: '빨리빨리',
                en: 'Hurry up',
                mechanism: 'sound' as const,
                why: { en: 'why', ko: 'why' },
                moods: ['hurry'] as const,
                status: 'sourced' as const,
                sources: [unknownId]
              }
            ]
          }
          expect(() => validateCodebook(codebook)).toThrow(/unknown source/)
          return true
        }
      ),
      { numRuns: 200 }
    )
  })
})
