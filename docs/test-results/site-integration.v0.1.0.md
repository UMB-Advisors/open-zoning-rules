# Site integration test: PRD success criteria, v0.1.0

**TL;DR**
- `site/tests/integration.test.ts` walks the PRD v0.3.0 success criteria (sections 1, 3, 4 and the phase 1 exit) over the whole built `dist/`. 13 tests.
- Each test is shown failing on a mutated copy of the real `dist/` (`DIST_DIR=<copy>`), in two passes, then passing on the clean build.
- Criteria this test cannot cover, or that this run does not meet, are listed at the end.

## What each test covers

| Test | PRD criterion |
|---|---|
| check-dist reports no failure | Phase 1 exit: every published cell on exactly one district page and its jurisdiction x use page; reliance, links, sitemap, internal data, banned words, denylist (section 6) |
| one page per route | Section 3 route table and counts |
| district and pair pages carry their cells, each anchored | Goal 2: a stable, citable URL per cell |
| pair pages titled by use and place, state rule first | Section 4 SEO titles; section 6 preemption before the local status |
| a cell, everywhere it appears | Section 3 cell contents; goal 3; section 6 grade beside the status, grade C "unconfirmed" |
| withheld cells visible | Goal 4; section 6 withheld risk |
| no published cell: says so, noindex, not in sitemap | Section 3 Palm Beach rule |
| reliance notice verbatim plus no-warranty line | Section 4 reliance notice |
| reliance notice above the fold | Section 4, section 6 |
| `/method` accuracy caveat verbatim | Section 4 |
| downloads hold every manifest file with its hash | Section 4 downloads |
| Dataset JSON-LD with CC-BY-4.0 | Section 4 SEO |
| canonical without trailing slash; sitemap equals indexable pages | Section 4 SEO |

## Failing first

Pass 1 mutations on a copy of `site/dist/`: drop one cell's grade causes, rename the state rule classes on one pair page, remove the no-warranty line from `/use/datacenter`, drop Palm Beach's `noindex`, append a byte to the downloaded `cells.json`.

```
$ DIST_DIR=<copy> pnpm exec vitest run tests/integration.test.ts
   × PRD phase 1 exit: the whole-site check passes on the built dist/ > check-dist reports no failure of any kind 4710ms
     → expected [ { check: 'sitemap', …(2) } ] to deeply equal []
   ✓ PRD section 3: every route, at the release counts > builds exactly one page per route in the route table 5ms
   ✓ PRD section 3: every route, at the release counts > every district and pair page carries exactly its published cells, each with a citable anchor 268ms
   × PRD section 3: every route, at the release counts > pair pages are titled by use and place and put any state rule first 16ms
     → us-12069/cannabis_cultivation_processing shows a state rule: expected -1 to be greater than -1
   × PRD section 3: every route, at the release counts > a cell, everywhere it appears: preemption first, the grade and its cause, labels, the evidence and the source date 585ms
     → /j/us-51143/d/a-1#warehouse_distribution grade cause: expected 'Warehouse and distribution Entry ii ·…' to contain 'Only one reviewer model ran, so the a…'
   ✓ PRD section 3: every route, at the release counts > withheld cells are visible as not published, with a plain reason and the gloss  706ms
   × PRD section 3: every route, at the release counts > a jurisdiction with no published cell says so, is noindex and is left out of the sitemap 1ms
     → us-12099: expected false to be true // Object.is equality
   × PRD section 4: build, reliance, downloads and SEO > every page that shows a cell or status carries the reliance notice verbatim and the no-warranty line 567ms
     → use/datacenter/index.html: expected '<!DOCTYPE html> Datacenter / data pro…' to contain 'Published as is, with no warranty'
   ✓ PRD section 4: build, reliance, downloads and SEO > the reliance notice sits above the fold: in the first block of <main>, before any cell  683ms
   ✓ PRD section 4: build, reliance, downloads and SEO > /method shows the accuracy caveat verbatim 1ms
   × PRD section 4: build, reliance, downloads and SEO > downloads hold every manifest file with the manifest hash 4ms
     → cells.json: expected '4242a4d50f0fdab1f5f360594d520870138bd…' to be '73c4f2551d1b98f9cb02b4a14b4e2399a8487…' // Object.is equality
   ✓ PRD section 4: build, reliance, downloads and SEO > release pages carry Dataset structured data with the CC-BY-4.0 licence 1ms
   ✓ PRD section 4: build, reliance, downloads and SEO > canonical URLs carry no trailing slash and the sitemap lists exactly the indexable pages 275ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯
      Tests  6 failed | 7 passed (13)
```

Pass 2 mutations on a fresh copy: delete one source page, drop one cell's `id`, blank one withheld reason, move the reliance notice to the end of `/use/lp_gas`, remove the accuracy caveat from `/method`, retype the Dataset JSON-LD on `/releases`, add a trailing slash to `/about`'s canonical.

```
$ DIST_DIR=<copy> pnpm exec vitest run tests/integration.test.ts
   × PRD phase 1 exit: the whole-site check passes on the built dist/ > check-dist reports no failure of any kind 5816ms
     → expected [ { check: 'links', …(2) }, …(92) ] to deeply equal []
   × PRD section 3: every route, at the release counts > builds exactly one page per route in the route table 5ms
     → expected 11 to be 12 // Object.is equality
   × PRD section 3: every route, at the release counts > every district and pair page carries exactly its published cells, each with a citable anchor 376ms
     → /j/us-51143/d/a-1#warehouse_distribution: expected undefined to be 'us-51143/a-1/warehouse_distribution' // Object.is equality
   ✓ PRD section 3: every route, at the release counts > pair pages are titled by use and place and put any state rule first 233ms
   ✓ PRD section 3: every route, at the release counts > a cell, everywhere it appears: preemption first, the grade and its cause, labels, the evidence and the source date  872ms
   × PRD section 3: every route, at the release counts > withheld cells are visible as not published, with a plain reason and the gloss 16ms
     → expected 'Datacenter / data processing Entry i …' to contain 'Not published: the answer could not b…'
   ✓ PRD section 3: every route, at the release counts > a jurisdiction with no published cell says so, is noindex and is left out of the sitemap 2ms
   ✓ PRD section 4: build, reliance, downloads and SEO > every page that shows a cell or status carries the reliance notice verbatim and the no-warranty line  756ms
   × PRD section 4: build, reliance, downloads and SEO > the reliance notice sits above the fold: in the first block of <main>, before any cell 937ms
     → use/lp_gas/index.html: expected null not to be null
   × PRD section 4: build, reliance, downloads and SEO > /method shows the accuracy caveat verbatim 41ms
     → expected '<!DOCTYPE html> Method: how open-zoni…' to contain 'What is measured is agreement between…'
   ✓ PRD section 4: build, reliance, downloads and SEO > downloads hold every manifest file with the manifest hash 6ms
   × PRD section 4: build, reliance, downloads and SEO > release pages carry Dataset structured data with the CC-BY-4.0 licence 2ms
     → /releases: expected undefined to be defined
   × PRD section 4: build, reliance, downloads and SEO > canonical URLs carry no trailing slash and the sitemap lists exactly the indexable pages 7ms
     → about/index.html: https://zoning.umbadvisors.com/about/: expected false to be true // Object.is equality
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 8 ⎯⎯⎯⎯⎯⎯⎯
      Tests  8 failed | 5 passed (13)
```

Every one of the 13 tests fails in at least one pass. On the clean build:

```
$ pnpm exec vitest run tests/integration.test.ts
      Tests  13 passed (13)
```

## PRD criteria not met or not covered by this run

| Criterion | Status |
|---|---|
| Phase 1: preview deploy | Not done here. Agents do not push or deploy; a human pushes `feat/zoning-site` |
| Phase 2: jury loop, Lighthouse and axe gates | Not run. Build plan section 5 runs them as a separate launch |
| Phase 2b: Z0 exit, the 60-cell human audit, active moratoria recorded (Cherokee), the `v0.1.0` tag and a resolving `schema_url`, legal notice reviewed | Not met. Dataset gates, outside the site |
| Section 4: weekly scheduled rebuild for staleness | Not met. It needs a `.github/workflows/` file, which agents cannot add |
| Section 4: IndexNow ping after production deploys | Not built. Phase 2b only |
| Section 3: an upstream code rename redirects the old slug | Not built. No redirect mechanism exists yet; the committed slug map keeps today's URLs stable |
| Goal 1: search landing ("can I build a data center in <county>") | Titles and pages are in place; ranking cannot be tested before launch |
| Goal 5: hosting inside the Workers free or $5 plan | Unverified until a deploy |
| Section 4: a build fails on a wrong hash or a schema-invalid file | Met, proven in `site-build-checks.v0.1.0.md` proofs 1 and 2, not re-run by this test |
