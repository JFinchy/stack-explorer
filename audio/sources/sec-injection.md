# Security: SQL & NoSQL Injection

> Audio id: `sec-injection`. Save the NotebookLM audio as `audio/sec-injection.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder.

## SQL & NoSQL Injection

**Attack surface:** Backend → Data

Eliminate database query injection by enforcing parameterized prepared statements, strict schema validation, and least-privilege database accounts.

### How the attack works
**Entry:** User input from query params, JSON bodies, or HTTP headers reaches a backend data-access function.
- Application code builds a SQL query by concatenating strings or passes unvalidated JSON objects into a DocumentDB/MongoDB query.
- An attacker injects SQL syntax or query operator objects (e.g. comparison operators) into the field.
- The database parses the attacker's payload as query logic, returning unauthorized rows or altering records.

**Attacker goal:** Dump entire customer tables, bypass authentication queries, or modify/drop records.

### Blast radius & signals
What breaks:
- Full database read/exfiltration across all tenants on the shared schema.
- Authentication bypass or destructive UPDATE/DELETE statements if the app connects as DB admin.
- Verbose 500 error messages expose internal schema names to automated scanners.

Signals & HTTP codes:
- Spike in database syntax errors (HTTP 500) or unexpected 400 validation failures.
- Anomalous full-table scan alerts and slow-query spikes in database monitoring.
- WAF 403 blocks triggering AWSManagedRulesSQLiRuleSet.

### Hardened stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Where TLS ends: TLS ends at the load balancer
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

WAF catches common automated probes at the edge, while parameterized queries inside Fargate, least-privilege IAM/DB roles through RDS Proxy, and Aurora keep untrusted inputs strictly separated from query structure.

### Flow: Attack path (unprotected)
1. Untrusted input → API + Validator: Attacker supplies SQL syntax or nested JSON operator objects inside an API parameter
2. API + Validator → Aurora Postgres: Handler interpolates raw input straight into a SQL template without binding or type checks
3. Aurora Postgres → Least-priv role: Query executes under an overly privileged DB user, letting injected clauses read across tables
4. Aurora Postgres → Untrusted input: Sensitive rows or verbose 500 schema error details return to the caller

### Flow: Defended path (hardened)
1. Untrusted input → WAF SQLi rule: WAF blocks obvious SQLi scanner signatures at the edge with 403
2. WAF SQLi rule → API + Validator: Non-obvious or encoded input reaches the backend service validation layer
3. API + Validator → RDS Proxy: Schema check rejects wrong types (HTTP 400); query compiles SQL separately from $1 scalar data
4. RDS Proxy → Aurora Postgres: Postgres treats the payload strictly as literal text; RLS enforces tenant scoping
5. Aurora Postgres → Least-priv role: Least-privilege DB role lacks DDL/superuser permissions even as a second backstop

### Defenses used
- **Parameterized queries & validation:** Separates query syntax from user values so input is always bound safely as data.
- **Least privilege:** Prevents the app's DB role from running DDL (DROP/ALTER) or accessing other schemas.
- **AWS WAF:** Blocks noisy automated SQLi scanner traffic with 403 before it wastes app compute.
- **Aurora / RDS for PostgreSQL:** Supports server-side prepared statements, IAM auth, and row-level security (RLS).
- **Amazon RDS Proxy:** Pools connections cleanly so rejected floods or slow scans do not exhaust database slots.

### Defense trade-offs
- **Parameterized raw SQL vs Strict ORM / query builder.** Pick Parameterized raw SQL: When you need predictable plans on complex queries—just keep every dynamic value in $1, $2 parameters. Pick Strict ORM / query builder: For CRUD endpoints so default methods auto-bind values (still avoid raw/unsafe escape hatches).
- **Rely on WAF rules vs Fix every query in app code.** Pick Rely on WAF rules: Only as short-lived virtual patching during an incident. Pick Fix every query in app code: Always: encoding tricks easily bypass WAF regexes, whereas bound parameters remove value-injection (dynamic identifiers still need allowlists).

### Bypass modes & real fixes
- **Concatenated ORDER BY, column, or table names.** SQL bind parameters only hold values, so developers sometimes fall back to string interpolation for ?sort=price. Real fix: Map dynamic sort keys and columns through an explicit fixed dictionary allowlist on the server.
- **Unvalidated JSON objects in NoSQL filters.** Checking if (!password) passes even when password is a JSON operator object instead of a string. Real fix: Enforce strict schema typing (reject objects where strings are expected with HTTP 400).

### Hardening ladder
- **Baseline:** Use parameterized queries / prepared statements everywhere; Validate request body and query types strictly before DB calls; Never return raw DB error messages in HTTP responses
- **Defense in depth:** Run app DB connections under a non-superuser role scoped to needed tables; Enable automated SAST taint analysis in CI pull requests; Enable WAF SQLi rule sets for edge noise reduction
- **Zero trust:** Enforce Postgres Row-Level Security (RLS) per tenant at the database engine; Issue short-lived IAM DB auth tokens via RDS Proxy instead of static passwords
