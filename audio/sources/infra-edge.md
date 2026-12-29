# Infrastructure: Edge and DNS

> Audio id: `infra-edge`. Save the NotebookLM audio as `audio/infra-edge.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on aWS's global network in front of your app: it absorbs attacks, filters bad requests and serves cached copies close to the user.

## Edge and DNS

AWS's global network in front of your app: it absorbs attacks, filters bad requests and serves cached copies close to the user.

**Warnings the page shows for some combinations:**
- WAF is off: SQL injection, cross-site scripting and request floods now reach your app. Shield Standard still absorbs network-level DDoS, but nothing inspects HTTP requests.
- CloudFront is off: no edge cache, so every request travels to your load balancer, and DNS now answers with the load balancer's address. Users far from your Region feel the extra latency.
- With CloudFront off, the WAF web ACL attaches to your Application Load Balancer or API Gateway REST API instead, so filtering happens in your Region rather than at the edge. A Network Load Balancer and API Gateway HTTP APIs cannot have a web ACL, so with those nothing inspects HTTP requests.
- CloudFront → load balancer is plain HTTP: cookies and tokens cross the internet unencrypted, and an open port 80 lets attackers skip CloudFront and its WAF. Set the origin protocol policy to HTTPS only, or use a CloudFront VPC origin so the load balancer has no public address.

### AWS Shield (Shield)

Protection against floods of junk traffic meant to knock your site offline (DDoS attacks). It works on raw network packets and connections, before any web request is read.

**Why it exists:** A volumetric attack can overwhelm a site with sheer traffic, whatever your code does. Shield Standard is on automatically and free for CloudFront, Route 53, Elastic Load Balancing and Global Accelerator, and absorbs common network and transport layer (L3/L4) attacks. Shield Advanced is a paid subscription with a response team and cost protection.

**Analogy:** A crowd barrier outside a stadium that stops a stampede at the gates. It does not check anyone's ticket; that is the WAF's job.

**Gotchas:**
- Shield does not read HTTP requests. SQL injection, scripts and bots that look like normal traffic pass straight through; use AWS WAF for those.
- Shield Advanced is a paid subscription with a long minimum term, so decide deliberately before enabling it, and note that it protects only the resources you register.
- A request flood that Shield does not absorb at the application layer can still show up as 503 Service Unavailable or 504 Gateway Timeout when your origin runs out of capacity.
- Shield Standard protects the AWS front door only. An origin that is publicly reachable by its own address can be attacked directly, so restrict it to CloudFront.

**On Google Cloud:** Cloud Armor (DDoS protection). Google Cloud Armor bundles network DDoS defense and WAF rules in one product; on AWS, Shield (DDoS) and WAF (request rules) are separate services.

### AWS WAF (WAF)

A filter that reads each incoming web request and blocks the ones that look malicious, such as SQL injection or a flood from one IP address. It checks requests only, never your responses.

**Why it exists:** Application attacks look like ordinary HTTP, so network-level protection cannot see them. A web ACL applies ordered rules: AWS managed rule groups (SQL injection, cross-site scripting, known bad inputs, bot control), your own rules, and rate-based rules that cap requests per IP. Rules like these can miss an attack made of normal-looking requests that only shows as a pattern over time; Cloudflare's Autonomous WAF (a closed beta announced in December 2026) watches traffic over time and recommends rules for a person to approve: https://blog.cloudflare.com/autonomous-waf/

**Analogy:** A bouncer who reads each guest's request at the door and turns away anyone asking for something suspicious.

**Gotchas:**
- A blocked request gets 403 Forbidden by default. A custom response can return another code such as 429 Too Many Requests for rate limits.
- Run new rules in Count mode first and read the sampled requests. Managed rules can block legitimate traffic (false positives), for example large JSON bodies.
- A web ACL attaches to CloudFront, ALB, API Gateway REST APIs, AppSync GraphQL APIs, Cognito user pools, App Runner, Verified Access, Amplify Hosting and Bedrock AgentCore Gateway. It cannot attach to a Network Load Balancer or an API Gateway HTTP API.
- A CloudFront web ACL must be created with scope CLOUDFRONT in us-east-1; a regional one (ALB, API Gateway) lives in the same Region as the resource.
- WAF inspects requests only. It does not scan responses and cannot stop a vulnerability in your code, only make common attacks harder.

**On Google Cloud:** Cloud Armor security policies. Cloud Armor rules attach to Google's external load balancers and include preconfigured WAF rules; AWS WAF attaches to several services but not to a Network Load Balancer.

### Amazon CloudFront (CloudFront)

A content delivery network: a worldwide set of servers that keep copies of your responses close to users. A request that finds a copy is answered there, without reaching your servers.

**Why it exists:** Distance adds latency and every request that reaches your Region costs capacity. CloudFront keeps copies of responses near users, keyed by path and any headers or query strings you choose. It also keeps warm connections to your origin, handles HTTPS close to the user, and is where WAF and Shield attach. Origin Shield adds a central caching layer that reduces origin load.

**Analogy:** Local branch libraries that stock popular books, so most readers never travel to the central archive.

**Gotchas:**
- A cache hit adds the response header X-Cache: Hit from cloudfront. If you see Miss from cloudfront every time, the cache key probably includes a header or cookie that changes per request.
- 502 Bad Gateway means CloudFront could not connect to the origin or complete the TLS handshake (for example an expired or mismatched certificate). 504 Gateway Timeout means the origin did not answer within the origin response timeout (30 s by default).
- 304 Not Modified is a normal answer to a conditional request: the browser's copy is still valid and no body is sent.
- Forwarding all cookies or headers to the origin lowers the hit ratio. Put only what the origin needs in the cache key.
- Changes to cached content take effect after the TTL, or after an invalidation. Versioned file names avoid needing invalidations.

**On Google Cloud:** Cloud CDN. Cloud CDN is a feature of Google's global external Application Load Balancer; CloudFront is a standalone distribution that you point at one or more origins.

### Amazon Route 53 (Route 53)

A phone book for the internet: it turns a name like app.example.com into the address of the server to contact. It answers the lookup and never sees the web request that follows.

**Why it exists:** Your phone or browser first asks a recursive resolver (your ISP, 8.8.8.8, or the operating system) for the name. The resolver asks Route 53's authoritative name servers, which hold your records, and caches the answer for the record's TTL. Then the client sends its HTTP request straight to the address it got. Route 53 can also pick the answer by health, latency or weight.

**Analogy:** Directory enquiries: you ask for a name, get a number, and then you call that number yourself. The directory is not on the call.

**Gotchas:**
- NXDOMAIN means the name does not exist: a typo, a missing record or a delegation problem. SERVFAIL means the resolver could not get a valid answer, for example a broken DNSSEC setup or unreachable name servers.
- A short TTL lets clients move to a new address quickly during failover, but means more queries, and resolvers and apps sometimes keep an answer longer than the TTL. The animation uses 15 s to keep the demo short; alias records to CloudFront or a load balancer use the target's fixed TTL (60 s for a load balancer), and you choose the TTL only on ordinary records.
- Alias records point at AWS resources (CloudFront, ALB, API Gateway, S3 website endpoints) and work at the zone apex, where a CNAME is not allowed. Alias queries to AWS resources are free.
- Failover routing only reacts to health check results. A health check path that is too shallow (always 200) will not notice a broken database.

**On Google Cloud:** Cloud DNS. Both are authoritative DNS; Route 53 adds health-checked routing policies (latency, weighted, failover) and alias records built in, which on Google Cloud come from load balancer setup.
