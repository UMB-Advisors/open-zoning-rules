# PRD addendum A: direction, decisions and definition of done, v0.1.0

Addendum to `docs/site/prd-site.v0.3.0.md`. Recorded 2026-11-30.

**TL;DR**
- Dustin picked direction A, "The Register". Its system is in `site/DESIGN.md`.
- Two things are borrowed: C's framing of a state rule's conditions ("the rule covers only this") with per-state tallies, and B's withheld-as-hollow-mark treatment as a compact, linked register index. No maps and no full-field scroll.
- Training bots are allowed. The direction prototypes' screenshots and the B and C directions stay out of the public history.
- Done is measured: the site-build jury bar, Lighthouse and axe on a Cloudflare preview, and a build test that fails on one missing cell or one wrong hash.

## Direction

**A, The Register** (Dustin, 2026-11-30): "The site is a public register of record." Every answer is an entry, set like a statute and footnoted like scholarship, with state law laid over the local answer it may override. Product name: open-zoning-rules (the dataset's name; no new brand). The direction sheet is `site/docs/directions/a.md`.

### Fixes A carries into the rebuild (from review by the lead and Grok)
1. When the state sheet lands it must not cover the table key, the note or the provenance rows. The sheet takes its own column or sits below, and the chain stays readable in every frame.
2. The home fold opens on a real local entry (a cell), not on the state statute. The statute arrives in the payoff.
3. Landing pages state the state rule once at the top, in full, and each row carries only a short linked preemption tag before its local status. Each landing page gets a contents index grouped by status. Target: under a third of the prototype's length.
4. "1,375 not published" gets a gloss that it means the checks held these back, with a link to `/method`.
5. Fonts are self-hosted. "Cite as" URLs resolve.

### Borrowed
| From | What | Where |
|---|---|---|
| C, The Survey Plate | The conditions framing: a state rule's effect is always followed, at equal size, by "The rule covers only this" and its conditions verbatim. A per-state tally ("36 districts read prohibited locally for battery storage; every one sits under Va. Code § 15.2-2316.10") is shown with those conditions. | `/state/<state>` pages, the top block of every `/j/<id>/<use>` landing with a preemption, the home payoff |
| B, The Field | Withheld as a hollow mark, never a blank, and a compact register index: one row per jurisdiction, one mark per district for the chosen use, shape-coded like the status marks. Every mark is a link to its entry with a text label; on phones it becomes a list. | `/use/<use_class>` and the home "register at a glance" section |

### Not borrowed, and why
- C's county outlines: five jurisdictions cover unincorporated land only, and a filled county shape with counts suggests a precision the data does not have.
- B's 2,079-mark scroll field: at the sizes it fits, the marks read as texture.

## Decisions (Dustin, 2026-11-30)
| # | Decision |
|---|---|
| 1 | Direction A, with the borrowings above |
| 2 | Training bots allowed (GPTBot, ClaudeBot, CCBot, PerplexityBot, Google-Extended); search bots always allowed |
| 3 | Direction screenshots and the B and C directions are dropped from the branch before the first push; jury captures are written outside the repo |
| 4 | Push `feat/zoning-site` and open a draft PR against `spec/atlas-site` |

## Definition of done (site-build R16 and the PRD)
- Jury: Awwwards-weighted score at least 7.7, every criterion at least 7.0, the lowest calibrated judge counting (8.0 the stretch). Panel: Claude and Grok until Codex returns on 2026-12-05 at 8:17 PM PST.
- Fingerprint lint clean on every key route. The signature scene is skipped by Dustin's decision (brief); the signature moment is the assembled entry.
- Lighthouse mobile on a Cloudflare preview: Performance at least 90; Accessibility, Best Practices and SEO at least 95 (SEO read against the preview's noindex header). LCP under 2.5 s and CLS under 0.05, measured on the preview.
- axe: zero serious or critical issues on every route.
- High-legibility exception: cell and landing pages are read under pressure. Evidence text is at least 7:1 contrast, interactive targets are at least 44px (the 64px field-use rule does not apply: this is not used outdoors or one-handed), and nothing on them depends on motion or hover.
- PRD phase 1 exit: every published cell renders on exactly one district page and on its jurisdiction x use page; a build test fails when one cell is missing or one manifest hash is wrong, shown failing once with evidence in `docs/test-results/`.
- `sitecheck.sh site` says shippable, except for the phase 2b data gate.
