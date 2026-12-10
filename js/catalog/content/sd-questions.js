/* Content: system design questions. */
(function (C) {
  "use strict";
  C.addQuestions({
    "q-rate-limiter": {
      id: "q-rate-limiter", title: "Design a rate limiter",
      prompt: "Limit how many requests each user or IP address can make in a time window across a fleet of servers, and answer 429 Too Many Requests with a Retry-After header when the limit is hit.",
      requirements: {
        functional: ["Limit requests per user, per API key and per IP address", "Support different limits per endpoint and per plan", "Return 429 with a Retry-After header when a caller is over the limit", "Let operators change limits without a deploy"],
        nonFunctional: ["The limit check adds under 5 ms at the 99th percentile", "Limits hold across all servers, not per server", "If the limiter store is down, the API stays up (fail open by default)", "Counts are accurate enough: a small overshoot under a burst is acceptable"]
      },
      estimate: {
        assumptions: ["10 million active callers", "100,000 API requests per second at peak", "One counter record of about 100 bytes per caller", "One atomic script call to the counter store per request"],
        formulas: [
          { label: "Limit checks per second", expr: "1 check per request × 100,000 requests/s", result: "100,000 checks/s" },
          { label: "Counter memory", expr: "10M callers × 100 B", result: "≈ 1 GB, fits in one node; shard for throughput, not size" },
          { label: "Shards for throughput", expr: "100,000 checks/s ÷ 25,000 script calls/s per shard", result: "≈ 4 shards (add headroom: 6)" }
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", middle: "direct-to-service", compute: "ecs-fargate", arch: "monolith", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "dynamodb", pooling: "no-pooler", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "The hot path is one atomic counter update per request, so counters live in ElastiCache for Valkey, which answers in well under a millisecond and runs a token-bucket script atomically. The limiter runs as a stateless service on Fargate behind an ALB. DynamoDB stores the rules per plan and endpoint, which services cache locally. WAF handles coarse per-IP floods before requests reach your code, and the multi-AZ replica keeps counters available through a node failure."
      },
      blocks: [
        { id: "rate-limiting", why: "The core of the design: a token bucket or sliding window counter per caller, with the refill math done inside one atomic script." },
        { id: "sharding", why: "Counters are keyed by caller, so hashing the key across Valkey shards spreads load and keeps each caller's counter on exactly one node." },
        { id: "hot-keys", why: "One abusive IP can hammer a single counter key; a local in-process pre-check or a WAF rule stops it before it saturates one shard." },
        { id: "replication", why: "A replica per shard lets the limiter survive a primary failure; async replication can lose a few recent increments, which is acceptable here." }
      ],
      tradeoffs: [
        { a: "Token bucket", b: "Sliding window counter", pickA: "When you want to allow short bursts and a steady average rate; it needs two numbers per caller.", pickB: "When you need a smoother, stricter limit per window and can accept a slight approximation from weighing two adjacent windows." },
        { a: "Central counter store", b: "Local counters per server", pickA: "When limits must be exact across the fleet, such as paid-plan quotas.", pickB: "When a rough limit is enough and you want zero network hops; each server gets limit ÷ server count, which skews when traffic is uneven." },
        { a: "Fail open", b: "Fail closed", pickA: "For most public APIs: a limiter outage should not become a full outage.", pickB: "For expensive or abuse-prone endpoints such as login or SMS sending, where unlimited calls cost real money." }
      ],
      breaks: [
        { title: "Race conditions on the counter", detail: "Read-then-write from two servers lets both see the same count and both allow the request, so the limit leaks under concurrency.", mitigation: "Do the read, refill and decrement in one atomic Lua script or function inside Valkey, so each check is a single indivisible step." },
        { title: "Limiter store outage", detail: "If every request waits on a dead cache, the limiter takes the whole API down.", mitigation: "Use a short timeout (a few milliseconds), fail open or fall back to coarse local limits, and alarm on the fail-open rate." }
      ],
      ladder: [
        { users: "1K", changes: ["A fixed-window counter in the app or in one small Valkey node is enough", "Use WAF rate-based rules for per-IP limits at no code cost"] },
        { users: "1M", changes: ["A shared Valkey replication group with a token-bucket script", "Rules in DynamoDB cached in each service for 30–60 seconds", "Return RateLimit and Retry-After headers so clients back off"] },
        { users: "100M", changes: ["Valkey in cluster mode, sharded by caller key, with replicas per shard", "A two-tier check: a cheap local pre-limit, then the global count", "Per-Region limiters with a periodic sync for global quotas, accepting some overshoot"] }
      ]
    },

    "q-news-feed": {
      id: "q-news-feed", title: "Design a news feed",
      prompt: "Show each user a ranked, recent list of posts from the accounts they follow, and keep it fast even when one account has tens of millions of followers.",
      requirements: {
        functional: ["Publish a post that appears in followers' feeds", "Read a feed, newest or ranked first, with pagination", "Follow and unfollow accounts", "Show like and comment counts on each post"],
        nonFunctional: ["Feed reads return in under 200 ms at the 99th percentile", "A new post reaches followers in a few seconds, not minutes", "Reads outnumber posts by about 50 to 1", "A user with 20 million followers does not overload the system"]
      },
      estimate: {
        assumptions: ["20 million daily users", "Each user opens the feed 10 times a day and posts 0.2 times a day", "Average 200 followers per account", "Each user's feed keeps the latest 800 post IDs of 8 bytes each"],
        formulas: [
          { label: "Feed reads per second", expr: "20M × 10 ÷ 86,400 s", result: "≈ 2,300 reads/s (peak 3×: ≈ 7,000/s)" },
          { label: "Posts per second", expr: "20M × 0.2 ÷ 86,400 s", result: "≈ 46 posts/s" },
          { label: "Fan-out writes per second", expr: "46 posts/s × 200 followers", result: "≈ 9,200 feed inserts/s" },
          { label: "Precomputed feed storage", expr: "20M users × 800 IDs × 8 B", result: "≈ 128 GB, held in memory across a few nodes" },
          { label: "One celebrity post", expr: "1 post × 20M followers", result: "20M inserts, which is why you do not fan out on write for them" }
        ]
      },
      stack: {
        picks: { client: "client-mobile", realtime: "rt-sse", idp: "cognito", lb: "alb", middle: "bff", compute: "ecs-fargate", arch: "microservices", state: "stateless", queue: "kinesis", cache: "elasticache-valkey", db: "dynamodb", pooling: "no-pooler", ha: "ha-multi-region" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "Feeds are read far more than written, so each user's feed is precomputed as a list of post IDs in ElastiCache for Valkey and rebuilt from DynamoDB if lost. A Kinesis stream carries new posts to fan-out workers on Fargate, which keeps ordering per author and lets you add consumers. A backend-for-frontend shapes one feed response for the mobile app, and SSE through the ALB pushes a 'new posts' hint. DynamoDB global tables serve users from the nearest Region."
      },
      blocks: [
        { id: "fan-out", why: "The central choice: push post IDs into followers' feeds when a post is written, and pull celebrity posts at read time, then merge." },
        { id: "hot-keys", why: "A single viral post or celebrity account is read by millions; its post record must be cached at the edge and in Valkey, not fetched from one partition." },
        { id: "cqrs", why: "The feed is a read model built from the write model (posts and follows), so you can rebuild or reshape it without touching the source of truth." },
        { id: "backpressure", why: "A burst of posts must queue in Kinesis; fan-out workers fall behind gracefully instead of overwhelming Valkey." },
        { id: "sharding", why: "Feed lists are keyed by user ID and posts by post ID, so both spread evenly across shards and partitions." }
      ],
      tradeoffs: [
        { a: "Fan-out on write", b: "Fan-out on read", pickA: "For most accounts: feed reads become one cheap lookup and the work is paid once per post.", pickB: "For accounts with huge follower counts or inactive followers, where pushing millions of copies wastes work." },
        { a: "Chronological feed", b: "Ranked feed", pickA: "When predictability matters and you want the simplest read path.", pickB: "When engagement matters more; a ranking step scores a few hundred candidates per read and adds latency and compute." },
        { a: "Cursor pagination", b: "Offset pagination", pickA: "Always for feeds: a cursor on post ID or time stays stable as new posts arrive.", pickB: "Only for static lists; offsets skip or repeat items when the feed shifts underneath." }
      ],
      breaks: [
        { title: "The celebrity problem", detail: "One post from an account with 20 million followers means 20 million feed inserts in a burst, delaying everyone else's posts.", mitigation: "Mark accounts above a follower threshold as pull-based: skip fan-out, and merge their recent posts into the feed when it is read." },
        { title: "Feed rebuild after cache loss", detail: "If a Valkey node is lost, thousands of users have empty feeds, and rebuilding them all at once hits the database hard.", mitigation: "Rebuild lazily on first read, rate-limit rebuilds, and keep a replica per shard so a single node loss does not drop the data." }
      ],
      ladder: [
        { users: "1K", changes: ["One database query: posts from followed accounts, sorted by time", "No cache, no queue"] },
        { users: "1M", changes: ["Precomputed feeds in Valkey, built by queue workers on post", "CloudFront caches media and public post pages", "Counts (likes, comments) updated asynchronously"] },
        { users: "100M", changes: ["Hybrid fan-out: push for normal accounts, pull for celebrities", "Feed shards by user ID across many Valkey nodes", "Multi-Region deployment with global tables, plus a ranking service with its own feature store"] }
      ]
    },

    "q-chat": {
      id: "q-chat", title: "Design chat and messaging",
      prompt: "Let people send one-to-one and group messages that arrive instantly when the recipient is online, and are waiting for them when they come back online.",
      requirements: {
        functional: ["Send and receive one-to-one and group messages in real time", "Show online and offline presence", "Deliver messages sent while a user was offline, in order", "Show sent, delivered and read receipts"],
        nonFunctional: ["Online delivery in under 300 ms at the 99th percentile", "Messages in one conversation arrive in order", "No message is lost once the server acknowledges it", "Millions of concurrent open connections"]
      },
      estimate: {
        assumptions: ["10 million daily users", "40 messages sent per user per day", "20% of daily users online at peak, each holding one WebSocket", "200 bytes per stored message, kept forever", "One server holds about 50,000 idle WebSockets"],
        formulas: [
          { label: "Messages per second", expr: "10M × 40 ÷ 86,400 s", result: "≈ 4,600 messages/s (peak 3×: ≈ 14,000/s)" },
          { label: "Concurrent connections", expr: "10M × 20%", result: "2 million WebSockets" },
          { label: "Connection servers", expr: "2M ÷ 50,000 per server", result: "40 servers (plan 60 for headroom and deploys)" },
          { label: "Storage per year", expr: "10M × 40 × 365 × 200 B", result: "≈ 29 TB per year" }
        ]
      },
      stack: {
        picks: { client: "client-mobile", realtime: "rt-websocket", idp: "cognito", lb: "alb", middle: "direct-to-service", compute: "ecs-fargate", arch: "microservices", state: "stateful", queue: "sns", cache: "elasticache-valkey", db: "dynamodb", pooling: "no-pooler", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "WebSockets need long-lived servers, so connection handlers run on Fargate behind an ALB, which supports WebSocket upgrades; Lambda behind an ALB cannot hold a socket. Each handler keeps its open sockets in memory (stateful), and ElastiCache for Valkey maps each user to the handler that holds their connection and carries presence and cross-server pub/sub. DynamoDB stores messages by conversation with a sortable message ID, and SNS sends mobile push for users with no open socket."
      },
      blocks: [
        { id: "sharding", why: "Messages are partitioned by conversation ID, so one conversation's history sits together and reads are a single range query." },
        { id: "fan-out", why: "A group message must reach every member: deliver over sockets to online members and push to offline ones, so large groups cost one write per member." },
        { id: "backpressure", why: "A slow client or a spike in a big group must not block the server; bounded per-connection buffers drop to push or catch-up sync when full." },
        { id: "idempotency-keys", why: "A client retries on a flaky network; a client-generated message ID makes the retry store one message, not two." },
        { id: "replication", why: "Message history lives in a replicated store so a single node loss never loses an acknowledged message." }
      ],
      tradeoffs: [
        { a: "WebSocket", b: "Server-Sent Events plus HTTP POST", pickA: "When both directions are chatty and you want one connection and low overhead per message.", pickB: "When the server mostly pushes and sends are rare; SSE reconnects and proxies more simply." },
        { a: "Server-assigned order", b: "Client timestamps", pickA: "Always for ordering: a per-conversation sequence number from the server gives one agreed order.", pickB: "Only for display hints; client clocks drift and cannot order messages from different senders." },
        { a: "Push on write (to each member's inbox)", b: "Store once per conversation", pickA: "For small groups and per-user features such as unread counts and delete-for-me.", pickB: "For very large groups or channels, where one stored copy and a per-user read pointer is cheaper." }
      ],
      breaks: [
        { title: "Reconnect storms", detail: "A deploy or load balancer restart drops millions of sockets, and every client reconnects at the same moment.", mitigation: "Clients reconnect with exponential backoff and jitter, servers drain gracefully on deploy, and sync resumes from the last received sequence number." },
        { title: "Message loss and reordering", detail: "A message accepted by one server may not reach the recipient's server, or arrives after a later one.", mitigation: "Persist before acknowledging, assign a per-conversation sequence number, and let clients ask for anything after the last sequence they saw." }
      ],
      ladder: [
        { users: "1K", changes: ["One WebSocket server and one database", "Presence kept in memory"] },
        { users: "1M", changes: ["Several connection servers behind an ALB with a Valkey map of user to server", "Pub/sub in Valkey to hop messages between servers", "Push notifications for offline users"] },
        { users: "100M", changes: ["Connection tier of hundreds of servers, split by Region", "Conversations sharded by ID across many partitions", "Presence moved to coarse updates (heartbeats every 30 s) and lazy lookups to cut write volume"] }
      ]
    },

    "q-notifications": {
      id: "q-notifications", title: "Design a notification system",
      prompt: "Send push, email and SMS notifications to users from many internal services, respecting each user's preferences, retrying failures and never sending the same message twice.",
      requirements: {
        functional: ["Accept notification requests from internal services through one API", "Send by push, email and SMS", "Respect per-user channel preferences and quiet hours", "Retry failures and park permanent failures for inspection", "Support scheduled and bulk sends"],
        nonFunctional: ["Transactional messages (password reset) arrive within seconds", "A given notification is sent at most once per channel (deduplicated)", "A bulk campaign does not delay transactional messages", "A slow or failing provider does not lose messages"]
      },
      estimate: {
        assumptions: ["50 million users", "5 notifications per user per day", "A marketing blast to 10 million users over 10 minutes", "300 bytes per delivery log record, kept 30 days", "Dedupe keys of 50 bytes kept 24 hours"],
        formulas: [
          { label: "Average rate", expr: "50M × 5 ÷ 86,400 s", result: "≈ 2,900 notifications/s" },
          { label: "Blast rate", expr: "10M ÷ (10 × 60 s)", result: "≈ 16,700 sends/s" },
          { label: "Delivery log storage", expr: "250M/day × 300 B × 30 days", result: "≈ 2.3 TB" },
          { label: "Dedupe key memory", expr: "250M/day × 50 B", result: "≈ 12.5 GB" }
        ]
      },
      stack: {
        picks: { client: "client-partner", realtime: "rt-short-polling", idp: "cognito", lb: "api-gateway", middle: "direct-to-service", compute: "lambda", arch: "microservices", state: "stateless", queue: "sns", cache: "no-cache", db: "dynamodb", pooling: "no-pooler", ha: "ha-multi-region" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "Producers are internal services, so API Gateway with Lambda gives an authenticated intake with no servers to run. SNS fans a request out to one SQS queue per channel (push, email, SMS), so each channel has its own retry policy, rate limit and dead-letter queue, and a slow SMS provider never blocks push. Lambda workers scale with queue depth, and DynamoDB holds preferences, dedupe keys with a TTL, and the delivery log, with global tables for Regional resilience."
      },
      blocks: [
        { id: "fan-out", why: "One event becomes up to three channel messages, and a campaign becomes millions; topics and per-channel queues separate those paths." },
        { id: "idempotency-keys", why: "Producers retry; a notification ID with a conditional write in DynamoDB makes the second attempt a no-op." },
        { id: "backpressure", why: "Queues absorb a blast; workers are capped by each provider's rate limit so you do not get throttled or blocked." },
        { id: "transactional-outbox", why: "A service that changes its database and then publishes a notification can lose the notification if it crashes between the two; an outbox table makes both atomic." },
        { id: "rate-limiting", why: "Per-user limits stop a bug or a loop from sending one person 500 messages, and per-provider limits protect sender reputation." }
      ],
      tradeoffs: [
        { a: "At-least-once with dedupe", b: "At-most-once", pickA: "For anything the user must receive, such as security alerts and receipts; pair it with an idempotency key.", pickB: "For low-value promotions, where a lost message is better than a duplicate." },
        { a: "Separate queue per channel and priority", b: "One shared queue", pickA: "Almost always: transactional mail should never wait behind a campaign, and each provider has its own limits.", pickB: "Only for a prototype with one channel and low volume." },
        { a: "Check preferences at send time", b: "Check preferences at request time", pickA: "When the user may change settings between request and send, such as scheduled messages.", pickB: "When you want to reject early and save queue work; combine with a send-time check for scheduled sends." }
      ],
      breaks: [
        { title: "Retry storms and poison messages", detail: "A provider outage makes every message fail and retry, multiplying load; one malformed message can retry forever.", mitigation: "Retry with exponential backoff and jitter, cap attempts, and move the message to a dead-letter queue with an alarm and a redrive tool." },
        { title: "Duplicate sends", detail: "Queues deliver at least once and producers retry, so the same push can arrive twice.", mitigation: "Write a dedupe key (notification ID plus channel) with a conditional put and a 24-hour TTL before calling the provider." }
      ],
      ladder: [
        { users: "1K", changes: ["One Lambda calls the push, email and SMS providers directly", "Preferences in a single table"] },
        { users: "1M", changes: ["SNS to per-channel SQS queues with dead-letter queues", "Dedupe table with TTL", "Separate high and low priority queues"] },
        { users: "100M", changes: ["Campaign service that batches and paces bulk sends against provider quotas", "Multi-Region DynamoDB and per-Region workers", "Delivery events (bounce, open, unsubscribe) stream back to update preferences and suppression lists"] }
      ]
    },

    "q-file-upload": {
      id: "q-file-upload", title: "Design file upload and storage",
      prompt: "Let users upload files from a few kilobytes up to several gigabytes, check them for malware, process them (such as thumbnails), and serve them back securely.",
      requirements: {
        functional: ["Upload files up to 5 GB, resuming after a dropped connection", "Scan every file for malware before it is shared", "Generate thumbnails or previews after upload", "Download through short-lived, access-controlled links", "List a user's files and their status"],
        nonFunctional: ["Large uploads never pass through your application servers", "Files are durable: 11 nines of durability", "A file is not downloadable until it passes the scan", "Retries and duplicate events do not create duplicate records"]
      },
      estimate: {
        assumptions: ["2 million uploads per day", "Average file 5 MB", "1 KB of metadata per file", "Keep files indefinitely", "1 GB file uploaded in 16 MiB parts"],
        formulas: [
          { label: "Uploads per second", expr: "2M ÷ 86,400 s", result: "≈ 23 uploads/s" },
          { label: "Ingest bandwidth", expr: "2M × 5 MB ÷ 86,400 s × 8 bits", result: "≈ 115 MB/s ≈ 0.93 Gbit/s, carried by S3, not your servers" },
          { label: "Storage per year", expr: "2M × 5 MB × 365", result: "≈ 3.65 PB" },
          { label: "Metadata per year", expr: "2M × 365 × 1 KB", result: "≈ 730 GB" },
          { label: "Parts for a 1 GB file", expr: "1,024 MiB ÷ 16 MiB", result: "64 parts (S3 allows up to 10,000)" }
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "api-gateway", middle: "direct-to-service", compute: "lambda", arch: "microservices", state: "stateless", queue: "eventbridge", cache: "no-cache", db: "dynamodb", pooling: "no-pooler", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "The API only hands out presigned S3 URLs and records metadata, so a small Lambda behind API Gateway is enough and large bytes go straight from the browser to S3. S3 emits an event for each new object and EventBridge routes it to scan and thumbnail functions, so processing scales on its own and you can add consumers without changing the uploader. DynamoDB holds one record per file with a status field, and CloudFront serves finished files."
      },
      blocks: [
        { id: "presigned-upload", why: "The client uploads directly to S3 with a time-limited signed URL, so gigabytes never touch your API or its timeouts." },
        { id: "idempotency-keys", why: "S3 events can arrive more than once; keying processing on bucket, key and version makes the second run a no-op." },
        { id: "backpressure", why: "A burst of uploads queues scan jobs instead of overwhelming the scanner, and the file stays 'pending' until its turn." },
        { id: "rate-limiting", why: "Cap upload URLs per user and total bytes per day so one account cannot fill your storage bill." }
      ],
      tradeoffs: [
        { a: "Multipart upload", b: "Single PUT", pickA: "For files over about 100 MB or on unreliable networks: parts upload in parallel and a failed part retries alone.", pickB: "For small files, where one request is simpler and faster." },
        { a: "Scan before making available", b: "Scan after, then quarantine", pickA: "When serving an infected file is unacceptable: upload to a quarantine bucket, copy to the clean bucket after the scan passes.", pickB: "Only for low-risk internal files where speed matters more than a short exposure window." },
        { a: "Upload through your API", b: "Presigned direct to S3", pickA: "Only when you must transform or validate the bytes inline and files are small.", pickB: "Almost always: no bandwidth cost on your servers, no request timeout limits, and S3 handles retries." }
      ],
      breaks: [
        { title: "Orphaned and incomplete uploads", detail: "Abandoned multipart uploads keep their parts, and you pay for them; a record can exist with no object, or the reverse.", mitigation: "Add an S3 lifecycle rule to abort incomplete multipart uploads after a few days, and a reconciliation job that compares metadata with the bucket." },
        { title: "Malicious or oversized files", detail: "A user can upload malware, a decompression bomb, or a file claiming to be an image.", mitigation: "Enforce size and content-type in the presigned policy, scan in an isolated environment with CPU and time limits, and check real file signatures, not just extensions." }
      ],
      ladder: [
        { users: "1K", changes: ["Presigned PUT URLs from one Lambda", "One bucket, one table"] },
        { users: "1M", changes: ["Multipart uploads with resume for large files", "S3 events through EventBridge to scan and thumbnail workers", "CloudFront with signed URLs for downloads"] },
        { users: "100M", changes: ["Separate quarantine and clean buckets with per-tenant prefixes", "S3 Intelligent-Tiering or lifecycle rules to move cold files to cheaper storage", "Deduplication by content hash and per-account quotas"] }
      ]
    },

    "q-video-streaming": {
      id: "q-video-streaming", title: "Design video streaming",
      prompt: "Let creators upload videos, convert them into several qualities, and let viewers play them smoothly on any device and network.",
      requirements: {
        functional: ["Upload a source video", "Transcode it into multiple resolutions and bitrates", "Play with adaptive bitrate streaming (HLS or DASH)", "Browse and search video metadata", "Resume playback where the viewer stopped"],
        nonFunctional: ["Playback starts in under 2 seconds on a good connection", "Video segments are served from the edge, not your servers", "A transcoding failure retries without losing the upload", "Egress cost is the main cost; keep the cache hit ratio high"]
      },
      estimate: {
        assumptions: ["100,000 videos uploaded per day", "Average video 10 minutes (600 s)", "Bitrate ladder totals 8 Mbit/s across all renditions", "1 million viewers watching at peak at an average 3 Mbit/s", "A transcoding worker runs at 2× real time"],
        formulas: [
          { label: "Storage per video", expr: "8 Mbit/s × 600 s ÷ 8 bits per byte", result: "600 MB across all renditions" },
          { label: "Daily new storage", expr: "100,000 × 600 MB", result: "≈ 60 TB per day" },
          { label: "Transcoding capacity", expr: "100,000 × 10 min ÷ 2 ÷ 1,440 min per day", result: "≈ 350 workers busy on average" },
          { label: "Peak egress", expr: "1M viewers × 3 Mbit/s", result: "≈ 3 Tbit/s, which only a CDN can serve" }
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", middle: "direct-to-service", compute: "ecs-fargate", arch: "microservices", state: "stateless", queue: "sqs", cache: "no-cache", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "The video bytes never touch the app: viewers fetch HLS segments from CloudFront, which pulls from an S3 origin and caches popular segments at the edge. Uploads go to S3 by presigned URL, an S3 event puts a job on SQS, and transcoding workers (or AWS Elemental MediaConvert) turn the source into a rendition ladder. Fargate runs the metadata API, and Aurora PostgreSQL with RDS Proxy stores videos, channels and watch history in relational form, since the data is small and relational."
      },
      blocks: [
        { id: "presigned-upload", why: "Source files are large; creators upload straight to S3 in parts so the API never carries video bytes." },
        { id: "backpressure", why: "Uploads arrive in bursts; an SQS queue lets transcoding workers pull at their own pace and scale on queue depth." },
        { id: "hot-keys", why: "A viral video makes the same few segments the most requested objects; a high CDN cache hit ratio and an origin shield protect the S3 origin." },
        { id: "idempotency-keys", why: "A job may be delivered twice or a worker may die mid-way; writing renditions to deterministic keys makes a retry safe." }
      ],
      tradeoffs: [
        { a: "Managed transcoding (MediaConvert)", b: "Self-run workers with FFmpeg", pickA: "When you want no fleet to manage and can accept per-minute pricing.", pickB: "At very high volume or when you need custom encoding that a managed service lacks." },
        { a: "HLS", b: "DASH", pickA: "When Apple devices matter: HLS plays natively there and is widely supported elsewhere.", pickB: "When you want codec flexibility and control on non-Apple platforms; many services package both from the same segments with CMAF." },
        { a: "Pre-transcode every rendition", b: "Transcode on demand", pickA: "For popular catalogs, where watch time repays the encoding cost.", pickB: "For a long tail that is rarely watched; encode the top renditions first and the rest when requested." }
      ],
      breaks: [
        { title: "Origin overload on a cold or viral video", detail: "When a new video goes viral, many edge locations miss at once and all fetch the same segments from S3.", mitigation: "Turn on CloudFront Origin Shield so edge misses collapse into one request per object, and keep segment keys immutable so cache entries never need invalidating." },
        { title: "Transcoding backlog and failures", detail: "A flood of uploads can push publish time from minutes to hours, and a worker crash wastes a long job.", mitigation: "Split videos into chunks encoded in parallel, retry failed chunks only, scale workers on queue age, and publish the lowest rendition first." }
      ],
      ladder: [
        { users: "1K", changes: ["Serve a single MP4 from S3 behind CloudFront", "One small database"] },
        { users: "1M", changes: ["HLS with a three or four rendition ladder", "SQS-driven transcoding workers", "CloudFront in front of S3 with long cache TTLs on segments"] },
        { users: "100M", changes: ["Chunked parallel transcoding and per-title bitrate ladders", "Origin Shield, multi-CDN or Regional origins, and tiered storage for old videos", "Read replicas for metadata and a separate search service"] }
      ]
    },

    "q-typeahead": {
      id: "q-typeahead", title: "Design typeahead search",
      prompt: "As someone types in a search box, show the five most likely completions within a fraction of a second after each keystroke.",
      requirements: {
        functional: ["Return the top 5 suggestions for a typed prefix", "Rank by popularity, with optional recency boost", "Update suggestions from recent search activity", "Filter offensive or blocked terms"],
        nonFunctional: ["Suggestions arrive in under 100 ms from the user's device", "The service handles a request on nearly every keystroke", "Suggestions can be a few hours stale", "Serving stays up even if the index builder fails"]
      },
      estimate: {
        assumptions: ["10 million daily users", "10 searches per user per day", "5 suggestion requests per search after debounce", "10 million popular queries averaging 20 prefixes each", "Each prefix stores 5 suggestion IDs of 8 bytes"],
        formulas: [
          { label: "Requests per second", expr: "10M × 10 × 5 ÷ 86,400 s", result: "≈ 5,800 requests/s (peak 3×: ≈ 17,000/s)" },
          { label: "Index size", expr: "10M × 20 prefixes × (5 × 8 B)", result: "≈ 8 GB, fits in memory on each node" },
          { label: "Latency budget", expr: "100 ms total − 40 ms network − 10 ms edge and load balancer", result: "≈ 50 ms for the lookup; aim for under 10 ms" }
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", middle: "direct-to-service", compute: "eks", arch: "microservices", state: "stateful", queue: "kinesis", cache: "elasticache-valkey", db: "dynamodb", pooling: "no-pooler", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "The lookup must be a memory read, so each EKS pod holds the prefix index in memory (stateful, rebuilt from a snapshot at startup) and hot prefixes are also cached in ElastiCache for Valkey and at CloudFront for short TTLs. Kinesis carries the stream of search queries to an aggregator that counts popularity and builds a new index every few hours, which is stored in DynamoDB and S3. The serving path never depends on the builder."
      },
      blocks: [
        { id: "hot-keys", why: "Short prefixes such as 'a' or 'th' receive a large share of traffic; cache their answers at the edge and in each pod instead of recomputing." },
        { id: "sharding", why: "If the index outgrows one node, split by first characters of the prefix, with replicas for the busiest shards." },
        { id: "backpressure", why: "The query log is a firehose; Kinesis lets the aggregator batch counts and fall behind without slowing the serving path." },
        { id: "cache-stampede", why: "When an hourly index swap invalidates cached prefixes, every popular prefix misses at once; stagger TTLs and serve stale until refreshed." }
      ],
      tradeoffs: [
        { a: "Trie in memory", b: "Precomputed prefix to top-k map", pickA: "When the vocabulary is small and you want low memory per node and flexible ranking.", pickB: "When you want constant-time lookups: every prefix maps straight to its top 5, at the cost of more memory." },
        { a: "Rebuild the index in batches", b: "Update the index in real time", pickA: "Usually: hourly or daily rebuilds are simple and fast to serve, and popularity changes slowly.", pickB: "For trending topics and breaking news, usually as a small separate 'trending' layer merged at read time." },
        { a: "Debounce on the client", b: "Request every keystroke", pickA: "Wait 50–150 ms after typing stops and cancel old requests to cut load by half or more.", pickB: "Only when the index is local or the latency target is under 30 ms." }
      ],
      breaks: [
        { title: "Keystroke traffic multiplies load", detail: "Each search triggers several requests, so typeahead can see five times the traffic of the search itself.", mitigation: "Debounce and cancel on the client, cache short prefixes at CloudFront for a minute, and serve from in-memory indexes." },
        { title: "Stale or unsafe suggestions", detail: "A rebuilt index may surface a blocked term, or a trending event may be missing for hours.", mitigation: "Apply a blocklist filter at read time, keep the previous index version for rollback, and merge a small real-time trending list." }
      ],
      ladder: [
        { users: "1K", changes: ["A SQL LIKE 'prefix%' query on an indexed column is fast enough", "No cache"] },
        { users: "1M", changes: ["An in-memory prefix map built nightly from query logs", "Client debounce and a short CDN cache", "Valkey for hot prefixes"] },
        { users: "100M", changes: ["Index sharded by prefix range with replicas", "Streaming aggregation for trending queries merged at read time", "Per-Region indexes and personalization as a second ranking step"] }
      ]
    },

    "q-ride-hailing": {
      id: "q-ride-hailing",
      title: "Design ride-hailing and location",
      prompt: "Track drivers' live locations, match a rider with a nearby available driver, and show the driver's position on the rider's map during the trip.",
      requirements: {
        functional: ["Drivers send their location every few seconds", "A rider requests a ride and is matched with a nearby available driver", "The rider sees the driver's live position on a map", "Track trip state: requested, matched, picked up, completed", "Estimate the arrival time and fare"],
        nonFunctional: ["Matching completes in under 5 seconds", "Location writes sustain hundreds of thousands per second", "A driver is never matched to two riders at once", "Losing one location update is fine; losing a trip state change is not"]
      },
      estimate: {
        assumptions: ["1 million drivers online at peak", "A location update every 4 seconds, 100 bytes each", "5 million rides per day, peak 5× the average", "100,000 active trips at peak, each pushing a position to the rider every 4 seconds"],
        formulas: [
          { label: "Location writes per second", expr: "1M drivers ÷ 4 s", result: "250,000 updates/s" },
          { label: "Location bandwidth", expr: "250,000 × 100 B", result: "≈ 25 MB/s inbound" },
          { label: "Live position store", expr: "1M drivers × 50 B (latest only)", result: "≈ 50 MB; only the latest point is needed for matching" },
          { label: "Rides per second", expr: "5M ÷ 86,400 s × 5 peak", result: "≈ 290 ride requests/s at peak" },
          { label: "Pushes to riders", expr: "100,000 trips ÷ 4 s", result: "25,000 pushes/s" }
        ]
      },
      stack: {
        picks: { client: "client-mobile", realtime: "rt-sse", idp: "cognito", lb: "alb", middle: "bff", compute: "ecs-fargate", arch: "microservices", state: "stateful", queue: "kinesis", cache: "elasticache-valkey", db: "dynamodb", pooling: "no-pooler", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "Driver locations are hot, short-lived data, so the latest position per driver goes into ElastiCache for Valkey with geospatial commands (or cell-keyed sets using geohash or H3), and each update is also written to a Kinesis stream for trip history and analytics. Riders get one-way position updates over SSE, a simple fit for server-to-client pushes through an ALB with a heartbeat. Fargate runs matching and trip services, and DynamoDB stores trips with conditional writes so a driver cannot be assigned twice."
      },
      blocks: [
        { id: "sharding", why: "Drivers are partitioned by geographic cell (geohash or H3), so a nearby search reads one or a few cells and load spreads by city." },
        { id: "hot-keys", why: "A stadium letting out or an airport concentrates demand in one cell; hot cells are split into finer cells or served by more replicas." },
        { id: "backpressure", why: "Location streams are bursty; Kinesis buffers history writes so slow analytics never slows matching." },
        { id: "saga", why: "A trip spans matching, driver acceptance, dispatch and payment; compensating steps release the driver and cancel charges if one step fails." },
        { id: "idempotency-keys", why: "A rider who taps 'request' twice on bad signal must get one trip, not two." },
        { id: "geospatial-index", why: "Driver positions become geohash or H3 cells, so \"drivers within 2 km\" reads a handful of cells instead of scanning every driver." }
      ],
      tradeoffs: [
        { a: "Geohash", b: "H3 hexagons", pickA: "When you want simple string prefixes that work in any key-value store.", pickB: "When equal-distance neighbors matter: hexagon cells have uniform neighbor distance and avoid geohash's edge effects." },
        { a: "SSE to riders", b: "WebSocket", pickA: "When updates flow only server to rider, as with the driver pin; SSE reconnects automatically and is simple to operate.", pickB: "For drivers' apps that need low-latency two-way messages such as accept and decline." },
        { a: "Update location every second", b: "Every 4–5 seconds", pickA: "Only in the final approach to pickup, where smooth movement matters.", pickB: "Normally: it cuts write load 4× or more, and the client animates between points." }
      ],
      breaks: [
        { title: "Location write storm", detail: "Hundreds of thousands of updates per second can overwhelm a database that stores every point.", mitigation: "Keep only the latest position in memory for matching, batch the history into Kinesis and S3, and send updates less often when a driver is idle or stationary." },
        { title: "Double assignment", detail: "Two ride requests can pick the same nearby driver at the same moment.", mitigation: "Claim the driver with a conditional write (set status to 'offered' only if currently 'available') and retry the next candidate on failure." }
      ],
      ladder: [
        { users: "1K", changes: ["One service and one database with a latitude/longitude index", "Polling for position is fine"] },
        { users: "1M", changes: ["Valkey geospatial index for live drivers", "SSE for rider updates, Kinesis for location history", "Matching service claims drivers with conditional writes"] },
        { users: "100M", changes: ["Per-city shards of the location index, each with replicas", "Regional deployments so each city's traffic stays local", "Batching, delta compression and adaptive update rates to control mobile data and write volume"] }
      ]
    },

    "q-ticket-booking": {
      id: "q-ticket-booking", title: "Design ticket booking and a flash sale",
      prompt: "Sell a limited number of seats for a popular event when millions arrive at the same minute, without ever selling the same seat twice.",
      requirements: {
        functional: ["Browse the seat map with availability", "Hold selected seats for 5 minutes while the buyer pays", "Release a hold automatically when it expires", "Complete the purchase and issue tickets", "Queue users fairly when demand exceeds capacity"],
        nonFunctional: ["A seat is never sold to two buyers", "The site survives a surge of 2 million users in one minute", "Holds expire reliably even if a server dies", "Users in the queue see their place and are not stuck on errors"]
      },
      estimate: {
        assumptions: ["50,000 seats for the event", "2 million users arrive in the first minute", "A seat hold lasts 300 seconds", "The database can safely process about 1,000 hold or purchase transactions per second", "Admit 100 users per second into the buying flow"],
        formulas: [
          { label: "Arrival rate", expr: "2M users ÷ 60 s", result: "≈ 33,000 requests/s at the front door" },
          { label: "Win rate for a seat", expr: "50,000 seats ÷ 2M users", result: "2.5%, so most users must wait or be told sold out" },
          { label: "Concurrent shoppers", expr: "100 users/s × 300 s hold", result: "≈ 30,000 people in the buying flow at once" },
          { label: "Database headroom", expr: "100 admits/s × ~4 transactions each (view, hold, pay, confirm) ÷ 1,000/s", result: "≈ 40% of capacity, leaving room for retries" }
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", idp: "cognito", lb: "alb", middle: "direct-to-service", compute: "ecs-fargate", arch: "microservices", state: "stateless", queue: "sqs", cache: "elasticache-valkey", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "Seat inventory needs strong consistency and multi-row transactions, which Aurora PostgreSQL provides, with a single writer to avoid cross-Region conflicts. A waiting room keeps the surge away from the database: CloudFront and WAF absorb the crowd, a queue admits users at a fixed rate, and Valkey stores queue position and short-lived holds. Fargate services use RDS Proxy to keep the connection count bounded, and SQS handles confirmation emails and ticket generation after payment."
      },
      blocks: [
        { id: "backpressure", why: "A virtual waiting room turns a 33,000 request/s spike into a steady 100 admits per second, so the database sees a rate it can handle." },
        { id: "idempotency-keys", why: "A buyer who double-clicks 'Pay' or retries after a timeout must not hold two seats or be charged twice." },
        { id: "hot-keys", why: "Everyone wants the same front-row seats, so a few rows take all the contention; per-seat conditional writes keep each conflict small and fast." },
        { id: "saga", why: "Hold, charge, confirm and issue tickets span services; if payment fails the saga releases the hold, and if confirmation fails it refunds." },
        { id: "rate-limiting", why: "Per-IP and per-account limits stop bots from grabbing seats faster than people can." },
        { id: "distributed-locks", why: "A seat hold is a short lease; a fencing token or conditional write in Aurora stops a buyer whose hold expired from still claiming the seat." }
      ],
      tradeoffs: [
        { a: "Pessimistic locking (SELECT FOR UPDATE)", b: "Optimistic concurrency (conditional update)", pickA: "When contention per seat is high and you would rather make others wait than retry.", pickB: "When most attempts succeed: UPDATE ... WHERE status = 'available' either changes one row or none, with no long locks." },
        { a: "Hold seats with an expiry", b: "Buy immediately", pickA: "For real checkouts: the buyer has time to pay and the seat returns to the pool if they leave.", pickB: "For tiny inventories or when payment is a single tap, avoiding expiry bookkeeping." },
        { a: "First-come queue", b: "Random lottery", pickA: "When fairness means arrival order and you can defend it against bots.", pickB: "When a huge crowd arrives at an exact moment; picking randomly among early arrivals removes the reward for the fastest connection." }
      ],
      breaks: [
        { title: "Double booking", detail: "Two buyers read 'available' at the same time and both try to take the seat; without a safeguard both succeed.", mitigation: "Take the seat with a single conditional update or transaction (status must be 'available'), add a unique constraint on seat and event for sold seats, and treat zero rows updated as a lost race." },
        { title: "Surge hitting the database", detail: "Millions of refreshes on the seat map overwhelm Aurora long before any seat is sold.", mitigation: "Serve the static map from CloudFront, show availability from a short-lived Valkey cache, and admit users through the waiting room at a fixed rate." },
        { title: "Holds that never expire", detail: "A crashed server could leave seats held forever.", mitigation: "Store the hold's expiry time in the row, treat expired holds as available in the query, and sweep them with a periodic job." }
      ],
      ladder: [
        { users: "1K", changes: ["One service and one PostgreSQL table with a status per seat", "A conditional update prevents double booking"] },
        { users: "1M", changes: ["Waiting room and admission control", "Holds with expiry and a sweeper", "Availability cached in Valkey for a few seconds"] },
        { users: "100M", changes: ["Inventory sharded by event so each big sale has its own database partition", "Bot detection, CAPTCHA and per-account purchase limits at WAF", "Pre-scaled capacity and load tests before announced on-sale times"] }
      ]
    },

    "q-payments": {
      id: "q-payments", title: "Design a payment system",
      prompt: "Charge customers through an external payment provider, record every movement of money correctly, and never charge anyone twice or lose a payment, even when networks and services fail.",
      requirements: {
        functional: ["Create a payment for an order and charge through a payment provider", "Record every money movement in a double-entry ledger", "Support refunds and partial refunds", "Receive provider webhooks and update payment state", "Reconcile internal records with provider settlement files"],
        nonFunctional: ["A retried request never charges twice", "The ledger is append-only and always balances: debits equal credits", "No payment is lost if a service crashes mid-flow", "Correctness beats latency: a payment may take a few seconds"]
      },
      estimate: {
        assumptions: ["10 million payments per day, peak 10× the average", "4 ledger entries per payment (for example authorization and capture, two sides each)", "100 bytes per ledger entry, kept 7 years", "Idempotency records of 200 bytes kept 24 hours"],
        formulas: [
          { label: "Payments per second", expr: "10M ÷ 86,400 s", result: "≈ 116/s average (peak 10×: ≈ 1,160/s)" },
          { label: "Ledger writes per day", expr: "10M × 4 entries", result: "40M rows per day" },
          { label: "Ledger storage", expr: "40M × 100 B × 365 days × 7 years", result: "≈ 10 TB" },
          { label: "Idempotency store", expr: "10M × 200 B", result: "≈ 2 GB for 24 hours" }
        ]
      },
      stack: {
        picks: { client: "client-partner", realtime: "rt-short-polling", idp: "auth0", lb: "alb", middle: "direct-to-service", compute: "ecs-fargate", arch: "microservices", state: "stateless", queue: "sqs", cache: "no-cache", db: "aurora-postgres", pooling: "rds-proxy", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "Money needs ACID transactions and constraints, so Aurora PostgreSQL stores payments, idempotency keys and the double-entry ledger in one database where a single transaction can update state, write ledger entries and add an outbox row. Fargate services stay stateless, and RDS Proxy limits connections during peaks. The outbox publisher sends events to SQS, which drives provider calls, webhooks and reconciliation. A single-writer, multi-AZ database avoids the conflicts of multi-writer setups. There is no cache: stale reads on money are not worth the speed."
      },
      blocks: [
        { id: "idempotency-keys", why: "Clients send a key with each charge; the server stores key and result and replays the stored answer on a retry, so one intent means one charge." },
        { id: "saga", why: "A payment crosses your database and an external provider, which cannot share a transaction; the saga defines each step and its compensation (void, refund)." },
        { id: "transactional-outbox", why: "State change and 'payment succeeded' event are written in one transaction, so a crash can never leave one without the other." },
        { id: "replication", why: "A synchronous multi-AZ storage layer means an acknowledged ledger write survives losing a node." },
        { id: "cap-pacelc", why: "For money you choose consistency over availability in a partition: a request may fail and be retried, but the ledger must never disagree with itself." },
        { id: "retries-backoff", why: "Provider calls time out; retries with backoff and jitter, always with the same idempotency key, recover without a retry storm or a double charge." }
      ],
      tradeoffs: [
        { a: "Synchronous provider call", b: "Asynchronous with webhook", pickA: "For simple flows where the caller can wait a few seconds for the result.", pickB: "When provider latency varies or 3-D Secure may need user action; return 'pending' and finish on the webhook." },
        { a: "Single ledger table", b: "Separate ledger per service", pickA: "When one team owns money movement and you want one place that always balances.", pickB: "When services own their own balances; then reconcile between them and accept eventual consistency." },
        { a: "Retry on timeout", b: "Query provider status first", pickA: "Only with the same idempotency key at the provider, so the retry cannot create a second charge.", pickB: "When the provider has no idempotency support: look up the charge by your reference before sending again." }
      ],
      breaks: [
        { title: "Duplicate charges", detail: "A client or load balancer retries after a timeout, and without a safeguard the provider charges the card twice.", mitigation: "Require an idempotency key on every create, store it with a unique constraint before calling the provider, and pass it to the provider too." },
        { title: "Exactly-once is a myth", detail: "Networks make delivery at-least-once or at-most-once; a crash between charging and recording leaves your state wrong.", mitigation: "Design for at-least-once with idempotent handlers: record intent first, use the outbox, and run reconciliation against provider settlement reports to catch and repair mismatches." },
        { title: "Webhooks arrive late, twice or out of order", detail: "Providers retry webhooks, and a 'refunded' event can arrive before 'captured'.", mitigation: "Verify signatures, dedupe by provider event ID, and apply events through a state machine that ignores impossible or stale transitions." }
      ],
      ladder: [
        { users: "1K", changes: ["One service, one PostgreSQL database, synchronous provider call", "Idempotency key table from the start"] },
        { users: "1M", changes: ["Outbox plus queue workers for provider calls and webhooks", "Double-entry ledger with a daily balance check", "Nightly reconciliation against settlement files"] },
        { users: "100M", changes: ["Ledger and payments partitioned by merchant or account across database clusters", "Multiple payment providers with routing and failover", "Continuous reconciliation, fraud scoring and audit exports to S3"] }
      ]
    },

    "q-leaderboard": {
      id: "q-leaderboard", title: "Design a leaderboard",
      prompt: "Rank millions of players by score in real time, show the top 100 and any player's own rank, and keep up as scores change constantly.",
      requirements: {
        functional: ["Submit or update a player's score", "Show the top 100 players", "Show a player's rank and the players just above and below them", "Support separate boards per game, region and season", "Reset a board at the end of a season"],
        nonFunctional: ["Rank queries return in under 50 ms", "Score updates appear on the board within a second", "Sustain thousands of score updates per second", "Scores are durable even if the in-memory ranking is lost"]
      },
      estimate: {
        assumptions: ["20 million daily players", "10 score submissions per player per day, peak 5× average", "About 100 bytes of memory per ranked player", "One global board of 20 million players"],
        formulas: [
          { label: "Score updates per second", expr: "20M × 10 ÷ 86,400 s", result: "≈ 2,300/s average (peak 5×: ≈ 11,600/s)" },
          { label: "Board memory", expr: "20M × 100 B", result: "≈ 2 GB per global board" },
          { label: "Rank lookup cost", expr: "log₂(20M)", result: "≈ 24 steps in the sorted set's skip list, so microseconds" }
        ]
      },
      stack: {
        picks: { client: "client-mobile", realtime: "rt-short-polling", idp: "cognito", lb: "alb", middle: "bff", compute: "ecs-fargate", arch: "microservices", state: "stateless", queue: "kinesis", cache: "elasticache-valkey", db: "dynamodb", pooling: "no-pooler", ha: "ha-multi-az" },
        on: ["cloudfront", "waf"], off: ["dataloader"],
        why: "A sorted set in ElastiCache for Valkey (or Redis OSS) is built for this: ZADD updates a score and ZRANGE with REV (the older ZREVRANGE) reads the top N in logarithmic time, so ranking costs microseconds. Score events flow through Kinesis, so ranking updates are batched and durable, and DynamoDB keeps each player's authoritative score for rebuilding a board. Fargate hosts a stateless API, and a backend-for-frontend assembles the top 100 plus the player's neighbors into one mobile response. Replicas keep the board available when a node fails."
      },
      blocks: [
        { id: "sharding", why: "One sorted set lives on one shard; split by game, region and season so each board fits a node and write load spreads across shards." },
        { id: "hot-keys", why: "A single global board is one key that every update and read touches; cache the top 100 for a second and shard the board by score range or player bucket when it gets hot." },
        { id: "consistent-hashing", why: "Valkey cluster maps board keys to hash slots, so adding a shard moves only some boards instead of reshuffling all of them." },
        { id: "backpressure", why: "A tournament finale floods score events; the stream buffers them and a consumer applies ZADD in batches." },
        { id: "replication", why: "Replicas hold a copy of each board so a failover keeps ranks available, with a rebuild from DynamoDB as the last resort." }
      ],
      tradeoffs: [
        { a: "Exact rank from a sorted set", b: "Approximate rank from buckets", pickA: "Up to tens of millions of players per board: ZRANK is exact and fast, and memory is affordable.", pickB: "At hundreds of millions of players, or for casual boards, where 'top 5%' is good enough and score histograms are far cheaper." },
        { a: "Update the board on every score", b: "Batch updates every second", pickA: "When players expect to see their rank change instantly after a game.", pickB: "When write volume is high; batching and keeping only the best score per player cuts commands by an order of magnitude." },
        { a: "In-memory board as source of truth", b: "Database as truth, memory as view", pickA: "Only for disposable boards, such as a one-day event.", pickB: "For anything players care about: write scores to DynamoDB too, and treat the Valkey board as a rebuildable read model." }
      ],
      breaks: [
        { title: "One huge sorted set", detail: "A single global board lives on one node, so its write rate and memory are capped by that node and a failover rebuild is slow.", mitigation: "Shard boards by game, region and season, serve the global view by merging each shard's top N, and keep replicas plus a periodic snapshot." },
        { title: "Losing the in-memory board", detail: "A cache cluster failure without persistence loses every rank.", mitigation: "Keep authoritative scores in DynamoDB, replay from the Kinesis stream or a table scan to rebuild, and enable Multi-AZ with automatic failover." },
        { title: "Ties and cheating", detail: "Many players share a score, and a forged submission can reach rank 1.", mitigation: "Break ties by earliest achieved time (encode it in the score), validate scores server-side, and rate-limit submissions per player." }
      ],
      ladder: [
        { users: "1K", changes: ["A database ORDER BY score DESC LIMIT 100 query is fine", "Rank by counting players with a higher score"] },
        { users: "1M", changes: ["Valkey sorted set per board with ZADD and ranged reads", "Authoritative scores in DynamoDB, a replica for failover", "Cache the top 100 for a second"] },
        { users: "100M", changes: ["Boards sharded by game, region and season across a Valkey cluster", "Approximate ranks (percentiles) for very large populations", "Batched score ingestion through Kinesis and per-Region boards merged for global views"] }
      ]
    }
  });
})(window.CATALOG);
