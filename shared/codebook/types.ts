/**
 * TypeScript types for Ghost Pager 8282 codebook schema.
 * Mirrors shared/codebook/codebook.json exactly.
 */

export type MechanismType = 'sound' | 'strokes' | 'shape' | 'mixed'

export type MoodTag =
  | 'love'
  | 'miss'
  | 'hurry'
  | 'urgent'
  | 'come'
  | 'onmyway'
  | 'friends'
  | 'cheer'
  | 'luck'
  | 'fun'
  | 'busy'
  | 'angry'
  | 'goodbye'
  | 'thanks'

export interface CodebookSource {
  title: string
  publisher: string
  url: string
  accessed: string // YYYY-MM-DD
}

export interface CodebookEntry {
  code: string
  ko: string
  en: string
  mechanism: MechanismType
  why: { en: string; ko: string }
  moods: MoodTag[]
  status: 'sourced' | 'folk'
  sources: string[] // ids into Codebook.sources
  note?: string
}

export interface Codebook {
  version: number
  updated: string // YYYY-MM-DD
  sources: Record<string, CodebookSource>
  entries: CodebookEntry[]
}
