# site agent notes

The static Astro site for the pinned release. It has no server, database or auth. The repo-root `CLAUDE.md` rules apply here too.

Commands (from `site/`, under Node 22, for example with `mise exec node@22 --` in front):

```sh
pnpm install --frozen-lockfile
pnpm build        # astro build, copy the release downloads into dist/, then check-dist
pnpm test         # vitest: loader, helpers, components, check-dist fixtures
pnpm check        # astro check (TypeScript strict)
pnpm verify       # check-dist fixture tests only
pnpm check-dist   # whole-site check on dist/ (also the last step of pnpm build)
pnpm slugs        # regenerate src/data/slugs.json and public/_redirects after a release changes districts
```

The full gate also runs `uv run pytest -q` at the repo root.

The one rule: every page reads the data through `src/lib/release.ts`. It checks the pinned release against its manifest hashes and `schema/` before anything renders. Never read `releases/` any other way, and never edit `releases/`, `schema/`, `jurisdictions/` or `pipeline/`.

- Who owns which files, the frozen files, and the helper and prop contracts are in `docs/lanes.md`.
- The build plan is `docs/build-plan.v0.4.1.md`.
