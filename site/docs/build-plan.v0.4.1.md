# Build plan: every PRD route from the pinned release, v0.4.1

**TL;DR**
- **Scope.** Build every route in PRD section 3 from `releases/v0.1.0/`: 305 HTML pages, 4 text and XML files, and 11 downloads. The look is direction A; the front door is the plain-language home page Dustin approved on 2026-12-05.
- **Order of work.** A foundation step finishes every shared piece first: data fixes, URL helpers, components, styles, dependencies and checks. Four lanes then only add pages. Integration wires the whole-site check into `pnpm build`.
- **What fails the build:**
  - a wrong manifest hash, a schema-invalid record, or a published cell missing or duplicated;
  - a broken internal link, leaked internal data, a banned word in site copy, or a denylisted host;
  - a missing reliance notice, or a sitemap that does not match the indexable pages.

  Each check is shown failing once, in `docs/test-results/`.
- **Review history.**
  - v0.4.1 applies Gemini round 3 (4 findings, appendix C). v0.4.0 folded both earlier Gemini rounds (22 + 18 findings, all accepted) into the body; the triage is in appendices A and B.
  - A Codex round on the plan is owed. Codex is back after 2026-12-05 8:17 PM PST.

## 0. What changed since addendum A

Dustin found the prototype home confusing on 2026-12-05. The home page in `60b7e62` replaces addendum A's fold.

| Addendum A said | Now |
|---|---|
| The fold opens on one real cell, assembled (fix 2) | The fold says what this is, who it is for, and carries the reliance notice. Then the place x use index (`#pick`), then "What every answer shows" |
| The assembled entry is the home's signature moment | It stays the signature moment, moved below the index as "How to read an answer". Fix 1 applies to it |
| Borrowing B's register index on `/use/<use>` and the home | On `/use/<use>` only. The home uses the numeric place x use index |
| Masthead "Register of record" | "Open zoning data" |

Fixes 3, 4 and 5, borrowing C, and the definition of done all stand.

## 1. Routes (release v0.1.0)

**Conventions**
- **No trailing slashes**, matching PRD section 3, `astro.config.mjs` (`trailingSlash: 'never'`) and `citeAs`. `wrangler.jsonc` gets `"html_handling": "drop-trailing-slash"`.
- **State codes are lowercase** in URLs.
- **Every link comes from `src/lib/href.ts`.**
- **Every page that shows a cell or a status** (all six data route families below) carries `<Reliance compact />` above the fold.
- **Any verbatim release text** a page quotes outside `Cell`, `StateLayer` and `Reliance` (manifest, accuracy or taxonomy text on `/releases`, `/method` and elsewhere) carries `data-verbatim`.

| Route | Count | Owner | Content |
|---|---|---|---|
| `/` | 1 | lane D | <ul><li>Place names link to `/j/<jid>`, use headings to `/use/<use>`, all 45 counts to `/j/<jid>/<use>`, state headers to `/state/<st>`.</li><li>The "get theirs in the build" line goes.</li><li>"How to read an answer" below the index, with fix 1: the state sheet never covers the table key, the note or the provenance.</li></ul> |
| `/j/<jid>/<use>` | 45 | lane A | <ul><li>The state rule once at the top, in full, with "The rule covers only this" and the per-state tally (borrowing C).</li><li>Each row has a short linked preemption tag before its local status (`stateMode="tag"`, fix 3).</li><li>A contents index by status.</li></ul> |
| `/j/<jid>` | 10 | lane A | <ul><li>District x use grid; `unlisted_rule` and `conditional_zoning_unmapped` in words; state rules; withheld count with the fix 4 gloss.</li><li>Districts without a district page are unlinked rows (`hasDistrictPage`).</li><li>Sources: the 12 cited ones link to `/source/<id>` (`hasSourcePage`); the rest link only to their external `url`.</li><li>Palm Beach: "nothing published, here is why", `noindex`.</li></ul> |
| `/j/<jid>/d/<slug>` | 220 | lane A | Only districts with at least one published cell. Every use class, each cell in full, anchored `#<use_class>` |
| `/use/<use>` | 7 | lane B | Every jurisdiction's statuses; borrowing B's compact index with withheld as a hollow mark. A mark links only when `hasDistrictPage` is true |
| `/state/<st>` | 3 | lane B | <ul><li>Active rules (`effect !== 'none_found'`) through `StateLayer`, with conditions at equal size, the tally and the affected cells.</li><li>`none_found` rules in a separate plain list, showing conditions or setbacks where present, with no empty links.</li></ul> |
| `/source/<id>` | 12 | lane B | Document, date via `formatSourceDate`, every citing cell |
| `/releases`, `/releases/0.1.0` | 2 | lane C | <ul><li>Manifest, hashes, download links via `href.download`.</li><li>`accuracy.json` metrics with the caveat verbatim; changelog.</li><li>`Dataset` JSON-LD through `Layout`'s `jsonLd` slot.</li></ul> |
| `/about`, `/method`, `/corrections` | 3 | lane C | <ul><li>`/method` carries the `accuracy.json` metrics with the caveat verbatim (PRD section 4).</li><li>UMB is named only on `/about` and in the footer.</li><li>Any release text quoted on these pages carries `data-verbatim`.</li></ul> |
| `/ai` | 1 | lane C | |
| `/llms.txt`, `/llms-full.txt`, `/sitemap.xml` | 3 | lane C | <ul><li>Astro endpoints built from `release()` and `href`.</li><li>The sitemap lists every HTML page except `404` and `noindex` pages, with no trailing slashes.</li></ul> |
| `/robots.txt` | 1 | lane C | Static: allows search and training bots, plus a `Sitemap:` line |
| `/downloads/v0.1.0/<file>` | 11 | foundation | `manifest.json`, plus every `files` and `other_files` entry, copied at build time |
| `404` | 1 | lane C | |

## 2. Foundation (the workflow's scaffold agent)

This is a static Astro site: no database, auth, roles, migrations or seed. Work in `site/`.

**Dependencies.**
- Add `ajv`, `node-html-parser` and self-hosted fonts (`@fontsource-variable/newsreader`, `@fontsource/ibm-plex-mono`).
- After foundation, `site/package.json` and `site/pnpm-lock.yaml` are frozen.

**Data (`src/lib/`)**
1. `data.ts` moves to `src/lib/view.ts`, without `BASE`. It adds:
   - `hasDistrictPage(jid, code)` and `hasSourcePage(id)`;
   - `formatSourceDate(d)`, which returns "date unknown" for `null` or `"unknown"` (20 sources have `"unknown"`);
   - `withheldGloss`, the fix 4 wording.
2. `release.ts`:
   - Reads the `OZR_RELEASE_DIR` env override; the pinned path stays the default.
   - `definition_evidence` is one `Quote` object, not a list (53 cells).
   - Strips `matched_text`, as it already strips `history[].by` and `ref`.
   - `Source.source_date` is a `string`.
   - `StateRule` matches `state_rule.schema.json`:
     - optional `citation`, `quote`, `url`, `effective_date` and `setbacks`;
     - `checked_at`;
     - the full `effect` union, including `none_found` and `state_siting_optional`.
   - `PreemptionEffect` becomes `Exclude<StateRule['effect'], 'none_found'>`; `PREEMPTION_TEXT` and `EFFECT_WORD` cover every member, so `StateLayer` accepts any rule whose effect is not `none_found`.
   - Reads `src/data/slugs.json`, which is generated and committed for all 297 districts. It fails on a district missing from the file or on a slug collision.
3. Tests in `tests/release.test.ts`:
   - all 53 definition objects load;
   - `matched_text` is absent;
   - a staleness grade drop once `today` is more than 12 months past `checked_at`;
   - slug-map gap and collision fail.

**Schema check.**
- `new Ajv2020({ strictTypes: false })` against `schema/`, resolved from the repo root, never from `OZR_RELEASE_DIR`.
- `manifest.json`, `sources.json` and `amendments.json` are validated whole. `cells.json`, `jurisdictions.json` and `state_rules.json` are validated record by record.
- `withheld.json`, `taxonomy.json` and `accuracy.json` have no schema; a code comment says so.
- It runs inside `loadRelease`, after the hash check.

**Proofs foundation records in `docs/test-results/site-build-checks.v0.1.0.md`** (each with the command, the failing output, then the passing output):
1. **Manifest hash.** `OZR_RELEASE_DIR=<copy with one byte changed in cells.json> pnpm build` exits non-zero.
2. **Schema.** The same, on a copy with one cell's `status` set to an unknown value and `cells.json`'s sha256 recomputed in the copy's manifest, so ajv is the check that fails.
3. **Loader.** The loader's owed failing-first evidence.

**URL helpers (`src/lib/href.ts`).**
- One function per route, plus `href.cell(c)` (`/j/<jid>/d/<slug>#<use>`), `href.download(path)` and `href.state(st)` (lowercase).
- No helper ever returns a trailing slash, except for `/`.

**Components (`src/components/`), finished and then frozen.**
- **`Layout`**
  - Drop the hard-coded `noindex` meta. Previews rely on `public/_headers`, and a `noindex` prop serves Palm Beach.
  - Canonical links from `Astro.site` plus the path.
  - `Organization` JSON-LD, and a `jsonLd` slot.
  - `crumb` is replaced by `breadcrumbs: { name: string; href: string }[]`, which renders the visible crumb and emits `BreadcrumbList`.
  - Nav: `/#pick`, `/releases/0.1.0`, `/about`, `/method`.
  - Footer links: `/releases`, `/about`, `/method`, `/corrections`, `/ai`. The footer disclaimer carries `data-disclaimer`.
  - Google Fonts links and preconnects are removed.
- **`Cell`**
  - `data-cell-key="<jid>/<slug>/<use>"`, carried only by `Cell`.
  - `stateMode?: 'full' | 'ref' | 'tag'`, forwarded to `StateLayer`.
  - Renders `definition_evidence`, and the table key for table evidence.
  - Keeps the external primary-source link and adds `href.source` when `hasSourcePage`.
  - "Cite as" is `<a href={href.cell(c)}>{citeAs(c)}</a>`.
  - `data-verbatim` on the quote, definition, absence hits, table key, amendment quote and notes.
- **`StateLayer`**
  - A `mode="tag"` short linked tag (fix 3).
  - "The rule covers only this" and an optional `tally` prop (borrowing C).
  - `data-verbatim` on the quote and conditions.
  - Never renders an empty link.
- **`Withheld`**: the fix 4 gloss and the `/method` link.
- **`Reliance`**: `data-verbatim` on the notice.
- **`StatusMark`**: moved as is.

**Styles.**
- `a.css` becomes `src/styles/register.css`, frozen.
- `--serif` and `--mono` match the self-hosted `@font-face` names (for example `'Newsreader Variable'`).
- Each lane gets its own CSS file.

**Paths.**
- Foundation updates the imports in `src/pages/index.astro`, `src/directions/a/DistrictTemplate.astro` and `src/pages/directions/a/*`, so the build stays green until integration deletes the prototype. In those prototype files it also replaces `BASE` with the literal `'/directions/a'` and moves `crumb` to `breadcrumbs`.
- It clears the 3 `astro check` errors.

**Build steps.**
- `site/wrangler.jsonc` gets `"html_handling": "drop-trailing-slash"`.
- `pnpm build` runs `astro build`, then `node scripts/copy-release.mjs`. The copy step reads `RELEASE_VERSION` and `OZR_RELEASE_DIR`, and copies `manifest.json` plus every `files` and `other_files` entry into `dist/downloads/v${RELEASE_VERSION}/`.

**`scripts/check-dist.mjs`, written and unit-tested in foundation.**
- It takes a `distDir` argument (default `./dist`) and reads every release input from `OZR_RELEASE_DIR`.
- The unit tests run on small fixture `dist/` trees: one failing case per check in section 3, including a withheld reason that contains a quote, from a multi-reason entry.
- It is exposed as `pnpm verify` and is not part of `pnpm build` until integration.

**`site/docs/lanes.md`.**
- Each lane's owned files.
- The frozen files: components, `register.css`, `src/lib/*`, `package.json`, the lockfile, `tests/release.test.ts`, `astro.config.mjs` and `wrangler.jsonc`.
- The helper and prop contracts above.

## 3. Checks (`check-dist.mjs`; wired into `pnpm build` at integration)

**How it reads pages.**
- It parses HTML with `node-html-parser`.
- It checks HTML-entity-decoded text, never raw bytes.
- It never scans the download files.

| Check | Fails when |
|---|---|
| Coverage | The set of `data-cell-key`s across district pages does not equal the release's published cells, one to one (count = `release.cells.length`, no duplicates). Or the keys on each `/j/<jid>/<use>` page do not equal that pair's published cells exactly |
| Reliance | A page with `[data-cell-key]` or a status mark lacks `manifest.reliance_notice` |
| Internal links | An internal `href` has no page or file in `dist/`, a `#fragment` has no matching `id` on its target, or the `href` ends in `/` (other than `/`) |
| Sitemap | A `<loc>` is not a real page, or its path ends in `/` (other than the root URL). Or the set of `<loc>` entries differs from all HTML pages minus `404` and `noindex` pages |
| Internal data | <ul><li>Any release `history[].ref`, `withheld[].run_id`, or any single `withheld[].reason` string (each array item checked on its own) appears in a page.</li><li>The key names `matched_text` or `run_id` appear.</li><li>A `history[].by` value appears inside a cell or history element (bot names on `/ai` and `robots.txt` are fine).</li></ul> |
| Banned words | <ul><li>"offline" anywhere.</li><li>"legal advice" or "determination" in site-written text.</li><li>In HTML, `[data-verbatim]` and `[data-disclaimer]` elements are removed before scanning.</li><li>In `.txt`, every exact verbatim release string is removed before scanning.</li><li>The 7 Cherokee notes that quote "use determination" must pass.</li></ul> |
| Denylist | An outbound host matches `denylist.txt` (skipping `#` comments and blank lines), either exactly or as a subdomain |

At integration, each check is proven against a mutated copy of the real `dist/`, with one case per check:
- coverage: one entry removed, and one duplicated;
- one page without the notice;
- one broken link, and one broken anchor;
- one bad sitemap entry;
- one planted raw reason;
- one planted word in site copy;
- one planted denylisted link.

The results are appended to the same test-results file.

## 4. Lanes and agents

Seven agents run in the workflow. Workflow agents never push. I verify the integrated head, push `feat/zoning-site` (which updates the Access-protected preview only), and check that the preview still redirects to the login.

| Step | Owns | Gate |
|---|---|---|
| Foundation | section 2 | the base gate, plus `pnpm verify` on its fixtures |
| Lane A | `src/pages/j/**`, `src/styles/j.css`, `tests/lane-a.test.ts` (including that all 53 definitions render in `dist/`) | the base gate |
| Lane B | `src/pages/use/**`, `state/**`, `source/**`, `src/styles/b.css`, `tests/lane-b.test.ts` | the base gate |
| Lane C | `src/pages/releases/**`, `about`, `method`, `corrections`, `ai`, `404`, the three endpoints, `public/robots.txt`, `src/styles/c.css`, `tests/lane-c.test.ts` | the base gate |
| Lane D | `src/pages/index.astro`, `src/pages/home.css`, `tests/lane-d.test.ts` | the base gate |
| Integrate | <ul><li>Merges the lanes.</li><li>Deletes `src/pages/directions/` and `src/directions/`.</li><li>Puts `check-dist` into `pnpm build`.</li><li>Records the section 3 proofs.</li></ul> | the base gate, with `check-dist` now inside `pnpm build` |
| Review | Codex, then Gemini (`agy-review`) on the integrated diff, with each finding confirmed against the code. If Codex is still over its limit, Gemini runs alone and Codex is recorded as owed. Fixes are shown failing first | the base gate |

Base gate: `cd site && pnpm install --frozen-lockfile && pnpm build && pnpm test && pnpm check`, plus `uv run pytest -q` at the repo root. Foundation runs `pnpm install` without the flag, because it is the step that changes the lockfile.

A lane never edits a frozen file. If it needs a change, it says so in its report, and integration makes the change.

## 5. After the build (a separate launch, counted then)

1. Capture every route type at 1440x900 and 390x844@3, with axe and the fingerprint lint.
2. Run the jury loop (`polish.js`, mode `loop`): weighted score at least 7.7, every criterion at least 7.0, the lowest calibrated judge counting.
3. Run Lighthouse mobile on the preview with a temporary Access service token, which Dustin creates and which is revoked afterwards.
4. `sitecheck.sh site`: shippable, except for the phase 2b gate.

## 6. Not in this plan

- **Phase 2b only:** the public deploy, the domain, IndexNow, and removing the `_headers` noindex.
- **The weekly scheduled rebuild for staleness** (PRD section 4). It needs a `.github/workflows/` file, which agents cannot push, so a human adds it before launch. It is on the brief's launch checklist.
- **The failing `main` Workers Build.** `main` has no `site/` until this branch merges, and production workers.dev is off.
- **D1 and query endpoints** (PRD phase 3).

## Appendix A: Gemini round 1 (on v0.1.0), all accepted

| # | Finding | Where it lives now |
|---|---|---|
| 1 | Whole-site check inside the lanes' build deadlocks them | §2 `pnpm verify`; §3 wired in at integration |
| 2 | Schema check cannot run or fail | §2 schema check and proof 2 |
| 3 | Banned words false-positive on the Cherokee notes | §3 banned words, `data-verbatim` in §2 |
| 4 | `definition_evidence` is an object, not a list | §2 data item 2, tests |
| 5 | Internal-data check unworkable | §2 strip `matched_text`; §3 internal data |
| 6 | Coverage passes with a missing cell | §2 `data-cell-key`; §3 coverage |
| 7 | Downloads omitted | §1 downloads; §2 copy step |
| 8 | Frozen components lack what the lanes need | §2 components |
| 9 | Fix 1 in the wrong lane | §1 `/`, lane D |
| 10 | `/method` needs the accuracy caveat | §1 `/method` |
| 11 | Trailing slashes inconsistent | §1 conventions; §2 `wrangler.jsonc`; §3 links |
| 12 | CSS and leftover files unowned | §2 styles and paths; §4 integrate |
| 13 | Districts with no published cell | §1 `/j/<jid>`, `/use`; `hasDistrictPage` |
| 14 | Slug map not read | §2 data item 2 |
| 15 | `source_date` "unknown"; state case | §2 `formatSourceDate`; §1 conventions |
| 16 | Text files drift from the data | §1 endpoints |
| 17 | Internal-link check missing | §3 internal links, denylist |
| 18 | Weekly rebuild omitted | §6; brief launch checklist; staleness test |
| 19 | Home links and borrowing B | §0; §1 `/` |
| 20 | Route count | TL;DR, §1 |
| 21 | Codex fallback | §4 review |
| 22 | `Cell` lacks the table key | §2 `Cell` |

## Appendix B: Gemini round 2 (on v0.2.0), all accepted

| # | Finding | Where it lives now |
|---|---|---|
| 1 | Dead `/use` nav link | §2 `Layout` nav |
| 2 | `data-verbatim` missing; `.txt` scan | §2 components; §3 banned words |
| 3 | `Cell` lacks `stateMode="tag"` | §2 `Cell` |
| 4 | Links to districts with no page | `hasDistrictPage`, §1 |
| 5 | Links to uncited sources | `hasSourcePage`, §1 `/j/<jid>` |
| 6 | Downloads missing `manifest.json` | §1 downloads; §2 copy step |
| 7 | `withheld[].reason` is an array, plus escaping | §3 internal data; §2 fixture |
| 8 | `wrangler.jsonc` unowned | §2 build steps |
| 9 | `Cell` source link and "Cite as" ambiguous | §2 `Cell` |
| 10 | `StateRule` types; `none_found` | §2 data item 2; §1 `/state` |
| 11 | Imports in `index.astro` and `DistrictTemplate`; lane D test | §2 paths; §4 |
| 12 | Reliance notice on data pages | §1 conventions; §3 reliance |
| 13 | Hash proof dropped; ajv strictness; schema path | §2 proofs and schema check |
| 14 | Sitemap unchecked | §3 sitemap |
| 15 | Hard-coded 704; denylist comments; `distDir` | §3 coverage, denylist; §2 `check-dist` |
| 16 | Definitions not on prototype pages | §2 tests; lane A test |
| 17 | Font family names | §2 styles; `Layout` |
| 18 | State headers on `/`; `breadcrumbs` contract | §1 `/`; §2 `Layout` |

## Appendix C: Gemini round 3 (on v0.4.0), all accepted

| # | Finding | Where it lives now |
|---|---|---|
| 1 | `data-verbatim` dropped from `/releases` | §1 conventions |
| 2 | `state_siting_optional` missing from the effect types | §2 data item 2 |
| 3 | Sitemap root URL ends in `/` | §3 sitemap |
| 4 | Prototype files use `BASE` and `crumb` | §2 paths |
