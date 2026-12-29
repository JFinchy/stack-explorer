# Start here: 4. Fixing scale

> Audio id: `st-scale`. Save the NotebookLM audio as `audio/st-scale.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on one server and one database run out. Each fix below answers a different kind of "too much", and each adds a new way to break.

## 4. Fixing scale

One server and one database run out. Each fix below answers a different kind of "too much", and each adds a new way to break.

### More servers and a load balancer (Load balance)

Run several identical servers and put one front door before them that spreads requests out.

**Why it exists:** Fixes too many requests, and survives one server dying.

**Analogy:** Opening more checkout lanes with someone directing the queue.

**Gotchas:**
- It does not help a slow database: all the new servers hit the same one.
- No healthy server behind it returns 503.

**Standard or tool:** Load balancing on the Infrastructure tab. Compare ALB, NLB and API Gateway.

### Cache

Keep a copy of popular answers somewhere fast or close, instead of working them out again.

**Why it exists:** Fixes the same reads repeated thousands of times, and long distances.

**Analogy:** Keeping milk in the fridge instead of visiting the farm.

**Gotchas:**
- Stale data: decide how old is acceptable.
- When a popular key expires, many requests hit the database at once.

**Standard or tool:** Caching band and the CDN. Both on the Infrastructure tab.

### Queue and background workers (Queue)

Write down the slow job, answer the user now, and let a worker do it in turn.

**Why it exists:** Fixes slow work and sudden spikes: emails, video processing, reports.

**Analogy:** An order ticket on the kitchen rail.

**Gotchas:**
- Jobs can be delivered twice: make them safe to repeat.
- A queue that only grows means workers cannot keep up.

**Standard or tool:** Async messaging on the Infrastructure tab. SQS, SNS, EventBridge, Kafka.

### Replicas and sharding (Copy & split)

Copy the database so more machines can answer reads, and split it into parts when one machine cannot hold or write it all.

**Why it exists:** Fixes too much data and too many reads or writes, and survives a machine failing.

**Analogy:** Photocopies of a popular book; an encyclopedia split into volumes.

**Gotchas:**
- Replicas lag, so a user may not see their own change right away.
- A bad shard key sends most traffic to one shard (a hot spot).

**Standard or tool:** System design building blocks. Replication, sharding, consistent hashing.
