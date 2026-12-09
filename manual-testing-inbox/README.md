# Manual testing inbox

A branch that is implementation-complete (`node check.mjs` and `node tests/run-browser.mjs` pass) but not yet clicked through by a person adds one file here, `<feature-slug>.md`, plus one line in `PRIORITIES.md` in the tier that matches its impact if broken.

- Each file says which branch/worktree it came from, so fixes go to the right place.
- Work through `PRIORITIES.md` top-down (Critical first) against the merged build on `main`.
- **Pass** → move its line to **Backlog (passed)** with the date. Keep the detail file as the record of what was verified.
- **Fail** → leave the line in its tier with a one-line note on what broke; fix on the originating branch, re-merge, re-test.
- Tiers: **Critical** (foundational: the route planner, page load, data layer), **Important** (core features), **Minor** (cosmetic, edge cases), **Backlog** (passed, newest first).

The permanent record of what a feature does is `docs/SPEC.md` and `SCHEMA.md`; files here record the verification.
