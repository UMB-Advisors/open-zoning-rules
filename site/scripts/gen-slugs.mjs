// Generates src/data/slugs.json, the committed district slug map, and public/_redirects (PRD section 3,
// district URLs: a URL never changes when a code is renamed upstream; the old slug redirects).
// - Existing slugs are kept as they are; only districts missing from the map get a new slug.
// - A code that has left the release ("retired") fails the run until its old slug is recorded in
//   src/data/slug-redirects.json as { "<jid>": { "<old slug>": "<new district code>" | null } }, where
//   null sends it to the jurisdiction page. Recorded redirects are kept for good, and a retired slug is
//   never reissued. Cloudflare serves public/_redirects; check-dist resolves every target.
// - A slug collision within a jurisdiction fails.
// Usage: node scripts/gen-slugs.mjs   (reads OZR_RELEASE_DIR, default the pinned release)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { releaseDirFromEnv } from './release-dir.mjs'

const slug = (code) => code.trim().toLowerCase().replace(/[/\s]+/g, '-')
const district = (jid, s) => `/j/${jid}/d/${s}`

/**
 * @param {{ jurisdiction_id: string, districts: { district_code: string }[] }[]} jurisdictions
 * @param {Record<string, Record<string, string>>} old the committed slug map
 * @param {Record<string, Record<string, string | null>>} recorded src/data/slug-redirects.json
 * @returns {{ slugs: Record<string, Record<string, string>>, redirects: [string, string][], added: number }}
 */
export function genSlugs(jurisdictions, old, recorded) {
  const slugs = {}
  const redirects = []
  let added = 0
  for (const j of [...jurisdictions].sort((a, b) => a.jurisdiction_id.localeCompare(b.jurisdiction_id))) {
    const jid = j.jurisdiction_id
    const prev = old[jid] ?? {}
    const rec = recorded[jid] ?? {}
    const codes = new Set(j.districts.map((d) => d.district_code))
    for (const [code, s] of Object.entries(prev)) {
      if (!codes.has(code) && !(s in rec)) {
        throw new Error(`${jid} ${code} (slug ${s}) has left the release; record where /j/${jid}/d/${s} goes in src/data/slug-redirects.json (a district code, or null for the jurisdiction page)`)
      }
    }
    const map = {}
    const taken = new Map()
    for (const d of [...j.districts].sort((a, b) => a.district_code.localeCompare(b.district_code))) {
      const s = prev[d.district_code] ?? slug(d.district_code)
      if (!(d.district_code in prev)) {
        added++
        if (s in rec) throw new Error(`slug ${s} in ${jid} is retired (it redirects); ${d.district_code} needs another slug in src/data/slugs.json`)
      }
      if (taken.has(s)) throw new Error(`slug collision in ${jid}: ${taken.get(s)} and ${d.district_code} -> ${s}`)
      taken.set(s, d.district_code)
      map[d.district_code] = s
    }
    slugs[jid] = map
    for (const [s, code] of Object.entries(rec).sort(([a], [b]) => a.localeCompare(b))) {
      if (code !== null && !(code in map)) throw new Error(`src/data/slug-redirects.json sends ${district(jid, s)} to ${code}, which is not a district of ${jid}`)
      redirects.push([district(jid, s), code === null ? `/j/${jid}` : district(jid, map[code])])
    }
  }
  return { slugs, redirects, added }
}

/** public/_redirects: one permanent redirect per retired district slug. */
export function redirectsFile(redirects) {
  return `# Retired district URLs (scripts/gen-slugs.mjs from src/data/slug-redirects.json). Do not edit by hand.\n${redirects.map(([from, to]) => `${from} ${to} 301\n`).join('')}`
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const here = fileURLToPath(new URL('.', import.meta.url))
  const read = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback)
  const slugsPath = join(here, '..', 'src', 'data', 'slugs.json')
  const recordedPath = join(here, '..', 'src', 'data', 'slug-redirects.json')
  const jurisdictions = JSON.parse(readFileSync(join(releaseDirFromEnv(), 'jurisdictions.json'), 'utf8'))
  const out = genSlugs(jurisdictions, read(slugsPath, {}), read(recordedPath, {}))
  writeFileSync(slugsPath, `${JSON.stringify(out.slugs, null, 2)}\n`)
  writeFileSync(join(here, '..', 'public', '_redirects'), redirectsFile(out.redirects))
  console.log(`slugs.json: ${Object.values(out.slugs).reduce((n, m) => n + Object.keys(m).length, 0)} districts, ${out.added} new; _redirects: ${out.redirects.length}`)
}
