# System design: Design a notification system

> Audio id: `sd-notifications`. Save the NotebookLM audio as `audio/sd-notifications.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design a notification system

Send push, email and SMS notifications to users from many internal services, respecting each user's preferences, retrying failures and never sending the same message twice.

### Requirements
Functional:
- Accept notification requests from internal services through one API
- Send by push, email and SMS
- Respect per-user channel preferences and quiet hours
- Retry failures and park permanent failures for inspection
- Support scheduled and bulk sends

Non-functional:
- Transactional messages (password reset) arrive within seconds
- A given notification is sent at most once per channel (deduplicated)
- A bulk campaign does not delay transactional messages
- A slow or failing provider does not lose messages

### Back-of-envelope (illustrative)
- 50 million users
- 5 notifications per user per day
- A marketing blast to 10 million users over 10 minutes
- 300 bytes per delivery log record, kept 30 days
- Dedupe keys of 50 bytes kept 24 hours

- Average rate: 50M × 5 ÷ 86,400 s → ≈ 2,900 notifications/s
- Blast rate: 10M ÷ (10 × 60 s) → ≈ 16,700 sends/s
- Delivery log storage: 250M/day × 300 B × 30 days → ≈ 2.3 TB
- Dedupe key memory: 250M/day × 50 B → ≈ 12.5 GB

### Recommended stack
- Request from: Partner / third-party server
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Amazon API Gateway
- Middle layer: Direct to service (no middle layer)
- Compute: AWS Lambda
- Architecture style: Microservices
- State: Stateless services
- Messaging: Amazon SNS
- Cache: No cache
- Database: Amazon DynamoDB
- Connection pooling: No connection pooler
- High availability: Multi-Region

Producers are internal services, so API Gateway with Lambda gives an authenticated intake with no servers to run. SNS fans a request out to one SQS queue per channel (push, email, SMS), so each channel has its own retry policy, rate limit and dead-letter queue, and a slow SMS provider never blocks push. Lambda workers scale with queue depth, and DynamoDB holds preferences, dedupe keys with a TTL, and the delivery log, with global tables for Regional resilience.

### Architecture flow: Send a notification
1. Producer service → API Gateway: POST /notify with a notification id
2. API Gateway → Intake Lambda: Authenticated and throttled per producer
3. Intake Lambda → Prefs + dedupe: Conditional write of the notification id makes a retry a no-op; read the user's channels and quiet hours
4. Intake Lambda → SNS topic: Publish once, tagged with the channels to use
5. SNS topic → Email queue+worker: A subscription filter delivers it to the email queue
6. SNS topic → Push queue+worker: …and to the push queue. Each queue has its own retries, rate limit and dead-letter queue
7. Intake Lambda → Producer service: 202 Accepted with the notification id

### Architecture flow: The SMS provider is down
1. SNS topic → SMS queue+worker: The SMS copy lands in the SMS queue; email and push are unaffected
2. SMS queue+worker → SMS dead letters: The provider keeps failing: after the maximum receives, the message moves to the SMS dead-letter queue
3. SMS dead letters → SMS queue+worker: After the provider recovers, redrive the dead letters back into the SMS queue
4. SMS queue+worker → Prefs + dedupe: A per-channel delivery record (id + sms) stops a second text if an earlier attempt did get through

### Building blocks used
- **Fan-out on write vs on read:** One event becomes up to three channel messages, and a campaign becomes millions; topics and per-channel queues separate those paths.
- **Idempotency keys:** Producers retry; a notification ID with a conditional write in DynamoDB makes the second attempt a no-op.
- **Backpressure:** Queues absorb a blast; workers are capped by each provider's rate limit so you do not get throttled or blocked.
- **Transactional outbox:** A service that changes its database and then publishes a notification can lose the notification if it crashes between the two; an outbox table makes both atomic.
- **Rate limiting:** Per-user limits stop a bug or a loop from sending one person 500 messages, and per-provider limits protect sender reputation.

### Key trade-offs
- **At-least-once with dedupe vs At-most-once.** Pick At-least-once with dedupe: For anything the user must receive, such as security alerts and receipts; pair it with an idempotency key. Pick At-most-once: For low-value promotions, where a lost message is better than a duplicate.
- **Separate queue per channel and priority vs One shared queue.** Pick Separate queue per channel and priority: Almost always: transactional mail should never wait behind a campaign, and each provider has its own limits. Pick One shared queue: Only for a prototype with one channel and low volume.
- **Check preferences at send time vs Check preferences at request time.** Pick Check preferences at send time: When the user may change settings between request and send, such as scheduled messages. Pick Check preferences at request time: When you want to reject early and save queue work; combine with a send-time check for scheduled sends.

### Where it breaks
- **Retry storms and poison messages.** A provider outage makes every message fail and retry, multiplying load; one malformed message can retry forever. Handle it: Retry with exponential backoff and jitter, cap attempts, and move the message to a dead-letter queue with an alarm and a redrive tool.
- **Duplicate sends.** Queues deliver at least once and producers retry, so the same push can arrive twice. Handle it: Write a dedupe key (notification ID plus channel) with a conditional put and a 24-hour TTL before calling the provider.

### Scaling ladder
- **About 1K users:** One Lambda calls the push, email and SMS providers directly; Preferences in a single table
- **About 1M users:** SNS to per-channel SQS queues with dead-letter queues; Dedupe table with TTL; Separate high and low priority queues
- **About 100M users:** Campaign service that batches and paces bulk sends against provider quotas; Multi-Region DynamoDB and per-Region workers; Delivery events (bounce, open, unsubscribe) stream back to update preferences and suppression lists
