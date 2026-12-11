# Lanes: owned files, frozen files and contracts

**TL;DR**
- Foundation (build plan v0.4.1, section 2) is done. Four lanes now only **add** files. No two lanes edit the same file.
- Every shared file is frozen. Each one has exactly one extension point, listed below, so a lane adds its own file instead of editing a shared one.
- If a lane needs a change to a frozen file, it says so in its report. Integration makes the change.
- Gate for every lane: `cd site && pnpm install --frozen-lockfile && pnpm build && pnpm test && pnpm check`, then `uv run pytest -q` at the repo root. Run it under Node 22 (`mise exec node@22 -- ...`).

## Owned files per lane

| Lane | Routes | Owns (creates or edits) |
|---|---|---|
| A: jurisdiction pages | `/j/<jid>`, `/j/<jid>/<use>`, `/j/<jid>/d/<slug>` | `src/pages/j/**`, `src/styles/j.css`, `src/lanes/a/**`, `tests/lane-a.test.ts` |
| B: use, state and source pages | `/use/<use>`, `/state/<st>`, `/source/<id>` | `src/pages/use/**`, `src/pages/state/**`, `src/pages/source/**`, `src/styles/b.css`, `src/lanes/b/**`, `tests/lane-b.test.ts` |
| C: release, method and machine-readable pages | `/releases`, `/releases/0.1.0`, `/about`, `/method`, `/corrections`, `/ai`, `404`, `/llms.txt`, `/llms-full.txt`, `/sitemap.xml`, `/robots.txt` | `src/pages/releases/**`, `src/pages/about.astro`, `src/pages/method.astro`, `src/pages/corrections.astro`, `src/pages/ai.astro`, `src/pages/404.astro`, `src/pages/llms.txt.ts`, `src/pages/llms-full.txt.ts`, `src/pages/sitemap.xml.ts`, `public/robots.txt`, `src/styles/c.css`, `src/lanes/c/**`, `tests/lane-c.test.ts` |
| D: home page | `/` | `src/pages/index.astro`, `src/pages/home.css`, `src/lanes/d/**`, `tests/lane-d.test.ts` |
| Integration | none | Deletes `src/pages/directions/` and `src/directions/`, and puts `check-dist` into `pnpm build`. Makes every change a lane reports it needs in a frozen file. |

Notes:
- `tests/lane-a.test.ts` includes checking that all 53 definitions render in `dist/`.
- `tests/lane-d.test.ts` covers the home links: place names, use headings, all 45 counts and the state headers.

## Frozen files

A lane never edits these:

- `src/components/*`: `Layout`, `Cell`, `StateLayer`, `Withheld`, `Reliance`, `StatusMark`
- `src/styles/register.css`
- `src/lib/*`: `release.ts`, `view.ts`, `href.ts`, `config.ts`
- `src/data/slugs.json` and `public/_redirects`, which only `pnpm slugs` (`scripts/gen-slugs.mjs`) writes, from `src/data/slug-redirects.json`
- `scripts/*`: `check-dist.mjs`, `copy-release.mjs`, `gen-slugs.mjs`, `release-dir.mjs`
- `package.json`, `pnpm-lock.yaml`, `vitest.config.ts`, `astro.config.mjs`, `wrangler.jsonc`, `public/_headers`
- the foundation tests: `tests/release.test.ts`, `tests/view.test.ts`, `tests/href.test.ts`, `tests/components.test.ts` and `tests/check-dist.test.ts`
- the prototype (`src/pages/directions/**`, `src/directions/**`), which integration deletes

## Extension points (one per shared file)

| Shared file | How a lane extends it without editing it |
|---|---|
| `Layout.astro` | Props only: `title`, `description`, `breadcrumbs`, `noindex` and `jsonLd`. Page content goes in the default slot. |
| `register.css` | The lane's own CSS file, imported by the lane's pages: `j.css`, `b.css`, `c.css` or `home.css`. |
| `src/lib/view.ts` and `release.ts` | Helpers for one lane go in `src/lanes/<x>/*.ts`. They build on the exported helpers and never re-read release files. |
| `src/lib/href.ts` | Complete: one function per route. A lane never writes a URL string. |
| `package.json` and the lockfile | None. No new dependencies. Everything a lane needs is already installed: `ajv`, `node-html-parser` and the fonts. |
| `tests/*` | The lane's own `tests/lane-<x>.test.ts`. |
| `public/` | Lane C adds `robots.txt`. Nothing else is added to `public/`. |
| `scripts/check-dist.mjs` | None. Its rules are the contract below. A lane makes its pages pass it. |

## Helper contracts

### `src/lib/href.ts`

Every internal link comes from `href`. No helper returns a trailing slash, except `home()`.

| Helper | Returns |
|---|---|
| `href.home()` | `/` |
| `href.pick()` | `/#pick` |
| `href.jurisdiction(jid)` | `/j/<jid>` |
| `href.jurisdictionUse(jid, use)` | `/j/<jid>/<use>` |
| `href.district(jid, slug)` | `/j/<jid>/d/<slug>` |
| `href.cell(c)` | `/j/<jid>/d/<slug>#<use>`, where `c` has `jurisdiction_id`, `districtSlug` and `use_class` |
| `href.use(use)` | `/use/<use>` |
| `href.state(st)` | `/state/<st>`, lowercased |
| `href.source(id)` | `/source/<id>`, URI-encoded |
| `href.releases()`, `href.release(v = RELEASE_VERSION)` | `/releases`, `/releases/<v>` |
| `href.about()`, `href.method()`, `href.corrections()`, `href.ai()` | `/about`, `/method`, `/corrections`, `/ai` |
| `href.llms()`, `href.llmsFull()`, `href.sitemap()`, `href.robots()` | `/llms.txt`, `/llms-full.txt`, `/sitemap.xml`, `/robots.txt` |
| `href.download(path, v = RELEASE_VERSION)` | `/downloads/v<v>/<path>`. These files are copied by the build step from `manifest.json` plus every `files` and `other_files` entry. |
| `href.absolute(path)` | `https://zoning.umbadvisors.com<path>`, for the sitemap, JSON-LD and `llms*.txt` |

### `src/lib/release.ts`

`release()` returns the verified and schema-checked release:

- `manifest`, `cells`, `withheld`, `jurisdictions`, `stateRules`, `sources`, `useClasses`, `amendments` and `accuracy`;
- `slugs`, a map of `jid -> code -> slug`;
- `today`.

Notes on the fields:

- **`Cell`** is the released row with these changes:
  - `matched_text` is removed;
  - `history` is reduced to `{ date, from, to }`;
  - it gains `districtSlug`, `districtName`, `gradeView` (`grade`, `published`, `label`, `causes`), `isStale`, `stateRule` and the adopted `amendments`.
- **`definition_evidence`** is one `{ quote, section }` object, present on 53 cells.
- **`StateRule`** matches `schema/state_rule.schema.json`. Its `citation`, `quote`, `url`, `effective_date`, `setbacks` and `conditions` are optional.
- **`PreemptionEffect`** is `Exclude<StateRule['effect'], 'none_found'>`. `PREEMPTION_TEXT` covers every member. No rule in v0.1.0 uses `state_siting_optional`.
- **`WithheldCell.reason`** is the plain-language reason for the gate. Never render a raw `withheld.json` reason, the gate id or the `run_id`.
- **`OZR_RELEASE_DIR`** overrides the release directory. `BUILD_DATE` overrides `today`.

### `src/lib/view.ts`

| Helper | Contract |
|---|---|
| `hasDistrictPage(jid, code)` | True when the district has at least one published cell. Link a district only when this is true. |
| `hasSourcePage(id)` | True for the 12 sources a published cell cites. For every other source, link only its external `url`. |
| `hasPublishedCells(jid)` | False only for Palm Beach (`us-12099`) today. Its `/j/<jid>` page passes `noindex`. |
| `districtSlugFor(jid, code)` | The committed slug for any district, whether or not it has a page. |
| `formatSourceDate(d)` | `"date unknown"` for `null` or `"unknown"` (20 sources), otherwise the date. |
| `withheldGloss` | The fix 4 wording. `Withheld` renders it with a link to `/method`. Use it beside any withheld count. |
| `STATUS_WORD`, `EFFECT_WORD` | Words for every status and every effect, including `none_found`. |
| `stateName(st)` | Florida, Georgia or Virginia. |
| `sitemapPaths()` | The 303 indexable pages: every page except `404` and `noindex` pages. Lane C's `sitemap.xml` is `sitemapPaths().map(href.absolute)`. |
| Also exported | `citeAs`, `placeName`, `districtName`, `useClassName`, `jurisdiction`, `cellsFor`, `withheldFor`, `tableKey`, `countBy`, `roman`, `host`, `docName` |

## Component prop contracts

| Component | Props | Guarantees |
|---|---|---|
| `Layout` | `title`, `description`, `breadcrumbs?: { name, href }[]` (the trail after home, ending with the current page), `noindex?: boolean`, `jsonLd?: object or object[]` | <ul><li>Canonical URL from `Astro.site` plus the path, with no trailing slash.</li><li>`Organization` JSON-LD on every page; `BreadcrumbList` when there are `breadcrumbs`.</li><li>Every `jsonLd` object goes in its own script, with `<` escaped.</li><li>Nav: `/#pick`, `/releases/0.1.0`, `/about`, `/method`. Footer: `/releases`, `/about`, `/method`, `/corrections`, `/ai`.</li><li>The footer disclaimer carries `data-disclaimer`.</li><li>Fonts are self-hosted.</li></ul> |
| `Cell` | `cell`, `heading`, `sub?`, `id?` (use the use class on district pages), `headingLevel?: 2 or 3`, `stateMode?: 'full', 'ref' or 'tag'`, `stateRefId?`, `variant?: 'full' or 'row'` | <ul><li>The only carrier of `data-cell-key="<jid>/<slug>/<use>"`.</li><li>"Cite as" links to `href.cell(c)`.</li><li>Links the external source, plus `href.source` when `hasSourcePage`.</li><li>Renders `definition_evidence`, plus the table key for table evidence.</li><li>`data-verbatim` on the quote, definition, absence hits, table key, amendment quote and notes; `data-history` on the history.</li></ul> |
| `StateLayer` | `rule`, `effect` (not `none_found`), `mode?: 'full', 'ref' or 'tag'`, `refId?`, `id?`, `headingLevel?: 2, 3 or 4`, `tally?: string` | <ul><li>`full` shows "The rule covers only this", the conditions at the size of the effect text, and the `tally`.</li><li>`tag` is one short link: to `#<refId>` when given, else to `/state/<st>`.</li><li>`data-verbatim` on the citation, quote and conditions.</li><li>Never renders an empty link.</li></ul> |
| `Withheld` | `w`, `heading`, `sub?`, `id?`, `headingLevel?` | The plain reason, the fix 4 gloss and a `/method` link. |
| `Reliance` | `compact?` | `manifest.reliance_notice` verbatim, with `data-verbatim`. Every page that shows a cell or a status mark carries it above the fold. |
| `StatusMark` | `status` (including `'withheld'`), `size?`, `word?`, `prefix?` | Always a word plus a shape. It renders `.smark`, which `check-dist` treats as a status. |

## What `check-dist` enforces (section 3)

Since integration, `pnpm build` ends with the script, so any failure fails the build. `pnpm check-dist` runs it alone on an existing `dist/`, and `pnpm verify` runs its fixture tests. It treats `dist/downloads/` as link targets and never scans it.

- **Coverage**
  - Every published cell appears exactly once across `/j/<jid>/d/<slug>` pages, and on its own district's page.
  - Each `/j/<jid>/<use>` page carries exactly that pair's cells.
  - Every pair with a published cell has a page.
- **Reliance**: any page with `[data-cell-key]` or `.smark` contains the notice text.
- **Internal links**: every internal `href` and `src` resolves in `dist/`, every `#fragment` has a matching `id`, and no internal path ends in `/` (except `/`).
- **Sitemap**: the `<loc>` set equals the HTML pages minus `404` and `noindex` pages, with no trailing slashes.
- **Internal data**: the page never contains
  - a `history[].ref`, a `withheld[].run_id`, or any single `withheld[].reason` item;
  - the names `matched_text` or `run_id`;
  - a `history[].by` value inside `[data-cell-key]` or `[data-history]`.
- **Banned words**
  - The banned word (see the repo rules) fails anywhere.
  - "legal advice" and "determination" fail in site-written text. In HTML, `[data-verbatim]`, `[data-disclaimer]`, `script` and `style` are removed before the scan.
  - In `.txt` and `.xml`, every release string containing those terms is removed before the scan, so quote release text exactly.
- **Denylist**: no outbound host matches `denylist.txt`, exactly or as a subdomain.
