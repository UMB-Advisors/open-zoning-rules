// Review fixes on the integrated site (build plan v0.4.1 section 4, review step). Each describe names
// the finding it covers; every test here was run failing first against the unfixed code
// (docs/test-results/site-review-fixes.v0.1.0.md).
import { describe, expect, it } from 'vitest'
import { addMonths } from '../src/lib/release'

describe('addMonths clamps to month end, as pipeline/ozr/gates.py add_months does', () => {
  it('2024-02-29 plus 12 months is 2025-02-28, and 2024-01-31 plus 1 month is 2024-02-29', () => {
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28')
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonths('2025-08-31', 1)).toBe('2025-09-30')
    expect(addMonths('2025-03-15', 12)).toBe('2026-03-15')
  })
})
