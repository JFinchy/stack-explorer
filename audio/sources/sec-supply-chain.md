# Security: Supply Chain & CI/CD Secret Leak

> Audio id: `sec-supply-chain`. Save the NotebookLM audio as `audio/sec-supply-chain.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder.

## Supply Chain & CI/CD Secret Leak

**Attack surface:** Delivery

Protect build pipelines and production artifacts by replacing static CI keys with OIDC, scanning every PR for secrets and CVEs, signing images, and verifying signatures at deploy time.

### How the attack works
**Entry:** A compromised third-party package, an unreviewed PR workflow trigger, or an accidental API key committed in git enters the pipeline.
- A malicious dependency post-install script or tampered PR runs inside the CI runner environment.
- If static cloud deploy keys live in CI environment variables, the script exfiltrates long-lived credentials.
- Or an attacker pushes an unsigned container image straight to the registry, bypassing PR review and tests.

**Attacker goal:** Exfiltrate cloud production keys from CI or sneak backdoored code straight into production.

### Blast radius & signals
What breaks:
- Silent tampering of production builds distributed to every customer.
- Stolen standing cloud keys grant attacker access outside CI hours for days or weeks.
- Missing SBOM/provenance makes incident response slow because teams cannot tell which version contains a vulnerable library.

Signals & HTTP codes:
- CI secret scanner or SAST job fails a pull request with ✗ blocked.
- Kubernetes admission policy rejects an unsigned or unverified container image pull.
- CloudTrail records unexpected sts:AssumeRoleWithWebIdentity or ECR push outside normal release windows.

### Hardened stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Where TLS ends: TLS all the way to the app
- Middle layer: Backend for Frontend (BFF)
- Compute: Amazon EKS (Kubernetes)
- Architecture style: Microservices
- State: Stateless services
- Messaging: Amazon SQS
- Cache: ElastiCache (Valkey / Redis OSS)
- Database: Aurora / RDS for PostgreSQL
- Connection pooling: Amazon RDS Proxy
- High availability: Multi-AZ (active-passive)
- Node provisioning: Karpenter
- Service mesh: Istio ambient mode
- CloudFront: on
- WAF: on

Pairing CI OIDC short-lived roles, pull-request secret/SAST checks, cryptographic image signing, and Kubernetes admission enforcement guarantees only reviewed, signed artifacts built by main can run on EKS.

### Flow: Attack path (unprotected)
1. Pull request → Secret + SAST: Tampered dependency script runs during CI build on a repo with static cloud keys
2. Secret + SAST → CI OIDC auth: Malicious script reads long-lived AWS keys out of CI environment variables
3. CI OIDC auth → Image registry: Attacker pushes an unreviewed container directly over :latest in the registry
4. Image registry → EKS Admission: Cluster pulls mutable :latest tag with zero signature verification

### Flow: Defended path (hardened)
1. Pull request → Secret + SAST: Secret scan, SAST, and CODEOWNERS gate every PR; pinned CI action SHAs prevent script drift
2. Secret + SAST → CI OIDC auth: Only protected main runs assume a short-lived STS deploy role via OIDC (no stored keys)
3. CI OIDC auth → Sign + SBOM: Release build generates SBOM and Cosign signature tied to the SHA-256 digest
4. Sign + SBOM → Image registry: Artifact stored in ECR with immutable tag policy enabled
5. Image registry → EKS Admission: EKS admission policy checks the cryptographic signature before any pod schedules

### Defenses used
- **CI credentials with OIDC:** Issues short-lived IAM credentials per workflow run instead of storing static keys in CI secrets.
- **Secret scanning:** Blocks commits containing accidental keys or tokens before they reach the shared repository.
- **Dependency and code scanning:** Runs SAST and dependency vulnerability checks on every pull request.
- **Signing, SBOM and provenance:** Cryptographically signs built container images and attaches SBOM provenance.
- **Admission policy (Kyverno, Pod Security):** Blocks unsigned images or overly privileged pod manifests from ever scheduling in EKS.

### Defense trade-offs
- **Strict PR gating (block on critical CVEs) vs Warn-only scans.** Pick Strict PR gating (block on critical CVEs): For critical/reachable vulnerabilities and leaked secrets where merging introduces immediate risk. Pick Warn-only scans: Temporarily when onboarding noisy legacy repos—switch to blocking on net-new issues quickly.
- **Short-lived OIDC deploy tokens vs Static IAM access keys in CI.** Pick Short-lived OIDC deploy tokens: Always: OIDC keys expire within minutes and lock trust to a specific repo and branch. Pick Static IAM access keys in CI: Never in modern cloud CI unless a legacy system literally lacks OIDC federation.

### Bypass modes & real fixes
- **Unpinned third-party CI Actions & unreviewed PR triggers.** Using @v3 floating tags or pull_request_target triggers lets an upstream compromise or malicious fork run with write permissions. Real fix: Pin third-party GitHub Actions to immutable full commit SHAs and never run untrusted PR code in privileged workflows.
- **Using :latest mutable container tags.** An attacker who steals registry push access can overwrite :latest without changing manifests. Real fix: Enable immutable tags in Artifact Registry/ECR, deploy by SHA-256 digest, and verify Cosign signatures at admission.

### Hardening ladder
- **Baseline:** Enable branch protection, CODEOWNERS review, and secret scanning on every PR; Replace long-lived CI IAM keys with OIDC scoped to protected branches; Pin lockfiles and scan dependencies in CI
- **Defense in depth:** Pin CI actions/base images by immutable SHA digest; Generate SBOMs and sign container images in the release build; Isolate production deploy roles with manual/automated approval gates
- **Zero trust:** Verify image signatures and SLSA provenance in EKS admission policies before pods start; Run ephemeral isolated CI runners with egress allowlists
