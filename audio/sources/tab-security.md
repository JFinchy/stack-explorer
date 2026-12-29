# Security tab: overview

> Audio id: `tab-security`. Save the NotebookLM audio as `audio/tab-security.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how attackers target each layer of a modern web stack, how DDoS/XSS/CSRF/SQLi/SSRF/BOLA and supply-chain attacks work, and how layered defenses harden the whole architecture.

## The Security tab at a glance

- **Security building blocks:** Reusable defense patterns that block or contain attacks across edge, browser, backend and delivery.
- **Secrets management:** How applications get passwords and API keys without keeping them: storage, identity, temporary credentials and delivery.

Each walkthrough examines how an attack enters the stack, what breaks, how hardened controls mitigate it step by step, bypasses to watch for, and a progressive hardening ladder.

- **DDoS: Volumetric & HTTP floods (Edge & Network):** Keep your app reachable during massive network floods and randomized HTTP bursts by dropping malicious packets at the edge before they ever touch your VPC. Defenses: AWS Shield, Amazon CloudFront, AWS WAF, DDoS mitigation, Rate limiting.
- **XSS & Browser Script Injection (Frontend):** Prevent untrusted text from executing as JavaScript inside a visitor's browser by combining context-aware output encoding, safe DOM APIs, strict CSP nonces, and HttpOnly cookies. Defenses: Content Security Policy (CSP), Security headers and CORS, Session cookies, Backend for Frontend (BFF), AWS WAF.
- **CSRF & Session Hijacking (Frontend ↔ Auth):** Prevent rogue websites from silently triggering authenticated actions or reading API data by pairing SameSite HttpOnly cookies, Origin verification, and anti-CSRF tokens. Defenses: Session cookies, CSRF protection, Same-Origin Policy & CORS, Backend for Frontend (BFF), TLS all the way to the app.
- **SQL & NoSQL Injection (Backend → Data):** Eliminate database query injection by enforcing parameterized prepared statements, strict schema validation, and least-privilege database accounts. Defenses: Parameterized queries & validation, Least privilege, AWS WAF, Aurora / RDS for PostgreSQL, Amazon RDS Proxy.
- **Credential Stuffing & JWT Forgery (Identity & Auth):** Stop automated password-stuffing bots and token tampering using a managed identity provider, MFA, adaptive rate limits, and strict asymmetric JWT verification. Defenses: Amazon Cognito, JSON Web Token (JWT), User-to-service auth (OAuth 2.0 / OIDC), AWS WAF.
- **SSRF & Cloud Metadata Theft (Backend → VPC/IAM):** Block attackers from turning backend URL fetchers into internal proxies by enforcing IMDSv2, disabling redirects, validating resolved IPs, and filtering VPC egress. Defenses: SSRF defense & IMDSv2, AWS Network Firewall, Route 53 Resolver DNS Firewall, IAM for pods (EKS Pod Identity, IRSA), Kubernetes NetworkPolicy.
- **BOLA / IDOR & Broken Access Control (API & App):** Prevent users from reading or modifying someone else's records by enforcing server-side ownership and role checks on every resource fetch and mutation. Defenses: Object-level authorization (BOLA defense), User-to-service auth (OAuth 2.0 / OIDC), Amazon API Gateway, Aurora / RDS for PostgreSQL, Defense in depth.
- **Supply Chain & CI/CD Secret Leak (Delivery):** Protect build pipelines and production artifacts by replacing static CI keys with OIDC, scanning every PR for secrets and CVEs, signing images, and verifying signatures at deploy time. Defenses: CI credentials with OIDC, Secret scanning, Dependency and code scanning, Signing, SBOM and provenance, Admission policy (Kyverno, Pod Security).

Interactive simulators: DDoS attack & mitigation funnel (Pick an attack vector, crank up request volume, and toggle each edge and origin control to see what gets dropped vs what reaches your servers.); Browser attack & defense sandbox (Trace how frontend attacks move through the browser parser, CSP policy gate, and cookie boundary, and which controls block each one.); Whole-system hardening blueprint (Audit your live stack across six layers from Baseline to Zero trust, spot exposed surfaces, and apply hardened defaults in one click.)
