# PRD: open-zoning-rules public site, v0.1.0

**TL;DR**
- A public, read-only website for the open-zoning-rules release: one page per jurisdiction, district, use class and source. Every status is shown with its exact evidence quote, section, primary-source link, source date and confidence grade.
- Static first. The site is generated from a pinned release (`releases/vX.Y.Z/`, manifest `zoning-atlas.release/0.1`) at build time and served as static assets from a Cloudflare Worker. No database in phase 1. At the current release (704 published cells, 9 jurisdictions with published cells) that is about 300 pages.
- D1 only when the data outgrows a static build or a query endpoint is needed (phase 3, gated on measured need). The "Astro on a Worker plus D1" pattern is sized for tens of thousands of pages; we are two orders of magnitude below that.
- Launch is gated on the dataset, not the site: Z0 exit is not met and the 60-cell human audit is owed (`docs/Z0_report.v0.6.0.md`). The site can be built and previewed now; it goes public when a release passes Z0 exit.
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
| `/j/<jurisdiction_id>` | jurisdiction with published cells | 9 | district by use-class grid; jurisdiction notes (`unlisted_rule`, column aliases); sources; withheld count |
| `/j/<jurisdiction_id>/<use_class>` | jurisdiction x use class | 63 | the search-landing page: "<Use class> zoning in <Jurisdiction>", every district's status for the class |
| `/j/<jurisdiction_id>/d/<district_code>` | district | 220 | every use class in that district, each cell in full |
| `/source/<source_id>` | source | from `sources.json` | the document, its date, every cell that cites it |
| `/releases`, `/releases/<version>` | release | 1 | manifest, file hashes, downloads, accuracy summary (`accuracy.json`), changelog |
| `/about`, `/method`, `/corrections` | site | 3 | method (extraction, two reviewers, grades, gates), limits, correction process |

Jurisdictions with no published cells (Palm Beach today: 280 withheld, 0 published) get a page that says so and why, not a 404 and not a page of empty cells.

**A cell, as shown everywhere it appears:** status, the evidence quote verbatim (or the "absence" kind with the section searched), section, source link and source date, `checked_at`, confidence grade with its meaning, review state, and labels for `stale`, `parcel_specific` and `code_status: unadopted_draft`. Notes are shown. History is one click away.

## 4. Build and hosting

- **Generator:** Astro, static output. A build step reads the pinned release directory, verifies every file's `sha256` against `manifest.json`, validates records against `schema/record.schema.json`, and fails the build on any mismatch. The release version is pinned in one config value; bumping it is a PR.
- **Hosting:** a Cloudflare Worker serving the build as static assets. Static asset requests are not billed as Worker invocations, so phase 1 should sit inside the free tier; confirm current limits and pricing at phase 0 (prices change, and the figures in the post that prompted this were not checked).
- **Downloads:** release files served from the site (they are small: `cells.json` is about 0.9 MB) or from R2 if they grow past the static asset size limit.
- **SEO:** sitemap generated from the page list, canonical URLs, `Dataset` structured data (schema.org) on the release pages with the CC-BY-4.0 licence, IndexNow ping after each deploy (as on umbadvisors.com).
- **Previews:** every PR gets a preview deploy (Workers Builds or a GitHub Action with `wrangler`), behind access control until launch.
- **Repo:** the site lives in this repo under `site/` (one release, one source of truth, one CI) unless the site-build directions need a separate repo. Decide in phase 0 (open question 3).

## 5. Phases and gates

| Phase | Work | Exit |
|---|---|---|
| 0. Brief | `/site-build` brief and media audit, domain choice, Cloudflare account and pricing check, repo decision | brief written; domain and account decided by Dustin |
| 1. Functional v0 | Astro build from the pinned release, all routes in section 3, hash and schema checks in the build, preview deploy | every published cell renders on exactly one district page and every jurisdiction x use page; a test fails the build when one cell is missing or one hash is wrong (shown failing once) |
| 2. Design | three directions, Dustin picks, rebuild, jury loop per `/site-build` | site-build bar met, Lighthouse and axe gates per the skill |
| 2b. Launch gate | a release that passes Z0 exit, including the human audit | Z0 exit met in that release's report; legal notice reviewed by Dustin |
| 3. Scale (only if needed) | D1 for query endpoints or when a static build passes a measured limit (build time over 10 minutes, or the asset count limit) | the measurement that triggered it, recorded in `docs/decisions/` |

## 6. Risks

| Risk | Mitigation |
|---|---|
| A reader treats a status as legal permission and acts on it | "Not legal advice, get a zoning verification letter" on every cell page, above the fold; grade C shown as "unconfirmed", not as a lighter colour only; never a green tick for `permitted` without the grade beside it |
| Publishing before the data is ready | phase 2b gate: no public deploy before Z0 exit and the human audit |
| A wrong cell spreads with our name on it | every cell links to its source and the correction process; corrections are fast-tracked; releases are versioned so a citation pins a version |
| Withheld reads as "no answer means fine" | withheld counts on every jurisdiction page, and a withheld cell is a visible "not published, here is why" |
| Stale code | `stale` label and the 12-month grade drop are shown; the source date is always visible |
| Third-party hosts creep in | the build reuses the denylist check: no source link outside primary sources |

## 7. Open questions for Dustin

1. Domain: a subdomain of umbadvisors.com (zoning.umbadvisors.com), or a neutral domain for an open dataset? A neutral domain reads as more independent; a subdomain passes authority to and from umbadvisors.com.
2. Attribution: is UMB named on the site as the maintainer, and does the site link to UMB services? (The licence attribution line stays "open-zoning-rules contributors".)
3. Site in this repo under `site/`, or a separate repo?
4. Cloudflare account: is there an existing UMB Cloudflare account to deploy under (umbadvisors.com already sits behind Cloudflare)?
5. Build the site now and keep it on previews until a release passes Z0 exit, or wait for Z0 exit before starting?
