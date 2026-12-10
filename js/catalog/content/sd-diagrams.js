/* System design: one architecture diagram per question, with two numbered flows each.
   Shape (SCHEMA.md §6): { nodes: [{ id, label, icon, col 0-4, row 0-2, node? }], flows: [{ id, label, steps: [{ from, to, text }] }] }
   `node` links a box to a catalog node, so clicking it opens the seven-section explainer. */
CATALOG.addQuestionDiagrams({
  "q-url-shortener": {
    nodes: [
      { id: "user", label: "Browser", icon: "🧑‍💻", col: 0, row: 1, node: "client-spa" },
      { id: "cdn", label: "CloudFront", icon: "🌍", col: 1, row: 1, node: "cloudfront" },
      { id: "api", label: "API + Lambda", icon: "λ", col: 2, row: 1, node: "lambda" },
      { id: "cache", label: "DAX cache", icon: "⚡", col: 3, row: 2, node: "dax" },
      { id: "db", label: "DynamoDB", icon: "🗄️", col: 4, row: 1, node: "dynamodb" }
    ],
    flows: [
      { id: "create", label: "Create a short link", steps: [
        { from: "user", to: "cdn", text: "POST /links with the long URL and an Idempotency-Key" },
        { from: "cdn", to: "api", text: "Writes are never cached: forwarded to the API" },
        { from: "api", to: "db", text: "Pick a random 7-character base62 code and PutItem only if that code does not exist yet (conditional write)" },
        { from: "api", to: "db", text: "On the rare collision the write is rejected: pick a new code and try again" },
        { from: "api", to: "user", text: "201 Created: sho.rt/aZ3x9k2. A retry with the same key returns the same code" }
      ] },
      { id: "follow", label: "Follow a short link", steps: [
        { from: "user", to: "cdn", text: "GET /aZ3x9k2" },
        { from: "cdn", to: "api", text: "Not in the edge cache yet: ask the API" },
        { from: "api", to: "cache", text: "Look up the code in DAX: about 1 ms on a hit" },
        { from: "cache", to: "db", text: "On a miss, DAX reads DynamoDB and keeps the result" },
        { from: "api", to: "cdn", text: "302 redirect with a Cache-Control lifetime" },
        { from: "cdn", to: "user", text: "Redirect to the long URL; popular links are now answered at the edge" }
      ] }
    ]
  },
  "q-rate-limiter": {
    nodes: [
      { id: "client", label: "API client", icon: "🧑‍💻", col: 0, row: 1, node: "client-spa" },
      { id: "waf", label: "WAF rate rule", icon: "🧱", col: 1, row: 1, node: "waf" },
      { id: "alb", label: "ALB", icon: "⚖️", col: 2, row: 1, node: "alb" },
      { id: "svc", label: "Service + limiter", icon: "📦", col: 3, row: 1, node: "ecs-fargate" },
      { id: "redis", label: "Valkey counters", icon: "⚡", col: 3, row: 0, node: "elasticache-valkey" },
      { id: "rules", label: "Rules (DynamoDB)", icon: "📋", col: 4, row: 0, node: "dynamodb" },
      { id: "db", label: "Usage records", icon: "🗄️", col: 4, row: 2, node: "dynamodb" }
    ],
    flows: [
      { id: "allowed", label: "Request allowed", steps: [
        { from: "client", to: "waf", text: "Coarse per-IP rule at the edge passes" },
        { from: "waf", to: "alb", text: "Forwarded to the load balancer" },
        { from: "alb", to: "svc", text: "Request with the caller's API key" },
        { from: "svc", to: "rules", text: "Limit for this plan and endpoint, stored in DynamoDB and cached in memory for 30 s" },
        { from: "svc", to: "redis", text: "One Lua script refills the token bucket and takes a token, atomically" },
        { from: "svc", to: "client", text: "200 OK with RateLimit headers: 41 requests left" }
      ] },
      { id: "limited", label: "Request limited", steps: [
        { from: "client", to: "waf", text: "A burst from one API key, spread over many IPs, so the per-IP rule lets it through" },
        { from: "waf", to: "alb", text: "Forwarded to the load balancer" },
        { from: "alb", to: "svc", text: "Each request reaches a service instance" },
        { from: "svc", to: "redis", text: "The bucket is empty: no token to take" },
        { from: "svc", to: "client", text: "429 Too Many Requests with Retry-After: 2" },
        { from: "svc", to: "db", text: "Usage is written asynchronously for billing and dashboards" }
      ] }
    ]
  },
  "q-news-feed": {
    nodes: [
      { id: "app", label: "Mobile app", icon: "📱", col: 0, row: 1, node: "client-mobile" },
      { id: "bff", label: "Feed BFF", icon: "🧩", col: 1, row: 1, node: "bff" },
      { id: "post", label: "Post service", icon: "📝", col: 2, row: 0 },
      { id: "stream", label: "Kinesis stream", icon: "🌊", col: 3, row: 0, node: "kinesis" },
      { id: "fanout", label: "Fan-out workers", icon: "📣", col: 4, row: 0 },
      { id: "rank", label: "Ranking", icon: "🏅", col: 2, row: 2 },
      { id: "cache", label: "Feed cache", icon: "⚡", col: 3, row: 2, node: "elasticache-valkey" },
      { id: "db", label: "Posts table", icon: "🗄️", col: 4, row: 2, node: "dynamodb" }
    ],
    flows: [
      { id: "post", label: "Publish a post", steps: [
        { from: "app", to: "bff", text: "POST /posts" },
        { from: "bff", to: "post", text: "Create the post" },
        { from: "post", to: "db", text: "Store it once in the posts table" },
        { from: "post", to: "stream", text: "Emit a PostCreated event" },
        { from: "stream", to: "fanout", text: "Workers consume events in batches" },
        { from: "fanout", to: "cache", text: "Push the post id into each follower's feed list; skip accounts with millions of followers" }
      ] },
      { id: "read", label: "Read the feed", steps: [
        { from: "app", to: "bff", text: "GET /feed" },
        { from: "bff", to: "cache", text: "Read the precomputed list of post ids" },
        { from: "bff", to: "db", text: "Fetch those posts in one batch, plus recent posts from followed celebrities" },
        { from: "bff", to: "rank", text: "Merge, rank and filter" },
        { from: "bff", to: "app", text: "20 posts and a cursor; new posts arrive over server-sent events" }
      ] }
    ]
  },
  "q-chat": {
    nodes: [
      { id: "alice", label: "Alice's phone", icon: "📱", col: 0, row: 0, node: "client-mobile" },
      { id: "bob", label: "Bob's phone", icon: "📱", col: 0, row: 2, node: "client-mobile" },
      { id: "alb", label: "ALB", icon: "⚖️", col: 1, row: 1, node: "alb" },
      { id: "gw", label: "WebSocket gateway", icon: "🔌", col: 2, row: 1, node: "rt-websocket" },
      { id: "valkey", label: "Valkey pub/sub", icon: "⚡", col: 3, row: 0, node: "elasticache-valkey" },
      { id: "sns", label: "SNS mobile push", icon: "🔔", col: 4, row: 0, node: "sns" },
      { id: "msg", label: "Message service", icon: "💬", col: 3, row: 2 },
      { id: "db", label: "Messages table", icon: "🗄️", col: 4, row: 2, node: "dynamodb" }
    ],
    flows: [
      { id: "send", label: "Send to someone online", steps: [
        { from: "alice", to: "alb", text: "Message over Alice's WebSocket, with a client-generated id" },
        { from: "alb", to: "gw", text: "The connection stays on one gateway instance" },
        { from: "gw", to: "msg", text: "Hand the message to the message service" },
        { from: "msg", to: "db", text: "Store it sorted by conversation and time; the client id removes duplicates" },
        { from: "msg", to: "valkey", text: "Look up which gateway holds Bob's socket and publish to that gateway's channel" },
        { from: "valkey", to: "gw", text: "Bob's gateway instance is subscribed to its channel and receives the message" },
        { from: "gw", to: "bob", text: "Pushed down Bob's WebSocket; Bob's app sends a delivery receipt" }
      ] },
      { id: "offline", label: "Recipient offline", steps: [
        { from: "alice", to: "gw", text: "Alice sends while Bob's phone is asleep" },
        { from: "gw", to: "msg", text: "Store the message as usual" },
        { from: "msg", to: "valkey", text: "Is Bob connected anywhere? No entry in the presence map" },
        { from: "msg", to: "sns", text: "Send a mobile push notification instead" },
        { from: "sns", to: "bob", text: "The push arrives through Apple or Google's push service" },
        { from: "bob", to: "gw", text: "Bob opens the app and reconnects: \"the last message I have is 1042\"" },
        { from: "gw", to: "db", text: "Fetch everything after 1042 and send it in order" }
      ] }
    ]
  },
  "q-notifications": {
    nodes: [
      { id: "partner", label: "Producer service", icon: "🏢", col: 0, row: 1, node: "client-partner" },
      { id: "apigw", label: "API Gateway", icon: "🚪", col: 1, row: 1, node: "api-gateway" },
      { id: "intake", label: "Intake Lambda", icon: "λ", col: 2, row: 1, node: "lambda" },
      { id: "db", label: "Prefs + dedupe", icon: "🗄️", col: 3, row: 0, node: "dynamodb" },
      { id: "sns", label: "SNS topic", icon: "📣", col: 3, row: 1, node: "sns" },
      { id: "email", label: "Email queue+worker", icon: "✉️", col: 4, row: 0, node: "sqs" },
      { id: "push", label: "Push queue+worker", icon: "🔔", col: 4, row: 2, node: "sqs" },
      { id: "sms", label: "SMS queue+worker", icon: "💬", col: 4, row: 1, node: "sqs" },
      { id: "dlq", label: "SMS dead letters", icon: "🪦", col: 3, row: 2, node: "dlq" }
    ],
    flows: [
      { id: "send", label: "Send a notification", steps: [
        { from: "partner", to: "apigw", text: "POST /notify with a notification id" },
        { from: "apigw", to: "intake", text: "Authenticated and throttled per producer" },
        { from: "intake", to: "db", text: "Conditional write of the notification id makes a retry a no-op; read the user's channels and quiet hours" },
        { from: "intake", to: "sns", text: "Publish once, tagged with the channels to use" },
        { from: "sns", to: "email", text: "A subscription filter delivers it to the email queue" },
        { from: "sns", to: "push", text: "…and to the push queue. Each queue has its own retries, rate limit and dead-letter queue" },
        { from: "intake", to: "partner", text: "202 Accepted with the notification id" }
      ] },
      { id: "retry", label: "The SMS provider is down", steps: [
        { from: "sns", to: "sms", text: "The SMS copy lands in the SMS queue; email and push are unaffected" },
        { from: "sms", to: "dlq", text: "The provider keeps failing: after the maximum receives, the message moves to the SMS dead-letter queue" },
        { from: "dlq", to: "sms", text: "After the provider recovers, redrive the dead letters back into the SMS queue" },
        { from: "sms", to: "db", text: "A per-channel delivery record (id + sms) stops a second text if an earlier attempt did get through" }
      ] }
    ]
  },
  "q-file-upload": {
    nodes: [
      { id: "browser", label: "Browser", icon: "🧑‍💻", col: 0, row: 1, node: "client-spa" },
      { id: "api", label: "API + Lambda", icon: "λ", col: 1, row: 1, node: "lambda" },
      { id: "s3", label: "S3 bucket", icon: "🪣", col: 2, row: 0, node: "s3" },
      { id: "eb", label: "EventBridge", icon: "🚌", col: 3, row: 0, node: "eventbridge" },
      { id: "scan", label: "Virus scan", icon: "🦠", col: 4, row: 0 },
      { id: "thumb", label: "Thumbnailer", icon: "🖼️", col: 4, row: 1 },
      { id: "cdn", label: "CloudFront", icon: "🌍", col: 2, row: 2, node: "cloudfront" },
      { id: "db", label: "File records", icon: "🗄️", col: 3, row: 2, node: "dynamodb" }
    ],
    flows: [
      { id: "upload", label: "Upload a file", steps: [
        { from: "browser", to: "api", text: "POST /uploads with name, size and type" },
        { from: "api", to: "db", text: "Create a file record: status pending" },
        { from: "api", to: "browser", text: "A presigned PUT URL, valid for 5 minutes" },
        { from: "browser", to: "s3", text: "Upload straight to S3, in parts if the file is large; your servers never carry the bytes" },
        { from: "s3", to: "eb", text: "Object Created event" },
        { from: "eb", to: "scan", text: "Scan for malware" },
        { from: "eb", to: "thumb", text: "Make thumbnails for images" },
        { from: "scan", to: "db", text: "Status: clean (or quarantined)" }
      ] },
      { id: "download", label: "Download a file", steps: [
        { from: "browser", to: "api", text: "GET /files/123" },
        { from: "api", to: "db", text: "Check the caller may read this file" },
        { from: "api", to: "browser", text: "A signed CloudFront URL that expires" },
        { from: "browser", to: "cdn", text: "Download through the CDN" },
        { from: "cdn", to: "s3", text: "On a cache miss, fetch from the private bucket (origin access control)" }
      ] }
    ]
  },
  "q-video-streaming": {
    nodes: [
      { id: "creator", label: "Creator", icon: "🎬", col: 0, row: 0, node: "client-spa" },
      { id: "viewer", label: "Viewer", icon: "🍿", col: 0, row: 2, node: "client-spa" },
      { id: "api", label: "Video API", icon: "📦", col: 1, row: 1, node: "ecs-fargate" },
      { id: "raw", label: "S3: raw uploads", icon: "🪣", col: 2, row: 0, node: "s3" },
      { id: "jobs", label: "SQS jobs", icon: "📬", col: 3, row: 0, node: "sqs" },
      { id: "tx", label: "Transcoders", icon: "⚙️", col: 4, row: 0 },
      { id: "out", label: "S3: renditions", icon: "🪣", col: 4, row: 1, node: "s3" },
      { id: "cdn", label: "CloudFront", icon: "🌍", col: 2, row: 2, node: "cloudfront" },
      { id: "db", label: "Catalog (Aurora)", icon: "🐘", col: 3, row: 2, node: "aurora-postgres" }
    ],
    flows: [
      { id: "upload", label: "Upload and transcode", steps: [
        { from: "creator", to: "api", text: "Start an upload" },
        { from: "api", to: "creator", text: "Presigned multipart URLs" },
        { from: "creator", to: "raw", text: "Upload the original in chunks" },
        { from: "raw", to: "jobs", text: "One transcoding job per video" },
        { from: "jobs", to: "tx", text: "Workers pull jobs at their own pace" },
        { from: "tx", to: "out", text: "240p to 1080p renditions, cut into 4-second HLS segments, plus manifests" },
        { from: "tx", to: "db", text: "Status: ready to watch" }
      ] },
      { id: "watch", label: "Watch a video", steps: [
        { from: "viewer", to: "api", text: "GET /videos/42" },
        { from: "api", to: "db", text: "Title, rights and the manifest URL" },
        { from: "viewer", to: "cdn", text: "Fetch the master playlist, then segments" },
        { from: "cdn", to: "out", text: "Only cache misses reach S3; popular videos stay at the edge" },
        { from: "cdn", to: "viewer", text: "The player switches quality every few segments as bandwidth changes" }
      ] }
    ]
  },
  "q-typeahead": {
    nodes: [
      { id: "browser", label: "Browser", icon: "🧑‍💻", col: 0, row: 1, node: "client-spa" },
      { id: "cdn", label: "CloudFront", icon: "🌍", col: 1, row: 1, node: "cloudfront" },
      { id: "svc", label: "Suggest service", icon: "☸️", col: 2, row: 1, node: "eks" },
      { id: "cache", label: "Prefix cache", icon: "⚡", col: 3, row: 0, node: "elasticache-valkey" },
      { id: "index", label: "Prefix index", icon: "🌲", col: 3, row: 1 },
      { id: "stream", label: "Kinesis events", icon: "🌊", col: 3, row: 2, node: "kinesis" },
      { id: "builder", label: "Index builder", icon: "🏗️", col: 4, row: 2 },
      { id: "db", label: "Counts + snapshots", icon: "🗄️", col: 4, row: 0, node: "dynamodb" }
    ],
    flows: [
      { id: "query", label: "Show suggestions", steps: [
        { from: "browser", to: "cdn", text: "GET /suggest?q=pyth, sent 150 ms after typing pauses" },
        { from: "cdn", to: "svc", text: "Short edge cache missed: ask the service" },
        { from: "svc", to: "index", text: "Read this prefix's precomputed top 10 from the pod's in-memory index: no network hop" },
        { from: "svc", to: "cache", text: "A pod that is still loading its snapshot falls back to the hot-prefix answers cached in Valkey" },
        { from: "svc", to: "browser", text: "Top 10 suggestions in well under 100 ms, with a short Cache-Control so CloudFront answers hot prefixes" }
      ] },
      { id: "update", label: "Learn from searches", steps: [
        { from: "svc", to: "stream", text: "Log each submitted search" },
        { from: "stream", to: "builder", text: "Count searches per phrase in time windows" },
        { from: "builder", to: "db", text: "Store the counts and a new index snapshot (also copied to S3)" },
        { from: "builder", to: "index", text: "Every few hours, pods load the new snapshot and swap it in" },
        { from: "builder", to: "cache", text: "Expire the prefixes whose ranking changed, with staggered TTLs to avoid a stampede" }
      ] }
    ]
  },
  "q-ride-hailing": {
    nodes: [
      { id: "rider", label: "Rider app", icon: "🙋", col: 0, row: 0, node: "client-mobile" },
      { id: "driver", label: "Driver app", icon: "🚗", col: 0, row: 2, node: "client-mobile" },
      { id: "bff", label: "Mobile BFF", icon: "🧩", col: 1, row: 1, node: "bff" },
      { id: "match", label: "Matching", icon: "🤝", col: 2, row: 0 },
      { id: "loc", label: "Location service", icon: "📍", col: 2, row: 2 },
      { id: "geo", label: "Geo index", icon: "🗺️", col: 3, row: 1, node: "elasticache-valkey" },
      { id: "stream", label: "Kinesis pings", icon: "🌊", col: 3, row: 2, node: "kinesis" },
      { id: "trip", label: "Trip service", icon: "🧾", col: 3, row: 0, node: "saga" },
      { id: "db", label: "Trips table", icon: "🗄️", col: 4, row: 0, node: "dynamodb" }
    ],
    flows: [
      { id: "location", label: "Drivers report location", steps: [
        { from: "driver", to: "bff", text: "GPS position every 4 seconds" },
        { from: "bff", to: "loc", text: "Forward the ping" },
        { from: "loc", to: "geo", text: "Update the driver's position in the geo index (GEOADD)" },
        { from: "loc", to: "stream", text: "Stream pings for trip history and surge pricing" }
      ] },
      { id: "request", label: "Request a ride", steps: [
        { from: "rider", to: "bff", text: "Request a ride, with an idempotency key" },
        { from: "bff", to: "match", text: "Find a driver" },
        { from: "match", to: "geo", text: "Nearest available drivers within 2 km" },
        { from: "match", to: "driver", text: "Offer the trip to one driver at a time, 15-second timeout" },
        { from: "match", to: "trip", text: "Accepted: start the trip saga" },
        { from: "trip", to: "db", text: "Write the trip record" },
        { from: "trip", to: "rider", text: "Server-sent events: your driver is on the way" }
      ] }
    ]
  },
  "q-ticket-booking": {
    nodes: [
      { id: "user", label: "Fan's browser", icon: "🎟️", col: 0, row: 1, node: "client-spa" },
      { id: "room", label: "Waiting room", icon: "⏳", col: 1, row: 1, node: "backpressure" },
      { id: "svc", label: "Booking service", icon: "📦", col: 2, row: 1, node: "ecs-fargate" },
      { id: "holds", label: "Seat holds", icon: "⚡", col: 3, row: 0, node: "elasticache-valkey" },
      { id: "pay", label: "Payment provider", icon: "💳", col: 4, row: 0 },
      { id: "db", label: "Seats (Aurora)", icon: "🐘", col: 3, row: 2, node: "aurora-postgres" },
      { id: "queue", label: "SQS: tickets", icon: "📬", col: 4, row: 2, node: "sqs" },
      { id: "worker", label: "Ticket worker", icon: "🖨️", col: 4, row: 1 }
    ],
    flows: [
      { id: "book", label: "Book a seat in a flash sale", steps: [
        { from: "user", to: "room", text: "Join the sale: you are number 1,204 in line" },
        { from: "room", to: "svc", text: "Fans are let in at a rate the system can handle" },
        { from: "svc", to: "holds", text: "Hold seat A12: SET only if not already held, with a 10-minute expiry" },
        { from: "svc", to: "user", text: "Seat held for 10 minutes" },
        { from: "user", to: "svc", text: "Check out, with an idempotency key" },
        { from: "svc", to: "holds", text: "Is the hold still ours and unexpired?" },
        { from: "svc", to: "pay", text: "Charge the card while the fan waits, passing the idempotency key" },
        { from: "svc", to: "db", text: "One transaction: mark A12 sold only if it is still available; exactly one buyer wins" },
        { from: "svc", to: "queue", text: "Queue ticket generation and the confirmation email" },
        { from: "queue", to: "worker", text: "The worker issues the ticket and sends the email" }
      ] },
      { id: "conflict", label: "Two fans want the same seat", steps: [
        { from: "user", to: "svc", text: "A second fan tries to hold A12" },
        { from: "svc", to: "holds", text: "The hold fails: A12 is already held" },
        { from: "svc", to: "user", text: "409 Conflict: pick another seat. If the first fan never pays, the hold expires and A12 is back on sale" },
        { from: "svc", to: "pay", text: "If the seat write ever fails after a successful charge, the saga refunds the payment" }
      ] }
    ]
  },
  "q-payments": {
    nodes: [
      { id: "merchant", label: "Merchant", icon: "🏪", col: 0, row: 1, node: "client-partner" },
      { id: "api", label: "Payments API", icon: "📦", col: 1, row: 1, node: "ecs-fargate" },
      { id: "db", label: "Ledger (Aurora)", icon: "🐘", col: 2, row: 1, node: "aurora-postgres" },
      { id: "outbox", label: "Outbox table", icon: "📤", col: 2, row: 2, node: "transactional-outbox" },
      { id: "relay", label: "Outbox relay", icon: "🔁", col: 3, row: 2 },
      { id: "queue", label: "SQS commands", icon: "📬", col: 4, row: 2, node: "sqs" },
      { id: "worker", label: "Payment worker", icon: "⚙️", col: 4, row: 1 },
      { id: "psp", label: "Card provider", icon: "💳", col: 4, row: 0 },
      { id: "recon", label: "Reconciliation", icon: "🧮", col: 3, row: 0 }
    ],
    flows: [
      { id: "charge", label: "Charge a card", steps: [
        { from: "merchant", to: "api", text: "POST /charges with Idempotency-Key 7f3c" },
        { from: "api", to: "db", text: "One transaction: payment row (pending), the unique key, and an outbox row" },
        { from: "api", to: "merchant", text: "202 Accepted: payment pending" },
        { from: "outbox", to: "relay", text: "The relay reads new outbox rows" },
        { from: "relay", to: "queue", text: "Publish a ChargeRequested command" },
        { from: "queue", to: "worker", text: "A payment worker picks it up" },
        { from: "worker", to: "psp", text: "Authorise the card with the provider, passing the same idempotency key" },
        { from: "worker", to: "db", text: "One transaction: status succeeded, double-entry ledger lines, and an outbox row for the merchant's webhook" }
      ] },
      { id: "retry", label: "Retry and reconcile", steps: [
        { from: "merchant", to: "api", text: "The response timed out, so the merchant retries with the same key" },
        { from: "api", to: "db", text: "Key found: return the stored result" },
        { from: "api", to: "merchant", text: "The same response again; still one payment" },
        { from: "recon", to: "psp", text: "Nightly: download the provider's settlement file" },
        { from: "recon", to: "db", text: "Match every settled line with a ledger entry and flag differences" }
      ] }
    ]
  },
  "q-leaderboard": {
    nodes: [
      { id: "app", label: "Game app", icon: "🎮", col: 0, row: 1, node: "client-mobile" },
      { id: "bff", label: "Game BFF", icon: "🧩", col: 1, row: 1, node: "bff" },
      { id: "game", label: "Game service", icon: "🕹️", col: 2, row: 0 },
      { id: "stream", label: "Kinesis scores", icon: "🌊", col: 3, row: 0, node: "kinesis" },
      { id: "worker", label: "Score workers", icon: "⚙️", col: 4, row: 0 },
      { id: "zset", label: "Sorted sets", icon: "⚡", col: 3, row: 1, node: "elasticache-valkey" },
      { id: "db", label: "Score history", icon: "🗄️", col: 4, row: 2, node: "dynamodb" }
    ],
    flows: [
      { id: "score", label: "Submit a score", steps: [
        { from: "app", to: "bff", text: "Match finished: score 4,210" },
        { from: "bff", to: "game", text: "Check the result is plausible (anti-cheat)" },
        { from: "game", to: "stream", text: "Emit ScoreSubmitted" },
        { from: "stream", to: "worker", text: "Workers consume scores in batches" },
        { from: "worker", to: "zset", text: "ZADD GT: keep the player's best score in the season's sorted set" },
        { from: "worker", to: "db", text: "Keep a durable history of every score" }
      ] },
      { id: "read", label: "See my rank", steps: [
        { from: "app", to: "bff", text: "GET /leaderboard?around=me" },
        { from: "bff", to: "zset", text: "ZREVRANK for my position, then the five players above and below" },
        { from: "bff", to: "app", text: "Rank 1,834 of 2.1 million, with neighbours" },
        { from: "bff", to: "zset", text: "The global top 100 is read once and cached for 5 seconds" }
      ] }
    ]
  }
});
