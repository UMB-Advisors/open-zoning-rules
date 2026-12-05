# Build plan: every PRD route from the pinned release, v0.1.0

**TL;DR**
- Build every route in PRD section 3 (about 340 pages) from `releases/v0.1.0/`, in direction A's look, with the plain-language home page Dustin approved on 2026-12-05 as the front door.
- The build fails on one wrong manifest hash, one schema-invalid file, or one published cell missing from its district page or its jurisdiction x use page. Each failure is shown once, with evidence in `docs/test-results/`.
- The work is one foundation step, four parallel page lanes, an integration step and a cross-model review. That is 7 agents in one workflow. The jury loop, Lighthouse and axe follow as a separate launch.
- The prototype routes under `/directions/a/` are deleted once their real pages exist.

## 0. What changed since addendum A

Dustin found the prototype home confusing on 2026-12-05 ("this website makes no sense"). The home page in commit `60b7e62` replaces addendum A's fix 2 ("the home fold opens on a real local entry"):

| Addendum A said | Now |
|---|---|
| The fold opens on one real cell, assembled from its evidence | The fold states what this is, who it is for, and shows the reliance notice. Below it is the place x use index, then "What every answer shows" |
| The assembled entry is the home's signature moment | The assembled entry stays the signature moment, but moves below the index as "How to read an answer", built from one real cell |
| Masthead "Register of record" | "Open zoning data". "Register" stays as a visual idea, not as words the reader has to decode |

The rest of addendum A stands: fixes 1, 3, 4 and 5, both borrowings, and the definition of done. This plan records the change, and the brief's decisions log gets a row.

## 1. Routes and counts (release v0.1.0)

| Route | Count | Source module | Notes |
|---|---|---|---|
| `/` | 1 | done (`60b7e62`) | index links switch from "soon" to real pages once lanes land |
| `/j/<jid>/<use>/` | 45 | lane A | the search landing; state rule once at the top, short linked preemption tag per row (fix 3); contents index by status |
| `/j/<jid>/` | 10 | lane A | district x use grid; `unlisted_rule` and `conditional_zoning_unmapped` in words; state rules; sources; withheld count. Palm Beach: a "nothing published, here is why" page, `noindex`, not in the sitemap |
| `/j/<jid>/d/<slug>/` | 220 | lane A | every use class, each cell in full, anchored `#<use_class>` |
| `/use/<use>/` | 7 | lane B | every jurisdiction's statuses for the class; B's compact register index (hollow mark for withheld) |
| `/state/<st>/` | 3 | lane B | each rule, its conditions at equal size ("The rule covers only this"), the per-state tally, affected cells |
| `/source/<id>/` | one per source cited by a published cell | lane B | the document, its date or "date unknown", every citing cell |
| `/releases/`, `/releases/0.1.0/` | 2 | lane C | manifest, hashes, downloads, `accuracy.json` with its caveat, changelog |
| `/about/`, `/method/`, `/corrections/` | 3 | lane C | UMB is named as maintainer only on `/about` and in the footer (PRD decision 2) |
| `/ai/`, `/llms.txt`, `/llms-full.txt`, `/robots.txt`, `/sitemap.xml` | 5 | lane C | SPEC R24; the sitemap lists indexable pages only |
| `404` | 1 | lane C | `not_found_handling: 404-page` |

District slugs are generated and committed (`site/src/data/slugs.json`), so a renamed code keeps its URL. A slug collision fails the build; the loader already does this.

## 2. Build-time checks (the phase 1 exit)

| Check | Where | Fails when | Shown failing by |
|---|---|---|---|
| Manifest hashes | `verifyRelease`, already called by `loadRelease` during `astro build` | one listed file is missing or one byte differs | `pnpm build` run against a copy of the release with one byte changed, using a new `OZR_RELEASE_DIR` override (env only; the pinned path stays the default) |
| Schema | new: each release file that has a schema is validated with ajv against `schema/` at the pinned tag | one record is invalid | the same copy, with one cell's `status` set to an unknown value |
| Coverage | new: `site/scripts/check-dist.mjs`, run after `astro build` as part of `pnpm build` | any published cell lacks exactly one `id="<use_class>"` entry on its district page, or one row on its `/j/<jid>/<use>/` page | running it on a copy of `dist/` with one cell's entry removed |
| Never rendered | the same script | `matched_text`, `history[].by`, `history[].ref` or `withheld[].run_id` appear in any page | a planted value |
| Banned words | the same script | "offline" appears anywhere, or "legal advice" or "determination" appears outside the reliance notice and the footer disclaimer | a planted word |
| Denylist | the same script, reusing `releases/v0.1.0/denylist.txt` | any outbound link goes to a denylisted host | a planted link |

The evidence goes to `docs/test-results/site-build-checks.v0.1.0.md`: the command, the failing output, then the passing output. The loader's own failing-first evidence, owed from phase 1, goes in the same file.

## 3. Lanes

Every lane works in its own worktree from the foundation commit and writes only the files listed for it in `site/docs/lanes.md`. Shared components (`Cell`, `StateLayer`, `StatusMark`, `Withheld`, `Reliance`, `Layout`) move from `src/directions/a/` to `src/components/` in the foundation step. Lanes import them and do not edit them; a lane that needs a change reports it to integration.

| Step | Agent | Owns |
|---|---|---|
| Foundation | 1 (Sonnet) | component move; URL helpers (`href.cell`, `href.landing` and the rest) used by every page, so every link has one source; slug map; the `OZR_RELEASE_DIR` override; ajv schema check; `check-dist.mjs` and its failing-first evidence; self-hosted fonts (fix 5); fixing the 3 `astro check` errors; `lanes.md` |
| Lane A | 1 | `src/pages/j/**`, applying fixes 1 and 3 |
| Lane B | 1 | `src/pages/use/**`, `src/pages/state/**`, `src/pages/source/**`, applying fix 4 |
| Lane C | 1 | `src/pages/releases/**`, about, method, corrections, ai, 404, `public/` text files, sitemap, JSON-LD (`Dataset`, `BreadcrumbList`, `Organization`) |
| Lane D | 1 | home below the fold: "How to read an answer" (the assembled entry built from one real cell, with reduced-motion and no-JS order per DESIGN.md), and the index linked to real pages |
| Integrate | 1 | merge lanes, delete `src/pages/directions/`, `pnpm build`, `pnpm test`, `astro check` clean, push to `feat/zoning-site` (pushing updates the Access-protected preview only) |
| Review | 1 | Codex then Gemini (`agy-review`) on the integrated diff; each finding confirmed against the code; fixes test-first |

Seven agents. Gates for every lane: `pnpm build && pnpm test && pnpm check` inside `site/`, plus `uv run pytest -q` at the root, which is untouched but must stay green.

## 4. After the build (a separate launch, counted then)

1. Capture every route type at 1440x900 and 390x844@3, with axe on each, and fingerprint lint.
2. Jury loop per `/site-build` (`polish.js`, mode `loop`). The bar is weighted at least 7.7, every criterion at least 7.0, the lowest calibrated judge counting.
3. Lighthouse mobile on the preview. This needs a temporary Cloudflare Access service token, which Dustin creates and which is revoked afterwards. Agents create no tokens.
4. `sitecheck.sh site`: shippable except the phase 2b data gate.

## 5. Not in this plan

- Public deploy, `zoning.umbadvisors.com`, IndexNow, removing `_headers` noindex: phase 2b only.
- The failing `main` Workers Build: `main` has no `site/` until this branch merges; production workers.dev is off. No change to `main`.
- D1 or query endpoints (PRD phase 3).

## 6. Risks

| Risk | Mitigation |
|---|---|
| A lane edits a shared component and breaks the others | components are frozen after the foundation step; changes go through integration |
| A link built by hand drifts from the real route | URL helpers only; `check-dist.mjs` also fails on any internal link with no page |
| 340 pages make the build slow | measured at integration; PRD phase 3's trigger is 10 minutes, and the expected time is seconds |
| Copy states more certainty than the data | banned-word check; grade and cause next to every status (DESIGN.md); the reliance notice is verbatim on every page that shows a cell |
| Something private enters the public repo | the pre-push fingerprint hook and CI; lanes use release data only |
