import { cpSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RELEASE_DIR, ReleaseError, districtSlug, loadRelease, parseWithheldKey, verifyRelease } from '../src/lib/release'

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
