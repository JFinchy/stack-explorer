# Start here: 5. Data shaped to what people want

> Audio id: `st-data`. Save the NotebookLM audio as `audio/st-data.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on people want different things from data: find one item, see what is near, rank, search, connect. Each want has a shape that answers it fast.

## 5. Data shaped to what people want

People want different things from data: find one item, see what is near, rank, search, connect. Each want has a shape that answers it fast.

**Interactive widget: What do you want? Pick a need.** Choose something a person wants and see which data structure answers it, and which database gives you that structure.

### Hash table (key-value) (Hash table)

Give it a key and it goes straight to the value, however many items there are.

**Why it exists:** Finding one thing by its exact id is the most common request of all.

**Analogy:** A coat check: hand in the ticket, get your coat.

**Gotchas:**
- It cannot answer "all keys between A and C".
- One very popular key overloads one machine.

**Standard or tool:** DynamoDB, Valkey/Redis. Caching and Data bands.

### B-tree index (B-tree)

Keeps keys in sorted order in a shallow tree, so finding one, or a range, takes only a few steps.

**Why it exists:** Databases on disk need to find rows without reading them all.

**Analogy:** The tabs in a dictionary.

**Gotchas:**
- Each index slows writes and uses space.
- Column order matters in a combined index.

**Standard or tool:** PostgreSQL, MySQL. Relational databases.

### Append-only log (Log)

New entries are only added at the end, in order. Readers remember how far they have got.

**Why it exists:** Keeps a history of what happened, and lets many consumers read at their own pace.

**Analogy:** A diary: you never rewrite yesterday.

**Gotchas:**
- It grows forever unless you set retention.
- Order is only guaranteed within one partition.

**Standard or tool:** Kafka, Kinesis. Async messaging band.

### Sorted set

Items with scores, kept in score order, so the top ten is always ready.

**Why it exists:** Sorting millions of rows on every page view is too slow.

**Analogy:** A leaderboard that rearranges itself.

**Gotchas:**
- It lives in memory: keep the source of truth elsewhere.
- Decide how ties are broken.

**Standard or tool:** Valkey/Redis. The leaderboard system design question.

### Inverted index (search) (Search index)

A list, for every word, of which documents contain it.

**Why it exists:** "Find documents mentioning refunds" would otherwise mean reading every document.

**Analogy:** The index at the back of a book.

**Gotchas:**
- The index trails the database slightly.
- Typos and word forms need configuration.

**Standard or tool:** OpenSearch, Elasticsearch, PostgreSQL full-text. Search, beside the Data band.

### Geospatial index (Geo index)

Turns a position into a code where nearby places share a prefix or a cell.

**Why it exists:** "Drivers near me" cannot compare against every driver on Earth.

**Analogy:** Postcodes: similar codes, nearby streets.

**Gotchas:**
- Neighbours can sit across a cell border: search adjacent cells too.
- Moving objects mean constant updates.

**Standard or tool:** PostGIS, geohash, H3, S2. The ride-hailing system design question.

### Graph

Things and the links between them, built for following links several steps out.

**Why it exists:** "Friends of friends" or "what depends on this" is about relationships, not rows.

**Analogy:** A map of who knows whom.

**Gotchas:**
- Very connected nodes make traversals explode.
- A relational database handles one or two hops well enough.

**Standard or tool:** Neo4j, Amazon Neptune. Reach for it when link-following is the main question.

### Vector index

Stores lists of numbers that stand for meaning, and finds the closest ones.

**Why it exists:** People ask for things "like this", not only things spelled like this.

**Analogy:** A record shop where similar music is shelved together.

**Gotchas:**
- Results are approximate by design.
- Changing the embedding model means rebuilding the index.

**Standard or tool:** pgvector, OpenSearch k-NN. See Retrieval on the AI tab.
