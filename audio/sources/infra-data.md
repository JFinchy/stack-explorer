# Infrastructure: Data

> Audio id: `infra-data`. Save the NotebookLM audio as `audio/infra-data.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on where data lives for good: a database for records, object storage for files.

## Data

Where data lives for good: a database for records, object storage for files.

**Choice on the page: Database.** Options: Aurora / RDS for PostgreSQL, Amazon DynamoDB, Amazon DocumentDB (MongoDB compatible).

**Choice on the page: Connection pooling.** Options: Amazon RDS Proxy, PgBouncer, No connection pooler.

**Choice on the page: High availability.** Options: Single Availability Zone, Multi-AZ (active-passive), Multi-Region.

**Interactive widget: High availability.** What happens when a server, a data center or a whole Region fails.

**Warnings the page shows for some combinations:**
- Lambda with Aurora and no connection pooler can run the database out of connections: every Lambda copy running at once opens its own connection, so a traffic spike floods the database (max_connections). Add RDS Proxy.
- DAX only caches DynamoDB. With this database, pick ElastiCache or no cache.
- Aurora Global Database has one writer Region; the others are read replicas (write forwarding sends writes to the primary). True multi-Region active-active writes need Aurora DSQL or splitting data by Region.
- DocumentDB global clusters have one primary Region for writes; other Regions serve reads and can be promoted on failover. That is active-passive, not active-active.
- DynamoDB global tables accept writes in every Region. By default conflicts resolve as last writer wins; plan for that in your data model.
- Single-AZ: if that one data center has a problem, the database is down until it recovers or you restore from backup.

### Aurora / RDS for PostgreSQL (Aurora PG)

A managed PostgreSQL database: tables, SQL and transactions, with AWS handling backups, patching and failover. Aurora is AWS's own PostgreSQL-compatible engine with a faster, shared storage layer.

**Why it exists:** Relational data with joins and transactions needs a database you can trust and not babysit. Aurora copies storage six ways across three Availability Zones, supports up to 15 read replicas and fails over quickly. Plain RDS for PostgreSQL is the simpler alternative.

**Analogy:** A bank ledger kept in three vaults in different buildings, with a night manager who swaps in a backup clerk if the main one collapses.

**As a choice:** Managed PostgreSQL with Aurora's 6-copy storage, fast failover and up to 15 read replicas.

Pros:
- Full SQL, joins and transactions
- Storage copied 6 ways across 3 AZs
- Up to 15 read replicas and fast failover
- Serverless v2 scales capacity automatically

Cons:
- Connection limits tied to instance size
- One writer per cluster
- Costs more than plain RDS at small scale
- Scaling writes means a bigger instance

**Best for:** Apps with relational data, reporting queries and transactions, which is most business applications.

**Gotchas:**
- FATAL: sorry, too many clients already (or remaining connection slots are reserved) means max_connections is used up. It is set by instance size, and Lambda or many containers reach it fast. Use a pooler.
- A failover drops every open connection for about 30 seconds or less. Apps must retry, and DNS must not be cached beyond the cluster endpoint's short TTL.
- Connect writes to the cluster (writer) endpoint and reads to the reader endpoint. Using an instance endpoint pins you to one instance that may be demoted.
- Read replicas lag slightly. A user who writes and immediately reads from a replica can see old data.
- A long-running transaction or an unvacuumed table slows everything down; Aurora does not remove the need for indexes and query tuning.

**On Google Cloud:** Cloud SQL for PostgreSQL / AlloyDB for PostgreSQL. AlloyDB is closest to Aurora (separate storage layer, read pools); Cloud SQL is closest to plain RDS.

### Amazon DynamoDB (DynamoDB)

A database where you store items and look them up by key, with no servers to manage. It answers in single-digit milliseconds at almost any scale.

**Why it exists:** When access is by key (get this user, write this order) you can skip joins and let AWS spread the data across partitions for you. Capacity scales with traffic, and the data is copied across 3 Availability Zones automatically.

**Analogy:** A giant coat check: hand over your ticket (the key) and get your coat back instantly, however many coats there are, but you cannot ask it for every red coat.

**As a choice:** Serverless key-value and document database with key-based access and no servers.

Pros:
- No servers, patching or capacity planning (on-demand)
- Single-digit millisecond reads at any scale
- Data copied across 3 AZs automatically
- Streams, TTL, transactions and global tables

Cons:
- Access patterns must be designed up front
- No joins and limited ad hoc queries
- Hot partitions throttle
- 400 KB item limit

**Best for:** Key-based lookups at high or unpredictable scale: sessions, carts, short links, IoT and event data.

**Gotchas:**
- ProvisionedThroughputExceededException (or ThrottlingException) means requests exceeded a table or partition limit. A single partition handles roughly 3,000 read units and 1,000 write units per second, so a hot partition key throttles even when the table has spare capacity.
- Pick the partition key for even spread, and model your access patterns first. A Scan reads the whole table and is slow and costly; adding a query pattern later often means a new index.
- ConditionalCheckFailedException means a conditional write found the condition false (an item already exists, a version changed). It is how you build optimistic locking and idempotency, so handle it, do not blindly retry.
- DynamoDB is not inside your VPC. Reach it through a gateway VPC endpoint, or private-subnet traffic goes out through the NAT gateway and costs more.
- An item is limited to 400 KB, and a transaction to 100 items. Put big blobs in S3 and keep the pointer in the item.

**On Google Cloud:** Firestore / Cloud Bigtable. Firestore is the closest in developer feel (documents by key); Bigtable matches the very-high-throughput wide-column case. Neither needs a VPC endpoint.

### Amazon DocumentDB (MongoDB compatible) (DocumentDB)

A managed database that stores JSON-like documents and accepts MongoDB drivers and queries. It is a separate AWS-built engine that imitates MongoDB, not MongoDB itself.

**Why it exists:** Teams with MongoDB-style code want documents, flexible schemas and indexes without running replica sets. DocumentDB separates compute from storage like Aurora: storage is copied across 3 AZs and the cluster supports up to 15 replicas.

**Analogy:** A filing cabinet of folders where each folder can hold different papers, run by the same facility that runs the bank vaults, speaking the language of another cabinet maker.

**As a choice:** Managed document database that speaks the MongoDB API, with Aurora-style storage.

Pros:
- MongoDB drivers and familiar queries
- Storage copied across 3 AZs
- Up to 15 read replicas
- No replica sets to run yourself

Cons:
- Not MongoDB: some features differ or are absent
- One writer per cluster
- Only reachable inside your VPC
- Smaller ecosystem than MongoDB itself

**Best for:** Existing MongoDB-style apps that want a managed AWS service and can live within its API coverage.

**Gotchas:**
- It is not MongoDB. Some operators, aggregation stages and features differ or are missing, so test your real queries before committing. Drivers connect, but a missing feature appears as a command not supported error at runtime.
- Connections need TLS and the cluster's CA bundle, and the cluster is only reachable from inside the VPC. A connection timeout usually means a security group or subnet problem.
- Reads from replicas are eventually consistent; use the primary or a read preference of primary when you need to read your own writes.
- A failover drops connections for a short time, so use the cluster endpoint with retryable writes enabled.
- Limits on connections and cursors depend on instance size; a large fan-out of clients can exhaust them.

**On Google Cloud:** Firestore with MongoDB compatibility. Both are MongoDB-API look-alikes on a proprietary engine; MongoDB Atlas on either cloud is the real MongoDB option.

### Amazon RDS Proxy (RDS Proxy)

A pool of ready-made database connections that sits between your app and the database. Many app instances share a few real connections, so the database is not flooded.

**Why it exists:** Opening a database connection is slow and each one uses database memory. With Lambda or many containers, hundreds of short-lived clients each ask for their own. The proxy reuses connections, handles IAM authentication and Secrets Manager, and shortens failover.

**Analogy:** A taxi dispatcher with a fixed fleet: hundreds of riders call, and cars are handed from one rider to the next instead of buying a new car for each.

**As a choice:** Managed connection pool for RDS and Aurora with IAM auth and Secrets Manager integration.

Pros:
- Nothing to run or patch
- Shares connections across Lambda and containers
- IAM authentication and secrets handled for you
- Keeps app connections alive through failover

Cons:
- Extra network hop and cost
- Pinning reduces pooling benefits
- VPC-only
- Less control than a self-run pooler

**Best for:** Lambda or autoscaling services talking to Aurora or RDS.

**Gotchas:**
- When all pooled connections are busy, new client requests wait up to ConnectionBorrowTimeout (120 s by default) and then fail. The app sees a timeout or a connection error, so keep queries short and the borrow timeout lower than your request timeout.
- Pinning: some session state (SET, temporary tables, advisory locks, certain prepared statement use) ties a client to one database connection, which disables multiplexing. Watch the DatabaseConnectionsCurrentlySessionPinned metric.
- The proxy is only reachable from inside the VPC; it has no public endpoint.
- It adds a small amount of latency and a per-vCPU cost, and a misconfigured MaxConnectionsPercent can still let clients exhaust the database.

**On Google Cloud:** Managed connection pooling (Cloud SQL, AlloyDB). Both now offer built-in managed pooling that you enable on the instance, instead of a separate proxy resource.

### PgBouncer

A small open-source program that pools PostgreSQL connections. You run it yourself, next to your app or as its own service, and your app connects to it instead of the database.

**Why it exists:** PostgreSQL handles each connection with its own process, so thousands of idle app connections waste memory. PgBouncer holds a few real connections and lends them out, giving a cheap, well-known way to pool.

**Analogy:** A cloakroom attendant with a limited number of hangers who reassigns a hanger the moment you hand your coat back.

**As a choice:** Self-managed, open-source PostgreSQL connection pooler.

Pros:
- Mature, lightweight and well documented
- Runs anywhere: sidecar or shared service
- Full control over pooling modes
- No per-use fee beyond compute

Cons:
- You run, patch and scale it
- Transaction mode breaks session features
- Single-threaded per process
- No built-in IAM or Secrets Manager integration

**Best for:** Teams already comfortable operating infrastructure who want pooling without a managed proxy.

**Gotchas:**
- In transaction pooling mode a client may get a different database connection each transaction, so session features break: SET without LOCAL, advisory locks, LISTEN/NOTIFY and temporary tables. Prepared statements work only in recent PgBouncer versions with max_prepared_statements set.
- You operate it. A crashed PgBouncer means every client gets a connection refused error, so run at least two behind a load balancer.
- It is single-threaded: one process saturates one CPU core. Run several processes or instances for high throughput.
- When the pool is full, clients wait and eventually see a query_wait_timeout error.
- You must keep database credentials in sync with its auth file when passwords rotate.

**On Google Cloud:** PgBouncer (self-run) or managed pooling. Same tool on GCP; Cloud SQL and AlloyDB also offer managed pooling if you prefer not to run it.

### No connection pooler (No pooler)

Each app instance connects to the database directly and keeps its own small pool of connections. It is the default, and it works well until you have many instances.

**Why it exists:** Fewer moving parts and one less hop. A handful of long-lived servers, each holding a pool of about ten connections, stays far below the database limit.

**Analogy:** Every guest bringing their own key to the front door: fine for a family, a mess for a hotel.

**As a choice:** App instances open their own connections directly to the database.

Pros:
- Simplest setup
- No extra hop or cost
- Full session features such as SET and advisory locks

Cons:
- Connections grow with every instance
- Risky with Lambda or autoscaling
- Failovers disconnect every client at once

**Best for:** A few long-lived servers with small, bounded pools.

**Gotchas:**
- Connections multiply: 50 containers with a pool of 20 is 1,000 connections. When the database refuses more, you see too many clients errors and 500 responses.
- Lambda is the worst case: each concurrent execution holds its own connection, and a traffic spike becomes a connection storm.
- A failover drops every connection at once and all clients reconnect together; use backoff and jitter.

**On Google Cloud:** Same choice. Cloud SQL works the same way without a pooler; its connection limits also depend on instance size.

### Single Availability Zone (Single-AZ)

Run the database in one data center with no standby. It is the cheapest option, and if that data center has a problem the database is unavailable until it recovers.

**Why it exists:** Standbys cost money. For development, tests or tolerant workloads, a few minutes of downtime and a restore from backup is an acceptable trade.

**Analogy:** One cashier on shift: cheap to staff, and the line stops if they are sick.

**As a choice:** One database instance in one Availability Zone, no standby.

Pros:
- Lowest cost
- Simplest to run

Cons:
- Outage if the AZ or host fails
- Maintenance causes downtime
- Recovery is a restore from backup

**Best for:** Development, testing and non-critical internal tools.

**Gotchas:**
- If the instance or its AZ fails, queries fail with connection errors and your API returns 500 or 503 until a replacement starts or you restore a backup.
- Maintenance such as patching restarts a single instance and causes real downtime.
- Backups protect data, not uptime: restoring takes minutes to hours depending on size.
- Not every engine allows it: DynamoDB is always multi-AZ, and Aurora storage is always 3-AZ even with one instance.

**On Google Cloud:** Cloud SQL zonal instance. Cloud SQL calls a no-standby setup a zonal instance; the high availability option adds a standby in another zone.

### Multi-AZ (active-passive) (Multi-AZ)

Keep a standby copy of the database in a second data center in the same Region. If the main one fails, the standby takes over automatically and your app reconnects.

**Why it exists:** A single data center can lose power or networking. A standby in another Availability Zone turns that failure from an outage into a short blip, without anyone being paged to fix it.

**Analogy:** A spare pilot in the cockpit's next seat: normally idle, takes the controls if the main pilot cannot.

**As a choice:** Primary plus a standby in another AZ with automatic failover, within one Region.

Pros:
- Survives the loss of a data center
- Automatic failover, no manual steps
- Modest extra cost
- Standard setup for production

Cons:
- Brief outage and dropped connections during failover
- Standby often cannot serve reads (classic RDS)
- Does not survive a Region outage

**Best for:** Most production systems that need to survive an AZ failure.

**Gotchas:**
- Failover takes from about 30 seconds to a couple of minutes depending on the engine, and drops every connection. Clients see connection reset or too many errors briefly; add retries with backoff.
- The standby is for failover, not capacity: on classic RDS Multi-AZ you cannot read from it. Aurora readers do serve reads.
- It does not protect against bad data, such as a dropped table: the mistake replicates. You still need backups.
- It covers one Region only. A Region-wide problem needs multi-Region.

**On Google Cloud:** Cloud SQL high availability (regional). A regional instance keeps a standby in another zone with synchronous replication and automatic failover.

### Multi-Region

Keep copies of the database in more than one AWS Region. Users read from a nearby Region, and if a whole Region fails another one carries on. Some engines let every Region accept writes.

**Why it exists:** Region-wide outages are rare but real, and some users are an ocean away from your Region. Replicating data across Regions improves both resilience and read latency.

**Analogy:** Branch offices in several cities that each hold a copy of the records. Some can only look things up; a few can also write new entries.

**As a choice:** Data replicated across Regions, for Region-level resilience and low read latency worldwide.

Pros:
- Survives a whole Region outage
- Reads served near users
- Some engines allow writes in every Region

Cons:
- Highest cost and complexity
- Asynchronous replication can lose recent writes
- Write conflicts or a single writer Region
- App must handle routing and failover

**Best for:** Global products or workloads where a Region outage is unacceptable.

**Gotchas:**
- Not every engine supports multi-writer. Aurora and DocumentDB global setups have one writer Region (active-passive); DynamoDB global tables are multi-active; Aurora DSQL offers active-active SQL.
- Cross-Region replication is asynchronous in most setups, so a failover can lose the last moments of writes, and a read in another Region may be stale.
- Multi-active writes can conflict. DynamoDB global tables use last writer wins by default, so concurrent writes to one item can silently overwrite each other.
- Writes forwarded to a distant Region take a cross-ocean round trip, and your app still needs a way to route users and fail over (Route 53 health checks, for example).
- Cost roughly multiplies by the number of Regions, including cross-Region data transfer.

**On Google Cloud:** Spanner multi-region / Cloud SQL cross-region replicas. Spanner is the GCP route to globally consistent multi-region writes; most other GCP databases use read replicas with manual promotion.

### Amazon S3 (S3)

Storage for files of any size, such as images, uploads, exports and backups, kept as objects in buckets and fetched by name over HTTPS. It is not a database and not a file system.

**Why it exists:** Large files do not belong in a database. S3 stores them cheaply with 99.999999999 percent (11 nines) durability, lets you pick storage classes by access pattern, and can hand out time-limited presigned URLs so browsers upload and download directly.

**Analogy:** A warehouse with a locker for every object. You get a claim ticket (the key), and a presigned URL is a temporary ticket you can hand to a visitor.

**Gotchas:**
- 403 AccessDenied means IAM, the bucket policy, Block Public Access, a KMS key policy or an expired presigned URL said no. Without s3:ListBucket permission, a missing object also returns 403 instead of 404.
- 404 NoSuchKey means the key is wrong. Keys are exact strings, and a leading slash or different case is a different object.
- 503 SlowDown means too many requests to one prefix at once. S3 scales per prefix, so spread heavy traffic across prefixes and retry with backoff.
- A presigned URL expires, and it works with the permissions of whoever signed it. A URL signed with temporary role credentials dies when those credentials do, even if the expiry is later.
- Reads see the latest write immediately (strong read-after-write consistency), but S3 has no rename and no partial update: changing an object means writing a whole new one.

**On Google Cloud:** Cloud Storage. Same model of buckets and objects; GCP calls the temporary URLs signed URLs, and storage classes are similar.

### Search (Amazon OpenSearch Service) (Search)

A search engine for full-text search, filters and facets, autocomplete and log analytics. Your main database stays the source of truth, and changes are copied into the search index.

**Why it exists:** SQL LIKE queries cannot rank results, handle typos or filter millions of products quickly. A search index built for relevance does, and the same engine powers log and security analytics. Vector search adds semantic and AI-powered retrieval.

**Analogy:** The index at the back of a book: built from the pages, much faster for finding things, and rebuilt when the book changes.

**Gotchas:**
- The index is eventually consistent with the database: a product saved a second ago may not be searchable yet. Do not read back from search right after a write.
- Clusters under memory pressure reject writes (HTTP 429 es_rejected_execution_exception) and can go red; size shards and nodes from real data, and watch JVM pressure.
- Changing a field's mapping means reindexing everything; plan index aliases so you can rebuild in the background and switch.
- Do not expose the cluster endpoint publicly; put it in the VPC and query it through your API.

**On Google Cloud:** Vertex AI Search, or Elastic Cloud on Google Cloud. Google Cloud has no managed OpenSearch; teams use Vertex AI Search, Elastic from Marketplace, or self-managed OpenSearch on GKE.
