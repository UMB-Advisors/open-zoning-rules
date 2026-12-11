# Site review fixes: failing-first evidence, v0.1.0

**TL;DR**
- The review step of build plan v0.4.1 (section 4) confirmed findings from Claude, Codex and Gemini on the integrated `feat/zoning-site` head `186d686`. Duplicates were merged, one fix each.
- Every fix has a test that was run against the unfixed code and failed (red), then passed after the fix (green). The output below is the vitest output, trimmed to the result lines.
- Red and green runs used pnpm 9.15.9 on Node 26.8.2, the shell default. The final gate ran on Node 22 through `mise exec node@22` (section "Final gate").
- Tests: `tests/review.test.ts` (loader, components, pages, endpoints), `tests/check-dist.test.ts` (whole-site check fixtures), `tests/release-version.test.ts` (one release version) and `tests/gen-slugs.test.ts` (district redirects).


## 1. addMonths overflows instead of clamping (release.ts:178)

Test: `review.test.ts` "2024-02-29 plus 12 months is 2025-02-28". Fix: clamp the day to the month end, as `gates.py` `add_months` does.

red, `pnpm exec vitest run tests/review.test.ts -t "2024-02-29 plus 12"`:

```
   × addMonths clamps to month end, as pipeline/ozr/gates.py add_months does > 2024-02-29 plus 12 months is 2025-02-28, and 2024-01-31 plus 1 month is 2024-02-29 6ms
     → expected '2025-03-01' to be '2025-02-28' // Object.is equality
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > addMonths clamps to month end, as pipeline/ozr/gates.py add_months does > 2024-02-29 plus 12 months is 2025-02-28, and 2024-01-31 plus 1 month is 2024-02-29
AssertionError: expected '2025-03-01' to be '2025-02-28' // Object.is equality
Expected: "2025-02-28"
Received: "2025-03-01"
 Test Files  1 failed (1)
      Tests  1 failed (1)
```

green, `pnpm exec vitest run tests/review.test.ts -t "2024-02-29 plus 12"`:

```
 ✓ tests/review.test.ts (1 test) 1ms
 Test Files  1 passed (1)
      Tests  1 passed (1)
```

## 2. "Only one reviewer model ran" is not what review=single means (release.ts:195, method.astro:90)

Test: `review.test.ts` "says so on the cell and on /method". `grade.py` sets `single` when only one reviewer label passed the gates and it agreed; both reviewers may have run. Fix: the cause and /method now say only one reviewer answer passed the checks.

red, `pnpm exec vitest run tests/review.test.ts -t "says so on the cell and on /method"`:

```
   × review=single means one reviewer answer passed the checks, not that one reviewer ran (grade.py:159) > says so on the cell and on /method 3ms
     → expected 'Only one reviewer model ran, so the a…' not to match /only one reviewer (model )?ran/i
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > review=single means one reviewer answer passed the checks, not that one reviewer ran (grade.py:159) > says so on the cell and on /method
AssertionError: expected 'Only one reviewer model ran, so the a…' not to match /only one reviewer (model )?ran/i
- Expected: 
+ Received: 
 Test Files  1 failed (1)
      Tests  1 failed | 1 skipped (2)
```

green, `pnpm exec vitest run tests/review.test.ts -t "says so on the cell and on /method"`:

```
 ✓ tests/review.test.ts (2 tests | 1 skipped) 29ms
 Test Files  1 passed (1)
      Tests  1 passed | 1 skipped (2)
```

## 3. Amendment dates and section read without a guard (Cell.astro:98)

Test: `review.test.ts` "Cell renders the amendment with no TypeError". Both fields are optional in `schema/amendment.schema.json`. Fix: the `Amendment` type marks them optional, so strict TypeScript flags every read; `Cell` and `machine.ts` guard them.

red, `pnpm exec vitest run tests/review.test.ts -t "Cell renders the amendment"`:

```
   × an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined" 8ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
TypeError: Cannot read properties of undefined (reading 'adopted')
 Test Files  1 failed (1)
      Tests  1 failed | 2 skipped (3)
```

green, `pnpm exec vitest run tests/review.test.ts -t "Cell renders the amendment"`:

```
 ✓ tests/review.test.ts (3 tests | 2 skipped) 13ms
 Test Files  1 passed (1)
      Tests  1 passed | 2 skipped (3)
```

## 4. Amendments and staleness diverge from pipeline/ozr/grade.py _pending (release.ts:191, 256, 270)

Two findings merged (Claude, and Codex with Gemini). Tests: `review.test.ts` describe "amendments follow pipeline/ozr/grade.py _pending". Fix: `amendmentTouches` honours `*` in use classes and districts; `isPendingAmendment` counts only a moratorium or pending text amendment that is not expired, wit [...]

red, `pnpm exec vitest run tests/review.test.ts -t "grade.py _pending"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch > matches the * wildcard in use_classes and districts 4ms
   × amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch > counts only moratoria and pending text amendments not expired, withdrawn or repealed 0ms
   × amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch > keeps the Stale label and its cause on a cell the release already marked stale, without a second drop 2ms
     → expected false to be true // Object.is equality
   × amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch > a countywide moratorium in force makes every cell it touches stale and shows on the cell; a withdrawn one does nothing 59ms
     → expected false to be true // Object.is equality
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch > matches the * wildcard in use_classes and districts
TypeError: (0 , amendmentTouches) is not a function
 FAIL  tests/review.test.ts > amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch > counts only moratoria and pending text amendments not expired, withdrawn or repealed
TypeError: (0 , isPendingAmendment) is not a function
 FAIL  tests/review.test.ts > amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch > keeps the Stale label and its cause on a cell the release already marked stale, without a second drop
AssertionError: expected false to be true // Object.is equality
- Expected
+ Received
 FAIL  tests/review.test.ts > amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch > a countywide moratorium in force makes every cell it touches stale and shows on the cell; a withdrawn one does nothing
AssertionError: expected false to be true // Object.is equality
- Expected
+ Received
 Test Files  1 failed (1)
      Tests  4 failed | 3 skipped (7)
```

green, `pnpm exec vitest run tests/review.test.ts -t "grade.py _pending"`:

```
 ✓ tests/review.test.ts (7 tests | 3 skipped) 166ms
 Test Files  1 passed (1)
      Tests  4 passed | 3 skipped (7)
```

## 5. /method reports every amendment record as pending ones (method.astro:99)

Test: `review.test.ts` "reports the pending count beside the sentence about pending records". v0.1.0 has 2 adopted text amendments and 0 pending records, and the page said 2. Fix: `releaseCounts().pendingAmendments` counts `isPendingAmendment` records; the copy says they show on the answers they tou [...]

red, `pnpm exec vitest run tests/review.test.ts -t "reports the pending count"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × /method counts pending amendments and moratoria, not every amendment record > reports the pending count beside the sentence about pending records 23ms
     → expected ' Method: how open-zoning-rules answer…' to contain 'Pending text amendments and moratoria…'
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > /method counts pending amendments and moratoria, not every amendment record > reports the pending count beside the sentence about pending records
AssertionError: expected ' Method: how open-zoning-rules answer…' to contain 'Pending text amendments and moratoria…'
Expected: "Pending text amendments and moratoria in force do not change an answer. They are kept as separate records (0 in this release)"
Received: " Method: how open-zoning-rules answers are made and graded{"@context":"https://schema.org","@type":"Organization","name":"UMB Advisors","url":"https://umbadvisors.com"}{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"ope [...]
 Test Files  1 failed (1)
      Tests  1 failed | 7 skipped (8)
```

green, `pnpm exec vitest run tests/review.test.ts -t "reports the pending count"`:

```
 ✓ tests/review.test.ts (8 tests | 7 skipped) 18ms
 Test Files  1 passed (1)
      Tests  1 passed | 7 skipped (8)
```

## 6. Cell drops the table key for a blank table cell (Cell.astro:18)

Test: `review.test.ts` "quotes the key for blank on /j/us-51107/d/r1#battery_storage". 357 of 704 cells are table evidence with symbol `""`. Fix: test the symbol against `undefined`, not truthiness.

red, `pnpm exec vitest run tests/review.test.ts -t "quotes the key for blank"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × Cell shows the table key for a blank table cell (symbol "") > quotes the key for blank on /j/us-51107/d/r1#battery_storage 18ms
     → expected undefined to be 'A blank cell indicates that the use i…' // Object.is equality
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > Cell shows the table key for a blank table cell (symbol "") > quotes the key for blank on /j/us-51107/d/r1#battery_storage
AssertionError: expected undefined to be 'A blank cell indicates that the use i…' // Object.is equality
- Expected: 
+ Received: 
 Test Files  1 failed (1)
      Tests  1 failed | 8 skipped (9)
```

green, `pnpm exec vitest run tests/review.test.ts -t "quotes the key for blank"`:

```
 ✓ tests/review.test.ts (9 tests | 8 skipped) 13ms
 Test Files  1 passed (1)
      Tests  1 passed | 8 skipped (9)
```

## 7. "Source date" shows the fetch date for 67 cells (Cell.astro:89, machine.ts)

Test: `review.test.ts` "Fauquier BP utility_generation shows date unknown". Spot-check: all 67 differing cells carry the `fetched_at` day (2026-10-10) where sources.json has `source_date` "unknown". Fix: `sourceDateOf(c)` reads the sources.json record, falling back to the cell date only when no record exists; `Cell` and `llms-full.txt` use it.

red, `pnpm exec vitest run tests/review.test.ts -t "Fauquier BP utility_generation"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × the source date comes from sources.json, never the fetch date a cell carries > Fauquier BP utility_generation shows "date unknown", as /source/us-51061-zo-art3 does 12ms
     → expected '2026-10-10' to be 'date unknown' // Object.is equality
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > the source date comes from sources.json, never the fetch date a cell carries > Fauquier BP utility_generation shows "date unknown", as /source/us-51061-zo-art3 does
AssertionError: expected '2026-10-10' to be 'date unknown' // Object.is equality
Expected: "date unknown"
Received: "2026-10-10"
 Test Files  1 failed (1)
      Tests  1 failed | 9 skipped (10)
```

green, `pnpm exec vitest run tests/review.test.ts -t "Fauquier BP utility_generation"`:

```
 ✓ tests/review.test.ts (10 tests | 9 skipped) 65ms
 Test Files  1 passed (1)
      Tests  1 passed | 9 skipped (10)
```

## 8. StateLayer full mode drops the rule setbacks (StateLayer.astro:40)

Test: `review.test.ts` "the Lake County cannabis pair page shows the 500 ft school setback". Fix: full mode shows setbacks under "The rule covers only this", at the conditions size, the place verbatim; /state drops its own setback rows so they are not shown twice.

red, `pnpm exec vitest run tests/review.test.ts -t "500 ft school setback"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × StateLayer full mode shows the rule setbacks > the Lake County cannabis pair page shows the 500 ft school setback of fl-cannabis_cultivation_processing 14ms
     → expected '§ State law, read first State sitings…' to contain '500 ft from real property of a public…'
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > StateLayer full mode shows the rule setbacks > the Lake County cannabis pair page shows the 500 ft school setback of fl-cannabis_cultivation_processing
AssertionError: expected '§ State law, read first State sitings…' to contain '500 ft from real property of a public…'
Expected: "500 ft from real property of a public or private elementary, middle or secondary school"
Received: "§ State law, read first State sitings. 381.986(11), F.S. (created by ch. 2017-232)State siting: for facilities the state rule covers, state law decides siting, not the local status below.Regulation of cultivation, processing, and delivery of marijuana by medical marijuana treatment center
 Test Files  1 failed (1)
      Tests  1 failed | 10 skipped (11)
```


green, `pnpm exec vitest run tests/review.test.ts -t "500 ft school setback"`:

```
 ✓ tests/review.test.ts (11 tests | 10 skipped) 29ms
 Test Files  1 passed (1)
      Tests  1 passed | 10 skipped (11)
```

## 9. A none_found state rule is shown as a settled negative without its conditions (j/[jid]/[use].astro:71, j/[jid]/index.astro:146)

Two findings merged (Claude on the Lake County pages, Codex on the Loudoun datacenter page). Tests: `review.test.ts` describe "a none_found state rule is shown with its conditions". Fix: the pair page shows the rule citation, quote, every condition and setback verbatim, and no longer says the local statuses are read as written; /j/<jid> lists each none_found rule with its conditions and a link to the full search on /state.

red, `pnpm exec vitest run tests/review.test.ts -t "none_found state rule"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12069/datacenter shows every condition of fl-datacenter 16ms
     → expected ' Datacenter / data processing zoning …' not to contain 'read as written'
   × a none_found state rule is shown with its conditions, never as a settled negative > /j/us-51107/datacenter shows every condition of va-datacenter 27ms
     → expected ' Datacenter / data processing zoning …' not to contain 'read as written'
   × a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12069 shows every none_found rule with its conditions 10ms
     → expected [ …(3) ] to include 'The 2026 law expressly preserves loca…'
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12069/datacenter shows every condition of fl-datacenter
 FAIL  tests/review.test.ts > a none_found state rule is shown with its conditions, never as a settled negative > /j/us-51107/datacenter shows every condition of va-datacenter
AssertionError: expected ' Datacenter / data processing zoning …' not to contain 'read as written'
Expected: "read as written"
Received: " Datacenter / data processing zoning in Lake County (unincorporated), FL{"@context":"https://schema.org","@type":"Organization","name":"UMB Advisors","url":"https://umbadvisors.com"}{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position"
 FAIL  tests/review.test.ts > a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12069 shows every none_found rule with its conditions
AssertionError: expected [ …(3) ] to include 'The 2026 law expressly preserves loca…'
 Test Files  1 failed (1)
      Tests  3 failed | 11 skipped (14)
```

green, `pnpm exec vitest run tests/review.test.ts -t "none_found state rule"`:

```
 ✓ tests/review.test.ts (14 tests | 11 skipped) 55ms
 Test Files  1 passed (1)
      Tests  3 passed | 11 skipped (14)
```

## 10. llms-full.txt drops the state rule narrowing, blank table cells and absence hits (machine.ts:91, 99)

Two findings merged (Claude, and Codex with Gemini). Tests: `review.test.ts` describe "llms-full.txt carries every published answer in full". Fix: each preempted entry carries `PREEMPTION_TEXT`, the rule conditions and setbacks; an entry under a none_found rule carries its search notes; a blank table cell keeps its row, column, blank symbol and key; absence entries keep their hits. Each release string stays on its own line, so check-dist still matches it verbatim.

red, `pnpm exec vitest run tests/review.test.ts -t "llms-full.txt carries"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × llms-full.txt carries every published answer in full, with the state rule narrowing > a GA lp_gas entry carries the preemption text and every condition of ga-lp_gas 17ms
     → expected '\n### Heavy Industrial District (HI):…' to contain 'Local ban preempted: for facilities t…'
   × llms-full.txt carries every published answer in full, with the state rule narrowing > an entry under a none_found rule carries the rule conditions 5ms
     → expected '\n### Agriculture (A10): Datacenter /…' to contain 'Procedural only: for a new high energ…'
   × llms-full.txt carries every published answer in full, with the state rule narrowing > a blank table cell keeps its row, column, blank symbol and table key 3ms
     → expected '\n### Single Family Residential-1 (R1…' to contain 'Table: row "Energy Storage, Utility S…'
   × llms-full.txt carries every published answer in full, with the state rule narrowing > an absence entry keeps its search-term hits, explained 3ms
     → expected '\n### Historic Commercial (HC1): Batt…' to contain 'Service Station definition: retail au…'
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 4 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > llms-full.txt carries every published answer in full, with the state rule narrowing > a GA lp_gas entry carries the preemption text and every condition of ga-lp_gas
AssertionError: expected '\n### Heavy Industrial District (HI):…' to contain 'Local ban preempted: for facilities t…'
- Expected
+ Received
 FAIL  tests/review.test.ts > llms-full.txt carries every published answer in full, with the state rule narrowing > an entry under a none_found rule carries the rule conditions
AssertionError: expected '\n### Agriculture (A10): Datacenter /…' to contain 'Procedural only: for a new high energ…'
- Expected
+ Received
 FAIL  tests/review.test.ts > llms-full.txt carries every published answer in full, with the state rule narrowing > a blank table cell keeps its row, column, blank symbol and table key
AssertionError: expected '\n### Single Family Residential-1 (R1…' to contain 'Table: row "Energy Storage, Utility S…'
- Expected
+ Received
 FAIL  tests/review.test.ts > llms-full.txt carries every published answer in full, with the state rule narrowing > an absence entry keeps its search-term hits, explained
AssertionError: expected '\n### Historic Commercial (HC1): Batt…' to contain 'Service Station definition: retail au…'
- Expected
```

green, `pnpm exec vitest run tests/review.test.ts -t "llms-full.txt carries"`:

```
 ✓ tests/review.test.ts (18 tests | 14 skipped) 33ms
 Test Files  1 passed (1)
      Tests  4 passed | 14 skipped (18)
```

## 11. Preempted local bans counted as plain "Prohibited" (use/[use].astro:65, j/[jid]/[use].astro:51)

Tests: `review.test.ts` describe "a count of preempted local bans is never a plain prohibited". Fix: the /use counts table gets a "State law, read first" column of linked rule tags before the status counts, and every count that includes entries under a state rule carries a section mark and "n under a state rule"; the /use and pair-page tallies give the state rule count before the statuses.

red, `pnpm exec vitest run tests/review.test.ts -t "never a plain"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × a count of preempted local bans is never a plain "prohibited" > /use/battery_storage puts the state rule before the Loudoun counts and marks the preempted ones 44ms
     → expected ' Loudoun County, VA 010240 23 15 ' to match /Local ban preempted/
   × a count of preempted local bans is never a plain "prohibited" > /j/us-51107/battery_storage gives the state rule count before the status tally 22ms
     → expected ' 34 published district entries 10 Con…' to match /under a state rule/
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > a count of preempted local bans is never a plain "prohibited" > /use/battery_storage puts the state rule before the Loudoun counts and marks the preempted ones
AssertionError: expected ' Loudoun County, VA 010240 23 15 ' to match /Local ban preempted/
- Expected: 
+ Received: 
 FAIL  tests/review.test.ts > a count of preempted local bans is never a plain "prohibited" > /j/us-51107/battery_storage gives the state rule count before the status tally
AssertionError: expected ' 34 published district entries 10 Con…' to match /under a state rule/
- Expected: 
+ Received: 
 Test Files  1 failed (1)
      Tests  2 failed | 18 skipped (20)
```

green, `pnpm exec vitest run tests/review.test.ts -t "never a plain"`:

```
 ✓ tests/review.test.ts (20 tests | 18 skipped) 59ms
 Test Files  1 passed (1)
      Tests  2 passed | 18 skipped (20)
```

## 12. Table evidence presented as the code verbatim (index.astro:64, method.astro:83)

Test: `review.test.ts` "the home How to read an answer and /method describe a table row as the extractor read it". `gates.py` `_table_label_errors` checks the row label and column header against the source, not the joined row. Fix: the home step and /method say so.

red, `pnpm exec vitest run tests/review.test.ts -t "describe a table row"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × table evidence is not presented as the code verbatim > the home "How to read an answer" and /method describe a table row as the extractor read it 17ms
     → expected ' open-zoning-rules: what local zoning…' not to contain 'exactly as it reads in the code'
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > table evidence is not presented as the code verbatim > the home "How to read an answer" and /method describe a table row as the extractor read it
AssertionError: expected ' open-zoning-rules: what local zoning…' not to contain 'exactly as it reads in the code'
Expected: "exactly as it reads in the code"
Received: " open-zoning-rules: what local zoning says about industrial uses{"@context":"https://schema.org","@type":"Organization","name":"UMB Advisors","url":"https://umbadvisors.com"} Skip to content open-zoning-rules Open zoning data Places and uses Release 0.1.0 About Method Free, open data · re
 Test Files  1 failed (1)
      Tests  1 failed | 20 skipped (21)
```

green, `pnpm exec vitest run tests/review.test.ts -t "describe a table row"`:

```
 ✓ tests/review.test.ts (21 tests | 20 skipped) 24ms
 Test Files  1 passed (1)
      Tests  1 passed | 20 skipped (21)
```

## 13. Raw withheld gate ids in page copy and attributes (releases/[version].astro:57, method.astro:139)

Test: `review.test.ts` "/releases/0.1.0 and /method say why in words, with no gate id". Fix: `withheldShort(gate)` gives each reason in words for the counts list; /method drops `data-withheld-gate`, and the lane C test now finds each reason by its text.

red, `pnpm exec vitest run tests/review.test.ts -t "raw withheld gate"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × raw withheld gate ids never reach page copy or attributes > /releases/0.1.0 and /method say why in words, with no gate id 16ms
     → expected ' Release 0.1.0: open-zoning-rules{"@c…' not to match /held back at extraction\b/
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > raw withheld gate ids never reach page copy or attributes > /releases/0.1.0 and /method say why in words, with no gate id
AssertionError: expected ' Release 0.1.0: open-zoning-rules{"@c…' not to match /held back at extraction\b/
- Expected: 
+ Received: 
 Test Files  1 failed (1)
      Tests  1 failed | 21 skipped (22)
```

green, `pnpm exec vitest run tests/review.test.ts -t "raw withheld gate"`:

```
 ✓ tests/review.test.ts (22 tests | 21 skipped) 23ms
 Test Files  1 passed (1)
      Tests  1 passed | 21 skipped (22)
```

## 14. Release version read three ways; script path left URL-encoded (release-dir.mjs:14, release.ts:85, facts.ts, ai.astro, 404.astro)

Tests: `release-version.test.ts` (config mocked to version 9.9.9, release from `OZR_RELEASE_DIR`). Fix: `releaseDir` reads `RELEASE_VERSION` from the environment as the scripts do; every download and release link takes the loaded manifest version; `releaseDirFromEnv` uses `fileURLToPath`, so a path with a space resolves. The red run stopped at the first `facts.ts` assertion, so the `/ai` and 404 assertions in the same test were only ever seen green.

red, `pnpm exec vitest run tests/release-version.test.ts -t "one release version"`:

```
   × one release version everywhere > release.ts reads RELEASE_VERSION from the environment, as copy-release and check-dist do 20ms
     → expected '/home/bob/code/umb-advisors/open-zoni…' to match /releases[\\/]v0\.2\.0$/]v0\.2\.0$
   × one release version everywhere > download and release links follow the loaded manifest, not the pinned config value 62ms
     → expected '/downloads/v9.9.9/manifest.json' to be '/downloads/v0.1.0/manifest.json' // Object.is equality
   × one release version everywhere > releaseDirFromEnv decodes a checkout path with a space 18ms
     → expected '/home/bob/code/.tmp/ozr%204n1hwk/a%20…' to be '/home/bob/code/.tmp/ozr 4n1hwk/a b/re…' // Object.is equality
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/release-version.test.ts > one release version everywhere > release.ts reads RELEASE_VERSION from the environment, as copy-release and check-dist do
AssertionError: expected '/home/bob/code/umb-advisors/open-zoni…' to match /releases[\\/]v0\.2\.0$/]v0\.2\.0$
- Expected: 
+ Received: 
 FAIL  tests/release-version.test.ts > one release version everywhere > download and release links follow the loaded manifest, not the pinned config value
AssertionError: expected '/downloads/v9.9.9/manifest.json' to be '/downloads/v0.1.0/manifest.json' // Object.is equality
Expected: "/downloads/v0.1.0/manifest.json"
Received: "/downloads/v9.9.9/manifest.json"
 FAIL  tests/release-version.test.ts > one release version everywhere > releaseDirFromEnv decodes a checkout path with a space
AssertionError: expected '/home/bob/code/.tmp/ozr%204n1hwk/a%20…' to be '/home/bob/code/.tmp/ozr 4n1hwk/a b/re…' // Object.is equality
Expected: "/home/bob/code/.tmp/ozr 4n1hwk/a b/releases/v0.1.0"
Received: "/home/bob/code/.tmp/ozr%204n1hwk/a%20b/releases/v0.1.0"
 Test Files  1 failed (1)
      Tests  3 failed (3)
```

green, `pnpm exec vitest run tests/release-version.test.ts -t "one release version"`:

```
 ✓ tests/release-version.test.ts (3 tests) 181ms
 Test Files  1 passed (1)
      Tests  3 passed (3)
```

## 15. check-dist skips attributes and JSON-LD when scanning for banned words (check-dist.mjs:164)

Tests: `check-dist.test.ts` describe "review: banned words in attributes and JSON-LD". Fix: prose attributes (title, aria-label, alt, content and the like; never URLs, ids, classes or data-*) and JSON-LD strings are scanned, with every verbatim release string removed from JSON-LD first, as the `.txt` scan does.

red, `pnpm exec vitest run tests/check-dist.test.ts -t "review: banned words"`:

```
   × review: banned words in attributes and JSON-LD > fails on "legal advice" or "determination" in a title, aria-label or alt 11ms
     → title: expected [] to deeply equal [ 'banned-words' ]
   × review: banned words in attributes and JSON-LD > fails on site-written JSON-LD, and passes a verbatim release string inside it 3ms
     → expected [] to deeply equal [ 'banned-words' ]
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/check-dist.test.ts > review: banned words in attributes and JSON-LD > fails on "legal advice" or "determination" in a title, aria-label or alt
AssertionError: title: expected [] to deeply equal [ 'banned-words' ]
- Expected
+ Received
 FAIL  tests/check-dist.test.ts > review: banned words in attributes and JSON-LD > fails on site-written JSON-LD, and passes a verbatim release string inside it
AssertionError: expected [] to deeply equal [ 'banned-words' ]
- Expected
+ Received
 Test Files  1 failed (1)
      Tests  2 failed | 23 skipped (25)
```


green, `pnpm exec vitest run tests/check-dist.test.ts -t "review: banned words"`:

```
 ✓ tests/check-dist.test.ts (25 tests | 23 skipped) 19ms
 Test Files  1 passed (1)
      Tests  2 passed | 23 skipped (25)
```

The widened scan passes on the real build: `pnpm build` ends with `check-dist: every check passed`.

## 16. check-dist coverage collapses duplicate release rows (check-dist.mjs:92)

Test: `check-dist.test.ts` "fails when cells.json holds one key twice". Fix: a key seen twice in `cells.json` fails coverage, so the count equals `release.cells.length` with no duplicates.

red, `pnpm exec vitest run tests/check-dist.test.ts -t "holds one key twice"`:

```
   × review: coverage counts duplicate release rows > fails when cells.json holds one key twice, even when the pages repeat it to match 10ms
     → expected [] to include 'coverage'
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/check-dist.test.ts > review: coverage counts duplicate release rows > fails when cells.json holds one key twice, even when the pages repeat it to match
AssertionError: expected [] to include 'coverage'
 Test Files  1 failed (1)
      Tests  1 failed | 25 skipped (26)
```

green, `pnpm exec vitest run tests/check-dist.test.ts -t "holds one key twice"`:

```
 ✓ tests/check-dist.test.ts (26 tests | 25 skipped) 7ms
 Test Files  1 passed (1)
      Tests  1 passed | 25 skipped (26)
```

## 17. The reliance check counts a notice hidden in a script (check-dist.mjs:127)

Test: `check-dist.test.ts` "fails when the only copy of the notice is inside a script". Fix: the reliance check reads the page text with script, style and template elements removed.

red, `pnpm exec vitest run tests/check-dist.test.ts -t "only copy of the notice"`:

```
   × review: the reliance notice must be visible text > fails when the only copy of the notice is inside a script 10ms
     → expected [] to deeply equal [ 'reliance' ]
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/check-dist.test.ts > review: the reliance notice must be visible text > fails when the only copy of the notice is inside a script
AssertionError: expected [] to deeply equal [ 'reliance' ]
- Expected
+ Received
 Test Files  1 failed (1)
      Tests  1 failed | 26 skipped (27)
```

green, `pnpm exec vitest run tests/check-dist.test.ts -t "only copy of the notice"`:

```
 ✓ tests/check-dist.test.ts (27 tests | 26 skipped) 8ms
 Test Files  1 passed (1)
      Tests  1 passed | 26 skipped (27)
```

## 18. Denylist misses a trailing FQDN dot and URLs followed by punctuation (check-dist.mjs:83, 181)

Tests: `check-dist.test.ts` describe "review: denylist normalises hosts as contamination.py does". Fix: hosts are lowercased with trailing dots stripped, and URLs in text files drop trailing `.,;:!?)]}`, as `contamination.py` does.

red, `pnpm exec vitest run tests/check-dist.test.ts -t "review: denylist"`:

```
   × review: denylist normalises hosts as contamination.py does > fails on a trailing FQDN dot in an href 11ms
     → expected [] to deeply equal [ 'denylist' ]
   × review: denylist normalises hosts as contamination.py does > fails on a URL followed by punctuation in a text file 4ms
     → expected [] to have a length of 2 but got +0
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/check-dist.test.ts > review: denylist normalises hosts as contamination.py does > fails on a trailing FQDN dot in an href
AssertionError: expected [] to deeply equal [ 'denylist' ]
- Expected
+ Received
 FAIL  tests/check-dist.test.ts > review: denylist normalises hosts as contamination.py does > fails on a URL followed by punctuation in a text file
AssertionError: expected [] to have a length of 2 but got +0
- Expected
+ Received
 Test Files  1 failed (1)
      Tests  2 failed | 27 skipped (29)
```

green, `pnpm exec vitest run tests/check-dist.test.ts -t "review: denylist"`:

```
 ✓ tests/check-dist.test.ts (29 tests | 27 skipped) 12ms
 Test Files  1 passed (1)
      Tests  2 passed | 27 skipped (29)
```

## 19. A renamed district code breaks its URL with no redirect (gen-slugs.mjs:16)

Tests: `gen-slugs.test.ts` (6 tests) and `check-dist.test.ts` "fails on a _redirects target with no page". Fix: `genSlugs` fails on a code that has left the release until its old slug is recorded in `src/data/slug-redirects.json` (a district code, or null for the jurisdiction page), keeps recorded redirects, never reissues a retired slug, and writes `public/_redirects`, which Workers static assets serve (wrangler parses `_redirects` from the assets directory). check-dist resolves every redirect target. v0.1.0 has no retired code, so the file holds only its header.

red, `pnpm exec vitest run tests/gen-slugs.test.ts -t "gen-slugs keeps"`:

```
   × gen-slugs keeps old district URLs working > fails on a renamed code until its redirect is recorded 4ms
     → expected [Function] to throw error matching /us-1.*PIT 1.*pit-1.*slug-redirects\.j…/ but got '(0 , genSlugs) …'
   × gen-slugs keeps old district URLs working > redirects the old slug to the renamed district, and a removed one to its jurisdiction 0ms
   × gen-slugs keeps old district URLs working > keeps redirects recorded in an earlier release after the old map has dropped the code 0ms
   × gen-slugs keeps old district URLs working > never reissues a retired slug to a new district 0ms
     → expected [Function] to throw error matching /retired/ but got '(0 , genSlugs) …'
   × gen-slugs keeps old district URLs working > fails on a redirect to a district code that does not exist 0ms
     → expected [Function] to throw error matching /PIT-9/ but got '(0 , genSlugs) …'
   × gen-slugs keeps old district URLs working > the committed slugs.json and public/_redirects are what the generator makes from the pinned release 1ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/gen-slugs.test.ts > gen-slugs keeps old district URLs working > fails on a renamed code until its redirect is recorded
AssertionError: expected [Function] to throw error matching /us-1.*PIT 1.*pit-1.*slug-redirects\.j…/ but got '(0 , genSlugs) …'
- Expected: 
+ Received: 
 FAIL  tests/gen-slugs.test.ts > gen-slugs keeps old district URLs working > redirects the old slug to the renamed district, and a removed one to its jurisdiction
TypeError: (0 , genSlugs) is not a function
 FAIL  tests/gen-slugs.test.ts > gen-slugs keeps old district URLs working > keeps redirects recorded in an earlier release after the old map has dropped the code
TypeError: (0 , genSlugs) is not a function
 FAIL  tests/gen-slugs.test.ts > gen-slugs keeps old district URLs working > never reissues a retired slug to a new district
AssertionError: expected [Function] to throw error matching /retired/ but got '(0 , genSlugs) …'
- Expected: 
+ Received: 
 FAIL  tests/gen-slugs.test.ts > gen-slugs keeps old district URLs working > fails on a redirect to a district code that does not exist
AssertionError: expected [Function] to throw error matching /PIT-9/ but got '(0 , genSlugs) …'
- Expected: 
```

green, `pnpm exec vitest run tests/gen-slugs.test.ts -t "gen-slugs keeps"`:

```
 ✓ tests/gen-slugs.test.ts (6 tests) 7ms
 Test Files  1 passed (1)
      Tests  6 passed (6)
```

red, `pnpm exec vitest run tests/check-dist.test.ts -t "district redirects resolve"`:

```
   × review: district redirects resolve > fails on a _redirects target with no page, and passes one that resolves 12ms
     → expected [] to deeply equal [ 'links' ]
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/check-dist.test.ts > review: district redirects resolve > fails on a _redirects target with no page, and passes one that resolves
AssertionError: expected [] to deeply equal [ 'links' ]
- Expected
+ Received
 Test Files  1 failed (1)
      Tests  1 failed | 29 skipped (30)
```

green, `pnpm exec vitest run tests/check-dist.test.ts -t "district redirects resolve"`:

```
 ✓ tests/check-dist.test.ts (30 tests | 29 skipped) 10ms
 Test Files  1 passed (1)
      Tests  1 passed | 29 skipped (30)
```

## 2a. Follow-up to fix 2: one reviewer did confirm a review=single answer

Test: `review.test.ts` "says so on the cell and on /method", tightened. `grade.py` assigns `single` only when the one surviving reviewer label agrees with the extractor, so "no independent confirmation" was also false. Fix: the cause says the one passing reviewer answer agrees, and grade B needs both.

red, `pnpm exec vitest run tests/review.test.ts -t "says so on the cell and on /method"`:

```
   × review=single means one reviewer answer passed the checks, not that one reviewer ran (grade.py:159) > says so on the cell and on /method 4ms
     → expected 'Only one reviewer model\'s answer pas…' not to match /no independent confirmation/i
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > review=single means one reviewer answer passed the checks, not that one reviewer ran (grade.py:159) > says so on the cell and on /method
AssertionError: expected 'Only one reviewer model\'s answer pas…' not to match /no independent confirmation/i
- Expected: 
+ Received: 
 Test Files  1 failed (1)
      Tests  1 failed | 22 skipped (23)
```

green, `pnpm exec vitest run tests/review.test.ts -t "says so on the cell and on /method"`:

```
 ✓ tests/review.test.ts (23 tests | 22 skipped) 27ms
 Test Files  1 passed (1)
      Tests  1 passed | 22 skipped (23)
```

## 9a. Follow-up to fix 9: the none_found test now renders pages that are built

Lake County (us-12069) has no published datacenter answer, so `/j/us-12069/datacenter` is not built. The pair-page cases now use the Santa Rosa (us-12113) datacenter and warehouse pages the finding names, plus Loudoun datacenter. Red is against the pair page as it was before fix 9 (`b1905cc^`).

red, `pnpm exec vitest run tests/review.test.ts -t "none_found state rule"`:

```
   ↓ an amendment without dates or section renders (schema/amendment.schema.json makes both optional) > Cell renders the amendment with no TypeError, no dangling § and no "undefined"
   × a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12113/datacenter shows every condition of fl-datacenter 27ms
     → expected ' Datacenter / data processing zoning …' not to contain 'read as written'
   × a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12113/warehouse_distribution shows every condition of fl-warehouse_distribution 18ms
     → expected ' Warehouse and distribution zoning in…' not to contain 'read as written'
   × a none_found state rule is shown with its conditions, never as a settled negative > /j/us-51107/datacenter shows every condition of va-datacenter 13ms
     → expected ' Datacenter / data processing zoning …' not to contain 'read as written'
   ✓ a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12069 shows every none_found rule with its conditions 15ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/review.test.ts > a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12113/datacenter shows every condition of fl-datacenter
 FAIL  tests/review.test.ts > a none_found state rule is shown with its conditions, never as a settled negative > /j/us-51107/datacenter shows every condition of va-datacenter
AssertionError: expected ' Datacenter / data processing zoning …' not to contain 'read as written'
- Expected
+ Received
+  Datacenter / data processing zoning in Santa Rosa County (unincorporated), FL{"@context":"https://schema.org","@type":"Organization","name":"UMB Advisors","url":"https://umbadvisors.com"}{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,
 FAIL  tests/review.test.ts > a none_found state rule is shown with its conditions, never as a settled negative > /j/us-12113/warehouse_distribution shows every condition of fl-warehouse_distribution
AssertionError: expected ' Warehouse and distribution zoning in…' not to contain 'read as written'
- Expected
+ Received
+  Warehouse and distribution zoning in Santa Rosa County (unincorporated), FL{"@context":"https://schema.org","@type":"Organization","name":"UMB Advisors","url":"https://umbadvisors.com"}{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"n
 Test Files  1 failed (1)
      Tests  3 failed | 1 passed | 19 skipped (23)
```

green, `pnpm exec vitest run tests/review.test.ts -t "none_found state rule"`:

```
 ✓ tests/review.test.ts (23 tests | 19 skipped) 88ms
 Test Files  1 passed (1)
      Tests  4 passed | 19 skipped (23)
```

## Final gate

Command: `mise exec node@22 -- bash -c 'cd site && pnpm install --frozen-lockfile && pnpm build && pnpm test && pnpm check'`, then `uv run pytest -q` at the repo root.

```
v22.23.4
9.15.9
check-dist: every check passed
 Test Files  13 passed (13)
      Tests  184 passed (184)
- 0 errors
289 passed, 15 skipped
```
