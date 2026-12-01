---
inclusion: always
---

# Ghost Pager 8282 — Structure

## Folder Layout

```
ghost-pager/
├── app/               # Frontend (Vite + vanilla TypeScript + plain CSS)
├── server/            # Backend (Fastify 5, node:sqlite)
├── shared/            # Pure TypeScript shared by app and server
│   ├── codec/         # Pager number and message encode/decode
│   ├── validation/    # Input validation (digits-only, length, format)
│   ├── codebook/      # Codebook loader and decoder logic
│   │   └── codebook.json   # Authoritative codebook data
│   ├── rate-limit/    # Rate-limit math (pure functions)
│   └── ...            # Other pure shared utilities
├── e2e/               # Playwright end-to-end tests
├── scripts/           # One-off dev/build/migration scripts
├── docs/              # Product brief, lore sources, ADRs
└── .kiro/             # Kiro steering, specs, hooks
```

---

## Dependency Rule

- `app/` and `server/` **may** import from `shared/`.
- `shared/` **must not** import from `app/` or `server/`.
- `shared/` **must not** use DOM APIs or Node-only APIs (why: shared code runs in both environments; keeping it pure also makes property-testing straightforward).

---

## Where Tests Live

- Unit and property tests live **next to the code they test** (colocated), e.g. `shared/codec/codec.test.ts` and `shared/codec/codec.property.test.ts`.
- E2E tests live in `e2e/`.
- Server integration tests live in `server/` next to the route or service they test.

---

## Naming Conventions

| Thing | Convention | Example |
|---|---|---|
| TypeScript files | `kebab-case.ts` | `rate-limit.ts` |
| Test files | same name + `.test.ts` | `rate-limit.test.ts` |
| Property test files | same name + `.property.test.ts` | `rate-limit.property.test.ts` |
| Directories | `kebab-case` | `rate-limit/` |
| Exported types / interfaces | `PascalCase` | `CodebookEntry` |
| Exported functions | `camelCase` | `decodeMessage` |
| CSS custom properties | `--ghost-*` prefix | `--ghost-phosphor` |
| `localStorage` keys | `ghost-pager:slot{N}:*` | `ghost-pager:slot1:token` |

---

## Codebook Location

`shared/codebook/codebook.json` is the single source of truth for all pager codes. The decoder logic in `shared/codebook/` reads this file. Neither `app/` nor `server/` may contain a copy; both import through the shared module.

---

## Module Format

All TypeScript is compiled to and imported as ES modules (`.js` extensions in import paths, `"type": "module"` in `package.json`). No CommonJS.
