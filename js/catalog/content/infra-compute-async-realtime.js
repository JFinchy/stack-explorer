/* Content: real-time patterns, compute, async messaging. */
(function (C) {
  "use strict";
  C.addNodes({
    /* ---------------- Real-time patterns ---------------- */
    "rt-short-polling": {
      id: "rt-short-polling", tab: "infra", layer: "realtime", kind: "pattern",
      name: "Short polling", short: "Short polling", icon: "🔁",
      plainEnglish: "The client asks the server for updates on a timer, say every 5 seconds, and the server answers right away with whatever it has, even if that is nothing.",
      whyItExists: "It needs no special infrastructure: every load balancer, CDN and framework already handles a plain request and response. It is the quickest way to make a page look live.",
      analogy: "Walking to the mailbox every five minutes to check for a letter. Most trips find it empty.",
      connects: { from: ["client-mobile", "client-spa", "client-partner"], to: ["cloudfront", "alb", "nlb", "api-gateway", "ecs-fargate", "eks", "lambda"] },
      config: {
        format: "code", lang: "ts", title: "Polling every 5 seconds with a cursor (browser)",
        value: "let since = 0;\n\nasync function poll() {\n  const res = await fetch(`/updates?since=${since}`);\n  if (res.status === 200) {\n    const items = await res.json();\n    for (const item of items) since = Math.max(since, item.id);\n    render(items);\n  }\n}\n\nsetInterval(poll, 5000);"
      },
      gotchas: [
        "Most responses are empty, yet every one costs a full request through CloudFront, the load balancer and your compute. 10,000 users polling every 5 seconds is 2,000 requests per second of mostly nothing.",
        "Updates arrive up to one interval late, so the interval is a trade between freshness and load.",
        "A shared 429 Too Many Requests limit or WAF rate rule can trip when many tabs poll at once. Add jitter to the interval and back off on errors.",
        "Use a cursor (since id or ETag with 304 Not Modified) so the server can return a tiny answer when nothing changed."
      ],
      gcp: { name: "Same pattern", note: "Nothing is cloud specific. On Google Cloud the same polling endpoint would sit behind Cloud Load Balancing and run on Cloud Run or GKE." },
      option: {
        summary: "Client asks on a timer; the server always answers immediately.",
        pros: ["Works everywhere with no special infrastructure", "Stateless: any server can answer any poll", "Easy to debug with curl"],
        cons: ["Most responses are empty, so it wastes requests", "Updates are delayed by up to one interval", "Load grows with users times poll rate"],
        bestFor: "Low-traffic dashboards and status pages where a few seconds of delay is fine."
      },
      extras: {
        sequence: [
          { from: "client", label: "GET /updates", t: 0 },
          { from: "server", label: "200 [] (nothing new)", t: 0.4 },
          { from: "client", label: "GET /updates", t: 2 },
          { from: "server", label: "200 [] (nothing new)", t: 2.4 },
          { from: "client", label: "GET /updates", t: 4 },
          { from: "server", label: "200 [price]", t: 4.4 },
          { from: "client", label: "GET /updates", t: 6 },
          { from: "server", label: "200 [] (nothing new)", t: 6.4 }
        ],
        mainAnimation: "The request pulse repeats on a timer, travelling the full path and back each time, and most of the replies come back empty."
      }
    },

    "rt-long-polling": {
      id: "rt-long-polling", tab: "infra", layer: "realtime", kind: "pattern",
      name: "Long polling", short: "Long polling", icon: "⏳",
      plainEnglish: "The client sends a request and the server keeps it open until it has something to say or a timeout passes, usually 20 to 30 seconds. The client then immediately sends the next request.",
      whyItExists: "It gives near-instant delivery without leaving ordinary HTTP. You avoid the wasted empty answers of short polling while every proxy and load balancer still sees normal requests.",
      analogy: "Calling a shop and saying \"stay on the line and tell me the moment my order arrives\", then calling back as soon as they hang up.",
      connects: { from: ["client-mobile", "client-spa", "client-partner"], to: ["cloudfront", "alb", "nlb", "api-gateway", "ecs-fargate", "eks", "lambda"] },
      config: {
        format: "code", lang: "ts", title: "Long-poll loop (browser)",
        value: "let since = 0;\n\nasync function listen() {\n  while (true) {\n    try {\n      const res = await fetch(`/updates?since=${since}&wait=25`);\n      if (res.status === 200) {\n        const items = await res.json();\n        for (const item of items) since = Math.max(since, item.id);\n        render(items);\n      }\n      // 204 No Content: timed out with nothing new, loop again\n    } catch {\n      await new Promise((r) => setTimeout(r, 2000)); // back off on errors\n    }\n  }\n}\n\nlisten();"
      },
      gotchas: [
        "Every idle waiter holds a connection and a worker, so the server needs async I/O. A thread-per-request server runs out of threads quickly.",
        "The server wait must be shorter than every idle timeout on the path. An ALB idle timeout is 60 s by default, and a wait longer than that ends in 504 Gateway Timeout.",
        "API Gateway has an integration timeout (29 s by default for REST APIs), so keep the wait below it or the client sees 504.",
        "Between one response and the next request there is a small gap. Use a cursor so events in that gap are not lost."
      ],
      gcp: { name: "Same pattern", note: "On Google Cloud, Cloud Run request timeouts are configurable, so the same long-poll endpoint works there; Pub/Sub pull is the messaging analogue." },
      option: {
        summary: "Server holds each request open until data arrives or a timeout passes.",
        pros: ["Near-instant delivery over plain HTTP", "Passes through almost any proxy or firewall", "Far fewer empty responses than short polling"],
        cons: ["Holds one connection and worker per waiting client", "Must stay under every idle timeout on the path", "One-way: the client still needs normal requests to send"],
        bestFor: "Notifications and chat-style features when WebSockets are blocked or not worth the setup."
      },
      extras: {
        sequence: [
          { from: "client", label: "GET /updates?wait=25", t: 0 },
          { from: "server", label: "(held open, no reply)", t: 2.5 },
          { from: "server", label: "200 [message]", t: 6 },
          { from: "client", label: "GET /updates (re-open)", t: 6.3 },
          { from: "server", label: "(held open, no reply)", t: 8.5 },
          { from: "server", label: "204 (timeout, nothing new)", t: 10.5 },
          { from: "client", label: "GET /updates (re-open)", t: 10.8 }
        ],
        mainAnimation: "The request pulse stops and waits at the compute layer, then returns when data arrives or the timeout passes, and the client immediately re-opens it."
      }
    },

    "rt-sse": {
      id: "rt-sse", tab: "infra", layer: "realtime", kind: "pattern",
      name: "Server-Sent Events", short: "SSE", icon: "📡",
      plainEnglish: "The client opens one HTTP request and the server keeps the response open, writing new events into it as they happen. Data flows from server to client only.",
      whyItExists: "Many live features only need the server to push: prices, progress bars, notifications, streamed text. SSE does that over plain HTTP, and the browser reconnects for you.",
      analogy: "A radio station: you tune in once and it keeps broadcasting, but you cannot talk back through the same channel.",
      connects: { from: ["client-mobile", "client-spa", "client-partner"], to: ["cloudfront", "alb", "nlb", "api-gateway", "ecs-fargate", "eks", "lambda"] },
      config: {
        format: "code", lang: "ts", title: "Browser EventSource and the server response",
        value: "// Browser\nconst es = new EventSource(\"/stream\");\nes.addEventListener(\"price\", (e) => render(JSON.parse(e.data)));\nes.onerror = () => { /* the browser reconnects and sends Last-Event-ID */ };\n\n// Server response (Node.js, Express)\napp.get(\"/stream\", (req, res) => {\n  res.set({\n    \"Content-Type\": \"text/event-stream\",\n    \"Cache-Control\": \"no-cache\",\n    Connection: \"keep-alive\"\n  });\n  res.flushHeaders();\n  const resumeFrom = req.get(\"Last-Event-ID\");\n  // replay events after resumeFrom, then stream new ones:\n  res.write(\"id: 42\\nevent: price\\ndata: {\\\"sku\\\":\\\"A1\\\",\\\"usd\\\":9.5}\\n\\n\");\n});"
      },
      gotchas: [
        "Over HTTP/1.1, browsers allow about 6 connections per domain, shared across tabs, so several open tabs can starve a site of connections. HTTP/2 multiplexes many streams over one connection and removes this limit.",
        "Proxies that buffer responses delay events. Send a heartbeat comment (a line starting with a colon) every 15 to 30 seconds so idle timeouts, such as the ALB 60 s default, do not close the stream.",
        "On reconnect the browser sends Last-Event-ID, but only your server can replay missed events. Store recent events with ids or you will lose them.",
        "CloudFront and API Gateway can buffer or time out long responses, which shows up as 504 Gateway Timeout or a stream that stalls. API Gateway streams only from REST APIs with response streaming turned on (up to 15 minutes). Test the full path."
      ],
      gcp: { name: "Same pattern", note: "Cloud Run supports streaming responses and SSE with a configurable request timeout; Firebase Realtime Database also offers a streaming REST endpoint." },
      option: {
        summary: "One long-lived HTTP response; the server streams events down to the client.",
        pros: ["Simple: plain HTTP with built-in browser reconnect", "Resumes from where it left off via Last-Event-ID", "Works through most proxies and with HTTP/2"],
        cons: ["Server to client only", "Holds one open connection per client", "Text only, and connection limits apply on HTTP/1.1"],
        bestFor: "Live feeds, notifications and streamed responses where the client rarely sends data back."
      },
      extras: {
        sequence: [
          { from: "client", label: "GET /stream (Accept: text/event-stream)", t: 0 },
          { from: "server", label: "200 text/event-stream", t: 0.5 },
          { from: "server", label: "event: price (id 41)", t: 2 },
          { from: "server", label: "event: price (id 42)", t: 4 },
          { from: "server", label: ": heartbeat", t: 6 },
          { from: "client", label: "reconnect, Last-Event-ID: 42", t: 8 },
          { from: "server", label: "event: price (id 43)", t: 9 }
        ],
        mainAnimation: "A persistent connection lane stays open between client and compute, and event pulses flow down it one after another without new requests."
      }
    },

    "rt-websocket": {
      id: "rt-websocket", tab: "infra", layer: "realtime", kind: "pattern",
      name: "WebSocket", short: "WebSocket", icon: "🔌",
      plainEnglish: "A single long-lived connection where the client and server can each send messages at any time. It starts as an HTTP request, then switches protocol.",
      whyItExists: "Chat, multiplayer games and collaborative editing need messages both ways with low delay. Opening a new HTTP request for every message adds overhead and latency that a persistent two-way connection avoids.",
      analogy: "A phone call instead of passing notes: either side can speak at any moment and the line stays open.",
      connects: { from: ["client-mobile", "client-spa", "client-partner"], to: ["cloudfront", "alb", "nlb", "api-gateway", "ecs-fargate", "eks", "lambda"] },
      config: {
        format: "code", lang: "ts", title: "Browser client and the upgrade handshake",
        value: "// Browser\nconst ws = new WebSocket(\"wss://app.example.com/ws\");\nws.onopen = () => ws.send(JSON.stringify({ type: \"join\", room: \"general\" }));\nws.onmessage = (e) => render(JSON.parse(e.data));\nws.onclose = () => setTimeout(reconnect, 1000 + Math.random() * 1000);\n\n// Handshake on the wire\n// GET /ws HTTP/1.1\n// Upgrade: websocket\n// Connection: Upgrade\n// Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\n//\n// HTTP/1.1 101 Switching Protocols\n// Upgrade: websocket"
      },
      gotchas: [
        "A failed upgrade returns an ordinary HTTP status, such as 400 or 426 Upgrade Required, instead of 101 Switching Protocols. Check proxies that strip the Upgrade header.",
        "Application Load Balancers and Network Load Balancers both support WebSockets. API Gateway needs a separate WebSocket API, and its connections have a maximum duration (2 hours) and an idle timeout (10 minutes), so clients must reconnect.",
        "Lambda cannot hold a socket open. With API Gateway WebSocket APIs, Lambda is invoked per message and you store connection ids (for example in DynamoDB) to push back to clients.",
        "Connections are stateful and pinned to one server, so a deploy or scale-in drops them. Clients need automatic reconnect with backoff and jitter.",
        "Sending messages to users on different servers needs a shared channel, such as pub/sub in Valkey, so the right server can forward it."
      ],
      gcp: { name: "Same protocol", note: "Cloud Run and GKE support WebSockets behind Cloud Load Balancing; Cloud Run limits each request, and so each socket, to a configurable timeout of up to 60 minutes." },
      option: {
        summary: "HTTP Upgrade to a persistent, full-duplex connection.",
        pros: ["Messages flow both ways with very low overhead", "Handles binary and text frames", "Lowest latency of the four patterns"],
        cons: ["Needs connection-aware infrastructure", "Stateful: deploys and scale-in drop connections", "Harder to scale and debug than plain HTTP"],
        bestFor: "Chat, collaboration and games where both sides send often."
      },
      extras: {
        sequence: [
          { from: "client", label: "GET /ws (Upgrade: websocket)", t: 0 },
          { from: "server", label: "101 Switching Protocols", t: 0.5 },
          { from: "client", label: "frame: join room", t: 1.5 },
          { from: "server", label: "frame: joined", t: 2 },
          { from: "server", label: "frame: message from Sam", t: 4 },
          { from: "client", label: "frame: message", t: 5.5 },
          { from: "server", label: "frame: ack", t: 6 },
          { from: "client", label: "ping", t: 8 },
          { from: "server", label: "pong", t: 8.3 }
        ],
        mainAnimation: "After the upgrade handshake a persistent lane stays open, and message pulses travel both ways along it without new requests."
      }
    },

    /* ---------------- Compute ---------------- */
    "ecs-fargate": {
      id: "ecs-fargate", tab: "infra", layer: "compute", kind: "component",
      name: "ECS on Fargate", short: "ECS Fargate", icon: "📦",
      plainEnglish: "A service that runs your containers for you. You say how much CPU and memory each copy needs and how many copies you want, and AWS finds the capacity and keeps them running.",
      whyItExists: "Running containers yourself means patching servers, packing containers onto them and replacing failed machines. Fargate removes the servers, and ECS keeps the desired number of tasks healthy and registered with the load balancer.",
      analogy: "Hiring a catering company with its own kitchen: you hand over the recipe and headcount, and they handle the stoves, the staff and the replacements.",
      connects: { from: ["alb", "nlb", "api-gateway", "graphql-gateway", "bff", "sg-app"], to: ["sqs", "sns", "eventbridge", "kinesis", "elasticache-valkey", "dynamodb", "aurora-postgres", "s3", "secrets-manager"] },
      config: {
        format: "yaml", title: "Task definition and service (CloudFormation excerpt)",
        value: {
          TaskDef: { Type: "AWS::ECS::TaskDefinition", Properties: {
            Family: "web", RequiresCompatibilities: ["FARGATE"], NetworkMode: "awsvpc", Cpu: "512", Memory: "1024",
            ExecutionRoleArn: "arn:aws:iam::123456789012:role/EXAMPLE-ecs-exec",
            TaskRoleArn: "arn:aws:iam::123456789012:role/EXAMPLE-web-task",
            ContainerDefinitions: [{ Name: "web", Image: "123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2",
              PortMappings: [{ ContainerPort: 8080 }], StopTimeout: 30 }] } },
          Service: { Type: "AWS::ECS::Service", Properties: {
            LaunchType: "FARGATE", DesiredCount: 4, TaskDefinition: "!Ref TaskDef",
            LoadBalancers: [{ ContainerName: "web", ContainerPort: 8080, TargetGroupArn: "!Ref WebTargets" }],
            HealthCheckGracePeriodSeconds: 60 } }
        }
      },
      gotchas: [
        "A task that fails the load balancer health check is stopped and replaced, which can loop. 503 Service Unavailable from the ALB during a deploy usually means no task is registered in the target group yet. Set a health check grace period.",
        "Tasks stopped by a deploy or scale-in get SIGTERM, then SIGKILL after the stop timeout (30 s by default). Handle SIGTERM and finish in-flight requests.",
        "The execution role pulls images and writes logs; the task role is what your code uses. Mixing them up gives AccessDenied errors at runtime.",
        "Each task has its own network interface and IP in your subnet, so a small subnet can run out of addresses during a large scale-out."
      ],
      gcp: { name: "Cloud Run", note: "Cloud Run is the closest match: you deploy a container and Google scales it, even to zero, whereas ECS keeps a fixed minimum number of tasks you size yourself." },
      resources: ["AWS::ECS::Cluster", "AWS::ECS::TaskDefinition", "AWS::ECS::Service"],
      option: {
        summary: "Managed container runtime with no servers or clusters to patch.",
        pros: ["No servers or nodes to manage", "Simple model: task definitions and services", "Scales with Service Auto Scaling", "Runs any container, including long-lived connections"],
        cons: ["Costs more per vCPU than well-packed EC2", "Cold start of tens of seconds when adding tasks", "AWS-specific, so less portable than Kubernetes"],
        bestFor: "Teams that want containers on AWS without running Kubernetes."
      },
      extras: {
        throughput: {
          unit: "tasks", min: 1, max: 50, default: 4, inFlightPerUnit: 20, latencyMs: 100,
          formula: "tasks × requests in flight per task ÷ average latency",
          assumptions: [
            "The numbers are illustrative, not a benchmark of your app.",
            "Each task is assumed to handle 20 requests at the same time.",
            "Latency is end-to-end per request, from arrival at the task to the response leaving it.",
            "The real limit is usually the database or another dependency, not the number of tasks."
          ]
        }
      }
    },

    eks: {
      id: "eks", tab: "infra", layer: "compute", kind: "component",
      name: "Amazon EKS (Kubernetes)", short: "EKS", icon: "☸️",
      plainEnglish: "Kubernetes run by AWS. You describe the containers you want in manifests, and Kubernetes keeps that many pods running across a pool of machines called nodes.",
      whyItExists: "Teams that already use Kubernetes want its tooling and portability without operating the control plane. EKS runs and patches the control plane for you, and you choose how the nodes are provided.",
      analogy: "Renting a fully staffed air traffic control tower for your own airport: you decide which planes land where, and someone else keeps the tower running.",
      connects: { from: ["alb", "nlb", "eks-ingress-controller", "graphql-gateway", "bff", "sg-app"], to: ["sqs", "sns", "eventbridge", "kinesis", "elasticache-valkey", "dynamodb", "aurora-postgres", "s3", "secrets-manager"] },
      config: {
        format: "yaml", title: "Deployment with probes (Kubernetes manifest)",
        value: {
          apiVersion: "apps/v1", kind: "Deployment",
          metadata: { name: "web" },
          spec: {
            replicas: 6,
            selector: { matchLabels: { app: "web" } },
            template: {
              metadata: { labels: { app: "web" } },
              spec: { containers: [{
                name: "web", image: "123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2",
                ports: [{ containerPort: 8080 }],
                resources: { requests: { cpu: "500m", memory: "512Mi" }, limits: { memory: "512Mi" } },
                readinessProbe: { httpGet: { path: "/healthz", port: 8080 }, periodSeconds: 5 } }] }
            }
          }
        }
      },
      gotchas: [
        "A pod with no passing readiness probe gets no traffic. If every pod fails it, the target group has no registered targets and the ALB returns 503 Service Unavailable.",
        "Pods that exceed their memory limit are killed with OOMKilled and restart in a loop (CrashLoopBackOff). Set requests and limits from real measurements.",
        "Nodes come from managed node groups, Karpenter, Fargate or EKS Auto Mode. Pods stuck in Pending usually mean no node can fit them or the VPC has run out of IP addresses.",
        "EKS manages the control plane only. Upgrading Kubernetes versions, add-ons and node images is still your job, and old versions move to paid extended support."
      ],
      gcp: { name: "Google Kubernetes Engine (GKE)", note: "GKE Autopilot manages nodes for you by default, while on EKS you pick node groups, Karpenter, Fargate or EKS Auto Mode yourself." },
      resources: ["AWS::EKS::Cluster", "AWS::EKS::Nodegroup", "AWS::EKS::FargateProfile"],
      option: {
        summary: "AWS-managed Kubernetes control plane; you run workloads as pods.",
        pros: ["Standard Kubernetes tooling and portability", "Rich scheduling, autoscaling and ecosystem", "Strong fit for many services on shared nodes"],
        cons: ["Steepest learning curve and most moving parts", "Cluster upgrades and add-ons are your responsibility", "Control plane has a fixed hourly cost"],
        bestFor: "Organizations with Kubernetes skills running many services."
      },
      extras: {
        throughput: {
          unit: "pods", min: 1, max: 100, default: 6, inFlightPerUnit: 20, latencyMs: 100,
          formula: "pods × requests in flight per pod ÷ average latency",
          assumptions: [
            "The numbers are illustrative, not a benchmark of your app.",
            "Each pod is assumed to handle 20 requests at the same time.",
            "Latency is end-to-end per request, from arrival at the pod to the response leaving it.",
            "The real limit is usually the database or another dependency, not the number of pods."
          ]
        }
      }
    },

    lambda: {
      id: "lambda", tab: "infra", layer: "compute", kind: "component",
      name: "AWS Lambda", short: "Lambda", icon: "λ",
      plainEnglish: "Run a function in response to an event, without managing any servers. AWS starts a copy of your code when a request arrives and you pay only while it runs.",
      whyItExists: "Spiky or low traffic makes always-on servers wasteful. Lambda scales from zero to many copies automatically and charges per millisecond of execution, so idle time costs nothing.",
      analogy: "A taxi instead of a car you own: nothing to park or maintain when you are not travelling, but there is a short wait when you first call one.",
      connects: { from: ["alb", "api-gateway", "sg-app", "sqs", "sns", "eventbridge", "kinesis"], to: ["sqs", "sns", "eventbridge", "dynamodb", "aurora-postgres", "s3", "secrets-manager", "cloudwatch"] },
      config: {
        format: "yaml", title: "Function with a queue trigger (CloudFormation excerpt)",
        value: {
          Fn: { Type: "AWS::Lambda::Function", Properties: {
            Runtime: "nodejs22.x", Handler: "index.handler", MemorySize: 512, Timeout: 10,
            Role: "arn:aws:iam::123456789012:role/EXAMPLE-fn-role",
            ReservedConcurrentExecutions: 200,
            VpcConfig: { SubnetIds: ["subnet-EXAMPLE1", "subnet-EXAMPLE2"], SecurityGroupIds: ["sg-EXAMPLE"] } } },
          Trigger: { Type: "AWS::Lambda::EventSourceMapping", Properties: {
            FunctionName: "!Ref Fn", EventSourceArn: "arn:aws:sqs:us-east-1:123456789012:orders-EXAMPLE",
            BatchSize: 10 } }
        }
      },
      gotchas: [
        "On default Lambda, each execution environment handles one request at a time: 100 simultaneous requests need 100 environments, and a new one starts cold (extra latency for runtime start and your init code). Lambda Managed Instances, which run on EC2 capacity, can process several requests per environment.",
        "Throttled calls return 429 TooManyRequestsException. Accounts default to 1,000 concurrent executions per Region (raisable), and each function scales by up to 1,000 more concurrent executions every 10 seconds.",
        "The maximum duration is 15 minutes. A function that times out fails with Task timed out, and API Gateway or an ALB may return 502 or 504 first.",
        "A function reaches private resources, such as a database in your VPC, only when attached to the VPC. Many concurrent executions can also exhaust database connections, so pool them (for example with RDS Proxy).",
        "Event sources like SQS and EventBridge retry failed invocations, so handlers must be idempotent."
      ],
      gcp: { name: "Cloud Run functions", note: "Cloud Run functions (formerly Cloud Functions) are the match, but they run on Cloud Run, which can handle many requests per instance, while default Lambda gives each request its own environment." },
      resources: ["AWS::Lambda::Function", "AWS::Lambda::EventSourceMapping", "AWS::Lambda::Alias"],
      option: {
        summary: "Event-driven functions that scale per request and bill per millisecond.",
        pros: ["No servers; scales to zero when idle", "Pay only for execution time", "Built-in triggers for queues, streams and HTTP"],
        cons: ["Cold starts add latency to some requests", "15-minute limit and cannot hold sockets open", "Can overwhelm databases with parallel connections"],
        bestFor: "Spiky or event-driven workloads and glue code between AWS services."
      },
      extras: {
        throughput: {
          unit: "concurrent executions", min: 1, max: 1000, default: 100, inFlightPerUnit: 1, latencyMs: 100,
          formula: "concurrent executions × 1 request per execution ÷ average latency",
          assumptions: [
            "The numbers are illustrative, not a benchmark of your function.",
            "Each execution environment handles exactly one request at a time, so there is 1 request in flight per execution.",
            "Latency is end-to-end per request, including any cold start.",
            "The default account limit is 1,000 concurrent executions per Region, and the real limit is usually the database or a dependency."
          ]
        }
      }
    },

    monolith: {
      id: "monolith", tab: "infra", layer: "compute", kind: "pattern",
      name: "Monolith", short: "Monolith", icon: "🧱",
      plainEnglish: "One application, built and deployed as a single unit, that contains all your features. You scale it by running more identical copies.",
      whyItExists: "A single codebase and a single deploy are the simplest way to build a product. Calls between features are plain function calls, so there is no network to fail between them.",
      analogy: "A single department store: everything is under one roof with one front door, which is easy to run until the building gets too big to change safely.",
      connects: { from: ["alb", "nlb", "api-gateway", "bff"], to: ["aurora-postgres", "dynamodb", "elasticache-valkey", "sqs", "s3"] },
      config: {
        format: "yaml", title: "One service, one database (Compose-style sketch)",
        value: {
          services: {
            app: { image: "example.com/shop:1.8.0", ports: ["8080:8080"],
              environment: { DATABASE_HOST: "db.internal.example.com", MODULES: "catalog,cart,checkout,billing" } }
          }
        }
      },
      gotchas: [
        "One bad deploy affects every feature at once. A memory leak in one module can crash the whole app and return 502 or 503 for unrelated pages.",
        "You scale everything together, even if only the checkout module is busy.",
        "Without clear module boundaries the code becomes tangled over time. A well-structured (modular) monolith is much easier to split later.",
        "Large teams collide in one codebase and one release pipeline, which slows deploys."
      ],
      gcp: { name: "Same pattern", note: "A monolith deploys the same way on Cloud Run or GKE; nothing about the pattern is specific to a cloud." },
      option: {
        summary: "One deployable application containing all features.",
        pros: ["Simplest to build, test and deploy", "No network calls between features", "One thing to monitor and debug"],
        cons: ["Scales as a whole, not per feature", "One failure or bad deploy can take everything down", "Gets harder to change as the team and code grow"],
        bestFor: "Small teams and new products where speed and simplicity matter most."
      }
    },

    microservices: {
      id: "microservices", tab: "infra", layer: "compute", kind: "pattern",
      name: "Microservices", short: "Microservices", icon: "🧩",
      plainEnglish: "Your application split into many small services, each owning one job and its own data, that talk to each other over the network. Each can be deployed and scaled on its own.",
      whyItExists: "When many teams share one codebase, they block each other. Independent services let teams ship on their own schedule, scale hot spots separately and contain failures.",
      analogy: "A food court instead of a single restaurant: each stall runs its own kitchen and menu, but you now need signs, a shared seating area and a way to pay at each one.",
      connects: { from: ["alb", "api-gateway", "graphql-gateway", "bff", "eks-ingress-controller"], to: ["circuit-breaker", "sqs", "sns", "eventbridge", "dynamodb", "aurora-postgres"] },
      config: {
        format: "yaml", title: "Each service owns its own data (sketch)",
        value: {
          services: {
            orders: { image: "example.com/orders:2.3.1", database: "orders-db", publishes: ["OrderPlaced"] },
            payments: { image: "example.com/payments:1.9.0", database: "payments-db", subscribes: ["OrderPlaced"] },
            catalog: { image: "example.com/catalog:4.0.2", database: "catalog-db" }
          }
        }
      },
      gotchas: [
        "Every call between services can fail or be slow. Use timeouts, retries with backoff and a circuit breaker, and expect 503 or 504 from a downstream service.",
        "A slow service can stall its callers, which stall theirs (cascading failure). Fail fast and set limits.",
        "Data is split across services, so there are no cross-service joins or transactions. You need events, sagas or API composition instead.",
        "You now need distributed tracing, per-service dashboards and many pipelines. The operational cost is real and starts on day one."
      ],
      gcp: { name: "Same pattern", note: "Runs the same way on Cloud Run or GKE; Cloud Service Mesh (Istio) provides service-to-service traffic management on Google Cloud." },
      option: {
        summary: "Many small services, each deployed and scaled independently.",
        pros: ["Teams deploy independently", "Scale and isolate each service on its own", "Each service can pick its own data store"],
        cons: ["Network failures and latency between services", "Distributed data and harder debugging", "Much higher operational overhead"],
        bestFor: "Larger organizations with several teams and clear domain boundaries."
      }
    },

    stateless: {
      id: "stateless", tab: "infra", layer: "compute", kind: "pattern",
      name: "Stateless services", short: "Stateless", icon: "🌬️",
      plainEnglish: "Each request carries or looks up everything the server needs, so the server remembers nothing between requests. Any copy of your app can answer any request.",
      whyItExists: "If no copy holds unique data, you can add, remove or replace copies freely, and the load balancer can send a request anywhere. That makes scaling, deploys and failure recovery routine.",
      analogy: "A bank where every teller can serve any customer because all the records are in the central system, not in the teller's drawer.",
      connects: { from: ["alb", "nlb", "api-gateway"], to: ["elasticache-valkey", "dynamodb", "aurora-postgres", "s3"] },
      config: {
        format: "code", lang: "ts", title: "Session in a shared store, not in memory (Node.js)",
        value: "import session from \"express-session\";\nimport { RedisStore } from \"connect-redis\";\n\napp.use(session({\n  store: new RedisStore({ client: valkeyClient }), // shared by every task\n  secret: process.env.SESSION_SECRET,\n  resave: false,\n  saveUninitialized: false,\n  cookie: { secure: true, httpOnly: true, maxAge: 3600_000 }\n}));"
      },
      gotchas: [
        "Anything kept in local memory or on local disk, such as sessions, uploads and caches, is invisible to other copies. The symptom is users randomly logged out with 401 Unauthorized after a request lands elsewhere.",
        "Moving state to a shared store makes that store a dependency. It must be fast and highly available, or every request slows down.",
        "Signed tokens such as JWTs keep session data on the client, but you cannot easily revoke one before it expires.",
        "Local caches are still fine as optional speed-ups if the app works correctly when they are empty."
      ],
      gcp: { name: "Same pattern", note: "Cloud Run assumes stateless containers and can add or remove instances at any time; use Memorystore for shared session data." },
      option: {
        summary: "No per-user data kept in the server; shared state lives in a store.",
        pros: ["Scale out and in freely", "Any copy can serve any request", "Deploys and failures are painless"],
        cons: ["Needs an external store for sessions and caches", "Adds a network hop to read that state", "Shared store becomes a dependency to run well"],
        bestFor: "Most web and API workloads, and anything on Lambda or autoscaling containers."
      }
    },

    stateful: {
      id: "stateful", tab: "infra", layer: "compute", kind: "pattern",
      name: "Stateful services", short: "Stateful", icon: "🧠",
      plainEnglish: "The server keeps data about a user or connection in its own memory or disk between requests. Later requests must reach the same server to find that data.",
      whyItExists: "Keeping state locally is fast and simple, and some workloads need it: open WebSocket connections, in-memory game rooms or large local caches. Looking everything up from a shared store would be slower or awkward.",
      analogy: "A waiter who remembers your whole order in their head. Service is quick, but if they go home mid-meal, the order is lost.",
      connects: { from: ["alb", "nlb"], to: ["ecs-fargate", "eks", "elasticache-valkey", "dynamodb"] },
      config: {
        format: "yaml", title: "ALB target group with sticky sessions (CloudFormation excerpt)",
        value: {
          WebTargets: { Type: "AWS::ElasticLoadBalancingV2::TargetGroup", Properties: {
            TargetType: "ip", Protocol: "HTTP", Port: 8080,
            TargetGroupAttributes: [
              { Key: "stickiness.enabled", Value: "true" },
              { Key: "stickiness.type", Value: "lb_cookie" },
              { Key: "stickiness.lb_cookie.duration_seconds", Value: "3600" }
            ] } }
        }
      },
      gotchas: [
        "In-memory state is lost when a task is replaced, redeployed or scaled in. Users see sessions vanish, or a 401 Unauthorized, at exactly those moments.",
        "Sticky sessions send repeat requests to the same target, but load can become uneven: one busy target stays busy.",
        "Lambda environments are short-lived and not guaranteed to be reused, so Lambda is a poor home for state you cannot lose.",
        "Scaling in must drain connections gracefully. Set deregistration delay and handle SIGTERM, or you drop live sessions."
      ],
      gcp: { name: "Same pattern", note: "Cloud Load Balancing supports session affinity, and GKE StatefulSets give pods stable identities and disks; the trade-offs match AWS." },
      option: {
        summary: "The server keeps state in memory or on disk between requests.",
        pros: ["Fast local access to session data", "Natural for long-lived connections", "Fewer calls to external stores"],
        cons: ["Needs sticky sessions or connection-aware routing", "State lost on scale-in, crash or redeploy", "Harder to scale and balance evenly"],
        bestFor: "WebSocket servers, game rooms and workloads where the data must sit next to the code."
      }
    },

    "feature-flags": {
      id: "feature-flags", tab: "infra", layer: "compute", kind: "pattern",
      name: "Feature flags", short: "Flags", icon: "🚩",
      plainEnglish: "An if-statement in your code whose answer comes from configuration you can change at runtime. You can turn a feature on or off, or show it to some users, without deploying again.",
      whyItExists: "Releasing code and releasing a feature are different decisions. Flags let you merge unfinished work safely, roll a feature out gradually, and switch it off in seconds if it misbehaves.",
      analogy: "A light switch on a wall: the wiring is installed in advance, and you decide later when to turn the light on.",
      connects: { from: ["ecs-fargate", "eks", "lambda"], to: ["circuit-breaker", "dynamodb", "secrets-manager"] },
      config: {
        format: "code", lang: "ts", title: "Evaluating a flag (OpenFeature SDK, Node.js)",
        value: "import { OpenFeature } from \"@openfeature/server-sdk\";\n\nconst flags = OpenFeature.getClient();\n\nexport async function pricingPage(userId: string) {\n  const useNewPricing = await flags.getBooleanValue(\n    \"new-pricing-page\", false, { targetingKey: userId }\n  );\n  return useNewPricing ? renderNewPricing() : renderOldPricing();\n}"
      },
      gotchas: [
        "Always give a safe default for when the flag service is unreachable. A flag lookup that throws should not turn into a 500 Internal Server Error.",
        "Stale flags are technical debt: old branches stay in the code long after the rollout. Give each flag an owner and a removal date.",
        "Combinations multiply. Ten independent flags are 1,024 possible states, and you test only a few of them.",
        "AWS AppConfig delivers feature flags with validators and gradual deployment, and LaunchDarkly and similar services work through the OpenFeature standard. Cache values locally so evaluation adds no network call per request.",
        "Keep a kill switch for risky features, and protect who can change production flags, since a flag change is a production change."
      ],
      gcp: { name: "Same pattern (Firebase Remote Config or a vendor)", note: "Google Cloud has no direct AppConfig equivalent for server flags; teams use Firebase Remote Config or an OpenFeature-compatible vendor." },
      extras: {}
    },

    /* ---------------- Async messaging ---------------- */
    sqs: {
      id: "sqs", tab: "infra", layer: "async", kind: "component", inPath: false, pathNote: "async: off the request path",
      name: "Amazon SQS", short: "SQS", icon: "📬",
      plainEnglish: "A queue: one part of your system drops messages in, and another part takes them out later and processes them. Messages wait safely until someone picks them up.",
      whyItExists: "The user should not wait for slow work like sending email or resizing images, and a traffic spike should not overwhelm your workers. A queue absorbs bursts and lets workers pull at their own pace.",
      analogy: "A ticket spindle in a restaurant kitchen: waiters add orders as fast as they come, and cooks take the next one when they are free.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "sns", "eventbridge"], to: ["lambda", "ecs-fargate", "eks", "dlq"] },
      config: {
        format: "yaml", title: "Queue with a dead-letter queue (CloudFormation excerpt)",
        value: {
          OrdersQueue: { Type: "AWS::SQS::Queue", Properties: {
            QueueName: "orders", VisibilityTimeout: 30, ReceiveMessageWaitTimeSeconds: 20,
            MessageRetentionPeriod: 345600,
            RedrivePolicy: { deadLetterTargetArn: "arn:aws:sqs:us-east-1:123456789012:orders-dlq-EXAMPLE", maxReceiveCount: 3 } } }
        }
      },
      gotchas: [
        "Standard queues deliver at least once and may deliver a message twice or out of order. Make consumers idempotent, or use a FIFO queue for ordering and deduplication.",
        "If processing takes longer than the visibility timeout (30 s by default), the message becomes visible again and a second worker processes it too.",
        "A consumer that crashes on a bad message sees it again and again until maxReceiveCount is reached. Without a dead-letter queue, it keeps retrying until retention expires.",
        "Use long polling (wait time up to 20 s) to cut empty receives. Throttling shows as a 400-range error such as ThrottlingException on some API calls, so batch sends."
      ],
      gcp: { name: "Cloud Pub/Sub (pull subscription) or Cloud Tasks", note: "Pub/Sub topics with a pull subscription behave like an SQS queue, and Pub/Sub topics also cover SNS-style fan-out in one service." },
      resources: ["AWS::SQS::Queue", "AWS::SQS::QueuePolicy"],
      option: {
        summary: "Durable queue where workers pull messages at their own pace.",
        pros: ["Absorbs spikes and decouples producers from workers", "Simple, fully managed and very scalable", "Built-in retries and dead-letter queue support"],
        cons: ["At-least-once delivery means duplicates", "One consumer group per queue; no fan-out by itself", "Not for replaying history once messages are deleted"],
        bestFor: "Background jobs and work queues where each message is processed once by one worker."
      },
      extras: {
        retry: { maxAttempts: 3, visibilityTimeoutS: 30, label: "Redrive policy: after maxReceiveCount (for example 3) failed receives, SQS moves the message to the dead-letter queue. The visibility timeout (30 s by default) is the wait before each retry." }
      }
    },

    sns: {
      id: "sns", tab: "infra", layer: "async", kind: "component", inPath: false, pathNote: "async: off the request path",
      name: "Amazon SNS", short: "SNS", icon: "📣",
      plainEnglish: "A broadcast channel: you publish one message to a topic and every subscriber gets its own copy. Subscribers can be queues, functions, web endpoints, email or mobile push.",
      whyItExists: "When one event matters to several systems, the sender should not know about each of them. A topic lets you add or remove consumers without changing the publisher.",
      analogy: "A group chat announcement: you post once and everyone in the group receives it.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "eventbridge"], to: ["sqs", "lambda", "dlq"] },
      config: {
        format: "yaml", title: "Topic with a filtered SQS subscription (CloudFormation excerpt)",
        value: {
          OrderEvents: { Type: "AWS::SNS::Topic", Properties: { TopicName: "order-events" } },
          BillingSub: { Type: "AWS::SNS::Subscription", Properties: {
            TopicArn: "!Ref OrderEvents", Protocol: "sqs",
            Endpoint: "arn:aws:sqs:us-east-1:123456789012:billing-EXAMPLE",
            FilterPolicy: { eventType: ["OrderPlaced"] },
            RedrivePolicy: { deadLetterTargetArn: "arn:aws:sqs:us-east-1:123456789012:billing-sub-dlq-EXAMPLE" } } }
        }
      },
      gotchas: [
        "SNS pushes and does not store messages for later. A subscriber that is down relies on delivery retries, so put an SQS queue between SNS and slow consumers.",
        "The usual fan-out is SNS to several SQS queues. The queue policy must allow the topic to send, or deliveries fail silently with an access denied error.",
        "Subscription filter policies drop messages that do not match. A typo in an attribute name means a subscriber receives nothing.",
        "Publish calls can be throttled (HTTP 429 Throttled) at very high rates, and standard topics can deliver duplicates."
      ],
      gcp: { name: "Cloud Pub/Sub topics", note: "Pub/Sub combines SNS and SQS: one topic with many subscriptions, each with its own backlog, which on AWS needs SNS plus SQS together." },
      resources: ["AWS::SNS::Topic", "AWS::SNS::Subscription"],
      option: {
        summary: "Publish/subscribe topics that fan one message out to many subscribers.",
        pros: ["One publish reaches many consumers", "Filter policies route by message attributes", "Delivers to queues, functions, HTTP, email and push"],
        cons: ["Does not hold a backlog for slow consumers", "Retries are limited, then the message is dropped without a DLQ", "Duplicates possible on standard topics"],
        bestFor: "Broadcasting an event to several independent systems, usually paired with SQS."
      },
      extras: {
        retry: { maxAttempts: 3, visibilityTimeoutS: null, label: "Delivery retries follow the protocol's policy (to SQS and Lambda: 100,015 attempts over 23 days; to HTTP/S, email, SMS and push: about 50 attempts). The widget shows 3 for illustration. If delivery to a subscription still fails, the subscription's redrive policy moves the message to an SQS dead-letter queue. There is no visibility timeout because SNS pushes." }
      },
    },

    eventbridge: {
      id: "eventbridge", tab: "infra", layer: "async", kind: "component", inPath: false, pathNote: "async: off the request path",
      name: "Amazon EventBridge", short: "EventBridge", icon: "🚌",
      plainEnglish: "An event router. Services publish events to a bus, and rules you write match events by their content and send them to targets such as functions, queues or other buses.",
      whyItExists: "As systems grow, services need to react to each other's events without hard-coded connections. EventBridge lets you route by what the event says and also receives events from AWS services and SaaS partners.",
      analogy: "A mailroom sorter who reads each envelope and puts it in the right pigeonholes based on the rules on the wall.",
      connects: { from: ["ecs-fargate", "eks", "lambda", "s3"], to: ["lambda", "sqs", "sns", "dlq"] },
      config: {
        format: "yaml", title: "Rule with a Lambda target and retry policy (CloudFormation excerpt)",
        value: {
          OrderPlacedRule: { Type: "AWS::Events::Rule", Properties: {
            EventBusName: "app-bus",
            EventPattern: { source: ["example.orders"], "detail-type": ["OrderPlaced"] },
            Targets: [{
              Id: "billing", Arn: "arn:aws:lambda:us-east-1:123456789012:function:billing-EXAMPLE",
              RetryPolicy: { MaximumRetryAttempts: 185, MaximumEventAgeInSeconds: 86400 },
              DeadLetterConfig: { Arn: "arn:aws:sqs:us-east-1:123456789012:billing-dlq-EXAMPLE" } }] } }
        }
      },
      gotchas: [
        "An event matching no rule is dropped without any error. Test patterns carefully and keep a catch-all rule that archives events while you build.",
        "By default EventBridge retries a failed target for up to 24 hours or 185 attempts. Without a DLQ on the target, events that run out of retries are lost.",
        "Delivery is at least once and not ordered. Targets must handle duplicates.",
        "Event size is limited (1 MB, billed per 64 KB chunk), so send a reference such as an object key instead of a large payload."
      ],
      gcp: { name: "Eventarc", note: "Eventarc routes events from Google Cloud services to targets; for custom application events on Google Cloud, Pub/Sub is the more common choice." },
      resources: ["AWS::Events::EventBus", "AWS::Events::Rule", "AWS::Events::Archive"],
      option: {
        summary: "Serverless event bus that routes events to targets by content-based rules.",
        pros: ["Routes by event content with no code", "Receives events from AWS services and SaaS partners", "Can archive and replay events"],
        cons: ["At-least-once and unordered", "Lower throughput focus than Kinesis for streams", "Events are small, and unmatched events vanish silently"],
        bestFor: "Event-driven systems where many services react to business events and AWS service events."
      },
      extras: {
        retry: { maxAttempts: 185, visibilityTimeoutS: null, label: "Target retry policy: by default up to 24 hours or 185 attempts with exponential backoff. If all retries fail, the event goes to the target's dead-letter queue when one is configured. There is no visibility timeout." }
      }
    },

    kinesis: {
      id: "kinesis", tab: "infra", layer: "async", kind: "component", inPath: false, pathNote: "async: off the request path",
      name: "Amazon Kinesis Data Streams", short: "Kinesis", icon: "🌊",
      plainEnglish: "A stream: an ordered, replayable log of records that many readers can consume independently. Records are kept for a set time and split across shards (parallel lanes), each keeping its own order.",
      whyItExists: "Some data arrives as a constant, high-volume flow, such as clicks, logs or sensor readings. A stream keeps order per key, lets several consumers read the same data, and lets you replay it after a bug.",
      analogy: "A conveyor belt with a camera recording it: workers pick items off in order, and you can rewind the tape to watch them again.",
      connects: { from: ["ecs-fargate", "eks", "lambda"], to: ["lambda", "ecs-fargate", "eks", "s3", "dlq"] },
      config: {
        format: "yaml", title: "Stream with a Lambda consumer (CloudFormation excerpt)",
        value: {
          Clicks: { Type: "AWS::Kinesis::Stream", Properties: {
            Name: "clicks", RetentionPeriodHours: 24, StreamModeDetails: { StreamMode: "ON_DEMAND" } } },
          Consumer: { Type: "AWS::Lambda::EventSourceMapping", Properties: {
            FunctionName: "!Ref Fn", EventSourceArn: "!GetAtt Clicks.Arn", StartingPosition: "LATEST",
            BatchSize: 100, MaximumRetryAttempts: 3, BisectBatchOnFunctionError: true,
            DestinationConfig: { OnFailure: { Destination: "arn:aws:sqs:us-east-1:123456789012:clicks-failures-EXAMPLE" } } } }
        }
      },
      gotchas: [
        "Order is guaranteed only within a shard, so choose a partition key that spreads load. A hot key overloads one shard and returns ProvisionedThroughputExceededException.",
        "With a Lambda consumer, a failing batch is retried until it succeeds or the records expire, and it blocks the rest of that shard meanwhile. Set MaximumRetryAttempts, enable bisecting and add an on-failure destination.",
        "Records expire after the retention period (24 hours by default). A consumer that falls behind for longer loses data.",
        "It is more work to run than SQS. Use Kinesis when you need ordering, replay or several readers of one stream, not for a simple job queue."
      ],
      gcp: { name: "Cloud Pub/Sub (with ordering keys) or Dataflow", note: "Pub/Sub supports ordering keys and replay by seeking, so it covers many Kinesis use cases; Kafka-style streams on Google Cloud use Managed Service for Apache Kafka." },
      resources: ["AWS::Kinesis::Stream", "AWS::Kinesis::StreamConsumer"],
      option: {
        summary: "Ordered, replayable stream shared by many consumers.",
        pros: ["Order preserved per partition key", "Multiple consumers read the same data", "Replay within the retention window"],
        cons: ["A poison record can block its shard", "More design needed: shards, keys, hot partitions", "Retention is limited, so slow consumers lose data"],
        bestFor: "High-volume event streams such as clickstreams, logs and telemetry that need ordering or replay."
      },
      extras: {
        retry: { maxAttempts: 3, visibilityTimeoutS: null, label: "With Lambda, a failing batch is retried until it succeeds or the records expire, unless MaximumRetryAttempts is set (3 here). After that, details go to an on-failure destination (SQS, SNS or S3). Meanwhile the failing batch blocks its shard. There is no visibility timeout." }
      }
    },

    dlq: {
      id: "dlq", tab: "infra", layer: "async", kind: "component", inPath: false, pathNote: "async: off the request path",
      name: "Dead-letter queue", short: "DLQ", icon: "☠️",
      plainEnglish: "A holding queue for messages that failed too many times. Instead of retrying a bad message forever, the system moves it aside so you can inspect it later.",
      whyItExists: "One malformed message can make a worker fail on every attempt, wasting capacity and hiding other problems. A dead-letter queue isolates that message and keeps the main flow moving, while preserving the data so you can fix and replay it.",
      analogy: "The returns shelf behind a shop counter: items that cannot be delivered are set aside for someone to look at, instead of going round the delivery route again.",
      connects: { from: ["sqs", "sns", "eventbridge", "kinesis"], to: ["cloudwatch", "lambda"] },
      config: {
        format: "yaml", title: "DLQ with an alarm and a longer retention (CloudFormation excerpt)",
        value: {
          OrdersDlq: { Type: "AWS::SQS::Queue", Properties: {
            QueueName: "orders-dlq", MessageRetentionPeriod: 1209600 } },
          DlqAlarm: { Type: "AWS::CloudWatch::Alarm", Properties: {
            Namespace: "AWS/SQS", MetricName: "ApproximateNumberOfMessagesVisible",
            Dimensions: [{ Name: "QueueName", Value: "orders-dlq" }],
            Statistic: "Maximum", Period: 60, EvaluationPeriods: 1,
            Threshold: 0, ComparisonOperator: "GreaterThanThreshold" } }
        }
      },
      gotchas: [
        "A DLQ nobody watches just hides failures. Alarm on ApproximateNumberOfMessagesVisible > 0 and route it to a person.",
        "After you fix the bug, redrive the messages back to the source queue (the SQS console and API support redrive). Replaying without the fix just sends them back to the DLQ.",
        "Retention is counted from when the message was first enqueued, so set the DLQ retention longer than the source queue's, or messages can expire soon after they arrive.",
        "A standard queue needs a standard DLQ and a FIFO queue needs a FIFO DLQ. A mismatch fails at configuration time."
      ],
      gcp: { name: "Pub/Sub dead-letter topic", note: "A Pub/Sub subscription can forward undeliverable messages to a dead-letter topic after a set number of delivery attempts, the same idea as an SQS redrive policy." },
      resources: ["AWS::SQS::Queue"],
      extras: {
        retry: { maxAttempts: 3, visibilityTimeoutS: 30, label: "After 3 failed receives of 30 s each, the message moves here. Nothing consumes it automatically: you alarm, inspect, fix the cause and redrive it to the source queue." }
      }
    }
  });
})(window.CATALOG);
