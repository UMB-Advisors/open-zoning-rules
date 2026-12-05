// Reads the pinned release, verifies it against its manifest, and derives everything the pages
// show. Every page reads through this module, so a rule here holds on every page (PRD section 3).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import Ajv2020 from 'ajv/dist/2020.js'
import slugMap from '../data/slugs.json'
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
  history: HistoryEntry[]
  review: 'agree' | 'single' | 'disputed'; confidence: Grade
  notes?: string; preemption?: { state_rule_id: string; effect: PreemptionEffect }
  absence_hits?: AbsenceHit[]; definition_evidence?: Quote; see_case?: string | null
  code_status?: 'unadopted_draft'
}
/** What the site keeps of a history entry: the release's `by` and `ref` are internal and are stripped. */
export interface HistoryEntry { date: string; from: Status | null; to: Status }
/** A cells.json row as stored, with the internal fields the loader strips. */
interface StoredCell extends Omit<RawCell, 'history'> {
  history: (HistoryEntry & { by?: string; ref?: string })[]
  matched_text?: unknown
}
export interface District { district_code: string; district_name: string; family: string; parcel_specific: boolean }
export interface TableKeyEntry { symbol: string; status: Status; quote: string; section: string }
export interface Jurisdiction {
  jurisdiction_id: string; name: string; type: string; state: string
  unlisted_rule: string; unlisted_rule_quote?: Quote; code_status?: string; code_version?: string
  conditional_zoning_unmapped: boolean; sources: string[]; districts: District[]
  table_key?: TableKeyEntry[]; case_lookup_url?: string
}
/** Matches schema/state_rule.schema.json. Every field but the five required ones is optional; a rule
 *  whose effect is not `none_found` always has citation, quote, url and effective_date (schema if/else). */
export interface StateRule {
  id: string; state: string; use_class: string
  effect: 'local_ban_preempted' | 'state_siting_optional' | 'state_siting_exclusive' | 'local_standards_capped' | 'none_found'
  citation?: string; quote?: string; url?: string; effective_date?: string
  setbacks?: { value: number; unit: 'ft' | 'm' | 'mi'; from: string }[]
  conditions?: string[]; checked_at: string
}
export type PreemptionEffect = Exclude<StateRule['effect'], 'none_found'>
export interface Source { source_id: string; jurisdiction_id: string; kind: string; url: string; source_date: string }
export interface UseClass { id: string; name: string; covers: string }
export interface Amendment {
  id: string; jurisdiction_id: string; kind: string; status: string
  /** Both optional in schema/amendment.schema.json; every reader guards them. */
  dates?: { introduced?: string; adopted?: string; effective?: string; expires?: string }
  use_classes: string[]; districts: string[]; quote: string; section?: string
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
  stateRule?: StateRule
  /** Adopted records touching the cell. */
  amendments: Amendment[]
  /** Pending text amendments and moratoria in force touching the cell (isPendingAmendment); each makes it stale. */
  pending: Amendment[]
}
export interface WithheldCell {
  jurisdiction_id: string; district_code: string; use_class: string; gate: string; reason: string
}

/** The release directory: `OZR_RELEASE_DIR` when set, else `releases/v<RELEASE_VERSION>`, the version from
 *  the environment or the pinned one (build plan section 2), as scripts/release-dir.mjs resolves it. */
export function releaseDir(env: Record<string, string | undefined> = process.env): string {
  return env.OZR_RELEASE_DIR ? resolve(env.OZR_RELEASE_DIR) : resolve(process.cwd(), '..', 'releases', `v${env.RELEASE_VERSION || RELEASE_VERSION}`)
}
export const RELEASE_DIR = releaseDir()
/** Schemas are read from the repository, never from the release directory under test. */
export const SCHEMA_DIR = resolve(process.cwd(), '..', 'schema')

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

/** Validates the release against schema/ (draft 2020-12). manifest, sources and amendments are
 *  validated whole; cells, jurisdictions and state_rules record by record. withheld.json,
 *  taxonomy.json and accuracy.json have no schema in schema/, so they are not validated here. */
export function validateRelease(dir: string, schemaDir = SCHEMA_DIR): void {
  const ajv = new Ajv2020({ strictTypes: false, allErrors: false })
  const schema = (f: string) => ajv.compile(JSON.parse(readFileSync(join(schemaDir, f), 'utf8')))
  const fail = (file: string, where: string, errors: unknown) =>
    new ReleaseError(`schema check failed for ${file}${where}: ${JSON.stringify(errors)}`)
  const whole: [string, string][] = [['manifest.json', 'manifest.schema.json'], ['sources.json', 'sources.schema.json'], ['amendments.json', 'amendment.schema.json']]
  for (const [file, s] of whole) {
    const v = schema(s)
    if (!v(read(dir, file))) throw fail(file, '', v.errors)
  }
  const perRecord: [string, string][] = [['cells.json', 'record.schema.json'], ['jurisdictions.json', 'jurisdiction.schema.json'], ['state_rules.json', 'state_rule.schema.json']]
  for (const [file, s] of perRecord) {
    const v = schema(s)
    const rows = read<unknown[]>(dir, file)
    if (!Array.isArray(rows)) throw new ReleaseError(`schema check failed for ${file}: not an array`)
    rows.forEach((row, i) => { if (!v(row)) throw fail(file, ` record ${i}`, v.errors) })
  }
}

// ---------- pure helpers ----------
/** Lowercase, `/` and whitespace to `-` (PRD section 3, district URLs). */
export function districtSlug(code: string): string {
  return code.trim().toLowerCase().replace(/[\/\s]+/g, '-')
}

export type SlugMap = Record<string, Record<string, string>>

/** District slugs from the committed map (src/data/slugs.json, made by scripts/gen-slugs.mjs). A
 *  district missing from the map, or two districts of one jurisdiction on one slug, fail the build. */
export function resolveSlugs(
  jurisdictions: { jurisdiction_id: string; districts: { district_code: string }[] }[], map: SlugMap,
): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>()
  for (const j of jurisdictions) {
    const m = map[j.jurisdiction_id]
    const bySlug = new Map<string, string>()
    const byCode = new Map<string, string>()
    for (const d of j.districts) {
      const s = m?.[d.district_code]
      if (!s) throw new ReleaseError(`slug map has no entry for ${j.jurisdiction_id} ${d.district_code}; run node scripts/gen-slugs.mjs`)
      const prev = bySlug.get(s)
      if (prev !== undefined && prev !== d.district_code) throw new ReleaseError(`slug collision in ${j.jurisdiction_id}: ${prev} and ${d.district_code} -> ${s}`)
      bySlug.set(s, d.district_code)
      byCode.set(d.district_code, s)
    }
    out.set(j.jurisdiction_id, byCode)
  }
  return out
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

/** The same reasons, short enough to run in a list of counts. Never the raw gate id. */
export const WITHHELD_SHORT: Record<string, string> = {
  extraction: 'not confirmed against the source text',
  review: 'with no reviewer answer that passed the checks',
  superseded: 'superseded by an adopted amendment',
}
export const withheldShort = (gate: string) => WITHHELD_SHORT[gate] ?? 'held back by the publication checks'

/** `months` calendar months after `iso`, the day clamped to the month's end (pipeline/ozr/gates.py add_months). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate()
  const t = new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)))
  return t.toISOString().slice(0, 10)
}

const GRADE_DROP: Record<Grade, Grade> = { A: 'B', B: 'C', C: 'C' }
export const GRADE_LABEL: Record<Grade, string> = {
  A: 'A human checked the cell against the source; never a legal sign-off.',
  B: 'The extracting model and two independent reviewer models agree, and every quote matches the source text.',
  C: 'Unconfirmed: extracted and quote-checked, but not confirmed by two reviewers, or capped.',
}

/** True when the amendment's jurisdiction, use classes and districts cover the cell; `*` matches any
 *  use class or district (pipeline/ozr/grade.py _pending, gates.py amendment checks). */
export function amendmentTouches(a: Amendment, c: { jurisdiction_id: string; district_code: string; use_class: string }): boolean {
  return a.jurisdiction_id === c.jurisdiction_id
    && (a.use_classes.includes('*') || a.use_classes.includes(c.use_class))
    && (a.districts.includes('*') || a.districts.includes(c.district_code))
}

/** pipeline/ozr/grade.py _pending: only a moratorium or a pending text amendment counts, and not once it
 *  is expired, withdrawn or repealed. An adopted moratorium is in force, so it counts. */
export function isPendingAmendment(a: Amendment): boolean {
  return (a.kind === 'moratorium' || a.kind === 'pending_text_amendment') && !['expired', 'withdrawn', 'repealed'].includes(a.status)
}

/** Grade after the build-time staleness drop, with every reason it is not higher (pipeline/ozr/grade.py rules). */
export function gradeView(cell: RawCell, today: string, staleAfterMonths: number, pendingAmendment: boolean): { view: GradeView; isStale: boolean } {
  const overdue = today > addMonths(cell.checked_at, staleAfterMonths)
  const isStale = cell.stale || pendingAmendment || overdue
  // the release's grade already includes a drop if it was stale at release time
  const grade = isStale && !cell.stale ? GRADE_DROP[cell.confidence] : cell.confidence
  const causes: string[] = []
  if (cell.review === 'single') causes.push("Only one reviewer model's answer passed the evidence checks. It agrees with the extracted answer, but grade B needs both reviewers to agree.")
  if (cell.review === 'disputed') causes.push('The reviewer models disagreed with the extracted answer.')
  if (cell.parcel_specific) causes.push('Planned-development or conditionally rezoned district: the rezoning case file governs each parcel, so the grade is capped at C.')
  if (cell.code_status === 'unadopted_draft') causes.push('The cited code is an unadopted draft, so the grade is capped at C.')
  if (pendingAmendment) causes.push('A pending amendment or a moratorium in force touches this entry (shown with it), so it is treated as stale and drops one grade.')
  else if (overdue) causes.push(`The source has not been re-checked for ${staleAfterMonths} months, so the cell drops one grade.`)
  else if (cell.stale) causes.push('The release marked this entry stale, so it was released one grade lower.')
  return { view: { grade, published: cell.confidence, label: GRADE_LABEL[grade], causes }, isStale }
}

/** Shown before the local status. A preempted local ban is never a plain "prohibited". The rule's
 *  conditions narrow every effect and are always rendered beside this text. */
export const PREEMPTION_TEXT: Record<PreemptionEffect, string> = {
  state_siting_exclusive: 'State siting: for facilities the state rule covers, state law decides siting, not the local status below.',
  local_ban_preempted: 'Local ban preempted: for facilities the state rule covers, state law overrides a local ban, so the local status below may not apply as written.',
  local_standards_capped: 'Local standards capped: for facilities the state rule covers, state law limits what the locality may require.',
  state_siting_optional: 'State siting optional: for facilities the state rule covers, the applicant may choose a state siting process instead of the local one.',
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
  cells: Cell[]; withheld: WithheldCell[]; slugs: Map<string, Map<string, string>>
  jurisdictions: Jurisdiction[]; stateRules: StateRule[]; sources: Source[]; useClasses: UseClass[]; amendments: Amendment[]
  accuracy: unknown
}

function read<T = unknown>(dir: string, f: string): T {
  return JSON.parse(readFileSync(join(dir, f), 'utf8')) as T
}

export function loadRelease(dir = RELEASE_DIR, today = process.env.BUILD_DATE ?? new Date().toISOString().slice(0, 10), slugs: SlugMap = slugMap): Release {
  const manifest = verifyRelease(dir)
  validateRelease(dir)
  const raw = read<StoredCell[]>(dir, 'cells.json')
  const jurisdictions = read<Jurisdiction[]>(dir, 'jurisdictions.json')
  const stateRules = read<StateRule[]>(dir, 'state_rules.json')
  const sources = read<{ sources: Source[] }>(dir, 'sources.json').sources
  const useClasses = read<{ classes: UseClass[] }>(dir, 'taxonomy.json').classes
  const amendments = read<Amendment[]>(dir, 'amendments.json')
  const withheldRaw = read<{ key: string; gate: string }[]>(dir, 'withheld.json')

  const jById = new Map(jurisdictions.map((j) => [j.jurisdiction_id, j]))
  const ruleById = new Map(stateRules.map((r) => [r.id, r]))

  const slugsById = resolveSlugs(jurisdictions, slugs)

  // internal fields are never rendered (PRD section 3): matched_text, history[].by and history[].ref
  const cells: Cell[] = raw.map(({ matched_text: _internal, ...c }) => {
    const j = jById.get(c.jurisdiction_id)
    if (!j) throw new ReleaseError(`cell for unknown jurisdiction ${c.jurisdiction_id}`)
    const d = j.districts.find((x) => x.district_code === c.district_code)
    const touching = amendments.filter((a) => amendmentTouches(a, c))
    const pending = touching.filter(isPendingAmendment)
    const { view, isStale } = gradeView(c, today, manifest.stale_after_months, pending.length > 0)
    let stateRule: StateRule | undefined
    if (c.preemption) {
      stateRule = ruleById.get(c.preemption.state_rule_id)
      if (!stateRule) throw new ReleaseError(`cell cites unknown state rule ${c.preemption.state_rule_id}`)
    }
    return {
      ...c,
      // internal run references are never rendered (PRD section 3)
      history: c.history.map(({ date, from, to }) => ({ date, from, to })),
      districtSlug: slugsById.get(c.jurisdiction_id)?.get(c.district_code) ?? fail(`no slug for ${c.jurisdiction_id} ${c.district_code}: the district is not in jurisdictions.json`), districtName: d?.district_name ?? c.district_code,
      gradeView: view, isStale, stateRule, pending,
      amendments: touching.filter((a) => a.status === 'adopted' && !isPendingAmendment(a)),
    }
  })

  const withheld: WithheldCell[] = withheldRaw.map((w) => ({
    ...parseWithheldKey(w.key), gate: w.gate,
    reason: WITHHELD_REASON[w.gate] ?? 'Not published: the cell did not pass the publication checks.',
  }))

  return { manifest, dir, today, cells, withheld, slugs: slugsById, jurisdictions, stateRules, sources, useClasses, amendments, accuracy: read(dir, 'accuracy.json') }
}

function fail(message: string): never {
  throw new ReleaseError(message)
}

let cached: Release | undefined
export function release(): Release {
  return (cached ??= loadRelease())
}
