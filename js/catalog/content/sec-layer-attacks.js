/* Contextual attack vectors attached to individual bands across Infrastructure, Frontend, and Delivery.
   Each entry explains how attackers target that band, how to prevent it, and optionally flags live exposure
   against the user's current stack (`exposedWhen`) and links to a full Security tab walkthrough (`scenario`). */
(function (C) {
  "use strict";
  C.addLayerAttacks({
    // ---------------- INFRASTRUCTURE ----------------
    edge: [
      {
        id: "atk-edge-ddos",
        name: "Volumetric SYN/UDP & L7 HTTP Floods",
        surface: "DNS / CDN / WAF",
        how: "Botnets flood public edge IPs with malformed L3/L4 packets or randomized cache-busting GET URLs to exhaust origin links and compute.",
        prevent: "Keep AWS Shield active for L3/L4 scrubbing, put CloudFront in front to absorb cacheable GETs and hide origin IPs, and enable WAF rate-based rules.",
        defenses: ["shield", "cloudfront", "waf", "ddos-mitigation"],
        exposedWhen: [{ off: ["waf"] }, { off: ["cloudfront"] }],
        scenario: "sec-ddos"
      },
      {
        id: "atk-edge-origin-bypass",
        name: "Direct-to-Origin IP Bypass",
        surface: "CloudFront → ALB",
        how: "Attackers query historical DNS or certificate transparency logs for your raw ALB IP and attack it directly, bypassing CloudFront and WAF completely.",
        prevent: "Restrict the ALB security group to the CloudFront managed prefix list and verify a secret custom Origin-Verify header on the listener.",
        defenses: ["cloudfront", "sg-lb", "waf"],
        scenario: "sec-ddos"
      },
      {
        id: "atk-edge-dns-hijack",
        name: "Subdomain Takeover & DNS Cache Spoofing",
        surface: "Route 53 / DNS",
        how: "Dangling CNAME records pointing to deleted S3 buckets or CloudFront distributions let an attacker claim the target and serve scripts on your domain.",
        prevent: "Use Route 53 Alias records, delete DNS entries before tearing down targets, and turn on DNSSEC.",
        defenses: ["route53", "cloudfront"]
      }
    ],
    auth: [
      {
        id: "atk-auth-stuffing",
        name: "Credential Stuffing & Brute Force",
        surface: "/login / /oauth/token",
        how: "Bots replay leaked password dumps from unrelated breaches across thousands of proxy IPs to take over accounts with reused passwords.",
        prevent: "Use a managed IdP (Cognito/Auth0/Okta) with compromised-credential detection, MFA/Passkeys, and per-account + WAF rate limits.",
        defenses: ["cognito", "auth0", "waf"],
        exposedWhen: { idp: ["roll-your-own-auth"] },
        scenario: "sec-auth-jwt"
      },
      {
        id: "atk-auth-jwt-alg",
        name: "JWT Forgery & Algorithm Confusion",
        surface: "Bearer Token Verification",
        how: "Attackers rewrite JWT claims with alg: 'none', swap RS256 for HS256 signed with your public key, or replay tokens intended for another audience.",
        prevent: "Pin allowed asymmetric algorithms (RS256/EdDSA), validate iss/aud/exp using rotated JWKS public keys, and keep access tokens short-lived.",
        defenses: ["jwt", "user-token-auth"],
        scenario: "sec-auth-jwt"
      }
    ],
    network: [
      {
        id: "atk-net-port-scan",
        name: "Internet Scanning & Exposed Internal Ports",
        surface: "Public Subnets / Security Groups",
        how: "Automated scanners sweep public IPv4/IPv6 ranges within seconds of boot looking for open port 22 (SSH), 5432 (Postgres), or 6379 (Redis/Valkey).",
        prevent: "Place app and database workloads strictly in private subnets, deny all ingress except 443 at the edge, and lock down NACLs + Security Groups.",
        defenses: ["vpc", "subnets-az", "sg-lb", "nacl-public"]
      },
      {
        id: "atk-net-ipv6-egress",
        name: "IPv6 Public Exposure / Unfiltered Outbound C2",
        surface: "Dual-Stack / NAT / Egress",
        how: "Because IPv6 addresses are globally routable without NAT, security groups and NACLs that were only tightened for IPv4 can leave IPv6 paths wide open, and unrestricted outbound rules let malware call home over IPv6.",
        prevent: "Use Egress-Only Internet Gateways for IPv6 private subnets, keep default-deny inbound SGs with an IPv6 twin for every IPv4 rule, and inspect outbound traffic cleanly.",
        defenses: ["egress-only-igw", "ip-dual-stack", "network-firewall"]
      }
    ],
    "load-balancing": [
      {
        id: "atk-lb-tls-downgrade",
        name: "Plaintext Origin Eavesdropping & Header Spoofing",
        surface: "Edge → Load Balancer",
        how: "Ending TLS at the edge and speaking plain HTTP between CloudFront/ALB lets an attacker on a compromised hop sniff tokens or forge X-Forwarded-* headers.",
        prevent: "Use TLS at least to the load balancer (or end-to-end inside the VPC) with ACM certificates and strip untrusted proxy headers at entry.",
        defenses: ["tls-at-lb", "tls-end-to-end", "acm"],
        exposedWhen: { "tls-mode": ["tls-edge-only"], on: ["cloudfront"] }
      },
      {
        id: "atk-lb-smuggling",
        name: "HTTP Request Smuggling & Slowloris Exhaustion",
        surface: "Reverse Proxy / ALB / API Gateway",
        how: "Conflicting Content-Length / Transfer-Encoding headers or trickle-fed slowloris connections tie up backend worker threads or slip past routing checks.",
        prevent: "Let ALB/CloudFront normalize strict HTTP/2 & header parsing with short client timeouts, and avoid NLB-direct HTTP pass-through without an HTTP WAF.",
        defenses: ["alb", "api-gateway", "waf"],
        exposedWhen: { lb: ["nlb"], off: ["cloudfront"] },
        scenario: "sec-ddos"
      }
    ],
    middle: [
      {
        id: "atk-mid-graphql-depth",
        name: "GraphQL Introspection, Deep Nesting & Batching DoS",
        surface: "GraphQL / BFF Gateway",
        how: "Deeply nested recursive queries (user → friends → posts → author...) or giant aliased batches amplify one small HTTP call into thousands of DB hits.",
        prevent: "Disable production introspection, enforce query depth and cost limits, persist-query allowlist hot operations, and enforce authz per resolver.",
        defenses: ["graphql-gateway", "bff", "rate-limiting"]
      },
      {
        id: "atk-mid-bola",
        name: "Missing Object-Level Authz on Direct Routes",
        surface: "BFF / API Middle Layer",
        how: "Bypassing a middle BFF or trusting raw userId fields from JSON payloads lets a valid caller query another user's records (BOLA/IDOR).",
        prevent: "Centralize session-to-claim translation in a BFF and always re-verify object ownership inside backend services.",
        defenses: ["bff", "object-level-authz", "user-token-auth"],
        scenario: "sec-bola-idor"
      }
    ],
    compute: [
      {
        id: "atk-comp-ssrf",
        name: "SSRF to Cloud Metadata (169.254.169.254)",
        surface: "App Runtime / Outbound Fetch",
        how: "Attackers feed internal IPs or 169.254.169.254 into webhook/preview URL fetchers to extract IAM role credentials or probe private VPC endpoints.",
        prevent: "Enforce IMDSv2 (hop limit 1), resolve DNS + block private/link-local IPs before connecting, disable 302 redirects, and scope service IAM roles tightly.",
        defenses: ["ssrf-egress-controls", "iam", "least-privilege"],
        scenario: "sec-ssrf-imds"
      },
      {
        id: "atk-comp-bola",
        name: "BOLA / IDOR & Mass Assignment",
        surface: "API Handlers",
        how: "Calling /orders/{otherId} or passing extra fields like role=admin in PATCH payloads abuses handlers that check login without checking object ownership.",
        prevent: "Scope every query by verified auth.sub/tenantId and whitelist writable fields via strict DTO schemas.",
        defenses: ["object-level-authz", "defense-in-depth"],
        scenario: "sec-bola-idor"
      },
      {
        id: "atk-comp-sticky",
        name: "Session Fixation & Sticky Stateful Sessions",
        surface: "Stateful Compute / Session Lifecycle",
        how: "An attacker plants a known session ID in the victim's browser before login (for example a cookie tossed from a sibling subdomain); if the app promotes that same pre-login ID to authenticated without rotating it, the attacker who chose the ID can impersonate the victim. Pinning sessions in server memory also makes revocation slow and lets bursts exhaust one sticky instance.",
        prevent: "Rotate the session ID at login and on privilege changes, scope cookies with the __Host- prefix, keep compute stateless, and externalize sessions to an encrypted Valkey/BFF store so revocation is immediate.",
        defenses: ["auth-cookies", "stateless", "elasticache-valkey"],
        exposedWhen: { state: ["stateful"] }
      }
    ],
    async: [
      {
        id: "atk-async-poison",
        name: "Poison Pill Queues & Unverified Webhook Events",
        surface: "SQS / SNS / EventBridge / Kafka",
        how: "Spoofed webhook events or crafted malformed messages trigger infinite retry loops, starving valid background jobs and hiding security failures.",
        prevent: "Verify webhook HMAC signatures at ingestion, validate message schemas, cap maxReceiveCount into a DLQ, and encrypt queues with KMS.",
        defenses: ["dlq", "sqs", "kms", "backpressure"]
      }
    ],
    caching: [
      {
        id: "atk-cache-poison",
        name: "Cache Poisoning & Unencrypted In-Transit Cache",
        surface: "Edge / Valkey / Memcached",
        how: "Unkeyed headers change a response stored under a shared key, serving malicious redirects to every visitor; Memcached also has no client authentication (AUTH), and its in-transit TLS must be switched on when the cluster is created, so plaintext is the default.",
        prevent: "Include only explicit safe inputs in cache keys, never cache personalized/authenticated responses publicly, and require TLS + AUTH in Valkey (Memcached offers no AUTH).",
        defenses: ["elasticache-valkey", "cloudfront"]
      }
    ],
    data: [
      {
        id: "atk-data-sqli",
        name: "SQL & NoSQL Injection",
        surface: "Aurora / DocumentDB Queries",
        how: "Concatenated inputs or unvalidated JSON operator objects rewrite query logic to dump tables or bypass filters.",
        prevent: "Always use parameterized prepared statements, validate incoming JSON types, enforce least-privilege DB roles, and use Postgres Row-Level Security to limit the blast radius if a query goes wrong.",
        defenses: ["parameterized-queries", "aurora-postgres", "least-privilege"],
        scenario: "sec-injection"
      },
      {
        id: "atk-data-pool-exhaust",
        name: "Connection Slot Exhaustion under Burst",
        surface: "Serverless → Relational DB",
        how: "Bursty Lambda spikes or attacker-induced slow queries open thousands of direct Postgres connections until the DB rejects legitimate traffic.",
        prevent: "Put RDS Proxy or PgBouncer in front of relational databases, enforce query timeouts, and use least-privilege DB credentials via Secrets Manager.",
        defenses: ["rds-proxy", "secrets-manager", "sg-data"],
        exposedWhen: { compute: ["lambda"], db: ["aurora-postgres"], pooling: ["no-pooler"] }
      }
    ],
    kubernetes: [
      {
        id: "atk-k8s-lateral",
        name: "Lateral Pod Movement & Sniffing inside EKS",
        surface: "Pod-to-Pod East-West Traffic",
        how: "Once one container is compromised via a dependency or SSRF bug, a flat cluster network lets it scan neighboring pods, Redis, or unencrypted internal services.",
        prevent: "Apply default-deny NetworkPolicies per namespace, adopt a service mesh (Istio Ambient / Linkerd) for SPIFFE mTLS, and enforce restricted Pod Security Admission.",
        defenses: ["k8s-network-policy", "mesh-istio-ambient", "k8s-admission-policy", "zero-trust"],
        exposedWhen: { compute: ["eks"], mesh: ["mesh-none"] }
      },
      {
        id: "atk-k8s-imds",
        name: "Pod Stealing Node IAM Role via IMDS",
        surface: "Pod → Worker Node Role",
        how: "If IMDSv2 hop limit is >1 and Pod Identity is missing, a compromised container queries 169.254.169.254 and inherits permissions meant for the whole cluster node.",
        prevent: "Use EKS Pod Identity per service account, enforce IMDSv2 hop limit 1, and block 169.254.169.254 in pod egress NetworkPolicies.",
        defenses: ["pod-identity", "ssrf-egress-controls", "k8s-network-policy"],
        scenario: "sec-ssrf-imds"
      }
    ],
    "private-access": [
      {
        id: "atk-priv-ssh",
        name: "Exposed SSH Port 22 & Unaudited Bastion Keys",
        surface: "Admin Access",
        how: "Long-lived static SSH keys leak off laptops and open port 22 bastions face continuous brute-force and CVE scanning from the public internet.",
        prevent: "Close port 22 completely and replace SSH bastions with AWS Systems Manager Session Manager or short-lived Identity-Aware ZTNA proxies with full session logs.",
        defenses: ["bastion-ssm", "sse-ztna", "cloudtrail"]
      },
      {
        id: "atk-priv-egress",
        name: "Data Exfiltration via Unfiltered Outbound Traffic",
        surface: "VPC Egress / DNS",
        how: "Malware or compromised services exfiltrate database dumps over raw outbound HTTPS or encoded DNS queries if egress is open to 0.0.0.0/0.",
        prevent: "Filter outbound traffic with Network Firewall + DNS Firewall domain allowlists and block unexpected private-to-internet routes.",
        defenses: ["network-firewall", "dns-firewall", "guardduty-securityhub"]
      }
    ],

    // ---------------- FRONTEND ----------------
    "fe-build": [
      {
        id: "atk-febuild-sourcemaps",
        name: "Leaked Secrets & Public Production Source Maps",
        surface: "Bundler Output / Client JS",
        how: "Mistakenly bundling server API keys or uploading .map files publicly gives attackers internal comments, API routes, and unreleased business logic.",
        prevent: "Keep private keys strictly on backend servers, verify build output with CI secret scanning, and upload source maps only to private error trackers.",
        defenses: ["bundler", "ci-secrets", "secrets-manager"]
      }
    ],
    "fe-connection": [
      {
        id: "atk-feconn-downgrade",
        name: "TLS Stripping & Public Wi-Fi Interception",
        surface: "HTTP → TLS 1.3 Handshake",
        how: "An on-path attacker on coffee-shop Wi-Fi intercepts an initial plain HTTP navigation before HTTPS redirect to steal cookies or inject scripts.",
        prevent: "Serve Strict-Transport-Security (HSTS) with preload, auto-renew TLS 1.3 certificates cleanly, and reject weak legacy ciphers.",
        defenses: ["tls-handshake", "tls-certificates", "security-headers"]
      }
    ],
    "fe-edge": [
      {
        id: "atk-feedg-clickjack",
        name: "Clickjacking & Missing Security Headers",
        surface: "CDN / Edge Middleware",
        how: "An attacker embeds your sensitive settings page inside an invisible iframe and tricks users into clicking masked buttons.",
        prevent: "Set Content-Security-Policy frame-ancestors 'none', HSTS, X-Content-Type-Options: nosniff, and strict Referrer-Policy at the edge.",
        defenses: ["security-headers", "csp-policy", "fe-waf"],
        scenario: "sec-xss"
      }
    ],
    "fe-rendering": [
      {
        id: "atk-ferend-ssr-leak",
        name: "SSR Cache Poisoning & Serialized State Leaks",
        surface: "SSR / CDN Shared Cache",
        how: "Caching an SSR page containing user-specific tokens or forgetting to escape __NEXT_DATA__/window JSON leaks one visitor's data or injects script.",
        prevent: "Send Cache-Control: private, no-store on personalized SSR HTML, sanitize embedded JSON tags (< → \\u003c), and strip cookies on public cacheable routes.",
        defenses: ["render-ssr", "fe-cdn", "csp-policy"],
        scenario: "sec-xss"
      }
    ],
    "fe-engine": [
      {
        id: "atk-feeng-domxss",
        name: "DOM XSS & Malicious CSS/HTML Sinks",
        surface: "DOM Parser / innerHTML / href",
        how: "Client-side routing or rich text passes untrusted URL params or comments straight into innerHTML or javascript: links inside the browser engine.",
        prevent: "Bind untrusted text safely via textContent/framework templates, allow only http/https schemes on URLs, and enforce CSP nonces + Trusted Types.",
        defenses: ["dom-tree", "csp-policy", "security-headers"],
        scenario: "sec-xss"
      }
    ],
    "fe-runtime": [
      {
        id: "atk-ferun-storage",
        name: "Token Theft from localStorage & Open Tabs",
        surface: "Browser Storage",
        how: "Any XSS gadget, compromised npm package, or browser extension can freely read JWTs and refresh tokens stored inside localStorage or sessionStorage.",
        prevent: "Move session credentials out of JS-readable web storage into HttpOnly, Secure, SameSite cookies managed by a BFF.",
        defenses: ["auth-cookies", "storage-cookies", "fe-bff"],
        exposedWhen: { storage: ["storage-local", "storage-session"] },
        scenario: "sec-xss"
      },
      {
        id: "atk-ferun-3p",
        name: "Third-Party Script Supply-Chain Tampering (Magecart)",
        surface: "Analytics / Chat / Third-Party JS",
        how: "A compromised third-party marketing tag skims payment forms, keystrokes, or session headers directly inside your visitors' checkout page.",
        prevent: "Minimize third-party scripts, pin hashes with Subresource Integrity (SRI), restrict script-src & connect-src via CSP, and isolate payment fields in PCI iframes.",
        defenses: ["load-third-party", "csp-policy"]
      }
    ],
    "fe-bridge": [
      {
        id: "atk-febridge-cors",
        name: "Over-Permissive CORS & Cross-Site Mutations (CSRF)",
        surface: "Browser → API Bridge",
        how: "Reflecting any Origin header alongside Access-Control-Allow-Credentials: true or omitting CSRF/SameSite checks lets rogue tabs call authenticated APIs.",
        prevent: "Enforce exact-origin CORS allowlists, SameSite=Lax/Strict cookies, Origin header validation, and per-session CSRF tokens.",
        defenses: ["cors-sop", "csrf-protection", "fe-bff"],
        scenario: "sec-csrf-session"
      }
    ],

    // ---------------- DELIVERY ----------------
    "dl-code": [
      {
        id: "atk-dl-secret",
        name: "Accidental Credential Commits & Typosquat Packages",
        surface: "Developer Laptop / Lockfiles",
        how: "An API key committed in git history stays exposed to anyone with repo read access, while typosquatted packages run install scripts immediately.",
        prevent: "Run pre-commit secret hooks locally, verify package hashes via lockfiles (npm ci), and rotate any exposed key immediately.",
        defenses: ["local-checks", "ci-secrets", "supply-chain"],
        scenario: "sec-supply-chain"
      }
    ],
    "dl-branching": [
      {
        id: "atk-dl-unreviewed",
        name: "Direct Push to Main & Self-Approved Malicious PRs",
        surface: "Git Branching / PR Review",
        how: "Without strict branch protection and CODEOWNERS, one compromised developer token can push backdoored code straight to production.",
        prevent: "Require signed commits or protected main branches with mandatory CODEOWNERS approval and passing CI checks before merge.",
        defenses: ["branch-protection", "codeowners", "pull-request"],
        scenario: "sec-supply-chain"
      }
    ],
    "dl-ci": [
      {
        id: "atk-dl-ci-pwn",
        name: "CI Key Theft & Unpinned Workflow Actions",
        surface: "CI Runner / Third-Party Actions",
        how: "Untrusted pull requests running in privileged runners or unpinned @v3 actions exfiltrate static AWS keys stored in repository secrets.",
        prevent: "Replace static cloud secrets with short-lived OIDC federation, pin third-party actions by full commit SHA, and block secret leaks + critical CVEs in PR checks.",
        defenses: ["ci-oidc", "ci-secrets", "ci-security"],
        scenario: "sec-supply-chain"
      }
    ],
    "dl-release": [
      {
        id: "atk-dl-unsigned",
        name: "Unsigned Artifacts & Mutable Container Tags (:latest)",
        surface: "Registry / Versioning",
        how: "Overwriting a mutable :latest tag swaps unreviewed code into production without changing deployment manifests.",
        prevent: "Enable immutable registry tags, deploy by immutable SHA-256 digest, attach SBOMs, and cryptographically sign releases with Cosign.",
        defenses: ["artifact-signing", "artifact-registry", "supply-chain"],
        scenario: "sec-supply-chain"
      }
    ],
    "dl-deploy": [
      {
        id: "atk-dl-gitops-drift",
        name: "Privileged Manual Prod Deploys & Drift Bypass",
        surface: "CD Pipeline → Production",
        how: "Giving engineers or CI push scripts broad cluster-admin access allows manual hot-edits that skip audit trails and admission controls.",
        prevent: "Use least-privilege GitOps controllers watching signed commits, enforce EKS Pod Security & signature admission policies, and record everything in CloudTrail.",
        defenses: ["deploy-gitops", "k8s-admission-policy", "cloudtrail"]
      }
    ],
    "dl-progressive": [
      {
        id: "atk-dl-flag-leak",
        name: "Leaked Unreleased Features & Client Flag Spoofing",
        surface: "Feature Flags / Client SDK",
        how: "Evaluating sensitive admin or paid-tier flags strictly on the client lets attackers flip flags in memory or discover unreleased endpoints in flag payloads.",
        prevent: "Evaluate authorization and paid-tier entitlements on the server, expose only user-scoped flag booleans to browsers, and protect kill switches with RBAC.",
        defenses: ["feature-flags", "flag-rollout", "user-token-auth"]
      }
    ]
  });
})(window.CATALOG);
