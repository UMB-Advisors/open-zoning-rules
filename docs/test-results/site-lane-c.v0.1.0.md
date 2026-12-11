# Site lane C: failing-first evidence, v0.1.0

**TL;DR**
- `site/tests/lane-c.test.ts` (24 tests) covers the lane C routes of build plan v0.4.1: `/releases`, `/releases/0.1.0`, `/about`, `/method`, `/corrections`, `/ai`, `404`, `/llms.txt`, `/llms-full.txt`, `/sitemap.xml` and `public/robots.txt`.
- First run, against stub pages (each page a bare `Layout`, each endpoint an empty response, `robots.txt` empty): 16 failed and 8 passed. The 8 that passed are guards: no banned word, no internal data, no trailing-slash link, and the reliance notice wherever a status mark shows. A stub page meets all of them without trying.
- Second run, against the implementation: 24 passed.
- `check-dist` on a lane-only `dist/` reports no banned-word, internal-data, denylist or reliance failure on a lane C file. The other failures come from pages that other lanes build, plus one bug in the frozen `check-dist.mjs` (below).

## Failing first (stubs)

Command, from `site/` under Node 22: `pnpm exec vitest run tests/lane-c.test.ts`

```
✓ lane C pages, site-wide rules > /releases: no banned word in site-written text, no internal data, no trailing-slash link
✓ lane C pages, site-wide rules > /releases/0.1.0: no banned word in site-written text, no internal data, no trailing-slash link
✓ lane C pages, site-wide rules > /about: no banned word in site-written text, no internal data, no trailing-slash link
✓ lane C pages, site-wide rules > /method: no banned word in site-written text, no internal data, no trailing-slash link
✓ lane C pages, site-wide rules > /corrections: no banned word in site-written text, no internal data, no trailing-slash link
✓ lane C pages, site-wide rules > /ai: no banned word in site-written text, no internal data, no trailing-slash link
✓ lane C pages, site-wide rules > /404: no banned word in site-written text, no internal data, no trailing-slash link
× lane C pages, site-wide rules > names UMB Advisors only on /about (outside the footer and the shared JSON-LD)
✓ lane C pages, site-wide rules > carries the reliance notice verbatim on every page that shows a status mark
× lane C pages, site-wide rules > 404 is noindex and links home
× /releases and /releases/<version> > lists every manifest file, its sha256 and a download link, plus manifest.json
× /releases and /releases/<version> > emits Dataset JSON-LD with the CC-BY-4.0 licence and one DataDownload per file
× /releases and /releases/<version> > quotes the accuracy caveat verbatim, with the gate results, and has a changelog
× /releases and /releases/<version> > /releases links to the release page
× /method > quotes accuracy.json caveat and measure verbatim, with every gate
× /method > explains every withheld reason with its count
× /corrections and /ai > /ai links every machine-readable file
× /corrections and /ai > /corrections links to the method and the release
× machine-readable endpoints > sitemap.xml is sitemapPaths() as absolute URLs, with no trailing slash but the root
× machine-readable endpoints > llms.txt: reliance notice verbatim, no banned word, no internal data
× machine-readable endpoints > llms-full.txt: reliance notice verbatim, no banned word, no internal data
× machine-readable endpoints > llms.txt links every jurisdiction x use page with published cells, and the full text
× machine-readable endpoints > llms-full.txt carries every published cell once, by its citable URL, with its quote verbatim
× robots.txt > allows search and training bots and points at the sitemap
⎯⎯⎯⎯⎯⎯ Failed Tests 16 ⎯⎯⎯⎯⎯⎯⎯
Tests  16 failed | 8 passed (24)
```

## Passing (implementation)

Command: `pnpm exec vitest run tests/lane-c.test.ts --reporter=verbose`

```
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > /releases: no banned word in site-written text, no internal data, no trailing-slash link
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > /releases/0.1.0: no banned word in site-written text, no internal data, no trailing-slash link
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > /about: no banned word in site-written text, no internal data, no trailing-slash link
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > /method: no banned word in site-written text, no internal data, no trailing-slash link
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > /corrections: no banned word in site-written text, no internal data, no trailing-slash link
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > /ai: no banned word in site-written text, no internal data, no trailing-slash link
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > /404: no banned word in site-written text, no internal data, no trailing-slash link
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > names UMB Advisors only on /about (outside the footer and the shared JSON-LD)
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > carries the reliance notice verbatim on every page that shows a status mark
✓ tests/lane-c.test.ts > lane C pages, site-wide rules > 404 is noindex and links home
✓ tests/lane-c.test.ts > /releases and /releases/<version> > lists every manifest file, its sha256 and a download link, plus manifest.json
✓ tests/lane-c.test.ts > /releases and /releases/<version> > emits Dataset JSON-LD with the CC-BY-4.0 licence and one DataDownload per file
✓ tests/lane-c.test.ts > /releases and /releases/<version> > quotes the accuracy caveat verbatim, with the gate results, and has a changelog
✓ tests/lane-c.test.ts > /releases and /releases/<version> > /releases links to the release page
✓ tests/lane-c.test.ts > /method > quotes accuracy.json caveat and measure verbatim, with every gate
✓ tests/lane-c.test.ts > /method > explains every withheld reason with its count
✓ tests/lane-c.test.ts > /corrections and /ai > /ai links every machine-readable file
✓ tests/lane-c.test.ts > /corrections and /ai > /corrections links to the method and the release
✓ tests/lane-c.test.ts > machine-readable endpoints > sitemap.xml is sitemapPaths() as absolute URLs, with no trailing slash but the root
✓ tests/lane-c.test.ts > machine-readable endpoints > llms.txt: reliance notice verbatim, no banned word, no internal data
✓ tests/lane-c.test.ts > machine-readable endpoints > llms-full.txt: reliance notice verbatim, no banned word, no internal data
✓ tests/lane-c.test.ts > machine-readable endpoints > llms.txt links every jurisdiction x use page with published cells, and the full text
✓ tests/lane-c.test.ts > machine-readable endpoints > llms-full.txt carries every published cell once, by its citable URL, with its quote verbatim
✓ tests/lane-c.test.ts > robots.txt > allows search and training bots and points at the sitemap
Tests  24 passed (24)
```

## check-dist on the lane-only build

The run was `pnpm build`, then `check-dist`. It kept only failures on lane C files and dropped links and sitemap entries to `/j`, `/use`, `/state` and `/source` pages, which lanes A and B build. That leaves 12 `links` failures, all of this form:

```
links releases/0.1.0/index.html /downloads/v0.1.0/cells.json has no page or file in dist/
```

The files exist in `dist/downloads/v0.1.0/`. The bug is in `walk()` in `scripts/check-dist.mjs`: it leaves `downloads/` out of the file set, so every download link fails the links check. Integration owns the fix: keep `downloads/` in the file set and skip it only when scanning content.
