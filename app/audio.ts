/**
 * 삐삐삐 — WebAudio-synthesized pager beeps (design: app/audio.ts; requirement 3.4).
 * The schedule is a pure function so it can be unit-tested; playback needs a real AudioContext.
 */

export interface ToneDescriptor {
  frequency: number // Hz
  startMs: number // ms after play
  durationMs: number // ms
  gain: number // 0–1
}

/** Three ~2.8 kHz chirps, 90 ms each, 70 ms apart, gain 0.18 (steering: sound rules). */
export function getToneSchedule(): ToneDescriptor[] {
  return [
    { frequency: 2800, startMs: 0, durationMs: 90, gain: 0.18 },
    { frequency: 2800, startMs: 160, durationMs: 90, gain: 0.18 },
    { frequency: 2800, startMs: 320, durationMs: 90, gain: 0.18 },
  ]
}

/** A softer, lower "key click" for keypad feedback (not part of the receive schedule). */
export function getKeyClick(): ToneDescriptor[] {
  return [{ frequency: 1400, startMs: 0, durationMs: 18, gain: 0.05 }]
}

/** Schedules square-wave tones with a fast attack/decay envelope (no clicks). */
export function playTones(ctx: AudioContext, schedule: ToneDescriptor[]): void {
  const t0 = ctx.currentTime + 0.02
  for (const tone of schedule) {
    const start = t0 + tone.startMs / 1000
    const end = start + tone.durationMs / 1000
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(tone.frequency, start)
    const peak = Math.min(0.2, Math.max(0, tone.gain))
    amp.gain.setValueAtTime(0, start)
    amp.gain.linearRampToValueAtTime(peak, start + 0.004)
    amp.gain.setValueAtTime(peak, end - 0.01)
    amp.gain.linearRampToValueAtTime(0, end)
    osc.connect(amp).connect(ctx.destination)
    osc.start(start)
    osc.stop(end + 0.02)
  }
}

/** Lazily created AudioContext; must be created/resumed inside the POWER gesture. */
let shared: AudioContext | null = null
export function unlockAudio(): AudioContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    shared ??= new Ctor()
    void shared.resume()
    return shared
  } catch {
    return null
  }
}
export function audioContext(): AudioContext | null {
  return shared
}
