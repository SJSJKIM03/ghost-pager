import { describe, it, expect } from 'vitest'
import { validateMessage, normalizeMessage } from './message.js'

describe('validateMessage', () => {
  it('rejects empty string', () => {
    expect(validateMessage('')).toBe(false)
  })

  it('rejects strings longer than 20 characters', () => {
    expect(validateMessage('0'.repeat(21))).toBe(false)
  })

  it('rejects strings with invalid characters', () => {
    expect(validateMessage('012abc')).toBe(false)
    expect(validateMessage('012!@#')).toBe(false)
    expect(validateMessage('012\n')).toBe(false)
    expect(validateMessage('012 ')).toBe(false)
    expect(validateMessage('012a')).toBe(false)
  })

  it('accepts valid single character payloads', () => {
    expect(validateMessage('0')).toBe(true)
    expect(validateMessage('9')).toBe(true)
    expect(validateMessage('*')).toBe(true)
    expect(validateMessage('#')).toBe(true)
  })

  it('accepts valid 20-character payloads', () => {
    expect(validateMessage('0'.repeat(20))).toBe(true)
    expect(validateMessage('8282*1004*7942*1717')).toBe(true) // exactly 20 chars
  })

  it('accepts mixed valid payloads', () => {
    expect(validateMessage('8282')).toBe(true)
    expect(validateMessage('8282*1004')).toBe(true)
    expect(validateMessage('100#')).toBe(true)
  })
})

describe('normalizeMessage', () => {
  it('returns input unchanged', () => {
    expect(normalizeMessage('8282')).toBe('8282')
    expect(normalizeMessage('8282*1004')).toBe('8282*1004')
    expect(normalizeMessage('012*#')).toBe('012*#')
  })

  it('is idempotent', () => {
    const inputs = ['8282', '8282*1004', '012*#', '100003']
    for (const input of inputs) {
      expect(normalizeMessage(normalizeMessage(input))).toBe(normalizeMessage(input))
    }
  })
})
