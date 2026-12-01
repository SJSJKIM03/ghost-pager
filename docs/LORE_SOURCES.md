# Lore sources

Ghost Pager's codebook ([`shared/codebook/codebook.json`](../shared/codebook/codebook.json))
is a small, sourced archive of the number language Koreans invented for pagers (삐삐) in the
1990s. Rules (also in [`.kiro/steering/pager-lore.md`](../.kiro/steering/pager-lore.md)):
every code needs at least one source from an encyclopedia, a newspaper/broadcaster, a museum
or an archive; blogs, forums and Q&A sites never count; codes we could not source were left
out (there are many more in circulation). All sources were accessed on 2026-12-01.

## How the list was built

1. Searched Korean and English news archives and the Encyclopedia of Korean Culture for
   "삐삐 암호 / 삐삐 숫자 / pager codes".
2. Kept only codes that a qualifying source states explicitly, with the meaning the source
   gives. The "why" explanations restate the source's reading; where a source gives only the
   meaning, the entry's `note` says so.
3. Codes that appear only in an "online community list" quoted by a news article are kept
   but flagged in `note`.
4. The Kiro `lore-keeper` agent re-checked every entry against the schema and fetched every
   source URL to confirm the page mentions the code (see `docs/KIRO_LOG.md`).

## Historical facts used in the app and the pitch

| Fact | Source |
|---|---|
| Korea's paging service started in Seoul on 15 Dec 1982. | Encyclopedia of Korean Culture, "무선호출기" — https://encykorea.aks.ac.kr/Article/E0019085 |
| Subscribers peaked in 1997 at about 15.2 million, roughly one in three people. | Yonhap, 2008-08-14 — https://www.yna.co.kr/view/AKR20080814059700002 ; Electronic Times, 1998-01-12 — https://www.etnews.com/199801120029 |
| The national paging prefix **012** dates from 1991; regional rivals used 015. | iNews24, 2022-02-12 — https://www.inews24.com/view/1446756 |
| After cheap mobile phones arrived, subscribers fell to 9.18 M (1998), 3.03 M (1999) and 0.45 M (2000). | Kyunghyang Shinmun, 2004-03-07 — https://www.khan.co.kr/article/200403071603191 |
| The last nationwide 012 operator, Real Telecom, shut down in 2009. | iNews24, 2022-02-12 (above); The Korea Times, 2010-07-14 — https://www.koreatimes.co.kr/business/companies/20100714/diehard-pagers-giving-final-beep |
| In 1994, "8282 1004" (hurry, angel) sent lovers running to phone booths. | JoongAng Ilbo, "[지난 신문 보기-1995년 7월 1일 9면]" — https://www.joongang.co.kr/article/15263884 |

## Code sources

| id | Source | Codes it supports |
|---|---|---|
| encykorea-pager | Encyclopedia of Korean Culture, "무선호출기" | 8282, 1004 |
| khan-2004 | Kyunghyang Shinmun, 2004-03-07 | 8282, 7942, 337337, 1010235, 38317, 1212 |
| joongang-1995 | JoongAng Ilbo, retrospective on the 1995-07-01 paper | 1010235, 38317, 0179, 17171771, 177155400, 8255, 1200, 0024 |
| inews24-2022 | iNews24, 2022-02-12 | 1004, 486, 0179, 17175, 827 |
| donga-2015 | Dong-A Ilbo, 2015-08-01 | 1010235, 17171771, 8253 |
| mk-2023 | Maeil Business Newspaper, 2023-10-08 | 7942, 337337, 38317 |
| esquire-2025 | Esquire Korea, 2025-11-19 | 017942, 4486, 0027, 1254, 8578, 777 |
| munhwa-2025 | Munhwa Ilbo, 2025-10-14 | 17171771, 584486 |
| newspim-2013 | Newspim, 2013-01-24 (quotes an online-community list) | 0242, 0000, 045, 100, 2848 |
| tvdaily-2013 | TV Daily, 2013-01-22 (quotes an online-community list) | 0242, 0000, 7142 |
| kyeonggi-2013 | Kyeonggi Ilbo, 2013-01-24 (quotes an online-community list) | 0404, 100, 0909, 100003 |
| dgmbc-2024 | Daegu MBC, 2024-11-27 | 1717, 7676 |
| topstar-2020 | TopStarNews on KBS2 "옥탑방의 문제아들", 2020-12-22 | 486, 0404, 11010, 9090, 505 |
| koreatimes-2010 | The Korea Times, 2010-07-14 | 8282, 1212 |
| koreatimes-2026 | The Korea Times, 2026-07-11 | 1004 |
| kowiki-486 | Korean Wikipedia, "고백하기 좋은 날" | 486 (and the stroke-count caveat) |

## Known caveats

- **486**: explained everywhere as the stroke counts of 사(4)·랑(8)·해(6). By standard
  stroke order 랑 has 6 strokes; the 8 comes from counting every straight segment of ㄹ.
  Korean Wikipedia notes the discrepancy. We show the code with that note.
- **177155400 / 1177155400**: JoongAng gives the nine-digit form; a 2020 KBS2 quiz used a
  ten-digit variant. We list the nine-digit form and mention the variant.
- **045 / 054**: two newspapers quoting the same community list disagree; we list 045.
- Codes were regional and generational; the same digits could mean different things to
  different groups. The codebook records what the sources say, not a single standard.
