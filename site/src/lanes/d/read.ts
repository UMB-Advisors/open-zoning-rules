// Lane D: the one real cell behind the home page's "How to read an answer" (addendum A, signature
// moment). The build fails if the release stops carrying any part the section shows, so the page
// never states something the data does not back.
import { release, type Cell, type Jurisdiction, type PreemptionEffect, type StateRule, type TableKeyEntry, type UseClass } from '../../lib/release'
import { jurisdiction, tableKey } from '../../lib/view'

export const READ_CELL = { jurisdiction_id: 'us-51107', district_code: 'R1', use_class: 'battery_storage' } as const

export interface ReadEntry {
  cell: Cell; j: Jurisdiction; use: UseClass
  key: TableKeyEntry; rule: StateRule; effect: PreemptionEffect
}

export function readEntry(): ReadEntry {
  const r = release()
  const { jurisdiction_id, district_code, use_class } = READ_CELL
  const cell = r.cells.find((c) => c.jurisdiction_id === jurisdiction_id && c.district_code === district_code && c.use_class === use_class)
  const where = `${jurisdiction_id}/${district_code}/${use_class}`
  if (!cell) throw new Error(`How to read an answer: ${where} is not a published cell`)
  if (cell.evidence.kind !== 'table' || cell.evidence.row_label == null || cell.evidence.column_header == null) throw new Error(`How to read an answer: ${where} has no table evidence`)
  if (!cell.preemption || !cell.stateRule) throw new Error(`How to read an answer: ${where} carries no state rule`)
  const j = jurisdiction(jurisdiction_id)
  const key = tableKey(j, cell.evidence.symbol ?? '')
  if (!key) throw new Error(`How to read an answer: ${where} has no table-key entry for its symbol`)
  const use = r.useClasses.find((u) => u.id === use_class)
  if (!use) throw new Error(`How to read an answer: no use class ${use_class}`)
  return { cell, j, use, key, rule: cell.stateRule, effect: cell.preemption.effect }
}
