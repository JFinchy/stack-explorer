/* The big pictures at the top of the Start here and AI tabs. Same shape and geometry checks as the
   System design diagrams (SCHEMA.md §6), drawn by App.createStepDiagram. */
CATALOG.addTabDiagrams({
  start: {
    title: "The whole system",
    summary: "A person uses an app that talks to a server and a database; popularity adds a load balancer, cache, queue and worker; a model handles the fuzzy parts.",
    zones: [
      { label: "IN YOUR HAND", c0: 0, r0: 1, c1: 1, r1: 1, kind: "default" },
      { label: "THE SERVICE YOU RUN", c0: 2, r0: 0, c1: 4, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "you", label: "You", icon: "🙋", col: 0, row: 1, role: "input", tag: "WANT", sub: "do something", glyph: "eye", node: "st-you" },
      { id: "app", label: "App or browser", icon: "📱", col: 1, row: 1, role: "input", tag: "CLIENT", sub: "bits on screen", glyph: "phone", node: "st-client" },
      { id: "lb", label: "Load balancer", icon: "⚖️", col: 2, row: 1, role: "backend", tag: "SCALE", sub: "one front door", glyph: "lb", node: "st-load-balancer" },
      { id: "server", label: "Server", icon: "🖥️", col: 3, row: 1, role: "focal", tag: "CODE", sub: "your rules", glyph: "server", node: "st-server" },
      { id: "cache", label: "Cache", icon: "🚀", col: 3, row: 0, role: "store", tag: "FAST", sub: "popular answers", glyph: "bolt", node: "st-cache" },
      { id: "db", label: "Database", icon: "🗃️", col: 4, row: 1, role: "store", tag: "MEMORY", sub: "the truth", glyph: "db", node: "st-database" },
      { id: "queue", label: "Queue", icon: "📬", col: 3, row: 2, role: "backend", tag: "LATER", sub: "slow jobs wait", glyph: "queue", node: "st-queue" },
      { id: "worker", label: "Worker", icon: "⚙️", col: 4, row: 2, role: "backend", tag: "JOBS", sub: "does slow work", glyph: "worker", node: "st-queue" },
      { id: "model", label: "AI model", icon: "🧠", col: 4, row: 0, role: "external", tag: "PREDICT", sub: "fuzzy problems", glyph: "bot", node: "st-intelligence" }
    ],
    flows: [
      { id: "first", label: "1. First version", steps: [
        { from: "you", to: "app", tag: "TAP", kind: "link", text: "You want your feed, so you tap. The app turns that into bytes." },
        { from: "app", to: "server", tag: "GET /FEED", kind: "link", text: "The bytes cross the network to a server, using HTTP over an encrypted connection." },
        { from: "server", to: "db", tag: "QUERY", kind: "accent", text: "The server checks who you are and asks the database." },
        { from: "server", to: "app", tag: "200 OK", kind: "async", text: "The answer comes back." },
        { from: "app", to: "you", tag: "SHOW", kind: "link", text: "The app draws it. This much is enough for a surprising number of products." }
      ] },
      { id: "scale", label: "2. It gets popular", steps: [
        { from: "app", to: "lb", tag: "REQUEST", kind: "link", text: "One server is not enough, so requests now arrive at a load balancer." },
        { from: "lb", to: "server", tag: "PICK ONE", kind: "default", text: "It hands each request to one of several identical servers." },
        { from: "server", to: "cache", tag: "LOOK FIRST", kind: "accent", text: "Popular answers are kept in a cache, so most reads stop here." },
        { from: "server", to: "db", tag: "ON A MISS", kind: "default", text: "Only a miss goes to the database, which may now have copies or shards." },
        { from: "server", to: "queue", tag: "ADD JOB", kind: "async", text: "Slow work, such as resizing a photo, is written to a queue. You get an answer now." },
        { from: "queue", to: "worker", tag: "TAKE JOB", kind: "async", text: "A worker takes jobs at its own pace." },
        { from: "worker", to: "db", tag: "SAVE", kind: "default", text: "It saves the result, ready for next time." }
      ] },
      { id: "ai", label: "3. Add AI", steps: [
        { from: "app", to: "server", tag: "ASK", kind: "link", text: "You ask a question in plain words." },
        { from: "server", to: "db", tag: "FETCH FACTS", kind: "default", text: "Your server looks up the relevant facts, only the ones you are allowed to see." },
        { from: "server", to: "model", tag: "PROMPT+FACTS", kind: "accent", text: "It sends the question and the facts to a model." },
        { from: "model", to: "server", tag: "REPLY", kind: "async", text: "The model predicts an answer. It can be wrong, so check what matters." },
        { from: "server", to: "app", tag: "STREAM", kind: "link", text: "The words stream back as they arrive." }
      ] }
    ]
  },
  ai: {
    title: "Three places to work with AI",
    summary: "From a chat app where you copy answers, to a terminal agent that edits your repository, to a remote agent that opens a pull request.",
    zones: [
      { label: "YOUR LAPTOP", c0: 0, r0: 0, c1: 1, r1: 1, kind: "default" },
      { label: "CLOUD MACHINE", c0: 4, r0: 0, c1: 4, r1: 2, kind: "security" },
      { label: "PROVIDER", c0: 2, r0: 0, c1: 2, r1: 0, kind: "default" }
    ],
    nodes: [
      { id: "you", label: "You", icon: "🙋", col: 0, row: 2, role: "input", tag: "DEV", sub: "decide and check", glyph: "eye" },
      { id: "chat", label: "Chat app", icon: "💬", col: 0, row: 0, role: "backend", tag: "APP", sub: "talk and paste", glyph: "browser", node: "ai-desktop" },
      { id: "term", label: "Terminal agent", icon: "⌨️", col: 1, row: 1, role: "focal", tag: "AGENT", sub: "acts as you", glyph: "terminal", node: "ai-terminal" },
      { id: "repo", label: "Your repository", icon: "📁", col: 1, row: 0, role: "store", tag: "CODE", sub: "files and tests", glyph: "code", node: "ai-tools" },
      { id: "remote", label: "Remote agent", icon: "☁️", col: 4, row: 0, role: "backend", tag: "AGENT", sub: "works without you", glyph: "bot", node: "ai-remote" },
      { id: "sandbox", label: "Sandbox", icon: "🚧", col: 4, row: 2, role: "store", tag: "BOX", sub: "scoped access", glyph: "lock", node: "ai-permissions" },
      { id: "pr", label: "Pull request", icon: "🔀", col: 2, row: 2, role: "external", tag: "REVIEW", sub: "where you check", glyph: "pkg", node: "ai-step-review" },
      { id: "model", label: "Model", icon: "🧠", col: 2, row: 0, role: "external", tag: "LLM", sub: "predicts replies", glyph: "server", node: "ai-model" }
    ],
    flows: [
      { id: "desktop", label: "Desktop app", steps: [
        { from: "you", to: "chat", tag: "ASK", kind: "link", text: "You describe the problem and paste or attach what matters." },
        { from: "chat", to: "model", tag: "PROMPT", kind: "default", text: "The app sends the whole conversation to the model." },
        { from: "model", to: "chat", tag: "ANSWER", kind: "async", text: "The reply comes back as text." },
        { from: "chat", to: "you", tag: "YOU COPY", kind: "accent", text: "You carry it into your project and find out whether it works." }
      ] },
      { id: "terminal", label: "Terminal agent", steps: [
        { from: "you", to: "term", tag: "GIVE A TASK", kind: "link", text: "You state the goal and how to tell it is done." },
        { from: "term", to: "model", tag: "CONTEXT", kind: "default", text: "The agent sends the task, project rules and tool list." },
        { from: "model", to: "term", tag: "TOOL CALL", kind: "async", text: "The model asks to read a file or run a command." },
        { from: "term", to: "repo", tag: "EDIT + TEST", kind: "accent", text: "The agent does it, asking you first for risky actions." },
        { from: "repo", to: "term", tag: "OUTPUT", kind: "async", text: "Test output goes back into the loop until the task passes." },
        { from: "term", to: "you", tag: "DIFF", kind: "link", text: "You review the change." }
      ] },
      { id: "remote", label: "Remote agent", steps: [
        { from: "you", to: "remote", tag: "HAND OFF", kind: "link", text: "You write a brief and close the laptop." },
        { from: "remote", to: "model", tag: "CONTEXT", kind: "default", text: "The same loop runs, on a machine in the cloud." },
        { from: "model", to: "remote", tag: "TOOL CALL", kind: "async", text: "The model asks for the next action." },
        { from: "remote", to: "sandbox", tag: "RUN", kind: "accent", text: "It runs inside a sandbox with only the network and secrets you allowed." },
        { from: "sandbox", to: "pr", tag: "PR", kind: "default", text: "The result arrives as a pull request." },
        { from: "pr", to: "you", tag: "REVIEW", kind: "link", text: "You read it and decide whether to merge." }
      ] }
    ]
  }
});
/* Two more pictures: inside a model service (AI tab) and secrets with Vault (Security tab). */
CATALOG.addTabDiagrams({
  "ai-inference": {
    title: "Inside the model service",
    summary: "A prompt passes checks and a load balancer, waits for the scheduler, is read in prefill, then written token by token while the KV cache saves earlier work.",
    zones: [ { label: "ONE REPLICA", c0: 0, r0: 0, c1: 3, r1: 1, kind: "default" } ],
    nodes: [
      { id: "app", label: "Your app", icon: "📱", col: 0, row: 2, role: "input", tag: "CLIENT", sub: "sends the prompt", glyph: "terminal", node: "ai-context" },
      { id: "api", label: "API endpoint", icon: "🚪", col: 1, row: 2, role: "backend", tag: "CHECK", sub: "auth and rate limits", glyph: "lock", node: "ai-rate-limits" },
      { id: "router", label: "Load balancer", icon: "⚖️", col: 3, row: 2, role: "backend", tag: "ROUTE", sub: "picks a replica", glyph: "lb", node: "inf-replicas" },
      { id: "sched", label: "Scheduler", icon: "🚌", col: 3, row: 1, role: "backend", tag: "BATCH", sub: "who runs next", glyph: "queue", node: "inf-batching" },
      { id: "prefill", label: "Prefill", icon: "📥", col: 1, row: 1, role: "backend", tag: "PROMPT", sub: "reads it all at once", glyph: "bolt", node: "inf-prefill-decode" },
      { id: "kv", label: "KV cache", icon: "🧮", col: 0, row: 0, role: "store", tag: "MEMORY", sub: "saved work", glyph: "db", node: "inf-kv-cache" },
      { id: "decode", label: "Decode", icon: "🧠", col: 0, row: 1, role: "focal", tag: "TOKENS", sub: "one token per step", glyph: "bot", node: "inf-prefill-decode" },
      { id: "scaler", label: "Autoscaler", icon: "📈", col: 4, row: 0, role: "backend", tag: "SCALE", sub: "watches the queue", glyph: "eye", node: "inf-replicas" },
      { id: "replica", label: "New replica", icon: "🖥️", col: 4, row: 1, role: "external", tag: "COLD", sub: "loads weights first", glyph: "server", node: "inf-replicas" }
    ],
    flows: [
      { id: "reply", label: "One reply", steps: [
        { from: "app", to: "api", tag: "PROMPT", kind: "link", text: "Your app sends the whole conversation, not only the last message." },
        { from: "api", to: "router", tag: "ALLOWED", kind: "default", text: "The service checks your key, the input and your rate limit." },
        { from: "router", to: "sched", tag: "TOKEN IDS", kind: "default", text: "A replica is chosen, the text becomes token ids, and they join its queue." },
        { from: "sched", to: "prefill", tag: "ADMIT", kind: "default", text: "When there is room on the GPU the scheduler adds your request to the batch." },
        { from: "prefill", to: "kv", tag: "STORE", kind: "default", text: "Prefill reads the whole prompt and saves the keys and values it computed." },
        { from: "prefill", to: "decode", tag: "1ST TOKEN", kind: "accent", text: "It produces the first token. Everything up to here is your time to first token." },
        { from: "decode", to: "kv", tag: "REUSE + ADD", kind: "accent", text: "Each new token reuses the cache and adds to it, so the cache grows with the reply." },
        { from: "decode", to: "app", tag: "STREAM", kind: "async", text: "Tokens stream back as they are made, until a stop token or the length limit." }
      ] },
      { id: "spike", label: "A traffic spike", steps: [
        { from: "app", to: "api", tag: "BURST", kind: "link", text: "Many people ask at once. Over your limit, the service answers 429." },
        { from: "api", to: "router", tag: "REQUESTS", kind: "default", text: "The rest are spread over the replicas that are running." },
        { from: "router", to: "sched", tag: "QUEUE GROWS", kind: "default", text: "Batches are full, so new requests wait before the model even starts." },
        { from: "sched", to: "scaler", tag: "WAIT IS UP", kind: "async", text: "The autoscaler sees longer waits and a fuller KV cache." },
        { from: "scaler", to: "replica", tag: "START", kind: "accent", text: "It starts a replica, which must load the weights before it can help: the cold start." },
        { from: "router", to: "replica", tag: "WHEN WARM", kind: "default", text: "Once ready it takes traffic. When things calm down it is drained, then stopped." }
      ] }
    ]
  },
  "sec-secrets": {
    title: "Secrets without keeping them",
    summary: "A pod logs in to Vault with its own identity, receives a temporary database login, and the login is dropped when its lease ends.",
    zones: [ { label: "YOUR POD", c0: 0, r0: 1, c1: 1, r1: 2, kind: "default" } ],
    nodes: [
      { id: "app", label: "Your app", icon: "📦", col: 0, row: 1, role: "input", tag: "APP", sub: "needs a password", glyph: "terminal", node: "sec-delivery" },
      { id: "agent", label: "Vault Agent", icon: "📮", col: 1, row: 2, role: "backend", tag: "SIDECAR", sub: "logs in and renews", glyph: "worker", node: "sec-delivery" },
      { id: "files", label: "Secret file", icon: "📄", col: 0, row: 2, role: "store", tag: "FILE", sub: "in a shared volume", glyph: "pkg", node: "sec-delivery" },
      { id: "vault", label: "Vault", icon: "🏦", col: 1, row: 0, role: "focal", tag: "VAULT", sub: "checks then issues", glyph: "lock", node: "sec-vault" },
      { id: "k8s", label: "Kubernetes API", icon: "☸️", col: 2, row: 1, role: "external", tag: "VERIFY", sub: "confirms identity", glyph: "server", node: "sec-auth-method" },
      { id: "db", label: "Database", icon: "🗃️", col: 3, row: 0, role: "store", tag: "DATA", sub: "gets a new user", glyph: "db", node: "sec-dynamic" }
    ],
    flows: [
      { id: "dynamic", label: "A temporary password", steps: [
        { from: "app", to: "vault", tag: "LOG IN", kind: "link", text: "The app presents its Kubernetes service account token. It holds no Vault password." },
        { from: "vault", to: "k8s", tag: "IS IT REAL?", kind: "default", text: "Vault checks the token and matches it to a role naming allowed accounts and namespaces." },
        { from: "vault", to: "app", tag: "TOKEN + TTL", kind: "async", text: "The app gets a short-lived Vault token tied to its policies." },
        { from: "app", to: "vault", tag: "ASK DB LOGIN", kind: "link", text: "It asks for database/creds/backend. A policy must allow reading that path, or it gets 403." },
        { from: "vault", to: "db", tag: "CREATE USER", kind: "accent", text: "Vault creates a new database user with only the rights the role describes." },
        { from: "vault", to: "app", tag: "LOGIN + LEASE", kind: "async", text: "The username and password come back with a lease and an expiry." },
        { from: "app", to: "db", tag: "CONNECT", kind: "link", text: "The app talks to the database directly. Queries do not pass through Vault." },
        { from: "vault", to: "db", tag: "DROP USER", kind: "default", text: "When the lease ends or is revoked, Vault removes the user." }
      ] },
      { id: "agent", label: "Delivered as a file", steps: [
        { from: "agent", to: "vault", tag: "LOG IN", kind: "link", text: "A helper beside your app logs in with the pod's identity, so the app needs no Vault code." },
        { from: "vault", to: "agent", tag: "SECRET", kind: "async", text: "It receives the secrets the policy allows." },
        { from: "agent", to: "files", tag: "WRITE", kind: "default", text: "It renders them into files, using a template." },
        { from: "app", to: "files", tag: "READ", kind: "default", text: "Your app reads an ordinary file." },
        { from: "agent", to: "vault", tag: "RENEW", kind: "accent", text: "The agent renews and rewrites. Your app still has to reload the file to notice." }
      ] }
    ]
  }
});
