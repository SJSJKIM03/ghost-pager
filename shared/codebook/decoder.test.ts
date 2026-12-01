import { describe, it, expect } from 'vitest'
import { decodeMessage } from './decoder.js'
import type { CodebookEntry } from './types.js'

// Load the real codebook
import codebook from '../codebook/codebook.json' assert { type: 'json' }

// Cast to proper type
const entries = codebook.entries as CodebookEntry[]

describe('decodeMessage', () => {
  it('decodes single code "8282"', () => {
    const matches = decodeMessage('8282', entries)
    expect(matches).toHaveLength(1)
    expect(matches[0].code).toBe('8282')
    expect(matches[0].start).toBe(0)
    expect(matches[0].end).toBe(4)
  })

  it('decodes codes joined by * "8282*1004"', () => {
    const matches = decodeMessage('8282*1004', entries)
    expect(matches).toHaveLength(2)
    expect(matches[0].code).toBe('8282')
    expect(matches[1].code).toBe('1004')
    expect(matches[0].start).toBe(0)
    expect(matches[1].start).toBe(5)
  })

  it('decodes codes joined by #', () => {
    const matches = decodeMessage('8282#1004', entries)
    expect(matches).toHaveLength(2)
    expect(matches[0].code).toBe('8282')
    expect(matches[1].code).toBe('1004')
  })

  it('returns no matches for unknown codes', () => {
    const matches = decodeMessage('99999', entries)
    expect(matches).toHaveLength(0)
  })

  it('handles longest-match scan for "10102351004"', () => {
    // 1010235 is a valid code, 1004 is a valid code
    const matches = decodeMessage('10102351004', entries)
    expect(matches).toHaveLength(2)
    expect(matches[0].code).toBe('1010235')
    expect(matches[1].code).toBe('1004')
    expect(matches[0].start).toBe(0)
    expect(matches[1].start).toBe(7)
  })

  it('prefers longer matches in longest-match scan', () => {
    // If we have both "1010" and "1010235", should prefer "1010235" when present
    const matches = decodeMessage('1010235', entries)
    expect(matches).toHaveLength(1)
    expect(matches[0].code).toBe('1010235')
  })

  it('handles mixed codes and separators', () => {
    const matches = decodeMessage('8282*1004*7942#1717', entries)
    expect(matches).toHaveLength(4)
    expect(matches[0].code).toBe('8282')
    expect(matches[1].code).toBe('1004')
    expect(matches[2].code).toBe('7942')
    expect(matches[3].code).toBe('1717')
  })

  it('returns matches in left-to-right order', () => {
    // Even if codes appear later in payload, order should be by position
    const matches = decodeMessage('1004*8282', entries)
    expect(matches).toHaveLength(2)
    expect(matches[0].code).toBe('1004')
    expect(matches[1].code).toBe('8282')
  })

  it('handles payload ending with separator', () => {
    const matches = decodeMessage('8282*', entries)
    expect(matches).toHaveLength(1)
    expect(matches[0].code).toBe('8282')
  })

  it('handles empty payload', () => {
    const matches = decodeMessage('', entries)
    expect(matches).toHaveLength(0)
  })
})
