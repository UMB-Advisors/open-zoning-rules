// Fixture tests for scripts/check-dist.mjs (build plan v0.4.1 section 3): one small dist/ tree that
// passes, then one failing case per check. Run as `pnpm verify`; integration wires the script itself
// into `pnpm build` and proves each check again on the real dist/.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkDist } from '../scripts/check-dist.mjs'

// Built from parts so this file never carries the banned word whole.
const BANNED = ['off', 'line'].join('')
const SITE = 'https://zoning.umbadvisors.com'
const NOTICE = 'This is a research dataset, not a legal determination. Before relying on any answer, get a use determination.'
const REASON_1 = "us-00001/PIT 1/lp_gas: absence gate: 'battery' occurs 7 times in the code and 7 are not explained"
const REASON_2 = "us-00001/PIT 1/lp_gas: absence gate: 'energy storage system' occurs 4 times in the code and 4 are not explained"
const RUN_ID = 'regate-us-00001-7d8b4d48'
const REF = 'extract-us-00001-20261010T234820Z'
const NOTE = 'Not in the use table. Flagged for a use determination under Sec. 3.01.G.'

const enc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;').replace(/"/g, '&quot;')

const cell = (jid: string, code: string, use: string, extra: Record<string, unknown> = {}) => ({
  jurisdiction_id: jid, district_code: code, use_class: use, status: 'unlisted',
  history: [{ date: '2026-10-10', from: null, to: 'unlisted', by: 'claude', ref: REF }], ...extra,
})

const RELEASE = {
  'manifest.json': JSON.stringify({ version: '0.1.0', reliance_notice: NOTICE, files: [] }),
  'cells.json': JSON.stringify([
    cell('us-00001', 'NB-CON/REC', 'datacenter', { notes: NOTE }),
    cell('us-00001', 'NB-CON/REC', 'lp_gas'),
    cell('us-00001', 'PIT 1', 'datacenter'),
  ]),
  'withheld.json': JSON.stringify([{ key: 'us-00001/PIT 1/lp_gas', gate: 'extraction', reason: [REASON_1, REASON_2], run_id: RUN_ID }]),
  'state_rules.json': '[]',
  'denylist.txt': '# Third-party code hosts; subdomains included.\n\nmunicode.com\n',
}
const SLUGS = { 'us-00001': { 'NB-CON/REC': 'nb-con-rec', 'PIT 1': 'pit-1' }, 'us-00002': { A: 'a' } }

const cellHtml = (jid: string, slug: string, use: string, id = true, body = '') =>
  `<article data-cell-key="${jid}/${slug}/${use}"${id ? ` id="${use}"` : ''}><p><span class="smark smark--unlisted">Unlisted</span></p>${body}<p data-history>2026-10-10: entered as Unlisted</p></article>`

const reliance = `<aside><p data-verbatim>${enc(NOTICE)}</p><p>Published as is, with no warranty.</p></aside>`

const page = (path: string, main: string, opts: { noindex?: boolean } = {}) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">${opts.noindex ? '<meta name="robots" content="noindex">' : ''}
<title>t</title><link rel="canonical" href="${SITE}${path}"><link rel="stylesheet" href="/_astro/register.css"></head>
<body><nav><a href="/">Home</a> <a href="/#pick">Places</a> <a href="/ai">AI</a></nav><main>${main}</main>
<footer><p data-disclaimer>A research dataset. Not legal advice and not a zoning determination.</p></footer></body></html>`

const PAGES: Record<string, [string, string, { noindex?: boolean }?]> = {
  'index.html': ['/', `<h1>Open zoning data</h1>${reliance}<div id="pick"><a href="/j/us-00001">Place</a> <a href="/j/us-00001/datacenter">2</a> <a href="/j/us-00001/lp_gas">1</a> <a href="https://example.gov/code.pdf">code</a> <a href="https://notmunicode.com/x">ok</a></div>`],
  'j/us-00001/index.html': ['/j/us-00001', `${reliance}<a href="/j/us-00001/d/nb-con-rec">NB</a> <a href="/j/us-00001/d/pit-1#datacenter">PIT 1</a> <a href="/j/us-00002">other</a>`],
  'j/us-00001/datacenter/index.html': ['/j/us-00001/datacenter', `${reliance}${cellHtml('us-00001', 'nb-con-rec', 'datacenter', false)}${cellHtml('us-00001', 'pit-1', 'datacenter', false)}`],
  'j/us-00001/lp_gas/index.html': ['/j/us-00001/lp_gas', `${reliance}${cellHtml('us-00001', 'nb-con-rec', 'lp_gas', false)}`],
  'j/us-00001/d/nb-con-rec/index.html': ['/j/us-00001/d/nb-con-rec', `${reliance}${cellHtml('us-00001', 'nb-con-rec', 'datacenter', true, `<p data-verbatim>${enc(NOTE)}</p>`)}${cellHtml('us-00001', 'nb-con-rec', 'lp_gas')}`],
  'j/us-00001/d/pit-1/index.html': ['/j/us-00001/d/pit-1', `${reliance}${cellHtml('us-00001', 'pit-1', 'datacenter')}<article id="lp_gas"><span class="smark smark--withheld">Not published</span><p>Not published: the answer could not be confirmed against the source text by the automated checks.</p></article>`],
  'j/us-00002/index.html': ['/j/us-00002', '<p>Nothing published here yet, and why.</p>', { noindex: true }],
  'ai/index.html': ['/ai', '<p>Training bots such as ClaudeBot and GPTBot are allowed; claude is welcome to read this.</p>'],
  '404.html': ['/404', '<p>Not found.</p>'],
}
const SITEMAP = ['/', '/j/us-00001', '/j/us-00001/datacenter', '/j/us-00001/lp_gas', '/j/us-00001/d/nb-con-rec', '/j/us-00001/d/pit-1', '/ai']
const sitemap = (paths: string[]) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${SITE}${p}</loc></url>`).join('')}</urlset>\n`

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'ozr-check-'))
  const distDir = join(root, 'dist')
  const releaseDir = join(root, 'release')
  const write = (base: string, rel: string, body: string) => {
    mkdirSync(dirname(join(base, rel)), { recursive: true })
    writeFileSync(join(base, rel), body)
  }
  for (const [f, body] of Object.entries(RELEASE)) write(releaseDir, f, body)
  const slugsPath = join(root, 'slugs.json')
  writeFileSync(slugsPath, JSON.stringify(SLUGS))
  for (const [f, [path, main, opts]] of Object.entries(PAGES)) write(distDir, f, page(path, main, opts))
  write(distDir, '_astro/register.css', 'body{}')
  write(distDir, 'sitemap.xml', sitemap(SITEMAP))
  write(distDir, 'llms.txt', `# open-zoning-rules\n\n${NOTICE}\n\n- [Places](${SITE}/#pick)\n`)
  // downloads are never scanned: these would fail every check if they were
  write(distDir, 'downloads/v0.1.0/cells.json', `{"matched_text": "x", "run_id": "${RUN_ID}", "w": "${BANNED} legal advice"}`)
  const edit = (rel: string, fn: (s: string) => string) => writeFileSync(join(distDir, rel), fn(readFileSync(join(distDir, rel), 'utf8')))
  const run = () => checkDist({ distDir, releaseDir, slugsPath, site: SITE })
  const checks = () => [...new Set(run().map((f: { check: string }) => f.check))].sort()
  return { distDir, write: (rel: string, body: string) => write(distDir, rel, body), edit, run, checks }
}

const D_NB = 'j/us-00001/d/nb-con-rec/index.html'
const D_PIT = 'j/us-00001/d/pit-1/index.html'
const L_DC = 'j/us-00001/datacenter/index.html'

describe('check-dist fixture', () => {
  it('passes the clean tree, including the verbatim Cherokee-style note and the /ai bot names', () => {
    expect(fixture().run()).toEqual([])
  })
})

describe('coverage', () => {
  it('fails when a published cell is missing from its district page', () => {
    const f = fixture()
    f.edit(D_PIT, (s) => s.replace('data-cell-key="us-00001/pit-1/datacenter"', 'data-x="1"'))
    expect(f.checks()).toContain('coverage')
  })
  it('fails when a cell appears twice across district pages', () => {
    const f = fixture()
    f.edit(D_PIT, (s) => s.replace('</main>', `${cellHtml('us-00001', 'nb-con-rec', 'lp_gas', false)}</main>`))
    expect(f.checks()).toContain('coverage')
  })
  it('fails when a jurisdiction x use page lacks one of its cells', () => {
    const f = fixture()
    f.edit(L_DC, (s) => s.replace('data-cell-key="us-00001/pit-1/datacenter"', 'data-x="1"'))
    expect(f.checks()).toContain('coverage')
  })
  it('fails when a jurisdiction x use page is missing', () => {
    const f = fixture()
    rmSync(join(f.distDir, 'j/us-00001/lp_gas'), { recursive: true })
    expect(f.checks()).toContain('coverage')
  })
})

describe('reliance', () => {
  it('fails on a cell page without the notice', () => {
    const f = fixture()
    f.edit(D_PIT, (s) => s.replace(enc(NOTICE), 'A notice.'))
    expect(f.checks()).toEqual(['reliance'])
  })
  it('fails on a page with only a status mark and no notice', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</main>', '<span class="smark smark--permitted">Permitted</span></main>'))
    expect(f.checks()).toEqual(['reliance'])
  })
})

describe('internal links', () => {
  it('fails on a link to a page that does not exist', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</main>', '<a href="/j/us-00009">x</a></main>'))
    expect(f.checks()).toEqual(['links'])
  })
  it('fails on an anchor with no matching id', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</main>', '<a href="/j/us-00001/d/pit-1#battery_storage">x</a></main>'))
    expect(f.checks()).toEqual(['links'])
  })
  it('resolves a link to a release download, which it never scans', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</main>', '<a href="/downloads/v0.1.0/cells.json">cells.json</a></main>'))
    expect(f.run()).toEqual([])
  })
  it('fails on a trailing slash', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</main>', '<a href="/j/us-00001/">x</a></main>'))
    expect(f.checks()).toEqual(['links'])
  })
})

describe('sitemap', () => {
  it('fails on an entry that is not a page', () => {
    const f = fixture()
    f.write('sitemap.xml', sitemap([...SITEMAP, '/j/us-00009']))
    expect(f.checks()).toEqual(['sitemap'])
  })
  it('fails on an entry with a trailing slash', () => {
    const f = fixture()
    f.write('sitemap.xml', sitemap(SITEMAP.map((p) => (p === '/ai' ? '/ai/' : p))))
    expect(f.checks()).toContain('sitemap')
  })
  it('fails when an indexable page is missing, or a noindex page is listed', () => {
    const f = fixture()
    f.write('sitemap.xml', sitemap(SITEMAP.filter((p) => p !== '/ai')))
    expect(f.checks()).toEqual(['sitemap'])
    f.write('sitemap.xml', sitemap([...SITEMAP, '/j/us-00002']))
    expect(f.checks()).toEqual(['sitemap'])
  })
})

describe('internal data', () => {
  it('fails on one planted withheld reason, entity-encoded, from a multi-reason entry', () => {
    const f = fixture()
    f.edit(D_PIT, (s) => s.replace('</main>', `<p>${enc(REASON_2)}</p></main>`))
    expect(f.checks()).toEqual(['internal-data'])
  })
  it('fails on a run id, a history ref or an internal key name', () => {
    for (const planted of [RUN_ID, REF, 'matched_text']) {
      const f = fixture()
      f.edit('ai/index.html', (s) => s.replace('</main>', `<p>${planted}</p></main>`))
      expect(f.checks()).toEqual(['internal-data'])
    }
  })
  it('fails on a history author inside a cell', () => {
    const f = fixture()
    f.edit(D_PIT, (s) => s.replace('2026-10-10: entered as Unlisted', '2026-10-10: entered as Unlisted by claude'))
    expect(f.checks()).toEqual(['internal-data'])
  })
})

describe('banned words', () => {
  it('fails on the banned word anywhere, even verbatim', () => {
    const f = fixture()
    f.edit(D_NB, (s) => s.replace(enc(NOTE), `${enc(NOTE)} ${BANNED}`))
    expect(f.checks()).toEqual(['banned-words'])
  })
  it('fails on "legal advice" in site-written text', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</main>', '<p>This is not legal advice.</p></main>'))
    expect(f.checks()).toEqual(['banned-words'])
  })
  it('fails on "determination" in site-written text, and passes it inside data-verbatim', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</main>', '<p>Each answer is a determination.</p></main>'))
    expect(f.checks()).toEqual(['banned-words'])
    const g = fixture()
    g.edit('ai/index.html', (s) => s.replace('</main>', '<blockquote data-verbatim><p>Each answer is a determination.</p></blockquote></main>'))
    expect(g.run()).toEqual([])
  })
  it('removes verbatim release strings from .txt before scanning, and fails site-written text there', () => {
    const f = fixture()
    f.write('llms.txt', `# open-zoning-rules\n\n${NOTICE}\n\nNote: ${NOTE}\n`)
    expect(f.run()).toEqual([])
    f.write('llms.txt', '# open-zoning-rules\n\nUse this as a determination.\n')
    expect(f.checks()).toEqual(['banned-words'])
  })
})

describe('denylist', () => {
  it('fails on a denylisted host, exactly or as a subdomain', () => {
    for (const url of ['https://municode.com/library', 'https://library.municode.com/va']) {
      const f = fixture()
      f.edit('ai/index.html', (s) => s.replace('</main>', `<a href="${url}">code</a></main>`))
      expect(f.checks()).toEqual(['denylist'])
    }
  })
  it('fails on a denylisted host in a text file', () => {
    const f = fixture()
    f.write('llms.txt', '# open-zoning-rules\n\nSee https://library.municode.com/va for the code.\n')
    expect(f.checks()).toEqual(['denylist'])
  })
})

// ---------- review fixes (docs/test-results/site-review-fixes.v0.1.0.md) ----------

describe('review: banned words in attributes and JSON-LD', () => {
  it('fails on "legal advice" or "determination" in a title, aria-label or alt', () => {
    for (const attr of ['title', 'aria-label', 'alt']) {
      const f = fixture()
      f.edit('ai/index.html', (s) => s.replace('<a href="/ai">AI</a>', `<a href="/ai" ${attr}="This is legal advice and a determination">AI</a>`))
      expect(f.checks(), attr).toEqual(['banned-words'])
    }
  })
  it('fails on site-written JSON-LD, and passes a verbatim release string inside it', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</head>', '<script type="application/ld+json">{"@type":"Dataset","description":"Each answer is a determination."}</script></head>'))
    expect(f.checks()).toEqual(['banned-words'])
    const g = fixture()
    g.edit('ai/index.html', (s) => s.replace('</head>', `<script type="application/ld+json">${JSON.stringify({ '@type': 'Dataset', description: NOTE })}</script></head>`))
    expect(g.run()).toEqual([])
  })
})

describe('review: coverage counts duplicate release rows', () => {
  it('fails when cells.json holds one key twice, even when the pages repeat it to match', () => {
    const f = fixture()
    const cells = JSON.parse(RELEASE['cells.json'])
    writeFileSync(join(f.distDir, '..', 'release', 'cells.json'), JSON.stringify([...cells, cells[1]]))
    f.edit('j/us-00001/lp_gas/index.html', (s) => s.replace('</main>', `${cellHtml('us-00001', 'nb-con-rec', 'lp_gas', false)}</main>`))
    expect(f.checks()).toContain('coverage')
  })
})

describe('review: the reliance notice must be visible text', () => {
  it('fails when the only copy of the notice is inside a script', () => {
    const f = fixture()
    f.edit(D_PIT, (s) => s.replace(`<p data-verbatim>${enc(NOTICE)}</p>`, `<script type="application/ld+json">${JSON.stringify({ text: NOTICE })}</script>`))
    expect(f.checks()).toEqual(['reliance'])
  })
})

describe('review: denylist normalises hosts as contamination.py does', () => {
  it('fails on a trailing FQDN dot in an href', () => {
    const f = fixture()
    f.edit('ai/index.html', (s) => s.replace('</main>', '<a href="https://municode.com./va">code</a></main>'))
    expect(f.checks()).toEqual(['denylist'])
  })
  it('fails on a URL followed by punctuation in a text file', () => {
    const f = fixture()
    f.write('llms.txt', '# open-zoning-rules\n\nSee https://library.municode.com, or https://municode.com. for the code.\n')
    expect(f.run().filter((x: { check: string }) => x.check === 'denylist')).toHaveLength(2)
  })
})

describe('review: district redirects resolve', () => {
  it('fails on a _redirects target with no page, and passes one that resolves', () => {
    const f = fixture()
    f.write('_redirects', '# district redirects\n/j/us-00001/d/pit-0 /j/us-00001/d/pit-1 301\n')
    expect(f.run()).toEqual([])
    f.write('_redirects', '/j/us-00001/d/pit-0 /j/us-00001/d/pit-9 301\n')
    expect(f.checks()).toEqual(['links'])
  })
})
