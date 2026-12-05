// Lane A helpers: page sets and derived wording for /j/<jid>, /j/<jid>/<use> and /j/<jid>/d/<slug>.
// Built only on release() and the exported view helpers; nothing here re-reads a release file.
import { release, type Cell, type Jurisdiction, type PreemptionEffect, type Source, type StateRule, type Status } from '../../lib/release'
import { STATUS_WORD, countBy, hasDistrictPage, hasSourcePage, stateName, useClassName } from '../../lib/view'

export const STATUSES: Status[] = ['permitted', 'conditional', 'prohibited', 'unlisted']

/** District codes in reading order: numeric runs compare as numbers (R1, R2, R10). */
export const byCode = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })

/** Every jurisdiction x use pair with at least one published cell: the 45 pair pages. */
export function pairs(): { jid: string; use: string }[] {
  const r = release()
  const seen = new Set(r.cells.map((c) => `${c.jurisdiction_id}|${c.use_class}`))
  return r.jurisdictions.flatMap((j) => r.useClasses
    .filter((u) => seen.has(`${j.jurisdiction_id}|${u.id}`))
    .map((u) => ({ jid: j.jurisdiction_id, use: u.id })))
}

export function hasPairPage(jid: string, use: string): boolean {
  return release().cells.some((c) => c.jurisdiction_id === jid && c.use_class === use)
}

/** Every district with at least one published cell: the 220 district pages. */
export function districts(): { jid: string; code: string; slug: string }[] {
  const r = release()
  return r.jurisdictions.flatMap((j) => j.districts
    .filter((d) => hasDistrictPage(j.jurisdiction_id, d.district_code))
    .map((d) => ({ jid: j.jurisdiction_id, code: d.district_code, slug: r.slugs.get(j.jurisdiction_id)!.get(d.district_code)! })))
}

/** A rule with a preemption effect, narrowed for StateLayer. */
export function activeEffect(rule: StateRule): PreemptionEffect | undefined {
  return rule.effect === 'none_found' ? undefined : rule.effect
}

/** Borrowing C: the per-state tally of published entries a rule lies over, by local status. */
export function stateTally(rule: StateRule): string {
  const cited = release().cells.filter((c) => c.preemption?.state_rule_id === rule.id)
  const n = countBy(cited, (c) => c.status)
  const parts = STATUSES.filter((s) => n[s]).map((s) => `${n[s]} read ${STATUS_WORD[s].toLowerCase()} locally`)
  const use = useClassName(rule.use_class).toLowerCase()
  return `${cited.length} published ${use} ${cited.length === 1 ? 'entry' : 'entries'} in ${stateName(rule.state)} sit under this rule: ${parts.join(', ')}. Every one shows its local status as written, after the rule.`
}

/** The state rules that apply to a jurisdiction, in taxonomy order. */
export function stateRulesFor(j: Jurisdiction): StateRule[] {
  const r = release()
  return r.useClasses.flatMap((u) => r.stateRules.filter((s) => s.state === j.state && s.use_class === u.id))
}

/** `conditional_zoning_unmapped`, in plain words. */
export function conditionalZoningText(unmapped: boolean): string {
  return unmapped
    ? 'Conditions attached to individual rezonings are not mapped. A parcel rezoned with conditions can carry requirements its district entry here does not show; check the rezoning case file for the parcel.'
    : 'No unmapped rezoning conditions are recorded for this jurisdiction.'
}

/** The jurisdiction's sources, plus any source a published cell of it cites that the list omits. */
export function sourcesFor(j: Jurisdiction): { id: string; source?: Source; page: boolean }[] {
  const r = release()
  const ids = [...j.sources]
  for (const c of r.cells) if (c.jurisdiction_id === j.jurisdiction_id && !ids.includes(c.source.id)) ids.push(c.source.id)
  return ids.map((id) => ({ id, source: r.sources.find((s) => s.source_id === id), page: hasSourcePage(id) }))
}

/** Cells grouped by local status, empty groups dropped, districts in code order. */
export function groupByStatus(cells: Cell[]): { s: Status; list: Cell[] }[] {
  return STATUSES
    .map((s) => ({ s, list: cells.filter((c) => c.status === s).sort((a, b) => byCode(a.district_code, b.district_code)) }))
    .filter((g) => g.list.length > 0)
}
