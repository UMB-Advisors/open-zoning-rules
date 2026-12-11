# Build plan: every PRD route from the pinned release, v0.3.0

**TL;DR**
- v0.2.0 applied Gemini round 1 (22 findings, section 7). v0.3.0 applies round 2 (18 findings, all accepted) as an exact implementation contract in section 8. Where section 8 and an earlier section disagree, section 8 wins. A Codex round on the plan is owed; Codex is back after 2026-12-05 8:17 PM PST.
- Every route in PRD section 3 is built from `releases/v0.1.0/`: 305 HTML pages plus 4 text and XML files. The look is direction A, and the front door is the plain-language home page Dustin approved on 2026-12-05.
- The foundation step finishes every shared piece before any lane starts: components, URL helpers, data fixes, styles and checks. Lanes only add pages.
- The build fails on:
  - one wrong manifest hash;
  - one schema-invalid record;
  - one published cell missing from, or duplicated on, its district page or its jurisdiction x use page;
  - one broken internal link;
  - one leak of internal data;
  - one denylisted host.

  Each failure is shown once, in `docs/test-results/`.
- The work is 7 agents in one workflow: foundation, four page lanes, integration and review.

## 0. What changed since addendum A

Dustin found the prototype home confusing on 2026-12-05. The home page in `60b7e62` replaces addendum A's fold.

| Addendum A said | Now |
|---|---|
| The fold opens on one real cell, assembled (fix 2) | The fold says what this is and who it is for, and shows the reliance notice. Then come the place x use index and "What every answer shows" |
| The assembled entry is the home's signature moment | It stays the signature moment, moved below the index as "How to read an answer". Fix 1 applies to it |
| Borrowing B's register index sits on `/use/<use>` and on the home page | It sits on `/use/<use>` only. On the home page the numeric place x use index replaces it |
| Masthead "Register of record" | "Open zoning data" |

Fixes 3, 4 and 5, borrowing C, and the definition of done all stand.

## 1. Routes (release v0.1.0)

URLs have no trailing slash, matching PRD section 3, `astro.config.mjs` (`trailingSlash: 'never'`) and `citeAs`. `wrangler.jsonc` gets `"html_handling": "drop-trailing-slash"` so the Worker does not redirect `/about` to `/about/`. State codes are lowercase in URLs (`/state/va`).

| Route | Count | Lane | Notes |
|---|---|---|---|
| `/` | 1 | D | every place name links to `/j/<jid>`, every use heading to `/use/<use>`, all 45 counts to `/j/<jid>/<use>`; the "get theirs in the build" line goes |
| `/j/<jid>/<use>` | 45 | A | state rule once at the top in full, with "The rule covers only this" and the per-state tally (borrowing C); a short linked preemption tag per row (fix 3); contents index by status |
| `/j/<jid>` | 10 | A | district x use grid; `unlisted_rule` and `conditional_zoning_unmapped` in words; state rules; sources; withheld count. Districts with no published cell (37 across Santa Rosa, Douglas and Fauquier) are unlinked rows with their withheld count. Palm Beach is a "nothing published, here is why" page, `noindex` and out of the sitemap |
| `/j/<jid>/d/<slug>` | 220 | A | only districts with at least one published cell; every use class, each cell in full, anchored `#<use_class>` |
| `/use/<use>` | 7 | B | every jurisdiction's statuses; B's compact register index, with withheld shown as a hollow mark |
| `/state/<st>` | 3 | B | each rule, its conditions at equal size, the tally, the affected cells |
| `/source/<id>` | 12 (sources cited by a published cell) | B | document, date or "date unknown", every citing cell |
| `/releases`, `/releases/0.1.0` | 2 | C | manifest, hashes, download links, `accuracy.json` metrics and caveat, changelog, `Dataset` JSON-LD |
| `/about`, `/method`, `/corrections` | 3 | C | `/method` carries the `accuracy.json` metrics with the caveat verbatim (PRD section 4). UMB is named only on `/about` and in the footer |
| `/ai` | 1 | C | |
| `/llms.txt`, `/llms-full.txt`, `/sitemap.xml` | 3 | C | Astro endpoints generated from `release()` and the `href` helpers, never hand-written. The sitemap leaves out `noindex` pages |
| `/robots.txt` | 1 | C | static; allows search and training bots, plus a `Sitemap:` line. Previews stay private through Access and `_headers` |
| `/downloads/v0.1.0/<file>` | 11 | foundation | the release files copied into `dist/` at build time, never committed twice |
| `404` | 1 | C | |

Fix 4's gloss on "not published" ("the checks held these back", linked to `/method`) lives in `Withheld.astro` and in a shared `withheldGloss` string. Every lane that shows a withheld count uses it.

## 2. Foundation (one agent, before any lane)

**Data (`src/lib/`)**
1. Move `data.ts` to `src/lib/view.ts`, without `BASE`.
2. Add the `OZR_RELEASE_DIR` override (env only; the pinned path stays the default).
3. Fix `definition_evidence`. It is one object in the data and the schema, not a list, so it renders on none of its 53 cells today. Add a test asserting all 53 render.
4. Strip `matched_text` in `loadRelease`, as is already done for `history[].by` and `ref`, and test it.
5. Add `formatSourceDate`. `source_date` is the string `"unknown"` in 20 sources, not `null`; fix the type to match.
6. Add a staleness grade-drop test that sets `today` past 12 months.
7. Generate and commit `src/data/slugs.json` for all 297 districts. `loadRelease` reads it and fails on a missing district or a slug collision; test both.

**Schema check**
1. Validate with `Ajv2020` against the local `schema/` directory. `schema_url`'s tag does not exist until phase 2b.
2. `manifest.json`, `sources.json` and `amendments.json` are validated whole; `cells.json`, `jurisdictions.json` and `state_rules.json` record by record. `withheld.json`, `taxonomy.json` and `accuracy.json` have no schema; say so in code.
3. Show it failing on a copy with one bad `status`, with `cells.json`'s sha256 recomputed in the copy's manifest so the hash check passes and ajv is the check that fails.

**URL helpers (`src/lib/href.ts`)**
- One function per route, plus `href.cell(c)`, `href.download(path)` and `href.state(st)`. Every link on every page comes from these.

**Components (`src/components/`), finished and then frozen**
- **`Layout`**:
  - drop the hard-coded `noindex` meta; previews rely on `_headers`, and a `noindex` prop serves Palm Beach;
  - add canonical links from `Astro.site`;
  - add `Organization` JSON-LD;
  - add a `breadcrumbs` prop that emits `BreadcrumbList`, and a `jsonLd` slot for pages such as `/releases`;
  - point the nav and footer at `/`, `/use`, `/releases/0.1.0`, `/about`, `/method`, `/corrections` and `/ai` through `href`.
- **`Cell`**:
  - add `data-cell-key="<jid>/<slug>/<use>"`, which only `Cell` carries;
  - render `definition_evidence`;
  - render the table key for table evidence (DESIGN.md);
  - link the source to `/source/<id>`;
  - make "Cite as" a working link (fix 5).
- **`StateLayer`**: add a `mode="tag"` short linked tag (fix 3), plus "The rule covers only this" and an optional `tally` prop (borrowing C).
- **`Withheld`**: add the fix 4 gloss and the `/method` link.
- **`StatusMark` and `Reliance`**: moved as they are.
- **Styles**: `a.css` becomes `src/styles/register.css` and is frozen. Each lane gets its own CSS file and its own test file, listed in `lanes.md`.
- **Other foundation work**:
  - self-host the fonts (fix 5);
  - clear the 3 `astro check` errors;
  - point the prototype pages' imports at the new paths so the build stays green until integration deletes them.

**Release copy**
- A build step copies the manifest's files into `dist/downloads/v0.1.0/`, reading `OZR_RELEASE_DIR`.

**`scripts/check-dist.mjs`**
- Foundation writes it, with unit tests on small fixture `dist/` trees: one missing cell fails, one duplicate fails, and one of each other check fails.
- It is a separate `pnpm verify` script until integration, because the lanes cannot pass a whole-site check alone.

**`lanes.md`**
- Records file ownership per lane and the interface each lane may use.

## 3. Checks (`check-dist.mjs`, wired into `pnpm build` at integration)

| Check | Fails when | Proof at integration (a mutated copy of the real `dist/`) |
|---|---|---|
| Coverage | any published cell's `data-cell-key` is missing from its own district page or its `/j/<jid>/<use>` page; the district pages together do not carry exactly 704 keys; or any key repeats | one `Cell` entry removed; one duplicated |
| Internal links | an internal `href` has no page or file in `dist/`; a `#fragment` has no matching `id` on its target | one link changed to a missing page, one to a missing anchor |
| Internal data | any release `history[].ref`, `withheld[].run_id` or raw `withheld[].reason` string, or the key names `matched_text` and `run_id`, appear in a page; any `history[].by` value appears inside a history or cell element (bot names on `/ai` and `robots.txt` are fine) | one planted raw reason |
| Banned words | "offline" anywhere in rendered pages; "legal advice" or "determination" in site-written text, meaning outside elements marked `data-verbatim` (release quotes and notes, the reliance notice) and the footer disclaimer | one planted word in site copy; the 7 Cherokee notes that quote "use determination" must pass |
| Denylist | an outbound link's host matches `denylist.txt` from `OZR_RELEASE_DIR`, exactly or as a subdomain | one planted link |

The checks scan `.html` and generated `.txt` only, never the download files. Manifest-hash and schema proof: section 2. Evidence for all of these, and the loader's owed failing-first evidence, goes in `docs/test-results/site-build-checks.v0.1.0.md`: the command, the failing output, then the passing output.

## 4. Lanes and agents

| Step | Owns | Gate |
|---|---|---|
| Foundation | section 2 | `pnpm build && pnpm test && pnpm check && pnpm verify` on its fixtures |
| Lane A | `src/pages/j/**`, `src/styles/j.css`, `tests/lane-a.test.ts` | `pnpm build && pnpm test && pnpm check` |
| Lane B | `src/pages/use/**`, `state/**`, `source/**`, `src/styles/b.css`, `tests/lane-b.test.ts` | same |
| Lane C | `src/pages/releases/**`, `about`, `method`, `corrections`, `ai`, `404`, the three endpoints, `public/robots.txt`, `src/styles/c.css`, `tests/lane-c.test.ts` | same |
| Lane D | `src/pages/index.astro`, `src/pages/home.css`, and "How to read an answer" with fix 1 (the state sheet never covers the table key, note or provenance) and borrowing C | same |
| Integrate | merges the lanes; deletes `src/pages/directions/` and `src/directions/`; wires `check-dist` into `pnpm build`; records the proofs; pushes `feat/zoning-site` (which updates the Access-protected preview only) | full `pnpm build` including `check-dist`, `pnpm test`, `pnpm check`, root `uv run pytest -q` |
| Review | Codex then Gemini (`agy-review`) on the integrated diff, each finding confirmed against the code, fixes shown failing first. If Codex is still over its limit, Gemini runs and Codex is recorded as owed | the same as integrate |

Each lane changes nothing frozen. A need for a change goes in that lane's report, and integration makes it.

## 5. After the build (a separate launch, counted then)

1. Capture every route type at 1440x900 and 390x844@3, with axe and the fingerprint lint.
2. Run the jury loop (`polish.js`, mode `loop`): weighted score at least 7.7, every criterion at least 7.0, the lowest calibrated judge counting.
3. Run Lighthouse mobile on the preview, using a temporary Access service token that Dustin creates and that is revoked afterwards.
4. `sitecheck.sh site`: shippable except for the phase 2b gate.

## 6. Not in this plan

- Public deploy, the domain, IndexNow and removing the `_headers` noindex: phase 2b.
- The weekly scheduled rebuild that keeps staleness current (PRD section 4). It needs a `.github/workflows/` file, which agents cannot push, so it is a human step before launch, added to the brief's launch checklist.
- The failing `main` Workers Build: `main` has no `site/` until this branch merges, and production workers.dev is off.
- D1 or query endpoints (PRD phase 3).

## 7. Gemini review of v0.1.0: triage

| # | Sev | Finding | Done in v0.2.0 |
|---|---|---|---|
| 1 | 1 | `check-dist` in `pnpm build` deadlocks the lanes | separate `pnpm verify` with fixture tests; wired in at integration (sections 2, 3, 4) |
| 2 | 1 | the schema check cannot run or fail as described | `Ajv2020`, local `schema/`, per-file mapping, hash recomputed in the proof (section 2) |
| 3 | 1 | banned words false-positive on 7 Cherokee notes | the scan skips `data-verbatim` elements; those notes must pass (section 3); confirmed in the data |
| 4 | 1 | `definition_evidence` is an object, so 53 never render | fixed in foundation with a test; confirmed in data and code |
| 5 | 1 | the internal-data check is unworkable as written | `matched_text` stripped and tested; the scan targets concrete strings and elements (section 3) |
| 6 | 1 | coverage can pass with a missing cell | `data-cell-key` on `Cell` only, exactly 704, no duplicates (section 3) |
| 7 | 1 | downloads omitted | release copied into `dist/downloads/v0.1.0/` with `href.download` (section 2) |
| 8 | 1 | frozen components lack what the lanes need | all props and modes finished in foundation; JSON-LD split between `Layout` and lane C (section 2) |
| 9 | 1 | fix 1 assigned to the wrong lane | moved to lane D |
| 10 | 1 | `/method` needs the `accuracy.json` caveat and metrics | added to section 1 and lane C |
| 11 | 2 | trailing slashes inconsistent | no slash everywhere, plus `html_handling` (section 1); confirmed in `astro.config.mjs` |
| 12 | 2 | CSS and leftover files unowned | `register.css` frozen, per-lane CSS and tests, both directions directories deleted at integration |
| 13 | 2 | districts with no published cells | only 220 pages; unlinked rows; slugs kept for all 297 |
| 14 | 2 | `slugs.json` not read | `loadRelease` reads it and fails on a gap or collision |
| 15 | 2 | `source_date` "unknown"; state URL case | `formatSourceDate`; lowercase `href.state`; confirmed (20 sources) |
| 16 | 2 | text files drift | Astro endpoints from `release()`; only `robots.txt` static |
| 17 | 2 | internal-link check missing | its own row, with fragments and subdomain-aware denylist |
| 18 | 2 | weekly rebuild omitted | section 6, a human step, plus a staleness test |
| 19 | 2 | home links and borrowing B unclear | section 0 and the `/` row |
| 20 | 3 | route count | 305 HTML pages plus 4 text files |
| 21 | 3 | Codex fallback | in the review row |
| 22 | 3 | `Cell` lacks the table key | added to foundation |

## 8. Implementation contract (Gemini round 2, all accepted; wins over sections 1 to 4)

| # | Sev | Rule |
|---|---|---|
| 1 | 1 | Nav links are `/#pick`, `/releases/0.1.0`, `/about`, `/method`. Footer links are `/releases`, `/about`, `/method`, `/corrections`, `/ai`. There is no `/use` index route |
| 2 | 1 | `data-verbatim` marks every verbatim release string: in `Reliance` (the notice); in `Cell` (quote, definition, absence hits, table key, amendment quote, notes); in `StateLayer` (quote, conditions); and the release text lane C shows on `/method` and `/releases`. The footer disclaimer carries `data-disclaimer`. `check-dist` parses HTML with a real parser (`node-html-parser`) and removes those elements before the word scan. In `.txt` files it first removes every exact verbatim release string, then scans |
| 3 | 1 | `Cell` takes `stateMode?: 'full' \| 'ref' \| 'tag'` and forwards it to `StateLayer` |
| 4 | 1 | `view.ts` exports `hasDistrictPage(jid, code)`. A mark or row for a district without one is unlinked, on `/use`, `/j` and everywhere else |
| 5 | 1 | `view.ts` exports `hasSourcePage(id)`, true for the 12 sources cited by a published cell. Other sources, and amendment sources, link only to their external `url` |
| 6 | 1 | `pnpm build` = `astro build` plus `scripts/copy-release.mjs`. It reads `RELEASE_VERSION` and `OZR_RELEASE_DIR` and copies `manifest.json` plus every `files` and `other_files` entry (11 files) to `dist/downloads/v${RELEASE_VERSION}/` |
| 7 | 1 | `withheld[].reason` is a `string[]`. `check-dist` scans each string separately, against HTML-entity-decoded text, and has a fixture test with a reason containing a quote from a multi-reason entry |
| 8 | 2 | Foundation owns the `wrangler.jsonc` `html_handling` change. `check-dist` fails on any internal `href` that ends in `/`, other than `/` |
| 9 | 2 | `Cell` keeps the external primary-source link and adds the internal `/source/<id>` link. "Cite as" is `<a href={href.cell(c)}>{citeAs(c)}</a>` |
| 10 | 2 | `StateRule` matches `state_rule.schema.json` (optional `citation`, `quote`, `url`, `effective_date`, `setbacks`; `checked_at`; the full `effect` union including `none_found`). `/state/<st>` renders active rules through `StateLayer`. `none_found` rules go in a separate plain list, without `StateLayer` and without empty links |
| 11 | 2 | Foundation also updates the imports in `src/pages/index.astro` and `DistrictTemplate.astro`. Lane D owns `tests/lane-d.test.ts` |
| 12 | 2 | Every page that shows a cell or status (all six data route families) has `<Reliance compact />` above the fold. `check-dist` fails any page with `[data-cell-key]` or a status mark that lacks the notice |
| 13 | 2 | The manifest-hash proof stays in: `OZR_RELEASE_DIR=<copy with one byte changed> pnpm build` must exit non-zero. `ajv` and `node-html-parser` are added to `site/package.json`; `new Ajv2020({ strictTypes: false })`. `SCHEMA_DIR` resolves from the repo root, never from `OZR_RELEASE_DIR` |
| 14 | 2 | `check-dist` checks `sitemap.xml`. Every `<loc>` is a real page with no trailing slash, and the set equals every HTML page except `404` and `noindex` pages |
| 15 | 3 | Coverage uses `release.cells.length`, never `704`. The key set must match exactly, 1:1, on the district pages and on the `/j/<jid>/<use>` pages. Denylist reading skips `#` comments and blank lines. `check-dist` takes a `distDir` argument and reads every release input from `OZR_RELEASE_DIR` |
| 16 | 3 | Foundation asserts the 53 `definition_evidence` objects in `loadRelease`. Lane A's test asserts they render in `dist/` |
| 17 | 3 | The self-hosted font family names match `--serif` and `--mono`, and the Google Fonts links and preconnects are removed |
| 18 | 3 | The state headers on `/` link to `href.state`. `Layout` replaces `crumb` with `breadcrumbs: { name: string; href: string }[]`, which renders the visible crumb and emits `BreadcrumbList` |
