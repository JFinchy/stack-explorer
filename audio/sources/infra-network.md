# Infrastructure: Network boundary (VPC)

> Audio id: `infra-network`. Save the NotebookLM audio as `audio/infra-network.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on your private network in AWS. Everything below this line lives inside it, split into public and private subnets.

## Network boundary (VPC)

Your private network in AWS. Everything below this line lives inside it, split into public and private subnets.

**Choice on the page: IP addressing.** Options: IPv4 only, Dual-stack (IPv4 and IPv6).

**Interactive widget: VPC address plan.** The VPC's address range split into /24 blocks of 256 addresses.

**Interactive widget: IPv4 vs IPv6 addresses.** An address is a network part and a host part. Move the prefix to see how many addresses a block holds in each version.

**Interactive widget: Subnets across two Availability Zones.** Each tier exists in two separate data centers, so losing one keeps the app up.

**Warnings the page shows for some combinations:**
- Every public IPv4 address on AWS is billed by the hour, including the ones behind load balancers and NAT Gateways. Dual-stack lets IPv6 traffic skip NAT entirely.
- Every security group and NACL rule now needs an IPv6 twin (::/0 next to 0.0.0.0/0). A public-subnet resource with an IPv6 address is reachable from the internet unless a rule blocks it.

### Network ACL (private app subnets) (NACL private)

A checklist of allowed and blocked traffic at the edge of a subnet. Every packet crossing into or out of the private app subnets is checked against numbered rules, lowest number first.

**Why it exists:** It is a coarse second fence behind security groups. Because it applies to the whole subnet, it can block an IP range for every resource at once, even ones whose security groups are too open.

**Analogy:** A gate guard at the entrance to a neighbourhood who checks a printed list both when you drive in and when you drive out, and never remembers who just came through.

**Gotchas:**
- NACLs are stateless: the reply needs its own egress rule. Forgetting the ephemeral port range (1024–65535) makes connections hang until the client times out, which surfaces as a 504 from the load balancer.
- Rules are evaluated in number order and the first match wins, so a broad deny at rule 50 hides an allow at rule 100.
- The default NACL allows everything. A custom NACL denies everything until you add rules.
- Security groups are usually enough. Use NACLs for broad blocks, not per-service rules.

**On Google Cloud:** VPC firewall rules, app subnets (deny rules). GCP has no subnet-level stateless ACL; its firewall rules are stateful and attach to the whole VPC network, targeted by tags or service accounts.

### Virtual Private Cloud (VPC) (VPC)

Your own private network inside AWS, with an address range you choose. Servers, load balancers and databases you launch into it can talk to each other, and only reach the internet where you allow it.

**Why it exists:** Without a boundary, every resource would sit on a shared network. A VPC gives you your own IP address space, routing and traffic filters, so you decide what is reachable from the internet and what stays private.

**Analogy:** A gated office campus with its own street map: you decide which buildings face the public road and which sit in the back with no door to it.

**Gotchas:**
- The address range cannot overlap any network you later want to connect (another VPC through peering, or your office through VPN). Plan the /16 before you create it, because moving later means rebuilding.
- A subnet must live in one Availability Zone and its range cannot be resized. Leave unallocated space in the /16 for new subnets.
- Services that live outside your VPC (S3, DynamoDB, API Gateway, SQS) are reached over public endpoints unless you add VPC endpoints. From a private subnet with no NAT or endpoint, calls to them hang and fail with connect timeouts.
- A VPC has a default quota of 5 per Region, which can be raised on request.

**On Google Cloud:** VPC network. A GCP VPC network is global and its subnets are regional; an AWS VPC lives in one Region and its subnets live in one Availability Zone.

### Subnets across two Availability Zones (Subnets / AZs)

Slices of your private network, each placed in one of two physically separate data centers (Availability Zones). A subnet is public if it has a route to the internet through an Internet Gateway, and private if it does not.

**Why it exists:** Splitting the network into tiers lets you expose only the load balancer to the internet and keep apps and databases private. Spreading each tier across two Availability Zones means losing one data center does not take the app down.

**Analogy:** A shopping center with a front hall that opens onto the street (public), back offices with no street door (private app) and a locked records room (private data), duplicated in two separate buildings.

**Gotchas:**
- A subnet is public only because its route table has 0.0.0.0/0 pointing at an Internet Gateway. The name does not make it public, and a resource there also needs a public IP to be reachable.
- An Availability Zone is one or more data centers with independent power and networking, a few miles to tens of miles from the others in the Region. Each tier needs a subnet in at least two zones to survive losing one.
- Zone names like us-east-1a map to different physical zones in different accounts. Use zone IDs (use1-az1) when you need to match zones across accounts.
- Traffic between Availability Zones is billed per GB in each direction, so a chatty app spread across zones pays for it.
- Running out of addresses in a /24 stops new tasks or pods from starting with an error about insufficient IP addresses. AWS reserves 5 addresses in every subnet.

**On Google Cloud:** Subnets (regional) and zones. A GCP subnet spans every zone in its Region, so you do not need one subnet per zone; AWS requires one per Availability Zone.

### Internet Gateway (IGW)

The door between your private network and the public internet. Traffic from the internet enters your public subnets through it, and replies leave the same way.

**Why it exists:** A VPC has no connection to the internet until you attach a gateway and add a route to it. The Internet Gateway translates between a resource's public IP address and its private one, so the load balancer can be reached from outside.

**Analogy:** The main gate of the campus: the guard does not read your mail or check your ID, he only lets traffic through between the street and the buildings that are allowed to face it.

**Gotchas:**
- The gateway is horizontally scaled and highly available, and has no bandwidth limit you manage. It is not a bottleneck and you do not pay for it, only for the public IPv4 addresses and data transfer.
- Having an Internet Gateway is not enough: the route table needs 0.0.0.0/0 to the gateway, and the resource needs a public or Elastic IP. Without either, connections from the internet time out.
- One VPC has at most one Internet Gateway attached.
- Private subnets must not route 0.0.0.0/0 to it. They use a NAT Gateway for outbound-only access.

**On Google Cloud:** Default internet gateway route. GCP has no gateway resource to create: a route to the default internet gateway exists in every VPC network, and external IPs on instances decide who is reachable.

### NAT Gateway (NAT GW)

Lets servers in private subnets start connections to the internet, for example to call a payment API, without letting anything on the internet start a connection to them.

**Why it exists:** Private app servers still need to download packages and call third-party APIs. A NAT Gateway sits in a public subnet and makes those outbound calls on their behalf using its own public address; replies come back through it, but unsolicited inbound traffic is dropped.

**Analogy:** A company receptionist who places outside phone calls for staff: the other party only ever sees the reception number, and callers cannot dial straight through to a desk.

**Gotchas:**
- A zonal NAT Gateway lives in one Availability Zone: create one per zone and point each private route table at its own, or losing the zone cuts outbound access for the other zone's subnets and calls fail with connect timeouts. A regional NAT Gateway (availability mode regional) spans the zones for you.
- It is billed per hour and per GB processed. Traffic to S3 or DynamoDB through NAT is a common surprise bill: use free gateway VPC endpoints for those instead.
- It must sit in a public subnet with a route to the Internet Gateway. Placed in a private subnet, outbound calls never leave.
- It handles up to 55,000 simultaneous connections to each unique destination. Beyond that you see ErrorPortAllocation and dropped connections.

**On Google Cloud:** Cloud NAT. Cloud NAT is regional and software-defined. AWS now offers a similar regional NAT Gateway mode, while zonal NAT Gateways still need one per zone.

### Network ACL (public subnets) (NACL public)

A checklist of allowed and blocked traffic at the edge of the public subnets. Every packet entering or leaving them is checked against numbered rules, lowest number first, in both directions.

**Why it exists:** It is a coarse subnet-wide fence around the load balancer's subnets. It lets only web traffic in and can block an abusive IP range for everything in the subnet at once, before it reaches any security group.

**Analogy:** A guard at the street entrance of the campus who checks a printed list when you arrive and again when you leave, and forgets you the moment you pass.

**Gotchas:**
- NACLs are stateless: replies to clients leave on ephemeral ports (1024-65535) and need their own egress rule. Without it, clients see connection timeouts, or a 504 from CloudFront.
- Rules are evaluated in number order and the first match wins, so a deny at rule 50 hides an allow at rule 100.
- Traffic from your app to the NAT Gateway and replies from the internet also cross this NACL, so it needs rules for them too, or outbound calls from private subnets fail.
- The default NACL allows everything, but a custom NACL denies everything until you add rules.

**On Google Cloud:** VPC firewall rules, public tier (deny rules). GCP has no subnet-level stateless ACL; its firewall rules are stateful and apply to the whole VPC network, targeted by tags or service accounts.

### Security group (load balancer) (SG (LB))

A firewall attached to the load balancer itself. It lists which sources may connect and on which ports, and anything not listed is dropped.

**Why it exists:** It decides who can open a connection to the load balancer, and where the load balancer may connect to. Because the app's security group names this one as its only allowed source, nothing else can reach your app servers directly.

**Analogy:** A guest list at the front desk of one building: only people on the list get in, and anyone who came in is let back out without being checked again.

**Gotchas:**
- Security groups are stateful: a reply to an allowed connection is let through automatically, in both directions, with no matching rule needed.
- Security groups only allow, never deny. To block one IP address you need a NACL or WAF rule.
- When CloudFront is the only front door, allow the CloudFront managed prefix list com.amazonaws.global.cloudfront.origin-facing instead of 0.0.0.0/0, so people cannot skip your edge protections by calling the load balancer directly. An open 0.0.0.0/0 rule defeats that.
- A Network Load Balancer supports security groups since 2023. One created without a security group can never have one added (recreate it), and clients' source addresses are then judged only by the targets' rules.
- If the egress rule to the app is missing or wrong, health checks fail and requests time out at the target, which the ALB reports as 504 Gateway Timeout (or 503 once every task has been deregistered).

**On Google Cloud:** VPC firewall rules, load balancer (by target tag). GCP firewall rules also apply to the whole VPC network and can deny; they attach to instances through network tags or service accounts rather than to a load balancer resource.

### Security group (app tier) (SG (app))

A firewall attached to your app's containers or servers. It lets in only the load balancer on the app port, and lets the app call out to the data tier and to HTTPS services.

**Why it exists:** It makes the load balancer the only way in. Even if someone finds a private IP address inside your VPC, the app refuses connections that do not come from the load balancer's security group.

**Analogy:** A door in the back offices that opens only for someone carrying a badge from the front desk, and lets staff go out to the records room or the street.

**Gotchas:**
- Referencing another security group as the source means every resource in it is allowed, and the rule keeps working as addresses change. It is better than hard-coding subnet ranges.
- A wrong port or source here makes the load balancer's health checks fail and requests time out at the target: the ALB reports 504 Gateway Timeout (or 503 once every task has been deregistered).
- Egress to 0.0.0.0/0 on 443 goes out through the NAT Gateway. Missing it makes calls to third-party APIs and AWS public endpoints time out.
- Security groups are stateful, so you do not add a rule for replies to the load balancer.

**On Google Cloud:** VPC firewall rules, app tier (by service account). GCP firewall rules can reference a service account as source or target, which is the closest match to naming a security group as the source.

### Security group (data tier: cache and database) (SG (data))

A firewall around your database and cache. It accepts connections on the database and cache ports only from the app's security group, and from nowhere else.

**Why it exists:** Your data is the most valuable thing you hold. Allowing only the app tier to connect means a mistake elsewhere, or an attacker who gets into another subnet, still cannot open a database connection.

**Analogy:** The records room has one door and a list with one name on it: the back-office staff badge.

**Gotchas:**
- The data tier needs no outbound rule for replies. Security groups are stateful, so the answer to an allowed query leaves automatically.
- DynamoDB is not in your VPC and has no security group. Apps reach it over AWS's network, ideally through a free gateway VPC endpoint, and access is controlled with IAM. With DynamoDB and no cache, the animation skips this wall.
- Connection errors such as 'connection timed out' to port 5432 or 6379 usually mean the source security group is missing here, not that the database is down. Other engines need their own port: DocumentDB 27017, DAX 8111 (9111 with TLS).
- A Memcached cache listens on 11211, so its port needs its own ingress rule; Valkey and Redis use 6379.
- Never open 5432 or 6379 to 0.0.0.0/0. Keep the database and cache in private subnets with no public IP.

**On Google Cloud:** VPC firewall rules, data tier (with private IP). Cloud SQL and Memorystore use private IP inside your VPC; access control is a firewall rule on the VPC network plus IAM, not a security group on the database.

### IPv4 only

Every device gets a 32-bit address such as 10.0.1.25. There are only about 4.3 billion of them, so your servers use private addresses and share a few public ones through NAT.

**Why it exists:** IPv4 is what the internet was built on and what every client and library supports. Because public IPv4 addresses ran out years ago, private ranges (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16) plus network address translation became the default way to put many servers behind few addresses.

**Analogy:** An office with one public phone number and internal extensions: outside callers reach the switchboard, and staff call out through it.

**As a choice:** Private IPv4 inside, NAT Gateway for outbound, a few public IPv4 addresses on the edge.

Pros:
- Works with every client and tool
- Familiar to every engineer
- Private addresses hide servers by default

Cons:
- Public IPv4 addresses cost money
- NAT Gateway hourly and per-GB charges
- Overlapping ranges block network connections later

**Best for:** Most workloads today, especially when every dependency must work without changes.

**Gotchas:**
- Every public IPv4 address on AWS is billed (about $0.005 per hour) since February 2024, including load balancer and NAT addresses. Count them before they become a line item.
- Overlapping ranges cannot be connected: two VPCs or an office network that both use 10.0.0.0/16 cannot peer or share a VPN route. Plan ranges per account and region up front.
- A subnet that runs out of addresses fails new tasks or pods with InsufficientFreeAddressesInSubnet (or pods stuck pending on EKS). Size subnets for peak scale, not today.

**On Google Cloud:** IPv4 VPC subnets with Cloud NAT. Google Cloud VPCs are global with regional subnets; private IPv4 and Cloud NAT work the same way, and external IPv4 addresses are also billed.

### Dual-stack (IPv4 and IPv6) (Dual-stack)

Each resource gets an IPv4 address and an IPv6 address. IPv6 addresses are 128 bits, such as 2001:db8:1234:1a00::25, so there are enough for every device to have a globally unique one.

**Why it exists:** IPv6 removes the shortage that forced NAT: there is no need to share addresses, and AWS assigns a /56 block per VPC and /64 per subnet. Running both side by side lets IPv6-capable clients use it while older ones keep using IPv4.

**Analogy:** Every desk gets its own direct line, while the old switchboard keeps working for callers who only know the main number.

**As a choice:** Every resource has both address families; IPv6 needs no NAT.

Pros:
- No shortage, no NAT for IPv6
- Fewer billed public IPv4 addresses
- Unique addresses make ranges easy to connect

Cons:
- Every firewall rule exists twice
- Some dependencies are still IPv4 only
- Engineers know it less well

**Best for:** New VPCs, large container or IoT fleets, and anyone trimming public IPv4 and NAT costs.

**Gotchas:**
- Security groups and NACLs treat IPv6 separately: a rule for 0.0.0.0/0 says nothing about ::/0. Forget the IPv6 rule and connections time out over IPv6 while IPv4 works, which looks like a flaky client.
- An IPv6 address in a public subnet is reachable from the internet unless a security group blocks it; there is no NAT hiding it. Private subnets route ::/0 to an egress-only internet gateway instead.
- Some services and libraries are still IPv4 only. IPv6-only subnets need DNS64 and NAT64 on the NAT Gateway to reach them, or calls fail with "network unreachable".

**On Google Cloud:** Dual-stack subnets (internal or external IPv6). Google Cloud subnets can be dual-stack with internal (ULA) IPv6 that never reaches the internet, or external IPv6 that is globally reachable through firewall rules.

### Egress-only internet gateway (Egress-only GW)

The IPv6 version of a NAT Gateway: servers in private subnets can start IPv6 connections to the internet, and replies come back, but nothing on the internet can start a connection to them.

**Why it exists:** IPv6 addresses are globally unique, so there is no translation to hide behind. An egress-only gateway keeps the one-way rule of a private subnet by tracking connections, like a stateful firewall, without translating addresses.

**Analogy:** A one-way door with a latch: staff can step out and come back in, but it has no handle on the outside.

**Gotchas:**
- It handles IPv6 only. IPv4 traffic from the same subnet still needs the NAT Gateway, so dual-stack private subnets keep both routes.
- It has no hourly charge (you pay data transfer), unlike a NAT Gateway, which is one reason to move heavy outbound traffic to IPv6.
- A missing ::/0 route makes IPv6 calls fail with connection timeouts while IPv4 works; clients that prefer IPv6 then wait for a fallback (Happy Eyeballs) and feel slow.

**On Google Cloud:** No direct equivalent. Use internal (ULA) IPv6 that never reaches the internet, or external IPv6 with firewall rules that deny inbound connections.
