# Infrastructure: Middle layer

> Audio id: `infra-middle`. Save the NotebookLM audio as `audio/infra-middle.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on an optional layer that shapes requests for each client before they reach your services.

## Middle layer

An optional layer that shapes requests for each client before they reach your services.

**Choice on the page: Middle layer.** Options: GraphQL gateway, Backend for Frontend (BFF), Direct to service (no middle layer).

**Interactive widget: DataLoader: N+1 vs batched.** One query asks for 4 posts and each post's author.

**Warnings the page shows for some combinations:**
- GraphQL without DataLoader: each field resolver fetches on its own, so one query for 50 posts can make 51 database calls (the N+1 problem).
- Clients calling many microservices directly means more round trips, and every service must handle auth, CORS and versioning on its own.

### GraphQL gateway (GraphQL)

One web address where a client sends a query naming exactly the fields it wants, and gets back just those fields, even when they come from several services.

**Why it exists:** With plain REST, a screen often needs several calls and gets more data than it uses. A GraphQL server runs a function (a resolver) for each field and assembles one response, so the client makes one round trip and the backend teams can evolve fields independently.

**Analogy:** Ordering from a menu where you tick the exact items you want, and the kitchen brings them all on one tray, rather than visiting each stall yourself.

**As a choice:** One query endpoint where clients ask for exactly the fields they need.

Pros:
- One round trip for a whole screen
- No over-fetching or under-fetching
- Typed schema that doubles as documentation
- Federation can combine services behind one endpoint

Cons:
- Partial failures return 200 with an errors array
- HTTP caching is harder than REST
- Needs depth and cost limits against expensive queries
- N+1 queries unless you batch with DataLoader

**Best for:** Many client types with different data needs, or many backend services behind one API.

**Gotchas:**
- A GraphQL request that partly fails still returns 200 OK, with the problems listed in an errors array next to the partial data. Monitoring that only counts HTTP 5xx will miss it.
- Without limits, one client can send a deeply nested query that costs the backend dearly. Set maximum query depth, complexity limits and timeouts, and consider persisted queries.
- Every request is a POST to one URL, so CDN and HTTP caching work poorly. Cache at the resolver or with persisted queries via GET instead.
- Resolvers that fetch per item create the N+1 problem: 50 posts can mean 51 database queries. Use DataLoader to batch them.
- Invalid queries usually return 400 Bad Request. Authentication failures should return 401 before any resolver runs.

**On Google Cloud:** Apollo Router on GKE / Cloud Run (or Apigee). Google has no general-purpose managed GraphQL gateway like AppSync (Firebase Data Connect offers GraphQL over Cloud SQL); teams usually run Apollo or similar. On AWS, AppSync is the managed option, and Apollo Federation can stitch several subgraphs behind one endpoint on either cloud.

### Backend for Frontend (BFF) (BFF)

A small server built for one kind of client, such as the mobile app or the website. It calls the backend services for the screen, combines their answers and returns exactly what that client needs.

**Why it exists:** Mobile and web screens need different data and different payload sizes, and one general API ends up serving neither well. A BFF owned by the client team aggregates calls and shapes responses, so the client stays simple and backend services stay general.

**Analogy:** A personal assistant for each department who gathers the paperwork from several offices and hands you one tidy folder in the format you prefer.

**As a choice:** A small API per client type that aggregates calls and shapes responses.

Pros:
- Responses fit each client's screen
- Fewer round trips from slow mobile networks
- Owned by the client team, so it changes with the UI
- Simple to build compared with a GraphQL setup

Cons:
- One more service per client type to run
- Logic can be duplicated between BFFs
- Adds a hop and its own failure modes

**Best for:** A few distinct clients (mobile, web) that need different views of the same services.

**Gotchas:**
- If one of the downstream calls fails, decide what the BFF returns: a partial page, a cached copy or an error. Returning 500 for every upstream hiccup makes the app feel flaky.
- Aggregated calls add up: a slow service makes the whole screen slow, and a BFF behind API Gateway hits the 29–30 s integration timeout, or behind an ALB the idle timeout (60 s by default), returning 504. Set short timeouts on each call.
- Each client type gets its own BFF, so shared logic can be copied around. Keep business rules in the services and keep the BFF to shaping and aggregation.
- The BFF is a new service to deploy, monitor and secure. It must still verify the user's token, not trust the client.

**On Google Cloud:** Backend for Frontend (BFF) on Cloud Run or GKE. The BFF is an ordinary service; on GCP it usually runs on Cloud Run behind a Cloud Load Balancer or API Gateway.

### Direct to service (no middle layer) (Direct)

The client's requests go through the load balancer straight to your service, with no extra layer in between to combine or reshape data.

**Why it exists:** Every extra layer adds latency, cost and something to maintain. If one service already returns what each client needs, a middle layer solves a problem you do not have.

**Analogy:** Walking up to the right counter yourself instead of going through a personal assistant.

**As a choice:** Clients call services directly through the load balancer.

Pros:
- Fewest moving parts and hops
- Lowest latency and cost
- Nothing extra to deploy
- Fits a monolith or a single API

Cons:
- Clients make several calls when data is split across services
- Each service repeats auth, CORS and versioning
- Clients depend on every service's response shape

**Best for:** A monolith or a small set of services where every client needs the same data.

**Gotchas:**
- Each service must verify the user's token itself, and handle CORS and versioning. Skipping this check on one service leaves a gap that returns data to anyone: reject with 401 Unauthorized.
- With many microservices, the client makes many calls per screen, which is slow on mobile networks.
- Every client is tied to the services' response shapes, so a change in a service can break the apps. Plan versioned APIs.
- A monolith with one API is a perfectly good fit here. Add a middle layer when screens start needing several calls or different shapes.

**On Google Cloud:** Cloud Load Balancing straight to Cloud Run or GKE. Same idea: the load balancer's URL map routes paths to backend services without a gateway layer in between.

### DataLoader (batching) (DataLoader)

A small helper that collects every lookup made during one request and sends them as a single query. Its cache lives for that one request only and is never shared across users.

**Why it exists:** Fetching related items one at a time, like each post's author, turns one query into dozens (the N+1 problem). DataLoader waits for the current tick of the event loop, then fetches all requested keys at once and removes duplicates.

**Analogy:** A waiter who writes down the whole table's drink orders and makes one trip to the bar, instead of walking over once per glass.

**Gotchas:**
- The DataLoader cache is per request, not shared across users. Create new loaders for every request. A loader created once at startup would keep serving one user's data to the next and leak private data.
- The batch function must return an array of the same length and in the same order as the keys, or DataLoader throws an error and every caller in the batch fails.
- It batches only calls made in the same tick of the event loop. Awaiting each lookup in a loop before starting the next defeats batching.
- Batching does not replace caching across requests. For data shared between users, use ElastiCache or an HTTP cache, with care for authorization.

**On Google Cloud:** Same library, any cloud. DataLoader is an application-level library, so it works the same on Cloud Run or GKE; Google Cloud has no managed equivalent.
