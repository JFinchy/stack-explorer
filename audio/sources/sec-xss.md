# Security: XSS & Browser Script Injection

> Audio id: `sec-xss`. Save the NotebookLM audio as `audio/sec-xss.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder.

## XSS & Browser Script Injection

**Attack surface:** Frontend

Prevent untrusted text from executing as JavaScript inside a visitor's browser by combining context-aware output encoding, safe DOM APIs, strict CSP nonces, and HttpOnly cookies.

### How the attack works
**Entry:** An attacker saves malicious markup in a profile field, comment, URL hash, or third-party widget loaded by the page.
- Server-rendered HTML or client JavaScript inserts the untrusted string via raw HTML interpolation or element.innerHTML.
- The browser's HTML/JS parser treats the injected markup as executable script running under your site's origin.
- The script reads DOM data, calls authenticated APIs as the victim, or attempts to exfiltrate tokens via fetch.

**Attacker goal:** Hijack user sessions, perform actions on the victim's behalf, or steal sensitive page data.

### Blast radius & signals
What breaks:
- Complete account takeover for every user who views a poisoned page (wormable stored XSS).
- LocalStorage or non-HttpOnly tokens are silently read and sent to attacker servers.
- Attackers forge legitimate user actions with valid CSRF tokens from inside the real origin.

Signals & HTTP codes:
- CSP violation reports (POST telemetry to your report-uri/report-to endpoint).
- Unexpected outbound connect-src blocks in browser security telemetry.
- WAF 403 blocks flagging suspicious script fragments in query/form fields.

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

Keeping tokens out of browser JavaScript via a BFF and HttpOnly cookies removes the highest-value target, while strict edge security headers (CSP) and framework auto-escaping stop injected scripts from executing or exfiltrating data.

### Flow: Attack path (unprotected)
1. Malicious payload → BFF / App SSR: Attacker saves an unescaped script string into a comment or profile bio
2. BFF / App SSR → HTML / DOM sink: SSR or innerHTML drops raw user text straight into the DOM without encoding or CSP
3. HTML / DOM sink → HttpOnly cookie: Injected script runs with full origin access and reads non-HttpOnly tokens or LocalStorage
4. HttpOnly cookie → Malicious payload: Stolen session token is shipped out to an attacker-controlled collection domain

### Flow: Defended path (hardened)
1. Malicious payload → Edge headers: Untrusted input passes through edge WAF and server validation
2. Edge headers → BFF / App SSR: Backend stores raw data safely and renders templates using contextual encoding
3. BFF / App SSR → Edge headers: SSR stamps a fresh per-response nonce into the HTML it emits; the edge serves the strict CSP header, so injected markup has no valid nonce
4. Edge headers → HTML / DOM sink: Browser treats comment characters strictly as text nodes via textContent / auto-escaping
5. HTML / DOM sink → CSP + Headers: Even if a sink slips, strict script-src nonce refuses injected script execution and logs a report
6. BFF / App SSR → HttpOnly cookie: BFF issues HttpOnly cookies so JavaScript cannot read or exfiltrate session tokens

### Defenses used
- **Content Security Policy (CSP):** Stops inline scripts and unknown external script URLs from executing even if an injection bug slips into the HTML.
- **Security headers and CORS:** Delivers Content-Security-Policy and X-Content-Type-Options: nosniff consistently from the edge.
- **Session cookies:** Marks session cookies HttpOnly so injected JavaScript cannot read or exfiltrate session identifiers.
- **Backend for Frontend (BFF):** Keeps OAuth access and refresh tokens server-side rather than storing them in web Storage.
- **AWS WAF:** Provides a coarse outer filter blocking common automated XSS probing payloads.

### Defense trade-offs
- **Strict nonce-based CSP vs Static CDN HTML caching.** Pick Strict nonce-based CSP: When SSR or edge middleware can stamp a fresh cryptographic nonce per response. Pick Static CDN HTML caching: When serving purely static SPA HTML: use hash-based CSP or strict 'self' bundles with zero inline script.
- **Server-side HTML sanitizer vs Plain-text / Markdown rendering.** Pick Server-side HTML sanitizer: Only when users must author rich HTML (pair with a maintained allowlist sanitizer + sandboxed iframe). Pick Plain-text / Markdown rendering: For 99% of fields: render text via safe DOM APIs (textContent) and never emit raw HTML.

### Bypass modes & real fixes
- **Allowing 'unsafe-inline' or wildcards in CSP.** Permitting unsafe-inline or trusting broad CDN hosts allows attackers to run inline payloads or load public JS gadgets. Real fix: Remove 'unsafe-inline', issue per-request nonces with 'strict-dynamic', and pin connect-src.
- **Dangerous DOM sinks and href='javascript:'.** Framework auto-escaping protects text nodes, not user-supplied link URLs or dangerouslySetInnerHTML calls. Real fix: Allow only https:/http: URL schemes before rendering href attributes and enforce Trusted Types policies.

### Hardening ladder
- **Baseline:** Use framework text bindings (never innerHTML) and validate URL schemes; Store sessions in HttpOnly Secure cookies, not localStorage; Serve X-Content-Type-Options: nosniff
- **Defense in depth:** Deploy strict nonce/hash CSP blocking unsafe-inline and restricting connect-src; Enable Content-Security-Policy-Report-Only first, monitor violations, then enforce; Validate and sanitize rich-text inputs server-side
- **Zero trust:** Enforce Trusted Types in CSP so raw DOM sinks throw at runtime; Isolate untrusted user previews on a separate sandboxed origin
