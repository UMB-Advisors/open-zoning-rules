# Site review fixes: failing-first evidence, v0.1.0

**TL;DR**
- The review step of build plan v0.4.1 (section 4) confirmed findings from Claude, Codex and Gemini on the integrated `feat/zoning-site` head `186d686`. Duplicates were merged, one fix each.
- Every fix has a test that was run against the unfixed code and failed (red), then passed after the fix (green). The output below is the vitest output, trimmed to the result lines.
- Commands run from `site/` with pnpm 9 and Node from mise. Tests: `tests/review.test.ts` (loader, components, pages, endpoints) and `tests/check-dist.test.ts` (whole-site check fixtures).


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
