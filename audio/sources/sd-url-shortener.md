# System design: Design a URL shortener

> Audio id: `sd-url-shortener`. Save the NotebookLM audio as `audio/sd-url-shortener.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design a URL shortener

Turn a long URL into a short code like sho.rt/x7Kp2, and send anyone who opens the code to the original URL.

### Requirements
Functional:
- Create a short code for a long URL, optionally with a custom alias
- Redirect a short code to its long URL
- Expire links after an optional date
- Count clicks per link

Non-functional:
- Redirects are fast: under 50 ms at the 99th percentile from the edge
- Reads outnumber writes about 100 to 1
- Codes are unique and hard to guess in sequence
- Redirects keep working during a database failover

### Back-of-envelope (illustrative)
- 100 million new links per month
- 100 reads per write
- 500 bytes per stored link
- Keep links for 5 years

- Writes per second: 100M ÷ (30 × 86,400 s) → ≈ 40 writes/s (peak maybe 4×: 160/s)
- Reads per second: 40 × 100 → ≈ 4,000 redirects/s average
- Storage: 100M × 12 months × 5 years × 500 B → ≈ 3 TB
- Code length: 62⁷ (a–z, A–Z, 0–9, 7 characters) → ≈ 3.5 trillion codes, plenty for 6 billion links

### Recommended stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Load balancer / API entry: Amazon API Gateway
- Middle layer: Direct to service (no middle layer)
- Compute: AWS Lambda
- Messaging: Amazon SQS
- Cache: DynamoDB Accelerator (DAX)
- Database: Amazon DynamoDB
- High availability: Multi-Region

Redirects are tiny key lookups, so a key-value store with a read-through cache fits, and CloudFront can cache popular redirects at the edge. Writes are low enough for Lambda behind API Gateway; clicks are counted from CloudFront's logs through a queue, so redirects answered at the edge still count and none waits on analytics.

### Architecture flow: Create a short link
1. Browser → CloudFront: POST /links with the long URL and an Idempotency-Key
2. CloudFront → API + Lambda: Writes are never cached: forwarded to the API
3. API + Lambda → DynamoDB: Pick a random 7-character base62 code and PutItem only if that code does not exist yet (conditional write)
4. API + Lambda → DynamoDB: On the rare collision the write is rejected: pick a new code and try again
5. API + Lambda → Browser: 201 Created: sho.rt/aZ3x9k2. A retry with the same key returns the same code

### Architecture flow: Follow a short link
1. Browser → CloudFront: GET /aZ3x9k2
2. CloudFront → API + Lambda: Not in the edge cache yet: ask the API
3. API + Lambda → DAX cache: Look up the code in DAX: about 1 ms on a hit
4. DAX cache → DynamoDB: On a miss, DAX reads DynamoDB and keeps the result
5. API + Lambda → CloudFront: 302 redirect with a short s-maxage and max-age=0: CloudFront may reuse it, the browser asks again
6. CloudFront → Browser: Redirect to the long URL; popular links are now answered at the edge, and clicks are counted from CloudFront's logs

### Building blocks used
- **Hot keys:** A viral link gets millions of reads on one key; edge caching and DAX absorb them before they reach one DynamoDB partition.
- **Rate limiting:** Link creation is a spam magnet; a per-user token bucket returns 429 before abuse fills the table.
- **Idempotency keys:** A retried create should return the same code instead of making two.
- **Sharding and partitioning:** DynamoDB partitions by the short code, so random codes spread evenly across partitions.

### Key trade-offs
- **Random codes vs Counter + base62.** Pick Random codes: When codes must not be guessable; handle rare collisions with a conditional write. Pick Counter + base62: When you want the shortest codes and can run a coordinated counter (or ranges handed to each server).
- **301 Moved Permanently vs 302 Found.** Pick 301 Moved Permanently: When you want browsers and CDNs to cache the redirect and cut load. Pick 302 Found: When you count clicks, or the target may change. Browsers must not cache it; CloudFront can, if you count from its logs.
- **Count clicks synchronously vs Queue clicks and aggregate.** Pick Count clicks synchronously: Only at small scale, when exact real-time counts matter more than latency. Pick Queue clicks and aggregate: Almost always: the redirect returns immediately and a consumer batches counts.

### Where it breaks
- **Hot keys.** One celebrity link can send tens of thousands of reads per second to a single partition key. Handle it: Cache redirects at CloudFront with a short TTL, put DAX in front of DynamoDB, and return 301 for links whose clicks you don't count.
- **Missing clicks.** A redirect answered by CloudFront never reaches the API, so counting there misses clicks on exactly the most popular links. Handle it: Count from CloudFront's logs. They are best effort and can arrive late, so for an exact count send no-store on that link and count in the API.
- **Code collisions.** Random 7-character codes eventually collide. Handle it: Write with a condition that the code does not already exist and retry with a new code on ConditionalCheckFailed.

### Scaling ladder
- **About 1K users:** One Lambda function and one DynamoDB table on demand; No cache needed; DynamoDB answers in single-digit milliseconds
- **About 1M users:** CloudFront caches popular redirects; DAX in front of DynamoDB for hot links; CloudFront logs land in S3, which notifies SQS; a consumer counts clicks in batches
- **About 100M users:** DynamoDB global tables serve redirects from the nearest Region; Pre-generated code ranges per writer to avoid collision retries; Abuse detection and per-account rate limits at WAF
