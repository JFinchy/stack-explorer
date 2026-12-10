# Delivery: Deploy

> Audio id: `dl-deploy`. Save the NotebookLM audio as `audio/dl-deploy.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on moving the artifact into running environments: staging first, then production, with a strategy that limits the damage if the new version is bad.

## Deploy

Moving the artifact into running environments: staging first, then production, with a strategy that limits the damage if the new version is bad.

**Choice on the page: How deploys happen.** Options: CI pushes the deploy, GitOps (pull-based deploys).

**Choice on the page: Deployment strategy.** Options: Rolling deployment, Blue/green deployment, Canary deployment.

**Interactive widget: Rollout simulator: rolling, blue/green and canary.** Ship a good or a bad version and watch how much traffic each strategy exposes before the problem is caught (illustrative numbers).

**Warnings the page shows for some combinations:**
- CI can change production. Give it short-lived credentials through OIDC, limit which branches may deploy, and never store long-lived cloud keys as CI secrets.
- A canary only helps if you compare it with something. Decide the error-rate and latency limits before the rollout, and make the rollback automatic.
- Blue and green share one database. Every schema change must work with both the old and the new code: add first, switch, then remove later (expand and contract).

### CI pushes the deploy (CI deploys)

After the build, a CI job calls the cloud's API to roll out the new version. The pipeline itself makes the change in production.

**Why it exists:** It is the simplest path: one pipeline from commit to production, easy to follow in one log.

**Analogy:** The baker drives the cake to the shop personally.

**As a choice:** The CI pipeline calls the cloud API to deploy.

Pros:
- Simple, one pipeline
- Works for any target

Cons:
- CI needs production credentials
- Manual changes drift unnoticed

**Best for:** Serverless apps, ECS services and smaller teams.

**Gotchas:**
- CI now holds the keys to production. Use OIDC roles scoped to one service, and environment protection rules.
- If someone changes production by hand, CI does not notice; the next deploy may undo or clash with it.
- A cancelled CI run can leave a deploy half done. Make deploy steps safe to re-run.

**Standard or tool:** Practice; tools (GitHub Actions, GitLab CI, CircleCI, AWS CodePipeline). Any CI system can run deploy steps; cloud providers publish official actions.

### GitOps (pull-based deploys) (GitOps)

The desired state of every environment lives in a Git repository. An agent inside the cluster, such as Argo CD, notices a change in that repository and pulls it in.

**Why it exists:** CI no longer needs credentials to production, every change to an environment is a reviewed commit, and the agent keeps fixing drift back to what Git says.

**Analogy:** A thermostat: you set the temperature you want, and it keeps adjusting the room to match.

**As a choice:** An in-cluster agent pulls the desired state from a Git repository.

Pros:
- No production credentials in CI
- Every change is a commit
- Drift is corrected

Cons:
- Mostly Kubernetes
- Another system to run
- Secrets need extra tooling

**Best for:** Kubernetes platforms with many services and environments.

**Gotchas:**
- Secrets cannot sit in Git in plain text. Use sealed secrets or an external secrets operator.
- Rolling back means reverting a commit in the config repository; a manual change in the cluster is undone by self-heal.
- A sync that fails (an invalid manifest, a missing CRD) leaves the app OutOfSync until someone looks.

**Standard or tool:** OpenGitOps principles; tools (Argo CD, Flux). Argo CD and Flux are CNCF graduated projects.

### Infrastructure as code (IaC)

Servers, databases, networks and permissions are described in code files and changed through pull requests, instead of by clicking in a console.

**Why it exists:** Console clicks are not reviewed, not repeatable and not recorded. Code lets you review, test and recreate an environment exactly.

**Analogy:** A building's blueprints: you change the drawing first, then the builders follow it.

**Gotchas:**
- Two applies at the same time corrupt the state file. Use remote state with locking.
- A plan that shows a resource being destroyed and recreated (a database!) must be stopped and read carefully.
- Changes made by hand in the console drift from the code; the next apply reverts them.

**Standard or tool:** Tool family (Terraform, OpenTofu, AWS CDK, CloudFormation, Pulumi). Terraform moved to a source-available licence in 2023; OpenTofu is the open-source fork under the Linux Foundation.

### Staging environment (Staging)

A copy of production with test data. Every release goes here first, and quick smoke tests check that the main pages and API calls work.

**Why it exists:** Some problems only appear with real infrastructure: configuration, permissions, migrations. Staging finds them before customers do.

**Analogy:** A preview night in front of a small audience before the opening.

**Gotchas:**
- Staging that differs from production (smaller database, different settings) gives false confidence.
- A health check that only returns 200 without touching the database passes even when the app is broken.
- Shared staging becomes a queue when several teams need it. Preview environments take pressure off it.

**Standard or tool:** Practice (environment promotion). Every platform supports multiple environments; GitHub and GitLab environments add approvals and protection rules.

### Rolling deployment (Rolling)

Servers are replaced with the new version a batch at a time, until all of them run it. Old and new versions serve traffic side by side during the rollout.

**Why it exists:** It needs no extra capacity and no special routing, which is why it is the default in Kubernetes and Amazon ECS.

**Analogy:** Replacing the tyres on a moving bus one at a time.

**As a choice:** Replace servers in batches until all run the new version.

Pros:
- No extra capacity
- Built in to most platforms

Cons:
- Slow, partial rollback
- Mixed versions during rollout
- Bad version spreads before detection

**Best for:** Low-risk changes and services with good health checks.

**Gotchas:**
- Old and new versions run together, so the API and database must work with both during the rollout.
- Without a readiness probe, traffic reaches pods that are still starting and users see 502 or 503 errors.
- A bad version can reach half the fleet before anyone notices. Add automatic rollback on failed health checks.

**Standard or tool:** Platform feature (Kubernetes Deployments, Amazon ECS rolling updates, Cloud Run revisions). The default deployment type on most container platforms.

### Blue/green deployment (Blue/green)

The new version (green) runs beside the old one (blue). When green looks healthy, all traffic switches at once. Rollback is switching back.

**Why it exists:** Rollback is instant because the old version is still running, and users never see two versions mixed.

**Analogy:** Two stages in a theatre: the next scene is set up behind the curtain, then the audience is turned to face it.

**As a choice:** Run the new version beside the old one, then switch all traffic at once.

Pros:
- Instant rollback
- No mixed versions

Cons:
- Double capacity during the switch
- All users get a bad version at once

**Best for:** Changes you want to switch atomically, with a fast way back.

**Gotchas:**
- It needs double the capacity during the switch.
- Both versions share the database, so schema changes must work with blue and green (expand, then contract).
- Long-lived connections (WebSockets) stay on blue after the switch; drain them before shutting blue down, or users see disconnects.

**Standard or tool:** Practice; platform features (Amazon ECS blue/green, AWS CodeDeploy, Argo Rollouts). Implemented by switching load balancer target groups, DNS weights or Kubernetes services.

### Canary deployment (Canary)

The new version gets a small slice of real traffic, such as 5%, while its error rate and latency are compared with the old version. It grows only while it stays healthy.

**Why it exists:** Real traffic finds problems tests miss. Exposing only a small share limits how many users a bad release can hurt.

**Analogy:** Miners took a canary underground: if it struggled, they got out before the air hurt anyone else.

**As a choice:** Send a small share of traffic to the new version and grow it while metrics stay healthy.

Pros:
- Smallest blast radius
- Tested with real traffic
- Automatic promotion

Cons:
- Needs good metrics
- Slower rollout
- Mixed versions for a while

**Best for:** High-traffic services where a bad release is costly.

**Gotchas:**
- With little traffic, 5% may be a handful of requests: too few to tell good from bad. Hold each step long enough to be meaningful.
- Sticky sessions or caches can send one user to both versions on alternate requests. Keep a user on one version.
- A canary that is checked by a person staring at a dashboard is slow and unreliable. Automate the comparison and the rollback.

**Standard or tool:** Practice; tools (Argo Rollouts, Flagger, AWS CodeDeploy canary configs, Lambda alias weights). Traffic splitting comes from the load balancer, service mesh or platform.

### Automated canary analysis (Canary check)

A job that compares the new version's error rate and latency with the old version during a rollout, and says continue or stop.

**Why it exists:** People watching dashboards miss things and react slowly. A written threshold makes the decision consistent and fast.

**Analogy:** A referee with clear rules rather than a crowd shouting opinions.

**Gotchas:**
- Comparing against a fixed number misses slow regressions. Compare canary with the stable version over the same minutes.
- Only counting 5xx errors misses broken pages that return 200. Add a business metric such as checkout success.
- A metric query that returns no data must count as a failure, not a pass.

**Standard or tool:** Practice; tools (Argo Rollouts analysis, Flagger, Kayenta, Datadog and CloudWatch alarms). Usually built on Prometheus, CloudWatch or a vendor's metrics API.

### Automatic rollback (Rollback)

When health checks or canary analysis fail, the platform returns traffic to the previous version without waiting for a person.

**Why it exists:** The fastest recovery from a bad deploy is going back to the last good version. Doing it automatically turns a long outage into a short blip.

**Analogy:** A self-closing fire door: it shuts on its own when the alarm goes off.

**Gotchas:**
- Rollback restores code, not data. A migration that dropped a column cannot be rolled back by redeploying.
- If the previous image was deleted from the registry, the rollback fails with "manifest unknown".
- Rolling back a flag is faster still: if the change is behind a flag, turn it off first.

**Standard or tool:** Platform feature (ECS circuit breaker, Kubernetes rollout undo, Argo Rollouts abort, CodeDeploy alarms). Each platform can trigger a rollback from failed health checks or alarms.

### Production

The environment real users hit. Once the new version is here it is deployed, but with a feature flag it may not be released to anyone yet.

**Why it exists:** Everything before this point exists to make arriving here boring: small, tested, reversible changes.

**Analogy:** Opening night, after all the rehearsals.

**Gotchas:**
- Deploying on Friday evening is risky not because of the day but because fewer people are around to notice and fix problems.
- Configuration that only exists in production (a setting, a secret) breaks the first deploy that needs it. Keep it in code.
- A deploy that succeeds but returns 500 to users is still a failed deploy. Watch user-facing metrics for minutes after.

**Standard or tool:** Practice (environments with protection rules). GitHub, GitLab and cloud pipelines all model production as a protected environment.

### Database migrations (expand and contract) (Migrations)

Schema changes in small steps that work with both the old and the new code: first add the new column, then switch the code, and only later remove the old one.

**Why it exists:** During every rollout old and new versions run at the same time, and a rollback brings old code back. A migration that breaks old code turns a deploy into an outage.

**Analogy:** Building a new bridge beside the old one, moving traffic over, then demolishing the old bridge.

**Gotchas:**
- Renaming or dropping a column in one step breaks the old version still running during the rollout: it fails with "column does not exist".
- Adding an index on a large table without CONCURRENTLY (PostgreSQL) locks writes for minutes.
- Long migrations inside the deploy step time out the deploy. Run them as a separate, resumable job.

**Standard or tool:** Practice; tools (Flyway, Liquibase, Prisma Migrate, Atlas, Rails and Django migrations). Expand and contract (parallel change) is a documented pattern, not a tool feature.
