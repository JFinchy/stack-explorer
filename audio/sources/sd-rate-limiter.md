# System design: Design a rate limiter

> Audio id: `sd-rate-limiter`. Save the NotebookLM audio as `audio/sd-rate-limiter.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design a rate limiter

Limit how many requests each user or IP address can make in a time window across a fleet of servers, and answer 429 Too Many Requests with a Retry-After header when the limit is hit.

### Requirements
Functional:
- Limit requests per user, per API key and per IP address
- Support different limits per endpoint and per plan
- Return 429 with a Retry-After header when a caller is over the limit
- Let operators change limits without a deploy

Non-functional:
- The limit check adds under 5 ms at the 99th percentile
- Limits hold across all servers, not per server
- If the limiter store is down, the API stays up (fail open by default)
- Counts are accurate enough: a small overshoot under a burst is acceptable

### Back-of-envelope (illustrative)
- 10 million active callers
- 100,000 API requests per second at peak
- One counter record of about 100 bytes per caller
- One atomic script call to the counter store per request

- Limit checks per second: 1 check per request × 100,000 requests/s → 100,000 checks/s
- Counter memory: 10M callers × 100 B → ≈ 1 GB, fits in one node; shard for throughput, not size
- Shards for throughput: 100,000 checks/s ÷ 25,000 script calls/s per shard → ≈ 4 shards (add headroom: 6)

### Recommended stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Middle layer: Direct to service (no middle layer)
- Compute: ECS on Fargate
- Architecture style: Monolith
- State: Stateless services
- Messaging: Amazon SQS
- Cache: ElastiCache (Valkey / Redis OSS)
- Database: Amazon DynamoDB
- Connection pooling: No connection pooler
- High availability: Multi-AZ (active-passive)

The hot path is one atomic counter update per request, so counters live in ElastiCache for Valkey, which answers in well under a millisecond and runs a token-bucket script atomically. The limiter runs as a stateless service on Fargate behind an ALB. DynamoDB stores the rules per plan and endpoint, which services cache locally. WAF handles coarse per-IP floods before requests reach your code, and the multi-AZ replica keeps counters available through a node failure.

### Architecture flow: Request allowed
1. API client → WAF rate rule: Coarse per-IP rule at the edge passes
2. WAF rate rule → ALB: Forwarded to the load balancer
3. ALB → Service + limiter: Request with the caller's API key
4. Service + limiter → Rules (DynamoDB): Limit for this plan and endpoint, stored in DynamoDB and cached in memory for 30 s
5. Service + limiter → Valkey counters: One Lua script refills the token bucket and takes a token, atomically
6. Service + limiter → API client: 200 OK with RateLimit headers: 41 requests left

### Architecture flow: Request limited
1. API client → WAF rate rule: A burst from one API key, spread over many IPs, so the per-IP rule lets it through
2. WAF rate rule → ALB: Forwarded to the load balancer
3. ALB → Service + limiter: Each request reaches a service instance
4. Service + limiter → Valkey counters: The bucket is empty: no token to take
5. Service + limiter → API client: 429 Too Many Requests with Retry-After: 2
6. Service + limiter → Usage records: Usage is written asynchronously for billing and dashboards

### Building blocks used
- **Rate limiting:** The core of the design: a token bucket or sliding window counter per caller, with the refill math done inside one atomic script.
- **Sharding and partitioning:** Counters are keyed by caller, so hashing the key across Valkey shards spreads load and keeps each caller's counter on exactly one node.
- **Hot keys:** One abusive IP can hammer a single counter key; a local in-process pre-check or a WAF rule stops it before it saturates one shard.
- **Replication (leader-follower, quorum):** A replica per shard lets the limiter survive a primary failure; async replication can lose a few recent increments, which is acceptable here.

### Key trade-offs
- **Token bucket vs Sliding window counter.** Pick Token bucket: When you want to allow short bursts and a steady average rate; it needs two numbers per caller. Pick Sliding window counter: When you need a smoother, stricter limit per window and can accept a slight approximation from weighing two adjacent windows.
- **Central counter store vs Local counters per server.** Pick Central counter store: When limits must be exact across the fleet, such as paid-plan quotas. Pick Local counters per server: When a rough limit is enough and you want zero network hops; each server gets limit ÷ server count, which skews when traffic is uneven.
- **Fail open vs Fail closed.** Pick Fail open: For most public APIs: a limiter outage should not become a full outage. Pick Fail closed: For expensive or abuse-prone endpoints such as login or SMS sending, where unlimited calls cost real money.

### Where it breaks
- **Race conditions on the counter.** Read-then-write from two servers lets both see the same count and both allow the request, so the limit leaks under concurrency. Handle it: Do the read, refill and decrement in one atomic Lua script or function inside Valkey, so each check is a single indivisible step.
- **Limiter store outage.** If every request waits on a dead cache, the limiter takes the whole API down. Handle it: Use a short timeout (a few milliseconds), fail open or fall back to coarse local limits, and alarm on the fail-open rate.

### Scaling ladder
- **About 1K users:** A fixed-window counter in the app or in one small Valkey node is enough; Use WAF rate-based rules for per-IP limits at no code cost
- **About 1M users:** A shared Valkey replication group with a token-bucket script; Rules in DynamoDB cached in each service for 30–60 seconds; Return RateLimit and Retry-After headers so clients back off
- **About 100M users:** Valkey in cluster mode, sharded by caller key, with replicas per shard; A two-tier check: a cheap local pre-limit, then the global count; Per-Region limiters with a periodic sync for global quotas, accepting some overshoot
