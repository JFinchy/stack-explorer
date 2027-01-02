/* Worked examples (Opus). Content agents copy this level of detail and tone. */
(function (C) {
  "use strict";

  C.addNodes({
    hydration: {
      id: "hydration", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "Hydration", short: "Hydration", icon: "💧",
      plainEnglish: "The step where JavaScript takes over HTML the server already sent. The page looks finished, but buttons only start working once hydration attaches their event handlers.",
      whyItExists: "Server rendering shows content fast and gives crawlers real HTML, but that HTML is inert. Hydration re-runs the components in the browser, matches them to the existing HTML, and wires up clicks and state, without rebuilding the page from scratch.",
      analogy: "A shop fitted out overnight: the shelves and signs are all in place when you arrive, but the tills only work once the staff turn up and switch them on.",
      connects: { from: ["react-fiber", "event-loop", "render-ssr", "render-streaming-ssr", "render-islands"], to: ["state-management", "core-web-vitals"] },
      config: {
        format: "code", lang: "tsx", title: "Hydrating server HTML, and keeping server and client output identical (React 19)",
        value: "// client entry: attach React to the HTML the server already rendered\nimport { hydrateRoot } from \"react-dom/client\";\nimport App from \"./App\";\n\nhydrateRoot(document.getElementById(\"root\")!, <App />, {\n  onRecoverableError: (err) => reportToRum(\"hydration\", err),\n});\n\n// Mismatch trap: Date.now() differs between server and browser.\n// Render the same thing on both, then update after hydration.\nfunction Clock() {\n  const [now, setNow] = useState<string | null>(null);\n  useEffect(() => setNow(new Date().toLocaleTimeString()), []);\n  return <time>{now ?? \"--:--\"}</time>;\n}"
      },
      gotchas: [
        "Hydration mismatch: if the browser renders different HTML than the server (dates, random ids, window checks), React warns and may re-render that part from scratch. Use useId for ids and move browser-only values into useEffect.",
        "The uncanny valley: the page looks ready but ignores clicks until hydration finishes. Heavy hydration on a slow phone shows up as poor INP and rage clicks.",
        "Hydration downloads and runs the code for every component on the page, even purely static ones. Islands and React Server Components cut this by hydrating only what is interactive.",
        "Browser extensions that edit the DOM before hydration (translators, password managers) can cause mismatch warnings you cannot reproduce locally."
      ],
      standard: { name: "Framework feature (React hydrateRoot, Vue createSSRApp, Svelte hydrate, Astro islands)", note: "Not a web standard: each framework implements it. Declarative Shadow DOM is the closest browser-level primitive for server-rendered components." }
    },

    alb: {
      id: "alb", tab: "infra", layer: "load-balancing", kind: "component",
      name: "Application Load Balancer", short: "ALB", icon: "⚖️",
      plainEnglish: "A traffic director for web requests. It reads each HTTP request and sends it to a healthy copy of your app, choosing by path, host name or header.",
      whyItExists: "One server cannot take all the traffic or survive failures alone. The ALB spreads requests across many targets in several Availability Zones, stops sending to unhealthy ones, and handles TLS so your app does not have to.",
      analogy: "A restaurant host who reads your reservation and walks you to the right section, skipping tables that are being cleaned.",
      connects: { from: ["cloudfront", "sg-lb"], to: ["graphql-gateway", "bff", "ecs-fargate", "eks", "lambda"] },
      config: {
        format: "yaml", title: "HTTPS listener with a path rule (CloudFormation excerpt)",
        value: {
          Listener: { Type: "AWS::ElasticLoadBalancingV2::Listener", Properties: {
            Protocol: "HTTPS", Port: 443,
            Certificates: [{ CertificateArn: "arn:aws:acm:us-east-1:123456789012:certificate/EXAMPLE" }],
            DefaultActions: [{ Type: "forward", TargetGroupArn: "!Ref WebTargets" }] } },
          ApiRule: { Type: "AWS::ElasticLoadBalancingV2::ListenerRule", Properties: {
            Priority: 10,
            Conditions: [{ Field: "path-pattern", Values: ["/api/*"] }],
            Actions: [{ Type: "forward", TargetGroupArn: "!Ref ApiTargets" }] } },
          ApiTargets: { Type: "AWS::ElasticLoadBalancingV2::TargetGroup", Properties: {
            TargetType: "ip", Protocol: "HTTP", Port: 8080,
            HealthCheckPath: "/healthz", HealthyThresholdCount: 2, UnhealthyThresholdCount: 3 } }
        }
      },
      gotchas: [
        "502 Bad Gateway means the target closed the connection or sent a malformed response. Check that the app's keep-alive timeout is longer than the ALB idle timeout (60 s by default).",
        "503 Service Unavailable means the target group has no registered targets (for example, every failing task was deregistered). If targets are registered but all unhealthy, the ALB fails open and sends traffic to them anyway, so a wrong health check path or blocked port shows up as 502 or 504.",
        "504 Gateway Timeout means the target did not answer within the idle timeout. Long requests need a higher timeout or an async design.",
        "The ALB cannot pass raw TCP or UDP, and its IP addresses change: give partners the DNS name, or put an NLB in front if they need fixed IPs."
      ],
      gcp: { name: "Cloud Load Balancing (global external Application Load Balancer)", note: "Google's is global by default with one anycast IP; an AWS ALB lives in one Region, so global routing needs CloudFront or Global Accelerator in front." },
      resources: ["AWS::ElasticLoadBalancingV2::LoadBalancer", "AWS::ElasticLoadBalancingV2::Listener", "AWS::ElasticLoadBalancingV2::TargetGroup"],
      option: {
        summary: "Layer 7 (HTTP) load balancer with path, host and header routing.",
        pros: ["Routes by URL path, host or header", "Terminates TLS and attaches to WAF", "Targets containers, IPs and Lambda"],
        cons: ["No fixed IP addresses", "HTTP/HTTPS only (plus WebSockets and gRPC)", "Billed per load balancer capacity unit"],
        bestFor: "Web apps and HTTP APIs on ECS or EKS that need smart routing."
      }
    },

    "nacl-private": {
      id: "nacl-private", tab: "infra", layer: "network", kind: "wall",
      name: "Network ACL (private app subnets)", short: "NACL private", icon: "🧱",
      plainEnglish: "A checklist of allowed and blocked traffic at the edge of a subnet. Every packet crossing into or out of the private app subnets is checked against numbered rules, lowest number first.",
      whyItExists: "It is a coarse second fence behind security groups. Because it applies to the whole subnet, it can block an IP range for every resource at once, even ones whose security groups are too open.",
      analogy: "A gate guard at the entrance to a neighbourhood who checks a printed list both when you drive in and when you drive out, and never remembers who just came through.",
      connects: { from: ["alb", "nlb", "sg-lb"], to: ["sg-app"] },
      config: {
        format: "yaml", title: "Inbound app traffic plus the return-traffic rule (CloudFormation excerpt)",
        value: {
          AllowFromPublicSubnets: { Type: "AWS::EC2::NetworkAclEntry", Properties: {
            NetworkAclId: "!Ref PrivateAppNacl", RuleNumber: 100, Egress: false,
            Protocol: 6, RuleAction: "allow", CidrBlock: "10.0.0.0/23", PortRange: { From: 8080, To: 8080 } } },
          AllowReturnTraffic: { Type: "AWS::EC2::NetworkAclEntry", Properties: {
            NetworkAclId: "!Ref PrivateAppNacl", RuleNumber: 100, Egress: true,
            Protocol: 6, RuleAction: "allow", CidrBlock: "10.0.0.0/23", PortRange: { From: 1024, To: 65535 } } }
        }
      },
      gotchas: [
        "NACLs are stateless: the reply needs its own egress rule. Forgetting the ephemeral port range (1024–65535) makes connections hang until the client times out, which surfaces as a 504 from the load balancer.",
        "Rules are evaluated in number order and the first match wins, so a broad deny at rule 50 hides an allow at rule 100.",
        "The default NACL allows everything. A custom NACL denies everything until you add rules.",
        "Security groups are usually enough. Use NACLs for broad blocks, not per-service rules."
      ],
      gcp: { name: "VPC firewall rules, app subnets (deny rules)", note: "GCP has no subnet-level stateless ACL; its firewall rules are stateful and attach to the whole VPC network, targeted by tags or service accounts." },
      resources: ["AWS::EC2::NetworkAcl", "AWS::EC2::NetworkAclEntry", "AWS::EC2::SubnetNetworkAclAssociation"],
      extras: {
        stateful: false,
        rules: {
          ingress: [
            { rule: "100", proto: "TCP", port: "8080", peer: "10.0.0.0/23 (public subnets)", action: "allow" },
            { rule: "110", proto: "TCP", port: "1024-65535", peer: "0.0.0.0/0 (replies to outbound calls via NAT)", action: "allow" },
            { rule: "*", proto: "all", port: "all", peer: "0.0.0.0/0", action: "deny" }
          ],
          egress: [
            { rule: "100", proto: "TCP", port: "1024-65535", peer: "10.0.0.0/23 (replies to the load balancer)", action: "allow" },
            { rule: "110", proto: "TCP", port: "5432, 6379", peer: "10.0.20.0/23 (data subnets)", action: "allow" },
            { rule: "120", proto: "TCP", port: "443", peer: "0.0.0.0/0 (outbound via NAT)", action: "allow" },
            { rule: "*", proto: "all", port: "all", peer: "0.0.0.0/0", action: "deny" }
          ]
        }
      }
    },

    "circuit-breaker": {
      id: "circuit-breaker", tab: "infra", layer: "compute", kind: "pattern", alsoBlock: true,
      name: "Circuit breaker", short: "Breaker", icon: "🔌",
      plainEnglish: "A safety switch in your code around calls to another service. After too many failures it stops calling for a while and fails fast, then lets a few test calls through to see if the service has recovered.",
      whyItExists: "When a dependency is slow or down, waiting on every call ties up threads and connections until your own service falls over too. Failing fast keeps your service healthy and gives the dependency room to recover.",
      analogy: "The breaker in your home's fuse box: when a circuit overloads it trips, cutting power before the wiring catches fire, and you flip it back once the fault is fixed.",
      connects: { from: ["ecs-fargate", "eks", "lambda"], to: ["elasticache-valkey", "aurora-postgres", "dynamodb"] },
      config: {
        format: "code", lang: "ts", title: "Wrapping a call with a breaker (opossum, Node.js)",
        value: "import CircuitBreaker from \"opossum\";\n\nconst breaker = new CircuitBreaker(fetchPricing, {\n  timeout: 2000,                 // a call slower than 2 s counts as a failure\n  errorThresholdPercentage: 50,  // open when half of recent calls fail\n  resetTimeout: 10000            // after 10 s, let one test call through (half-open)\n});\n\nbreaker.fallback(() => ({ prices: [], stale: true }));  // what callers get while open\n\nexport const getPricing = (sku: string) => breaker.fire(sku);"
      },
      gotchas: [
        "While the breaker is open, callers get the fallback or an error immediately. Map it to 503 Service Unavailable with a Retry-After header, not 500.",
        "Retries without a breaker multiply load on a struggling service (a retry storm). Combine retries with backoff, jitter and a breaker.",
        "Each copy of your service keeps its own breaker state, so 20 tasks open at slightly different times. That is normal.",
        "A fallback that silently returns stale or empty data can hide an outage. Log and alarm when the breaker opens."
      ],
      gcp: { name: "Same pattern (library or service mesh)", note: "On GKE, Cloud Service Mesh (Istio) can do outlier detection and circuit breaking in the sidecar; on AWS, App Mesh reached end of support in September 2026, so in-code libraries, ECS Service Connect (which has outlier detection) or Istio on EKS are the usual choice." },
    }
  });

  C.addQuestions({
    "q-url-shortener": {
      id: "q-url-shortener", title: "Design a URL shortener",
      prompt: "Turn a long URL into a short code like sho.rt/x7Kp2, and send anyone who opens the code to the original URL.",
      requirements: {
        functional: [
          "Create a short code for a long URL, optionally with a custom alias",
          "Redirect a short code to its long URL",
          "Expire links after an optional date",
          "Count clicks per link"
        ],
        nonFunctional: [
          "Redirects are fast: under 50 ms at the 99th percentile from the edge",
          "Reads outnumber writes about 100 to 1",
          "Codes are unique and hard to guess in sequence",
          "Redirects keep working during a database failover"
        ]
      },
      estimate: {
        assumptions: ["100 million new links per month", "100 reads per write", "500 bytes per stored link", "Keep links for 5 years"],
        formulas: [
          { label: "Writes per second", expr: "100M ÷ (30 × 86,400 s)", result: "≈ 40 writes/s (peak maybe 4×: 160/s)" },
          { label: "Reads per second", expr: "40 × 100", result: "≈ 4,000 redirects/s average" },
          { label: "Storage", expr: "100M × 12 months × 5 years × 500 B", result: "≈ 3 TB" },
          { label: "Code length", expr: "62⁷ (a–z, A–Z, 0–9, 7 characters)", result: "≈ 3.5 trillion codes, plenty for 6 billion links" }
        ]
      },
      stack: {
        picks: { client: "client-spa", realtime: "rt-short-polling", lb: "api-gateway", middle: "direct-to-service", compute: "lambda", queue: "sqs", cache: "dax", db: "dynamodb", ha: "ha-multi-region" },
        on: ["cloudfront", "waf"], off: [],
        why: "Redirects are tiny key lookups, so a key-value store with a read-through cache fits, and CloudFront can cache popular redirects at the edge. Writes are low enough for Lambda behind API Gateway; clicks are counted from CloudFront's logs through a queue, so redirects answered at the edge still count and none waits on analytics."
      },
      blocks: [
        { id: "hot-keys", why: "A viral link gets millions of reads on one key; edge caching and DAX absorb them before they reach one DynamoDB partition." },
        { id: "rate-limiting", why: "Link creation is a spam magnet; a per-user token bucket returns 429 before abuse fills the table." },
        { id: "idempotency-keys", why: "A retried create should return the same code instead of making two." },
        { id: "sharding", why: "DynamoDB partitions by the short code, so random codes spread evenly across partitions." }
      ],
      tradeoffs: [
        { a: "Random codes", b: "Counter + base62", pickA: "When codes must not be guessable; handle rare collisions with a conditional write.", pickB: "When you want the shortest codes and can run a coordinated counter (or ranges handed to each server)." },
        { a: "301 Moved Permanently", b: "302 Found", pickA: "When you want browsers and CDNs to cache the redirect and cut load.", pickB: "When you count clicks, or the target may change. Browsers must not cache it; CloudFront can, if you count from its logs." },
        { a: "Count clicks synchronously", b: "Queue clicks and aggregate", pickA: "Only at small scale, when exact real-time counts matter more than latency.", pickB: "Almost always: the redirect returns immediately and a consumer batches counts." }
      ],
      breaks: [
        { title: "Hot keys", detail: "One celebrity link can send tens of thousands of reads per second to a single partition key.", mitigation: "Cache redirects at CloudFront with a short TTL, put DAX in front of DynamoDB, and return 301 for links whose clicks you don't count." },
        { title: "Missing clicks", detail: "A redirect answered by CloudFront never reaches the API, so counting there misses clicks on exactly the most popular links.", mitigation: "Count from CloudFront's logs. They are best effort and can arrive late, so for an exact count send no-store on that link and count in the API." },
        { title: "Code collisions", detail: "Random 7-character codes eventually collide.", mitigation: "Write with a condition that the code does not already exist and retry with a new code on ConditionalCheckFailed." }
      ],
      ladder: [
        { users: "1K", changes: ["One Lambda function and one DynamoDB table on demand", "No cache needed; DynamoDB answers in single-digit milliseconds"] },
        { users: "1M", changes: ["CloudFront caches popular redirects", "DAX in front of DynamoDB for hot links", "CloudFront logs land in S3, which notifies SQS; a consumer counts clicks in batches"] },
        { users: "100M", changes: ["DynamoDB global tables serve redirects from the nearest Region", "Pre-generated code ranges per writer to avoid collision retries", "Abuse detection and per-account rate limits at WAF"] }
      ]
    }
  });
})(window.CATALOG);
