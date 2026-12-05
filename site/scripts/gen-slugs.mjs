// Generates src/data/slugs.json, the committed district slug map (PRD section 3, district URLs).
// Existing slugs are kept as they are, so a URL never changes when the slug rule or a code changes
// upstream; only districts missing from the map get a new slug. A collision within a jurisdiction fails.
// Usage: node scripts/gen-slugs.mjs   (reads OZR_RELEASE_DIR, default the pinned release)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { releaseDirFromEnv } from './release-dir.mjs'

const OUT = new URL('../src/data/slugs.json', import.meta.url)
const slug = (code) => code.trim().toLowerCase().replace(/[/\s]+/g, '-')

const jurisdictions = JSON.parse(readFileSync(join(releaseDirFromEnv(), 'jurisdictions.json'), 'utf8'))
const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {}
const out = {}
let added = 0
for (const j of [...jurisdictions].sort((a, b) => a.jurisdiction_id.localeCompare(b.jurisdiction_id))) {
  const prev = old[j.jurisdiction_id] ?? {}
  const map = {}
  const taken = new Map()
  for (const d of [...j.districts].sort((a, b) => a.district_code.localeCompare(b.district_code))) {
    const s = prev[d.district_code] ?? slug(d.district_code)
    if (!(d.district_code in prev)) added++
    if (taken.has(s)) throw new Error(`slug collision in ${j.jurisdiction_id}: ${taken.get(s)} and ${d.district_code} -> ${s}`)
    taken.set(s, d.district_code)
    map[d.district_code] = s
  }
  out[j.jurisdiction_id] = map
}
writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`)
console.log(`slugs.json: ${Object.values(out).reduce((n, m) => n + Object.keys(m).length, 0)} districts, ${added} new`)
