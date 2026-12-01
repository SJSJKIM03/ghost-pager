// Task 12.7 — the beep is a pure schedule, so it can be tested without a browser (E2E cannot hear).
import { describe, expect, it } from 'vitest'
import { getKeyClick, getToneSchedule } from './audio.js'

describe('getToneSchedule (requirement 3.4: three short ≈2.8 kHz beeps, "삐삐삐")', () => {
  const tones = getToneSchedule()

  it('returns exactly three beeps around 2.8 kHz, about 90 ms each, at a modest volume', () => {
    expect(tones).toHaveLength(3)
    for (const t of tones) {
      expect(t.frequency).toBeGreaterThanOrEqual(2600)
      expect(t.frequency).toBeLessThanOrEqual(3000)
      expect(t.durationMs).toBeGreaterThanOrEqual(60)
      expect(t.durationMs).toBeLessThanOrEqual(120)
      expect(t.gain).toBeGreaterThan(0)
      expect(t.gain).toBeLessThanOrEqual(0.25)
    }
  })

  it('beeps start in order with a gap, never overlapping', () => {
    for (let i = 1; i < tones.length; i++) {
      expect(tones[i]!.startMs).toBeGreaterThan(tones[i - 1]!.startMs + tones[i - 1]!.durationMs)
    }
  })

  it('is deterministic', () => {
    expect(getToneSchedule()).toEqual(tones)
  })
})

describe('getKeyClick', () => {
  it('is one short, quiet, lower tone', () => {
    const [click, ...rest] = getKeyClick()
    expect(rest).toEqual([])
    expect(click!.durationMs).toBeLessThan(50)
    expect(click!.frequency).toBeLessThan(getToneSchedule()[0]!.frequency)
    expect(click!.gain).toBeLessThan(getToneSchedule()[0]!.gain)
  })
})
