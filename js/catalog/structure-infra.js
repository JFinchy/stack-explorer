/* Structure for the Infrastructure and System design tabs: layout, pickers, toggles,
   widgets, the request flow and cross-layer rules. Content (node text) lives elsewhere. */
(function (C) {
  "use strict";

  C.addLayers([
    { id: "clients", tab: "infra", title: "Clients", blurb: "Where requests start: an app on a phone, a single-page app in a browser, or another company's server.",
      pickers: ["client"], rows: [{ nodes: ["client-mobile", "client-spa", "client-partner"] }] },
    { id: "realtime", tab: "infra", title: "Real-time pattern", blurb: "How the client hears about new data: keep asking, wait for an answer, or keep a connection open.",
      pickers: ["realtime"], widgets: ["realtime-timeline"], rows: [{ right: ["slot:realtime"] }] },
    { id: "edge", tab: "infra", title: "Edge and DNS", blurb: "AWS's global network in front of your app: it absorbs attacks, filters bad requests and serves cached copies close to the user.",
      rows: [{ spine: "shield" }, { spine: "waf" }, { spine: "cloudfront", left: ["route53"] }] },
    { id: "auth", tab: "infra", title: "Identity and auth", blurb: "Who is calling? An identity provider signs a token at login, and every later request carries it.",
      pickers: ["idp"], widgets: ["jwt-anatomy", "auth-modes"], rows: [{ left: ["jwt"], right: ["slot:idp"] }] },
    { id: "network", tab: "infra", vpc: true, title: "Network boundary (VPC)", blurb: "Your private network in AWS. Everything below this line lives inside it, split into public and private subnets.",
      widgets: ["cidr-grid", "subnets-az"], rows: [{ spine: "igw", right: ["nat-gateway"] }, { wall: "nacl-public" }, { wall: "sg-lb" }] },
    { id: "load-balancing", tab: "infra", vpc: true, title: "Load balancing and API entry", blurb: "The front door to your services: it spreads traffic across healthy copies of your app.",
      pickers: ["lb"], rows: [{ spine: "slot:lb", right: ["eks-ingress-controller"] }] },
    { id: "middle", tab: "infra", vpc: true, title: "Middle layer", blurb: "An optional layer that shapes requests for each client before they reach your services.",
      pickers: ["middle"], widgets: ["dataloader"], rows: [{ wall: "nacl-private" }, { wall: "sg-app" }, { spine: "slot:middle", right: ["dataloader"] }] },
    { id: "compute", tab: "infra", vpc: true, title: "Compute", blurb: "Where your code runs. The choice decides how you scale, pay and deploy.",
      pickers: ["compute", "arch", "state"], widgets: ["throughput"], rows: [{ spine: "slot:compute", left: ["circuit-breaker"], right: ["feature-flags"] }] },
    { id: "async", tab: "infra", vpc: true, title: "Async messaging", blurb: "Work that does not need to finish before the user gets an answer goes onto a queue or event bus.",
      pickers: ["queue"], widgets: ["dlq-retries"], rows: [{ right: ["slot:queue", "dlq"] }] },
    { id: "caching", tab: "infra", vpc: true, title: "Caching", blurb: "A fast in-memory copy of hot data, checked before the database.",
      pickers: ["cache"], widgets: ["cache-aside"], rows: [{ wall: "sg-data" }, { spine: "slot:cache", left: ["cache-aside"] }] },
    { id: "data", tab: "infra", vpc: true, title: "Data", blurb: "Where data lives for good: a database for records, object storage for files.",
      pickers: ["db", "pooling", "ha"], widgets: ["ha"], rows: [{ spine: "slot:pooling" }, { spine: "slot:db", right: ["s3"] }] },
    { id: "rail", tab: "infra", rail: true, title: "Cross-cutting", blurb: "Services every layer uses: permissions, secrets, encryption, logs and AI.",
      rows: [{ nodes: ["iam", "secrets-manager", "kms", "cloudwatch", "bedrock"] }] },
    { id: "building-blocks", tab: "system-design", hidden: true, title: "Building blocks", blurb: "Reusable techniques that answer most system design questions.", rows: [] }
  ]);

  C.addPickers({
    client: { id: "client", tab: "infra", layer: "clients", label: "Request from", display: "segmented",
      options: ["client-mobile", "client-spa", "client-partner"], default: "client-spa" },
    realtime: { id: "realtime", tab: "infra", layer: "realtime", label: "Real-time pattern", display: "cards",
      options: ["rt-short-polling", "rt-long-polling", "rt-sse", "rt-websocket"], default: "rt-short-polling" },
    idp: { id: "idp", tab: "infra", layer: "auth", label: "Identity provider", display: "cards",
      options: ["auth0", "cognito", "okta", "roll-your-own-auth"], default: "cognito" },
    lb: { id: "lb", tab: "infra", layer: "load-balancing", label: "Load balancer / API entry", display: "cards",
      options: ["alb", "nlb", "api-gateway"], default: "alb" },
    middle: { id: "middle", tab: "infra", layer: "middle", label: "Middle layer", display: "cards",
      options: ["graphql-gateway", "bff", "direct-to-service"], default: "bff" },
    compute: { id: "compute", tab: "infra", layer: "compute", label: "Compute", display: "cards",
      options: ["ecs-fargate", "eks", "lambda"], default: "ecs-fargate" },
    arch: { id: "arch", tab: "infra", layer: "compute", label: "Architecture style", display: "cards",
      options: ["monolith", "microservices"], default: "monolith" },
    state: { id: "state", tab: "infra", layer: "compute", label: "State", display: "cards",
      options: ["stateless", "stateful"], default: "stateless" },
    queue: { id: "queue", tab: "infra", layer: "async", label: "Messaging", display: "cards",
      options: ["sqs", "sns", "eventbridge", "kinesis"], default: "sqs" },
    cache: { id: "cache", tab: "infra", layer: "caching", label: "Cache", display: "cards",
      options: ["elasticache-valkey", "elasticache-memcached", "dax", "no-cache"], default: "elasticache-valkey" },
    db: { id: "db", tab: "infra", layer: "data", label: "Database", display: "cards",
      options: ["aurora-postgres", "dynamodb", "documentdb"], default: "aurora-postgres" },
    pooling: { id: "pooling", tab: "infra", layer: "data", label: "Connection pooling", display: "cards",
      options: ["rds-proxy", "pgbouncer", "no-pooler"], default: "rds-proxy", showWhen: { db: ["aurora-postgres"] } },
    ha: { id: "ha", tab: "infra", layer: "data", label: "High availability", display: "cards",
      options: ["ha-single-az", "ha-multi-az", "ha-multi-region"], default: "ha-multi-az" }
  });

  C.addToggles({
    waf: { id: "waf", node: "waf", label: "WAF", default: true },
    cloudfront: { id: "cloudfront", node: "cloudfront", label: "CloudFront", default: true },
    dataloader: { id: "dataloader", node: "dataloader", label: "DataLoader batching", default: true, chip: false }
  });

  C.addWidgets({
    "realtime-timeline": { id: "realtime-timeline", tab: "infra", layer: "realtime", title: "Client ↔ server timeline", intro: "Each arrow is one message. Time runs from top to bottom." },
    "jwt-anatomy": { id: "jwt-anatomy", tab: "infra", layer: "auth", title: "JWT anatomy", intro: "A JSON Web Token is three encoded parts joined by dots (base64url: anyone can decode it; it is not encrypted). This one is fake." },
    "auth-modes": { id: "auth-modes", tab: "infra", layer: "auth", title: "User-to-service vs service-to-service", nodes: ["user-token-auth", "service-auth"], intro: "A person signing in and a server calling a server prove who they are in different ways." },
    "cidr-grid": { id: "cidr-grid", tab: "infra", layer: "network", title: "VPC address plan", nodes: ["vpc"], intro: "The VPC's address range split into /24 blocks of 256 addresses." },
    "subnets-az": { id: "subnets-az", tab: "infra", layer: "network", title: "Subnets across two Availability Zones", nodes: ["subnets-az"], intro: "Each tier exists in two separate data centers, so losing one keeps the app up." },
    dataloader: { id: "dataloader", tab: "infra", layer: "middle", title: "DataLoader: N+1 vs batched", intro: "One query asks for 4 posts and each post's author." },
    throughput: { id: "throughput", tab: "infra", layer: "compute", title: "Throughput estimate", intro: "Drag to change how many copies of your code run at once." },
    "dlq-retries": { id: "dlq-retries", tab: "infra", layer: "async", title: "Retries ending in the dead-letter queue", intro: "A message that keeps failing is moved aside instead of blocking the queue forever." },
    "cache-aside": { id: "cache-aside", tab: "infra", layer: "caching", title: "Cache-aside", intro: "Read the cache first; on a miss read the database and save a copy with an expiry time (TTL)." },
    ha: { id: "ha", tab: "infra", layer: "data", title: "High availability", intro: "What happens when a server, a data center or a whole Region fails." },
    "hash-ring": { id: "hash-ring", tab: "system-design", layer: "building-blocks", title: "Consistent hashing ring", intro: "Add or remove a server and count how many keys have to move." },
    "token-bucket": { id: "token-bucket", tab: "system-design", layer: "building-blocks", title: "Token bucket rate limiter", intro: "Each request spends a token. Tokens refill at a steady rate. No token means 429." },
    "fan-out": { id: "fan-out", tab: "system-design", layer: "building-blocks", title: "Fan-out on write vs on read", intro: "How one post reaches followers' feeds, and why celebrities break the simple answer." },
    idempotency: { id: "idempotency", tab: "system-design", layer: "building-blocks", title: "Idempotency keys", intro: "The network drops the reply and the client retries the payment. Does the customer pay twice?" }
  });

  var EGRESS_STATELESS = "egress rules checked (stateless)";
  var EGRESS_STATEFUL = "reply allowed (stateful)";
  var CACHES = ["elasticache-valkey", "elasticache-memcached", "dax"];

  C.addFlows({
    infra: {
      id: "infra", tab: "infra", origin: "slot:client", dnsTtlSeconds: 15,
      entryPoints: [
        { node: "cloudfront", host: "d111111abcdef8.cloudfront.net" },
        { node: "alb", host: "my-alb-1234567890.us-east-1.elb.amazonaws.com" },
        { node: "nlb", host: "my-nlb-0123456789abcdef.elb.us-east-1.amazonaws.com" },
        { node: "api-gateway", host: "a1b2c3d4e5.execute-api.us-east-1.amazonaws.com" }
      ],
      scenarios: [
        { id: "miss", label: "Normal request (cache miss)" },
        { id: "edge-hit", label: "CloudFront cache hit", turnAt: "edgeCache", status: "200 OK (X-Cache: Hit from cloudfront)", statusKind: "ok", when: { on: ["cloudfront"] } },
        { id: "app-hit", label: "App cache hit", turnAt: "appCache", status: "200 OK (cache HIT, no database trip)", statusKind: "ok", when: { cache: CACHES } },
        { id: "waf-block", label: "Blocked by WAF", turnAt: "blocker", status: "403 Forbidden (WAF block rule)", statusKind: "err", when: { on: ["waf"] }, unless: { lb: ["nlb"], off: ["cloudfront"] } },
        { id: "poison", label: "Async failure → DLQ" }
      ],
      segments: [
        { id: "dns", kind: "dns", type: "loop", trigger: "dns", stops: [{ stop: "slot:client" }, { stop: "route53" }],
          label: "DNS: app.example.com → {entry} ({host})" },
        { id: "token", kind: "token", type: "loop", trigger: "once", stops: [{ stop: "slot:client" }, { stop: "slot:idp" }],
          label: "sign in → ID + access token (JWT)",
          variants: [{ when: { client: ["client-partner"] }, label: "client credentials grant → access token (no user)" }] },
        { id: "request", kind: "request", type: "request",
          variants: [
            { when: { realtime: ["rt-short-polling"] }, repeat: 3, repeatLabel: "poll #{n}: ask again (often nothing new → 200 with empty list)" },
            { when: { realtime: ["rt-long-polling"] }, repeat: 2, holdAt: "works", holdLabel: "held open until data arrives (or ~20 s timeout)", repeatLabel: "answer received → re-open long poll #{n}" }
          ],
          stops: [
            { stop: "slot:client" },
            { stop: "shield", egress: "skip", label: "DDoS check (network layer)" },
            { stop: "waf", egress: "skip", blocker: true, label: "WAF rules pass", unless: { lb: ["nlb"], off: ["cloudfront"] },
              skipNote: "A WAF web ACL cannot attach to a Network Load Balancer, so with CloudFront off nothing inspects HTTP requests on this route.",
              statuses: { err: ["403 Forbidden", "429 Too Many Requests"] } },
            { stop: "cloudfront", egress: "pass", edgeCache: true, label: "cache MISS → origin",
              statuses: { ok: ["200 OK", "304 Not Modified"], err: ["502 Bad Gateway", "504 Gateway Timeout"] } },
            { stop: "igw", egress: "pass", unless: { lb: ["api-gateway"] }, skipNote: "API Gateway lives outside your VPC, so the request does not enter through the Internet Gateway or public subnets; it reaches private targets through a VPC link, or calls Lambda directly." },
            { stop: "nacl-public", egress: "evaluate", egressLabel: EGRESS_STATELESS, unless: { lb: ["api-gateway"] }, skipNote: "API Gateway lives outside your VPC, so the request does not enter through the Internet Gateway or public subnets; it reaches private targets through a VPC link, or calls Lambda directly." },
            { stop: "sg-lb", egress: "auto", egressLabel: EGRESS_STATEFUL, unless: { lb: ["api-gateway"] }, skipNote: "There is no load balancer security group in this stack: API Gateway lives outside your VPC, so the request does not enter through the Internet Gateway or public subnets; it reaches private targets through a VPC link, or calls Lambda directly." },
            { stop: "slot:lb", egress: "pass",
              statuses: { err: ["502 Bad Gateway", "503 Service Unavailable", "504 Gateway Timeout"] },
              variants: [
                { when: { lb: ["api-gateway"] }, label: "authorizer checks the JWT",
                  statuses: { err: ["401 Unauthorized", "403 Forbidden", "429 Too Many Requests", "502 Bad Gateway", "504 Gateway Timeout"] } },
                { when: { lb: ["nlb"] }, label: "TCP passed through (layer 4)",
                  statuses: { err: ["TCP reset / connect timeout (no HTTP status at layer 4)"] } }
              ] },
            { stop: "nacl-private", egress: "evaluate", egressLabel: EGRESS_STATELESS, unless: { compute: ["lambda"] }, skipNote: "Lambda is invoked through the Lambda service, so API traffic never crosses your private app subnets. (A VPC-attached function still uses its security group for the calls it makes out.)" },
            { stop: "sg-app", egress: "auto", egressLabel: EGRESS_STATEFUL, unless: { compute: ["lambda"] }, skipNote: "Lambda is invoked through the Lambda service, so API traffic never crosses your private app subnets. (A VPC-attached function still uses its security group for the calls it makes out.)" },
            { stop: "slot:middle", egress: "pass", label: "JWT verified, request shaped for this client",
              statuses: { err: ["401 Unauthorized", "400 Bad Request"] },
              variants: [{ when: { middle: ["graphql-gateway"] }, label: "JWT verified, query planned",
                statuses: { ok: ["200 OK (partial errors in errors[])"], err: ["401 Unauthorized", "400 Bad Request (invalid query)"] } }] },
            { stop: "slot:compute", works: true, egress: "pass", label: "business logic runs",
              statuses: { ok: ["200 OK", "201 Created"], err: ["400 Bad Request", "500 Internal Server Error", "503 Service Unavailable"] },
              variants: [{ when: { middle: ["direct-to-service"] }, label: "JWT verified, business logic runs",
                statuses: { ok: ["200 OK", "201 Created"], err: ["401 Unauthorized", "500 Internal Server Error", "503 Service Unavailable"] } }] },
            { stop: "sg-data", egress: "auto", egressLabel: EGRESS_STATEFUL, unless: { db: ["dynamodb"], cache: ["no-cache"] }, skipNote: "DynamoDB is not inside your VPC and has no security group: your code reaches it through a gateway VPC endpoint, and there is no cache to protect." },
            { stop: "slot:cache", egress: "pass", appCache: true, label: "cache MISS → database", returnLabel: "SET cache (with TTL)",
              variants: [{ when: { cache: ["dax"] }, label: "DAX MISS → reads through to DynamoDB", returnLabel: "DAX keeps a copy (item cache TTL)" }] },
            { stop: "slot:pooling", egress: "pass", label: "borrow a pooled connection" },
            { stop: "slot:db", egress: "pass", label: "query runs",
              statuses: { err: ["DB: too many connections", "DB: failover in progress"] },
              variants: [{ when: { db: ["dynamodb"] }, statuses: { err: ["Throttle: ProvisionedThroughputExceeded", "DB: ConditionalCheckFailed"] } }] }
          ] },
        { id: "event", kind: "event", type: "oneway", requiresWorks: true, concurrentWith: "response",
          stops: [{ stop: "slot:compute" }, { stop: "slot:queue" }],
          label: "publish event (async: the response does not wait)" },
        { id: "dead", kind: "dead", type: "retry", requiresWorks: true, scenarios: ["poison"], times: 3, then: "dlq",
          stops: [{ stop: "slot:queue" }, { stop: "slot:compute" }],
          label: "consumer fails 3 times → dead-letter queue",
          variants: [{ when: { queue: ["kinesis"] }, label: "batch keeps failing → on-failure destination (SQS)" },
            { when: { queue: ["sns"] }, label: "delivery keeps failing → retries per delivery policy, then the subscription's DLQ" },
            { when: { queue: ["eventbridge"] }, label: "target keeps failing → retries up to 24 h / 185 attempts, then the target's DLQ" }] },
        { id: "connection", kind: "connection", type: "connection", stops: "@request",
          when: { realtime: ["rt-sse", "rt-websocket"] },
          label: "SSE: one long HTTP response; the server pushes events down it", direction: "down",
          variants: [{ when: { realtime: ["rt-websocket"] }, label: "101 Switching Protocols → messages both ways", direction: "both" }] }
      ]
    }
  });

  C.addRules([
    { id: "nlb-lambda", tab: "infra", level: "warn", when: { lb: ["nlb"], compute: ["lambda"] }, layers: ["load-balancing", "compute"],
      text: "A Network Load Balancer cannot target Lambda functions. Use an ALB or API Gateway in front of Lambda." },
    { id: "alb-lambda-websocket", tab: "infra", level: "warn", when: { lb: ["alb"], compute: ["lambda"], realtime: ["rt-websocket"] }, layers: ["realtime", "load-balancing"],
      text: "ALB → Lambda cannot upgrade to WebSockets: each Lambda invocation is one request and one response. Use an API Gateway WebSocket API, or run the socket server on ECS/EKS." },
    { id: "lambda-aurora-no-pooler", tab: "infra", level: "warn", when: { compute: ["lambda"], db: ["aurora-postgres"], pooling: ["no-pooler"] }, layers: ["data", "compute"],
      text: "Lambda with Aurora and no connection pooler can run the database out of connections: every Lambda copy running at once opens its own connection, so a traffic spike floods the database (max_connections). Add RDS Proxy." },
    { id: "waf-off", tab: "infra", level: "warn", when: { off: ["waf"] }, layers: ["edge"],
      text: "WAF is off: SQL injection, cross-site scripting and request floods now reach your app. Shield Standard still absorbs network-level DDoS, but nothing inspects HTTP requests." },
    { id: "cloudfront-off", tab: "infra", level: "info", when: { off: ["cloudfront"] }, layers: ["edge", "load-balancing"],
      text: "CloudFront is off: no edge cache, so every request travels to your load balancer, and DNS now answers with the load balancer's address. Users far from your Region feel the extra latency." },
    { id: "waf-without-cloudfront", tab: "infra", level: "info", when: { off: ["cloudfront"], on: ["waf"] }, layers: ["edge"],
      text: "With CloudFront off, the WAF web ACL attaches to your Application Load Balancer or API Gateway REST API instead, so filtering happens in your Region rather than at the edge. A Network Load Balancer and API Gateway HTTP APIs cannot have a web ACL, so with those nothing inspects HTTP requests." },
    { id: "dax-needs-dynamodb", tab: "infra", level: "warn", when: { cache: ["dax"], db: ["aurora-postgres", "documentdb"] }, layers: ["caching", "data"],
      text: "DAX only caches DynamoDB. With this database, pick ElastiCache or no cache." },
    { id: "nlb-http-features", tab: "infra", level: "info", when: { lb: ["nlb"] }, layers: ["load-balancing"],
      text: "An NLB forwards raw connections (layer 4) without reading the HTTP request, so it cannot route by URL path, return HTTP status codes or attach a WAF. Failures show up as dropped connections or timeouts." },
    { id: "apigw-websocket", tab: "infra", level: "info", when: { lb: ["api-gateway"], realtime: ["rt-websocket"] }, layers: ["realtime", "load-balancing"],
      text: "WebSockets on API Gateway need a separate WebSocket API (routes like $connect and $disconnect), not the REST or HTTP API." },
    { id: "apigw-long-requests", tab: "infra", level: "warn", when: { lb: ["api-gateway"], realtime: ["rt-long-polling", "rt-sse"] }, layers: ["realtime", "load-balancing"],
      text: "API Gateway limits how long one request can run: 29 s by default on REST APIs (raisable for Regional and private APIs), 30 s at most on HTTP APIs. Long polls must time out sooner. SSE needs a REST API with response streaming (up to 15 minutes, 5-minute idle timeout on Regional endpoints) or a service built for streaming." },
    { id: "lambda-stateful", tab: "infra", level: "warn", when: { compute: ["lambda"], state: ["stateful"] }, layers: ["compute"],
      text: "Lambda execution environments come and go without warning, so in-memory state is lost. Keep session and state in ElastiCache or the database." },
    { id: "lambda-persistent-connections", tab: "infra", level: "info", when: { compute: ["lambda"], realtime: ["rt-sse", "rt-websocket"] }, layers: ["realtime", "compute"],
      text: "A Lambda invocation lasts at most 15 minutes and cannot accept a long-lived inbound WebSocket itself. For WebSockets, API Gateway holds the connection and invokes Lambda per message." },
    { id: "stateful-scaling", tab: "infra", level: "info", when: { state: ["stateful"] }, layers: ["compute"],
      text: "Stateful servers need sticky sessions or connection-aware routing, and scaling in drops whatever state the removed copy held." },
    { id: "eks-ingress", tab: "infra", level: "info", when: { compute: ["eks"], lb: ["alb"] }, layers: ["load-balancing", "compute"],
      text: "On EKS, the AWS Load Balancer Controller watches Ingress resources and creates the ALB for you. It configures the ALB; traffic never passes through it." },
    { id: "memcached-no-replication", tab: "infra", level: "info", when: { cache: ["elasticache-memcached"] }, layers: ["caching"],
      text: "Self-designed Memcached clusters have no replication or persistence: losing a node loses its keys, and the database takes the extra reads until the cache refills. (ElastiCache Serverless for Memcached does replicate across AZs.)" },
    { id: "aurora-multi-region", tab: "infra", level: "warn", when: { db: ["aurora-postgres"], ha: ["ha-multi-region"] }, layers: ["data"],
      text: "Aurora Global Database has one writer Region; the others are read replicas (write forwarding sends writes to the primary). True multi-Region active-active writes need Aurora DSQL or splitting data by Region." },
    { id: "documentdb-multi-region", tab: "infra", level: "warn", when: { db: ["documentdb"], ha: ["ha-multi-region"] }, layers: ["data"],
      text: "DocumentDB global clusters have one primary Region for writes; other Regions serve reads and can be promoted on failover. That is active-passive, not active-active." },
    { id: "dynamodb-multi-region", tab: "infra", level: "info", when: { db: ["dynamodb"], ha: ["ha-multi-region"] }, layers: ["data"],
      text: "DynamoDB global tables accept writes in every Region. By default conflicts resolve as last writer wins; plan for that in your data model." },
    { id: "single-az", tab: "infra", level: "warn", when: { ha: ["ha-single-az"] }, layers: ["data"],
      text: "Single-AZ: if that one data center has a problem, the database is down until it recovers or you restore from backup." },
    { id: "graphql-no-dataloader", tab: "infra", level: "warn", when: { middle: ["graphql-gateway"], off: ["dataloader"] }, layers: ["middle"],
      text: "GraphQL without DataLoader: each field resolver fetches on its own, so one query for 50 posts can make 51 database calls (the N+1 problem)." },
    { id: "direct-microservices", tab: "infra", level: "info", when: { middle: ["direct-to-service"], arch: ["microservices"] }, layers: ["middle", "compute"],
      text: "Clients calling many microservices directly means more round trips, and every service must handle auth, CORS and versioning on its own." },
    { id: "lambda-in-vpc", tab: "infra", level: "info", when: { compute: ["lambda"], db: ["aurora-postgres", "documentdb"] }, layers: ["compute"],
      text: "To reach a database in private subnets, the Lambda function must be attached to the VPC. Requests still reach it through the Lambda service, not through your subnets' NACLs." },
    { id: "kinesis-ordering", tab: "infra", level: "info", when: { queue: ["kinesis"] }, layers: ["async"],
      text: "Kinesis keeps order per shard and lets many consumers re-read the stream, but one bad record can block its shard until it is retried, skipped or expires." },
    { id: "sns-fanout", tab: "infra", level: "info", when: { queue: ["sns"] }, layers: ["async"],
      text: "SNS pushes each message to every subscriber and keeps nothing. Put an SQS queue behind each subscriber if consumers can be slow or offline." }
  ]);
})(window.CATALOG);
