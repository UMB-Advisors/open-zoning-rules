// View helpers over release(). Read-only: nothing here changes a released value.
import { href } from './href'
import { release, type Cell, type Jurisdiction, type Status, type StateRule, type TableKeyEntry, type WithheldCell } from './release'

export const STATUS_WORD: Record<Status, string> = {
  permitted: 'Permitted',
  conditional: 'Conditional',
  prohibited: 'Prohibited',
  unlisted: 'Unlisted',
}

export const EFFECT_WORD: Record<StateRule['effect'], string> = {
  state_siting_exclusive: 'State siting',
  state_siting_optional: 'State siting optional',
  local_ban_preempted: 'Local ban preempted',
  local_standards_capped: 'Local standards capped',
  none_found: 'No preemption found',
}

export const STATE_NAME: Record<string, string> = { FL: 'Florida', GA: 'Georgia', VA: 'Virginia' }
export const stateName = (st: string) => STATE_NAME[st.toUpperCase()] ?? st.toUpperCase()

/** Addendum A fix 4: what "not published" means. Withheld renders it with a link to /method. */
export const withheldGloss = 'Not published means the automated checks held this answer back. It is not a yes and not a no.'

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii']
export const roman = (i: number) => ROMAN[i] ?? String(i + 1)

export function useClassName(id: string): string {
  return release().useClasses.find((u) => u.id === id)?.name ?? id
}

export function jurisdiction(id: string): Jurisdiction {
  const j = release().jurisdictions.find((x) => x.jurisdiction_id === id)
  if (!j) throw new Error(`no jurisdiction ${id}`)
  return j
}

/** "Loudoun County, VA" */
export function placeName(j: Jurisdiction): string {
  return `${j.name}, ${j.state}`
}

export function districtName(j: Jurisdiction, code: string): string {
  return j.districts.find((d) => d.district_code === code)?.district_name ?? code
}

/** The committed slug of any district, with or without a page. Throws for an unknown district. */
export function districtSlugFor(jid: string, code: string): string {
  const s = release().slugs.get(jid)?.get(code)
  if (!s) throw new Error(`no district ${code} in ${jid}`)
  return s
}

/** True when the district has at least one published cell, so `/j/<jid>/d/<slug>` exists. */
export function hasDistrictPage(jid: string, code: string): boolean {
  return release().cells.some((c) => c.jurisdiction_id === jid && c.district_code === code)
}

/** True when the jurisdiction has at least one published cell. False means its page is `noindex`. */
export function hasPublishedCells(jid: string): boolean {
  return release().cells.some((c) => c.jurisdiction_id === jid)
}

/** True when a published cell cites the source, so `/source/<id>` exists. */
export function hasSourcePage(id: string): boolean {
  return release().cells.some((c) => c.source.id === id)
}

/** A source date as shown: "date unknown" for null or "unknown". */
export function formatSourceDate(d: string | null | undefined): string {
  return !d || d === 'unknown' ? 'date unknown' : d
}

/** A cell's source date as shown: the source record's `source_date` from sources.json. A cell's own
 *  `source.date` can be the fetch date (67 cells in v0.1.0), so it is used only when no record exists. */
export function sourceDateOf(c: { source: { id: string; date: string | null } }): string {
  const s = release().sources.find((x) => x.source_id === c.source.id)
  return formatSourceDate(s ? s.source_date : c.source.date)
}

/** The stable public URL a cell has (PRD section 3), as citation text. Link it with href.cell(c). */
export function citeAs(c: { jurisdiction_id: string; districtSlug: string; use_class: string }): string {
  return `zoning.umbadvisors.com${href.cell(c)}`
}

export function host(url: string): string {
  try { return new URL(url).host.replace(/^www\./, '') } catch { return url }
}

/** Last path segment, decoded, for a readable source label. */
export function docName(url: string): string {
  try {
    const seg = new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''
    return decodeURIComponent(seg) || host(url)
  } catch { return url }
}

export function cellsFor(jid: string, filter: (c: Cell) => boolean = () => true): Cell[] {
  return release().cells.filter((c) => c.jurisdiction_id === jid && filter(c))
}

export function withheldFor(jid: string, filter: (w: WithheldCell) => boolean = () => true): WithheldCell[] {
  return release().withheld.filter((w) => w.jurisdiction_id === jid && filter(w))
}

/** Verbatim table-key quote for a symbol, when the jurisdiction records one. */
export function tableKey(j: Jurisdiction, symbol: string): TableKeyEntry | undefined {
  return j.table_key?.find((k) => k.symbol === symbol)
}

export function countBy<T>(xs: T[], key: (x: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const x of xs) out[key(x)] = (out[key(x)] ?? 0) + 1
  return out
}

/** Every indexable HTML page (build plan section 1): the sitemap's contents. Leaves out 404 and every
 *  `noindex` page (a jurisdiction with no published cell). check-dist proves it against dist/. */
export function sitemapPaths(): string[] {
  const r = release()
  const cited = [...new Set(r.cells.map((c) => c.source.id))]
  const states = [...new Set(r.stateRules.map((s) => s.state))]
  const pairs = [...new Set(r.cells.map((c) => `${c.jurisdiction_id}|${c.use_class}`))].map((p) => p.split('|'))
  const districts = [...new Set(r.cells.map((c) => `${c.jurisdiction_id}|${c.districtSlug}`))].map((p) => p.split('|'))
  return [
    href.home(),
    ...r.useClasses.map((u) => href.use(u.id)),
    ...states.map((s) => href.state(s)),
    ...cited.map((id) => href.source(id)),
    href.releases(), href.release(r.manifest.version),
    href.about(), href.method(), href.corrections(), href.ai(),
    ...r.jurisdictions.filter((j) => hasPublishedCells(j.jurisdiction_id)).map((j) => href.jurisdiction(j.jurisdiction_id)),
    ...pairs.map(([jid, use]) => href.jurisdictionUse(jid, use)),
    ...districts.map(([jid, slug]) => href.district(jid, slug)),
  ]
}
