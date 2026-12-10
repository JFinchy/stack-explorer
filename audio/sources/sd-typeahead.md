# System design: Design typeahead search

> Audio id: `sd-typeahead`. Save the NotebookLM audio as `audio/sd-typeahead.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design typeahead search

As someone types in a search box, show the five most likely completions within a fraction of a second after each keystroke.

### Requirements
Functional:
- Return the top 5 suggestions for a typed prefix
- Rank by popularity, with optional recency boost
- Update suggestions from recent search activity
- Filter offensive or blocked terms

Non-functional:
- Suggestions arrive in under 100 ms from the user's device
- The service handles a request on nearly every keystroke
- Suggestions can be a few hours stale
- Serving stays up even if the index builder fails

### Back-of-envelope (illustrative)
- 10 million daily users
- 10 searches per user per day
- 5 suggestion requests per search after debounce
- 10 million popular queries averaging 20 prefixes each
- Each prefix stores 5 suggestion IDs of 8 bytes

- Requests per second: 10M × 10 × 5 ÷ 86,400 s → ≈ 5,800 requests/s (peak 3×: ≈ 17,000/s)
- Index size: 10M × 20 prefixes × (5 × 8 B) → ≈ 8 GB, fits in memory on each node
- Latency budget: 100 ms total − 40 ms network − 10 ms edge and load balancer → ≈ 50 ms for the lookup; aim for under 10 ms

### Recommended stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Middle layer: Direct to service (no middle layer)
- Compute: Amazon EKS (Kubernetes)
- Architecture style: Microservices
- State: Stateful services
- Messaging: Amazon Kinesis Data Streams
- Cache: ElastiCache (Valkey / Redis OSS)
- Database: Amazon DynamoDB
- Connection pooling: No connection pooler
- High availability: Multi-AZ (active-passive)

The lookup must be a memory read, so each EKS pod holds the prefix index in memory (stateful, rebuilt from a snapshot at startup) and hot prefixes are also cached in ElastiCache for Valkey and at CloudFront for short TTLs. Kinesis carries the stream of search queries to an aggregator that counts popularity and builds a new index every few hours, which is stored in DynamoDB and S3. The serving path never depends on the builder.

### Architecture flow: Show suggestions
1. Browser → CloudFront: GET /suggest?q=pyth, sent 150 ms after typing pauses
2. CloudFront → Suggest service: Short edge cache missed: ask the service
3. Suggest service → Prefix index: Read this prefix's precomputed top 10 from the pod's in-memory index: no network hop
4. Suggest service → Prefix cache: A pod that is still loading its snapshot falls back to the hot-prefix answers cached in Valkey
5. Suggest service → Browser: Top 10 suggestions in well under 100 ms, with a short Cache-Control so CloudFront answers hot prefixes

### Architecture flow: Learn from searches
1. Suggest service → Kinesis events: Log each submitted search
2. Kinesis events → Index builder: Count searches per phrase in time windows
3. Index builder → Counts + snapshots: Store the counts and a new index snapshot (also copied to S3)
4. Index builder → Prefix index: Every few hours, pods load the new snapshot and swap it in
5. Index builder → Prefix cache: Expire the prefixes whose ranking changed, with staggered TTLs to avoid a stampede

### Building blocks used
- **Hot keys:** Short prefixes such as 'a' or 'th' receive a large share of traffic; cache their answers at the edge and in each pod instead of recomputing.
- **Sharding and partitioning:** If the index outgrows one node, split by first characters of the prefix, with replicas for the busiest shards.
- **Backpressure:** The query log is a firehose; Kinesis lets the aggregator batch counts and fall behind without slowing the serving path.
- **Cache stampede:** When an hourly index swap invalidates cached prefixes, every popular prefix misses at once; stagger TTLs and serve stale until refreshed.

### Key trade-offs
- **Trie in memory vs Precomputed prefix to top-k map.** Pick Trie in memory: When the vocabulary is small and you want low memory per node and flexible ranking. Pick Precomputed prefix to top-k map: When you want constant-time lookups: every prefix maps straight to its top 5, at the cost of more memory.
- **Rebuild the index in batches vs Update the index in real time.** Pick Rebuild the index in batches: Usually: hourly or daily rebuilds are simple and fast to serve, and popularity changes slowly. Pick Update the index in real time: For trending topics and breaking news, usually as a small separate 'trending' layer merged at read time.
- **Debounce on the client vs Request every keystroke.** Pick Debounce on the client: Wait 50–150 ms after typing stops and cancel old requests to cut load by half or more. Pick Request every keystroke: Only when the index is local or the latency target is under 30 ms.

### Where it breaks
- **Keystroke traffic multiplies load.** Each search triggers several requests, so typeahead can see five times the traffic of the search itself. Handle it: Debounce and cancel on the client, cache short prefixes at CloudFront for a minute, and serve from in-memory indexes.
- **Stale or unsafe suggestions.** A rebuilt index may surface a blocked term, or a trending event may be missing for hours. Handle it: Apply a blocklist filter at read time, keep the previous index version for rollback, and merge a small real-time trending list.

### Scaling ladder
- **About 1K users:** A SQL LIKE 'prefix%' query on an indexed column is fast enough; No cache
- **About 1M users:** An in-memory prefix map built nightly from query logs; Client debounce and a short CDN cache; Valkey for hot prefixes
- **About 100M users:** Index sharded by prefix range with replicas; Streaming aggregation for trending queries merged at read time; Per-Region indexes and personalization as a second ranking step
