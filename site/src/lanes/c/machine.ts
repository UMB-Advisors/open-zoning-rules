// The machine-readable files (build plan v0.4.1 section 1): /llms.txt, /llms-full.txt and /sitemap.xml,
// built from release() and href so they cannot drift from the pages. Release text is quoted exactly,
// never rewrapped, so check-dist can match it verbatim.
import { href } from '../../lib/href'
import { PREEMPTION_TEXT, release, unlistedRuleText, type Cell, type StateRule } from '../../lib/release'
import { EFFECT_WORD, STATUS_WORD, jurisdiction, placeName, sitemapPaths, sourceDateOf, stateName, tableKey, useClassName, withheldGloss } from '../../lib/view'
import { accuracy, ATTRIBUTION, num, releaseCounts } from './facts'

const abs = href.absolute
const link = (name: string, path: string, what?: string) => `- [${name}](${abs(path)})${what ? `: ${what}` : ''}`

function header(): string[] {
  const r = release()
  const m = r.manifest
  const c = releaseCounts()
  return [
    '# open-zoning-rules',
    '',
    `> An open dataset of what local zoning codes say about ${c.useClasses} industrial-scale facility types, such as data centers and battery storage, in ${c.jurisdictions} US jurisdictions in ${[...new Set(r.jurisdictions.map((j) => j.state))].sort().map(stateName).join(', ')}. Each answer is one zoning district and one use: a status, the code's own words with their section, the primary-source link and date, and a confidence grade with its cause. Release ${m.version}, published ${m.published}: ${num(c.published)} published answers, ${num(c.withheld)} not published. Data licence ${m.licence}; credit "${ATTRIBUTION}".`,
    '',
    'Reliance notice, from the release manifest, verbatim:',
    '',
    m.reliance_notice,
    '',
    'Published as is, with no warranty. Where a state rule overrides or caps the local rule, it is given before the local status. Grade C means unconfirmed. "Not published" is not a yes and not a no.',
    '',
    `Accuracy caveat, from accuracy.json, verbatim:`,
    '',
    accuracy().caveat,
    '',
  ]
}

export function llmsTxt(): string {
  const r = release()
  const m = r.manifest
  const withCells = new Set(r.cells.map((c) => c.jurisdiction_id))
  const pairs = [...new Set(r.cells.map((c) => `${c.jurisdiction_id}|${c.use_class}`))].map((p) => p.split('|'))
  const places = [...r.jurisdictions].sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name))
  const states = [...new Set(r.stateRules.map((s) => s.state))].sort()
  const lines = [
    ...header(),
    '## Release and method',
    '',
    link(`Release ${m.version}`, href.release(m.version), 'the manifest, every file with its sha256, downloads, accuracy figures and the changelog'),
    link('cells.json', href.download('cells.json', m.version), 'every published answer as JSON'),
    link('Method', href.method(), 'how answers are extracted, reviewed, graded and held back, and the limits'),
    link('Corrections', href.corrections(), 'how to report a wrong answer with evidence'),
    link('About', href.about(), 'scope, licences and the sources policy'),
    link('For AI and machine readers', href.ai(), 'files, crawling policy and how to carry an answer'),
    '',
    '## Use classes',
    '',
    ...r.useClasses.map((u) => link(useClassName(u.id), href.use(u.id), u.covers)),
    '',
    '## Jurisdictions',
    '',
    ...places.map((j) => {
      const n = r.cells.filter((c) => c.jurisdiction_id === j.jurisdiction_id).length
      const w = r.withheld.filter((x) => x.jurisdiction_id === j.jurisdiction_id).length
      return withCells.has(j.jurisdiction_id)
        ? link(placeName(j), href.jurisdiction(j.jurisdiction_id), `${num(n)} published answers, ${num(w)} not published`)
        : `- ${placeName(j)}: nothing published; all ${num(w)} answers are held back`
    }),
    '',
    '## Answers by place and use',
    '',
    ...pairs.map(([jid, use]) => {
      const j = r.jurisdictions.find((x) => x.jurisdiction_id === jid)!
      const n = r.cells.filter((c) => c.jurisdiction_id === jid && c.use_class === use).length
      return link(`${useClassName(use)} zoning in ${placeName(j)}`, href.jurisdictionUse(jid, use), `${num(n)} districts`)
    }),
    '',
    '## State rules',
    '',
    ...states.map((s) => link(stateName(s), href.state(s))),
    '',
    '## Optional',
    '',
    link('llms-full.txt', href.llmsFull(), 'every published answer in full, as plain text'),
    link('Sitemap', href.sitemap()),
    '',
  ]
  return lines.join('\n')
}

/** A state rule's narrowing, as the HTML shows it: conditions and setbacks, each release string on its own line. */
function ruleNarrowing(rule: StateRule, heading: string): string[] {
  const out: string[] = []
  if (rule.conditions?.length) out.push(heading, ...rule.conditions.map((x) => `- ${x}`))
  for (const s of rule.setbacks ?? []) out.push(`Setback: ${s.value.toLocaleString('en-US')} ${s.unit} from:`, s.from)
  return out
}

function cellText(c: Cell): string[] {
  const g = c.gradeView
  const r = release()
  const out = [`### ${c.districtName} (${c.district_code}): ${useClassName(c.use_class)}`, '']
  if (c.stateRule && c.preemption) {
    out.push(`State rule first: ${EFFECT_WORD[c.preemption.effect]}${c.stateRule.citation ? `, ${c.stateRule.citation}` : ''}. ${abs(href.state(c.stateRule.state))}`)
    out.push(PREEMPTION_TEXT[c.preemption.effect])
    out.push(...ruleNarrowing(c.stateRule, 'The rule covers only this:'))
  } else {
    const st = r.jurisdictions.find((j) => j.jurisdiction_id === c.jurisdiction_id)?.state
    const none = r.stateRules.find((s) => s.state === st && s.use_class === c.use_class && s.effect === 'none_found')
    if (none) out.push(`State rule: ${EFFECT_WORD.none_found}, checked ${none.checked_at}. ${abs(href.state(none.state))}`, ...ruleNarrowing(none, 'Search notes, which say how far the search went:'))
  }
  out.push(`Local status: ${STATUS_WORD[c.status]}.`)
  out.push(`Grade ${g.grade}${g.grade === 'C' ? ', unconfirmed' : ''}${g.grade !== g.published ? ` (published as ${g.published})` : ''}. ${g.label}`)
  for (const cause of g.causes) out.push(`Why not higher: ${cause}`)
  const flags = [c.isStale && 'stale', c.parcel_specific && 'parcel-specific', c.code_status === 'unadopted_draft' && 'unadopted draft code'].filter(Boolean)
  if (flags.length) out.push(`Labels: ${flags.join(', ')}.`)
  out.push(`Quote (${c.evidence.section}):`, c.evidence.quote)
  if (c.evidence.kind === 'table' && c.evidence.symbol !== undefined) {
    out.push(`Table: row "${c.evidence.row_label ?? ''}", column "${c.evidence.column_header ?? ''}", symbol "${c.evidence.symbol}"${c.evidence.symbol === '' ? ' (blank cell)' : ''}.`)
    const key = tableKey(jurisdiction(c.jurisdiction_id), c.evidence.symbol)
    if (key) out.push(`Table key (${key.section}):`, key.quote)
  }
  for (const h of c.absence_hits ?? []) out.push(`Search-term hit "${h.term}" (${h.section}), explained:`, h.reason, h.quote)
  if (c.definition_evidence) out.push(`Definition (${c.definition_evidence.section}):`, c.definition_evidence.quote)
  if (c.notes) out.push('Note:', c.notes)
  for (const a of c.pending) out.push(`Pending (${a.kind === 'moratorium' ? 'moratorium' : 'pending text amendment'}, ${a.status}${a.section ? `, ${a.section}` : ''}), ${a.source.url}:`, a.quote)
  for (const a of c.amendments) out.push(`Adopted amendment (${a.status}${a.section ? `, ${a.section}` : ''}):`, a.quote)
  out.push(`Source: ${c.source.url} (${sourceDateOf(c)}). Checked ${c.checked_at}.`)
  out.push(`Cite as: ${abs(href.cell(c))}`, '')
  return out
}

export function llmsFullTxt(): string {
  const r = release()
  const places = [...r.jurisdictions].sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name))
  const lines = [...header(), `${withheldGloss} How answers are made: ${abs(href.method())}`, '']
  for (const j of places) {
    const cells = r.cells.filter((c) => c.jurisdiction_id === j.jurisdiction_id)
    const withheld = r.withheld.filter((w) => w.jurisdiction_id === j.jurisdiction_id)
    lines.push(`## ${placeName(j)}`, '')
    lines.push(`${num(cells.length)} published answers, ${num(withheld.length)} not published. ${unlistedRuleText(j.unlisted_rule)}`)
    lines.push(abs(href.jurisdiction(j.jurisdiction_id)), '')
    for (const c of cells) lines.push(...cellText(c))
  }
  lines.push('Reliance notice, verbatim:', '', r.manifest.reliance_notice, '')
  return lines.join('\n')
}

export function sitemapXml(): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemapPaths().map((p) => `<url><loc>${esc(abs(p))}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')
}
