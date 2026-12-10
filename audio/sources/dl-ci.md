# Delivery: Continuous integration

> Audio id: `dl-ci`. Save the NotebookLM audio as `audio/dl-ci.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on automated jobs that run on every pull request. Independent jobs run side by side, then one build makes the artifact every environment will use.

## Continuous integration

Automated jobs that run on every pull request. Independent jobs run side by side, then one build makes the artifact every environment will use.

### Lint and type check (Lint + types)

The first CI job: check formatting, style rules and types across the whole project. It is fast and catches a whole class of bugs before tests run.

**Why it exists:** Type errors and obvious mistakes are cheaper to catch with a static check in seconds than with tests or users.

**Analogy:** A spell checker run before an editor reads the article.

**Gotchas:**
- Different tool versions locally and in CI give different results. Pin them in the lockfile.
- Hundreds of existing warnings hide new ones. Fail the job on warnings, and fix or suppress the backlog once.
- Type checking a large monorepo is slow; run it per affected package.

**Standard or tool:** Tool family (ESLint, Biome, Prettier, TypeScript, Ruff, golangci-lint). Each language has its own linters and type checkers; CI just runs them.

### Unit and integration tests (Unit tests)

Automated tests that run on every pull request. If one fails, the change cannot merge until it is fixed.

**Why it exists:** Tests are what make frequent deploys safe: they check that new code works and that old behaviour did not break.

**Analogy:** A crash-test lab every new car model passes before it goes on sale.

**Gotchas:**
- Flaky tests that fail at random teach people to press re-run and ignore real failures. Quarantine and fix them.
- A suite that takes 40 minutes kills the daily-merge habit. Shard it and run only affected tests where possible.
- Tests that call real third-party APIs fail when that API is down (a 503 from someone else breaks your build). Stub them.

**Standard or tool:** Tool family (Vitest, Jest, pytest, JUnit, Go test). Every language has test runners; CI systems run them and collect results.

### Dependency and code scanning (Security scan)

Checks every pull request for libraries with known vulnerabilities and for risky code patterns, such as building SQL from user input.

**Why it exists:** Most of your code is other people's libraries. Scanning catches a known vulnerability before it ships rather than after someone exploits it.

**Analogy:** Checking a product recall list before putting groceries on the shelf.

**Gotchas:**
- Failing on every low-severity finding creates alert fatigue. Block on high and critical, and track the rest.
- A vulnerable function you never call is lower risk than one on your request path. Prioritise reachable issues.
- New vulnerabilities appear in code that has not changed. Scan main on a schedule too, not only on pull requests.

**Standard or tool:** Tool family (Dependabot alerts, OSV-Scanner, npm audit, CodeQL, Semgrep, Snyk). Vulnerability data comes from shared databases such as the GitHub Advisory Database and OSV.

### Secret scanning (Secret scan)

Looks for passwords, API keys and tokens accidentally committed to the code, and blocks the push or fails the build when it finds one.

**Why it exists:** A key pushed to a public repository can be found by automated scrapers within minutes. Even private repositories leak through forks, logs and laptops.

**Analogy:** A mail room that refuses envelopes with a house key taped inside.

**Gotchas:**
- Deleting the file does not remove the secret: it stays in Git history. Rotate the key first, always.
- Push protection that blocks the push is better than a CI failure after the secret is already on the server.
- Example keys in docs and tests trigger false positives. Use obvious placeholders like EXAMPLE and allow-list them.

**Standard or tool:** Tool family (GitHub secret scanning and push protection, gitleaks, TruffleHog). Detectors match known key formats and high-entropy strings; many providers revoke leaked keys automatically.

### Build the artifact (Build)

Compiles the app into one deployable package, such as a container image. The same package is then deployed to staging and production, never rebuilt.

**Why it exists:** Rebuilding for each environment can produce slightly different code. Building once means what you tested is exactly what runs in production.

**Analogy:** Baking one cake and carrying the same cake from the tasting table to the party.

**Gotchas:**
- Baking environment-specific settings (API URLs, keys) into the image forces a rebuild per environment. Read them at start-up instead.
- Floating base image tags (node:latest) make builds unreproducible. Pin a version, and let the dependency bot update it.
- Out-of-memory during the build fails with exit code 137. Give the runner more memory or split the build.

**Standard or tool:** OCI image format; tool family (Docker, BuildKit, Buildpacks, Bazel). OCI images run on any container platform: ECS, Kubernetes, Cloud Run.

### Build and dependency cache (CI cache)

Saves downloaded dependencies and build outputs between CI runs, so a run only redoes work for the files that changed.

**Why it exists:** Installing packages and rebuilding unchanged code on every run wastes minutes and money. A fast pipeline is what keeps people merging small changes often.

**Analogy:** Keeping your tools on the workbench instead of fetching them from the shed every morning.

**Gotchas:**
- A cache key that never changes serves stale dependencies. Key on the lockfile hash.
- A shared remote build cache (Turborepo, Nx, Bazel) written by untrusted pull requests can poison builds on main. Let only trusted branches write to it. GitHub Actions already scopes caches by branch; the risk there is pull_request_target workflows.
- Hosts evict old caches when you exceed the size limit, so a run can suddenly be slow again.

**Standard or tool:** Tool family (actions/cache, Turborepo and Nx remote caching, Bazel remote cache). Every CI system offers caching; monorepo tools add caching of task outputs.

### End-to-end tests (E2E tests)

Tests that drive a real browser through the app like a user would: sign in, add to cart, pay. They run against a deployed copy of the pull request.

**Why it exists:** Unit tests check pieces; end-to-end tests check that the pieces work together, including the network, the database and the page in a real browser.

**Analogy:** A dress rehearsal with the full cast, lights and costumes.

**Gotchas:**
- They are the slowest and flakiest tests. Keep a small set covering the critical journeys and push the rest down to unit tests.
- Fixed sleeps cause random timeouts. Wait for elements and network responses instead.
- Tests that share one database step on each other's data. Give each run its own seeded data.

**Standard or tool:** Tool family (Playwright, Cypress, WebDriver BiDi). WebDriver BiDi is the W3C protocol for browser automation; Playwright and Cypress are the common test tools.

### Preview environment (Preview env)

A temporary copy of the app deployed for each pull request, with its own link. Reviewers and end-to-end tests use it, and it is deleted when the pull request closes.

**Why it exists:** Reading a diff does not show how a change looks or behaves. A live link lets designers, product managers and tests try it before it merges.

**Analogy:** A show home buyers can walk through before the real house is built.

**Gotchas:**
- Forgotten preview environments keep running and keep costing money. Delete on close and expire after a few days.
- Pointing previews at the production database is dangerous. Use seeded or anonymised data.
- Preview links are often public. Protect them, or anyone can see unreleased features.

**Standard or tool:** Platform feature (Vercel and Netlify previews, GitLab review apps, Kubernetes namespaces). Built into frontend hosts; for your own backend you script it with infrastructure as code.
