# Frontend: Data and backend bridge

> Audio id: `fe-bridge`. Save the NotebookLM audio as `audio/fe-bridge.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how the browser talks to your backend for data after the page loads.

## Data and backend bridge

How the browser talks to your backend for data after the page loads.

**Choice on the page: API style.** Options: Browser to BFF (REST/JSON), Browser to GraphQL.

**Warnings the page shows for some combinations:**
- GraphQL usually uses POST, which CDNs do not cache. Persisted queries turn each query into a short id sent with GET, so responses can be cached and arbitrary queries rejected.

### Browser to BFF (REST/JSON) (BFF (REST))

The browser calls a small server built just for this frontend, a Backend for Frontend, over ordinary REST and JSON. It offers one endpoint per screen and gathers the data from the real services behind it.

**Why it exists:** A screen often needs data from several services. Making the browser call each one is slow and leaks internal details. A BFF assembles exactly what the screen needs, keeps secrets and tokens on the server, and shares the page's own domain, so session cookies work and CORS is not needed.

**Analogy:** A waiter who takes your whole order, visits the kitchen, bar and bakery, and brings back one tray, instead of you queuing at each counter.

**As a choice:** The browser calls a purpose-built server over REST and JSON, with one endpoint per screen and cookie-based auth.

Pros:
- One round trip per screen
- Secrets and upstream tokens stay on the server
- Same origin means cookies work and no CORS
- Plain HTTP caching and tooling

Cons:
- Another service per frontend to build and run
- Endpoints are tied to screens and change with the UI
- Over-fetching if one endpoint serves several screens
- Cookie auth needs CSRF protection

**Best for:** Apps with a clear set of screens and a single main web client.

**Gotchas:**
- 401 Unauthorized means the session cookie is missing or expired; 403 Forbidden means you are signed in but not allowed. Treat them differently in the UI.
- If the BFF is on a different origin, the browser blocks the call with 'blocked by CORS policy' unless the server sends Access-Control-Allow-Origin and, for cookies, Access-Control-Allow-Credentials. Serving the BFF under the same domain (/api) avoids this.
- Cookie-based auth makes cross-site request forgery possible: use SameSite cookies and CSRF tokens or custom headers for state-changing requests.
- Per-screen endpoints can drift into duplicated logic across BFFs. Keep the BFF thin: aggregate and shape data, leave business rules in the services.
- A slow upstream service makes the whole screen slow, and the gateway may return 502 or 504. Set timeouts, and return partial data where the page can still be useful.

**Standard or tool:** HTTP, Fetch and JSON (WHATWG Fetch, RFC 9110) with the BFF pattern. The HTTP pieces are universal. 'Backend for Frontend' is an architectural pattern, not a standard.

### Browser to GraphQL (GraphQL)

The browser sends one query to a single endpoint listing exactly the fields the screen needs, and gets back JSON in that shape. Clients such as Apollo, urql and Relay manage the cache and the requests.

**Why it exists:** Screens differ in what data they need. Fixed REST endpoints either return too much or need several calls. GraphQL lets each screen ask for its own shape, while the server stays one typed schema, which suits many clients and fast-changing UIs.

**Analogy:** A restaurant where you tick exactly the items you want on one order slip, and the kitchen returns precisely those, instead of a fixed set meal.

**As a choice:** The browser sends a typed query to one endpoint and receives exactly the fields it asked for.

Pros:
- Each screen asks for exactly its data, no over-fetching
- One typed schema serves many clients
- Mature client caches (Apollo, urql, Relay)
- Persisted queries give CDN-cacheable GET and a safer allowlist

Cons:
- POST by default, so HTTP caching needs extra work
- Errors arrive as HTTP 200 with an errors array
- Query cost and N+1 problems move to the server
- More tooling and concepts to learn than plain REST

**Best for:** Many different screens or clients that each need a different shape of the same data.

**Gotchas:**
- A GraphQL response often returns HTTP 200 even when something failed. Always check the errors array in the body, not just res.ok.
- POST requests are not cached by CDNs or the browser. Use persisted queries with GET, or the client's normal cache, to get caching back.
- Letting any client send arbitrary queries invites expensive nested ones. Use persisted queries (an allowlist), depth and cost limits, and disable introspection in production if it fits your policy.
- Without a normalised client cache, two components asking for the same object keep separate copies. Give types stable ids and let Apollo, urql or Relay normalise them.
- Query text bundled in the client grows the JavaScript; compile queries at build time and send ids instead.

**Standard or tool:** GraphQL (GraphQL Foundation specification), GraphQL over HTTP. An open specification governed by the GraphQL Foundation, not a W3C or IETF standard. Persisted queries are a widely used convention; the GraphQL over HTTP spec is still maturing.

### Real-time from the browser (SSE and WebSockets) (Real-time)

Ways for the server to push updates to an open page without the page asking again. Server-Sent Events (EventSource) stream text from server to browser; WebSockets keep a two-way channel open.

**Why it exists:** Polling wastes requests and feels slow for live scores, chat, progress bars or notifications. A long-lived connection delivers each update the moment it exists. Choose SSE for one-way feeds and WebSockets when the browser also sends frequent messages.

**Analogy:** A phone call versus checking your letterbox: polling is walking to the letterbox every minute; SSE is a radio broadcast you listen to; a WebSocket is a phone call where both can talk.

**Gotchas:**
- Load balancers and proxies close idle connections (the AWS ALB default idle timeout is 60 seconds). Send a heartbeat or comment line every 15 to 30 seconds, or the stream silently drops.
- Over HTTP/1.1 browsers allow only about 6 connections per domain, so several SSE streams in several tabs can starve normal requests. HTTP/2 multiplexes streams on one connection and removes that problem.
- WebSockets do not reconnect by themselves, and EventSource cannot set custom headers (so no Authorization header). Plan auth with cookies or short-lived tokens, and handle reconnect with backoff.
- After a reconnect, updates sent during the gap are lost unless events have ids and the server can replay from Last-Event-ID (SSE) or your own cursor (WebSocket).
- Some corporate proxies buffer or block these connections; a 400 or 426 on the upgrade, or a stream that arrives in bursts, usually means buffering. Use wss:// and disable proxy buffering for the stream.

**Standard or tool:** Server-Sent Events (WHATWG HTML), WebSocket (RFC 6455, WHATWG). Both are mature and supported everywhere. WebTransport is a newer alternative but not as widely used.
