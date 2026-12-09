/* Content: caching, data, cross-cutting rail. */
(function (C) {
  "use strict";
  C.addNodes({
    /* ------------------------------ Caching ------------------------------ */
    "elasticache-valkey": {
      id: "elasticache-valkey", tab: "infra", layer: "caching", kind: "component",
      name: "ElastiCache (Valkey / Redis OSS)", short: "Valkey", icon: "⚡",
      plainEnglish: "A very fast key-value store that keeps data in memory, used so your app can skip slow database reads. Valkey is an open-source offshoot of Redis that works with the same commands and client libraries.",
      whyItExists: "A database answers in milliseconds and has limited connections; memory answers in well under a millisecond. Caching hot reads, sessions and counters takes load off the database. AWS recommends Valkey over Redis OSS and prices it lower.",
      analogy: "A sticky note on your monitor with the answers you look up all day, so you do not walk to the filing room every time.",
      connects: { from: ["sg-data", "ecs-fargate", "eks", "lambda"], to: ["aurora-postgres", "dynamodb", "documentdb"] },
      config: {
        format: "yaml", title: "Valkey replication group with Multi-AZ failover (CloudFormation excerpt)",
        value: {
          AppCache: { Type: "AWS::ElastiCache::ReplicationGroup", Properties: {
            ReplicationGroupDescription: "App cache",
            Engine: "valkey", EngineVersion: "8.0", CacheNodeType: "cache.r7g.large", Port: 6379,
            NumNodeGroups: 1, ReplicasPerNodeGroup: 2,
            AutomaticFailoverEnabled: true, MultiAZEnabled: true,
            AtRestEncryptionEnabled: true, TransitEncryptionEnabled: true,
            CacheSubnetGroupName: "!Ref DataSubnetGroup", SecurityGroupIds: ["!Ref CacheSecurityGroup"] } }
        }
      },
      gotchas: [
        "When memory is full, the eviction policy decides what happens. With the default volatile-lru, keys without a TTL are never evicted, and writes fail with an OOM command not allowed error once memory is full of them. Set TTLs and watch the Evictions metric.",
        "In cluster mode each key lives on one shard. A hot key (one viral product) overloads that shard while others sit idle, and adding shards does not help.",
        "Many keys expiring at the same moment make every client miss together and hit the database at once (thundering herd). Add random jitter to TTLs.",
        "A failover promotes a replica in about a minute or less and drops open connections. Clients must reconnect and retry, so give your client library a reconnect strategy and a command timeout.",
        "Clients must use TLS when in-transit encryption is on. A plain connection just hangs or resets."
      ],
      gcp: { name: "Memorystore for Valkey (or Memorystore for Redis)", note: "Same idea; Memorystore for Valkey is Google's closest match, and both clouds now steer new work toward Valkey." },
      resources: ["AWS::ElastiCache::ReplicationGroup", "AWS::ElastiCache::ServerlessCache", "AWS::ElastiCache::SubnetGroup"],
      extras: { flow: {
        hit: "GET user:42 → found, return it",
        miss: "GET user:42 → nil, read Postgres",
        set: "SET user:42 … EX 300 (5-minute TTL)"
      } },
      option: {
        summary: "In-memory data store with replication, Multi-AZ failover, optional sharding and a serverless mode.",
        pros: ["Rich data types: strings, hashes, sorted sets, streams", "Replicas and automatic failover across AZs", "Cluster mode shards data across nodes", "Serverless option scales without node sizing"],
        cons: ["Single-threaded command execution per shard", "Failover drops connections briefly", "Memory is the expensive resource", "Hot keys cannot be spread by sharding"],
        bestFor: "Most apps: session storage, cached query results, counters, leaderboards and rate limits."
      }
    },

    "elasticache-memcached": {
      id: "elasticache-memcached", tab: "infra", layer: "caching", kind: "component",
      name: "ElastiCache for Memcached", short: "Memcached", icon: "🗄️",
      plainEnglish: "A simple in-memory store of key-value pairs, used to remember recent answers so your app does not recompute them. It does nothing more than get, set and expire.",
      whyItExists: "Some caches only need raw speed and a lot of memory, not replication or rich data types. Memcached is multi-threaded, so one node uses all its CPU cores, and it is simple to reason about.",
      analogy: "A whiteboard in the hallway: quick to write on and read, but if someone wipes it or one board breaks, those notes are gone.",
      connects: { from: ["sg-data", "ecs-fargate", "eks", "lambda"], to: ["aurora-postgres", "dynamodb", "documentdb"] },
      config: {
        format: "yaml", title: "Three-node Memcached cluster across AZs (CloudFormation excerpt)",
        value: {
          PageCache: { Type: "AWS::ElastiCache::CacheCluster", Properties: {
            Engine: "memcached", CacheNodeType: "cache.r7g.large", NumCacheNodes: 3, Port: 11211,
            AZMode: "cross-az",
            CacheSubnetGroupName: "!Ref DataSubnetGroup", VpcSecurityGroupIds: ["!Ref CacheSecurityGroup"] } }
        }
      },
      gotchas: [
        "There is no replication and no persistence. Losing a node loses its keys, and the database takes the extra reads until the cache refills.",
        "Sharding is done by the client library (consistent hashing across node endpoints). A client with a stale node list sends keys to the wrong place and sees misses.",
        "Values are capped at 1 MB by default; a larger value fails with a SERVER_ERROR object too large for cache.",
        "Values are opaque strings or bytes, plus simple incr/decr counters. Lists, hashes and sorted sets need a different engine.",
        "There is no built-in authentication model like Valkey's; control access with security groups and VPC placement."
      ],
      gcp: { name: "Memorystore for Memcached", note: "Nearly identical: managed nodes, client-side sharding and no replication." },
      resources: ["AWS::ElastiCache::CacheCluster", "AWS::ElastiCache::SubnetGroup"],
      extras: { flow: {
        hit: "get page:/pricing → found, return it",
        miss: "get page:/pricing → END, render from the database",
        set: "set page:/pricing 0 300 … (5-minute TTL)"
      } },
      option: {
        summary: "Plain multi-threaded key-value cache with no replication or persistence.",
        pros: ["Very simple to run and understand", "Multi-threaded, uses every CPU core on a node", "Cheap way to add a lot of cache memory", "Add nodes to grow capacity"],
        cons: ["No replication: a node failure loses its data", "No persistence", "Client-side sharding is your problem", "Only string values, no data structures"],
        bestFor: "Throwaway caches of rendered pages or query results, where losing the cache is only a slowdown."
      }
    },

    dax: {
      id: "dax", tab: "infra", layer: "caching", kind: "component",
      name: "DynamoDB Accelerator (DAX)", short: "DAX", icon: "🚀",
      plainEnglish: "A cache that sits in front of a DynamoDB table and answers repeat reads from memory. Your code keeps using the normal DynamoDB API, just pointed at the DAX endpoint.",
      whyItExists: "Hot items in DynamoDB can be read many times a second, and every read costs read capacity and takes single-digit milliseconds. DAX serves them in microseconds and absorbs the load without you writing any cache logic.",
      analogy: "A concierge desk in front of the archive who writes down every answer they fetch and replies from memory the next time you ask.",
      connects: { from: ["sg-data", "ecs-fargate", "eks", "lambda"], to: ["dynamodb"] },
      config: {
        format: "yaml", title: "DAX cluster with 5-minute item and query TTLs (CloudFormation excerpt)",
        value: {
          DaxParams: { Type: "AWS::DAX::ParameterGroup", Properties: {
            ParameterGroupName: "orders-ttl",
            ParameterNameValues: { "record-ttl-millis": "300000", "query-ttl-millis": "300000" } } },
          DaxCluster: { Type: "AWS::DAX::Cluster", Properties: {
            ClusterName: "orders-dax", NodeType: "dax.r5.large", ReplicationFactor: 3,
            IAMRoleARN: "!GetAtt DaxServiceRole.Arn", ParameterGroupName: "!Ref DaxParams",
            SubnetGroupName: "!Ref DaxSubnetGroup", SecurityGroupIds: ["!Ref CacheSecurityGroup"],
            ClusterEndpointEncryptionType: "TLS" } }
        }
      },
      gotchas: [
        "DAX only works with DynamoDB. It is not a general cache, and it cannot sit in front of Aurora or DocumentDB.",
        "Reads are eventually consistent. A strongly consistent read, or a transactional read, passes straight through to DynamoDB and is not cached.",
        "The item cache and the query cache are separate. A write through DAX updates the item cache, but cached Query and Scan results stay stale until their TTL runs out.",
        "Writes made directly to DynamoDB (not through DAX) are not seen until the cached item expires.",
        "When a node is overloaded, DAX returns a ThrottlingException (the cluster is busy). Add nodes or a larger node type."
      ],
      gcp: { name: "No direct equivalent", note: "Firestore and Bigtable have no managed read-through cache; GCP teams put Memorystore in front and write the cache-aside code themselves." },
      resources: ["AWS::DAX::Cluster", "AWS::DAX::ParameterGroup", "AWS::DAX::SubnetGroup"],
      extras: { flow: {
        hit: "GetItem orders/42 → in DAX item cache, return it",
        miss: "GetItem orders/42 → not cached, DAX reads DynamoDB",
        set: "DAX keeps the item (item cache TTL, default 5 minutes)"
      } },
      option: {
        summary: "In-memory, read-through and write-through cache that speaks the DynamoDB API.",
        pros: ["Microsecond reads on cached items", "No cache logic in your code", "Absorbs hot-key read load", "Write-through keeps item cache current"],
        cons: ["DynamoDB only", "Eventually consistent reads only", "Query cache can serve stale results until TTL", "You size and pay for a cluster of nodes"],
        bestFor: "Read-heavy DynamoDB workloads with hot items, such as product pages or short-link lookups."
      }
    },

    "no-cache": {
      id: "no-cache", tab: "infra", layer: "caching", kind: "pattern", none: true,
      name: "No cache", short: "No cache", icon: "🚫",
      plainEnglish: "Skipping the cache: every read goes straight to the database. It is the simplest setup and the right one until the database shows strain.",
      whyItExists: "A cache adds a second copy of the data, extra code and new ways to be wrong. If the database is fast enough, or the data changes constantly, the cache costs more than it saves.",
      analogy: "Asking the archive for the file every single time: always the latest copy, but you wait in line.",
      connects: { from: ["ecs-fargate", "eks", "lambda"], to: ["aurora-postgres", "dynamodb", "documentdb"] },
      config: {
        format: "code", lang: "ts", title: "Read straight from the database (node-postgres)",
        value: "export async function getUser(id: string) {\n  const { rows } = await pool.query(\"SELECT * FROM users WHERE id = $1\", [id]);\n  return rows[0]; // always current, one database round trip per call\n}"
      },
      gotchas: [
        "Read spikes land entirely on the database. Expect slow queries, then timeouts, then \"too many connections\" errors surfacing as 500 or 503 from your app.",
        "Add read replicas or an index before adding a cache; they are often a smaller change.",
        "Measure first: a cache only helps if the same data is read repeatedly. Check the cache hit rate you would get from your real access pattern."
      ],
      gcp: { name: "Same choice", note: "Cloud SQL and Spanner both serve reads directly; add Memorystore only when metrics show you need it." },
      option: {
        summary: "No cache layer: every read goes to the database.",
        pros: ["Simplest to build and operate", "Always returns current data", "No invalidation bugs", "One less component to pay for"],
        cons: ["Database takes every read", "Higher read latency", "Read spikes can overload the database"],
        bestFor: "Small or write-heavy workloads where the database already answers fast enough."
      }
    },

    "cache-aside": {
      id: "cache-aside", tab: "infra", layer: "caching", kind: "pattern",
      name: "Cache-aside (lazy loading)", short: "Cache-aside", icon: "📒",
      plainEnglish: "A way of using a cache from your code: look in the cache first, and on a miss read the database, then save the answer in the cache with an expiry time. The cache fills itself as users ask.",
      whyItExists: "It keeps the database as the single source of truth and needs no special cache support. Only data that is actually requested gets cached, and a dead cache costs you speed, not correctness.",
      analogy: "Checking your notebook before calling the expert. If the answer is not there, you call, then write it down with today's date so you know when to ask again.",
      connects: { from: ["ecs-fargate", "eks", "lambda"], to: ["elasticache-valkey", "elasticache-memcached", "aurora-postgres", "dynamodb", "documentdb"] },
      config: {
        format: "code", lang: "ts", title: "Read and write with cache-aside (ioredis + node-postgres)",
        value: "export async function getUser(id: string) {\n  const key = `user:${id}`;\n  const cached = await redis.get(key);\n  if (cached) return JSON.parse(cached);            // hit\n\n  const { rows } = await pool.query(\"SELECT * FROM users WHERE id = $1\", [id]);\n  const ttl = 300 + Math.floor(Math.random() * 60);  // jitter avoids mass expiry\n  await redis.set(key, JSON.stringify(rows[0]), \"EX\", ttl);\n  return rows[0];                                    // miss, now cached\n}\n\nexport async function updateUser(id: string, name: string) {\n  await pool.query(\"UPDATE users SET name = $1 WHERE id = $2\", [name, id]);\n  await redis.del(`user:${id}`);                     // write DB first, then drop the key\n}"
      },
      gotchas: [
        "Readers can see stale data until the TTL expires or the key is deleted. Pick a TTL that matches how wrong the data is allowed to be.",
        "Cache stampede: when a popular key expires, many requests miss together and all hit the database. Use jittered TTLs, a short lock so one caller refills, or refresh before expiry.",
        "Delete-vs-update race: a slow reader can fetch the old row, lose a race with a writer who deletes the key, then store the old value. Delete after the DB write and keep TTLs short as a safety net.",
        "If the cache is down, your code must fall back to the database. Without that, a cache outage becomes a 500 or 503 for users.",
        "The first request for each key is always slow (a cold cache)."
      ],
      gcp: { name: "Same pattern", note: "Identical on GCP with Memorystore as the cache; nothing about the pattern is AWS specific." },
      extras: { flow: {
        hit: "GET user:42 → found, return it",
        miss: "GET user:42 → nil, read Postgres",
        set: "SET user:42 … EX 300 (5-minute TTL)"
      } }
    },

    /* ------------------------------- Data -------------------------------- */
    "aurora-postgres": {
      id: "aurora-postgres", tab: "infra", layer: "data", kind: "component",
      name: "Aurora / RDS for PostgreSQL", short: "Aurora PG", icon: "🐘",
      plainEnglish: "A managed PostgreSQL database: tables, SQL and transactions, with AWS handling backups, patching and failover. Aurora is AWS's own PostgreSQL-compatible engine with a faster, shared storage layer.",
      whyItExists: "Relational data with joins and transactions needs a database you can trust and not babysit. Aurora copies storage six ways across three Availability Zones, supports up to 15 read replicas and fails over quickly. Plain RDS for PostgreSQL is the simpler alternative.",
      analogy: "A bank ledger kept in three vaults in different buildings, with a night manager who swaps in a backup clerk if the main one collapses.",
      connects: { from: ["rds-proxy", "pgbouncer", "sg-data", "ecs-fargate", "eks", "lambda", "elasticache-valkey"], to: [] },
      config: {
        format: "yaml", title: "Aurora PostgreSQL cluster with Serverless v2 writer (CloudFormation excerpt)",
        value: {
          Cluster: { Type: "AWS::RDS::DBCluster", Properties: {
            Engine: "aurora-postgresql", EngineVersion: "16.4", Port: 5432,
            MasterUsername: "app_admin", ManageMasterUserPassword: true,
            StorageEncrypted: true, DBSubnetGroupName: "!Ref DataSubnetGroup",
            VpcSecurityGroupIds: ["!Ref DatabaseSecurityGroup"],
            ServerlessV2ScalingConfiguration: { MinCapacity: 0.5, MaxCapacity: 8 } } },
          Writer: { Type: "AWS::RDS::DBInstance", Properties: {
            DBClusterIdentifier: "!Ref Cluster", Engine: "aurora-postgresql", DBInstanceClass: "db.serverless" } },
          Reader: { Type: "AWS::RDS::DBInstance", Properties: {
            DBClusterIdentifier: "!Ref Cluster", Engine: "aurora-postgresql", DBInstanceClass: "db.serverless", PromotionTier: 1 } }
        }
      },
      gotchas: [
        "FATAL: sorry, too many clients already (or remaining connection slots are reserved) means max_connections is used up. It is set by instance size, and Lambda or many containers reach it fast. Use a pooler.",
        "A failover drops every open connection for about 30 seconds or less. Apps must retry, and DNS must not be cached beyond the cluster endpoint's short TTL.",
        "Connect writes to the cluster (writer) endpoint and reads to the reader endpoint. Using an instance endpoint pins you to one instance that may be demoted.",
        "Read replicas lag slightly. A user who writes and immediately reads from a replica can see old data.",
        "A long-running transaction or an unvacuumed table slows everything down; Aurora does not remove the need for indexes and query tuning."
      ],
      gcp: { name: "Cloud SQL for PostgreSQL / AlloyDB for PostgreSQL", note: "AlloyDB is closest to Aurora (separate storage layer, read pools); Cloud SQL is closest to plain RDS." },
      resources: ["AWS::RDS::DBCluster", "AWS::RDS::DBInstance", "AWS::RDS::DBSubnetGroup"],
      extras: { ha: {
        "ha-single-az": "One DB instance, so one writer and no standby: if its host or AZ fails you wait for a replacement to start. Aurora storage is still copied across 3 AZs, so the data survives; only availability suffers.",
        "ha-multi-az": "A writer plus at least one reader in another AZ. If the writer fails, Aurora promotes a reader automatically, usually within about 30 seconds, and the cluster endpoint points at it. RDS for PostgreSQL does the same with a standby instance.",
        "ha-multi-region": "Aurora Global Database has one writer Region and up to ten read-only secondary Regions, replicated in typically under a second, with managed failover to promote a secondary. For true multi-Region active-active writes, look at Aurora DSQL instead."
      } },
      option: {
        summary: "Managed PostgreSQL with Aurora's 6-copy storage, fast failover and up to 15 read replicas.",
        pros: ["Full SQL, joins and transactions", "Storage copied 6 ways across 3 AZs", "Up to 15 read replicas and fast failover", "Serverless v2 scales capacity automatically"],
        cons: ["Connection limits tied to instance size", "One writer per cluster", "Costs more than plain RDS at small scale", "Scaling writes means a bigger instance"],
        bestFor: "Apps with relational data, reporting queries and transactions, which is most business applications."
      }
    },

    dynamodb: {
      id: "dynamodb", tab: "infra", layer: "data", kind: "component", inPath: true,
      name: "Amazon DynamoDB", short: "DynamoDB", icon: "🔑",
      plainEnglish: "A database where you store items and look them up by key, with no servers to manage. It answers in single-digit milliseconds at almost any scale.",
      whyItExists: "When access is by key (get this user, write this order) you can skip joins and let AWS spread the data across partitions for you. Capacity scales with traffic, and the data is copied across 3 Availability Zones automatically.",
      analogy: "A giant coat check: hand over your ticket (the key) and get your coat back instantly, however many coats there are, but you cannot ask it for every red coat.",
      connects: { from: ["dax", "sg-data", "ecs-fargate", "eks", "lambda"], to: [] },
      config: {
        format: "yaml", title: "On-demand table, stream, TTL and gateway endpoint (CloudFormation excerpt)",
        value: {
          OrdersTable: { Type: "AWS::DynamoDB::Table", Properties: {
            TableName: "orders", BillingMode: "PAY_PER_REQUEST",
            AttributeDefinitions: [{ AttributeName: "pk", AttributeType: "S" }, { AttributeName: "sk", AttributeType: "S" }],
            KeySchema: [{ AttributeName: "pk", KeyType: "HASH" }, { AttributeName: "sk", KeyType: "RANGE" }],
            StreamSpecification: { StreamViewType: "NEW_AND_OLD_IMAGES" },
            TimeToLiveSpecification: { AttributeName: "expiresAt", Enabled: true },
            PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true } } },
          DynamoEndpoint: { Type: "AWS::EC2::VPCEndpoint", Properties: {
            VpcId: "!Ref Vpc", VpcEndpointType: "Gateway",
            ServiceName: "com.amazonaws.us-east-1.dynamodb", RouteTableIds: ["!Ref PrivateRouteTable"] } }
        }
      },
      gotchas: [
        "ProvisionedThroughputExceededException (or ThrottlingException) means requests exceeded a table or partition limit. A single partition handles roughly 3,000 read units and 1,000 write units per second, so a hot partition key throttles even when the table has spare capacity.",
        "Pick the partition key for even spread, and model your access patterns first. A Scan reads the whole table and is slow and costly; adding a query pattern later often means a new index.",
        "ConditionalCheckFailedException means a conditional write found the condition false (an item already exists, a version changed). It is how you build optimistic locking and idempotency, so handle it, do not blindly retry.",
        "DynamoDB is not inside your VPC. Reach it through a gateway VPC endpoint, or private-subnet traffic goes out through the NAT gateway and costs more.",
        "An item is limited to 400 KB, and a transaction to 100 items. Put big blobs in S3 and keep the pointer in the item."
      ],
      gcp: { name: "Firestore / Cloud Bigtable", note: "Firestore is the closest in developer feel (documents by key); Bigtable matches the very-high-throughput wide-column case. Neither needs a VPC endpoint." },
      resources: ["AWS::DynamoDB::Table", "AWS::DynamoDB::GlobalTable", "AWS::EC2::VPCEndpoint"],
      extras: { ha: {
        "ha-single-az": "There is no single-AZ mode. Every table is replicated across three Availability Zones in the Region automatically, so this option behaves exactly like Multi-AZ.",
        "ha-multi-az": "This is the default: DynamoDB writes each item to storage in three AZs and keeps serving reads and writes if one AZ fails. Nothing to configure, and no failover pause to handle.",
        "ha-multi-region": "Global tables replicate a table to other Regions, and every Region accepts writes (multi-active). By default concurrent writes to the same item resolve as last writer wins. A multi-Region strong consistency mode exists when you need no stale reads across Regions, at the cost of latency."
      } },
      option: {
        summary: "Serverless key-value and document database with key-based access and no servers.",
        pros: ["No servers, patching or capacity planning (on-demand)", "Single-digit millisecond reads at any scale", "Data copied across 3 AZs automatically", "Streams, TTL, transactions and global tables"],
        cons: ["Access patterns must be designed up front", "No joins and limited ad hoc queries", "Hot partitions throttle", "400 KB item limit"],
        bestFor: "Key-based lookups at high or unpredictable scale: sessions, carts, short links, IoT and event data."
      }
    },

    documentdb: {
      id: "documentdb", tab: "infra", layer: "data", kind: "component",
      name: "Amazon DocumentDB (MongoDB compatible)", short: "DocumentDB", icon: "📄",
      plainEnglish: "A managed database that stores JSON-like documents and accepts MongoDB drivers and queries. It is a separate AWS-built engine that imitates MongoDB, not MongoDB itself.",
      whyItExists: "Teams with MongoDB-style code want documents, flexible schemas and indexes without running replica sets. DocumentDB separates compute from storage like Aurora: storage is copied across 3 AZs and the cluster supports up to 15 replicas.",
      analogy: "A filing cabinet of folders where each folder can hold different papers, run by the same facility that runs the bank vaults, speaking the language of another cabinet maker.",
      connects: { from: ["sg-data", "ecs-fargate", "eks", "lambda", "elasticache-valkey"], to: [] },
      config: {
        format: "yaml", title: "DocumentDB cluster with two instances (CloudFormation excerpt)",
        value: {
          DocDbCluster: { Type: "AWS::DocDB::DBCluster", Properties: {
            MasterUsername: "app_admin", ManageMasterUserPassword: true, Port: 27017,
            StorageEncrypted: true, DBSubnetGroupName: "!Ref DataSubnetGroup",
            VpcSecurityGroupIds: ["!Ref DatabaseSecurityGroup"] } },
          DocDbWriter: { Type: "AWS::DocDB::DBInstance", Properties: {
            DBClusterIdentifier: "!Ref DocDbCluster", DBInstanceClass: "db.r6g.large" } },
          DocDbReader: { Type: "AWS::DocDB::DBInstance", Properties: {
            DBClusterIdentifier: "!Ref DocDbCluster", DBInstanceClass: "db.r6g.large" } }
        }
      },
      gotchas: [
        "It is not MongoDB. Some operators, aggregation stages and features differ or are missing, so test your real queries before committing. Drivers connect, but a missing feature appears as a command not supported error at runtime.",
        "Connections need TLS and the cluster's CA bundle, and the cluster is only reachable from inside the VPC. A connection timeout usually means a security group or subnet problem.",
        "Reads from replicas are eventually consistent; use the primary or a read preference of primary when you need to read your own writes.",
        "A failover drops connections for a short time, so use the cluster endpoint with retryable writes enabled.",
        "Limits on connections and cursors depend on instance size; a large fan-out of clients can exhaust them."
      ],
      gcp: { name: "Firestore with MongoDB compatibility", note: "Both are MongoDB-API look-alikes on a proprietary engine; MongoDB Atlas on either cloud is the real MongoDB option." },
      resources: ["AWS::DocDB::DBCluster", "AWS::DocDB::DBInstance", "AWS::DocDB::DBSubnetGroup"],
      extras: { ha: {
        "ha-single-az": "A single instance in the cluster: if it fails you wait for it to be replaced. The storage volume is still copied six ways across 3 AZs, so the data is safe; availability is not.",
        "ha-multi-az": "Add replica instances in other AZs. If the primary fails, DocumentDB promotes a replica automatically, usually in about 30 seconds or less, and the cluster endpoint follows.",
        "ha-multi-region": "Global clusters have one primary Region that takes writes and read-only secondary Regions with fast replication; you can promote a secondary if the primary Region is lost. It is active-passive, not multi-writer."
      } },
      option: {
        summary: "Managed document database that speaks the MongoDB API, with Aurora-style storage.",
        pros: ["MongoDB drivers and familiar queries", "Storage copied across 3 AZs", "Up to 15 read replicas", "No replica sets to run yourself"],
        cons: ["Not MongoDB: some features differ or are absent", "One writer per cluster", "Only reachable inside your VPC", "Smaller ecosystem than MongoDB itself"],
        bestFor: "Existing MongoDB-style apps that want a managed AWS service and can live within its API coverage."
      }
    },

    "rds-proxy": {
      id: "rds-proxy", tab: "infra", layer: "data", kind: "component",
      name: "Amazon RDS Proxy", short: "RDS Proxy", icon: "🔀",
      plainEnglish: "A pool of ready-made database connections that sits between your app and the database. Many app instances share a few real connections, so the database is not flooded.",
      whyItExists: "Opening a database connection is slow and each one uses database memory. With Lambda or many containers, hundreds of short-lived clients each ask for their own. The proxy reuses connections, handles IAM authentication and Secrets Manager, and shortens failover.",
      analogy: "A taxi dispatcher with a fixed fleet: hundreds of riders call, and cars are handed from one rider to the next instead of buying a new car for each.",
      connects: { from: ["sg-data", "elasticache-valkey", "ecs-fargate", "eks", "lambda"], to: ["aurora-postgres", "secrets-manager", "iam"] },
      config: {
        format: "yaml", title: "RDS Proxy for PostgreSQL with IAM auth (CloudFormation excerpt)",
        value: {
          Proxy: { Type: "AWS::RDS::DBProxy", Properties: {
            DBProxyName: "app-proxy", EngineFamily: "POSTGRESQL", RequireTLS: true, IdleClientTimeout: 1800,
            Auth: [{ AuthScheme: "SECRETS", IAMAuth: "REQUIRED", SecretArn: "arn:aws:secretsmanager:us-east-1:123456789012:secret:app/db-EXAMPLE" }],
            RoleArn: "!GetAtt ProxyRole.Arn",
            VpcSubnetIds: ["!Ref DataSubnetA", "!Ref DataSubnetB"], VpcSecurityGroupIds: ["!Ref ProxySecurityGroup"] } },
          ProxyTargets: { Type: "AWS::RDS::DBProxyTargetGroup", Properties: {
            DBProxyName: "!Ref Proxy", TargetGroupName: "default", DBClusterIdentifiers: ["!Ref Cluster"],
            ConnectionPoolConfigurationInfo: { MaxConnectionsPercent: 80, MaxIdleConnectionsPercent: 50, ConnectionBorrowTimeout: 120 } } }
        }
      },
      gotchas: [
        "When all pooled connections are busy, new client requests wait up to ConnectionBorrowTimeout (120 s by default) and then fail. The app sees a timeout or a connection error, so keep queries short and the borrow timeout lower than your request timeout.",
        "Pinning: some session state (SET, temporary tables, advisory locks, certain prepared statement use) ties a client to one database connection, which disables multiplexing. Watch the DatabaseConnectionsCurrentlySessionPinned metric.",
        "The proxy is only reachable from inside the VPC; it has no public endpoint.",
        "It adds a small amount of latency and a per-vCPU cost, and a misconfigured MaxConnectionsPercent can still let clients exhaust the database."
      ],
      gcp: { name: "Managed connection pooling (Cloud SQL, AlloyDB)", note: "Both now offer built-in managed pooling that you enable on the instance, instead of a separate proxy resource." },
      resources: ["AWS::RDS::DBProxy", "AWS::RDS::DBProxyTargetGroup", "AWS::RDS::DBProxyEndpoint"],
      option: {
        summary: "Managed connection pool for RDS and Aurora with IAM auth and Secrets Manager integration.",
        pros: ["Nothing to run or patch", "Shares connections across Lambda and containers", "IAM authentication and secrets handled for you", "Keeps app connections alive through failover"],
        cons: ["Extra network hop and cost", "Pinning reduces pooling benefits", "VPC-only", "Less control than a self-run pooler"],
        bestFor: "Lambda or autoscaling services talking to Aurora or RDS."
      }
    },

    pgbouncer: {
      id: "pgbouncer", tab: "infra", layer: "data", kind: "component",
      name: "PgBouncer", short: "PgBouncer", icon: "🛎️",
      plainEnglish: "A small open-source program that pools PostgreSQL connections. You run it yourself, next to your app or as its own service, and your app connects to it instead of the database.",
      whyItExists: "PostgreSQL handles each connection with its own process, so thousands of idle app connections waste memory. PgBouncer holds a few real connections and lends them out, giving a cheap, well-known way to pool.",
      analogy: "A cloakroom attendant with a limited number of hangers who reassigns a hanger the moment you hand your coat back.",
      connects: { from: ["sg-data", "elasticache-valkey", "ecs-fargate", "eks", "lambda"], to: ["aurora-postgres"] },
      config: {
        format: "code", lang: "ini", title: "pgbouncer.ini with transaction pooling",
        value: "[databases]\nappdb = host=my-cluster.cluster-EXAMPLE.us-east-1.rds.amazonaws.com port=5432 dbname=appdb\n\n[pgbouncer]\nlisten_addr = 0.0.0.0\nlisten_port = 6432\nauth_type = scram-sha-256\nauth_file = /etc/pgbouncer/userlist.txt   ; filled from Secrets Manager at deploy time\npool_mode = transaction                   ; connection lent for one transaction\nmax_client_conn = 2000\ndefault_pool_size = 20"
      },
      gotchas: [
        "In transaction pooling mode a client may get a different database connection each transaction, so session features break: SET without LOCAL, advisory locks, LISTEN/NOTIFY and temporary tables. Prepared statements work only in recent PgBouncer versions with max_prepared_statements set.",
        "You operate it. A crashed PgBouncer means every client gets a connection refused error, so run at least two behind a load balancer.",
        "It is single-threaded: one process saturates one CPU core. Run several processes or instances for high throughput.",
        "When the pool is full, clients wait and eventually see a query_wait_timeout error.",
        "You must keep database credentials in sync with its auth file when passwords rotate."
      ],
      gcp: { name: "PgBouncer (self-run) or managed pooling", note: "Same tool on GCP; Cloud SQL and AlloyDB also offer managed pooling if you prefer not to run it." },
      option: {
        summary: "Self-managed, open-source PostgreSQL connection pooler.",
        pros: ["Mature, lightweight and well documented", "Runs anywhere: sidecar or shared service", "Full control over pooling modes", "No per-use fee beyond compute"],
        cons: ["You run, patch and scale it", "Transaction mode breaks session features", "Single-threaded per process", "No built-in IAM or Secrets Manager integration"],
        bestFor: "Teams already comfortable operating infrastructure who want pooling without a managed proxy."
      }
    },

    "no-pooler": {
      id: "no-pooler", tab: "infra", layer: "data", kind: "pattern", none: true,
      name: "No connection pooler", short: "No pooler", icon: "🔌",
      plainEnglish: "Each app instance connects to the database directly and keeps its own small pool of connections. It is the default, and it works well until you have many instances.",
      whyItExists: "Fewer moving parts and one less hop. A handful of long-lived servers, each holding a pool of about ten connections, stays far below the database limit.",
      analogy: "Every guest bringing their own key to the front door: fine for a family, a mess for a hotel.",
      connects: { from: ["ecs-fargate", "eks", "lambda"], to: ["aurora-postgres"] },
      config: {
        format: "code", lang: "ts", title: "In-app pool sized to stay under the database limit (node-postgres)",
        value: "import { Pool } from \"pg\";\n\n// Total connections = instances x max. Keep it below the database max_connections.\nexport const pool = new Pool({\n  host: process.env.DB_HOST,\n  max: 10,\n  idleTimeoutMillis: 30000,\n  connectionTimeoutMillis: 5000\n});"
      },
      gotchas: [
        "Connections multiply: 50 containers with a pool of 20 is 1,000 connections. When the database refuses more, you see too many clients errors and 500 responses.",
        "Lambda is the worst case: each concurrent execution holds its own connection, and a traffic spike becomes a connection storm.",
        "A failover drops every connection at once and all clients reconnect together; use backoff and jitter."
      ],
      gcp: { name: "Same choice", note: "Cloud SQL works the same way without a pooler; its connection limits also depend on instance size." },
      option: {
        summary: "App instances open their own connections directly to the database.",
        pros: ["Simplest setup", "No extra hop or cost", "Full session features such as SET and advisory locks"],
        cons: ["Connections grow with every instance", "Risky with Lambda or autoscaling", "Failovers disconnect every client at once"],
        bestFor: "A few long-lived servers with small, bounded pools."
      }
    },

    "ha-single-az": {
      id: "ha-single-az", tab: "infra", layer: "data", kind: "pattern",
      name: "Single Availability Zone", short: "Single-AZ", icon: "1️⃣",
      plainEnglish: "Run the database in one data center with no standby. It is the cheapest option, and if that data center has a problem the database is unavailable until it recovers.",
      whyItExists: "Standbys cost money. For development, tests or tolerant workloads, a few minutes of downtime and a restore from backup is an acceptable trade.",
      analogy: "One cashier on shift: cheap to staff, and the line stops if they are sick.",
      connects: { from: ["aurora-postgres", "dynamodb", "documentdb"], to: [] },
      config: {
        format: "yaml", title: "A single RDS instance, no standby (CloudFormation excerpt)",
        value: {
          Database: { Type: "AWS::RDS::DBInstance", Properties: {
            Engine: "postgres", DBInstanceClass: "db.t4g.medium", AllocatedStorage: "50",
            MultiAZ: false, BackupRetentionPeriod: 7, StorageEncrypted: true } }
        }
      },
      gotchas: [
        "If the instance or its AZ fails, queries fail with connection errors and your API returns 500 or 503 until a replacement starts or you restore a backup.",
        "Maintenance such as patching restarts a single instance and causes real downtime.",
        "Backups protect data, not uptime: restoring takes minutes to hours depending on size.",
        "Not every engine allows it: DynamoDB is always multi-AZ, and Aurora storage is always 3-AZ even with one instance."
      ],
      gcp: { name: "Cloud SQL zonal instance", note: "Cloud SQL calls a no-standby setup a zonal instance; the high availability option adds a standby in another zone." },
      option: {
        summary: "One database instance in one Availability Zone, no standby.",
        pros: ["Lowest cost", "Simplest to run"],
        cons: ["Outage if the AZ or host fails", "Maintenance causes downtime", "Recovery is a restore from backup"],
        bestFor: "Development, testing and non-critical internal tools."
      }
    },

    "ha-multi-az": {
      id: "ha-multi-az", tab: "infra", layer: "data", kind: "pattern",
      name: "Multi-AZ (active-passive)", short: "Multi-AZ", icon: "2️⃣",
      plainEnglish: "Keep a standby copy of the database in a second data center in the same Region. If the main one fails, the standby takes over automatically and your app reconnects.",
      whyItExists: "A single data center can lose power or networking. A standby in another Availability Zone turns that failure from an outage into a short blip, without anyone being paged to fix it.",
      analogy: "A spare pilot in the cockpit's next seat: normally idle, takes the controls if the main pilot cannot.",
      connects: { from: ["aurora-postgres", "dynamodb", "documentdb"], to: [] },
      config: {
        format: "yaml", title: "RDS PostgreSQL with a Multi-AZ standby (CloudFormation excerpt)",
        value: {
          Database: { Type: "AWS::RDS::DBInstance", Properties: {
            Engine: "postgres", DBInstanceClass: "db.m7g.large", AllocatedStorage: "100",
            MultiAZ: true, BackupRetentionPeriod: 7, StorageEncrypted: true } }
        }
      },
      gotchas: [
        "Failover takes from about 30 seconds to a couple of minutes depending on the engine, and drops every connection. Clients see connection reset or too many errors briefly; add retries with backoff.",
        "The standby is for failover, not capacity: on classic RDS Multi-AZ you cannot read from it. Aurora readers do serve reads.",
        "It does not protect against bad data, such as a dropped table: the mistake replicates. You still need backups.",
        "It covers one Region only. A Region-wide problem needs multi-Region."
      ],
      gcp: { name: "Cloud SQL high availability (regional)", note: "A regional instance keeps a standby in another zone with synchronous replication and automatic failover." },
      option: {
        summary: "Primary plus a standby in another AZ with automatic failover, within one Region.",
        pros: ["Survives the loss of a data center", "Automatic failover, no manual steps", "Modest extra cost", "Standard setup for production"],
        cons: ["Brief outage and dropped connections during failover", "Standby often cannot serve reads (classic RDS)", "Does not survive a Region outage"],
        bestFor: "Most production systems that need to survive an AZ failure."
      }
    },

    "ha-multi-region": {
      id: "ha-multi-region", tab: "infra", layer: "data", kind: "pattern",
      name: "Multi-Region", short: "Multi-Region", icon: "🌍",
      plainEnglish: "Keep copies of the database in more than one AWS Region. Users read from a nearby Region, and if a whole Region fails another one carries on. Some engines let every Region accept writes.",
      whyItExists: "Region-wide outages are rare but real, and some users are an ocean away from your Region. Replicating data across Regions improves both resilience and read latency.",
      analogy: "Branch offices in several cities that each hold a copy of the records. Some can only look things up; a few can also write new entries.",
      connects: { from: ["aurora-postgres", "dynamodb", "documentdb"], to: [] },
      config: {
        format: "yaml", title: "Aurora Global Database with a secondary Region (CloudFormation excerpt)",
        value: {
          GlobalDb: { Type: "AWS::RDS::GlobalCluster", Properties: {
            GlobalClusterIdentifier: "app-global", SourceDBClusterIdentifier: "arn:aws:rds:us-east-1:123456789012:cluster:app-primary-EXAMPLE",
            StorageEncrypted: true } }
        }
      },
      gotchas: [
        "Not every engine supports multi-writer. Aurora and DocumentDB global setups have one writer Region (active-passive); DynamoDB global tables are multi-active; Aurora DSQL offers active-active SQL.",
        "Cross-Region replication is asynchronous in most setups, so a failover can lose the last moments of writes, and a read in another Region may be stale.",
        "Multi-active writes can conflict. DynamoDB global tables use last writer wins by default, so concurrent writes to one item can silently overwrite each other.",
        "Writes forwarded to a distant Region take a cross-ocean round trip, and your app still needs a way to route users and fail over (Route 53 health checks, for example).",
        "Cost roughly multiplies by the number of Regions, including cross-Region data transfer."
      ],
      gcp: { name: "Spanner multi-region / Cloud SQL cross-region replicas", note: "Spanner is the GCP route to globally consistent multi-region writes; most other GCP databases use read replicas with manual promotion." },
      option: {
        summary: "Data replicated across Regions, for Region-level resilience and low read latency worldwide.",
        pros: ["Survives a whole Region outage", "Reads served near users", "Some engines allow writes in every Region"],
        cons: ["Highest cost and complexity", "Asynchronous replication can lose recent writes", "Write conflicts or a single writer Region", "App must handle routing and failover"],
        bestFor: "Global products or workloads where a Region outage is unacceptable."
      }
    },

    s3: {
      id: "s3", tab: "infra", layer: "data", kind: "component", inPath: false,
      pathNote: "files and backups; often reached by presigned URL",
      name: "Amazon S3", short: "S3", icon: "🪣",
      plainEnglish: "Storage for files of any size, such as images, uploads, exports and backups, kept as objects in buckets and fetched by name over HTTPS. It is not a database and not a file system.",
      whyItExists: "Large files do not belong in a database. S3 stores them cheaply with 99.999999999 percent (11 nines) durability, lets you pick storage classes by access pattern, and can hand out time-limited presigned URLs so browsers upload and download directly.",
      analogy: "A warehouse with a locker for every object. You get a claim ticket (the key), and a presigned URL is a temporary ticket you can hand to a visitor.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "cloudfront", "client-spa", "client-mobile"], to: ["kms", "iam"] },
      config: {
        format: "code", lang: "ts", title: "Presigned upload URL (AWS SDK for JavaScript v3)",
        value: "import { S3Client, PutObjectCommand } from \"@aws-sdk/client-s3\";\nimport { getSignedUrl } from \"@aws-sdk/s3-request-presigner\";\n\nconst s3 = new S3Client({ region: \"us-east-1\" });\n\nexport function uploadUrl(userId: string, fileName: string) {\n  const command = new PutObjectCommand({\n    Bucket: \"example-app-uploads\",\n    Key: `uploads/${userId}/${fileName}`,\n    ContentType: \"image/png\"\n  });\n  return getSignedUrl(s3, command, { expiresIn: 300 }); // client PUTs the file here, 5 minutes\n}"
      },
      gotchas: [
        "403 AccessDenied means IAM, the bucket policy, Block Public Access, a KMS key policy or an expired presigned URL said no. Without s3:ListBucket permission, a missing object also returns 403 instead of 404.",
        "404 NoSuchKey means the key is wrong. Keys are exact strings, and a leading slash or different case is a different object.",
        "503 SlowDown means too many requests to one prefix at once. S3 scales per prefix, so spread heavy traffic across prefixes and retry with backoff.",
        "A presigned URL expires, and it works with the permissions of whoever signed it. A URL signed with temporary role credentials dies when those credentials do, even if the expiry is later.",
        "Reads see the latest write immediately (strong read-after-write consistency), but S3 has no rename and no partial update: changing an object means writing a whole new one."
      ],
      gcp: { name: "Cloud Storage", note: "Same model of buckets and objects; GCP calls the temporary URLs signed URLs, and storage classes are similar." },
      resources: ["AWS::S3::Bucket", "AWS::S3::BucketPolicy", "AWS::EC2::VPCEndpoint"]
    },

    /* -------------------------------- Rail -------------------------------- */
    iam: {
      id: "iam", tab: "infra", layer: "rail", kind: "component", inPath: false,
      pathNote: "every layer: who may call what",
      name: "AWS IAM", short: "IAM", icon: "🪪",
      plainEnglish: "The permission system for AWS. It decides which person or program may call which AWS service, using roles and policies that list allowed actions on specific resources.",
      whyItExists: "Without it, any code could read any database or bucket. IAM lets each piece of your app hold only the permissions it needs, with no long-lived passwords: containers and functions assume a role and get short-lived credentials.",
      analogy: "Key cards for a building: each role opens only the doors its job requires, and the guard logs every swipe.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "api-gateway"], to: ["s3", "dynamodb", "secrets-manager", "kms", "bedrock", "sqs"] },
      config: {
        format: "yaml", title: "A task role limited to one table (CloudFormation excerpt)",
        value: {
          TaskRole: { Type: "AWS::IAM::Role", Properties: {
            AssumeRolePolicyDocument: { Version: "2012-10-17", Statement: [{ Effect: "Allow", Principal: { Service: "ecs-tasks.amazonaws.com" }, Action: "sts:AssumeRole" }] },
            Policies: [{ PolicyName: "orders-table", PolicyDocument: { Version: "2012-10-17", Statement: [{
              Effect: "Allow", Action: ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query"],
              Resource: "arn:aws:dynamodb:us-east-1:123456789012:table/orders" }] } }] } }
        }
      },
      gotchas: [
        "AccessDenied (HTTP 403) from a service almost always means a missing allow, an explicit deny, or a boundary or service control policy. An explicit deny always wins.",
        "ECS has two roles: the execution role (the platform pulls the image and writes logs) and the task role (your code's permissions). Mixing them up is the classic cause of AccessDenied in the app.",
        "Lambda uses an execution role for its own AWS calls. Granting the function access in a resource's policy is a separate path.",
        "Wildcards such as Action: * or Resource: * are easy to write and hard to take back. Start narrow and widen from the error messages and IAM Access Analyzer.",
        "Policy changes can take a few seconds to apply, so a call right after a change may briefly still fail."
      ],
      gcp: { name: "Cloud IAM (service accounts)", note: "GCP grants roles on a resource hierarchy to service accounts; AWS attaches policy documents to roles, and a role can be assumed by many services." },
      resources: ["AWS::IAM::Role", "AWS::IAM::ManagedPolicy", "AWS::IAM::InstanceProfile"]
    },

    "secrets-manager": {
      id: "secrets-manager", tab: "infra", layer: "rail", kind: "component", inPath: false,
      pathNote: "compute and databases fetch credentials at startup",
      name: "AWS Secrets Manager", short: "Secrets", icon: "🔐",
      plainEnglish: "A locked store for passwords and API keys that your code fetches when it starts. It can also change a database password on a schedule and update the database to match.",
      whyItExists: "Passwords written in code or environment files leak and never change. Secrets Manager keeps them encrypted, controls access with IAM, logs every read, and rotates them automatically, so a leaked password stops working.",
      analogy: "A bank safe-deposit room: you sign in at the desk each time you want your box, and the bank can swap the lock for you.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "rds-proxy"], to: ["aurora-postgres", "documentdb", "kms"] },
      config: {
        format: "yaml", title: "Generated database secret with 30-day rotation (CloudFormation excerpt)",
        value: {
          DbSecret: { Type: "AWS::SecretsManager::Secret", Properties: {
            Name: "app/db",
            GenerateSecretString: { SecretStringTemplate: "{\"username\":\"app_user\"}", GenerateStringKey: "password", PasswordLength: 32, ExcludeCharacters: "\"@/\\" } } },
          Attachment: { Type: "AWS::SecretsManager::SecretTargetAttachment", Properties: {
            SecretId: "!Ref DbSecret", TargetId: "!Ref Cluster", TargetType: "AWS::RDS::DBCluster" } },
          Rotation: { Type: "AWS::SecretsManager::RotationSchedule", Properties: {
            SecretId: "!Ref DbSecret", HostedRotationLambda: { RotationType: "PostgreSQLSingleUser" },
            RotationRules: { AutomaticallyAfterDays: 30 } } }
        }
      },
      gotchas: [
        "Fetching a secret on every request is slow and costs money per API call, and you can hit throttling (ThrottlingException). Fetch at startup and cache in memory with a refresh, or use the AWS caching client.",
        "After rotation, long-lived connections still use the old password until they reconnect. Make your app re-fetch the secret and retry when authentication fails.",
        "AccessDeniedException can mean you lack secretsmanager:GetSecretValue, or lack kms:Decrypt on the KMS key that encrypts the secret.",
        "Systems Manager Parameter Store is the cheaper choice for plain configuration, and its standard parameters cost nothing. Use Secrets Manager when you need rotation or cross-account sharing.",
        "Never log a secret value or put it into a CloudFormation parameter in plain text."
      ],
      gcp: { name: "Secret Manager", note: "Close equivalent; GCP rotation is notification-driven (you supply the function), while AWS provides managed rotation functions for common databases." },
      resources: ["AWS::SecretsManager::Secret", "AWS::SecretsManager::RotationSchedule", "AWS::SecretsManager::SecretTargetAttachment"]
    },

    kms: {
      id: "kms", tab: "infra", layer: "rail", kind: "component", inPath: false,
      pathNote: "encrypts data at rest in every layer",
      name: "AWS Key Management Service (KMS)", short: "KMS", icon: "🗝️",
      plainEnglish: "A service that holds encryption keys and does the encrypting and decrypting for you, so the key itself never leaves AWS. Other services use it to protect your stored data.",
      whyItExists: "Encrypting data is easy; guarding the keys is hard. KMS keeps keys in managed hardware, enforces who may use them through key policies and IAM, and logs each use. S3, databases, secrets and queues plug in with a setting.",
      analogy: "A notary who stamps and unseals documents on request. You never take the stamp home, and there is a record of every use.",
      connects: { from: ["s3", "secrets-manager", "aurora-postgres", "dynamodb", "sqs", "ecs-fargate", "lambda"], to: [] },
      config: {
        format: "yaml", title: "Customer managed key with rotation (CloudFormation excerpt)",
        value: {
          AppKey: { Type: "AWS::KMS::Key", Properties: {
            Description: "Encrypts app data", EnableKeyRotation: true,
            KeyPolicy: { Version: "2012-10-17", Statement: [
              { Sid: "AccountAdmin", Effect: "Allow", Principal: { AWS: "arn:aws:iam::123456789012:root" }, Action: "kms:*", Resource: "*" },
              { Sid: "AppUse", Effect: "Allow", Principal: { AWS: "arn:aws:iam::123456789012:role/app-task-role" },
                Action: ["kms:Decrypt", "kms:GenerateDataKey"], Resource: "*" }] } } },
          AppKeyAlias: { Type: "AWS::KMS::Alias", Properties: { AliasName: "alias/app-data", TargetKeyId: "!Ref AppKey" } }
        }
      },
      gotchas: [
        "Envelope encryption: KMS makes a data key, your service encrypts the data locally with it, and KMS encrypts the data key. Only a small payload goes to KMS, which is why it is fast enough.",
        "KMS has request quotas per Region, shared across your account for a key type. High volumes return ThrottlingException. Cache data keys, or on S3 turn on Bucket Keys, which cut KMS calls by a large factor.",
        "Access needs both sides: the key policy must allow the principal (possibly via IAM), and IAM must allow it too. Missing either gives AccessDeniedException.",
        "A disabled key or one scheduled for deletion makes everything encrypted with it unreadable (KMSInvalidStateException). Deletion has a waiting period of 7 to 30 days for a reason.",
        "Each customer managed key has a monthly fee plus per-request charges."
      ],
      gcp: { name: "Cloud KMS", note: "Same idea; both support customer-managed keys, and both services' storage products integrate with a per-resource key setting." },
      resources: ["AWS::KMS::Key", "AWS::KMS::Alias"]
    },

    cloudwatch: {
      id: "cloudwatch", tab: "infra", layer: "rail", kind: "component", inPath: false,
      pathNote: "every layer sends logs, metrics and traces here",
      name: "Amazon CloudWatch", short: "CloudWatch", icon: "📈",
      plainEnglish: "The place where your app and AWS services send logs and numbers (metrics) so you can search them, chart them and get alerted when something goes wrong.",
      whyItExists: "You cannot fix what you cannot see. CloudWatch collects logs, metrics, alarms and dashboards from nearly every AWS service. Traces (X-Ray, CloudWatch Application Signals) show where time goes inside one request across services.",
      analogy: "The dashboard and black-box recorder of a plane: gauges now, a log of what happened, and a warning light when a number leaves its safe range.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "alb", "api-gateway", "cloudfront", "aurora-postgres", "dynamodb"], to: [] },
      config: {
        format: "yaml", title: "Alarm on load balancer 5xx errors (CloudFormation excerpt)",
        value: {
          High5xx: { Type: "AWS::CloudWatch::Alarm", Properties: {
            AlarmName: "api-5xx-high",
            Namespace: "AWS/ApplicationELB", MetricName: "HTTPCode_Target_5XX_Count", Statistic: "Sum",
            Period: 60, EvaluationPeriods: 3, Threshold: 10, ComparisonOperator: "GreaterThanOrEqualToThreshold",
            TreatMissingData: "notBreaching",
            AlarmActions: ["arn:aws:sns:us-east-1:123456789012:oncall-EXAMPLE"] } },
          AppLogs: { Type: "AWS::Logs::LogGroup", Properties: { LogGroupName: "/app/api", RetentionInDays: 30 } }
        }
      },
      gotchas: [
        "Log groups keep data forever by default. Set a retention period, or storage costs grow silently.",
        "Logs are billed per GB ingested, so verbose debug logging in production is expensive. Custom metrics are billed per metric, and high-cardinality dimensions such as user ID create thousands of them.",
        "An alarm in INSUFFICIENT_DATA state is not healthy. Decide with TreatMissingData whether silence means ok or a problem.",
        "Use OpenTelemetry (the AWS Distro for OpenTelemetry, ADOT) for tracing so your instrumentation is not tied to one vendor. Lambda and ECS can send traces to X-Ray or Application Signals through it. The X-Ray SDKs and daemon are in maintenance mode (end of support February 2027).",
        "AWS metrics arrive at one-minute resolution or coarser by default, so a brief spike may be invisible until you enable finer metrics."
      ],
      gcp: { name: "Cloud Monitoring, Cloud Logging and Cloud Trace", note: "GCP splits the three jobs across three products; CloudWatch bundles metrics, logs and alarms in one service and uses X-Ray or Application Signals for traces." },
      resources: ["AWS::CloudWatch::Alarm", "AWS::Logs::LogGroup", "AWS::CloudWatch::Dashboard"],
    },

    bedrock: {
      id: "bedrock", tab: "infra", layer: "rail", kind: "component", inPath: false,
      pathNote: "compute calls it like any AWS API, signed with IAM",
      name: "Amazon Bedrock", short: "Bedrock", icon: "🧠",
      plainEnglish: "A managed way to call large AI models, such as Anthropic Claude, Amazon Nova and Meta Llama, over an API. You send text and get a reply, with no model servers to run.",
      whyItExists: "Running foundation models needs expensive GPUs and expertise. Bedrock offers many models behind one AWS API, secured with IAM and billed per use. Guardrails filter inputs and outputs, and Knowledge Bases add your own documents to answers.",
      analogy: "A switchboard to many expert consultants: you dial one number, pick who to talk to, and pay per call instead of hiring them.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "iam"], to: ["s3", "cloudwatch"] },
      config: {
        format: "code", lang: "ts", title: "Calling a model with the Converse API (AWS SDK v3)",
        value: "import { BedrockRuntimeClient, ConverseCommand } from \"@aws-sdk/client-bedrock-runtime\";\n\nconst client = new BedrockRuntimeClient({ region: \"us-east-1\" });\n\nexport async function summarize(text: string) {\n  const res = await client.send(new ConverseCommand({\n    modelId: \"global.anthropic.claude-sonnet-5-5\", // inference profile id; check list-inference-profiles for current ids\n    messages: [{ role: \"user\", content: [{ text: `Summarize in one sentence: ${text}` }] }],\n    inferenceConfig: { maxTokens: 300 }\n  }));\n  return res.output?.message?.content?.[0]?.text;\n}"
      },
      gotchas: [
        "ThrottlingException (HTTP 429) means you exceeded the model's requests or tokens per minute quota. Quotas are per model and per Region, so retry with exponential backoff and jitter, request a quota increase, or use a cross-Region inference profile.",
        "ModelTimeoutException and slow replies are normal for long outputs. Set client timeouts above your expected generation time, and stream when users are waiting.",
        "AccessDeniedException can mean your IAM role lacks bedrock:InvokeModel for that model or inference profile, or (for Anthropic models) the account has not yet submitted the one-time use-case form. Other serverless models are enabled by default.",
        "Pricing is per input and output token, so large prompts and long outputs add up. Set maxTokens and watch usage in CloudWatch.",
        "Model ids and availability differ by Region and change over time; do not hard-code one without a plan to update it."
      ],
      gcp: { name: "Vertex AI (Model Garden and Gemini API)", note: "Vertex AI hosts Gemini and partner models behind Google Cloud APIs; Bedrock is the AWS counterpart with a different model catalog." },
      resources: ["AWS::Bedrock::Guardrail", "AWS::Bedrock::KnowledgeBase"],
    }
  });
})(window.CATALOG);
