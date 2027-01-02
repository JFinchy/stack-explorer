# Stack Explorer

**An interactive whiteboard sketch of the whole web stack: watch one request travel from a phone, through AWS, down to the database and back, follow the same page through the browser's rendering engine, then follow a code change from a laptop to production.**

**Try it live: https://jfinchy.github.io/stack-explorer/**

![Infrastructure tab: the response pulse returns through the Internet Gateway while the stateless NACL re-checks its egress rules](docs/screenshots/infra-hero.png)

The AWS console shows every setting at once. Platforms like Vercel hide the infrastructure completely. Stack Explorer sits in between: the real building blocks stay visible, explained at the level a developer needs to make good decisions. That means how the pieces connect, where data gets resolved, and where things break.

## Open it

```bash
git clone https://github.com/JFinchy/stack-explorer.git
cd stack-explorer
open index.html        # macOS. On Linux use xdg-open, on Windows use start
```

No build step, no server, no dependencies, no network calls. The page uses classic `<script>` tags, so it runs straight from `file://` and works offline.

## What's inside

### Start here

The landing tab: one picture of the whole system built up in three stages, then the journey from bits to a computer, a network, a server, scale, data structures and AI, with links into the other tabs.

### Computers (`#computers`)

Every part in the box, how the parts work together when you press a key, and how your computer reaches one on the other side of the planet. Two step-through pictures, plus widgets: be the processor (fetch, decode, execute), how far away the data is, what a packet looks like to each device that handles it, and distance vs bandwidth.

### Containers (`#containers`)

What a container really is, how Docker builds, ships and runs one, and how Kubernetes works underneath. Reorder a Dockerfile and see the build time change, pull the plug on a node and watch the cluster heal one decision at a time, pack pods onto nodes, and look up what a pod status such as `CrashLoopBackOff` means. It links to the EKS band on the Infrastructure tab for the AWS side.

### Infrastructure (`#infrastructure`)

An animated request flow through a modern AWS architecture, laid out top to bottom in the order a request meets each piece.

- **Pick your stack.** Every layer has a picker: identity provider, load balancer (ALB, NLB, API Gateway), where TLS ends (edge, load balancer, end to end), middle layer (GraphQL, BFF, direct), compute (ECS on Fargate, EKS, Lambda), messaging, cache, database, connection pooling and high availability.
- **Watch it move.** A DNS loop to Route 53 runs first. The request pulse then lights every stop on the way in, and the response returns on its own lane. It skips Shield and WAF, gets re-checked at stateless NACLs, and is allowed back through stateful security groups.
- **See the status codes.** Each hop shows the HTTP codes it produces: 403/429 at WAF, 304 at CloudFront, 502/504 at the load balancer, and so on.
- **Run scenarios.** Normal request, CloudFront cache hit, app cache hit, blocked by WAF, or an async failure that lands in the dead-letter queue.
- **Switch pieces off.** Turn WAF or CloudFront off to see the flow reroute, and read rule notes that explain the consequence.
- **Use the widgets.** Real-time patterns (polling, SSE, WebSocket), a decoded JWT, a VPC address plan, the DataLoader N+1 problem, a throughput slider, DLQ retries, cache-aside, HA failover, IPv4 vs IPv6 addresses, which firewall stops which attack, how engineers reach production (bastion, VPN, Session Manager, zero trust such as Zscaler), one request's path inside a Kubernetes cluster with and without a service mesh, pod and node autoscaling, and a production readiness checklist for startup, growth and enterprise.
- **Go inside Kubernetes.** Pick EKS and a "Inside the Kubernetes cluster" band appears: pods, Deployments, Services, autoscaling, pod networking and IAM, secrets, RBAC, policy and storage, with node provisioning (Karpenter, node groups, Auto Mode, Fargate) and a service mesh (Istio sidecar, Istio ambient, Linkerd) to choose.

![Every node opens a seven-section explainer: plain English, why it exists, analogy, connections, config example, gotchas and the GCP equivalent](docs/screenshots/node-modal.png)

### Links to one widget or question

Add `/widget:<id>` to a tab's address to open that widget, or `/question:<name>` for a design question:

- `index.html#frontend/widget:crp-simulator`
- `index.html#system-design/question:url-shortener`

Widget ids are the keys of `CATALOG.widgets`; a question's name is its id without `q-`. If the target doesn't exist, the tab opens as usual.

### System design (`#system-design`)

Twelve classic interview-style questions mapped onto the same stack: URL shortener, rate limiter, news feed, chat, notifications, file upload, video streaming, typeahead, ride-hailing, ticket booking, payments and leaderboard.

Each card covers requirements, a back-of-envelope estimate with its formula, a recommended stack, the building blocks it uses, key trade-offs, where it breaks, and a scaling ladder from 1K to 100M users. **Load this stack** applies the design to the Infrastructure diagram. It is a study tool, so there are no timers and no scoring.

![A system design card expanded: requirements, estimate, recommended stack and building blocks](docs/screenshots/system-design.png)

Twenty-four building blocks (consistent hashing, sagas, CQRS, circuit breakers, retries with jitter, quorums, Raft leader election, Bloom filters, geospatial indexes, fencing tokens and more) open the same explainer. Eleven widgets let you try the mechanisms yourself: consistent hashing, token bucket, fan-out, idempotency keys, consistency vs availability under a partition, circuit breaker, retry storms vs jitter, Kafka partitions and consumer groups, Bloom filter, leader election and backpressure.

![Consistent hashing ring, token bucket rate limiter, fan-out on write vs read, and idempotency keys](docs/screenshots/system-design-widgets.png)

### Frontend (`#frontend`)

The end-to-end frontend lifecycle, from build and bundle through the connection (HTTP versions, TCP and UDP, TLS and certificates), edge delivery, the browser rendering engine, runtime state and the backend bridge.

- **Visitor personas** take different routes. A **human** gets the full trip. An **SEO bot** reads `robots.txt`, `sitemap.xml` and metadata. A **DDoS bot** is turned around at the WAF and rate limiter with a `429`. A **browser AI agent** reads `llms.txt`, the accessibility tree and WebMCP tool declarations.

- **Protocols.** Pick HTTP/1.1, HTTP/2 or HTTP/3 (QUIC) and compare the round trips each needs before the first byte, then step through a TLS handshake and break it (expired certificate, wrong name, missing intermediate, TLS 1.0 only) to see the browser error each one causes.

![The DDoS persona is turned around at the WAF and rate limiter with 429 Too Many Requests](docs/screenshots/frontend-ddos-429.png)

- **Parallel rendering lanes.** HTML → DOM and CSS → CSSOM animate side by side and meet at the render tree, then continue through layout, paint and composite.

![HTML parsing and CSS download run in parallel lanes that converge at the render tree](docs/screenshots/frontend-render-fork.png)

- **Widgets.** A rendering and hydration timeline (CSR vs streaming SSR vs islands), a critical rendering path and Core Web Vitals simulator, and a browser storage matrix.

<p align="center">
  <img src="docs/screenshots/frontend-web-vitals.png" width="620" alt="Core Web Vitals simulator with render-blocking JavaScript ticked: the pipeline stalls at DOM and LCP rises to 3.2 s">
</p>

### Delivery (`#delivery`)

How a change reaches production: commit, branch and pull request, CI, versioning, deploy, progressive delivery, and what happens after release.

- **Pick the change** (new feature, hotfix, dependency bot) and the strategies: trunk-based vs GitHub flow vs GitFlow, Changesets vs semantic-release, CI push vs GitOps, rolling vs blue/green vs canary, feature flags on or off.
- **Scenarios** stop the change where it would really stop: review requests changes, a unit test fails while the security scan lane keeps running, canary metrics trigger a rollback, or the kill switch turns a released feature off without a deploy.
- **Widgets.** Branching strategies drawn as commit graphs, a Changesets calculator with changelog preview, a rollout simulator that shows how much traffic each strategy exposes to a bad version, and a feature flag targeting table with stable percentage buckets.

![Delivery tab: commit graphs for each branching strategy beside the CI lanes](docs/screenshots/delivery.png)

### AI (`#ai`)

AI for developers: a desktop chat app, a terminal agent and a remote agent; how a request reaches a model (direct, Bedrock, gateways and routers); ways of working across a change; and ten evaluation ideas with widgets for retrieval metrics and Elo ratings. Three eval charts show whether a difference is real, whether a judge model agrees with people, and "works once" vs "works every time".

### LLMs (`#llm`)

How a language model works inside. Build a byte-pair tokenizer one merge at a time, see which words attention looks at, turn the sampling dials, and train a 36-weight language model in the page. Then see how one model serves many people (KV cache, batching, multi-GPU, autoscaling).

### Cards and flashcards

Cards on the learning tabs carry a small picture, and any card that is a choice shows its pros and cons. **Go deeper** links chain from one card to the next: Database leads to nine kinds of database, and each of those to how it works. A trail shows the way back. **🃏 Flashcards** covers the answers in any band so you can guess first, then go over the ones you missed.

The Security tab also covers secrets management with HashiCorp Vault.

### Architecture diagrams and audio

Each System design question now opens with an architecture diagram you step through, with numbered arrows that light up in order and a matching text list.

![Chat question: step 5 of 7 lit on the architecture diagram](docs/screenshots/system-design-diagram.png)

Every tab, band and question has a **🎧 Listen** button for a NotebookLM audio overview. The source pack for each audio is generated from the catalog (`node tools/audio-sources.mjs`); see [`audio/README.md`](audio/README.md) to add your own.

### On a phone

The layout reflows down to 320 px with no horizontal page scrolling. On phones the tabs become a swipeable row, Play/Pause floats in the corner, step diagrams scroll themselves to the current step, and touch screens get larger controls.

<p align="center">
  <img src="docs/screenshots/mobile-390.png" width="520" alt="Stack Explorer at 390 px wide">
</p>

## Highlights

- **Data-driven catalog.** 465 nodes, 12 questions with architecture diagrams, 30 pickers, 66 cross-layer rules and 11 flows across ten tabs, all in `window.CATALOG`. The UI holds no content of its own.
- **Route planner.** One function turns the current picks and toggles into an ordered route. It skips nodes that are off, not on the path, or excluded by a condition (for example, Lambda bypasses the private-subnet NACL).
- **Personas.** The same engine routes four very different visitors through the Frontend tab, each with its own turnaround behavior.
- **Parallel lanes.** The flow animator handles forks and convergence as well as linear request/response lanes.
- **Hover trace.** Hover or focus any component to highlight every route that touches it and dim the rest.
- **GCP toggle.** One switch renames every infrastructure component to its Google Cloud equivalent, with a one-line note on the meaningful difference.
- **Export spec.** The Stack Summary panel exports your current selection as JSON (`stack-explorer/spec@1`), ready for future tooling.
- **Concept index.** Search every node across all tabs and jump straight to its explainer.
- **Reduced motion and accessibility.** The Motion toggle (and `prefers-reduced-motion`) replaces pulses with static arrows. Screen readers get ordered lists of each route, and a live region announces changes. All controls work from the keyboard, and modals trap focus and restore it when they close.

## How it works

```
catalog (js/catalog/)  →  planner (js/engine/core.js)  →  flow animator (js/engine/flow.js)  →  views (js/app/)
     data only               picks + toggles → route         lanes, pulses, labels             tabs, modal, widgets
```

1. **Catalog.** `js/catalog/` defines nodes, layers, pickers, toggles, rules, flows and questions. Each content file calls `CATALOG.addNodes({...})` and nothing else.
2. **Planner.** `SE.plan` in `js/engine/core.js` resolves the current stack into lanes: the forward route, the return route with per-stop egress behavior, DNS, token and async side trips, and turnarounds. `SE.spec` produces the exported JSON.
3. **Flow animator.** `js/engine/flow.js` draws the planned lanes in SVG and plays pulses along them, with pauses at each hop, floating labels, status pills and parallel forks.
4. **Views.** `js/app/` renders the tabs, the pickers, the cards and flashcards, the Stack Summary, the Concept index and the widgets, all from catalog data.

The data contract is in [`SCHEMA.md`](SCHEMA.md). The product spec, the source of truth for behavior, is in [`docs/SPEC.md`](docs/SPEC.md).

## Checks

```bash
node check.mjs                 # catalog + route planner: must report 0 failed
node tests/run-browser.mjs     # browser behavior suites
```

`check.mjs` needs only Node. It asserts required fields, that every link and condition resolves, route egress and status values, and that no real-looking secrets appear in config examples.

The browser suites drive a real browser through the [`agent-browser`](https://www.npmjs.com/package/agent-browser) CLI, which must be on your `PATH`. They cover routes, the return lane, status pills, personas, DNS behavior, hover trace, optional switches, focus restoration, every modal's seven sections, the widgets, the spec JSON, overflow at 320/390/575/768/1024 px, phone behaviour, and console errors. Pass `--session NAME` to use a dedicated browser session.

## Contributing content

Adding a component means adding data, not UI code:

1. Add a node entry to the relevant file in `js/catalog/content/`. Follow the fields in [`SCHEMA.md`](SCHEMA.md), and copy a worked example from `js/catalog/examples.js`.
2. If it should appear in the diagram, reference it from a layer row in `js/catalog/structure-infra.js` or `structure-frontend.js`.
3. Run `node check.mjs` and fix anything it flags until it reports 0 failed.

Write the first sentence of `plainEnglish` for a developer who has never used AWS or browser internals. Use placeholder values (`123456789012`, `example.com`, `EXAMPLE`) in config examples, never real keys or account IDs.

## Roadmap and bigger ideas

None of this exists yet. Stack Explorer is a study tool today. The long-term direction is to turn the same diagram into a control surface for real systems.

### Replay

Record a real request or trace and replay it hop by hop on the diagram. Each span lights its hop, slow hops glow, and errors show the status pill where they happened. A **hop inspector** fits here too: click an edge to see which headers were added or stripped, where TLS terminated, how the body changed (compression, BFF reshaping, GraphQL field selection) and which rule let the traffic through.

### Build to an actual stack

Turn the stack you picked (the Export spec JSON) into real infrastructure as code with Terraform/OpenTofu, CDK or Pulumi, and deploy it. Changes would land as reviewable pull requests rather than console clicks. A deploy flow on the diagram could show the CI pipeline and the rollout strategy (rolling, blue-green, canary).

### Observability

Feed live OpenTelemetry traces and metrics from that deployed stack back into the same diagram, so it becomes a live map of real traffic, latency and errors. That needs a collector endpoint, redaction rules and a mapping from spans to nodes. It is a deliberately different trust boundary from today's offline page.

### Infra actions

Act from the diagram: scale a service, fail over a database, toggle a WAF rule or flush a cache. Guard rails would include previews of the blast radius, confirmations, and changes routed through the same IaC path, so nothing drifts.

### More depth

- **Backend deep dive** as a fourth tab: query plans and index choice, connection pools, threads vs event loops, serialization cost (JSON vs Protobuf) and gRPC.
- **Kubernetes drill-down** when compute is EKS: ingress → service → kube-proxy/eBPF → pod, plus autoscaling, readiness probes and an eviction scenario.
- **Kafka and workers**: Amazon MSK in the messaging picker, plus a workers picker that shows consumer groups, partitions and offsets.
- **Protocol labels**: HTTP/2, HTTP/3/QUIC, gRPC and TLS termination points on each lane, and more streaming options (gRPC streaming, WebTransport).
- **A data-model tab** with clearly synthetic fake data, comparing relational and DynamoDB single-table designs for the same access patterns.
