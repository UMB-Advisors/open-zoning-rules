// Review fixes on the integrated site (build plan v0.4.1 section 4, review step). Each describe names
// the finding it covers; every test here was run failing first against the unfixed code
// (docs/test-results/site-review-fixes.v0.1.0.md).
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'node-html-parser'
import { beforeAll, describe, expect, it } from 'vitest'
import Cell from '../src/components/Cell.astro'
import StateLayer from '../src/components/StateLayer.astro'
import Method from '../src/pages/method.astro'
import Home from '../src/pages/index.astro'
import ReleasePage from '../src/pages/releases/[version].astro'
import PairPage from '../src/pages/j/[jid]/[use].astro'
import JPage from '../src/pages/j/[jid]/index.astro'
import UsePage from '../src/pages/use/[use].astro'
import { RELEASE_DIR, addMonths, amendmentTouches, gradeView, isPendingAmendment, loadRelease, release, type Amendment } from '../src/lib/release'

const r = release()
let container: AstroContainer
beforeAll(async () => { container = await AstroContainer.create() })
type Component = Parameters<AstroContainer['renderToString']>[0]
// Pages with getStaticPaths type their props as never, so they are passed as unknown and cast, as lane-c.test.ts does.
const render = async (C: unknown, props: Record<string, unknown> = {}, params: Record<string, string> = {}) =>
  parse(await container.renderToString(C as Component, { props, params, request: new Request('https://zoning.umbadvisors.com/') }))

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
      expect(c.gradeView.causes.join(' ')).not.toMatch(/no independent confirmation/i)
      expect(c.gradeView.causes).toContain("Only one reviewer model's answer passed the evidence checks. It agrees with the extracted answer, but grade B needs both reviewers to agree.")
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

// A release copy with one file replaced and its manifest sha256 recomputed, so the hash check passes.
function releaseWith(file: string, body: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'ozr-review-'))
  cpSync(RELEASE_DIR, dir, { recursive: true })
  writeFileSync(join(dir, file), body)
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
  manifest.files.find((f: { path: string }) => f.path === file).sha256 = createHash('sha256').update(body).digest('hex')
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest))
  return dir
}
const amendment = (x: Partial<Amendment>): Amendment => ({
  id: 'amd', jurisdiction_id: 'us-00001', kind: 'moratorium', status: 'active', use_classes: ['datacenter'], districts: ['A'],
  quote: 'q', source: { id: 's', url: 'https://example.gov/m.pdf' }, ...x,
})

describe('amendments follow pipeline/ozr/grade.py _pending, and pending ones show on the cells they touch', () => {
  const cell = { jurisdiction_id: 'us-00001', district_code: 'A', use_class: 'datacenter' }
  it('matches the * wildcard in use_classes and districts', () => {
    expect(amendmentTouches(amendment({ districts: ['*'] }), cell)).toBe(true)
    expect(amendmentTouches(amendment({ use_classes: ['*'], districts: ['*'] }), cell)).toBe(true)
    expect(amendmentTouches(amendment({ districts: ['B'] }), cell)).toBe(false)
    expect(amendmentTouches(amendment({ jurisdiction_id: 'us-00002', districts: ['*'] }), cell)).toBe(false)
  })
  it('counts only moratoria and pending text amendments not expired, withdrawn or repealed', () => {
    expect(isPendingAmendment(amendment({ kind: 'moratorium', status: 'active' }))).toBe(true)
    expect(isPendingAmendment(amendment({ kind: 'moratorium', status: 'adopted' }))).toBe(true)
    expect(isPendingAmendment(amendment({ kind: 'pending_text_amendment', status: 'introduced' }))).toBe(true)
    expect(isPendingAmendment(amendment({ kind: 'pending_text_amendment', status: 'withdrawn' }))).toBe(false)
    expect(isPendingAmendment(amendment({ kind: 'moratorium', status: 'expired' }))).toBe(false)
    expect(isPendingAmendment(amendment({ kind: 'use_determination', status: 'pending' }))).toBe(false)
    expect(isPendingAmendment(amendment({ kind: 'adopted_text_amendment', status: 'adopted' }))).toBe(false)
  })
  it('keeps the Stale label and its cause on a cell the release already marked stale, without a second drop', () => {
    const c = r.cells.find((x) => x.confidence === 'C' && !x.isStale)!
    const { view, isStale } = gradeView({ ...c, stale: true }, c.checked_at, 12, false)
    expect(isStale).toBe(true)
    expect(view.grade).toBe('C')
    expect(view.causes.some((x) => /stale/i.test(x))).toBe(true)
  })
  it('a countywide moratorium in force makes every cell it touches stale and shows on the cell; a withdrawn one does nothing', async () => {
    const c = r.cells.find((x) => x.confidence === 'B' && !x.isStale)!
    const base = JSON.parse(readFileSync(join(RELEASE_DIR, 'amendments.json'), 'utf8'))
    const mor = { id: 'test-moratorium', jurisdiction_id: c.jurisdiction_id, kind: 'moratorium', status: 'active', dates: { effective: '2026-09-01' }, use_classes: [c.use_class], districts: ['*'], quote: 'No application for this use shall be accepted during the moratorium.', section: 'Ord. 1', source: { id: 'm', url: 'https://example.gov/m.pdf' } }
    const loaded = loadRelease(releaseWith('amendments.json', JSON.stringify([...base, mor])), '2026-11-30')
    const touched = loaded.cells.filter((x) => x.jurisdiction_id === c.jurisdiction_id && x.use_class === c.use_class)
    expect(touched.length).toBeGreaterThan(1)
    for (const x of touched) expect(x.isStale).toBe(true)
    const got = touched.find((x) => x.district_code === c.district_code)!
    expect(got.gradeView.grade).toBe('C')
    const html = await render(Cell, { cell: got, heading: 'h' })
    expect(html.querySelectorAll('[data-verbatim]').some((e) => e.text.includes(mor.quote))).toBe(true)
    expect(html.querySelector(`a[href="${mor.source.url}"]`)).not.toBeNull()

    const withdrawn = { ...mor, id: 'test-withdrawn', kind: 'pending_text_amendment', status: 'withdrawn', districts: [c.district_code] }
    const w = loadRelease(releaseWith('amendments.json', JSON.stringify([...base, withdrawn])), '2026-11-30').cells.find((x) => x.jurisdiction_id === c.jurisdiction_id && x.district_code === c.district_code && x.use_class === c.use_class)!
    expect(w.isStale).toBe(false)
    expect(w.gradeView.grade).toBe('B')
  })
})

describe('/method counts pending amendments and moratoria, not every amendment record', () => {
  it('reports the pending count beside the sentence about pending records', async () => {
    const n = r.amendments.filter(isPendingAmendment).length
    expect(r.amendments.length).not.toBe(n)
    const text = (await render(Method)).text.replace(/\s+/g, ' ')
    expect(text).toContain(`Pending text amendments and moratoria in force do not change an answer. They are kept as separate records (${n} in this release)`)
  })
})

describe('Cell shows the table key for a blank table cell (symbol "")', () => {
  it('quotes the key for blank on /j/us-51107/d/r1#battery_storage', async () => {
    const c = r.cells.find((x) => x.jurisdiction_id === 'us-51107' && x.district_code === 'R1' && x.use_class === 'battery_storage')!
    expect(c.evidence.kind).toBe('table')
    expect(c.evidence.symbol).toBe('')
    const key = r.jurisdictions.find((j) => j.jurisdiction_id === c.jurisdiction_id)!.table_key!.find((k) => k.symbol === '')!
    const html = await render(Cell, { cell: c, heading: 'h' })
    expect(html.querySelector('.ra-tkey [data-verbatim]')?.text).toBe(key.quote)
  })
})

describe('the source date comes from sources.json, never the fetch date a cell carries', () => {
  it('Fauquier BP utility_generation shows "date unknown", as /source/us-51061-zo-art3 does', async () => {
    const c = r.cells.find((x) => x.jurisdiction_id === 'us-51061' && x.district_code === 'BP' && x.use_class === 'utility_generation')!
    expect(c.source.date).toBe('2026-10-10')
    expect(r.sources.find((s) => s.source_id === c.source.id)!.source_date).toBe('unknown')
    const html = await render(Cell, { cell: c, heading: 'h' })
    const row = html.querySelectorAll('.ra-chain li').find((li) => li.text.includes('Source date'))!
    expect(row.querySelector('.v')!.text).toBe('date unknown')
    const { llmsFullTxt } = await import('../src/lanes/c/machine')
    expect(llmsFullTxt()).toContain(`Source: ${c.source.url} (date unknown).`)
    expect(llmsFullTxt()).not.toContain(`Source: ${c.source.url} (2026-10-10).`)
  })
})

describe('StateLayer full mode shows the rule setbacks', () => {
  it('the Lake County cannabis pair page shows the 500 ft school setback of fl-cannabis_cultivation_processing', async () => {
    const rule = r.stateRules.find((s) => s.id === 'fl-cannabis_cultivation_processing')!
    expect(rule.setbacks?.length).toBeGreaterThan(0)
    const html = await render(StateLayer, { rule, effect: rule.effect })
    const s = rule.setbacks![0]
    const text = html.text.replace(/\s+/g, ' ')
    expect(text).toContain(`${s.value.toLocaleString('en-US')} ${s.unit} from ${s.from}`)
    expect(html.querySelectorAll('[data-verbatim]').some((e) => e.text === s.from)).toBe(true)
  })
})

describe('a none_found state rule is shown with its conditions, never as a settled negative', () => {
  const verbatim = (html: ReturnType<typeof parse>) => html.querySelectorAll('[data-verbatim]').map((e) => e.text.replace(/\s+/g, ' ').trim())
  // Lake County (us-12069) has no published datacenter answer, so it has no pair page; Santa Rosa does.
  for (const [jid, use, id] of [['us-12113', 'datacenter', 'fl-datacenter'], ['us-12113', 'warehouse_distribution', 'fl-warehouse_distribution'], ['us-51107', 'datacenter', 'va-datacenter']]) {
    it(`/j/${jid}/${use} shows every condition of ${id}`, async () => {
      const rule = r.stateRules.find((s) => s.id === id)!
      expect(rule.effect).toBe('none_found')
      const html = await render(PairPage, {}, { jid, use })
      expect(html.text).not.toContain('read as written')
      const v = verbatim(html)
      for (const c of rule.conditions!) expect(v).toContain(c.replace(/\s+/g, ' ').trim())
    })
  }
  it('/j/us-12069 shows every none_found rule with its conditions', async () => {
    const none = r.stateRules.filter((s) => s.state === 'FL' && s.effect === 'none_found')
    const html = await render(JPage, { j: r.jurisdictions.find((j) => j.jurisdiction_id === 'us-12069') }, { jid: 'us-12069' })
    const v = verbatim(html)
    for (const rule of none) for (const c of rule.conditions ?? []) expect(v).toContain(c.replace(/\s+/g, ' ').trim())
  })
})

describe('llms-full.txt carries every published answer in full, with the state rule narrowing', () => {
  const blockOf = async (c: (typeof r.cells)[number]) => {
    const { llmsFullTxt } = await import('../src/lanes/c/machine')
    const { href } = await import('../src/lib/href')
    const txt = llmsFullTxt()
    const end = txt.indexOf(`Cite as: ${href.absolute(href.cell(c))}`)
    expect(end).toBeGreaterThan(0)
    return txt.slice(txt.lastIndexOf('\n### ', end), end)
  }
  it('a GA lp_gas entry carries the preemption text and every condition of ga-lp_gas', async () => {
    const { PREEMPTION_TEXT } = await import('../src/lib/release')
    const c = r.cells.find((x) => x.preemption?.state_rule_id === 'ga-lp_gas')!
    const b = await blockOf(c)
    expect(b).toContain(PREEMPTION_TEXT[c.preemption!.effect])
    for (const x of c.stateRule!.conditions!) expect(b).toContain(x)
  })
  it('an entry under a none_found rule carries the rule conditions', async () => {
    const rule = r.stateRules.find((s) => s.id === 'va-datacenter')!
    const c = r.cells.find((x) => x.jurisdiction_id.startsWith('us-51') && x.use_class === 'datacenter')!
    const b = await blockOf(c)
    for (const x of rule.conditions!) expect(b).toContain(x)
  })
  it('a blank table cell keeps its row, column, blank symbol and table key', async () => {
    const c = r.cells.find((x) => x.jurisdiction_id === 'us-51107' && x.district_code === 'R1' && x.use_class === 'battery_storage')!
    const key = r.jurisdictions.find((j) => j.jurisdiction_id === 'us-51107')!.table_key!.find((k) => k.symbol === '')!
    const b = await blockOf(c)
    expect(b).toContain(`Table: row "${c.evidence.row_label}", column "${c.evidence.column_header}", symbol "" (blank cell).`)
    expect(b).toContain(key.quote)
  })
  it('an absence entry keeps its search-term hits, explained', async () => {
    const c = r.cells.find((x) => x.absence_hits && x.absence_hits.length > 0)!
    const b = await blockOf(c)
    for (const h of c.absence_hits!) { expect(b).toContain(h.reason); expect(b).toContain(h.quote) }
  })
})

describe('a count of preempted local bans is never a plain "prohibited"', () => {
  it('/use/battery_storage puts the state rule before the Loudoun counts and marks the preempted ones', async () => {
    const pre = r.cells.filter((c) => c.jurisdiction_id === 'us-51107' && c.use_class === 'battery_storage' && c.status === 'prohibited' && c.preemption)
    expect(pre.length).toBeGreaterThan(0)
    const html = await render(UsePage, {}, { use: 'battery_storage' })
    const row = html.querySelectorAll('.b-table tbody tr').find((tr) => tr.querySelector('th a')?.getAttribute('href')?.includes('us-51107'))!
    const text = row.text.replace(/\s+/g, ' ')
    expect(text).toMatch(/Local ban preempted/)
    expect(text).toContain(`${pre.length} under a state rule`)
    expect(text.indexOf('Local ban preempted')).toBeLessThan(text.indexOf(`${pre.length} under a state rule`))
  })
  it('/j/us-51107/battery_storage gives the state rule count before the status tally', async () => {
    const html = await render(PairPage, {}, { jid: 'us-51107', use: 'battery_storage' })
    const tally = html.querySelector('.ra-lhead__tally')!.text.replace(/\s+/g, ' ')
    expect(tally).toMatch(/under a state rule/)
    expect(tally.indexOf('under a state rule')).toBeLessThan(tally.indexOf('Prohibited'))
  })
})

describe('table evidence is not presented as the code verbatim', () => {
  it('the home "How to read an answer" and /method describe a table row as the extractor read it', async () => {
    const home = (await render(Home)).text.replace(/\s+/g, ' ')
    expect(home).not.toContain('exactly as it reads in the code')
    expect(home).toContain('as the extractor read it')
    const method = (await render(Method)).text.replace(/\s+/g, ' ')
    expect(method).not.toContain('Every quote must appear in the source text as written')
    expect(method).toContain('the row label and the column header must each appear in the source')
  })
})

describe('raw withheld gate ids never reach page copy or attributes', () => {
  it('/releases/0.1.0 and /method say why in words, with no gate id', async () => {
    const gates = [...new Set(r.withheld.map((w) => w.gate))]
    const rel = await render(ReleasePage, {}, { version: r.manifest.version })
    const relText = rel.text.replace(/\s+/g, ' ')
    for (const g of gates) expect(relText).not.toMatch(new RegExp(`held back at ${g}\\b`))
    expect(relText).toContain('not confirmed against the source text')
    const method = await render(Method)
    expect(method.querySelectorAll('[data-withheld-gate]')).toHaveLength(0)
    const attrs = method.querySelectorAll('.c-reasons *').flatMap((e) => Object.values(e.attributes))
    for (const g of gates) expect(attrs).not.toContain(g)
  })
})
