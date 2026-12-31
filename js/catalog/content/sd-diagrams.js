/* System design: one architecture diagram per question, with two numbered flows each.
   Shape (SCHEMA.md §6):
   { summary, zones: [{ label, c0, r0, c1, r1, kind? }],
     nodes: [{ id, label, icon, col 0-4, row 0-2, role, tag, sub, glyph, node? }],
     flows: [{ id, label, steps: [{ from, to, tag, kind?, text }] }] }
   `node` links a box to a catalog node, so clicking it opens the seven-section explainer. */
CATALOG.addQuestionDiagrams({
  "q-url-shortener": {
    summary: "Short-link creation with conditional DynamoDB writes and low-latency edge/DAX redirect reads.",
    zones: [
      { label: "EDGE", c0: 1, r0: 1, c1: 1, r1: 1, kind: "default" },
      { label: "API & STORAGE", c0: 2, r0: 1, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "user", label: "Browser", icon: "🧑‍💻", col: 0, row: 1, role: "input", tag: "CLIENT", sub: "HTTPS / SPA", glyph: "browser", node: "client-spa" },
      { id: "cdn", label: "CloudFront", icon: "🌍", col: 1, row: 1, role: "backend", tag: "EDGE", sub: "302 edge cache", glyph: "globe", node: "cloudfront" },
      { id: "api", label: "API + Lambda", icon: "λ", col: 2, row: 1, role: "focal", tag: "API", sub: "base62 PutItem", glyph: "lambda", node: "lambda" },
      { id: "cache", label: "DAX cache", icon: "⚡", col: 3, row: 2, role: "store", tag: "CACHE", sub: "~1 ms DAX hit", glyph: "bolt", node: "dax" },
      { id: "db", label: "DynamoDB", icon: "🗄️", col: 4, row: 1, role: "store", tag: "STORE", sub: "pk: short_code", glyph: "db", node: "dynamodb" }
    ],
    flows: [
      { id: "create", label: "Create a short link", steps: [
        { from: "user", to: "cdn", tag: "POST /LINKS", kind: "link", text: "POST /links with the long URL and an Idempotency-Key" },
        { from: "cdn", to: "api", tag: "BYPASS CACHE", kind: "default", text: "Writes are never cached: forwarded to the API" },
        { from: "api", to: "db", tag: "PUT IF ABSENT", kind: "accent", text: "Pick a random 7-character base62 code and PutItem only if that code does not exist yet (conditional write)" },
        { from: "api", to: "db", tag: "RETRY CODE", kind: "async", text: "On the rare collision the write is rejected: pick a new code and try again" },
        { from: "api", to: "user", tag: "201 CREATED", kind: "async", text: "201 Created: sho.rt/aZ3x9k2. A retry with the same key returns the same code" }
      ] },
      { id: "follow", label: "Follow a short link", steps: [
        { from: "user", to: "cdn", tag: "GET /CODE", kind: "link", text: "GET /aZ3x9k2" },
        { from: "cdn", to: "api", tag: "EDGE MISS", kind: "default", text: "Not in the edge cache yet: ask the API" },
        { from: "api", to: "cache", tag: "DAX LOOKUP", kind: "accent", text: "Look up the code in DAX: about 1 ms on a hit" },
        { from: "cache", to: "db", tag: "MISS → DB", kind: "async", text: "On a miss, DAX reads DynamoDB and keeps the result" },
        { from: "api", to: "cdn", tag: "302 + TTL", kind: "async", text: "302 redirect with a short s-maxage and max-age=0: CloudFront may reuse it, the browser asks again" },
        { from: "cdn", to: "user", tag: "302 REDIRECT", kind: "link", text: "Redirect to the long URL; popular links are now answered at the edge, and clicks are counted from CloudFront's logs" }
      ] }
    ]
  },
  "q-rate-limiter": {
    summary: "Two-tier rate limiting combining coarse edge WAF rules with atomic per-key Valkey token buckets.",
    zones: [
      { label: "EDGE GATE", c0: 1, r0: 1, c1: 2, r1: 1, kind: "security" },
      { label: "LIMITER & STATE", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "client", label: "API client", icon: "🧑‍💻", col: 0, row: 1, role: "input", tag: "CLIENT", sub: "API key caller", glyph: "browser", node: "client-spa" },
      { id: "waf", label: "WAF rate rule", icon: "🧱", col: 1, row: 1, role: "backend", tag: "WAF", sub: "coarse per-IP", glyph: "shield", node: "waf" },
      { id: "alb", label: "ALB", icon: "⚖️", col: 2, row: 1, role: "backend", tag: "LB", sub: "TLS + L7 route", glyph: "lb", node: "alb" },
      { id: "svc", label: "Service + limiter", icon: "📦", col: 3, row: 1, role: "backend", tag: "SVC", sub: "Fargate + 30s map", glyph: "server", node: "ecs-fargate" },
      { id: "redis", label: "Valkey counters", icon: "⚡", col: 3, row: 0, role: "focal", tag: "CACHE", sub: "Lua token bucket", glyph: "bolt", node: "elasticache-valkey" },
      { id: "rules", label: "Rules (DynamoDB)", icon: "📋", col: 4, row: 0, role: "store", tag: "RULES", sub: "plan quotas", glyph: "db", node: "dynamodb" },
      { id: "db", label: "Usage records", icon: "🗄️", col: 4, row: 2, role: "store", tag: "STORE", sub: "async billing log", glyph: "db", node: "dynamodb" }
    ],
    flows: [
      { id: "allowed", label: "Request allowed", steps: [
        { from: "client", to: "waf", tag: "IP CHECK OK", kind: "link", text: "Coarse per-IP rule at the edge passes" },
        { from: "waf", to: "alb", tag: "FORWARD", kind: "default", text: "Forwarded to the load balancer" },
        { from: "alb", to: "svc", tag: "WITH API KEY", kind: "default", text: "Request with the caller's API key" },
        { from: "svc", to: "rules", tag: "LOAD QUOTA", kind: "async", text: "Limit for this plan and endpoint, stored in DynamoDB and cached in memory for 30 s" },
        { from: "svc", to: "redis", tag: "LUA TAKE", kind: "accent", text: "One Lua script refills the token bucket and takes a token, atomically" },
        { from: "svc", to: "client", tag: "200 + HEADERS", kind: "async", text: "200 OK with RateLimit headers: 41 requests left" }
      ] },
      { id: "limited", label: "Request limited", steps: [
        { from: "client", to: "waf", tag: "BURST OK", kind: "link", text: "A burst from one API key, spread over many IPs, so the per-IP rule lets it through" },
        { from: "waf", to: "alb", tag: "FORWARD", kind: "default", text: "Forwarded to the load balancer" },
        { from: "alb", to: "svc", tag: "ROUTE KEY", kind: "default", text: "Each request reaches a service instance" },
        { from: "svc", to: "redis", tag: "EMPTY BUCKET", kind: "accent", text: "The bucket is empty: no token to take" },
        { from: "svc", to: "client", tag: "429 RETRY", kind: "async", text: "429 Too Many Requests with Retry-After: 2" },
        { from: "svc", to: "db", tag: "LOG USAGE", kind: "async", text: "Usage is written asynchronously for billing and dashboards" }
      ] }
    ]
  },
  "q-news-feed": {
    summary: "Hybrid news feed separating async Kinesis fan-out on write from celebrity-merged feed reads.",
    zones: [
      { label: "WRITE / FAN-OUT", c0: 2, r0: 0, c1: 4, r1: 0, kind: "default" },
      { label: "READ / HYBRID", c0: 2, r0: 2, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "app", label: "Mobile app", icon: "📱", col: 0, row: 1, role: "input", tag: "CLIENT", sub: "REST + SSE stream", glyph: "phone", node: "client-mobile" },
      { id: "bff", label: "Feed BFF", icon: "🧩", col: 1, row: 1, role: "backend", tag: "BFF", sub: "timeline merger", glyph: "gateway", node: "bff" },
      { id: "post", label: "Post service", icon: "📝", col: 2, row: 0, role: "backend", tag: "SVC", sub: "validate + emit", glyph: "server" },
      { id: "stream", label: "Kinesis stream", icon: "🌊", col: 3, row: 0, role: "store", tag: "STREAM", sub: "PostCreated", glyph: "stream", node: "kinesis" },
      { id: "fanout", label: "Fan-out workers", icon: "📣", col: 4, row: 0, role: "backend", tag: "WORKER", sub: "skip celebrities", glyph: "worker" },
      { id: "rank", label: "Ranking", icon: "🏅", col: 2, row: 2, role: "backend", tag: "RANK", sub: "score + dedupe", glyph: "rank" },
      { id: "cache", label: "Feed cache", icon: "⚡", col: 3, row: 2, role: "focal", tag: "CACHE", sub: "Valkey feed IDs", glyph: "bolt", node: "elasticache-valkey" },
      { id: "db", label: "Posts table", icon: "🗄️", col: 4, row: 2, role: "store", tag: "STORE", sub: "DynamoDB posts", glyph: "db", node: "dynamodb" }
    ],
    flows: [
      { id: "post", label: "Publish a post", steps: [
        { from: "app", to: "bff", tag: "POST /POSTS", kind: "link", text: "POST /posts" },
        { from: "bff", to: "post", tag: "CREATE POST", kind: "default", text: "Create the post" },
        { from: "post", to: "db", tag: "WRITE ONCE", kind: "default", text: "Store it once in the posts table" },
        { from: "post", to: "stream", tag: "EMIT EVENT", kind: "async", text: "Emit a PostCreated event" },
        { from: "stream", to: "fanout", tag: "BATCH READ", kind: "async", text: "Workers consume events in batches" },
        { from: "fanout", to: "cache", tag: "FAN-OUT IDS", kind: "accent", text: "Push the post id into each follower's feed list; skip accounts with millions of followers" }
      ] },
      { id: "read", label: "Read the feed", steps: [
        { from: "app", to: "bff", tag: "GET /FEED", kind: "link", text: "GET /feed" },
        { from: "bff", to: "cache", tag: "PREBUILT IDS", kind: "accent", text: "Read the precomputed list of post ids" },
        { from: "bff", to: "db", tag: "BATCH + CELEB", kind: "default", text: "Fetch those posts in one batch, plus recent posts from followed celebrities" },
        { from: "bff", to: "rank", tag: "MERGE + RANK", kind: "default", text: "Merge, rank and filter" },
        { from: "bff", to: "app", tag: "20 + SSE", kind: "async", text: "20 posts and a cursor; new posts arrive over server-sent events" }
      ] }
    ]
  },
  "q-chat": {
    summary: "Real-time WebSocket chat using Valkey pub/sub for online routing and SNS push for offline devices.",
    zones: [
      { label: "GATEWAY TIER", c0: 1, r0: 1, c1: 2, r1: 1, kind: "default" },
      { label: "PRESENCE & PUSH", c0: 3, r0: 0, c1: 4, r1: 0, kind: "default" },
      { label: "PERSISTENCE", c0: 3, r0: 2, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "alice", label: "Alice's phone", icon: "📱", col: 0, row: 0, role: "input", tag: "CLIENT", sub: "WSS + client_id", glyph: "phone", node: "client-mobile" },
      { id: "bob", label: "Bob's phone", icon: "📱", col: 0, row: 2, role: "input", tag: "CLIENT", sub: "WSS + APNs/FCM", glyph: "phone", node: "client-mobile" },
      { id: "alb", label: "ALB", icon: "⚖️", col: 1, row: 1, role: "backend", tag: "LB", sub: "WS upgrade", glyph: "lb", node: "alb" },
      { id: "gw", label: "WebSocket gateway", icon: "🔌", col: 2, row: 1, role: "focal", tag: "GATEWAY", sub: "stateful sockets", glyph: "gateway", node: "rt-websocket" },
      { id: "valkey", label: "Valkey pub/sub", icon: "⚡", col: 3, row: 0, role: "focal", tag: "PUBSUB", sub: "gw channel map", glyph: "bolt", node: "elasticache-valkey" },
      { id: "sns", label: "SNS mobile push", icon: "🔔", col: 4, row: 0, role: "external", tag: "PUSH", sub: "APNs / FCM", glyph: "bell", node: "sns" },
      { id: "msg", label: "Message service", icon: "💬", col: 3, row: 2, role: "backend", tag: "SVC", sub: "dedupe + route", glyph: "server" },
      { id: "db", label: "Messages table", icon: "🗄️", col: 4, row: 2, role: "store", tag: "STORE", sub: "conv_id + seq", glyph: "db", node: "dynamodb" }
    ],
    flows: [
      { id: "send", label: "Send to someone online", steps: [
        { from: "alice", to: "alb", tag: "WSS SEND", kind: "link", text: "Message over Alice's WebSocket, with a client-generated id" },
        { from: "alb", to: "gw", tag: "PIN SOCKET", kind: "default", text: "The connection stays on one gateway instance" },
        { from: "gw", to: "msg", tag: "HANDOFF", kind: "default", text: "Hand the message to the message service" },
        { from: "msg", to: "db", tag: "DEDUPE + DB", kind: "default", text: "Store it sorted by conversation and time; the client id removes duplicates" },
        { from: "msg", to: "valkey", tag: "PUBLISH GW", kind: "accent", text: "Look up which gateway holds Bob's socket and publish to that gateway's channel" },
        { from: "valkey", to: "gw", tag: "CHANNEL PUSH", kind: "async", text: "Bob's gateway instance is subscribed to its channel and receives the message" },
        { from: "gw", to: "bob", tag: "DELIVER + ACK", kind: "async", text: "Pushed down Bob's WebSocket; Bob's app sends a delivery receipt" }
      ] },
      { id: "offline", label: "Recipient offline", steps: [
        { from: "alice", to: "gw", tag: "WSS SEND", kind: "link", text: "Alice sends while Bob's phone is asleep" },
        { from: "gw", to: "msg", tag: "PERSIST", kind: "default", text: "Store the message as usual" },
        { from: "msg", to: "valkey", tag: "NO PRESENCE", kind: "accent", text: "Is Bob connected anywhere? No entry in the presence map" },
        { from: "msg", to: "sns", tag: "MOBILE PUSH", kind: "async", text: "Send a mobile push notification instead" },
        { from: "sns", to: "bob", tag: "APNS / FCM", kind: "async", text: "The push arrives through Apple or Google's push service" },
        { from: "bob", to: "gw", tag: "SYNC > 1042", kind: "link", text: "Bob opens the app and reconnects: \"the last message I have is 1042\"" },
        { from: "gw", to: "db", tag: "CATCH UP", kind: "default", text: "Fetch everything after 1042 and send it in order" }
      ] }
    ]
  },
  "q-notifications": {
    summary: "Deduplicated notification intake fanning out via SNS to isolated SQS channel queues and a redrivable DLQ.",
    zones: [
      { label: "INTAKE", c0: 1, r0: 1, c1: 2, r1: 1, kind: "default" },
      { label: "FAN-OUT & ISOLATED QUEUES", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "partner", label: "Producer service", icon: "🏢", col: 0, row: 1, role: "input", tag: "PRODUCER", sub: "idempotent POST", glyph: "storefront", node: "client-partner" },
      { id: "apigw", label: "API Gateway", icon: "🚪", col: 1, row: 1, role: "backend", tag: "EDGE", sub: "auth + throttle", glyph: "gateway", node: "api-gateway" },
      { id: "intake", label: "Intake Lambda", icon: "λ", col: 2, row: 1, role: "backend", tag: "API", sub: "prefs + dedupe", glyph: "lambda", node: "lambda" },
      { id: "db", label: "Prefs + dedupe", icon: "🗄️", col: 3, row: 0, role: "store", tag: "STORE", sub: "cond. id write", glyph: "db", node: "dynamodb" },
      { id: "sns", label: "SNS topic", icon: "📣", col: 3, row: 1, role: "focal", tag: "FANOUT", sub: "filter policies", glyph: "bell", node: "sns" },
      { id: "email", label: "Email queue+worker", icon: "✉️", col: 4, row: 0, role: "backend", tag: "QUEUE", sub: "SQS + SES", glyph: "queue", node: "sqs" },
      { id: "sms", label: "SMS queue+worker", icon: "💬", col: 4, row: 1, role: "backend", tag: "QUEUE", sub: "SQS + SMS API", glyph: "queue", node: "sqs" },
      { id: "push", label: "Push queue+worker", icon: "🔔", col: 4, row: 2, role: "backend", tag: "QUEUE", sub: "SQS + APNs/FCM", glyph: "queue", node: "sqs" },
      { id: "dlq", label: "SMS dead letters", icon: "🪦", col: 3, row: 2, role: "focal", tag: "DLQ", sub: "redrive queue", glyph: "dlq", node: "dlq" }
    ],
    flows: [
      { id: "send", label: "Send a notification", steps: [
        { from: "partner", to: "apigw", tag: "POST /NOTIFY", kind: "link", text: "POST /notify with a notification id" },
        { from: "apigw", to: "intake", tag: "AUTH + RATE", kind: "default", text: "Authenticated and throttled per producer" },
        { from: "intake", to: "db", tag: "DEDUPE + PREF", kind: "default", text: "Conditional write of the notification id makes a retry a no-op; read the user's channels and quiet hours" },
        { from: "intake", to: "sns", tag: "PUBLISH ONCE", kind: "accent", text: "Publish once, tagged with the channels to use" },
        { from: "sns", to: "email", tag: "FILTER EMAIL", kind: "async", text: "A subscription filter delivers it to the email queue" },
        { from: "sns", to: "push", tag: "FILTER PUSH", kind: "async", text: "…and to the push queue. Each queue has its own retries, rate limit and dead-letter queue" },
        { from: "intake", to: "partner", tag: "202 ACCEPTED", kind: "async", text: "202 Accepted with the notification id" }
      ] },
      { id: "retry", label: "The SMS provider is down", steps: [
        { from: "sns", to: "sms", tag: "TO SMS", kind: "default", text: "The SMS copy lands in the SMS queue; email and push are unaffected" },
        { from: "sms", to: "dlq", tag: "MAX RETRIES", kind: "accent", text: "The provider keeps failing: after the maximum receives, the message moves to the SMS dead-letter queue" },
        { from: "dlq", to: "sms", tag: "REDRIVE", kind: "async", text: "After the provider recovers, redrive the dead letters back into the SMS queue" },
        { from: "sms", to: "db", tag: "DEDUPE SEND", kind: "default", text: "A per-channel delivery record (id + sms) stops a second text if an earlier attempt did get through" }
      ] }
    ]
  },
  "q-file-upload": {
    summary: "Direct-to-S3 presigned uploads paired with EventBridge virus scanning and signed CloudFront downloads.",
    zones: [
      { label: "DIRECT INGEST & ASYNC", c0: 2, r0: 0, c1: 4, r1: 1, kind: "default" },
      { label: "SIGNED DELIVERY", c0: 2, r0: 2, c1: 3, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "browser", label: "Browser", icon: "🧑‍💻", col: 0, row: 1, role: "input", tag: "CLIENT", sub: "multipart PUT", glyph: "browser", node: "client-spa" },
      { id: "api", label: "API + Lambda", icon: "λ", col: 1, row: 1, role: "backend", tag: "API", sub: "sign URLs only", glyph: "lambda", node: "lambda" },
      { id: "s3", label: "S3 bucket", icon: "🪣", col: 2, row: 0, role: "focal", tag: "OBJECT", sub: "private + OAC", glyph: "bucket", node: "s3" },
      { id: "eb", label: "EventBridge", icon: "🚌", col: 3, row: 0, role: "backend", tag: "BUS", sub: "ObjectCreated", glyph: "stream", node: "eventbridge" },
      { id: "scan", label: "Virus scan", icon: "🦠", col: 4, row: 0, role: "backend", tag: "WORKER", sub: "clean / quarantine", glyph: "scan" },
      { id: "thumb", label: "Thumbnailer", icon: "🖼️", col: 4, row: 1, role: "backend", tag: "WORKER", sub: "resize images", glyph: "image" },
      { id: "cdn", label: "CloudFront", icon: "🌍", col: 2, row: 2, role: "backend", tag: "EDGE", sub: "signed CDN URL", glyph: "globe", node: "cloudfront" },
      { id: "db", label: "File records", icon: "🗄️", col: 3, row: 2, role: "store", tag: "STORE", sub: "status + ACL", glyph: "db", node: "dynamodb" }
    ],
    flows: [
      { id: "upload", label: "Upload a file", steps: [
        { from: "browser", to: "api", tag: "POST /UPLOADS", kind: "link", text: "POST /uploads with name, size and type" },
        { from: "api", to: "db", tag: "STATUS PENDING", kind: "default", text: "Create a file record: status pending" },
        { from: "api", to: "browser", tag: "PRESIGNED PUT", kind: "async", text: "A presigned PUT URL, valid for 5 minutes" },
        { from: "browser", to: "s3", tag: "DIRECT UPLOAD", kind: "accent", text: "Upload straight to S3, in parts if the file is large; your servers never carry the bytes" },
        { from: "s3", to: "eb", tag: "OBJECT EVENT", kind: "async", text: "Object Created event" },
        { from: "eb", to: "scan", tag: "SCAN FILE", kind: "async", text: "Scan for malware" },
        { from: "eb", to: "thumb", tag: "THUMBNAILS", kind: "async", text: "Make thumbnails for images" },
        { from: "scan", to: "db", tag: "STATUS CLEAN", kind: "default", text: "Status: clean (or quarantined)" }
      ] },
      { id: "download", label: "Download a file", steps: [
        { from: "browser", to: "api", tag: "GET /FILE", kind: "link", text: "GET /files/123" },
        { from: "api", to: "db", tag: "CHECK ACL", kind: "default", text: "Check the caller may read this file" },
        { from: "api", to: "browser", tag: "SIGNED URL", kind: "async", text: "A signed CloudFront URL that expires" },
        { from: "browser", to: "cdn", tag: "GET VIA CDN", kind: "link", text: "Download through the CDN" },
        { from: "cdn", to: "s3", tag: "OAC ON MISS", kind: "accent", text: "On a cache miss, fetch from the private bucket (origin access control)" }
      ] }
    ]
  },
  "q-video-streaming": {
    summary: "Chunked video upload with SQS-driven adaptive HLS transcoding and CloudFront edge segment playback.",
    zones: [
      { label: "INGEST & TRANSCODE", c0: 2, r0: 0, c1: 4, r1: 1, kind: "default" },
      { label: "EDGE PLAYBACK", c0: 2, r0: 2, c1: 3, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "creator", label: "Creator", icon: "🎬", col: 0, row: 0, role: "input", tag: "CREATOR", sub: "multipart chunks", glyph: "video", node: "client-spa" },
      { id: "viewer", label: "Viewer", icon: "🍿", col: 0, row: 2, role: "input", tag: "VIEWER", sub: "ABR HLS player", glyph: "browser", node: "client-spa" },
      { id: "api", label: "Video API", icon: "📦", col: 1, row: 1, role: "backend", tag: "API", sub: "catalog + URLs", glyph: "server", node: "ecs-fargate" },
      { id: "raw", label: "S3: raw uploads", icon: "🪣", col: 2, row: 0, role: "store", tag: "OBJECT", sub: "source masters", glyph: "bucket", node: "s3" },
      { id: "jobs", label: "SQS jobs", icon: "📬", col: 3, row: 0, role: "store", tag: "QUEUE", sub: "1 job / video", glyph: "queue", node: "sqs" },
      { id: "tx", label: "Transcoders", icon: "⚙️", col: 4, row: 0, role: "focal", tag: "WORKER", sub: "240p-1080p HLS", glyph: "worker" },
      { id: "out", label: "S3: renditions", icon: "🪣", col: 4, row: 1, role: "store", tag: "OBJECT", sub: "4s .ts + .m3u8", glyph: "bucket", node: "s3" },
      { id: "cdn", label: "CloudFront", icon: "🌍", col: 2, row: 2, role: "focal", tag: "EDGE", sub: "cached segments", glyph: "globe", node: "cloudfront" },
      { id: "db", label: "Catalog (Aurora)", icon: "🐘", col: 3, row: 2, role: "store", tag: "STORE", sub: "rights + status", glyph: "db", node: "aurora-postgres" }
    ],
    flows: [
      { id: "upload", label: "Upload and transcode", steps: [
        { from: "creator", to: "api", tag: "INIT UPLOAD", kind: "link", text: "Start an upload" },
        { from: "api", to: "creator", tag: "PART URLS", kind: "async", text: "Presigned multipart URLs" },
        { from: "creator", to: "raw", tag: "PUT CHUNKS", kind: "link", text: "Upload the original in chunks" },
        { from: "raw", to: "jobs", tag: "ENQUEUE JOB", kind: "async", text: "One transcoding job per video" },
        { from: "jobs", to: "tx", tag: "PULL JOB", kind: "default", text: "Workers pull jobs at their own pace" },
        { from: "tx", to: "out", tag: "WRITE HLS 4S", kind: "accent", text: "240p to 1080p renditions, cut into 4-second HLS segments, plus manifests" },
        { from: "tx", to: "db", tag: "MARK READY", kind: "async", text: "Status: ready to watch" }
      ] },
      { id: "watch", label: "Watch a video", steps: [
        { from: "viewer", to: "api", tag: "GET /VIDEOS/42", kind: "link", text: "GET /videos/42" },
        { from: "api", to: "db", tag: "READ RIGHTS", kind: "default", text: "Title, rights and the manifest URL" },
        { from: "viewer", to: "cdn", tag: "FETCH .M3U8", kind: "link", text: "Fetch the master playlist, then segments" },
        { from: "cdn", to: "out", tag: "MISS TO S3", kind: "accent", text: "Only cache misses reach S3; popular videos stay at the edge" },
        { from: "cdn", to: "viewer", tag: "ABR SEGMENTS", kind: "async", text: "The player switches quality every few segments as bandwidth changes" }
      ] }
    ]
  },
  "q-typeahead": {
    summary: "Sub-100ms autocomplete via pod-local prefix tries backed by Valkey warm fallback and async Kinesis index rebuilds.",
    zones: [
      { label: "SERVING PATH", c0: 1, r0: 0, c1: 3, r1: 1, kind: "default" },
      { label: "ASYNC INDEX BUILD", c0: 3, r0: 2, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "browser", label: "Browser", icon: "🧑‍💻", col: 0, row: 1, role: "input", tag: "CLIENT", sub: "150 ms debounce", glyph: "browser", node: "client-spa" },
      { id: "cdn", label: "CloudFront", icon: "🌍", col: 1, row: 1, role: "backend", tag: "EDGE", sub: "short-TTL edge", glyph: "globe", node: "cloudfront" },
      { id: "svc", label: "Suggest service", icon: "☸️", col: 2, row: 1, role: "backend", tag: "EKS", sub: "EKS pods <100ms", glyph: "server", node: "eks" },
      { id: "cache", label: "Prefix cache", icon: "⚡", col: 3, row: 0, role: "store", tag: "CACHE", sub: "Valkey fallback", glyph: "bolt", node: "elasticache-valkey" },
      { id: "index", label: "Prefix index", icon: "🌲", col: 3, row: 1, role: "focal", tag: "INDEX", sub: "in-RAM top-10", glyph: "tree" },
      { id: "stream", label: "Kinesis events", icon: "🌊", col: 3, row: 2, role: "store", tag: "STREAM", sub: "search queries", glyph: "stream", node: "kinesis" },
      { id: "builder", label: "Index builder", icon: "🏗️", col: 4, row: 2, role: "backend", tag: "WORKER", sub: "windowed trie", glyph: "worker" },
      { id: "db", label: "Counts + snapshots", icon: "🗄️", col: 4, row: 0, role: "store", tag: "STORE", sub: "counts + S3 snap", glyph: "db", node: "dynamodb" }
    ],
    flows: [
      { id: "query", label: "Show suggestions", steps: [
        { from: "browser", to: "cdn", tag: "GET ?Q=PYTH", kind: "link", text: "GET /suggest?q=pyth, sent 150 ms after typing pauses" },
        { from: "cdn", to: "svc", tag: "EDGE MISS", kind: "default", text: "Short edge cache missed: ask the service" },
        { from: "svc", to: "index", tag: "0-HOP RAM", kind: "accent", text: "Read this prefix's precomputed top 10 from the pod's in-memory index: no network hop" },
        { from: "svc", to: "cache", tag: "WARM FALLBACK", kind: "async", text: "A pod that is still loading its snapshot falls back to the hot-prefix answers cached in Valkey" },
        { from: "svc", to: "browser", tag: "TOP 10 <100MS", kind: "async", text: "Top 10 suggestions in well under 100 ms, with a short Cache-Control so CloudFront answers hot prefixes" }
      ] },
      { id: "update", label: "Learn from searches", steps: [
        { from: "svc", to: "stream", tag: "LOG QUERY", kind: "async", text: "Log each submitted search" },
        { from: "stream", to: "builder", tag: "WINDOW", kind: "default", text: "Count searches per phrase in time windows" },
        { from: "builder", to: "db", tag: "SAVE SNAPSHOT", kind: "default", text: "Store the counts and a new index snapshot (also copied to S3)" },
        { from: "builder", to: "index", tag: "SWAP TRIE", kind: "accent", text: "Every few hours, pods load the new snapshot and swap it in" },
        { from: "builder", to: "cache", tag: "STAGGERED TTL", kind: "async", text: "Expire the prefixes whose ranking changed, with staggered TTLs to avoid a stampede" }
      ] }
    ]
  },
  "q-ride-hailing": {
    summary: "High-frequency driver GPS ingestion into a Valkey geospatial index paired with sequential trip matching.",
    zones: [
      { label: "DISPATCH & TRIPS", c0: 2, r0: 0, c1: 4, r1: 0, kind: "default" },
      { label: "LIVE LOCATION", c0: 2, r0: 1, c1: 3, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "rider", label: "Rider app", icon: "🙋", col: 0, row: 0, role: "input", tag: "CLIENT", sub: "SSE updates", glyph: "phone", node: "client-mobile" },
      { id: "driver", label: "Driver app", icon: "🚗", col: 0, row: 2, role: "input", tag: "DRIVER", sub: "GPS every 4s", glyph: "phone", node: "client-mobile" },
      { id: "bff", label: "Mobile BFF", icon: "🧩", col: 1, row: 1, role: "backend", tag: "BFF", sub: "auth + routing", glyph: "gateway", node: "bff" },
      { id: "match", label: "Matching", icon: "🤝", col: 2, row: 0, role: "backend", tag: "SVC", sub: "15s driver lock", glyph: "server" },
      { id: "trip", label: "Trip service", icon: "🧾", col: 3, row: 0, role: "backend", tag: "SAGA", sub: "trip state", glyph: "server", node: "saga" },
      { id: "db", label: "Trips table", icon: "🗄️", col: 4, row: 0, role: "store", tag: "STORE", sub: "DynamoDB trips", glyph: "db", node: "dynamodb" },
      { id: "geo", label: "Geo index", icon: "🗺️", col: 3, row: 1, role: "focal", tag: "GEO", sub: "GEOADD / 2km", glyph: "pin", node: "elasticache-valkey" },
      { id: "loc", label: "Location service", icon: "📍", col: 2, row: 2, role: "backend", tag: "SVC", sub: "ingest pings", glyph: "server" },
      { id: "stream", label: "Kinesis pings", icon: "🌊", col: 3, row: 2, role: "store", tag: "STREAM", sub: "surge + history", glyph: "stream", node: "kinesis" }
    ],
    flows: [
      { id: "location", label: "Drivers report location", steps: [
        { from: "driver", to: "bff", tag: "PING / 4S", kind: "link", text: "GPS position every 4 seconds" },
        { from: "bff", to: "loc", tag: "FORWARD PING", kind: "default", text: "Forward the ping" },
        { from: "loc", to: "geo", tag: "GEOADD", kind: "accent", text: "Update the driver's position in the geo index (GEOADD)" },
        { from: "loc", to: "stream", tag: "LOG TELEMETRY", kind: "async", text: "Stream pings for trip history and surge pricing" }
      ] },
      { id: "request", label: "Request a ride", steps: [
        { from: "rider", to: "bff", tag: "POST /RIDES", kind: "link", text: "Request a ride, with an idempotency key" },
        { from: "bff", to: "match", tag: "FIND DRIVER", kind: "default", text: "Find a driver" },
        { from: "match", to: "geo", tag: "RADIUS 2 KM", kind: "accent", text: "Nearest available drivers within 2 km" },
        { from: "match", to: "driver", tag: "15S OFFER", kind: "async", text: "Offer the trip to one driver at a time, 15-second timeout" },
        { from: "match", to: "trip", tag: "START SAGA", kind: "default", text: "Accepted: start the trip saga" },
        { from: "trip", to: "db", tag: "WRITE TRIP", kind: "default", text: "Write the trip record" },
        { from: "trip", to: "rider", tag: "SSE EN ROUTE", kind: "async", text: "Server-sent events: your driver is on the way" }
      ] }
    ]
  },
  "q-ticket-booking": {
    summary: "Flash-sale seat booking protected by a waiting room gate, atomic Valkey holds, and Aurora transactional seat claims.",
    zones: [
      { label: "BACKPRESSURE", c0: 1, r0: 1, c1: 1, r1: 1, kind: "security" },
      { label: "BOOKING & LOCKS", c0: 2, r0: 0, c1: 3, r1: 2, kind: "default" },
      { label: "FULFILLMENT", c0: 4, r0: 0, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "user", label: "Fan's browser", icon: "🎟️", col: 0, row: 1, role: "input", tag: "CLIENT", sub: "queue + checkout", glyph: "browser", node: "client-spa" },
      { id: "room", label: "Waiting room", icon: "⏳", col: 1, row: 1, role: "focal", tag: "GATE", sub: "admission rate", glyph: "clock", node: "backpressure" },
      { id: "svc", label: "Booking service", icon: "📦", col: 2, row: 1, role: "backend", tag: "SVC", sub: "Fargate saga", glyph: "server", node: "ecs-fargate" },
      { id: "holds", label: "Seat holds", icon: "⚡", col: 3, row: 0, role: "focal", tag: "LOCK", sub: "SET NX EX 300", glyph: "bolt", node: "elasticache-valkey" },
      { id: "pay", label: "Payment provider", icon: "💳", col: 4, row: 0, role: "external", tag: "EXT", sub: "card + idemp key", glyph: "card" },
      { id: "db", label: "Seats (Aurora)", icon: "🐘", col: 3, row: 2, role: "store", tag: "STORE", sub: "1 tx claim", glyph: "db", node: "aurora-postgres" },
      { id: "worker", label: "Ticket worker", icon: "🖨️", col: 4, row: 1, role: "backend", tag: "WORKER", sub: "PDF + email", glyph: "worker" },
      { id: "queue", label: "SQS: tickets", icon: "📬", col: 4, row: 2, role: "store", tag: "QUEUE", sub: "async issue", glyph: "queue", node: "sqs" }
    ],
    flows: [
      { id: "book", label: "Book a seat in a flash sale", steps: [
        { from: "user", to: "room", tag: "JOIN LINE", kind: "link", text: "Join the sale: you are number 1,204 in line" },
        { from: "room", to: "svc", tag: "ADMIT RATE", kind: "default", text: "Fans are let in at a rate the system can handle" },
        { from: "svc", to: "holds", tag: "HOLD 5 MIN", kind: "accent", text: "Hold seat A12: SET only if not already held, with a 5-minute expiry" },
        { from: "svc", to: "user", tag: "SEAT HELD", kind: "async", text: "Seat held for 5 minutes" },
        { from: "user", to: "svc", tag: "CHECKOUT KEY", kind: "link", text: "Check out, with an idempotency key" },
        { from: "svc", to: "holds", tag: "VERIFY HOLD", kind: "default", text: "Is the hold still ours and unexpired?" },
        { from: "svc", to: "pay", tag: "CHARGE CARD", kind: "link", text: "Charge the card while the fan waits, passing the idempotency key" },
        { from: "svc", to: "db", tag: "ATOMIC CLAIM", kind: "accent", text: "One transaction: mark A12 sold only if it is still available; exactly one buyer wins" },
        { from: "svc", to: "queue", tag: "QUEUE TICKET", kind: "async", text: "Queue ticket generation and the confirmation email" },
        { from: "queue", to: "worker", tag: "ISSUE EMAIL", kind: "async", text: "The worker issues the ticket and sends the email" }
      ] },
      { id: "conflict", label: "Two fans want the same seat", steps: [
        { from: "user", to: "svc", tag: "HOLD SEAT A12", kind: "link", text: "A second fan tries to hold A12" },
        { from: "svc", to: "holds", tag: "NX COLLISION", kind: "accent", text: "The hold fails: A12 is already held" },
        { from: "svc", to: "user", tag: "409 CONFLICT", kind: "async", text: "409 Conflict: pick another seat. If the first fan never pays, the hold expires and A12 is back on sale" },
        { from: "svc", to: "pay", tag: "SAGA REFUND", kind: "async", text: "If the seat write ever fails after a successful charge, the saga refunds the payment" }
      ] }
    ]
  },
  "q-payments": {
    summary: "Double-entry ledger and transactional outbox guaranteeing idempotent charges and nightly PSP reconciliation.",
    zones: [
      { label: "ATOMIC TX", c0: 2, r0: 1, c1: 2, r1: 2, kind: "tx" },
      { label: "ASYNC RELAY & PSP", c0: 3, r0: 0, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "merchant", label: "Merchant", icon: "🏪", col: 0, row: 1, role: "input", tag: "CLIENT", sub: "Idempotency-Key", glyph: "storefront", node: "client-partner" },
      { id: "api", label: "Payments API", icon: "📦", col: 1, row: 1, role: "backend", tag: "API", sub: "202 fast ack", glyph: "server", node: "ecs-fargate" },
      { id: "db", label: "Ledger (Aurora)", icon: "🐘", col: 2, row: 1, role: "focal", tag: "LEDGER", sub: "double-entry tx", glyph: "db", node: "aurora-postgres" },
      { id: "outbox", label: "Outbox table", icon: "📤", col: 2, row: 2, role: "focal", tag: "OUTBOX", sub: "same-tx event", glyph: "outbox", node: "transactional-outbox" },
      { id: "relay", label: "Outbox relay", icon: "🔁", col: 3, row: 2, role: "backend", tag: "RELAY", sub: "CDC / poll", glyph: "stream" },
      { id: "queue", label: "SQS commands", icon: "📬", col: 4, row: 2, role: "store", tag: "QUEUE", sub: "ChargeRequested", glyph: "queue", node: "sqs" },
      { id: "worker", label: "Payment worker", icon: "⚙️", col: 4, row: 1, role: "backend", tag: "WORKER", sub: "execute + settle", glyph: "worker" },
      { id: "psp", label: "Card provider", icon: "💳", col: 4, row: 0, role: "external", tag: "EXT", sub: "PSP auth + file", glyph: "card" },
      { id: "recon", label: "Reconciliation", icon: "🧮", col: 3, row: 0, role: "backend", tag: "BATCH", sub: "nightly audit", glyph: "calc" }
    ],
    flows: [
      { id: "charge", label: "Charge a card", steps: [
        { from: "merchant", to: "api", tag: "POST /CHARGES", kind: "link", text: "POST /charges with Idempotency-Key 7f3c" },
        { from: "api", to: "db", tag: "TX + OUTBOX", kind: "accent", text: "One transaction: payment row (pending), the unique key, and an outbox row" },
        { from: "api", to: "merchant", tag: "202 PENDING", kind: "async", text: "202 Accepted: payment pending" },
        { from: "outbox", to: "relay", tag: "POLL OUTBOX", kind: "async", text: "The relay reads new outbox rows" },
        { from: "relay", to: "queue", tag: "ENQUEUE CMD", kind: "async", text: "Publish a ChargeRequested command" },
        { from: "queue", to: "worker", tag: "CONSUME CMD", kind: "default", text: "A payment worker picks it up" },
        { from: "worker", to: "psp", tag: "AUTH + KEY", kind: "link", text: "Authorise the card with the provider, passing the same idempotency key" },
        { from: "worker", to: "db", tag: "POST LEDGER", kind: "accent", text: "One transaction: status succeeded, double-entry ledger lines, and an outbox row for the merchant's webhook" }
      ] },
      { id: "retry", label: "Retry and reconcile", steps: [
        { from: "merchant", to: "api", tag: "RETRY KEY", kind: "link", text: "The response timed out, so the merchant retries with the same key" },
        { from: "api", to: "db", tag: "READ KEY", kind: "accent", text: "Key found: return the stored result" },
        { from: "api", to: "merchant", tag: "SAME RESULT", kind: "async", text: "The same response again; still one payment" },
        { from: "recon", to: "psp", tag: "FETCH SETTLE", kind: "link", text: "Nightly: download the provider's settlement file" },
        { from: "recon", to: "db", tag: "MATCH LEDGER", kind: "default", text: "Match every settled line with a ledger entry and flag differences" }
      ] }
    ]
  },
  "q-leaderboard": {
    summary: "Async Kinesis score ingestion updating Valkey sorted sets with durable DynamoDB score history.",
    zones: [
      { label: "SCORE PIPELINE", c0: 2, r0: 0, c1: 4, r1: 0, kind: "default" },
      { label: "RANK & HISTORY", c0: 3, r0: 1, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "app", label: "Game app", icon: "🎮", col: 0, row: 1, role: "input", tag: "CLIENT", sub: "match score", glyph: "game", node: "client-mobile" },
      { id: "bff", label: "Game BFF", icon: "🧩", col: 1, row: 1, role: "backend", tag: "BFF", sub: "rank + top 100", glyph: "gateway", node: "bff" },
      { id: "game", label: "Game service", icon: "🕹️", col: 2, row: 0, role: "backend", tag: "SVC", sub: "anti-cheat check", glyph: "server" },
      { id: "stream", label: "Kinesis scores", icon: "🌊", col: 3, row: 0, role: "store", tag: "STREAM", sub: "ScoreSubmitted", glyph: "stream", node: "kinesis" },
      { id: "worker", label: "Score workers", icon: "⚙️", col: 4, row: 0, role: "backend", tag: "WORKER", sub: "batch consumer", glyph: "worker" },
      { id: "zset", label: "Sorted sets", icon: "⚡", col: 3, row: 1, role: "focal", tag: "RANK", sub: "ZADD GT / RANK", glyph: "rank", node: "elasticache-valkey" },
      { id: "db", label: "Score history", icon: "🗄️", col: 4, row: 2, role: "store", tag: "STORE", sub: "full audit log", glyph: "db", node: "dynamodb" }
    ],
    flows: [
      { id: "score", label: "Submit a score", steps: [
        { from: "app", to: "bff", tag: "POST SCORE", kind: "link", text: "Match finished: score 4,210" },
        { from: "bff", to: "game", tag: "ANTI-CHEAT", kind: "default", text: "Check the result is plausible (anti-cheat)" },
        { from: "game", to: "stream", tag: "EMIT SCORE", kind: "async", text: "Emit ScoreSubmitted" },
        { from: "stream", to: "worker", tag: "BATCH PULL", kind: "async", text: "Workers consume scores in batches" },
        { from: "worker", to: "zset", tag: "ZADD GT BEST", kind: "accent", text: "ZADD GT: keep the player's best score in the season's sorted set" },
        { from: "worker", to: "db", tag: "WRITE HISTORY", kind: "async", text: "Keep a durable history of every score" }
      ] },
      { id: "read", label: "See my rank", steps: [
        { from: "app", to: "bff", tag: "GET ?ME", kind: "link", text: "GET /leaderboard?around=me" },
        { from: "bff", to: "zset", tag: "ZREVRANK", kind: "accent", text: "ZREVRANK for my position, then the five players above and below" },
        { from: "bff", to: "app", tag: "RANK + PEERS", kind: "async", text: "Rank 1,834 of 2.1 million, with neighbours" },
        { from: "bff", to: "zset", tag: "TOP 100 (5S)", kind: "default", text: "The global top 100 is read once and cached for 5 seconds" }
      ] }
    ]
  }
});
