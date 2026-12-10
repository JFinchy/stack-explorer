/* Content: IP versions, private access (VPN, Direct Connect, zero trust / SSE, Transit Gateway, PrivateLink,
   admin access), firewall layers beyond NACLs and security groups, and Amazon MSK (Kafka). */
(function (C) {
  "use strict";
  C.addNodes({
    // ---------------- IP versions (picker "ip-version", network band) ----------------
    "ip-ipv4": {
      id: "ip-ipv4", tab: "infra", layer: "network", kind: "pattern", inPath: false, pathNote: "addressing: private IPv4 + NAT",
      name: "IPv4 only", short: "IPv4 only", icon: "4️⃣",
      plainEnglish: "Every device gets a 32-bit address such as 10.0.1.25. There are only about 4.3 billion of them, so your servers use private addresses and share a few public ones through NAT.",
      whyItExists: "IPv4 is what the internet was built on and what every client and library supports. Because public IPv4 addresses ran out years ago, private ranges (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16) plus network address translation became the default way to put many servers behind few addresses.",
      analogy: "An office with one public phone number and internal extensions: outside callers reach the switchboard, and staff call out through it.",
      connects: { from: ["vpc"], to: ["nat-gateway", "igw", "subnets-az"] },
      config: { format: "code", lang: "text", title: "How an IPv4 CIDR splits (illustrative VPC)",
        value: "10.0.0.0/16      VPC: 16 network bits, 16 host bits = 65,536 addresses\n10.0.1.0/24      one subnet: 256 addresses, AWS reserves 5 (.0 .1 .2 .3 .255)\n10.0.0.0/8 172.16.0.0/12 192.168.0.0/16   private ranges (RFC 1918): never routed on the internet\n100.64.0.0/10    carrier-grade NAT space, sometimes used for extra pod addresses" },
      gotchas: [
        "Every public IPv4 address on AWS is billed (about $0.005 per hour) since February 2024, including load balancer and NAT addresses. Count them before they become a line item.",
        "Overlapping ranges cannot be connected: two VPCs or an office network that both use 10.0.0.0/16 cannot peer or share a VPN route. Plan ranges per account and region up front.",
        "A subnet that runs out of addresses fails new tasks or pods with InsufficientFreeAddressesInSubnet (or pods stuck pending on EKS). Size subnets for peak scale, not today."
      ],
      gcp: { name: "IPv4 VPC subnets with Cloud NAT", note: "Google Cloud VPCs are global with regional subnets; private IPv4 and Cloud NAT work the same way, and external IPv4 addresses are also billed." },
      option: {
        summary: "Private IPv4 inside, NAT Gateway for outbound, a few public IPv4 addresses on the edge.",
        pros: ["Works with every client and tool", "Familiar to every engineer", "Private addresses hide servers by default"],
        cons: ["Public IPv4 addresses cost money", "NAT Gateway hourly and per-GB charges", "Overlapping ranges block network connections later"],
        bestFor: "Most workloads today, especially when every dependency must work without changes."
      },
      extras: { address: { cidr: "10.0.0.0/16", subnetPrefix: 24, reserved: 5 } }
    },
    "ip-dual-stack": {
      id: "ip-dual-stack", tab: "infra", layer: "network", kind: "pattern", inPath: false, pathNote: "addressing: IPv4 + IPv6",
      name: "Dual-stack (IPv4 and IPv6)", short: "Dual-stack", icon: "6️⃣",
      plainEnglish: "Each resource gets an IPv4 address and an IPv6 address. IPv6 addresses are 128 bits, such as 2001:db8:1234:1a00::25, so there are enough for every device to have a globally unique one.",
      whyItExists: "IPv6 removes the shortage that forced NAT: there is no need to share addresses, and AWS assigns a /56 block per VPC and /64 per subnet. Running both side by side lets IPv6-capable clients use it while older ones keep using IPv4.",
      analogy: "Every desk gets its own direct line, while the old switchboard keeps working for callers who only know the main number.",
      connects: { from: ["vpc"], to: ["egress-only-igw", "nat-gateway", "igw", "subnets-az"] },
      config: { format: "yaml", title: "Adding IPv6 to a VPC and a subnet (CloudFormation excerpt)",
        value: {
          VpcIpv6: { Type: "AWS::EC2::VPCCidrBlock", Properties: { VpcId: "!Ref Vpc", AmazonProvidedIpv6CidrBlock: true } },
          PrivateSubnetA: { Type: "AWS::EC2::Subnet", Properties: { VpcId: "!Ref Vpc", CidrBlock: "10.0.11.0/24", Ipv6CidrBlock: "2001:db8:1234:1a01::/64", AssignIpv6AddressOnCreation: true } },
          PrivateIpv6Route: { Type: "AWS::EC2::Route", Properties: { RouteTableId: "!Ref PrivateRouteTableA", DestinationIpv6CidrBlock: "::/0", EgressOnlyInternetGatewayId: "!Ref Eigw" } }
        } },
      gotchas: [
        "Security groups and NACLs treat IPv6 separately: a rule for 0.0.0.0/0 says nothing about ::/0. Forget the IPv6 rule and connections time out over IPv6 while IPv4 works, which looks like a flaky client.",
        "An IPv6 address in a public subnet is reachable from the internet unless a security group blocks it; there is no NAT hiding it. Private subnets route ::/0 to an egress-only internet gateway instead.",
        "Some services and libraries are still IPv4 only. IPv6-only subnets need DNS64 and NAT64 on the NAT Gateway to reach them, or calls fail with \"network unreachable\"."
      ],
      gcp: { name: "Dual-stack subnets (internal or external IPv6)", note: "Google Cloud subnets can be dual-stack with internal (ULA) IPv6 that never reaches the internet, or external IPv6 that is globally reachable through firewall rules." },
      option: {
        summary: "Every resource has both address families; IPv6 needs no NAT.",
        pros: ["No shortage, no NAT for IPv6", "Fewer billed public IPv4 addresses", "Unique addresses make ranges easy to connect"],
        cons: ["Every firewall rule exists twice", "Some dependencies are still IPv4 only", "Engineers know it less well"],
        bestFor: "New VPCs, large container or IoT fleets, and anyone trimming public IPv4 and NAT costs."
      },
      extras: { address: { cidr: "2001:db8:1234:1a00::/56", subnetPrefix: 64, note: "2001:db8::/32 is the documentation prefix: real VPCs get a range from Amazon or from your own (BYOIP)." } }
    },
    "egress-only-igw": {
      id: "egress-only-igw", tab: "infra", layer: "network", kind: "component", inPath: false, pathNote: "outbound IPv6 only",
      appliesWhen: { "ip-version": ["ip-dual-stack"] },
      name: "Egress-only internet gateway", short: "Egress-only GW", icon: "↗️",
      plainEnglish: "The IPv6 version of a NAT Gateway: servers in private subnets can start IPv6 connections to the internet, and replies come back, but nothing on the internet can start a connection to them.",
      whyItExists: "IPv6 addresses are globally unique, so there is no translation to hide behind. An egress-only gateway keeps the one-way rule of a private subnet by tracking connections, like a stateful firewall, without translating addresses.",
      analogy: "A one-way door with a latch: staff can step out and come back in, but it has no handle on the outside.",
      connects: { from: ["ip-dual-stack", "sg-app"], to: ["igw"] },
      config: { format: "yaml", title: "Egress-only gateway and route (CloudFormation excerpt)",
        value: { Eigw: { Type: "AWS::EC2::EgressOnlyInternetGateway", Properties: { VpcId: "!Ref Vpc" } },
          PrivateIpv6Route: { Type: "AWS::EC2::Route", Properties: { RouteTableId: "!Ref PrivateRouteTableA", DestinationIpv6CidrBlock: "::/0", EgressOnlyInternetGatewayId: "!Ref Eigw" } } } },
      gotchas: [
        "It handles IPv6 only. IPv4 traffic from the same subnet still needs the NAT Gateway, so dual-stack private subnets keep both routes.",
        "It has no hourly charge (you pay data transfer), unlike a NAT Gateway, which is one reason to move heavy outbound traffic to IPv6.",
        "A missing ::/0 route makes IPv6 calls fail with connection timeouts while IPv4 works; clients that prefer IPv6 then wait for a fallback (Happy Eyeballs) and feel slow."
      ],
      gcp: { name: "No direct equivalent", note: "Use internal (ULA) IPv6 that never reaches the internet, or external IPv6 with firewall rules that deny inbound connections." },
      resources: ["AWS::EC2::EgressOnlyInternetGateway"]
    },

    // ---------------- Private access: other ways in ----------------
    "site-to-site-vpn": {
      id: "site-to-site-vpn", tab: "infra", layer: "private-access", kind: "component", inPath: false, pathNote: "office or data center ↔ VPC",
      name: "Site-to-Site VPN", short: "S2S VPN", icon: "🔐",
      plainEnglish: "An encrypted tunnel over the public internet between your office or data center and your VPC, so both networks can reach each other's private addresses as if they were one.",
      whyItExists: "Companies keep systems on premises (a factory, an old database, the office network) that need to talk to the cloud privately. An IPsec tunnel is quick to set up and uses the internet connection you already have.",
      analogy: "An armored corridor built through a public street between two buildings.",
      connects: { from: ["transit-gateway"], to: ["vpc", "direct-connect"] },
      config: { format: "yaml", title: "VPN connection to a Transit Gateway with BGP (CloudFormation excerpt)",
        value: { OfficeGateway: { Type: "AWS::EC2::CustomerGateway", Properties: { Type: "ipsec.1", BgpAsn: 65010, IpAddress: "203.0.113.10" } },
          OfficeVpn: { Type: "AWS::EC2::VPNConnection", Properties: { Type: "ipsec.1", CustomerGatewayId: "!Ref OfficeGateway", TransitGatewayId: "!Ref Tgw", StaticRoutesOnly: false } } } },
      gotchas: [
        "Each connection has two tunnels in different AWS endpoints. Configure both on your router; with only one, routine AWS maintenance takes the link down.",
        "Throughput per tunnel is capped and depends on the internet path, so latency and jitter vary. Large or steady traffic belongs on Direct Connect.",
        "Overlapping address ranges on both sides break routing: traffic for 10.0.1.5 goes to the wrong network and connections time out."
      ],
      gcp: { name: "Cloud VPN (HA VPN)", note: "HA VPN gives a 99.99% SLA with two interfaces and BGP through Cloud Router, the same two-tunnel idea." },
      resources: ["AWS::EC2::VPNConnection", "AWS::EC2::CustomerGateway"],
      review: ["Site-to-Site VPN tunnel bandwidth limits have been raised for some configurations; check current per-tunnel limits before sizing."]
    },
    "direct-connect": {
      id: "direct-connect", tab: "infra", layer: "private-access", kind: "component", inPath: false, pathNote: "dedicated link to AWS",
      name: "AWS Direct Connect", short: "DX link", icon: "🔌",
      plainEnglish: "A private physical connection from your data center or a colocation site into AWS, instead of going over the public internet. Bandwidth and latency are steady.",
      whyItExists: "Moving terabytes, running latency-sensitive systems split across sites, or meeting rules that forbid internet transit need a dedicated path. Data out over Direct Connect is also cheaper per GB than internet egress.",
      analogy: "Your own private rail line into the warehouse instead of sharing the motorway.",
      connects: { from: ["site-to-site-vpn"], to: ["transit-gateway", "vpc"] },
      config: { format: "code", lang: "text", title: "Typical resilient layout",
        value: "data center router A ── DX location 1 ──┐\n                                        ├── Direct Connect gateway ── Transit Gateway ── VPCs\ndata center router B ── DX location 2 ──┘\nbackup: Site-to-Site VPN over the internet, used only when both links are down" },
      gotchas: [
        "It is not encrypted by default. Use MACsec on supported dedicated ports, or run an IPsec VPN over it when data must be encrypted in transit.",
        "One link is one failure: a fiber cut or location outage drops traffic until you fail over. Use two locations, or keep a VPN as backup.",
        "Ordering takes weeks (cross-connects, partners, letters of authorization). Plan it as a project, not a ticket."
      ],
      gcp: { name: "Cloud Interconnect (Dedicated or Partner)", note: "Dedicated Interconnect is the same physical model; Partner Interconnect is the equivalent of hosted Direct Connect connections." },
      resources: ["AWS::DirectConnect::Connection"],
      review: ["Direct Connect port speeds and MACsec support vary by location; check the current list."]
    },
    "client-vpn": {
      id: "client-vpn", tab: "infra", layer: "private-access", kind: "component", inPath: false, pathNote: "a laptop joins the private network",
      name: "Client VPN", short: "Client VPN", icon: "💻",
      plainEnglish: "Software on an employee's laptop opens an encrypted tunnel into the private network, so internal tools and databases become reachable as if the laptop were in the office.",
      whyItExists: "Engineers and staff need internal dashboards, admin tools or databases that must never be on the public internet. A VPN is the classic answer: authenticate once, then you are on the network.",
      analogy: "A key card that lets you into the whole building, not one room.",
      connects: { from: ["client-mobile", "client-spa"], to: ["vpc", "sse-ztna"] },
      config: { format: "code", lang: "text", title: "Common choices",
        value: "AWS Client VPN        managed, OpenVPN-based, SAML sign-in, billed per endpoint association and connection hour\nWireGuard / OpenVPN   self-hosted on an instance you patch and scale\nTailscale             WireGuard mesh with identity-based access rules, closer to zero trust" },
      gotchas: [
        "A classic VPN trusts the device once it is connected: a stolen laptop or session can reach everything the network allows, not just one app.",
        "Full-tunnel mode sends all traffic, including video calls, through the VPN and slows it down; split tunnelling sends only private ranges and needs careful routes.",
        "When the VPN endpoint is down or overloaded, nobody can reach internal tools; connections fail with timeouts and TLS handshake errors that look like app outages."
      ],
      gcp: { name: "No managed client VPN; IAP or Chrome Enterprise Premium", note: "Google Cloud steers remote access to identity-aware proxies (IAP, the BeyondCorp model) instead of a network-level client VPN." },
      resources: ["AWS::EC2::ClientVpnEndpoint"]
    },
    "sse-ztna": {
      id: "sse-ztna", tab: "infra", layer: "private-access", kind: "pattern", inPath: false, pathNote: "per-app access, no network trust",
      name: "Zero trust / SSE (Zscaler, Netskope…)", short: "Zero trust", icon: "🛡️",
      plainEnglish: "Instead of putting a laptop on the network, a cloud security service checks the user and the device on every request and connects them to one app at a time. The same service filters their web traffic.",
      whyItExists: "VPNs grant broad network access and route traffic through one choke point. Security service edge (SSE) products move access control and web filtering to a global cloud: zero-trust network access (ZTNA) for private apps, a secure web gateway for internet traffic, and data loss prevention. Connectors inside your VPC dial out, so no inbound port is open.",
      analogy: "A receptionist who checks your badge at every door and walks you to the one room you booked, instead of a key card for the whole building.",
      connects: { from: ["client-vpn"], to: ["vpc", "privatelink", "bastion-ssm"] },
      config: { format: "code", lang: "text", title: "How a private app is published (vendor-neutral)",
        value: "1. Run a connector in a private subnet (Zscaler App Connector, Cloudflare Tunnel cloudflared, Netskope Publisher)\n   it opens an OUTBOUND connection to the vendor's cloud: no inbound rule, no public IP\n2. Define the app: internal-admin.example.com:443 -> 10.0.12.40\n3. Policy: group=payments-oncall AND device=managed AND posture=disk-encrypted\n4. User opens the app: identity provider sign-in, device check, then a per-app tunnel\n\nVendors: Zscaler (Internet Access + Private Access), Netskope, Cloudflare One, Palo Alto Prisma Access,\nCisco Secure Access, Microsoft Entra Internet/Private Access; AWS Verified Access is the AWS-native ZTNA" },
      gotchas: [
        "TLS inspection in the secure web gateway breaks apps that pin certificates or use mutual TLS; you see certificate errors such as ERR_CERT_AUTHORITY_INVALID until they are excluded.",
        "It moves trust to the vendor's cloud and identity provider: an outage there, or a misconfigured policy, blocks everyone at once with 403 pages from the gateway.",
        "Connectors are a dependency: run at least two per app segment, or a restart cuts access to that app.",
        "Policies drift into \"everyone can reach everything\" unless apps are defined narrowly and reviewed."
      ],
      gcp: { name: "Chrome Enterprise Premium (BeyondCorp) and IAP", note: "Google's own zero-trust model: Identity-Aware Proxy checks identity and context per request; third-party SSE vendors work on Google Cloud the same way." },
      review: ["Vendor product names in this space change often (for example Zscaler Private Access, Microsoft Entra Private Access); check current names before quoting them."]
    },
    "transit-gateway": {
      id: "transit-gateway", tab: "infra", layer: "private-access", kind: "component", inPath: false, pathNote: "hub joining VPCs and sites",
      name: "Transit Gateway / VPC peering", short: "Transit GW", icon: "🚉",
      plainEnglish: "A central router that connects many VPCs, VPN connections and Direct Connect links in one place. VPC peering is the simpler alternative: a direct link between exactly two VPCs.",
      whyItExists: "Companies end up with many accounts and VPCs (per team, per environment). Peering every pair grows as n×(n-1)/2 links and peering is not transitive. A hub with route tables lets you decide which networks may talk, and inspect traffic between them.",
      analogy: "A railway hub where every line meets, instead of building a separate track between every pair of towns.",
      connects: { from: ["site-to-site-vpn", "direct-connect"], to: ["vpc", "network-firewall"] },
      config: { format: "code", lang: "text", title: "Peering vs a hub",
        value: "VPC peering     A <-> B only; A cannot reach C through B (not transitive); no extra per-GB processing charge\nTransit Gateway A, B, C, VPN, DX attach once; route tables decide who reaches whom; billed per attachment hour and per GB\nCloud WAN       a managed global network built on top, with policies across Regions" },
      gotchas: [
        "Peering is not transitive: a request from A to C through B is dropped with a timeout, which surprises people who expect routing like an office network.",
        "Every GB through Transit Gateway is charged, so chatty services in different VPCs add up. Keep heavy traffic within one VPC where possible.",
        "Overlapping CIDRs cannot be attached and routed; plan non-overlapping ranges across accounts with IPAM."
      ],
      gcp: { name: "Network Connectivity Center, VPC Network Peering, Shared VPC", note: "Google Cloud VPCs are global, so fewer networks are needed; Shared VPC lets many projects use one network." },
      resources: ["AWS::EC2::TransitGateway", "AWS::EC2::VPCPeeringConnection"]
    },
    privatelink: {
      id: "privatelink", tab: "infra", layer: "private-access", kind: "component", inPath: false, pathNote: "reach services without the internet",
      name: "PrivateLink / VPC endpoints", short: "PrivateLink", icon: "🔗",
      plainEnglish: "Private doors from your VPC to AWS services (S3, DynamoDB, Secrets Manager) or to another company's service, so traffic never goes over the internet or through a NAT Gateway.",
      whyItExists: "Without endpoints, a private server calling S3 or a SaaS API goes out through the NAT Gateway, which costs per GB and needs internet access at all. Endpoints keep traffic inside AWS, can carry access policies, and let a fully isolated subnet still use AWS services.",
      analogy: "A service corridor between two buildings, so deliveries never have to go out on the street.",
      connects: { from: ["sg-app", "transit-gateway"], to: ["s3", "dynamodb", "secrets-manager", "kms"] },
      config: { format: "yaml", title: "Gateway endpoint for S3 and an interface endpoint (CloudFormation excerpt)",
        value: { S3Endpoint: { Type: "AWS::EC2::VPCEndpoint", Properties: { VpcEndpointType: "Gateway", ServiceName: "com.amazonaws.us-east-1.s3", RouteTableIds: ["!Ref PrivateRouteTableA"] } },
          SecretsEndpoint: { Type: "AWS::EC2::VPCEndpoint", Properties: { VpcEndpointType: "Interface", ServiceName: "com.amazonaws.us-east-1.secretsmanager", PrivateDnsEnabled: true, SubnetIds: ["!Ref PrivateSubnetA", "!Ref PrivateSubnetB"], SecurityGroupIds: ["!Ref EndpointSg"] } } } },
      gotchas: [
        "Gateway endpoints (S3, DynamoDB) are free; interface endpoints cost per hour per AZ plus per GB. Add the free ones first: they often cut the NAT bill noticeably.",
        "Interface endpoints have their own security group. If it does not allow 443 from your app, calls time out instead of failing with a clear error.",
        "Endpoint policies can deny requests: a restrictive policy returns 403 AccessDenied even when the IAM role allows the action."
      ],
      gcp: { name: "Private Service Connect and Private Google Access", note: "Private Google Access lets private VMs reach Google APIs; Private Service Connect publishes and consumes services privately, like PrivateLink." },
      resources: ["AWS::EC2::VPCEndpoint", "AWS::EC2::VPCEndpointService"]
    },
    "bastion-ssm": {
      id: "bastion-ssm", tab: "infra", layer: "private-access", kind: "pattern", inPath: false, pathNote: "how engineers reach production",
      name: "Bastion vs Session Manager", short: "Admin access", icon: "🧑‍🔧",
      plainEnglish: "How an engineer gets a shell or a database connection in a private subnet. The old way is a bastion host with SSH open to the internet; the modern way is AWS Systems Manager Session Manager, with no open ports.",
      whyItExists: "Private subnets block the internet on purpose, but people still need to debug and run migrations. A bastion is one hardened jump box; Session Manager instead uses an agent that connects out to AWS, checks IAM permissions, and records every session.",
      analogy: "Instead of a back door with a combination lock, a guard who checks your ID, escorts you and writes down what you did.",
      connects: { from: ["client-vpn", "sse-ztna"], to: ["sg-app", "aurora-postgres", "iam", "cloudwatch"] },
      config: { format: "code", lang: "bash", title: "Port forwarding to a private database with Session Manager",
        value: "aws ssm start-session \\\n  --target i-0123456789abcdef0 \\\n  --document-name AWS-StartPortForwardingSessionToRemoteHost \\\n  --parameters '{\"host\":[\"orders.cluster-example.us-east-1.rds.amazonaws.com\"],\"portNumber\":[\"5432\"],\"localPortNumber\":[\"5432\"]}'\n# then: psql -h localhost -p 5432 ... (IAM checked, session logged; no port 22 open anywhere)" },
      gotchas: [
        "A bastion with port 22 open to 0.0.0.0/0 is scanned within minutes; shared SSH keys never get rotated when people leave.",
        "Session Manager needs the agent and a path to the SSM endpoints (NAT or interface endpoints); without it, start-session fails with TargetNotConnected.",
        "Session logs can capture secrets typed at the prompt; restrict who can read the log bucket."
      ],
      gcp: { name: "IAP TCP forwarding and OS Login", note: "Identity-Aware Proxy tunnels SSH or database connections with IAM checks and no external IP, the same model as Session Manager." },
      extras: {
        access: {
          criteria: [["ports", "Inbound ports open"], ["creds", "Credentials"], ["scope", "What a session can reach"], ["audit", "Audit trail"], ["ops", "What you run"]],
          options: [
            { id: "bastion", label: "Bastion host (SSH)", path: "laptop → bastion:22 (public) → database:5432",
              ports: "22 from the internet (or office IPs)", creds: "Long-lived SSH keys, often shared", scope: "Anything the bastion's network allows", audit: "Shell history at best", ops: "An instance to patch and harden", verdict: "bad" },
            { id: "vpn", label: "Client VPN", path: "laptop → VPN endpoint → whole private network → database:5432",
              ports: "VPN port (443 or 1194) on the endpoint", creds: "SSO sign-in plus a certificate", scope: "The whole network range the VPN routes", audit: "Connection logs, not commands", ops: "Endpoint, routes and client software", verdict: "ok" },
            { id: "ssm", label: "Session Manager", path: "laptop → AWS API (IAM) → agent on an instance → database:5432",
              ports: "None: the agent connects out", creds: "Short-lived IAM credentials via SSO", scope: "Instances the IAM policy names", audit: "Every session logged, optionally recorded", ops: "SSM agent and endpoints", verdict: "good" },
            { id: "ztna", label: "Zero-trust access (SSE)", path: "laptop → vendor cloud (identity + device check) → connector → database:5432",
              ports: "None: the connector dials out", creds: "SSO plus device posture, checked per request", scope: "Only the apps the policy lists", audit: "Per-app access logs", ops: "Connectors and a vendor contract", verdict: "good" }
          ]
        }
      }
    },

    // ---------------- Firewall layers ----------------
    "network-firewall": {
      id: "network-firewall", tab: "infra", layer: "private-access", kind: "component", inPath: false, pathNote: "inspects traffic between subnets and out",
      name: "AWS Network Firewall", short: "Net FW", icon: "🔥",
      plainEnglish: "A managed firewall that inspects whole traffic flows in and out of your VPCs: it can allow only approved domains, block known attack signatures, and log every connection.",
      whyItExists: "Security groups and NACLs match only IP addresses and ports. They cannot say \"servers may call api.stripe.com but nothing else\", or spot an exploit inside a packet. Network Firewall adds stateful inspection with Suricata-compatible rules, domain filtering and intrusion prevention, usually for outbound and east-west traffic.",
      analogy: "Customs at the border that opens the boxes, not just a guard who checks the address label.",
      connects: { from: ["transit-gateway", "igw"], to: ["nat-gateway", "dns-firewall", "gwlb-ngfw"] },
      config: { format: "code", lang: "text", title: "Egress allow list by domain (Suricata-style stateful rules)",
        value: "pass tls $HOME_NET any -> $EXTERNAL_NET 443 (tls.sni; content:\"api.stripe.com\"; endswith; msg:\"payments API\"; sid:100001;)\npass tls $HOME_NET any -> $EXTERNAL_NET 443 (tls.sni; content:\".amazonaws.com\"; endswith; sid:100002;)\ndrop tls $HOME_NET any -> $EXTERNAL_NET any (msg:\"any other TLS destination\"; sid:100099;)\n# routing: private subnets -> firewall endpoint -> NAT Gateway -> internet" },
      gotchas: [
        "It only sees what the route tables send to it. Asymmetric routing (the request goes through the firewall, the reply does not) makes stateful rules drop the reply, and connections hang.",
        "Domain filtering on TLS reads the SNI field, which the client chooses. Without TLS inspection, a determined attacker can fake it; with inspection, apps that pin certificates fail.",
        "It is billed per endpoint hour per AZ plus per GB processed, and it adds a hop. Centralize it in an inspection VPC behind Transit Gateway instead of one per VPC."
      ],
      gcp: { name: "Cloud Next Generation Firewall (Cloud NGFW)", note: "Cloud NGFW applies network firewall policies to the whole VPC; its Enterprise tier adds intrusion prevention and TLS inspection." },
      resources: ["AWS::NetworkFirewall::Firewall", "AWS::NetworkFirewall::RuleGroup"],
      extras: {
        layers: {
          firewalls: [
            { node: "shield", sees: "Layers 3–4 at AWS's edge", stateful: "n/a", matches: "Traffic floods" },
            { node: "waf", sees: "Layer 7 HTTP", stateful: "per request", matches: "Paths, headers, bodies, rates, bots" },
            { node: "nacl-public", sees: "Layers 3–4 at the subnet", stateful: "no", matches: "IP ranges, ports" },
            { node: "sg-app", sees: "Layers 3–4 at the instance or task", stateful: "yes", matches: "IP ranges, ports, other security groups" },
            { node: "network-firewall", sees: "Layers 3–7 between subnets and outbound", stateful: "yes", matches: "Domains (SNI), signatures, protocols" },
            { node: "dns-firewall", sees: "DNS lookups", stateful: "n/a", matches: "Domain names" },
            { node: "k8s-network-policy", sees: "Layers 3–4 between pods", stateful: "yes", matches: "Pod labels, namespaces, ports" }
          ],
          threats: [
            { id: "flood", label: "A botnet floods you with SYN packets",
              verdicts: { shield: ["stop", "Absorbed at the edge before it reaches your VPC"], "nacl-public": ["no", "Too late and too simple: the flood still reaches the subnet"], "sg-app": ["no", "Connection tracking itself can be overwhelmed"] } },
            { id: "sqli", label: "SQL injection in a query string",
              verdicts: { waf: ["stop", "Managed SQL injection rules inspect the request"], "sg-app": ["no", "Sees only port 443; cannot read HTTP"], "network-firewall": ["partial", "Only with TLS inspection and signatures; WAF is the right tool"] } },
            { id: "ssh", label: "Someone scans your servers for SSH (port 22)",
              verdicts: { "sg-app": ["stop", "No rule allows 22, so the packets are dropped"], "nacl-public": ["stop", "A deny rule for 22 at the subnet edge"], waf: ["no", "SSH is not HTTP"] } },
            { id: "exfil", label: "A compromised container uploads data to evil.example.net",
              verdicts: { "network-firewall": ["stop", "Domain allow list: only approved destinations pass"], "dns-firewall": ["stop", "The lookup of evil.example.net is blocked"], "sg-app": ["no", "Default egress allows 443 to anywhere"], waf: ["no", "Only sees inbound HTTP"] } },
            { id: "tunnel", label: "Malware leaks data hidden in DNS queries",
              verdicts: { "dns-firewall": ["stop", "Blocks the domain; advanced rules detect tunnelling patterns"], "network-firewall": ["partial", "Can force DNS through the resolver and block port 53 elsewhere"], "sg-app": ["no", "DNS to the VPC resolver is always allowed"] } },
            { id: "lateral", label: "A compromised pod probes the payments service next to it",
              verdicts: { "k8s-network-policy": ["stop", "Only pods labelled for payments may connect"], "sg-app": ["partial", "Works per pod only with security groups for pods"], "network-firewall": ["no", "Pod-to-pod traffic in one subnet never passes it"] } }
          ]
        }
      }
    },
    "gwlb-ngfw": {
      id: "gwlb-ngfw", tab: "infra", layer: "private-access", kind: "component", inPath: false, pathNote: "third-party firewalls, scaled",
      name: "Third-party NGFW (via GWLB)", short: "NGFW + GWLB", icon: "🧯",
      plainEnglish: "Runs next-generation firewall appliances from vendors such as Palo Alto Networks, Fortinet or Check Point in your AWS network, with a Gateway Load Balancer spreading traffic across them.",
      whyItExists: "Many security teams already run one firewall vendor on premises and want the same rules, threat feeds and consoles in the cloud. Gateway Load Balancer passes packets unchanged to a fleet of appliances and back, so they scale and fail over like any other target group.",
      analogy: "Hiring the same security firm that guards your headquarters to staff every new office.",
      connects: { from: ["transit-gateway", "network-firewall"], to: ["vpc"] },
      config: { format: "code", lang: "text", title: "How traffic reaches the appliances",
        value: "route table: 0.0.0.0/0 -> Gateway Load Balancer endpoint (vpce-...)\nGWLB -> appliances in a target group, packets wrapped in GENEVE (UDP 6081)\nappliance inspects, returns the packet to GWLB -> original destination\nmanaged options: Palo Alto Cloud NGFW for AWS, Fortinet and Check Point marketplace offerings" },
      gotchas: [
        "Appliances must allow GENEVE on UDP 6081 and answer health checks; otherwise GWLB marks them unhealthy and traffic is dropped (fail-closed) or bypassed, depending on settings.",
        "You license and patch the appliances yourself unless you buy the managed version; capacity planning is per appliance throughput.",
        "Flows must stay symmetric through the same appliance. Cross-zone changes or route mistakes reset long-lived connections."
      ],
      gcp: { name: "Cloud NGFW, or third-party appliances with policy-based routes", note: "Partner firewalls run as VM appliances behind internal load balancers; Cloud NGFW Enterprise covers intrusion prevention natively." },
      resources: ["AWS::ElasticLoadBalancingV2::LoadBalancer"]
    },
    "dns-firewall": {
      id: "dns-firewall", tab: "infra", layer: "private-access", kind: "component", inPath: false, pathNote: "blocks lookups of bad domains",
      name: "Route 53 Resolver DNS Firewall", short: "DNS Firewall", icon: "🚫",
      plainEnglish: "Filters the DNS lookups your servers make. If code tries to resolve a known malware domain, or anything outside an allow list, the answer is blocked, so the connection never starts.",
      whyItExists: "Almost every outbound connection starts with a DNS lookup, which makes it a cheap place to stop malware calling home and data leaking out. AWS-managed domain lists cover known malicious domains, and you can add your own allow or block lists.",
      analogy: "A switchboard that refuses to connect calls to numbers on a blacklist.",
      connects: { from: ["network-firewall"], to: ["route53"] },
      config: { format: "yaml", title: "Block known malware domains (CloudFormation excerpt)",
        value: { BlockMalware: { Type: "AWS::Route53Resolver::FirewallRuleGroup", Properties: { FirewallRules: [
          { Priority: 10, FirewallDomainListId: "rslvr-fdl-EXAMPLE (AWSManagedDomainsMalwareDomainList)", Action: "BLOCK", BlockResponse: "NXDOMAIN" },
          { Priority: 20, FirewallDomainListId: "!Ref AllowedSaaS", Action: "ALLOW" }] } } } },
      gotchas: [
        "It only filters lookups that go through the VPC resolver. Code that uses its own DNS server or DNS over HTTPS bypasses it, so block outbound port 53 and known DoH endpoints elsewhere.",
        "A strict allow list breaks things quietly: a blocked dependency shows up as NXDOMAIN or \"getaddrinfo ENOTFOUND\" errors, not as a firewall message.",
        "It does not stop connections to raw IP addresses; combine it with Network Firewall or egress rules."
      ],
      gcp: { name: "Cloud DNS response policies", note: "Response policies block or rewrite names per network; Google also offers managed DNS threat detection." },
      resources: ["AWS::Route53Resolver::FirewallRuleGroup", "AWS::Route53Resolver::FirewallDomainList"],
      review: ["DNS Firewall's advanced protections (for example DNS tunnelling detection) and Google Cloud's DNS threat detection product names change; check current documentation."]
    },
    "k8s-network-policy": {
      id: "k8s-network-policy", tab: "infra", layer: "private-access", kind: "pattern", inPath: false, pathNote: "pod-to-pod allow lists",
      appliesWhen: { compute: ["eks"] },
      name: "Kubernetes NetworkPolicy", short: "NetworkPolicy", icon: "🕸️",
      plainEnglish: "Firewall rules between pods inside a Kubernetes cluster: which pods may talk to which, on which ports, chosen by labels rather than IP addresses.",
      whyItExists: "By default every pod can reach every other pod. If one is compromised, it can probe the whole cluster. NetworkPolicies turn that into allow lists, so the payments pods accept connections only from the checkout pods.",
      analogy: "Interior doors with badge readers, so getting into the building does not open every office.",
      connects: { from: ["eks"], to: ["sg-app"] },
      config: { format: "yaml", title: "Only checkout may call payments on 8080",
        value: { apiVersion: "networking.k8s.io/v1", kind: "NetworkPolicy",
          metadata: { name: "payments-ingress", namespace: "payments" },
          spec: { podSelector: { matchLabels: { app: "payments" } }, policyTypes: ["Ingress"],
            ingress: [{ from: [{ namespaceSelector: { matchLabels: { "kubernetes.io/metadata.name": "checkout" } } }], ports: [{ protocol: "TCP", port: 8080 }] }] } } },
      gotchas: [
        "Policies only work if the network plugin enforces them (the Amazon VPC CNI with network policy enabled, Calico or Cilium). Otherwise they are accepted and silently ignored.",
        "Once any policy selects a pod, everything not allowed is denied, including DNS. Forget to allow port 53 to CoreDNS and every lookup fails with timeouts.",
        "Rules match labels, so a pod that can set its own labels can sometimes grant itself access; control who can label pods."
      ],
      gcp: { name: "GKE network policy (Dataplane V2)", note: "GKE Dataplane V2 is built on Cilium and enforces NetworkPolicy natively." }
    },

    // ---------------- Kafka ----------------
    msk: {
      id: "msk", tab: "infra", layer: "async", kind: "component", inPath: false, pathNote: "async: off the request path",
      name: "Amazon MSK (Apache Kafka)", short: "MSK (Kafka)", icon: "🪵",
      plainEnglish: "A managed Apache Kafka cluster: an append-only log of events split into partitions. Producers write events, and any number of consumer groups read them at their own pace, as often as they like.",
      whyItExists: "Kafka is the most widely used event streaming platform. Unlike a queue, reading does not delete: events stay for the retention period, so new services can replay history, and each consumer group keeps its own position. Ordering is guaranteed within a partition, chosen by the event key.",
      analogy: "A newspaper archive: every edition is kept on the shelf, and each reader keeps a bookmark at their own page.",
      connects: { from: ["ecs-fargate", "eks", "lambda"], to: ["lambda", "ecs-fargate", "eks", "s3", "dlq"] },
      config: { format: "code", lang: "text", title: "Topic settings that matter",
        value: "topic: orders          partitions: 12   replication.factor: 3   min.insync.replicas: 2\nproducer: acks=all, enable.idempotence=true   key = orderId (same order -> same partition -> in order)\nconsumer group: billing   (each partition read by one consumer in the group)\nconsumer group: analytics (reads the same events independently)\nretention.ms: 7 days   or cleanup.policy=compact to keep the latest event per key" },
      gotchas: [
        "Parallelism is capped by partitions: a group with more consumers than partitions leaves the extras idle. Adding partitions later remaps keys, which breaks per-key ordering for a while.",
        "There is no built-in dead-letter queue. A poison event blocks its partition until your consumer skips it to a retry or dead-letter topic you build (Lambda can use an on-failure destination).",
        "With acks=1 or min.insync.replicas=1, a broker failure can lose acknowledged events; producers see NotEnoughReplicasException when too few replicas are in sync under the safer settings.",
        "Consumer lag is the metric to watch: a growing lag means consumers are falling behind and will lose events when retention expires."
      ],
      gcp: { name: "Google Cloud Managed Service for Apache Kafka", note: "A managed Kafka service; Pub/Sub is the serverless alternative without partitions to manage." },
      resources: ["AWS::MSK::Cluster", "AWS::MSK::ServerlessCluster"],
      option: {
        summary: "A replayable, partitioned event log with independent consumer groups.",
        pros: ["Replay history for new consumers", "Many groups read the same events", "Huge ecosystem (Connect, Streams, schema registry)"],
        cons: ["Partitions and brokers to size", "No built-in dead-letter queue", "More to operate than SQS or Kinesis"],
        bestFor: "Event-driven platforms where many teams consume the same events, change data capture, and streaming pipelines."
      },
      extras: {
        retry: { maxAttempts: 3, visibilityTimeoutS: null, label: "Kafka keeps the event; your consumer retries it (3 times here), then publishes it to a dead-letter topic and commits the offset so the partition moves on." },
        kafka: { partitions: 6, keys: ["user-1", "user-2", "user-3", "user-4", "user-5", "user-6", "user-7", "user-8"] }
      },
      review: ["Lambda event source mapping options for MSK (on-failure destinations, provisioned mode) have changed recently; check current documentation."]
    }
  });
})(window.CATALOG);
