# Infrastructure: Async messaging

> Audio id: `infra-async`. Save the NotebookLM audio as `audio/infra-async.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on work that does not need to finish before the user gets an answer goes onto a queue or event bus.

## Async messaging

Work that does not need to finish before the user gets an answer goes onto a queue or event bus.

**Choice on the page: Messaging.** Options: Amazon SQS, Amazon SNS, Amazon EventBridge, Amazon Kinesis Data Streams, Amazon MSK (Apache Kafka).

**Interactive widget: Retries ending in the dead-letter queue.** A message that keeps failing is moved aside instead of blocking the queue forever.

**Warnings the page shows for some combinations:**
- Kinesis keeps order per shard and lets many consumers re-read the stream, but one bad record can block its shard until it is retried, skipped or expires.
- Kafka keeps events after they are read. Pick the event key carefully (it decides ordering and partition load) and choose enough partitions up front: adding them later remaps keys.
- SNS pushes each message to every subscriber and keeps nothing. Put an SQS queue behind each subscriber if consumers can be slow or offline.

### Amazon SQS (SQS)

A queue: one part of your system drops messages in, and another part takes them out later and processes them. Messages wait safely until someone picks them up.

**Why it exists:** The user should not wait for slow work like sending email or resizing images, and a traffic spike should not overwhelm your workers. A queue absorbs bursts and lets workers pull at their own pace.

**Analogy:** A ticket spindle in a restaurant kitchen: waiters add orders as fast as they come, and cooks take the next one when they are free.

**As a choice:** Durable queue where workers pull messages at their own pace.

Pros:
- Absorbs spikes and decouples producers from workers
- Simple, fully managed and very scalable
- Built-in retries and dead-letter queue support

Cons:
- At-least-once delivery means duplicates
- One consumer group per queue; no fan-out by itself
- Not for replaying history once messages are deleted

**Best for:** Background jobs and work queues where each message is processed once by one worker.

**Gotchas:**
- Standard queues deliver at least once and may deliver a message twice or out of order. Make consumers idempotent, or use a FIFO queue for ordering and deduplication.
- If processing takes longer than the visibility timeout (30 s by default), the message becomes visible again and a second worker processes it too.
- A consumer that crashes on a bad message sees it again and again until maxReceiveCount is reached. Without a dead-letter queue, it keeps retrying until retention expires.
- Use long polling (wait time up to 20 s) to cut empty receives. Throttling shows as a 400-range error such as ThrottlingException on some API calls, so batch sends.

**On Google Cloud:** Cloud Pub/Sub (pull subscription) or Cloud Tasks. Pub/Sub topics with a pull subscription behave like an SQS queue, and Pub/Sub topics also cover SNS-style fan-out in one service.

### Amazon SNS (SNS)

A broadcast channel: you publish one message to a topic and every subscriber gets its own copy. Subscribers can be queues, functions, web endpoints, email or mobile push.

**Why it exists:** When one event matters to several systems, the sender should not know about each of them. A topic lets you add or remove consumers without changing the publisher.

**Analogy:** A group chat announcement: you post once and everyone in the group receives it.

**As a choice:** Publish/subscribe topics that fan one message out to many subscribers.

Pros:
- One publish reaches many consumers
- Filter policies route by message attributes
- Delivers to queues, functions, HTTP, email and push

Cons:
- Does not hold a backlog for slow consumers
- Retries are limited, then the message is dropped without a DLQ
- Duplicates possible on standard topics

**Best for:** Broadcasting an event to several independent systems, usually paired with SQS.

**Gotchas:**
- SNS pushes and does not store messages for later. A subscriber that is down relies on delivery retries, so put an SQS queue between SNS and slow consumers.
- The usual fan-out is SNS to several SQS queues. The queue policy must allow the topic to send, or deliveries fail silently with an access denied error.
- Subscription filter policies drop messages that do not match. A typo in an attribute name means a subscriber receives nothing.
- Publish calls can be throttled (HTTP 429 Throttled) at very high rates, and standard topics can deliver duplicates.

**On Google Cloud:** Cloud Pub/Sub topics. Pub/Sub combines SNS and SQS: one topic with many subscriptions, each with its own backlog, which on AWS needs SNS plus SQS together.

### Amazon EventBridge (EventBridge)

An event router. Services publish events to a bus, and rules you write match events by their content and send them to targets such as functions, queues or other buses.

**Why it exists:** As systems grow, services need to react to each other's events without hard-coded connections. EventBridge lets you route by what the event says and also receives events from AWS services and SaaS partners.

**Analogy:** A mailroom sorter who reads each envelope and puts it in the right pigeonholes based on the rules on the wall.

**As a choice:** Serverless event bus that routes events to targets by content-based rules.

Pros:
- Routes by event content with no code
- Receives events from AWS services and SaaS partners
- Can archive and replay events

Cons:
- At-least-once and unordered
- Lower throughput focus than Kinesis for streams
- Events are small, and unmatched events vanish silently

**Best for:** Event-driven systems where many services react to business events and AWS service events.

**Gotchas:**
- An event matching no rule is dropped without any error. Test patterns carefully and keep a catch-all rule that archives events while you build.
- By default EventBridge retries a failed target for up to 24 hours or 185 attempts. Without a DLQ on the target, events that run out of retries are lost.
- Delivery is at least once and not ordered. Targets must handle duplicates.
- Event size is limited (1 MB, billed per 64 KB chunk), so send a reference such as an object key instead of a large payload.

**On Google Cloud:** Eventarc. Eventarc routes events from Google Cloud services to targets; for custom application events on Google Cloud, Pub/Sub is the more common choice.

### Amazon Kinesis Data Streams (Kinesis)

A stream: an ordered, replayable log of records that many readers can consume independently. Records are kept for a set time and split across shards (parallel lanes), each keeping its own order.

**Why it exists:** Some data arrives as a constant, high-volume flow, such as clicks, logs or sensor readings. A stream keeps order per key, lets several consumers read the same data, and lets you replay it after a bug.

**Analogy:** A conveyor belt with a camera recording it: workers pick items off in order, and you can rewind the tape to watch them again.

**As a choice:** Ordered, replayable stream shared by many consumers.

Pros:
- Order preserved per partition key
- Multiple consumers read the same data
- Replay within the retention window

Cons:
- A poison record can block its shard
- More design needed: shards, keys, hot partitions
- Retention is limited, so slow consumers lose data

**Best for:** High-volume event streams such as clickstreams, logs and telemetry that need ordering or replay.

**Gotchas:**
- Order is guaranteed only within a shard, so choose a partition key that spreads load. A hot key overloads one shard and returns ProvisionedThroughputExceededException.
- With a Lambda consumer, a failing batch is retried until it succeeds or the records expire, and it blocks the rest of that shard meanwhile. Set MaximumRetryAttempts, enable bisecting and add an on-failure destination.
- Records expire after the retention period (24 hours by default). A consumer that falls behind for longer loses data.
- It is more work to run than SQS. Use Kinesis when you need ordering, replay or several readers of one stream, not for a simple job queue.

**On Google Cloud:** Cloud Pub/Sub (with ordering keys) or Dataflow. Pub/Sub supports ordering keys and replay by seeking, so it covers many Kinesis use cases; Kafka-style streams on Google Cloud use Managed Service for Apache Kafka.

### Dead-letter queue (DLQ)

A holding queue for messages that failed too many times. Instead of retrying a bad message forever, the system moves it aside so you can inspect it later.

**Why it exists:** One malformed message can make a worker fail on every attempt, wasting capacity and hiding other problems. A dead-letter queue isolates that message and keeps the main flow moving, while preserving the data so you can fix and replay it.

**Analogy:** The returns shelf behind a shop counter: items that cannot be delivered are set aside for someone to look at, instead of going round the delivery route again.

**Gotchas:**
- A DLQ nobody watches just hides failures. Alarm on ApproximateNumberOfMessagesVisible > 0 and route it to a person.
- After you fix the bug, redrive the messages back to the source queue (the SQS console and API support redrive). Replaying without the fix just sends them back to the DLQ.
- Retention is counted from when the message was first enqueued, so set the DLQ retention longer than the source queue's, or messages can expire soon after they arrive.
- A standard queue needs a standard DLQ and a FIFO queue needs a FIFO DLQ. A mismatch fails at configuration time.

**On Google Cloud:** Pub/Sub dead-letter topic. A Pub/Sub subscription can forward undeliverable messages to a dead-letter topic after a set number of delivery attempts, the same idea as an SQS redrive policy.

### Amazon MSK (Apache Kafka) (MSK (Kafka))

A managed Apache Kafka cluster: an append-only log of events split into partitions. Producers write events, and any number of consumer groups read them at their own pace, as often as they like.

**Why it exists:** Kafka is the most widely used event streaming platform. Unlike a queue, reading does not delete: events stay for the retention period, so new services can replay history, and each consumer group keeps its own position. Ordering is guaranteed within a partition, chosen by the event key.

**Analogy:** A newspaper archive: every edition is kept on the shelf, and each reader keeps a bookmark at their own page.

**As a choice:** A replayable, partitioned event log with independent consumer groups.

Pros:
- Replay history for new consumers
- Many groups read the same events
- Huge ecosystem (Connect, Streams, schema registry)

Cons:
- Partitions and brokers to size
- No built-in dead-letter queue
- More to operate than SQS or Kinesis

**Best for:** Event-driven platforms where many teams consume the same events, change data capture, and streaming pipelines.

**Gotchas:**
- Parallelism is capped by partitions: a group with more consumers than partitions leaves the extras idle. Adding partitions later remaps keys, which breaks per-key ordering for a while.
- There is no built-in dead-letter queue. A poison event blocks its partition until your consumer skips it to a retry or dead-letter topic you build (Lambda can use an on-failure destination).
- With acks=1 or min.insync.replicas=1, a broker failure can lose acknowledged events; producers see NotEnoughReplicasException when too few replicas are in sync under the safer settings.
- Consumer lag is the metric to watch: a growing lag means consumers are falling behind and will lose events when retention expires.

**On Google Cloud:** Google Cloud Managed Service for Apache Kafka. A managed Kafka service; Pub/Sub is the serverless alternative without partitions to manage.

### Workflows and scheduled jobs (Step Functions, EventBridge Scheduler) (Workflows)

Step Functions runs multi-step processes as a state machine with retries, waits and branches, and keeps each run's history. EventBridge Scheduler starts jobs on a schedule or at a set time, like a managed cron.

**Why it exists:** Real processes span minutes to months: an order that waits for payment, then ships, then emails; a nightly report; a trial ending in 14 days. Coding that with queues and timers by hand is fragile; a workflow engine makes each step visible and retryable.

**Analogy:** A checklist on a clipboard that moves from desk to desk, recording who did what and resuming where it stopped after a fire drill.

**Gotchas:**
- Standard workflows are billed per state transition and keep history for up to a year; Express workflows are cheaper for high-volume, short runs but keep less history.
- A Task with no timeout waits forever when a worker crashes; always set TimeoutSeconds or a heartbeat.
- Schedules fire at least once: make the job idempotent, or a retried trigger charges or emails twice.
- Throttling on downstream APIs surfaces as Lambda.TooManyRequestsException or HTTP 429 inside a step; add Retry with backoff.

**On Google Cloud:** Workflows and Cloud Scheduler. Google Cloud Workflows orchestrates steps in YAML; Cloud Scheduler is managed cron.

### Transactional email (Amazon SES) (Email (SES))

Sends the emails your product depends on (sign-up confirmations, password resets, receipts) from your own domain, and reports bounces and complaints so you can stop mailing bad addresses.

**Why it exists:** Mail from a random server lands in spam. A sending service with your domain authenticated (SPF, DKIM, DMARC), managed IP reputation and bounce handling is how password-reset emails actually arrive.

**Analogy:** A franked envelope from a recognised courier instead of a handwritten note pushed through the door.

**Gotchas:**
- New accounts are in the sandbox: sends to unverified addresses fail with MessageRejected until production access is approved. Request it before launch day.
- Keep bounce and complaint rates low (SES reviews accounts above roughly 5% bounces or 0.1% complaints); process bounce notifications and suppress those addresses.
- Large mailbox providers require SPF, DKIM, DMARC and one-click unsubscribe for bulk senders; without them mail goes to spam or is rejected.
- Send marketing and transactional mail from separate subdomains or configuration sets, so a campaign's complaints do not block password resets.

**On Google Cloud:** No first-party transactional email. Google Cloud customers usually use a partner such as SendGrid, Mailgun or Postmark from Cloud Marketplace.
