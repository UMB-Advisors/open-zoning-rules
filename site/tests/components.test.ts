// Renders the frozen components through Astro's container API and checks the contracts the lanes
// and check-dist rely on (build plan v0.4.1 section 2, components).
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { beforeAll, describe, expect, it } from 'vitest'
import Cell from '../src/components/Cell.astro'
import Layout from '../src/components/Layout.astro'
import Reliance from '../src/components/Reliance.astro'
import StateLayer from '../src/components/StateLayer.astro'
import Withheld from '../src/components/Withheld.astro'
import { href } from '../src/lib/href'
import { release } from '../src/lib/release'

const r = release()
let container: AstroContainer
beforeAll(async () => { container = await AstroContainer.create() })

describe('Cell', () => {
  it('carries its key, a resolving "Cite as" link and the definition, verbatim', async () => {
    const c = r.cells.find((x) => x.definition_evidence)!
    const html = parse(await container.renderToString(Cell, { props: { cell: c, heading: 'h', id: c.use_class } }))
    expect(html.querySelectorAll('[data-cell-key]').map((e) => e.getAttribute('data-cell-key'))).toEqual([`${c.jurisdiction_id}/${c.districtSlug}/${c.use_class}`])
    expect(html.querySelector('.ra-cell__cite a')?.getAttribute('href')).toBe(href.cell(c))
    const verbatim = html.querySelectorAll('[data-verbatim]').map((e) => e.text).join('\n')
    expect(verbatim).toContain(c.evidence.quote)
    expect(verbatim).toContain(c.definition_evidence!.quote)
    expect(html.querySelector(`a[href="${href.source(c.source.id)}"]`)).not.toBeNull()
    expect(html.querySelector(`a[href="${c.source.url}"]`)).not.toBeNull()
  })
  it('puts notes inside data-verbatim', async () => {
    const c = r.cells.find((x) => x.notes?.includes('use determination'))!
    const html = parse(await container.renderToString(Cell, { props: { cell: c, heading: 'h' } }))
    expect(html.querySelectorAll('[data-verbatim]').some((e) => e.text.includes(c.notes!))).toBe(true)
  })
  it('renders the table key for table evidence', async () => {
    const c = r.cells.find((x) => x.evidence.kind === 'table' && x.jurisdiction_id === 'us-51107' && x.evidence.symbol === 'P')!
    const j = r.jurisdictions.find((x) => x.jurisdiction_id === c.jurisdiction_id)!
    const key = j.table_key!.find((k) => k.symbol === 'P')!
    const html = parse(await container.renderToString(Cell, { props: { cell: c, heading: 'h' } }))
    expect(html.querySelectorAll('[data-verbatim]').some((e) => e.text.includes(key.quote))).toBe(true)
  })
  it('in tag mode shows a short linked preemption tag, not the rule in full', async () => {
    const c = r.cells.find((x) => x.preemption && x.stateRule?.conditions?.length)!
    const html = parse(await container.renderToString(Cell, { props: { cell: c, heading: 'h', stateMode: 'tag', stateRefId: 'state-rule' } }))
    expect(html.querySelector('.ra-state--tag a')?.getAttribute('href')).toBe('#state-rule')
    expect(html.text).not.toContain(c.stateRule!.conditions![0])
  })
})

describe('StateLayer', () => {
  it('frames the conditions as "The rule covers only this", with a tally, all verbatim', async () => {
    const rule = r.stateRules.find((s) => s.effect !== 'none_found' && s.conditions?.length)!
    const effect = rule.effect as Exclude<typeof rule.effect, 'none_found'>
    const html = parse(await container.renderToString(StateLayer, { props: { rule, effect, tally: '3 districts sit under this rule.' } }))
    expect(html.text).toContain('The rule covers only this')
    expect(html.text).toContain('3 districts sit under this rule.')
    const verbatim = html.querySelectorAll('[data-verbatim]').map((e) => e.text).join('\n')
    expect(verbatim).toContain(rule.quote!)
    for (const x of rule.conditions!) expect(verbatim).toContain(x)
  })
  it('never renders an empty link', async () => {
    const base = r.stateRules.find((s) => s.effect !== 'none_found')!
    const rule = { ...base, url: undefined }
    const effect = base.effect as Exclude<typeof base.effect, 'none_found'>
    for (const mode of ['full', 'ref', 'tag'] as const) {
      const html = parse(await container.renderToString(StateLayer, { props: { rule, effect, mode } }))
      for (const a of html.querySelectorAll('a')) expect(a.getAttribute('href') || '').not.toBe('')
    }
  })
})

describe('Withheld and Reliance', () => {
  it('glosses a withheld cell and links to /method', async () => {
    const html = parse(await container.renderToString(Withheld, { props: { w: r.withheld[0], heading: 'h' } }))
    expect(html.querySelector(`a[href="${href.method()}"]`)).not.toBeNull()
    expect(html.text).toContain(r.withheld[0].reason)
  })
  it('renders the notice verbatim', async () => {
    const html = parse(await container.renderToString(Reliance, { props: {} }))
    expect(html.querySelector('[data-verbatim]')?.text).toBe(r.manifest.reliance_notice)
  })
})

describe('Layout', () => {
  const render = (props: Record<string, unknown>, path = '/j/us-51107') =>
    container.renderToString(Layout, { props: { title: 't', description: 'd', ...props }, request: new Request(`https://zoning.umbadvisors.com${path}`) }).then(parse)
  it('has no robots meta unless asked, and a canonical URL with no trailing slash', async () => {
    const html = await render({})
    expect(html.querySelector('meta[name="robots"]')).toBeNull()
    expect(html.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://zoning.umbadvisors.com/j/us-51107')
    expect((await render({ noindex: true })).querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')
  })
  it('links the nav and footer, marks the disclaimer and loads no remote fonts', async () => {
    const html = await render({})
    const links = html.querySelectorAll('a').map((a) => a.getAttribute('href'))
    for (const h of ['/#pick', '/releases/0.1.0', '/about', '/method', '/releases', '/corrections', '/ai']) expect(links).toContain(h)
    expect(html.querySelector('[data-disclaimer]')).not.toBeNull()
    expect(html.toString()).not.toMatch(/fonts\.(googleapis|gstatic)\.com/)
  })
  it('emits Organization, BreadcrumbList and page JSON-LD, with < escaped', async () => {
    const html = await render({ breadcrumbs: [{ name: 'Loudoun County', href: '/j/us-51107' }], jsonLd: { '@type': 'Dataset', name: '</script>' } })
    const blocks = html.querySelectorAll('script[type="application/ld+json"]').map((s) => JSON.parse(s.rawText))
    const types = blocks.map((b) => b['@type'])
    expect(types).toEqual(expect.arrayContaining(['Organization', 'BreadcrumbList', 'Dataset']))
    expect(html.toString()).not.toContain('"</script>"')
    const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList')
    expect(crumbs.itemListElement.at(-1).item).toBe('https://zoning.umbadvisors.com/j/us-51107')
    expect(html.querySelector('nav[aria-label="Breadcrumb"] a[href="/j/us-51107"]')).not.toBeNull()
  })
})
