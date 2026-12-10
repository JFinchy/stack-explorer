# Frontend: Connection and protocols

> Audio id: `fe-connection`. Save the NotebookLM audio as `audio/fe-connection.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on before any page data moves: the browser opens a connection to the edge, encrypts it with TLS, and agrees which version of HTTP to speak over it.

## Connection and protocols

Before any page data moves: the browser opens a connection to the edge, encrypts it with TLS, and agrees which version of HTTP to speak over it.

**Choice on the page: HTTP version.** Options: HTTP/1.1, HTTP/2, HTTP/3 (QUIC).

**Interactive widget: Round trips before the first byte.** Every round trip to the server costs the network latency. Compare how many each protocol needs before the page starts to arrive (illustrative: server time not included).

**Interactive widget: TLS handshake, step by step.** Step through what the browser and server send before HTTPS can carry a request, then break it to see the error each mistake causes.

**Warnings the page shows for some combinations:**
- HTTP/1.1 sends one request at a time per connection, so browsers open about six per host and queue the rest, each new connection paying its own handshake. Turn on HTTP/2 at the CDN; it costs nothing and every browser supports it.
- HTTP/2 carries every request on one connection, so HTTP/1.1 tricks now hurt: extra hostnames (domain sharding) add DNS lookups and handshakes. Lost packets still stall the whole connection on TCP; that is what HTTP/3 fixes.
- Browsers learn about HTTP/3 from an Alt-Svc header or an HTTPS DNS record, and fall back to HTTP/2 when UDP port 443 is blocked. Keep HTTP/2 enabled alongside it.

### HTTP requests and responses (HTTP basics)

Every request is a method (GET, POST…), a path and some headers; every response is a status code, headers and a body. HTTPS is the same messages sent inside an encrypted TLS connection.

**Why it exists:** HTTP gives browsers, servers, CDNs and proxies one shared vocabulary. Methods say what the client wants and whether repeating it is safe, status codes say what happened in a way any tool understands, and headers carry caching, cookies and security rules.

**Analogy:** A standard order form: the box you tick (GET, POST) says what you want, and the reply slip has a numbered outcome (200 done, 404 no such item, 503 come back later).

**Gotchas:**
- 401 Unauthorized means "I don't know who you are" (sign in), while 403 Forbidden means "I know who you are and the answer is no". Mixing them up confuses clients that retry or redirect to login.
- 301 and 302 let browsers change a POST into a GET on redirect; 307 and 308 keep the method and body. Use 308 for a permanent API move.
- 502, 503 and 504 all come from a proxy or load balancer in front of your app: 502 bad answer from upstream, 503 nothing healthy or overloaded, 504 upstream too slow. Check which hop said it.
- Browsers and proxies retry idempotent requests on a dropped connection, but not POST. Make POST safe to repeat with an idempotency key.
- Send plain-HTTP visitors to HTTPS with a 301 or 308 redirect, then HSTS so the browser never tries HTTP again.

**Standard or tool:** HTTP Semantics (RFC 9110), HTTP Caching (RFC 9111). RFC 9110 defines methods, status codes and headers once for every HTTP version; versions differ only in how the messages travel.

### HTTP/1.1

Requests are plain text sent over TCP, one at a time per connection: the next request waits for the previous response. Browsers open about six connections per host to work around it.

**Why it exists:** HTTP/1.1 (1997) added keep-alive connections and the Host header, which made shared hosting and CDNs possible. It is still the fallback every client and server speaks, and the version most tools, proxies and curl debug output show.

**Analogy:** Six checkout lanes, each serving one customer at a time: a slow customer holds up everyone behind them in that lane.

**As a choice:** Text protocol, one request in flight per connection, about six connections per host.

Pros:
- Every client, proxy and tool speaks it
- Easy to read and debug as text
- Fine for simple APIs and server-to-server calls

Cons:
- Head-of-line blocking per connection
- More connections and handshakes
- Uncompressed, repeated headers

**Best for:** Fallback for old clients, and simple hops between a load balancer and your app.

**Gotchas:**
- Head-of-line blocking: a slow response holds its connection, so other files queue behind it. Pages with many small files feel slow on high-latency networks.
- Each extra connection pays its own TCP and TLS handshake, and repeated headers (cookies) are sent uncompressed on every request.
- Behind CloudFront or an ALB, the browser may speak HTTP/2 while the hop to your app is HTTP/1.1. That is normal; check which hop a 502 or 504 came from.

**Standard or tool:** HTTP/1.1 (RFC 9112). Universally supported and still used between proxies, load balancers and origins.

### HTTP/2

The same requests and responses, sent as binary frames. Many requests travel at once over one TCP connection (multiplexing), and repeated headers are compressed.

**Why it exists:** Pages grew to hundreds of files, and HTTP/1.1's one-at-a-time connections made them slow. HTTP/2 (2015) interleaves every request on one connection, so there is one handshake, no queueing behind a slow response, and less header overhead.

**Analogy:** One wide conveyor belt where every parcel is labelled and sorted at the other end, instead of six single-file lanes.

**As a choice:** Binary frames, many requests multiplexed on one TCP connection, compressed headers.

Pros:
- One connection and handshake per origin
- No queueing behind a slow response
- Header compression

Cons:
- TCP packet loss stalls every stream
- Needs TLS in browsers
- Harder to read than text when debugging

**Best for:** The default for websites and APIs today; universally supported.

**Gotchas:**
- It still runs on TCP, so one lost packet stalls every stream on the connection until it is resent (TCP head-of-line blocking). On lossy mobile networks that can be worse than six HTTP/1.1 connections.
- Server Push is gone: Chrome and other browsers removed it. Use preload links or 103 Early Hints instead.
- Domain sharding now hurts: each extra hostname means another DNS lookup and handshake, and the browser cannot share one prioritized connection.
- Browsers speak HTTP/2 only over TLS; with an expired certificate the page never loads, whatever the protocol.

**Standard or tool:** HTTP/2 (RFC 9113), HPACK (RFC 7541). Supported by all current browsers, CDNs and AWS load balancers.

### HTTP/3 (QUIC) (HTTP/3)

HTTP over QUIC, a transport that runs on UDP with TLS 1.3 built in. Setting up a connection takes one round trip (zero on a return visit), and a lost packet only delays its own request.

**Why it exists:** TCP plus TLS costs two or more round trips before the first request, and TCP stalls every stream when one packet is lost. QUIC merges transport and encryption, keeps streams independent, and survives a switch from Wi-Fi to mobile data without reconnecting.

**Analogy:** Couriers who each carry one parcel and check your ID at the door in the same visit, instead of one truck that stops when any box falls off.

**As a choice:** HTTP over QUIC on UDP: TLS 1.3 built in, 1 round trip to connect, independent streams.

Pros:
- Fastest connection setup (0-RTT on return)
- Lost packets stall only one stream
- Survives network changes (Wi-Fi to 5G)

Cons:
- UDP 443 blocked on some networks
- Must keep HTTP/2 as a fallback
- Less mature tooling and more CPU

**Best for:** Mobile-heavy and global audiences on a CDN that supports it, alongside HTTP/2.

**Gotchas:**
- Some company and hotel networks block UDP port 443. Browsers fall back to HTTP/2, so keep HTTP/2 enabled; never serve HTTP/3 alone.
- 0-RTT early data can be replayed by an attacker. Servers should accept it only for safe, idempotent requests such as GET.
- Firewalls, load balancers and packet captures built for TCP see opaque UDP. Check that your CDN supports it (CloudFront does, as a distribution setting) and that monitoring understands it.
- QUIC uses more server CPU than TCP with kernel offloads, and some UDP-unfriendly networks show it as slower; measure with real-user data.

**Standard or tool:** HTTP/3 (RFC 9114), QUIC (RFC 9000, RFC 9001). Supported by all major browsers and CDNs; origins often still speak HTTP/1.1 or HTTP/2 behind the CDN.

### TCP and UDP (TCP vs UDP)

Two ways to move bytes between computers. TCP opens a connection with a handshake and delivers everything in order, resending what is lost. UDP just sends packets, with no handshake and no guarantees.

**Why it exists:** Web pages need every byte in the right order, so HTTP/1.1 and HTTP/2 use TCP. DNS lookups, video calls and games prefer speed over perfection, so they use UDP. QUIC (HTTP/3) builds its own reliability on top of UDP to avoid TCP's limits.

**Analogy:** TCP is registered post with numbered parcels and receipts; UDP is dropping postcards in a letterbox.

**Gotchas:**
- Transport failures have no HTTP status: ECONNREFUSED (nothing listening), ECONNRESET (a firewall or server cut it), and connect timeouts (packets dropped, often a security group) show up in client logs instead.
- TCP delivers in order, so one lost packet holds up everything behind it until it is resent. That is the head-of-line blocking HTTP/3 avoids.
- Firewalls and NAT forget idle connections: long-lived TCP sockets need keep-alives, and UDP flows are dropped after seconds or minutes of silence.
- Each new TCP connection starts slowly (slow start) and speeds up, so reusing a warm connection is faster than opening a new one.

**Standard or tool:** TCP (RFC 9293), UDP (RFC 768). Foundational internet standards, implemented by the operating system rather than the browser.

### TLS / SSL (the S in HTTPS) (TLS / SSL)

Before any page data moves, browser and server agree on secret keys and the server proves it owns the name with a certificate. SSL is TLS's old name: real SSL is broken and switched off everywhere.

**Why it exists:** Without TLS anyone on the network (café Wi-Fi, an ISP, a compromised router) can read passwords and cookies or change the page in transit. TLS gives encryption, tamper detection and proof of who you are talking to. TLS 1.3 also made the handshake one round trip.

**Analogy:** Checking a courier's ID badge against a register you trust, then agreeing a code word only the two of you know, before handing over anything private.

**Gotchas:**
- Handshake failures happen before HTTP, so there is no status code: the browser shows ERR_SSL_PROTOCOL_ERROR or ERR_SSL_VERSION_OR_CIPHER_MISMATCH, and curl shows "SSL routines" errors.
- Mixed content: an HTTPS page that loads a script over http:// has it blocked by the browser. Load everything over HTTPS.
- TLS usually ends at the CDN or load balancer. The next hop is a separate connection and is only encrypted if you configure it (see where TLS ends on the Infrastructure tab).
- The hostname (SNI) is visible on the network even though the content is encrypted, which is how firewalls filter by domain. Encrypted Client Hello hides it but is not yet universal.
- Old clients (very old Android, embedded devices) may only speak TLS 1.0 or 1.1; dropping those versions locks them out, which is usually the right trade.

**Standard or tool:** TLS 1.3 (RFC 8446), TLS 1.2 (RFC 5246), TLS 1.0/1.1 deprecated (RFC 8996). TLS 1.3 is supported by every current browser; TLS 1.2 remains the floor for older clients.

### Certificates and certificate authorities (TLS certs)

A certificate ties a hostname to a public key and is signed by a certificate authority (CA). Browsers trust a short list of root CAs, and a chain of signatures links your certificate to one of them.

**Why it exists:** Encryption alone is useless if you might be encrypting to an impostor. CAs check that whoever asks for a certificate controls the domain (domain validation), and browsers check the signature chain. Free automated CAs such as Let's Encrypt made HTTPS the default.

**Analogy:** A passport: issued by an authority everyone recognises, it names you, has an expiry date, and is only accepted if the issuing country is on the list.

**Gotchas:**
- Expired certificates are one of the most common causes of total outages: every visitor gets NET::ERR_CERT_DATE_INVALID at once. Automate renewal and monitor expiry dates.
- Maximum lifetimes are shrinking: the CA/Browser Forum is cutting public certificate validity in steps from 398 days down to 47 days by 2029, so manual renewal stops being workable.
- A wildcard *.example.com covers www.example.com but not example.com itself or a.b.example.com. List each name you serve.
- Certificates used with CloudFront must be requested in ACM in us-east-1 (N. Virginia), whatever Region your app runs in.
- Every certificate a public CA issues is logged in public Certificate Transparency logs, so internal hostnames on public certificates become visible to anyone.

**Standard or tool:** X.509 certificates (RFC 5280), ACME (RFC 8555), Certificate Transparency, CA/Browser Forum Baseline Requirements. Browsers and operating systems each keep their own root store; validity limits are set by the CA/Browser Forum.
