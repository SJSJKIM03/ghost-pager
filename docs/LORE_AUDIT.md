# LORE AUDIT REPORT

Date: 2026-12-01  
Method: Automated audit of `shared/codebook/codebook.json` against `docs/LORE_SOURCES.md`. All 16 source URLs in the codebook were fetched once with mode "truncated". A code is "found" if its digit string appears explicitly in the fetched page text (e.g. `8282(빨리빨리)` counts).

---

## AUDIT TABLE

| code | source ids | reachable (per source) | code found on page (per source) | verdict |
|---|---|---|---|---|
| 8282 | encykorea-pager, khan-2004, koreatimes-2010 | ✓ ✓ ✓ | ✓ ✓ ✓ | verified |
| 1004 | encykorea-pager, inews24-2022, koreatimes-2026 | ✓ ✓ ✓ | ✓ ✓ ✓ | verified |
| 486 | inews24-2022, topstar-2020, kowiki-486 | ✓ ✓ ✓ | ✓ ✓ ✓ | verified |
| 7942 | khan-2004, mk-2023 | ✓ ✓ | ✓ ✓ | verified |
| 1010235 | khan-2004, joongang-1995, donga-2015 | ✓ ✓ ✓ | ✓ ✓ ✓ | verified |
| 38317 | khan-2004, joongang-1995, mk-2023 | ✓ ✓ ✓ | ✓ ✓ ✓ | verified |
| 1212 | khan-2004, koreatimes-2010 | ✓ ✓ | ✓ ✓ | verified |
| 337337 | khan-2004, mk-2023 | ✓ ✓ | ✓ ✓ | verified |
| 0179 | inews24-2022, joongang-1995 | ✓ ✓ | ✓ ✓ | verified |
| 017942 | esquire-2025 | ✓ | ✓ | verified |
| 17175 | inews24-2022 | ✓ | ✓ | verified |
| 1717 | dgmbc-2024 | ✓ | ✓ | verified |
| 827 | inews24-2022 | ✓ | ✓ | verified |
| 17171771 | joongang-1995, donga-2015, munhwa-2025 | ✓ ✓ ✓ | ✓ ✓ ✓ | verified |
| 177155400 | joongang-1995 | ✓ | ✓ | verified |
| 8255 | joongang-1995 | ✓ | ✓ | verified |
| 8253 | donga-2015 | ✓ | ✓ | verified |
| 1200 | joongang-1995 | ✓ | ✓ | verified |
| 0024 | joongang-1995 | ✓ | ✓ | verified |
| 0404 | topstar-2020, kyeonggi-2013 | ✓ ✓ | ✓ ✓ | verified |
| 4486 | esquire-2025 | ✓ | ✓ | verified |
| 584486 | munhwa-2025 | ✓ | ✓ | verified |
| 0027 | esquire-2025 | ✓ | ✓ | verified |
| 1254 | esquire-2025 | ✓ | ✓ | verified |
| 8578 | esquire-2025 | ✓ | ✓ | verified |
| 7676 | dgmbc-2024 | ✓ | ✓ | verified |
| 777 | esquire-2025 | ✓ | ✓ | verified |
| 0242 | newspim-2013, tvdaily-2013 | ✓ ✓ | ✓ ✓ | verified |
| 0000 | newspim-2013, tvdaily-2013 | ✓ ✓ | ✓ ✓ | verified |
| 045 | newspim-2013 | ✓ | ✓ | verified |
| 100 | newspim-2013, kyeonggi-2013 | ✓ ✓ | ✓ ✓ | verified |
| 2848 | newspim-2013 | ✓ | ✓ | verified |
| 7142 | tvdaily-2013 | ✓ | ✓ | verified |
| 11010 | topstar-2020 | ✓ | ✓ | verified |
| 9090 | topstar-2020 | ✓ | ✓ | verified |
| 505 | topstar-2020 | ✓ | ✓ | verified |
| 0909 | kyeonggi-2013 | ✓ | ✓ | verified |
| 100003 | kyeonggi-2013 | ✓ | ✓ | verified |

---

## SUMMARY

- **Entries verified** (at least one source reachable and code found): 38
- **Entries unreachable** (all sources unreachable): 0
- **Entries reachable but not confirmed**: 0
- **Entries with codebook changes**: 0

**No changes were made to `codebook.json`.** Every entry has at least one accessible source that explicitly mentions the digit code. All 38 codes are properly sourced per the rules.
