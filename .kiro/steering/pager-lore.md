---
inclusion: fileMatch
fileMatchPattern: ["shared/codebook/**", "docs/LORE_SOURCES.md"]
---

# Ghost Pager 8282 — Pager Lore

## Codebook Rules (non-negotiable)

- Every entry **must** have at least one `sources` item with a real URL (news article, encyclopedia, museum, or archive), **or** `status: "folk"` with a visible "unverified folk usage" label in the UI.
- **Never invent codes.** If a code cannot be sourced, omit it or mark it `folk`.
- Meanings are **bilingual**: English (`en`) and Korean (`ko`).
- Every entry must explain the **mechanism** — how the digits produce the meaning (digit sound-alikes in Korean, stroke counts of Hangul/Hanja, visual shapes, or a combination).
- Every entry must carry **mood tags** so the "compose by feeling" feature can suggest codes.

---

## Mechanism Types

| Value | Meaning |
|---|---|
| `"sound"` | Digits sound like syllables when read aloud in Korean (e.g. 8282 → 빨리빨리) |
| `"strokes"` | Digit value maps to stroke count of a Hangul or Hanja character |
| `"shape"` | Digit's visual shape resembles a character or symbol |
| `"mixed"` | More than one of the above in the same code |

---

## JSON Schema

`codebook.json` is normalized: sources are defined once in a top-level `sources` map and
entries refer to them by id (many codes share the same article).

```ts
{
  version: number,
  updated: string,                       // YYYY-MM-DD
  sources: {
    [id: string]: {                      // kebab-case id, e.g. "khan-2004"
      title:     string,
      publisher: string,                 // outlet + publication date when known
      url:       string,                 // must be a real, reachable URL
      accessed:  string                  // YYYY-MM-DD
    }
  },
  entries: Array<{
    code:      string,                   // digits, *, # only — e.g. "8282"
    ko:        string,                   // Korean meaning — e.g. "빨리빨리"
    en:        string,                   // English meaning — e.g. "Hurry up!"
    mechanism: "sound" | "strokes" | "shape" | "mixed",
    why: { en: string, ko: string },     // how the digits make the meaning
    moods:   string[],                   // e.g. ["hurry", "urgent"]
    status:  "sourced" | "folk",
    sources: string[],                   // ids from the top-level map; empty only when status === "folk"
    note?:   string                      // optional: caveats, disagreements (English)
  }>
}
```

Every id in an entry's `sources` must exist in the top-level map, codes must be unique, and
every source in the map should be used by at least one entry.

**The `note` field** (optional) holds English text for caveats or disagreements. Example: for code 486, the note might explain that by standard stroke order 랑 has 6 strokes, yet the code is explained as 4-8-6 by counting each straight segment of ㄹ.

---

## Mood Vocabulary

Use only these mood tags (they drive "compose by feeling"): `love`, `miss`, `hurry`, `urgent`,
`come`, `onmyway`, `friends`, `cheer`, `luck`, `fun`, `busy`, `angry`, `goodbye`, `thanks`.

---

## Source Quality Rules

Prefer sources in this order:

1. **Encyclopedia of Korean Culture** (encykorea.aks.ac.kr)
2. **National newspapers and broadcasters** (e.g. Yonhap, KBS, MBC)
3. **Museums and archives**

**Never acceptable as sole sources:** personal blogs, forums (Naver Cafe, DCinside), Q&A sites (Naver Knowledge iN). When a news article only quotes an anonymous "online community" list, state so in the `note` field.

**When `status` is `"folk"`:** `sources` may be an empty array, but the UI **must** display an "unverified folk usage" label alongside the entry. Do not silently treat folk entries as sourced.

---

## Why These Rules

The codebook is presented as a sourced cultural archive, not trivia. Invented or unsourced entries would mislead K-culture fans and undermine the product's claim to be historically grounded. Judges can and will click source links.
