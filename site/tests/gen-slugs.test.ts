// Review fix: a district URL keeps working when its code is renamed or removed upstream (PRD section 3,
// district URLs: "the old slug redirects"). gen-slugs fails on a retired code until a human records where
// it went in src/data/slug-redirects.json, writes public/_redirects, and never reissues a retired slug.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { genSlugs, redirectsFile } from '../scripts/gen-slugs.mjs'
import slugs from '../src/data/slugs.json'
import redirects from '../src/data/slug-redirects.json'
import { RELEASE_DIR } from '../src/lib/release'

const js = (codes: string[]) => [{ jurisdiction_id: 'us-1', districts: codes.map((district_code) => ({ district_code })) }]
const OLD = { 'us-1': { 'PIT 1': 'pit-1', B: 'b' } }

describe('gen-slugs keeps old district URLs working', () => {
  it('fails on a renamed code until its redirect is recorded', () => {
    expect(() => genSlugs(js(['PIT-1A', 'B']), OLD, {})).toThrow(/us-1.*PIT 1.*pit-1.*slug-redirects\.json/)
  })
  it('redirects the old slug to the renamed district, and a removed one to its jurisdiction', () => {
    const out = genSlugs(js(['PIT-1A']), OLD, { 'us-1': { 'pit-1': 'PIT-1A', b: null } })
    expect(out.slugs).toEqual({ 'us-1': { 'PIT-1A': 'pit-1a' } })
    expect(out.redirects).toEqual([['/j/us-1/d/b', '/j/us-1'], ['/j/us-1/d/pit-1', '/j/us-1/d/pit-1a']])
    expect(redirectsFile(out.redirects)).toContain('/j/us-1/d/pit-1 /j/us-1/d/pit-1a 301\n')
  })
  it('keeps redirects recorded in an earlier release after the old map has dropped the code', () => {
    const out = genSlugs(js(['PIT-1A']), { 'us-1': { 'PIT-1A': 'pit-1a' } }, { 'us-1': { 'pit-1': 'PIT-1A' } })
    expect(out.redirects).toEqual([['/j/us-1/d/pit-1', '/j/us-1/d/pit-1a']])
  })
  it('never reissues a retired slug to a new district', () => {
    expect(() => genSlugs(js(['B', 'PIT/1']), { 'us-1': { B: 'b' } }, { 'us-1': { 'pit-1': null } })).toThrow(/retired/)
  })
  it('fails on a redirect to a district code that does not exist', () => {
    expect(() => genSlugs(js(['B']), OLD, { 'us-1': { 'pit-1': 'PIT-9' } })).toThrow(/PIT-9/)
  })
  it('the committed slugs.json and public/_redirects are what the generator makes from the pinned release', () => {
    const jurisdictions = JSON.parse(readFileSync(`${RELEASE_DIR}/jurisdictions.json`, 'utf8'))
    const out = genSlugs(jurisdictions, slugs, redirects)
    expect(out.slugs).toEqual(slugs)
    expect(readFileSync('public/_redirects', 'utf8')).toBe(redirectsFile(out.redirects))
  })
})
