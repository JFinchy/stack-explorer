/* Delivery tab content: Progressive delivery, Observe and respond, Cross-cutting rail. */
CATALOG.addNodes({
  // ---------------------------------------------------------------- Progressive delivery
  "flag-rollout": {
    id: "flag-rollout", tab: "delivery", layer: "dl-progressive", kind: "component", optional: true,
    name: "Feature flag rollout", short: "Feature flags", icon: "🚩",
    plainEnglish: "An on/off switch around new code, controlled from a dashboard. The code is already in production; the flag decides who sees it: staff first, then 10% of users, then everyone.",
    whyItExists: "It separates deploying (code reaches servers) from releasing (users get the feature). Releases become gradual, targeted and instantly reversible without a new deploy.",
    analogy: "A dimmer switch rather than a light switch: you bring the light up slowly, and you can turn it off at any moment.",
    connects: { from: ["env-production", "git-trunk"], to: ["observability", "flag-cleanup", "feature-flags", "ab-flags"] },
    config: { format: "code", lang: "ts", title: "Evaluating a flag with OpenFeature",
      value: "import { OpenFeature } from \"@openfeature/server-sdk\";\n\nconst flags = OpenFeature.getClient();\n\nexport async function checkoutPage(user) {\n  const savedCards = await flags.getBooleanValue(\"saved-cards\", false, {\n    targetingKey: user.id,          // stable bucket per user\n    plan: user.plan, country: user.country\n  });\n  return savedCards ? renderNewCheckout(user) : renderOldCheckout(user);\n}" },
    gotchas: [
      "Always pass a safe default. If the flag service is unreachable (a timeout or 503), the code must fall back to the old behaviour.",
      "Bucketing by a random number per request shows a user the feature on one page and not the next. Bucket by a stable user id.",
      "Every flag doubles the paths to test. Remove a flag as soon as the rollout is finished."
    ],
    extras: { targeting: {
      users: [
        { id: "u-101", name: "Ana (staff)", staff: true, country: "US", plan: "pro", bucket: 63 },
        { id: "u-102", name: "Ben", staff: false, country: "US", plan: "free", bucket: 4 },
        { id: "u-103", name: "Chloé", staff: false, country: "FR", plan: "pro", bucket: 17 },
        { id: "u-104", name: "Dev (staff)", staff: true, country: "IN", plan: "pro", bucket: 88 },
        { id: "u-105", name: "Emi", staff: false, country: "JP", plan: "free", bucket: 41 },
        { id: "u-106", name: "Femi", staff: false, country: "NG", plan: "pro", bucket: 9 },
        { id: "u-107", name: "Grace", staff: false, country: "US", plan: "pro", bucket: 72 },
        { id: "u-108", name: "Hugo", staff: false, country: "FR", plan: "free", bucket: 26 },
        { id: "u-109", name: "Ines", staff: false, country: "BR", plan: "free", bucket: 55 },
        { id: "u-110", name: "Jun", staff: false, country: "KR", plan: "pro", bucket: 97 }
      ],
      countries: ["US", "FR", "IN", "JP", "NG", "BR", "KR"] } },
    standard: { name: "OpenFeature (CNCF); tools (LaunchDarkly, Unleash, Flagsmith, GrowthBook, AWS AppConfig)", note: "OpenFeature is a vendor-neutral flag API, so you can switch providers without changing call sites." }
  },
  "dark-launch": {
    id: "dark-launch", tab: "delivery", layer: "dl-progressive", kind: "pattern", inPath: false, pathNote: "runs without users seeing it",
    name: "Dark launch", short: "Dark launch", icon: "🌑",
    plainEnglish: "New code runs in production on real traffic, but its results are thrown away or only logged. Users keep seeing the old behaviour while you measure the new one.",
    whyItExists: "Load and edge cases from real users are hard to fake. Running the new path silently shows how it performs before anyone depends on it.",
    analogy: "A new chef cooking every order in the back kitchen while the old chef's plates still go out to diners.",
    connects: { from: ["flag-rollout"], to: ["observability"] },
    config: { format: "code", lang: "ts", title: "Shadow-compare a new pricing engine",
      value: "const price = await oldPricing(cart);\nif (await flags.getBooleanValue(\"pricing-v2-shadow\", false, ctx)) {\n  newPricing(cart)\n    .then((p2) => metrics.record(\"pricing.diff\", Math.abs(p2 - price)))\n    .catch((err) => log.warn(\"pricing v2 failed\", err));   // never affects the user\n}\nreturn price;" },
    gotchas: [
      "Shadow calls double the load on shared systems. Sample a percentage of requests.",
      "Never shadow writes with side effects (charging a card, sending an email) without a dry-run mode.",
      "Errors in the shadow path must be caught; an unhandled rejection can crash the process and take the real path with it."
    ],
    standard: { name: "Practice (dark launching, shadow traffic, traffic mirroring)", note: "Service meshes such as Istio can mirror traffic; most teams use a flag in code." }
  },
  "flag-cleanup": {
    id: "flag-cleanup", tab: "delivery", layer: "dl-operate", kind: "pattern", inPath: false, pathNote: "removing old flags",
    name: "Flag lifecycle and cleanup", short: "Flag cleanup", icon: "🧽",
    plainEnglish: "Each flag gets an owner, a type and an expiry. Release flags are deleted, code included, once the feature is fully on.",
    whyItExists: "Forgotten flags pile up into dead branches nobody dares to remove. Kinds differ too: release flags are temporary, kill switches and permission flags can live for years.",
    analogy: "Taking down the scaffolding once the building is finished.",
    connects: { from: ["flag-rollout"], to: [] },
    config: { format: "json", title: "Flag metadata",
      value: { key: "saved-cards", type: "release", owner: "@acme/payments", created: "2026-11-20", expires: "2027-01-31", ticket: "PAY-1432" } },
    gotchas: [
      "An old flag flipped by accident can resurrect code paths that no longer work with today's data.",
      "Removing the flag from the dashboard before the code leaves the code reading a missing flag, which silently returns the default.",
      "Mixing experiment, release and permission flags in one list hides which ones are safe to delete."
    ],
    standard: { name: "Practice (flag types: release, experiment, ops, permission)", note: "The categories come from Pete Hodgson's widely cited article on feature toggles; flag tools add stale-flag reports." }
  },

  // ---------------------------------------------------------------- Observe and respond
  "observability": {
    id: "observability", tab: "delivery", layer: "dl-operate", kind: "component",
    name: "Monitoring and observability", short: "Observability", icon: "📈",
    plainEnglish: "Metrics, logs and traces from production, with dashboards and alerts. They tell you whether a release made things better or worse for real users.",
    whyItExists: "A deploy is only safe if you can see its effect within minutes. Without that, problems surface as customer complaints hours later.",
    analogy: "A car's dashboard and warning lights.",
    connects: { from: ["env-production", "flag-rollout", "dark-launch"], to: ["incident-response", "canary-analysis", "slo-error-budget", "cloudwatch"] },
    config: { format: "code", lang: "yaml", title: "Mark deploys on your graphs (OpenTelemetry resource attributes)",
      value: "env:\n  OTEL_SERVICE_NAME: checkout\n  OTEL_RESOURCE_ATTRIBUTES: >-\n    service.version=2.4.0,\n    deployment.environment.name=production,\n    vcs.ref.head.revision=9f86d08" },
    gotchas: [
      "Dashboards without deploy markers make it hard to connect a spike to a release. Annotate every deploy.",
      "Averages hide pain: a fine average latency can hide a p99 of 8 seconds. Watch percentiles.",
      "Alerts on every 5xx page people at night for nothing. Alert on user impact over a window, not single errors."
    ],
    standard: { name: "OpenTelemetry (CNCF); tools (Prometheus, Grafana, CloudWatch, Datadog, Honeycomb)", note: "OpenTelemetry is the vendor-neutral standard for emitting traces, metrics and logs." },
    review: ["OpenTelemetry semantic convention names for deployment and VCS attributes have changed between versions; check the current names."]
  },
  "slo-error-budget": {
    id: "slo-error-budget", tab: "delivery", layer: "dl-operate", kind: "pattern", inPath: false, pathNote: "how reliable is enough",
    name: "SLOs and error budgets", short: "SLO", icon: "🎯",
    plainEnglish: "A target such as \"99.9% of checkout requests succeed in under 1 second over 30 days\". The 0.1% you are allowed to miss is the error budget.",
    whyItExists: "It gives product and engineering a shared rule: while budget remains, ship freely; when it runs out, slow down and fix reliability.",
    analogy: "A monthly spending allowance: spend it on risk, but when it is gone, you stop.",
    connects: { from: ["observability"], to: ["incident-response", "dora-metrics"] },
    config: { format: "code", lang: "text", title: "What 99.9% allows",
      value: "SLO: 99.9% of requests succeed, 30-day window\nError budget: 0.1% of requests\n= about 43 minutes of full outage per 30 days\n\nBurn-rate alert: page if the last hour used\nmore than 2% of the monthly budget" },
    gotchas: [
      "A 100% target is impossible and freezes all change. Pick what users actually need.",
      "Measuring at the server misses failures users see (DNS, CDN, the browser). Measure as close to the user as you can.",
      "Alerting when the budget is gone is too late. Alert on burn rate: how fast it is being spent."
    ],
    standard: { name: "Practice (Google SRE books); OpenSLO specification", note: "Popularised by Google's Site Reliability Engineering books; OpenSLO is a vendor-neutral format for defining SLOs." }
  },
  "incident-response": {
    id: "incident-response", tab: "delivery", layer: "dl-operate", kind: "component",
    name: "On-call and incident response", short: "On-call", icon: "📟",
    plainEnglish: "When an alert fires, the on-call engineer is paged, declares an incident if needed, and the first goal is to restore service, often by rolling back or turning off a flag.",
    whyItExists: "Outages are inevitable; a clear routine for who responds and how keeps them short and calm.",
    analogy: "A fire drill: everyone knows their role before the alarm rings.",
    connects: { from: ["observability", "slo-error-budget", "auto-rollback", "change-hotfix"], to: ["postmortem"] },
    config: { format: "code", lang: "markdown", title: "First five minutes runbook",
      value: "1. Acknowledge the page. Open #inc-<date> and post what you see.\n2. Check: did anything deploy or change a flag in the last hour?\n3. If yes: roll back or turn the flag off first. Investigate after.\n4. Update the status page if customers are affected.\n5. Name an incident lead if more than one person is working on it." },
    gotchas: [
      "Debugging live before rolling back extends the outage. Restore service first.",
      "Alerts without a runbook leave a half-awake engineer guessing at 3 a.m.",
      "Unowned alerts that fire every night lead to pages being ignored, including the real one."
    ],
    standard: { name: "Practice; tools (PagerDuty, incident.io, Rootly, status pages)", note: "Incident roles such as incident commander come from emergency services practice, adapted by SRE teams." }
  },
  "postmortem": {
    id: "postmortem", tab: "delivery", layer: "dl-operate", kind: "pattern", inPath: false, pathNote: "learning afterwards",
    name: "Blameless postmortem", short: "Postmortem", icon: "🔎",
    plainEnglish: "After an incident, the team writes down what happened, why it was possible and what will change, without blaming individuals.",
    whyItExists: "People hide mistakes when they fear blame, so the same failure happens again. Focusing on the system finds the missing test, alert or guard rail.",
    analogy: "Air accident investigations: the goal is safer planes, not punishing pilots.",
    connects: { from: ["incident-response"], to: ["dora-metrics"] },
    config: { format: "code", lang: "markdown", title: "Postmortem template",
      value: "## Summary\nCheckout returned 500 for 18 minutes for 6% of users.\n\n## Timeline (UTC)\n14:02 v2.4.0 canary at 5% - 14:09 alert - 14:11 rollback\n\n## Contributing factors\n- Migration ran before the code that needed it\n\n## Actions (owner, due date)\n- Run migrations as a separate expand step" },
    gotchas: [
      "\"Human error\" as the root cause ends learning. Ask why the system let the error through.",
      "Action items without owners and dates never happen.",
      "Writing it a week later loses details. Draft it within two working days."
    ],
    standard: { name: "Practice (Google SRE, Etsy's blameless culture)", note: "A cultural practice; incident tools generate timelines to start the document." }
  },

  // ---------------------------------------------------------------- Cross-cutting rail
  "dora-metrics": {
    id: "dora-metrics", tab: "delivery", layer: "dl-rail", kind: "pattern",
    name: "DORA metrics", short: "DORA", icon: "📏",
    plainEnglish: "Measures of delivery performance from the DORA research programme: how often you deploy, how long a change takes to reach production, how fast you recover, how often deploys fail, and (added in 2024) how many deploys are unplanned fixes.",
    whyItExists: "Speed and stability are often treated as a trade-off. DORA's research found that strong teams are good at both, and these measures show where your pipeline is slow or fragile.",
    analogy: "A fitness tracker for the delivery pipeline: steps, pace, injuries and recovery.",
    connects: { from: ["slo-error-budget", "postmortem"], to: [] },
    config: { format: "code", lang: "text", title: "The five DORA measures (since 2024)",
      value: "Throughput\n  Deployment frequency       how often you deploy to production\n  Change lead time           commit -> running in production\n  Failed deployment recovery how long until service is restored\nInstability\n  Change failure rate        share of deploys that cause a failure in production\n  Deployment rework rate     share of deploys that were unplanned fixes for an incident" },
    gotchas: [
      "Used as targets for individuals, they get gamed (tiny meaningless deploys). Use them to find team bottlenecks.",
      "Lead time measured from merge rather than first commit hides slow reviews.",
      "Counting only rollbacks as failures misses hotfixes; include any deploy that needed remediation."
    ],
    standard: { name: "DORA research (Accelerate, State of DevOps reports)", note: "DORA is a research programme now part of Google Cloud; the metric names and benchmarks are revised over time." },
    review: ["DORA renamed time to restore service to failed deployment recovery time, added deployment rework rate in 2024, and revises its benchmark groupings; check the latest report before quoting tiers."]
  },
  "supply-chain": {
    id: "supply-chain", tab: "delivery", layer: "dl-rail", kind: "pattern",
    name: "Software supply chain security", short: "Supply chain", icon: "⛓️",
    plainEnglish: "Protecting everything that goes into your software before it runs: dependencies, CI actions, build machines and registries.",
    whyItExists: "Attackers compromise popular libraries and CI actions to reach thousands of companies at once. In March 2025 a widely used GitHub Action was tampered with to leak CI secrets.",
    analogy: "Food safety covers the farm, the truck and the warehouse, not only the kitchen.",
    connects: { from: ["artifact-signing"], to: ["ci-security", "ci-oidc"] },
    config: { format: "code", lang: "yaml", title: "Pin third-party actions to a full commit SHA",
      value: "steps:\n  # a tag can be moved to malicious code; a commit SHA cannot\n  # copy the full 40-character SHA from the action's release page\n  - uses: actions/checkout@<full-commit-sha>  # v4.x.y\n  - uses: some-org/some-action@0123456789abcdef0123456789abcdef01234567  # v1.3.0\npermissions:\n  contents: read   # least privilege by default" },
    gotchas: [
      "Version tags on actions and packages can be moved to new code. Pin by commit SHA or digest and let a bot update the pins.",
      "Workflows triggered by pull requests from forks can expose secrets if configured with pull_request_target. Treat fork code as untrusted.",
      "Install scripts in packages run on every npm install. Review new dependencies and consider disabling scripts in CI."
    ],
    standard: { name: "SLSA, OpenSSF Scorecard, Sigstore, NIST SSDF", note: "Community and government frameworks for build integrity; SLSA levels describe how tamper-resistant a build is." }
  },
  "ci-oidc": {
    id: "ci-oidc", tab: "delivery", layer: "dl-rail", kind: "pattern",
    name: "CI credentials with OIDC", short: "OIDC for CI", icon: "🎫",
    plainEnglish: "Instead of storing cloud keys in CI, each job gets a short-lived token proving which repository and branch it came from, and trades it for temporary cloud credentials.",
    whyItExists: "Long-lived keys in CI settings leak through logs, forks and compromised actions, and they never expire. Tokens that expire in minutes and only work for one repository limit the damage.",
    analogy: "A visitor badge printed for today and one building, instead of a master key.",
    connects: { from: ["supply-chain"], to: ["deploy-push", "iam"] },
    config: { format: "json", title: "AWS IAM trust policy for GitHub Actions",
      value: { Version: "2012-10-17", Statement: [{ Effect: "Allow",
        Principal: { Federated: "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com" },
        Action: "sts:AssumeRoleWithWebIdentity",
        Condition: { StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com", "token.actions.githubusercontent.com:sub": "repo:acme/checkout:environment:production" } } }] } },
    gotchas: [
      "A trust policy that only checks the organisation lets any repository in it assume the role. Pin the repository and branch or environment in sub.",
      "The job needs permissions: id-token: write, or it fails with \"Unable to get ACTIONS_ID_TOKEN_REQUEST_URL env variable\".",
      "Not every tool supports it yet; for those, keep stored secrets few, scoped and rotated."
    ],
    standard: { name: "OpenID Connect; platform features (GitHub Actions, GitLab CI ID tokens, AWS, Google Cloud workload identity federation)", note: "Supported by the major CI systems and clouds." }
  },
  "platform-engineering": {
    id: "platform-engineering", tab: "delivery", layer: "dl-rail", kind: "pattern",
    name: "Platform engineering and golden paths", short: "Platform team", icon: "🛤️",
    plainEnglish: "A team builds a paved road for everyone else: templates and shared pipelines that make the right way to build, test and deploy the easy way.",
    whyItExists: "When every team assembles its own pipeline, practices drift and the same security and reliability mistakes repeat. A shared platform fixes them once.",
    analogy: "A city's road network: you can still walk across a field, but most people take the road.",
    connects: { from: [], to: ["deploy-push", "deploy-gitops", "ci-build"] },
    config: { format: "code", lang: "yaml", title: "A reusable workflow every service calls",
      value: "# .github/workflows/ci.yml in each service\njobs:\n  pipeline:\n    uses: acme/platform/.github/workflows/service-pipeline.yml@v3\n    with:\n      service: checkout\n      deploy-strategy: canary\n    secrets: inherit" },
    gotchas: [
      "A platform nobody asked for gets bypassed. Treat developers as customers and measure adoption.",
      "Golden paths that cannot be extended push teams to fork them. Leave escape hatches.",
      "Breaking changes to a shared workflow fail every team's build at once; version it like any library."
    ],
    standard: { name: "Practice; tools (Backstage, reusable CI workflows, internal developer portals)", note: "Backstage, created at Spotify, is a CNCF project for developer portals." }
  }
});
