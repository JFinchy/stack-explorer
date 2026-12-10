# Infrastructure: Caching

> Audio id: `infra-caching`. Save the NotebookLM audio as `audio/infra-caching.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on a fast in-memory copy of hot data, checked before the database.

## Caching

A fast in-memory copy of hot data, checked before the database.

**Choice on the page: Cache.** Options: ElastiCache (Valkey / Redis OSS), ElastiCache for Memcached, DynamoDB Accelerator (DAX), No cache.

**Interactive widget: Cache-aside.** Read the cache first; on a miss read the database and save a copy with an expiry time (TTL).

**Warnings the page shows for some combinations:**
- DAX only caches DynamoDB. With this database, pick ElastiCache or no cache.
- Self-designed Memcached clusters have no replication or persistence: losing a node loses its keys, and the database takes the extra reads until the cache refills. (ElastiCache Serverless for Memcached does replicate across AZs.)

### ElastiCache (Valkey / Redis OSS) (Valkey)

A very fast key-value store that keeps data in memory, used so your app can skip slow database reads. Valkey is an open-source offshoot of Redis that works with the same commands and client libraries.

**Why it exists:** A database answers in milliseconds and has limited connections; memory answers in well under a millisecond. Caching hot reads, sessions and counters takes load off the database. AWS recommends Valkey over Redis OSS and prices it lower.

**Analogy:** A sticky note on your monitor with the answers you look up all day, so you do not walk to the filing room every time.

**As a choice:** In-memory data store with replication, Multi-AZ failover, optional sharding and a serverless mode.

Pros:
- Rich data types: strings, hashes, sorted sets, streams
- Replicas and automatic failover across AZs
- Cluster mode shards data across nodes
- Serverless option scales without node sizing

Cons:
- Single-threaded command execution per shard
- Failover drops connections briefly
- Memory is the expensive resource
- Hot keys cannot be spread by sharding

**Best for:** Most apps: session storage, cached query results, counters, leaderboards and rate limits.

**Gotchas:**
- When memory is full, the eviction policy decides what happens. With the default volatile-lru, keys without a TTL are never evicted, and writes fail with an OOM command not allowed error once memory is full of them. Set TTLs and watch the Evictions metric.
- In cluster mode each key lives on one shard. A hot key (one viral product) overloads that shard while others sit idle, and adding shards does not help.
- Many keys expiring at the same moment make every client miss together and hit the database at once (thundering herd). Add random jitter to TTLs.
- A failover promotes a replica in about a minute or less and drops open connections. Clients must reconnect and retry, so give your client library a reconnect strategy and a command timeout.
- Clients must use TLS when in-transit encryption is on. A plain connection just hangs or resets.

**On Google Cloud:** Memorystore for Valkey (or Memorystore for Redis). Same idea; Memorystore for Valkey is Google's closest match, and both clouds now steer new work toward Valkey.

### ElastiCache for Memcached (Memcached)

A simple in-memory store of key-value pairs, used to remember recent answers so your app does not recompute them. It does nothing more than get, set and expire.

**Why it exists:** Some caches only need raw speed and a lot of memory, not replication or rich data types. Memcached is multi-threaded, so one node uses all its CPU cores, and it is simple to reason about.

**Analogy:** A whiteboard in the hallway: quick to write on and read, but if someone wipes it or one board breaks, those notes are gone.

**As a choice:** Plain multi-threaded key-value cache with no replication or persistence.

Pros:
- Very simple to run and understand
- Multi-threaded, uses every CPU core on a node
- Cheap way to add a lot of cache memory
- Add nodes to grow capacity

Cons:
- No replication: a node failure loses its data
- No persistence
- Client-side sharding is your problem
- Only string values, no data structures

**Best for:** Throwaway caches of rendered pages or query results, where losing the cache is only a slowdown.

**Gotchas:**
- There is no replication and no persistence. Losing a node loses its keys, and the database takes the extra reads until the cache refills.
- Sharding is done by the client library (consistent hashing across node endpoints). A client with a stale node list sends keys to the wrong place and sees misses.
- Values are capped at 1 MB by default; a larger value fails with a SERVER_ERROR object too large for cache.
- Values are opaque strings or bytes, plus simple incr/decr counters. Lists, hashes and sorted sets need a different engine.
- There is no built-in authentication model like Valkey's; control access with security groups and VPC placement.

**On Google Cloud:** Memorystore for Memcached. Nearly identical: managed nodes, client-side sharding and no replication.

### DynamoDB Accelerator (DAX) (DAX)

A cache that sits in front of a DynamoDB table and answers repeat reads from memory. Your code keeps using the normal DynamoDB API, just pointed at the DAX endpoint.

**Why it exists:** Hot items in DynamoDB can be read many times a second, and every read costs read capacity and takes single-digit milliseconds. DAX serves them in microseconds and absorbs the load without you writing any cache logic.

**Analogy:** A concierge desk in front of the archive who writes down every answer they fetch and replies from memory the next time you ask.

**As a choice:** In-memory, read-through and write-through cache that speaks the DynamoDB API.

Pros:
- Microsecond reads on cached items
- No cache logic in your code
- Absorbs hot-key read load
- Write-through keeps item cache current

Cons:
- DynamoDB only
- Eventually consistent reads only
- Query cache can serve stale results until TTL
- You size and pay for a cluster of nodes

**Best for:** Read-heavy DynamoDB workloads with hot items, such as product pages or short-link lookups.

**Gotchas:**
- DAX only works with DynamoDB. It is not a general cache, and it cannot sit in front of Aurora or DocumentDB.
- Reads are eventually consistent. A strongly consistent read, or a transactional read, passes straight through to DynamoDB and is not cached.
- The item cache and the query cache are separate. A write through DAX updates the item cache, but cached Query and Scan results stay stale until their TTL runs out.
- Writes made directly to DynamoDB (not through DAX) are not seen until the cached item expires.
- When a node is overloaded, DAX returns a ThrottlingException (the cluster is busy). Add nodes or a larger node type.

**On Google Cloud:** No direct equivalent. Firestore and Bigtable have no managed read-through cache; GCP teams put Memorystore in front and write the cache-aside code themselves.

### No cache

Skipping the cache: every read goes straight to the database. It is the simplest setup and the right one until the database shows strain.

**Why it exists:** A cache adds a second copy of the data, extra code and new ways to be wrong. If the database is fast enough, or the data changes constantly, the cache costs more than it saves.

**Analogy:** Asking the archive for the file every single time: always the latest copy, but you wait in line.

**As a choice:** No cache layer: every read goes to the database.

Pros:
- Simplest to build and operate
- Always returns current data
- No invalidation bugs
- One less component to pay for

Cons:
- Database takes every read
- Higher read latency
- Read spikes can overload the database

**Best for:** Small or write-heavy workloads where the database already answers fast enough.

**Gotchas:**
- Read spikes land entirely on the database. Expect slow queries, then timeouts, then "too many connections" errors surfacing as 500 or 503 from your app.
- Add read replicas or an index before adding a cache; they are often a smaller change.
- Measure first: a cache only helps if the same data is read repeatedly. Check the cache hit rate you would get from your real access pattern.

**On Google Cloud:** Same choice. Cloud SQL and Spanner both serve reads directly; add Memorystore only when metrics show you need it.

### Cache-aside (lazy loading) (Cache-aside)

A way of using a cache from your code: look in the cache first, and on a miss read the database, then save the answer in the cache with an expiry time. The cache fills itself as users ask.

**Why it exists:** It keeps the database as the single source of truth and needs no special cache support. Only data that is actually requested gets cached, and a dead cache costs you speed, not correctness.

**Analogy:** Checking your notebook before calling the expert. If the answer is not there, you call, then write it down with today's date so you know when to ask again.

**Gotchas:**
- Readers can see stale data until the TTL expires or the key is deleted. Pick a TTL that matches how wrong the data is allowed to be.
- Cache stampede: when a popular key expires, many requests miss together and all hit the database. Use jittered TTLs, a short lock so one caller refills, or refresh before expiry.
- Delete-vs-update race: a slow reader can fetch the old row, lose a race with a writer who deletes the key, then store the old value. Delete after the DB write and keep TTLs short as a safety net.
- If the cache is down, your code must fall back to the database. Without that, a cache outage becomes a 500 or 503 for users.
- The first request for each key is always slow (a cold cache).

**On Google Cloud:** Same pattern. Identical on GCP with Memorystore as the cache; nothing about the pattern is AWS specific.
