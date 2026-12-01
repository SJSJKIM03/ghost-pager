import { describe, it, expect } from 'vitest'
import { validateCodebook } from './validate-codebook.js'

// Import the real codebook for tests
import codebookData from '../codebook/codebook.json' assert { type: 'json' }

describe('validateCodebook', () => {
  it('validates the real codebook and passes', () => {
    const result = validateCodebook(codebookData)
    
    expect(result).toMatchObject({
      version: 1,
      entries: expect.any(Array),
      sources: expect.any(Object)
    })
    
    expect(result.entries.length).toBe(38)
    expect(Object.keys(result.sources).length).toBe(16)
  })

  it('validates a codebook with empty entries array', () => {
    const result = validateCodebook({
      version: 1,
      updated: '2026-12-01',
      sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
      entries: []
    })
    expect(result.entries).toEqual([])
  })

  it('throws on invalid source type', () => {
    expect(() =>
      validateCodebook({
        version: 1,
        updated: '2026-12-01',
        sources: { test: 'not an object' },
        entries: []
      })
    ).toThrow()
  })

  it('throws on duplicate codes', () => {
    expect(() =>
      validateCodebook({
        version: 1,
        updated: '2026-12-01',
        sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
        entries: [
          {
            code: '8282',
            ko: '빨리빨리',
            en: 'Hurry up',
            mechanism: 'sound' as const,
            why: { en: 'test', ko: 'test' },
            moods: ['hurry'] as const,
            status: 'sourced' as const,
            sources: ['test']
          },
          {
            code: '8282',
            ko: 'another',
            en: 'another',
            mechanism: 'sound' as const,
            why: { en: 'test', ko: 'test' },
            moods: ['hurry'] as const,
            status: 'sourced' as const,
            sources: ['test']
          }
        ]
      })
    ).toThrow(/Duplicate code/)
  })

  it('throws on unresolved source id', () => {
    expect(() =>
      validateCodebook({
        version: 1,
        updated: '2026-12-01',
        sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
        entries: [
          {
            code: '8282',
            ko: '빨리빨리',
            en: 'Hurry up',
            mechanism: 'sound' as const,
            why: { en: 'test', ko: 'test' },
            moods: ['hurry'] as const,
            status: 'sourced' as const,
            sources: ['nonexistent']
          }
        ]
      })
    ).toThrow(/unknown source/)
  })

  it('throws on invalid mechanism', () => {
    expect(() =>
      validateCodebook({
        version: 1,
        updated: '2026-12-01',
        sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
        entries: [
          {
            code: '8282',
            ko: '빨리빨리',
            en: 'Hurry up',
            mechanism: 'invalid' as const,
            why: { en: 'test', ko: 'test' },
            moods: ['hurry'] as const,
            status: 'sourced' as const,
            sources: ['test']
          }
        ]
      })
    ).toThrow(/mechanism must be one of/)
  })

  it('throws on invalid mood tag', () => {
    expect(() =>
      validateCodebook({
        version: 1,
        updated: '2026-12-01',
        sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
        entries: [
          {
            code: '8282',
            ko: '빨리빨리',
            en: 'Hurry up',
            mechanism: 'sound' as const,
            why: { en: 'test', ko: 'test' },
            moods: ['invalid'] as const,
            status: 'sourced' as const,
            sources: ['test']
          }
        ]
      })
    ).toThrow(/valid mood tag/)
  })

  it('accepts folk entries with empty sources', () => {
    const result = validateCodebook({
      version: 1,
      updated: '2026-12-01',
      sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
      entries: [
        {
          code: '8282',
          ko: '빨리빨리',
          en: 'Hurry up',
          mechanism: 'sound' as const,
          why: { en: 'test', ko: 'test' },
          moods: ['hurry'] as const,
          status: 'folk' as const,
          sources: []
        }
      ]
    })
    expect(result.entries.length).toBe(1)
  })

  it('accepts entries with optional note field', () => {
    const result = validateCodebook({
      version: 1,
      updated: '2026-12-01',
      sources: { test: { title: 'Test', publisher: 'Test', url: 'http://test.com', accessed: '2026-12-01' } },
      entries: [
        {
          code: '8282',
          ko: '빨리빨리',
          en: 'Hurry up',
          mechanism: 'sound' as const,
          why: { en: 'test', ko: 'test' },
          moods: ['hurry'] as const,
          status: 'sourced' as const,
          sources: ['test'],
          note: 'A note'
        }
      ]
    })
    expect(result.entries[0].note).toBe('A note')
  })
})
