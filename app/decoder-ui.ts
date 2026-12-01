/**
 * Decoder chips and the codebook entry sheet (design: app/decoder-ui.ts; requirements 4.1–4.4, 4.9).
 * All text is inserted with textContent / DOM APIs — never innerHTML — so codebook or page
 * content can never inject markup.
 */
import { decodeMessage, type Match } from '../shared/codebook/decoder.js'
import type { CodebookEntry } from '../shared/codebook/types.js'
import { codebook, entries } from './codebook.js'

const MECHANISM_LABEL: Record<CodebookEntry['mechanism'], string> = {
  sound: 'Sound-alike — the digits read aloud sound like the words',
  strokes: 'Stroke count — the digits count the strokes of the letters',
  shape: 'Shape — the digits look like the letters',
  mixed: 'Mixed — sound, strokes and shapes combined',
}

export function decode(payload: string): Match[] {
  return decodeMessage(payload, entries)
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (text !== undefined) node.textContent = text
  return node
}

/** Renders one chip per match; clicking a chip opens the entry sheet. */
export function renderChips(payload: string, onOpen: (entry: CodebookEntry) => void): HTMLElement | null {
  const matches = decode(payload)
  if (matches.length === 0) return null
  const wrap = el('div', 'chips')
  for (const m of matches) {
    const chip = el('button', `chip${m.entry.status === 'folk' ? ' folk' : ''}`)
    chip.type = 'button'
    chip.append(el('b', undefined, m.code), document.createTextNode(m.entry.en))
    chip.setAttribute('aria-label', `${m.code}: ${m.entry.en}. Open the codebook entry`)
    chip.addEventListener('click', () => onOpen(m.entry))
    wrap.append(chip)
  }
  return wrap
}

/** Short spoken summary of the decoded meanings, for the aria-live announcement. */
export function meaningsText(payload: string): string {
  return decode(payload)
    .map((m) => `${m.code} means ${m.entry.en}`)
    .join('; ')
}

export function createEntrySheet(dialog: HTMLDialogElement, body: HTMLElement, onUse: (code: string) => void) {
  function open(entry: CodebookEntry): void {
    body.replaceChildren()
    const code = el('p', 'sheet-code', entry.code)
    code.id = 'sheet-code'
    const ko = el('p', 'sheet-ko', entry.ko)
    ko.lang = 'ko'
    const en = el('p', 'sheet-en', entry.en)
    body.append(code, ko, en)

    if (entry.status === 'folk') {
      body.append(el('span', 'folk-label', 'Unverified folk usage'))
    }

    body.append(el('h3', undefined, 'Why these digits'))
    body.append(el('p', undefined, MECHANISM_LABEL[entry.mechanism]))
    body.append(el('p', undefined, entry.why.en))
    const whyKo = el('p', undefined, entry.why.ko)
    whyKo.lang = 'ko'
    body.append(whyKo)

    if (entry.note) {
      body.append(el('h3', undefined, 'Note'))
      body.append(el('p', 'note', entry.note))
    }

    if (entry.sources.length > 0) {
      body.append(el('h3', undefined, 'Sources'))
      const list = el('ul', 'sources')
      for (const id of entry.sources) {
        const src = codebook.sources[id]
        if (!src) continue
        const li = el('li')
        const a = el('a', undefined, src.title)
        a.href = src.url
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        li.append(a, document.createElement('br'), el('small', undefined, `${src.publisher} · accessed ${src.accessed}`))
        list.append(li)
      }
      body.append(list)
    }

    const actions = el('div', 'sheet-actions')
    const use = el('button', 'btn btn-accent', `Page someone ${entry.code}`)
    use.type = 'button'
    use.addEventListener('click', () => {
      dialog.close()
      onUse(entry.code)
    })
    actions.append(use)
    body.append(actions)

    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
  }
  return { open }
}
