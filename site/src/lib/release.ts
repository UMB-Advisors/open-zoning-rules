// Reads the pinned release, verifies it against its manifest, and derives everything the pages
// show. Every page reads through this module, so a rule here holds on every page (PRD section 3).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { RELEASE_VERSION } from './config'

// ---------- release types (only the fields the site uses) ----------
export type Status = 'permitted' | 'conditional' | 'prohibited' | 'unlisted'
export type Grade = 'A' | 'B' | 'C'
export interface Quote { quote: string; section: string }
export interface Evidence extends Quote {
  kind: 'table' | 'absence' | 'prose'
  row_label?: string; column_header?: string; symbol?: string
}
export interface AbsenceHit extends Quote { term: string; reason: string }
export interface RawCell {
  jurisdiction_id: string; district_code: string; use_class: string; status: Status
  local_uses: string[]; evidence: Evidence; source: { id: string; url: string; date: string | null }
  parcel_specific: boolean; checked_at: string; stale: boolean
  history: { date: string; from: Status | null; to: Status }[]
  review: 'agree' | 'single' | 'disputed'; confidence: Grade
  notes?: string; preemption?: { state_rule_id: string; effect: PreemptionEffect }
  absence_hits?: AbsenceHit[]; definition_evidence?: Quote[]; see_case?: string | null
  code_status?: 'unadopted_draft'
}
export type PreemptionEffect = 'state_siting_exclusive' | 'local_ban_preempted' | 'local_standards_capped'
export interface District { district_code: string; district_name: string; family: string; parcel_specific: boolean }
export interface Jurisdiction {
  jurisdiction_id: string; name: string; type: string; state: string
  unlisted_rule: string; code_status?: string; code_version?: string
  conditional_zoning_unmapped: boolean; sources: string[]; districts: District[]
  case_lookup_url?: string
}
export interface StateRule {
  id: string; state: string; use_class: string; effect: string; citation: string; quote: string
  url: string; conditions?: string[]
}
export interface Source { source_id: string; jurisdiction_id: string; kind: string; url: string; source_date: string | null }
export interface UseClass { id: string; name: string; covers: string }
export interface Amendment {
  id: string; jurisdiction_id: string; kind: string; status: string; dates: Record<string, string>
  use_classes: string[]; districts: string[]; quote: string; section: string
  source: { id: string; url: string }
}
export interface Manifest {
  schema: string; version: string; published: string; licence: string; schema_url: string
  files: { path: string; sha256: string; format?: string }[]; other_files?: { path: string; sha256: string }[]
  stale_after_months: number; denylist: string[]; reliance_notice: string
}

// ---------- derived types ----------
export interface GradeView {
  grade: Grade           // after the build-time staleness drop
  published: Grade       // as released
  label: string          // what the grade means
  causes: string[]       // why it is not higher; empty only for an un-capped B
}
export interface Cell extends RawCell {
  districtSlug: string; districtName: string
  gradeView: GradeView; isStale: boolean
  stateRule?: StateRule; amendments: Amendment[]
}
export interface WithheldCell {
  jurisdiction_id: string; district_code: string; use_class: string; gate: string; reason: string
}

export const RELEASE_DIR = resolve(process.cwd(), '..', 'releases', `v${RELEASE_VERSION}`)

// ---------- verification ----------
export class ReleaseError extends Error {}

/** Every file listed in the manifest (files and other_files) must exist and match its sha256. */
export function verifyRelease(dir: string): Manifest {
  const manifestPath = join(dir, 'manifest.json')
  if (!existsSync(manifestPath)) throw new ReleaseError(`no manifest.json in ${dir}`)
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest
  if (manifest.schema !== 'zoning-atlas.release/0.1') throw new ReleaseError(`unexpected manifest schema ${manifest.schema}`)
  for (const f of [...manifest.files, ...(manifest.other_files ?? [])]) {
    const p = join(dir, f.path)
    if (!existsSync(p)) throw new ReleaseError(`manifest lists ${f.path}, which is missing`)
    const got = createHash('sha256').update(readFileSync(p)).digest('hex')
    if (got !== f.sha256) throw new ReleaseError(`sha256 mismatch for ${f.path}: manifest ${f.sha256}, file ${got}`)
  }
  return manifest
}

// ---------- pure helpers ----------
/** Lowercase, `/` and whitespace to `-` (PRD section 3, district URLs). */
export function districtSlug(code: string): string {
  return code.trim().toLowerCase().replace(/[\/\s]+/g, '-')
}

/** withheld.json keys are jurisdiction/district/use_class, and district codes can contain `/`. */
export function parseWithheldKey(key: string): { jurisdiction_id: string; district_code: string; use_class: string } {
  const parts = key.split('/')
  if (parts.length < 3) throw new ReleaseError(`bad withheld key ${key}`)
  return { jurisdiction_id: parts[0], use_class: parts[parts.length - 1], district_code: parts.slice(1, -1).join('/') }
}

/** Plain-language reason for a withheld cell, from the gate name, never the raw gate id (PRD section 3). */
export const WITHHELD_REASON: Record<string, string> = {
  extraction: 'Not published: the answer could not be confirmed against the source text by the automated checks.',
  review: 'Not published: no reviewer answer passed the checks, so the answer is unconfirmed.',
  superseded: 'Not published: a later adopted amendment changes this answer and the evidence does not reflect it yet.',
}

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + months, d))
  return t.toISOString().slice(0, 10)
}

const GRADE_DROP: Record<Grade, Grade> = { A: 'B', B: 'C', C: 'C' }
export const GRADE_LABEL: Record<Grade, string> = {
  A: 'A human checked the cell against the source; never a legal sign-off.',
  B: 'The extracting model and two independent reviewer models agree, and every quote matches the source text.',
  C: 'Unconfirmed: extracted and quote-checked, but not confirmed by two reviewers, or capped.',
}

/** Grade after the build-time staleness drop, with every reason it is not higher (pipeline/ozr/grade.py rules). */
export function gradeView(cell: RawCell, today: string, staleAfterMonths: number, pendingAmendment: boolean): { view: GradeView; isStale: boolean } {
  const isStale = pendingAmendment || today > addMonths(cell.checked_at, staleAfterMonths)
  // the release's grade already includes a drop if it was stale at release time
  const grade = isStale && !cell.stale ? GRADE_DROP[cell.confidence] : cell.confidence
  const causes: string[] = []
  if (cell.review === 'single') causes.push('Only one reviewer model ran, so the answer has no independent confirmation.')
  if (cell.review === 'disputed') causes.push('The reviewer models disagreed with the extracted answer.')
  if (cell.parcel_specific) causes.push('Planned-development or conditionally rezoned district: the rezoning case file governs each parcel, so the grade is capped at C.')
  if (cell.code_status === 'unadopted_draft') causes.push('The cited code is an unadopted draft, so the grade is capped at C.')
  if (isStale) causes.push(pendingAmendment
    ? 'An amendment is pending, so the cell is treated as stale and drops one grade.'
    : `The source has not been re-checked for ${staleAfterMonths} months, so the cell drops one grade.`)
  return { view: { grade, published: cell.confidence, label: GRADE_LABEL[grade], causes }, isStale }
}

/** Shown before the local status. A preempted local ban is never a plain "prohibited". The rule's
 *  conditions narrow every effect and are always rendered beside this text. */
export const PREEMPTION_TEXT: Record<PreemptionEffect, string> = {
  state_siting_exclusive: 'State siting: for facilities the state rule covers, state law decides siting, not the local status below.',
  local_ban_preempted: 'Local ban preempted: for facilities the state rule covers, state law overrides a local ban, so the local status below may not apply as written.',
  local_standards_capped: 'Local standards capped: for facilities the state rule covers, state law limits what the locality may require.',
}

export function unlistedRuleText(rule: string): string {
  switch (rule) {
    case 'prohibited_by_default': return 'In this jurisdiction a use the code does not list is prohibited by default.'
    case 'permitted_by_default': return 'In this jurisdiction a use the code does not list is permitted by default.'
    case 'none': return 'The code states no rule for uses it does not list, so an unlisted use has no stated status.'
    default: return `Rule for unlisted uses: ${rule.replace(/_/g, ' ')}.`
  }
}

// ---------- the loaded release ----------
export interface Release {
  manifest: Manifest; dir: string; today: string
  cells: Cell[]; withheld: WithheldCell[]
  jurisdictions: Jurisdiction[]; stateRules: StateRule[]; sources: Source[]; useClasses: UseClass[]; amendments: Amendment[]
  accuracy: unknown
}

const read = <T>(dir: string, f: string): T => JSON.parse(readFileSync(join(dir, f), 'utf8')) as T

export function loadRelease(dir = RELEASE_DIR, today = process.env.BUILD_DATE ?? new Date().toISOString().slice(0, 10)): Release {
  const manifest = verifyRelease(dir)
  const raw = read<RawCell[]>(dir, 'cells.json')
  const jurisdictions = read<Jurisdiction[]>(dir, 'jurisdictions.json')
  const stateRules = read<StateRule[]>(dir, 'state_rules.json')
  const sources = read<{ sources: Source[] }>(dir, 'sources.json').sources
  const useClasses = read<{ classes: UseClass[] }>(dir, 'taxonomy.json').classes
  const amendments = read<Amendment[]>(dir, 'amendments.json')
  const withheldRaw = read<{ key: string; gate: string }[]>(dir, 'withheld.json')

  const jById = new Map(jurisdictions.map((j) => [j.jurisdiction_id, j]))
  const ruleById = new Map(stateRules.map((r) => [r.id, r]))

  // slugs: collisions within a jurisdiction fail the build
  for (const j of jurisdictions) {
    const seen = new Map<string, string>()
    for (const d of j.districts) {
      const s = districtSlug(d.district_code)
      const prev = seen.get(s)
      if (prev && prev !== d.district_code) throw new ReleaseError(`slug collision in ${j.jurisdiction_id}: ${prev} and ${d.district_code} -> ${s}`)
      seen.set(s, d.district_code)
    }
  }

  const cells: Cell[] = raw.map((c) => {
    const j = jById.get(c.jurisdiction_id)
    if (!j) throw new ReleaseError(`cell for unknown jurisdiction ${c.jurisdiction_id}`)
    const d = j.districts.find((x) => x.district_code === c.district_code)
    const touching = amendments.filter((a) => a.jurisdiction_id === c.jurisdiction_id
      && a.use_classes.includes(c.use_class) && a.districts.includes(c.district_code))
    const pending = touching.some((a) => a.status !== 'adopted')
    const { view, isStale } = gradeView(c, today, manifest.stale_after_months, pending)
    let stateRule: StateRule | undefined
    if (c.preemption) {
      stateRule = ruleById.get(c.preemption.state_rule_id)
      if (!stateRule) throw new ReleaseError(`cell cites unknown state rule ${c.preemption.state_rule_id}`)
    }
    return {
      ...c,
      // internal run references are never rendered (PRD section 3)
      history: c.history.map(({ date, from, to }) => ({ date, from, to })),
      districtSlug: districtSlug(c.district_code), districtName: d?.district_name ?? c.district_code,
      gradeView: view, isStale, stateRule, amendments: touching.filter((a) => a.status === 'adopted'),
    }
  })

  const withheld: WithheldCell[] = withheldRaw.map((w) => ({
    ...parseWithheldKey(w.key), gate: w.gate,
    reason: WITHHELD_REASON[w.gate] ?? 'Not published: the cell did not pass the publication checks.',
  }))

  return { manifest, dir, today, cells, withheld, jurisdictions, stateRules, sources, useClasses, amendments, accuracy: read(dir, 'accuracy.json') }
}

let cached: Release | undefined
export function release(): Release {
  return (cached ??= loadRelease())
}
