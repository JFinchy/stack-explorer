# Stack Explorer

Local, offline HTML explainer (open `index.html` from disk). Classic scripts only — no ES modules, no network.

- Spec: `docs/SPEC.md` (source of truth). Data contract: `SCHEMA.md`. All content lives in `window.CATALOG` (`js/catalog/`); rendering is data-driven.
- Checks: `node check.mjs` (catalog + route planner, must be 0 failed) and `node tests/run-browser.mjs` (agent-browser suites; `--capture` saves full-page screenshots to `~/.claude/captures/` with `manifest.jsonl`).
- Manual testing: follow `manual-testing-inbox/README.md`. A feature that passes automated checks but hasn't been clicked through adds `manual-testing-inbox/<feature-slug>.md` and a line in `manual-testing-inbox/PRIORITIES.md`.
