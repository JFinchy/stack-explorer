/* Delivery tab content: Versioning and release, Deploy. */
CATALOG.addNodes({
  // ---------------------------------------------------------------- Versioning and release
  "ver-changesets": {
    id: "ver-changesets", tab: "delivery", layer: "dl-release", kind: "component",
    name: "Changesets", short: "Changesets", icon: "🦋",
    plainEnglish: "Each pull request adds a small file saying which packages changed, how big the change is (patch, minor or major) and a one-line note. A bot turns those files into versions and changelogs.",
    whyItExists: "In a monorepo with many packages, someone has to decide each package's next version. Changesets captures that decision when the change is made, by the person who knows it best.",
    analogy: "Leaving a sticky note on each box saying what changed, so whoever ships the order just reads the notes.",
    connects: { from: ["merge-queue"], to: ["changelog", "artifact-registry", "pull-request"] },
    config: { format: "code", lang: "markdown", title: ".changeset/brave-owls-sing.md",
      value: "---\n\"@acme/checkout\": minor\n\"@acme/ui\": patch\n---\n\nAdd saved cards to checkout; fix button focus ring in the UI kit." },
    gotchas: [
      "A pull request without a changeset releases nothing. The changeset bot comments on pull requests that are missing one.",
      "Packages that depend on a bumped package may need a bump too; Changesets handles internal dependents, but check the config.",
      "Publishing fails with 401 or 403 from the registry when the CI token has expired or lacks publish rights."
    ],
    option: { summary: "Developers write a small release note per pull request; a bot opens a Version Packages pull request that publishes.",
      pros: ["Built for monorepos", "Human-written changelogs", "Version decided by the author"],
      cons: ["One more file per pull request", "Mostly the JavaScript ecosystem"],
      bestFor: "JavaScript and TypeScript monorepos publishing several packages." },
    extras: { calc: {
      packages: [{ name: "@acme/checkout", version: "2.3.0" }, { name: "@acme/ui", version: "1.8.2" }, { name: "@acme/api-client", version: "0.9.4" }],
      changes: [
        { id: "c1", pkg: "@acme/checkout", bump: "minor", summary: "Add saved cards" },
        { id: "c2", pkg: "@acme/ui", bump: "patch", summary: "Fix button focus ring" },
        { id: "c3", pkg: "@acme/checkout", bump: "patch", summary: "Round tax to two decimals" },
        { id: "c4", pkg: "@acme/api-client", bump: "major", summary: "Remove the deprecated v1 orders call" },
        { id: "c5", pkg: "@acme/ui", bump: "minor", summary: "Add a Toast component" }
      ] } },
    standard: { name: "Tool (@changesets/cli, changesets GitHub Action)", note: "An open-source tool from the JavaScript ecosystem; versions follow Semantic Versioning." }
  },
  "ver-semantic-release": {
    id: "ver-semantic-release", tab: "delivery", layer: "dl-release", kind: "component",
    name: "semantic-release", short: "semantic-rel.", icon: "🏷️",
    plainEnglish: "Reads the commit messages since the last release and picks the next version automatically: a fix means a patch, a feat means a minor version, a breaking change a major one.",
    whyItExists: "Choosing version numbers and writing release notes by hand is slow and inconsistent. If every commit follows a format, the whole release can happen on merge with no human step.",
    analogy: "A cashier that totals your basket by scanning each label instead of asking you the price.",
    connects: { from: ["merge-queue", "conventional-commits"], to: ["changelog", "artifact-registry"] },
    config: { format: "json", title: ".releaserc.json",
      value: { branches: ["main"], plugins: ["@semantic-release/commit-analyzer", "@semantic-release/release-notes-generator", "@semantic-release/changelog", "@semantic-release/npm", "@semantic-release/git", "@semantic-release/github"] } },
    gotchas: [
      "It is only as accurate as the commit messages. One wrongly typed commit releases the wrong version.",
      "It needs the full Git history and tags; a shallow clone (fetch-depth: 1) makes it think nothing was released before.",
      "A release job without permission to push tags fails with 403 at the very end, after the version was calculated."
    ],
    option: { summary: "Versions and release notes computed from Conventional Commit messages on every merge.",
      pros: ["Fully automatic", "No extra files", "Works in many languages"],
      cons: ["Depends on perfect commit messages", "Release notes read like commit logs"],
      bestFor: "Single-package libraries and services with disciplined commit messages." },
    standard: { name: "Tool (semantic-release) and Conventional Commits", note: "Open source; similar tools include release-please from Google." }
  },
  "ver-manual": {
    id: "ver-manual", tab: "delivery", layer: "dl-release", kind: "component",
    name: "Manual tags or date versions", short: "Manual tag", icon: "✍️",
    plainEnglish: "A person picks the version, writes the release notes and pushes a Git tag. Some teams use the date as the version, such as 2026.12.1.",
    whyItExists: "Many apps are never installed by anyone else, so a version number is just a label. A tag per deploy, or a date, is enough to know what is running.",
    analogy: "Writing the date on a jar of jam instead of numbering every batch.",
    connects: { from: ["merge-queue"], to: ["changelog", "artifact-registry"] },
    config: { format: "code", lang: "bash", title: "Tag a release by hand",
      value: "git switch main && git pull\ngit tag -a v2.4.0 -m \"Saved cards, faster search\"\ngit push origin v2.4.0\ngh release create v2.4.0 --generate-notes" },
    gotchas: [
      "Manual steps get skipped when people are busy, and nobody knows which version is in production.",
      "Tagging a commit that did not pass CI releases untested code. Only tag commits on main that are green.",
      "Date versions do not signal breaking changes, so they suit apps, not libraries other people depend on."
    ],
    option: { summary: "A person tags releases, or the date is the version.",
      pros: ["No tooling", "Fine for internal apps"],
      cons: ["Easy to forget", "No signal for breaking changes", "Notes depend on someone writing them"],
      bestFor: "Internal web apps and services that nobody installs as a dependency." },
    standard: { name: "Practice (Git tags, CalVer)", note: "Calendar Versioning (calver.org) is a documented convention; Git tags are built in." }
  },
  "semver": {
    id: "semver", tab: "delivery", layer: "dl-release", kind: "pattern", inPath: false, pathNote: "what the numbers mean",
    name: "Semantic Versioning", short: "SemVer", icon: "🔢",
    plainEnglish: "Version numbers in three parts, MAJOR.MINOR.PATCH. Breaking changes raise the first number, new features the second, fixes the third.",
    whyItExists: "People who depend on your package need to know whether an upgrade is safe. The number itself tells them: 2.4.1 to 2.5.0 should be safe, 3.0.0 might break their code.",
    analogy: "A traffic light for upgrades: patch is green, minor is green with care, major is stop and read.",
    connects: { from: [], to: ["ver-changesets", "ver-semantic-release"] },
    config: { format: "code", lang: "text", title: "How version ranges read it (npm)",
      value: "^2.4.1  allows 2.4.1 up to, not including, 3.0.0\n~2.4.1  allows 2.4.1 up to, not including, 2.5.0\n2.4.1   exactly 2.4.1\n\n0.x is special: ^0.9.4 allows only 0.9.x, because\nbefore 1.0.0 anything may change" },
    gotchas: [
      "Before 1.0.0 the rules are loose: any minor bump may break things.",
      "A breaking change released as a minor version breaks every user on a caret range at their next install.",
      "Removing support for an old runtime (such as an old Node version) is a breaking change too."
    ],
    standard: { name: "Semantic Versioning 2.0.0 (semver.org)", note: "A widely used specification; npm, Cargo and many package managers interpret ranges by it." }
  },
  "changelog": {
    id: "changelog", tab: "delivery", layer: "dl-release", kind: "component", inPath: false, pathNote: "release notes",
    name: "Changelog and release notes", short: "Changelog", icon: "📜",
    plainEnglish: "A running list of what changed in each version, written for the people who use your software rather than for the people who wrote it.",
    whyItExists: "Users and support teams need to know what changed, especially breaking changes and how to upgrade. Commit logs are too noisy for that.",
    analogy: "The \"what's new\" leaflet in the box, not the factory's production log.",
    connects: { from: ["ver-changesets", "ver-semantic-release", "ver-manual", "conventional-commits"], to: [] },
    config: { format: "code", lang: "markdown", title: "CHANGELOG.md",
      value: "## 2.4.0 - 2026-12-09\n\n### Added\n- Saved cards at checkout.\n\n### Fixed\n- Tax is rounded to two decimals.\n\n## 2.3.1 - 2026-12-02\n\n### Fixed\n- Empty carts no longer show NaN as the total." },
    gotchas: [
      "Generated changelogs full of \"chore: bump deps\" get ignored. Group entries and hide internal changes.",
      "A breaking change needs an upgrade note, not just a line saying it changed.",
      "Release notes that ship after the release leave support guessing for a day."
    ],
    standard: { name: "Keep a Changelog 1.1.0 (keepachangelog.com)", note: "A popular convention for sections such as Added, Changed and Fixed; not a formal standard." }
  },
  "artifact-registry": {
    id: "artifact-registry", tab: "delivery", layer: "dl-release", kind: "component",
    name: "Artifact registry", short: "Registry", icon: "📦",
    plainEnglish: "A storage service for built packages and container images, each with a version and a unique fingerprint. Deploys pull from here, never from a laptop.",
    whyItExists: "Deployments need one trusted place that holds every released version, so any environment can run exactly what was tested and you can roll back to any earlier version.",
    analogy: "A warehouse where every finished product sits on a numbered shelf, ready to ship again.",
    connects: { from: ["ci-build", "ver-changesets", "ver-semantic-release", "ver-manual", "artifact-signing"], to: ["deploy-push", "deploy-gitops"] },
    config: { format: "code", lang: "bash", title: "Push an image by tag, deploy it by digest",
      value: "IMAGE=123456789012.dkr.ecr.us-east-1.amazonaws.com/checkout\ndocker push $IMAGE:2.4.0\n# deploy the immutable digest, not the tag\ndocker inspect --format='{{index .RepoDigests 0}}' $IMAGE:2.4.0\n# -> ...checkout@sha256:9f86d08..." },
    gotchas: [
      "Mutable tags such as latest can point to a different image tomorrow. Turn on tag immutability and deploy by digest.",
      "Pull failures (\"manifest unknown\", or 403 from the registry) stop a deploy midway. Check the image exists before you start rolling.",
      "Old images pile up and cost money. Add lifecycle rules, but keep enough versions to roll back."
    ],
    standard: { name: "OCI Distribution spec; services (Amazon ECR, GitHub Container Registry, Google Artifact Registry, npm)", note: "Container registries share the OCI Distribution API; package registries such as npm and PyPI have their own." }
  },
  "artifact-signing": {
    id: "artifact-signing", tab: "delivery", layer: "dl-release", kind: "pattern", inPath: false, pathNote: "proves where it came from",
    name: "Signing, SBOM and provenance", short: "Sign + SBOM", icon: "🔏",
    plainEnglish: "Each artifact gets a signature, a list of everything inside it (an SBOM) and a record of how and where it was built. Deploys can refuse anything unsigned.",
    whyItExists: "Attackers increasingly target build pipelines and registries instead of apps. A signature and build record prove the image came from your CI, unchanged.",
    analogy: "A tamper-evident seal and an ingredients list on a food package.",
    connects: { from: ["ci-build"], to: ["artifact-registry", "supply-chain"] },
    config: { format: "code", lang: "yaml", title: "Build provenance attestation (GitHub Actions)",
      value: "permissions:\n  id-token: write        # keyless signing via OIDC\n  attestations: write\n  packages: write\nsteps:\n  - uses: actions/attest-build-provenance@v2\n    with:\n      subject-name: ghcr.io/acme/checkout\n      subject-digest: ${{ steps.push.outputs.digest }}\n      push-to-registry: true" },
    gotchas: [
      "Signing without verifying at deploy time protects nothing. Enforce it with an admission policy or a deploy check.",
      "An SBOM generated from the source can differ from what is in the image. Generate it from the built artifact.",
      "Keyless signing needs the id-token: write permission; without it the step fails with \"Unable to get ACTIONS_ID_TOKEN_REQUEST_URL env variable\"."
    ],
    standard: { name: "SLSA, Sigstore (cosign), SPDX and CycloneDX SBOMs, in-toto attestations", note: "Open standards from the OpenSSF and Linux Foundation communities; registries store signatures beside images." }
  },

  // ---------------------------------------------------------------- Deploy
  "deploy-push": {
    id: "deploy-push", tab: "delivery", layer: "dl-deploy", kind: "component",
    name: "CI pushes the deploy", short: "CI deploys", icon: "📤",
    plainEnglish: "After the build, a CI job calls the cloud's API to roll out the new version. The pipeline itself makes the change in production.",
    whyItExists: "It is the simplest path: one pipeline from commit to production, easy to follow in one log.",
    analogy: "The baker drives the cake to the shop personally.",
    connects: { from: ["artifact-registry"], to: ["env-staging", "iac"] },
    config: { format: "code", lang: "yaml", title: "Deploy to ECS with short-lived credentials",
      value: "deploy:\n  needs: build\n  environment: production        # required reviewers, branch rules\n  permissions: { id-token: write, contents: read }\n  steps:\n    - uses: aws-actions/configure-aws-credentials@v4\n      with:\n        role-to-assume: arn:aws:iam::123456789012:role/deploy-checkout\n        aws-region: us-east-1\n    # a new task definition revision pinned to the image digest, not a mutable tag\n    - id: render\n      uses: aws-actions/amazon-ecs-render-task-definition@v1\n      with:\n        task-definition: deploy/task-definition.json\n        container-name: checkout\n        image: ghcr.io/acme/checkout@${{ needs.build.outputs.digest }}\n    - uses: aws-actions/amazon-ecs-deploy-task-definition@v2\n      with:\n        task-definition: ${{ steps.render.outputs.task-definition }}\n        cluster: prod\n        service: checkout\n        wait-for-service-stability: true" },
    gotchas: [
      "CI now holds the keys to production. Use OIDC roles scoped to one service, and environment protection rules.",
      "If someone changes production by hand, CI does not notice; the next deploy may undo or clash with it.",
      "A cancelled CI run can leave a deploy half done. Make deploy steps safe to re-run."
    ],
    option: { summary: "The CI pipeline calls the cloud API to deploy.",
      pros: ["Simple, one pipeline", "Works for any target"],
      cons: ["CI needs production credentials", "Manual changes drift unnoticed"],
      bestFor: "Serverless apps, ECS services and smaller teams." },
    standard: { name: "Practice; tools (GitHub Actions, GitLab CI, CircleCI, AWS CodePipeline)", note: "Any CI system can run deploy steps; cloud providers publish official actions." }
  },
  "deploy-gitops": {
    id: "deploy-gitops", tab: "delivery", layer: "dl-deploy", kind: "component",
    name: "GitOps (pull-based deploys)", short: "GitOps", icon: "🐙",
    plainEnglish: "The desired state of every environment lives in a Git repository. An agent inside the cluster, such as Argo CD, notices a change in that repository and pulls it in.",
    whyItExists: "CI no longer needs credentials to production, every change to an environment is a reviewed commit, and the agent keeps fixing drift back to what Git says.",
    analogy: "A thermostat: you set the temperature you want, and it keeps adjusting the room to match.",
    connects: { from: ["artifact-registry"], to: ["env-staging", "iac"] },
    config: { format: "code", lang: "yaml", title: "Argo CD Application",
      value: "apiVersion: argoproj.io/v1alpha1\nkind: Application\nmetadata: { name: checkout-prod, namespace: argocd }\nspec:\n  project: default\n  source:\n    repoURL: https://github.com/acme/deploy-config\n    path: apps/checkout/prod\n    targetRevision: main\n  destination: { server: https://kubernetes.default.svc, namespace: checkout }\n  syncPolicy:\n    automated: { prune: true, selfHeal: true }" },
    gotchas: [
      "Secrets cannot sit in Git in plain text. Use sealed secrets or an external secrets operator.",
      "Rolling back means reverting a commit in the config repository; a manual change in the cluster is undone by self-heal.",
      "A sync that fails (an invalid manifest, a missing CRD) leaves the app OutOfSync until someone looks."
    ],
    option: { summary: "An in-cluster agent pulls the desired state from a Git repository.",
      pros: ["No production credentials in CI", "Every change is a commit", "Drift is corrected"],
      cons: ["Mostly Kubernetes", "Another system to run", "Secrets need extra tooling"],
      bestFor: "Kubernetes platforms with many services and environments." },
    standard: { name: "OpenGitOps principles; tools (Argo CD, Flux)", note: "Argo CD and Flux are CNCF graduated projects." }
  },
  "iac": {
    id: "iac", tab: "delivery", layer: "dl-deploy", kind: "component", inPath: false, pathNote: "infrastructure from code",
    name: "Infrastructure as code", short: "IaC", icon: "🏛️",
    plainEnglish: "Servers, databases, networks and permissions are described in code files and changed through pull requests, instead of by clicking in a console.",
    whyItExists: "Console clicks are not reviewed, not repeatable and not recorded. Code lets you review, test and recreate an environment exactly.",
    analogy: "A building's blueprints: you change the drawing first, then the builders follow it.",
    connects: { from: ["deploy-push", "deploy-gitops"], to: ["env-staging", "env-production"] },
    config: { format: "code", lang: "hcl", title: "Terraform or OpenTofu: plan in the PR, apply on merge",
      value: "resource \"aws_ecs_service\" \"checkout\" {\n  name            = \"checkout\"\n  cluster         = aws_ecs_cluster.prod.id\n  desired_count   = 4\n  deployment_circuit_breaker {\n    enable   = true\n    rollback = true\n  }\n}\n# PR:    tofu plan  -> posted as a comment\n# merge: tofu apply" },
    gotchas: [
      "Two applies at the same time corrupt the state file. Use remote state with locking.",
      "A plan that shows a resource being destroyed and recreated (a database!) must be stopped and read carefully.",
      "Changes made by hand in the console drift from the code; the next apply reverts them."
    ],
    standard: { name: "Tool family (Terraform, OpenTofu, AWS CDK, CloudFormation, Pulumi)", note: "Terraform moved to a source-available licence in 2023; OpenTofu is the open-source fork under the Linux Foundation." }
  },
  "env-staging": {
    id: "env-staging", tab: "delivery", layer: "dl-deploy", kind: "component",
    name: "Staging environment", short: "Staging", icon: "🎪",
    plainEnglish: "A copy of production with test data. Every release goes here first, and quick smoke tests check that the main pages and API calls work.",
    whyItExists: "Some problems only appear with real infrastructure: configuration, permissions, migrations. Staging finds them before customers do.",
    analogy: "A preview night in front of a small audience before the opening.",
    connects: { from: ["deploy-push", "deploy-gitops", "iac"], to: ["deploy-rolling", "deploy-bluegreen", "deploy-canary"] },
    config: { format: "code", lang: "bash", title: "Smoke test after deploy",
      value: "curl -fsS https://staging.example.com/healthz\ncurl -fsS https://staging.example.com/api/products?limit=1 | jq -e '.items | length == 1'\nnpx playwright test --grep @smoke" },
    gotchas: [
      "Staging that differs from production (smaller database, different settings) gives false confidence.",
      "A health check that only returns 200 without touching the database passes even when the app is broken.",
      "Shared staging becomes a queue when several teams need it. Preview environments take pressure off it."
    ],
    standard: { name: "Practice (environment promotion)", note: "Every platform supports multiple environments; GitHub and GitLab environments add approvals and protection rules." }
  },
  "deploy-rolling": {
    id: "deploy-rolling", tab: "delivery", layer: "dl-deploy", kind: "component",
    name: "Rolling deployment", short: "Rolling", icon: "🔄",
    plainEnglish: "Servers are replaced with the new version a batch at a time, until all of them run it. Old and new versions serve traffic side by side during the rollout.",
    whyItExists: "It needs no extra capacity and no special routing, which is why it is the default in Kubernetes and Amazon ECS.",
    analogy: "Replacing the tyres on a moving bus one at a time.",
    connects: { from: ["env-staging"], to: ["env-production", "auto-rollback"] },
    config: { format: "code", lang: "yaml", title: "Kubernetes rolling update",
      value: "spec:\n  replicas: 8\n  strategy:\n    type: RollingUpdate\n    rollingUpdate:\n      maxSurge: 25%        # extra pods allowed during the rollout\n      maxUnavailable: 0    # never drop below 8 ready pods\n  minReadySeconds: 30" },
    gotchas: [
      "Old and new versions run together, so the API and database must work with both during the rollout.",
      "Without a readiness probe, traffic reaches pods that are still starting and users see 502 or 503 errors.",
      "A bad version can reach half the fleet before anyone notices. Add automatic rollback on failed health checks."
    ],
    option: { summary: "Replace servers in batches until all run the new version.",
      pros: ["No extra capacity", "Built in to most platforms"],
      cons: ["Slow, partial rollback", "Mixed versions during rollout", "Bad version spreads before detection"],
      bestFor: "Low-risk changes and services with good health checks." },
    extras: { rollout: { label: "Rolling", steps: [10, 25, 50, 75, 100], detectStep: 2, rollbackSteps: 2, note: "Batches keep rolling until health checks fail, so a bad version reaches about half the servers before it is caught. Amazon ECS's deployment circuit breaker can then roll back by itself; a plain Kubernetes Deployment only stops, and someone runs kubectl rollout undo." } },
    standard: { name: "Platform feature (Kubernetes Deployments, Amazon ECS rolling updates, Cloud Run revisions)", note: "The default deployment type on most container platforms." }
  },
  "deploy-bluegreen": {
    id: "deploy-bluegreen", tab: "delivery", layer: "dl-deploy", kind: "component",
    name: "Blue/green deployment", short: "Blue/green", icon: "🔵",
    plainEnglish: "The new version (green) runs beside the old one (blue). When green looks healthy, all traffic switches at once. Rollback is switching back.",
    whyItExists: "Rollback is instant because the old version is still running, and users never see two versions mixed.",
    analogy: "Two stages in a theatre: the next scene is set up behind the curtain, then the audience is turned to face it.",
    connects: { from: ["env-staging"], to: ["env-production", "auto-rollback"] },
    config: { format: "code", lang: "yaml", title: "Switch traffic with weighted target groups (ALB)",
      value: "Listener rule, forward action:\n  TargetGroups:\n    - TargetGroupArn: arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/blue/EXAMPLE\n      Weight: 0\n    - TargetGroupArn: arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/green/EXAMPLE\n      Weight: 100" },
    gotchas: [
      "It needs double the capacity during the switch.",
      "Both versions share the database, so schema changes must work with blue and green (expand, then contract).",
      "Long-lived connections (WebSockets) stay on blue after the switch; drain them before shutting blue down, or users see disconnects."
    ],
    option: { summary: "Run the new version beside the old one, then switch all traffic at once.",
      pros: ["Instant rollback", "No mixed versions"],
      cons: ["Double capacity during the switch", "All users get a bad version at once"],
      bestFor: "Changes you want to switch atomically, with a fast way back." },
    extras: { rollout: { label: "Blue/green", steps: [0, 0, 100, 100, 100], detectStep: 2, rollbackSteps: 1, note: "Green warms up with no users, then takes 100% at once; switching back is instant, but everyone saw the bad version briefly." } },
    standard: { name: "Practice; platform features (Amazon ECS blue/green, AWS CodeDeploy, Argo Rollouts)", note: "Implemented by switching load balancer target groups, DNS weights or Kubernetes services." },
    review: ["Amazon ECS added built-in blue/green deployments in 2025 alongside CodeDeploy; check the current ECS console names before copying steps."]
  },
  "deploy-canary": {
    id: "deploy-canary", tab: "delivery", layer: "dl-deploy", kind: "component",
    name: "Canary deployment", short: "Canary", icon: "🐤",
    plainEnglish: "The new version gets a small slice of real traffic, such as 5%, while its error rate and latency are compared with the old version. It grows only while it stays healthy.",
    whyItExists: "Real traffic finds problems tests miss. Exposing only a small share limits how many users a bad release can hurt.",
    analogy: "Miners took a canary underground: if it struggled, they got out before the air hurt anyone else.",
    connects: { from: ["env-staging", "canary-analysis"], to: ["env-production", "auto-rollback"] },
    config: { format: "code", lang: "yaml", title: "Argo Rollouts canary steps",
      value: "strategy:\n  canary:\n    steps:\n      - setWeight: 5\n      - pause: { duration: 10m }\n      - analysis: { templates: [{ templateName: error-rate }] }\n      - setWeight: 25\n      - pause: { duration: 10m }\n      - setWeight: 100" },
    gotchas: [
      "With little traffic, 5% may be a handful of requests: too few to tell good from bad. Hold each step long enough to be meaningful.",
      "Sticky sessions or caches can send one user to both versions on alternate requests. Keep a user on one version.",
      "A canary that is checked by a person staring at a dashboard is slow and unreliable. Automate the comparison and the rollback."
    ],
    option: { summary: "Send a small share of traffic to the new version and grow it while metrics stay healthy.",
      pros: ["Smallest blast radius", "Tested with real traffic", "Automatic promotion"],
      cons: ["Needs good metrics", "Slower rollout", "Mixed versions for a while"],
      bestFor: "High-traffic services where a bad release is costly." },
    extras: { rollout: { label: "Canary", steps: [5, 5, 25, 50, 100], detectStep: 1, rollbackSteps: 1, note: "Only 5% of traffic sees the bad version, and automated analysis rolls it back before the next step." } },
    standard: { name: "Practice; tools (Argo Rollouts, Flagger, AWS CodeDeploy canary configs, Lambda alias weights)", note: "Traffic splitting comes from the load balancer, service mesh or platform." }
  },
  "canary-analysis": {
    id: "canary-analysis", tab: "delivery", layer: "dl-deploy", kind: "pattern", inPath: false, pathNote: "decides to continue or stop",
    name: "Automated canary analysis", short: "Canary check", icon: "📊",
    plainEnglish: "A job that compares the new version's error rate and latency with the old version during a rollout, and says continue or stop.",
    whyItExists: "People watching dashboards miss things and react slowly. A written threshold makes the decision consistent and fast.",
    analogy: "A referee with clear rules rather than a crowd shouting opinions.",
    connects: { from: ["observability"], to: ["deploy-canary", "auto-rollback"] },
    config: { format: "code", lang: "yaml", title: "Argo Rollouts AnalysisTemplate",
      value: "apiVersion: argoproj.io/v1alpha1\nkind: AnalysisTemplate\nmetadata: { name: error-rate }\nspec:\n  metrics:\n    - name: http-5xx-ratio\n      interval: 1m\n      failureLimit: 2\n      successCondition: result[0] < 0.01     # under 1% errors\n      provider:\n        prometheus:\n          address: http://prometheus.monitoring:9090\n          query: |\n            sum(rate(http_requests_total{app=\"checkout\",code=~\"5..\",version=\"canary\"}[2m]))\n            / sum(rate(http_requests_total{app=\"checkout\",version=\"canary\"}[2m]))" },
    gotchas: [
      "Comparing against a fixed number misses slow regressions. Compare canary with the stable version over the same minutes.",
      "Only counting 5xx errors misses broken pages that return 200. Add a business metric such as checkout success.",
      "A metric query that returns no data must count as a failure, not a pass."
    ],
    standard: { name: "Practice; tools (Argo Rollouts analysis, Flagger, Kayenta, Datadog and CloudWatch alarms)", note: "Usually built on Prometheus, CloudWatch or a vendor's metrics API." }
  },
  "auto-rollback": {
    id: "auto-rollback", tab: "delivery", layer: "dl-deploy", kind: "pattern", inPath: false, pathNote: "the way back",
    name: "Automatic rollback", short: "Rollback", icon: "⏪",
    plainEnglish: "When health checks or canary analysis fail, the platform returns traffic to the previous version without waiting for a person.",
    whyItExists: "The fastest recovery from a bad deploy is going back to the last good version. Doing it automatically turns a long outage into a short blip.",
    analogy: "A self-closing fire door: it shuts on its own when the alarm goes off.",
    connects: { from: ["deploy-rolling", "deploy-bluegreen", "deploy-canary", "canary-analysis"], to: ["incident-response"] },
    config: { format: "code", lang: "json", title: "Amazon ECS deployment circuit breaker",
      value: "\"deploymentConfiguration\": {\n  \"deploymentCircuitBreaker\": { \"enable\": true, \"rollback\": true },\n  \"maximumPercent\": 200,\n  \"minimumHealthyPercent\": 100\n}" },
    gotchas: [
      "Rollback restores code, not data. A migration that dropped a column cannot be rolled back by redeploying.",
      "If the previous image was deleted from the registry, the rollback fails with \"manifest unknown\".",
      "Rolling back a flag is faster still: if the change is behind a flag, turn it off first."
    ],
    standard: { name: "Platform feature (ECS circuit breaker, Kubernetes rollout undo, Argo Rollouts abort, CodeDeploy alarms)", note: "Each platform can trigger a rollback from failed health checks or alarms." }
  },
  "env-production": {
    id: "env-production", tab: "delivery", layer: "dl-deploy", kind: "component",
    name: "Production", short: "Production", icon: "🏁",
    plainEnglish: "The environment real users hit. Once the new version is here it is deployed, but with a feature flag it may not be released to anyone yet.",
    whyItExists: "Everything before this point exists to make arriving here boring: small, tested, reversible changes.",
    analogy: "Opening night, after all the rehearsals.",
    connects: { from: ["deploy-rolling", "deploy-bluegreen", "deploy-canary", "iac"], to: ["flag-rollout", "observability"] },
    config: { format: "code", lang: "yaml", title: "Protected production environment (GitHub)",
      value: "deploy-prod:\n  needs: deploy-staging\n  environment:\n    name: production\n    url: https://www.example.com\n  # environment settings: required reviewers, deploy only from main,\n  # wait timer 5 minutes, secrets scoped to this environment" },
    gotchas: [
      "Deploying on Friday evening is risky not because of the day but because fewer people are around to notice and fix problems.",
      "Configuration that only exists in production (a setting, a secret) breaks the first deploy that needs it. Keep it in code.",
      "A deploy that succeeds but returns 500 to users is still a failed deploy. Watch user-facing metrics for minutes after."
    ],
    standard: { name: "Practice (environments with protection rules)", note: "GitHub, GitLab and cloud pipelines all model production as a protected environment." }
  },
  "db-migrations": {
    id: "db-migrations", tab: "delivery", layer: "dl-deploy", kind: "pattern", inPath: false, pathNote: "schema changes",
    name: "Database migrations (expand and contract)", short: "Migrations", icon: "🗄️",
    plainEnglish: "Schema changes in small steps that work with both the old and the new code: first add the new column, then switch the code, and only later remove the old one.",
    whyItExists: "During every rollout old and new versions run at the same time, and a rollback brings old code back. A migration that breaks old code turns a deploy into an outage.",
    analogy: "Building a new bridge beside the old one, moving traffic over, then demolishing the old bridge.",
    connects: { from: [], to: ["env-production", "auto-rollback"] },
    config: { format: "code", lang: "sql", title: "Renaming a column safely, in three releases",
      value: "-- release 1 (expand): add the new column, write to both\nALTER TABLE orders ADD COLUMN total_cents bigint;\n-- backfill in batches, not one giant UPDATE\n\n-- release 2: read from total_cents, still write both\n\n-- release 3 (contract): once no code reads it\nALTER TABLE orders DROP COLUMN total;" },
    gotchas: [
      "Renaming or dropping a column in one step breaks the old version still running during the rollout: it fails with \"column does not exist\".",
      "Adding an index on a large table without CONCURRENTLY (PostgreSQL) locks writes for minutes.",
      "Long migrations inside the deploy step time out the deploy. Run them as a separate, resumable job."
    ],
    standard: { name: "Practice; tools (Flyway, Liquibase, Prisma Migrate, Atlas, Rails and Django migrations)", note: "Expand and contract (parallel change) is a documented pattern, not a tool feature." }
  }
});
