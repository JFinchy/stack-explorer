/* Content: production foundations (multi-account landing zone, CloudTrail, threat detection and posture, backups
   and disaster recovery, cost controls, distributed tracing) plus workflows and scheduled jobs, transactional email
   and search, which most production systems end up needing. */
(function (C) {
  "use strict";
  C.addNodes({
    "landing-zone": {
      id: "landing-zone", tab: "infra", layer: "foundations", kind: "pattern", inPath: false, pathNote: "accounts, guardrails and sign-in",
      name: "Multi-account landing zone (Organizations, Control Tower)", short: "Accounts", icon: "🏗️",
      plainEnglish: "Separate AWS accounts for production, staging, security logs and shared services, all under AWS Organizations, with guardrails that no one can switch off and one sign-in (IAM Identity Center) for people.",
      whyItExists: "An account is AWS's strongest isolation boundary. Keeping production apart limits the blast radius of a mistake or a leaked key, makes costs and permissions clear per environment, and lets security teams lock audit logs where even admins cannot delete them.",
      analogy: "Separate buildings for the factory, the lab and the records office, with a security desk that sets rules for all of them.",
      connects: { from: ["iam"], to: ["cloudtrail", "guardduty-securityhub", "cost-management", "transit-gateway"] },
      config: { format: "code", lang: "text", title: "A common starting layout",
        value: "Organization (management account: billing and Organizations only, no workloads)\n├── Security OU:   log-archive (CloudTrail, Config logs), security-tooling (GuardDuty, Security Hub admin)\n├── Infrastructure OU: shared-network (Transit Gateway, DNS), shared-services (CI runners, ECR)\n├── Workloads OU:  prod, staging, dev  (one account per environment, or per team and environment)\n└── Sandbox OU:    experiments with budgets and auto-cleanup\nGuardrails (SCPs): deny leaving the org, deny disabling CloudTrail, allow only approved Regions\nPeople sign in once through IAM Identity Center; no IAM users with long-lived keys" },
      gotchas: [
        "Starting with one account is fine; untangling production from everything else later is painful. Split prod from non-prod before your first big customer or audit.",
        "Service control policies deny silently: an action blocked by an SCP fails with AccessDenied (HTTP 403) even for an administrator, which confuses people until they check the org policies.",
        "Never run workloads in the management account; SCPs do not apply to it."
      ],
      gcp: { name: "Resource hierarchy (organization, folders, projects) and the enterprise foundations blueprint", note: "Projects play the role of accounts, folders the role of OUs, and organization policies the role of SCPs." },
      resources: ["AWS::Organizations::Organization", "AWS::Organizations::Policy"]
    },
    cloudtrail: {
      id: "cloudtrail", tab: "infra", layer: "foundations", kind: "component", inPath: false, pathNote: "who did what, when",
      name: "AWS CloudTrail", short: "CloudTrail", icon: "🧾",
      plainEnglish: "A log of every API call made in your AWS accounts: who deleted the bucket, who changed the security group, from which IP, at what time. An organization trail collects it from every account into one locked bucket.",
      whyItExists: "When something breaks or a key leaks, the first question is \"what changed and who did it?\". Auditors ask the same thing. CloudTrail answers it, and GuardDuty reads it to spot suspicious behaviour.",
      analogy: "CCTV and a visitor log for the whole building, stored off-site where intruders cannot erase it.",
      connects: { from: ["landing-zone", "iam"], to: ["guardduty-securityhub", "s3", "cloudwatch"] },
      config: { format: "yaml", title: "Organization trail to a locked log-archive bucket (CloudFormation excerpt)",
        value: { OrgTrail: { Type: "AWS::CloudTrail::Trail", Properties: { IsOrganizationTrail: true, IsMultiRegionTrail: true, IsLogging: true,
          S3BucketName: "example-org-cloudtrail-logs", EnableLogFileValidation: true, KMSKeyId: "alias/cloudtrail" } } } },
      gotchas: [
        "The 90-day event history is per Region and per account; without a trail to S3, older events and other accounts are gone when you need them.",
        "Data events (every S3 object read, every Lambda invoke) are off by default and can be expensive at volume; turn them on for sensitive buckets only.",
        "A failed write to the trail's bucket (bucket policy or KMS key changed) stops delivery silently; alarm on delivery errors, and remember AccessDenied (403) is itself recorded in CloudTrail."
      ],
      gcp: { name: "Cloud Audit Logs", note: "Admin activity logs are always on and free; data access logs are opt-in, like CloudTrail data events." },
      resources: ["AWS::CloudTrail::Trail"]
    },
    "guardduty-securityhub": {
      id: "guardduty-securityhub", tab: "infra", layer: "foundations", kind: "component", inPath: false, pathNote: "threats and misconfigurations",
      name: "Threat detection and posture (GuardDuty, Security Hub)", short: "GuardDuty", icon: "🚨",
      plainEnglish: "GuardDuty watches CloudTrail, VPC flow logs, DNS queries and EKS activity for signs of attack, such as keys used from an unusual country or a pod mining crypto. Security Hub checks your setup against best practices.",
      whyItExists: "You cannot manually watch every account, and misconfigurations (a public bucket, an unencrypted database, an open security group) are the most common cause of breaches. These services find threats and drift continuously and send findings to one place.",
      analogy: "A burglar alarm that also does a nightly walk-round to check every window is locked.",
      connects: { from: ["cloudtrail", "landing-zone", "eks"], to: ["incident-response", "eventbridge"] },
      config: { format: "code", lang: "text", title: "Turn on once, for the whole organization",
        value: "GuardDuty: delegated admin = security-tooling account; auto-enable for new accounts\n           protection plans: S3, EKS audit logs, runtime monitoring (EKS, ECS, EC2), RDS logins, Lambda network activity\nSecurity Hub: CIS AWS Foundations and AWS Foundational Security Best Practices standards\nRouting:   high-severity findings -> EventBridge rule -> on-call (PagerDuty, Slack) within minutes" },
      gotchas: [
        "Findings nobody reads are worthless. Route high-severity ones to on-call through EventBridge and review the rest weekly.",
        "Enable it in every account and Region you use; attackers like to start instances in Regions you never look at.",
        "Posture scores encourage fixing the easy items first; prioritize public exposure and admin access findings."
      ],
      gcp: { name: "Security Command Center", note: "Combines threat detection and posture findings across projects, similar to GuardDuty plus Security Hub." },
      resources: ["AWS::GuardDuty::Detector", "AWS::SecurityHub::Hub"],
      review: ["AWS Security Hub was reorganized in 2025 (with the original posture checks continuing as Security Hub CSPM); check current names and features."]
    },
    "aws-backup": {
      id: "aws-backup", tab: "infra", layer: "foundations", kind: "component", inPath: false, pathNote: "copies you can restore",
      name: "Backups and disaster recovery (AWS Backup)", short: "Backups + DR", icon: "🛟",
      plainEnglish: "Scheduled, policy-driven backups of databases, volumes, file systems and S3, copied to another account and Region, with restore tests that prove they work. A disaster recovery plan says how fast you come back from losing a Region.",
      whyItExists: "Replication copies mistakes too: a bad migration or ransomware deletes data in every replica. Point-in-time backups in a separate account, locked against deletion, are what let you recover. RTO (how long down) and RPO (how much data lost) decide the DR strategy.",
      analogy: "Fire-proof copies of the company records kept in another town, with a drill twice a year to make sure you can actually read them.",
      connects: { from: ["aurora-postgres", "dynamodb", "s3", "k8s-storage"], to: ["ha-multi-region", "landing-zone"] },
      config: { format: "code", lang: "text", title: "Backup plan and DR strategies",
        value: "backup plan: daily 35-day retention + monthly 1-year; continuous backups (point-in-time) for Aurora and DynamoDB\ncopy:        to a backup vault in a separate account and Region, with Vault Lock (cannot be deleted early)\nrestore testing: automatic test restores weekly, with a validation check\n\nDR strategies, cheapest to fastest:\nbackup & restore   RTO hours,    RPO up to the last backup\npilot light        RTO tens of minutes: data replicated, servers off in the second Region\nwarm standby       RTO minutes: a scaled-down copy running in the second Region\nmulti-site active  RTO near zero: both Regions take traffic (see High availability: multi-Region)" },
      gotchas: [
        "An untested backup is a hope, not a backup. Schedule restore tests and time them against your RTO.",
        "Backups in the same account can be deleted by the same compromised admin; copy to a locked vault in a separate account.",
        "Restores create new resources with new endpoints: apps keep failing with connection errors until DNS or configuration points at the restored copy."
      ],
      gcp: { name: "Backup and DR Service", note: "Centralized, policy-based backups with immutable vaults, plus product-native backups for Cloud SQL and others." },
      resources: ["AWS::Backup::BackupPlan", "AWS::Backup::BackupVault"]
    },
    "cost-management": {
      id: "cost-management", tab: "infra", layer: "foundations", kind: "pattern", inPath: false, pathNote: "budgets, tags and commitments",
      name: "Cost controls (Budgets, tagging, Savings Plans)", short: "Cost", icon: "💰",
      plainEnglish: "Budgets that alert before spending surprises you, tags that say which team and product owns each resource, anomaly detection for sudden spikes, and Savings Plans or Spot for steady and flexible workloads.",
      whyItExists: "Cloud bills grow quietly: a forgotten test cluster, NAT Gateway data charges, debug logs. Startups run out of runway and enterprises lose trust in forecasts. Visibility per team plus a few automatic alerts catch most problems early.",
      analogy: "A household budget with alerts on the card, labels on every bill, and a cheaper annual contract for things you use every day.",
      connects: { from: ["landing-zone"], to: ["karpenter", "nat-gateway", "cloudwatch"] },
      config: { format: "yaml", title: "Monthly budget with an alert at 80% of forecast (CloudFormation excerpt)",
        value: { MonthlyBudget: { Type: "AWS::Budgets::Budget", Properties: {
          Budget: { BudgetName: "prod-monthly", BudgetType: "COST", TimeUnit: "MONTHLY", BudgetLimit: { Amount: 20000, Unit: "USD" } },
          NotificationsWithSubscribers: [{ Notification: { NotificationType: "FORECASTED", ComparisonOperator: "GREATER_THAN", Threshold: 80 },
            Subscribers: [{ SubscriptionType: "EMAIL", Address: "finops@example.com" }] }] } } } },
      gotchas: [
        "Untagged resources cannot be charged back. Enforce tags (team, service, environment) with tag policies or admission rules from day one.",
        "Data transfer (NAT Gateway, cross-AZ, internet egress) is the classic surprise line; VPC endpoints and keeping chatty services in one AZ pair help.",
        "Budgets alert, they do not stop spending. A runaway job keeps billing until someone acts, so wire critical alerts to on-call, not only email."
      ],
      gcp: { name: "Cloud Billing budgets, labels and committed use discounts", note: "Labels play the role of tags; committed use discounts are the equivalent of Savings Plans." },
      resources: ["AWS::Budgets::Budget", "AWS::CE::AnomalyMonitor"]
    },
    "tracing-otel": {
      id: "tracing-otel", tab: "infra", layer: "foundations", kind: "component", inPath: false, pathNote: "follow one request across services",
      name: "Distributed tracing (OpenTelemetry, X-Ray)", short: "Tracing", icon: "🧵",
      plainEnglish: "Each request carries a trace id through every service, queue and database call it touches. A trace shows the whole journey as a timeline, so you can see which hop made a request slow or fail.",
      whyItExists: "Logs and metrics tell you that checkout is slow; a trace tells you it is the third call to the inventory service. OpenTelemetry is the vendor-neutral standard for producing traces, metrics and logs, and backends such as X-Ray, CloudWatch or commercial tools store them.",
      analogy: "A parcel tracking number that is scanned at every depot, so you can see exactly where the parcel sat for two days.",
      connects: { from: ["k8s-observability", "ecs-fargate", "lambda", "eks"], to: ["cloudwatch", "slo-error-budget"] },
      config: { format: "code", lang: "text", title: "What a trace looks like (simplified)",
        value: "trace 4bf92f3577b34da6  POST /checkout  1,240 ms  500\n├─ bff              40 ms\n├─ orders-api       1,150 ms\n│  ├─ SELECT cart     12 ms   (aurora)\n│  ├─ GET /inventory  1,080 ms  ← timeout after 3 retries  (inventory-api)\n│  └─ publish event   9 ms    (sqs)\n# context travels in the W3C traceparent header: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" },
      gotchas: [
        "A trace breaks at any hop that drops the traceparent header (a proxy, a queue message without attributes); you then see two unrelated half-traces.",
        "Tracing every request is expensive at scale; sample (for example 5%, plus every error and slow request) with tail-based sampling in the collector.",
        "Never put personal data or secrets in span attributes; traces are widely readable and kept for weeks.",
        "Link traces to logs with the trace id, so an HTTP 500 in a log line leads straight to the trace that caused it."
      ],
      gcp: { name: "Cloud Trace (OpenTelemetry)", note: "Cloud Trace ingests OpenTelemetry data directly; the instrumentation code is the same." },
      review: ["AWS has moved X-Ray instrumentation toward OpenTelemetry (with the X-Ray SDKs in maintenance); check current recommendations."]
    },

    // ---------------- Workflows, email, search (other bands) ----------------
    workflows: {
      id: "workflows", tab: "infra", layer: "async", kind: "component", inPath: false, pathNote: "multi-step and scheduled jobs",
      name: "Workflows and scheduled jobs (Step Functions, EventBridge Scheduler)", short: "Workflows", icon: "🗓️",
      plainEnglish: "Step Functions runs multi-step processes as a state machine with retries, waits and branches, and keeps each run's history. EventBridge Scheduler starts jobs on a schedule or at a set time, like a managed cron.",
      whyItExists: "Real processes span minutes to months: an order that waits for payment, then ships, then emails; a nightly report; a trial ending in 14 days. Coding that with queues and timers by hand is fragile; a workflow engine makes each step visible and retryable.",
      analogy: "A checklist on a clipboard that moves from desk to desk, recording who did what and resuming where it stopped after a fire drill.",
      connects: { from: ["eventbridge", "ecs-fargate", "eks", "lambda"], to: ["sqs", "ses-email", "dynamodb", "lambda"] },
      config: { format: "json", title: "Order workflow with retries and a human-sized wait (Amazon States Language, trimmed)",
        value: { StartAt: "ChargeCard", States: {
          ChargeCard: { Type: "Task", Resource: "arn:aws:states:::lambda:invoke", Retry: [{ ErrorEquals: ["States.TaskFailed"], MaxAttempts: 3, BackoffRate: 2 }], Catch: [{ ErrorEquals: ["States.ALL"], Next: "NotifyFailure" }], Next: "WaitForShipment" },
          WaitForShipment: { Type: "Task", Resource: "arn:aws:states:::sqs:sendMessage.waitForTaskToken", TimeoutSeconds: 604800, Next: "SendReceipt" },
          SendReceipt: { Type: "Task", Resource: "arn:aws:states:::aws-sdk:sesv2:sendEmail", End: true },
          NotifyFailure: { Type: "Fail", Error: "PaymentFailed" } } } },
      gotchas: [
        "Standard workflows are billed per state transition and keep history for up to a year; Express workflows are cheaper for high-volume, short runs but keep less history.",
        "A Task with no timeout waits forever when a worker crashes; always set TimeoutSeconds or a heartbeat.",
        "Schedules fire at least once: make the job idempotent, or a retried trigger charges or emails twice.",
        "Throttling on downstream APIs surfaces as Lambda.TooManyRequestsException or HTTP 429 inside a step; add Retry with backoff."
      ],
      gcp: { name: "Workflows and Cloud Scheduler", note: "Google Cloud Workflows orchestrates steps in YAML; Cloud Scheduler is managed cron." },
      resources: ["AWS::StepFunctions::StateMachine", "AWS::Scheduler::Schedule"]
    },
    "ses-email": {
      id: "ses-email", tab: "infra", layer: "async", kind: "component", inPath: false, pathNote: "receipts, resets and alerts",
      name: "Transactional email (Amazon SES)", short: "Email (SES)", icon: "✉️",
      plainEnglish: "Sends the emails your product depends on (sign-up confirmations, password resets, receipts) from your own domain, and reports bounces and complaints so you can stop mailing bad addresses.",
      whyItExists: "Mail from a random server lands in spam. A sending service with your domain authenticated (SPF, DKIM, DMARC), managed IP reputation and bounce handling is how password-reset emails actually arrive.",
      analogy: "A franked envelope from a recognised courier instead of a handwritten note pushed through the door.",
      connects: { from: ["workflows", "sqs", "ecs-fargate", "lambda"], to: ["route53", "sns"] },
      config: { format: "code", lang: "text", title: "DNS records that get mail delivered",
        value: "example.com.                    TXT  \"v=spf1 include:amazonses.com ~all\"\nabc._domainkey.example.com.     CNAME abc.dkim.amazonses.com.      (three DKIM records from SES)\n_dmarc.example.com.             TXT  \"v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com\"\n\nnew SES accounts start in the sandbox: only verified recipients until you request production access" },
      gotchas: [
        "New accounts are in the sandbox: sends to unverified addresses fail with MessageRejected until production access is approved. Request it before launch day.",
        "Keep bounce and complaint rates low (SES reviews accounts above roughly 5% bounces or 0.1% complaints); process bounce notifications and suppress those addresses.",
        "Large mailbox providers require SPF, DKIM, DMARC and one-click unsubscribe for bulk senders; without them mail goes to spam or is rejected.",
        "Send marketing and transactional mail from separate subdomains or configuration sets, so a campaign's complaints do not block password resets."
      ],
      gcp: { name: "No first-party transactional email", note: "Google Cloud customers usually use a partner such as SendGrid, Mailgun or Postmark from Cloud Marketplace." },
      resources: ["AWS::SES::EmailIdentity", "AWS::SES::ConfigurationSet"]
    },
    opensearch: {
      id: "opensearch", tab: "infra", layer: "data", kind: "component", inPath: false, pathNote: "search and log analytics",
      name: "Search (Amazon OpenSearch Service)", short: "Search", icon: "🔎",
      plainEnglish: "A search engine for full-text search, filters and facets, autocomplete and log analytics. Your main database stays the source of truth, and changes are copied into the search index.",
      whyItExists: "SQL LIKE queries cannot rank results, handle typos or filter millions of products quickly. A search index built for relevance does, and the same engine powers log and security analytics. Vector search adds semantic and AI-powered retrieval.",
      analogy: "The index at the back of a book: built from the pages, much faster for finding things, and rebuilt when the book changes.",
      connects: { from: ["aurora-postgres", "dynamodb", "change-data-capture", "k8s-observability"], to: ["bff", "graphql-gateway"] },
      config: { format: "code", lang: "text", title: "A search with typo tolerance and a filter",
        value: "GET /products/_search\n{\n  \"query\": { \"bool\": {\n    \"must\":   { \"match\": { \"title\": { \"query\": \"wireles headphnes\", \"fuzziness\": \"AUTO\" } } },\n    \"filter\": { \"range\": { \"price\": { \"lte\": 200 } } }\n  } },\n  \"aggs\": { \"brands\": { \"terms\": { \"field\": \"brand\" } } }\n}\n# keep it in sync with change data capture or a zero-ETL integration from DynamoDB or Aurora" },
      gotchas: [
        "The index is eventually consistent with the database: a product saved a second ago may not be searchable yet. Do not read back from search right after a write.",
        "Clusters under memory pressure reject writes (HTTP 429 es_rejected_execution_exception) and can go red; size shards and nodes from real data, and watch JVM pressure.",
        "Changing a field's mapping means reindexing everything; plan index aliases so you can rebuild in the background and switch.",
        "Do not expose the cluster endpoint publicly; put it in the VPC and query it through your API."
      ],
      gcp: { name: "Vertex AI Search, or Elastic Cloud on Google Cloud", note: "Google Cloud has no managed OpenSearch; teams use Vertex AI Search, Elastic from Marketplace, or self-managed OpenSearch on GKE." },
      resources: ["AWS::OpenSearchService::Domain", "AWS::OpenSearchServerless::Collection"]
    }
  });
})(window.CATALOG);
