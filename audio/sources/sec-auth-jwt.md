# Security: Credential Stuffing & JWT Forgery

> Audio id: `sec-auth-jwt`. Save the NotebookLM audio as `audio/sec-auth-jwt.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder.

## Credential Stuffing & JWT Forgery

**Attack surface:** Identity & Auth

Stop automated password-stuffing bots and token tampering using a managed identity provider, MFA, adaptive rate limits, and strict asymmetric JWT verification.

### How the attack works
**Entry:** Attackers replay leaked username/password lists at /login or submit tampered Bearer tokens to protected APIs.
- Botnets spray credential pairs breached from other websites across login and password-reset endpoints.
- If login lacks rate-limiting/lockout and MFA, users who reuse breached passwords are taken over silently (password hashing strength only matters later, if the database itself leaks).
- On token APIs, poorly coded verifiers accept alg: 'none', wrong keys, or expired tokens without signature checks.

**Attacker goal:** Take over user accounts, mint forged admin tokens, or replay stolen tokens indefinitely.

### Blast radius & signals
What breaks:
- Mass account takeover of users who reuse passwords across websites.
- Total authentication bypass if JWT signature algorithm validation can be tricked.
- Long-lived unrevokable access tokens stay valid even after a user resets their password.

Signals & HTTP codes:
- Sudden burst of 401 Unauthorized responses on /login across thousands of distinct emails.
- Spike in 429 Too Many Requests on auth endpoints and anomalous impossible-travel logins.
- Spike in 401 invalid-signature or expired-token errors at API Gateway / BFF.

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

Cognito provides battle-tested password hashing, MFA, and compromised-credential checks, WAF enforces tight per-route login rate limits, and the BFF strictly validates asymmetric JWT signatures (iss, aud, exp, alg).

### Flow: Attack path (unprotected)
1. Stuffing / JWT → Cognito + MFA: Bot tries breached password lists against a custom unthrottled /login handler
2. Stuffing / JWT → BFF / JWT check: Or attacker edits a JWT payload to role=admin and sends alg: 'none' to the API
3. BFF / JWT check → Protected API: Broken verifier calls decode() without pinning allowed algorithms or validating the signature

### Flow: Defended path (hardened)
1. Stuffing / JWT → WAF auth limit: WAF throttles high-velocity POST bursts hitting /login with 429 Too Many Requests
2. WAF auth limit → Cognito + MFA: Cognito flags compromised passwords, slows retries, and requires MFA / Passkeys
3. Cognito + MFA → Managed JWKS: Cognito manages asymmetric RS256 keys internally and publishes the public keys as a JWKS endpoint that verifiers fetch (no signing secret leaves the IdP)
4. Stuffing / JWT → BFF / JWT check: Tampered alg:none or HS256 JWT reaches the BFF/gateway authorization check
5. BFF / JWT check → Stuffing / JWT: Pinned RS256 JWKS verification rejects bad signature, iss, aud, or expired tokens with 401
6. BFF / JWT check → Protected API: Only cryptographically verified caller claims pass through to backend services

### Defenses used
- **Amazon Cognito:** Handles managed password hashing, MFA, risk-based lockouts, and signed RS256 OIDC tokens automatically.
- **JSON Web Token (JWT):** Explains the three token segments and why signature, iss, aud, and exp verification are mandatory.
- **User-to-service auth (OAuth 2.0 / OIDC):** Validates Bearer JWTs against the IdP's JWKS public keys on every call.
- **AWS WAF:** Applies stricter rate-based rules specifically targeting /login and /oauth/token.

### Defense trade-offs
- **Stateless short-lived JWT (5–15 min) vs Stateful opaque session in Valkey.** Pick Stateless short-lived JWT (5–15 min): When downstream microservices verify user claims locally without a central DB hop. Pick Stateful opaque session in Valkey: When instant global logout and server-side revocation matter more than skipping a Valkey lookup.
- **Managed IdP (Cognito/Auth0) vs Custom password auth service.** Pick Managed IdP (Cognito/Auth0): Almost always—getting hashing, MFA, reset tokens, and key rotation right is error-prone. Pick Custom password auth service: Rarely, only if strict compliance requires self-hosting an audited open-source IdP.

### Bypass modes & real fixes
- **JWT algorithm confusion (RS256 vs HS256 / alg: none).** Calling decode() instead of verify(), or letting the token header choose HMAC with the server's public RSA key, lets attackers forge arbitrary tokens. Real fix: Pin an explicit allowed algorithm list (e.g., ['RS256'] or ['EdDSA']) in the verifier and ignore the token's alg choice.
- **Password stuffing over rotating residential proxies.** Sending 1 attempt per IP across 50,000 proxy IPs slips under simple per-IP rate limits. Real fix: Combine per-account + per-IP throttling, compromised-password checks, MFA/Passkeys, and uniform response timings.

### Hardening ladder
- **Baseline:** Use Cognito/Auth0/Okta rather than rolling your own auth; Return generic errors on failed login (never leak whether an email exists); Verify JWT signature, alg whitelist, iss, aud, and exp
- **Defense in depth:** Enforce MFA / Passkeys and breached-password screening; Rate-limit /login by both IP and normalized account identifier; Use short-lived access tokens (≤15m) with rotating refresh tokens
- **Zero trust:** Adopt FIDO2/WebAuthn phishing-resistant MFA across admins and users; Revoke sessions centrally via BFF revocation lists in Valkey on risk signals
