# Infrastructure: Compute

> Audio id: `infra-compute`. Save the NotebookLM audio as `audio/infra-compute.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on where your code runs. The choice decides how you scale, pay and deploy.

## Compute

Where your code runs. The choice decides how you scale, pay and deploy.

**Choice on the page: Compute.** Options: ECS on Fargate, Amazon EKS (Kubernetes), AWS Lambda.

**Choice on the page: Architecture style.** Options: Monolith, Microservices.

**Choice on the page: State.** Options: Stateless services, Stateful services.

**Interactive widget: Throughput estimate.** Drag to change how many copies of your code run at once.

**Warnings the page shows for some combinations:**
- A Network Load Balancer cannot target Lambda functions. Use an ALB or API Gateway in front of Lambda.
- Lambda with Aurora and no connection pooler can run the database out of connections: every Lambda copy running at once opens its own connection, so a traffic spike floods the database (max_connections). Add RDS Proxy.
- Lambda execution environments come and go without warning, so in-memory state is lost. Keep session and state in ElastiCache or the database.
- A Lambda invocation lasts at most 15 minutes and cannot accept a long-lived inbound WebSocket itself. For WebSockets, API Gateway holds the connection and invokes Lambda per message.
- Stateful servers need sticky sessions or connection-aware routing, and scaling in drops whatever state the removed copy held.
- On EKS, the AWS Load Balancer Controller watches Ingress resources and creates the ALB for you. It configures the ALB; traffic never passes through it.
- Clients calling many microservices directly means more round trips, and every service must handle auth, CORS and versioning on its own.
- To reach a database in private subnets, the Lambda function must be attached to the VPC. Requests still reach it through the Lambda service, not through your subnets' NACLs.
- Every task now serves TLS with its own certificate. Rotate them automatically (a service mesh, or AWS Private CA with cert-manager): an expired internal certificate fails health checks and turns into 502 or 503 errors.
- A service mesh pays off with many services calling each other. A monolith has few internal calls, so the mesh adds moving parts for little gain beyond mTLS.

### Circuit breaker (Breaker)

A safety switch in your code around calls to another service. After too many failures it stops calling for a while and fails fast, then lets a few test calls through to see if the service has recovered.

**Why it exists:** When a dependency is slow or down, waiting on every call ties up threads and connections until your own service falls over too. Failing fast keeps your service healthy and gives the dependency room to recover.

**Analogy:** The breaker in your home's fuse box: when a circuit overloads it trips, cutting power before the wiring catches fire, and you flip it back once the fault is fixed.

**Gotchas:**
- While the breaker is open, callers get the fallback or an error immediately. Map it to 503 Service Unavailable with a Retry-After header, not 500.
- Retries without a breaker multiply load on a struggling service (a retry storm). Combine retries with backoff, jitter and a breaker.
- Each copy of your service keeps its own breaker state, so 20 tasks open at slightly different times. That is normal.
- A fallback that silently returns stale or empty data can hide an outage. Log and alarm when the breaker opens.

**On Google Cloud:** Same pattern (library or service mesh). On GKE, Cloud Service Mesh (Istio) can do outlier detection and circuit breaking in the sidecar; on AWS, App Mesh reached end of support in September 2026, so in-code libraries, ECS Service Connect (which has outlier detection) or Istio on EKS are the usual choice.

### ECS on Fargate (ECS Fargate)

A service that runs your containers for you. You say how much CPU and memory each copy needs and how many copies you want, and AWS finds the capacity and keeps them running.

**Why it exists:** Running containers yourself means patching servers, packing containers onto them and replacing failed machines. Fargate removes the servers, and ECS keeps the desired number of tasks healthy and registered with the load balancer.

**Analogy:** Hiring a catering company with its own kitchen: you hand over the recipe and headcount, and they handle the stoves, the staff and the replacements.

**As a choice:** Managed container runtime with no servers or clusters to patch.

Pros:
- No servers or nodes to manage
- Simple model: task definitions and services
- Scales with Service Auto Scaling
- Runs any container, including long-lived connections

Cons:
- Costs more per vCPU than well-packed EC2
- Cold start of tens of seconds when adding tasks
- AWS-specific, so less portable than Kubernetes

**Best for:** Teams that want containers on AWS without running Kubernetes.

**Gotchas:**
- A task that fails the load balancer health check is stopped and replaced, which can loop. 503 Service Unavailable from the ALB during a deploy usually means no task is registered in the target group yet. Set a health check grace period.
- Tasks stopped by a deploy or scale-in get SIGTERM, then SIGKILL after the stop timeout (30 s by default). Handle SIGTERM and finish in-flight requests.
- The execution role pulls images and writes logs; the task role is what your code uses. Mixing them up gives AccessDenied errors at runtime.
- Each task has its own network interface and IP in your subnet, so a small subnet can run out of addresses during a large scale-out.

**On Google Cloud:** Cloud Run. Cloud Run is the closest match: you deploy a container and Google scales it, even to zero, whereas ECS keeps a fixed minimum number of tasks you size yourself.

### Amazon EKS (Kubernetes) (EKS)

Kubernetes run by AWS. You describe the containers you want in manifests, and Kubernetes keeps that many pods running across a pool of machines called nodes.

**Why it exists:** Teams that already use Kubernetes want its tooling and portability without operating the control plane. EKS runs and patches the control plane for you, and you choose how the nodes are provided.

**Analogy:** Renting a fully staffed air traffic control tower for your own airport: you decide which planes land where, and someone else keeps the tower running.

**As a choice:** AWS-managed Kubernetes control plane; you run workloads as pods.

Pros:
- Standard Kubernetes tooling and portability
- Rich scheduling, autoscaling and ecosystem
- Strong fit for many services on shared nodes

Cons:
- Steepest learning curve and most moving parts
- Cluster upgrades and add-ons are your responsibility
- Control plane has a fixed hourly cost

**Best for:** Organizations with Kubernetes skills running many services.

**Gotchas:**
- A pod with no passing readiness probe gets no traffic. If every pod fails it, the target group has no registered targets and the ALB returns 503 Service Unavailable.
- Pods that exceed their memory limit are killed with OOMKilled and restart in a loop (CrashLoopBackOff). Set requests and limits from real measurements.
- Nodes come from managed node groups, Karpenter, Fargate or EKS Auto Mode. Pods stuck in Pending usually mean no node can fit them or the VPC has run out of IP addresses.
- EKS manages the control plane only. Upgrading Kubernetes versions, add-ons and node images is still your job, and old versions move to paid extended support.

**On Google Cloud:** Google Kubernetes Engine (GKE). GKE Autopilot manages nodes for you by default, while on EKS you pick node groups, Karpenter, Fargate or EKS Auto Mode yourself.

### AWS Lambda (Lambda)

Run a function in response to an event, without managing any servers. AWS starts a copy of your code when a request arrives and you pay only while it runs.

**Why it exists:** Spiky or low traffic makes always-on servers wasteful. Lambda scales from zero to many copies automatically and charges per millisecond of execution, so idle time costs nothing.

**Analogy:** A taxi instead of a car you own: nothing to park or maintain when you are not travelling, but there is a short wait when you first call one.

**As a choice:** Event-driven functions that scale per request and bill per millisecond.

Pros:
- No servers; scales to zero when idle
- Pay only for execution time
- Built-in triggers for queues, streams and HTTP

Cons:
- Cold starts add latency to some requests
- 15-minute limit and cannot hold sockets open
- Can overwhelm databases with parallel connections

**Best for:** Spiky or event-driven workloads and glue code between AWS services.

**Gotchas:**
- On default Lambda, each execution environment handles one request at a time: 100 simultaneous requests need 100 environments, and a new one starts cold (extra latency for runtime start and your init code). Lambda Managed Instances, which run on EC2 capacity, can process several requests per environment.
- Throttled calls return 429 TooManyRequestsException. Accounts default to 1,000 concurrent executions per Region (raisable), and each function scales by up to 1,000 more concurrent executions every 10 seconds.
- The maximum duration is 15 minutes. A function that times out fails with Task timed out, and API Gateway or an ALB may return 502 or 504 first.
- A function reaches private resources, such as a database in your VPC, only when attached to the VPC. Many concurrent executions can also exhaust database connections, so pool them (for example with RDS Proxy).
- Event sources like SQS and EventBridge retry failed invocations, so handlers must be idempotent.

**On Google Cloud:** Cloud Run functions. Cloud Run functions (formerly Cloud Functions) are the match, but they run on Cloud Run, which can handle many requests per instance, while default Lambda gives each request its own environment.

### Monolith

One application, built and deployed as a single unit, that contains all your features. You scale it by running more identical copies.

**Why it exists:** A single codebase and a single deploy are the simplest way to build a product. Calls between features are plain function calls, so there is no network to fail between them.

**Analogy:** A single department store: everything is under one roof with one front door, which is easy to run until the building gets too big to change safely.

**As a choice:** One deployable application containing all features.

Pros:
- Simplest to build, test and deploy
- No network calls between features
- One thing to monitor and debug

Cons:
- Scales as a whole, not per feature
- One failure or bad deploy can take everything down
- Gets harder to change as the team and code grow

**Best for:** Small teams and new products where speed and simplicity matter most.

**Gotchas:**
- One bad deploy affects every feature at once. A memory leak in one module can crash the whole app and return 502 or 503 for unrelated pages.
- You scale everything together, even if only the checkout module is busy.
- Without clear module boundaries the code becomes tangled over time. A well-structured (modular) monolith is much easier to split later.
- Large teams collide in one codebase and one release pipeline, which slows deploys.

**On Google Cloud:** Same pattern. A monolith deploys the same way on Cloud Run or GKE; nothing about the pattern is specific to a cloud.

### Microservices

Your application split into many small services, each owning one job and its own data, that talk to each other over the network. Each can be deployed and scaled on its own.

**Why it exists:** When many teams share one codebase, they block each other. Independent services let teams ship on their own schedule, scale hot spots separately and contain failures.

**Analogy:** A food court instead of a single restaurant: each stall runs its own kitchen and menu, but you now need signs, a shared seating area and a way to pay at each one.

**As a choice:** Many small services, each deployed and scaled independently.

Pros:
- Teams deploy independently
- Scale and isolate each service on its own
- Each service can pick its own data store

Cons:
- Network failures and latency between services
- Distributed data and harder debugging
- Much higher operational overhead

**Best for:** Larger organizations with several teams and clear domain boundaries.

**Gotchas:**
- Every call between services can fail or be slow. Use timeouts, retries with backoff and a circuit breaker, and expect 503 or 504 from a downstream service.
- A slow service can stall its callers, which stall theirs (cascading failure). Fail fast and set limits.
- Data is split across services, so there are no cross-service joins or transactions. You need events, sagas or API composition instead.
- You now need distributed tracing, per-service dashboards and many pipelines. The operational cost is real and starts on day one.

**On Google Cloud:** Same pattern. Runs the same way on Cloud Run or GKE; Cloud Service Mesh (Istio) provides service-to-service traffic management on Google Cloud.

### Stateless services (Stateless)

Each request carries or looks up everything the server needs, so the server remembers nothing between requests. Any copy of your app can answer any request.

**Why it exists:** If no copy holds unique data, you can add, remove or replace copies freely, and the load balancer can send a request anywhere. That makes scaling, deploys and failure recovery routine.

**Analogy:** A bank where every teller can serve any customer because all the records are in the central system, not in the teller's drawer.

**As a choice:** No per-user data kept in the server; shared state lives in a store.

Pros:
- Scale out and in freely
- Any copy can serve any request
- Deploys and failures are painless

Cons:
- Needs an external store for sessions and caches
- Adds a network hop to read that state
- Shared store becomes a dependency to run well

**Best for:** Most web and API workloads, and anything on Lambda or autoscaling containers.

**Gotchas:**
- Anything kept in local memory or on local disk, such as sessions, uploads and caches, is invisible to other copies. The symptom is users randomly logged out with 401 Unauthorized after a request lands elsewhere.
- Moving state to a shared store makes that store a dependency. It must be fast and highly available, or every request slows down.
- Signed tokens such as JWTs keep session data on the client, but you cannot easily revoke one before it expires.
- Local caches are still fine as optional speed-ups if the app works correctly when they are empty.

**On Google Cloud:** Same pattern. Cloud Run assumes stateless containers and can add or remove instances at any time; use Memorystore for shared session data.

### Stateful services (Stateful)

The server keeps data about a user or connection in its own memory or disk between requests. Later requests must reach the same server to find that data.

**Why it exists:** Keeping state locally is fast and simple, and some workloads need it: open WebSocket connections, in-memory game rooms or large local caches. Looking everything up from a shared store would be slower or awkward.

**Analogy:** A waiter who remembers your whole order in their head. Service is quick, but if they go home mid-meal, the order is lost.

**As a choice:** The server keeps state in memory or on disk between requests.

Pros:
- Fast local access to session data
- Natural for long-lived connections
- Fewer calls to external stores

Cons:
- Needs sticky sessions or connection-aware routing
- State lost on scale-in, crash or redeploy
- Harder to scale and balance evenly

**Best for:** WebSocket servers, game rooms and workloads where the data must sit next to the code.

**Gotchas:**
- In-memory state is lost when a task is replaced, redeployed or scaled in. Users see sessions vanish, or a 401 Unauthorized, at exactly those moments.
- Sticky sessions send repeat requests to the same target, but load can become uneven: one busy target stays busy.
- Lambda environments are short-lived and not guaranteed to be reused, so Lambda is a poor home for state you cannot lose.
- Scaling in must drain connections gracefully. Set deregistration delay and handle SIGTERM, or you drop live sessions.

**On Google Cloud:** Same pattern. Cloud Load Balancing supports session affinity, and GKE StatefulSets give pods stable identities and disks; the trade-offs match AWS.

### Feature flags (Flags)

An if-statement in your code whose answer comes from configuration you can change at runtime. You can turn a feature on or off, or show it to some users, without deploying again.

**Why it exists:** Releasing code and releasing a feature are different decisions. Flags let you merge unfinished work safely, roll a feature out gradually, and switch it off in seconds if it misbehaves.

**Analogy:** A light switch on a wall: the wiring is installed in advance, and you decide later when to turn the light on.

**Gotchas:**
- Always give a safe default for when the flag service is unreachable. A flag lookup that throws should not turn into a 500 Internal Server Error.
- Stale flags are technical debt: old branches stay in the code long after the rollout. Give each flag an owner and a removal date.
- Combinations multiply. Ten independent flags are 1,024 possible states, and you test only a few of them.
- AWS AppConfig delivers feature flags with validators and gradual deployment, and LaunchDarkly and similar services work through the OpenFeature standard. Cache values locally so evaluation adds no network call per request.
- Keep a kill switch for risky features, and protect who can change production flags, since a flag change is a production change.

**On Google Cloud:** Same pattern (Firebase Remote Config or a vendor). Google Cloud has no direct AppConfig equivalent for server flags; teams use Firebase Remote Config or an OpenFeature-compatible vendor.
