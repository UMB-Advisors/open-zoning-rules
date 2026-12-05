# Site lane B: failing-first evidence, v0.1.0

**TL;DR**
- Lane B (build plan v0.4.1, sections 1 and 4) builds `/use/<use>` (7), `/state/<st>` (3) and `/source/<id>` (12), tested by `site/tests/lane-b.test.ts` (27 tests).
- Every test is shown failing first: 22 page tests against stub pages, then the 4 helper tests and the check-dist guard against deliberate mutations, then all 27 passing.
- Run from `site/` under Node 22 (`mise exec node@22 --`), after `pnpm build`.

## 1. Page tests against stub pages

Each route had a `getStaticPaths` stub that rendered only `Layout` with a placeholder paragraph.

Command: `pnpm build && pnpm vitest run tests/lane-b.test.ts`

```
 FAIL  tests/lane-b.test.ts > /use/<use> > datacenter: notice, every district once, marks link only to pages that exist
 FAIL  tests/lane-b.test.ts > /use/<use> > warehouse_distribution: ...
 FAIL  tests/lane-b.test.ts > /use/<use> > heavy_industrial_hazmat: ...
 FAIL  tests/lane-b.test.ts > /use/<use> > lp_gas: ...
 FAIL  tests/lane-b.test.ts > /use/<use> > cannabis_cultivation_processing: ...
 FAIL  tests/lane-b.test.ts > /use/<use> > utility_generation: ...
 FAIL  tests/lane-b.test.ts > /use/<use> > battery_storage: ...
 FAIL  tests/lane-b.test.ts > /state/<st> > FL: active rules through StateLayer with their cells; none_found in a plain list
 FAIL  tests/lane-b.test.ts > /state/<st> > GA: ...
 FAIL  tests/lane-b.test.ts > /state/<st> > VA: ...
 FAIL  tests/lane-b.test.ts > /source/<id> > us-12069-ord-2026-xx-draft: date, every citing cell once, tag before mark, grade beside status
 ... (the other 11 sources, the same)
AssertionError: expected '<!DOCTYPE html> stub{"@context":"http…' to contain 'This is a research dataset, not a leg…'
      Tests  22 failed | 5 passed (27)
```

The 5 that passed were the 4 helper tests (the helpers already existed) and the check-dist guard, which a stub page cannot fail. Section 2 shows each of them failing.

## 2. Helper tests and the check-dist guard against mutations

Applied temporarily, then reverted:
- `gradeText` drops "unconfirmed";
- `useRows` drops withheld districts;
- `ruleTally` drops "published";
- `citedSourceIds` loses one source;
- the use page gains a paragraph of site copy with a banned term.

Command: `pnpm build && pnpm vitest run tests/lane-b.test.ts`

```
 FAIL  tests/lane-b.test.ts > lane B helpers > each use row accounts for every district once, published or withheld
 FAIL  tests/lane-b.test.ts > lane B helpers > grade C always reads unconfirmed
 FAIL  tests/lane-b.test.ts > lane B helpers > route sets match the sitemap paths
 FAIL  tests/lane-b.test.ts > lane B helpers > the tally counts the cells under the rule
 FAIL  tests/lane-b.test.ts > lane B routes pass check-dist > no failure on /use, /state or /source pages, beyond links into lanes not merged yet
AssertionError: expected 'Grade C' to be 'Grade C, unconfirmed' // Object.is equality
AssertionError: expected [] to deeply equal [ 'A', 'AR', 'C-1', 'C-2', …(18) ]
AssertionError: expected '50 entries for battery energy storage…' to match /^50 published entries for battery ene…/
AssertionError: expected [ '/source/us-12113-ldc', …(20) ] to deeply equal [ …(22) ]
AssertionError: expected [ …(7) ] to deeply equal []        ("check": "banned-words")
      Tests  12 failed | 14 passed (26)
```

The count is 26 because losing one source drops one `/source/<id>` case.

## 3. Passing

Command: `pnpm build && pnpm vitest run tests/lane-b.test.ts`

```
 ✓ tests/lane-b.test.ts (27 tests)
 Test Files  1 passed (1)
      Tests  27 passed (27)
```

Full gate on the lane head: `pnpm install --frozen-lockfile && pnpm build && pnpm test && pnpm check`, then `uv run pytest -q`:

| Step | Result |
|---|---|
| `pnpm test` | 6 files, 90 tests passed |
| `pnpm check` | 0 errors, 0 warnings, 0 hints |
| `uv run pytest -q` | 289 passed, 15 skipped |

## 4. check-dist on this lane

On lane B's pages, `pnpm check-dist` reports only links into routes other lanes build:
- `/j/**`;
- `/releases`, `/about`, `/method`, `/corrections` and `/ai`;
- the home page's `#pick`.

It also reports a missing `sitemap.xml` (lane C) and coverage gaps (lane A's district and pair pages). The check-dist guard test ignores only links to targets outside `/use`, `/state` and `/source`. Every other check stays enforced on lane B's pages:
- reliance;
- internal data;
- banned words;
- denylist;
- links between lane B's own pages.

## 5. Follow-up: unlisted wording and visible grades

Two new assertions, run against the pages at `d87f933` before the fix:
- on `/use`, each row head carries the jurisdiction's unlisted rule in words where a mark is unlisted, and a visible "n of m grade C, unconfirmed" line;
- on `/state`, each jurisdiction group with an unlisted entry carries the unlisted rule in words.

Command: `pnpm vitest run tests/lane-b.test.ts`

```
AssertionError: va-cannabis_cultivation_processing us-51143 unlisted rule: expected '' to contain 'The code states no rule for uses it d…'
AssertionError: us-12113 grades: expected 'Santa Rosa County (unincorporated), FL' to contain '26 of 26 grade C, unconfirmed'
AssertionError: us-12113 unlisted rule: expected 'Santa Rosa County (unincorporated), FL' to contain 'In this jurisdiction a use the code d…'
 FAIL  tests/lane-b.test.ts > /state/<st> > FL | GA | VA (3)
 FAIL  tests/lane-b.test.ts > /use/<use> > every use class (7)
      Tests  10 failed | 17 passed (27)
```

After the fix: `pnpm build && pnpm test` gave 6 files and 90 tests passed. `pnpm check` had 0 errors, and `uv run pytest -q` gave 289 passed and 15 skipped.
