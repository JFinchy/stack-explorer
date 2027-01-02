# Stack Explorer — product spec (source of truth)

This is the brief the build follows. SCHEMA.md is the data contract derived from it.

## Role

Staff-level cloud platform and frontend engineer, and a skilled visual educator. Explain infrastructure and browser internals the way a great mentor sketches on a whiteboard: plain English first, technical detail second, always tied to why the piece exists.

## Task

Build "Stack Explorer", a local HTML page with ten tabs (Delivery, Security, Start here, AI, Computers, Containers and LLMs were added later; see their scope sections):

0. **Start here** (first tab, landing page): the whole journey on one page, from a person wanting something to bits, networks, servers, scale, data structures and AI, with links into the other tabs.
   **Computers** (`#computers`, second tab): the parts of a computer, how they work together, and how it reaches the rest of the world over a network.
   **Containers** (`#containers`, third tab): what a container is, Docker, and how Kubernetes works underneath.
1. **Infrastructure** (`#infrastructure`): shows how a request travels through a modern AWS architecture, from a client device down to the databases and back. The user picks a stack by cycling options at each layer.
2. **System design** (`#system-design`): maps the classic system design questions onto that same stack and its building blocks.
3. **Frontend** (`#frontend`): shows the end-to-end frontend lifecycle—from build/bundle to edge delivery, the browser rendering engine (DOM/CSSOM/Layout/Paint/Composite), runtime/state, and backend bridge—driven by different client personas (Human, SEO Bot, DDoS Bot, Browser AI Agent).
4. **Delivery** (`#delivery`): follows a code change from laptop to production.
5. **Security** (`#security`): walks through how each classic attack enters the stack and how layered controls stop it, plus per-layer attack vectors on the other tabs and a whole-system hardening blueprint scored against the current stack.
6. **AI** (`#ai`): AI for developers, from a desktop chat app to a terminal agent to a remote agent, how a request reaches a model, AI ways of working across a change, and how to evaluate results.
7. **LLMs** (`#llm`): how a language model works inside: tokens, the transformer, training and serving.

It succeeds when a developer can:
- watch a request hit every component on the way in and return on its own lane, with expected HTTP status codes and common error codes visible on the edges;
- trace any one component's lines by hovering it;
- click anything for a plain-English explanation with a config example;
- swap options and switch optional pieces off and see the consequences;
- open a question like "design a URL shortener", load its stack into the diagram, and understand which building blocks answer it and why;
- switch to the Frontend tab to see how build optimizations, rendering strategies, and browser internals sync up and impact Web Vitals.

## Context

Product vision: the AWS console is hard to learn because it shows every setting at once. Platforms like Vercel go the other way and hide the infrastructure completely. Stack Explorer sits in between. The real AWS and browser building blocks stay visible, explained at the level a developer or DevOps engineer needs to make good decisions.

Long-term goals. This build delivers the first two and prepares for the third:
1. Learning tool: a highly visual, interactive map of the full stack (infra + frontend) that teaches concepts, failure modes, and trade-offs.
2. System design reference: the same map, used to reason through design questions. It is for study and exploration, not a quiz: no timers, scoring or mock-interview mode.
3. Abstraction & live-ops layer (future): the picker eventually exports IaC (Terraform/CDK) or syncs with OpenTelemetry traces for live debugging. For now the selection exports as a JSON spec, so the data model is ready without building any of it.

Depth target: how the pieces connect, how data gets resolved, and where things break. Leave out deep per-service tuning. Everything is data-driven so depth (and future tabs like Backend Deep-Dive) can be added later.

The user learns best visually. Prefer diagrams, animation, color and progressive disclosure over long paragraphs. The user reads hatching as "optional" unless told otherwise, so the legend must say exactly what each visual means.

## Phases

1. Foundation (Opus): SCHEMA.md, catalog schema, Flow engine (linear + parallel lanes + status pills + persona routing), shared SVG helper, worked examples, check.mjs skeleton.
2. Infra + System Design content (Sonnet, 6 agents in parallel).
3. Integration: Infrastructure tab UI, System Design tab UI and widgets, modal, pickers, rules, summary, concept index.
4. Review of Phases 1–3: two independent reviews, fix, rerun all checks.
5. Frontend tab: content (3 Sonnet agents), engine integration, widgets, then a second pair of independent reviews, fix, rerun all checks.

## Infrastructure tab scope

Lay the page out vertically, top to bottom, following the path of a request. AWS is the default cloud. Bands, in order:

1. Clients: mobile app, web browser (SPA), partner or third-party service.
2. Real-time pattern: picker of short polling, long polling, SSE and WebSocket. A client ↔ server timeline widget changes with the pick, and so does the main animation (re-open requests, persistent connection lanes, both-way messages for WebSocket).
3. Edge and DNS:
   - Spine: Shield, WAF, CloudFront. Show a CloudFront cache hit cutting the trip short.
   - Side: Route 53. It is not on the request path (dashed outline, a note "DNS lookup before the request"). See Flow below.
4. Identity and auth:
   - Picker: Auth0, Amazon Cognito, Okta, roll-your-own.
   - JWT anatomy: header, payload and signature decoded side by side and color-coded (fake token).
   - Client-to-service auth (OAuth/OIDC user token) vs service-to-service auth (client credentials, mTLS, IAM SigV4), each with a small example.
5. Network boundary:
   - The VPC drawn as a boundary around everything below this band, with its CIDR range shown as a grid of /24 blocks and a legend (public, private app, private data, unallocated).
   - Public and private subnets across two Availability Zones.
   - Internet Gateway on the path, NAT Gateway to the side for outbound-only traffic.
   - IP addressing picker (IPv4 only, dual-stack IPv4 + IPv6). Dual-stack adds the egress-only internet gateway beside the NAT Gateway and a warning that every firewall rule needs an IPv6 twin. An "IPv4 vs IPv6 addresses" widget shows the network and host bits and the exact address count for a prefix in each family (IPv6 examples use 2001:db8::/32).
   - NACLs and security groups drawn as full-width striped wall bars, each listing its ingress and egress rules.
6. Load balancing and API entry: picker of ALB, NLB and API Gateway. Show the EKS ingress controller only when compute is EKS and the load balancer is ALB; it configures the ALB and is not in the data path. A second picker, "Where TLS ends": at the edge only (CloudFront → origin over plain HTTP, with a warning), at the load balancer (default: re-encrypted to the origin, plain HTTP inside the VPC), or all the way to the app (re-encrypt to tasks, service mesh mTLS, NLB passthrough). The CloudFront stop's label follows it.
7. Middle layer: picker of GraphQL gateway, BFF and direct-to-service. DataLoader widget with an on/off switch: off shows N+1 fan-out, on shows the asks collapsing into one batched call. State that the DataLoader cache is per request, not shared across users.
8. Compute: picker of ECS on Fargate, EKS and Lambda, plus architecture style (monolith vs microservices) and state (stateless vs stateful). A task/pod/concurrency slider with a throughput readout that shows its formula and assumptions. Circuit breakers and feature flags as pattern nodes.
9. Async messaging: picker of SQS, SNS, EventBridge, Kinesis and Amazon MSK (Apache Kafka), with a dead-letter queue and a widget showing retries ending in the DLQ. Beside it (off the request path): workflows and scheduled jobs (Step Functions, EventBridge Scheduler) and transactional email (SES).
10. Caching: picker of ElastiCache (Valkey / Redis OSS), ElastiCache Memcached, DAX and no cache. Cache-aside widget (hit, miss, set with TTL).
11. Data:
    - Picker: Aurora/RDS for PostgreSQL, DynamoDB, DocumentDB.
    - Connection pooling picker (RDS Proxy, PgBouncer, no pooler), shown only for Aurora/RDS.
    - High-availability picker (single-AZ, multi-AZ active-passive, multi-Region active-active) with a widget whose text matches the selected engine.
    - S3 and search (OpenSearch Service) to the side.
12. Inside the Kubernetes cluster (EKS), shown only when Compute is EKS, every item off the request path: control plane, VPC CNI pod networking, Deployments and disruption budgets, pods (requests, limits, probes), Services / CoreDNS / Gateway API, pod autoscaling (HPA, KEDA), IAM for pods (Pod Identity, IRSA), ConfigMaps and Secrets (External Secrets), namespaces / RBAC / quotas, Kubernetes NetworkPolicy, admission policy (Pod Security, Kyverno), persistent volumes and StatefulSets, cluster observability. Pickers: node provisioning (Karpenter, managed node groups + Cluster Autoscaler, EKS Auto Mode, EKS on Fargate) and service mesh (none, Istio sidecar, Istio ambient, Linkerd). The EKS compute stop's label follows the mesh (sidecar, ztunnel, or straight to a pod IP). Widgets: "Inside the cluster: one request's path" (orders → payments hop by hop per mesh, with mTLS, L7 features, cost and operations) and "Pods, nodes and autoscaling" (`App.k8sScale`: a traffic jump, HPA's desired pods, pods Pending until nodes join, time to ready per provisioning option; illustrative).
13. Private access and firewalls (inside the VPC, below Data, every item off the request path): Site-to-Site VPN, Direct Connect, Transit Gateway / VPC peering, Client VPN, zero trust / SSE (Zscaler, Netskope, Cloudflare One, Palo Alto Prisma Access; AWS Verified Access), bastion host vs Session Manager, PrivateLink / VPC endpoints, Route 53 Resolver DNS Firewall, AWS Network Firewall, third-party NGFW behind Gateway Load Balancer, and Kubernetes NetworkPolicy (only with EKS). Widgets: "Which firewall stops what?" (attack → which firewall stops it, partly helps, or cannot see it) and "How does an engineer reach the production database?" (bastion, client VPN, Session Manager, zero trust compared on open ports, credentials, scope and audit).
14. Production foundations (off the request path): multi-account landing zone (Organizations, Control Tower, IAM Identity Center), CloudTrail, threat detection and posture (GuardDuty, Security Hub), backups and disaster recovery (AWS Backup; backup & restore, pilot light, warm standby, multi-site), cost controls (Budgets, tags, Savings Plans), distributed tracing (OpenTelemetry, X-Ray). Widget: "Production readiness checklist" with Startup / Growth / Enterprise stages (cumulative). Items come from `CATALOG.readiness`; each links to explainers on any tab and is marked ✓ (the picked stack has it), ✗ (the picked stack is missing it) or ○ (set up alongside, not modelled by the picks). Items that only apply to EKS appear only with EKS. The default stack must pass every checkable Startup item (`check.mjs`).
15. Cross-cutting rail: a sticky column for IAM, Secrets Manager, KMS, AWS Certificate Manager, CloudWatch and Bedrock.
16. Cloud toggle: AWS ↔ Google Cloud swaps every component name to its GCP equivalent with a one-line note on the meaningful difference. Names and notes only.

## Flow

The animation is the core teaching device. The Flow engine supports both linear request/response lanes (Infra) and parallel/branching lanes + persona routing (Frontend).

- Forward route: an ordered list of stops in the catalog. A stop is skipped when its node is not on the page, has `inPath: false`, is optional and switched off, or matches an `unless` condition (for example, Lambda skips the private-subnet NACL and app security group because API traffic reaches it through the Lambda service).
- Parallel/branching lanes: forks where two paths run simultaneously and converge (e.g., HTML → DOM and CSS → CSSOM converging at Render Tree on the Frontend tab).
- Edge status codes & error badges: each route stop/edge can declare `statuses` (e.g., `ok: ["200", "304"]`, `err: ["429 Too Many Requests", "403 Forbidden"]`). Display compact, color-coded status pills along the edges or on hover/trace so the developer sees which HTTP codes and failures originate at each hop (e.g., 403/429 at WAF, 304 at CloudFront, 401 at Auth, 502/504 at ALB, 500/503 at Compute).
- Hits: the pulse makes every component and wall it reaches glow, pausing about 110 ms at each component, then moves on.
- Return lane: the response travels a separate lane offset 14 px to the right, in reverse. Each stop declares `egress`:
  - `pass`: the response goes through.
  - `skip`: not on the way back (Shield, WAF).
  - `evaluate`: rules checked again because the wall is stateless (NACL), labeled "egress rules checked (stateless)".
  - `auto`: reply allowed because the wall is stateful (security group), labeled "reply allowed (stateful)".
- Turnarounds: a CloudFront cache hit, an application cache hit, or a WAF/Rate Limiter block turns the request around early with its corresponding status label. A cache miss labels "cache MISS → database" and the response labels "SET cache (with TTL)".
- DNS loop: before a client's first request, and again after a 15 second TTL, a white pulse loops client → Route 53 → client and labels "DNS: app.example.com → <entry point>". The answer is CloudFront, or the load balancer when CloudFront is switched off. The Route 53 modal explains that the phone really asks a recursive resolver, which asks Route 53, and that Route 53 never sees the HTTP request.
- Side trips: token issuance to the identity provider, async events from compute to the queue, retries into the DLQ, persistent connection lanes for SSE and WebSocket.
- Speed: cap any single leg at about 9 seconds so long routes stay watchable.
- Hover trace: hovering or keyboard-focusing any component highlights every route that touches it (request, return, DNS, token, events) and dims the rest. Hovering a client shows its four lines; hovering Shield shows request lanes but no return lanes.
- Reduced motion and the Motion toggle: replace pulses with static arrows for the forward, return and DNS routes.
- Screen readers: sr-only ordered lists of the forward route, the return route (with egress labels and status codes) and a sentence describing the DNS lookup.

## System design tab scope

A second tab, reachable at `#system-design`, built on the same engine and catalog.

Questions (one card each): URL shortener, rate limiter, news feed, chat and messaging, notification system, file upload and storage, video streaming, typeahead search, ride-hailing and location, ticket booking and flash sale, payment system, leaderboard.

Each question card has:
1. Requirements: 3 to 5 functional and 3 to 5 non-functional.
2. Back-of-envelope estimate with its formula and assumptions visible, labeled illustrative.
3. Recommended stack: a set of picker values and optional-component switches. A "Load this stack" button applies them on the Infrastructure tab, switches tabs and announces the change.
4. Building blocks used: 3 to 6 links to building-block nodes.
5. Key trade-offs written as "Option A vs Option B", each with when to pick it.
6. Where it breaks: the bottleneck or failure mode the design must handle (hot keys, thundering herd, fan-out cost, double booking).
7. Scaling ladder: what changes from about 1,000 to 1,000,000 to 100,000,000 users.

Building blocks are `kind: "pattern"` nodes in the shared catalog, so they appear in the concept index and open the same 7-section modal: rate limiting (token bucket, sliding window), idempotency keys, sharding and partitioning, consistent hashing, replication (leader-follower, quorum), cache stampede, hot keys, transactional outbox, saga, CQRS, CAP and PACELC, fan-out on write vs fan-out on read, presigned direct-to-S3 uploads, backpressure, retries with backoff and jitter, bulkhead, leader election and consensus (Raft), quorum reads and writes (R + W > N), event sourcing, change data capture, Bloom filter, geospatial indexing (geohash, S2, H3), and distributed locks with fencing tokens. The Infrastructure circuit breaker also appears in the grid (`alsoBlock: true`).

Interactive widgets on this tab:
- Consistent hashing ring: add or remove a node and watch only the neighboring keys move, compared with modulo hashing moving most keys.
- Token bucket: a request stream against a refilling bucket, with a burst slider, showing which requests get 429.
- Fan-out on write vs read: one post reaching followers' feeds, with a celebrity toggle that shows why hybrids exist.
- Idempotency: a retried payment with and without an idempotency key, showing one charge vs two.
- Consistency vs availability: three replicas (two in one Region, one in another), W and R sliders, presets and a partition switch; shows CP refusal (503), AP stale reads, and the latency cost of cross-Region quorums (PACELC).
- Circuit breaker: 40 calls against a dependency that is down for 18 s, with and without a breaker; time spent waiting on timeouts vs calls failed fast, and half-open recovery.
- Retries: 1,000 clients retrying immediately, with exponential backoff, or with backoff plus full jitter against a recovering service that loses throughput when overloaded.
- Kafka partitions and consumer groups: keys hashed onto partitions, idle consumers beyond the partition count, keys remapped when partitions are added, and a second independent consumer group.
- Bloom filter: a 32-bit filter with 3 hashes; add and check names, see "definitely not" vs "probably yes" and real false positives as it fills.
- Leader election: five servers with majority votes; stop the leader or a follower, or split the network 2 | 3.
- Backpressure: producers faster than consumers, an unbounded queue vs a bounded one that rejects with 429.
All simulations are deterministic pure functions (`App.capOutcome`, `App.breakerSim`, `App.retrySim`, `App.kafkaAssign`, `App.bloomBits`, `App.raftStep`, `App.backpressureSim`) and draw static results, so Motion off changes nothing. The Security simulators follow the same rule (`App.ddosSim`, `App.browserDefenseSim`, `App.hardeningScore`).

## Frontend tab scope

A third tab, reachable at `#frontend`, built on the same engine and catalog (`tab: "frontend"`).

Top switcher — Client Personas (drives the animation route):
- Human User: full trip through Edge, Rendering Engine, Hydration, and Runtime.
- Search Crawler / SEO Bot: hits `robots.txt`, `sitemap.xml`, HTML Metadata, OpenGraph, and JSON-LD (shows why pure CSR hurts crawlability).
- Malicious Bot / DDoS: intercepted at CDN/WAF/Rate Limiter with a `429`/`403` turnaround.
- Browser AI Agent: hits `llms.txt`, Accessibility Tree (AOM), and WebMCP (`document.modelContext` / structured tool declarations) instead of fragile DOM scraping.

Bands, in order:
1. Build & Bundle (Pre-Flight — visually distinct deploy-time band): Bundler/Compiler, Tree Shaking, Route-Based Bundle Splitting, Compression (Brotli/Gzip), Static vs. Dynamic Imports.
2. Connection and protocols (every item off the request path): HTTP requests and responses (methods, status families, headers), TCP and UDP, TLS / SSL (the handshake, versions, why "SSL" is the old name), certificates and certificate authorities, and an HTTP version picker (HTTP/1.1, HTTP/2, HTTP/3 over QUIC). A "connection" side trip after DNS (persona → TLS, first visit only) labels the handshake for the chosen version.
3. Edge, Delivery & Security: DNS, CDN, WAF & Rate Limiter, Edge Middleware, A/B Testing & Feature Flags, Auth Cookies (`HttpOnly`, `SameSite`, `Secure`), Security Headers (CSP, CORS, XSS/CSRF).
4. Rendering & Loading Strategy:
   - Rendering picker: CSR, SSR, SSG/ISR, Streaming SSR (React Suspense), Islands Architecture.
   - Loading picker: Static Import, Dynamic Import, Import on Visibility, Import on Interaction, Prefetching (`<link rel="preload/prefetch">`), PRPL, Third-Party Script Loading (`async`, `defer`, Web Worker).
5. Browser Rendering Engine (parallel/converging visual core):
   - Parallel lanes: HTML → DOM Tree and CSS (Selectors, Box Sizing) → CSSOM.
   - Convergence: Render Tree → Layout (Reflow) → Paint → Composite (GPU layers, View Transitions API).
   - Execution: JS Event Loop, React Fiber / Virtual DOM reconciliation, Hydration, Web Workers.
6. Runtime, UI & State: State Management (Local, Global, Server Cache), Storage Options (Cookies, `localStorage`, `sessionStorage`, `IndexedDB`, Cache API / Service Workers), Virtualized Lists (Windowing), Design System primitives, Accessibility (ARIA, Focus Management, AOM).
7. Data & Backend Bridge: BFF, GraphQL, SSE / WebSockets, and a "Jump to Infrastructure" link that switches to the Infrastructure tab's API/Compute layer.
8. Cross-cutting rail: Core Web Vitals (LCP, INP, CLS), Observability & RUM Logging, Analytics, Accessibility (a11y), Agent Readiness.

Interactive widgets on this tab:
- Critical Rendering Path & Web Vitals simulator: toggle render-blocking JS, unoptimized images, or heavy hydration and watch the pipeline stall and LCP/INP/CLS shift.
- Rendering & Hydration timeline: compare CSR vs. Streaming SSR vs. Islands (TTFB, FCP, TTI).
- Storage & Caching matrix: compare Cookies, `localStorage`, `IndexedDB`, and Cache API by capacity, persistence, and network overhead.
- Round trips before the first byte: DNS, TCP, TLS 1.2 or 1.3, QUIC and the request drawn as bars for HTTP/1.1, HTTP/2 and HTTP/3, with first vs return visit (0-RTT), a round-trip-time slider and the extra round trips for 18 more files (`App.connectSteps`, illustrative).
- TLS handshake step-through: ClientHello to the first encrypted response, with a "Break it" menu (expired certificate, wrong name, missing intermediate, untrusted issuer, TLS 1.0 only) that stops at the failing step and shows the browser error and the fix.

## Delivery tab scope

A fourth tab, reachable at `#delivery` (`tab: "delivery"`): the developer lifecycle from a laptop to production, on the same engine.

- Origin picker **Change**: new feature, hotfix, dependency update (bot). Each takes a different route (bots skip pre-commit hooks; only features end behind a flag; a hotfix under GitFlow branches from main).
- Bands: Write and commit → Branches and pull requests (branching strategy picker: trunk-based, GitHub flow, GitFlow; merge queue switch) → Continuous integration (lint/tests and security/secret scans as **parallel lanes** converging at the build) → Versioning and release (Changesets, semantic-release, manual) → Deploy (CI push vs GitOps; rolling, blue/green, canary) → Progressive delivery (feature flags switch) → Observe and respond. Cross-cutting rail: DORA metrics, supply chain security, CI credentials with OIDC, platform engineering.
- Statuses are check results, not HTTP codes: `✓ …` passed or released, `✗ …` failed, blocked or rolled back.
- Scenarios turn the change back where it is stopped: review requests changes (pull request), a unit test fails (inside the CI fork; the other lane still runs), canary metrics breach and roll back, and the kill switch turns a released feature off without a deploy.
- Side trips: the Version Packages PR (Changesets), infrastructure as code, and production metrics flowing to monitoring and on-call.
- Widgets: branching strategies drawn as commit graphs, a Changesets calculator (highest bump per package wins, changelog preview), a rollout simulator (good vs bad version, traffic exposed before rollback), and feature flag targeting (staff rule, stable percentage buckets, countries, kill switch).
- Every Delivery node's section 7 is "Ecosystem / tools and standards" (`standard`), as on the Frontend tab.

## Security tab scope

A fifth tab, reachable at `#security` (`tab: "security"`, layer `sec-blocks`): how attackers target each layer and how defenses stop them, on the same engine and catalog.

- **Attack & defense walkthroughs**: eight scenario cards (DDoS, XSS, CSRF & session hijacking, SQL/NoSQL injection, credential stuffing & JWT forgery, SSRF & cloud metadata theft, BOLA/IDOR, supply-chain & CI secret leaks), filterable by surface (Edge & Network, Frontend, Auth & API, Cloud & Delivery). Each card has a stepped Attack vs Defended architecture diagram (the same step-diagram engine as System Design, flows in that order), then: how the attack works (entry, steps, attacker goal), blast radius & signals, the hardened stack, defenses used, defense trade-offs, how attackers bypass naive fixes, and a hardening ladder (Baseline → Defense in depth → Zero trust).
- **Load hardened stack**: applies the scenario's Infrastructure picks and on/off toggles to the current stack, switches to the Infrastructure tab and announces it. `check.mjs` requires the loaded stack to trigger no infra/system-design warn rules (Delivery-tab warns are out of scope: scenario stacks carry Infrastructure picks only).
- **Per-layer attack vectors**: every diagram band on Infrastructure, Frontend and Delivery carries an "Attack vectors at this layer" drawer (`CATALOG.layerAttacks`): how attackers try it, how to prevent it, defense buttons that open explainers, a "Walk through in Security →" deep-link, and an *Exposed in current stack* flag/badge only when a modelled condition (`exposedWhen`) matches the picked stack. Config-only risks the picks do not model carry no `exposedWhen`, so the drawer never falsely flags or falsely reassures.
- **Security building blocks & controls**: the `sec-blocks` patterns (defense in depth, zero trust, least privilege, CSP, CSRF protection, CORS/Same-Origin Policy, parameterized queries, object-level authorization, SSRF/IMDSv2 defense, DDoS mitigation) plus key controls from other tabs, each opening the same seven-section modal. Security nodes carry `standard`, so their section 7 is "Security standards and cloud controls".
- **Secrets management** (#211): below the walkthroughs, a step diagram (a temporary database login; delivery as a file) and nine explainers on layer `sec-secrets`, from Kubernetes Secrets to HashiCorp Vault leases.
- **Widgets**: a DDoS funnel (vector, attack volume, Shield/CDN/WAF/autoscale toggles → what reaches origin), a browser-defense sandbox (attack pick plus only the controls that can affect it: encoding, CSP, cookie flags, CSRF token; cookie containment is drawn as *Contained*, not as a terminal block), and a whole-system hardening blueprint (`CATALOG.hardening`, 24 items over six layers) scored against the live stack with readiness semantics (✓ modelled pass, ✗ modelled exposure, ○ set up alongside) plus an "Apply hardened stack defaults" button. A `pass` list is *any* match; conjunctions are one condition object with all keys.

## Start here tab scope

`tab: "start"`, landing page (empty hash). Written for one learner piecing the whole picture together: generic concepts, no personal tooling.

- **The whole system** diagram (`CATALOG.tabDiagrams.start`): three stages, "1. First version", "2. It gets popular", "3. Add AI", on the step-diagram engine. Boxes keep their positions between stages.
- Six layers in order: bits to a computer, sharing a network, serving other people, fixing scale, data shaped to what people want, running/protecting/adding AI. A layer's `jumps` link to the tab that goes deeper.
- Widgets: text as UTF-8 bytes and bits; pick a need and see the data structure and database that answer it.

## Computers tab scope

`tab: "computers"`. Goes deeper than the first two bands of Start here; those bands link to it.

- Two pictures: **Inside the box** (open an app, type a letter, a message arrives) and **Out to the world** (find the address, fetch the page, a nearby copy).
- Bands: the case, you and the machine, thinking and remembering, your own network, the rest of the world. Scenarios: open a web page (out and back), open an app (stays in the box).
- Widgets: fetch/decode/execute stepper, memory latency ladder (real and human time), packet layers by device, distance vs bandwidth.

## Containers tab scope

`tab: "containers"`. Vendor-neutral. AWS specifics (node provisioning, mesh, pod identity) stay in the Infrastructure tab's Kubernetes band, which this tab links to; the link switches Compute to EKS because the band is hidden otherwise (`jumps[].pick`).

- Two pictures: **Build, ship, run** (Docker) and **Inside Kubernetes** (apply, the app crashes, a machine dies, a visitor).
- Bands: what a container is, build, run, Kubernetes, living with it.
- Widgets: program vs container vs VM, build cache order, reconcile loop you can break, scheduler fit, pod status reader.

## AI tab scope

`tab: "ai"`. Vendor-neutral where possible; product names appear as examples.

- **Three places to work with AI** diagram (`CATALOG.tabDiagrams.ai`): desktop app, terminal agent, remote agent. Picking where you work opens the matching flow.
- Request route: surface, context (prompt, instructions, tools, MCP, retrieval), model access (direct API, Amazon Bedrock, Vercel AI Gateway, OpenRouter, self-hosted LiteLLM), guardrails, model, agent loop. Scenarios: answered, throttled (429), blocked (403).
- **AI through the journey of a change**: eight steps from questioning an idea to watching it in production.
- **Ten evaluation ideas** (numbered as in newsletter.systemdesign.one #212): evals, benchmarks, test dataset, rubric, LLM as a judge, pairwise comparison and Elo, RAG evals, agentic evals, regression testing, guardrails; human review is unnumbered. Widgets: benchmark table, retrieval metrics (hit rate, recall, precision, MRR, NDCG), Elo arena.
- Retrieval has keyword search and query rewriting, the agent loop has checkpoints, and an "Owning it in production" band covers MLOps, data curation, governance and explainability (#210).
- How the model works inside is on the LLMs tab; the agent loop band links to it.
- **How evals work** picture (before shipping, trusting the judge, testing an agent, after shipping) plus three charts: is the difference real (95% ranges), judge vs people (confusion table, kappa), pass@k vs pass^k.
- A band's `picture` link opens its picture; the picture links back to the band.
- Newsletter articles are references for topics only: the text is written for this app, not copied.
- Nodes carry `standard`; section 7 is "Tools and standards" ("Where to go deeper" on Start here).

## LLMs tab scope

`tab: "llm"`. For someone who wants to understand, not build, a model. No maths required.

- Route: one token being made (tokenizer, embedding, attention, feed-forward, layers, scores, sampling), then again for the next.
- **Text into tokens, the transformer, training**: three bands, each with a picture at the top of the tab. Labs run the real algorithms on tiny made-up data: byte-pair encoding, scaled dot-product attention with a causal mask, temperature and top-p, and a 36-weight next-word model trained by gradient descent. Text must say what is real and what is made up.
- **Serving** (#209): a picture (one reply, a traffic spike), a band of serving ideas and two widgets (batching, fit on a GPU).
- Side rail: what weights are, and why a model can be wrong.

## Step pictures

The pictures at the top of a tab, and the Security and System design diagrams, share one player. The current step is written above the drawing, boxes the chosen flow does not use are faded, and Play all waits long enough to read each step (`App.readingTime`). The route further down has its own "Play route" button; on phones that button floats, and only once the route is on screen.

Widget drawings have a narrower version at 560 px and below, so nothing has to be scrolled sideways to read a chart. A widget's conclusion is announced shortly after its slider stops moving.

## System design architecture diagrams

Every question card opens with an architecture diagram: up to 15 boxes on a 5 × 3 grid and two flows (for example "Create a short link" and "Follow a short link"). Previous / Next / Play step through numbered arrows; the current step and its two boxes light up, done steps stay tinted. Play becomes Stop while running and announces each step. Geometry comes from `SE.diagramLayout` (engine), which bends arrows around boxes and gives repeated pairs separate lanes; `check.mjs` fails any layout with a hidden arrow or number. A numbered text list mirrors the diagram and is the accessible version; Play is hidden with motion off. Boxes that match catalog nodes are listed as "Explain a box" buttons that open the explainer.

## Audio overviews

A 🎧 Listen button on every tab title (Start here and AI included), band, System design question and Security walkthrough plays `audio/<id>.(m4a|mp3|wav)`: NotebookLM Audio Overviews made from the source packs in `audio/sources/` (`node tools/audio-sources.mjs`). Nothing loads until pressed; a missing file says "Audio not added yet". One audio plays at a time. Audio files are git-ignored by default.

## Interaction design

- Clicking any component, wall, pattern or building block opens a modal with these sections, in order:
  1. In plain English (1 to 2 sentences).
  2. Why it exists.
  3. Analogy.
  4. How it connects (upstream and downstream, as clickable links).
  5. Config example (YAML, JSON, or code excerpt as a collapsible, color-coded tree).
  6. Gotchas (including common HTTP/runtime error modes).
  7. GCP equivalent (on Infra/System Design), Ecosystem/Browser Standard note (on Frontend), Ecosystem / tools and standards (on Delivery), Security standards and cloud controls (on Security), tools and standards (on AI), or where to go deeper (on Start here).
- Cards go further than the seven sections where the catalog has more to say:
  - a small **picture** under the first section (`pic`): a chain, layers, columns to compare, a table, dots and lines, or a line over time;
  - **Pros and cons**, when the card is a choice (`choice`, or the `option` of a picker);
  - **How it connects** is drawn as what comes in, this card, and what goes out ("Builds on / Leads to" on tabs that are read in order);
  - **Go deeper**: groups of linked cards with one line each (`deeper`), then the other options of the same picker, the cards that lead here, and pictures this card appears in. On Start here and Computers it is part of section 7.
  - A trail under the title shows the way taken, and each step in it is a link.
- **Kinds of database** and **How a database works inside** are cards on no band (hidden layers), reached by going deeper from Database or from the Concept index. Every kind has a picture, pros, cons, a good fit and when to look elsewhere.
- **Flashcards**: any band, any "Go deeper" group or a single card can be turned into a deck. The card shows only its name; you answer in your head, ask for a hint (the analogy), uncover, and say whether you knew it. The end shows the score and offers the missed ones again. The answer is not in the page while covered. Nothing is saved.
- Modal behavior:
  - Esc closes it, focus is trapped, and focus returns to the opener.
  - If the opener was re-rendered, focus falls back through a chain: the element with the same focus key, the diagram chip, the owning picker, the band heading.
  - A backdrop click closes it only when the pointer went down on the backdrop, so drag-selecting text does not close it.
  - A Back button walks connect-link history.
  - If the node is a picker option that is not selected, show "Not in your stack right now" with a "Use this in my stack" button.
  - If the node does not apply to the current stack, explain which pick makes it apply.
- Pickers: left/right arrows and dots cycle options. Each option card shows summary, pros, cons and "best for". Arrow keys move focus to the newly selected dot. Changes announce through a live region.
- Optional components (WAF and CloudFront in this build): an on/off switch beside the chip, a dashed and struck-through off state, rerouting, and rule notes about the consequence. The chip stays centered on the request lane; the switch hangs off its right edge.
- Rules: cross-layer notes that appear when a combination matters, at info or warn level. Examples: NLB cannot target Lambda; ALB to Lambda cannot upgrade WebSockets; Lambda with Aurora and no pooler can exhaust max_connections; WAF off exposes the app to injection and floods.
- Stack Summary panel: a headline archetype, every pick, optional components on or off, the throughput estimate, and lists of what it supports, what it fits and the trade-offs being accepted. Export spec opens the selection as JSON in a dialog.
- Concept index: a searchable list of every node with its kind, a tab filter (Current tab / All tabs), a match count, and jump-to that opens the modal.
- Legend: component, striped wall, dotted pattern, dashed "not on the request path", switch "optional, turn it off to remove it", status-code pills (2xx/3xx vs 4xx/5xx), and a colored dot for each pulse kind (DNS, request, response, token, async event, open connection, dead letter).
  - Legend wording is exact: hatching/striping means "wall", dashed means "not on the request path", and the switch means "optional, turn it off to remove it". Never imply hatching means optional.

## Content model

Rendering code reads every piece of content from `window.CATALOG`, so adding a component means adding an entry, not writing UI code. SCHEMA.md is the contract. Every connects id, blocks id, stack key and value, and rule key must resolve in the catalog. `pathNote` requires `inPath: false`.

## Orchestration

- Opus: catalog schema, engine, shared SVG helper, Flow model (parallel lanes, status pills), worked examples, technical-accuracy rulings, cross-layer/cross-tab integration, final review.
- Sonnet (each agent writes only its own file). Phase 2: (1) edge + auth, (2) network + load balancing + middle layer, (3) compute + async + real-time patterns, (4) caching + data + cross-cutting rail, (5) building blocks, (6) questions. Phase 5: (1) build/bundle + edge/security + personas, (2) rendering/loading + browser rendering engine, (3) runtime/state + data bridge + cross-cutting rail.
- Haiku: mechanical checks, triage, condensing review output into a ranked findings list.
- Reviews (Phases 4 and 5): two independent full reviews that do not see each other's output or the orchestrator's conclusions. A: technical accuracy. B: UX, accessibility, plain-English readability. Fix every confirmed finding, then rerun every check.
- Handoff: every sub-agent gets the schema, the full worked-example entry inline, and its exact id list. Verify each agent's actual files, not its summary.

## Tests

- `check.mjs` (Node) loads the catalog and asserts required fields, that every link and condition resolves, the route `egress` and `statuses` values, that `pathNote` implies `inPath: false`, and that there are no real-looking secrets. Run after every phase.
- Browser behavior suites (agent-browser) assert the route, return lane, status pills, parallel lanes, persona switching, DNS behavior, hover trace, optional switches, focus restoration, every modal's seven sections, card pictures, deeper links and flashcards, the widgets (including Security diagram playback, per-layer threat drawers and the hardening blueprint), the spec JSON, and no console errors.
- Take screenshots and look at them. Coordinates that test correctly can still render wrong.

## Review questions

- Would a developer new to AWS or browser internals understand the first sentence?
- Is every claim correct today?
- Does the animation tell the same story as the text?

## Success criteria

- index.html opens from disk with no network and no console errors.
- From each client type, a request pulse lights every stop on the way in and returns on a separate lane, showing expected status/error pills on the edges. The return lane skips Shield and WAF and labels NACL and security group egress correctly.
- The DNS loop runs before the first request and after the TTL, and it answers with the current entry point.
- Hovering or focusing any component highlights exactly the routes that touch it.
- Turning WAF or CloudFront off reroutes the flow and updates the rules, summary and announcement.
- Every component, wall, pattern and building block opens a modal with all seven sections filled.
- Every picker cycles with arrows and dots and updates the diagram, rules and Stack Summary.
- The real-time picker visibly changes the client-to-server animation. The DataLoader switch visibly collapses duplicate calls into one.
- The cloud toggle swaps every Infra component to its GCP equivalent.
- Every question card's "Load this stack" applies its stack on the Infrastructure tab. All system design and frontend widgets work, and all widgets and routes work per the Flow reduced-motion rules.
- Every Security walkthrough steps its Attack and Defended diagrams (Play/Stop, motion-off hides Play, closing the card or switching tab stops playback), its "Load hardened stack" applies without triggering warn rules, and per-layer attack drawers flag only modelled exposure and deep-link with focus to the walkthrough summary.
- On the Frontend tab, switching between Human, SEO Bot, DDoS Bot, and Browser AI Agent visibly changes the route and turnaround behavior; DOM and CSSOM animate in parallel and converge at Render Tree.
- Export spec produces valid JSON describing the current selection.
- check.mjs passes with 0 failures, and its output is shown. The browser suites pass.
- No horizontal overflow at 390, 768 and 1024 px.
- A full-page agent-browser screenshot of each tab is saved to ~/.claude/captures/ and logged in manifest.jsonl.

## Deferred ideas (write to ~/.claude/personal-backlog/ with reasons)

- hop inspector (click an edge to inspect request/response headers and body deltas at that hop);
- observability & OpenTelemetry trace sync (ingest OTLP spans to highlight live bottlenecks/errors and replay redacted production reads through the diagram);
- visual DevOps / IaC control plane (generate Terraform/OpenTofu/CDK PRs from the diagram spec rather than raw ClickOps API mutations);
- backend deep-dive tab (DB query planner, connection pools, thread/event-loop internals, serialization, gRPC);
- protocol labels and more streaming options;
- Kafka and a workers picker;
- the Kubernetes deep dive;
- the loans data-model tab with fake data;
- databases tab: the options, storage engines and indexes;
- cloud and data centers tab;
- interpreters and compilers tab.
