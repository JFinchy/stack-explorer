# Infrastructure: Production foundations

> Audio id: `infra-foundations`. Save the NotebookLM audio as `audio/infra-foundations.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on off the request path but needed before real customers: separate accounts, an audit trail, threat detection, backups you have restored, cost alerts and tracing. The checklist scores your current stack for each stage of company.

## Production foundations

Off the request path but needed before real customers: separate accounts, an audit trail, threat detection, backups you have restored, cost alerts and tracing. The checklist scores your current stack for each stage of company.

**Interactive widget: Production readiness checklist.** What a production system needs at each stage, checked against the stack you picked on this page. Every item links to its explainer.

### Multi-account landing zone (Organizations, Control Tower) (Accounts)

Separate AWS accounts for production, staging, security logs and shared services, all under AWS Organizations, with guardrails that no one can switch off and one sign-in (IAM Identity Center) for people.

**Why it exists:** An account is AWS's strongest isolation boundary. Keeping production apart limits the blast radius of a mistake or a leaked key, makes costs and permissions clear per environment, and lets security teams lock audit logs where even admins cannot delete them.

**Analogy:** Separate buildings for the factory, the lab and the records office, with a security desk that sets rules for all of them.

**Gotchas:**
- Starting with one account is fine; untangling production from everything else later is painful. Split prod from non-prod before your first big customer or audit.
- Service control policies deny silently: an action blocked by an SCP fails with AccessDenied (HTTP 403) even for an administrator, which confuses people until they check the org policies.
- Never run workloads in the management account; SCPs do not apply to it.

**On Google Cloud:** Resource hierarchy (organization, folders, projects) and the enterprise foundations blueprint. Projects play the role of accounts, folders the role of OUs, and organization policies the role of SCPs.

### AWS CloudTrail (CloudTrail)

A log of every API call made in your AWS accounts: who deleted the bucket, who changed the security group, from which IP, at what time. An organization trail collects it from every account into one locked bucket.

**Why it exists:** When something breaks or a key leaks, the first question is "what changed and who did it?". Auditors ask the same thing. CloudTrail answers it, and GuardDuty reads it to spot suspicious behaviour.

**Analogy:** CCTV and a visitor log for the whole building, stored off-site where intruders cannot erase it.

**Gotchas:**
- The 90-day event history is per Region and per account; without a trail to S3, older events and other accounts are gone when you need them.
- Data events (every S3 object read, every Lambda invoke) are off by default and can be expensive at volume; turn them on for sensitive buckets only.
- A failed write to the trail's bucket (bucket policy or KMS key changed) stops delivery silently; alarm on delivery errors, and remember AccessDenied (403) is itself recorded in CloudTrail.

**On Google Cloud:** Cloud Audit Logs. Admin activity logs are always on and free; data access logs are opt-in, like CloudTrail data events.

### Threat detection and posture (GuardDuty, Security Hub) (GuardDuty)

GuardDuty watches CloudTrail, VPC flow logs, DNS queries and EKS activity for signs of attack, such as keys used from an unusual country or a pod mining crypto. Security Hub checks your setup against best practices.

**Why it exists:** You cannot manually watch every account, and misconfigurations (a public bucket, an unencrypted database, an open security group) are the most common cause of breaches. These services find threats and drift continuously and send findings to one place.

**Analogy:** A burglar alarm that also does a nightly walk-round to check every window is locked.

**Gotchas:**
- Findings nobody reads are worthless. Route high-severity ones to on-call through EventBridge and review the rest weekly.
- Enable it in every account and Region you use; attackers like to start instances in Regions you never look at.
- Posture scores encourage fixing the easy items first; prioritize public exposure and admin access findings.

**On Google Cloud:** Security Command Center. Combines threat detection and posture findings across projects, similar to GuardDuty plus Security Hub.

### Backups and disaster recovery (AWS Backup) (Backups + DR)

Scheduled, policy-driven backups of databases, volumes, file systems and S3, copied to another account and Region, with restore tests that prove they work. A disaster recovery plan says how fast you come back from losing a Region.

**Why it exists:** Replication copies mistakes too: a bad migration or ransomware deletes data in every replica. Point-in-time backups in a separate account, locked against deletion, are what let you recover. RTO (how long down) and RPO (how much data lost) decide the DR strategy.

**Analogy:** Fire-proof copies of the company records kept in another town, with a drill twice a year to make sure you can actually read them.

**Gotchas:**
- An untested backup is a hope, not a backup. Schedule restore tests and time them against your RTO.
- Backups in the same account can be deleted by the same compromised admin; copy to a locked vault in a separate account.
- Restores create new resources with new endpoints: apps keep failing with connection errors until DNS or configuration points at the restored copy.

**On Google Cloud:** Backup and DR Service. Centralized, policy-based backups with immutable vaults, plus product-native backups for Cloud SQL and others.

### Cost controls (Budgets, tagging, Savings Plans) (Cost)

Budgets that alert before spending surprises you, tags that say which team and product owns each resource, anomaly detection for sudden spikes, and Savings Plans or Spot for steady and flexible workloads.

**Why it exists:** Cloud bills grow quietly: a forgotten test cluster, NAT Gateway data charges, debug logs. Startups run out of runway and enterprises lose trust in forecasts. Visibility per team plus a few automatic alerts catch most problems early.

**Analogy:** A household budget with alerts on the card, labels on every bill, and a cheaper annual contract for things you use every day.

**Gotchas:**
- Untagged resources cannot be charged back. Enforce tags (team, service, environment) with tag policies or admission rules from day one.
- Data transfer (NAT Gateway, cross-AZ, internet egress) is the classic surprise line; VPC endpoints and keeping chatty services in one AZ pair help.
- Budgets alert, they do not stop spending. A runaway job keeps billing until someone acts, so wire critical alerts to on-call, not only email.

**On Google Cloud:** Cloud Billing budgets, labels and committed use discounts. Labels play the role of tags; committed use discounts are the equivalent of Savings Plans.

### Distributed tracing (OpenTelemetry, X-Ray) (Tracing)

Each request carries a trace id through every service, queue and database call it touches. A trace shows the whole journey as a timeline, so you can see which hop made a request slow or fail.

**Why it exists:** Logs and metrics tell you that checkout is slow; a trace tells you it is the third call to the inventory service. OpenTelemetry is the vendor-neutral standard for producing traces, metrics and logs, and backends such as X-Ray, CloudWatch or commercial tools store them.

**Analogy:** A parcel tracking number that is scanned at every depot, so you can see exactly where the parcel sat for two days.

**Gotchas:**
- A trace breaks at any hop that drops the traceparent header (a proxy, a queue message without attributes); you then see two unrelated half-traces.
- Tracing every request is expensive at scale; sample (for example 5%, plus every error and slow request) with tail-based sampling in the collector.
- Never put personal data or secrets in span attributes; traces are widely readable and kept for weeks.
- Link traces to logs with the trace id, so an HTTP 500 in a log line leads straight to the trace that caused it.

**On Google Cloud:** Cloud Trace (OpenTelemetry). Cloud Trace ingests OpenTelemetry data directly; the instrumentation code is the same.
