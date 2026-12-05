import { describe, expect, it } from 'vitest'
import { release } from '../src/lib/release'
import {
  EFFECT_WORD, citeAs, districtSlugFor, formatSourceDate, hasDistrictPage, hasPublishedCells, hasSourcePage, sitemapPaths, withheldGloss,
} from '../src/lib/view'

const r = release()

describe('view helpers', () => {
  it('has a district page exactly for the 220 districts with a published cell', () => {
    const yes = r.jurisdictions.flatMap((j) => j.districts.filter((d) => hasDistrictPage(j.jurisdiction_id, d.district_code)))
    expect(yes).toHaveLength(220)
    expect(r.jurisdictions.find((j) => j.jurisdiction_id === 'us-12099')!.districts.some((d) => hasDistrictPage('us-12099', d.district_code))).toBe(false)
  })
  it('has a source page exactly for the 12 sources a published cell cites', () => {
    expect(r.sources.filter((s) => hasSourcePage(s.source_id))).toHaveLength(12)
    for (const c of r.cells) expect(hasSourcePage(c.source.id)).toBe(true)
  })
  it('says "date unknown" for a null or "unknown" source date', () => {
    expect(formatSourceDate(null)).toBe('date unknown')
    expect(formatSourceDate('unknown')).toBe('date unknown')
    expect(formatSourceDate('2026-09-22')).toBe('2026-09-22')
  })
  it('glosses withheld without the words the site may not write', () => {
    expect(withheldGloss.length).toBeGreaterThan(20)
    expect(withheldGloss).not.toMatch(/legal advice|determination/i)
  })
  it('names every state rule effect', () => {
    expect(Object.keys(EFFECT_WORD).sort()).toEqual(['local_ban_preempted', 'local_standards_capped', 'none_found', 'state_siting_exclusive', 'state_siting_optional'])
  })
  it('gives slugs for districts with and without a page', () => {
    expect(districtSlugFor('us-12099', 'AGR-MUPD/P')).toBe('agr-mupd-p')
    expect(() => districtSlugFor('us-12099', 'NOPE')).toThrow()
  })
  it('knows which jurisdictions have published cells', () => {
    expect(r.jurisdictions.filter((j) => hasPublishedCells(j.jurisdiction_id))).toHaveLength(9)
    expect(hasPublishedCells('us-12099')).toBe(false)
  })
  it('cites a cell by its district URL and anchor', () => {
    const c = r.cells.find((x) => x.district_code === 'NB-CON/REC') ?? r.cells[0]
    expect(citeAs(c)).toBe(`zoning.umbadvisors.com/j/${c.jurisdiction_id}/d/${c.districtSlug}#${c.use_class}`)
  })
  it('lists the 303 indexable pages, none with a trailing slash', () => {
    const p = sitemapPaths()
    expect(p).toHaveLength(303)
    expect(new Set(p).size).toBe(303)
    for (const x of p) if (x !== '/') expect(x.endsWith('/')).toBe(false)
    expect(p).not.toContain('/j/us-12099')
    expect(p).toContain('/state/va')
  })
})
