/**
 * Codebook validation for Ghost Pager 8282.
 * Validates that the codebook JSON conforms to the schema.
 */

import type { Codebook } from './types.js'

/** Parses and validates an unknown value as a Codebook.
 * Throws an Error with a descriptive message on:
 *   - JSON schema violation (missing required fields, wrong types)
 *   - Duplicate entry codes
 *   - Any entry.sources id that is not a key in the top-level sources map
 * Returns the validated Codebook on success.
 */
export function validateCodebook(data: unknown): Codebook {
  if (typeof data !== 'object' || data === null) {
    throw new Error('Codebook must be an object')
  }

  const cb = data as Record<string, unknown>

  // Validate version
  if (typeof cb.version !== 'number') {
    throw new Error('Codebook.version must be a number')
  }

  // Validate updated
  if (typeof cb.updated !== 'string') {
    throw new Error('Codebook.updated must be a string')
  }

  // Validate sources
  if (typeof cb.sources !== 'object' || cb.sources === null) {
    throw new Error('Codebook.sources must be an object')
  }
  const sources = cb.sources as Record<string, unknown>
  for (const [id, source] of Object.entries(sources)) {
    if (typeof source !== 'object' || source === null) {
      throw new Error(`Codebook.sources["${id}"] must be an object`)
    }
    const s = source as Record<string, unknown>
    if (typeof s.title !== 'string') {
      throw new Error(`Codebook.sources["${id}"].title must be a string`)
    }
    if (typeof s.publisher !== 'string') {
      throw new Error(`Codebook.sources["${id}"].publisher must be a string`)
    }
    if (typeof s.url !== 'string') {
      throw new Error(`Codebook.sources["${id}"].url must be a string`)
    }
    if (typeof s.accessed !== 'string') {
      throw new Error(`Codebook.sources["${id}"].accessed must be a string`)
    }
  }

  // Validate entries
  if (!Array.isArray(cb.entries)) {
    throw new Error('Codebook.entries must be an array')
  }
  const entries = cb.entries as unknown[]

  // Check for duplicate codes
  const seenCodes = new Set<string>()
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (typeof entry !== 'object' || entry === null) {
      throw new Error(`Codebook.entries[${i}] must be an object`)
    }
    const e = entry as Record<string, unknown>

    if (typeof e.code !== 'string') {
      throw new Error(`Codebook.entries[${i}].code must be a string`)
    }

    // Check for duplicate codes
    if (seenCodes.has(e.code)) {
      throw new Error(`Duplicate code found: "${e.code}"`)
    }
    seenCodes.add(e.code)

    if (typeof e.ko !== 'string') {
      throw new Error(`Codebook.entries[${i}].ko must be a string`)
    }
    if (typeof e.en !== 'string') {
      throw new Error(`Codebook.entries[${i}].en must be a string`)
    }

    if (!['sound', 'strokes', 'shape', 'mixed'].includes(e.mechanism as string)) {
      throw new Error(`Codebook.entries[${i}].mechanism must be one of: sound, strokes, shape, mixed`)
    }

    if (typeof e.why !== 'object' || e.why === null) {
      throw new Error(`Codebook.entries[${i}].why must be an object`)
    }
    const why = e.why as Record<string, unknown>
    if (typeof why.en !== 'string') {
      throw new Error(`Codebook.entries[${i}].why.en must be a string`)
    }
    if (typeof why.ko !== 'string') {
      throw new Error(`Codebook.entries[${i}].why.ko must be a string`)
    }

    if (!Array.isArray(e.moods)) {
      throw new Error(`Codebook.entries[${i}].moods must be an array`)
    }
    const validMoods = new Set([
      'love', 'miss', 'hurry', 'urgent', 'come', 'onmyway',
      'friends', 'cheer', 'luck', 'fun', 'busy', 'angry', 'goodbye', 'thanks'
    ])
    for (let j = 0; j < e.moods.length; j++) {
      if (!validMoods.has(e.moods[j] as string)) {
        throw new Error(`Codebook.entries[${i}].moods[${j}] must be a valid mood tag`)
      }
    }

    if (e.status !== 'sourced' && e.status !== 'folk') {
      throw new Error(`Codebook.entries[${i}].status must be 'sourced' or 'folk'`)
    }

    if (!Array.isArray(e.sources)) {
      throw new Error(`Codebook.entries[${i}].sources must be an array`)
    }
    // Validate source ids
    for (let j = 0; j < e.sources.length; j++) {
      const sourceId = e.sources[j]
      if (typeof sourceId !== 'string') {
        throw new Error(`Codebook.entries[${i}].sources[${j}] must be a string`)
      }
      // Own keys only: `in` also sees Object.prototype, so fast-check's generated source id
      // "valueOf" was accepted as a known source (Property 15 counterexample, KIRO_LOG).
      if (!Object.hasOwn(sources, sourceId)) {
        throw new Error(`Codebook.entries[${i}].sources[${j}] references unknown source: "${sourceId}"`)
      }
    }

    if (e.note !== undefined && typeof e.note !== 'string') {
      throw new Error(`Codebook.entries[${i}].note must be a string`)
    }
  }

  return data as Codebook
}
