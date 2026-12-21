/* Security walkthrough scenarios (8 cards on the Security tab, Modeled on sd-questions.js). */
(function (C) {
  "use strict";
  C.addSecurityScenarios({
    "sec-ddos": {
      id: "sec-ddos",
      title: "DDoS: Volumetric & HTTP floods",
      surface: "Edge & Network",
      prompt: "Keep your app reachable during massive network floods and randomized HTTP bursts by dropping malicious packets at the edge before they ever touch your VPC.",
      mechanism: {
        entry: "Distributed botnets flood public IPs with half-open TCP SYNs, amplified UDP packets, slowloris headers, or high-rate HTTP GET/POST calls.",
        steps: [
          "Volumetric bots saturate ISP links or exhaust stateful firewall and load-balancer connection tables (SYN floods).",
          "Application-layer bots mimic browsers, send cache-busting query strings, or hold connections open with slow partial headers.",
          "Heavy uncached requests (search, login, SSR) pass through to compute and exhaust CPU or database connection pools."
        ],
        goal: "Knock the service offline for real users (503/504 timeouts) or trigger runaway autoscaling bills."
      },
      impact: {
        blastRadius: [
          "Legitimate users see timeouts (504 Gateway Timeout) or 503 Service Unavailable as connection queues fill.",
          "Unbounded autoscaling spins up compute and exhausts database connections while still serving bots.",
          "If attackers discover your raw origin IP, edge WAF and CDN defenses are bypassed completely."
        ],
        signals: [
          "Sudden spike in 429 Too Many Requests and 504 Gateway Timeout responses at the edge.",
          "Surge in ALB RejectedConnectionCount, TargetResponseTime, and HTTPCode_ELB_5XX_Count.",
          "Low CloudFront cache hit ratio accompanied by unique randomized query parameters."
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", "tls-mode": "tls-at-lb", middle: "direct-to-service", compute: "ecs-fargate", arch: "monolith", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: [],
        why: "AWS Shield drops volumetric L3/L4 floods at anycast PoPs, CloudFront absorbs cacheable bursts and shields the origin IP, WAF rate-based rules drop L7 bot floods with 429 before your ALB, and Valkey + RDS Proxy prevent origin spikes from exhausting Aurora."
      },
      defenses: [
        { id: "shield", why: "Absorbs SYN floods and UDP amplification at global anycast locations before packets enter your Region." },
        { id: "cloudfront", why: "Buffers slowloris clients, serves cached content at the edge, and normalizes cache keys." },
        { id: "waf", why: "Applies per-IP rate limits, geo/bot rules, and managed signatures to block abusive L7 traffic with 403/429." },
        { id: "ddos-mitigation", why: "Coordinates edge scrubbing, origin cloaking, and graceful load shedding across layers." },
        { id: "rate-limiting", why: "Enforces fine-grained per-API-key or per-endpoint quotas inside your service for authenticated floods." }
      ],
      tradeoffs: [
        { a: "Strict WAF rate threshold", b: "Challenge (CAPTCHA/JS) first", pickA: "During an active API flood when cheap instant 429 drops are critical.", pickB: "For interactive web traffic where corporate NATs or schools share one public IP." },
        { a: "Auto-scale origin aggressively", b: "Shed load at edge + cache stale", pickA: "During genuine seasonal traffic spikes from real customers.", pickB: "During suspected bot floods, so you do not scale up and amplify your cloud bill." }
      ],
      bypasses: [
        {
          title: "Direct-to-origin IP bypass",
          detail: "Attackers query historical DNS or TLS certificate logs to hit your ALB IP directly, skipping CloudFront and edge WAF.",
          mitigation: "Restrict ALB security groups to the CloudFront managed prefix list AND validate a secret Origin-Verify header in ALB listener rules."
        },
        {
          title: "Cache-busting query strings (?_=12345)",
          detail: "Appending random unused parameters forces the CDN to forward every request to the origin.",
          mitigation: "Configure CloudFront cache policies to whitelist only known query parameters and ignore all others."
        }
      ],
      ladder: [
        { tier: "Baseline", changes: ["Put CloudFront and AWS Shield in front of the ALB", "Enable WAF rate-based rules returning 429 Too Many Requests", "Close non-HTTPS ports in edge security groups"] },
        { tier: "Defense in depth", changes: ["Cloak the origin ALB with CloudFront prefix-list ingress + custom origin header", "Normalize cache keys and strip unknown query strings", "Configure ALB idle timeouts and RDS Proxy connection limits"] },
        { tier: "Zero trust", changes: ["Adopt Shield Advanced response-team runbooks and automated adaptive bot challenges", "Isolate critical checkout/auth flows onto dedicated bulkheads with strict quotas"] }
      ]
    },

    "sec-xss": {
      id: "sec-xss",
      title: "XSS & Browser Script Injection",
      surface: "Frontend",
      prompt: "Prevent untrusted text from executing as JavaScript inside a visitor's browser by combining context-aware output encoding, safe DOM APIs, strict CSP nonces, and HttpOnly cookies.",
      mechanism: {
        entry: "An attacker saves malicious markup in a profile field, comment, URL hash, or third-party widget loaded by the page.",
        steps: [
          "Server-rendered HTML or client JavaScript inserts the untrusted string via raw HTML interpolation or element.innerHTML.",
          "The browser's HTML/JS parser treats the injected markup as executable script running under your site's origin.",
          "The script reads DOM data, calls authenticated APIs as the victim, or attempts to exfiltrate tokens via fetch."
        ],
        goal: "Hijack user sessions, perform actions on the victim's behalf, or steal sensitive page data."
      },
      impact: {
        blastRadius: [
          "Complete account takeover for every user who views a poisoned page (wormable stored XSS).",
          "LocalStorage or non-HttpOnly tokens are silently read and sent to attacker servers.",
          "Attackers forge legitimate user actions with valid CSRF tokens from inside the real origin."
        ],
        signals: [
          "CSP violation reports (POST telemetry to your report-uri/report-to endpoint).",
          "Unexpected outbound connect-src blocks in browser security telemetry.",
          "WAF 403 blocks flagging suspicious script fragments in query/form fields."
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", "tls-mode": "tls-end-to-end", middle: "bff", compute: "ecs-fargate", arch: "monolith", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: [],
        why: "Keeping tokens out of browser JavaScript via a BFF and HttpOnly cookies removes the highest-value target, while strict edge security headers (CSP) and framework auto-escaping stop injected scripts from executing or exfiltrating data."
      },
      defenses: [
        { id: "csp-policy", why: "Stops inline scripts and unknown external script URLs from executing even if an injection bug slips into the HTML." },
        { id: "security-headers", why: "Delivers Content-Security-Policy and X-Content-Type-Options: nosniff consistently from the edge." },
        { id: "auth-cookies", why: "Marks session cookies HttpOnly so injected JavaScript cannot read or exfiltrate session identifiers." },
        { id: "bff", why: "Keeps OAuth access and refresh tokens server-side rather than storing them in web Storage." },
        { id: "waf", why: "Provides a coarse outer filter blocking common automated XSS probing payloads." }
      ],
      tradeoffs: [
        { a: "Strict nonce-based CSP", b: "Static CDN HTML caching", pickA: "When SSR or edge middleware can stamp a fresh cryptographic nonce per response.", pickB: "When serving purely static SPA HTML: use hash-based CSP or strict 'self' bundles with zero inline script." },
        { a: "Server-side HTML sanitizer", b: "Plain-text / Markdown rendering", pickA: "Only when users must author rich HTML (pair with a maintained allowlist sanitizer + sandboxed iframe).", pickB: "For 99% of fields: render text via safe DOM APIs (textContent) and never emit raw HTML." }
      ],
      bypasses: [
        {
          title: "Allowing 'unsafe-inline' or wildcards in CSP",
          detail: "Permitting unsafe-inline or trusting broad CDN hosts allows attackers to run inline payloads or load public JS gadgets.",
          mitigation: "Remove 'unsafe-inline', issue per-request nonces with 'strict-dynamic', and pin connect-src."
        },
        {
          title: "Dangerous DOM sinks and href='javascript:'",
          detail: "Framework auto-escaping protects text nodes, not user-supplied link URLs or dangerouslySetInnerHTML calls.",
          mitigation: "Allow only https:/http: URL schemes before rendering href attributes and enforce Trusted Types policies."
        }
      ],
      ladder: [
        { tier: "Baseline", changes: ["Use framework text bindings (never innerHTML) and validate URL schemes", "Store sessions in HttpOnly Secure cookies, not localStorage", "Serve X-Content-Type-Options: nosniff"] },
        { tier: "Defense in depth", changes: ["Deploy strict nonce/hash CSP blocking unsafe-inline and restricting connect-src", "Enable Content-Security-Policy-Report-Only first, monitor violations, then enforce", "Validate and sanitize rich-text inputs server-side"] },
        { tier: "Zero trust", changes: ["Enforce Trusted Types in CSP so raw DOM sinks throw at runtime", "Isolate untrusted user previews on a separate sandboxed origin"] }
      ]
    },

    "sec-csrf-session": {
      id: "sec-csrf-session",
      title: "CSRF & Session Hijacking",
      surface: "Frontend ↔ Auth",
      prompt: "Prevent rogue websites from silently triggering authenticated actions or reading API data by pairing SameSite HttpOnly cookies, Origin verification, and anti-CSRF tokens.",
      mechanism: {
        entry: "An already signed-in user visits a malicious third-party page containing a hidden auto-submitting form or cross-origin fetch.",
        steps: [
          "The third-party page submits a POST request to app.example.com/api/transfer.",
          "If cookies lack SameSite=Lax/Strict, the browser automatically attaches the victim's session cookie.",
          "Without Origin checks or an unguessable CSRF token, the server executes the action thinking the user clicked it."
        ],
        goal: "Change email/password, drain balances, or trigger admin actions using the victim's active cookie session."
      },
      impact: {
        blastRadius: [
          "Unauthorized state changes (transfers, role grants, account takeover via email change).",
          "Overly permissive CORS headers (Access-Control-Allow-Origin reflection + Credentials) let attackers read replies too.",
          "Unencrypted HTTP hops or missing Secure flag leak cookies to network eavesdroppers."
        ],
        signals: [
          "Elevated HTTP 403 Forbidden errors flagged as missing/invalid CSRF token or bad Origin header.",
          "Cross-origin requests carrying unexpected Sec-Fetch-Site: cross-site headers on mutation routes."
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", "tls-mode": "tls-end-to-end", middle: "bff", compute: "ecs-fargate", arch: "monolith", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: [],
        why: "The BFF holds upstream tokens securely while issuing HttpOnly, Secure, SameSite=Lax cookies to the browser, verifying Origin/Fetch-Metadata and CSRF tokens before forwarding state-changing calls."
      },
      defenses: [
        { id: "auth-cookies", why: "Uses HttpOnly, Secure, and SameSite=Lax/Strict attributes to protect cookies in transit and across sites." },
        { id: "csrf-protection", why: "Enforces Origin/Sec-Fetch-Site verification and per-session anti-CSRF tokens on every mutation." },
        { id: "cors-sop", why: "Restricts cross-origin credentialed reads via an exact origin allowlist and Vary: Origin." },
        { id: "bff", why: "Terminates browser cookie sessions at a single server-side boundary." },
        { id: "tls-end-to-end", why: "Prevents session interception anywhere along the network path." }
      ],
      tradeoffs: [
        { a: "SameSite=Strict", b: "SameSite=Lax + CSRF token", pickA: "For high-sensitivity banking or admin portals where external links should require re-auth.", pickB: "For consumer web apps where clicking a link from an email or search result should keep you logged in." },
        { a: "Cookie session + CSRF", b: "Authorization: Bearer header", pickA: "When paired with a BFF so tokens never enter JS memory.", pickB: "For first-party mobile apps or pure API clients (never store long-lived bearer tokens in XSS-accessible storage)." }
      ],
      bypasses: [
        {
          title: "State-changing GET handlers",
          detail: "Clicking a simple link on another site still sends SameSite=Lax cookies on top-level GET navigations.",
          mitigation: "Never mutate state in GET endpoints; require POST/PUT/DELETE with CSRF validation."
        },
        {
          title: "Sibling subdomain takeover + SameSite bypass",
          detail: "Cookies scoped with Domain=.example.com are still within the 'same site' for an attacker who controls old-blog.example.com.",
          mitigation: "Bind cookies to exact host (__Host- prefix), keep SameSite strict, and enforce CSRF tokens + Sec-Fetch-Site."
        }
      ],
      ladder: [
        { tier: "Baseline", changes: ["Mark every session cookie Secure; HttpOnly; SameSite=Lax", "Ensure GET routes never modify state", "Enforce strict exact-match CORS allowlists"] },
        { tier: "Defense in depth", changes: ["Check Origin and Sec-Fetch-Site headers on all state-changing routes", "Require a per-session anti-CSRF header token on unsafe HTTP methods", "Use __Host- cookie prefix to prevent subdomain overwriting"] },
        { tier: "Zero trust", changes: ["Adopt step-up WebAuthn/MFA re-authentication for sensitive actions", "Bind session lifetimes to short idle windows and anomaly detection"] }
      ]
    },

    "sec-injection": {
      id: "sec-injection",
      title: "SQL & NoSQL Injection",
      surface: "Backend → Data",
      prompt: "Eliminate database query injection by enforcing parameterized prepared statements, strict schema validation, and least-privilege database accounts.",
      mechanism: {
        entry: "User input from query params, JSON bodies, or HTTP headers reaches a backend data-access function.",
        steps: [
          "Application code builds a SQL query by concatenating strings or passes unvalidated JSON objects into a DocumentDB/MongoDB query.",
          "An attacker injects SQL syntax or query operator objects (e.g. comparison operators) into the field.",
          "The database parses the attacker's payload as query logic, returning unauthorized rows or altering records."
        ],
        goal: "Dump entire customer tables, bypass authentication queries, or modify/drop records."
      },
      impact: {
        blastRadius: [
          "Full database read/exfiltration across all tenants on the shared schema.",
          "Authentication bypass or destructive UPDATE/DELETE statements if the app connects as DB admin.",
          "Verbose 500 error messages expose internal schema names to automated scanners."
        ],
        signals: [
          "Spike in database syntax errors (HTTP 500) or unexpected 400 validation failures.",
          "Anomalous full-table scan alerts and slow-query spikes in database monitoring.",
          "WAF 403 blocks triggering AWSManagedRulesSQLiRuleSet."
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", "tls-mode": "tls-at-lb", middle: "bff", compute: "ecs-fargate", arch: "monolith", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: [],
        why: "WAF catches common automated probes at the edge, while parameterized queries inside Fargate, least-privilege IAM/DB roles through RDS Proxy, and Aurora keep untrusted inputs strictly separated from query structure."
      },
      defenses: [
        { id: "parameterized-queries", why: "Separates query syntax from user values so input is always bound safely as data." },
        { id: "least-privilege", why: "Prevents the app's DB role from running DDL (DROP/ALTER) or accessing other schemas." },
        { id: "waf", why: "Blocks noisy automated SQLi scanner traffic with 403 before it wastes app compute." },
        { id: "aurora-postgres", why: "Supports server-side prepared statements, IAM auth, and row-level security (RLS)." },
        { id: "rds-proxy", why: "Pools connections cleanly so rejected floods or slow scans do not exhaust database slots." }
      ],
      tradeoffs: [
        { a: "Parameterized raw SQL", b: "Strict ORM / query builder", pickA: "When you need predictable plans on complex queries—just keep every dynamic value in $1, $2 parameters.", pickB: "For CRUD endpoints so default methods auto-bind values (still avoid raw/unsafe escape hatches)." },
        { a: "Rely on WAF rules", b: "Fix every query in app code", pickA: "Only as short-lived virtual patching during an incident.", pickB: "Always: encoding tricks easily bypass WAF regexes, whereas bound parameters remove value-injection (dynamic identifiers still need allowlists)." }
      ],
      bypasses: [
        {
          title: "Concatenated ORDER BY, column, or table names",
          detail: "SQL bind parameters only hold values, so developers sometimes fall back to string interpolation for ?sort=price.",
          mitigation: "Map dynamic sort keys and columns through an explicit fixed dictionary allowlist on the server."
        },
        {
          title: "Unvalidated JSON objects in NoSQL filters",
          detail: "Checking if (!password) passes even when password is a JSON operator object instead of a string.",
          mitigation: "Enforce strict schema typing (reject objects where strings are expected with HTTP 400)."
        }
      ],
      ladder: [
        { tier: "Baseline", changes: ["Use parameterized queries / prepared statements everywhere", "Validate request body and query types strictly before DB calls", "Never return raw DB error messages in HTTP responses"] },
        { tier: "Defense in depth", changes: ["Run app DB connections under a non-superuser role scoped to needed tables", "Enable automated SAST taint analysis in CI pull requests", "Enable WAF SQLi rule sets for edge noise reduction"] },
        { tier: "Zero trust", changes: ["Enforce Postgres Row-Level Security (RLS) per tenant at the database engine", "Issue short-lived IAM DB auth tokens via RDS Proxy instead of static passwords"] }
      ]
    },

    "sec-auth-jwt": {
      id: "sec-auth-jwt",
      title: "Credential Stuffing & JWT Forgery",
      surface: "Identity & Auth",
      prompt: "Stop automated password-stuffing bots and token tampering using a managed identity provider, MFA, adaptive rate limits, and strict asymmetric JWT verification.",
      mechanism: {
        entry: "Attackers replay leaked username/password lists at /login or submit tampered Bearer tokens to protected APIs.",
        steps: [
          "Botnets spray credential pairs breached from other websites across login and password-reset endpoints.",
          "If login lacks rate-limiting/lockout and MFA, users who reuse breached passwords are taken over silently (password hashing strength only matters later, if the database itself leaks).",
          "On token APIs, poorly coded verifiers accept alg: 'none', wrong keys, or expired tokens without signature checks."
        ],
        goal: "Take over user accounts, mint forged admin tokens, or replay stolen tokens indefinitely."
      },
      impact: {
        blastRadius: [
          "Mass account takeover of users who reuse passwords across websites.",
          "Total authentication bypass if JWT signature algorithm validation can be tricked.",
          "Long-lived unrevokable access tokens stay valid even after a user resets their password."
        ],
        signals: [
          "Sudden burst of 401 Unauthorized responses on /login across thousands of distinct emails.",
          "Spike in 429 Too Many Requests on auth endpoints and anomalous impossible-travel logins.",
          "Spike in 401 invalid-signature or expired-token errors at API Gateway / BFF."
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", "tls-mode": "tls-end-to-end", middle: "bff", compute: "ecs-fargate", arch: "monolith", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: [],
        why: "Cognito provides battle-tested password hashing, MFA, and compromised-credential checks, WAF enforces tight per-route login rate limits, and the BFF strictly validates asymmetric JWT signatures (iss, aud, exp, alg)."
      },
      defenses: [
        { id: "cognito", why: "Handles managed password hashing, MFA, risk-based lockouts, and signed RS256 OIDC tokens automatically." },
        { id: "jwt", why: "Explains the three token segments and why signature, iss, aud, and exp verification are mandatory." },
        { id: "user-token-auth", why: "Validates Bearer JWTs against the IdP's JWKS public keys on every call." },
        { id: "waf", why: "Applies stricter rate-based rules specifically targeting /login and /oauth/token." }
      ],
      tradeoffs: [
        { a: "Stateless short-lived JWT (5–15 min)", b: "Stateful opaque session in Valkey", pickA: "When downstream microservices verify user claims locally without a central DB hop.", pickB: "When instant global logout and server-side revocation matter more than skipping a Valkey lookup." },
        { a: "Managed IdP (Cognito/Auth0)", b: "Custom password auth service", pickA: "Almost always—getting hashing, MFA, reset tokens, and key rotation right is error-prone.", pickB: "Rarely, only if strict compliance requires self-hosting an audited open-source IdP." }
      ],
      bypasses: [
        {
          title: "JWT algorithm confusion (RS256 vs HS256 / alg: none)",
          detail: "Calling decode() instead of verify(), or letting the token header choose HMAC with the server's public RSA key, lets attackers forge arbitrary tokens.",
          mitigation: "Pin an explicit allowed algorithm list (e.g., ['RS256'] or ['EdDSA']) in the verifier and ignore the token's alg choice."
        },
        {
          title: "Password stuffing over rotating residential proxies",
          detail: "Sending 1 attempt per IP across 50,000 proxy IPs slips under simple per-IP rate limits.",
          mitigation: "Combine per-account + per-IP throttling, compromised-password checks, MFA/Passkeys, and uniform response timings."
        }
      ],
      ladder: [
        { tier: "Baseline", changes: ["Use Cognito/Auth0/Okta rather than rolling your own auth", "Return generic errors on failed login (never leak whether an email exists)", "Verify JWT signature, alg whitelist, iss, aud, and exp"] },
        { tier: "Defense in depth", changes: ["Enforce MFA / Passkeys and breached-password screening", "Rate-limit /login by both IP and normalized account identifier", "Use short-lived access tokens (≤15m) with rotating refresh tokens"] },
        { tier: "Zero trust", changes: ["Adopt FIDO2/WebAuthn phishing-resistant MFA across admins and users", "Revoke sessions centrally via BFF revocation lists in Valkey on risk signals"] }
      ]
    },

    "sec-ssrf-imds": {
      id: "sec-ssrf-imds",
      title: "SSRF & Cloud Metadata Theft",
      surface: "Backend → VPC/IAM",
      prompt: "Block attackers from turning backend URL fetchers into internal proxies by enforcing IMDSv2, disabling redirects, validating resolved IPs, and filtering VPC egress.",
      mechanism: {
        entry: "A user supplies a webhook callback URL, avatar URL, or PDF import link that the backend fetches from inside the VPC.",
        steps: [
          "The backend calls HTTP fetch on the untrusted URL without checking what IP address the domain resolves to.",
          "The attacker supplies 169.254.169.254 (cloud instance metadata) or a domain pointing to an internal 10.x admin service.",
          "If IMDSv1 is enabled, a plain GET returns temporary IAM role credentials directly in the response or error preview."
        ],
        goal: "Steal temporary AWS IAM role credentials from metadata or pivot into private VPC databases and admin panels."
      },
      impact: {
        blastRadius: [
          "Exfiltration of live IAM session tokens granting access to S3 buckets, Secrets Manager, or DynamoDB.",
          "Internal port scanning and exploitation of unauthenticated private VPC services.",
          "Lateral movement across cluster pods if Pod Identity and NetworkPolicies are missing."
        ],
        signals: [
          "GuardDuty alert: UnauthorizedAccess:IAMUser/InstanceCredentialExfiltration.OutsideAWS.",
          "DNS Firewall logs for internal or unapproved domain lookups, and Network Firewall/flow logs for raw-IP egress attempts (DNS Firewall never sees IP literals).",
          "Unexpected 400/401 responses on 169.254.169.254 when IMDSv2 rejects headerless GETs."
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", "tls-mode": "tls-end-to-end", middle: "bff", compute: "eks", arch: "microservices", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az", "k8s-nodes": "karpenter", mesh: "mesh-istio-ambient" },
        on: ["cloudfront", "waf"], off: [],
        why: "Run the fetch workers on EKS with Pod Identity so each gets its own minimal IAM role instead of the node role, require IMDSv2 with a hop limit of 1 in the node configuration, and cut off VPC pivoting with DNS/Network Firewall egress filtering plus NetworkPolicies that deny the metadata address. (The node-provisioning and mesh picks below are the surrounding cluster choices, not what stops SSRF.)"
      },
      defenses: [
        { id: "ssrf-egress-controls", why: "Enforces IMDSv2, blocks RFC1918/link-local IPs after DNS resolution, and disables automatic redirects." },
        { id: "network-firewall", why: "Inspects and blocks unauthorized outbound connections from private subnets." },
        { id: "dns-firewall", why: "Blocks lookups to unapproved domains or DNS-tunneling destinations at the VPC resolver." },
        { id: "pod-identity", why: "Grants each Kubernetes service account its own minimal IAM role instead of letting pods use the node role." },
        { id: "k8s-network-policy", why: "Stops any compromised pod from probing internal cluster IPs or the metadata link-local CIDR." }
      ],
      tradeoffs: [
        { a: "URL allowlist of partner domains", b: "Isolated egress fetcher proxy + IP filter", pickA: "When webhooks only talk to known services (Slack, Stripe) — simplest and safest.", pickB: "When users legitimately link arbitrary public URLs (link previews, RSS feeds): isolate fetchers in an unprivileged egress-only account/VPC." },
        { a: "Fail fast with no redirects", b: "Follow redirects carefully", pickA: "Always prefer disabling automatic redirects on user-URL fetches so an external server cannot 302-bounce to 169.254.169.254.", pickB: "If redirects are required, resolve DNS and block private IPs at every single hop." }
      ],
      bypasses: [
        {
          title: "DNS rebinding & alternative IP encodings",
          detail: "Validating string URLs before fetch fails when DNS returns 93.184.216.34 on check #1 and 169.254.169.254 on check #2 (0s TTL).",
          mitigation: "Resolve DNS once, verify the resolved IP is public, and pin the HTTP client socket directly to that vetted IP."
        },
        {
          title: "Missing IMDSv2 hop limit in containers",
          detail: "Default IMDSv2 hop limit of 1 blocks Docker/container bridged hops, whereas raising it to 2 re-exposes node credentials to pods.",
          mitigation: "Keep HttpTokens=required, HttpPutResponseHopLimit=1, and use EKS Pod Identity + NetworkPolicy denying 169.254.169.254/32."
        }
      ],
      ladder: [
        { tier: "Baseline", changes: ["Require IMDSv2 (HttpTokens=required, hop limit 1) across all instances", "Reject non-http(s) schemes and private/link-local IPs", "Disable automatic redirects on user-triggered HTTP fetches"] },
        { tier: "Defense in depth", changes: ["Run user-URL fetchers through a dedicated DNS/IP-pinned proxy with zero IAM permissions", "Add VPC DNS Firewall and Network Firewall egress filtering", "Use EKS Pod Identity + NetworkPolicy blocking 169.254.169.254"] },
        { tier: "Zero trust", changes: ["Enable GuardDuty credential-exfiltration alerts with automated session revocation", "Give every workload its own identity and authorize destinations per identity (mTLS proves who is calling; authorization policy decides which internal endpoints it may reach)"] }
      ]
    },

    "sec-bola-idor": {
      id: "sec-bola-idor",
      title: "BOLA / IDOR & Broken Access Control",
      surface: "API & App",
      prompt: "Prevent users from reading or modifying someone else's records by enforcing server-side ownership and role checks on every resource fetch and mutation.",
      mechanism: {
        entry: "An authenticated attacker modifies an object ID in the path, query string, or JSON payload (e.g. /api/invoices/1042 → /1043).",
        steps: [
          "Edge WAF and API Gateway verify the caller holds a valid, unexpired JWT.",
          "The backend handler reads params.invoiceId directly without checking if invoice.owner_id === auth.sub.",
          "The database returns another customer's invoice, or an admin mutation executes without checking role claims."
        ],
        goal: "Harvest every customer's records by enumerating IDs or escalate privileges to admin functions."
      },
      impact: {
        blastRadius: [
          "Bulk PII, financial, or private document leakage using ordinary authenticated accounts.",
          "Unauthorized edits or deletions (broken function-level authorization on admin/staff routes).",
          "WAF cannot tell legitimate /invoices/1042 from unauthorized /invoices/1043."
        ],
        signals: [
          "High volume of sequential 200 or 403/404 lookups across many object IDs by one token.",
          "Access logs showing non-admin tokens calling /admin/* or privileged GraphQL mutations.",
          "Database audit logs flagging broad single-user reads across multiple tenant IDs."
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "api-gateway", "tls-mode": "tls-end-to-end", middle: "bff", compute: "ecs-fargate", arch: "monolith", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: [],
        why: "API Gateway validates JWT integrity, the BFF enforces route scopes, and every service query filters by the verified tenant and owner identity in Aurora."
      },
      defenses: [
        { id: "object-level-authz", why: "Verifies record ownership or tenant membership server-side on every read and write." },
        { id: "user-token-auth", why: "Provides cryptographic sub and tenant claims that cannot be spoofed in the request body." },
        { id: "api-gateway", why: "Applies coarse JWT authorizers and route-level scope checks before compute wakes up." },
        { id: "aurora-postgres", why: "Enforces tenant isolation centrally via Row-Level Security (RLS) as a final safety net." },
        { id: "defense-in-depth", why: "Ensures gateway, handler, and database each independently verify identity and scope." }
      ],
      tradeoffs: [
        { a: "Return 404 Not Found on unauthorized ID", b: "Return 403 Forbidden", pickA: "For private tenant records so attackers cannot even tell whether an ID exists.", pickB: "For clear team-shared tools where explaining 'ask your admin for access' improves UX." },
        { a: "Handler-level checks + integration tests", b: "Database Row-Level Security (RLS)", pickA: "Always start here with explicit scoped data-access helpers and negative tests.", pickB: "Add RLS in multi-tenant Postgres so even a buggy query cannot return another tenant's row." }
      ],
      bypasses: [
        {
          title: "Trusting client-supplied userId/tenantId fields",
          detail: "Accepting ownerId from the JSON body or query parameter while reading a different identity in the JWT.",
          mitigation: "Derive actorId and tenantId exclusively from the verified server session or JWT claims."
        },
        {
          title: "Mass assignment / over-posting extra fields",
          detail: "Passing raw req.body into ORM update() lets a user supply { role: 'admin', plan: 'enterprise' }.",
          mitigation: "Pick only explicitly allowed writable fields via DTO/schema parsing before persisting."
        }
      ],
      ladder: [
        { tier: "Baseline", changes: ["Scope every database fetch/update by verified caller owner/tenant ID", "Reject mass-assignment fields with explicit DTO allowlists", "Derive caller identity only from verified JWT/session claims"] },
        { tier: "Defense in depth", changes: ["Add automated cross-tenant negative integration tests in CI for every endpoint", "Centralize authorization checks in policy helpers rather than ad-hoc ifs", "Use non-guessable UUIDv4/ULID resource IDs alongside ownership checks"] },
        { tier: "Zero trust", changes: ["Enable Postgres Row-Level Security (RLS) bound to transaction tenant context", "Adopt policy-as-code (Cedar/OPA) and log authorization decisions for anomaly alerts"] }
      ]
    },

    "sec-supply-chain": {
      id: "sec-supply-chain",
      title: "Supply Chain & CI/CD Secret Leak",
      surface: "Delivery",
      prompt: "Protect build pipelines and production artifacts by replacing static CI keys with OIDC, scanning every PR for secrets and CVEs, signing images, and verifying signatures at deploy time.",
      mechanism: {
        entry: "A compromised third-party package, an unreviewed PR workflow trigger, or an accidental API key committed in git enters the pipeline.",
        steps: [
          "A malicious dependency post-install script or tampered PR runs inside the CI runner environment.",
          "If static cloud deploy keys live in CI environment variables, the script exfiltrates long-lived credentials.",
          "Or an attacker pushes an unsigned container image straight to the registry, bypassing PR review and tests."
        ],
        goal: "Exfiltrate cloud production keys from CI or sneak backdoored code straight into production."
      },
      impact: {
        blastRadius: [
          "Silent tampering of production builds distributed to every customer.",
          "Stolen standing cloud keys grant attacker access outside CI hours for days or weeks.",
          "Missing SBOM/provenance makes incident response slow because teams cannot tell which version contains a vulnerable library."
        ],
        signals: [
          "CI secret scanner or SAST job fails a pull request with ✗ blocked.",
          "Kubernetes admission policy rejects an unsigned or unverified container image pull.",
          "CloudTrail records unexpected sts:AssumeRoleWithWebIdentity or ECR push outside normal release windows."
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", "tls-mode": "tls-end-to-end", middle: "bff", compute: "eks", arch: "microservices", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az", "k8s-nodes": "karpenter", mesh: "mesh-istio-ambient" },
        on: ["cloudfront", "waf"], off: [],
        why: "Pairing CI OIDC short-lived roles, pull-request secret/SAST checks, cryptographic image signing, and Kubernetes admission enforcement guarantees only reviewed, signed artifacts built by main can run on EKS."
      },
      defenses: [
        { id: "ci-oidc", why: "Issues short-lived IAM credentials per workflow run instead of storing static keys in CI secrets." },
        { id: "ci-secrets", why: "Blocks commits containing accidental keys or tokens before they reach the shared repository." },
        { id: "ci-security", why: "Runs SAST and dependency vulnerability checks on every pull request." },
        { id: "artifact-signing", why: "Cryptographically signs built container images and attaches SBOM provenance." },
        { id: "k8s-admission-policy", why: "Blocks unsigned images or overly privileged pod manifests from ever scheduling in EKS." }
      ],
      tradeoffs: [
        { a: "Strict PR gating (block on critical CVEs)", b: "Warn-only scans", pickA: "For critical/reachable vulnerabilities and leaked secrets where merging introduces immediate risk.", pickB: "Temporarily when onboarding noisy legacy repos—switch to blocking on net-new issues quickly." },
        { a: "Short-lived OIDC deploy tokens", b: "Static IAM access keys in CI", pickA: "Always: OIDC keys expire within minutes and lock trust to a specific repo and branch.", pickB: "Never in modern cloud CI unless a legacy system literally lacks OIDC federation." }
      ],
      bypasses: [
        {
          title: "Unpinned third-party CI Actions & unreviewed PR triggers",
          detail: "Using @v3 floating tags or pull_request_target triggers lets an upstream compromise or malicious fork run with write permissions.",
          mitigation: "Pin third-party GitHub Actions to immutable full commit SHAs and never run untrusted PR code in privileged workflows."
        },
        {
          title: "Using :latest mutable container tags",
          detail: "An attacker who steals registry push access can overwrite :latest without changing manifests.",
          mitigation: "Enable immutable tags in Artifact Registry/ECR, deploy by SHA-256 digest, and verify Cosign signatures at admission."
        }
      ],
      ladder: [
        { tier: "Baseline", changes: ["Enable branch protection, CODEOWNERS review, and secret scanning on every PR", "Replace long-lived CI IAM keys with OIDC scoped to protected branches", "Pin lockfiles and scan dependencies in CI"] },
        { tier: "Defense in depth", changes: ["Pin CI actions/base images by immutable SHA digest", "Generate SBOMs and sign container images in the release build", "Isolate production deploy roles with manual/automated approval gates"] },
        { tier: "Zero trust", changes: ["Verify image signatures and SLSA provenance in EKS admission policies before pods start", "Run ephemeral isolated CI runners with egress allowlists"] }
      ]
    }
  });
})(window.CATALOG);
