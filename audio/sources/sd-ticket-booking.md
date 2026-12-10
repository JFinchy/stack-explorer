# System design: Design ticket booking and a flash sale

> Audio id: `sd-ticket-booking`. Save the NotebookLM audio as `audio/sd-ticket-booking.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design ticket booking and a flash sale

Sell a limited number of seats for a popular event when millions arrive at the same minute, without ever selling the same seat twice.

### Requirements
Functional:
- Browse the seat map with availability
- Hold selected seats for 5 minutes while the buyer pays
- Release a hold automatically when it expires
- Complete the purchase and issue tickets
- Queue users fairly when demand exceeds capacity

Non-functional:
- A seat is never sold to two buyers
- The site survives a surge of 2 million users in one minute
- Holds expire reliably even if a server dies
- Users in the queue see their place and are not stuck on errors

### Back-of-envelope (illustrative)
- 50,000 seats for the event
- 2 million users arrive in the first minute
- A seat hold lasts 300 seconds
- The database can safely process about 1,000 hold or purchase transactions per second
- Admit 100 users per second into the buying flow

- Arrival rate: 2M users ÷ 60 s → ≈ 33,000 requests/s at the front door
- Win rate for a seat: 50,000 seats ÷ 2M users → 2.5%, so most users must wait or be told sold out
- Concurrent shoppers: 100 users/s × 300 s hold → ≈ 30,000 people in the buying flow at once
- Database headroom: 100 admits/s × ~4 transactions each (view, hold, pay, confirm) ÷ 1,000/s → ≈ 40% of capacity, leaving room for retries

### Recommended stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Middle layer: Direct to service (no middle layer)
- Compute: ECS on Fargate
- Architecture style: Microservices
- State: Stateless services
- Messaging: Amazon SQS
- Cache: ElastiCache (Valkey / Redis OSS)
- Database: Aurora / RDS for PostgreSQL
- Connection pooling: Amazon RDS Proxy
- High availability: Multi-AZ (active-passive)

Seat inventory needs strong consistency and multi-row transactions, which Aurora PostgreSQL provides, with a single writer to avoid cross-Region conflicts. A waiting room keeps the surge away from the database: CloudFront and WAF absorb the crowd, a queue admits users at a fixed rate, and Valkey stores queue position and short-lived holds. Fargate services use RDS Proxy to keep the connection count bounded, and SQS handles confirmation emails and ticket generation after payment.

### Architecture flow: Book a seat in a flash sale
1. Fan's browser → Waiting room: Join the sale: you are number 1,204 in line
2. Waiting room → Booking service: Fans are let in at a rate the system can handle
3. Booking service → Seat holds: Hold seat A12: SET only if not already held, with a 10-minute expiry
4. Booking service → Fan's browser: Seat held for 10 minutes
5. Fan's browser → Booking service: Check out, with an idempotency key
6. Booking service → Seat holds: Is the hold still ours and unexpired?
7. Booking service → Payment provider: Charge the card while the fan waits, passing the idempotency key
8. Booking service → Seats (Aurora): One transaction: mark A12 sold only if it is still available; exactly one buyer wins
9. Booking service → SQS: tickets: Queue ticket generation and the confirmation email
10. SQS: tickets → Ticket worker: The worker issues the ticket and sends the email

### Architecture flow: Two fans want the same seat
1. Fan's browser → Booking service: A second fan tries to hold A12
2. Booking service → Seat holds: The hold fails: A12 is already held
3. Booking service → Fan's browser: 409 Conflict: pick another seat. If the first fan never pays, the hold expires and A12 is back on sale
4. Booking service → Payment provider: If the seat write ever fails after a successful charge, the saga refunds the payment

### Building blocks used
- **Backpressure:** A virtual waiting room turns a 33,000 request/s spike into a steady 100 admits per second, so the database sees a rate it can handle.
- **Idempotency keys:** A buyer who double-clicks 'Pay' or retries after a timeout must not hold two seats or be charged twice.
- **Hot keys:** Everyone wants the same front-row seats, so a few rows take all the contention; per-seat conditional writes keep each conflict small and fast.
- **Saga:** Hold, charge, confirm and issue tickets span services; if payment fails the saga releases the hold, and if confirmation fails it refunds.
- **Rate limiting:** Per-IP and per-account limits stop bots from grabbing seats faster than people can.
- **Distributed locks and fencing tokens:** A seat hold is a short lease; a fencing token or conditional write in Aurora stops a buyer whose hold expired from still claiming the seat.

### Key trade-offs
- **Pessimistic locking (SELECT FOR UPDATE) vs Optimistic concurrency (conditional update).** Pick Pessimistic locking (SELECT FOR UPDATE): When contention per seat is high and you would rather make others wait than retry. Pick Optimistic concurrency (conditional update): When most attempts succeed: UPDATE ... WHERE status = 'available' either changes one row or none, with no long locks.
- **Hold seats with an expiry vs Buy immediately.** Pick Hold seats with an expiry: For real checkouts: the buyer has time to pay and the seat returns to the pool if they leave. Pick Buy immediately: For tiny inventories or when payment is a single tap, avoiding expiry bookkeeping.
- **First-come queue vs Random lottery.** Pick First-come queue: When fairness means arrival order and you can defend it against bots. Pick Random lottery: When a huge crowd arrives at an exact moment; picking randomly among early arrivals removes the reward for the fastest connection.

### Where it breaks
- **Double booking.** Two buyers read 'available' at the same time and both try to take the seat; without a safeguard both succeed. Handle it: Take the seat with a single conditional update or transaction (status must be 'available'), add a unique constraint on seat and event for sold seats, and treat zero rows updated as a lost race.
- **Surge hitting the database.** Millions of refreshes on the seat map overwhelm Aurora long before any seat is sold. Handle it: Serve the static map from CloudFront, show availability from a short-lived Valkey cache, and admit users through the waiting room at a fixed rate.
- **Holds that never expire.** A crashed server could leave seats held forever. Handle it: Store the hold's expiry time in the row, treat expired holds as available in the query, and sweep them with a periodic job.

### Scaling ladder
- **About 1K users:** One service and one PostgreSQL table with a status per seat; A conditional update prevents double booking
- **About 1M users:** Waiting room and admission control; Holds with expiry and a sweeper; Availability cached in Valkey for a few seconds
- **About 100M users:** Inventory sharded by event so each big sale has its own database partition; Bot detection, CAPTCHA and per-account purchase limits at WAF; Pre-scaled capacity and load tests before announced on-sale times
