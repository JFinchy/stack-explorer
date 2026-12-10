# Delivery: Cross-cutting

> Audio id: `dl-rail`. Save the NotebookLM audio as `audio/dl-rail.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on measured and enforced across the whole pipeline.

## Cross-cutting

Measured and enforced across the whole pipeline.

### DORA metrics (DORA)

Measures of delivery performance from the DORA research programme: how often you deploy, how long a change takes to reach production, how fast you recover, how often deploys fail, and (added in 2024) how many deploys are unplanned fixes.

**Why it exists:** Speed and stability are often treated as a trade-off. DORA's research found that strong teams are good at both, and these measures show where your pipeline is slow or fragile.

**Analogy:** A fitness tracker for the delivery pipeline: steps, pace, injuries and recovery.

**Gotchas:**
- Used as targets for individuals, they get gamed (tiny meaningless deploys). Use them to find team bottlenecks.
- Lead time measured from merge rather than first commit hides slow reviews.
- Counting only rollbacks as failures misses hotfixes; include any deploy that needed remediation.

**Standard or tool:** DORA research (Accelerate, State of DevOps reports). DORA is a research programme now part of Google Cloud; the metric names and benchmarks are revised over time.

### Software supply chain security (Supply chain)

Protecting everything that goes into your software before it runs: dependencies, CI actions, build machines and registries.

**Why it exists:** Attackers compromise popular libraries and CI actions to reach thousands of companies at once. In March 2025 a widely used GitHub Action was tampered with to leak CI secrets.

**Analogy:** Food safety covers the farm, the truck and the warehouse, not only the kitchen.

**Gotchas:**
- Version tags on actions and packages can be moved to new code. Pin by commit SHA or digest and let a bot update the pins.
- Workflows triggered by pull requests from forks can expose secrets if configured with pull_request_target. Treat fork code as untrusted.
- Install scripts in packages run on every npm install. Review new dependencies and consider disabling scripts in CI.

**Standard or tool:** SLSA, OpenSSF Scorecard, Sigstore, NIST SSDF. Community and government frameworks for build integrity; SLSA levels describe how tamper-resistant a build is.

### CI credentials with OIDC (OIDC for CI)

Instead of storing cloud keys in CI, each job gets a short-lived token proving which repository and branch it came from, and trades it for temporary cloud credentials.

**Why it exists:** Long-lived keys in CI settings leak through logs, forks and compromised actions, and they never expire. Tokens that expire in minutes and only work for one repository limit the damage.

**Analogy:** A visitor badge printed for today and one building, instead of a master key.

**Gotchas:**
- A trust policy that only checks the organisation lets any repository in it assume the role. Pin the repository and branch or environment in sub.
- The job needs permissions: id-token: write, or it fails with "Unable to get ACTIONS_ID_TOKEN_REQUEST_URL env variable".
- Not every tool supports it yet; for those, keep stored secrets few, scoped and rotated.

**Standard or tool:** OpenID Connect; platform features (GitHub Actions, GitLab CI ID tokens, AWS, Google Cloud workload identity federation). Supported by the major CI systems and clouds.

### Platform engineering and golden paths (Platform team)

A team builds a paved road for everyone else: templates and shared pipelines that make the right way to build, test and deploy the easy way.

**Why it exists:** When every team assembles its own pipeline, practices drift and the same security and reliability mistakes repeat. A shared platform fixes them once.

**Analogy:** A city's road network: you can still walk across a field, but most people take the road.

**Gotchas:**
- A platform nobody asked for gets bypassed. Treat developers as customers and measure adoption.
- Golden paths that cannot be extended push teams to fork them. Leave escape hatches.
- Breaking changes to a shared workflow fail every team's build at once; version it like any library.

**Standard or tool:** Practice; tools (Backstage, reusable CI workflows, internal developer portals). Backstage, created at Spotify, is a CNCF project for developer portals.
