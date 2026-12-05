# DESIGN.md: open-zoning-rules, "The Register"

## Concept
The site is a public register of record. Every answer is an entry, set like a statute and footnoted like scholarship: status, quote, section, source, date, grade and its cause, with state law laid over the local answer it may override. The serif carries what the source said; the mono carries what the register adds.

## Colour tokens
Light only in v1 (the register is paper). Tokens live on `:root`, so a dark theme is a token swap later.

| Token | Hex | Usage | Contrast |
|---|---|---|---|
| `--paper` | `#f3f0e8` | page, entry sheets | |
| `--paper-2` | `#e9e4d8` | ledger bands, table heads | |
| `--ink` | `#17150f` | text, rules, the dark assembly band | 16.0:1 on paper |
| `--ink-2` | `#4a453b` | secondary text, notes, history | 8.4:1 |
| `--ink-3` | `#625c50` | mono labels only, never evidence | 5.8:1 |
| `--rule` / `--rule-2` | `#cfc7b6` / `#b3aa96` | hairlines, dotted leaders | decorative |
| `--rubric` | `#8c2214` | the word and mark for "Prohibited", the stamp, footnote numerals | 7.8:1 |
| `--state` | `#1c3a6e` | the state-law layer: seal, effect tag, double rule; focus ring; links in the layer | 9.1:1 on sheet |
| `--sheet` | `#e3e8f0` | state-layer background | ink 14.8:1 |
| `--on-ink` / `--on-ink-2` | `#f3f0e8` / `#c4bdae` | text on the dark band | 16.0 / 9.8:1 |

Evidence text is `--ink` or `--ink-2` everywhere (at least 7:1).

## Status encoding
Word plus mark, always. Colour is never the only cue, and there is no green and no tick anywhere.

| Status | Mark | Colour |
|---|---|---|
| Permitted | filled square | ink |
| Conditional | half-filled square | ink |
| Prohibited | crossed square | rubric |
| Unlisted | dashed square, plus the jurisdiction's unlisted rule in words | ink-2 |
| Not published | hollow hatched square, plus the plain-language reason | ink-2 |

A grade sits beside every status. Grade C always carries the word "unconfirmed" and every cause from `gradeView.causes`. A state preemption tag ("§ Local ban preempted, then") comes before the local status in reading order and in source order.

## Type
| Role | Family | Settings |
|---|---|---|
| Display, quotes, body | Newsreader (variable, opsz 6 to 72, italic), self-hosted | display weight 350, tracking -0.022em at large sizes |
| Apparatus | IBM Plex Mono 400/500/600, self-hosted | labels uppercase, tracking 0.06 to 0.08em |

Scale (px, desktop / phone): hero quote 82 / 34 (clamp 34px, 5.1vw, 82px); h1 72 / 36; h2 34 / 26; evidence quote 28 / 21; body 18 / 17; notes 16 / 15; mono 13 / 13; labels 11.5 / 11.5. Body measure about 65 characters. Numbers: tabular lining figures in counts and tables.

## Space and shape
- Gutter `--gut: clamp(16px, 2.8vw, 40px)`, content max `--max: 1360px`, 12-column grid whose hairline rules may show behind the hero.
- Spacing steps 4, 8, 12, 16, 24, 32, 48, 72, 112.
- Radius 0 everywhere. Frames are hairlines or the double rule (reliance notice, state sheet). No shadows, except the state sheet's single flat offset.
- Targets at least 44px.

## Motion
- One orchestrated moment: the home assembly (a sticky 100vh stage on a 520vh track, five frames about 84vh each). Typing at about 28ms per character, provenance rows attach one by one, the stamp lands at 180ms `cubic-bezier(.2,.7,.2,1)`, the state sheet slide is scrubbed to scroll.
- Elsewhere: reveal only from a visible resting state; transitions 160 to 240ms ease-out.
- `prefers-reduced-motion`: a static sheet with the state rule first. Screen readers and no-JS readers get the same order.
- One Lenis-free page: native scroll, a vanilla handler throttled with rAF, no animation library.

## Signature moment
The assembled entry (no 3D, by Dustin's decision). A real cell builds from its evidence: quote, table, provenance, status and grade. In the payoff frame the state rule's sheet lands beside the local status without covering the chain, the local stamp stays legible, and the rule's conditions sit at equal size under "The rule covers only this".

## Components
- **Entry (cell):** cite-as URL; preemption block first; local status with mark and word; grade box (letter, meaning, causes); evidence (verbatim quote and section, table row/column/symbol, table key, absence hits, definitions, local uses); provenance rows (section, source link, source date or "date unknown", checked); labels (stale, parcel-specific, unadopted draft); amendments; notes; history as dates and status changes.
- **State sheet:** seal, effect tag, citation, quote, "The rule covers only this" with the conditions, the count of entries it affects.
- **Withheld row:** hollow hatched mark, "Not published", the plain reason, link to `/method`.
- **Reliance notice:** `manifest.reliance_notice` verbatim in a double-ruled box, plus "Published as is, with no warranty", above the fold on every page that carries cells.
- **Register index:** one row per jurisdiction, one linked mark per district; a list on phones.
- **Contents ledger:** numbered rows with leaders, status mark, grade.
- **Footer:** "open-zoning-rules contributors, CC-BY-4.0"; "Maintained by UMB Advisors" with one link to umbadvisors.com; links to /about, /method, /corrections, /ai, /releases.

## Banned
- Green ticks, traffic-light colour, colour-only status; grade C without "unconfirmed".
- Striking through, fading or hiding a local status under a state rule.
- Evidence or caveats that only appear on hover or after motion.
- Photography, maps, 3D, WebGL, gradients, glass, drop-shadow cards, pill buttons, a CTA pair in the hero, preloaders.
- Paraphrased quotes. Parchment pastiche: textures, blackletter, wax seals.
- Rendering `matched_text`, `history.by` or `history.ref`, `run_id`, raw gate ids or reasons.
- The words "offline", "legal advice" or "determination" used to describe the data (the reliance notice's own "not a legal determination" is verbatim and stays).
