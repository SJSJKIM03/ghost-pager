/**
 * "Compose by feeling" (design: app/compose.ts; requirements 4.5, 4.6).
 * Pick a mood, get sourced codes for it; tapping one adds it to the message.
 */
import type { CodebookEntry, MoodTag } from '../shared/codebook/types.js'
import { entriesForMood, MOOD_LABELS, MOODS } from './codebook.js'

export function createCompose(opts: {
  moods: HTMLElement
  list: HTMLUListElement
  onPick: (entry: CodebookEntry) => void
}): void {
  let active: MoodTag | null = null

  const buttons = MOODS.filter((m) => entriesForMood(m).length > 0).map((mood) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'mood'
    b.textContent = MOOD_LABELS[mood]
    b.setAttribute('aria-pressed', 'false')
    b.addEventListener('click', () => select(active === mood ? null : mood))
    b.dataset.mood = mood
    return b
  })
  opts.moods.replaceChildren(...buttons)

  function select(mood: MoodTag | null): void {
    active = mood
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.mood === mood))
    if (!mood) {
      opts.list.replaceChildren()
      return
    }
    const items = entriesForMood(mood).map((entry) => {
      const li = document.createElement('li')
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'mood-code'
      const code = document.createElement('b')
      code.textContent = entry.code
      const text = document.createElement('span')
      text.append(entry.en, document.createElement('br'))
      const ko = document.createElement('small')
      ko.lang = 'ko'
      ko.textContent = entry.ko + (entry.status === 'folk' ? ' · unverified folk usage' : '')
      text.append(ko)
      btn.append(code, text)
      btn.setAttribute('aria-label', `Add ${entry.code}, ${entry.en}, to the message`)
      btn.addEventListener('click', () => opts.onPick(entry))
      li.append(btn)
      return li
    })
    opts.list.replaceChildren(...items)
  }
}
