# Security: SSRF & Cloud Metadata Theft

> Audio id: `sec-ssrf-imds`. Save the NotebookLM audio as `audio/sec-ssrf-imds.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder.

## SSRF & Cloud Metadata Theft

**Attack surface:** Backend → VPC/IAM

Block attackers from turning backend URL fetchers into internal proxies by enforcing IMDSv2, disabling redirects, validating resolved IPs, and filtering VPC egress.

### How the attack works
**Entry:** A user supplies a webhook callback URL, avatar URL, or PDF import link that the backend fetches from inside the VPC.
- The backend calls HTTP fetch on the untrusted URL without checking what IP address the domain resolves to.
- The attacker supplies 169.254.169.254 (cloud instance metadata) or a domain pointing to an internal 10.x admin service.
- If IMDSv1 is enabled, a plain GET returns temporary IAM role credentials directly in the response or error preview.

**Attacker goal:** Steal temporary AWS IAM role credentials from metadata or pivot into private VPC databases and admin panels.

### Blast radius & signals
What breaks:
- Exfiltration of live IAM session tokens granting access to S3 buckets, Secrets Manager, or DynamoDB.
- Internal port scanning and exploitation of unauthenticated private VPC services.
- Lateral movement across cluster pods if Pod Identity and NetworkPolicies are missing.

Signals & HTTP codes:
- GuardDuty alert: UnauthorizedAccess:IAMUser/InstanceCredentialExfiltration.OutsideAWS.
- DNS Firewall logs for internal or unapproved domain lookups, and Network Firewall/flow logs for raw-IP egress attempts (DNS Firewall never sees IP literals).
- Unexpected 400/401 responses on 169.254.169.254 when IMDSv2 rejects headerless GETs.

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

Run the fetch workers on EKS with Pod Identity so each gets its own minimal IAM role instead of the node role, require IMDSv2 with a hop limit of 1 in the node configuration, and cut off VPC pivoting with DNS/Network Firewall egress filtering plus NetworkPolicies that deny the metadata address. (The node-provisioning and mesh picks below are the surrounding cluster choices, not what stops SSRF.)

### Flow: Attack path (unprotected)
1. Webhook URL → Fetch service: Attacker supplies 169.254.169.254 or a DNS-rebinding URL to a webhook/preview endpoint
2. Fetch service → IMDSv2 meta: Service sends an unauthenticated GET from inside the VPC straight to instance metadata
3. IMDSv2 meta → Node / Pod IAM: Metadata returns temporary node IAM credentials usable against S3 or Secrets Manager
4. Fetch service → Webhook URL: Credential JSON renders back inside the preview response or error message

### Flow: Defended path (hardened)
1. Webhook URL → Fetch service: Webhook URL arrives at the fetch worker running with Pod Identity (no node IAM)
2. Fetch service → IP & DNS gate: Fetcher resolves DNS once, blocks loopback/RFC1918/169.254 ranges, and disables redirects
3. IP & DNS gate → Webhook URL: Any private or link-local IP target fails immediately with 400 Bad Request
4. IP & DNS gate → IMDSv2 meta: Even if bypassed, IMDSv2 requires PUT token + hop limit 1, rejecting GETs with 401
5. IP & DNS gate → Egress + DNS FW: Valid external URLs pass through DNS Firewall & Network Firewall to approved destinations
6. Fetch service → Node / Pod IAM: The fetch worker runs under its own Pod Identity role holding zero access to production databases or secrets, never the node role

### Defenses used
- **SSRF defense & IMDSv2:** Enforces IMDSv2, blocks RFC1918/link-local IPs after DNS resolution, and disables automatic redirects.
- **AWS Network Firewall:** Inspects and blocks unauthorized outbound connections from private subnets.
- **Route 53 Resolver DNS Firewall:** Blocks lookups to unapproved domains or DNS-tunneling destinations at the VPC resolver.
- **IAM for pods (EKS Pod Identity, IRSA):** Grants each Kubernetes service account its own minimal IAM role instead of letting pods use the node role.
- **Kubernetes NetworkPolicy:** Stops any compromised pod from probing internal cluster IPs or the metadata link-local CIDR.

### Defense trade-offs
- **URL allowlist of partner domains vs Isolated egress fetcher proxy + IP filter.** Pick URL allowlist of partner domains: When webhooks only talk to known services (Slack, Stripe) — simplest and safest. Pick Isolated egress fetcher proxy + IP filter: When users legitimately link arbitrary public URLs (link previews, RSS feeds): isolate fetchers in an unprivileged egress-only account/VPC.
- **Fail fast with no redirects vs Follow redirects carefully.** Pick Fail fast with no redirects: Always prefer disabling automatic redirects on user-URL fetches so an external server cannot 302-bounce to 169.254.169.254. Pick Follow redirects carefully: If redirects are required, resolve DNS and block private IPs at every single hop.

### Bypass modes & real fixes
- **DNS rebinding & alternative IP encodings.** Validating string URLs before fetch fails when DNS returns 93.184.216.34 on check #1 and 169.254.169.254 on check #2 (0s TTL). Real fix: Resolve DNS once, verify the resolved IP is public, and pin the HTTP client socket directly to that vetted IP.
- **Missing IMDSv2 hop limit in containers.** Default IMDSv2 hop limit of 1 blocks Docker/container bridged hops, whereas raising it to 2 re-exposes node credentials to pods. Real fix: Keep HttpTokens=required, HttpPutResponseHopLimit=1, and use EKS Pod Identity + NetworkPolicy denying 169.254.169.254/32.

### Hardening ladder
- **Baseline:** Require IMDSv2 (HttpTokens=required, hop limit 1) across all instances; Reject non-http(s) schemes and private/link-local IPs; Disable automatic redirects on user-triggered HTTP fetches
- **Defense in depth:** Run user-URL fetchers through a dedicated DNS/IP-pinned proxy with zero IAM permissions; Add VPC DNS Firewall and Network Firewall egress filtering; Use EKS Pod Identity + NetworkPolicy blocking 169.254.169.254
- **Zero trust:** Enable GuardDuty credential-exfiltration alerts with automated session revocation; Give every workload its own identity and authorize destinations per identity (mTLS proves who is calling; authorization policy decides which internal endpoints it may reach)
