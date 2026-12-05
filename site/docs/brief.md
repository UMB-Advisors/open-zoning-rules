# Build brief: open-zoning-rules site (zoning.umbadvisors.com)

This brief is public: the repository is public, so it records only what the dataset and the PRD already say. No client, site or demand signal is named here.

## Context
- Client: none. The site presents the open-zoning-rules dataset (this repository, data CC-BY-4.0). UMB Advisors is named as maintainer in the footer and on `/about` only (PRD v0.3.0, decision 2).
- Industry: land use and zoning research data.
- Users (PRD section 2): developers and site selectors, planners, attorneys and journalists, data users, contributors. They arrive from search or a citation, mostly on desktop at work, often on a phone when following a link.
- The one job it must do brilliantly: answer "what is the zoning status of <use> in <jurisdiction>" with the exact quote, the primary source, the grade and its cause, and any state preemption shown before the local status, without ever showing more certainty than the data carries.
- Source material: `docs/site/prd-site.v0.3.0.md` (the contract; v0.2.0 applied the Gemini review of v0.1.0, Codex round owed), `releases/v0.1.0/` (manifest `zoning-atlas.release/0.1`), `README.md`, `docs/Z0_report.v0.6.0.md`.
- Permission: the data is this repository's own, published CC-BY-4.0 with the attribution line "open-zoning-rules contributors". No third-party names, photos or logos are used.
- Ownership: operated by UMB Advisors as maintainer.
- Domain-critical facts: every status, quote, citation and date comes from `releases/v0.1.0/` and is rendered verbatim, never paraphrased into a stronger claim. `manifest.reliance_notice` is shown verbatim above the fold on every cell-bearing page. The site never calls a status advice or a determination.

## Data contract (checked against releases/v0.1.0/ on 2026-11-30)
| Fact | PRD | Release |
|---|---|---|
| Published cells | 704 | 704 |
| Cells with state preemption | 255 | 255 |
| Jurisdictions (with published cells) | 10 (9) | 10 (9) |
| Districts with published cells | 220 | 220 |
| Jurisdiction x use pages | 45 | 45 |
| Use classes | 7 | 7 |

Rendering rules found in the data: `matched_text` is a placeholder ("raw") in every cell and is never rendered; `history[].by`, `history[].ref` and `withheld[].run_id` are internal and never rendered; a grade's cause is derived (review `single` or `disputed`, `parcel_specific`, `code_status: unadopted_draft`, a planned-development district) and always shown.

## Assets requested (date asked, date received)
- [x] Photos: none needed. The site is typographic and data-driven (see media audit).
- [ ] Logo files and brand colours: the dataset has no brand. The site gets its own type and palette from the picked direction; UMB's mark is not used beyond the maintainer line.
- [x] Real copy: the release data, the README and the PRD.
- [x] Locations: jurisdiction ids are FIPS codes in the release; any map is drawn from public-domain US Census boundaries, never from a commercial basemap.

## Media audit (SPEC R19)
| Subject the site needs | Landscape >= 2400px | Video | Decision if short (shoot / 3D hero / footage as texture) |
|---|---|---|---|
| Hero and section imagery | 0 needed | 0 needed | No photography by design: the imagery is the data itself (status grid, preemption layering, a map or chart drawn in SVG/canvas from the release). No shoot, no 3D. |
| Jurisdiction shapes (optional, per direction) | n/a (vector) | n/a | US Census TIGER/cartographic boundary files, public domain, simplified at build time |

## Ambition
Awwwards Site of the Day level (weighted >= 7.7 on Awwwards' own scale from a calibrated jury, 8.0 the stretch), and the core task still works flawlessly for real users. Beauty never costs usability on the core task. Cell pages are read under pressure (someone deciding whether to buy land), so they get the high-legibility treatment: evidence and caveats are never hidden behind motion or hover.

## Signature scene (SPEC R14)
Signature scene: skip (no 3D models; "no 3D models, but still an Awwwards level site". The signature moment is typographic and data-driven: the status grid, preemption layering, or a map or chart drawn in SVG/canvas from the release. Dustin, 2026-11-30)

Everything else in /site-build still applies: brief and media audit, three rendered directions for Dustin to pick, the design system in DESIGN.md, the calibrated jury loop, the Lighthouse and axe gates, cross-model review. Each direction's storyboard ends in a rendered frame of its data-driven moment instead of a Blender frame.

<!-- Only Dustin can skip a stage. A skip is a line of its own outside this comment: the stage name, a colon, the word skip, the reason, "Dustin" and the date. -->

## Hosting deviation from /site-build (recorded 2026-11-30)
/site-build assumes Vercel. This site is an Astro static build served as static assets by a Cloudflare Worker on the account that holds the umbadvisors.com zone (PRD section 4 and decision 4). Where the skill says:

| /site-build assumes | This build uses |
|---|---|
| Vercel preview per PR, behind Vercel login | Cloudflare Worker preview per PR (Workers Builds or a GitHub Action with wrangler), behind Cloudflare Access, `X-Robots-Tag: noindex` header, no IndexNow |
| `lighthouse.sh` against a Vercel preview with a `BYPASS` protection token | `lighthouse.sh` against the Cloudflare preview with a temporary Cloudflare Access service token (`CF-Access-Client-Id` / `CF-Access-Client-Secret` headers), revoked when done |
| `vercel --scope umb-advisors`, `ssoProtection` | Not used. No Vercel project is created for this site |
| Production on Vercel | Production stays undeployed until the phase 2b gate (PRD section 5); then the route zoning.umbadvisors.com in the same zone |

Agents create no Cloudflare accounts, Workers, Access policies, tokens or DNS records; a human does.

Set up 2026-12-04 in the UMB Advisors Cloudflare account, in Dustin's signed-in browser at his direction (the GitHub app install was his):

| Setting | State |
|---|---|
| Worker `open-zoning-rules-site` | Created from Hello World; replaced by the first Workers Build of `main` |
| workers.dev production URL | Off (returns 404) |
| Preview URLs `*-open-zoning-rules-site.umb-advisors.workers.dev` | On |
| Worker Access | All traffic, policy "UMB partners (@umbadvisors.com)" |
| Workers Builds | `UMB-Advisors/open-zoning-rules`, production branch `main`, root `site`, build `pnpm build`, deploy `npx wrangler deploy`; preview branches on, preview command `npx wrangler preview`; `NODE_VERSION=22` on both |

Launch checklist (phase 2b only): a human adds the weekly scheduled rebuild workflow (PRD section 4, staleness), switch Worker Access to "Previews only", attach zoning.umbadvisors.com, remove `public/_headers` noindex, then IndexNow.

Cross-model review: Codex is over its usage limit until 2026-12-05 20:17 PST, so Gemini (`agy-review`) runs the cross-model stage until then and a Codex round is owed on every PR reviewed in that window.

## AI search readiness (SPEC R24)
- Buyer prompts to win (generic, from PRD goal 1): "can I build a data center in <county>", "<county> battery storage zoning", "<county> data center zoning", "is cannabis cultivation allowed in <county>", "warehouse zoning <county>", "LP gas storage zoning <county>", "does state law preempt local <use> zoning in <state>".
- Search/retrieval bots (always allowed): OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, Perplexity-User, Googlebot, Bingbot
- Training bots allowed? Yes (Dustin, 2026-11-30): GPTBot yes, ClaudeBot yes, CCBot yes, PerplexityBot yes, Google-Extended yes. The data is CC-BY-4.0.
- Host bot-blocking checked (Cloudflare "Block AI bots", firewall rules): to check on the umbadvisors.com zone before launch
- Comparison pages planned: the `/use/<use_class>` pages (every jurisdiction's status for one use) and `/state/<state>` pages are the answer-shaped comparisons.
- Off-site signal: the GitHub repository, dataset indexes, citations by planners and journalists.

## Infrastructure (human identity)
- Repo: UMB-Advisors/open-zoning-rules (public), site under `site/`; CI for the site added by a human or `claude-as-me` (agents cannot push `.github/workflows/*`)
- Hosting: Cloudflare Worker on the account holding the umbadvisors.com zone; previews behind Cloudflare Access
- Database: none in phase 1 (D1 only in phase 3, on measured need)
- Secrets: a Cloudflare API token scoped to the Worker (GitHub Actions secret), a temporary Access service token for measurement

## Decisions log
| Date | Decision | By |
|---|---|---|
| 2026-11-30 | Domain zoning.umbadvisors.com; UMB as maintainer in footer and /about only; site in this repo under site/; Cloudflare account holding the umbadvisors.com zone; build now, previews only (PRD v0.3.0 section 8) | Dustin |
| 2026-11-30 | Signature scene skipped: no 3D; typographic and data-driven signature moment | Dustin |
| 2026-11-30 | Design direction A, The Register: "The site is a public register of record." `site/docs/prd-addendum-a.v0.1.0.md`, system in `site/DESIGN.md` | Dustin |
| 2026-11-30 | Product name: open-zoning-rules (the dataset's name, no new brand) | Dustin |
| 2026-11-30 | Training bots allowed; direction screenshots and directions B and C kept out of the public history; push and draft PR approved | Dustin |
| 2026-11-30 | Public landing page: yes (`/`, PRD section 3), public only after phase 2b | Dustin |
| 2026-12-04 | Preview Access uses the existing UMB partners policy (all @umbadvisors.com), not dustin@ alone | Dustin |
| 2026-12-05 | Home fold states what this is, who it is for and where to start (place x use index); the assembled entry moves below it. Replaces addendum A fix 2. `site/docs/build-plan.v0.2.0.md` | Dustin |
