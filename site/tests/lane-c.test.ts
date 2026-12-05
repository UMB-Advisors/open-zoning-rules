// Lane C (build plan v0.4.1 sections 1 and 4): the release, method and machine-readable pages. Pages
// render through Astro's container API; the three endpoints are called directly; robots.txt is read
// from public/. Every rule here is one check-dist also enforces on the whole site, or one the plan
// gives lane C alone (UMB named only on /about, the accuracy caveat verbatim, Dataset JSON-LD).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse, type HTMLElement } from 'node-html-parser'
import { beforeAll, describe, expect, it } from 'vitest'
import NotFound from '../src/pages/404.astro'
import About from '../src/pages/about.astro'
import Ai from '../src/pages/ai.astro'
import Corrections from '../src/pages/corrections.astro'
import Method from '../src/pages/method.astro'
import ReleaseVersion from '../src/pages/releases/[version].astro'
import Releases from '../src/pages/releases/index.astro'
import { GET as llmsFull } from '../src/pages/llms-full.txt'
import { GET as llms } from '../src/pages/llms.txt'
import { GET as sitemap } from '../src/pages/sitemap.xml'
import { href } from '../src/lib/href'
import { release } from '../src/lib/release'
import { sitemapPaths } from '../src/lib/view'

const r = release()
const m = r.manifest
const accuracy = r.accuracy as { caveat: string; measure: string; gates: Record<string, { result: string }> }
// Built from parts so this file never carries the banned word whole.
const BANNED_ANYWHERE = new RegExp(['off', 'line'].join(''), 'i')
const BANNED_SITE = /legal advice|determination/i

// Every release string that carries a site-banned term: check-dist strips these from .txt before scanning.
const verbatim: string[] = []
const collect = (x: unknown): void => {
  if (typeof x === 'string') { if (BANNED_SITE.test(x)) verbatim.push(x) }
  else if (Array.isArray(x)) x.forEach(collect)
  else if (x && typeof x === 'object') Object.values(x).forEach(collect)
}
for (const f of readdirSync(r.dir)) if (f.endsWith('.json') && f !== 'withheld.json') collect(JSON.parse(readFileSync(join(r.dir, f), 'utf8')))
verbatim.sort((a, b) => b.length - a.length)

// Internal values that must never reach a page (build plan section 3, internal data).
const rawCells = JSON.parse(readFileSync(join(r.dir, 'cells.json'), 'utf8')) as { history: { ref?: string }[] }[]
const rawWithheld = JSON.parse(readFileSync(join(r.dir, 'withheld.json'), 'utf8')) as { reason: string[]; run_id?: string }[]
const internal = new Set<string>([
  ...rawCells.flatMap((c) => c.history.map((h) => h.ref).filter((x): x is string => !!x)),
  ...rawWithheld.flatMap((w) => [...w.reason, ...(w.run_id ? [w.run_id] : [])]),
])

let container: AstroContainer
type Component = Parameters<AstroContainer['renderToString']>[0]
beforeAll(async () => { container = await AstroContainer.create() })

const PAGES = [
  { path: href.releases(), page: Releases, params: {} },
  { path: href.release(m.version), page: ReleaseVersion, params: { version: m.version } },
  { path: href.about(), page: About, params: {} },
  { path: href.method(), page: Method, params: {} },
  { path: href.corrections(), page: Corrections, params: {} },
  { path: href.ai(), page: Ai, params: {} },
  { path: '/404', page: NotFound, params: {} },
] as const

async function render(p: (typeof PAGES)[number]): Promise<HTMLElement> {
  const html = await container.renderToString(p.page as Component, { params: p.params, request: new Request(`https://zoning.umbadvisors.com${p.path}`) })
  return parse(html)
}
const pageFor = (path: string) => render(PAGES.find((p) => p.path === path)!)
const jsonLd = (root: HTMLElement) => root.querySelectorAll('script[type="application/ld+json"]').map((s) => JSON.parse(s.text) as Record<string, unknown>)
const internalHrefs = (root: HTMLElement) => root.querySelectorAll('a[href]').map((a) => a.getAttribute('href')!).filter((h) => h.startsWith('/'))
/** Links in the page body only, so the shared nav and footer cannot satisfy a page's own link test. */
const mainHrefs = (root: HTMLElement) => internalHrefs(root.querySelector('main') ?? root)
const stripVerbatim = (s: string) => verbatim.reduce((acc, v) => acc.split(v).join(' '), s)

describe('lane C pages, site-wide rules', () => {
  for (const p of PAGES) {
    it(`${p.path}: no banned word in site-written text, no internal data, no trailing-slash link`, async () => {
      const root = await render(p)
      const hay = `${root.text}\n${root.querySelectorAll('*').flatMap((e) => Object.values(e.attributes)).join('\n')}`
      expect(BANNED_ANYWHERE.test(hay)).toBe(false)
      for (const s of internal) expect(hay.includes(s), s.slice(0, 60)).toBe(false)
      expect(hay).not.toMatch(/matched_text|run_id/)
      for (const el of root.querySelectorAll('[data-verbatim], [data-disclaimer], script, style')) el.remove()
      const site = [root.text, ...root.querySelectorAll('meta[name="description"]').map((e) => e.getAttribute('content') ?? '')].join('\n')
      expect(site.match(BANNED_SITE)?.[0]).toBeUndefined()
      for (const h of internalHrefs(await render(p))) {
        const path = h.split('#')[0]
        expect(path === '/' || !path.endsWith('/'), h).toBe(true)
      }
    })
  }

  it('names UMB Advisors only on /about (outside the footer and the shared JSON-LD)', async () => {
    for (const p of PAGES) {
      const root = await render(p)
      for (const el of root.querySelectorAll('footer, script')) el.remove()
      if (p.path === href.about()) expect(root.text).toContain('Maintained by UMB Advisors')
      else expect(root.text, p.path).not.toMatch(/UMB/)
    }
  })

  it('carries the reliance notice verbatim on every page that shows a status mark', async () => {
    for (const p of PAGES) {
      const root = await render(p)
      if (!root.querySelector('.smark')) continue
      expect(root.querySelectorAll('[data-verbatim]').some((e) => e.text === m.reliance_notice), p.path).toBe(true)
    }
  })

  it('404 is noindex and links home', async () => {
    const root = await pageFor('/404')
    expect(root.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain('noindex')
    expect(mainHrefs(root)).toContain(href.home())
  })
})

describe('/releases and /releases/<version>', () => {
  it('lists every manifest file, its sha256 and a download link, plus manifest.json', async () => {
    const root = await pageFor(href.release(m.version))
    const links = mainHrefs(root)
    for (const f of [...m.files, ...(m.other_files ?? [])]) {
      expect(links).toContain(href.download(f.path))
      expect(root.querySelectorAll('[data-verbatim]').some((e) => e.text.trim() === f.sha256), f.path).toBe(true)
    }
    expect(links).toContain(href.download('manifest.json'))
  })

  it('emits Dataset JSON-LD with the CC-BY-4.0 licence and one DataDownload per file', async () => {
    for (const path of [href.releases(), href.release(m.version)]) {
      const ds = jsonLd(await pageFor(path)).find((b) => b['@type'] === 'Dataset')
      expect(ds, path).toBeDefined()
      expect(ds!.license).toBe('https://creativecommons.org/licenses/by/4.0/')
      expect(ds!.version).toBe(m.version)
      expect(ds!.datePublished).toBe(m.published)
      const urls = (ds!.distribution as { contentUrl: string }[]).map((d) => d.contentUrl).sort()
      const want = ['manifest.json', ...m.files.map((f) => f.path), ...(m.other_files ?? []).map((f) => f.path)].map((p) => href.absolute(href.download(p))).sort()
      expect(urls).toEqual(want)
    }
  })

  it('quotes the accuracy caveat verbatim, with the gate results, and has a changelog', async () => {
    const root = await pageFor(href.release(m.version))
    expect(root.querySelectorAll('[data-verbatim]').some((e) => e.text === accuracy.caveat)).toBe(true)
    for (const g of Object.values(accuracy.gates)) expect(root.text).toContain(g.result)
    expect(root.querySelector('#changelog')).not.toBeNull()
  })

  it('/releases links to the release page', async () => {
    expect(mainHrefs(await pageFor(href.releases()))).toContain(href.release(m.version))
  })
})

describe('/method', () => {
  it('quotes accuracy.json caveat and measure verbatim, with every gate', async () => {
    const root = await pageFor(href.method())
    const v = root.querySelectorAll('[data-verbatim]').map((e) => e.text)
    expect(v).toContain(accuracy.caveat)
    expect(v).toContain(accuracy.measure)
    for (const [name, g] of Object.entries(accuracy.gates)) {
      const row = root.querySelector(`[data-gate="${name}"]`)
      expect(row, name).not.toBeNull()
      expect(row!.text).toContain(g.result)
    }
  })

  it('explains every withheld reason with its count', async () => {
    const root = await pageFor(href.method())
    const byGate = new Map<string, number>()
    for (const w of r.withheld) byGate.set(w.gate, (byGate.get(w.gate) ?? 0) + 1)
    for (const [gate, n] of byGate) {
      const reason = r.withheld.find((w) => w.gate === gate)!.reason
      expect(root.text).toContain(reason)
      expect(root.querySelectorAll('.c-reasons li').find((li) => li.text.includes(reason))?.text).toContain(n.toLocaleString('en-US'))
    }
  })
})

describe('/corrections and /ai', () => {
  it('/ai links every machine-readable file', async () => {
    const links = mainHrefs(await pageFor(href.ai()))
    for (const h of [href.llms(), href.llmsFull(), href.sitemap(), href.robots(), href.download('cells.json')]) expect(links).toContain(h)
  })
  it('/corrections links to the method and the release', async () => {
    const links = mainHrefs(await pageFor(href.corrections()))
    expect(links).toContain(href.method())
    expect(links).toContain(href.release(m.version))
  })
})

describe('machine-readable endpoints', () => {
  // The endpoints read no context, so they are called with none.
  const call = async (get: unknown) => (await (get as () => Response | Promise<Response>)()).text()

  it('sitemap.xml is sitemapPaths() as absolute URLs, with no trailing slash but the root', async () => {
    const xml = await call(sitemap)
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((x) => x[1])
    expect(locs).toEqual(sitemapPaths().map(href.absolute))
    expect(new Set(locs).size).toBe(locs.length)
    for (const l of locs) expect(l === href.absolute('/') || !l.endsWith('/'), l).toBe(true)
    expect(locs).not.toContain(href.absolute('/404'))
  })

  for (const [name, get] of [['llms.txt', llms], ['llms-full.txt', llmsFull]] as const) {
    it(`${name}: reliance notice verbatim, no banned word, no internal data`, async () => {
      const txt = await call(get)
      expect(txt.startsWith('# open-zoning-rules\n')).toBe(true)
      expect(txt).toContain(m.reliance_notice)
      expect(txt).toContain(accuracy.caveat)
      expect(BANNED_ANYWHERE.test(txt)).toBe(false)
      expect(stripVerbatim(txt).match(BANNED_SITE)?.[0]).toBeUndefined()
      for (const s of internal) expect(txt.includes(s), s.slice(0, 60)).toBe(false)
      expect(txt).not.toMatch(/matched_text|run_id/)
      for (const u of txt.match(/https:\/\/zoning\.umbadvisors\.com[^\s)]*/g) ?? []) {
        const p = new URL(u).pathname
        expect(p === '/' || !p.endsWith('/'), u).toBe(true)
      }
    })
  }

  it('llms.txt links every jurisdiction x use page with published cells, and the full text', async () => {
    const txt = await call(llms)
    const pairs = new Set(r.cells.map((c) => href.absolute(href.jurisdictionUse(c.jurisdiction_id, c.use_class))))
    for (const p of pairs) expect(txt).toContain(`(${p})`)
    expect(txt).toContain(`(${href.absolute(href.llmsFull())})`)
  })

  it('llms-full.txt carries every published cell once, by its citable URL, with its quote verbatim', async () => {
    const txt = await call(llmsFull)
    for (const c of r.cells) {
      const cite = `Cite as: ${href.absolute(href.cell(c))}\n`
      expect(txt.split(cite).length - 1, cite).toBe(1)
      expect(txt).toContain(c.evidence.quote)
    }
  })
})

describe('robots.txt', () => {
  const robots = readFileSync(join(process.cwd(), 'public', 'robots.txt'), 'utf8')
  it('allows search and training bots and points at the sitemap', () => {
    expect(robots).toMatch(/User-agent: \*\nAllow: \//)
    for (const bot of ['GPTBot', 'ClaudeBot', 'CCBot', 'PerplexityBot', 'Google-Extended']) expect(robots).toMatch(new RegExp(`User-agent: ${bot}\\nAllow: /`))
    expect(robots).not.toMatch(/Disallow: \/\s*$/m)
    expect(robots).toContain(`Sitemap: ${href.absolute(href.sitemap())}`)
  })
})
