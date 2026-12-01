/**
 * Codebook decoder for Ghost Pager 8282.
 * Decodes page payloads into matches against codebook entries.
 */

import type { CodebookEntry } from './types.js'

export interface Match {
  code: string
  entry: CodebookEntry
  start: number // inclusive byte/char offset in payload
  end: number // exclusive byte/char offset in payload
}

/**
 * Decodes a page payload against the given entry list.
 * Returns matches in left-to-right order, non-overlapping.
 */
export function decodeMessage(payload: string, entries: CodebookEntry[]): Match[] {
  const matches: Match[] = []

  // Build a map of codes to entries for O(1) lookup
  const codeMap = new Map<string, CodebookEntry>()
  for (const entry of entries) {
    codeMap.set(entry.code, entry)
  }

  // Get all codes of length >= 4 for longest-match scan
  const longCodes = Array.from(codeMap.keys()).filter(code => code.length >= 4)
  longCodes.sort((a, b) => b.length - a.length) // Sort by length descending for longest match first

  // Split payload by separators (* and #) and track offsets
  const segments = splitBySeparators(payload)

  // Pass 1: Check for exact matches in segments
  for (const segment of segments) {
    // Check if the entire segment is an exact match
    const exactMatch = codeMap.get(segment.text)
    if (exactMatch) {
      matches.push({
        code: segment.text,
        entry: exactMatch,
        start: segment.start,
        end: segment.end
      })
      continue
    }

    // Pass 2: Longest-match scan for segments longer than 3 chars
    if (segment.text.length > 3) {
      let pos = 0
      while (pos < segment.text.length) {
        let matched = false
        // Try each long code from longest to shortest
        for (const code of longCodes) {
          if (pos + code.length <= segment.text.length) {
            const substring = segment.text.slice(pos, pos + code.length)
            if (substring === code) {
              matches.push({
                code: code,
                entry: codeMap.get(code)!,
                start: segment.start + pos,
                end: segment.start + pos + code.length
              })
              pos += code.length
              matched = true
              break
            }
          }
        }
        if (!matched) {
          pos += 1
        }
      }
    }
  }

  // Sort matches by start position to ensure left-to-right order
  matches.sort((a, b) => a.start - b.start)

  // Remove overlapping matches (keep first one)
  const nonOverlapping: Match[] = []
  let lastEnd = 0
  for (const match of matches) {
    if (match.start >= lastEnd) {
      nonOverlapping.push(match)
      lastEnd = match.end
    }
  }

  return nonOverlapping
}

interface Segment {
  text: string
  start: number
  end: number
}

function splitBySeparators(payload: string): Segment[] {
  const segments: Segment[] = []
  let current = ''
  let start = 0

  for (let i = 0; i < payload.length; i++) {
    const char = payload[i]
    if (char === '*' || char === '#') {
      if (current.length > 0) {
        segments.push({ text: current, start, end: i })
        current = ''
      }
      start = i + 1
    } else {
      current += char
    }
  }

  if (current.length > 0) {
    segments.push({ text: current, start, end: payload.length })
  }

  return segments
}
