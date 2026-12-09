/* Content: network boundary, load balancing and API entry, middle layer. */
(function (C) {
  "use strict";
  C.addNodes({
    vpc: {
      id: "vpc", tab: "infra", layer: "network", kind: "component",
      name: "Virtual Private Cloud (VPC)", short: "VPC", icon: "🏰",
      plainEnglish: "Your own private network inside AWS, with an address range you choose. Servers, load balancers and databases you launch into it can talk to each other, and only reach the internet where you allow it.",
      whyItExists: "Without a boundary, every resource would sit on a shared network. A VPC gives you your own IP address space, routing and traffic filters, so you decide what is reachable from the internet and what stays private.",
      analogy: "A gated office campus with its own street map: you decide which buildings face the public road and which sit in the back with no door to it.",
      connects: { from: ["cloudfront", "route53"], to: ["subnets-az", "igw", "nat-gateway", "nacl-public", "sg-lb"] },
      config: {
        format: "yaml", title: "A VPC with DNS support (CloudFormation excerpt)",
        value: {
          AppVpc: { Type: "AWS::EC2::VPC", Properties: {
            CidrBlock: "10.0.0.0/16", EnableDnsSupport: true, EnableDnsHostnames: true,
            Tags: [{ Key: "Name", Value: "app-vpc" }] } }
        }
      },
      gotchas: [
        "The address range cannot overlap any network you later want to connect (another VPC through peering, or your office through VPN). Plan the /16 before you create it, because moving later means rebuilding.",
        "A subnet must live in one Availability Zone and its range cannot be resized. Leave unallocated space in the /16 for new subnets.",
        "Services that live outside your VPC (S3, DynamoDB, API Gateway, SQS) are reached over public endpoints unless you add VPC endpoints. From a private subnet with no NAT or endpoint, calls to them hang and fail with connect timeouts.",
        "A VPC has a default quota of 5 per Region, which can be raised on request."
      ],
      gcp: { name: "VPC network", note: "A GCP VPC network is global and its subnets are regional; an AWS VPC lives in one Region and its subnets live in one Availability Zone." },
      resources: ["AWS::EC2::VPC", "AWS::EC2::Subnet", "AWS::EC2::RouteTable"],
      extras: {
        cidr: "10.0.0.0/16",
        blocks: [
          { cidr: "10.0.0.0/24", tier: "public", az: "a" },
          { cidr: "10.0.1.0/24", tier: "public", az: "b" },
          { cidr: "10.0.10.0/24", tier: "private-app", az: "a" },
          { cidr: "10.0.11.0/24", tier: "private-app", az: "b" },
          { cidr: "10.0.20.0/24", tier: "private-data", az: "a" },
          { cidr: "10.0.21.0/24", tier: "private-data", az: "b" }
        ]
      },
    },

    "subnets-az": {
      id: "subnets-az", tab: "infra", layer: "network", kind: "component",
      name: "Subnets across two Availability Zones", short: "Subnets / AZs", icon: "🗺️",
      plainEnglish: "Slices of your private network, each placed in one of two physically separate data centers (Availability Zones). A subnet is public if it has a route to the internet through an Internet Gateway, and private if it does not.",
      whyItExists: "Splitting the network into tiers lets you expose only the load balancer to the internet and keep apps and databases private. Spreading each tier across two Availability Zones means losing one data center does not take the app down.",
      analogy: "A shopping center with a front hall that opens onto the street (public), back offices with no street door (private app) and a locked records room (private data), duplicated in two separate buildings.",
      connects: { from: ["vpc"], to: ["igw", "nat-gateway", "nacl-public", "nacl-private", "sg-lb", "sg-app", "sg-data"] },
      config: {
        format: "yaml", title: "A public subnet and its route to the internet (CloudFormation excerpt)",
        value: {
          PublicSubnetA: { Type: "AWS::EC2::Subnet", Properties: {
            VpcId: "!Ref AppVpc", CidrBlock: "10.0.0.0/24",
            AvailabilityZone: "!Select [0, !GetAZs '']", MapPublicIpOnLaunch: false } },
          PublicRoute: { Type: "AWS::EC2::Route", Properties: {
            RouteTableId: "!Ref PublicRouteTable",
            DestinationCidrBlock: "0.0.0.0/0", GatewayId: "!Ref InternetGateway" } },
          PublicAssoc: { Type: "AWS::EC2::SubnetRouteTableAssociation", Properties: {
            SubnetId: "!Ref PublicSubnetA", RouteTableId: "!Ref PublicRouteTable" } }
        }
      },
      gotchas: [
        "A subnet is public only because its route table has 0.0.0.0/0 pointing at an Internet Gateway. The name does not make it public, and a resource there also needs a public IP to be reachable.",
        "An Availability Zone is one or more data centers with independent power and networking, a few miles to tens of miles from the others in the Region. Each tier needs a subnet in at least two zones to survive losing one.",
        "Zone names like us-east-1a map to different physical zones in different accounts. Use zone IDs (use1-az1) when you need to match zones across accounts.",
        "Traffic between Availability Zones is billed per GB in each direction, so a chatty app spread across zones pays for it.",
        "Running out of addresses in a /24 stops new tasks or pods from starting with an error about insufficient IP addresses. AWS reserves 5 addresses in every subnet."
      ],
      gcp: { name: "Subnets (regional) and zones", note: "A GCP subnet spans every zone in its Region, so you do not need one subnet per zone; AWS requires one per Availability Zone." },
      resources: ["AWS::EC2::Subnet", "AWS::EC2::RouteTable", "AWS::EC2::SubnetRouteTableAssociation"]
    },

    igw: {
      id: "igw", tab: "infra", layer: "network", kind: "component",
      name: "Internet Gateway", short: "IGW", icon: "🚪",
      plainEnglish: "The door between your private network and the public internet. Traffic from the internet enters your public subnets through it, and replies leave the same way.",
      whyItExists: "A VPC has no connection to the internet until you attach a gateway and add a route to it. The Internet Gateway translates between a resource's public IP address and its private one, so the load balancer can be reached from outside.",
      analogy: "The main gate of the campus: the guard does not read your mail or check your ID, he only lets traffic through between the street and the buildings that are allowed to face it.",
      connects: { from: ["cloudfront", "waf", "shield", "client-mobile", "client-spa", "client-partner"], to: ["nacl-public"] },
      config: {
        format: "yaml", title: "Attach a gateway and route public subnets to it (CloudFormation excerpt)",
        value: {
          InternetGateway: { Type: "AWS::EC2::InternetGateway" },
          GatewayAttachment: { Type: "AWS::EC2::VPCGatewayAttachment", Properties: {
            VpcId: "!Ref AppVpc", InternetGatewayId: "!Ref InternetGateway" } },
          DefaultPublicRoute: { Type: "AWS::EC2::Route", Properties: {
            RouteTableId: "!Ref PublicRouteTable",
            DestinationCidrBlock: "0.0.0.0/0", GatewayId: "!Ref InternetGateway" } }
        }
      },
      gotchas: [
        "The gateway is horizontally scaled and highly available, and has no bandwidth limit you manage. It is not a bottleneck and you do not pay for it, only for the public IPv4 addresses and data transfer.",
        "Having an Internet Gateway is not enough: the route table needs 0.0.0.0/0 to the gateway, and the resource needs a public or Elastic IP. Without either, connections from the internet time out.",
        "One VPC has at most one Internet Gateway attached.",
        "Private subnets must not route 0.0.0.0/0 to it. They use a NAT Gateway for outbound-only access."
      ],
      gcp: { name: "Default internet gateway route", note: "GCP has no gateway resource to create: a route to the default internet gateway exists in every VPC network, and external IPs on instances decide who is reachable." },
      resources: ["AWS::EC2::InternetGateway", "AWS::EC2::VPCGatewayAttachment", "AWS::EC2::Route"]
    },

    "nat-gateway": {
      id: "nat-gateway", tab: "infra", layer: "network", kind: "component", inPath: false,
      pathNote: "outbound only: private subnets to the internet",
      name: "NAT Gateway", short: "NAT GW", icon: "↗️",
      plainEnglish: "Lets servers in private subnets start connections to the internet, for example to call a payment API, without letting anything on the internet start a connection to them.",
      whyItExists: "Private app servers still need to download packages and call third-party APIs. A NAT Gateway sits in a public subnet and makes those outbound calls on their behalf using its own public address; replies come back through it, but unsolicited inbound traffic is dropped.",
      analogy: "A company receptionist who places outside phone calls for staff: the other party only ever sees the reception number, and callers cannot dial straight through to a desk.",
      connects: { from: ["sg-app", "subnets-az"], to: ["igw"] },
      config: {
        format: "yaml", title: "One NAT Gateway per AZ with a private route (CloudFormation excerpt)",
        value: {
          NatEipA: { Type: "AWS::EC2::EIP", Properties: { Domain: "vpc" } },
          NatGatewayA: { Type: "AWS::EC2::NatGateway", Properties: {
            AllocationId: "!GetAtt NatEipA.AllocationId", SubnetId: "!Ref PublicSubnetA" } },
          PrivateRouteA: { Type: "AWS::EC2::Route", Properties: {
            RouteTableId: "!Ref PrivateRouteTableA",
            DestinationCidrBlock: "0.0.0.0/0", NatGatewayId: "!Ref NatGatewayA" } }
        }
      },
      gotchas: [
        "A zonal NAT Gateway lives in one Availability Zone: create one per zone and point each private route table at its own, or losing the zone cuts outbound access for the other zone's subnets and calls fail with connect timeouts. A regional NAT Gateway (availability mode regional) spans the zones for you.",
        "It is billed per hour and per GB processed. Traffic to S3 or DynamoDB through NAT is a common surprise bill: use free gateway VPC endpoints for those instead.",
        "It must sit in a public subnet with a route to the Internet Gateway. Placed in a private subnet, outbound calls never leave.",
        "It handles up to 55,000 simultaneous connections to each unique destination. Beyond that you see ErrorPortAllocation and dropped connections."
      ],
      gcp: { name: "Cloud NAT", note: "Cloud NAT is regional and software-defined. AWS now offers a similar regional NAT Gateway mode, while zonal NAT Gateways still need one per zone." },
      resources: ["AWS::EC2::NatGateway", "AWS::EC2::EIP", "AWS::EC2::Route"],
    },

    "nacl-public": {
      id: "nacl-public", tab: "infra", layer: "network", kind: "wall",
      name: "Network ACL (public subnets)", short: "NACL public", icon: "🧱",
      plainEnglish: "A checklist of allowed and blocked traffic at the edge of the public subnets. Every packet entering or leaving them is checked against numbered rules, lowest number first, in both directions.",
      whyItExists: "It is a coarse subnet-wide fence around the load balancer's subnets. It lets only web traffic in and can block an abusive IP range for everything in the subnet at once, before it reaches any security group.",
      analogy: "A guard at the street entrance of the campus who checks a printed list when you arrive and again when you leave, and forgets you the moment you pass.",
      connects: { from: ["igw"], to: ["sg-lb"] },
      config: {
        format: "yaml", title: "Allow HTTPS in and ephemeral replies out (CloudFormation excerpt)",
        value: {
          AllowHttpsIn: { Type: "AWS::EC2::NetworkAclEntry", Properties: {
            NetworkAclId: "!Ref PublicNacl", RuleNumber: 100, Egress: false,
            Protocol: 6, RuleAction: "allow", CidrBlock: "0.0.0.0/0", PortRange: { From: 443, To: 443 } } },
          AllowRepliesOut: { Type: "AWS::EC2::NetworkAclEntry", Properties: {
            NetworkAclId: "!Ref PublicNacl", RuleNumber: 100, Egress: true,
            Protocol: 6, RuleAction: "allow", CidrBlock: "0.0.0.0/0", PortRange: { From: 1024, To: 65535 } } }
        }
      },
      gotchas: [
        "NACLs are stateless: replies to clients leave on ephemeral ports (1024-65535) and need their own egress rule. Without it, clients see connection timeouts, or a 504 from CloudFront.",
        "Rules are evaluated in number order and the first match wins, so a deny at rule 50 hides an allow at rule 100.",
        "Traffic from your app to the NAT Gateway and replies from the internet also cross this NACL, so it needs rules for them too, or outbound calls from private subnets fail.",
        "The default NACL allows everything, but a custom NACL denies everything until you add rules."
      ],
      gcp: { name: "VPC firewall rules, public tier (deny rules)", note: "GCP has no subnet-level stateless ACL; its firewall rules are stateful and apply to the whole VPC network, targeted by tags or service accounts." },
      resources: ["AWS::EC2::NetworkAcl", "AWS::EC2::NetworkAclEntry", "AWS::EC2::SubnetNetworkAclAssociation"],
      extras: {
        stateful: false,
        rules: {
          ingress: [
            { rule: "100", proto: "TCP", port: "443", peer: "0.0.0.0/0 (clients and CloudFront)", action: "allow" },
            { rule: "110", proto: "TCP", port: "80", peer: "0.0.0.0/0 (redirect to HTTPS)", action: "allow" },
            { rule: "120", proto: "TCP", port: "1024-65535", peer: "0.0.0.0/0 (replies to outbound calls via NAT)", action: "allow" },
            { rule: "130", proto: "TCP", port: "443", peer: "10.0.10.0/23 (private app subnets calling out via NAT)", action: "allow" },
            { rule: "*", proto: "all", port: "all", peer: "0.0.0.0/0", action: "deny" }
          ],
          egress: [
            { rule: "100", proto: "TCP", port: "1024-65535", peer: "0.0.0.0/0 (replies to clients)", action: "allow" },
            { rule: "110", proto: "TCP", port: "8080", peer: "10.0.10.0/23 (app subnets behind the load balancer)", action: "allow" },
            { rule: "120", proto: "TCP", port: "443", peer: "0.0.0.0/0 (outbound calls from NAT)", action: "allow" },
            { rule: "*", proto: "all", port: "all", peer: "0.0.0.0/0", action: "deny" }
          ]
        }
      }
    },

    "sg-lb": {
      id: "sg-lb", tab: "infra", layer: "network", kind: "wall",
      name: "Security group (load balancer)", short: "SG (LB)", icon: "🛡️",
      plainEnglish: "A firewall attached to the load balancer itself. It lists which sources may connect and on which ports, and anything not listed is dropped.",
      whyItExists: "It decides who can open a connection to the load balancer, and where the load balancer may connect to. Because the app's security group names this one as its only allowed source, nothing else can reach your app servers directly.",
      analogy: "A guest list at the front desk of one building: only people on the list get in, and anyone who came in is let back out without being checked again.",
      connects: { from: ["nacl-public"], to: ["alb", "nlb"] },
      config: {
        format: "yaml", title: "Load balancer security group (CloudFormation excerpt)",
        value: {
          LbSecurityGroup: { Type: "AWS::EC2::SecurityGroup", Properties: {
            GroupDescription: "Load balancer", VpcId: "!Ref AppVpc",
            SecurityGroupIngress: [
              { IpProtocol: "tcp", FromPort: 443, ToPort: 443, CidrIp: "0.0.0.0/0" }
            ],
            SecurityGroupEgress: [
              { IpProtocol: "tcp", FromPort: 8080, ToPort: 8080, DestinationSecurityGroupId: "!Ref AppSecurityGroup" }
            ] } }
        }
      },
      gotchas: [
        "Security groups are stateful: a reply to an allowed connection is let through automatically, in both directions, with no matching rule needed.",
        "Security groups only allow, never deny. To block one IP address you need a NACL or WAF rule.",
        "When CloudFront is the only front door, allow the CloudFront managed prefix list com.amazonaws.global.cloudfront.origin-facing instead of 0.0.0.0/0, so people cannot skip your edge protections by calling the load balancer directly. An open 0.0.0.0/0 rule defeats that.",
        "A Network Load Balancer supports security groups since 2023. One created without a security group can never have one added (recreate it), and clients' source addresses are then judged only by the targets' rules.",
        "If the egress rule to the app is missing or wrong, health checks fail and requests time out at the target, which the ALB reports as 504 Gateway Timeout (or 503 once every task has been deregistered)."
      ],
      gcp: { name: "VPC firewall rules, load balancer (by target tag)", note: "GCP firewall rules also apply to the whole VPC network and can deny; they attach to instances through network tags or service accounts rather than to a load balancer resource." },
      resources: ["AWS::EC2::SecurityGroup", "AWS::EC2::SecurityGroupIngress", "AWS::EC2::SecurityGroupEgress"],
      extras: {
        stateful: true,
        rules: {
          ingress: [
            { rule: "1", proto: "TCP", port: "443", peer: "0.0.0.0/0 (or the CloudFront origin-facing prefix list)", action: "allow" }
          ],
          egress: [
            { rule: "1", proto: "TCP", port: "8080", peer: "sg-app (app security group)", action: "allow" }
          ]
        }
      },
    },

    "sg-app": {
      id: "sg-app", tab: "infra", layer: "network", kind: "wall",
      name: "Security group (app tier)", short: "SG (app)", icon: "🛡️",
      plainEnglish: "A firewall attached to your app's containers or servers. It lets in only the load balancer on the app port, and lets the app call out to the data tier and to HTTPS services.",
      whyItExists: "It makes the load balancer the only way in. Even if someone finds a private IP address inside your VPC, the app refuses connections that do not come from the load balancer's security group.",
      analogy: "A door in the back offices that opens only for someone carrying a badge from the front desk, and lets staff go out to the records room or the street.",
      connects: { from: ["nacl-private", "sg-lb", "alb", "nlb"], to: ["graphql-gateway", "bff", "ecs-fargate", "eks", "sg-data", "nat-gateway"] },
      config: {
        format: "yaml", title: "App security group (CloudFormation excerpt)",
        value: {
          AppSecurityGroup: { Type: "AWS::EC2::SecurityGroup", Properties: {
            GroupDescription: "App tier", VpcId: "!Ref AppVpc",
            SecurityGroupIngress: [
              { IpProtocol: "tcp", FromPort: 8080, ToPort: 8080, SourceSecurityGroupId: "!Ref LbSecurityGroup" }
            ],
            SecurityGroupEgress: [
              { IpProtocol: "tcp", FromPort: 5432, ToPort: 5432, DestinationSecurityGroupId: "!Ref DataSecurityGroup" },
              { IpProtocol: "tcp", FromPort: 6379, ToPort: 6379, DestinationSecurityGroupId: "!Ref DataSecurityGroup" },
              { IpProtocol: "tcp", FromPort: 443, ToPort: 443, CidrIp: "0.0.0.0/0" }
            ] } }
        }
      },
      gotchas: [
        "Referencing another security group as the source means every resource in it is allowed, and the rule keeps working as addresses change. It is better than hard-coding subnet ranges.",
        "A wrong port or source here makes the load balancer's health checks fail and requests time out at the target: the ALB reports 504 Gateway Timeout (or 503 once every task has been deregistered).",
        "Egress to 0.0.0.0/0 on 443 goes out through the NAT Gateway. Missing it makes calls to third-party APIs and AWS public endpoints time out.",
        "Security groups are stateful, so you do not add a rule for replies to the load balancer."
      ],
      gcp: { name: "VPC firewall rules, app tier (by service account)", note: "GCP firewall rules can reference a service account as source or target, which is the closest match to naming a security group as the source." },
      resources: ["AWS::EC2::SecurityGroup", "AWS::EC2::SecurityGroupIngress", "AWS::EC2::SecurityGroupEgress"],
      extras: {
        stateful: true,
        rules: {
          ingress: [
            { rule: "1", proto: "TCP", port: "8080", peer: "sg-lb (load balancer security group)", action: "allow" }
          ],
          egress: [
            { rule: "1", proto: "TCP", port: "5432", peer: "sg-data (data security group)", action: "allow" },
            { rule: "2", proto: "TCP", port: "6379", peer: "sg-data (data security group)", action: "allow" },
            { rule: "3", proto: "TCP", port: "443", peer: "0.0.0.0/0 (outbound via NAT)", action: "allow" }
          ]
        }
      }
    },

    "sg-data": {
      id: "sg-data", tab: "infra", layer: "network", kind: "wall",
      name: "Security group (data tier: cache and database)", short: "SG (data)", icon: "🛡️",
      plainEnglish: "A firewall around your database and cache. It accepts connections on the database and cache ports only from the app's security group, and from nowhere else.",
      whyItExists: "Your data is the most valuable thing you hold. Allowing only the app tier to connect means a mistake elsewhere, or an attacker who gets into another subnet, still cannot open a database connection.",
      analogy: "The records room has one door and a list with one name on it: the back-office staff badge.",
      connects: { from: ["sg-app", "ecs-fargate", "eks", "lambda"], to: ["elasticache-valkey", "aurora-postgres"] },
      config: {
        format: "yaml", title: "Data tier security group (CloudFormation excerpt)",
        value: {
          DataSecurityGroup: { Type: "AWS::EC2::SecurityGroup", Properties: {
            GroupDescription: "Cache and database", VpcId: "!Ref AppVpc",
            SecurityGroupIngress: [
              { IpProtocol: "tcp", FromPort: 5432, ToPort: 5432, SourceSecurityGroupId: "!Ref AppSecurityGroup" },
              { IpProtocol: "tcp", FromPort: 6379, ToPort: 6379, SourceSecurityGroupId: "!Ref AppSecurityGroup" }
            ] } }
        }
      },
      gotchas: [
        "The data tier needs no outbound rule for replies. Security groups are stateful, so the answer to an allowed query leaves automatically.",
        "DynamoDB is not in your VPC and has no security group. Apps reach it over AWS's network, ideally through a free gateway VPC endpoint, and access is controlled with IAM. With DynamoDB and no cache, the animation skips this wall.",
        "Connection errors such as 'connection timed out' to port 5432 or 6379 usually mean the source security group is missing here, not that the database is down. Other engines need their own port: DocumentDB 27017, DAX 8111 (9111 with TLS).",
        "A Memcached cache listens on 11211, so its port needs its own ingress rule; Valkey and Redis use 6379.",
        "Never open 5432 or 6379 to 0.0.0.0/0. Keep the database and cache in private subnets with no public IP."
      ],
      gcp: { name: "VPC firewall rules, data tier (with private IP)", note: "Cloud SQL and Memorystore use private IP inside your VPC; access control is a firewall rule on the VPC network plus IAM, not a security group on the database." },
      resources: ["AWS::EC2::SecurityGroup", "AWS::EC2::SecurityGroupIngress"],
      extras: {
        stateful: true,
        rules: {
          ingress: [
            { rule: "1", proto: "TCP", port: "5432", peer: "sg-app (app security group)", action: "allow" },
            { rule: "2", proto: "TCP", port: "6379", peer: "sg-app (app security group)", action: "allow" }
          ],
          egress: [
          { rule: "default", proto: "all", port: "all", peer: "default allow-all egress (not needed for replies: the group is stateful)", action: "allow" }
        ]
        }
      }
    },

    nlb: {
      id: "nlb", tab: "infra", layer: "load-balancing", kind: "component",
      name: "Network Load Balancer", short: "NLB", icon: "🔀",
      plainEnglish: "A very fast traffic director that forwards raw network connections (TCP, UDP or TLS) to healthy copies of your app, without reading the HTTP inside them. It can have a fixed IP address in each zone.",
      whyItExists: "Some traffic is not plain web requests: game servers, databases, custom protocols, or partners who must allow-list fixed IP addresses. An NLB handles millions of connections with very low latency and passes the client's IP address to your app.",
      analogy: "A railway switch that sends each train down the right track without opening the carriages to look at the passengers.",
      connects: { from: ["cloudfront", "sg-lb", "igw", "nacl-public"], to: ["nacl-private", "sg-app", "graphql-gateway", "bff", "ecs-fargate", "eks"] },
      config: {
        format: "yaml", title: "TLS listener forwarding to IP targets (CloudFormation excerpt)",
        value: {
          Nlb: { Type: "AWS::ElasticLoadBalancingV2::LoadBalancer", Properties: {
            Type: "network", Scheme: "internet-facing",
            Subnets: ["!Ref PublicSubnetA", "!Ref PublicSubnetB"],
            SecurityGroups: ["!Ref LbSecurityGroup"] } },
          TlsListener: { Type: "AWS::ElasticLoadBalancingV2::Listener", Properties: {
            LoadBalancerArn: "!Ref Nlb", Protocol: "TLS", Port: 443,
            Certificates: [{ CertificateArn: "arn:aws:acm:us-east-1:123456789012:certificate/EXAMPLE" }],
            DefaultActions: [{ Type: "forward", TargetGroupArn: "!Ref AppTargets" }] } },
          AppTargets: { Type: "AWS::ElasticLoadBalancingV2::TargetGroup", Properties: {
            TargetType: "ip", Protocol: "TCP", Port: 8080, VpcId: "!Ref AppVpc" } }
        }
      },
      gotchas: [
        "An NLB works at layer 4, so it has no HTTP status codes. Failures show up as TCP resets or connection timeouts, which are harder to debug than a 502 or 504.",
        "It cannot route by path or host, and you cannot attach a WAF to it. Filtering has to happen in CloudFront in front, in your app, or with security groups.",
        "It cannot target Lambda functions. Use an ALB or API Gateway in front of Lambda.",
        "With client IP preservation on, the app sees the real client address. Targets registered by IP in some setups see the NLB's address instead, so check how your target group is configured before relying on it for allow-lists.",
        "Cross-zone load balancing is off by default for an NLB. With uneven targets per zone, one zone can be overloaded while another sits idle."
      ],
      gcp: { name: "Network Load Balancer (passthrough) / proxy Network Load Balancer", note: "Google offers both a passthrough (layer 4, keeps client IP) and a TCP/SSL proxy variant; AWS's NLB is closest to the passthrough kind." },
      resources: ["AWS::ElasticLoadBalancingV2::LoadBalancer", "AWS::ElasticLoadBalancingV2::Listener", "AWS::ElasticLoadBalancingV2::TargetGroup"],
      option: {
        summary: "Layer 4 (TCP, UDP, TLS) load balancer with static IPs and very high throughput.",
        pros: ["Static IP or Elastic IP per Availability Zone", "Very high throughput and low latency", "Preserves the client's IP address", "Handles TCP, UDP and TLS, not only HTTP"],
        cons: ["No HTTP routing or status codes", "Cannot attach WAF", "Cannot target Lambda", "Errors appear as resets and timeouts"],
        bestFor: "Non-HTTP protocols, partners who need fixed IPs, and extreme connection counts."
      }
    },

    "api-gateway": {
      id: "api-gateway", tab: "infra", layer: "load-balancing", kind: "component",
      name: "Amazon API Gateway", short: "API Gateway", icon: "🚧",
      plainEnglish: "A managed front door for your API. It receives HTTP requests, checks who is calling, limits how fast they can call, and passes the request to your code, which is often a Lambda function.",
      whyItExists: "Authentication, throttling, request validation and routing are the same for every API. API Gateway does them for you outside your network, scales automatically and charges per request, so small APIs need no servers or load balancers.",
      analogy: "A front office with a receptionist who checks ID, enforces visiting limits per guest and sends each visitor to the right department, without ever letting them see the back rooms.",
      connects: { from: ["cloudfront", "waf", "client-mobile", "client-spa", "client-partner", "iam"], to: ["lambda", "nlb", "alb", "bff", "graphql-gateway", "cloudwatch"] },
      config: {
        format: "yaml", title: "HTTP API with a JWT authorizer and a Lambda route (CloudFormation excerpt)",
        value: {
          HttpApi: { Type: "AWS::ApiGatewayV2::Api", Properties: { Name: "app-api", ProtocolType: "HTTP" } },
          JwtAuthorizer: { Type: "AWS::ApiGatewayV2::Authorizer", Properties: {
            ApiId: "!Ref HttpApi", AuthorizerType: "JWT", Name: "jwt",
            IdentitySource: ["$request.header.Authorization"],
            JwtConfiguration: { Audience: ["app-client-id"],
              Issuer: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_EXAMPLE" } } },
          ItemsRoute: { Type: "AWS::ApiGatewayV2::Route", Properties: {
            ApiId: "!Ref HttpApi", RouteKey: "GET /items", AuthorizationType: "JWT",
            AuthorizerId: "!Ref JwtAuthorizer", Target: "!Sub integrations/${ItemsIntegration}" } }
        }
      },
      gotchas: [
        "There are three kinds: REST APIs (most features: usage plans, API keys, request validation, caching), HTTP APIs (cheaper, faster, simpler) and WebSocket APIs (two-way connections). They are separate products with different limits.",
        "401 Unauthorized means the token is missing or invalid; 403 Forbidden means the caller is known but denied by the authorizer or a resource policy. 429 means a throttle limit was hit.",
        "Integration timeouts: REST APIs default to 29 seconds (raisable for Regional and private REST APIs); HTTP APIs allow at most 30 seconds. A slower backend returns 504 Gateway Timeout, so long jobs need an async design.",
        "502 Bad Gateway usually means a Lambda function returned a response in the wrong shape, or the backend closed the connection early.",
        "The payload limit is 10 MB. API Gateway lives outside your VPC: to reach private resources it needs a VPC link, which is why the animation skips the Internet Gateway, NACL and load balancer security group in this case."
      ],
      gcp: { name: "API Gateway / Apigee", note: "Google's API Gateway is a simpler service for Cloud Run, Cloud Functions and App Engine; Apigee is the full API management product with developer portals and monetization." },
      resources: ["AWS::ApiGatewayV2::Api", "AWS::ApiGatewayV2::Route", "AWS::ApiGatewayV2::Authorizer", "AWS::ApiGateway::RestApi", "AWS::ApiGateway::UsagePlan"],
      option: {
        summary: "Managed API front door with authorizers, throttling and pay-per-request pricing.",
        pros: ["Built-in JWT, Lambda and IAM authorizers", "Per-client throttling and usage plans (REST APIs)", "No servers to run and scales automatically", "Direct Lambda integration"],
        cons: ["Timeout limits of about 29 to 30 seconds unless you use REST response streaming", "Payload limited to 10 MB (streamed REST responses can be larger)", "Needs a VPC link (to an NLB, or directly to an ALB for REST APIs) to reach private resources", "Costs more than a load balancer at very high request volume"],
        bestFor: "Serverless APIs on Lambda, and public APIs that need keys, quotas or per-client limits."
      },

    },

    "eks-ingress-controller": {
      id: "eks-ingress-controller", tab: "infra", layer: "load-balancing", kind: "component", inPath: false,
      pathNote: "configures the ALB; not in the data path",
      name: "AWS Load Balancer Controller", short: "LB Controller", icon: "🎛️",
      appliesWhen: { compute: ["eks"], lb: ["alb"] },
      plainEnglish: "A program running in your Kubernetes cluster that watches your Ingress and Service definitions and creates the matching AWS load balancers for you. Requests never pass through it.",
      whyItExists: "In Kubernetes you describe the routing you want in YAML. The controller turns each Ingress into an ALB with listeners, rules and target groups, and keeps pod addresses in the target group up to date as pods start and stop.",
      analogy: "A site manager who reads the floor plan and builds the front desk and signage to match, then steps aside and lets visitors walk in on their own.",
      connects: { from: ["eks", "iam"], to: ["alb", "nlb"] },
      config: {
        format: "yaml", title: "Ingress that creates an internet-facing ALB (Kubernetes)",
        value: {
          apiVersion: "networking.k8s.io/v1", kind: "Ingress",
          metadata: { name: "web", annotations: {
            "alb.ingress.kubernetes.io/scheme": "internet-facing",
            "alb.ingress.kubernetes.io/target-type": "ip",
            "alb.ingress.kubernetes.io/listen-ports": "[{\"HTTPS\":443}]",
            "alb.ingress.kubernetes.io/certificate-arn": "arn:aws:acm:us-east-1:123456789012:certificate/EXAMPLE",
            "alb.ingress.kubernetes.io/healthcheck-path": "/healthz" } },
          spec: { ingressClassName: "alb", rules: [{ http: { paths: [{
            path: "/", pathType: "Prefix",
            backend: { service: { name: "web", port: { number: 8080 } } } }] } }] }
        }
      },
      gotchas: [
        "With target-type ip, the ALB sends traffic straight to pod IPs, skipping node ports. Pod security groups and subnet IP space then matter, and running out of pod IPs stops new pods from starting.",
        "If the ALB returns 503 Service Unavailable, the target group has no registered pods (the controller removes pods that fail readiness): check the readiness probe and the healthcheck-path annotation.",
        "The controller needs IAM permissions (usually through IAM roles for service accounts or EKS Pod Identity). Without them, the Ingress never gets an address and sits with an empty ADDRESS column.",
        "Delete the Ingress, not the ALB in the console. The controller owns the load balancer and recreates or removes it to match the cluster."
      ],
      gcp: { name: "GKE Ingress / Gateway API controller", note: "GKE has a built-in controller that creates Google Cloud load balancers from Ingress and Gateway resources; on EKS you install the AWS controller yourself." },
      resources: ["AWS::IAM::Role", "AWS::ElasticLoadBalancingV2::LoadBalancer"]
    },

    "graphql-gateway": {
      id: "graphql-gateway", tab: "infra", layer: "middle", kind: "component",
      name: "GraphQL gateway", short: "GraphQL", icon: "🕸️",
      plainEnglish: "One web address where a client sends a query naming exactly the fields it wants, and gets back just those fields, even when they come from several services.",
      whyItExists: "With plain REST, a screen often needs several calls and gets more data than it uses. A GraphQL server runs a function (a resolver) for each field and assembles one response, so the client makes one round trip and the backend teams can evolve fields independently.",
      analogy: "Ordering from a menu where you tick the exact items you want, and the kitchen brings them all on one tray, rather than visiting each stall yourself.",
      connects: { from: ["alb", "nlb", "api-gateway", "sg-app"], to: ["dataloader", "ecs-fargate", "eks", "lambda"] },
      config: {
        format: "code", lang: "ts", title: "A schema and resolver (Apollo Server, Node.js)",
        value: "const typeDefs = `#graphql\n  type Author { id: ID!, name: String! }\n  type Post { id: ID!, title: String!, author: Author! }\n  type Query { posts(limit: Int = 4): [Post!]! }\n`;\n\nconst resolvers = {\n  Query: { posts: (_p, { limit }, ctx) => ctx.db.posts.latest(limit) },\n  Post: { author: (post, _args, ctx) => ctx.loaders.user.load(post.authorId) }\n};"
      },
      gotchas: [
        "A GraphQL request that partly fails still returns 200 OK, with the problems listed in an errors array next to the partial data. Monitoring that only counts HTTP 5xx will miss it.",
        "Without limits, one client can send a deeply nested query that costs the backend dearly. Set maximum query depth, complexity limits and timeouts, and consider persisted queries.",
        "Every request is a POST to one URL, so CDN and HTTP caching work poorly. Cache at the resolver or with persisted queries via GET instead.",
        "Resolvers that fetch per item create the N+1 problem: 50 posts can mean 51 database queries. Use DataLoader to batch them.",
        "Invalid queries usually return 400 Bad Request. Authentication failures should return 401 before any resolver runs."
      ],
      gcp: { name: "Apollo Router on GKE / Cloud Run (or Apigee)", note: "Google has no general-purpose managed GraphQL gateway like AppSync (Firebase Data Connect offers GraphQL over Cloud SQL); teams usually run Apollo or similar. On AWS, AppSync is the managed option, and Apollo Federation can stitch several subgraphs behind one endpoint on either cloud." },
      option: {
        summary: "One query endpoint where clients ask for exactly the fields they need.",
        pros: ["One round trip for a whole screen", "No over-fetching or under-fetching", "Typed schema that doubles as documentation", "Federation can combine services behind one endpoint"],
        cons: ["Partial failures return 200 with an errors array", "HTTP caching is harder than REST", "Needs depth and cost limits against expensive queries", "N+1 queries unless you batch with DataLoader"],
        bestFor: "Many client types with different data needs, or many backend services behind one API."
      }
    },

    bff: {
      id: "bff", tab: "infra", layer: "middle", kind: "component",
      name: "Backend for Frontend (BFF)", short: "BFF", icon: "🧩",
      plainEnglish: "A small server built for one kind of client, such as the mobile app or the website. It calls the backend services for the screen, combines their answers and returns exactly what that client needs.",
      whyItExists: "Mobile and web screens need different data and different payload sizes, and one general API ends up serving neither well. A BFF owned by the client team aggregates calls and shapes responses, so the client stays simple and backend services stay general.",
      analogy: "A personal assistant for each department who gathers the paperwork from several offices and hands you one tidy folder in the format you prefer.",
      connects: { from: ["alb", "nlb", "api-gateway", "sg-app"], to: ["dataloader", "ecs-fargate", "eks", "lambda"] },
      config: {
        format: "code", lang: "ts", title: "A mobile BFF endpoint combining two calls (Express, Node.js)",
        value: "app.get(\"/mobile/home\", async (req, res) => {\n  const [profile, orders] = await Promise.all([\n    users.get(req.user.id),                 // service call 1\n    orders.recent(req.user.id, { limit: 3 }) // service call 2\n  ]);\n  // Return only what the small mobile screen shows\n  res.json({ name: profile.displayName, recent: orders.map(o => ({ id: o.id, total: o.total })) });\n});"
      },
      gotchas: [
        "If one of the downstream calls fails, decide what the BFF returns: a partial page, a cached copy or an error. Returning 500 for every upstream hiccup makes the app feel flaky.",
        "Aggregated calls add up: a slow service makes the whole screen slow, and a BFF behind API Gateway hits the 29–30 s integration timeout, or behind an ALB the idle timeout (60 s by default), returning 504. Set short timeouts on each call.",
        "Each client type gets its own BFF, so shared logic can be copied around. Keep business rules in the services and keep the BFF to shaping and aggregation.",
        "The BFF is a new service to deploy, monitor and secure. It must still verify the user's token, not trust the client."
      ],
      gcp: { name: "Backend for Frontend (BFF) on Cloud Run or GKE", note: "The BFF is an ordinary service; on GCP it usually runs on Cloud Run behind a Cloud Load Balancer or API Gateway." },
      option: {
        summary: "A small API per client type that aggregates calls and shapes responses.",
        pros: ["Responses fit each client's screen", "Fewer round trips from slow mobile networks", "Owned by the client team, so it changes with the UI", "Simple to build compared with a GraphQL setup"],
        cons: ["One more service per client type to run", "Logic can be duplicated between BFFs", "Adds a hop and its own failure modes"],
        bestFor: "A few distinct clients (mobile, web) that need different views of the same services."
      }
    },

    "direct-to-service": {
      id: "direct-to-service", tab: "infra", layer: "middle", kind: "pattern", none: true,
      name: "Direct to service (no middle layer)", short: "Direct", icon: "➡️",
      plainEnglish: "The client's requests go through the load balancer straight to your service, with no extra layer in between to combine or reshape data.",
      whyItExists: "Every extra layer adds latency, cost and something to maintain. If one service already returns what each client needs, a middle layer solves a problem you do not have.",
      analogy: "Walking up to the right counter yourself instead of going through a personal assistant.",
      connects: { from: ["alb", "nlb", "api-gateway", "sg-app"], to: ["ecs-fargate", "eks", "lambda"] },
      config: {
        format: "yaml", title: "Load balancer rule sending a path straight to a service (CloudFormation excerpt)",
        value: {
          OrdersRule: { Type: "AWS::ElasticLoadBalancingV2::ListenerRule", Properties: {
            ListenerArn: "!Ref HttpsListener", Priority: 20,
            Conditions: [{ Field: "path-pattern", Values: ["/orders/*"] }],
            Actions: [{ Type: "forward", TargetGroupArn: "!Ref OrdersTargets" }] } }
        }
      },
      gotchas: [
        "Each service must verify the user's token itself, and handle CORS and versioning. Skipping this check on one service leaves a gap that returns data to anyone: reject with 401 Unauthorized.",
        "With many microservices, the client makes many calls per screen, which is slow on mobile networks.",
        "Every client is tied to the services' response shapes, so a change in a service can break the apps. Plan versioned APIs.",
        "A monolith with one API is a perfectly good fit here. Add a middle layer when screens start needing several calls or different shapes."
      ],
      gcp: { name: "Cloud Load Balancing straight to Cloud Run or GKE", note: "Same idea: the load balancer's URL map routes paths to backend services without a gateway layer in between." },
      option: {
        summary: "Clients call services directly through the load balancer.",
        pros: ["Fewest moving parts and hops", "Lowest latency and cost", "Nothing extra to deploy", "Fits a monolith or a single API"],
        cons: ["Clients make several calls when data is split across services", "Each service repeats auth, CORS and versioning", "Clients depend on every service's response shape"],
        bestFor: "A monolith or a small set of services where every client needs the same data."
      }
    },

    dataloader: {
      id: "dataloader", tab: "infra", layer: "middle", kind: "pattern", inPath: false,
      pathNote: "runs inside the middle layer, per request",
      name: "DataLoader (batching)", short: "DataLoader", icon: "📦",
      appliesWhen: { middle: ["graphql-gateway", "bff"] },
      plainEnglish: "A small helper that collects every lookup made during one request and sends them as a single query. Its cache lives for that one request only and is never shared across users.",
      whyItExists: "Fetching related items one at a time, like each post's author, turns one query into dozens (the N+1 problem). DataLoader waits for the current tick of the event loop, then fetches all requested keys at once and removes duplicates.",
      analogy: "A waiter who writes down the whole table's drink orders and makes one trip to the bar, instead of walking over once per glass.",
      connects: { from: ["graphql-gateway", "bff"], to: ["aurora-postgres", "dynamodb", "elasticache-valkey", "ecs-fargate", "eks", "lambda"] },
      config: {
        format: "code", lang: "ts", title: "A new DataLoader for every request (dataloader npm package)",
        value: "import DataLoader from \"dataloader\";\n\nconst batchUsers = async (ids: readonly number[]) => {\n  const rows = await db.query(\"SELECT * FROM users WHERE id = ANY($1)\", [ids]);\n  const byId = new Map(rows.map(r => [r.id, r]));\n  return ids.map(id => byId.get(id) ?? new Error(`no user ${id}`)); // same order and length as ids\n};\n\n// Build loaders inside the context function so each request gets fresh ones\nconst context = async ({ req }) => ({\n  user: await verifyJwt(req),\n  loaders: { user: new DataLoader(batchUsers) }   // per request, never a global\n});"
      },
      gotchas: [
        "The DataLoader cache is per request, not shared across users. Create new loaders for every request. A loader created once at startup would keep serving one user's data to the next and leak private data.",
        "The batch function must return an array of the same length and in the same order as the keys, or DataLoader throws an error and every caller in the batch fails.",
        "It batches only calls made in the same tick of the event loop. Awaiting each lookup in a loop before starting the next defeats batching.",
        "Batching does not replace caching across requests. For data shared between users, use ElastiCache or an HTTP cache, with care for authorization."
      ],
      gcp: { name: "Same library, any cloud", note: "DataLoader is an application-level library, so it works the same on Cloud Run or GKE; Google Cloud has no managed equivalent." },
      extras: {
        demo: {
          query: "{ posts(limit: 4) { title author { name } } }",
          withoutCalls: [
            "SELECT * FROM posts LIMIT 4",
            "SELECT * FROM users WHERE id = 7",
            "SELECT * FROM users WHERE id = 9",
            "SELECT * FROM users WHERE id = 7",
            "SELECT * FROM users WHERE id = 12"
          ],
          withCall: "SELECT * FROM users WHERE id IN (7, 9, 12)"
        }
      }
    }
  });
})(window.CATALOG);
