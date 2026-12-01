// The keypad can only ever produce a valid page payload (requirements 2.1–2.4, 9.x).
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { validateMessage } from '../shared/codec/message.js'
import { applyKey, insertCode, MAX_MESSAGE } from './keypad.js'

const anyKey = fc.oneof(
  fc.constantFrom('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#', 'Backspace'),
  fc.string({ maxLength: 3 }), // letters, emoji, control keys: must all be ignored
)

describe('keypad: any sequence of key presses yields a valid payload or an empty message', () => {
  it('applyKey keeps the message within 0-9 * # and at most 20 characters', () => {
    fc.assert(
      fc.property(fc.array(anyKey, { maxLength: 60 }), (keys) => {
        const message = keys.reduce(applyKey, '')
        expect(message.length).toBeLessThanOrEqual(MAX_MESSAGE)
        expect(message === '' || validateMessage(message)).toBe(true)
        return true
      }),
      { numRuns: 300 },
    )
  })

  it('insertCode (compose by feeling, decoder sheet) never produces an invalid payload', () => {
    fc.assert(
      fc.property(fc.array(anyKey, { maxLength: 30 }), fc.stringMatching(/^[0-9*#]{1,12}$/), (keys, code) => {
        const message = insertCode(keys.reduce(applyKey, ''), code)
        expect(message.length).toBeLessThanOrEqual(MAX_MESSAGE)
        expect(validateMessage(message)).toBe(true)
        return true
      }),
      { numRuns: 300 },
    )
  })

  it('Backspace undoes the last accepted key', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[0-9*#]{0,19}$/), fc.constantFrom('0', '8', '*', '#'), (message, key) => {
        expect(applyKey(applyKey(message, key), 'Backspace')).toBe(message)
        return true
      }),
      { numRuns: 300 },
    )
  })
})
