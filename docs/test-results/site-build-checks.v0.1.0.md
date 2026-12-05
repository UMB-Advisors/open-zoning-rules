# Site build checks: foundation proofs, v0.1.0

**TL;DR**
- Records the three foundation proofs from `site/docs/build-plan.v0.4.1.md` section 2. Each one shows the failing output first, then the passing output.
- Proof 1: a release copy with one changed byte in `cells.json` fails `pnpm build` on the manifest hash.
- Proof 2: a release copy with one invalid `status`, and the hash recomputed so the hash check passes, fails `pnpm build` on the schema check (Ajv, draft 2020-12).
- Proof 3: the loader tests, and every other new foundation test, failed before the code they test existed. The `check-dist` fixture tests also failed against a no-op stub.
- The section 3 proofs against the real `dist/` are appended here at integration.

Run on 2026-12-05, Node 22.23.4 (`mise exec node@22.23.4 --`), pnpm 9.15.9, branch `feat/zoning-site`, base `9e2c0f5`. In the output below, `<repo>` stands for the checkout and `<scratch>` for a temporary directory outside it. Long lines are cut.

## Proof 1: manifest hash

Setup: copy `releases/v0.1.0/` to `<scratch>/rel-hash` and change one byte in `cells.json` (the first `"permitted"` becomes `"Permitted"`). The manifest is left alone.

```sh
cd site && OZR_RELEASE_DIR=<scratch>/rel-hash pnpm build; echo "exit=$?"
```

Failing output:

```
09:38:22 ▶ src/pages/directions/a/district-ip.astro
09:38:22   └─ /directions/a/district-ip/index.html sha256 mismatch for cells.json: manifest 73c4f2551d1b98f9cb02b4a14b4e2399a8487d97ba54e86eadac8682e4ec2388, file 47e9a57c0e223611abc5eb4eb1d496486011a3c3cd438069d48013c132edbac0
  Stack trace:
    at verifyRelease (file:///<repo>/site/dist/chunks/view_ChFxYwOB.mjs:40:33)
    at release (file:///<repo>/site/dist/chunks/view_ChFxYwOB.mjs:183:21)
 ELIFECYCLE  Command failed with exit code 1.
exit=1
```

Passing output, from the pinned release (`pnpm build` with no override):

```
09:38:30 [build] 5 page(s) built in 993ms
09:38:30 [build] Complete!
copied 11 release files to <repo>/site/dist/downloads/v0.1.0
exit=0
```

## Proof 2: schema

Setup: copy `releases/v0.1.0/` to `<scratch>/rel-schema`. In the copy, set the first cell's `status` to `"maybe"` and change nothing else. Then write the new `cells.json` sha256 into the copy's `manifest.json`, so the hash check passes and Ajv is the check that fails.

```sh
cd site && OZR_RELEASE_DIR=<scratch>/rel-schema pnpm build; echo "exit=$?"
```

Failing output:

```
09:38:23   └─ /directions/a/district-ip/index.html schema check failed for cells.json record 0: [{"instancePath":"/status","schemaPath":"#/properties/status/enum","keyword":"enum","params":{"allowedValues":["permitted","conditional","prohibited","unlisted"]},"message":"must be equal to one of the allowed values"}]
 ELIFECYCLE  Command failed with exit code 1.
exit=1
```

Passing output: the same as proof 1. The pinned release validates whole (manifest, sources, amendments) and record by record (704 cells, 10 jurisdictions, 21 state rules). The same case is a unit test, `schema check > fails a schema-invalid cell even when the manifest hash matches`, in `site/tests/release.test.ts`.

## Proof 3: loader, and the other new tests, failing first

### Loader (`site/tests/release.test.ts`)

The new tests ran against the unchanged `src/lib/release.ts`. The committed slug map `src/data/slugs.json` had been generated first, so the file could load.

```sh
cd site && pnpm exec vitest run tests/release.test.ts
```

Failing output:

```
   × loader, foundation > strips matched_text from every cell
   × loader, foundation > fails on a district missing from the slug map
   × loader, foundation > fails on a slug collision within a jurisdiction
   × loader, foundation > reads OZR_RELEASE_DIR, with the pinned path as the default
   × loader, foundation > types every state rule effect, and has preemption text for every effect but none_found
   × schema check > fails a schema-invalid cell even when the manifest hash matches
 FAIL  tests/release.test.ts > loader, foundation > strips matched_text from every cell
AssertionError: expected [ 'jurisdiction_id', …(22) ] to not include 'matched_text'
 FAIL  ... > fails on a slug collision within a jurisdiction
AssertionError: expected [Function] to throw error matching /collision/ but got '(0 , resolveSlu…'
 FAIL  ... > reads OZR_RELEASE_DIR, with the pinned path as the default
TypeError: (0 , releaseDir) is not a function
 FAIL  ... > types every state rule effect, ...
AssertionError: expected [ 'local_ban_preempted', …(2) ] to deeply equal [ 'local_ban_preempted', …(3) ]
 FAIL  ... > schema check > fails a schema-invalid cell even when the manifest hash matches
AssertionError: expected function to throw an error, but it didn't
      Tests  6 failed | 11 passed (17)
```

Four of the new loader tests passed against the old code, as expected:

| Test | Why it passed before the change |
|---|---|
| all 53 `definition_evidence` entries are one quote object each | The old loader passed the objects through untouched. The defect was in the type (`Quote[]`) and in the prototype `Cell`, which tested `.length` on an object and silently rendered no definition. `tests/components.test.ts` now covers rendering. |
| one grade drops once `today` is more than 12 months past `checked_at` | The staleness rule already existed. The test now guards it. |
| the committed slug map covers all 297 districts | The old loader computed the same slugs that the map now stores. |
| `source_date` stays a string, including `"unknown"` | This is a type change only. |

Passing output:

```
 ✓ tests/release.test.ts (17 tests) 297ms
      Tests  17 passed (17)
```

### The other new test files

The first run came before any implementation existed, so every new file failed on its missing module:

```
 FAIL  tests/check-dist.test.ts   Error: Cannot find module '../scripts/check-dist.mjs'
 FAIL  tests/components.test.ts   Error: Cannot find module '../src/components/Cell.astro'
 FAIL  tests/href.test.ts         Error: Cannot find module '../src/lib/href'
 FAIL  tests/view.test.ts         Error: Cannot find module '../src/lib/view'
```

A missing module shows little on its own. So the `check-dist` fixture tests (`pnpm verify`) were also run against a stub, `export function checkDist() { return [] }`. With the stub, the clean tree passes and every failing case fails:

```
   ✓ check-dist fixture > passes the clean tree, including the verbatim Cherokee-style note and the /ai bot names
   × coverage > fails when a published cell is missing from its district page
   × coverage > fails when a cell appears twice across district pages
   × coverage > fails when a jurisdiction x use page lacks one of its cells
   × coverage > fails when a jurisdiction x use page is missing
   × reliance > fails on a cell page without the notice
   × reliance > fails on a page with only a status mark and no notice
   × internal links > fails on a link to a page that does not exist
   × internal links > fails on an anchor with no matching id
   × internal links > fails on a trailing slash
   × sitemap > fails on an entry that is not a page
   × sitemap > fails on an entry with a trailing slash
   × sitemap > fails when an indexable page is missing, or a noindex page is listed
   × internal data > fails on one planted withheld reason, entity-encoded, from a multi-reason entry
   × internal data > fails on a run id, a history ref or an internal key name
   × internal data > fails on a history author inside a cell
   × banned words > fails on the banned word anywhere, even verbatim
   × banned words > fails on "legal advice" in site-written text
   × banned words > fails on "determination" in site-written text, and passes it inside data-verbatim
   × banned words > removes verbatim release strings from .txt before scanning, and fails site-written text there
   × denylist > fails on a denylisted host, exactly or as a subdomain
   × denylist > fails on a denylisted host in a text file
      Tests  21 failed | 1 passed (22)
```

Passing output, with the real script:

```
$ pnpm verify
 Test Files  1 passed (1)
      Tests  22 passed (22)

$ pnpm test
 ✓ tests/href.test.ts (4 tests)
 ✓ tests/check-dist.test.ts (22 tests)
 ✓ tests/view.test.ts (9 tests)
 ✓ tests/release.test.ts (17 tests)
 ✓ tests/components.test.ts (11 tests)
 Test Files  5 passed (5)
      Tests  63 passed (63)
```

### `check-dist` on the real `dist/` at foundation

`pnpm check-dist` on today's build fails only the checks that wait for the lanes' pages:

```
check-dist: coverage: 749 failures
check-dist: links: 156 failures
check-dist: sitemap: 1 failure
```

- **Coverage** fails because district and jurisdiction x use pages do not exist yet.
- **Links** fails because the nav and footer point at lane C pages, and cells link to `/source/<id>`.
- **Sitemap** fails because there is no `sitemap.xml` yet.

Reliance, internal data, banned words and the denylist all pass on the prototype pages. Integration puts the script into `pnpm build` once these pass.

## Integration: `check-dist` inside `pnpm build`, proven on the real `dist/`

At integration (`feat/zoning-site` at `cdc54f1`, lanes A to D merged, the prototype deleted), `pnpm build` ends with `node scripts/check-dist.mjs`. On the clean build:

```
$ pnpm build
...
copied 11 release files to .../site/dist/downloads/v0.1.0
check-dist: every check passed
```

### Each check failing once on a mutated copy

Method: copy the built `site/dist/` to a scratch directory, apply one mutation, and run `node scripts/check-dist.mjs <copy>` from `site/`. Each case starts from a fresh copy. The planted withheld reason is the second item of a multi-reason `withheld.json` entry, entity-encoded as Astro would write it; its text is elided below so this file does not repeat it.

#### coverage: one entry removed

Mutation in `j/us-51143/d/a-1/index.html`. Exit 1.

```
check-dist: coverage: 1 failure
  district pages: cell us-51143/a-1/warehouse_distribution appears 0 times on district pages
```

#### coverage: one entry duplicated

Mutation in `j/us-51143/d/a-1/index.html`. Exit 1.

```
check-dist: coverage: 1 failure
  district pages: cell us-51143/a-1/warehouse_distribution appears 2 times on district pages
```

#### reliance: one page without the notice

Mutation in `j/us-51143/d/a-1/index.html`. Exit 1.

```
check-dist: reliance: 1 failure
  j/us-51143/d/a-1/index.html: page shows a cell or status without manifest.reliance_notice
```

#### links: one broken link

Mutation in `about/index.html`. Exit 1.

```
check-dist: links: 1 failure
  about/index.html: /j/us-99999 has no page or file in dist/
```

#### links: one broken anchor

Mutation in `about/index.html`. Exit 1.

```
check-dist: links: 1 failure
  about/index.html: /j/us-51143/d/a-1#no-such-use: no id "no-such-use" on j/us-51143/d/a-1/index.html
```

#### sitemap: one bad entry

Mutation in `sitemap.xml`. Exit 1.

```
check-dist: sitemap: 1 failure
  sitemap.xml: https://zoning.umbadvisors.com/j/us-99999 is not a page in dist/
```

#### internal data: one planted raw reason (second item of a multi-reason entry)

Mutation in `about/index.html`. Exit 1.

```
check-dist: internal-data: 1 failure
  about/index.html: internal release value appears: <the planted withheld reason, elided here>
```

#### banned words: one planted word in site copy

Mutation in `about/index.html`. Exit 1.

```
check-dist: banned-words: 1 failure
  about/index.html: "determination" in site-written text: domains included: Each answer is a determination. Data: open-zoning-rules
```

#### denylist: one planted denylisted link

Mutation in `about/index.html`. Exit 1.

```
check-dist: denylist: 1 failure
  about/index.html: https://library.municode.com/va/x is on the denylist (municode.com)
```

### Integration fixes, each test failing first

**Download links (`tests/check-dist.test.ts`, "resolves a link to a release download").** Lane C reported that `walk()` skipped `dist/downloads/`, so every `href.download` link failed. Before the fix:

```
$ pnpm exec vitest run tests/check-dist.test.ts -t "release download"
AssertionError: expected [ { check: 'links', …(2) } ] to deeply equal []
+     "check": "links",
+     "detail": "/downloads/v0.1.0/cells.json has no page or file in dist/",
+     "file": "ai/index.html",
 Test Files  1 failed (1)
      Tests  1 failed | 22 skipped (23)
```

After the fix (downloads are link targets and are still never scanned): `Tests  23 passed (23)`.

**Withheld marks on `/use/<use>` (`tests/lane-b.test.ts`).** The test now expects a withheld mark to link to `#<use>` on its district page, where lane A anchors withheld classes too. Before the page change:

```
$ pnpm exec vitest run tests/lane-b.test.ts
   × /use/<use> > datacenter: notice, every district once, marks link only to pages that exist
     → expected '/j/us-12069/d/a' to be '/j/us-12069/d/a#datacenter'
   × /use/<use> > lp_gas: notice, every district once, marks link only to pages that exist
     → expected '/j/us-12069/d/hm' to be '/j/us-12069/d/hm#lp_gas'
```

After the change, every lane B test passes.
