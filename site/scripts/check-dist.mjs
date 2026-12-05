// Whole-site check over a built dist/ (build plan v0.4.1 section 3). Fails on: a published cell missing
// or duplicated, a cell page without the reliance notice, a broken internal link or anchor, a sitemap
// that differs from the indexable pages, leaked internal data, a banned word in site-written text, a
// denylisted outbound host, and a _redirects target with no page. It reads HTML with node-html-parser and
// checks entity-decoded text, never raw bytes. It never scans dist/downloads/ (the release files themselves), but links to them must resolve.
//
// Usage: node scripts/check-dist.mjs [distDir]   (default ./dist; release from OZR_RELEASE_DIR)
// Runs as the last step of `pnpm build`; `pnpm verify` runs its fixture tests.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from 'node-html-parser'
import { releaseDirFromEnv } from './release-dir.mjs'

// Built from parts so the source never carries the word whole.
const BANNED_ANYWHERE = new RegExp(['off', 'line'].join(''), 'i')
const BANNED_SITE = /legal advice|determination/i
const DISTRICT_PAGE = /^\/j\/([^/]+)\/d\/([^/]+)$/
const PAIR_PAGE = /^\/j\/([^/]+)\/([^/]+)$/

/**
 * @typedef {{ check: 'coverage' | 'reliance' | 'links' | 'sitemap' | 'internal-data' | 'banned-words' | 'denylist', file: string, detail: string }} Failure
 * @param {{ distDir: string, releaseDir: string, slugsPath: string, site: string }} opts
 * @returns {Failure[]}
 */
export function checkDist({ distDir, releaseDir, slugsPath, site }) {
  /** @type {Failure[]} */
  const failures = []
  const fail = (check, file, detail) => failures.push({ check, file, detail })
  const origin = new URL(site).origin

  // ---------- release inputs ----------
  const readJson = (f) => JSON.parse(readFileSync(join(releaseDir, f), 'utf8'))
  const manifest = readJson('manifest.json')
  const cells = readJson('cells.json')
  const withheld = readJson('withheld.json')
  const slugs = JSON.parse(readFileSync(slugsPath, 'utf8'))
  const denylist = readFileSync(join(releaseDir, 'denylist.txt'), 'utf8').split('\n').map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#'))
  const notice = norm(manifest.reliance_notice)

  const refs = new Set()
  const authors = new Set()
  for (const c of cells) for (const h of c.history ?? []) {
    if (h.ref) refs.add(h.ref)
    if (h.by) authors.add(h.by)
  }
  const internal = new Set(refs)
  for (const w of withheld) {
    if (w.run_id) internal.add(w.run_id)
    for (const r of Array.isArray(w.reason) ? w.reason : w.reason ? [w.reason] : []) internal.add(r)
  }
  // Every release string that contains a site-banned term, removed from .txt and .xml before scanning.
  const verbatim = new Set()
  for (const f of readdirSync(releaseDir)) {
    if (!f.endsWith('.json') || f === 'withheld.json') continue
    collectStrings(readJson(f), (s) => { if (BANNED_SITE.test(s)) verbatim.add(s) })
  }
  const verbatimLongestFirst = [...verbatim].sort((a, b) => b.length - a.length)

  // ---------- dist ----------
  const files = walk(distDir)
  const fileSet = new Set(files)
  // downloads/ counts as a link target but is never scanned.
  const scanned = files.filter((f) => !f.startsWith('downloads/'))
  const html = scanned.filter((f) => f.endsWith('.html'))
  const text = scanned.filter((f) => f.endsWith('.txt') || f.endsWith('.xml'))
  /** @type {Map<string, import('node-html-parser').HTMLElement>} */
  const roots = new Map(html.map((f) => [f, parse(readFileSync(join(distDir, f), 'utf8'))]))
  const idsOf = new Map()
  const ids = (f) => {
    if (!idsOf.has(f)) {
      const root = roots.get(f)
      idsOf.set(f, new Set(root ? [...root.querySelectorAll('[id]').map((e) => e.id), ...root.querySelectorAll('a[name]').map((e) => e.getAttribute('name'))] : []))
    }
    return idsOf.get(f)
  }
  const target = (path) => {
    if (path === '/') return fileSet.has('index.html') ? 'index.html' : undefined
    const p = path.replace(/^\/+/, '')
    return [p, `${p}/index.html`, `${p}.html`].find((c) => fileSet.has(c))
  }
  const noindex = (root) => root.querySelectorAll('meta[name="robots"]').some((m) => /noindex/i.test(m.getAttribute('content') ?? ''))
  // Hosts are normalised as pipeline/ozr/contamination.py does: lowercase, trailing FQDN dots stripped.
  const denied = (rawHost) => {
    const host = rawHost.toLowerCase().replace(/\.+$/, '')
    return denylist.find((d) => host === d || host.endsWith(`.${d}`))
  }

  // ---------- coverage ----------
  const expected = new Map()
  const pairs = new Map()
  for (const c of cells) {
    const slug = slugs[c.jurisdiction_id]?.[c.district_code]
    if (!slug) { fail('coverage', 'src/data/slugs.json', `no slug for ${c.jurisdiction_id} ${c.district_code}`); continue }
    const key = `${c.jurisdiction_id}/${slug}/${c.use_class}`
    // one published cell per key: a repeated release row would otherwise collapse into one expected key
    if (expected.has(key)) { fail('coverage', 'cells.json', `cell ${key} is in the release more than once`); continue }
    expected.set(key, 0)
    const pair = `/j/${c.jurisdiction_id}/${c.use_class}`
    pairs.set(pair, [...(pairs.get(pair) ?? []), key])
  }
  const seenPairs = new Set()
  for (const [f, root] of roots) {
    const path = pagePath(f)
    const keys = root.querySelectorAll('[data-cell-key]').map((e) => e.getAttribute('data-cell-key'))
    const d = path.match(DISTRICT_PAGE)
    if (d) {
      for (const k of keys) {
        if (!expected.has(k)) fail('coverage', f, `cell ${k} is not a published cell`)
        else expected.set(k, expected.get(k) + 1)
        if (!k.startsWith(`${d[1]}/${d[2]}/`)) fail('coverage', f, `cell ${k} is on another district's page`)
      }
      continue
    }
    const p = path.match(PAIR_PAGE)
    if (p && p[2] !== 'd') {
      seenPairs.add(path)
      const want = [...(pairs.get(path) ?? [])].sort()
      const got = [...keys].sort()
      if (want.join('\n') !== got.join('\n')) fail('coverage', f, `keys differ from the pair's published cells: want ${want.length}, got ${got.length} (${diff(want, got)})`)
    }
  }
  for (const [k, n] of expected) if (n !== 1) fail('coverage', 'district pages', `cell ${k} appears ${n} times on district pages`)
  for (const pair of pairs.keys()) if (!seenPairs.has(pair)) fail('coverage', pair, 'no page for a jurisdiction x use pair with published cells')

  // ---------- per HTML page ----------
  for (const [f, root] of roots) {
    const path = pagePath(f)
    const hay = decodedHay(root)

    // reliance: visible text only, so a copy inside a script or style does not count
    if (root.querySelector('[data-cell-key]') || root.querySelector('.smark')) {
      const visible = parse(readFileSync(join(distDir, f), 'utf8'))
      for (const el of visible.querySelectorAll('script, style, template')) el.remove()
      if (!norm(visible.text).includes(notice)) fail('reliance', f, 'page shows a cell or status without manifest.reliance_notice')
    }

    // links and denylist
    for (const el of root.querySelectorAll('[href], [src]')) {
      for (const attr of ['href', 'src']) {
        const raw = el.getAttribute(attr)
        if (raw === undefined || raw === null) continue
        if (raw.trim() === '') { fail('links', f, `empty ${attr} on <${el.tagName.toLowerCase()}>`); continue }
        let url
        try { url = new URL(raw, `${origin}${path === '/' ? '/' : `${path}`}`) } catch { fail('links', f, `unparseable ${attr} ${raw}`); continue }
        if (url.protocol !== 'http:' && url.protocol !== 'https:') continue
        if (url.origin !== origin) {
          const bad = denied(url.hostname.toLowerCase())
          if (bad) fail('denylist', f, `${raw} is on the denylist (${bad})`)
          continue
        }
        const p = decodeURIComponent(url.pathname)
        if (p !== '/' && p.endsWith('/')) { fail('links', f, `${raw} ends in /`); continue }
        const t = target(p)
        if (!t) { fail('links', f, `${raw} has no page or file in dist/`); continue }
        if (url.hash && attr === 'href') {
          const frag = decodeURIComponent(url.hash.slice(1))
          if (!t.endsWith('.html') || !ids(t).has(frag)) fail('links', f, `${raw}: no id "${frag}" on ${t}`)
        }
      }
    }

    // internal data
    for (const s of internal) if (hay.includes(s)) fail('internal-data', f, `internal release value appears: ${s.slice(0, 80)}`)
    for (const k of ['matched_text', 'run_id']) if (hay.includes(k)) fail('internal-data', f, `internal key name ${k} appears`)
    for (const el of root.querySelectorAll('[data-cell-key], [data-history]')) {
      for (const a of authors) if (new RegExp(`\\b${escapeRe(a)}\\b`).test(el.text)) fail('internal-data', f, `history author "${a}" appears inside a cell`)
    }

    // banned words
    if (BANNED_ANYWHERE.test(hay)) fail('banned-words', f, 'banned word anywhere')
    const site = parse(readFileSync(join(distDir, f), 'utf8'))
    // JSON-LD is site copy too: its strings are scanned with every verbatim release string removed
    const jsonLd = site.querySelectorAll('script[type="application/ld+json"]').map((el) => {
      const strings = []
      try { collectStrings(JSON.parse(el.text), (x) => strings.push(x)) } catch { strings.push(el.text) }
      return strings.map((x) => stripVerbatim(x, verbatimLongestFirst)).join('\n')
    })
    for (const el of site.querySelectorAll('[data-verbatim], [data-disclaimer], script, style')) el.remove()
    // attribute values readers, screen readers and search engines consume; never URLs, ids, classes or data-*
    const attrText = site.querySelectorAll('*').flatMap((el) => Object.entries(el.attributes)
      .filter(([k]) => !SKIP_ATTRS.has(k.toLowerCase()) && !k.toLowerCase().startsWith('data-'))
      .map(([, v]) => v))
    const siteText = [site.text, ...attrText, ...jsonLd].join('\n')
    const m = siteText.match(BANNED_SITE)
    if (m) fail('banned-words', f, `"${m[0]}" in site-written text: ${context(siteText, m.index)}`)
  }

  // ---------- text and XML files ----------
  for (const f of text) {
    const raw = readFileSync(join(distDir, f), 'utf8')
    for (const s of internal) if (raw.includes(s)) fail('internal-data', f, `internal release value appears: ${s.slice(0, 80)}`)
    for (const k of ['matched_text', 'run_id']) if (raw.includes(k)) fail('internal-data', f, `internal key name ${k} appears`)
    if (BANNED_ANYWHERE.test(raw)) fail('banned-words', f, 'banned word anywhere')
    const siteText = stripVerbatim(raw, verbatimLongestFirst)
    const m = siteText.match(BANNED_SITE)
    if (m) fail('banned-words', f, `"${m[0]}" in site-written text: ${context(siteText, m.index)}`)
    // trailing punctuation is not part of a URL in running text (contamination.py strips the same set)
    for (const u of (raw.match(/https?:\/\/[^\s)<>"'\]]+/g) ?? []).map((x) => x.replace(/[.,;:!?)\]}]+$/, ''))) {
      let host
      try { host = new URL(u).hostname.toLowerCase() } catch { continue }
      const bad = denied(host)
      if (bad) fail('denylist', f, `${u} is on the denylist (${bad})`)
    }
  }

  // ---------- _redirects (retired district URLs, scripts/gen-slugs.mjs) ----------
  if (fileSet.has('_redirects')) {
    for (const line of readFileSync(join(distDir, '_redirects'), 'utf8').split('\n').map((l) => l.trim())) {
      if (!line || line.startsWith('#')) continue
      const [from, to] = line.split(/\s+/)
      if (!to || !to.startsWith('/')) { fail('links', '_redirects', `${line}: no internal target`); continue }
      if (to !== '/' && to.endsWith('/')) { fail('links', '_redirects', `${from} -> ${to} ends in /`); continue }
      if (!target(to)) fail('links', '_redirects', `${from} -> ${to} has no page or file in dist/`)
    }
  }

  // ---------- sitemap ----------
  if (!fileSet.has('sitemap.xml')) fail('sitemap', 'sitemap.xml', 'missing')
  else {
    const xml = readFileSync(join(distDir, 'sitemap.xml'), 'utf8')
    const listed = new Set()
    for (const [, loc] of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
      const raw = loc.replace(/&amp;/g, '&')
      let url
      try { url = new URL(raw) } catch { fail('sitemap', 'sitemap.xml', `unparseable <loc> ${raw}`); continue }
      const p = decodeURIComponent(url.pathname)
      if (url.origin !== origin) fail('sitemap', 'sitemap.xml', `${raw} is not on ${origin}`)
      if (p !== '/' && p.endsWith('/')) fail('sitemap', 'sitemap.xml', `${raw} ends in /`)
      const t = target(p.replace(/(.)\/+$/, '$1'))
      if (!t || !t.endsWith('.html')) fail('sitemap', 'sitemap.xml', `${raw} is not a page in dist/`)
      listed.add(p.replace(/(.)\/+$/, '$1'))
    }
    const indexable = new Set([...roots].filter(([f, root]) => f !== '404.html' && !noindex(root)).map(([f]) => pagePath(f)))
    for (const p of indexable) if (!listed.has(p)) fail('sitemap', 'sitemap.xml', `indexable page ${p} is not listed`)
    for (const p of listed) {
      const t = target(p)
      if (t && t.endsWith('.html') && !indexable.has(p)) fail('sitemap', 'sitemap.xml', `${p} is listed but is 404 or noindex`)
    }
  }

  return failures
}

// ---------- helpers ----------
function walk(dir, base = dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    const rel = relative(base, p).split(sep).join('/')
    if (e.isDirectory()) walk(p, base, out)
    else out.push(rel)
  }
  return out
}

/** dist file to URL path: index.html -> /, a/b/index.html -> /a/b, a.html -> /a. */
export function pagePath(rel) {
  if (rel === 'index.html') return '/'
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'/index.html'.length)}`
  if (rel.endsWith('.html')) return `/${rel.slice(0, -'.html'.length)}`
  return `/${rel}`
}

/** Decoded text plus every decoded attribute value. */
function decodedHay(root) {
  const attrs = []
  for (const el of root.querySelectorAll('*')) for (const v of Object.values(el.attributes)) attrs.push(v)
  return `${root.text}\n${attrs.join('\n')}`
}

function collectStrings(x, visit) {
  if (typeof x === 'string') visit(x)
  else if (Array.isArray(x)) for (const v of x) collectStrings(v, visit)
  else if (x && typeof x === 'object') for (const v of Object.values(x)) collectStrings(v, visit)
}

const norm = (s) => String(s).replace(/\s+/g, ' ').trim()
const stripVerbatim = (text, longestFirst) => longestFirst.reduce((acc, v) => acc.split(v).join(' '), text)
/** Attributes that hold URLs, identifiers or styling, never prose. */
const SKIP_ATTRS = new Set(['href', 'src', 'srcset', 'cite', 'action', 'id', 'class', 'style', 'rel', 'type', 'lang', 'charset', 'name', 'property', 'http-equiv', 'crossorigin', 'integrity', 'as', 'media', 'sizes', 'for', 'role', 'datetime', 'width', 'height', 'viewbox', 'd', 'fill', 'stroke', 'xmlns', 'aria-hidden', 'aria-labelledby', 'aria-describedby', 'aria-controls', 'tabindex', 'hidden', 'target'])
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const context = (s, i = 0) => norm(s.slice(Math.max(0, i - 40), i + 40))
const diff = (want, got) => {
  const g = new Set(got)
  const w = new Set(want)
  return [...want.filter((k) => !g.has(k)).map((k) => `missing ${k}`), ...got.filter((k) => !w.has(k)).map((k) => `extra ${k}`)].slice(0, 3).join('; ') || 'duplicates'
}

// ---------- CLI ----------
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const here = fileURLToPath(new URL('.', import.meta.url))
  const config = readFileSync(join(here, '..', 'src', 'lib', 'config.ts'), 'utf8')
  const site = config.match(/SITE\s*=\s*'([^']+)'/)?.[1]
  if (!site) throw new Error('SITE not found in src/lib/config.ts')
  const distDir = resolve(process.argv[2] ?? 'dist')
  if (!existsSync(distDir)) throw new Error(`no dist directory at ${distDir}; run astro build first`)
  const failures = checkDist({ distDir, releaseDir: releaseDirFromEnv(), slugsPath: join(here, '..', 'src', 'data', 'slugs.json'), site })
  if (failures.length) {
    const by = new Map()
    for (const x of failures) by.set(x.check, [...(by.get(x.check) ?? []), x])
    for (const [check, xs] of by) {
      console.error(`check-dist: ${check}: ${xs.length} failure${xs.length > 1 ? 's' : ''}`)
      for (const x of xs.slice(0, 20)) console.error(`  ${x.file}: ${x.detail}`)
      if (xs.length > 20) console.error(`  ... and ${xs.length - 20} more`)
    }
    process.exit(1)
  }
  console.log('check-dist: every check passed')
}
