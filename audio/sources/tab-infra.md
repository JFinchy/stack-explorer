# Infrastructure tab: overview

> Audio id: `tab-infra`. Save the NotebookLM audio as `audio/tab-infra.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how a request travels from a client through the edge, auth, network, compute, caches and databases, and what each layer protects against.

## The Infrastructure tab at a glance

- **Clients:** Where requests start: an app on a phone, a single-page app in a browser, or another company's server.
- **Real-time pattern:** How the client hears about new data: keep asking, wait for an answer, or keep a connection open.
- **Edge and DNS:** AWS's global network in front of your app: it absorbs attacks, filters bad requests and serves cached copies close to the user.
- **Identity and auth:** Who is calling? An identity provider signs a token at login, and every later request carries it.
- **Network boundary (VPC):** Your private network in AWS. Everything below this line lives inside it, split into public and private subnets.
- **Load balancing and API entry:** The front door to your services: it spreads traffic across healthy copies of your app.
- **Middle layer:** An optional layer that shapes requests for each client before they reach your services.
- **Compute:** Where your code runs. The choice decides how you scale, pay and deploy.
- **Async messaging:** Work that does not need to finish before the user gets an answer goes onto a queue or event bus.
- **Caching:** A fast in-memory copy of hot data, checked before the database.
- **Data:** Where data lives for good: a database for records, object storage for files.
- **Inside the Kubernetes cluster (EKS):** Your Compute pick is EKS, so this is what runs inside it: the control plane, nodes, pods and the Services between them, how they scale, get permissions and secrets, and whether a service mesh carries the traffic.
- **Private access and firewalls:** Off the request path: other ways into the private network (offices, engineers, other VPCs) and the firewalls that inspect traffic beyond what security groups can see.
- **Production foundations:** Off the request path but needed before real customers: separate accounts, an audit trail, threat detection, backups you have restored, cost alerts and tracing. The checklist scores your current stack for each stage of company.
- **Cross-cutting:** Services every layer uses: permissions, secrets, encryption, logs and AI.
- Scenario "Normal request (cache miss)"
- Scenario "CloudFront cache hit": ends with 200 OK (X-Cache: Hit from cloudfront)
- Scenario "App cache hit": ends with 200 OK (cache HIT, no database trip)
- Scenario "Blocked by WAF": ends with 403 Forbidden (WAF block rule)
- Scenario "Async failure → DLQ"
