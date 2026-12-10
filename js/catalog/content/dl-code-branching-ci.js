/* Delivery tab content: Write and commit, Branches and pull requests, Continuous integration. */
CATALOG.addNodes({
  // ---------------------------------------------------------------- Write and commit
  "change-feature": {
    id: "change-feature", tab: "delivery", layer: "dl-code", kind: "component",
    name: "New feature", short: "Feature", icon: "✨",
    plainEnglish: "A developer builds something new, such as a redesigned checkout. It ships hidden behind a feature flag, so it can reach production before anyone sees it.",
    whyItExists: "Most changes are features. Following one end to end shows every stage of the pipeline, including the last one people forget: releasing it to users separately from deploying it.",
    analogy: "Building a new room in a house you live in: the work happens behind a closed door until it is ready to open.",
    connects: { from: [], to: ["local-checks", "conventional-commits"] },
    config: { format: "code", lang: "bash", title: "Starting a feature branch",
      value: "git switch main && git pull --rebase\ngit switch -c feat/new-checkout\n# ...work in small commits...\ngit commit -m \"feat(checkout): add saved cards behind a flag\"\ngit push -u origin feat/new-checkout" },
    gotchas: [
      "A branch that lives for weeks drifts away from main and ends in a painful merge conflict. Merge small slices daily and hide unfinished parts behind a flag.",
      "Feature work mixed with refactoring makes review slow and rollbacks risky. Split them into separate pull requests.",
      "\"Works on my machine\": a missing environment variable or a different Node version fails in CI with exit code 1. Pin tool versions in the repository."
    ],
    standard: { name: "Git (branches and commits)", note: "Git is the de facto standard for source control; GitHub, GitLab and Bitbucket host it with their own pull request tools." }
  },
  "change-hotfix": {
    id: "change-hotfix", tab: "delivery", layer: "dl-code", kind: "component",
    name: "Hotfix", short: "Hotfix", icon: "🚑",
    plainEnglish: "An urgent fix for a bug that users are hitting in production right now. It takes the same path as any change, just smaller and faster.",
    whyItExists: "Production breaks. A team that can only fix it by skipping its own checks turns one incident into two, so the hotfix path should be the normal pipeline, kept short by keeping the change tiny.",
    analogy: "A paramedic follows the same hospital procedures as everyone else, just with the lights on.",
    connects: { from: [], to: ["local-checks", "incident-response"] },
    config: { format: "code", lang: "bash", title: "A hotfix as a normal small pull request",
      value: "git switch main && git pull --rebase\ngit switch -c fix/null-cart-total\n# one-line fix plus a test that reproduces the bug\ngit commit -m \"fix(cart): handle an empty cart total\"\ngit push -u origin fix/null-cart-total\n# open a PR, let CI run, merge, deploy as usual" },
    gotchas: [
      "Skipping CI \"just this once\" is how a typo becomes a second outage. Keep the pipeline fast enough that nobody wants to skip it.",
      "Rolling back the bad deploy is often faster than writing a fix. Restore service first, then fix calmly.",
      "In GitFlow, a hotfix merged into main but not into develop comes back with the next release."
    ],
    standard: { name: "Practice (incident fix through the normal pipeline)", note: "Not a standard: a team habit. Trunk-based teams fix forward on main; GitFlow defines a separate hotfix branch." }
  },
  "change-deps": {
    id: "change-deps", tab: "delivery", layer: "dl-code", kind: "component",
    name: "Dependency update (bot)", short: "Dependency", icon: "🤖",
    plainEnglish: "A bot such as Renovate or Dependabot notices a newer version of a library and opens a pull request to upgrade it.",
    whyItExists: "Libraries get security fixes every week. Updating by hand falls behind, and a year of skipped updates turns into a risky big-bang upgrade.",
    analogy: "A subscription that delivers spare parts before the old ones wear out.",
    connects: { from: [], to: ["pull-request", "ci-security"] },
    config: { format: "json", title: "renovate.json: auto-merge safe updates",
      value: { extends: ["config:recommended"], packageRules: [
        { matchUpdateTypes: ["patch"], automerge: true },
        { matchUpdateTypes: ["minor"], groupName: "minor updates" },
        { matchUpdateTypes: ["major"], labels: ["needs-review"] }
      ] } },
    gotchas: [
      "Auto-merging without good tests ships breaking changes silently. Only auto-merge what CI can actually verify.",
      "A flood of one-PR-per-library updates gets ignored. Group minor updates and schedule them weekly.",
      "Lockfile-only updates can still change behaviour: a transitive dependency moves too."
    ],
    standard: { name: "Tool family (Renovate, Dependabot)", note: "Both read your manifest and lockfile and open pull requests; Dependabot is built into GitHub, Renovate runs on many hosts." }
  },
  "local-checks": {
    id: "local-checks", tab: "delivery", layer: "dl-code", kind: "component",
    name: "Pre-commit hooks", short: "Git hooks", icon: "🪝",
    plainEnglish: "Small scripts Git runs on your laptop before a commit or push: format the code, lint it, run the tests for the files you changed.",
    whyItExists: "Catching a lint error in two seconds on your machine beats waiting ten minutes for CI to report it. Hooks keep obvious mistakes out of the shared history.",
    analogy: "Checking your pockets for keys before the front door locks behind you.",
    connects: { from: ["change-feature", "change-hotfix"], to: ["git-trunk", "git-github-flow", "git-gitflow"] },
    config: { format: "json", title: "package.json: husky + lint-staged",
      value: { scripts: { prepare: "husky" }, "lint-staged": { "*.{ts,tsx}": ["eslint --fix", "vitest related --run"], "*.{css,md,json}": "prettier --write" } } },
    gotchas: [
      "Hooks are local and can be skipped with --no-verify. They are a convenience; CI is the gate that cannot be skipped.",
      "A slow hook (the full test suite) trains people to bypass it. Run only checks on staged files.",
      "A hook that exits with code 1 aborts the commit, which confuses people who do not know hooks exist. Print a clear message."
    ],
    standard: { name: "Git hooks; tool family (husky, lint-staged, lefthook, pre-commit)", note: "Hooks are a built-in Git feature; these tools install and share them across a team." }
  },
  "conventional-commits": {
    id: "conventional-commits", tab: "delivery", layer: "dl-code", kind: "pattern", inPath: false, pathNote: "a message format",
    name: "Conventional Commits", short: "Commit format", icon: "📝",
    plainEnglish: "A simple format for commit messages: a type such as feat or fix, an optional scope, then a short summary. Tools can read it to pick version numbers.",
    whyItExists: "Free-form messages cannot be automated. With a type on every commit, a tool can tell that feat means a new minor version, fix a patch, and a breaking change a major one.",
    analogy: "Labelling moving boxes by room so the movers know where each one goes without opening it.",
    connects: { from: ["change-feature"], to: ["ver-semantic-release", "changelog"] },
    config: { format: "code", lang: "text", title: "Message examples",
      value: "feat(checkout): add saved cards          -> minor (2.3.0 -> 2.4.0)\nfix(cart): handle an empty cart total     -> patch (2.4.0 -> 2.4.1)\nfeat(api)!: remove the v1 orders endpoint -> major (2.4.1 -> 3.0.0)\n\nBREAKING CHANGE: clients must call /v2/orders" },
    gotchas: [
      "With squash merging, the pull request title becomes the commit message. Lint the PR title, not just local commits.",
      "A missing ! or BREAKING CHANGE footer releases a breaking change as a minor version, and users' builds fail on upgrade.",
      "Enforce it with a commit-msg hook (commitlint); otherwise the format decays within weeks."
    ],
    standard: { name: "Conventional Commits 1.0.0", note: "A community specification, aligned with Semantic Versioning; read by semantic-release, commitlint and changelog generators." }
  },

  // ---------------------------------------------------------------- Branches and pull requests
  "git-trunk": {
    id: "git-trunk", tab: "delivery", layer: "dl-branching", kind: "pattern",
    name: "Trunk-based development", short: "Trunk-based", icon: "🌳",
    plainEnglish: "Everyone merges small changes into one main branch at least once a day. Unfinished work is hidden behind feature flags instead of living on long branches.",
    whyItExists: "The longer code stays on a branch, the harder it is to merge and the later problems show up. Integrating daily keeps main always releasable and makes continuous deployment possible.",
    analogy: "Washing each dish right after you use it instead of facing a sink full on Sunday.",
    connects: { from: ["local-checks"], to: ["pull-request", "flag-rollout"] },
    config: { format: "code", lang: "bash", title: "A day on trunk",
      value: "git switch -c small-step   # lives for hours, not weeks\ngit commit -m \"feat(search): add query parser (flag off)\"\ngh pr create --fill        # small PR, reviewed the same day\n# merged to main; main deploys automatically" },
    gotchas: [
      "It needs fast, reliable CI and good tests. On a flaky pipeline, people stop merging daily and branches grow again.",
      "Without feature flags, half-built features reach users as soon as main deploys.",
      "Very large teams add short-lived release branches for hardening, but nothing is developed on them."
    ],
    option: { summary: "One shared main branch, merged into every day; flags hide unfinished work.",
      pros: ["Fewest merge conflicts", "Main is always deployable", "Enables continuous deployment"],
      cons: ["Needs strong CI and tests", "Needs feature flags for big work"],
      bestFor: "Web services deployed many times a day by teams with good automated tests." },
    extras: { graph: { lanes: ["main"], commits: [
      { lane: 0, x: 1, label: "A1" }, { lane: 0, x: 2, label: "B1" }, { lane: 0, x: 3, label: "A2" }, { lane: 0, x: 4, label: "fix" }, { lane: 0, x: 5, label: "B2" }, { lane: 0, x: 6, label: "A3" }
    ], merges: [], note: "Every slice lands on main within a day. The hotfix is just another small commit." } },
    standard: { name: "Practice (trunkbaseddevelopment.com; DORA research)", note: "A practice, not a tool. DORA's research links it with higher delivery performance." }
  },
  "git-github-flow": {
    id: "git-github-flow", tab: "delivery", layer: "dl-branching", kind: "pattern",
    name: "GitHub flow", short: "GitHub flow", icon: "🔀",
    plainEnglish: "Each change gets its own branch off main and a pull request. After review and passing checks it merges into main, which is deployed.",
    whyItExists: "It adds just enough structure for review without extra long-lived branches. Main stays deployable, and every change is discussed in one place.",
    analogy: "Drafting a letter on a separate sheet, getting it proofread, then copying it into the final book.",
    connects: { from: ["local-checks"], to: ["pull-request"] },
    config: { format: "code", lang: "bash", title: "The whole flow",
      value: "git switch -c feat/saved-cards main\n# commit, push\ngh pr create --fill --reviewer @acme/payments\n# CI passes + approval -> merge (squash) -> main deploys" },
    gotchas: [
      "Branches that stay open for a week drift into trunk-based's opposite. Keep pull requests small and short-lived.",
      "If main is not deployed automatically after merge, finished work piles up undeployed and the next deploy is risky.",
      "Two pull requests can pass separately and break main together; a merge queue fixes that."
    ],
    option: { summary: "A short branch and a pull request per change, merged into a main branch that is always deployable.",
      pros: ["Simple to learn", "Review on every change", "Fits continuous delivery"],
      cons: ["Branches can grow long without discipline", "No built-in place to stabilise a release"],
      bestFor: "Most web teams: the default on GitHub and similar hosts." },
    extras: { graph: { lanes: ["main", "feature A", "feature B"], commits: [
      { lane: 0, x: 1 }, { lane: 1, x: 2, label: "A1" }, { lane: 2, x: 2.5, label: "B1" }, { lane: 1, x: 3, label: "A2" }, { lane: 0, x: 4, label: "merge A" },
      { lane: 0, x: 4.8, label: "fix" }, { lane: 2, x: 5, label: "B2" }, { lane: 0, x: 6, label: "merge B" }
    ], merges: [[0, 1, 1, 2], [1, 3, 0, 4], [0, 1, 2, 2.5], [2, 5, 0, 6]], note: "Branches live a few days, merge through pull requests, and main is deployed after each merge." } },
    standard: { name: "Practice (described in GitHub's docs)", note: "Named after GitHub but works on any Git host; GitLab and Bitbucket use the same pull or merge request model." }
  },
  "git-gitflow": {
    id: "git-gitflow", tab: "delivery", layer: "dl-branching", kind: "pattern",
    name: "GitFlow", short: "GitFlow", icon: "🌊",
    plainEnglish: "Features branch from a develop branch. Releases are stabilised on release branches, then merged into main and tagged. Urgent fixes branch from main.",
    whyItExists: "It was designed for software shipped as numbered versions, where several versions are supported at once and each release needs a hardening period.",
    analogy: "A publisher with a manuscript in editing, the next edition at the printer and the current edition in shops, all at the same time.",
    connects: { from: ["local-checks"], to: ["pull-request"] },
    config: { format: "code", lang: "bash", title: "GitFlow branches",
      value: "git switch -c feature/saved-cards develop   # features from develop\ngit switch -c release/2.4.0 develop         # stabilise the release\ngit switch main && git merge --no-ff release/2.4.0 && git tag v2.4.0\ngit switch develop && git merge --no-ff release/2.4.0\ngit switch -c hotfix/2.4.1 main             # urgent fix from main" },
    gotchas: [
      "Its author added a note in 2020 recommending simpler flows for continuously delivered web apps.",
      "Long-lived develop and release branches delay integration, so conflicts and bugs surface late.",
      "Hotfixes must be merged into both main and develop; forgetting develop brings the bug back in the next release."
    ],
    option: { summary: "develop, feature, release and hotfix branches around a tagged main.",
      pros: ["Clear home for each release", "Supports several maintained versions"],
      cons: ["Slow for continuous delivery", "More merges and more conflicts", "Hard to keep branches in sync"],
      bestFor: "Mobile apps, desktop software and libraries released as versions on a schedule." },
    extras: { graph: { lanes: ["main", "hotfix", "release", "develop", "feature"], commits: [
      { lane: 0, x: 0.5, label: "v2.3" }, { lane: 3, x: 1 }, { lane: 4, x: 1.8, label: "A1" }, { lane: 4, x: 2.6, label: "A2" }, { lane: 3, x: 3.2, label: "merge A" },
      { lane: 1, x: 3.4, label: "fix" }, { lane: 0, x: 4, label: "v2.3.1" }, { lane: 3, x: 4.4, label: "fix" },
      { lane: 2, x: 5, label: "rc" }, { lane: 0, x: 6, label: "v2.4" }, { lane: 3, x: 6.3 }
    ], merges: [[3, 1, 4, 1.8], [4, 2.6, 3, 3.2], [0, 0.5, 1, 3.4], [1, 3.4, 0, 4], [1, 3.4, 3, 4.4], [3, 4.4, 2, 5], [2, 5, 0, 6], [2, 5, 3, 6.3]],
      note: "Work reaches main only through release and hotfix branches. More branches, more merges, slower feedback." } },
    standard: { name: "Practice (Vincent Driessen, 2010; git-flow tooling)", note: "A widely copied branching model, not a standard; GitLab flow and release-branch variants are lighter alternatives." }
  },
  "pull-request": {
    id: "pull-request", tab: "delivery", layer: "dl-branching", kind: "component",
    name: "Pull request and code review", short: "Pull request", icon: "👀",
    plainEnglish: "A request to merge your branch into main. Teammates review the diff, automated checks report their results, and it merges only when both are green.",
    whyItExists: "A second pair of eyes catches bugs, spreads knowledge of the code, and leaves a record of why each change was made.",
    analogy: "A co-pilot reading the checklist back before take-off.",
    connects: { from: ["git-trunk", "git-github-flow", "git-gitflow", "change-deps", "codeowners", "branch-protection"], to: ["ci-lint", "ci-security", "merge-queue"] },
    config: { format: "code", lang: "markdown", title: ".github/pull_request_template.md",
      value: "## What and why\n\n## How to test\n\n## Risk and rollback\n- [ ] Behind a feature flag\n- [ ] Database change is backwards compatible\n- [ ] Dashboards and alerts updated" },
    gotchas: [
      "Huge pull requests get rubber-stamped. Reviews work best under about 400 changed lines.",
      "A review that waits a day blocks the author. Agree on a response time, for example within four working hours.",
      "Approving with red checks, or merging past a failed required check, is how broken code reaches main."
    ],
    standard: { name: "Platform feature (GitHub pull requests, GitLab merge requests, Bitbucket)", note: "Not a Git feature: each host implements review its own way, with similar concepts." }
  },
  "codeowners": {
    id: "codeowners", tab: "delivery", layer: "dl-branching", kind: "component", inPath: false, pathNote: "picks the reviewers",
    name: "CODEOWNERS", short: "CODEOWNERS", icon: "🧑‍⚖️",
    plainEnglish: "A file that maps folders to the teams responsible for them. When a pull request touches those files, the owning team is asked to review automatically.",
    whyItExists: "In a large codebase nobody knows who should review what. Ownership makes the right experts review risky areas such as payments or infrastructure.",
    analogy: "The sign on each office door saying who to ask about that department.",
    connects: { from: [], to: ["pull-request", "branch-protection"] },
    config: { format: "code", lang: "text", title: ".github/CODEOWNERS",
      value: "# last matching rule wins\n*                 @acme/platform\n/apps/checkout/   @acme/payments\n/infra/           @acme/sre\n*.sql             @acme/data" },
    gotchas: [
      "The last matching line wins, so a catch-all rule must come first.",
      "An owner team with no active members blocks every pull request that needs its approval.",
      "Owners are only required reviewers if branch protection or a ruleset says so."
    ],
    standard: { name: "Platform feature (GitHub, GitLab, Bitbucket CODEOWNERS)", note: "Same file name and similar syntax on the major hosts; details of matching differ." }
  },
  "branch-protection": {
    id: "branch-protection", tab: "delivery", layer: "dl-branching", kind: "component", inPath: false, pathNote: "rules on main",
    name: "Branch protection and rulesets", short: "Protect main", icon: "🛡️",
    plainEnglish: "Rules on the main branch: nobody pushes to it directly, and a merge needs approved reviews and passing checks.",
    whyItExists: "Without rules, one tired push can skip every check. Protection turns the team's agreements into settings the host enforces.",
    analogy: "A bank vault that opens only when two keyholders and the timer agree.",
    connects: { from: ["codeowners"], to: ["pull-request", "merge-queue"] },
    config: { format: "yaml", title: "Ruleset for main (simplified)",
      value: { target: "branch", include: ["refs/heads/main"], rules: ["deletion", "non_fast_forward", { pull_request: { required_approving_review_count: 1, require_code_owner_review: true } }, { required_status_checks: ["lint", "test", "build"] }] } },
    gotchas: [
      "A required check that is renamed in the workflow never reports, and every pull request waits forever on \"Expected - waiting for status\".",
      "Admins can often bypass the rules. Decide whether that is allowed and log it.",
      "Rules that differ between repositories surprise people. Organisation-wide rulesets keep them consistent."
    ],
    standard: { name: "Platform feature (GitHub rulesets and branch protection, GitLab protected branches)", note: "Each host has its own settings; the idea of protected main branches is universal." }
  },
  "merge-queue": {
    id: "merge-queue", tab: "delivery", layer: "dl-branching", kind: "component", optional: true,
    name: "Merge queue", short: "Merge queue", icon: "🚦",
    plainEnglish: "Approved pull requests wait in line. Each one is tested again on top of the latest main plus everything ahead of it, then merged automatically.",
    whyItExists: "Two pull requests can each pass CI and still break main when combined. The queue tests the combination before it lands, so main stays green on busy repositories.",
    analogy: "A traffic light at a merge lane: cars join one at a time instead of all at once.",
    connects: { from: ["pull-request", "branch-protection"], to: ["ver-changesets", "ver-semantic-release", "ver-manual"] },
    config: { format: "code", lang: "yaml", title: "Run CI for queued merges too (GitHub Actions)",
      value: "on:\n  pull_request:\n  merge_group:      # the queue's temporary branch\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci && npm test" },
    gotchas: [
      "Workflows that do not listen for the merge_group event never report, and the queue waits until it times out.",
      "A slow pipeline makes the queue a bottleneck. Queues batch several pull requests per run to keep up.",
      "One flaky test ejects innocent pull requests from the queue. Fix or quarantine flaky tests quickly."
    ],
    standard: { name: "Platform feature (GitHub merge queue, GitLab merge trains, Mergify, Graphite)", note: "Different names, same idea: test the merge result before it reaches main." }
  },

  // ---------------------------------------------------------------- Continuous integration
  "ci-lint": {
    id: "ci-lint", tab: "delivery", layer: "dl-ci", kind: "component",
    name: "Lint and type check", short: "Lint + types", icon: "🧹",
    plainEnglish: "The first CI job: check formatting, style rules and types across the whole project. It is fast and catches a whole class of bugs before tests run.",
    whyItExists: "Type errors and obvious mistakes are cheaper to catch with a static check in seconds than with tests or users.",
    analogy: "A spell checker run before an editor reads the article.",
    connects: { from: ["pull-request"], to: ["ci-test"] },
    config: { format: "code", lang: "yaml", title: "Lint job",
      value: "lint:\n  runs-on: ubuntu-latest\n  steps:\n    - uses: actions/checkout@v4\n    - uses: actions/setup-node@v4\n      with: { node-version: 22, cache: npm }\n    - run: npm ci\n    - run: npm run lint && npx tsc --noEmit" },
    gotchas: [
      "Different tool versions locally and in CI give different results. Pin them in the lockfile.",
      "Hundreds of existing warnings hide new ones. Fail the job on warnings, and fix or suppress the backlog once.",
      "Type checking a large monorepo is slow; run it per affected package."
    ],
    standard: { name: "Tool family (ESLint, Biome, Prettier, TypeScript, Ruff, golangci-lint)", note: "Each language has its own linters and type checkers; CI just runs them." }
  },
  "ci-test": {
    id: "ci-test", tab: "delivery", layer: "dl-ci", kind: "component",
    name: "Unit and integration tests", short: "Unit tests", icon: "🧪",
    plainEnglish: "Automated tests that run on every pull request. If one fails, the change cannot merge until it is fixed.",
    whyItExists: "Tests are what make frequent deploys safe: they check that new code works and that old behaviour did not break.",
    analogy: "A crash-test lab every new car model passes before it goes on sale.",
    connects: { from: ["ci-lint"], to: ["ci-build"] },
    config: { format: "code", lang: "yaml", title: "Tests split across four machines",
      value: "test:\n  runs-on: ubuntu-latest\n  strategy:\n    matrix: { shard: [1, 2, 3, 4] }\n  steps:\n    - uses: actions/checkout@v4\n    - run: npm ci\n    - run: npx vitest run --shard=${{ matrix.shard }}/4" },
    gotchas: [
      "Flaky tests that fail at random teach people to press re-run and ignore real failures. Quarantine and fix them.",
      "A suite that takes 40 minutes kills the daily-merge habit. Shard it and run only affected tests where possible.",
      "Tests that call real third-party APIs fail when that API is down (a 503 from someone else breaks your build). Stub them."
    ],
    standard: { name: "Tool family (Vitest, Jest, pytest, JUnit, Go test)", note: "Every language has test runners; CI systems run them and collect results." }
  },
  "ci-security": {
    id: "ci-security", tab: "delivery", layer: "dl-ci", kind: "component",
    name: "Dependency and code scanning", short: "Security scan", icon: "🔍",
    plainEnglish: "Checks every pull request for libraries with known vulnerabilities and for risky code patterns, such as building SQL from user input.",
    whyItExists: "Most of your code is other people's libraries. Scanning catches a known vulnerability before it ships rather than after someone exploits it.",
    analogy: "Checking a product recall list before putting groceries on the shelf.",
    connects: { from: ["pull-request", "change-deps"], to: ["ci-secrets"] },
    config: { format: "code", lang: "yaml", title: "Dependency review and CodeQL (GitHub Actions)",
      value: "security:\n  runs-on: ubuntu-latest\n  permissions: { contents: read, security-events: write }\n  steps:\n    - uses: actions/checkout@v4\n    - uses: actions/dependency-review-action@v4\n      with: { fail-on-severity: high }\n    - uses: github/codeql-action/init@v4\n      with: { languages: javascript-typescript }\n    - uses: github/codeql-action/analyze@v4" },
    gotchas: [
      "Failing on every low-severity finding creates alert fatigue. Block on high and critical, and track the rest.",
      "A vulnerable function you never call is lower risk than one on your request path. Prioritise reachable issues.",
      "New vulnerabilities appear in code that has not changed. Scan main on a schedule too, not only on pull requests."
    ],
    standard: { name: "Tool family (Dependabot alerts, OSV-Scanner, npm audit, CodeQL, Semgrep, Snyk)", note: "Vulnerability data comes from shared databases such as the GitHub Advisory Database and OSV." }
  },
  "ci-secrets": {
    id: "ci-secrets", tab: "delivery", layer: "dl-ci", kind: "component",
    name: "Secret scanning", short: "Secret scan", icon: "🔑",
    plainEnglish: "Looks for passwords, API keys and tokens accidentally committed to the code, and blocks the push or fails the build when it finds one.",
    whyItExists: "A key pushed to a public repository can be found by automated scrapers within minutes. Even private repositories leak through forks, logs and laptops.",
    analogy: "A mail room that refuses envelopes with a house key taped inside.",
    connects: { from: ["ci-security"], to: ["ci-build"] },
    config: { format: "code", lang: "yaml", title: "gitleaks in CI",
      value: "secrets:\n  runs-on: ubuntu-latest\n  steps:\n    - uses: actions/checkout@v4\n      with: { fetch-depth: 0 }   # scan the history, not just the tip\n    - uses: gitleaks/gitleaks-action@v2" },
    gotchas: [
      "Deleting the file does not remove the secret: it stays in Git history. Rotate the key first, always.",
      "Push protection that blocks the push is better than a CI failure after the secret is already on the server.",
      "Example keys in docs and tests trigger false positives. Use obvious placeholders like EXAMPLE and allow-list them."
    ],
    standard: { name: "Tool family (GitHub secret scanning and push protection, gitleaks, TruffleHog)", note: "Detectors match known key formats and high-entropy strings; many providers revoke leaked keys automatically." }
  },
  "ci-build": {
    id: "ci-build", tab: "delivery", layer: "dl-ci", kind: "component",
    name: "Build the artifact", short: "Build", icon: "🏗️",
    plainEnglish: "Compiles the app into one deployable package, such as a container image. The same package is then deployed to staging and production, never rebuilt.",
    whyItExists: "Rebuilding for each environment can produce slightly different code. Building once means what you tested is exactly what runs in production.",
    analogy: "Baking one cake and carrying the same cake from the tasting table to the party.",
    connects: { from: ["ci-test", "ci-secrets", "ci-cache"], to: ["ci-e2e", "artifact-registry"] },
    config: { format: "code", lang: "dockerfile", title: "Dockerfile: multi-stage build",
      value: "FROM node:22-slim AS build\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nRUN npm run build && npm prune --omit=dev   # runtime gets production deps only\n\nFROM node:22-slim\nWORKDIR /app\nENV NODE_ENV=production\nCOPY --from=build /app/dist ./dist\nCOPY --from=build /app/node_modules ./node_modules\nUSER node\nCMD [\"node\", \"dist/server.js\"]" },
    gotchas: [
      "Baking environment-specific settings (API URLs, keys) into the image forces a rebuild per environment. Read them at start-up instead.",
      "Floating base image tags (node:latest) make builds unreproducible. Pin a version, and let the dependency bot update it.",
      "Out-of-memory during the build fails with exit code 137. Give the runner more memory or split the build."
    ],
    standard: { name: "OCI image format; tool family (Docker, BuildKit, Buildpacks, Bazel)", note: "OCI images run on any container platform: ECS, Kubernetes, Cloud Run." }
  },
  "ci-cache": {
    id: "ci-cache", tab: "delivery", layer: "dl-ci", kind: "component", inPath: false, pathNote: "speeds up every job",
    name: "Build and dependency cache", short: "CI cache", icon: "⚡",
    plainEnglish: "Saves downloaded dependencies and build outputs between CI runs, so a run only redoes work for the files that changed.",
    whyItExists: "Installing packages and rebuilding unchanged code on every run wastes minutes and money. A fast pipeline is what keeps people merging small changes often.",
    analogy: "Keeping your tools on the workbench instead of fetching them from the shed every morning.",
    connects: { from: [], to: ["ci-build", "ci-test"] },
    config: { format: "code", lang: "yaml", title: "Cache keyed on the lockfile",
      value: "- uses: actions/cache@v4\n  with:\n    path: ~/.npm\n    key: npm-${{ runner.os }}-${{ hashFiles('package-lock.json') }}\n    restore-keys: npm-${{ runner.os }}-" },
    gotchas: [
      "A cache key that never changes serves stale dependencies. Key on the lockfile hash.",
      "A shared remote build cache (Turborepo, Nx, Bazel) written by untrusted pull requests can poison builds on main. Let only trusted branches write to it. GitHub Actions already scopes caches by branch; the risk there is pull_request_target workflows.",
      "Hosts evict old caches when you exceed the size limit, so a run can suddenly be slow again."
    ],
    standard: { name: "Tool family (actions/cache, Turborepo and Nx remote caching, Bazel remote cache)", note: "Every CI system offers caching; monorepo tools add caching of task outputs." }
  },
  "ci-e2e": {
    id: "ci-e2e", tab: "delivery", layer: "dl-ci", kind: "component",
    name: "End-to-end tests", short: "E2E tests", icon: "🎭",
    plainEnglish: "Tests that drive a real browser through the app like a user would: sign in, add to cart, pay. They run against a deployed copy of the pull request.",
    whyItExists: "Unit tests check pieces; end-to-end tests check that the pieces work together, including the network, the database and the page in a real browser.",
    analogy: "A dress rehearsal with the full cast, lights and costumes.",
    connects: { from: ["ci-build", "preview-env"], to: ["merge-queue"] },
    config: { format: "code", lang: "ts", title: "Playwright test",
      value: "import { test, expect } from \"@playwright/test\";\n\ntest(\"guest can check out\", async ({ page }) => {\n  await page.goto(process.env.PREVIEW_URL + \"/products/mug\");\n  await page.getByRole(\"button\", { name: \"Add to cart\" }).click();\n  await page.getByRole(\"link\", { name: \"Checkout\" }).click();\n  await expect(page.getByRole(\"heading\", { name: \"Payment\" })).toBeVisible();\n});" },
    gotchas: [
      "They are the slowest and flakiest tests. Keep a small set covering the critical journeys and push the rest down to unit tests.",
      "Fixed sleeps cause random timeouts. Wait for elements and network responses instead.",
      "Tests that share one database step on each other's data. Give each run its own seeded data."
    ],
    standard: { name: "Tool family (Playwright, Cypress, WebDriver BiDi)", note: "WebDriver BiDi is the W3C protocol for browser automation; Playwright and Cypress are the common test tools." }
  },
  "preview-env": {
    id: "preview-env", tab: "delivery", layer: "dl-ci", kind: "component", inPath: false, pathNote: "a copy per pull request",
    name: "Preview environment", short: "Preview env", icon: "🔭",
    plainEnglish: "A temporary copy of the app deployed for each pull request, with its own link. Reviewers and end-to-end tests use it, and it is deleted when the pull request closes.",
    whyItExists: "Reading a diff does not show how a change looks or behaves. A live link lets designers, product managers and tests try it before it merges.",
    analogy: "A show home buyers can walk through before the real house is built.",
    connects: { from: ["ci-build"], to: ["ci-e2e"] },
    config: { format: "code", lang: "yaml", title: "Deploy and tear down per pull request",
      value: "on:\n  pull_request:\n    types: [opened, synchronize, closed]\njobs:\n  preview:\n    if: github.event.action != 'closed'\n    steps:\n      - run: ./deploy.sh preview-pr-${{ github.event.number }}\n  cleanup:\n    if: github.event.action == 'closed'\n    steps:\n      - run: ./destroy.sh preview-pr-${{ github.event.number }}" },
    gotchas: [
      "Forgotten preview environments keep running and keep costing money. Delete on close and expire after a few days.",
      "Pointing previews at the production database is dangerous. Use seeded or anonymised data.",
      "Preview links are often public. Protect them, or anyone can see unreleased features."
    ],
    standard: { name: "Platform feature (Vercel and Netlify previews, GitLab review apps, Kubernetes namespaces)", note: "Built into frontend hosts; for your own backend you script it with infrastructure as code." }
  }
});
