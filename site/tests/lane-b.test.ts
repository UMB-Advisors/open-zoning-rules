// Lane B: /use/<use>, /state/<st> and /source/<id> (build plan v0.4.1 sections 1 and 4).
// The helper tests run on the release; the page tests read the built dist/, so run `pnpm build` first.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parse, type HTMLElement } from 'node-html-parser'
import { describe, expect, it } from 'vitest'
import { checkDist } from '../scripts/check-dist.mjs'
import { releaseDirFromEnv } from '../scripts/release-dir.mjs'
import { affectedCells, byJurisdiction, citedSourceIds, citingByUse, gradeText, ruleTally, rulesFor, sourceRecord, statesWithRules, useRows } from '../src/lanes/b/view'
import { SITE } from '../src/lib/config'
import { href } from '../src/lib/href'
import { release, unlistedRuleText } from '../src/lib/release'
import { districtSlugFor, formatSourceDate, hasDistrictPage, sitemapPaths } from '../src/lib/view'

const r = release()
const DIST = resolve('dist')
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

function page(path: string): HTMLElement {
  const f = join(DIST, path.replace(/^\//, ''), 'index.html')
  if (!existsSync(f)) throw new Error(`${path} is not built: no ${f}. Run pnpm build before pnpm test.`)
  return parse(readFileSync(f, 'utf8'))
}

/** A preemption tag must come before the status mark it lies over, in source order. */
function tagBeforeMark(el: HTMLElement): boolean {
  const s = el.outerHTML
  const tag = s.indexOf('ra-state--tag')
  return tag >= 0 && tag < s.indexOf('class="smark')
}

describe('lane B helpers', () => {
  it('grade C always reads unconfirmed', () => {
    expect(gradeText({ grade: 'C' })).toBe('Grade C, unconfirmed')
    expect(gradeText({ grade: 'B' })).toBe('Grade B')
  })
  it('each use row accounts for every district once, published or withheld', () => {
    for (const u of r.useClasses) for (const row of useRows(u.id)) {
      expect(row.entries.map((e) => e.district_code)).toEqual(row.j.districts.map((d) => d.district_code))
    }
  })
  it('the tally counts the cells under the rule', () => {
    const rule = r.stateRules.find((s) => s.id === 'va-battery_storage')!
    const cells = affectedCells(rule.id)
    expect(cells.length).toBe(r.cells.filter((c) => c.preemption?.state_rule_id === rule.id).length)
    expect(ruleTally(rule, cells)).toMatch(new RegExp(`^${cells.length} published entries for battery energy storage in \\d+ jurisdictions`))
  })
  it('route sets match the sitemap paths', () => {
    const lane = sitemapPaths().filter((p) => /^\/(use|state|source)\//.test(p)).sort()
    const ours = [...r.useClasses.map((u) => href.use(u.id)), ...statesWithRules().map(href.state), ...citedSourceIds().map(href.source)].sort()
    expect(ours).toEqual(lane)
    expect(ours.length).toBe(7 + 3 + 12)
  })
})

describe('/use/<use>', () => {
  for (const u of r.useClasses) {
    it(`${u.id}: notice, every district once, marks link only to pages that exist`, () => {
      const root = page(href.use(u.id))
      expect(norm(root.text)).toContain(norm(r.manifest.reliance_notice))
      for (const row of useRows(u.id)) {
        const el = root.querySelector(`[data-jid="${row.j.jurisdiction_id}"]`)
        expect(el, row.j.jurisdiction_id).not.toBeNull()
        const marks = el!.querySelectorAll('[data-entry]')
        expect(marks.length).toBe(row.j.districts.length)
        for (const e of row.entries) {
          const m = marks.find((x) => x.getAttribute('data-entry') === e.district_code)!
          const a = m.querySelector('a')
          if (e.kind === 'cell') expect(a?.getAttribute('href')).toBe(href.cell(e.cell))
          else if (hasDistrictPage(row.j.jurisdiction_id, e.district_code)) expect(a?.getAttribute('href')).toBe(href.cell({ jurisdiction_id: row.j.jurisdiction_id, districtSlug: districtSlugFor(row.j.jurisdiction_id, e.district_code), use_class: u.id }))
          else expect(a).toBeNull()
          expect(m.querySelector(e.kind === 'cell' ? `.smark--${e.cell.status}` : '.smark--withheld')).not.toBeNull()
        }
        if (row.preemptions.length) expect(tagBeforeMark(el!), `${row.j.jurisdiction_id} tag first`).toBe(true)
        const head = norm(el!.querySelector('.b-index__head')?.text ?? '')
        if (row.counts.unlisted > 0) expect(head, `${row.j.jurisdiction_id} unlisted rule`).toContain(unlistedRuleText(row.j.unlisted_rule))
        const published = row.entries.length - row.counts.withheld
        if (published > 0) expect(head, `${row.j.jurisdiction_id} grades`).toContain(`${row.unconfirmed} of ${published} grade C, unconfirmed`)
      }
    })
  }
})

describe('/state/<st>', () => {
  for (const st of statesWithRules()) {
    it(`${st}: active rules through StateLayer with their cells; none_found in a plain list`, () => {
      const root = page(href.state(st))
      expect(norm(root.text)).toContain(norm(r.manifest.reliance_notice))
      const { active, noneFound } = rulesFor(st)
      for (const rule of active) {
        const block = root.querySelector(`#${rule.id}`)
        expect(block?.classList.contains('ra-state--full'), rule.id).toBe(true)
        expect(norm(root.text)).toContain(ruleTally(rule, affectedCells(rule.id)))
        const hrefs = new Set(root.querySelectorAll(`[data-rule="${rule.id}"] a`).map((a) => a.getAttribute('href')))
        for (const c of affectedCells(rule.id)) expect(hrefs.has(href.cell(c)), href.cell(c)).toBe(true)
        for (const { j, cells } of byJurisdiction(affectedCells(rule.id))) {
          if (!cells.some((c) => c.status === 'unlisted')) continue
          const group = root.querySelector(`[data-rule="${rule.id}"] [data-jid="${j.jurisdiction_id}"]`)
          expect(norm(group?.text ?? ''), `${rule.id} ${j.jurisdiction_id} unlisted rule`).toContain(unlistedRuleText(j.unlisted_rule))
        }
      }
      const list = root.querySelector('ul.b-none')
      expect(list).not.toBeNull()
      expect(list!.querySelectorAll(':scope > li').length).toBe(noneFound.length)
      expect(list!.querySelector('.ra-state')).toBeNull()
      for (const rule of noneFound) for (const c of rule.conditions ?? []) {
        expect(list!.querySelectorAll('[data-verbatim]').some((e) => e.text === c), c).toBe(true)
      }
      for (const a of root.querySelectorAll('a')) expect(a.getAttribute('href')?.trim(), a.outerHTML).toBeTruthy()
    })
  }
})

describe('/source/<id>', () => {
  for (const id of citedSourceIds()) {
    it(`${id}: date, every citing cell once, tag before mark, grade beside status`, () => {
      const root = page(href.source(id))
      expect(norm(root.text)).toContain(norm(r.manifest.reliance_notice))
      expect(root.querySelector('[data-source-date]')?.text).toBe(formatSourceDate(sourceRecord(id).source_date))
      const cells = citingByUse(id).flatMap((g) => g.cells)
      const rows = root.querySelectorAll('[data-entry]')
      expect(rows.map((x) => x.querySelector('a.b-entry')?.getAttribute('href')).sort()).toEqual(cells.map((c) => href.cell(c)).sort())
      for (const c of cells) {
        const row = rows.find((x) => x.querySelector('a.b-entry')?.getAttribute('href') === href.cell(c))!
        expect(row.text).toContain(gradeText(c.gradeView))
        if (c.preemption) expect(tagBeforeMark(row)).toBe(true)
        if (c.code_status === 'unadopted_draft') expect(row.text).toContain('Unadopted draft code')
      }
    })
  }
})

describe('lane B routes pass check-dist', () => {
  it('no failure on /use, /state or /source pages, beyond links into lanes not merged yet', () => {
    if (!existsSync(DIST)) throw new Error('no dist/: run pnpm build before pnpm test')
    const failures = checkDist({ distDir: DIST, releaseDir: releaseDirFromEnv(), slugsPath: resolve('src/data/slugs.json'), site: SITE })
    // Other lanes build /j/**, /releases, /about, /method and the rest, and the home page's #pick; until
    // integration those targets are missing from this lane's dist/. Links into lane B's routes always count.
    const otherLane = (d: string) => /^\/(?!use\/|state\/|source\/)\S*( has no page|: no id )/.test(d)
    const ours = failures.filter((x) => /^(use|state|source)\//.test(x.file))
      .filter((x) => !(x.check === 'links' && otherLane(x.detail)))
    expect(ours).toEqual([])
  })
})
