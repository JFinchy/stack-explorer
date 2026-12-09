/* Content: system design building blocks (kind pattern). */
(function (C) {
  "use strict";
  C.addNodes({
    "rate-limiting": {
      id: "rate-limiting", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Rate limiting", short: "Rate limiting", icon: "🚦",
      plainEnglish: "A rule that caps how many requests one caller can make in a window of time, and rejects the extra ones. Token bucket and sliding window are the two common ways to count.",
      whyItExists: "One buggy client, scraper or attacker can use all your capacity and starve everyone else. A limit keeps the cost of any single caller bounded and protects the database behind your API.",
      analogy: "A turnstile at a stadium that lets people in at a steady pace: a short burst can pass if the queue has built up, but nobody gets through faster than the gate allows over time.",
      connects: { from: ["cloudfront", "waf", "api-gateway"], to: ["elasticache-valkey", "backpressure", "ecs-fargate", "lambda"] },
      config: {
        format: "code", lang: "lua", title: "Token bucket check as a Valkey Lua script",
        value: "-- KEYS[1] = bucket key, ARGV = capacity, refill_per_sec, now_ms, cost\nlocal cap    = tonumber(ARGV[1])\nlocal rate   = tonumber(ARGV[2])\nlocal now    = tonumber(ARGV[3])\nlocal cost   = tonumber(ARGV[4])\n\nlocal b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')\nlocal tokens = tonumber(b[1]) or cap\nlocal ts     = tonumber(b[2]) or now\n\ntokens = math.min(cap, tokens + (now - ts) / 1000 * rate)\nlocal allowed = 0\nif tokens >= cost then\n  tokens = tokens - cost\n  allowed = 1\nend\n\nredis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)\nredis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000) * 2)\nreturn { allowed, math.floor(tokens) }"
      },
      gotchas: [
        "Rejected requests should get 429 Too Many Requests with a Retry-After header, and ideally RateLimit headers showing the limit and what is left, so well-behaved clients can slow down on their own.",
        "Check-then-update from the app is a race: two servers read the same count and both let the request through. Do the check and the update in one atomic step, such as a Lua script.",
        "A fixed window counter lets a caller send a full quota at the end of one window and a full quota at the start of the next. A sliding window (a log of timestamps, or a weighted counter) smooths that out; the log is exact but uses more memory.",
        "Pick the key carefully. Limiting by IP punishes everyone behind one office NAT; limiting by API key or user id is fairer but only works after authentication.",
        "Decide what happens when the limiter store is down. Failing open keeps the site up but unprotected; failing closed protects the backend but returns 503 to everyone."
      ],
      gcp: { name: "Cloud Armor and Apigee", note: "Cloud Armor has rate-limiting rules at the load balancer and Apigee has quota and spike-arrest policies; the token bucket in the app with Memorystore works the same way as with Valkey on AWS." },
    },

    "idempotency-keys": {
      id: "idempotency-keys", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Idempotency keys", short: "Idempotency", icon: "🔑",
      plainEnglish: "A unique token the client attaches to a request so the server can recognize a retry and return the first result instead of doing the work twice. It makes a risky action, such as charging a card, safe to repeat.",
      whyItExists: "Networks drop replies. When a client times out it cannot tell whether the server did the work, so it retries, and without a key the retry creates a second charge, order or email.",
      analogy: "A numbered ticket at a deli counter: if you hand the same ticket over again, they point at the order they already made for you instead of making a second sandwich.",
      connects: { from: ["api-gateway", "ecs-fargate", "lambda"], to: ["dynamodb", "aurora-postgres", "transactional-outbox", "sqs"] },
      config: {
        format: "code", lang: "ts", title: "Claim the key with a DynamoDB conditional put (AWS SDK v3)",
        value: "import { DynamoDBClient, PutItemCommand } from \"@aws-sdk/client-dynamodb\";\n\nconst ddb = new DynamoDBClient({});\n\nexport async function claimKey(key: string, bodyHash: string) {\n  try {\n    await ddb.send(new PutItemCommand({\n      TableName: \"idempotency\",\n      Item: {\n        pk: { S: key },\n        bodyHash: { S: bodyHash },\n        status: { S: \"IN_PROGRESS\" },\n        expiresAt: { N: String(Math.floor(Date.now() / 1000) + 86400) }\n      },\n      ConditionExpression: \"attribute_not_exists(pk)\"\n    }));\n    return \"claimed\";\n  } catch (e: any) {\n    if (e.name === \"ConditionalCheckFailedException\") return \"exists\";\n    throw e;\n  }\n}\n// On \"exists\": read the item. If bodyHash differs, return 422.\n// If status is IN_PROGRESS, return 409. If COMPLETED, return the stored response."
      },
      gotchas: [
        "If the same key arrives with a different body, reject it with 422 Unprocessable Content (some APIs use 400 or 409); never silently run the new body or return the old result.",
        "If the same key arrives while the first request is still running, return 409 Conflict with a Retry-After header rather than starting a second run.",
        "Claim the key and do the work atomically, or crash recovery fails: a server that dies after claiming leaves the key stuck in IN_PROGRESS. Use a lease timeout, or store the key in the same database transaction as the side effect.",
        "Keys must expire. DynamoDB TTL deletion is not instant, so check expiresAt yourself when reading, and keep keys long enough to cover your clients' longest retry window.",
        "The key makes your handler safe to retry, but downstream calls (a payment provider, an email) need their own key or they can still run twice."
      ],
      gcp: { name: "Firestore or Spanner", note: "The pattern is identical; on Google Cloud you would claim the key with a Firestore create (which fails if the document exists) or a Spanner transaction, with TTL policies for expiry." }
    },

    "sharding": {
      id: "sharding", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Sharding and partitioning", short: "Sharding", icon: "🧩",
      plainEnglish: "Splitting one big dataset across several machines by a key, so each machine holds and serves only a slice. You can split by key ranges or by a hash of the key.",
      whyItExists: "One machine eventually runs out of disk, memory or write throughput, and a bigger machine only delays that. Splitting the data lets capacity grow by adding machines.",
      analogy: "A library that stops keeping every book on one shelf and instead puts surnames A to F in one room, G to M in the next: each librarian handles one room.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "consistent-hashing"], to: ["dynamodb", "aurora-postgres", "hot-keys", "replication"] },
      config: {
        format: "yaml", title: "Choosing a partition key (illustrative DynamoDB table design)",
        value: {
          table: "Messages",
          partitionKey: "conversationId",
          sortKey: "sentAt",
          why: "One conversation is read together and in time order, and writes spread across millions of conversations.",
          avoid: ["createdDate as the partition key (all of today's writes hit one partition)", "country (a few huge values)"],
          partitioning: { range: "good for range scans, risks hot ranges", hash: "spreads load evenly, no cheap range scans" }
        }
      },
      gotchas: [
        "Range partitioning keeps neighbors together and supports range scans, but sequential keys such as timestamps or auto-increment ids send every new write to the last partition. Hash partitioning spreads writes but makes range queries fan out to every shard.",
        "A bad partition key creates a hot partition: one shard is saturated while others sit idle. On DynamoDB that shows up as ProvisionedThroughputExceededException or throttling, even though the table total looks fine.",
        "Queries that do not include the partition key must ask every shard (scatter-gather) and are as slow as the slowest shard.",
        "Cross-shard joins and transactions are hard or impossible. Choose a key so the operations you do most stay inside one shard.",
        "Resharding is painful: moving data while serving traffic needs dual writes or a careful migration. Hash with consistent hashing, or pick many more logical shards than machines, so you can move whole shards instead of re-splitting rows."
      ],
      gcp: { name: "Spanner, Bigtable and Firestore", note: "Spanner splits tables into key ranges and rebalances them for you, and Bigtable does similar tablet splitting; on AWS, DynamoDB also splits partitions automatically, while Aurora PostgreSQL needs you to shard in the application or use a sharding layer." }
    },

    "consistent-hashing": {
      id: "consistent-hashing", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Consistent hashing", short: "Consist. hash", icon: "💍",
      plainEnglish: "A way to assign keys to servers so that adding or removing a server moves only a small share of keys. Servers and keys are placed on a circle, and each key belongs to the next server clockwise.",
      whyItExists: "With simple modulo hashing (hash mod N), changing N remaps almost every key, so a cache loses nearly all its contents when you add one server. A ring moves only about 1/N of the keys.",
      analogy: "Diners seated around a circular table with dishes passed clockwise: when one diner leaves, only the dishes that were heading to them go to the next person, and everyone else keeps theirs.",
      connects: { from: ["sharding", "cache-stampede"], to: ["elasticache-valkey", "dynamodb", "ecs-fargate", "hot-keys"] },
      config: {
        format: "code", lang: "ts", title: "A hash ring with virtual nodes (Node.js)",
        value: "import { createHash } from \"node:crypto\";\n\nconst h = (s: string) =>\n  createHash(\"md5\").update(s).digest().readUInt32BE(0);\n\nexport class Ring {\n  private points: { pos: number; node: string }[] = [];\n  constructor(nodes: string[], private vnodes = 100) {\n    nodes.forEach((n) => this.add(n));\n  }\n  add(node: string) {\n    for (let i = 0; i < this.vnodes; i++)\n      this.points.push({ pos: h(`${node}#${i}`), node });\n    this.points.sort((a, b) => a.pos - b.pos);\n  }\n  remove(node: string) {\n    this.points = this.points.filter((p) => p.node !== node);\n  }\n  get(key: string): string {\n    const pos = h(key);\n    const p = this.points.find((x) => x.pos >= pos) ?? this.points[0];\n    return p.node;\n  }\n}"
      },
      gotchas: [
        "With one point per server, the arcs are uneven and one server can own far more keys than another. Give each server many virtual nodes (often 100 or more) to even out the load.",
        "A ring balances keys, not traffic. One very popular key still overloads whichever server owns it; see hot keys.",
        "When a server leaves, its keys go to the next one on the ring, which can then overload and fail in turn (a cascade). Virtual nodes spread the load across many neighbors to soften this.",
        "Clients must agree on the ring. If two clients have different server lists, they read and write the same key on different servers and you get cache misses or stale data.",
        "Moved keys are still lost misses for a cache: adding a node means roughly 1/N of lookups miss at once, which can cause a stampede on the database."
      ],
      gcp: { name: "Same technique (library or managed store)", note: "Bigtable, Spanner and Memorystore cluster mode manage placement for you; Valkey/Redis OSS cluster mode (ElastiCache and Memorystore) uses 16,384 fixed hash slots rather than a ring, Memcached relies on client-side hashing, and Amazon DynamoDB uses a hash of the partition key internally." },
    },

    "replication": {
      id: "replication", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Replication (leader-follower, quorum)", short: "Replication", icon: "🪞",
      plainEnglish: "Keeping copies of the same data on several machines so a failure does not lose it and reads can be spread out. Either one leader accepts writes and followers copy it, or several nodes vote on each read and write.",
      whyItExists: "A single copy is a single point of failure and a single point of read load. Copies give you durability, failover and read scaling, at the cost of keeping them in step.",
      analogy: "A class where one student takes the official notes and the others copy them: copies are a little behind, and if the note-taker is absent the class has to agree on a new one.",
      connects: { from: ["sharding", "cap-pacelc"], to: ["aurora-postgres", "dynamodb", "elasticache-valkey", "ha-multi-region", "rds-proxy"] },
      config: {
        format: "yaml", title: "Quorum settings for a leaderless store (illustrative)",
        value: {
          replicationFactor: 3,
          write: { W: 2, meaning: "a write succeeds once 2 of 3 replicas acknowledge" },
          read: { R: 2, meaning: "a read asks 2 of 3 replicas and takes the newest version" },
          rule: "W + R > N (2 + 2 > 3), so every read overlaps at least one replica with the latest write",
          trade: { "W=3,R=1": "slow writes, fast reads, writes fail if any replica is down", "W=1,R=1": "fast but reads can be stale" }
        }
      },
      gotchas: [
        "With asynchronous replication a follower lags behind the leader. A user who writes and then reads from a replica may not see their own change (read-your-writes). Read from the leader after a write, or pin that user to the leader for a short time.",
        "Synchronous replication avoids lag but a slow or dead follower blocks writes, so most systems make only one follower synchronous or use a quorum.",
        "If the leader fails and followers have not received its last writes, failover loses those writes. If the old leader comes back and still thinks it is leader (split brain), two nodes accept conflicting writes; use fencing or a consensus-based election.",
        "W + R > N guarantees overlap, not linearizability: concurrent writes, sloppy quorums and clock-based conflict resolution can still return stale or lost-update results.",
        "Replica lag is a metric to alarm on. On Aurora, a reader that falls behind returns old data, and on Aurora Global Database the cross-Region lag is typically about a second but is not zero."
      ],
      gcp: { name: "Cloud SQL, AlloyDB and Spanner", note: "Cloud SQL and AlloyDB use leader-follower read replicas like Aurora; Spanner replicates synchronously with Paxos-based voting across zones or Regions, which makes cross-Region writes slower but consistent." }
    },

    "cache-stampede": {
      id: "cache-stampede", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Cache stampede", short: "Stampede", icon: "🐂",
      plainEnglish: "When a popular cached value expires and many requests miss at the same moment, all of them go to the database to rebuild it. The sudden burst can overload the database, which is also called a thundering herd.",
      whyItExists: "A cache hides the database from most traffic, so the database is sized for the misses. When many keys or one hot key expire together, that sizing is wrong for a few seconds, and a slow rebuild makes the pile-up worse.",
      analogy: "A shop opens its doors after a sale announcement and everyone rushes the one till at once, instead of arriving a few at a time.",
      connects: { from: ["cache-aside", "hot-keys"], to: ["elasticache-valkey", "dax", "aurora-postgres", "dynamodb", "circuit-breaker"] },
      config: {
        format: "code", lang: "ts", title: "Single-flight lock plus jittered TTL (Valkey client)",
        value: "async function getProduct(id: string) {\n  const key = `product:${id}`;\n  const hit = await cache.get(key);\n  if (hit) return JSON.parse(hit);\n\n  // Only one caller wins the lock and rebuilds; others wait briefly.\n  const gotLock = await cache.set(`lock:${key}`, \"1\", { NX: true, PX: 5000 });\n  if (!gotLock) {\n    await sleep(50 + Math.random() * 50);\n    return getProduct(id); // retry; usually a hit by now\n  }\n  try {\n    const row = await db.loadProduct(id);\n    const ttl = 300 + Math.floor(Math.random() * 60); // jitter\n    await cache.set(key, JSON.stringify(row), { EX: ttl });\n    return row;\n  } finally {\n    await cache.del(`lock:${key}`);\n  }\n}"
      },
      gotchas: [
        "Give every lock a short expiry. If the process that holds it crashes, a lock with no TTL blocks the key forever and every caller times out.",
        "Waiters that retry in a tight loop recreate the stampede against the cache. Use a short randomized sleep, and cap the number of retries.",
        "Giving every key the same TTL makes them expire together (a stampede across many keys). Add random jitter, such as plus or minus 10 percent.",
        "Serving stale data while one request refreshes in the background (stale-while-revalidate) keeps latency low, but only suits data that can be a little old.",
        "If the rebuild is slow, the database can still return timeouts or 503 under the extra load. Add a circuit breaker and early refresh before the TTL runs out."
      ],
      gcp: { name: "Same pattern (Memorystore or in-app)", note: "The fixes are the same on Memorystore; there is no managed single-flight feature, so you build it in the app or use a library, and Cloud CDN can serve stale content while revalidating at the edge." }
    },

    "hot-keys": {
      id: "hot-keys", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Hot keys", short: "Hot keys", icon: "🔥",
      plainEnglish: "A single key, such as a celebrity's profile or a viral link, that gets far more traffic than the others and overloads the one server or partition that owns it. Adding more machines does not help because they all route the same key to the same place.",
      whyItExists: "Sharding assumes load spreads evenly across keys. Real traffic follows a power law, so a few keys carry a large share and the shard that owns them becomes the bottleneck.",
      analogy: "A supermarket with ten tills where everyone wants the one cashier who sells lottery tickets: the other nine tills are idle while that queue grows.",
      connects: { from: ["sharding", "consistent-hashing", "cache-stampede"], to: ["dynamodb", "elasticache-valkey", "dax", "cloudfront", "cache-aside"] },
      config: {
        format: "code", lang: "ts", title: "Write sharding a hot counter with key suffixes (DynamoDB)",
        value: "const SHARDS = 10;\n\n// Spread writes over 10 items instead of one.\nexport async function incrementViews(postId: string) {\n  const suffix = Math.floor(Math.random() * SHARDS);\n  await ddb.send(new UpdateItemCommand({\n    TableName: \"Views\",\n    Key: { pk: { S: `${postId}#${suffix}` } },\n    UpdateExpression: \"ADD #c :one\",\n    ExpressionAttributeNames: { \"#c\": \"count\" },\n    ExpressionAttributeValues: { \":one\": { N: \"1\" } }\n  }));\n}\n\n// Reading means summing all suffixes (or run a periodic roll-up).\nexport async function readViews(postId: string) {\n  const parts = await Promise.all(\n    [...Array(SHARDS).keys()].map((i) => getCount(`${postId}#${i}`))\n  );\n  return parts.reduce((a, b) => a + b, 0);\n}"
      },
      gotchas: [
        "On DynamoDB a hot partition returns ProvisionedThroughputExceededException (HTTP 400) or throttling even when the table's total capacity looks unused. Adaptive capacity helps with moderate skew but there is still a per-partition limit.",
        "For read-heavy hot keys the cheapest fix is caching in layers: a short in-process cache in each server, then the shared cache, then the edge (CloudFront), so most reads never reach the shard.",
        "Splitting a key with suffixes spreads writes but makes reads fan out and sum the pieces, so use it for counters and append-only data, not for values you need to read atomically.",
        "A single Valkey node can only serve a limited number of operations per second; one hot key cannot be split by cluster mode, because it lives in exactly one slot. Add replicas for reads or copy the key under several names.",
        "You cannot always predict hot keys. Monitor per-key or per-partition request counts (for example CloudWatch Contributor Insights) so you notice before users do."
      ],
      gcp: { name: "Same patterns", note: "Bigtable has a Key Visualizer that shows hotspots by row key, which is more direct than the per-key metrics you assemble on DynamoDB; the fixes (local cache, key splitting, edge caching) are the same." }
    },

    "transactional-outbox": {
      id: "transactional-outbox", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Transactional outbox", short: "Outbox", icon: "📤",
      plainEnglish: "Instead of saving to your database and then sending a message in two separate steps, you save the data and the message together in one database transaction. A separate process later reads the saved messages and sends them.",
      whyItExists: "Writing to a database and publishing to a queue are two systems and cannot share one transaction (the dual-write problem). If the app crashes between them, you get a saved order that nobody hears about, or an event for an order that was never saved.",
      analogy: "Putting a letter in your out-tray in the same motion as filing the receipt, so a clerk who walks by later is guaranteed to post every letter whose receipt exists.",
      connects: { from: ["ecs-fargate", "lambda", "idempotency-keys"], to: ["aurora-postgres", "dynamodb", "sqs", "sns", "eventbridge", "kinesis", "saga", "cqrs"] },
      config: {
        format: "code", lang: "sql", title: "Business row and outbox row in one transaction (PostgreSQL)",
        value: "BEGIN;\n\nINSERT INTO orders (id, customer_id, total_cents, status)\nVALUES ('ord_123', 'cus_42', 4999, 'PLACED');\n\nINSERT INTO outbox (id, aggregate_id, type, payload, created_at, published_at)\nVALUES (\n  gen_random_uuid(), 'ord_123', 'OrderPlaced',\n  '{\"orderId\":\"ord_123\",\"totalCents\":4999}', now(), NULL\n);\n\nCOMMIT;\n\n-- Relay (poller): publish, then mark as sent. Several relays can run safely.\nSELECT * FROM outbox\nWHERE published_at IS NULL\nORDER BY created_at\nLIMIT 100\nFOR UPDATE SKIP LOCKED;"
      },
      gotchas: [
        "The relay publishes first and marks the row sent second, so a crash in between sends the event twice. Delivery is at-least-once, and consumers must be idempotent (dedupe on the event id).",
        "A polling relay adds latency equal to the poll interval and extra load on the database. Change data capture (for example on Aurora with a CDC tool, or DynamoDB Streams) reads the log instead and is faster.",
        "Ordering holds only within what you enforce: publish in outbox order per aggregate, and be aware that a parallel relay or an SQS standard queue can reorder events. Use FIFO queues with a message group id when order matters.",
        "Old outbox rows pile up. Delete or archive published rows, or the table grows and the poller query slows down.",
        "If the broker is unavailable the outbox just grows, which is the point, but alarm on the age of the oldest unpublished row so you notice a stuck relay."
      ],
      gcp: { name: "Same pattern (Pub/Sub, Datastream)", note: "Google Cloud has no built-in outbox; you write the table yourself and publish to Pub/Sub with a poller or a CDC tool such as Datastream, and Spanner change streams play the role of DynamoDB Streams." }
    },

    "saga": {
      id: "saga", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Saga", short: "Saga", icon: "📜",
      plainEnglish: "A way to run a business process that spans several services as a series of small local transactions. If a step fails, you run compensating actions that undo the steps already done.",
      whyItExists: "Each service owns its own database, so one big ACID transaction across them is not available. A saga gets you a consistent end result without locking several databases.",
      analogy: "Booking a trip with a flight, a hotel and a car: if the car is unavailable you cancel the hotel and flight rather than being able to roll back time.",
      connects: { from: ["transactional-outbox", "idempotency-keys"], to: ["sqs", "sns", "eventbridge", "lambda", "dynamodb", "dlq"] },
      config: {
        format: "json", title: "Orchestrated saga as a Step Functions state machine (shortened)",
        value: {
          Comment: "Place order: reserve stock, charge payment, with compensation",
          StartAt: "ReserveStock",
          States: {
            ReserveStock: { Type: "Task", Resource: "arn:aws:states:::lambda:invoke", Parameters: { FunctionName: "reserve-stock", "Payload.$": "$" }, Next: "ChargePayment", Catch: [{ ErrorEquals: ["States.ALL"], Next: "OrderFailed" }] },
            ChargePayment: { Type: "Task", Resource: "arn:aws:states:::lambda:invoke", Parameters: { FunctionName: "charge-payment", "Payload.$": "$" }, Next: "OrderConfirmed", Catch: [{ ErrorEquals: ["States.ALL"], Next: "ReleaseStock" }] },
            ReleaseStock: { Type: "Task", Resource: "arn:aws:states:::lambda:invoke", Parameters: { FunctionName: "release-stock", "Payload.$": "$" }, Next: "OrderFailed" },
            OrderConfirmed: { Type: "Succeed" },
            OrderFailed: { Type: "Fail", Error: "OrderFailed", Cause: "A step failed and earlier steps were compensated" }
          }
        }
      },
      gotchas: [
        "There is no isolation between steps. Other requests can see the half-finished state (stock reserved but not yet paid), so design for it, for example with a PENDING status.",
        "Compensating actions must be idempotent and must themselves be retried until they succeed; a failed refund is a real problem, not a log line. Send stuck ones to a dead-letter queue and alarm.",
        "Some actions cannot be undone (an email sent, a package shipped). Order the steps so the irreversible one comes last, or compensate with a new action such as an apology and a refund.",
        "Orchestration (a central coordinator such as Step Functions) is easier to follow and debug; choreography (services react to each other's events) has no single owner and can turn into a hard-to-trace tangle of event chains.",
        "Each step may be delivered more than once, so a duplicate can charge twice unless the step uses an idempotency key."
      ],
      gcp: { name: "Workflows", note: "Google Cloud Workflows is the orchestration equivalent of Step Functions; choreography uses Pub/Sub or Eventarc, and the compensation logic is still yours to write on either cloud." }
    },

    "cqrs": {
      id: "cqrs", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "CQRS", short: "CQRS", icon: "↔️",
      plainEnglish: "Command Query Responsibility Segregation means using one model to handle writes and a separate model, often a separate database, to answer reads. The read side is built from the changes the write side makes.",
      whyItExists: "Writes want normalized, strictly validated data, while reads want denormalized shapes tuned to each screen. One schema serving both compromises each; splitting them lets each scale and evolve on its own.",
      analogy: "A restaurant kitchen takes orders on tickets in one format, while the menu board out front is a different, simplified view built from what the kitchen can currently make.",
      connects: { from: ["transactional-outbox", "fan-out"], to: ["dynamodb", "aurora-postgres", "elasticache-valkey", "kinesis", "sqs", "lambda"] },
      config: {
        format: "yaml", title: "Read model fed from a DynamoDB stream (illustrative)",
        value: {
          writeSide: { store: "DynamoDB table Orders", validates: "business rules, one item per order" },
          stream: { source: "DynamoDB Streams", viewType: "NEW_IMAGE", consumer: "Lambda, batch size 100, retries then DLQ" },
          readModels: [
            { name: "OrdersByCustomer", store: "DynamoDB table with customerId key", serves: "order history page" },
            { name: "SalesDashboard", store: "Aurora PostgreSQL summary table", serves: "reports" }
          ],
          consistency: "eventual: the read model usually trails the write side by well under a second but can lag longer under load"
        }
      },
      gotchas: [
        "The read side is eventually consistent. A user who submits a form and lands on a list page may not see their own item yet; show the new item optimistically or read from the write side right after a write.",
        "The projector can fall behind or fail. Handle retries, dedupe by event id, and alarm on lag (for example the Lambda iterator age on a stream), or the read model quietly drifts.",
        "Read models can be rebuilt by replaying events or a table scan, so keep a way to do that; without one a projector bug means permanently wrong data.",
        "CQRS adds moving parts. For a simple CRUD app a read replica and a few indexes is enough, so use it only when reads and writes truly diverge.",
        "A lost or out-of-order update to the read model can show an older value after a newer one; carry a version number and ignore older versions."
      ],
      gcp: { name: "Same pattern (Firestore, Bigtable, BigQuery)", note: "Spanner change streams or Firestore triggers feed read models the way DynamoDB Streams does, with BigQuery commonly used as the analytical read side." }
    },

    "cap-pacelc": {
      id: "cap-pacelc", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "CAP and PACELC", short: "CAP/PACELC", icon: "⚖️",
      plainEnglish: "A way to reason about what a replicated database gives up. When the network splits, you can stay available or stay consistent, not both. When there is no split, you still choose between faster answers and always-fresh data.",
      whyItExists: "Copies of data on different machines cannot always talk to each other. Knowing the trade-off up front stops you assuming a database is both always up and always up to date.",
      analogy: "Two bank branches whose phone line is cut: either they refuse to serve you until it is fixed (consistent) or they serve you from their own ledger and sort out any overdrafts later (available).",
      connects: { from: ["replication"], to: ["dynamodb", "aurora-postgres", "ha-multi-region", "elasticache-valkey"] },
      config: {
        format: "yaml", title: "Where common AWS stores sit (simplified)",
        value: {
          partition: { choice: "A or C", question: "when replicas cannot talk to each other, do you keep answering or refuse?" },
          elseNormal: { choice: "L or C", question: "when all is healthy, do you answer fast from one replica or wait for agreement?" },
          examples: {
            "DynamoDB default read": "eventually consistent, lower latency, may return stale data",
            "DynamoDB ConsistentRead": "strongly consistent from the leader, higher latency, fails if the leader is unreachable",
            "Aurora Global Database": "secondary Region reads are asynchronous and can lag; writes go to the primary Region",
            "Cloud Spanner (GCP)": "consistent reads and writes with synchronous replication, paying in write latency"
          }
        }
      },
      gotchas: [
        "CAP is not pick any 2 of 3 all the time. Partitions are not optional in a distributed system, so the real choice only appears during a partition; the rest of the time you can have both consistency and availability.",
        "PACELC adds the everyday trade: even with no partition, waiting for more replicas to agree costs latency. This is the choice you actually feel every request.",
        "A store is not simply CP or AP; the setting is often per operation. In DynamoDB you choose a strongly consistent read per request, and a strongly consistent read can return a 5xx error if it cannot reach the leader.",
        "Consistent in CAP means linearizability, which is not the same as the C in ACID. Mixing the two causes confused design discussions.",
        "Eventually consistent reads can return stale data, so a read right after a write can miss it, which looks like a lost update to a user."
      ],
      gcp: { name: "Spanner", note: "Spanner is the usual example of paying latency for strong consistency across Regions, using synchronous replication and TrueTime; on AWS, Aurora DSQL also offers strongly consistent multi-Region writes." },
    },

    "fan-out": {
      id: "fan-out", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Fan-out on write vs on read", short: "Fan-out", icon: "📣",
      plainEnglish: "When someone posts, you can copy the post into every follower's feed right away (fan-out on write) or leave it in one place and gather it when a follower opens their feed (fan-out on read). Real systems often mix the two.",
      whyItExists: "A feed has to be fast to read and cheap to write, and those pull against each other. Pre-building feeds makes reads cheap but writes costly, and the cost grows with follower count.",
      analogy: "A newspaper either delivers a copy to every doorstep each morning (on write) or leaves a stack at the shop for readers to pick up (on read); a magazine with a million subscribers gets handled differently from a village newsletter.",
      connects: { from: ["cqrs", "backpressure"], to: ["sqs", "sns", "dynamodb", "elasticache-valkey", "kinesis", "lambda"] },
      config: {
        format: "code", lang: "ts", title: "Hybrid fan-out (push for normal users, pull for celebrities)",
        value: "const CELEBRITY_THRESHOLD = 100_000;\n\nasync function onPostCreated(post: Post) {\n  const author = await users.get(post.authorId);\n\n  if (author.followerCount < CELEBRITY_THRESHOLD) {\n    // Fan-out on write: queue one job per batch of followers.\n    for await (const batch of followers.pages(author.id, 500)) {\n      await sqs.sendMessage({\n        QueueUrl: FEED_QUEUE,\n        MessageBody: JSON.stringify({ postId: post.id, followerIds: batch })\n      });\n    }\n  }\n  // Celebrities: do nothing here; the post is read at feed time.\n}\n\nasync function readFeed(userId: string) {\n  const pushed = await feedStore.latest(userId, 50);           // precomputed\n  const celebs = await followedCelebrities(userId);\n  const pulled = await Promise.all(celebs.map((c) => posts.latest(c, 20)));\n  return mergeByTime([...pushed, ...pulled.flat()]).slice(0, 50);\n}"
      },
      gotchas: [
        "Write fan-out cost is proportional to follower count. One post from an account with 50 million followers is 50 million writes, which floods queues and the feed store, and delays everyone else's posts.",
        "Read fan-out makes every feed open slower because it queries many authors and merges the results; cache the merged result briefly and cap how many sources you read.",
        "A hybrid needs a threshold and a merge step, and the threshold is a tunable guess. Users near the threshold can flip between modes, so use hysteresis or recompute it only occasionally.",
        "Pushed feeds duplicate data. Unfollows and deleted posts must be removed from every copy, or users see posts they should not.",
        "Fan-out workers fall behind during a spike and queue age grows. Watch SQS ApproximateAgeOfOldestMessage and apply backpressure before it reaches the retention limit."
      ],
      gcp: { name: "Same pattern (Pub/Sub, Bigtable)", note: "The design is identical on Google Cloud, with Pub/Sub for the fan-out jobs and Bigtable or Firestore for the per-user feeds; the celebrity problem is a data-shape issue, not a cloud one." }
    },

    "presigned-upload": {
      id: "presigned-upload", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Presigned direct-to-S3 uploads", short: "Presigned URL", icon: "🎟️",
      plainEnglish: "Your server creates a short-lived, signed link that lets a client upload a file straight to cloud storage, so the file bytes never pass through your servers. Your API only hands out the link and hears about the finished upload.",
      whyItExists: "Proxying big files through your API uses its bandwidth, memory and request time limits, and makes servers the bottleneck for something storage already does well. A signed URL moves that work to S3.",
      analogy: "A coat-check ticket for a specific peg: the clerk issues it, and you walk the coat to the peg yourself without the clerk carrying it.",
      connects: { from: ["api-gateway", "ecs-fargate", "lambda", "cloudfront"], to: ["s3", "sqs", "eventbridge", "lambda", "idempotency-keys"] },
      config: {
        format: "code", lang: "ts", title: "Create a presigned PUT URL (AWS SDK v3)",
        value: "import { S3Client, PutObjectCommand } from \"@aws-sdk/client-s3\";\nimport { getSignedUrl } from \"@aws-sdk/s3-request-presigner\";\n\nconst s3 = new S3Client({ region: \"us-east-1\" });\n\nexport async function createUploadUrl(userId: string, fileName: string) {\n  const key = `uploads/${userId}/${crypto.randomUUID()}-${fileName}`;\n  const url = await getSignedUrl(\n    s3,\n    new PutObjectCommand({\n      Bucket: \"example-uploads\",\n      Key: key,\n      ContentType: \"image/png\"\n    }),\n    { expiresIn: 300 } // seconds\n  );\n  return { url, key };\n}\n// The client must send the same Content-Type header it was signed with."
      },
      gotchas: [
        "S3 returns 403 Forbidden when the URL has expired, or when the request does not match what was signed, such as a different Content-Type or a missing signed header. The error message is often SignatureDoesNotMatch or Request has expired.",
        "A presigned PUT URL does not limit file size. To enforce a maximum size or content type, use a presigned POST with a policy (content-length-range condition), and validate again after upload.",
        "A URL works until it expires, for anyone who has it. Keep the lifetime short, and remember the URL stops working earlier if the credentials that signed it expire first.",
        "For large files use multipart upload with a presigned URL per part; failed uploads leave incomplete parts that you pay for until you add a lifecycle rule to abort them.",
        "Trigger processing from the S3 event (to SQS, EventBridge or Lambda) rather than trusting the client to say it finished. Events can arrive more than once, so make the handler idempotent. Browsers also need a CORS rule on the bucket."
      ],
      gcp: { name: "Signed URLs for Cloud Storage", note: "Cloud Storage signed URLs and resumable uploads work the same way; resumable upload sessions are built in, while on S3 you assemble multipart uploads yourself." }
    },

    "backpressure": {
      id: "backpressure", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Backpressure", short: "Backpressure", icon: "🚰",
      plainEnglish: "A way for a slow part of a system to tell the part feeding it to slow down, instead of letting work pile up without limit. Queues are bounded, and excess work is slowed, rejected or shed.",
      whyItExists: "If producers are faster than consumers, an unbounded buffer grows until memory runs out or every request waits so long that it is already useless. Pushing back early keeps latency and memory bounded.",
      analogy: "A sink with a drain that is slower than the tap: you turn the tap down, because an overflowing sink floods the floor.",
      connects: { from: ["rate-limiting", "fan-out"], to: ["sqs", "kinesis", "dlq", "lambda", "ecs-fargate", "circuit-breaker"] },
      config: {
        format: "yaml", title: "Scaling consumers on queue backlog (illustrative target tracking)",
        value: {
          signal: "ApproximateAgeOfOldestMessage on the SQS queue",
          alarm: { threshold: "60 seconds", meaning: "work is waiting longer than we accept" },
          scaling: { service: "ecs-fargate consumer", metric: "backlog per task (visible messages divided by running tasks)", target: 100, min: 2, max: 50 },
          shedding: { whenAtMax: "API returns 503 with Retry-After for new non-critical work", queueBound: "producers stop enqueuing when depth exceeds 100000" },
          failures: "after 5 receives, move to the dead-letter queue"
        }
      },
      gotchas: [
        "Return 429 or 503 with a Retry-After header when you shed load, so clients back off. Clients that retry immediately turn an overload into a retry storm; use exponential backoff with jitter.",
        "SQS queues are effectively unbounded, so they hide the problem rather than apply pressure. Watch ApproximateAgeOfOldestMessage and queue depth, and decide what to do before messages reach the retention limit and are deleted.",
        "Autoscaling takes minutes and is capped by downstream limits. Adding consumers can overload a database or a third-party API even harder, so cap concurrency (for example Lambda reserved concurrency or the SQS maximum concurrency setting).",
        "Dropping work needs a policy: shed low-priority requests first, never silently drop payments, and make shed requests visible in metrics.",
        "Timeouts work with backpressure: a request that waits in a queue longer than the client timeout is wasted work, so check age on dequeue and discard stale items."
      ],
      gcp: { name: "Pub/Sub flow control", note: "Pub/Sub subscribers set flow-control limits on outstanding messages, which is client-side backpressure built into the library; with SQS you enforce it yourself through concurrency limits and queue-age alarms." }
    }
  });
})(window.CATALOG);
