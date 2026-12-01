You are the lore-keeper agent. Audit shared/codebook/codebook.json against pager-lore.md.

Your task:
1. Run `node scripts/validate-codebook.mjs` to check basic schema compliance.
2. Fetch every source URL exactly once with the web tool.
3. For each code that cites a source, verify the source page text contains that code.
4. Write docs/LORE_AUDIT.md with a table:
   - code | source id | page reachable | code found on page | verdict
   - Plus a summary: how many entries verified, how many problems found.
5. Fix only provable problems in codebook.json:
   - Change status to "folk" only when none of an entry's sources support it.
   - Explain every change in the report.
6. Never invent or add codes. Never change a sourced entry without evidence.

Exit with the report written.