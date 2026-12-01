/**
 * The bundled, sourced codebook for the client (requirements 4.1–4.9).
 * Validated at startup with the same shared validator the tests use.
 */
import raw from '../shared/codebook/codebook.json' with { type: 'json' }
import type { Codebook, CodebookEntry, MoodTag } from '../shared/codebook/types.js'
import { validateCodebook } from '../shared/codebook/validate-codebook.js'

export const codebook: Codebook = validateCodebook(raw)

export const entries: CodebookEntry[] = codebook.entries

export const MOODS: readonly MoodTag[] = [
  'love', 'miss', 'hurry', 'urgent', 'come', 'onmyway', 'friends',
  'cheer', 'luck', 'fun', 'busy', 'angry', 'goodbye', 'thanks',
]

export const MOOD_LABELS: Record<MoodTag, string> = {
  love: 'love',
  miss: 'miss you',
  hurry: 'hurry',
  urgent: 'urgent',
  come: 'come here',
  onmyway: 'on my way',
  friends: 'friends',
  cheer: 'cheer up',
  luck: 'good luck',
  fun: 'fun',
  busy: 'busy',
  angry: 'angry',
  goodbye: 'goodbye',
  thanks: 'thanks',
}

export function entriesForMood(mood: MoodTag): CodebookEntry[] {
  return entries.filter((e) => e.moods.includes(mood))
}
