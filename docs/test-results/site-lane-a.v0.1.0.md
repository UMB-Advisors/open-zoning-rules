# Site lane A: jurisdiction pages, test evidence, v0.1.0

**TL;DR**
- `site/tests/lane-a.test.ts` checks the built `dist/`: all 53 `definition_evidence` objects render verbatim inside their own cell, Palm Beach (`us-12099`) is `noindex` and no other jurisdiction is, the page sets are exactly 10 / 45 / 220, and `check-dist` finds nothing on `/j/` routes.
- It failed first (no lane A pages built), failed again on a planted mutation (Palm Beach `noindex` removed), and passes on the lane head.
- `check-dist` link failures to routes other lanes build (`/source`, `/state`, `/use`, `/method`, `/about`, `/releases`, `/corrections`, `/ai`) and the missing sitemap are excluded until integration; every other check, including coverage and in-page anchors, is kept.

Commands run from `site/` under Node 22 (`mise exec node@22 --`).

## 1. Failing first: before any lane A page existed

`pnpm build && pnpm vitest run tests/lane-a.test.ts` on `14e4e54` plus the test file only:

```
 FAIL  tests/lane-a.test.ts > lane A pages in dist/ > renders all 53 definition_evidence objects, verbatim, inside their own cell on its district page
Error: no built page for /j/us-12113/d/ag-rr; run pnpm build first
 FAIL  tests/lane-a.test.ts > lane A pages in dist/ > marks Palm Beach, the jurisdiction with no published cell, noindex, and no other jurisdiction
Error: no built page for /j/us-12099; run pnpm build first
 FAIL  tests/lane-a.test.ts > lane A pages in dist/ > builds exactly the release page sets: 10 jurisdictions, 45 pairs, 220 districts
AssertionError: expected [] to deeply equal [ '/j/us-12069', '/j/us-12099', …(8) ]
 FAIL  tests/lane-a.test.ts > lane A pages in dist/ > passes check-dist on every /j/ route (links to other lanes' routes and the sitemap excepted)
AssertionError: no dist/j; run pnpm build first: expected false to be true // Object.is equality
 Test Files  1 failed (1)
      Tests  4 failed (4)
```

## 2. Failing on a mutation: Palm Beach indexable

`src/pages/j/[jid]/index.astro` with `noindex={!published}` changed to `noindex={false}`, then `pnpm build` and the test (reverted afterwards):

```
   ✓ renders all 53 definition_evidence objects, verbatim, inside their own cell on its district page
   ✓ builds exactly the release page sets: 10 jurisdictions, 45 pairs, 220 districts
   ✓ passes check-dist on every /j/ route (links to other lanes' routes and the sitemap excepted)
 FAIL  tests/lane-a.test.ts > lane A pages in dist/ > marks Palm Beach, the jurisdiction with no published cell, noindex, and no other jurisdiction
AssertionError: expected false to be true // Object.is equality
      Tests  1 failed | 3 passed (4)
```

## 3. Passing on the lane head

```
 ✓ tests/lane-a.test.ts (4 tests)
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

Full gate: `pnpm install --frozen-lockfile && pnpm build` (280 pages), `pnpm test` (6 files, 67 tests passed), `pnpm check` (0 errors, 0 warnings, 0 hints), `uv run pytest -q` (289 passed, 15 skipped).

## 4. What `check-dist` still reports on the lane build

All of it is links to routes lanes B, C and D build, plus the missing `sitemap.xml` (lane C). Zero coverage, reliance, internal-data, banned-word, denylist or anchor failures on `/j/` pages.

| From | Missing target route | Count |
|---|---|---|
| `/j/**` | `/method` | 2052 |
| `/j/**` | `/source/<id>` | 1420 |
| `/j/**` | `/releases` (footer) and `/releases/0.1.0` (nav) | 550 |
| `/j/**` | `/about` | 550 |
| `/j/**` | `/corrections`, `/ai` | 275 each |
| `/j/**` | `/state/<st>` | 55 |
| `/j/**` | `/use/<use>` | 45 |
