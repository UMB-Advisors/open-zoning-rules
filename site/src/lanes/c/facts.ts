// Lane C helpers over release(): the release's files, counts, accuracy metrics and Dataset JSON-LD.
// Everything is derived from the loaded release; nothing here re-reads a release file.
import { href } from '../../lib/href'
import { isPendingAmendment, release } from '../../lib/release'
import { countBy, placeName, useClassName } from '../../lib/view'

/** The public repository corrections go to (checked public, issues enabled, 2026-12-05). */
export const REPO_URL = 'https://github.com/UMB-Advisors/open-zoning-rules'
/** The data attribution line (README, PRD section 8 decision 2). */
export const ATTRIBUTION = 'open-zoning-rules contributors, CC-BY-4.0'
/** The licence URL for the licence the manifest names. Any other licence fails the build. */
const LICENCE_URL: Record<string, string> = { 'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/' }
/** AI training crawlers the site welcomes (addendum A, decision 2). Search crawlers fall under `*`. */
export const TRAINING_BOTS = ['GPTBot', 'ClaudeBot', 'CCBot', 'PerplexityBot', 'Google-Extended'] as const

export interface ReleaseFile { path: string; sha256?: string; format: string; href: string }

/** manifest.json first, then every `files` and `other_files` entry, as served by the copy step. */
export function releaseFiles(): ReleaseFile[] {
  const m = release().manifest
  return [
    { path: 'manifest.json', format: 'json', href: href.download('manifest.json', m.version) },
    ...m.files.map((f) => ({ path: f.path, sha256: f.sha256, format: f.format ?? ext(f.path), href: href.download(f.path, m.version) })),
    ...(m.other_files ?? []).map((f) => ({ path: f.path, sha256: f.sha256, format: ext(f.path), href: href.download(f.path, m.version) })),
  ]
}
const ext = (p: string) => p.split('.').pop() ?? ''
const MIME: Record<string, string> = { json: 'application/json', geoparquet: 'application/vnd.apache.parquet', txt: 'text/plain' }

export function licenceUrl(): string {
  const l = release().manifest.licence
  const u = LICENCE_URL[l]
  if (!u) throw new Error(`no licence URL for ${l}; add it to src/lanes/c/facts.ts`)
  return u
}

/** Counts shown on the release pages, all computed from the release. */
export function releaseCounts() {
  const r = release()
  const withheldByGate = countBy(r.withheld, (w) => w.gate)
  return {
    published: r.cells.length,
    withheld: r.withheld.length,
    withheldByGate,
    jurisdictions: r.jurisdictions.length,
    jurisdictionsWithCells: new Set(r.cells.map((c) => c.jurisdiction_id)).size,
    districts: r.jurisdictions.reduce((s, j) => s + j.districts.length, 0),
    useClasses: r.useClasses.length,
    stateRules: r.stateRules.length,
    sources: r.sources.length,
    amendments: r.amendments.length,
    pendingAmendments: r.amendments.filter(isPendingAmendment).length,
    byGrade: countBy(r.cells, (c) => c.gradeView.grade),
    byPublishedGrade: countBy(r.cells, (c) => c.confidence),
  }
}

/** One example reason per withheld gate, in the order of the gate counts (largest first). */
export function withheldReasons(): { gate: string; reason: string; n: number }[] {
  const r = release()
  const n = countBy(r.withheld, (w) => w.gate)
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([gate, count]) => ({
    gate, n: count, reason: r.withheld.find((w) => w.gate === gate)!.reason,
  }))
}

// ---------- accuracy.json (no schema in schema/, so it is narrowed here and the build fails if a field is missing) ----------
export interface Gate { value: number | null; threshold: number; result: string }
export interface Accuracy {
  measure: string; caveat: string
  counts: { universe: number; gold: number; disputed: number }
  gold_counts: Record<string, number>
  listed_agreement: number | null; unlisted_recall: number | null; unlisted_precision: number | null
  disputed_share: number | null; disputed_share_counting_rejected: number | null; disputed_share_counting_rejected_differing: number | null
  gates: Record<string, Gate>
}

export function accuracy(): Accuracy {
  const a = release().accuracy as Partial<Accuracy> | null
  const need = ['measure', 'caveat', 'counts', 'gold_counts', 'gates'] as const
  for (const k of need) if (!a || a[k] === undefined) throw new Error(`accuracy.json has no ${k}`)
  return a as Accuracy
}

/** Plain names for the accuracy gates and what each measures, as pipeline/ozr/measure.py computes them.
 *  The reference is every district-use key where both reviewer models answered and agreed. Site copy;
 *  the values come from the release. */
export const GATE_NAME: Record<string, { name: string; what: string }> = {
  listed_agreement: { name: 'Listed agreement', what: 'Where the reference reads permitted, conditional or prohibited, the share where the extractor gives the same status. It needs at least 50 reference cells of each of those three statuses before it counts.' },
  unlisted_recall: { name: 'Unlisted recall', what: 'Where the reference reads unlisted, the share the extractor also reads as unlisted. It needs at least 50 reference cells read as unlisted.' },
  unlisted_precision: { name: 'Unlisted precision', what: 'Where the extractor reads unlisted and a reference exists, the share the reference also reads as unlisted. It needs at least 50 such cells.' },
  disputed_share: { name: 'Disputed share', what: 'Of every district-use key, the share where both reviewer models answered and disagreed with each other. Above the threshold, every other gate fails.' },
}
export const gateName = (id: string) => GATE_NAME[id]?.name ?? id.replace(/_/g, ' ')

export const pct = (x: number | null | undefined) => (x === null || x === undefined ? 'not measured' : `${(x * 100).toFixed(1)}%`)
export const num = (n: number) => n.toLocaleString('en-US')

// ---------- Dataset JSON-LD (PRD section 4, SEO) ----------
export function datasetJsonLd(): Record<string, unknown> {
  const r = release()
  const m = r.manifest
  const c = releaseCounts()
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    '@id': href.absolute(href.release(m.version)),
    name: `open-zoning-rules, release ${m.version}`,
    description: `What local zoning codes say about ${c.useClasses} industrial-scale facility types in ${c.jurisdictions} US jurisdictions: ${num(c.published)} published answers, each with the code's own words, section, primary-source link, source date and confidence grade.`,
    url: href.absolute(href.release(m.version)),
    version: m.version,
    datePublished: m.published,
    license: licenceUrl(),
    isAccessibleForFree: true,
    creator: { '@type': 'Organization', name: 'open-zoning-rules contributors' },
    keywords: ['zoning', 'land use', ...r.useClasses.map((u) => useClassName(u.id))],
    spatialCoverage: r.jurisdictions.map((j) => placeName(j)),
    distribution: releaseFiles().map((f) => ({
      '@type': 'DataDownload', name: f.path, contentUrl: href.absolute(f.href), encodingFormat: MIME[f.format] ?? 'application/octet-stream',
    })),
  }
}
