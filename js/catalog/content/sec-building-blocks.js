/* Security building blocks: ten reusable security patterns (tab: "security", layer: "sec-blocks"). */
(function (C) {
  "use strict";
  C.addNodes({
    "defense-in-depth": {
      id: "defense-in-depth", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "Defense in depth", short: "Layered guard", icon: "🧅",
      plainEnglish: "Put independent security checks at several layers so no single bug, misconfiguration, or leaked key lets an attacker walk straight to your data.",
      whyItExists: "Every control has blind spots: a WAF misses business-logic flaws, a security group cannot inspect HTTP bodies, and app code sometimes has bugs. Layering edge filtering, TLS, auth checks, and database isolation ensures one bypass is caught by the next gate.",
      analogy: "A bank vault with a fence outside, a badge door in the lobby, a teller glass window, and a timed safe inside.",
      connects: { from: ["waf", "security-headers", "sg-app"], to: ["iam", "kms", "object-level-authz"] },
      config: {
        format: "yaml",
        title: "Five independent gates on one request",
        value: {
          edge: "Shield + WAF rate limit & SQLi/XSS inspection",
          transport: "TLS 1.3 from browser through reverse proxy to origin",
          network: "Private subnets + Security Groups + default-deny NACL",
          application: "JWT signature check + object-level ownership check",
          data: "Parameterized queries + KMS encryption + scoped IAM role"
        }
      },
      gotchas: [
        "Adding overlapping identical rules creates ops noise without real safety; each layer should catch what the layer outside it cannot see.",
        "If an internal bypass exists (like a forgotten public database port or direct origin IP), an attacker skips all outer layers and you see 403s only on the main path while data leaks on the side.",
        "Alerting belongs on every gate: silent 401/403 spikes or VPC flow rejects are early warning signs of probing."
      ],
      standard: {
        name: "NIST SP 800-53 / OWASP Defense in Depth",
        note: "Pair preventive controls (WAF, TLS, RBAC) with detective controls (CloudTrail, GuardDuty) and containment (private subnets, IAM boundaries)."
      }
    },

    "zero-trust": {
      id: "zero-trust", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "Zero trust", short: "Zero trust", icon: "🪪",
      plainEnglish: "Never trust a caller just because it comes from inside your office VPN or private VPC; verify identity, device posture, and permissions on every request.",
      whyItExists: "Classic perimeter security treated everything inside the VPC as trusted friends. Once an attacker lands on one pod via SSRF or a leaked dependency, an open flat network lets them scan databases, caches, and internal admin APIs.",
      analogy: "Showing your keycard at every restricted lab door inside the building, not only at the front lobby desk.",
      connects: { from: ["sse-ztna", "service-auth", "mesh-istio-ambient"], to: ["tls-end-to-end", "k8s-network-policy", "iam"] },
      config: {
        format: "yaml",
        title: "Zero trust verification per hop",
        value: {
          humanAccess: "Short-lived OIDC session + hardware MFA + device health",
          workloadIdentity: "SPIFFE certificate or AWS IAM STS token (no static keys)",
          transport: "Mutual TLS (mTLS) inside the VPC and cluster",
          authorization: "Explicit allow-list policy (Cedar/OPA or Istio AuthorizationPolicy)"
        }
      },
      gotchas: [
        "Turning on strict mTLS without migrating health probes returns 503 Service Unavailable or TLS handshake failures on readiness checks.",
        "Expired short-lived workload certs cause sudden cluster-wide 401/503 outages if certificate rotation fails silently.",
        "Zero trust still needs network segmentation so compromised workloads cannot even open TCP sockets to unapproved ports."
      ],
      standard: {
        name: "NIST SP 800-207 (Zero Trust Architecture)",
        note: "Replaces implicit network location trust with per-request authentication, mTLS encryption, and continuous authorization."
      }
    },

    "least-privilege": {
      id: "least-privilege", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "Least privilege", short: "Min scope", icon: "🗝️",
      plainEnglish: "Give every user, service role, and CI job the smallest set of permissions on the exact resources it needs, for the shortest time needed.",
      whyItExists: "Wildcard permissions turn a minor bug into a full breach: if your image-resizing function has s3:* on all buckets or sts:AssumeRole everywhere, one SSRF or dependency flaw exposes every customer file.",
      analogy: "Giving a valet a key that only starts the engine and cannot open the glovebox or trunk.",
      connects: { from: ["iam", "pod-identity", "ci-oidc"], to: ["kms", "secrets-manager", "s3"] },
      config: {
        format: "json",
        title: "Scoped IAM policy for one worker role",
        value: {
          Version: "2012-10-17",
          Statement: [
            {
              Effect: "Allow",
              Action: ["dynamodb:GetItem", "dynamodb:PutItem"],
              Resource: "arn:aws:dynamodb:us-east-1:123456789012:table/orders-prod"
            }
          ]
        }
      },
      gotchas: [
        "Wildcard Resource: '*' on kms:Decrypt exposes everything encrypted under those keys, and wildcard iam:PassRole combined with permission to create or attach roles can escalate to a more privileged role — scope both to the exact resources.",
        "Overly tight policies deployed without testing in staging trigger HTTP 403 AccessDenied errors on edge-case error paths.",
        "Always check resource policies (S3 buckets, KMS keys, SQS queues) too: an open bucket policy undermines a tight IAM role."
      ],
      standard: {
        name: "Principle of Least Privilege (IAM / RBAC / OAuth Scopes)",
        note: "Enforce per-service roles, short-lived STS/OIDC credentials, and periodic unused-permission pruning."
      }
    },

    "csp-policy": {
      id: "csp-policy", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "Content Security Policy (CSP)", short: "CSP policy", icon: "📜",
      plainEnglish: "An HTTP response header that tells the browser exactly which script sources, styles, frames, and API endpoints a page is allowed to load or run.",
      whyItExists: "Even if user-supplied text slips past sanitization into your HTML, a strict nonce-based CSP stops the browser from executing injected inline scripts and blocks stolen tokens from being sent to an attacker's domain.",
      analogy: "A sealed guest list at the theater door: even if someone sneaks a stranger's name onto a sticky note backstage, the bouncer refuses to let them on stage.",
      connects: { from: ["security-headers", "edge-middleware"], to: ["html-doc", "cors-sop", "render-ssr"] },
      config: {
        format: "code",
        lang: "http",
        title: "Strict nonce-based CSP response header",
        value: "Content-Security-Policy:\n  default-src 'self';\n  script-src 'nonce-EXAMPLE9f8a7b' 'strict-dynamic';\n  connect-src 'self' https://api.example.com;\n  object-src 'none';\n  base-uri 'none';\n  frame-ancestors 'none';"
      },
      gotchas: [
        "Adding 'unsafe-inline' or 'unsafe-eval' to fix a third-party widget silently disables most XSS protection.",
        "Deploying an untested strict policy immediately breaks inline scripts and third-party analytics until you check Content-Security-Policy-Report-Only logs (often looking like silent UI freezes or failed fetches).",
        "Static CDN-cached HTML cannot reuse the same cryptographic nonce across visitors; SSR or edge middleware must inject a fresh nonce per response."
      ],
      standard: {
        name: "W3C Content Security Policy Level 3 & Trusted Types",
        note: "Combine script nonces with frame-ancestors 'none' (clickjacking defense) and Trusted Types to neutralize DOM XSS sinks."
      }
    },

    "csrf-protection": {
      id: "csrf-protection", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "CSRF protection", short: "CSRF token", icon: "🎟️",
      plainEnglish: "Ensure state-changing requests (transfers, password resets, deletes) prove they came intentionally from your own app, not a forged form on another site.",
      whyItExists: "Browsers attach session cookies automatically whenever any website submits a form or triggers a cross-site request to your domain. Without SameSite attributes and cryptographic CSRF tokens, a malicious page can trick a signed-in user into making unwanted changes.",
      analogy: "A bank requiring a fresh one-time receipt stub from inside the branch before honoring a signed transfer slip.",
      connects: { from: ["auth-cookies", "cors-sop"], to: ["bff", "api-gateway"] },
      config: {
        format: "code",
        lang: "http",
        title: "Layered cookie + token CSRF check",
        value: "Set-Cookie: sid=opaque-EXAMPLE-id; HttpOnly; Secure; SameSite=Lax; Path=/\n\nPOST /api/transfer HTTP/1.1\nHost: app.example.com\nOrigin: https://app.example.com\nX-CSRF-Token: rand-EXAMPLE-token-bound-to-session\n\n// Server rejects with 403 Forbidden if Origin mismatches or token is missing"
      },
      gotchas: [
        "Never perform state changes on GET endpoints: SameSite=Lax cookies are still sent on top-level cross-site GET navigations, so GET requests must never mutate state.",
        "If an app has an XSS flaw, an attacker can read the CSRF token too, which is why CSP and output encoding must back up CSRF tokens.",
        "Wildcard CORS headers paired with cookies or forgotten Origin verification return 200 to attacker pages instead of failing with HTTP 403."
      ],
      standard: {
        name: "OWASP CSRF Prevention (SameSite + Synchronizer Token + Fetch Metadata)",
        note: "Rely on SameSite=Lax/Strict cookies, verify Origin/Sec-Fetch-Site headers, and enforce per-session tokens on mutations."
      }
    },

    "cors-sop": {
      id: "cors-sop", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "Same-Origin Policy & CORS", short: "CORS policy", icon: "🌐",
      plainEnglish: "The Same-Origin Policy stops other websites from reading your user's browser responses; CORS lets your backend carefully allow only trusted frontend origins.",
      whyItExists: "By default, a page on attacker.example cannot read responses fetched with your user's cookies from app.example. Teams often try to silence browser console errors with permissive CORS headers, accidentally letting any website read private API data.",
      analogy: "Clear glass rules in a shared lobby: strangers can knock on the counter, but only visitors holding a badge from your sister building can read the ledger back.",
      connects: { from: ["security-headers", "client-spa"], to: ["alb", "api-gateway", "bff"] },
      config: {
        format: "code",
        lang: "js",
        title: "Strict CORS allowlist middleware (example)",
        value: "const ALLOWED = new Set(['https://app.example.com', 'https://admin.example.com']);\nfunction setCors(req, res) {\n  const origin = req.headers.origin;\n  if (origin && ALLOWED.has(origin)) {\n    res.setHeader('Access-Control-Allow-Origin', origin);\n    res.setHeader('Access-Control-Allow-Credentials', 'true');\n    res.setHeader('Vary', 'Origin');\n  }\n}"
      },
      gotchas: [
        "Reflecting whatever req.headers.origin sends or trusting substrings like endsWith('example.com') lets evil-example.com steal user data.",
        "CORS preflight mismatches trigger browser TypeError network failures and HTTP 403/405 responses even though curl works fine.",
        "Never skip server-side CSRF checks because of CORS: CORS hides responses from attackers, but simple POSTs still execute on the server unless blocked."
      ],
      standard: {
        name: "WHATWG Fetch Standard (CORS & Origin)",
        note: "Pair exact-match Origin allowlists and Vary: Origin caching headers with CSRF tokens on cookie-authenticated endpoints."
      }
    },

    "parameterized-queries": {
      id: "parameterized-queries", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "Parameterized queries & validation", short: "Param queries", icon: "🧹",
      plainEnglish: "Send SQL or NoSQL query templates and user input separately to the database engine so user text can never turn into query commands.",
      whyItExists: "Joining user strings into a SQL statement or passing raw JSON filter objects straight into DocumentDB lets attackers rewrite the query logic, dump every table, or bypass login checks.",
      analogy: "Handing a pharmacist a printed form with locked blank boxes instead of letting customers write new instructions onto the prescription.",
      connects: { from: ["ecs-fargate", "lambda", "eks"], to: ["aurora-postgres", "dynamodb", "documentdb"] },
      config: {
        format: "code",
        lang: "js",
        title: "Prepared SQL statement & schema validation",
        value: "// Safe: Postgres compiles $1 strictly as a scalar value, never SQL syntax\nconst row = await db.query(\n  'SELECT id, email FROM users WHERE account_id = $1 AND status = $2',\n  [parsedInput.accountId, 'active']\n);\n// Dynamic sort columns must map through an explicit allowlist, never $1\nconst SORT_MAP = { created: 'created_at', name: 'full_name' };\nconst orderCol = SORT_MAP[parsedInput.sort] || 'created_at';"
      },
      gotchas: [
        "Query placeholders cannot parameterize table names, column names, or ORDER BY directions: those must go through a strict server-side allowlist.",
        "In DocumentDB/MongoDB APIs, passing req.body.filter directly allows operator objects such as {$ne: null} to match every user unless schema-validated first.",
        "Invalid or rejected types should return HTTP 400 Bad Request, never raw SQL syntax errors (HTTP 500) that reveal table and column names."
      ],
      standard: {
        name: "OWASP SQL & NoSQL Injection Prevention",
        note: "Combine prepared statements, strict schema validation (rejecting unexpected object types), and least-privilege DB roles."
      }
    },

    "object-level-authz": {
      id: "object-level-authz", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "Object-level authorization (BOLA defense)", short: "Object authz", icon: "🔐",
      plainEnglish: "Check on the server that the signed-in caller actually owns or has permission for the exact record ID requested, on every read, edit, and delete.",
      whyItExists: "Edge gateways and JWT verification prove who a caller is, not whether user A owns invoice #40812. Broken Object Level Authorization (BOLA/IDOR) is the #1 API vulnerability because endpoints trust an ID from the URL or JSON body.",
      analogy: "A hotel keycard opens your room floor AND only your specific room door, not any door whose number you walk up to.",
      connects: { from: ["user-token-auth", "api-gateway", "bff"], to: ["aurora-postgres", "dynamodb", "s3"] },
      config: {
        format: "code",
        lang: "js",
        title: "Tenant & owner check scoped in data access",
        value: "// Verify ownership from the verified JWT sub/tenant claim, never a body userId\nconst order = await db.query(\n  'SELECT id, total_cents FROM orders WHERE id = $1 AND owner_id = $2',\n  [req.params.orderId, req.auth.sub]\n);\nif (!order.rows.length) return res.status(404).json({ error: 'Not found' });"
      },
      gotchas: [
        "Using UUIDs instead of sequential integers hides easy guessing (security through obscurity) but never fixes missing ownership checks.",
        "Returning 403 Forbidden vs 404 Not Found tells attackers whether a record ID exists; most private APIs return 404 for unauthorized IDs.",
        "GraphQL resolvers and batch endpoints frequently enforce auth on the parent query while forgetting ownership checks on nested fields."
      ],
      standard: {
        name: "OWASP API Security Top 10 (API1: BOLA / API5: BFLA)",
        note: "Push tenant and owner predicates directly into the data-access layer so every endpoint enforces ownership consistently."
      }
    },

    "ssrf-egress-controls": {
      id: "ssrf-egress-controls", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "SSRF defense & IMDSv2", short: "SSRF / IMDSv2", icon: "🚧",
      plainEnglish: "Validate and isolate any URL your server fetches on a user's behalf, block private and cloud-metadata IP ranges, and require session tokens on instance metadata.",
      whyItExists: "Webhook testers, link previews, and PDF generators take user URLs and fetch them from inside your VPC. Without strict SSRF controls, attackers point your server at localhost, internal admin tools, or 169.254.169.254 to steal temporary IAM role credentials.",
      analogy: "Checking an envelope's destination before a mail courier leaves the building so nobody tricks them into rummaging through the CEO's filing cabinet.",
      connects: { from: ["ecs-fargate", "eks", "network-firewall"], to: ["dns-firewall", "iam", "nat-gateway"] },
      config: {
        format: "code",
        lang: "text",
        title: "Layered SSRF + EC2/EKS IMDSv2 hardening",
        value: "1. Enforce HttpTokens=required (IMDSv2) and HttpPutResponseHopLimit=1 on EC2/EKS nodes\n2. Resolve DNS in an isolated fetch proxy; reject 127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16, ::1, fc00::/7, fe80::/10\n3. Disable automatic HTTP redirects (or re-validate every 301/302 Location target)\n4. Route untrusted outbound fetches through a locked-down egress subnet + DNS Firewall"
      },
      gotchas: [
        "Checking only the hostname string fails against DNS rebinding, hex/octal IP notation, or an HTTP 302 redirect back to 169.254.169.254.",
        "Leaving IMDSv1 enabled on EKS worker nodes lets any pod with SSRF read the node's broader IAM role unless hop limit is 1 and Pod Identity is used.",
        "Blocked outbound attempts should fail fast with HTTP 400/422 Unprocessable Entity rather than hanging until a 504 Gateway Timeout."
      ],
      standard: {
        name: "OWASP SSRF Prevention + AWS IMDSv2",
        note: "Combine IMDSv2 session enforcement with resolved-IP egress checks and isolated proxy subnets for user-supplied URLs."
      }
    },

    "ddos-mitigation": {
      id: "ddos-mitigation", tab: "security", layer: "sec-blocks", kind: "pattern",
      name: "DDoS mitigation", short: "DDoS shield", icon: "🧯",
      plainEnglish: "Absorb network floods at anycast edge locations, cache read bursts at a CDN, rate-limit expensive routes, and shed overload gracefully before origins collapse.",
      whyItExists: "DDoS attacks exhaust bandwidth, TCP connection tables, CPU, or database slots to knock your app offline. You cannot scale application servers fast enough or cheaply enough to out-muscle a global botnet at the origin.",
      analogy: "Opening wide storm-drain channels miles upstream and putting turnstiles at the stadium gate so a crowd never crushes the ticket booth.",
      connects: { from: ["persona-ddos-bot", "shield", "cloudfront"], to: ["waf", "rate-limiting", "alb"] },
      config: {
        format: "yaml",
        title: "Multi-layer edge-to-origin DDoS stack",
        value: {
          layer3_4: "AWS Shield anycast SYN proxy + UDP reflection scrubbing",
          layer7_cache: "CloudFront serves cacheable GETs/404s without touching origin",
          layer7_waf: "WAF rate-based rules (429 Too Many Requests) + bot challenge",
          origin: "ALB strict idle/header timeouts + security groups blocking direct origin IPs"
        }
      },
      gotchas: [
        "If attackers discover your ALB or EC2 IP behind CloudFront (via old DNS records or SSL cert logs), they bypass Shield/WAF edge rules completely.",
        "Caching 200 responses helps, but random cache-busting query strings forward straight to origin unless you strip unknown query params at the CDN.",
        "Setting WAF rate thresholds too low blocks legitimate office NATs or mobile carrier gateways with false HTTP 429s."
      ],
      standard: {
        name: "Edge Anycast Scrubbing + Rate Limiting + Origin Cloak",
        note: "Lock origin security groups to CloudFront managed prefix lists or secret origin-verify headers so all traffic traverses Shield and WAF."
      }
    }
  });
})(window.CATALOG);
