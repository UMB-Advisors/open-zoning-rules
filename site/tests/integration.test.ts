// Integration: walks the PRD success criteria (docs/site/prd-site.v0.3.0.md sections 1, 3, 4 and the
// phase 1 exit in section 5) over the whole built dist/. Run after `pnpm build`. Set DIST_DIR to point
// it at another tree (the failing-first evidence runs it on a mutated copy).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { HTMLElement, parse } from 'node-html-parser'
import { describe, expect, it } from 'vitest'
import { checkDist } from '../scripts/check-dist.mjs'
import { SITE } from '../src/lib/config'
import { href } from '../src/lib/href'
import { RELEASE_DIR, release, unlistedRuleText } from '../src/lib/release'
import { districtSlugFor, hasDistrictPage, hasPublishedCells, placeName, jurisdiction, sitemapPaths, useClassName, withheldGloss } from '../src/lib/view'

const DIST = resolve(process.env.DIST_DIR ?? 'dist')
const r = release()
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const notice = norm(r.manifest.reliance_notice)

function files(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) files(p, out)
    else out.push(relative(DIST, p).split(sep).join('/'))
  }
  return out
}
const pages = () => files(DIST).filter((f) => f.endsWith('.html') && !f.startsWith('downloads/'))
function page(path: string): HTMLElement {
  const f = path === '/' ? join(DIST, 'index.html') : join(DIST, path.slice(1), 'index.html')
  if (!existsSync(f)) throw new Error(`${path} is not built: no ${f}. Run pnpm build first.`)
  return parse(readFileSync(f, 'utf8'))
}
const noindex = (root: HTMLElement) => root.querySelectorAll('meta[name="robots"]').some((m) => /noindex/i.test(m.getAttribute('content') ?? ''))
const published = r.cells
const pairs = [...new Set(published.map((c) => `${c.jurisdiction_id}/${c.use_class}`))]
const districts = [...new Set(published.map((c) => `${c.jurisdiction_id}/${c.districtSlug}`))]

describe('PRD phase 1 exit: the whole-site check passes on the built dist/', () => {
  it('check-dist reports no failure of any kind', () => {
    const failures = checkDist({ distDir: DIST, releaseDir: RELEASE_DIR, slugsPath: resolve('src/data/slugs.json'), site: SITE })
    expect(failures).toEqual([])
  })
})

describe('PRD section 3: every route, at the release counts', () => {
  it('builds exactly one page per route in the route table', () => {
    const all = pages().map((f) => (f === 'index.html' ? '/' : `/${f.replace(/\/?index\.html$/, '').replace(/\.html$/, '')}`))
    const count = (re: RegExp) => all.filter((p) => re.test(p)).length
    expect(count(/^\/$/)).toBe(1)
    expect(count(/^\/j\/[^/]+$/)).toBe(r.jurisdictions.length)
    expect(count(/^\/j\/[^/]+\/d\/[^/]+$/)).toBe(districts.length)
    expect(count(/^\/j\/[^/]+\/(?!d$)[^/]+$/)).toBe(pairs.length)
    expect(count(/^\/use\/[^/]+$/)).toBe(r.useClasses.length)
    expect(count(/^\/state\/[^/]+$/)).toBe(new Set(r.stateRules.map((s) => s.state.toLowerCase())).size)
    expect(count(/^\/source\/[^/]+$/)).toBe(new Set(published.map((c) => c.source.id)).size)
    for (const p of [href.releases(), href.release(), href.about(), href.method(), href.corrections(), href.ai()]) expect(all, p).toContain(p)
    expect(all).toContain('/404')
    for (const f of ['llms.txt', 'llms-full.txt', 'sitemap.xml', 'robots.txt']) expect(existsSync(join(DIST, f)), f).toBe(true)
  })

  it('every district and pair page carries exactly its published cells, each with a citable anchor', () => {
    for (const d of districts) {
      const [jid, slug] = d.split('/')
      const root = page(href.district(jid, slug))
      for (const c of published.filter((x) => x.jurisdiction_id === jid && x.districtSlug === slug)) {
        const el = root.querySelector(`#${c.use_class}`)
        expect(el?.getAttribute('data-cell-key'), href.cell(c)).toBe(`${jid}/${slug}/${c.use_class}`)
      }
    }
  })

  it('pair pages are titled by use and place and put any state rule first', () => {
    for (const p of pairs) {
      const [jid, use] = p.split('/')
      const root = page(href.jurisdictionUse(jid, use))
      expect(root.querySelector('title')?.text, p).toContain(`${useClassName(use)} zoning in ${placeName(jurisdiction(jid))}`)
      const s = root.querySelector('main')!.outerHTML
      if (published.some((c) => c.jurisdiction_id === jid && c.use_class === use && c.preemption)) {
        const state = s.indexOf('ra-state')
        expect(state, `${p} shows a state rule`).toBeGreaterThan(-1)
        expect(state, `${p} state rule before the first local status`).toBeLessThan(s.indexOf('data-cell-key'))
      }
    }
  })

  it('a cell, everywhere it appears: preemption first, the grade and its cause, labels, the evidence and the source date', () => {
    const byPage = new Map<string, HTMLElement>()
    for (const c of published) {
      const path = href.district(c.jurisdiction_id, c.districtSlug)
      if (!byPage.has(path)) byPage.set(path, page(path))
      const el = byPage.get(path)!.querySelector(`[data-cell-key="${c.jurisdiction_id}/${c.districtSlug}/${c.use_class}"]`)!
      const html = el.outerHTML
      const text = norm(el.text)
      const key = href.cell(c)
      if (c.preemption) {
        expect(html.indexOf('ra-state'), `${key} state rule shown`).toBeGreaterThan(-1)
        expect(html.indexOf('ra-state'), `${key} state rule before local status`).toBeLessThan(html.indexOf('class="smark'))
        expect(text, key).toContain('Local status, as written')
      }
      expect(text, `${key} grade beside the status`).toContain(`Grade ${c.gradeView.grade}`)
      if (c.gradeView.grade === 'C') expect(text, key).toContain('unconfirmed')
      for (const cause of c.gradeView.causes) expect(text, `${key} grade cause`).toContain(norm(cause))
      if (c.isStale) expect(text, key).toContain('Stale')
      if (c.parcel_specific) expect(text, key).toContain('Parcel-specific')
      if (c.code_status === 'unadopted_draft') expect(text, key).toContain('Unadopted draft code')
      if (c.status === 'unlisted') expect(text, key).toContain(norm(unlistedRuleText(jurisdiction(c.jurisdiction_id).unlisted_rule)))
      expect(text, `${key} quote`).toContain(norm(c.evidence.quote))
      expect(text, `${key} section`).toContain(norm(c.evidence.section))
      expect(el.querySelectorAll('a').some((a) => a.getAttribute('href') === c.source.url), `${key} primary source link`).toBe(true)
      expect(text, `${key} checked_at`).toContain(c.checked_at)
      if (c.notes) expect(text, `${key} notes`).toContain(norm(c.notes))
      for (const a of c.amendments) expect(text, `${key} amendment`).toContain(a.id)
      expect(el.querySelector('[data-history]'), `${key} history`).not.toBeNull()
    }
  })

  it('withheld cells are visible as not published, with a plain reason and the gloss', () => {
    for (const w of r.withheld) {
      if (!hasDistrictPage(w.jurisdiction_id, w.district_code)) continue
      const slug = districtSlugFor(w.jurisdiction_id, w.district_code)
      const el = page(href.district(w.jurisdiction_id, slug)).querySelector(`#${w.use_class}`)
      const text = norm(el?.text ?? '')
      expect(text, `${w.jurisdiction_id}/${slug}/${w.use_class}`).toContain('Not published')
      expect(text).toContain(norm(w.reason))
      expect(text).toContain(withheldGloss)
    }
    for (const j of r.jurisdictions) {
      if (!r.withheld.some((w) => w.jurisdiction_id === j.jurisdiction_id)) continue
      expect(norm(page(href.jurisdiction(j.jurisdiction_id)).text), j.jurisdiction_id).toContain('not published')
    }
  })

  it('a jurisdiction with no published cell says so, is noindex and is left out of the sitemap', () => {
    const empty = r.jurisdictions.filter((j) => !hasPublishedCells(j.jurisdiction_id))
    expect(empty.length).toBeGreaterThan(0)
    const sitemap = readFileSync(join(DIST, 'sitemap.xml'), 'utf8')
    for (const j of empty) {
      const root = page(href.jurisdiction(j.jurisdiction_id))
      expect(noindex(root), j.jurisdiction_id).toBe(true)
      expect(root.querySelectorAll('[data-cell-key]').length).toBe(0)
      expect(norm(root.text)).toContain('A missing answer is not permission and not a prohibition')
      expect(sitemap).not.toContain(`${href.absolute(href.jurisdiction(j.jurisdiction_id))}<`)
    }
  })
})

describe('PRD section 4: build, reliance, downloads and SEO', () => {
  it('every page that shows a cell or status carries the reliance notice verbatim and the no-warranty line', () => {
    for (const f of pages()) {
      const root = parse(readFileSync(join(DIST, f), 'utf8'))
      if (!root.querySelector('[data-cell-key]') && !root.querySelector('.smark')) continue
      const text = norm(root.text)
      expect(text, f).toContain(notice)
      expect(text, f).toContain('Published as is, with no warranty')
    }
  })

  it('the reliance notice sits above the fold: in the first block of <main>, before any cell', () => {
    for (const f of pages()) {
      const root = parse(readFileSync(join(DIST, f), 'utf8'))
      if (!root.querySelector('[data-cell-key]') && !root.querySelector('.smark')) continue
      const first = root.querySelector('main')?.childNodes.find((n): n is HTMLElement => n instanceof HTMLElement)
      expect(first?.querySelector('.ra-rely') ?? (first?.classList.contains('ra-rely') ? first : null), f).not.toBeNull()
      const s = root.outerHTML
      const cell = s.indexOf('data-cell-key=')
      if (cell >= 0) expect(s.indexOf('class="ra-rely'), f).toBeLessThan(cell)
    }
  })

  it('/method shows the accuracy caveat verbatim', () => {
    const caveat = (r.accuracy as { caveat: string }).caveat
    expect(norm(page(href.method()).text)).toContain(norm(caveat))
  })

  it('downloads hold every manifest file with the manifest hash', () => {
    const m = r.manifest as unknown as { files: { path: string; sha256: string }[]; other_files?: { path: string; sha256: string }[] }
    const listed = [...m.files, ...(m.other_files ?? [])]
    expect(existsSync(join(DIST, href.download('manifest.json').slice(1)))).toBe(true)
    for (const f of listed) {
      const local = join(DIST, href.download(f.path).slice(1))
      expect(existsSync(local), f.path).toBe(true)
      expect(createHash('sha256').update(readFileSync(local)).digest('hex'), f.path).toBe(f.sha256)
    }
  })

  it('release pages carry Dataset structured data with the CC-BY-4.0 licence', () => {
    for (const p of [href.releases(), href.release()]) {
      const ld = page(p).querySelectorAll('script[type="application/ld+json"]').map((s) => JSON.parse(s.text) as Record<string, unknown>)
      const ds = ld.find((x) => x['@type'] === 'Dataset')
      expect(ds, p).toBeDefined()
      expect(JSON.stringify(ds?.license ?? '')).toContain('creativecommons.org/licenses/by/4.0')
    }
  })

  it('canonical URLs carry no trailing slash and the sitemap lists exactly the indexable pages', () => {
    for (const f of pages()) {
      if (f === '404.html') continue
      const canon = parse(readFileSync(join(DIST, f), 'utf8')).querySelector('link[rel="canonical"]')?.getAttribute('href') ?? ''
      expect(canon.startsWith(SITE), f).toBe(true)
      const path = new URL(canon).pathname
      expect(path === '/' || !path.endsWith('/'), `${f}: ${canon}`).toBe(true)
    }
    const locs = [...readFileSync(join(DIST, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort()
    expect(locs).toEqual(sitemapPaths().map((p) => href.absolute(p)).sort())
  })
})
