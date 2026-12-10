# System design: building blocks

> Audio id: `sd-building-blocks`. Save the NotebookLM audio as `audio/sd-building-blocks.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the reusable techniques behind most system design answers, when to reach for each, and how they fail.

## Building blocks

Reusable techniques that answer most system design questions.

### Rate limiting

A rule that caps how many requests one caller can make in a window of time, and rejects the extra ones. Token bucket and sliding window are the two common ways to count.

**Why it exists:** One buggy client, scraper or attacker can use all your capacity and starve everyone else. A limit keeps the cost of any single caller bounded and protects the database behind your API.

**Analogy:** A turnstile at a stadium that lets people in at a steady pace: a short burst can pass if the queue has built up, but nobody gets through faster than the gate allows over time.

**Gotchas:**
- Rejected requests should get 429 Too Many Requests with a Retry-After header, and ideally RateLimit headers showing the limit and what is left, so well-behaved clients can slow down on their own.
- Check-then-update from the app is a race: two servers read the same count and both let the request through. Do the check and the update in one atomic step, such as a Lua script.
- A fixed window counter lets a caller send a full quota at the end of one window and a full quota at the start of the next. A sliding window (a log of timestamps, or a weighted counter) smooths that out; the log is exact but uses more memory.
- Pick the key carefully. Limiting by IP punishes everyone behind one office NAT; limiting by API key or user id is fairer but only works after authentication.
- Decide what happens when the limiter store is down. Failing open keeps the site up but unprotected; failing closed protects the backend but returns 503 to everyone.

**On Google Cloud:** Cloud Armor and Apigee. Cloud Armor has rate-limiting rules at the load balancer and Apigee has quota and spike-arrest policies; the token bucket in the app with Memorystore works the same way as with Valkey on AWS.

### Idempotency keys (Idempotency)

A unique token the client attaches to a request so the server can recognize a retry and return the first result instead of doing the work twice. It makes a risky action, such as charging a card, safe to repeat.

**Why it exists:** Networks drop replies. When a client times out it cannot tell whether the server did the work, so it retries, and without a key the retry creates a second charge, order or email.

**Analogy:** A numbered ticket at a deli counter: if you hand the same ticket over again, they point at the order they already made for you instead of making a second sandwich.

**Gotchas:**
- If the same key arrives with a different body, reject it with 422 Unprocessable Content (some APIs use 400 or 409); never silently run the new body or return the old result.
- If the same key arrives while the first request is still running, return 409 Conflict with a Retry-After header rather than starting a second run.
- Claim the key and do the work atomically, or crash recovery fails: a server that dies after claiming leaves the key stuck in IN_PROGRESS. Use a lease timeout, or store the key in the same database transaction as the side effect.
- Keys must expire. DynamoDB TTL deletion is not instant, so check expiresAt yourself when reading, and keep keys long enough to cover your clients' longest retry window.
- The key makes your handler safe to retry, but downstream calls (a payment provider, an email) need their own key or they can still run twice.

**On Google Cloud:** Firestore or Spanner. The pattern is identical; on Google Cloud you would claim the key with a Firestore create (which fails if the document exists) or a Spanner transaction, with TTL policies for expiry.

### Sharding and partitioning (Sharding)

Splitting one big dataset across several machines by a key, so each machine holds and serves only a slice. You can split by key ranges or by a hash of the key.

**Why it exists:** One machine eventually runs out of disk, memory or write throughput, and a bigger machine only delays that. Splitting the data lets capacity grow by adding machines.

**Analogy:** A library that stops keeping every book on one shelf and instead puts surnames A to F in one room, G to M in the next: each librarian handles one room.

**Gotchas:**
- Range partitioning keeps neighbors together and supports range scans, but sequential keys such as timestamps or auto-increment ids send every new write to the last partition. Hash partitioning spreads writes but makes range queries fan out to every shard.
- A bad partition key creates a hot partition: one shard is saturated while others sit idle. On DynamoDB that shows up as ProvisionedThroughputExceededException or throttling, even though the table total looks fine.
- Queries that do not include the partition key must ask every shard (scatter-gather) and are as slow as the slowest shard.
- Cross-shard joins and transactions are hard or impossible. Choose a key so the operations you do most stay inside one shard.
- Resharding is painful: moving data while serving traffic needs dual writes or a careful migration. Hash with consistent hashing, or pick many more logical shards than machines, so you can move whole shards instead of re-splitting rows.

**On Google Cloud:** Spanner, Bigtable and Firestore. Spanner splits tables into key ranges and rebalances them for you, and Bigtable does similar tablet splitting; on AWS, DynamoDB also splits partitions automatically, while Aurora PostgreSQL needs you to shard in the application or use a sharding layer.

### Consistent hashing (Consist. hash)

A way to assign keys to servers so that adding or removing a server moves only a small share of keys. Servers and keys are placed on a circle, and each key belongs to the next server clockwise.

**Why it exists:** With simple modulo hashing (hash mod N), changing N remaps almost every key, so a cache loses nearly all its contents when you add one server. A ring moves only about 1/N of the keys.

**Analogy:** Diners seated around a circular table with dishes passed clockwise: when one diner leaves, only the dishes that were heading to them go to the next person, and everyone else keeps theirs.

**Gotchas:**
- With one point per server, the arcs are uneven and one server can own far more keys than another. Give each server many virtual nodes (often 100 or more) to even out the load.
- A ring balances keys, not traffic. One very popular key still overloads whichever server owns it; see hot keys.
- When a server leaves, its keys go to the next one on the ring, which can then overload and fail in turn (a cascade). Virtual nodes spread the load across many neighbors to soften this.
- Clients must agree on the ring. If two clients have different server lists, they read and write the same key on different servers and you get cache misses or stale data.
- Moved keys are still lost misses for a cache: adding a node means roughly 1/N of lookups miss at once, which can cause a stampede on the database.

**On Google Cloud:** Same technique (library or managed store). Bigtable, Spanner and Memorystore cluster mode manage placement for you; Valkey/Redis OSS cluster mode (ElastiCache and Memorystore) uses 16,384 fixed hash slots rather than a ring, Memcached relies on client-side hashing, and Amazon DynamoDB uses a hash of the partition key internally.

### Replication (leader-follower, quorum) (Replication)

Keeping copies of the same data on several machines so a failure does not lose it and reads can be spread out. Either one leader accepts writes and followers copy it, or several nodes vote on each read and write.

**Why it exists:** A single copy is a single point of failure and a single point of read load. Copies give you durability, failover and read scaling, at the cost of keeping them in step.

**Analogy:** A class where one student takes the official notes and the others copy them: copies are a little behind, and if the note-taker is absent the class has to agree on a new one.

**Gotchas:**
- With asynchronous replication a follower lags behind the leader. A user who writes and then reads from a replica may not see their own change (read-your-writes). Read from the leader after a write, or pin that user to the leader for a short time.
- Synchronous replication avoids lag but a slow or dead follower blocks writes, so most systems make only one follower synchronous or use a quorum.
- If the leader fails and followers have not received its last writes, failover loses those writes. If the old leader comes back and still thinks it is leader (split brain), two nodes accept conflicting writes; use fencing or a consensus-based election.
- W + R > N guarantees overlap, not linearizability: concurrent writes, sloppy quorums and clock-based conflict resolution can still return stale or lost-update results.
- Replica lag is a metric to alarm on. On Aurora, a reader that falls behind returns old data, and on Aurora Global Database the cross-Region lag is typically about a second but is not zero.

**On Google Cloud:** Cloud SQL, AlloyDB and Spanner. Cloud SQL and AlloyDB use leader-follower read replicas like Aurora; Spanner replicates synchronously with Paxos-based voting across zones or Regions, which makes cross-Region writes slower but consistent.

### Cache stampede (Stampede)

When a popular cached value expires and many requests miss at the same moment, all of them go to the database to rebuild it. The sudden burst can overload the database, which is also called a thundering herd.

**Why it exists:** A cache hides the database from most traffic, so the database is sized for the misses. When many keys or one hot key expire together, that sizing is wrong for a few seconds, and a slow rebuild makes the pile-up worse.

**Analogy:** A shop opens its doors after a sale announcement and everyone rushes the one till at once, instead of arriving a few at a time.

**Gotchas:**
- Give every lock a short expiry. If the process that holds it crashes, a lock with no TTL blocks the key forever and every caller times out.
- Waiters that retry in a tight loop recreate the stampede against the cache. Use a short randomized sleep, and cap the number of retries.
- Giving every key the same TTL makes them expire together (a stampede across many keys). Add random jitter, such as plus or minus 10 percent.
- Serving stale data while one request refreshes in the background (stale-while-revalidate) keeps latency low, but only suits data that can be a little old.
- If the rebuild is slow, the database can still return timeouts or 503 under the extra load. Add a circuit breaker and early refresh before the TTL runs out.

**On Google Cloud:** Same pattern (Memorystore or in-app). The fixes are the same on Memorystore; there is no managed single-flight feature, so you build it in the app or use a library, and Cloud CDN can serve stale content while revalidating at the edge.

### Hot keys

A single key, such as a celebrity's profile or a viral link, that gets far more traffic than the others and overloads the one server or partition that owns it. Adding more machines does not help because they all route the same key to the same place.

**Why it exists:** Sharding assumes load spreads evenly across keys. Real traffic follows a power law, so a few keys carry a large share and the shard that owns them becomes the bottleneck.

**Analogy:** A supermarket with ten tills where everyone wants the one cashier who sells lottery tickets: the other nine tills are idle while that queue grows.

**Gotchas:**
- On DynamoDB a hot partition returns ProvisionedThroughputExceededException (HTTP 400) or throttling even when the table's total capacity looks unused. Adaptive capacity helps with moderate skew but there is still a per-partition limit.
- For read-heavy hot keys the cheapest fix is caching in layers: a short in-process cache in each server, then the shared cache, then the edge (CloudFront), so most reads never reach the shard.
- Splitting a key with suffixes spreads writes but makes reads fan out and sum the pieces, so use it for counters and append-only data, not for values you need to read atomically.
- A single Valkey node can only serve a limited number of operations per second; one hot key cannot be split by cluster mode, because it lives in exactly one slot. Add replicas for reads or copy the key under several names.
- You cannot always predict hot keys. Monitor per-key or per-partition request counts (for example CloudWatch Contributor Insights) so you notice before users do.

**On Google Cloud:** Same patterns. Bigtable has a Key Visualizer that shows hotspots by row key, which is more direct than the per-key metrics you assemble on DynamoDB; the fixes (local cache, key splitting, edge caching) are the same.

### Transactional outbox (Outbox)

Instead of saving to your database and then sending a message in two separate steps, you save the data and the message together in one database transaction. A separate process later reads the saved messages and sends them.

**Why it exists:** Writing to a database and publishing to a queue are two systems and cannot share one transaction (the dual-write problem). If the app crashes between them, you get a saved order that nobody hears about, or an event for an order that was never saved.

**Analogy:** Putting a letter in your out-tray in the same motion as filing the receipt, so a clerk who walks by later is guaranteed to post every letter whose receipt exists.

**Gotchas:**
- The relay publishes first and marks the row sent second, so a crash in between sends the event twice. Delivery is at-least-once, and consumers must be idempotent (dedupe on the event id).
- A polling relay adds latency equal to the poll interval and extra load on the database. Change data capture (for example on Aurora with a CDC tool, or DynamoDB Streams) reads the log instead and is faster.
- Ordering holds only within what you enforce: publish in outbox order per aggregate, and be aware that a parallel relay or an SQS standard queue can reorder events. Use FIFO queues with a message group id when order matters.
- Old outbox rows pile up. Delete or archive published rows, or the table grows and the poller query slows down.
- If the broker is unavailable the outbox just grows, which is the point, but alarm on the age of the oldest unpublished row so you notice a stuck relay.

**On Google Cloud:** Same pattern (Pub/Sub, Datastream). Google Cloud has no built-in outbox; you write the table yourself and publish to Pub/Sub with a poller or a CDC tool such as Datastream, and Spanner change streams play the role of DynamoDB Streams.

### Saga

A way to run a business process that spans several services as a series of small local transactions. If a step fails, you run compensating actions that undo the steps already done.

**Why it exists:** Each service owns its own database, so one big ACID transaction across them is not available. A saga gets you a consistent end result without locking several databases.

**Analogy:** Booking a trip with a flight, a hotel and a car: if the car is unavailable you cancel the hotel and flight rather than being able to roll back time.

**Gotchas:**
- There is no isolation between steps. Other requests can see the half-finished state (stock reserved but not yet paid), so design for it, for example with a PENDING status.
- Compensating actions must be idempotent and must themselves be retried until they succeed; a failed refund is a real problem, not a log line. Send stuck ones to a dead-letter queue and alarm.
- Some actions cannot be undone (an email sent, a package shipped). Order the steps so the irreversible one comes last, or compensate with a new action such as an apology and a refund.
- Orchestration (a central coordinator such as Step Functions) is easier to follow and debug; choreography (services react to each other's events) has no single owner and can turn into a hard-to-trace tangle of event chains.
- Each step may be delivered more than once, so a duplicate can charge twice unless the step uses an idempotency key.

**On Google Cloud:** Workflows. Google Cloud Workflows is the orchestration equivalent of Step Functions; choreography uses Pub/Sub or Eventarc, and the compensation logic is still yours to write on either cloud.

### CQRS

Command Query Responsibility Segregation means using one model to handle writes and a separate model, often a separate database, to answer reads. The read side is built from the changes the write side makes.

**Why it exists:** Writes want normalized, strictly validated data, while reads want denormalized shapes tuned to each screen. One schema serving both compromises each; splitting them lets each scale and evolve on its own.

**Analogy:** A restaurant kitchen takes orders on tickets in one format, while the menu board out front is a different, simplified view built from what the kitchen can currently make.

**Gotchas:**
- The read side is eventually consistent. A user who submits a form and lands on a list page may not see their own item yet; show the new item optimistically or read from the write side right after a write.
- The projector can fall behind or fail. Handle retries, dedupe by event id, and alarm on lag (for example the Lambda iterator age on a stream), or the read model quietly drifts.
- Read models can be rebuilt by replaying events or a table scan, so keep a way to do that; without one a projector bug means permanently wrong data.
- CQRS adds moving parts. For a simple CRUD app a read replica and a few indexes is enough, so use it only when reads and writes truly diverge.
- A lost or out-of-order update to the read model can show an older value after a newer one; carry a version number and ignore older versions.

**On Google Cloud:** Same pattern (Firestore, Bigtable, BigQuery). Spanner change streams or Firestore triggers feed read models the way DynamoDB Streams does, with BigQuery commonly used as the analytical read side.

### CAP and PACELC (CAP/PACELC)

A way to reason about what a replicated database gives up. When the network splits, you can stay available or stay consistent, not both. When there is no split, you still choose between faster answers and always-fresh data.

**Why it exists:** Copies of data on different machines cannot always talk to each other. Knowing the trade-off up front stops you assuming a database is both always up and always up to date.

**Analogy:** Two bank branches whose phone line is cut: either they refuse to serve you until it is fixed (consistent) or they serve you from their own ledger and sort out any overdrafts later (available).

**Gotchas:**
- CAP is not pick any 2 of 3 all the time. Partitions are not optional in a distributed system, so the real choice only appears during a partition; the rest of the time you can have both consistency and availability.
- PACELC adds the everyday trade: even with no partition, waiting for more replicas to agree costs latency. This is the choice you actually feel every request.
- A store is not simply CP or AP; the setting is often per operation. In DynamoDB you choose a strongly consistent read per request, and a strongly consistent read can return a 5xx error if it cannot reach the leader.
- Consistent in CAP means linearizability, which is not the same as the C in ACID. Mixing the two causes confused design discussions.
- Eventually consistent reads can return stale data, so a read right after a write can miss it, which looks like a lost update to a user.

**On Google Cloud:** Spanner. Spanner is the usual example of paying latency for strong consistency across Regions, using synchronous replication and TrueTime; on AWS, Aurora DSQL also offers strongly consistent multi-Region writes.

### Fan-out on write vs on read (Fan-out)

When someone posts, you can copy the post into every follower's feed right away (fan-out on write) or leave it in one place and gather it when a follower opens their feed (fan-out on read). Real systems often mix the two.

**Why it exists:** A feed has to be fast to read and cheap to write, and those pull against each other. Pre-building feeds makes reads cheap but writes costly, and the cost grows with follower count.

**Analogy:** A newspaper either delivers a copy to every doorstep each morning (on write) or leaves a stack at the shop for readers to pick up (on read); a magazine with a million subscribers gets handled differently from a village newsletter.

**Gotchas:**
- Write fan-out cost is proportional to follower count. One post from an account with 50 million followers is 50 million writes, which floods queues and the feed store, and delays everyone else's posts.
- Read fan-out makes every feed open slower because it queries many authors and merges the results; cache the merged result briefly and cap how many sources you read.
- A hybrid needs a threshold and a merge step, and the threshold is a tunable guess. Users near the threshold can flip between modes, so use hysteresis or recompute it only occasionally.
- Pushed feeds duplicate data. Unfollows and deleted posts must be removed from every copy, or users see posts they should not.
- Fan-out workers fall behind during a spike and queue age grows. Watch SQS ApproximateAgeOfOldestMessage and apply backpressure before it reaches the retention limit.

**On Google Cloud:** Same pattern (Pub/Sub, Bigtable). The design is identical on Google Cloud, with Pub/Sub for the fan-out jobs and Bigtable or Firestore for the per-user feeds; the celebrity problem is a data-shape issue, not a cloud one.

### Presigned direct-to-S3 uploads (Presigned URL)

Your server creates a short-lived, signed link that lets a client upload a file straight to cloud storage, so the file bytes never pass through your servers. Your API only hands out the link and hears about the finished upload.

**Why it exists:** Proxying big files through your API uses its bandwidth, memory and request time limits, and makes servers the bottleneck for something storage already does well. A signed URL moves that work to S3.

**Analogy:** A coat-check ticket for a specific peg: the clerk issues it, and you walk the coat to the peg yourself without the clerk carrying it.

**Gotchas:**
- S3 returns 403 Forbidden when the URL has expired, or when the request does not match what was signed, such as a different Content-Type or a missing signed header. The error message is often SignatureDoesNotMatch or Request has expired.
- A presigned PUT URL does not limit file size. To enforce a maximum size or content type, use a presigned POST with a policy (content-length-range condition), and validate again after upload.
- A URL works until it expires, for anyone who has it. Keep the lifetime short, and remember the URL stops working earlier if the credentials that signed it expire first.
- For large files use multipart upload with a presigned URL per part; failed uploads leave incomplete parts that you pay for until you add a lifecycle rule to abort them.
- Trigger processing from the S3 event (to SQS, EventBridge or Lambda) rather than trusting the client to say it finished. Events can arrive more than once, so make the handler idempotent. Browsers also need a CORS rule on the bucket.

**On Google Cloud:** Signed URLs for Cloud Storage. Cloud Storage signed URLs and resumable uploads work the same way; resumable upload sessions are built in, while on S3 you assemble multipart uploads yourself.

### Backpressure

A way for a slow part of a system to tell the part feeding it to slow down, instead of letting work pile up without limit. Queues are bounded, and excess work is slowed, rejected or shed.

**Why it exists:** If producers are faster than consumers, an unbounded buffer grows until memory runs out or every request waits so long that it is already useless. Pushing back early keeps latency and memory bounded.

**Analogy:** A sink with a drain that is slower than the tap: you turn the tap down, because an overflowing sink floods the floor.

**Gotchas:**
- Return 429 or 503 with a Retry-After header when you shed load, so clients back off. Clients that retry immediately turn an overload into a retry storm; use exponential backoff with jitter.
- SQS queues are effectively unbounded, so they hide the problem rather than apply pressure. Watch ApproximateAgeOfOldestMessage and queue depth, and decide what to do before messages reach the retention limit and are deleted.
- Autoscaling takes minutes and is capped by downstream limits. Adding consumers can overload a database or a third-party API even harder, so cap concurrency (for example Lambda reserved concurrency or the SQS maximum concurrency setting).
- Dropping work needs a policy: shed low-priority requests first, never silently drop payments, and make shed requests visible in metrics.
- Timeouts work with backpressure: a request that waits in a queue longer than the client timeout is wasted work, so check age on dequeue and discard stale items.

**On Google Cloud:** Pub/Sub flow control. Pub/Sub subscribers set flow-control limits on outstanding messages, which is client-side backpressure built into the library; with SQS you enforce it yourself through concurrency limits and queue-age alarms.
