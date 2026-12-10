/* Structure for the Delivery tab: one code change travelling from a laptop to production.
   Layers, pickers, toggles, widgets, the delivery flow and rules. Node content lives in js/catalog/content/dl-*.js.
   The "request" is the change moving forward; its return lane is feedback to the developer.
   Pills are check results ("✓ pass", "✗ fail") instead of HTTP codes. */
(function (C) {
  "use strict";

  C.addLayers([
    { id: "dl-code", tab: "delivery", title: "Write and commit",
      blurb: "Every change starts on a laptop: a branch, a few commits, and quick checks that run before anything leaves your machine.",
      pickers: ["change"],
      rows: [
        { nodes: ["change-feature", "change-hotfix", "change-deps"] },
        { spine: "local-checks", left: ["conventional-commits"] }
      ] },
    { id: "dl-branching", tab: "delivery", title: "Branches and pull requests",
      blurb: "How work gets from your branch into the shared main branch: the branching strategy, code review and the rules that protect main.",
      pickers: ["git-strategy"], widgets: ["git-graph"],
      rows: [
        { spine: "slot:git-strategy" },
        { spine: "pull-request", left: ["codeowners"], right: ["branch-protection"] },
        { spine: "merge-queue" }
      ] },
    { id: "dl-ci", tab: "delivery", title: "Continuous integration",
      blurb: "Automated jobs that run on every pull request. Independent jobs run side by side, then one build makes the artifact every environment will use.",
      rows: [
        { pair: ["ci-lint", "ci-security"] },
        { pair: ["ci-test", "ci-secrets"] },
        { spine: "ci-build", left: ["ci-cache"] },
        { spine: "ci-e2e", right: ["preview-env"] }
      ] },
    { id: "dl-release", tab: "delivery", title: "Versioning and release",
      blurb: "Turning merged commits into a numbered release: the version, the changelog, and a signed artifact stored in a registry.",
      pickers: ["versioning"], widgets: ["changeset-calc"],
      rows: [
        { spine: "slot:versioning", left: ["semver"], right: ["changelog"] },
        { spine: "artifact-registry", left: ["artifact-signing"] }
      ] },
    { id: "dl-deploy", tab: "delivery", title: "Deploy",
      blurb: "Moving the artifact into running environments: staging first, then production, with a strategy that limits the damage if the new version is bad.",
      pickers: ["delivery-mode", "deploy-strategy"], widgets: ["rollout-sim"],
      rows: [
        { spine: "slot:delivery-mode", right: ["iac"] },
        { spine: "env-staging" },
        { spine: "slot:deploy-strategy", left: ["canary-analysis"], right: ["auto-rollback"] },
        { spine: "env-production", right: ["db-migrations"] }
      ] },
    { id: "dl-progressive", tab: "delivery", title: "Progressive delivery",
      blurb: "Deploying is not releasing: the code can sit in production switched off, then reach users a slice at a time.",
      widgets: ["flag-targeting"],
      rows: [
        { spine: "flag-rollout", left: ["dark-launch"] }
      ] },
    { id: "dl-operate", tab: "delivery", title: "Observe and respond",
      blurb: "After the release: watch what users experience, page someone when it breaks, and learn from every incident.",
      rows: [
        { spine: "observability", left: ["slo-error-budget"] },
        { spine: "incident-response", right: ["postmortem"] },
        { left: ["flag-cleanup"] }
      ] },
    { id: "dl-rail", tab: "delivery", rail: true, title: "Cross-cutting",
      blurb: "Measured and enforced across the whole pipeline.",
      rows: [{ nodes: ["dora-metrics", "supply-chain", "ci-oidc", "platform-engineering"] }] }
  ]);

  C.addPickers({
    change: { id: "change", tab: "delivery", layer: "dl-code", label: "Change",
      options: ["change-feature", "change-hotfix", "change-deps"], default: "change-feature", display: "segmented" },
    "git-strategy": { id: "git-strategy", tab: "delivery", layer: "dl-branching", label: "Branching strategy",
      options: ["git-trunk", "git-github-flow", "git-gitflow"], default: "git-github-flow", display: "cards" },
    versioning: { id: "versioning", tab: "delivery", layer: "dl-release", label: "Versioning",
      options: ["ver-changesets", "ver-semantic-release", "ver-manual"], default: "ver-changesets", display: "cards" },
    "delivery-mode": { id: "delivery-mode", tab: "delivery", layer: "dl-deploy", label: "How deploys happen",
      options: ["deploy-push", "deploy-gitops"], default: "deploy-push", display: "cards" },
    "deploy-strategy": { id: "deploy-strategy", tab: "delivery", layer: "dl-deploy", label: "Deployment strategy",
      options: ["deploy-rolling", "deploy-bluegreen", "deploy-canary"], default: "deploy-canary", display: "cards" }
  });

  C.addToggles({
    "merge-queue": { id: "merge-queue", node: "merge-queue", label: "Merge queue", default: true },
    "flag-rollout": { id: "flag-rollout", node: "flag-rollout", label: "Feature flags", default: true }
  });

  C.addWidgets({
    "git-graph": { id: "git-graph", tab: "delivery", layer: "dl-branching", title: "Branching strategies side by side",
      intro: "The same two features and one hotfix, drawn as commit graphs. Compare how long work stays away from main." },
    "changeset-calc": { id: "changeset-calc", tab: "delivery", layer: "dl-release", title: "Changesets: from notes to version numbers",
      intro: "Tick the changes merged since the last release. The highest bump per package wins, and the changelog is written for you." },
    "rollout-sim": { id: "rollout-sim", tab: "delivery", layer: "dl-deploy", title: "Rollout simulator: rolling, blue/green and canary",
      intro: "Ship a good or a bad version and watch how much traffic each strategy exposes before the problem is caught (illustrative numbers)." },
    "flag-targeting": { id: "flag-targeting", tab: "delivery", layer: "dl-progressive", title: "Feature flag targeting",
      intro: "Decide who sees the new checkout. Each user lands in a stable bucket, so raising the percentage only ever adds people." }
  });

  var DEV_FEEDBACK = "result posted back to the developer";

  C.addFlows({
    delivery: {
      id: "delivery", tab: "delivery",
      origin: "slot:change", okStatus: "✓ live: the change reaches users",
      scenarios: [
        { id: "ship", label: "Everything passes: released", status: "✓ live: the change reaches users", statusKind: "ok" },
        { id: "review-changes", label: "Reviewer requests changes", turnAt: "stop", status: "✗ changes requested: back to the author", statusKind: "err" },
        { id: "ci-fail", label: "A unit test fails in CI", turnAt: "stop", status: "✗ fail: a unit test broke, merging is blocked", statusKind: "err" },
        { id: "deploy-rollback", label: "Bad version: automatic rollback", turnAt: "stop", status: "✗ rollback: error rate over the limit, previous version restored", statusKind: "err" },
        { id: "kill-switch", label: "Feature misbehaves: flag turned off", turnAt: "stop", status: "✓ kill switch: feature off in seconds, no redeploy", statusKind: "ok",
          when: { change: ["change-feature"], on: ["flag-rollout"] } }
      ],
      segments: [
        { id: "request", kind: "request", type: "request", stops: [
          { stop: "slot:change", label: "commits on a short-lived branch",
            variants: [
              { when: { change: ["change-hotfix"] }, label: "a one-line fix for a production bug" },
              { when: { change: ["change-deps"] }, label: "a bot bumps a library version" }
            ] },
          { stop: "local-checks", label: "hooks lint and test the changed files", returnLabel: DEV_FEEDBACK,
            statuses: { ok: ["✓ pass: hooks clean"], err: ["✗ fail: lint error blocks the commit"] },
            unless: { change: ["change-deps"] } },
          { stop: "slot:git-strategy", label: "branch pushed",
            variants: [
              { when: { "git-strategy": ["git-gitflow"], change: ["change-hotfix"] }, label: "hotfix branch off main, merged into main and develop" },
              { when: { "git-strategy": ["git-trunk"] }, label: "tiny branch, merged to main within a day" },
              { when: { "git-strategy": ["git-github-flow"] }, label: "feature branch off main" },
              { when: { "git-strategy": ["git-gitflow"] }, label: "feature branch off develop" }
            ] },
          { stop: "pull-request", label: "pull request opened, owners asked to review", returnLabel: "checks and review comments appear on the PR",
            turnFor: ["review-changes"],
            statuses: { ok: ["✓ approved"], err: ["✗ changes requested"] },
            variants: [{ when: { change: ["change-deps"] }, label: "bot opens the PR; patch updates may auto-merge after CI" }] },
          { fork: [
            [{ stop: "ci-lint", label: "lint and type check", statuses: { err: ["✗ fail: type error"] } },
              { stop: "ci-test", label: "unit tests", turnFor: ["ci-fail"], statuses: { ok: ["✓ pass: 1,284 tests"], err: ["✗ fail: test failed"] } }],
            [{ stop: "ci-security", label: "dependency and code scan", statuses: { err: ["✗ fail: critical vulnerability"] } },
              { stop: "ci-secrets", label: "secret scan", statuses: { err: ["✗ fail: secret detected"] } }]
          ] },
          { stop: "ci-build", label: "build once: this exact artifact goes to every environment",
            statuses: { ok: ["✓ pass: artifact built"], err: ["✗ fail: build error"] } },
          { stop: "ci-e2e", label: "end-to-end tests against the preview environment",
            statuses: { err: ["✗ fail: end-to-end regression"] } },
          { stop: "merge-queue", label: "re-tested on top of the latest main, then merged",
            statuses: { err: ["✗ fail: breaks when combined with main"] } },
          { stop: "slot:versioning", label: "version bumped, changelog written",
            statuses: { ok: ["✓ v2.4.0 tagged"] },
            variants: [
              { when: { change: ["change-hotfix"] }, label: "patch release: v2.3.1", statuses: { ok: ["✓ v2.3.1 tagged"] } },
              { when: { change: ["change-deps"] }, label: "patch release for the dependency bump: v2.3.1", statuses: { ok: ["✓ v2.3.1 tagged"] } },
              { when: { versioning: ["ver-changesets"] }, label: "changeset files decide the bump; a Version Packages PR publishes" },
              { when: { versioning: ["ver-semantic-release"] }, label: "commit messages decide the bump; tagged and published automatically" },
              { when: { versioning: ["ver-manual"] }, label: "a person picks the version and writes the release notes" }
            ] },
          { stop: "artifact-registry", label: "image pushed, signed, SBOM attached", statuses: { ok: ["✓ pushed: immutable digest"] } },
          { stop: "slot:delivery-mode", label: "CI runs the deploy",
            variants: [
              { when: { "delivery-mode": ["deploy-push"] }, label: "CI assumes a short-lived cloud role and deploys" },
              { when: { "delivery-mode": ["deploy-gitops"] }, label: "CI commits the new version to the config repo; Argo CD pulls it" }
            ] },
          { stop: "env-staging", label: "deployed to staging, smoke tests run", returnLabel: DEV_FEEDBACK,
            statuses: { ok: ["✓ pass: smoke tests"], err: ["✗ fail: smoke test"] } },
          { stop: "slot:deploy-strategy", label: "new version rolls out", turnFor: ["deploy-rollback"],
            statuses: { ok: ["✓ healthy"], err: ["✗ rollback: error rate over limit"] },
            variants: [
              { when: { "deploy-strategy": ["deploy-rolling"] }, label: "servers replaced a batch at a time" },
              { when: { "deploy-strategy": ["deploy-bluegreen"] }, label: "green stack warmed up, then all traffic switches" },
              { when: { "deploy-strategy": ["deploy-canary"] }, label: "5% of traffic first, compared with the old version" }
            ] },
          { stop: "env-production", label: "running in production", returnLabel: "deploy notification in the team channel",
            statuses: { ok: ["✓ live"] } },
          { stop: "flag-rollout", label: "flag on for staff, then 10%, then everyone", turnFor: ["kill-switch"],
            statuses: { ok: ["✓ released"], err: ["✗ flag off: kill switch"] },
            when: { change: ["change-feature"] } }
        ] },
        { id: "version-pr", kind: "build", type: "loop", when: { versioning: ["ver-changesets"] }, scenarios: ["ship", "deploy-rollback", "kill-switch"],
          stops: [{ stop: "slot:versioning" }, { stop: "pull-request" }],
          label: "bot opens a \"Version Packages\" PR; merging it publishes" },
        { id: "iac", kind: "build", type: "loop", scenarios: ["ship", "deploy-rollback", "kill-switch"],
          stops: [{ stop: "slot:delivery-mode" }, { stop: "iac" }],
          label: "infrastructure changes planned and applied from code" },
        { id: "observe", kind: "event", type: "oneway", scenarios: ["ship", "deploy-rollback", "kill-switch"],
          stops: [{ stop: "env-production" }, { stop: "observability" }, { stop: "incident-response" }],
          label: "error rate and latency feed the dashboards; a breached SLO pages on-call" }
      ]
    }
  });

  C.addRules([
    { id: "gitflow-cd", tab: "delivery", level: "warn", when: { "git-strategy": ["git-gitflow"] }, layers: ["dl-branching"],
      text: "GitFlow's long-lived develop and release branches suit software shipped in versions, like apps and libraries. Teams deploying a web service several times a day usually find trunk-based development or GitHub flow faster." },
    { id: "trunk-flags", tab: "delivery", level: "info", when: { "git-strategy": ["git-trunk"], off: ["flag-rollout"] }, layers: ["dl-branching", "dl-progressive"],
      text: "Trunk-based development merges unfinished work every day. Without feature flags, half-built features reach users as soon as main is deployed." },
    { id: "no-flags-release", tab: "delivery", level: "info", when: { off: ["flag-rollout"] }, layers: ["dl-progressive"],
      text: "With flags off, deploying and releasing are the same moment: every user gets the change as soon as it is in production, and undoing it means another deploy." },
    { id: "push-creds", tab: "delivery", level: "warn", when: { "delivery-mode": ["deploy-push"] }, layers: ["dl-deploy"],
      text: "CI can change production. Give it short-lived credentials through OIDC, limit which branches may deploy, and never store long-lived cloud keys as CI secrets." },
    { id: "canary-metrics", tab: "delivery", level: "info", when: { "deploy-strategy": ["deploy-canary"] }, layers: ["dl-deploy"],
      text: "A canary only helps if you compare it with something. Decide the error-rate and latency limits before the rollout, and make the rollback automatic." },
    { id: "bluegreen-db", tab: "delivery", level: "warn", when: { "deploy-strategy": ["deploy-bluegreen"] }, layers: ["dl-deploy"],
      text: "Blue and green share one database. Every schema change must work with both the old and the new code: add first, switch, then remove later (expand and contract)." },
    { id: "semrel-commits", tab: "delivery", level: "info", when: { versioning: ["ver-semantic-release"] }, layers: ["dl-release", "dl-code"],
      text: "semantic-release reads commit messages to choose the version, so a mistyped prefix ships the wrong number. Enforce Conventional Commits with a commit-msg hook and squash-merge titles." },
    { id: "no-merge-queue", tab: "delivery", level: "info", when: { off: ["merge-queue"] }, layers: ["dl-branching"],
      text: "Without a merge queue, two pull requests can each pass CI and still break main together. Busy repositories need it most." },
    { id: "deps-automerge", tab: "delivery", level: "warn", when: { change: ["change-deps"] }, layers: ["dl-code", "dl-branching"],
      text: "Let the bot auto-merge patch updates that pass CI, group minor ones, and review major versions by hand: their changelogs list breaking changes." },
    { id: "hotfix-gitflow", tab: "delivery", level: "info", when: { change: ["change-hotfix"], "git-strategy": ["git-gitflow"] }, layers: ["dl-branching"],
      text: "A GitFlow hotfix branches from main and must be merged back into both main and develop, or the next release brings the bug back." }
  ]);
})(window.CATALOG);
