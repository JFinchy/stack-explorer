/* Security walkthrough architecture diagrams (8 scenarios × 2 flows: Attack path vs Defended path).
   Uses the exact SE.diagramLayout contract checked by check.mjs. */
(function (C) {
  "use strict";
  C.addSecurityDiagrams({
    "sec-ddos": {
      summary: "Volumetric SYN/UDP and HTTP bursts overwhelming an unprotected origin vs edge scrubbing at Shield, CloudFront, and WAF.",
      zones: [
        { label: "EDGE & SCRUBBING", c0: 1, r0: 0, c1: 2, r1: 2, kind: "security" },
        { label: "ORIGIN VPC", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "bot", label: "Botnet flood", icon: "🤖", col: 0, row: 1, role: "input", tag: "BOTNET", sub: "SYN + L7 GET bursts", glyph: "bot", node: "persona-ddos-bot" },
        { id: "shield", label: "Shield + CDN", icon: "🛡️", col: 1, row: 0, role: "focal", tag: "EDGE", sub: "anycast scrub + cache", glyph: "shield", node: "shield" },
        { id: "waf", label: "WAF rate rule", icon: "🧱", col: 2, row: 1, role: "focal", tag: "WAF", sub: "429 per-IP cap", glyph: "lock", node: "waf" },
        { id: "alb", label: "ALB", icon: "⚖️", col: 3, row: 1, role: "backend", tag: "LB", sub: "TLS + prefix list", glyph: "lb", node: "alb" },
        { id: "app", label: "Origin compute", icon: "📦", col: 4, row: 1, role: "backend", tag: "ORIGIN", sub: "Fargate + Valkey", glyph: "server", node: "ecs-fargate" },
        { id: "db", label: "Aurora + Pool", icon: "🗄️", col: 4, row: 2, role: "store", tag: "DB", sub: "RDS Proxy limit", glyph: "db", node: "aurora-postgres" }
      ],
      flows: [
        {
          id: "attack", label: "Attack path (unprotected)",
          steps: [
            { from: "bot", to: "alb", tag: "DIRECT IP", kind: "accent", text: "Botnet hits the uncloaked ALB public IP directly with SYN floods and randomized GET requests" },
            { from: "alb", to: "app", tag: "SURGE PASSES", kind: "accent", text: "Connection table fills and remaining expensive misses slam into origin compute" },
            { from: "app", to: "db", tag: "POOL EXHAUST", kind: "accent", text: "Each uncached request opens database work until DB connections saturate" },
            { from: "alb", to: "bot", tag: "503 / 504 DOWN", kind: "async", text: "Legitimate users and bots both receive 503 Service Unavailable and 504 timeouts" }
          ]
        },
        {
          id: "defended", label: "Defended path (hardened)",
          steps: [
            { from: "bot", to: "shield", tag: "ANYCAST DROP", kind: "link", text: "AWS Shield absorbs L3/L4 SYN and UDP floods globally; CloudFront caches hot GET responses" },
            { from: "shield", to: "waf", tag: "L7 MISSES", kind: "default", text: "Only uncached L7 requests move onward to the WAF with normalized cache keys" },
            { from: "waf", to: "bot", tag: "429 RATE DROP", kind: "accent", text: "WAF rate-based rules drop flooding bot IPs with 429 Too Many Requests before the VPC" },
            { from: "waf", to: "alb", tag: "CLEAN TRAFFIC", kind: "link", text: "Security group + secret origin header ensure only scrubbed CloudFront/WAF traffic enters ALB" },
            { from: "alb", to: "app", tag: "SHAPED LOAD", kind: "default", text: "Clean requests reach Fargate and hit Valkey before ever touching Aurora" },
            { from: "app", to: "db", tag: "POOLED READS", kind: "async", text: "RDS Proxy safely multiplexes remaining database reads within capacity" }
          ]
        }
      ]
    },

    "sec-xss": {
      summary: "Untrusted markup injecting inline script vs output encoding, nonce CSP, and HttpOnly BFF session cookies.",
      zones: [
        { label: "BROWSER BOUNDARY", c0: 1, r0: 0, c1: 2, r1: 2, kind: "security" },
        { label: "EDGE & ORIGIN", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "attacker", label: "Malicious payload", icon: "👾", col: 0, row: 1, role: "input", tag: "INPUT", sub: "untrusted HTML text", glyph: "code" },
        { id: "parser", label: "HTML / DOM sink", icon: "🌐", col: 1, row: 1, role: "focal", tag: "BROWSER", sub: "encode + TrustedType", glyph: "browser", node: "dom-tree" },
        { id: "csp", label: "CSP + Headers", icon: "📜", col: 2, row: 0, role: "focal", tag: "CSP", sub: "nonce + connect-src", glyph: "shield", node: "csp-policy" },
        { id: "cookie", label: "HttpOnly cookie", icon: "🍪", col: 3, row: 2, role: "store", tag: "SESSION", sub: "hidden from JS", glyph: "cookie", node: "auth-cookies" },
        { id: "cdn", label: "Edge headers", icon: "🌍", col: 3, row: 1, role: "backend", tag: "EDGE", sub: "CSP + security headers", glyph: "globe", node: "security-headers" },
        { id: "bff", label: "BFF / App SSR", icon: "🧭", col: 4, row: 1, role: "backend", tag: "BFF", sub: "holds tokens safely", glyph: "server", node: "bff" }
      ],
      flows: [
        {
          id: "attack", label: "Attack path (unprotected)",
          steps: [
            { from: "attacker", to: "bff", tag: "SAVE MARKUP", kind: "default", text: "Attacker saves an unescaped script string into a comment or profile bio" },
            { from: "bff", to: "parser", tag: "UNESCAPED HTML", kind: "accent", text: "SSR or innerHTML drops raw user text straight into the DOM without encoding or CSP" },
            { from: "parser", to: "cookie", tag: "READ TOKEN", kind: "accent", text: "Injected script runs with full origin access and reads non-HttpOnly tokens or LocalStorage" },
            { from: "cookie", to: "attacker", tag: "EXFILTRATE", kind: "accent", text: "Stolen session token is shipped out to an attacker-controlled collection domain" }
          ]
        },
        {
          id: "defended", label: "Defended path (hardened)",
          steps: [
            { from: "attacker", to: "cdn", tag: "SUBMISSION", kind: "default", text: "Untrusted input passes through edge WAF and server validation" },
            { from: "cdn", to: "bff", tag: "FORWARD", kind: "default", text: "Backend stores raw data safely and renders templates using contextual encoding" },
            { from: "bff", to: "cdn", tag: "ADD CSP NONCE", kind: "link", text: "SSR stamps a fresh per-response nonce into the HTML it emits; the edge serves the strict CSP header, so injected markup has no valid nonce" },
            { from: "cdn", to: "parser", tag: "SAFE ESCAPE", kind: "link", text: "Browser treats comment characters strictly as text nodes via textContent / auto-escaping" },
            { from: "parser", to: "csp", tag: "CSP BLOCKS JS", kind: "accent", text: "Even if a sink slips, strict script-src nonce refuses injected script execution and logs a report" },
            { from: "bff", to: "cookie", tag: "JS LOCKED OUT", kind: "async", text: "BFF issues HttpOnly cookies so JavaScript cannot read or exfiltrate session tokens" }
          ]
        }
      ]
    },

    "sec-csrf-session": {
      summary: "Forged cross-site form request carrying session cookies vs SameSite=Lax, Origin checks, and anti-CSRF tokens.",
      zones: [
        { label: "BROWSER & POLICY", c0: 1, r0: 0, c1: 2, r1: 2, kind: "security" },
        { label: "EDGE & SERVER", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "evil", label: "Rogue website", icon: "🕳️", col: 0, row: 1, role: "input", tag: "CROSS", sub: "forged POST form", glyph: "alert" },
        { id: "browser", label: "Victim browser", icon: "🌐", col: 1, row: 1, role: "backend", tag: "COOKIE", sub: "SameSite=Lax gate", glyph: "cookie", node: "auth-cookies" },
        { id: "csrf", label: "CSRF + Origin", icon: "🎟️", col: 2, row: 0, role: "focal", tag: "GUARD", sub: "Origin + X-CSRF", glyph: "shield", node: "csrf-protection" },
        { id: "cors", label: "CORS allowlist", icon: "🌍", col: 2, row: 2, role: "store", tag: "CORS", sub: "exact origin match", glyph: "globe", node: "cors-sop" },
        { id: "bff", label: "BFF boundary", icon: "🧭", col: 3, row: 1, role: "focal", tag: "BFF", sub: "rejects bad Origin", glyph: "gateway", node: "bff" },
        { id: "api", label: "Mutation API", icon: "📦", col: 4, row: 1, role: "backend", tag: "API", sub: "commits state change", glyph: "server", node: "ecs-fargate" }
      ],
      flows: [
        {
          id: "attack", label: "Attack path (unprotected)",
          steps: [
            { from: "evil", to: "browser", tag: "AUTO POST", kind: "accent", text: "Rogue page secretly submits a cross-origin POST form while the victim stays signed in" },
            { from: "browser", to: "bff", tag: "COOKIE SENT", kind: "accent", text: "Without SameSite=Lax/Strict, the browser attaches the victim's session cookie automatically" },
            { from: "bff", to: "api", tag: "NO TOKEN CHECK", kind: "accent", text: "Server skips Origin and CSRF-token verification, accepting the forged mutation" },
            { from: "api", to: "evil", tag: "WILDCARD READ", kind: "async", text: "If CORS reflects any Origin with credentials, the rogue page's JavaScript can also read the private response — but the mutation already executed" }
          ]
        },
        {
          id: "defended", label: "Defended path (hardened)",
          steps: [
            { from: "evil", to: "browser", tag: "AUTO POST", kind: "default", text: "Rogue site triggers a cross-site POST toward app.example.com" },
            { from: "browser", to: "bff", tag: "NO COOKIE SENT", kind: "link", text: "SameSite=Lax blocks the browser from attaching the __Host- session cookie on cross-site POSTs" },
            { from: "bff", to: "csrf", tag: "CHECK ORIGIN", kind: "accent", text: "BFF also sees Sec-Fetch-Site: cross-site and a missing X-CSRF-Token header" },
            { from: "csrf", to: "evil", tag: "403 REJECT", kind: "accent", text: "Request stops at the BFF with 403 Forbidden; the API mutation never executes" },
            { from: "browser", to: "cors", tag: "NO READ ACCESS", kind: "async", text: "Strict exact-origin CORS: the browser hides the response from the rogue origin (CORS controls reading, and SameSite plus the token check above already stopped the mutation)" },
            { from: "bff", to: "api", tag: "SAME-ORIGIN OK", kind: "link", text: "Only genuine same-origin requests with valid session + token reach backend services" }
          ]
        }
      ]
    },

    "sec-injection": {
      summary: "String-concatenated database injection vs schema validation, prepared statements, and least-privilege DB roles.",
      zones: [
        { label: "EDGE & VALIDATION", c0: 1, r0: 0, c1: 2, r1: 2, kind: "security" },
        { label: "VPC DATA TIER", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "caller", label: "Untrusted input", icon: "🧑‍💻", col: 0, row: 1, role: "input", tag: "INPUT", sub: "crafted string / JSON", glyph: "terminal", node: "client-spa" },
        { id: "waf", label: "WAF SQLi rule", icon: "🧱", col: 1, row: 1, role: "backend", tag: "WAF", sub: "drops noisy probes", glyph: "shield", node: "waf" },
        { id: "svc", label: "API + Validator", icon: "📦", col: 2, row: 1, role: "focal", tag: "SCHEMA", sub: "bind $1 + allowlist", glyph: "lock", node: "parameterized-queries" },
        { id: "proxy", label: "RDS Proxy", icon: "🔌", col: 3, row: 1, role: "backend", tag: "POOL", sub: "scoped app DB role", glyph: "gateway", node: "rds-proxy" },
        { id: "db", label: "Aurora Postgres", icon: "🗄️", col: 4, row: 1, role: "focal", tag: "DATA", sub: "prepared plan + RLS", glyph: "db", node: "aurora-postgres" },
        { id: "iam", label: "Least-priv role", icon: "🗝️", col: 4, row: 2, role: "store", tag: "IAM", sub: "no DDL / limited rows", glyph: "key", node: "least-privilege" }
      ],
      flows: [
        {
          id: "attack", label: "Attack path (unprotected)",
          steps: [
            { from: "caller", to: "svc", tag: "SQL METACHARS", kind: "accent", text: "Attacker supplies SQL syntax or nested JSON operator objects inside an API parameter" },
            { from: "svc", to: "db", tag: "RAW CONCAT", kind: "accent", text: "Handler interpolates raw input straight into a SQL template without binding or type checks" },
            { from: "db", to: "iam", tag: "SUPERUSER DB", kind: "accent", text: "Query executes under an overly privileged DB user, letting injected clauses read across tables" },
            { from: "db", to: "caller", tag: "DATA LEAKED", kind: "accent", text: "Sensitive rows or verbose 500 schema error details return to the caller" }
          ]
        },
        {
          id: "defended", label: "Defended path (hardened)",
          steps: [
            { from: "caller", to: "waf", tag: "PROBE CHECK", kind: "default", text: "WAF blocks obvious SQLi scanner signatures at the edge with 403" },
            { from: "waf", to: "svc", tag: "APP INPUT", kind: "default", text: "Non-obvious or encoded input reaches the backend service validation layer" },
            { from: "svc", to: "proxy", tag: "PARAM BIND", kind: "link", text: "Schema check rejects wrong types (HTTP 400); query compiles SQL separately from $1 scalar data" },
            { from: "proxy", to: "db", tag: "PREPARE + RLS", kind: "accent", text: "Postgres treats the payload strictly as literal text; RLS enforces tenant scoping" },
            { from: "db", to: "iam", tag: "SCOPED ROLE", kind: "async", text: "Least-privilege DB role lacks DDL/superuser permissions even as a second backstop" }
          ]
        }
      ]
    },

    "sec-auth-jwt": {
      summary: "Credential stuffing and forged JWT claims vs WAF throttling, Cognito MFA, and pinned RS256 JWKS verification.",
      zones: [
        { label: "EDGE & IDP", c0: 1, r0: 0, c1: 2, r1: 2, kind: "security" },
        { label: "VERIFIED BACKEND", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "bot", label: "Stuffing / JWT", icon: "🤖", col: 0, row: 1, role: "input", tag: "ATTACK", sub: "leaked pw / alg:none", glyph: "bot", node: "persona-ddos-bot" },
        { id: "waf", label: "WAF auth limit", icon: "🧱", col: 1, row: 1, role: "backend", tag: "WAF", sub: "tight /login throttle", glyph: "shield", node: "waf" },
        { id: "idp", label: "Cognito + MFA", icon: "🪪", col: 2, row: 0, role: "focal", tag: "IDP", sub: "lockout + RS256 sign", glyph: "key", node: "cognito" },
        { id: "gw", label: "BFF / JWT check", icon: "🔐", col: 2, row: 1, role: "focal", tag: "VERIFY", sub: "pin alg + JWKS + exp", glyph: "lock", node: "jwt" },
        { id: "jwks", label: "Managed JWKS", icon: "🔑", col: 3, row: 2, role: "store", tag: "KEYS", sub: "public RS256 keys", glyph: "key" },
        { id: "api", label: "Protected API", icon: "📦", col: 4, row: 1, role: "backend", tag: "API", sub: "reads verified sub", glyph: "server", node: "user-token-auth" }
      ],
      flows: [
        {
          id: "attack", label: "Attack path (unprotected)",
          steps: [
            { from: "bot", to: "idp", tag: "CRED SPRAY", kind: "accent", text: "Bot tries breached password lists against a custom unthrottled /login handler" },
            { from: "bot", to: "gw", tag: "ALG:NONE JWT", kind: "accent", text: "Or attacker edits a JWT payload to role=admin and sends alg: 'none' to the API" },
            { from: "gw", to: "api", tag: "DECODE ONLY", kind: "accent", text: "Broken verifier calls decode() without pinning allowed algorithms or validating the signature" }
          ]
        },
        {
          id: "defended", label: "Defended path (hardened)",
          steps: [
            { from: "bot", to: "waf", tag: "RATE CAP", kind: "link", text: "WAF throttles high-velocity POST bursts hitting /login with 429 Too Many Requests" },
            { from: "waf", to: "idp", tag: "ADAPTIVE MFA", kind: "default", text: "Cognito flags compromised passwords, slows retries, and requires MFA / Passkeys" },
            { from: "idp", to: "jwks", tag: "PUBLISH JWKS", kind: "async", text: "Cognito manages asymmetric RS256 keys internally and publishes the public keys as a JWKS endpoint that verifiers fetch (no signing secret leaves the IdP)" },
            { from: "bot", to: "gw", tag: "FORGED TOKEN", kind: "accent", text: "Tampered alg:none or HS256 JWT reaches the BFF/gateway authorization check" },
            { from: "gw", to: "bot", tag: "401 REJECT", kind: "accent", text: "Pinned RS256 JWKS verification rejects bad signature, iss, aud, or expired tokens with 401" },
            { from: "gw", to: "api", tag: "VERIFIED SUB", kind: "link", text: "Only cryptographically verified caller claims pass through to backend services" }
          ]
        }
      ]
    },

    "sec-ssrf-imds": {
      summary: "User-supplied URL fetching cloud metadata (169.254.169.254) vs IMDSv2, resolved-IP checks, and DNS/egress firewalling.",
      zones: [
        { label: "APP & PROXY BOUNDARY", c0: 1, r0: 0, c1: 2, r1: 2, kind: "security" },
        { label: "CLOUD METADATA & NET", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "user", label: "Webhook URL", icon: "🧑‍💻", col: 0, row: 1, role: "input", tag: "URL", sub: "169.254.169.254 link", glyph: "browser", node: "client-spa" },
        { id: "app", label: "Fetch service", icon: "📦", col: 1, row: 1, role: "backend", tag: "APP", sub: "URL preview / PDF", glyph: "server", node: "eks" },
        { id: "ssrf", label: "IP & DNS gate", icon: "🚧", col: 2, row: 1, role: "focal", tag: "GUARD", sub: "deny private + 302", glyph: "ban", node: "ssrf-egress-controls" },
        { id: "imds", label: "IMDSv2 meta", icon: "🪪", col: 3, row: 0, role: "focal", tag: "IMDSV2", sub: "PUT token + hop=1", glyph: "lock" },
        { id: "fw", label: "Egress + DNS FW", icon: "🧱", col: 3, row: 2, role: "store", tag: "EGRESS", sub: "allowlist domains", glyph: "shield", node: "network-firewall" },
        { id: "iam", label: "Node / Pod IAM", icon: "🗝️", col: 4, row: 1, role: "store", tag: "IAM", sub: "S3 / secrets access", glyph: "key", node: "iam" }
      ],
      flows: [
        {
          id: "attack", label: "Attack path (unprotected)",
          steps: [
            { from: "user", to: "app", tag: "PASS META URL", kind: "accent", text: "Attacker supplies 169.254.169.254 or a DNS-rebinding URL to a webhook/preview endpoint" },
            { from: "app", to: "imds", tag: "IMDSV1 GET", kind: "accent", text: "Service sends an unauthenticated GET from inside the VPC straight to instance metadata" },
            { from: "imds", to: "iam", tag: "LEAK CREDS", kind: "accent", text: "Metadata returns temporary node IAM credentials usable against S3 or Secrets Manager" },
            { from: "app", to: "user", tag: "PREVIEW EXFIL", kind: "async", text: "Credential JSON renders back inside the preview response or error message" }
          ]
        },
        {
          id: "defended", label: "Defended path (hardened)",
          steps: [
            { from: "user", to: "app", tag: "UNTRUSTED URL", kind: "default", text: "Webhook URL arrives at the fetch worker running with Pod Identity (no node IAM)" },
            { from: "app", to: "ssrf", tag: "PIN PUBLIC IP", kind: "link", text: "Fetcher resolves DNS once, blocks loopback/RFC1918/169.254 ranges, and disables redirects" },
            { from: "ssrf", to: "user", tag: "400 REJECTED", kind: "accent", text: "Any private or link-local IP target fails immediately with 400 Bad Request" },
            { from: "ssrf", to: "imds", tag: "IMDSV2 401", kind: "async", text: "Even if bypassed, IMDSv2 requires PUT token + hop limit 1, rejecting GETs with 401" },
            { from: "ssrf", to: "fw", tag: "ALLOWLIST", kind: "link", text: "Valid external URLs pass through DNS Firewall & Network Firewall to approved destinations" },
            { from: "app", to: "iam", tag: "ZERO ACCESS", kind: "async", text: "The fetch worker runs under its own Pod Identity role holding zero access to production databases or secrets, never the node role" }
          ]
        }
      ]
    },

    "sec-bola-idor": {
      summary: "Enumerating another customer's invoice ID via a valid token vs server-side ownership checks and database Row-Level Security.",
      zones: [
        { label: "AUTHN VS AUTHZ", c0: 1, r0: 0, c1: 2, r1: 2, kind: "security" },
        { label: "DATA ISOLATION", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "caller", label: "Logged-in user", icon: "🧑‍💻", col: 0, row: 1, role: "input", tag: "USER A", sub: "valid JWT, wrong ID", glyph: "browser", node: "client-spa" },
        { id: "apigw", label: "API Gateway", icon: "🚪", col: 1, row: 1, role: "backend", tag: "AUTHN", sub: "validates JWT OK", glyph: "gateway", node: "api-gateway" },
        { id: "svc", label: "Service + Authz", icon: "🔐", col: 2, row: 1, role: "focal", tag: "AUTHZ", sub: "owner_id === sub", glyph: "lock", node: "object-level-authz" },
        { id: "policy", label: "Defense policy", icon: "🧅", col: 2, row: 0, role: "store", tag: "SCOPE", sub: "allowlist writable", glyph: "shield", node: "defense-in-depth" },
        { id: "db", label: "Aurora + RLS", icon: "🗄️", col: 4, row: 1, role: "focal", tag: "TENANT", sub: "WHERE owner = $sub", glyph: "db", node: "aurora-postgres" }
      ],
      flows: [
        {
          id: "attack", label: "Attack path (unprotected)",
          steps: [
            { from: "caller", to: "apigw", tag: "GET /INV/1043", kind: "accent", text: "User A holds a genuine token and changes invoice ID 1042 to User B's ID 1043" },
            { from: "apigw", to: "svc", tag: "JWT VALID OK", kind: "default", text: "Gateway proves the token signature is valid (AuthN) and forwards the call" },
            { from: "svc", to: "db", tag: "BY ID ONLY", kind: "accent", text: "Handler queries WHERE id = 1043 without checking owner_id = auth.sub" },
            { from: "db", to: "caller", tag: "200 OTHER USER", kind: "accent", text: "User B's private invoice returns with 200 OK; attacker automates 1..100000" }
          ]
        },
        {
          id: "defended", label: "Defended path (hardened)",
          steps: [
            { from: "caller", to: "apigw", tag: "GET /INV/1043", kind: "default", text: "User A sends a valid JWT requesting another tenant's invoice ID" },
            { from: "apigw", to: "svc", tag: "SUB=USER_A", kind: "link", text: "Gateway verifies JWT and extracts immutable caller sub/tenant claims" },
            { from: "svc", to: "policy", tag: "CHECK OWNER", kind: "accent", text: "Data helper binds owner_id = auth.sub (never trusting a body userId field)" },
            { from: "svc", to: "db", tag: "RLS + OWNER", kind: "link", text: "Aurora queries WHERE id = $1 AND owner_id = $2 with Row-Level Security enforcing tenant context" },
            { from: "db", to: "caller", tag: "404 NOT FOUND", kind: "accent", text: "Zero rows match; service returns 404 without revealing whether ID 1043 exists" }
          ]
        }
      ]
    },

    "sec-supply-chain": {
      summary: "Leaked CI deploy keys or tampered build dependencies vs OIDC federation, PR scans, signed images, and EKS admission checks.",
      zones: [
        { label: "CI & SIGNING PIPELINE", c0: 1, r0: 0, c1: 3, r1: 2, kind: "security" },
        { label: "PROD CLUSTER", c0: 4, r0: 0, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "pr", label: "Pull request", icon: "🔀", col: 0, row: 1, role: "input", tag: "CODE", sub: "dependency or secret", glyph: "code", node: "pull-request" },
        { id: "scan", label: "Secret + SAST", icon: "🔎", col: 1, row: 1, role: "focal", tag: "CI GATE", sub: "block leaked keys", glyph: "eye", node: "ci-secrets" },
        { id: "oidc", label: "CI OIDC auth", icon: "🎟️", col: 2, row: 0, role: "backend", tag: "OIDC", sub: "short-lived STS role", glyph: "key", node: "ci-oidc" },
        { id: "sign", label: "Sign + SBOM", icon: "🔏", col: 2, row: 2, role: "focal", tag: "COSIGN", sub: "immutable digest", glyph: "pkg", node: "artifact-signing" },
        { id: "reg", label: "Image registry", icon: "📦", col: 3, row: 1, role: "store", tag: "ECR", sub: "immutable tags", glyph: "bucket", node: "artifact-registry" },
        { id: "adm", label: "EKS Admission", icon: "🛂", col: 4, row: 1, role: "backend", tag: "POLICY", sub: "verify sig + non-root", glyph: "shield", node: "k8s-admission-policy" }
      ],
      flows: [
        {
          id: "attack", label: "Attack path (unprotected)",
          steps: [
            { from: "pr", to: "scan", tag: "TROJAN DEP", kind: "accent", text: "Tampered dependency script runs during CI build on a repo with static cloud keys" },
            { from: "scan", to: "oidc", tag: "STEAL CI KEY", kind: "accent", text: "Malicious script reads long-lived AWS keys out of CI environment variables" },
            { from: "oidc", to: "reg", tag: "PUSH UNSIGNED", kind: "accent", text: "Attacker pushes an unreviewed container directly over :latest in the registry" },
            { from: "reg", to: "adm", tag: "DEPLOY :LATEST", kind: "accent", text: "Cluster pulls mutable :latest tag with zero signature verification" }
          ]
        },
        {
          id: "defended", label: "Defended path (hardened)",
          steps: [
            { from: "pr", to: "scan", tag: "BLOCK SECRETS", kind: "accent", text: "Secret scan, SAST, and CODEOWNERS gate every PR; pinned CI action SHAs prevent script drift" },
            { from: "scan", to: "oidc", tag: "15-MIN OIDC", kind: "link", text: "Only protected main runs assume a short-lived STS deploy role via OIDC (no stored keys)" },
            { from: "oidc", to: "sign", tag: "SIGN DIGEST", kind: "default", text: "Release build generates SBOM and Cosign signature tied to the SHA-256 digest" },
            { from: "sign", to: "reg", tag: "IMMUTABLE PUSH", kind: "link", text: "Artifact stored in ECR with immutable tag policy enabled" },
            { from: "reg", to: "adm", tag: "VERIFY SIG", kind: "accent", text: "EKS admission policy checks the cryptographic signature before any pod schedules" }
          ]
        }
      ]
    }
  });
})(window.CATALOG);
