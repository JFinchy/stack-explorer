# Security: DDoS: Volumetric & HTTP floods

> Audio id: `sec-ddos`. Save the NotebookLM audio as `audio/sec-ddos.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder.

## DDoS: Volumetric & HTTP floods

**Attack surface:** Edge & Network

Keep your app reachable during massive network floods and randomized HTTP bursts by dropping malicious packets at the edge before they ever touch your VPC.

### How the attack works
**Entry:** Distributed botnets flood public IPs with half-open TCP SYNs, amplified UDP packets, slowloris headers, or high-rate HTTP GET/POST calls.
- Volumetric bots saturate ISP links or exhaust stateful firewall and load-balancer connection tables (SYN floods).
- Application-layer bots mimic browsers, send cache-busting query strings, or hold connections open with slow partial headers.
- Heavy uncached requests (search, login, SSR) pass through to compute and exhaust CPU or database connection pools.

**Attacker goal:** Knock the service offline for real users (503/504 timeouts) or trigger runaway autoscaling bills.

### Blast radius & signals
What breaks:
- Legitimate users see timeouts (504 Gateway Timeout) or 503 Service Unavailable as connection queues fill.
- Unbounded autoscaling spins up compute and exhausts database connections while still serving bots.
- If attackers discover your raw origin IP, edge WAF and CDN defenses are bypassed completely.

Signals & HTTP codes:
- Sudden spike in 429 Too Many Requests and 504 Gateway Timeout responses at the edge.
- Surge in ALB RejectedConnectionCount, TargetResponseTime, and HTTPCode_ELB_5XX_Count.
- Low CloudFront cache hit ratio accompanied by unique randomized query parameters.

### Hardened stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Where TLS ends: TLS ends at the load balancer
- Middle layer: Direct to service (no middle layer)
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

AWS Shield drops volumetric L3/L4 floods at anycast PoPs, CloudFront absorbs cacheable bursts and shields the origin IP, WAF rate-based rules drop L7 bot floods with 429 before your ALB, and Valkey + RDS Proxy prevent origin spikes from exhausting Aurora.

### Flow: Attack path (unprotected)
1. Botnet flood → ALB: Botnet hits the uncloaked ALB public IP directly with SYN floods and randomized GET requests
2. ALB → Origin compute: Connection table fills and remaining expensive misses slam into origin compute
3. Origin compute → Aurora + Pool: Each uncached request opens database work until DB connections saturate
4. ALB → Botnet flood: Legitimate users and bots both receive 503 Service Unavailable and 504 timeouts

### Flow: Defended path (hardened)
1. Botnet flood → Shield + CDN: AWS Shield absorbs L3/L4 SYN and UDP floods globally; CloudFront caches hot GET responses
2. Shield + CDN → WAF rate rule: Only uncached L7 requests move onward to the WAF with normalized cache keys
3. WAF rate rule → Botnet flood: WAF rate-based rules drop flooding bot IPs with 429 Too Many Requests before the VPC
4. WAF rate rule → ALB: Security group + secret origin header ensure only scrubbed CloudFront/WAF traffic enters ALB
5. ALB → Origin compute: Clean requests reach Fargate and hit Valkey before ever touching Aurora
6. Origin compute → Aurora + Pool: RDS Proxy safely multiplexes remaining database reads within capacity

### Defenses used
- **AWS Shield:** Absorbs SYN floods and UDP amplification at global anycast locations before packets enter your Region.
- **Amazon CloudFront:** Buffers slowloris clients, serves cached content at the edge, and normalizes cache keys.
- **AWS WAF:** Applies per-IP rate limits, geo/bot rules, and managed signatures to block abusive L7 traffic with 403/429.
- **DDoS mitigation:** Coordinates edge scrubbing, origin cloaking, and graceful load shedding across layers.
- **Rate limiting:** Enforces fine-grained per-API-key or per-endpoint quotas inside your service for authenticated floods.

### Defense trade-offs
- **Strict WAF rate threshold vs Challenge (CAPTCHA/JS) first.** Pick Strict WAF rate threshold: During an active API flood when cheap instant 429 drops are critical. Pick Challenge (CAPTCHA/JS) first: For interactive web traffic where corporate NATs or schools share one public IP.
- **Auto-scale origin aggressively vs Shed load at edge + cache stale.** Pick Auto-scale origin aggressively: During genuine seasonal traffic spikes from real customers. Pick Shed load at edge + cache stale: During suspected bot floods, so you do not scale up and amplify your cloud bill.

### Bypass modes & real fixes
- **Direct-to-origin IP bypass.** Attackers query historical DNS or TLS certificate logs to hit your ALB IP directly, skipping CloudFront and edge WAF. Real fix: Restrict ALB security groups to the CloudFront managed prefix list AND validate a secret Origin-Verify header in ALB listener rules.
- **Cache-busting query strings (?_=12345).** Appending random unused parameters forces the CDN to forward every request to the origin. Real fix: Configure CloudFront cache policies to whitelist only known query parameters and ignore all others.

### Hardening ladder
- **Baseline:** Put CloudFront and AWS Shield in front of the ALB; Enable WAF rate-based rules returning 429 Too Many Requests; Close non-HTTPS ports in edge security groups
- **Defense in depth:** Cloak the origin ALB with CloudFront prefix-list ingress + custom origin header; Normalize cache keys and strip unknown query strings; Configure ALB idle timeouts and RDS Proxy connection limits
- **Zero trust:** Adopt Shield Advanced response-team runbooks and automated adaptive bot challenges; Isolate critical checkout/auth flows onto dedicated bulkheads with strict quotas
