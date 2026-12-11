// Build step after `astro build`: copies the release downloads into dist/downloads/v<version>/
// (build plan section 2): manifest.json plus every `files` and `other_files` entry, each re-checked
// against its manifest sha256. Reads RELEASE_VERSION and OZR_RELEASE_DIR.
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { releaseDirFromEnv, releaseVersionFromEnv } from './release-dir.mjs'

const version = releaseVersionFromEnv()
const src = releaseDirFromEnv()
const out = resolve(process.argv[2] ?? 'dist', 'downloads', `v${version}`)
const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'))
if (manifest.version !== version) throw new Error(`release ${src} is version ${manifest.version}, expected ${version}`)

mkdirSync(out, { recursive: true })
copyFileSync(join(src, 'manifest.json'), join(out, 'manifest.json'))
const listed = [...manifest.files, ...(manifest.other_files ?? [])]
for (const f of listed) {
  const body = readFileSync(join(src, f.path))
  const got = createHash('sha256').update(body).digest('hex')
  if (got !== f.sha256) throw new Error(`sha256 mismatch for ${f.path}: manifest ${f.sha256}, file ${got}`)
  mkdirSync(dirname(join(out, f.path)), { recursive: true })
  copyFileSync(join(src, f.path), join(out, f.path))
}
console.log(`copied ${listed.length + 1} release files to ${out}`)
