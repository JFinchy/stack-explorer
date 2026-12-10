/* Production readiness checklist (Infrastructure tab, "Production foundations" band).
   Each item: { id, area, stage: "startup"|"growth"|"enterprise" (first stage that needs it), label, why, nodes: [node ids on any tab],
   pass?: condition or [conditions] (any) that means the picked stack has it, fail?: same for "the stack is missing it",
   when?: condition for the item to apply at all }. Items with neither pass nor fail are set up outside the request path. */
(function (C) {
  "use strict";
  var MESHED = ["mesh-istio-sidecar", "mesh-istio-ambient", "mesh-linkerd"];
  C.readinessStages = [
    { id: "startup", label: "Startup", blurb: "First paying customers: safe defaults that are cheap now and painful to add later." },
    { id: "growth", label: "Growth", blurb: "Scaling up and facing a first security review (SOC 2): reliability, visibility and process." },
    { id: "enterprise", label: "Enterprise", blurb: "Regulated data, many teams and strict customers: isolation, encryption everywhere and recovery from a Region outage." }
  ];
  C.readiness = [
    // Network and edge
    { id: "dns-cdn", area: "Network and edge", stage: "startup", label: "DNS and a CDN in front of the app", why: "Caches static files close to users and hides your origin.", nodes: ["route53", "cloudfront"], fail: { off: ["cloudfront"] } },
    { id: "waf", area: "Network and edge", stage: "startup", label: "WAF with managed rules and rate limits", why: "Blocks common attacks and floods before they reach your code.", nodes: ["waf", "shield"], fail: [{ off: ["waf"] }, { lb: ["nlb"], off: ["cloudfront"] }] },
    { id: "https", area: "Network and edge", stage: "startup", label: "HTTPS everywhere, with certificates that renew themselves", why: "Expired certificates are a classic total outage.", nodes: ["acm", "tls-certificates", "tls-at-lb"], fail: { "tls-mode": ["tls-edge-only"], on: ["cloudfront"] } },
    { id: "private-subnets", area: "Network and edge", stage: "startup", label: "App and data in private subnets across two AZs", why: "Nothing but the load balancer is reachable from the internet.", nodes: ["vpc", "subnets-az", "nat-gateway"] },
    { id: "e2e-encryption", area: "Network and edge", stage: "enterprise", label: "Encryption in transit inside the VPC", why: "Regulated data and zero-trust policies assume the internal network can be breached.", nodes: ["tls-end-to-end", "mesh-istio-ambient"],
      pass: [{ "tls-mode": ["tls-end-to-end"] }, { compute: ["eks"], mesh: MESHED }] },
    { id: "egress", area: "Network and edge", stage: "enterprise", label: "Outbound traffic filtered to approved destinations", why: "Stops a compromised server from sending data anywhere it likes.", nodes: ["network-firewall", "dns-firewall"] },
    { id: "private-connectivity", area: "Network and edge", stage: "enterprise", label: "Private connectivity for offices and partners", why: "Internal systems never need to be on the public internet.", nodes: ["site-to-site-vpn", "direct-connect", "sse-ztna"] },

    // Identity and security
    { id: "idp", area: "Identity and security", stage: "startup", label: "Managed sign-in, not hand-rolled auth", why: "Password storage, MFA and account recovery are easy to get dangerously wrong.", nodes: ["cognito", "auth0", "okta"], fail: { idp: ["roll-your-own-auth"] } },
    { id: "least-privilege", area: "Identity and security", stage: "startup", label: "One least-privilege IAM role per service", why: "A compromised service can only touch what it needs.", nodes: ["iam", "pod-identity"] },
    { id: "secrets", area: "Identity and security", stage: "startup", label: "Secrets in a secrets manager, never in code or images", why: "Leaked repositories and images are a leading cause of breaches.", nodes: ["secrets-manager", "k8s-config-secrets", "ci-secrets"] },
    { id: "audit", area: "Identity and security", stage: "startup", label: "An audit trail of every AWS API call", why: "The first question in any incident is what changed and who did it.", nodes: ["cloudtrail"] },
    { id: "admin-access", area: "Identity and security", stage: "startup", label: "No SSH from the internet; audited admin access", why: "Open port 22 is scanned within minutes.", nodes: ["bastion-ssm"] },
    { id: "accounts", area: "Identity and security", stage: "growth", label: "Separate accounts for production, staging and security logs", why: "Limits the blast radius of mistakes and leaked keys.", nodes: ["landing-zone"] },
    { id: "threats", area: "Identity and security", stage: "growth", label: "Threat detection and configuration checks in every account", why: "Finds leaked keys, crypto miners and public buckets continuously.", nodes: ["guardduty-securityhub"] },
    { id: "kms", area: "Identity and security", stage: "growth", label: "Encryption at rest with keys you control", why: "Most security reviews ask for it, and key policies add a second lock.", nodes: ["kms"] },

    // Reliability
    { id: "multi-az", area: "Reliability", stage: "startup", label: "Database and services in at least two Availability Zones", why: "One data center failing should not take you down.", nodes: ["ha-multi-az", "subnets-az"], fail: { ha: ["ha-single-az"] } },
    { id: "backups", area: "Reliability", stage: "startup", label: "Backups with a restore you have actually tested", why: "Replication copies mistakes; only backups undo them.", nodes: ["aws-backup"] },
    { id: "health-checks", area: "Reliability", stage: "startup", label: "Health checks so traffic only reaches healthy copies", why: "Bad instances or pods are removed automatically.", nodes: ["alb", "k8s-pod"] },
    { id: "pooling", area: "Reliability", stage: "growth", label: "Database connection pooling for bursty compute", why: "Spikes otherwise exhaust database connections.", nodes: ["rds-proxy", "pgbouncer"], fail: { compute: ["lambda"], db: ["aurora-postgres"], pooling: ["no-pooler"] } },
    { id: "autoscaling", area: "Reliability", stage: "growth", label: "Autoscaling on load, with headroom for spikes", why: "Latency stays flat without paying for peak all day.", nodes: ["k8s-autoscaling", "karpenter", "ecs-fargate"] },
    { id: "retries-dlq", area: "Reliability", stage: "growth", label: "Retries with backoff and dead-letter queues", why: "Transient failures heal; poison messages stop blocking work.", nodes: ["dlq", "retries-backoff"] },
    { id: "breakers", area: "Reliability", stage: "growth", label: "Timeouts and circuit breakers between services", why: "One slow dependency should not exhaust every caller.", nodes: ["circuit-breaker", "bulkhead"] },
    { id: "cache", area: "Reliability", stage: "growth", label: "A cache in front of hot reads", why: "Keeps the database out of the hot path for repeated reads.", nodes: ["elasticache-valkey", "cache-aside"], fail: { cache: ["no-cache"] } },
    { id: "dr", area: "Reliability", stage: "enterprise", label: "Recovery plan for losing a whole Region", why: "Large customers ask for a written RTO and RPO, and proof.", nodes: ["ha-multi-region", "aws-backup"], pass: { ha: ["ha-multi-region"] } },

    // Kubernetes (only with EKS)
    { id: "k8s-probes", area: "Kubernetes", stage: "startup", when: { compute: ["eks"] }, label: "Requests, limits and probes on every pod", why: "Without them the scheduler overpacks nodes and broken pods get traffic.", nodes: ["k8s-pod"] },
    { id: "k8s-pdb", area: "Kubernetes", stage: "growth", when: { compute: ["eks"] }, label: "Disruption budgets and zone spread for every Deployment", why: "Node upgrades and consolidation otherwise drain every replica at once.", nodes: ["k8s-deployment"] },
    { id: "k8s-identity", area: "Kubernetes", stage: "growth", when: { compute: ["eks"] }, label: "IAM role per service account, IMDS blocked from pods", why: "Pods must not borrow the node's permissions.", nodes: ["pod-identity"] },
    { id: "k8s-netpol", area: "Kubernetes", stage: "growth", when: { compute: ["eks"] }, label: "Default-deny NetworkPolicies per namespace", why: "A compromised pod cannot probe the rest of the cluster.", nodes: ["k8s-network-policy"] },
    { id: "k8s-upgrades", area: "Kubernetes", stage: "growth", when: { compute: ["eks"] }, label: "A routine for cluster version upgrades", why: "Old versions move to expensive extended support, then stop.", nodes: ["k8s-control-plane"] },
    { id: "k8s-policy", area: "Kubernetes", stage: "enterprise", when: { compute: ["eks"] }, label: "Admission policies (restricted Pod Security, trusted images)", why: "Unsafe manifests are rejected before they run.", nodes: ["k8s-admission-policy", "k8s-rbac-namespaces"] },
    { id: "k8s-mesh", area: "Kubernetes", stage: "enterprise", when: { compute: ["eks"], arch: ["microservices"] }, label: "Service mesh for mTLS and traffic control between services", why: "Consistent encryption, identity and retries across many services.", nodes: ["mesh-istio-ambient", "mesh-istio-sidecar", "mesh-linkerd"], pass: { mesh: MESHED } },

    // Observability and operations
    { id: "logs-metrics", area: "Observability and operations", stage: "startup", label: "Central logs, metrics and alarms on user-facing errors", why: "You hear about outages from alerts, not from customers.", nodes: ["cloudwatch", "observability", "k8s-observability"] },
    { id: "tracing", area: "Observability and operations", stage: "growth", label: "Distributed tracing across services", why: "Shows which hop made a request slow or fail.", nodes: ["tracing-otel"] },
    { id: "slo", area: "Observability and operations", stage: "growth", label: "SLOs and error budgets for key journeys", why: "Turns \"is it reliable enough?\" into a number teams agree on.", nodes: ["slo-error-budget"] },
    { id: "oncall", area: "Observability and operations", stage: "growth", label: "On-call rotation, incident process and blameless postmortems", why: "Someone is always responsible, and incidents become fixes.", nodes: ["incident-response", "postmortem"] },
    { id: "rum", area: "Observability and operations", stage: "growth", label: "Real-user monitoring of page speed and errors", why: "Server metrics miss slow phones and broken JavaScript.", nodes: ["rum-observability", "core-web-vitals"] },

    // Delivery
    { id: "ci", area: "Delivery", stage: "startup", label: "CI with tests and security scans on every pull request", why: "Broken or vulnerable code is caught before merge.", nodes: ["ci-test", "ci-security", "branch-protection"] },
    { id: "iac", area: "Delivery", stage: "startup", label: "Infrastructure as code, reviewed like application code", why: "Environments are reproducible and changes are audited.", nodes: ["iac"] },
    { id: "ci-oidc", area: "Delivery", stage: "startup", label: "CI deploys with short-lived credentials (OIDC)", why: "No long-lived cloud keys sitting in CI secrets.", nodes: ["ci-oidc"] },
    { id: "migrations", area: "Delivery", stage: "startup", label: "Backward-compatible database migrations", why: "Deploys and rollbacks never break the running version.", nodes: ["db-migrations"] },
    { id: "safe-deploys", area: "Delivery", stage: "growth", label: "Rolling, blue/green or canary deploys with automatic rollback", why: "A bad release reaches a few users, not all of them.", nodes: ["deploy-canary", "deploy-bluegreen", "auto-rollback"] },
    { id: "flags", area: "Delivery", stage: "growth", label: "Feature flags and kill switches", why: "Turn a broken feature off in seconds without a deploy.", nodes: ["flag-rollout", "feature-flags"] },
    { id: "supply-chain", area: "Delivery", stage: "enterprise", label: "Signed artifacts, SBOMs and pinned dependencies", why: "Proves what is running and where it came from.", nodes: ["artifact-signing", "supply-chain"] },

    // Data and product services
    { id: "search", area: "Data and product services", stage: "growth", label: "Search served from a search index, not the main database", why: "Relevance, typos and facets at speed, without loading the database.", nodes: ["opensearch"] },
    { id: "email", area: "Data and product services", stage: "startup", label: "Authenticated transactional email (SPF, DKIM, DMARC)", why: "Password resets and receipts must land in the inbox.", nodes: ["ses-email"] },
    { id: "jobs", area: "Data and product services", stage: "growth", label: "Background jobs and workflows outside request handlers", why: "Slow or multi-step work is retried and visible, not lost on a timeout.", nodes: ["workflows", "sqs"] },

    // Cost
    { id: "budgets", area: "Cost", stage: "startup", label: "Budgets, anomaly alerts and cost tags per team", why: "Surprises are caught in days, not on the monthly bill.", nodes: ["cost-management"] },
    { id: "commitments", area: "Cost", stage: "growth", label: "Savings Plans or Spot for steady and flexible capacity", why: "Steady workloads cost far less with commitments or Spot.", nodes: ["cost-management", "karpenter"] }
  ];
})(window.CATALOG);
