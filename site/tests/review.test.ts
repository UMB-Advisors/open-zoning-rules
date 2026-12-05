// Review fixes on the integrated site (build plan v0.4.1 section 4, review step). Each describe names
// the finding it covers; every test here was run failing first against the unfixed code
// (docs/test-results/site-review-fixes.v0.1.0.md).
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { beforeAll, describe, expect, it } from 'vitest'
import Cell from '../src/components/Cell.astro'
import Method from '../src/pages/method.astro'
import { addMonths, release } from '../src/lib/release'

const r = release()
let container: AstroContainer
beforeAll(async () => { container = await AstroContainer.create() })
const render = async (C: Parameters<AstroContainer['renderToString']>[0], props: Record<string, unknown> = {}) =>
  parse(await container.renderToString(C, { props }))

describe('addMonths clamps to month end, as pipeline/ozr/gates.py add_months does', () => {
  it('2024-02-29 plus 12 months is 2025-02-28, and 2024-01-31 plus 1 month is 2024-02-29', () => {
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28')
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonths('2025-08-31', 1)).toBe('2025-09-30')
    expect(addMonths('2025-03-15', 12)).toBe('2026-03-15')
  })
})

describe('review=single means one reviewer answer passed the checks, not that one reviewer ran (grade.py:159)', () => {
  it('says so on the cell and on /method', async () => {
    const single = r.cells.filter((c) => c.review === 'single')
    expect(single.length).toBeGreaterThan(0)
    for (const c of single) {
      expect(c.gradeView.causes.join(' ')).not.toMatch(/only one reviewer (model )?ran/i)
      expect(c.gradeView.causes).toContain("Only one reviewer model's answer passed the evidence checks, so the answer has no independent confirmation.")
    }
    const text = (await render(Method)).text
    expect(text).not.toMatch(/only one reviewer (model )?ran/i)
    expect(text).toContain('only one reviewer’s answer passed the checks')
  })
})

describe('an amendment without dates or section renders (schema/amendment.schema.json makes both optional)', () => {
  it('Cell renders the amendment with no TypeError, no dangling § and no "undefined"', async () => {
    const c = r.cells.find((x) => x.evidence.kind === 'prose')!
    const a = { id: 'amd-x', jurisdiction_id: c.jurisdiction_id, kind: 'adopted_text_amendment', status: 'adopted', use_classes: [c.use_class], districts: [c.district_code], quote: 'Amended text.', source: { id: 's', url: 'https://example.gov/a.pdf' } }
    const html = await render(Cell, { cell: { ...c, amendments: [a] }, heading: 'h' })
    const amend = html.querySelector('.ra-amend')!
    expect(amend.text).toContain('Amended text.')
    expect(amend.text).toContain('date unknown')
    expect(amend.text).not.toContain('undefined')
    expect(amend.text).not.toMatch(/§\s*$/m)
  })
})
