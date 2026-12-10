# Infrastructure: Private access and firewalls

> Audio id: `infra-private-access`. Save the NotebookLM audio as `audio/infra-private-access.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on off the request path: other ways into the private network (offices, engineers, other VPCs) and the firewalls that inspect traffic beyond what security groups can see.

## Private access and firewalls

Off the request path: other ways into the private network (offices, engineers, other VPCs) and the firewalls that inspect traffic beyond what security groups can see.

**Interactive widget: Which firewall stops what?.** Each firewall sees a different layer of traffic. Pick an attack and see which one stops it and which cannot even see it.

**Interactive widget: How does an engineer reach the production database?.** Four common ways in, compared on what they expose and what they record.

**Warnings the page shows for some combinations:**
- Kubernetes lets every pod reach every other pod by default. Enable network policy enforcement in the VPC CNI (or Calico/Cilium) and start with a default-deny policy per namespace.

### Site-to-Site VPN (S2S VPN)

An encrypted tunnel over the public internet between your office or data center and your VPC, so both networks can reach each other's private addresses as if they were one.

**Why it exists:** Companies keep systems on premises (a factory, an old database, the office network) that need to talk to the cloud privately. An IPsec tunnel is quick to set up and uses the internet connection you already have.

**Analogy:** An armored corridor built through a public street between two buildings.

**Gotchas:**
- Each connection has two tunnels in different AWS endpoints. Configure both on your router; with only one, routine AWS maintenance takes the link down.
- Throughput per tunnel is capped and depends on the internet path, so latency and jitter vary. Large or steady traffic belongs on Direct Connect.
- Overlapping address ranges on both sides break routing: traffic for 10.0.1.5 goes to the wrong network and connections time out.

**On Google Cloud:** Cloud VPN (HA VPN). HA VPN gives a 99.99% SLA with two interfaces and BGP through Cloud Router, the same two-tunnel idea.

### AWS Direct Connect (DX link)

A private physical connection from your data center or a colocation site into AWS, instead of going over the public internet. Bandwidth and latency are steady.

**Why it exists:** Moving terabytes, running latency-sensitive systems split across sites, or meeting rules that forbid internet transit need a dedicated path. Data out over Direct Connect is also cheaper per GB than internet egress.

**Analogy:** Your own private rail line into the warehouse instead of sharing the motorway.

**Gotchas:**
- It is not encrypted by default. Use MACsec on supported dedicated ports, or run an IPsec VPN over it when data must be encrypted in transit.
- One link is one failure: a fiber cut or location outage drops traffic until you fail over. Use two locations, or keep a VPN as backup.
- Ordering takes weeks (cross-connects, partners, letters of authorization). Plan it as a project, not a ticket.

**On Google Cloud:** Cloud Interconnect (Dedicated or Partner). Dedicated Interconnect is the same physical model; Partner Interconnect is the equivalent of hosted Direct Connect connections.

### Client VPN

Software on an employee's laptop opens an encrypted tunnel into the private network, so internal tools and databases become reachable as if the laptop were in the office.

**Why it exists:** Engineers and staff need internal dashboards, admin tools or databases that must never be on the public internet. A VPN is the classic answer: authenticate once, then you are on the network.

**Analogy:** A key card that lets you into the whole building, not one room.

**Gotchas:**
- A classic VPN trusts the device once it is connected: a stolen laptop or session can reach everything the network allows, not just one app.
- Full-tunnel mode sends all traffic, including video calls, through the VPN and slows it down; split tunnelling sends only private ranges and needs careful routes.
- When the VPN endpoint is down or overloaded, nobody can reach internal tools; connections fail with timeouts and TLS handshake errors that look like app outages.

**On Google Cloud:** No managed client VPN; IAP or Chrome Enterprise Premium. Google Cloud steers remote access to identity-aware proxies (IAP, the BeyondCorp model) instead of a network-level client VPN.

### Zero trust / SSE (Zscaler, Netskope…) (Zero trust)

Instead of putting a laptop on the network, a cloud security service checks the user and the device on every request and connects them to one app at a time. The same service filters their web traffic.

**Why it exists:** VPNs grant broad network access and route traffic through one choke point. Security service edge (SSE) products move access control and web filtering to a global cloud: zero-trust network access (ZTNA) for private apps, a secure web gateway for internet traffic, and data loss prevention. Connectors inside your VPC dial out, so no inbound port is open.

**Analogy:** A receptionist who checks your badge at every door and walks you to the one room you booked, instead of a key card for the whole building.

**Gotchas:**
- TLS inspection in the secure web gateway breaks apps that pin certificates or use mutual TLS; you see certificate errors such as ERR_CERT_AUTHORITY_INVALID until they are excluded.
- It moves trust to the vendor's cloud and identity provider: an outage there, or a misconfigured policy, blocks everyone at once with 403 pages from the gateway.
- Connectors are a dependency: run at least two per app segment, or a restart cuts access to that app.
- Policies drift into "everyone can reach everything" unless apps are defined narrowly and reviewed.

**On Google Cloud:** Chrome Enterprise Premium (BeyondCorp) and IAP. Google's own zero-trust model: Identity-Aware Proxy checks identity and context per request; third-party SSE vendors work on Google Cloud the same way.

### Transit Gateway / VPC peering (Transit GW)

A central router that connects many VPCs, VPN connections and Direct Connect links in one place. VPC peering is the simpler alternative: a direct link between exactly two VPCs.

**Why it exists:** Companies end up with many accounts and VPCs (per team, per environment). Peering every pair grows as n×(n-1)/2 links and peering is not transitive. A hub with route tables lets you decide which networks may talk, and inspect traffic between them.

**Analogy:** A railway hub where every line meets, instead of building a separate track between every pair of towns.

**Gotchas:**
- Peering is not transitive: a request from A to C through B is dropped with a timeout, which surprises people who expect routing like an office network.
- Every GB through Transit Gateway is charged, so chatty services in different VPCs add up. Keep heavy traffic within one VPC where possible.
- Overlapping CIDRs cannot be attached and routed; plan non-overlapping ranges across accounts with IPAM.

**On Google Cloud:** Network Connectivity Center, VPC Network Peering, Shared VPC. Google Cloud VPCs are global, so fewer networks are needed; Shared VPC lets many projects use one network.

### PrivateLink / VPC endpoints (PrivateLink)

Private doors from your VPC to AWS services (S3, DynamoDB, Secrets Manager) or to another company's service, so traffic never goes over the internet or through a NAT Gateway.

**Why it exists:** Without endpoints, a private server calling S3 or a SaaS API goes out through the NAT Gateway, which costs per GB and needs internet access at all. Endpoints keep traffic inside AWS, can carry access policies, and let a fully isolated subnet still use AWS services.

**Analogy:** A service corridor between two buildings, so deliveries never have to go out on the street.

**Gotchas:**
- Gateway endpoints (S3, DynamoDB) are free; interface endpoints cost per hour per AZ plus per GB. Add the free ones first: they often cut the NAT bill noticeably.
- Interface endpoints have their own security group. If it does not allow 443 from your app, calls time out instead of failing with a clear error.
- Endpoint policies can deny requests: a restrictive policy returns 403 AccessDenied even when the IAM role allows the action.

**On Google Cloud:** Private Service Connect and Private Google Access. Private Google Access lets private VMs reach Google APIs; Private Service Connect publishes and consumes services privately, like PrivateLink.

### Bastion vs Session Manager (Admin access)

How an engineer gets a shell or a database connection in a private subnet. The old way is a bastion host with SSH open to the internet; the modern way is AWS Systems Manager Session Manager, with no open ports.

**Why it exists:** Private subnets block the internet on purpose, but people still need to debug and run migrations. A bastion is one hardened jump box; Session Manager instead uses an agent that connects out to AWS, checks IAM permissions, and records every session.

**Analogy:** Instead of a back door with a combination lock, a guard who checks your ID, escorts you and writes down what you did.

**Gotchas:**
- A bastion with port 22 open to 0.0.0.0/0 is scanned within minutes; shared SSH keys never get rotated when people leave.
- Session Manager needs the agent and a path to the SSM endpoints (NAT or interface endpoints); without it, start-session fails with TargetNotConnected.
- Session logs can capture secrets typed at the prompt; restrict who can read the log bucket.

**On Google Cloud:** IAP TCP forwarding and OS Login. Identity-Aware Proxy tunnels SSH or database connections with IAM checks and no external IP, the same model as Session Manager.

### AWS Network Firewall (Net FW)

A managed firewall that inspects whole traffic flows in and out of your VPCs: it can allow only approved domains, block known attack signatures, and log every connection.

**Why it exists:** Security groups and NACLs match only IP addresses and ports. They cannot say "servers may call api.stripe.com but nothing else", or spot an exploit inside a packet. Network Firewall adds stateful inspection with Suricata-compatible rules, domain filtering and intrusion prevention, usually for outbound and east-west traffic.

**Analogy:** Customs at the border that opens the boxes, not just a guard who checks the address label.

**Gotchas:**
- It only sees what the route tables send to it. Asymmetric routing (the request goes through the firewall, the reply does not) makes stateful rules drop the reply, and connections hang.
- Domain filtering on TLS reads the SNI field, which the client chooses. Without TLS inspection, a determined attacker can fake it; with inspection, apps that pin certificates fail.
- It is billed per endpoint hour per AZ plus per GB processed, and it adds a hop. Centralize it in an inspection VPC behind Transit Gateway instead of one per VPC.

**On Google Cloud:** Cloud Next Generation Firewall (Cloud NGFW). Cloud NGFW applies network firewall policies to the whole VPC; its Enterprise tier adds intrusion prevention and TLS inspection.

### Third-party NGFW (via GWLB) (NGFW + GWLB)

Runs next-generation firewall appliances from vendors such as Palo Alto Networks, Fortinet or Check Point in your AWS network, with a Gateway Load Balancer spreading traffic across them.

**Why it exists:** Many security teams already run one firewall vendor on premises and want the same rules, threat feeds and consoles in the cloud. Gateway Load Balancer passes packets unchanged to a fleet of appliances and back, so they scale and fail over like any other target group.

**Analogy:** Hiring the same security firm that guards your headquarters to staff every new office.

**Gotchas:**
- Appliances must allow GENEVE on UDP 6081 and answer health checks; otherwise GWLB marks them unhealthy and traffic is dropped (fail-closed) or bypassed, depending on settings.
- You license and patch the appliances yourself unless you buy the managed version; capacity planning is per appliance throughput.
- Flows must stay symmetric through the same appliance. Cross-zone changes or route mistakes reset long-lived connections.

**On Google Cloud:** Cloud NGFW, or third-party appliances with policy-based routes. Partner firewalls run as VM appliances behind internal load balancers; Cloud NGFW Enterprise covers intrusion prevention natively.

### Route 53 Resolver DNS Firewall (DNS Firewall)

Filters the DNS lookups your servers make. If code tries to resolve a known malware domain, or anything outside an allow list, the answer is blocked, so the connection never starts.

**Why it exists:** Almost every outbound connection starts with a DNS lookup, which makes it a cheap place to stop malware calling home and data leaking out. AWS-managed domain lists cover known malicious domains, and you can add your own allow or block lists.

**Analogy:** A switchboard that refuses to connect calls to numbers on a blacklist.

**Gotchas:**
- It only filters lookups that go through the VPC resolver. Code that uses its own DNS server or DNS over HTTPS bypasses it, so block outbound port 53 and known DoH endpoints elsewhere.
- A strict allow list breaks things quietly: a blocked dependency shows up as NXDOMAIN or "getaddrinfo ENOTFOUND" errors, not as a firewall message.
- It does not stop connections to raw IP addresses; combine it with Network Firewall or egress rules.

**On Google Cloud:** Cloud DNS response policies. Response policies block or rewrite names per network; Google also offers managed DNS threat detection.

### Kubernetes NetworkPolicy (NetworkPolicy)

Firewall rules between pods inside a Kubernetes cluster: which pods may talk to which, on which ports, chosen by labels rather than IP addresses.

**Why it exists:** By default every pod can reach every other pod. If one is compromised, it can probe the whole cluster. NetworkPolicies turn that into allow lists, so the payments pods accept connections only from the checkout pods.

**Analogy:** Interior doors with badge readers, so getting into the building does not open every office.

**Gotchas:**
- Policies only work if the network plugin enforces them (the Amazon VPC CNI with network policy enabled, Calico or Cilium). Otherwise they are accepted and silently ignored.
- Once any policy selects a pod, everything not allowed is denied, including DNS. Forget to allow port 53 to CoreDNS and every lookup fails with timeouts.
- Rules match labels, so a pod that can set its own labels can sometimes grant itself access; control who can label pods.

**On Google Cloud:** GKE network policy (Dataplane V2). GKE Dataplane V2 is built on Cilium and enforces NetworkPolicy natively.
