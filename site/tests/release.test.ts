import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import slugs from '../src/data/slugs.json'
import {
  PREEMPTION_TEXT, RELEASE_DIR, ReleaseError, addMonths, districtSlug, loadRelease, parseWithheldKey, releaseDir, resolveSlugs, verifyRelease,
} from '../src/lib/release'

const r = loadRelease(RELEASE_DIR, '2026-11-30')

describe('pinned release v0.1.0', () => {
  it('matches the PRD counts', () => {
    expect(r.cells).toHaveLength(704)
    expect(r.cells.filter((c) => c.preemption)).toHaveLength(255)
    expect(new Set(r.cells.map((c) => c.jurisdiction_id)).size).toBe(9)
    expect(r.jurisdictions).toHaveLength(10)
    expect(new Set(r.cells.map((c) => `${c.jurisdiction_id}|${c.district_code}`)).size).toBe(220)
    expect(new Set(r.cells.map((c) => `${c.jurisdiction_id}|${c.use_class}`)).size).toBe(45)
  })
  it('strips internal run references from history', () => {
    for (const c of r.cells) for (const h of c.history) expect(Object.keys(h).sort()).toEqual(['date', 'from', 'to'])
  })
  it('gives every grade C a cause', () => {
    for (const c of r.cells.filter((x) => x.gradeView.grade === 'C')) expect(c.gradeView.causes.length).toBeGreaterThan(0)
  })
  it('joins every preemption to its state rule', () => {
    for (const c of r.cells.filter((x) => x.preemption)) expect(c.stateRule?.id).toBe(c.preemption?.state_rule_id)
  })
})

describe('helpers', () => {
  it('slugs district codes with / and spaces', () => {
    expect(districtSlug('NB-CON/REC')).toBe('nb-con-rec')
    expect(districtSlug('PIT 1')).toBe('pit-1')
  })
  it('parses withheld keys from both ends', () => {
    expect(parseWithheldKey('us-12099/AGR-MUPD/P/battery_storage')).toEqual({ jurisdiction_id: 'us-12099', district_code: 'AGR-MUPD/P', use_class: 'battery_storage' })
  })
})

describe('manifest verification', () => {
  it('fails on one wrong byte in a listed file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ozr-'))
    cpSync(RELEASE_DIR, dir, { recursive: true })
    writeFileSync(join(dir, 'denylist.txt'), 'tampered\n')
    expect(() => verifyRelease(dir)).toThrow(ReleaseError)
    expect(() => verifyRelease(dir)).toThrow(/denylist.txt/)
  })
})

// ---------- foundation (build plan v0.4.1 section 2) ----------

const key = (c: { jurisdiction_id: string; district_code: string; use_class: string }) => `${c.jurisdiction_id}|${c.district_code}|${c.use_class}`
const dayAfter = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

describe('loader, foundation', () => {
  it('loads all 53 definition_evidence entries as one quote object each', () => {
    const defs = r.cells.filter((c) => c.definition_evidence)
    expect(defs).toHaveLength(53)
    for (const c of defs) {
      expect(Array.isArray(c.definition_evidence)).toBe(false)
      expect(typeof c.definition_evidence?.quote).toBe('string')
      expect(typeof c.definition_evidence?.section).toBe('string')
    }
  })
  it('strips matched_text from every cell', () => {
    for (const c of r.cells) expect(Object.keys(c)).not.toContain('matched_text')
  })
  it('drops one grade once today is more than 12 months past checked_at', () => {
    const c = r.cells.find((x) => x.confidence === 'B' && !x.stale && !x.isStale && x.gradeView.grade === 'B')!
    const onTheDay = loadRelease(RELEASE_DIR, addMonths(c.checked_at, 12)).cells.find((x) => key(x) === key(c))!
    expect(onTheDay.gradeView.grade).toBe('B')
    const later = loadRelease(RELEASE_DIR, dayAfter(addMonths(c.checked_at, 12))).cells.find((x) => key(x) === key(c))!
    expect(later.isStale).toBe(true)
    expect(later.gradeView.grade).toBe('C')
    expect(later.gradeView.published).toBe('B')
  })
  it('reads the committed slug map for all 297 districts', () => {
    const n = Object.values(slugs as Record<string, Record<string, string>>).reduce((s, m) => s + Object.keys(m).length, 0)
    expect(n).toBe(297)
    for (const c of r.cells) expect(c.districtSlug).toBe((slugs as Record<string, Record<string, string>>)[c.jurisdiction_id][c.district_code])
  })
  it('fails on a district missing from the slug map', () => {
    const js = [{ jurisdiction_id: 'us-00001', districts: [{ district_code: 'A/B' }, { district_code: 'C' }] }]
    expect(() => resolveSlugs(js, { 'us-00001': { 'A/B': 'a-b' } })).toThrow(ReleaseError)
    expect(() => resolveSlugs(js, { 'us-00001': { 'A/B': 'a-b' } })).toThrow(/us-00001.*C/)
    expect(() => resolveSlugs(js, {})).toThrow(/us-00001/)
  })
  it('fails on a slug collision within a jurisdiction', () => {
    const js = [{ jurisdiction_id: 'us-00001', districts: [{ district_code: 'A/B' }, { district_code: 'A B' }] }]
    expect(() => resolveSlugs(js, { 'us-00001': { 'A/B': 'a-b', 'A B': 'a-b' } })).toThrow(/collision/)
    expect(resolveSlugs(js, { 'us-00001': { 'A/B': 'a-b', 'A B': 'a-b-2' } }).get('us-00001')?.get('A B')).toBe('a-b-2')
  })
  it('reads OZR_RELEASE_DIR, with the pinned path as the default', () => {
    expect(releaseDir({ OZR_RELEASE_DIR: '/x/y' })).toBe('/x/y')
    expect(releaseDir({})).toMatch(/releases[\\/]v0\.1\.0$/)
  })
  it('types every state rule effect, and has preemption text for every effect but none_found', () => {
    expect(Object.keys(PREEMPTION_TEXT).sort()).toEqual(['local_ban_preempted', 'local_standards_capped', 'state_siting_exclusive', 'state_siting_optional'])
    const none = r.stateRules.filter((s) => s.effect === 'none_found')
    expect(none.length).toBeGreaterThan(0)
    for (const s of r.stateRules) expect(s.checked_at).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
  it('keeps source_date as a string, including "unknown"', () => {
    expect(r.sources.filter((s) => s.source_date === 'unknown')).toHaveLength(20)
  })
})

describe('schema check', () => {
  it('fails a schema-invalid cell even when the manifest hash matches', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ozr-'))
    cpSync(RELEASE_DIR, dir, { recursive: true })
    const cells = JSON.parse(readFileSync(join(dir, 'cells.json'), 'utf8'))
    cells[0].status = 'maybe'
    const body = JSON.stringify(cells)
    writeFileSync(join(dir, 'cells.json'), body)
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
    manifest.files.find((f: { path: string }) => f.path === 'cells.json').sha256 = createHash('sha256').update(body).digest('hex')
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest))
    expect(() => verifyRelease(dir)).not.toThrow()
    expect(() => loadRelease(dir, '2026-11-30')).toThrow(ReleaseError)
    expect(() => loadRelease(dir, '2026-11-30')).toThrow(/schema.*cells\.json/)
  })
})
