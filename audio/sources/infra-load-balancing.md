# Infrastructure: Load balancing and API entry

> Audio id: `infra-load-balancing`. Save the NotebookLM audio as `audio/infra-load-balancing.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the front door to your services: it spreads traffic across healthy copies of your app.

## Load balancing and API entry

The front door to your services: it spreads traffic across healthy copies of your app.

**Choice on the page: Load balancer / API entry.** Options: Application Load Balancer, Network Load Balancer, Amazon API Gateway.

**Choice on the page: Where TLS ends.** Options: TLS ends at the edge, TLS ends at the load balancer, TLS all the way to the app.

**Warnings the page shows for some combinations:**
- A Network Load Balancer cannot target Lambda functions. Use an ALB or API Gateway in front of Lambda.
- ALB → Lambda cannot upgrade to WebSockets: each Lambda invocation is one request and one response. Use an API Gateway WebSocket API, or run the socket server on ECS/EKS.
- CloudFront is off: no edge cache, so every request travels to your load balancer, and DNS now answers with the load balancer's address. Users far from your Region feel the extra latency.
- An NLB forwards raw connections (layer 4) without reading the HTTP request, so it cannot route by URL path, return HTTP status codes or attach a WAF. Failures show up as dropped connections or timeouts.
- WebSockets on API Gateway need a separate WebSocket API (routes like $connect and $disconnect), not the REST or HTTP API.
- API Gateway limits how long one request can run: 29 s by default on REST APIs (raisable for Regional and private APIs), 30 s at most on HTTP APIs. Long polls must time out sooner. SSE needs a REST API with response streaming (up to 15 minutes, 5-minute idle timeout on Regional endpoints) or a service built for streaming.
- On EKS, the AWS Load Balancer Controller watches Ingress resources and creates the ALB for you. It configures the ALB; traffic never passes through it.
- CloudFront → load balancer is plain HTTP: cookies and tokens cross the internet unencrypted, and an open port 80 lets attackers skip CloudFront and its WAF. Set the origin protocol policy to HTTPS only, or use a CloudFront VPC origin so the load balancer has no public address.
- With CloudFront off there is no edge to end TLS at: the load balancer (or API Gateway) terminates HTTPS itself, which is the "at the load balancer" setup.
- Encrypted across the internet; inside the VPC the load balancer forwards plain HTTP to your tasks. Usually accepted, but PCI DSS, HIPAA or zero-trust rules may require re-encrypting to the app.
- With an NLB TCP listener, TLS passes straight through and your app terminates it: truly end to end, but nothing in front can read HTTP to route or filter it. A TLS listener on the NLB terminates there instead.
- Every task now serves TLS with its own certificate. Rotate them automatically (a service mesh, or AWS Private CA with cert-manager): an expired internal certificate fails health checks and turns into 502 or 503 errors.
- The mesh encrypts pod-to-pod traffic with mutual TLS and gives each service an identity, which covers "TLS all the way to the app" inside the cluster without certificates in your code.

### Application Load Balancer (ALB)

A traffic director for web requests. It reads each HTTP request and sends it to a healthy copy of your app, choosing by path, host name or header.

**Why it exists:** One server cannot take all the traffic or survive failures alone. The ALB spreads requests across many targets in several Availability Zones, stops sending to unhealthy ones, and handles TLS so your app does not have to.

**Analogy:** A restaurant host who reads your reservation and walks you to the right section, skipping tables that are being cleaned.

**As a choice:** Layer 7 (HTTP) load balancer with path, host and header routing.

Pros:
- Routes by URL path, host or header
- Terminates TLS and attaches to WAF
- Targets containers, IPs and Lambda

Cons:
- No fixed IP addresses
- HTTP/HTTPS only (plus WebSockets and gRPC)
- Billed per load balancer capacity unit

**Best for:** Web apps and HTTP APIs on ECS or EKS that need smart routing.

**Gotchas:**
- 502 Bad Gateway means the target closed the connection or sent a malformed response. Check that the app's keep-alive timeout is longer than the ALB idle timeout (60 s by default).
- 503 Service Unavailable means the target group has no registered targets (for example, every failing task was deregistered). If targets are registered but all unhealthy, the ALB fails open and sends traffic to them anyway, so a wrong health check path or blocked port shows up as 502 or 504.
- 504 Gateway Timeout means the target did not answer within the idle timeout. Long requests need a higher timeout or an async design.
- The ALB cannot pass raw TCP or UDP, and its IP addresses change: give partners the DNS name, or put an NLB in front if they need fixed IPs.

**On Google Cloud:** Cloud Load Balancing (global external Application Load Balancer). Google's is global by default with one anycast IP; an AWS ALB lives in one Region, so global routing needs CloudFront or Global Accelerator in front.

### Network Load Balancer (NLB)

A very fast traffic director that forwards raw network connections (TCP, UDP or TLS) to healthy copies of your app, without reading the HTTP inside them. It can have a fixed IP address in each zone.

**Why it exists:** Some traffic is not plain web requests: game servers, databases, custom protocols, or partners who must allow-list fixed IP addresses. An NLB handles millions of connections with very low latency and passes the client's IP address to your app.

**Analogy:** A railway switch that sends each train down the right track without opening the carriages to look at the passengers.

**As a choice:** Layer 4 (TCP, UDP, TLS) load balancer with static IPs and very high throughput.

Pros:
- Static IP or Elastic IP per Availability Zone
- Very high throughput and low latency
- Preserves the client's IP address
- Handles TCP, UDP and TLS, not only HTTP

Cons:
- No HTTP routing or status codes
- Cannot attach WAF
- Cannot target Lambda
- Errors appear as resets and timeouts

**Best for:** Non-HTTP protocols, partners who need fixed IPs, and extreme connection counts.

**Gotchas:**
- An NLB works at layer 4, so it has no HTTP status codes. Failures show up as TCP resets or connection timeouts, which are harder to debug than a 502 or 504.
- It cannot route by path or host, and you cannot attach a WAF to it. Filtering has to happen in CloudFront in front, in your app, or with security groups.
- It cannot target Lambda functions. Use an ALB or API Gateway in front of Lambda.
- With client IP preservation on, the app sees the real client address. Targets registered by IP in some setups see the NLB's address instead, so check how your target group is configured before relying on it for allow-lists.
- Cross-zone load balancing is off by default for an NLB. With uneven targets per zone, one zone can be overloaded while another sits idle.

**On Google Cloud:** Network Load Balancer (passthrough) / proxy Network Load Balancer. Google offers both a passthrough (layer 4, keeps client IP) and a TCP/SSL proxy variant; AWS's NLB is closest to the passthrough kind.

### Amazon API Gateway (API Gateway)

A managed front door for your API. It receives HTTP requests, checks who is calling, limits how fast they can call, and passes the request to your code, which is often a Lambda function.

**Why it exists:** Authentication, throttling, request validation and routing are the same for every API. API Gateway does them for you outside your network, scales automatically and charges per request, so small APIs need no servers or load balancers.

**Analogy:** A front office with a receptionist who checks ID, enforces visiting limits per guest and sends each visitor to the right department, without ever letting them see the back rooms.

**As a choice:** Managed API front door with authorizers, throttling and pay-per-request pricing.

Pros:
- Built-in JWT, Lambda and IAM authorizers
- Per-client throttling and usage plans (REST APIs)
- No servers to run and scales automatically
- Direct Lambda integration

Cons:
- Timeout limits of about 29 to 30 seconds unless you use REST response streaming
- Payload limited to 10 MB (streamed REST responses can be larger)
- Needs a VPC link (to an NLB, or directly to an ALB for REST APIs) to reach private resources
- Costs more than a load balancer at very high request volume

**Best for:** Serverless APIs on Lambda, and public APIs that need keys, quotas or per-client limits.

**Gotchas:**
- There are three kinds: REST APIs (most features: usage plans, API keys, request validation, caching), HTTP APIs (cheaper, faster, simpler) and WebSocket APIs (two-way connections). They are separate products with different limits.
- 401 Unauthorized means the token is missing or invalid; 403 Forbidden means the caller is known but denied by the authorizer or a resource policy. 429 means a throttle limit was hit.
- Integration timeouts: REST APIs default to 29 seconds (raisable for Regional and private REST APIs); HTTP APIs allow at most 30 seconds. A slower backend returns 504 Gateway Timeout, so long jobs need an async design.
- 502 Bad Gateway usually means a Lambda function returned a response in the wrong shape, or the backend closed the connection early.
- The payload limit is 10 MB. API Gateway lives outside your VPC: to reach private resources it needs a VPC link, which is why the animation skips the Internet Gateway, NACL and load balancer security group in this case.

**On Google Cloud:** API Gateway / Apigee. Google's API Gateway is a simpler service for Cloud Run, Cloud Functions and App Engine; Apigee is the full API management product with developer portals and monetization.

### AWS Load Balancer Controller (LB Controller)

A program running in your Kubernetes cluster that watches your Ingress and Service definitions and creates the matching AWS load balancers for you. Requests never pass through it.

**Why it exists:** In Kubernetes you describe the routing you want in YAML. The controller turns each Ingress into an ALB with listeners, rules and target groups, and keeps pod addresses in the target group up to date as pods start and stop.

**Analogy:** A site manager who reads the floor plan and builds the front desk and signage to match, then steps aside and lets visitors walk in on their own.

**Gotchas:**
- With target-type ip, the ALB sends traffic straight to pod IPs, skipping node ports. Pod security groups and subnet IP space then matter, and running out of pod IPs stops new pods from starting.
- If the ALB returns 503 Service Unavailable, the target group has no registered pods (the controller removes pods that fail readiness): check the readiness probe and the healthcheck-path annotation.
- The controller needs IAM permissions (usually through IAM roles for service accounts or EKS Pod Identity). Without them, the Ingress never gets an address and sits with an empty ADDRESS column.
- Delete the Ingress, not the ALB in the console. The controller owns the load balancer and recreates or removes it to match the cluster.

**On Google Cloud:** GKE Ingress / Gateway API controller. GKE has a built-in controller that creates Google Cloud load balancers from Ingress and Gateway resources; on EKS you install the AWS controller yourself.

### TLS ends at the edge (Edge only)

CloudFront decrypts the visitor's HTTPS and talks to your load balancer over plain HTTP. The browser shows a padlock, but the second half of the trip is readable by anyone on the path.

**Why it exists:** It is the simplest setup: one certificate, on CloudFront, and no certificate on the load balancer. It shows up in tutorials and old stacks, and it is only acceptable when the origin is not reachable over the public internet.

**Analogy:** A sealed envelope that the post office opens at the sorting office and carries the rest of the way as a postcard.

**As a choice:** One certificate on CloudFront; plain HTTP from CloudFront to the load balancer.

Pros:
- Simplest: one certificate
- No TLS work on the load balancer
- Fine for a private VPC origin

Cons:
- Unencrypted across the internet
- Origin bypass risk if port 80 is open
- Fails most compliance reviews

**Best for:** Prototypes, or CloudFront VPC origins where the load balancer has no public address.

**Gotchas:**
- Cookies, tokens and form data cross the internet unencrypted between CloudFront and your load balancer. Anyone who can see that traffic can read or change it.
- If the load balancer's port 80 is open to the internet, attackers can skip CloudFront and its WAF entirely. Restrict it to CloudFront (prefix list or VPC origins).
- Apps that build redirect URLs from the request scheme see http:// and send visitors into redirect loops (ERR_TOO_MANY_REDIRECTS). Trust CloudFront-Forwarded-Proto or X-Forwarded-Proto.

**On Google Cloud:** External Application Load Balancer with an HTTP backend. Google's front end terminates TLS at the edge; traffic to backends on Google's network is encrypted automatically at the network layer, but the HTTP itself is not.

### TLS ends at the load balancer (At the LB)

Traffic is encrypted from the browser to CloudFront and again from CloudFront to the load balancer. The load balancer decrypts it and forwards plain HTTP to your tasks inside the private subnets.

**Why it exists:** It encrypts everything that crosses the internet, while keeping certificates off your app servers: ACM issues and renews them for CloudFront and the ALB for free. The load balancer must decrypt anyway to route by path and attach a WAF.

**Analogy:** A sealed envelope opened only at the reception desk of your own building, then carried by hand to the right office.

**As a choice:** Encrypted across the internet; the load balancer decrypts and forwards HTTP inside the VPC.

Pros:
- Free, auto-renewing ACM certificates
- No certificates on app servers
- Load balancer can route by path and use WAF

Cons:
- Plain HTTP inside the VPC
- May not satisfy strict compliance
- Two certificates to keep matched (CloudFront and ALB)

**Best for:** Most web apps and APIs on AWS: the common default.

**Gotchas:**
- CloudFront checks the origin's certificate: the ALB's certificate must match the origin domain name CloudFront uses, or requests fail with 502 Bad Gateway.
- Traffic inside the VPC is plain HTTP. That is usually accepted, but PCI DSS, HIPAA or a zero-trust policy may require re-encrypting to the app.
- Keep an HTTP listener on port 80 only to redirect to HTTPS (301), never to serve content.

**On Google Cloud:** External Application Load Balancer with Certificate Manager. Google-managed certificates renew automatically; backends can receive HTTP inside the VPC or HTTPS for re-encryption.

### TLS all the way to the app (End to end)

Every hop is encrypted: browser to CloudFront, CloudFront to the load balancer, and the load balancer to each task. Inside a cluster, a service mesh can add mutual TLS so services also prove who they are to each other.

**Why it exists:** Compliance rules (PCI DSS for card data, HIPAA for health data) and zero-trust designs assume the internal network can be compromised. Encrypting the last hop, and authenticating services with mutual TLS, means a foothold in the VPC does not reveal traffic.

**Analogy:** An envelope that stays sealed until it reaches the person it is addressed to, with each courier checking the next courier's badge.

**As a choice:** Re-encrypt every hop, optionally with mutual TLS between services.

Pros:
- Meets strict compliance and zero-trust rules
- A foothold in the VPC sees no plaintext
- mTLS proves service identity

Cons:
- Certificates on every task to rotate
- More moving parts to debug
- Some CPU and latency cost

**Best for:** Payments, health and regulated data, and platforms adopting zero trust or a service mesh.

**Gotchas:**
- Your app now holds a certificate and private key. Rotate them automatically (a mesh or AWS Private CA with cert-manager); an expired internal certificate fails health checks and the target group goes unhealthy with 502 or 503.
- The ALB does not verify target certificates, so re-encryption gives confidentiality but not proof of identity. Mutual TLS in a mesh adds that.
- With an NLB and a TCP listener, TLS passes straight through to your app (true end to end, but no HTTP routing or WAF at the load balancer).
- TLS on every hop costs some CPU and latency; it is usually small, but measure before and after.

**On Google Cloud:** HTTPS backends and Cloud Service Mesh mTLS. Load balancers can use HTTPS or HTTP/2 to backends; Cloud Service Mesh (Istio-based) adds automatic mutual TLS between services.
