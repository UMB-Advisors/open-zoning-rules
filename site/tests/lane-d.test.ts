// Lane D: the home page (build plan v0.4.1, section 1 row `/` and section 4 lane D).
// Renders src/pages/index.astro through Astro's container API, as tests/components.test.ts does.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse, type HTMLElement } from 'node-html-parser'
import { beforeAll, describe, expect, it } from 'vitest'
import Home from '../src/pages/index.astro'
import { href } from '../src/lib/href'
import { release } from '../src/lib/release'
import { tableKey } from '../src/lib/view'

const r = release()
let page: HTMLElement
beforeAll(async () => {
  const container = await AstroContainer.create()
  page = parse(await container.renderToString(Home, { request: new Request('https://zoning.umbadvisors.com/') }))
})

const hrefs = (sel: string) => page.querySelectorAll(sel).map((a) => a.getAttribute('href'))

describe('home: the place x use index links', () => {
  it('links every place name to its jurisdiction page', () => {
    const want = r.jurisdictions.map((j) => href.jurisdiction(j.jurisdiction_id))
    expect(want).toHaveLength(10)
    expect(hrefs('#pick .h-place a').sort()).toEqual([...want].sort())
  })

  it('links every use heading to its use page', () => {
    const want = r.useClasses.map((u) => href.use(u.id))
    expect(want).toHaveLength(7)
    expect(hrefs('#pick .h-row--head a').sort()).toEqual([...want].sort())
  })

  it('links all 45 counts to their jurisdiction x use page, each with that pair\'s district count', () => {
    const pairs = new Map<string, Set<string>>()
    for (const c of r.cells) {
      const k = href.jurisdictionUse(c.jurisdiction_id, c.use_class)
      pairs.set(k, (pairs.get(k) ?? new Set()).add(c.district_code))
    }
    expect(pairs.size).toBe(45)
    const links = page.querySelectorAll('#pick .h-row:not(.h-row--head) .h-slot a')
    expect(links.map((a) => a.getAttribute('href')).sort()).toEqual([...pairs.keys()].sort())
    for (const a of links) {
      const n = Number(a.text.replace(/\D+/g, ' ').trim())
      expect(n, a.getAttribute('href') ?? '').toBe(pairs.get(a.getAttribute('href')!)!.size)
    }
  })

  it('offers every use page outside the column headings, which phones hide', () => {
    const want = r.useClasses.map((u) => href.use(u.id))
    expect(hrefs('#pick .h-uses a').sort()).toEqual([...want].sort())
    expect(page.querySelector('#pick .h-uses')?.closest('.h-row--head')).toBeFalsy()
  })

  it('links every state header to its state page', () => {
    const want = [...new Set(r.jurisdictions.map((j) => j.state))].map((s) => href.state(s))
    expect(want).toHaveLength(3)
    expect(hrefs('#pick .h-state a').sort()).toEqual([...want].sort())
  })

  it('drops the "get theirs in the build" line and every prototype link', () => {
    expect(page.text).not.toContain('get theirs in the build')
    expect(page.querySelectorAll('a').filter((a) => a.getAttribute('href')?.startsWith('/directions'))).toEqual([])
  })

  it('keeps the approved fold and the index wording', () => {
    expect(page.querySelector('#h-title')?.text).toBe('What does the local zoning code say about building a data center here?')
    expect(page.querySelector('.h-who')?.text).toBe('For site selectors and developers, planners, attorneys, journalists, and anyone who needs the source, not a summary.')
    expect(page.querySelector('.h-fold .ra-rely [data-verbatim]')?.text).toBe(r.manifest.reliance_notice)
    expect(page.querySelector('#h-pick-title')?.text).toBe('Pick a place, then a use')
  })
})

describe('home: How to read an answer', () => {
  const sig = r.cells.find((c) => c.jurisdiction_id === 'us-51107' && c.district_code === 'R1' && c.use_class === 'battery_storage')!
  const read = () => page.querySelector('#read')!

  it('sits below the index, built from one real cell', () => {
    expect(read()).not.toBeNull()
    expect(read().querySelector('h2')?.text).toBe('How to read an answer')
    const html = page.toString()
    expect(html.indexOf('id="pick"')).toBeLessThan(html.indexOf('id="read"'))
    expect(sig.preemption && sig.stateRule).toBeTruthy()
  })

  it('quotes the cell, its table key and its note verbatim', () => {
    const verbatim = read().querySelectorAll('[data-verbatim]').map((e) => e.text)
    const key = tableKey(r.jurisdictions.find((j) => j.jurisdiction_id === sig.jurisdiction_id)!, sig.evidence.symbol ?? '')!
    expect(key).toBeTruthy()
    for (const s of [sig.evidence.quote, key.quote, sig.notes!, sig.evidence.row_label!, sig.evidence.column_header!, sig.stateRule!.quote!]) {
      expect(verbatim.some((t) => t.includes(s)), s).toBe(true)
    }
  })

  it('puts the state rule before the local status in source order (no-JS and reduced motion read this)', () => {
    const html = read().toString()
    const state = html.indexOf('class="ra-state ')
    const status = html.indexOf('class="ra-stamp')
    expect(state).toBeGreaterThan(-1)
    expect(status).toBeGreaterThan(state)
    for (const c of sig.stateRule!.conditions!) expect(read().text).toContain(c)
  })

  it('cites the entry at its own URL and links on to its landing page', () => {
    const links = read().querySelectorAll('a').map((a) => a.getAttribute('href'))
    expect(links).toContain(href.cell(sig))
    expect(links).toContain(href.jurisdictionUse(sig.jurisdiction_id, sig.use_class))
  })

  it('shows the grade beside the status, and its causes when grade C', () => {
    const g = sig.gradeView
    expect(read().text).toContain(`Grade ${g.grade}`)
    if (g.grade === 'C') expect(read().text).toContain('unconfirmed')
    for (const c of g.causes) expect(read().text).toContain(c)
  })
})

describe('home: addendum A fix 1 (the state sheet never covers the chain)', () => {
  const css = readFileSync(resolve(__dirname, '../src/pages/home.css'), 'utf8')

  it('never uses the prototype stage, whose frozen live rules overlay the chain', () => {
    expect(page.querySelector('.ra-seq')).toBeNull()
    expect(page.querySelector('#read .h-read__state')).not.toBeNull()
  })

  it('never positions the state sheet out of flow', () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.includes('__state'))
    expect(rules.length).toBeGreaterThan(0)
    for (const [, sel, body] of rules) expect(body, sel.trim()).not.toMatch(/position\s*:\s*(absolute|fixed)/)
  })
})
