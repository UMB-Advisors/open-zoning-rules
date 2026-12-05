// Lane A (build plan v0.4.1 sections 1 and 4): the jurisdiction pages, checked against the built dist/.
// Run after `pnpm build`. It proves every definition_evidence object renders on its cell's district
// page, that Palm Beach (no published cell) is noindex and every other jurisdiction is not, that the
// page sets are exactly the release's, and that check-dist finds nothing on /j/ routes.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parse, type HTMLElement } from 'node-html-parser'
import { describe, expect, it } from 'vitest'
import { checkDist } from '../scripts/check-dist.mjs'
import { href } from '../src/lib/href'
import { RELEASE_DIR, release } from '../src/lib/release'
import { SITE } from '../src/lib/config'
import { hasDistrictPage, hasPublishedCells } from '../src/lib/view'

const DIST = resolve(process.cwd(), 'dist')
const r = release()
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const pageFile = (path: string) => join(DIST, path, 'index.html')
const page = (path: string): HTMLElement => {
  const f = pageFile(path)
  if (!existsSync(f)) throw new Error(`no built page for ${path}; run pnpm build first`)
  return parse(readFileSync(f, 'utf8'))
}
const noindex = (root: HTMLElement) =>
  root.querySelectorAll('meta[name="robots"]').some((m) => /noindex/i.test(m.getAttribute('content') ?? ''))
const builtPaths = (re: RegExp) => {
  const out: string[] = []
  const walk = (dir: string, rel: string) => {
    if (!existsSync(dir)) return
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(dir, e.name), `${rel}/${e.name}`)
      else if (e.name === 'index.html') out.push(rel)
    }
  }
  walk(join(DIST, 'j'), '/j')
  return out.filter((p) => re.test(p)).sort()
}

describe('lane A pages in dist/', () => {
  it('renders all 53 definition_evidence objects, verbatim, inside their own cell on its district page', () => {
    const want = r.cells.filter((c) => c.definition_evidence)
    expect(want.length).toBe(53)
    let found = 0
    for (const c of want) {
      const root = page(href.district(c.jurisdiction_id, c.districtSlug))
      const key = `${c.jurisdiction_id}/${c.districtSlug}/${c.use_class}`
      const el = root.querySelectorAll('[data-cell-key]').filter((e) => e.getAttribute('data-cell-key') === key)
      expect(el.length, key).toBe(1)
      const verbatim = el[0].querySelectorAll('.ra-defs [data-verbatim]').map((e) => norm(e.text))
      expect(verbatim, key).toContain(norm(c.definition_evidence!.quote))
      expect(norm(el[0].querySelector('.ra-defs')!.text), key).toContain(c.definition_evidence!.section)
      found++
    }
    expect(found).toBe(53)
  })

  it('marks Palm Beach, the jurisdiction with no published cell, noindex, and no other jurisdiction', () => {
    expect(hasPublishedCells('us-12099')).toBe(false)
    const pb = page(href.jurisdiction('us-12099'))
    expect(noindex(pb)).toBe(true)
    expect(pb.querySelectorAll('[data-cell-key]').length).toBe(0)
    for (const j of r.jurisdictions.filter((x) => x.jurisdiction_id !== 'us-12099')) {
      expect(noindex(page(href.jurisdiction(j.jurisdiction_id))), j.jurisdiction_id).toBe(false)
    }
  })

  it('builds exactly the release page sets: 10 jurisdictions, 45 pairs, 220 districts', () => {
    const jurisdictions = r.jurisdictions.map((j) => href.jurisdiction(j.jurisdiction_id)).sort()
    const pairs = [...new Set(r.cells.map((c) => href.jurisdictionUse(c.jurisdiction_id, c.use_class)))].sort()
    const districts = r.jurisdictions.flatMap((j) => j.districts
      .filter((d) => hasDistrictPage(j.jurisdiction_id, d.district_code))
      .map((d) => href.district(j.jurisdiction_id, r.slugs.get(j.jurisdiction_id)!.get(d.district_code)!))).sort()
    expect([jurisdictions.length, pairs.length, districts.length]).toEqual([10, 45, 220])
    expect(builtPaths(/^\/j\/[^/]+$/)).toEqual(jurisdictions)
    expect(builtPaths(/^\/j\/[^/]+\/(?!d$)[^/]+$/)).toEqual(pairs)
    expect(builtPaths(/^\/j\/[^/]+\/d\/[^/]+$/)).toEqual(districts)
  })

  it('passes check-dist on every /j/ route (links to other lanes\' routes and the sitemap excepted)', () => {
    expect(existsSync(join(DIST, 'j')), 'no dist/j; run pnpm build first').toBe(true)
    const failures = checkDist({ distDir: DIST, releaseDir: RELEASE_DIR, slugsPath: resolve('src/data/slugs.json'), site: SITE })
    const mine = failures.filter((f) => {
      if (f.check === 'sitemap') return false
      if (f.check === 'coverage') return true
      if (!f.file.startsWith('j/')) return false
      // a link from a /j/ page to a route another lane builds is checked at integration
      if (f.check === 'links') {
        const raw = f.detail.split(' ')[0].replace(/:$/, '')
        return raw.startsWith('#') || raw.startsWith('/j/')
      }
      return true
    })
    expect(mine).toEqual([])
  })
})
