# Security: building blocks

> Audio id: `sec-sec-blocks`. Save the NotebookLM audio as `audio/sec-sec-blocks.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the foundational security patterns behind defense in depth, zero trust, CSP, CSRF, parameterized queries, BOLA and DDoS mitigation.

## Security building blocks

Reusable defense patterns that block or contain attacks across edge, browser, backend and delivery.

### Defense in depth (Layered guard)

Put independent security checks at several layers so no single bug, misconfiguration, or leaked key lets an attacker walk straight to your data.

**Why it exists:** Every control has blind spots: a WAF misses business-logic flaws, a security group cannot inspect HTTP bodies, and app code sometimes has bugs. Layering edge filtering, TLS, auth checks, and database isolation ensures one bypass is caught by the next gate.

**Analogy:** A bank vault with a fence outside, a badge door in the lobby, a teller glass window, and a timed safe inside.

**Gotchas:**
- Adding overlapping identical rules creates ops noise without real safety; each layer should catch what the layer outside it cannot see.
- If an internal bypass exists (like a forgotten public database port or direct origin IP), an attacker skips all outer layers and you see 403s only on the main path while data leaks on the side.
- Alerting belongs on every gate: silent 401/403 spikes or VPC flow rejects are early warning signs of probing.

**Standard or tool:** NIST SP 800-53 / OWASP Defense in Depth. Pair preventive controls (WAF, TLS, RBAC) with detective controls (CloudTrail, GuardDuty) and containment (private subnets, IAM boundaries).

### Zero trust

Never trust a caller just because it comes from inside your office VPN or private VPC; verify identity, device posture, and permissions on every request.

**Why it exists:** Classic perimeter security treated everything inside the VPC as trusted friends. Once an attacker lands on one pod via SSRF or a leaked dependency, an open flat network lets them scan databases, caches, and internal admin APIs.

**Analogy:** Showing your keycard at every restricted lab door inside the building, not only at the front lobby desk.

**Gotchas:**
- Turning on strict mTLS without migrating health probes returns 503 Service Unavailable or TLS handshake failures on readiness checks.
- Expired short-lived workload certs cause sudden cluster-wide 401/503 outages if certificate rotation fails silently.
- Zero trust still needs network segmentation so compromised workloads cannot even open TCP sockets to unapproved ports.

**Standard or tool:** NIST SP 800-207 (Zero Trust Architecture). Replaces implicit network location trust with per-request authentication, mTLS encryption, and continuous authorization.

### Least privilege (Min scope)

Give every user, service role, and CI job the smallest set of permissions on the exact resources it needs, for the shortest time needed.

**Why it exists:** Wildcard permissions turn a minor bug into a full breach: if your image-resizing function has s3:* on all buckets or sts:AssumeRole everywhere, one SSRF or dependency flaw exposes every customer file.

**Analogy:** Giving a valet a key that only starts the engine and cannot open the glovebox or trunk.

**Gotchas:**
- Wildcard Resource: '*' on kms:Decrypt exposes everything encrypted under those keys, and wildcard iam:PassRole combined with permission to create or attach roles can escalate to a more privileged role — scope both to the exact resources.
- Overly tight policies deployed without testing in staging trigger HTTP 403 AccessDenied errors on edge-case error paths.
- Always check resource policies (S3 buckets, KMS keys, SQS queues) too: an open bucket policy undermines a tight IAM role.

**Standard or tool:** Principle of Least Privilege (IAM / RBAC / OAuth Scopes). Enforce per-service roles, short-lived STS/OIDC credentials, and periodic unused-permission pruning.

### Content Security Policy (CSP) (CSP policy)

An HTTP response header that tells the browser exactly which script sources, styles, frames, and API endpoints a page is allowed to load or run.

**Why it exists:** Even if user-supplied text slips past sanitization into your HTML, a strict nonce-based CSP stops the browser from executing injected inline scripts and blocks stolen tokens from being sent to an attacker's domain.

**Analogy:** A sealed guest list at the theater door: even if someone sneaks a stranger's name onto a sticky note backstage, the bouncer refuses to let them on stage.

**Gotchas:**
- Adding 'unsafe-inline' or 'unsafe-eval' to fix a third-party widget silently disables most XSS protection.
- Deploying an untested strict policy immediately breaks inline scripts and third-party analytics until you check Content-Security-Policy-Report-Only logs (often looking like silent UI freezes or failed fetches).
- Static CDN-cached HTML cannot reuse the same cryptographic nonce across visitors; SSR or edge middleware must inject a fresh nonce per response.

**Standard or tool:** W3C Content Security Policy Level 3 & Trusted Types. Combine script nonces with frame-ancestors 'none' (clickjacking defense) and Trusted Types to neutralize DOM XSS sinks.

### CSRF protection (CSRF token)

Ensure state-changing requests (transfers, password resets, deletes) prove they came intentionally from your own app, not a forged form on another site.

**Why it exists:** Browsers attach session cookies automatically whenever any website submits a form or triggers a cross-site request to your domain. Without SameSite attributes and cryptographic CSRF tokens, a malicious page can trick a signed-in user into making unwanted changes.

**Analogy:** A bank requiring a fresh one-time receipt stub from inside the branch before honoring a signed transfer slip.

**Gotchas:**
- Never perform state changes on GET endpoints: SameSite=Lax cookies are still sent on top-level cross-site GET navigations, so GET requests must never mutate state.
- If an app has an XSS flaw, an attacker can read the CSRF token too, which is why CSP and output encoding must back up CSRF tokens.
- Wildcard CORS headers paired with cookies or forgotten Origin verification return 200 to attacker pages instead of failing with HTTP 403.

**Standard or tool:** OWASP CSRF Prevention (SameSite + Synchronizer Token + Fetch Metadata). Rely on SameSite=Lax/Strict cookies, verify Origin/Sec-Fetch-Site headers, and enforce per-session tokens on mutations.

### Same-Origin Policy & CORS (CORS policy)

The Same-Origin Policy stops other websites from reading your user's browser responses; CORS lets your backend carefully allow only trusted frontend origins.

**Why it exists:** By default, a page on attacker.example cannot read responses fetched with your user's cookies from app.example. Teams often try to silence browser console errors with permissive CORS headers, accidentally letting any website read private API data.

**Analogy:** Clear glass rules in a shared lobby: strangers can knock on the counter, but only visitors holding a badge from your sister building can read the ledger back.

**Gotchas:**
- Reflecting whatever req.headers.origin sends or trusting substrings like endsWith('example.com') lets evil-example.com steal user data.
- CORS preflight mismatches trigger browser TypeError network failures and HTTP 403/405 responses even though curl works fine.
- Never skip server-side CSRF checks because of CORS: CORS hides responses from attackers, but simple POSTs still execute on the server unless blocked.

**Standard or tool:** WHATWG Fetch Standard (CORS & Origin). Pair exact-match Origin allowlists and Vary: Origin caching headers with CSRF tokens on cookie-authenticated endpoints.

### Parameterized queries & validation (Param queries)

Send SQL or NoSQL query templates and user input separately to the database engine so user text can never turn into query commands.

**Why it exists:** Joining user strings into a SQL statement or passing raw JSON filter objects straight into DocumentDB lets attackers rewrite the query logic, dump every table, or bypass login checks.

**Analogy:** Handing a pharmacist a printed form with locked blank boxes instead of letting customers write new instructions onto the prescription.

**Gotchas:**
- Query placeholders cannot parameterize table names, column names, or ORDER BY directions: those must go through a strict server-side allowlist.
- In DocumentDB/MongoDB APIs, passing req.body.filter directly allows operator objects such as {$ne: null} to match every user unless schema-validated first.
- Invalid or rejected types should return HTTP 400 Bad Request, never raw SQL syntax errors (HTTP 500) that reveal table and column names.

**Standard or tool:** OWASP SQL & NoSQL Injection Prevention. Combine prepared statements, strict schema validation (rejecting unexpected object types), and least-privilege DB roles.

### Object-level authorization (BOLA defense) (Object authz)

Check on the server that the signed-in caller actually owns or has permission for the exact record ID requested, on every read, edit, and delete.

**Why it exists:** Edge gateways and JWT verification prove who a caller is, not whether user A owns invoice #40812. Broken Object Level Authorization (BOLA/IDOR) is the #1 API vulnerability because endpoints trust an ID from the URL or JSON body.

**Analogy:** A hotel keycard opens your room floor AND only your specific room door, not any door whose number you walk up to.

**Gotchas:**
- Using UUIDs instead of sequential integers hides easy guessing (security through obscurity) but never fixes missing ownership checks.
- Returning 403 Forbidden vs 404 Not Found tells attackers whether a record ID exists; most private APIs return 404 for unauthorized IDs.
- GraphQL resolvers and batch endpoints frequently enforce auth on the parent query while forgetting ownership checks on nested fields.

**Standard or tool:** OWASP API Security Top 10 (API1: BOLA / API5: BFLA). Push tenant and owner predicates directly into the data-access layer so every endpoint enforces ownership consistently.

### SSRF defense & IMDSv2 (SSRF / IMDSv2)

Validate and isolate any URL your server fetches on a user's behalf, block private and cloud-metadata IP ranges, and require session tokens on instance metadata.

**Why it exists:** Webhook testers, link previews, and PDF generators take user URLs and fetch them from inside your VPC. Without strict SSRF controls, attackers point your server at localhost, internal admin tools, or 169.254.169.254 to steal temporary IAM role credentials.

**Analogy:** Checking an envelope's destination before a mail courier leaves the building so nobody tricks them into rummaging through the CEO's filing cabinet.

**Gotchas:**
- Checking only the hostname string fails against DNS rebinding, hex/octal IP notation, or an HTTP 302 redirect back to 169.254.169.254.
- Leaving IMDSv1 enabled on EKS worker nodes lets any pod with SSRF read the node's broader IAM role unless hop limit is 1 and Pod Identity is used.
- Blocked outbound attempts should fail fast with HTTP 400/422 Unprocessable Entity rather than hanging until a 504 Gateway Timeout.

**Standard or tool:** OWASP SSRF Prevention + AWS IMDSv2. Combine IMDSv2 session enforcement with resolved-IP egress checks and isolated proxy subnets for user-supplied URLs.

### DDoS mitigation (DDoS shield)

Absorb network floods at anycast edge locations, cache read bursts at a CDN, rate-limit expensive routes, and shed overload gracefully before origins collapse.

**Why it exists:** DDoS attacks exhaust bandwidth, TCP connection tables, CPU, or database slots to knock your app offline. You cannot scale application servers fast enough or cheaply enough to out-muscle a global botnet at the origin.

**Analogy:** Opening wide storm-drain channels miles upstream and putting turnstiles at the stadium gate so a crowd never crushes the ticket booth.

**Gotchas:**
- If attackers discover your ALB or EC2 IP behind CloudFront (via old DNS records or SSL cert logs), they bypass Shield/WAF edge rules completely.
- Caching 200 responses helps, but random cache-busting query strings forward straight to origin unless you strip unknown query params at the CDN.
- Setting WAF rate thresholds too low blocks legitimate office NATs or mobile carrier gateways with false HTTP 429s.

**Standard or tool:** Edge Anycast Scrubbing + Rate Limiting + Origin Cloak. Lock origin security groups to CloudFront managed prefix lists or secret origin-verify headers so all traffic traverses Shield and WAF.
