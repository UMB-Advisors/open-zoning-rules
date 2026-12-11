// Review fix: one release version everywhere (release.ts, copy-release, check-dist and every page).
// The pinned config version is mocked to a value no release has; with OZR_RELEASE_DIR on the real
// release, every download and release link must still follow the loaded manifest's version.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parse } from 'node-html-parser'
import { describe, expect, it, vi } from 'vitest'

const realDir = vi.hoisted(() => {
  const dir = `${process.cwd()}/../releases/v0.1.0`
  process.env.OZR_RELEASE_DIR = dir
  return dir
})
vi.mock('../src/lib/config', () => ({ RELEASE_VERSION: '9.9.9', SITE: 'https://zoning.umbadvisors.com' }))

describe('one release version everywhere', () => {
  it('release.ts reads RELEASE_VERSION from the environment, as copy-release and check-dist do', async () => {
    const { releaseDir } = await import('../src/lib/release')
    expect(releaseDir({ RELEASE_VERSION: '0.2.0' })).toMatch(/releases[\\/]v0\.2\.0$/)
  })
  it('download and release links follow the loaded manifest, not the pinned config value', async () => {
    const { release } = await import('../src/lib/release')
    const m = release().manifest
    expect(m.version).toBe('0.1.0')
    expect(realDir).toBeTruthy()
    const { releaseFiles } = await import('../src/lanes/c/facts')
    for (const f of releaseFiles()) expect(f.href).toBe(`/downloads/v${m.version}/${f.path}`)
    const { llmsTxt } = await import('../src/lanes/c/machine')
    expect(llmsTxt()).not.toContain('9.9.9')
    const container = await AstroContainer.create()
    for (const page of ['../src/pages/ai.astro', '../src/pages/404.astro']) {
      const C = (await import(/* @vite-ignore */ page)).default
      const hrefs = parse(await container.renderToString(C, { request: new Request('https://zoning.umbadvisors.com/') })).querySelectorAll('a[href]').map((a) => a.getAttribute('href')!)
      expect(hrefs.filter((h) => h.includes('9.9.9')), page).toEqual([])
    }
  })
  it('releaseDirFromEnv decodes a checkout path with a space', async () => {
    const root = join(mkdtempSync(join(tmpdir(), 'ozr ')), 'a b')
    mkdirSync(join(root, 'site', 'scripts'), { recursive: true })
    mkdirSync(join(root, 'site', 'src', 'lib'), { recursive: true })
    cpSync('scripts/release-dir.mjs', join(root, 'site', 'scripts', 'release-dir.mjs'))
    writeFileSync(join(root, 'site', 'src', 'lib', 'config.ts'), "export const RELEASE_VERSION = '0.1.0'\n")
    const url = pathToFileURL(join(root, 'site', 'scripts', 'release-dir.mjs')).href
    const got = execFileSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(url)}); process.stdout.write(m.releaseDirFromEnv({}))`], { encoding: 'utf8' })
    expect(got).toBe(join(root, 'releases', 'v0.1.0'))
  })
})
