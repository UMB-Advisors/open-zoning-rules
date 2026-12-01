# Direction A: The Register

**Concept.** The site is a public register of record. Every answer is an entry, set like a statute and footnoted like scholarship: status, quote, section, source, date, grade and its cause, with state law laid over the local answer it may override.

Routes (prototype): `/directions/a`, `/directions/a/landing`, `/directions/a/district-ip`, `/directions/a/district-lake-a`. Code: `site/src/directions/a/` (the shared `Cell`, `StateLayer`, `Withheld`, `DistrictTemplate`, `StatusMark`, `Layout`), `site/src/pages/directions/a/`. All data comes from `release()`; nothing is hard-coded except which cell, jurisdiction and district each screen shows.

## Signature moment: one entry, assembled (home page)

A 520vh track with a sticky 100vh stage, which gives 420vh of scroll, about 84vh per frame. The cell is a real one: `us-51107 / R1 / battery_storage` (Loudoun County, R-1 Single Family Residential-1). Its local status is prohibited, grade B, review agree, and it carries `va-battery_storage`, `local_ban_preempted`. A small vanilla scroll handler sets `data-frame` (1 to 5) plus two scrubbed values (`--t3` for the provenance rows, `--t5` for the slide). There are no libraries.

| Frame | Scroll (within the 420vh) | What happens |
|---|---|---|
| I | 0 to 84vh. Typing starts as the section enters at 70% of the viewport and completes about 63vh in | The verbatim evidence string `Energy Storage, Utility Scale \| R-1 \| ` types in at display size (up to 92px) across the blank register sheet, with a rubric caret. |
| II | 84 to 168vh | The quote settles to mono and the table fragment draws in: row `Energy Storage, Utility Scale`, column `R-1`, symbol shown as *blank*. Beside it are the jurisdiction's verbatim table key (§ Table 3.01-1: "A blank cell indicates that the use is not permitted in the district.") and the cell's note. An outlined `R-1` column head fills the right column. |
| III | 168 to 252vh (rows attach one by one over 168 to 235vh) | The provenance chain attaches as numbered footnote rows: 1 Section `Table 3.02.02-1`, 2 Source (loudoun.gov Chapter 3), 3 Source date `2023-11-21`, 4 Checked `2026-10-10`. |
| IV | 252 to 336vh | The status is stamped in rubric red: "Prohibited", labelled "Local status, as written". Grade B and the text of `GRADE_LABEL.B` follow. No causes: this is an uncapped B, and none are invented. |
| **V (payoff)** | 336 to 420vh (slide scrubbed over 336 to 386vh, then holds) | **The Virginia rule slides over the local column on its own blue sheet:** "Local ban preempted", `PREEMPTION_TEXT` ("…may not apply as written"), Va. Code § 15.2-2316.10, the statute's quote, and all three conditions (solar-accessory storage only; stand-alone storage stays local; effective date not established). Its lower edge lies across the top of the "Prohibited" stamp. The stamp stays legible, and is neither struck through nor faded, because the rule narrows the local answer for some facilities but does not erase it. |

Rendered frames: `site/docs/directions/a/shots/signature-d-frame-1..5.png` and `signature-m-frame-1..5.png`.

Accessibility and fallbacks:
- In source order the state layer comes before the local status. Screen readers, no-JS visitors and `prefers-reduced-motion` all get a static sheet with the state rule first (`home-*-rm-full.png`).
- The typed span is `aria-hidden`; a visually hidden copy carries the full quote.
- Below the stage, one plain paragraph states what the payoff means without strengthening it, and links to every Loudoun battery storage entry.

## Type

| Role | Family | Use |
|---|---|---|
| Display, quotes, body | **Newsreader** (variable, optical size 6 to 72, italic) | h1s, the statute-scale hero quote (82px at 1440), evidence quotes (21 to 28px), body. Large sizes use the display optical cut, with tight negative tracking and weight 350. |
| Apparatus | **IBM Plex Mono** (400/500/600) | Provenance chains, section marks, citations, status words, labels, counts and hashes. This is the clerk's hand, set beside the author's text. |

Two families only. The serif carries what the source said; the mono carries what the register adds.

## Palette

| Token | Hex | Use | Contrast |
|---|---|---|---|
| paper | `#f3f0e8` | page and entry sheets | – |
| paper-2 | `#e9e4d8` | ledger band, table heads | – |
| ink | `#17150f` | text, rules, the dark band behind the assembly | 16.0:1 on paper |
| ink-2 | `#4a453b` | secondary text, notes, history | 8.4:1 paper, 7.5:1 paper-2 |
| ink-3 | `#625c50` | mono labels only, never evidence | 5.8:1 paper |
| rule / rule-2 | `#cfc7b6` / `#b3aa96` | hairlines, dotted leaders | decorative |
| rubric | `#8c2214` | "Prohibited" word and mark, the stamp, footnote numerals | 7.8:1 paper |
| state | `#1c3a6e` | the state-law layer: seal, effect tag, double rule, links | 9.1:1 on sheet |
| sheet | `#e3e8f0` | state-layer background | ink on sheet 14.8:1 |
| on-ink / on-ink-2 | `#f3f0e8` / `#c4bdae` | text on the dark band | 16.0 / 9.8:1; inactive steps `#a39c8d` 6.7:1 |

Status encoding follows the dataviz skill's status rule, with word plus mark, never colour alone:

| Status | Mark | Colour |
|---|---|---|
| Permitted | filled square | ink |
| Conditional | half-filled square | ink |
| Prohibited | crossed square | rubric |
| Unlisted | dashed square, plus the jurisdiction's unlisted rule in words | ink-2 |
| Not published | hatched square, plus the plain-language reason | ink-2 |

Colour is deliberately weak: permitted and conditional share ink, so shape and word carry the status. This is rubrication, the register tradition of one red ink, not a traffic light. There is no green and no tick anywhere.

I ran the categorical validator (`validate_palette.js`) on the status inks and it FAILs, as expected for text-strength inks: lightness band, chroma floor, and a deutan ΔE of 1.9 between rubric and the ochre first tried for conditional, which is why conditional moved to ink. That check is for categorical series colour, which this direction does not use. Evidence text is ink or ink-2 (7.5:1 or better) everywhere.

## Awwwards references

| Site | What is taken |
|---|---|
| [Dropbox Brand](https://brand.dropbox.com/) (Daybreak Studio, SOTM 2025-02, [Awwwards](https://www.awwwards.com/sites/dropbox-brand)) | The construction grid shown as content: hairline 12-column rules visible behind the hero, with the headline set inside a column rather than floated over a picture. A system shown as its own interface, with no 3D. The register's apparatus (rules, numbered rows, ledgers) is the visual, the way Dropbox's guideline grid is. |
| [ERA Residence](https://www.era-residence.com/) (The First The Last, SOTM 2026-08, [Awwwards](https://www.awwwards.com/sites/era-residence)) | Restraint at scale: one high-contrast serif at very large size, letter-spaced small labels flanking it, inset hairline frames, and a scroll that reveals through a framed opening. Here those become the statute-scale hero quote, mono kickers, the double-ruled reliance box, and the assembly sheet seen through its ink frame. |

## Banned in this direction

- Green ticks, traffic-light colour, or any colour-only status. Grade C is never shown without the word "unconfirmed".
- Striking through, fading or hiding a local status under a state rule. The rule lies over it; it does not erase it.
- Hover-only or motion-only evidence. Every caveat is in the static DOM.
- Photography, maps, 3D, WebGL, gradients, glass, drop-shadow cards, pill buttons, CTA pairs in the hero, preloaders.
- Paraphrase. Every quote is `evidence.quote`, a state rule quote or a table-key quote, verbatim.
- Parchment pastiche: no textures, no blackletter, no wax seals. The paper is flat; the ink does the work.
- Internal fields: `matched_text`, `history.by` and `history.ref`, `run_id`, raw gate reasons.

## Known weaknesses

1. **The landing page is very long** (about 29,000px at 1440). Every one of the 34 rows is a full cell display, and each repeats the Virginia rule's effect, `PREEMPTION_TEXT`, citation and all three conditions in a compact run before its local status; the rule is also printed in full at the top. That is the price of every cell standing alone. There is no filter or jump index beyond the status groups. The production site would want one.
2. **The hero quote is a state statute, not a local code quote.** The release has no short, grade-B local prose quote; local evidence is mostly table rows. The statute reads like law and sets up the payoff, but the hero is not a cell.
3. **On desktop, frames I to III leave the lower right of the sheet empty** until the stamp arrives. The outlined `R-1` column head fills some of it. On mobile the overlay text runs at 12.5 to 13px to keep all three conditions in one viewport, which is small.
4. **The sequence is a scroll handler, not CSS scroll-driven animation.** It is about 30 lines with rAF throttling. CSS `animation-timeline` was skipped for consistent behaviour across Safari and Firefox.
5. **There is no dark mode.** The register is paper by concept. The colour tokens are on `:root`, so dark mode is a token swap later, but it is not designed.
6. **"Cite as" URLs name production routes** (`/j/<id>/d/<slug>#<use>`) that the prototype does not build. Only IP and Lake A link to real pages.
7. **The hero's "1375 not published" is honest but stark** beside 704 published. Some readers will see a failure rate rather than a checks-passed signal; the copy may need a gloss.
8. **Fonts come from Google Fonts** (prototype only). Production should self-host Newsreader and Plex Mono.
9. **The mobile masthead wraps to three lines** on the longer breadcrumbs.

## Checks run (2026-11-30)

- Lint: `lint-fingerprints.mjs` on all four routes. 0 fail; the only warning, `signature-scene`, is skipped per brief.
- `capture.mjs` at 1440x900 and 390x844, against the dev server and a static build:
  - axe: 0 serious or critical on all 8 captures in every run. The final run has 0 violations of any impact.
  - Console: the last three full runs were clean. Two earlier runs, one on the dev server and one on the static preview, each logged one "Failed to load resource: 404" on the mobile home capture only. Logging every response at 400 or above, and the console location, never reproduced it, so it is intermittent and unattributed.
- `pnpm astro build` passes for the whole site.
