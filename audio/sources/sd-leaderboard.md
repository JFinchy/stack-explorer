# System design: Design a leaderboard

> Audio id: `sd-leaderboard`. Save the NotebookLM audio as `audio/sd-leaderboard.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design a leaderboard

Rank millions of players by score in real time, show the top 100 and any player's own rank, and keep up as scores change constantly.

### Requirements
Functional:
- Submit or update a player's score
- Show the top 100 players
- Show a player's rank and the players just above and below them
- Support separate boards per game, region and season
- Reset a board at the end of a season

Non-functional:
- Rank queries return in under 50 ms
- Score updates appear on the board within a second
- Sustain thousands of score updates per second
- Scores are durable even if the in-memory ranking is lost

### Back-of-envelope (illustrative)
- 20 million daily players
- 10 score submissions per player per day, peak 5× average
- About 100 bytes of memory per ranked player
- One global board of 20 million players

- Score updates per second: 20M × 10 ÷ 86,400 s → ≈ 2,300/s average (peak 5×: ≈ 11,600/s)
- Board memory: 20M × 100 B → ≈ 2 GB per global board
- Rank lookup cost: log₂(20M) → ≈ 24 steps in the sorted set's skip list, so microseconds

### Recommended stack
- Request from: Mobile app (iOS / Android)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Middle layer: Backend for Frontend (BFF)
- Compute: ECS on Fargate
- Architecture style: Microservices
- State: Stateless services
- Messaging: Amazon Kinesis Data Streams
- Cache: ElastiCache (Valkey / Redis OSS)
- Database: Amazon DynamoDB
- Connection pooling: No connection pooler
- High availability: Multi-AZ (active-passive)

A sorted set in ElastiCache for Valkey (or Redis OSS) is built for this: ZADD updates a score and ZRANGE with REV (the older ZREVRANGE) reads the top N in logarithmic time, so ranking costs microseconds. Score events flow through Kinesis, so ranking updates are batched and durable, and DynamoDB keeps each player's authoritative score for rebuilding a board. Fargate hosts a stateless API, and a backend-for-frontend assembles the top 100 plus the player's neighbors into one mobile response. Replicas keep the board available when a node fails.

### Architecture flow: Submit a score
1. Game app → Game BFF: Match finished: score 4,210
2. Game BFF → Game service: Check the result is plausible (anti-cheat)
3. Game service → Kinesis scores: Emit ScoreSubmitted
4. Kinesis scores → Score workers: Workers consume scores in batches
5. Score workers → Sorted sets: ZADD GT: keep the player's best score in the season's sorted set
6. Score workers → Score history: Keep a durable history of every score

### Architecture flow: See my rank
1. Game app → Game BFF: GET /leaderboard?around=me
2. Game BFF → Sorted sets: ZREVRANK for my position, then the five players above and below
3. Game BFF → Game app: Rank 1,834 of 2.1 million, with neighbours
4. Game BFF → Sorted sets: The global top 100 is read once and cached for 5 seconds

### Building blocks used
- **Sharding and partitioning:** One sorted set lives on one shard; split by game, region and season so each board fits a node and write load spreads across shards.
- **Hot keys:** A single global board is one key that every update and read touches; cache the top 100 for a second and shard the board by score range or player bucket when it gets hot.
- **Consistent hashing:** Valkey cluster maps board keys to hash slots, so adding a shard moves only some boards instead of reshuffling all of them.
- **Backpressure:** A tournament finale floods score events; the stream buffers them and a consumer applies ZADD in batches.
- **Replication (leader-follower, quorum):** Replicas hold a copy of each board so a failover keeps ranks available, with a rebuild from DynamoDB as the last resort.

### Key trade-offs
- **Exact rank from a sorted set vs Approximate rank from buckets.** Pick Exact rank from a sorted set: Up to tens of millions of players per board: ZRANK is exact and fast, and memory is affordable. Pick Approximate rank from buckets: At hundreds of millions of players, or for casual boards, where 'top 5%' is good enough and score histograms are far cheaper.
- **Update the board on every score vs Batch updates every second.** Pick Update the board on every score: When players expect to see their rank change instantly after a game. Pick Batch updates every second: When write volume is high; batching and keeping only the best score per player cuts commands by an order of magnitude.
- **In-memory board as source of truth vs Database as truth, memory as view.** Pick In-memory board as source of truth: Only for disposable boards, such as a one-day event. Pick Database as truth, memory as view: For anything players care about: write scores to DynamoDB too, and treat the Valkey board as a rebuildable read model.

### Where it breaks
- **One huge sorted set.** A single global board lives on one node, so its write rate and memory are capped by that node and a failover rebuild is slow. Handle it: Shard boards by game, region and season, serve the global view by merging each shard's top N, and keep replicas plus a periodic snapshot.
- **Losing the in-memory board.** A cache cluster failure without persistence loses every rank. Handle it: Keep authoritative scores in DynamoDB, replay from the Kinesis stream or a table scan to rebuild, and enable Multi-AZ with automatic failover.
- **Ties and cheating.** Many players share a score, and a forged submission can reach rank 1. Handle it: Break ties by earliest achieved time (encode it in the score), validate scores server-side, and rate-limit submissions per player.

### Scaling ladder
- **About 1K users:** A database ORDER BY score DESC LIMIT 100 query is fine; Rank by counting players with a higher score
- **About 1M users:** Valkey sorted set per board with ZADD and ranged reads; Authoritative scores in DynamoDB, a replica for failover; Cache the top 100 for a second
- **About 100M users:** Boards sharded by game, region and season across a Valkey cluster; Approximate ranks (percentiles) for very large populations; Batched score ingestion through Kinesis and per-Region boards merged for global views
