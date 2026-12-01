# PRD: open-zoning-rules public site, v0.3.0

> v0.3.0 records Dustin's decisions of 2026-11-30 (section 8). Sections 1-7 are unchanged from v0.2.0 except where section 8 settles an open question.

> v0.2.0 applies the Gemini review of v0.1.0 (Codex was over its usage limit until 2026-12-05; its round is owed). Every finding was checked against `releases/v0.1.0/` before it was applied. Changed: section 3 (preemption, cell display, URLs, counts), section 4 (staleness, previews), section 5 (launch gate), section 6.

**TL;DR**
- A public, read-only website for the open-zoning-rules release: one page per jurisdiction, district, use class and source. Every status is shown with its exact evidence quote, section, primary-source link, source date and confidence grade.
- Static first. The site is generated from a pinned release (`releases/vX.Y.Z/`, manifest `zoning-atlas.release/0.1`) at build time and served as static assets from a Cloudflare Worker. No database in phase 1. At the current release (704 published cells, 9 jurisdictions with published cells) that is about 360 pages.
- D1 only when the data outgrows a static build or a query endpoint is needed (phase 3, gated on measured need). The "Astro on a Worker plus D1" pattern is sized for tens of thousands of pages; we are two orders of magnitude below that.
- Launch is gated on the dataset, not the site: Z0 exit is not met, the 60-cell human audit is owed, the Cherokee moratorium is not recorded, and the `v0.1.0` tag the manifest's `schema_url` points at does not exist (`docs/Z0_report.v0.6.0.md`). The site can be built and previewed now; it goes public when a release passes Z0 exit.
- It is a public website, so it runs `/site-build` (brief, three directions, jury), unless Dustin records a skip in `docs/brief.md`.

## 1. Problem and goals

The dataset is useful and unusual: zoning status for industrial-scale facility types, cell by cell, each backed by a quote from the primary source. Today it is only reachable as JSON and GeoParquet in a GitHub repo, which developers can use and nobody else will find.

**Goals**
1. A person searching "can I build a data center in <county>" or "<county> battery storage zoning" lands on a page that answers with the status, the quote and the source link, and tells them plainly what the answer is not (legal advice, a parcel determination).
2. Every published cell has a stable, citable URL.
3. The site never shows more certainty than the data carries: grade, review state, staleness and draft-code labels are on every cell, not in a footnote.
4. Withheld cells are visible as withheld, so a missing answer is not read as "permitted" or "prohibited".
5. Hosting cost stays inside the Workers free tier or the $5/month paid plan.

**Non-goals**
- Parcel lookup, maps of parcels, or address search. Status is per district, not per parcel.
- Accounts, saved searches, alerts, or any user data. Nothing is stored about visitors beyond aggregate analytics.
- Editing data on the site. Corrections stay PRs against the repo (README "Contributions").
- A paid product. Any commercial use consumes the versioned release like any other user.

## 2. Users

| User | Arrives from | Needs |
|---|---|---|
| Developer or site selector (data center, BESS, warehouse, LP-gas, cannabis) | search, a link | status per district, the quote, the source, and how sure we are |
| Planner, attorney, journalist | search, citation | a stable URL to cite, the source and its date, the change history |
| Data user | GitHub, a dataset index | downloads (JSON, GeoParquet), the schema, the licence and attribution line |
| Contributor | a wrong answer | how to file a correction with evidence |

## 3. Pages

Counts are for release v0.1.0 (the current pinned release) and grow with the data.

| Route | One per | Count now | Content |
|---|---|---|---|
| `/` | site | 1 | what this is, the use classes, the jurisdictions, the "not legal advice" notice, the latest release |
| `/use/<use_class>` | use class | 7 | every jurisdiction's statuses for that class, as a table |
| `/j/<jurisdiction_id>` | jurisdiction | 10 (9 with published cells) | district by use-class grid; `unlisted_rule` and `conditional_zoning_unmapped` in plain words; state rules that apply; sources; withheld count |
| `/j/<jurisdiction_id>/<use_class>` | jurisdiction x use class with at least one published cell | 45 | the search-landing page: "<Use class> zoning in <Jurisdiction>", every district's status for the class, and any state preemption rule for the class first |
| `/j/<jurisdiction_id>/d/<district_slug>` | district | 220 | every use class in that district, each cell in full, anchored `#<use_class>` so every cell has a citable URL |
| `/source/<source_id>` | source cited by a published cell | from `sources.json` | the document, its date (or "date unknown"), every cell that cites it. Uncited and retired-jurisdiction sources get no page |
| `/state/<state>` | state with `state_rules.json` entries | 3 | each state rule: what it preempts or caps, its citation, and the cells it affects |
| `/releases`, `/releases/<version>` | release | 2 | manifest, file hashes, downloads, accuracy summary (`accuracy.json`), changelog |
| `/about`, `/method`, `/corrections` | site | 3 | method (extraction, two reviewers, grades, gates), limits, correction process |

Jurisdictions with no published cells (Palm Beach today: 280 withheld, 0 published) get a page that says so and why, not a 404 and not a page of empty cells. It is `noindex` and left out of the sitemap, as is any other page with no published cell, to avoid thin pages.

**District URLs.** `district_code` contains `/` and spaces (`NB-CON/REC`, `PIT 1`), so the URL uses a slug: lowercase, `/` and spaces to `-`, collisions within a jurisdiction fail the build. The slug map is generated and committed so a URL never changes when a code is renamed upstream (the old slug redirects). `withheld.json` keys are parsed from both ends, because district codes can contain `/`.

**A cell, as shown everywhere it appears:**
- status, and **any state preemption first**: 255 published cells carry `preemption` pointing at a `state_rules.json` rule (state siting is exclusive, a local ban is preempted, or local standards are capped). A local `prohibited` that the state preempts must never be shown as a plain "prohibited".
- for an `unlisted` cell, what unlisted means in that jurisdiction (`unlisted_rule: prohibited_by_default` in 7 of 10), in words.
- the evidence: `evidence.quote` verbatim with its section (absence cells also carry a quote: the section that was searched), `absence_hits`, `definition_evidence` and `local_uses` where present, and the table cell (`row_label`, `column_header`, `symbol`) for table evidence.
- source link and source date, `checked_at`, any adopted amendment from `amendments.json` that touches the cell.
- confidence grade with its meaning **and its cause**: a grade C may be a reviewer disagreement or a cap (`parcel_specific`, `code_status: unadopted_draft`, planned-development district), and the reader is told which. Never a green tick for `permitted` without the grade beside it.
- labels for `stale`, `parcel_specific` and `unadopted_draft`. Notes are shown. History is shown as dates and status changes only; internal run references are not.
- withheld cells: a visible "not published" with a plain-language reason mapped from the gate name, not the raw gate id.

## 4. Build and hosting

- **Generator:** Astro, static output. A build step reads the pinned release directory, verifies every file's `sha256` against `manifest.json` (including `other_files`), validates each file that has a schema against it, and fails the build on any mismatch.
- **Staleness is computed at build time**, not read from the file: `stale` in the release is fixed at release time, so the build recomputes it from `checked_at` and `manifest.stale_after_months` (12) and applies the one-grade drop. A scheduled weekly rebuild keeps it current without a new release.
- **The reliance notice** is `manifest.reliance_notice`, rendered verbatim above the fold on every cell-bearing page, with "published as is, with no warranty" from the README. `accuracy.json`'s caveat is shown with its metrics on the method page. The release version is pinned in one config value; bumping it is a PR.
- **Hosting:** a Cloudflare Worker serving the build as static assets. Static asset requests are not billed as Worker invocations, so phase 1 should sit inside the free tier; confirm current limits and pricing at phase 0 (prices change, and the figures in the post that prompted this were not checked).
- **Downloads:** release files served from the site (they are small: `cells.json` is about 0.9 MB) or from R2 if they grow past the static asset size limit.
- **SEO:** sitemap generated from indexable pages only, canonical URLs, titles that name the place and use ("Data center zoning in Pittsylvania County, VA"), not only the FIPS id in the path. `Dataset` structured data (schema.org) on the release pages with the CC-BY-4.0 licence. IndexNow ping after each production deploy only.
- **Previews:** every PR gets a preview deploy (Workers Builds or a GitHub Action with `wrangler`), behind Cloudflare Access, with `noindex` headers and no IndexNow, until launch.
- **Repo:** the site lives in this repo under `site/` (one release, one source of truth, one CI) unless the site-build directions need a separate repo. Decide in phase 0 (open question 3).

## 5. Phases and gates

| Phase | Work | Exit |
|---|---|---|
| 0. Brief | `/site-build` brief and media audit, domain choice, Cloudflare account and pricing check, repo decision | brief written; domain and account decided by Dustin |
| 1. Functional v0 | Astro build from the pinned release, all routes in section 3, hash and schema checks in the build, preview deploy | every published cell renders on exactly one district page and every jurisdiction x use page; a test fails the build when one cell is missing or one hash is wrong (shown failing once) |
| 2. Design | three directions, Dustin picks, rebuild, jury loop per `/site-build` | site-build bar met, Lighthouse and axe gates per the skill |
| 2b. Launch gate | a release that passes Z0 exit, including the human audit; active moratoria recorded as amendments; the release tagged with its GitHub release | Z0 exit met in that release's report; the tag exists and `schema_url` resolves; legal notice reviewed by Dustin |
| 3. Scale (only if needed) | D1 for query endpoints or when a static build passes a measured limit (build time over 10 minutes, or the asset count limit) | the measurement that triggered it, recorded in `docs/decisions/` |

## 6. Risks

| Risk | Mitigation |
|---|---|
| A reader treats a status as legal permission and acts on it | "Not legal advice, get a zoning verification letter" on every cell page, above the fold; grade C shown as "unconfirmed", not as a lighter colour only; never a green tick for `permitted` without the grade beside it |
| Publishing before the data is ready | phase 2b gate: no public deploy before Z0 exit and the human audit |
| A wrong cell spreads with our name on it | every cell links to its source and the correction process; corrections are fast-tracked; releases are versioned so a citation pins a version |
| Withheld reads as "no answer means fine" | withheld counts on every jurisdiction page, and a withheld cell is a visible "not published, here is why" |
| Stale code | `stale` label and the 12-month grade drop are shown; the source date is always visible |
| State law overrides a local answer | preemption shown before the local status on every cell and landing page; state rule pages |
| A moratorium or amendment is in force but not recorded | launch gate requires it recorded; amendments shown on affected cells |
| Third-party hosts creep in | the build reuses the denylist check (13 named hosts; it blocks known aggregators, it does not prove a link is primary) |

## 7. Open questions for Dustin

1. Domain: a subdomain of umbadvisors.com (zoning.umbadvisors.com), or a neutral domain for an open dataset? A neutral domain reads as more independent; a subdomain passes authority to and from umbadvisors.com.
2. Attribution: is UMB named on the site as the maintainer, and does the site link to UMB services? (The licence attribution line stays "open-zoning-rules contributors".)
3. Site in this repo under `site/`, or a separate repo?
4. Cloudflare account: is there an existing UMB Cloudflare account to deploy under (umbadvisors.com already sits behind Cloudflare)?
5. Build the site now and keep it on previews until a release passes Z0 exit, or wait for Z0 exit before starting?

## 8. Decisions (Dustin, 2026-11-30)

| # | Question | Decision |
|---|---|---|
| 1 | Domain | **zoning.umbadvisors.com** (Dustin). Passes authority between the dataset and umbadvisors.com. |
| 2 | Attribution | UMB is named as maintainer in the footer and on `/about` ("Maintained by UMB Advisors"), with one link to umbadvisors.com. No service pitches on data pages. The data attribution line stays "open-zoning-rules contributors, CC-BY-4.0". |
| 3 | Repo | The site lives in this repo under `site/`, so the build pins the release it ships with and one CI covers data and site. |
| 4 | Cloudflare account | The account that already holds the umbadvisors.com zone, so the subdomain is a route in the same zone. A human creates the Worker, the Access policy for previews, and the API token; agents never create accounts or tokens. |
| 5 | When to build | Build now, previews only, behind Cloudflare Access. Public launch stays gated on phase 2b. |
| 6 | Signature scene | **Skip: no 3D models** (Dustin). The Awwwards-level bar from `/site-build` still applies to everything else: three directions, the jury loop, the measured gates. The signature moment is typographic and data-driven (for example the status grid or a map drawn in SVG/canvas from the release), not a Blender asset. Recorded in `site/docs/brief.md` when the brief is written. |
