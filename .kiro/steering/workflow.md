---
inclusion: always
---

# Ghost Pager 8282 — Workflow Rules

Every agent working on this project follows these rules:

1. **Scope discipline** — Implement only the task you were asked to do. Do not add features, abstractions, or defensive code beyond what the task requires.

2. **Task tracking** — When a task from `.kiro/specs/ghost-pager/tasks.md` is complete and verified, tick its checkbox. Do not leave tasks unchecked.

3. **Verification before finish** — Before finishing any task, run:
   - `npm run typecheck` — must exit clean
   - `npm test` — must pass

4. **No touching these** — Never edit:
   - `docs/KIRO_LOG.md` (human-maintained)
   - Deployment files outside the repo
   - Secrets or `.env` files
   - `.gitignore` entries for `.kiro/` — never add `.kiro` or anything under it to `.gitignore`
     (the `.kiro/` folder is part of the submission). Editing `.kiro/specs/**/tasks.md`
     checkboxes is expected; changing steering, requirements or design needs an explicit ask.

5. **Keep diffs small and focused** — One task per commit/PR. Do not bundle unrelated changes.

6. **Flag spec issues** — If a requirement looks wrong, unclear, or impossible, say so in your final answer instead of silently changing the spec.