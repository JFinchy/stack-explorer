# System design: Design a news feed

> Audio id: `sd-news-feed`. Save the NotebookLM audio as `audio/sd-news-feed.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design a news feed

Show each user a ranked, recent list of posts from the accounts they follow, and keep it fast even when one account has tens of millions of followers.

### Requirements
Functional:
- Publish a post that appears in followers' feeds
- Read a feed, newest or ranked first, with pagination
- Follow and unfollow accounts
- Show like and comment counts on each post

Non-functional:
- Feed reads return in under 200 ms at the 99th percentile
- A new post reaches followers in a few seconds, not minutes
- Reads outnumber posts by about 50 to 1
- A user with 20 million followers does not overload the system

### Back-of-envelope (illustrative)
- 20 million daily users
- Each user opens the feed 10 times a day and posts 0.2 times a day
- Average 200 followers per account
- Each user's feed keeps the latest 800 post IDs of 8 bytes each

- Feed reads per second: 20M × 10 ÷ 86,400 s → ≈ 2,300 reads/s (peak 3×: ≈ 7,000/s)
- Posts per second: 20M × 0.2 ÷ 86,400 s → ≈ 46 posts/s
- Fan-out writes per second: 46 posts/s × 200 followers → ≈ 9,200 feed inserts/s
- Precomputed feed storage: 20M users × 800 IDs × 8 B → ≈ 128 GB, held in memory across a few nodes
- One celebrity post: 1 post × 20M followers → 20M inserts, which is why you do not fan out on write for them

### Recommended stack
- Request from: Mobile app (iOS / Android)
- Real-time pattern: Server-Sent Events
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
- High availability: Multi-Region

Feeds are read far more than written, so each user's feed is precomputed as a list of post IDs in ElastiCache for Valkey and rebuilt from DynamoDB if lost. A Kinesis stream carries new posts to fan-out workers on Fargate, which keeps ordering per author and lets you add consumers. A backend-for-frontend shapes one feed response for the mobile app, and SSE through the ALB pushes a 'new posts' hint. DynamoDB global tables serve users from the nearest Region.

### Architecture flow: Publish a post
1. Mobile app → Feed BFF: POST /posts
2. Feed BFF → Post service: Create the post
3. Post service → Posts table: Store it once in the posts table
4. Post service → Kinesis stream: Emit a PostCreated event
5. Kinesis stream → Fan-out workers: Workers consume events in batches
6. Fan-out workers → Feed cache: Push the post id into each follower's feed list; skip accounts with millions of followers

### Architecture flow: Read the feed
1. Mobile app → Feed BFF: GET /feed
2. Feed BFF → Feed cache: Read the precomputed list of post ids
3. Feed BFF → Posts table: Fetch those posts in one batch, plus recent posts from followed celebrities
4. Feed BFF → Ranking: Merge, rank and filter
5. Feed BFF → Mobile app: 20 posts and a cursor; new posts arrive over server-sent events

### Building blocks used
- **Fan-out on write vs on read:** The central choice: push post IDs into followers' feeds when a post is written, and pull celebrity posts at read time, then merge.
- **Hot keys:** A single viral post or celebrity account is read by millions; its post record must be cached at the edge and in Valkey, not fetched from one partition.
- **CQRS:** The feed is a read model built from the write model (posts and follows), so you can rebuild or reshape it without touching the source of truth.
- **Backpressure:** A burst of posts must queue in Kinesis; fan-out workers fall behind gracefully instead of overwhelming Valkey.
- **Sharding and partitioning:** Feed lists are keyed by user ID and posts by post ID, so both spread evenly across shards and partitions.

### Key trade-offs
- **Fan-out on write vs Fan-out on read.** Pick Fan-out on write: For most accounts: feed reads become one cheap lookup and the work is paid once per post. Pick Fan-out on read: For accounts with huge follower counts or inactive followers, where pushing millions of copies wastes work.
- **Chronological feed vs Ranked feed.** Pick Chronological feed: When predictability matters and you want the simplest read path. Pick Ranked feed: When engagement matters more; a ranking step scores a few hundred candidates per read and adds latency and compute.
- **Cursor pagination vs Offset pagination.** Pick Cursor pagination: Always for feeds: a cursor on post ID or time stays stable as new posts arrive. Pick Offset pagination: Only for static lists; offsets skip or repeat items when the feed shifts underneath.

### Where it breaks
- **The celebrity problem.** One post from an account with 20 million followers means 20 million feed inserts in a burst, delaying everyone else's posts. Handle it: Mark accounts above a follower threshold as pull-based: skip fan-out, and merge their recent posts into the feed when it is read.
- **Feed rebuild after cache loss.** If a Valkey node is lost, thousands of users have empty feeds, and rebuilding them all at once hits the database hard. Handle it: Rebuild lazily on first read, rate-limit rebuilds, and keep a replica per shard so a single node loss does not drop the data.

### Scaling ladder
- **About 1K users:** One database query: posts from followed accounts, sorted by time; No cache, no queue
- **About 1M users:** Precomputed feeds in Valkey, built by queue workers on post; CloudFront caches media and public post pages; Counts (likes, comments) updated asynchronously
- **About 100M users:** Hybrid fan-out: push for normal accounts, pull for celebrities; Feed shards by user ID across many Valkey nodes; Multi-Region deployment with global tables, plus a ranking service with its own feature store
