# Security: BOLA / IDOR & Broken Access Control

> Audio id: `sec-bola-idor`. Save the NotebookLM audio as `audio/sec-bola-idor.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder.

## BOLA / IDOR & Broken Access Control

**Attack surface:** API & App

Prevent users from reading or modifying someone else's records by enforcing server-side ownership and role checks on every resource fetch and mutation.

### How the attack works
**Entry:** An authenticated attacker modifies an object ID in the path, query string, or JSON payload (e.g. /api/invoices/1042 → /1043).
- Edge WAF and API Gateway verify the caller holds a valid, unexpired JWT.
- The backend handler reads params.invoiceId directly without checking if invoice.owner_id === auth.sub.
- The database returns another customer's invoice, or an admin mutation executes without checking role claims.

**Attacker goal:** Harvest every customer's records by enumerating IDs or escalate privileges to admin functions.

### Blast radius & signals
What breaks:
- Bulk PII, financial, or private document leakage using ordinary authenticated accounts.
- Unauthorized edits or deletions (broken function-level authorization on admin/staff routes).
- WAF cannot tell legitimate /invoices/1042 from unauthorized /invoices/1043.

Signals & HTTP codes:
- High volume of sequential 200 or 403/404 lookups across many object IDs by one token.
- Access logs showing non-admin tokens calling /admin/* or privileged GraphQL mutations.
- Database audit logs flagging broad single-user reads across multiple tenant IDs.

### Hardened stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Amazon API Gateway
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

API Gateway validates JWT integrity, the BFF enforces route scopes, and every service query filters by the verified tenant and owner identity in Aurora.

### Flow: Attack path (unprotected)
1. Logged-in user → API Gateway: User A holds a genuine token and changes invoice ID 1042 to User B's ID 1043
2. API Gateway → Service + Authz: Gateway proves the token signature is valid (AuthN) and forwards the call
3. Service + Authz → Aurora + RLS: Handler queries WHERE id = 1043 without checking owner_id = auth.sub
4. Aurora + RLS → Logged-in user: User B's private invoice returns with 200 OK; attacker automates 1..100000

### Flow: Defended path (hardened)
1. Logged-in user → API Gateway: User A sends a valid JWT requesting another tenant's invoice ID
2. API Gateway → Service + Authz: Gateway verifies JWT and extracts immutable caller sub/tenant claims
3. Service + Authz → Defense policy: Data helper binds owner_id = auth.sub (never trusting a body userId field)
4. Service + Authz → Aurora + RLS: Aurora queries WHERE id = $1 AND owner_id = $2 with Row-Level Security enforcing tenant context
5. Aurora + RLS → Logged-in user: Zero rows match; service returns 404 without revealing whether ID 1043 exists

### Defenses used
- **Object-level authorization (BOLA defense):** Verifies record ownership or tenant membership server-side on every read and write.
- **User-to-service auth (OAuth 2.0 / OIDC):** Provides cryptographic sub and tenant claims that cannot be spoofed in the request body.
- **Amazon API Gateway:** Applies coarse JWT authorizers and route-level scope checks before compute wakes up.
- **Aurora / RDS for PostgreSQL:** Enforces tenant isolation centrally via Row-Level Security (RLS) as a final safety net.
- **Defense in depth:** Ensures gateway, handler, and database each independently verify identity and scope.

### Defense trade-offs
- **Return 404 Not Found on unauthorized ID vs Return 403 Forbidden.** Pick Return 404 Not Found on unauthorized ID: For private tenant records so attackers cannot even tell whether an ID exists. Pick Return 403 Forbidden: For clear team-shared tools where explaining 'ask your admin for access' improves UX.
- **Handler-level checks + integration tests vs Database Row-Level Security (RLS).** Pick Handler-level checks + integration tests: Always start here with explicit scoped data-access helpers and negative tests. Pick Database Row-Level Security (RLS): Add RLS in multi-tenant Postgres so even a buggy query cannot return another tenant's row.

### Bypass modes & real fixes
- **Trusting client-supplied userId/tenantId fields.** Accepting ownerId from the JSON body or query parameter while reading a different identity in the JWT. Real fix: Derive actorId and tenantId exclusively from the verified server session or JWT claims.
- **Mass assignment / over-posting extra fields.** Passing raw req.body into ORM update() lets a user supply { role: 'admin', plan: 'enterprise' }. Real fix: Pick only explicitly allowed writable fields via DTO/schema parsing before persisting.

### Hardening ladder
- **Baseline:** Scope every database fetch/update by verified caller owner/tenant ID; Reject mass-assignment fields with explicit DTO allowlists; Derive caller identity only from verified JWT/session claims
- **Defense in depth:** Add automated cross-tenant negative integration tests in CI for every endpoint; Centralize authorization checks in policy helpers rather than ad-hoc ifs; Use non-guessable UUIDv4/ULID resource IDs alongside ownership checks
- **Zero trust:** Enable Postgres Row-Level Security (RLS) bound to transaction tenant context; Adopt policy-as-code (Cedar/OPA) and log authorization decisions for anomaly alerts
