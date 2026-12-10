# System design: Design a payment system

> Audio id: `sd-payments`. Save the NotebookLM audio as `audio/sd-payments.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design a payment system

Charge customers through an external payment provider, record every movement of money correctly, and never charge anyone twice or lose a payment, even when networks and services fail.

### Requirements
Functional:
- Create a payment for an order and charge through a payment provider
- Record every money movement in a double-entry ledger
- Support refunds and partial refunds
- Receive provider webhooks and update payment state
- Reconcile internal records with provider settlement files

Non-functional:
- A retried request never charges twice
- The ledger is append-only and always balances: debits equal credits
- No payment is lost if a service crashes mid-flow
- Correctness beats latency: a payment may take a few seconds

### Back-of-envelope (illustrative)
- 10 million payments per day, peak 10× the average
- 4 ledger entries per payment (for example authorization and capture, two sides each)
- 100 bytes per ledger entry, kept 7 years
- Idempotency records of 200 bytes kept 24 hours

- Payments per second: 10M ÷ 86,400 s → ≈ 116/s average (peak 10×: ≈ 1,160/s)
- Ledger writes per day: 10M × 4 entries → 40M rows per day
- Ledger storage: 40M × 100 B × 365 days × 7 years → ≈ 10 TB
- Idempotency store: 10M × 200 B → ≈ 2 GB for 24 hours

### Recommended stack
- Request from: Partner / third-party server
- Real-time pattern: Short polling
- Identity provider: Auth0 (by Okta)
- Load balancer / API entry: Application Load Balancer
- Middle layer: Direct to service (no middle layer)
- Compute: ECS on Fargate
- Architecture style: Microservices
- State: Stateless services
- Messaging: Amazon SQS
- Cache: No cache
- Database: Aurora / RDS for PostgreSQL
- Connection pooling: Amazon RDS Proxy
- High availability: Multi-AZ (active-passive)

Money needs ACID transactions and constraints, so Aurora PostgreSQL stores payments, idempotency keys and the double-entry ledger in one database where a single transaction can update state, write ledger entries and add an outbox row. Fargate services stay stateless, and RDS Proxy limits connections during peaks. The outbox publisher sends events to SQS, which drives provider calls, webhooks and reconciliation. A single-writer, multi-AZ database avoids the conflicts of multi-writer setups. There is no cache: stale reads on money are not worth the speed.

### Architecture flow: Charge a card
1. Merchant → Payments API: POST /charges with Idempotency-Key 7f3c
2. Payments API → Ledger (Aurora): One transaction: payment row (pending), the unique key, and an outbox row
3. Payments API → Merchant: 202 Accepted: payment pending
4. Outbox table → Outbox relay: The relay reads new outbox rows
5. Outbox relay → SQS commands: Publish a ChargeRequested command
6. SQS commands → Payment worker: A payment worker picks it up
7. Payment worker → Card provider: Authorise the card with the provider, passing the same idempotency key
8. Payment worker → Ledger (Aurora): One transaction: status succeeded, double-entry ledger lines, and an outbox row for the merchant's webhook

### Architecture flow: Retry and reconcile
1. Merchant → Payments API: The response timed out, so the merchant retries with the same key
2. Payments API → Ledger (Aurora): Key found: return the stored result
3. Payments API → Merchant: The same response again; still one payment
4. Reconciliation → Card provider: Nightly: download the provider's settlement file
5. Reconciliation → Ledger (Aurora): Match every settled line with a ledger entry and flag differences

### Building blocks used
- **Idempotency keys:** Clients send a key with each charge; the server stores key and result and replays the stored answer on a retry, so one intent means one charge.
- **Saga:** A payment crosses your database and an external provider, which cannot share a transaction; the saga defines each step and its compensation (void, refund).
- **Transactional outbox:** State change and 'payment succeeded' event are written in one transaction, so a crash can never leave one without the other.
- **Replication (leader-follower, quorum):** A synchronous multi-AZ storage layer means an acknowledged ledger write survives losing a node.
- **CAP and PACELC:** For money you choose consistency over availability in a partition: a request may fail and be retried, but the ledger must never disagree with itself.
- **Retries with backoff, jitter and timeouts:** Provider calls time out; retries with backoff and jitter, always with the same idempotency key, recover without a retry storm or a double charge.

### Key trade-offs
- **Synchronous provider call vs Asynchronous with webhook.** Pick Synchronous provider call: For simple flows where the caller can wait a few seconds for the result. Pick Asynchronous with webhook: When provider latency varies or 3-D Secure may need user action; return 'pending' and finish on the webhook.
- **Single ledger table vs Separate ledger per service.** Pick Single ledger table: When one team owns money movement and you want one place that always balances. Pick Separate ledger per service: When services own their own balances; then reconcile between them and accept eventual consistency.
- **Retry on timeout vs Query provider status first.** Pick Retry on timeout: Only with the same idempotency key at the provider, so the retry cannot create a second charge. Pick Query provider status first: When the provider has no idempotency support: look up the charge by your reference before sending again.

### Where it breaks
- **Duplicate charges.** A client or load balancer retries after a timeout, and without a safeguard the provider charges the card twice. Handle it: Require an idempotency key on every create, store it with a unique constraint before calling the provider, and pass it to the provider too.
- **Exactly-once is a myth.** Networks make delivery at-least-once or at-most-once; a crash between charging and recording leaves your state wrong. Handle it: Design for at-least-once with idempotent handlers: record intent first, use the outbox, and run reconciliation against provider settlement reports to catch and repair mismatches.
- **Webhooks arrive late, twice or out of order.** Providers retry webhooks, and a 'refunded' event can arrive before 'captured'. Handle it: Verify signatures, dedupe by provider event ID, and apply events through a state machine that ignores impossible or stale transitions.

### Scaling ladder
- **About 1K users:** One service, one PostgreSQL database, synchronous provider call; Idempotency key table from the start
- **About 1M users:** Outbox plus queue workers for provider calls and webhooks; Double-entry ledger with a daily balance check; Nightly reconciliation against settlement files
- **About 100M users:** Ledger and payments partitioned by merchant or account across database clusters; Multiple payment providers with routing and failover; Continuous reconciliation, fraud scoring and audit exports to S3
