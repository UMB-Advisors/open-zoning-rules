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
