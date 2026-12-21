# Security: CSRF & Session Hijacking

> Audio id: `sec-csrf-session`. Save the NotebookLM audio as `audio/sec-csrf-session.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder.

## CSRF & Session Hijacking

**Attack surface:** Frontend ↔ Auth

Prevent rogue websites from silently triggering authenticated actions or reading API data by pairing SameSite HttpOnly cookies, Origin verification, and anti-CSRF tokens.

### How the attack works
**Entry:** An already signed-in user visits a malicious third-party page containing a hidden auto-submitting form or cross-origin fetch.
- The third-party page submits a POST request to app.example.com/api/transfer.
- If cookies lack SameSite=Lax/Strict, the browser automatically attaches the victim's session cookie.
- Without Origin checks or an unguessable CSRF token, the server executes the action thinking the user clicked it.

**Attacker goal:** Change email/password, drain balances, or trigger admin actions using the victim's active cookie session.

### Blast radius & signals
What breaks:
- Unauthorized state changes (transfers, role grants, account takeover via email change).
- Overly permissive CORS headers (Access-Control-Allow-Origin reflection + Credentials) let attackers read replies too.
- Unencrypted HTTP hops or missing Secure flag leak cookies to network eavesdroppers.

Signals & HTTP codes:
- Elevated HTTP 403 Forbidden errors flagged as missing/invalid CSRF token or bad Origin header.
- Cross-origin requests carrying unexpected Sec-Fetch-Site: cross-site headers on mutation routes.

### Hardened stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Where TLS ends: TLS all the way to the app
- Middle layer: Backend for Frontend (BFF)
- Compute: ECS on Fargate
- Architecture style: Monolith
- State: Stateless services
- Messaging: Amazon SQS
- Cache: ElastiCache (Valkey / Redis OSS)
- Database: Aurora / RDS for PostgreSQL
- Connection pooling: Amazon RDS Proxy
- High availability: Multi-AZ (active-passive)
- CloudFront: on
- WAF: on

The BFF holds upstream tokens securely while issuing HttpOnly, Secure, SameSite=Lax cookies to the browser, verifying Origin/Fetch-Metadata and CSRF tokens before forwarding state-changing calls.

### Flow: Attack path (unprotected)
1. Rogue website → Victim browser: Rogue page secretly submits a cross-origin POST form while the victim stays signed in
2. Victim browser → BFF boundary: Without SameSite=Lax/Strict, the browser attaches the victim's session cookie automatically
3. BFF boundary → Mutation API: Server skips Origin and CSRF-token verification, accepting the forged mutation
4. Mutation API → Rogue website: If CORS reflects any Origin with credentials, the rogue page's JavaScript can also read the private response — but the mutation already executed

### Flow: Defended path (hardened)
1. Rogue website → Victim browser: Rogue site triggers a cross-site POST toward app.example.com
2. Victim browser → BFF boundary: SameSite=Lax blocks the browser from attaching the __Host- session cookie on cross-site POSTs
3. BFF boundary → CSRF + Origin: BFF also sees Sec-Fetch-Site: cross-site and a missing X-CSRF-Token header
4. CSRF + Origin → Rogue website: Request stops at the BFF with 403 Forbidden; the API mutation never executes
5. Victim browser → CORS allowlist: Strict exact-origin CORS: the browser hides the response from the rogue origin (CORS controls reading, and SameSite plus the token check above already stopped the mutation)
6. BFF boundary → Mutation API: Only genuine same-origin requests with valid session + token reach backend services

### Defenses used
- **Session cookies:** Uses HttpOnly, Secure, and SameSite=Lax/Strict attributes to protect cookies in transit and across sites.
- **CSRF protection:** Enforces Origin/Sec-Fetch-Site verification and per-session anti-CSRF tokens on every mutation.
- **Same-Origin Policy & CORS:** Restricts cross-origin credentialed reads via an exact origin allowlist and Vary: Origin.
- **Backend for Frontend (BFF):** Terminates browser cookie sessions at a single server-side boundary.
- **TLS all the way to the app:** Prevents session interception anywhere along the network path.

### Defense trade-offs
- **SameSite=Strict vs SameSite=Lax + CSRF token.** Pick SameSite=Strict: For high-sensitivity banking or admin portals where external links should require re-auth. Pick SameSite=Lax + CSRF token: For consumer web apps where clicking a link from an email or search result should keep you logged in.
- **Cookie session + CSRF vs Authorization: Bearer header.** Pick Cookie session + CSRF: When paired with a BFF so tokens never enter JS memory. Pick Authorization: Bearer header: For first-party mobile apps or pure API clients (never store long-lived bearer tokens in XSS-accessible storage).

### Bypass modes & real fixes
- **State-changing GET handlers.** Clicking a simple link on another site still sends SameSite=Lax cookies on top-level GET navigations. Real fix: Never mutate state in GET endpoints; require POST/PUT/DELETE with CSRF validation.
- **Sibling subdomain takeover + SameSite bypass.** Cookies scoped with Domain=.example.com are still within the 'same site' for an attacker who controls old-blog.example.com. Real fix: Bind cookies to exact host (__Host- prefix), keep SameSite strict, and enforce CSRF tokens + Sec-Fetch-Site.

### Hardening ladder
- **Baseline:** Mark every session cookie Secure; HttpOnly; SameSite=Lax; Ensure GET routes never modify state; Enforce strict exact-match CORS allowlists
- **Defense in depth:** Check Origin and Sec-Fetch-Site headers on all state-changing routes; Require a per-session anti-CSRF header token on unsafe HTTP methods; Use __Host- cookie prefix to prevent subdomain overwriting
- **Zero trust:** Adopt step-up WebAuthn/MFA re-authentication for sensitive actions; Bind session lifetimes to short idle windows and anomaly detection
