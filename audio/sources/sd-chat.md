# System design: Design chat and messaging

> Audio id: `sd-chat`. Save the NotebookLM audio as `audio/sd-chat.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design chat and messaging

Let people send one-to-one and group messages that arrive instantly when the recipient is online, and are waiting for them when they come back online.

### Requirements
Functional:
- Send and receive one-to-one and group messages in real time
- Show online and offline presence
- Deliver messages sent while a user was offline, in order
- Show sent, delivered and read receipts

Non-functional:
- Online delivery in under 300 ms at the 99th percentile
- Messages in one conversation arrive in order
- No message is lost once the server acknowledges it
- Millions of concurrent open connections

### Back-of-envelope (illustrative)
- 10 million daily users
- 40 messages sent per user per day
- 20% of daily users online at peak, each holding one WebSocket
- 200 bytes per stored message, kept forever
- One server holds about 50,000 idle WebSockets

- Messages per second: 10M × 40 ÷ 86,400 s → ≈ 4,600 messages/s (peak 3×: ≈ 14,000/s)
- Concurrent connections: 10M × 20% → 2 million WebSockets
- Connection servers: 2M ÷ 50,000 per server → 40 servers (plan 60 for headroom and deploys)
- Storage per year: 10M × 40 × 365 × 200 B → ≈ 29 TB per year

### Recommended stack
- Request from: Mobile app (iOS / Android)
- Real-time pattern: WebSocket
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Middle layer: Direct to service (no middle layer)
- Compute: ECS on Fargate
- Architecture style: Microservices
- State: Stateful services
- Messaging: Amazon SNS
- Cache: ElastiCache (Valkey / Redis OSS)
- Database: Amazon DynamoDB
- Connection pooling: No connection pooler
- High availability: Multi-AZ (active-passive)

WebSockets need long-lived servers, so connection handlers run on Fargate behind an ALB, which supports WebSocket upgrades; Lambda behind an ALB cannot hold a socket. Each handler keeps its open sockets in memory (stateful), and ElastiCache for Valkey maps each user to the handler that holds their connection and carries presence and cross-server pub/sub. DynamoDB stores messages by conversation with a sortable message ID, and SNS sends mobile push for users with no open socket.

### Architecture flow: Send to someone online
1. Alice's phone → ALB: Message over Alice's WebSocket, with a client-generated id
2. ALB → WebSocket gateway: The connection stays on one gateway instance
3. WebSocket gateway → Message service: Hand the message to the message service
4. Message service → Messages table: Store it sorted by conversation and time; the client id removes duplicates
5. Message service → Valkey pub/sub: Look up which gateway holds Bob's socket and publish to that gateway's channel
6. Valkey pub/sub → WebSocket gateway: Bob's gateway instance is subscribed to its channel and receives the message
7. WebSocket gateway → Bob's phone: Pushed down Bob's WebSocket; Bob's app sends a delivery receipt

### Architecture flow: Recipient offline
1. Alice's phone → WebSocket gateway: Alice sends while Bob's phone is asleep
2. WebSocket gateway → Message service: Store the message as usual
3. Message service → Valkey pub/sub: Is Bob connected anywhere? No entry in the presence map
4. Message service → SNS mobile push: Send a mobile push notification instead
5. SNS mobile push → Bob's phone: The push arrives through Apple or Google's push service
6. Bob's phone → WebSocket gateway: Bob opens the app and reconnects: "the last message I have is 1042"
7. WebSocket gateway → Messages table: Fetch everything after 1042 and send it in order

### Building blocks used
- **Sharding and partitioning:** Messages are partitioned by conversation ID, so one conversation's history sits together and reads are a single range query.
- **Fan-out on write vs on read:** A group message must reach every member: deliver over sockets to online members and push to offline ones, so large groups cost one write per member.
- **Backpressure:** A slow client or a spike in a big group must not block the server; bounded per-connection buffers drop to push or catch-up sync when full.
- **Idempotency keys:** A client retries on a flaky network; a client-generated message ID makes the retry store one message, not two.
- **Replication (leader-follower, quorum):** Message history lives in a replicated store so a single node loss never loses an acknowledged message.

### Key trade-offs
- **WebSocket vs Server-Sent Events plus HTTP POST.** Pick WebSocket: When both directions are chatty and you want one connection and low overhead per message. Pick Server-Sent Events plus HTTP POST: When the server mostly pushes and sends are rare; SSE reconnects and proxies more simply.
- **Server-assigned order vs Client timestamps.** Pick Server-assigned order: Always for ordering: a per-conversation sequence number from the server gives one agreed order. Pick Client timestamps: Only for display hints; client clocks drift and cannot order messages from different senders.
- **Push on write (to each member's inbox) vs Store once per conversation.** Pick Push on write (to each member's inbox): For small groups and per-user features such as unread counts and delete-for-me. Pick Store once per conversation: For very large groups or channels, where one stored copy and a per-user read pointer is cheaper.

### Where it breaks
- **Reconnect storms.** A deploy or load balancer restart drops millions of sockets, and every client reconnects at the same moment. Handle it: Clients reconnect with exponential backoff and jitter, servers drain gracefully on deploy, and sync resumes from the last received sequence number.
- **Message loss and reordering.** A message accepted by one server may not reach the recipient's server, or arrives after a later one. Handle it: Persist before acknowledging, assign a per-conversation sequence number, and let clients ask for anything after the last sequence they saw.

### Scaling ladder
- **About 1K users:** One WebSocket server and one database; Presence kept in memory
- **About 1M users:** Several connection servers behind an ALB with a Valkey map of user to server; Pub/sub in Valkey to hop messages between servers; Push notifications for offline users
- **About 100M users:** Connection tier of hundreds of servers, split by Region; Conversations sharded by ID across many partitions; Presence moved to coarse updates (heartbeats every 30 s) and lazy lookups to cut write volume
