// The release directory and version for the build scripts, which cannot import src/lib/*.ts.
// RELEASE_VERSION defaults to the one pinned value in src/lib/config.ts; OZR_RELEASE_DIR overrides the path.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function pinnedVersion() {
  const src = readFileSync(new URL('../src/lib/config.ts', import.meta.url), 'utf8')
  const m = src.match(/RELEASE_VERSION\s*=\s*'([^']+)'/)
  if (!m) throw new Error('RELEASE_VERSION not found in src/lib/config.ts')
  return m[1]
}

export function releaseVersionFromEnv(env = process.env) {
  return env.RELEASE_VERSION || pinnedVersion()
}

export function releaseDirFromEnv(env = process.env) {
  return env.OZR_RELEASE_DIR
    ? resolve(env.OZR_RELEASE_DIR)
    : resolve(fileURLToPath(new URL('..', import.meta.url)), '..', 'releases', `v${releaseVersionFromEnv(env)}`)
}
