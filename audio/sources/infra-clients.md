# Infrastructure: Clients and Real-time pattern

> Audio id: `infra-clients`. Save the NotebookLM audio as `audio/infra-clients.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on where requests start: an app on a phone, a single-page app in a browser, or another company's server.

## Clients

Where requests start: an app on a phone, a single-page app in a browser, or another company's server.

**Choice on the page: Request from.** Options: Mobile app (iOS / Android), Web browser (single-page app), Partner / third-party server.

### Mobile app (iOS / Android) (Mobile app)

A native app on a phone that calls your API over the internet. It signs the user in once, keeps the tokens it receives, and attaches them to every request.

**Why it exists:** Most users reach your product from a phone. A mobile app cannot keep a secret, because anyone can unpack the app, so it uses the OAuth 2.0 authorization code flow with PKCE instead of an embedded client secret.

**Analogy:** A hotel key card: you check in once at the desk, then the card opens your door without showing ID again, until it expires.

**Gotchas:**
- A 401 Unauthorized on an API call usually means the access token expired (often after 5 to 60 minutes). Use the refresh token to get a new one, and retry once.
- Never embed a client secret or API key in the app binary. Anyone can extract it, so mobile apps are public clients and rely on PKCE.
- Store tokens in the Keychain or Keystore, not in plain preferences or files that can be read from a backup or a rooted device.
- Use the system browser (ASWebAuthenticationSession or Custom Tabs) for sign-in, not an embedded web view, so the app never sees the password.

**On Google Cloud:** Firebase Authentication SDK / Google Identity. The client flow is the same OAuth 2.0 + PKCE; on Google Cloud the SDK usually comes from Firebase, which wraps token storage and refresh for you.

### Web browser (single-page app) (Browser SPA)

A web page whose JavaScript loads once and then calls your API in the background. The browser decides which requests to other sites are allowed (CORS) and whether cookies or tokens go along.

**Why it exists:** A single-page app runs entirely in the user's browser, so it is a public client: it cannot hold a secret. The browser also enforces rules (CORS, cookie scopes) that your API and edge must be set up to satisfy.

**Analogy:** A customer who walks into your shop and asks the staff questions directly, while a security guard (the browser) checks which other shops they are allowed to talk to.

**Gotchas:**
- A CORS failure shows in the browser console, not as a server error: the request may have succeeded, but the browser hides the response. A preflight OPTIONS request that returns 403 or 404 is a common cause.
- Access-Control-Allow-Origin: * cannot be combined with credentials (cookies). Name the exact origin instead.
- Tokens kept in localStorage can be stolen by any injected script (XSS). An HttpOnly, Secure, SameSite cookie cannot be read by JavaScript, but then you must defend against CSRF.
- A 401 Unauthorized after a while means the access token expired. Silent refresh needs either a refresh token (rotated) or a backend that holds the session.

**On Google Cloud:** Browser client with Firebase Auth or Identity-Aware Proxy. The browser rules (CORS, cookies) are identical; only the sign-in service and the edge that serves your static files change.

### Partner / third-party server (Partner)

Another company's server that calls your API with no person involved. It proves who it is with its own credentials instead of a user sign-in.

**Why it exists:** Integrations such as billing, logistics or reporting are machine-to-machine. There is no user to redirect to a login page, so the caller authenticates as itself, usually with the OAuth 2.0 client credentials grant, mutual TLS or an API key.

**Analogy:** A delivery company with its own building pass: the guard checks the pass, not any one driver's face.

**Gotchas:**
- 401 Unauthorized means the token is missing, expired or has the wrong audience. 403 Forbidden means the token is valid but its scopes do not allow the call.
- Cache the access token until shortly before it expires. Requesting a new one per call wastes time and can hit the identity provider's rate limits (429).
- Keep the client secret on the partner's server only, and rotate it. A leaked secret lets anyone act as that partner.
- Partners behind a firewall often need a fixed IP to allow-list. An ALB's addresses change, so give them a DNS name or put an NLB (fixed IPs) in front.

**On Google Cloud:** Service accounts with OAuth / ID tokens. Google Cloud callers usually use service-account identities and short-lived tokens; AWS partners outside your account use client credentials, mTLS or API keys.

## Real-time pattern

How the client hears about new data: keep asking, wait for an answer, or keep a connection open.

**Choice on the page: Real-time pattern.** Options: Short polling, Long polling, Server-Sent Events, WebSocket.

**Interactive widget: Client ↔ server timeline.** Each arrow is one message. Time runs from top to bottom.

**Warnings the page shows for some combinations:**
- ALB → Lambda cannot upgrade to WebSockets: each Lambda invocation is one request and one response. Use an API Gateway WebSocket API, or run the socket server on ECS/EKS.
- WebSockets on API Gateway need a separate WebSocket API (routes like $connect and $disconnect), not the REST or HTTP API.
- API Gateway limits how long one request can run: 29 s by default on REST APIs (raisable for Regional and private APIs), 30 s at most on HTTP APIs. Long polls must time out sooner. SSE needs a REST API with response streaming (up to 15 minutes, 5-minute idle timeout on Regional endpoints) or a service built for streaming.
- A Lambda invocation lasts at most 15 minutes and cannot accept a long-lived inbound WebSocket itself. For WebSockets, API Gateway holds the connection and invokes Lambda per message.

### Short polling

The client asks the server for updates on a timer, say every 5 seconds, and the server answers right away with whatever it has, even if that is nothing.

**Why it exists:** It needs no special infrastructure: every load balancer, CDN and framework already handles a plain request and response. It is the quickest way to make a page look live.

**Analogy:** Walking to the mailbox every five minutes to check for a letter. Most trips find it empty.

**As a choice:** Client asks on a timer; the server always answers immediately.

Pros:
- Works everywhere with no special infrastructure
- Stateless: any server can answer any poll
- Easy to debug with curl

Cons:
- Most responses are empty, so it wastes requests
- Updates are delayed by up to one interval
- Load grows with users times poll rate

**Best for:** Low-traffic dashboards and status pages where a few seconds of delay is fine.

**Gotchas:**
- Most responses are empty, yet every one costs a full request through CloudFront, the load balancer and your compute. 10,000 users polling every 5 seconds is 2,000 requests per second of mostly nothing.
- Updates arrive up to one interval late, so the interval is a trade between freshness and load.
- A shared 429 Too Many Requests limit or WAF rate rule can trip when many tabs poll at once. Add jitter to the interval and back off on errors.
- Use a cursor (since id or ETag with 304 Not Modified) so the server can return a tiny answer when nothing changed.

**On Google Cloud:** Same pattern. Nothing is cloud specific. On Google Cloud the same polling endpoint would sit behind Cloud Load Balancing and run on Cloud Run or GKE.

### Long polling

The client sends a request and the server keeps it open until it has something to say or a timeout passes, usually 20 to 30 seconds. The client then immediately sends the next request.

**Why it exists:** It gives near-instant delivery without leaving ordinary HTTP. You avoid the wasted empty answers of short polling while every proxy and load balancer still sees normal requests.

**Analogy:** Calling a shop and saying "stay on the line and tell me the moment my order arrives", then calling back as soon as they hang up.

**As a choice:** Server holds each request open until data arrives or a timeout passes.

Pros:
- Near-instant delivery over plain HTTP
- Passes through almost any proxy or firewall
- Far fewer empty responses than short polling

Cons:
- Holds one connection and worker per waiting client
- Must stay under every idle timeout on the path
- One-way: the client still needs normal requests to send

**Best for:** Notifications and chat-style features when WebSockets are blocked or not worth the setup.

**Gotchas:**
- Every idle waiter holds a connection and a worker, so the server needs async I/O. A thread-per-request server runs out of threads quickly.
- The server wait must be shorter than every idle timeout on the path. An ALB idle timeout is 60 s by default, and a wait longer than that ends in 504 Gateway Timeout.
- API Gateway has an integration timeout (29 s by default for REST APIs), so keep the wait below it or the client sees 504.
- Between one response and the next request there is a small gap. Use a cursor so events in that gap are not lost.

**On Google Cloud:** Same pattern. On Google Cloud, Cloud Run request timeouts are configurable, so the same long-poll endpoint works there; Pub/Sub pull is the messaging analogue.

### Server-Sent Events (SSE)

The client opens one HTTP request and the server keeps the response open, writing new events into it as they happen. Data flows from server to client only.

**Why it exists:** Many live features only need the server to push: prices, progress bars, notifications, streamed text. SSE does that over plain HTTP, and the browser reconnects for you.

**Analogy:** A radio station: you tune in once and it keeps broadcasting, but you cannot talk back through the same channel.

**As a choice:** One long-lived HTTP response; the server streams events down to the client.

Pros:
- Simple: plain HTTP with built-in browser reconnect
- Resumes from where it left off via Last-Event-ID
- Works through most proxies and with HTTP/2

Cons:
- Server to client only
- Holds one open connection per client
- Text only, and connection limits apply on HTTP/1.1

**Best for:** Live feeds, notifications and streamed responses where the client rarely sends data back.

**Gotchas:**
- Over HTTP/1.1, browsers allow about 6 connections per domain, shared across tabs, so several open tabs can starve a site of connections. HTTP/2 multiplexes many streams over one connection and removes this limit.
- Proxies that buffer responses delay events. Send a heartbeat comment (a line starting with a colon) every 15 to 30 seconds so idle timeouts, such as the ALB 60 s default, do not close the stream.
- On reconnect the browser sends Last-Event-ID, but only your server can replay missed events. Store recent events with ids or you will lose them.
- CloudFront and API Gateway can buffer or time out long responses, which shows up as 504 Gateway Timeout or a stream that stalls. API Gateway streams only from REST APIs with response streaming turned on (up to 15 minutes). Test the full path.

**On Google Cloud:** Same pattern. Cloud Run supports streaming responses and SSE with a configurable request timeout; Firebase Realtime Database also offers a streaming REST endpoint.

### WebSocket

A single long-lived connection where the client and server can each send messages at any time. It starts as an HTTP request, then switches protocol.

**Why it exists:** Chat, multiplayer games and collaborative editing need messages both ways with low delay. Opening a new HTTP request for every message adds overhead and latency that a persistent two-way connection avoids.

**Analogy:** A phone call instead of passing notes: either side can speak at any moment and the line stays open.

**As a choice:** HTTP Upgrade to a persistent, full-duplex connection.

Pros:
- Messages flow both ways with very low overhead
- Handles binary and text frames
- Lowest latency of the four patterns

Cons:
- Needs connection-aware infrastructure
- Stateful: deploys and scale-in drop connections
- Harder to scale and debug than plain HTTP

**Best for:** Chat, collaboration and games where both sides send often.

**Gotchas:**
- A failed upgrade returns an ordinary HTTP status, such as 400 or 426 Upgrade Required, instead of 101 Switching Protocols. Check proxies that strip the Upgrade header.
- Application Load Balancers and Network Load Balancers both support WebSockets. API Gateway needs a separate WebSocket API, and its connections have a maximum duration (2 hours) and an idle timeout (10 minutes), so clients must reconnect.
- Lambda cannot hold a socket open. With API Gateway WebSocket APIs, Lambda is invoked per message and you store connection ids (for example in DynamoDB) to push back to clients.
- Connections are stateful and pinned to one server, so a deploy or scale-in drops them. Clients need automatic reconnect with backoff and jitter.
- Sending messages to users on different servers needs a shared channel, such as pub/sub in Valkey, so the right server can forward it.

**On Google Cloud:** Same protocol. Cloud Run and GKE support WebSockets behind Cloud Load Balancing; Cloud Run limits each request, and so each socket, to a configurable timeout of up to 60 minutes.
