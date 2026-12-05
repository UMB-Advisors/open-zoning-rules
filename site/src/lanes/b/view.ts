// Lane B data shaping for /use/<use>, /state/<st> and /source/<id> (build plan v0.4.1 section 1).
// Pure functions over release() and the view helpers; nothing here reads a release file.
import { release, type Cell, type GradeView, type Jurisdiction, type PreemptionEffect, type StateRule, type Status, type WithheldCell } from '../../lib/release'
import { STATUS_WORD, countBy, hasDistrictPage, jurisdiction, stateName, useClassName } from '../../lib/view'

export const STATUSES: Status[] = ['permitted', 'conditional', 'prohibited', 'unlisted']

/** Grade beside a status: grade C always carries "unconfirmed" (DESIGN.md, banned list). */
export function gradeText(g: Pick<GradeView, 'grade'>): string {
  return g.grade === 'C' ? 'Grade C, unconfirmed' : `Grade ${g.grade}`
}

/** The labels a cell carries wherever it appears (PRD section 3). */
export function cellLabels(c: Pick<Cell, 'isStale' | 'parcel_specific' | 'code_status'>): string[] {
  const out: string[] = []
  if (c.isStale) out.push('Stale')
  if (c.parcel_specific) out.push('Parcel-specific')
  if (c.code_status === 'unadopted_draft') out.push('Unadopted draft code')
  return out
}

/** A cell's preemption, narrowed so it can go straight to StateLayer. */
export function preemptionOf(c: Cell): { rule: StateRule; effect: PreemptionEffect } | undefined {
  return c.preemption && c.stateRule ? { rule: c.stateRule, effect: c.preemption.effect } : undefined
}

const byCode = (a: { district_code: string }, b: { district_code: string }) =>
  a.district_code.localeCompare(b.district_code, 'en', { numeric: true })

// ---------- /use/<use> ----------
export type Entry =
  | { kind: 'cell'; district_code: string; districtName: string; cell: Cell }
  | { kind: 'withheld'; district_code: string; districtName: string; w: WithheldCell; hasPage: boolean }

export interface UseRow {
  j: Jurisdiction
  /** Every district of the jurisdiction, in the jurisdiction's own order: published or withheld. */
  entries: Entry[]
  counts: Record<Status | 'withheld', number>
  /** True when the jurisdiction x use page exists. */
  hasPairPage: boolean
  published: number
  unconfirmed: number
  /** Counts of each cell label among the row's published cells, e.g. "2 stale". */
  labels: string[]
  /** The distinct state rules the row's published cells sit under. */
  preemptions: { rule: StateRule; effect: PreemptionEffect }[]
}

export function useRows(use: string): UseRow[] {
  const r = release()
  return r.jurisdictions.map((j) => {
    const entries: Entry[] = j.districts.flatMap((d): Entry[] => {
      const cell = r.cells.find((c) => c.jurisdiction_id === j.jurisdiction_id && c.district_code === d.district_code && c.use_class === use)
      if (cell) return [{ kind: 'cell', district_code: d.district_code, districtName: d.district_name, cell }]
      const w = r.withheld.find((x) => x.jurisdiction_id === j.jurisdiction_id && x.district_code === d.district_code && x.use_class === use)
      if (w) return [{ kind: 'withheld', district_code: d.district_code, districtName: d.district_name, w, hasPage: hasDistrictPage(j.jurisdiction_id, d.district_code) }]
      return []
    })
    const counts = { permitted: 0, conditional: 0, prohibited: 0, unlisted: 0, withheld: 0 }
    for (const e of entries) counts[e.kind === 'cell' ? e.cell.status : 'withheld']++
    const cells = entries.flatMap((e) => (e.kind === 'cell' ? [e.cell] : []))
    const seen = new Map<string, { rule: StateRule; effect: PreemptionEffect }>()
    for (const c of cells) { const p = preemptionOf(c); if (p && !seen.has(p.rule.id)) seen.set(p.rule.id, p) }
    return {
      j, entries, counts,
      hasPairPage: cells.length > 0,
      published: cells.length,
      labels: Object.entries(countBy(cells.flatMap(cellLabels), (l) => l)).map(([l, n]) => `${n} ${l.toLowerCase()}`),
      unconfirmed: cells.filter((c) => c.gradeView.grade === 'C').length,
      preemptions: [...seen.values()],
    }
  })
}

/** Rows grouped by state, in release order. */
export function useRowsByState(use: string): { state: string; name: string; rows: UseRow[] }[] {
  const out = new Map<string, UseRow[]>()
  for (const row of useRows(use)) out.set(row.j.state, [...(out.get(row.j.state) ?? []), row])
  return [...out].map(([state, rows]) => ({ state, name: stateName(state), rows }))
}

/** Accessible and hover text for one mark in the register index. */
export function entryLabel(e: Entry): string {
  const where = `${e.district_code} ${e.districtName}`
  if (e.kind === 'withheld') return `${where}: not published`
  const c = e.cell
  const local = `${STATUS_WORD[c.status]}, ${gradeText(c.gradeView).replace(/^Grade/, 'grade')}`
  return c.preemption ? `${where}: under a state rule, read first; local status ${local}` : `${where}: ${local}`
}

// ---------- /state/<st> ----------
export function statesWithRules(): string[] {
  return [...new Set(release().stateRules.map((s) => s.state))]
}

export function rulesFor(st: string): { active: (StateRule & { effect: PreemptionEffect })[]; noneFound: StateRule[] } {
  const rules = release().stateRules.filter((s) => s.state.toLowerCase() === st.toLowerCase())
  return {
    active: rules.filter((s): s is StateRule & { effect: PreemptionEffect } => s.effect !== 'none_found'),
    noneFound: rules.filter((s) => s.effect === 'none_found'),
  }
}

/** Published cells whose preemption cites the rule. */
export function affectedCells(ruleId: string): Cell[] {
  return release().cells.filter((c) => c.preemption?.state_rule_id === ruleId)
}

/** Cells grouped by jurisdiction, in release order, districts in code order. */
export function byJurisdiction(cells: Cell[]): { j: Jurisdiction; cells: Cell[] }[] {
  const ids = [...new Set(cells.map((c) => c.jurisdiction_id))]
  const order = release().jurisdictions.map((j) => j.jurisdiction_id)
  ids.sort((a, b) => order.indexOf(a) - order.indexOf(b))
  return ids.map((id) => ({ j: jurisdiction(id), cells: cells.filter((c) => c.jurisdiction_id === id).sort(byCode) }))
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Borrowing C: the per-state tally shown with a rule's conditions. Computed, never typed. */
export function ruleTally(rule: StateRule, cells: Cell[]): string {
  const use = useClassName(rule.use_class).toLowerCase()
  if (cells.length === 0) return `No published ${use} entry in ${stateName(rule.state)} cites this rule.`
  const js = new Set(cells.map((c) => c.jurisdiction_id)).size
  const counts = countBy(cells, (c) => c.status)
  const local = STATUSES.filter((s) => counts[s]).map((s) => `${counts[s]} ${STATUS_WORD[s].toLowerCase()}`).join(', ')
  return `${plural(cells.length, 'published entry', 'published entries')} for ${use} in ${plural(js, 'jurisdiction')} sit under this rule. Local status as written: ${local}.`
}

export function setbackText(s: NonNullable<StateRule['setbacks']>[number]): { measure: string; from: string } {
  return { measure: `${s.value.toLocaleString('en-US')} ${s.unit}`, from: s.from }
}

// ---------- /source/<id> ----------
export function citedSourceIds(): string[] {
  return [...new Set(release().cells.map((c) => c.source.id))]
}

export function sourceRecord(id: string) {
  const s = release().sources.find((x) => x.source_id === id)
  if (!s) throw new Error(`no source ${id}`)
  return s
}

/** Every published cell citing the source, grouped by use class in taxonomy order. */
export function citingByUse(id: string): { use: string; name: string; cells: Cell[] }[] {
  const cells = release().cells.filter((c) => c.source.id === id)
  return release().useClasses
    .map((u) => ({ use: u.id, name: u.name, cells: cells.filter((c) => c.use_class === u.id).sort(byCode) }))
    .filter((g) => g.cells.length > 0)
}
