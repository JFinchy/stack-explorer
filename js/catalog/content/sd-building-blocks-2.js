/* Content: more system design building blocks (resilience, coordination, data movement, data structures). */
(function (C) {
  "use strict";
  C.addNodes({
    "retries-backoff": {
      id: "retries-backoff", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Retries with backoff, jitter and timeouts", short: "Retries", icon: "🔁",
      plainEnglish: "When a call fails or takes too long, try again, but wait a little longer each time and add randomness to the wait, so thousands of clients do not all retry at the same instant.",
      whyItExists: "Networks drop packets and services restart, so a single retry fixes many failures. Retrying immediately and in sync turns a short outage into a retry storm that keeps the service down. Timeouts make sure a hung call fails at all; exponential backoff and jitter spread the retries out.",
      analogy: "When a shop is packed, people come back later at different times instead of the whole crowd pushing the door every ten seconds.",
      connects: { from: ["circuit-breaker", "idempotency-keys"], to: ["backpressure", "rate-limiting", "sqs"] },
      config: { format: "code", lang: "js", title: "Full jitter, capped, only for retryable errors",
        value: "async function call(fn, { attempts = 5, base = 100, cap = 5000, timeoutMs = 2000 } = {}) {\n  for (let i = 0; ; i++) {\n    try { return await withTimeout(fn(), timeoutMs); }\n    catch (e) {\n      const retryable = e.timeout || [429, 502, 503, 504].includes(e.status);\n      if (!retryable || i === attempts - 1) throw e;\n      const wait = Math.random() * Math.min(cap, base * 2 ** i);   // full jitter\n      await sleep(e.retryAfterMs ?? wait);\n    }\n  }\n}" },
      gotchas: [
        "Only retry what is safe to repeat. Retrying a POST without an idempotency key can charge a card twice.",
        "Retries multiply across layers: 3 retries in the client, the gateway and the service turn one failing request into 27 calls downstream. Retry in one place.",
        "Respect 429 and 503 responses with Retry-After: they are the server asking you to back off.",
        "A missing timeout is the most common cause of thread pools filling up: one slow dependency stalls every request until you see 504 Gateway Timeout from the load balancer."
      ],
      gcp: { name: "Client library retry settings", note: "Google Cloud client libraries retry with exponential backoff by default; Cloud Tasks and Pub/Sub expose backoff settings for queued work." }
    },
    bulkhead: {
      id: "bulkhead", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Bulkhead", short: "Bulkhead", icon: "🚢",
      plainEnglish: "Give each dependency or kind of work its own limited pool of threads, connections or capacity, so one slow part cannot use up everything and take the rest of the system down with it.",
      whyItExists: "A service that calls a slow recommendation API with a shared thread pool soon has every thread waiting on that API, and even health checks fail. Separate pools contain the damage, like watertight compartments in a ship.",
      analogy: "A ship split into watertight compartments: one hole floods one section, not the whole hull.",
      connects: { from: ["circuit-breaker"], to: ["backpressure", "ecs-fargate", "rds-proxy"] },
      config: { format: "yaml", title: "Separate limits per dependency (illustrative)",
        value: { pools: { payments: { maxConcurrent: 50, queue: 0, onFull: "fail fast with 503" }, recommendations: { maxConcurrent: 10, queue: 20, onFull: "skip the widget, render the page" }, database: { pool: "RDS Proxy, max 100 connections per service" } } } },
      gotchas: [
        "Pools that are too small reject healthy traffic with 503s during normal peaks; size them from measured concurrency, not guesses.",
        "Bulkheads only help if the caller degrades gracefully when a pool is full: return a cached or partial answer instead of an error page.",
        "Separate deployments or cells are bulkheads too: one bad tenant or Region should not exhaust capacity for everyone."
      ],
      gcp: { name: "Per-service concurrency limits", note: "Cloud Run max concurrency and max instances per service act as bulkheads; the pattern is the same in code." }
    },
    "leader-election": {
      id: "leader-election", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Leader election and consensus (Raft)", short: "Leader vote", icon: "👑",
      plainEnglish: "A group of servers agrees on one leader that makes decisions, and on the order of changes, even when some servers crash. Raft and Paxos are the usual algorithms; they need a majority to make progress.",
      whyItExists: "Some jobs must happen exactly once at a time: assigning partitions, running a scheduled job, accepting writes for a shard. Without agreement, two servers can both think they are in charge (split brain) and corrupt data. Consensus requires a majority, so two leaders cannot both win.",
      analogy: "A committee that needs a majority vote to elect a chair; a few absent members do not stop it, but a minority in another room cannot elect a rival.",
      connects: { from: ["replication", "quorum"], to: ["distributed-locks", "msk", "elasticache-valkey"] },
      config: { format: "code", lang: "text", title: "Where you meet consensus",
        value: "etcd (Kubernetes state)       Raft, 3 or 5 members\nKafka controllers (KRaft)     Raft-based metadata quorum, no ZooKeeper since Kafka 4.0\nAurora, Spanner, DynamoDB     replicated logs with quorums inside the managed service\nRule of thumb: 2f + 1 members survive f failures (3 survive 1, 5 survive 2)" },
      gotchas: [
        "An even number of members adds no fault tolerance: 4 members still survive only 1 failure, and a 2/2 split stops everything.",
        "Elections take time (an election timeout, then a vote). During it, writes fail or wait, so clients see errors or latency spikes.",
        "An old leader that was cut off may still think it leads. Protect writes with terms or fencing tokens so its late writes are rejected.",
        "Do not build consensus yourself; use etcd, ZooKeeper, a managed database or a lock service."
      ],
      gcp: { name: "Spanner, Firestore, GKE's etcd", note: "Managed services run consensus for you; for your own coordination use a database transaction or a lease in Spanner or Firestore." }
    },
    quorum: {
      id: "quorum", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Quorum reads and writes (R + W > N)", short: "Quorums", icon: "🗳️",
      plainEnglish: "With N copies of the data, a write waits for W copies to confirm and a read asks R copies. If R + W is greater than N, every read overlaps the latest write, so it sees the newest value.",
      whyItExists: "Replicas fail and fall behind. Waiting for every copy makes writes slow and stops them when one copy is down; waiting for one copy makes reads stale. Quorums let you choose the trade-off per operation: fast and maybe stale, or slower and always current.",
      analogy: "Asking enough witnesses that at least one of them must have seen the latest event.",
      connects: { from: ["replication"], to: ["cap-pacelc", "leader-election", "dynamodb"] },
      config: { format: "code", lang: "text", title: "Common settings with N = 3",
        value: "W=3 R=1  reads fast and current; any replica down blocks writes\nW=2 R=2  majority both ways: survives one failure, reads see the latest write\nW=1 R=1  fastest, always available, reads can be stale (eventual consistency)\nDynamoDB: ConsistentRead=true reads the leader copy; the default read may be slightly stale" },
      gotchas: [
        "R + W > N guarantees overlap, not order: concurrent writes still need versions or timestamps to decide which one wins.",
        "During a network partition, the side without a quorum must refuse (errors such as 503 or \"not enough replicas\") to stay consistent. That is the CAP trade-off in practice.",
        "Quorums across Regions pay the round-trip time on every operation; keep quorums within a Region and replicate across Regions asynchronously when you can."
      ],
      gcp: { name: "Spanner and Firestore", note: "Spanner uses Paxos quorums for strongly consistent reads and writes; Bigtable offers single-cluster consistency with replicated clusters being eventually consistent." }
    },
    "event-sourcing": {
      id: "event-sourcing", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Event sourcing", short: "Event sourcing", icon: "📜",
      plainEnglish: "Store every change as an event that happened (OrderPlaced, ItemAdded, OrderShipped) instead of only the latest state. The current state is rebuilt by replaying the events.",
      whyItExists: "Overwriting a row loses history: you cannot answer how it got there, rebuild a view after a bug, or add a new view of old data. An append-only event log gives a full audit trail and lets you build new read models (CQRS) from history.",
      analogy: "A bank statement instead of just a balance: the balance can always be recomputed from the list of transactions.",
      connects: { from: ["cqrs"], to: ["msk", "kinesis", "change-data-capture", "transactional-outbox"] },
      config: { format: "code", lang: "json", title: "An event stream for one order",
        value: "[\n  { \"stream\": \"order-1042\", \"version\": 1, \"type\": \"OrderPlaced\",  \"data\": { \"total\": 4200 } },\n  { \"stream\": \"order-1042\", \"version\": 2, \"type\": \"ItemRemoved\",  \"data\": { \"sku\": \"mug\", \"price\": 900 } },\n  { \"stream\": \"order-1042\", \"version\": 3, \"type\": \"OrderPaid\",    \"data\": { \"amount\": 3300 } }\n]\n// append with \"expected version 3\": a concurrent writer gets a conflict instead of overwriting" },
      gotchas: [
        "Events are forever: changing their shape later needs versioned events and upcasters. Design them as business facts, not database diffs.",
        "Rebuilding state from thousands of events is slow; keep snapshots and projections, which are eventually consistent with the log.",
        "Deleting personal data is hard in an immutable log; plan for crypto-shredding or storing personal fields outside the events.",
        "Concurrent appends must check the expected version, or two writers both succeed and the stream breaks; a conflict should return 409."
      ],
      gcp: { name: "Firestore or Spanner event tables, Pub/Sub for distribution", note: "No dedicated event store service; teams use a table with (stream, version) keys plus Pub/Sub or Kafka to publish." }
    },
    "change-data-capture": {
      id: "change-data-capture", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Change data capture (CDC)", short: "CDC", icon: "📡",
      plainEnglish: "Read a database's own change log and turn every insert, update and delete into an event, so search indexes, caches and analytics stay in sync without the application writing to them.",
      whyItExists: "Writing to the database and then to a search index or queue from application code fails halfway sooner or later (the dual-write problem). The database already records every committed change in its log; CDC tools stream that log, so other systems get exactly what was committed, in order.",
      analogy: "Reading the shop's till roll at the end of each sale instead of asking each cashier to also phone the warehouse.",
      connects: { from: ["aurora-postgres", "dynamodb"], to: ["msk", "kinesis", "event-sourcing", "transactional-outbox", "cqrs"] },
      config: { format: "code", lang: "text", title: "Common pipelines",
        value: "PostgreSQL logical replication -> Debezium (Kafka Connect) -> Kafka topic per table -> search, cache, warehouse\nDynamoDB Streams -> Lambda -> OpenSearch\nAurora zero-ETL integration -> Redshift\nevent: { op: \"u\", before: { status: \"paid\" }, after: { status: \"shipped\" }, source: { lsn: 3486224 } }" },
      gotchas: [
        "A replication slot that nobody reads keeps WAL on disk until the database runs out of storage. Monitor slot lag and drop abandoned slots.",
        "CDC events mirror your table schema, so renaming a column breaks every consumer. Publish curated events (outbox) for other teams, raw CDC for your own pipelines.",
        "Consumers must handle duplicates and replays after restarts: make them idempotent by primary key and log position."
      ],
      gcp: { name: "Datastream", note: "Datastream is Google Cloud's managed CDC service from MySQL, PostgreSQL and Oracle into BigQuery or Cloud Storage." }
    },
    "bloom-filter": {
      id: "bloom-filter", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Bloom filter", short: "Bloom filter", icon: "🌸",
      plainEnglish: "A tiny bit array that answers \"is this item in the set?\" with either \"definitely not\" or \"probably yes\". It never misses an item that was added, but it sometimes says yes for one that was not.",
      whyItExists: "Checking a large set (usernames taken, URLs already crawled, keys on disk) costs a database or disk read. A Bloom filter in memory answers most \"no\" cases in microseconds using a few bits per item, so only likely hits pay for the real lookup.",
      analogy: "A bouncer with a list of initials: if your initials are not there you are definitely not on the guest list; if they are, they check the full list.",
      connects: { from: ["hot-keys"], to: ["elasticache-valkey", "cache-stampede", "dynamodb"] },
      config: { format: "code", lang: "text", title: "Sizing",
        value: "n = items, m = bits, k = hash functions\nfalse positive rate ≈ (1 - e^(-k·n/m))^k     best k ≈ (m/n)·ln 2\n10 bits per item, k = 7  -> about 1% false positives\nused in: Cassandra / RocksDB SSTables, Chrome's old Safe Browsing list, Valkey/Redis Bloom modules" },
      gotchas: [
        "You cannot delete from a plain Bloom filter (clearing a bit can remove other items). Use a counting or cuckoo filter, or rebuild it.",
        "The false positive rate climbs as it fills past the size you planned for; track the item count and rebuild larger.",
        "It only saves work on \"no\" answers. If most lookups are hits, it adds a step without saving anything."
      ],
      gcp: { name: "Bigtable and Memorystore", note: "Bigtable uses Bloom filters internally; Memorystore for Valkey supports Bloom filter commands for your own sets." }
    },
    "geospatial-index": {
      id: "geospatial-index", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Geospatial indexing (geohash, S2, H3)", short: "Geo index", icon: "🗺️",
      plainEnglish: "Turn latitude and longitude into a cell id on a grid, so \"find drivers within 2 km\" becomes \"look in these few cells\" instead of measuring the distance to every driver.",
      whyItExists: "Two numbers do not sort well: nearby points can be far apart in a normal index. Geohash, Google's S2 and Uber's H3 divide the world into nested cells whose ids share prefixes when they are close, which fits key-value stores, sorted sets and sharding.",
      analogy: "Postcodes: to find shops near you, you look in your postcode and the neighbouring ones, not at every shop in the country.",
      connects: { from: ["sharding"], to: ["elasticache-valkey", "dynamodb", "hot-keys"] },
      config: { format: "code", lang: "text", title: "Nearby search with Valkey/Redis",
        value: "GEOADD drivers -0.1276 51.5072 driver:42\nGEOSEARCH drivers FROMLONLAT -0.1280 51.5070 BYRADIUS 2 km ASC COUNT 10\ngeohash precision: 5 chars ≈ 4.9 km cells, 6 chars ≈ 1.2 km, 7 chars ≈ 153 m\nalways search the cell AND its 8 neighbours: a point near a border is closer to the next cell" },
      gotchas: [
        "Searching only the cell a point falls in misses neighbours just across the border; include adjacent cells.",
        "Cities create hot cells: one downtown cell can hold thousands of drivers while rural cells are empty. Use finer cells where density is high, or split hot cells.",
        "Geohash cells are distorted near the poles and have uneven neighbours; H3 hexagons give more uniform distances for movement and pricing."
      ],
      gcp: { name: "BigQuery GIS, Memorystore GEO commands", note: "BigQuery has S2-based geography functions; Memorystore for Valkey supports the same GEO commands for live lookups." }
    },
    "distributed-locks": {
      id: "distributed-locks", tab: "system-design", layer: "building-blocks", kind: "pattern",
      name: "Distributed locks and fencing tokens", short: "Locks", icon: "🔒",
      plainEnglish: "A lock that many servers share, so only one of them works on a thing at a time (one seat hold, one payout run). A fencing token is a number that grows with each lock, so storage can reject a writer whose lock already expired.",
      whyItExists: "Locks across machines expire, because the holder might crash. But a holder that pauses (a long garbage collection, a slow network) can wake up after expiry and write anyway, while a second holder also writes. Passing an increasing token with each write, and rejecting older tokens, makes that late write harmless.",
      analogy: "A numbered ticket at a deli counter: if someone comes back with ticket 33 after ticket 34 was served, the counter turns them away.",
      connects: { from: ["leader-election"], to: ["elasticache-valkey", "dynamodb", "aurora-postgres", "saga"] },
      config: { format: "code", lang: "text", title: "Lease with a fencing token",
        value: "acquire:  SET lock:seat:A12 <owner> NX PX 10000        (Valkey: only if free, 10 s lease)\n          token = INCR fence:seat:A12                      -> 34\nwrite:    UPDATE seats SET holder = $1, fence = 34\n          WHERE id = 'A12' AND fence < 34                 -> a late writer with 33 updates 0 rows\nor use a database: SELECT ... FOR UPDATE, or a DynamoDB conditional write on a version attribute" },
      gotchas: [
        "A lock with no expiry is held forever when its holder crashes; a lock with expiry can be lost while the holder still works. Fencing tokens are what make the second case safe.",
        "A single Valkey/Redis node lock disappears on failover if the write had not reached the replica. For correctness, put the guard in the database (conditional writes) rather than trusting the lock alone.",
        "Release only your own lock: delete it only if it still holds your owner id, or you release someone else's after your lease expired.",
        "Contention shows up as timeouts or 409 Conflict for the losers; tell users the item is taken instead of retrying in a loop."
      ],
      gcp: { name: "Spanner or Firestore transactions, Memorystore", note: "A transactional database row with a version is the safest lock; Memorystore works for best-effort leases." }
    }
  });
})(window.CATALOG);
