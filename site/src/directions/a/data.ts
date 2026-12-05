// Direction A ("The Register") view helpers. Read-only over release(); nothing here changes a value.
import { release, type Cell, type Jurisdiction, type Status, type WithheldCell } from '../../lib/release'

export const BASE = '/directions/a'

export const STATUS_WORD: Record<Status, string> = {
  permitted: 'Permitted',
  conditional: 'Conditional',
  prohibited: 'Prohibited',
  unlisted: 'Unlisted',
}

export const EFFECT_WORD: Record<string, string> = {
  state_siting_exclusive: 'State siting',
  local_ban_preempted: 'Local ban preempted',
  local_standards_capped: 'Local standards capped',
  none_found: 'No preemption found',
}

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

/** The stable public URL a cell will have (PRD section 3), shown as citation text. */
export function citeAs(c: { jurisdiction_id: string; districtSlug: string; use_class: string }): string {
  return `zoning.umbadvisors.com/j/${c.jurisdiction_id}/d/${c.districtSlug}#${c.use_class}`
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
export function tableKey(j: Jurisdiction, symbol: string): { quote: string; section: string } | undefined {
  const keys = (j as Jurisdiction & { table_key?: { symbol: string; quote: string; section: string }[] }).table_key
  return keys?.find((k) => k.symbol === symbol)
}

export function countBy<T>(xs: T[], key: (x: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const x of xs) out[key(x)] = (out[key(x)] ?? 0) + 1
  return out
}
