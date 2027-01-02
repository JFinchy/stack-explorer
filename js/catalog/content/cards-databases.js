/* Kinds of database and how they work inside. These cards are not on a band: you reach them by going deeper
   from the Database card on Start here, or from the Concept index. */
(function (C) {
  "use strict";
  C.addLayers([{ id: "db-kinds", tab: "start", hidden: true, title: "Kinds of database", blurb: "Nine shapes of database, and what each is good and bad at.", rows: [] },
    { id: "db-inside", tab: "start", hidden: true, title: "How a database works inside", blurb: "What happens between your query and the disk.", rows: [] }]);

  function add(layer, id, o) {
    var x = {}, card = {};
    x[id] = { id: id, tab: "start", layer: layer, kind: layer === "db-kinds" ? "component" : "pattern",
      name: o.name, short: o.short || o.name, icon: o.icon, plainEnglish: o.plain, whyItExists: o.why, analogy: o.like,
      connects: { from: o.from || ["st-database"], to: o.to || [] },
      config: { format: "code", lang: o.lang || "text", title: o.title, value: o.code },
      gotchas: o.gotchas, standard: { name: o.std[0], note: o.std[1] },
      inPath: false, pathNote: layer === "db-kinds" ? "a kind of database" : "inside a database" };
    C.addNodes(x);
    card[id] = { pic: o.pic, choice: o.choice, deeper: o.deeper };
    C.addCards(card);
  }
  function kind(id, o) { add("db-kinds", id, o); }

  kind("db-relational", { name: "Relational database (SQL)", short: "Relational", icon: "📊",
    plain: "Data in tables with fixed columns. Rows point at rows in other tables, and you ask questions in SQL.",
    why: "Most business data is connected: customers have orders, orders have items. Storing each fact once keeps it consistent.",
    like: "Linked spreadsheets with a strict assistant who rejects anything that does not fit.",
    pic: { rows: [["orders", "customer_id", "total"], ["101", "*7", "$20"], ["102", "*7", "$35"], ["103", "9", "$12"]], cap: "customer_id 7 points at row 7 in the customers table. The name is stored there, once." },
    choice: { pros: ["Answers questions you did not plan for, in SQL", "Transactions: several changes succeed or fail together", "Rules in the database stop bad data getting in"],
      cons: ["One server takes all the writes unless you add sharding", "Changing the columns of a huge table needs care"],
      bestFor: "almost any new product. Start here unless you have a clear reason not to.", avoid: "you need more writes than one large machine can take, or your data has no regular shape." },
    title: "Ask across two tables", lang: "sql", code: "SELECT c.name, SUM(o.total)\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nGROUP BY c.name;",
    gotchas: ["A missing index turns a 2 ms query into a 2 s one as the table grows.", "\"Too many connections\" is a common first outage. Use a connection pool.", "Breaking a rule gives an error such as \"duplicate key value violates unique constraint\". That is the database protecting you."],
    std: ["PostgreSQL, MySQL, SQLite, SQL Server", "PostgreSQL also does JSON, text search and vectors, so one database often covers several kinds."],
    deeper: [["How it works", ["db-joins|store each fact once, join when you ask", "db-transactions|all or nothing", "ds-btree|how it finds a row without reading them all", "db-query-plan|ask the database for its plan"]],
      ["On AWS", ["aurora-postgres|managed PostgreSQL", "rds-proxy|shares connections", "pgbouncer|the open-source way to do that"]]] });

  kind("db-document", { name: "Document database", short: "Document", icon: "📄",
    plain: "Each record is a self-contained document, much like a JSON file. Two documents in one collection can have different fields.",
    why: "An object in your code often has lists inside lists. Saving it in one piece is simpler than spreading it over six tables.",
    like: "A folder per customer with everything about them inside, instead of one cabinet per type of form.",
    pic: { split: [["One document", ["name: Ana", "address: { city: Oslo }", "orders: [ 101, 102 ]"]], ["Another one", ["name: Ben", "phone: 555-0100", "no address at all"]]], cap: "Same collection, different fields. Nothing complains." },
    choice: { pros: ["One read fetches everything about one thing", "Fields can differ and change without a migration", "Spreads over many servers fairly easily"],
      cons: ["Copied data goes out of date: a renamed customer may be stored in 500 orders", "Questions across documents are harder than in SQL", "The shape is still there, only now your code has to check it"],
      bestFor: "catalogs, content and profiles that are read and written as a whole.", avoid: "your data is full of links between things, or must always add up." },
    title: "Find documents", lang: "js", code: "db.products.find(\n  { category: \"shoes\", \"sizes.eu\": 42 },\n  { name: 1, price: 1 }\n).limit(20)",
    gotchas: ["A list that keeps growing inside one document hits the size limit: 16 MB in MongoDB.", "\"Schemaless\" means old and new shapes live side by side forever unless you convert them."],
    std: ["MongoDB, Firestore, Couchbase", "PostgreSQL's jsonb column gives you much of this inside a relational database."],
    deeper: [["Compare and continue", ["db-relational|when links between things matter more", "db-joins|what you give up by copying data in", "documentdb|a MongoDB-compatible service on AWS"]]] });

  kind("db-keyvalue", { name: "Key-value store", short: "Key-value", icon: "🔑",
    plain: "You hand over a key and get back whatever was saved under it. That is nearly all it does, and it does it extremely fast.",
    why: "Many lookups need no searching: this session, this cart, this counter. Skipping the rest makes them quick at any size.",
    like: "A cloakroom: show ticket 42, get coat 42. Asking for \"all the red coats\" is not possible.",
    pic: { rows: [["key", "value"], ["session:9f2", "user 7, expires 14:30"], ["*cart:7", "*2 items"], ["views:page-1", "18204"]], cap: "One key in, one value out." },
    choice: { pros: ["Very fast, and stays fast as data grows", "Simple to spread over many servers", "Entries can expire by themselves"],
      cons: ["You can only look up by key", "No joins, and few rules to protect the data", "In-memory ones can lose recent writes in a crash"],
      bestFor: "sessions, carts, caches, counters, rate limits.", avoid: "you need to search or report on the values." },
    title: "Redis-style commands", lang: "bash", code: "SET session:9f2 \"user:7\" EX 1800   # gone in 30 minutes\nGET session:9f2\nINCR views:page-1",
    gotchas: ["One very popular key can overload the single server that holds it.", "An in-memory store that is full either evicts keys or refuses writes with an OOM error. Decide which beforehand."],
    std: ["Redis, Valkey, Memcached, DynamoDB", "DynamoDB adds a sort key, so you can also fetch a range of related items."],
    deeper: [["How it works", ["ds-hash|how a key leads straight to its value", "hot-keys|when everyone wants the same key", "consistent-hashing|which server holds which key"]],
      ["On AWS", ["dynamodb|stored on disk, any size", "elasticache-valkey|in memory, fastest"]]] });

  kind("db-widecolumn", { name: "Wide-column database", short: "Wide-column", icon: "🧱",
    plain: "Rows are grouped by a partition key and sorted inside each group. Groups are spread over many servers, and any of them takes writes.",
    why: "Some systems write more than one machine can take, all day, and must keep going when machines fail.",
    like: "A wall of mailboxes looked after by many clerks. Within each box the letters are kept in date order.",
    pic: { flow: ["Write|chat 7, 14:02", ">hash of chat 7", "*Group: chat 7|13:58, 14:01, 14:02", ">copied to", "3 servers|any 2 are enough"], cap: "The partition key picks the group. The sort key keeps it in order." },
    choice: { pros: ["Takes huge write volumes by adding machines", "Keeps working when servers fail", "Reading one group in order is fast"],
      cons: ["You design tables around the questions, so a new question often means a new table", "No joins", "Copies can disagree for a moment"],
      bestFor: "chat history, activity feeds, device data at very large scale.", avoid: "one PostgreSQL server would do, which is most of the time." },
    title: "The key decides everything", lang: "sql", code: "CREATE TABLE messages (\n  chat_id  uuid,\n  sent_at  timeuuid,\n  body     text,\n  PRIMARY KEY (chat_id, sent_at)\n) WITH CLUSTERING ORDER BY (sent_at DESC);",
    gotchas: ["A group that grows without end gets slow. Add a month or day to the key.", "Querying without the partition key is refused, with a message about ALLOW FILTERING. Adding that reads everything."],
    std: ["Cassandra, ScyllaDB, Bigtable, HBase", "Not the same as a columnar database, despite the name."],
    deeper: [["How it works", ["sharding|splitting data over servers", "quorum|how many copies must answer", "ds-log|why its writes are fast", "cap-pacelc|what it gives up"]], ["Often confused with", ["db-columnar|columns stored together, for reports"]]] });

  kind("db-graph", { name: "Graph database", short: "Graph", icon: "🕸️",
    plain: "Stores things and the links between them, and is built to follow links many steps out.",
    why: "\"Who is connected to this account within four steps?\" means joining a table to itself again and again in SQL.",
    like: "A detective's board with pins and string.",
    pic: { dots: [[40, 80, "Ana", 1], [130, 40, "card 81", 1], [130, 120, "Oslo", 0], [220, 60, "Ben", 1], [290, 36, "phone 5", 1]], links: [[0, 1, 1], [0, 2], [1, 3, 1], [3, 4, 1], [2, 3]], cap: "Ana and Ben paid with the same card, so they are two short hops apart." },
    choice: { pros: ["Following many links stays fast", "Questions about relationships read naturally", "New kinds of link need no redesign"],
      cons: ["Hard to split over servers, because links cross every line you draw", "Slower at plain totals and reports", "Fewer people know it well"],
      bestFor: "fraud rings, recommendations, permissions, \"what depends on this?\"", avoid: "you only ever go one or two links deep. SQL handles that." },
    title: "Accounts sharing a card (Cypher)", lang: "text", code: "MATCH (a:Account)-[:PAID_WITH]->(c:Card)\n      <-[:PAID_WITH]-(b:Account)\nWHERE a.id = 7 AND a <> b\nRETURN b",
    gotchas: ["One node with millions of links (a celebrity, a country) makes every path through it slow.", "Put a limit on how many steps a query may take, or it times out."],
    std: ["Neo4j, Amazon Neptune, Memgraph; GQL", "GQL became the ISO standard query language for graphs in 2024."],
    deeper: [["Compare and continue", ["ds-graph|the shape underneath", "db-relational|fine for one or two steps"]]] });

  kind("db-timeseries", { name: "Time-series database", short: "Time-series", icon: "📈",
    plain: "Made for measurements with a time attached: temperature every second, requests every minute. Almost always added, rarely changed.",
    why: "Millions of small readings a minute, asked for as \"the average per hour last week\", suit neither a normal table nor its indexes.",
    like: "A ship's log: new lines at the end, and old pages summed up and then thrown away.",
    pic: { line: [0.3, 0.34, 0.31, 0.4, 0.38, 0.45, 0.92, 0.88, 0.5, 0.42, 0.4, 0.36, 0.38, 0.33], cap: "You ask about stretches of time, not about single points." },
    choice: { pros: ["Takes a constant stream of new points", "Squeezes them to a small fraction of the size", "Summarizes and deletes old data by itself"],
      cons: ["Poor at changing or deleting single records", "Too many different labels make it slow and costly"],
      bestFor: "server metrics, sensors, prices, energy use.", avoid: "the records are things you edit, such as orders." },
    title: "Average per 5 minutes (TimescaleDB)", lang: "sql", code: "SELECT time_bucket('5 minutes', at) AS bucket,\n       avg(cpu)\nFROM metrics\nWHERE at > now() - interval '1 day'\nGROUP BY bucket ORDER BY bucket;",
    gotchas: ["Using a user id as a label creates a separate series per user, and memory runs out (high cardinality).", "Decide early how long to keep raw data. Nobody needs per-second values from three years ago."],
    std: ["Prometheus, InfluxDB, TimescaleDB", "TimescaleDB is an add-on to PostgreSQL."],
    deeper: [["Compare and continue", ["ds-log|why adding at the end is fast", "cloudwatch|metrics on AWS", "db-columnar|for reports over everything"]]] });

  kind("db-search", { name: "Search engine", short: "Search", icon: "🔎",
    plain: "Finds text by words, copes with typos and different endings, and puts the best matches first.",
    why: "A normal database can find rows that contain \"run\". It is not built to rank \"running shoes\" above a page that mentions them once.",
    like: "The index at the back of a book, with a librarian who knows which page you probably want.",
    pic: { rows: [["word", "found in"], ["*run", "*doc 3, doc 8"], ["shoe", "doc 3, doc 5"], ["blue", "doc 5"]], cap: "\"running shoes\" becomes run + shoe. Only doc 3 has both, so it comes first." },
    choice: { pros: ["Ranks results, not just matches them", "Handles typos, synonyms and languages", "Filters and counts quickly (\"Brand: 12\")"],
      cons: ["It is a second copy that has to be kept up to date", "New data shows up after a short delay", "Needs memory, tuning and care"],
      bestFor: "product search, help centers, searching logs.", avoid: "you need it as the only home of your data, or PostgreSQL's text search is good enough." },
    title: "Search with typos allowed", lang: "json", code: "{ \"query\": { \"match\": {\n    \"title\": { \"query\": \"runing shoes\", \"fuzziness\": \"AUTO\" }\n} } }",
    gotchas: ["If the copy falls behind, people find products that are gone. Measure the delay.", "A rejected write shows as 429 (es_rejected_execution_exception): slow down and retry."],
    std: ["Elasticsearch, OpenSearch, Typesense, Meilisearch", "Keep the real data in your main database, and be able to rebuild the index from it."],
    deeper: [["How it works", ["ds-inverted|word to documents", "ai-bm25|how matches are ranked", "change-data-capture|keeping the copy fresh"]], ["On AWS", ["opensearch|managed search"]]] });

  kind("db-vector", { name: "Vector database", short: "Vector", icon: "🧭",
    plain: "Stores meaning as long lists of numbers and finds the ones closest to yours. \"Cancel my plan\" finds \"How to end a subscription\".",
    why: "People rarely use the exact words of your documents. Closeness in meaning finds what word matching misses.",
    like: "A record shop sorted by sound: stand near one you like and look around.",
    pic: { dots: [[60, 50, "cancel my plan", 1], [110, 86, "end subscription", 1], [226, 52, "blue shoes", 0], [272, 92, "trainers", 0], [170, 128, "opening hours", 0]], links: [[0, 1, 1]], cap: "Texts with similar meaning sit close together. Real ones use hundreds of directions, not two." },
    choice: { pros: ["Finds by meaning, across wording and languages", "Works for images and sound too", "Feeds the right text to an AI model"],
      cons: ["Results are approximate, and always include something, even if nothing fits", "Weak on exact codes and names", "A new embedding model means redoing every vector"],
      bestFor: "search by meaning, recommendations, giving an AI your documents.", avoid: "people look things up by order number or exact name." },
    title: "Nearest five (pgvector)", lang: "sql", code: "SELECT title\nFROM docs\nORDER BY embedding <=> $1   -- cosine distance\nLIMIT 5;",
    gotchas: ["\"different vector dimensions 768 and 1536\" means the two sides were made by different models.", "Combine it with word search. Each finds what the other misses."],
    std: ["pgvector, Pinecone, Qdrant, Weaviate", "With a few million vectors, pgvector in the database you already have is often enough."],
    deeper: [["How it works", ["ds-vector|finding neighbours without checking all", "ai-embeddings|turning text into numbers", "ai-rag|giving an AI what was found"]]] });

  kind("db-columnar", { name: "Analytics database (columnar)", short: "Analytics", icon: "🏛️",
    plain: "Keeps each column together instead of each row, so totals over a billion rows read only the columns they need.",
    why: "\"Revenue per country per month\" touches every row but only three columns. Running it on the live database slows your customers down.",
    like: "To add up everyone's ages, you want a list of ages, not a stack of full application forms.",
    pic: { rows: [["id", "name", "city", "total"], ["1", "Ana", "Oslo", "*20"], ["2", "Ben", "Lima", "*35"], ["3", "Cy", "Oslo", "*12"]], cap: "To sum totals, only the last column is read. Similar values side by side also squeeze well." },
    choice: { pros: ["Reports over billions of rows in seconds", "Small on disk", "Keeps heavy questions away from your live system"],
      cons: ["Slow at reading or changing single rows", "Data is usually minutes to hours old", "A careless query can cost real money"],
      bestFor: "dashboards, reports, product analytics.", avoid: "a page is waiting for one customer's record." },
    title: "A typical question", lang: "sql", code: "SELECT country, date_trunc('month', at) AS month,\n       sum(total)\nFROM orders\nGROUP BY 1, 2;",
    gotchas: ["SELECT * reads every column, which is the one thing it is bad at. Some services charge for the data read.", "Loading rows one at a time is very slow. Load in batches."],
    std: ["ClickHouse, BigQuery, Snowflake, Redshift, DuckDB", "DuckDB runs on your laptop, straight on files."],
    deeper: [["Compare and continue", ["db-relational|the live database it copies from", "change-data-capture|how data gets here", "db-widecolumn|similar name, different idea"]]] });

  // ---------- inside ----------
  add("db-inside", "db-joins", { name: "Tables, keys and joins", short: "Joins", icon: "🔗",
    plain: "Each kind of thing gets its own table. Rows refer to each other by id, and a join puts them back together when you ask.",
    why: "If a customer's address is stored in every order, a move has to be corrected in hundreds of places, and one will be missed.",
    like: "Writing \"see contact card 7\" on each order, instead of copying out the address every time.",
    from: ["db-relational"], to: ["db-query-plan"],
    pic: { flow: ["orders|customer_id = 7", ">look up 7", "*customers|id 7: Ana, Oslo", ">one answer", "Result|order 101, Ana, Oslo"], cap: "Stored once, combined when needed." },
    title: "A rule the database enforces", lang: "sql", code: "CREATE TABLE orders (\n  id          bigint PRIMARY KEY,\n  customer_id bigint NOT NULL REFERENCES customers(id),\n  total_cents int    NOT NULL CHECK (total_cents >= 0)\n);",
    gotchas: ["PostgreSQL does not index a foreign key by itself. Without one, joins and deletes get slow.", "Fetching a list and then one query per row is the N+1 problem. Join, or fetch them together."],
    std: ["Primary key, foreign key, normal forms", "Copying data on purpose for speed is fine, if you know who keeps the copies right."] });

  add("db-inside", "db-transactions", { name: "Transactions (ACID)", short: "Transactions", icon: "🤝",
    plain: "A group of changes that all happen or none do, even if the power fails halfway or two people act at once.",
    why: "Moving money is two changes: take here, add there. Doing only the first would be a disaster.",
    like: "A contract that counts only when both have signed.",
    from: ["db-relational"], to: ["db-wal"],
    pic: { flow: ["BEGIN|nothing visible yet", "Take $5|from Ana", "Add $5|to Ben", "*COMMIT|both, at once"], cap: "A failure before COMMIT leaves everything as it was." },
    title: "What the letters mean", code: "Atomic       all of it, or none of it\nConsistent   the rules still hold afterwards\nIsolated     others do not see half-finished work\nDurable      once it says yes, it survives a crash",
    gotchas: ["Two transactions waiting for each other are a deadlock. The database stops one with an error, and you should retry it.", "Do not call another service inside a transaction. If it is slow, your locks are held all that time.", "The default isolation still allows some surprises: two people can both read \"1 left\" and both buy."],
    std: ["ACID; isolation levels", "PostgreSQL's default is read committed. Serializable is strictest, and asks you to retry."],
    deeper: [["Keep going", ["db-wal|how it survives a power cut", "distributed-locks|when one database is not enough", "saga|a \"transaction\" across several services"]]] });

  add("db-inside", "db-wal", { name: "Surviving a power cut (write-ahead log)", short: "Write-ahead", icon: "📓",
    plain: "Before changing its tables, the database writes what it is about to do at the end of a log on disk. After a crash it reads the log and finishes the job.",
    why: "Updating many scattered places is slow and can stop halfway. Adding one line to a log is quick and safe.",
    like: "A shop that notes each sale in a book at once and updates the shelves later.",
    from: ["db-transactions"], to: ["ds-log", "replication"],
    pic: { flow: ["Your change", ">1. note it", "*Log on disk|added at the end", ">2. say yes", "You|\"saved\"", ">3. later", "Tables|brought up to date"], cap: "After a crash, whatever is in the log but not in the tables is done again." },
    title: "Look at it in PostgreSQL", lang: "sql", code: "SHOW synchronous_commit;      -- on: wait for the disk\nSELECT pg_current_wal_lsn();   -- position in the log",
    gotchas: ["Turning synchronous_commit off is faster and can lose the last moments of saved work.", "A copy that stops reading can make the log pile up until the disk is full, and then writes stop."],
    std: ["WAL, redo log, fsync", "Replicas and change data capture read this same log."],
    deeper: [["Keep going", ["ds-log|the append-only log as a shape", "replication|copies follow the log", "change-data-capture|other systems can follow it too"]]] });

  add("db-inside", "db-query-plan", { name: "Why is this query slow?", short: "Query plan", icon: "🐌",
    plain: "You say what you want, and the database decides how to get it. EXPLAIN shows you the plan it chose, and where the time goes.",
    why: "The same question can be answered by reading 3 rows or 3 million. Guessing which one happened wastes days.",
    like: "Asking the navigator for its route, rather than wondering why the trip took so long.",
    from: ["db-relational", "db-joins"], to: ["ds-btree"],
    pic: { split: [["Without an index", ["Seq Scan on orders", "reads 3,000,000 rows", "keeps 12", "900 ms"]], ["*With an index", ["Index Scan", "goes straight there", "reads 12", "0.2 ms"]]], cap: "Example numbers. Same question, same answer." },
    title: "Ask for the plan", lang: "sql", code: "EXPLAIN ANALYZE\nSELECT * FROM orders WHERE customer_id = 7;\n\n-- look for: Seq Scan on a big table,\n-- and \"rows=\" guesses far from the real count",
    gotchas: ["EXPLAIN ANALYZE really runs the query. Be careful with UPDATE and DELETE.", "Every index makes writes a little slower, so add the ones you need and drop the unused.", "A plan that is fine with 100 test rows says nothing about a million."],
    std: ["EXPLAIN; pg_stat_statements", "pg_stat_statements lists which queries use the most time overall. Start there."],
    deeper: [["Keep going", ["ds-btree|what an index looks like", "st-cache|when the answer can be reused"]]] });

  C.addCards({
    "st-database": { pic: { flow: ["Server|asks in a query", ">SELECT ...", "*Database|checks rules, finds rows", ">reads and writes", "Disk|survives a restart"], cap: "Many servers can ask at once. The database keeps them from tripping over each other." },
      deeper: [["Kinds of database", ["db-relational|tables and links. The usual choice", "db-document|whole objects, like JSON files", "db-keyvalue|one key, one value, very fast", "db-widecolumn|enormous amounts of writes", "db-graph|who is connected to whom", "db-timeseries|measurements over time", "db-search|find text, best match first", "db-vector|find by meaning", "db-columnar|totals and reports"]],
        ["How it works inside", ["db-transactions|all or nothing", "ds-btree|finding a row quickly", "db-query-plan|ask the database for its plan", "db-wal|note it first, then do it"]],
        ["When one is not enough", ["st-cache|stop asking the same thing", "rds-proxy|share connections", "replication|copies for reading and safety", "sharding|split it over servers"]]] },
    "aurora-postgres": { deeper: [["What kind it is", ["db-relational|tables, links and SQL", "db-transactions|all or nothing"]]] },
    "dynamodb": { deeper: [["What kind it is", ["db-keyvalue|look up by key", "db-widecolumn|a close relative", "hot-keys|its classic problem"]]] },
    "documentdb": { deeper: [["What kind it is", ["db-document|whole objects, like JSON files"]]] },
    "opensearch": { deeper: [["What kind it is", ["db-search|find text, best match first", "db-vector|it does meaning too"]]] },
    "elasticache-valkey": { deeper: [["What kind it is", ["db-keyvalue|one key, one value", "ds-sorted-set|its trick for leaderboards"]]] },
    "sharding": { deeper: [["Databases built for it", ["db-widecolumn|splits data by design", "db-keyvalue|easy to split by key"]]] }
  });
})(window.CATALOG);
