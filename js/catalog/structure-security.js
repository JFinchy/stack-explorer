/* Structure for the Security tab: building-block layer, interactive security widgets,
   and the whole-system hardening blueprint scored against your current stack. */
(function (C) {
  "use strict";
  var MESHED = ["mesh-istio-sidecar", "mesh-istio-ambient", "mesh-linkerd"];

  C.addLayers([
    {
      id: "sec-blocks",
      tab: "security",
      hidden: true,
      title: "Security building blocks",
      blurb: "Reusable defense patterns that block or contain attacks across edge, browser, backend and delivery.",
      rows: []
    },
    {
      id: "sec-secrets",
      tab: "security",
      hidden: true,
      title: "Secrets management",
      blurb: "How applications get passwords and API keys without keeping them: storage, identity, temporary credentials and delivery.",
      rows: []
    }
  ]);

  C.addWidgets({
    "ddos-sim": {
      id: "ddos-sim",
      tab: "security",
      layer: "sec-blocks",
      title: "DDoS attack & mitigation funnel",
      intro: "Pick an attack vector, crank up request volume, and toggle each edge and origin control to see what gets dropped vs what reaches your servers."
    },
    "browser-defense-sim": {
      id: "browser-defense-sim",
      tab: "security",
      layer: "sec-blocks",
      title: "Browser attack & defense sandbox",
      intro: "Trace how frontend attacks move through the browser parser, CSP policy gate, and cookie boundary, and which controls block each one."
    },
    "hardening-audit": {
      id: "hardening-audit",
      tab: "security",
      layer: "sec-blocks",
      title: "Whole-system hardening blueprint",
      intro: "Audit your live stack across six layers from Baseline to Zero trust, spot exposed surfaces, and apply hardened defaults in one click."
    }
  });

  C.addHardening([
    // Edge & DDoS
    {
      id: "h-edge-shield", layer: "Edge & DDoS", tier: "baseline",
      label: "Always-on volumetric SYN and UDP flood scrubbing",
      why: "Dropping L3/L4 floods at anycast edge pops prevents link and load-balancer saturation.",
      nodes: ["shield", "ddos-mitigation"]
    },
    {
      id: "h-edge-cdn", layer: "Edge & DDoS", tier: "baseline",
      label: "CDN origin shielding and edge caching",
      why: "Absorbs cacheable GET floods at the edge and hides your origin IP addresses behind CloudFront.",
      nodes: ["cloudfront", "fe-cdn"],
      fail: { off: ["cloudfront"] }
    },
    {
      id: "h-edge-waf", layer: "Edge & DDoS", tier: "baseline",
      label: "Managed WAF rules and per-IP rate limiting",
      why: "Blocks SQLi, XSS probes, and L7 HTTP floods with 403/429 before requests reach compute.",
      nodes: ["waf", "fe-waf", "rate-limiting"],
      fail: [{ off: ["waf"] }, { lb: ["nlb"], off: ["cloudfront"] }]
    },
    {
      id: "h-edge-bot", layer: "Edge & DDoS", tier: "defense-in-depth",
      label: "Behavioral bot control and TLS fingerprinting at the edge",
      why: "Stops distributed low-rate botnets that stay under simple per-IP rate thresholds.",
      nodes: ["waf", "ddos-mitigation"]
    },

    // Auth & Session
    {
      id: "h-auth-idp", layer: "Auth & Session", tier: "baseline",
      label: "Managed identity provider with MFA and brute-force lockout",
      why: "Eliminates bespoke password storage bugs and blocks credential stuffing with adaptive risk checks.",
      nodes: ["cognito", "auth0", "okta"],
      fail: { idp: ["roll-your-own-auth"] }
    },
    {
      id: "h-auth-cookies", layer: "Auth & Session", tier: "baseline",
      label: "HttpOnly, Secure, SameSite session cookies or short-lived tokens",
      why: "Keeps credentials unreadable from injected scripts and stops cross-site cookie attachment.",
      nodes: ["auth-cookies", "csrf-protection", "jwt"]
    },
    {
      id: "h-auth-jwt-alg", layer: "Auth & Session", tier: "defense-in-depth",
      label: "Pinned JWT verification algorithms and audience/issuer checks",
      why: "Prevents algorithm confusion (alg: none or RS256-vs-HS256) and cross-service token replay.",
      nodes: ["jwt", "user-token-auth"]
    },
    {
      id: "h-auth-mtls-svc", layer: "Auth & Session", tier: "zero-trust",
      label: "Cryptographic workload identity and mTLS for service-to-service calls",
      why: "Removes shared static API keys and requires mutual SPIFFE/mTLS proof of identity on every internal microservice hop.",
      nodes: ["service-auth", "mesh-istio-ambient", "zero-trust"],
      pass: { compute: ["eks"], mesh: MESHED }
    },

    // Network & VPC
    {
      id: "h-net-subnets", layer: "Network & VPC", tier: "baseline",
      label: "App and database tiers isolated in private subnets",
      why: "Ensures compute and data stores have no public IP addresses and cannot be reached directly from the internet.",
      nodes: ["vpc", "subnets-az", "nacl-private", "sg-app"]
    },
    {
      id: "h-net-tls-lb", layer: "Network & VPC", tier: "baseline",
      label: "HTTPS enforced up to the load balancer (no plain HTTP origin hop)",
      why: "Prevents plaintext traffic sniffing or header tampering between the CDN and your VPC entry point.",
      nodes: ["tls-at-lb", "tls-handshake", "acm"],
      fail: { "tls-mode": ["tls-edge-only"], on: ["cloudfront"] }
    },
    {
      id: "h-net-egress", layer: "Network & VPC", tier: "defense-in-depth",
      label: "Egress and DNS firewalling plus IMDSv2 enforcement",
      why: "Stops SSRF payloads and compromised workloads from reaching metadata endpoints or unapproved external hosts.",
      nodes: ["ssrf-egress-controls", "network-firewall", "dns-firewall"]
    },
    {
      id: "h-net-zero-trust", layer: "Network & VPC", tier: "zero-trust",
      label: "End-to-end internal TLS and default-deny pod NetworkPolicies",
      why: "Assumes the VPC can be breached and prevents lateral east-west scanning or eavesdropping.",
      nodes: ["tls-end-to-end", "k8s-network-policy", "mesh-istio-ambient"],
      pass: { "tls-mode": ["tls-end-to-end"], compute: ["eks"], mesh: MESHED }
    },

    // Backend & Data
    {
      id: "h-data-params", layer: "Backend & Data", tier: "baseline",
      label: "Parameterized queries and strict input schema validation",
      why: "Separates SQL/NoSQL command structure from untrusted input so payloads are always treated as data.",
      nodes: ["parameterized-queries", "aurora-postgres", "dynamodb"]
    },
    {
      id: "h-data-bola", layer: "Backend & Data", tier: "baseline",
      label: "Server-side object-level authorization on every record fetch",
      why: "Verifies caller ownership in every handler so incrementing an ID never leaks another tenant's data.",
      nodes: ["object-level-authz", "defense-in-depth"]
    },
    {
      id: "h-data-pooling", layer: "Backend & Data", tier: "defense-in-depth",
      label: "Connection pooling or queuing protecting database slots",
      why: "Stops bursty traffic or abusive clients from exhausting relational database connections.",
      nodes: ["rds-proxy", "pgbouncer", "backpressure"],
      fail: { compute: ["lambda"], db: ["aurora-postgres"], pooling: ["no-pooler"] }
    },
    {
      id: "h-data-secrets-kms", layer: "Backend & Data", tier: "zero-trust",
      label: "Managed rotating secrets, KMS encryption and least-privilege IAM",
      why: "Limits blast radius if an instance is compromised and ensures data at rest cannot be read without key access.",
      nodes: ["secrets-manager", "kms", "least-privilege", "iam"]
    },

    // Frontend & Browser
    {
      id: "h-fe-csp", layer: "Frontend & Browser", tier: "baseline",
      label: "Strict Content Security Policy (CSP) without unsafe-inline",
      why: "Instructs the browser to block injected inline scripts and restrict where scripts can connect.",
      nodes: ["csp-policy", "security-headers"]
    },
    {
      id: "h-fe-headers", layer: "Frontend & Browser", tier: "baseline",
      label: "Security headers (HSTS, X-Content-Type-Options, frame-ancestors)",
      why: "Eliminates protocol downgrade, MIME confusion, and clickjacking inside the browser.",
      nodes: ["security-headers", "cors-sop"]
    },
    {
      id: "h-fe-cors", layer: "Frontend & Browser", tier: "defense-in-depth",
      label: "Explicit CORS origin allowlist (never wildcard with credentials)",
      why: "Prevents arbitrary websites from reading authenticated API responses from a victim's browser.",
      nodes: ["cors-sop", "csrf-protection"]
    },
    {
      id: "h-fe-tt", layer: "Frontend & Browser", tier: "zero-trust",
      label: "Trusted Types and Subresource Integrity (SRI) for DOM & CDN assets",
      why: "Neutralizes DOM XSS sinks at runtime and rejects tampered third-party scripts.",
      nodes: ["csp-policy", "fe-cdn"]
    },

    // Delivery & Supply Chain
    {
      id: "h-dl-scans", layer: "Delivery & Supply Chain", tier: "baseline",
      label: "SAST, dependency scanning, and secret scanning in pull requests",
      why: "Catches vulnerable packages and accidental credential commits before code reaches main.",
      nodes: ["ci-security", "ci-secrets", "branch-protection"]
    },
    {
      id: "h-dl-oidc", layer: "Delivery & Supply Chain", tier: "defense-in-depth",
      label: "Short-lived OIDC deploy credentials (no static cloud keys in CI)",
      why: "Eliminates standing admin secrets that attackers extract from compromised CI runners.",
      nodes: ["ci-oidc", "least-privilege"]
    },
    {
      id: "h-dl-signing", layer: "Delivery & Supply Chain", tier: "zero-trust",
      label: "Signed container images, SBOMs, and admission verification",
      why: "Guarantees only verified artifacts built by your trusted pipeline can start in production.",
      nodes: ["artifact-signing", "supply-chain", "k8s-admission-policy"]
    },
    {
      id: "h-dl-audit", layer: "Delivery & Supply Chain", tier: "zero-trust",
      label: "No internet SSH (SSM only) and continuous threat detection",
      why: "Removes open admin ports and alerts on anomalous IAM calls or runtime tampering.",
      nodes: ["bastion-ssm", "guardduty-securityhub", "cloudtrail"]
    }
  ]);
})(window.CATALOG);
