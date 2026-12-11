# Site lane D (home page): failing-first evidence, v0.1.0

**TL;DR**
- `site/tests/lane-d.test.ts` covers the home links (10 place names, 7 use headings, all 45 counts, 3 state headers), "How to read an answer" and addendum A fix 1.
- Run against the unchanged home page at `14e4e54`, 12 of its 13 tests fail. The one that passes guards the approved fold wording, which must not change.
- The passing run on the finished lane follows the failing one.

## 1. Failing, on the base page (`14e4e54`)

Command (from `site/`, under Node 22): `pnpm vitest run tests/lane-d.test.ts`

```text
   × home: the place x use index links > links every place name to its jurisdiction page
   × home: the place x use index links > links every use heading to its use page
   × home: the place x use index links > links all 45 counts to their jurisdiction x use page, each with that pair's district count
   × home: the place x use index links > links every state header to its state page
   × home: the place x use index links > drops the "get theirs in the build" line and every prototype link
   ✓ home: the place x use index links > keeps the approved fold and the index wording
   × home: How to read an answer > sits below the index, built from one real cell
   × home: How to read an answer > quotes the cell, its table key and its note verbatim
   × home: How to read an answer > puts the state rule before the local status in source order (no-JS and reduced motion read this)
   × home: How to read an answer > cites the entry at its own URL and links on to its landing page
   × home: How to read an answer > shows the grade beside the status, and its causes when grade C
   × home: addendum A fix 1 (the state sheet never covers the chain) > never uses the prototype stage, whose frozen live rules overlay the chain
   × home: addendum A fix 1 (the state sheet never covers the chain) > never positions the state sheet out of flow
      Tests  12 failed | 1 passed (13)
```

Sample failures: the place-name check received `[]` against 10 `/j/<jid>` links; the count check received `[ '/directions/a/landing' ]` against 45 `/j/<jid>/<use>` links; the foot line still contained "get theirs in the build".

## 2. Passing, on the finished lane

Same command, after the index links and "How to read an answer":

```text
 ✓ tests/lane-d.test.ts (13 tests)
      Tests  13 passed (13)
```

Full gate (`pnpm install --frozen-lockfile && pnpm build && pnpm test && pnpm check`, then `uv run pytest -q`): 6 test files and 76 tests pass, `astro check` reports 0 errors, and pytest reports 289 passed and 15 skipped.

## 3. Fix 1, measured in a browser

Vitest cannot measure layout, so a separate Playwright probe ran against `pnpm preview` using headless Chromium. The probe is a scratch script and is not part of the repository.
- It scrolls through the live sequence and reads `getBoundingClientRect` for each part.
- It fails if the state sheet intersects any of these: the quote, the table, the table key, the note, a provenance row, the stamp or the grade.
- While the sequence is live, it also fails if any part is off screen.
- In static mode, it fails if the state rule is not above the status or if any part is hidden.

| Viewport | Mode | Result |
|---|---|---|
| 1440x900 | live, frames I to V | no overlap; every part on screen in every frame; the state sheet fades into its own column in frame V |
| 1280x800 | static (the fit guard: the staged sheet is taller than the screen) | no overlap; state rule first; nothing hidden |
| 1440x900, `prefers-reduced-motion: reduce` | static | no overlap; state rule first; nothing hidden |
| 1440x900, JavaScript off | static | no overlap; state rule first; nothing hidden |
| 390x844 at 3x | static | no overlap; state rule first; nothing hidden; no horizontal scroll |

Output: `fix 1: no overlap in any frame`.

## 2026-12-10: use links on phones

The column headings that link to /use/<use> are hidden at 900px and below, so phones had no route to the use pages. New test: "offers every use page outside the column headings, which phones hide".

Before the fix (`pnpm vitest run tests/lane-d.test.ts`):

```
   × home: the place x use index links > offers every use page outside the column headings, which phones hide 7ms
AssertionError: expected [] to deeply equal [ '/use/battery_storage', …(6) ]
- Expected
+ Received
```

After: 14 of 14 lane D tests pass; full gate 185 tests, check-dist passed, astro check 0 errors.
