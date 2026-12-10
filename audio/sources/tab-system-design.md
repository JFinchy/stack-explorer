# System design tab: overview

> Audio id: `tab-system-design`. Save the NotebookLM audio as `audio/tab-system-design.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how classic system design questions map onto a small set of reusable building blocks, and how to reason about trade-offs.

## The System design tab at a glance

- **Building blocks:** Reusable techniques that answer most system design questions.

Each question card has requirements, a rough estimate, a recommended stack you can load into the Infrastructure tab, an architecture diagram stepped through flow by flow, trade-offs, failure modes and a scaling ladder.

- **Design a URL shortener:** Turn a long URL into a short code like sho.rt/x7Kp2, and send anyone who opens the code to the original URL. Building blocks: Hot keys, Rate limiting, Idempotency keys, Sharding and partitioning.
- **Design a rate limiter:** Limit how many requests each user or IP address can make in a time window across a fleet of servers, and answer 429 Too Many Requests with a Retry-After header when the limit is hit. Building blocks: Rate limiting, Sharding and partitioning, Hot keys, Replication (leader-follower, quorum).
- **Design a news feed:** Show each user a ranked, recent list of posts from the accounts they follow, and keep it fast even when one account has tens of millions of followers. Building blocks: Fan-out on write vs on read, Hot keys, CQRS, Backpressure, Sharding and partitioning.
- **Design chat and messaging:** Let people send one-to-one and group messages that arrive instantly when the recipient is online, and are waiting for them when they come back online. Building blocks: Sharding and partitioning, Fan-out on write vs on read, Backpressure, Idempotency keys, Replication (leader-follower, quorum).
- **Design a notification system:** Send push, email and SMS notifications to users from many internal services, respecting each user's preferences, retrying failures and never sending the same message twice. Building blocks: Fan-out on write vs on read, Idempotency keys, Backpressure, Transactional outbox, Rate limiting.
- **Design file upload and storage:** Let users upload files from a few kilobytes up to several gigabytes, check them for malware, process them (such as thumbnails), and serve them back securely. Building blocks: Presigned direct-to-S3 uploads, Idempotency keys, Backpressure, Rate limiting.
- **Design video streaming:** Let creators upload videos, convert them into several qualities, and let viewers play them smoothly on any device and network. Building blocks: Presigned direct-to-S3 uploads, Backpressure, Hot keys, Idempotency keys.
- **Design typeahead search:** As someone types in a search box, show the five most likely completions within a fraction of a second after each keystroke. Building blocks: Hot keys, Sharding and partitioning, Backpressure, Cache stampede.
- **Design ride-hailing and location:** Track drivers' live locations, match a rider with a nearby available driver, and show the driver's position on the rider's map during the trip. Building blocks: Sharding and partitioning, Hot keys, Backpressure, Saga, Idempotency keys.
- **Design ticket booking and a flash sale:** Sell a limited number of seats for a popular event when millions arrive at the same minute, without ever selling the same seat twice. Building blocks: Backpressure, Idempotency keys, Hot keys, Saga, Rate limiting.
- **Design a payment system:** Charge customers through an external payment provider, record every movement of money correctly, and never charge anyone twice or lose a payment, even when networks and services fail. Building blocks: Idempotency keys, Saga, Transactional outbox, Replication (leader-follower, quorum), CAP and PACELC.
- **Design a leaderboard:** Rank millions of players by score in real time, show the top 100 and any player's own rank, and keep up as scores change constantly. Building blocks: Sharding and partitioning, Hot keys, Consistent hashing, Backpressure, Replication (leader-follower, quorum).

Interactive widgets: Consistent hashing ring (Add or remove a server and count how many keys have to move.); Token bucket rate limiter (Each request spends a token. Tokens refill at a steady rate. No token means 429.); Fan-out on write vs on read (How one post reaches followers' feeds, and why celebrities break the simple answer.); Idempotency keys (The network drops the reply and the client retries the payment. Does the customer pay twice?)
