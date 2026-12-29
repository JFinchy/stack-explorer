/* start-nodes.js: nodes for the Start here tab, plus the data for the "pick a need" widget. */
(function (C) {
  "use strict";

  function add(layer, id, o) {
    var n = {
      id: id, tab: "start", layer: layer, kind: o.kind || "pattern",
      name: o.name, short: o.short || o.name, icon: o.icon,
      plainEnglish: o.plain, whyItExists: o.why, analogy: o.like,
      connects: { from: o.from || [], to: o.to || [] },
      config: { format: "code", lang: o.lang || "text", title: o.title, value: o.code },
      gotchas: o.gotchas,
      standard: { name: o.deeper[0], note: o.deeper[1] }
    };
    if (o.offpath) { n.inPath = false; n.pathNote = o.offpath; }
    if (o.extras) n.extras = o.extras;
    var x = {}; x[id] = n; C.addNodes(x);
  }

  // ---------- 1. computer ----------
  add("st-computer", "st-you", { name: "A person who wants something", short: "You", icon: "🙋",
    plain: "Every system starts here: someone wants to find, send, buy, remember or make something.",
    why: "Knowing the want tells you what to build and what can be skipped.",
    like: "Nobody wants a drill; they want the hole.",
    to: ["st-bits"],
    title: "Turn a want into requirements", code: "Want:     \"show my friends this photo\"\nDoes:     upload, list, view\nMust be:  private to friends, quick on a phone\nHow many: 10 people or 10 million?",
    gotchas: ["Picking technology before the want leads to building the wrong thing.", "\"How many and how fast\" changes the design more than the feature list."],
    deeper: ["System design tab", "Each question there starts from requirements like these."] });

  add("st-computer", "st-bits", { name: "Bits and bytes", short: "Bits", icon: "🔢",
    plain: "A bit is a 0 or a 1. Eight of them make a byte. Text, photos, music and programs are all long rows of bytes.",
    why: "Electronics can reliably tell two states apart, and agreed codes give those states meaning.",
    like: "Morse code: two signals that can spell anything once both sides know the table.",
    from: ["st-you"], to: ["st-cpu"],
    title: "Same bytes, different meanings", code: "byte 01000001\n  as a number   65\n  as text       \"A\"\n  as a colour   part of one pixel\nThe file format or protocol says which.",
    gotchas: ["Reading bytes with the wrong encoding gives garbled text like \"Ã©\".", "Numbers have a fixed size: overflowing it wraps around or throws an error.", "0.1 + 0.2 is not exactly 0.3 in binary floating point: store money as whole cents."],
    deeper: ["UTF-8 and binary formats", "Try the widget below this band."] });

  add("st-computer", "st-cpu", { kind: "component", name: "Processor (CPU)", short: "CPU", icon: "🧮",
    plain: "The part that carries out instructions: add, compare, move, jump. It does very simple steps, billions of times a second.",
    why: "Any task, broken into small enough steps, can be done by one general machine.",
    like: "A very fast cook who follows the recipe literally.",
    from: ["st-bits", "st-memory"], to: ["st-program"],
    title: "What \"total = price * 2\" becomes", code: "LOAD  price   -> register\nMUL   register, 2\nSTORE register -> total",
    gotchas: ["A CPU at 100% makes everything queue, and requests time out.", "More cores help only if the work can be split."],
    deeper: ["Compute on the Infrastructure tab", "Cloud \"vCPUs\" are slices of these."] });

  add("st-computer", "st-memory", { kind: "component", name: "Memory (RAM)", short: "Memory", icon: "⚡", offpath: "fast and forgotten",
    plain: "Fast working space for whatever is being used right now. It empties when the power goes off.",
    why: "The processor would sit idle if every number had to come from disk.",
    like: "Your desk: instant to reach, cleared every night.",
    to: ["st-cpu"],
    title: "Rough speeds", code: "CPU cache   ~ 1 ns\nRAM         ~ 100 ns\nSSD read    ~ 100 microseconds\nnetwork to another continent ~ 100 ms",
    gotchas: ["Running out gets the process killed (out of memory, exit code 137 in containers).", "A memory leak grows until a restart."],
    deeper: ["Caching on the Infrastructure tab", "A cache is just keeping things in memory on purpose."] });

  add("st-computer", "st-storage", { kind: "component", name: "Storage (disk)", short: "Storage", icon: "💾", offpath: "slow and kept",
    plain: "Where files stay when the power is off. Much bigger than memory, and much slower.",
    why: "People expect what they saved to still be there tomorrow.",
    like: "A filing cabinet in the next room.",
    to: ["st-memory"],
    title: "Kinds you will meet", code: "file system    folders and files on one machine\nblock storage  a disk for a server or database\nobject storage files by name over HTTP (such as S3)",
    gotchas: ["A full disk makes writes fail, often taking the database down.", "One disk is not a backup."],
    deeper: ["S3 and databases on the Infrastructure tab", "Durability comes from keeping several copies."] });

  add("st-computer", "st-program", { kind: "component", name: "Program and operating system", short: "Program", icon: "⚙️",
    plain: "A program is a saved list of instructions. The operating system runs many of them at once and shares out the processor, memory and disk.",
    why: "Without a referee, one program could use everything or read another's data.",
    like: "A building manager renting rooms and keeping tenants out of each other's.",
    from: ["st-cpu"], to: ["st-address"],
    title: "Running program = process", lang: "bash", code: "node server.js          # start a process\nps aux | grep node      # see it\nkill <pid>              # ask it to stop\nenv PORT=3000 node server.js   # configure it",
    gotchas: ["\"Address already in use\" means another process holds that port.", "A crash loses whatever was only in memory."],
    deeper: ["Containers on the Infrastructure tab", "A container is a process with a fenced-off view of the machine."] });

  // ---------- 2. network ----------
  add("st-network", "st-address", { kind: "component", name: "Network card and IP address", short: "IP address", icon: "📡",
    plain: "Hardware that sends bytes by cable or radio, and a number that says where on the network a computer is.",
    why: "To send something you need a way out and a destination.",
    like: "A postbox and a street address.",
    from: ["st-program"], to: ["st-protocols"],
    title: "Address plus port", code: "203.0.113.7 : 443\n     which machine : which program\n\nBytes travel as small packets through routers,\neach one passing them closer.",
    gotchas: ["Home and office addresses are private; a router translates them, so outsiders cannot call in.", "A connection timeout often means a firewall silently dropped the packets."],
    deeper: ["Network boundary on the Infrastructure tab", "VPCs, subnets and firewalls are this idea with walls."] });

  add("st-network", "st-names", { kind: "component", name: "Names (DNS)", short: "DNS", icon: "📖", offpath: "looked up first",
    plain: "Turns a name people can remember, like example.com, into the IP address computers use.",
    why: "Addresses change and are hard to remember; names stay.",
    like: "The contacts list on your phone.",
    to: ["st-address"],
    title: "Ask for yourself", lang: "bash", code: "dig +short example.com\n# -> one or more IP addresses",
    gotchas: ["Changes take time to spread because answers are cached for their TTL.", "NXDOMAIN means the name does not exist."],
    deeper: ["Route 53 on the Infrastructure tab", "Watch the white DNS pulse there."] });

  add("st-network", "st-protocols", { name: "Protocols: TCP, TLS, HTTP", short: "Protocols", icon: "🤝",
    plain: "Agreed rules for talking. One makes sure all the bytes arrive in order, one keeps them secret, one says what is being asked.",
    why: "Networks lose and reorder packets, and strangers can listen.",
    like: "A phone call: dial, confirm who it is, then speak a shared language.",
    from: ["st-address"], to: ["st-server"],
    title: "Layers, bottom to top", code: "IP     gets packets to the machine\nTCP    in order, none lost   (QUIC does this for HTTP/3)\nTLS    encrypted, and proof of who the server is\nHTTP   GET /photos  ->  200 OK",
    gotchas: ["A certificate error means the identity check failed: do not click past it.", "HTTP status tells whose fault it is: 4xx the request, 5xx the server."],
    deeper: ["Connection and protocols on the Frontend tab", "Step through the TLS handshake there."] });

  // ---------- 3. serving ----------
  add("st-serve", "st-client", { kind: "component", name: "Client (browser or app)", short: "Client", icon: "📱", offpath: "asks",
    plain: "The program in the person's hand that asks a server for things and shows the answer.",
    why: "People need a screen and buttons; the shared data lives elsewhere.",
    like: "The customer at a counter.",
    to: ["st-server"],
    title: "Asking", lang: "js", code: "const res = await fetch(\"/photos\");\nif (res.ok) show(await res.json());",
    gotchas: ["Users can change anything on the client: check permissions on the server.", "Offline and slow networks are normal; show a state for them."],
    deeper: ["Frontend tab", "How a page is delivered and drawn."] });

  add("st-serve", "st-server", { kind: "component", name: "Server", icon: "🖥️",
    plain: "A program that waits for requests from many people and answers them, on a computer that stays on.",
    why: "Sharing needs one place everyone can reach, with rules about who may do what.",
    like: "A librarian at the desk.",
    from: ["st-protocols", "st-client"], to: ["st-database"],
    title: "The smallest server", lang: "js", code: "import { createServer } from \"node:http\";\n\ncreateServer((req, res) => {\n  res.writeHead(200, { \"content-type\": \"text/plain\" });\n  res.end(\"hello\");\n}).listen(3000);",
    gotchas: ["An unhandled error returns 500; a crashed server returns nothing, and a proxy shows 502.", "Keep no per-user state in memory if you want more than one server."],
    deeper: ["Compute on the Infrastructure tab", "Containers and functions are ways to run this."] });

  add("st-serve", "st-database", { kind: "component", name: "Database", icon: "🗃️",
    plain: "A program that stores data safely and lets many users read and change it at once without corrupting it.",
    why: "Plain files break when two people write together or the power fails halfway.",
    like: "A bank's ledger with a strict clerk.",
    from: ["st-server"], to: ["st-load-balancer"],
    title: "All or nothing", lang: "sql", code: "BEGIN;\nUPDATE accounts SET cents = cents - 500 WHERE id = 1;\nUPDATE accounts SET cents = cents + 500 WHERE id = 2;\nCOMMIT;   -- both happen, or neither",
    gotchas: ["Without an index a query reads every row and gets slower as data grows.", "Too many connections give errors long before the disk is full."],
    deeper: ["Data on the Infrastructure tab", "Band 5 below shows which shapes fit which wants."] });

  // ---------- 4. scale ----------
  add("st-scale", "st-load-balancer", { kind: "component", name: "More servers and a load balancer", short: "Load balance", icon: "⚖️",
    plain: "Run several identical servers and put one front door before them that spreads requests out.",
    why: "Fixes too many requests, and survives one server dying.",
    like: "Opening more checkout lanes with someone directing the queue.",
    from: ["st-database"], to: ["st-cache"],
    title: "Before and after", code: "before: users -> server\nafter:  users -> balancer -> server A\n                          -> server B",
    gotchas: ["It does not help a slow database: all the new servers hit the same one.", "No healthy server behind it returns 503."],
    deeper: ["Load balancing on the Infrastructure tab", "Compare ALB, NLB and API Gateway."] });

  add("st-scale", "st-cache", { kind: "component", name: "Cache", icon: "🚀",
    plain: "Keep a copy of popular answers somewhere fast or close, instead of working them out again.",
    why: "Fixes the same reads repeated thousands of times, and long distances.",
    like: "Keeping milk in the fridge instead of visiting the farm.",
    from: ["st-load-balancer"], to: ["st-queue"],
    title: "Cache-aside", lang: "js", code: "let v = await cache.get(key);\nif (v == null) {\n  v = await db.load(key);\n  await cache.set(key, v, { ttl: 60 });\n}",
    gotchas: ["Stale data: decide how old is acceptable.", "When a popular key expires, many requests hit the database at once."],
    deeper: ["Caching band and the CDN", "Both on the Infrastructure tab."] });

  add("st-scale", "st-queue", { kind: "component", name: "Queue and background workers", short: "Queue", icon: "📬",
    plain: "Write down the slow job, answer the user now, and let a worker do it in turn.",
    why: "Fixes slow work and sudden spikes: emails, video processing, reports.",
    like: "An order ticket on the kitchen rail.",
    from: ["st-cache"], to: ["st-copies"],
    title: "Accept, then do", code: "POST /videos  -> save file, add job, reply 202 Accepted\nworker        -> take job, transcode, mark done\nfailed 5x     -> dead-letter queue",
    gotchas: ["Jobs can be delivered twice: make them safe to repeat.", "A queue that only grows means workers cannot keep up."],
    deeper: ["Async messaging on the Infrastructure tab", "SQS, SNS, EventBridge, Kafka."] });

  add("st-scale", "st-copies", { name: "Replicas and sharding", short: "Copy & split", icon: "🧩",
    plain: "Copy the database so more machines can answer reads, and split it into parts when one machine cannot hold or write it all.",
    why: "Fixes too much data and too many reads or writes, and survives a machine failing.",
    like: "Photocopies of a popular book; an encyclopedia split into volumes.",
    from: ["st-queue"], to: ["st-shipping"],
    title: "Which problem, which fix", code: "too many reads      -> read replicas\nmachine might die   -> standby copy\ntoo big / too many writes -> shard by a key",
    gotchas: ["Replicas lag, so a user may not see their own change right away.", "A bad shard key sends most traffic to one shard (a hot spot)."],
    deeper: ["System design building blocks", "Replication, sharding, consistent hashing."] });

  // ---------- 5. data shapes ----------
  function shape(id, icon, name, short, plain, why, like, code, gotchas, deeper) {
    add("st-data", id, { icon: icon, name: name, short: short, plain: plain, why: why, like: like, from: ["st-database"],
      offpath: "a shape for data", title: "The idea", code: code, gotchas: gotchas, deeper: deeper });
  }
  shape("ds-hash", "🔑", "Hash table (key-value)", "Hash table", "Give it a key and it goes straight to the value, however many items there are.",
    "Finding one thing by its exact id is the most common request of all.", "A coat check: hand in the ticket, get your coat.",
    "set(\"session:9f\", user)\nget(\"session:9f\")   about the same time for 10 or 10 million",
    ["It cannot answer \"all keys between A and C\".", "One very popular key overloads one machine."], ["DynamoDB, Valkey/Redis", "Caching and Data bands."]);
  shape("ds-btree", "🌳", "B-tree index", "B-tree", "Keeps keys in sorted order in a shallow tree, so finding one, or a range, takes only a few steps.",
    "Databases on disk need to find rows without reading them all.", "The tabs in a dictionary.",
    "CREATE INDEX ON orders (user_id, created_at);\n-- \"this user's orders since May\" is now quick",
    ["Each index slows writes and uses space.", "Column order matters in a combined index."], ["PostgreSQL, MySQL", "Relational databases."]);
  shape("ds-log", "📜", "Append-only log", "Log", "New entries are only added at the end, in order. Readers remember how far they have got.",
    "Keeps a history of what happened, and lets many consumers read at their own pace.", "A diary: you never rewrite yesterday.",
    "0 order_created\n1 payment_taken\n2 order_shipped\nconsumer A at 2, consumer B at 0",
    ["It grows forever unless you set retention.", "Order is only guaranteed within one partition."], ["Kafka, Kinesis", "Async messaging band."]);
  shape("ds-sorted-set", "🏆", "Sorted set", "Sorted set", "Items with scores, kept in score order, so the top ten is always ready.",
    "Sorting millions of rows on every page view is too slow.", "A leaderboard that rearranges itself.",
    "ZADD scores 420 \"ana\"\nZREVRANGE scores 0 9 WITHSCORES   -- top 10",
    ["It lives in memory: keep the source of truth elsewhere.", "Decide how ties are broken."], ["Valkey/Redis", "The leaderboard system design question."]);
  shape("ds-inverted", "🔤", "Inverted index (search)", "Search index", "A list, for every word, of which documents contain it.",
    "\"Find documents mentioning refunds\" would otherwise mean reading every document.", "The index at the back of a book.",
    "refund  -> [doc 3, doc 9]\npolicy  -> [doc 1, doc 3]\n\"refund policy\" -> doc 3",
    ["The index trails the database slightly.", "Typos and word forms need configuration."], ["OpenSearch, Elasticsearch, PostgreSQL full-text", "Search, beside the Data band."]);
  shape("ds-geo", "📍", "Geospatial index", "Geo index", "Turns a position into a code where nearby places share a prefix or a cell.",
    "\"Drivers near me\" cannot compare against every driver on Earth.", "Postcodes: similar codes, nearby streets.",
    "lat,lon -> cell \"9q8yy\"\nlook in that cell and its neighbours",
    ["Neighbours can sit across a cell border: search adjacent cells too.", "Moving objects mean constant updates."], ["PostGIS, geohash, H3, S2", "The ride-hailing system design question."]);
  shape("ds-graph", "🕸️", "Graph", "Graph", "Things and the links between them, built for following links several steps out.",
    "\"Friends of friends\" or \"what depends on this\" is about relationships, not rows.", "A map of who knows whom.",
    "ana -follows-> ben -follows-> cy\n\"who might ana know?\" -> walk two steps",
    ["Very connected nodes make traversals explode.", "A relational database handles one or two hops well enough."], ["Neo4j, Amazon Neptune", "Reach for it when link-following is the main question."]);
  shape("ds-vector", "🧭", "Vector index", "Vector index", "Stores lists of numbers that stand for meaning, and finds the closest ones.",
    "People ask for things \"like this\", not only things spelled like this.", "A record shop where similar music is shelved together.",
    "embed(\"cancel plan\")  -> [0.12, -0.80, ...]\nfind the nearest stored vectors",
    ["Results are approximate by design.", "Changing the embedding model means rebuilding the index."], ["pgvector, OpenSearch k-NN", "See Retrieval on the AI tab."]);

  // ---------- 6. beyond ----------
  add("st-beyond", "st-shipping", { name: "Shipping changes safely", short: "Shipping", icon: "🚢",
    plain: "Version the code, test it automatically, release it gradually and be able to undo it.",
    why: "Most outages start with a change.",
    like: "Tasting a spoonful before serving the pot.",
    from: ["st-copies"], to: ["st-protecting"],
    title: "The short version", code: "branch -> review -> tests -> build once\n-> staging -> 5% of users -> everyone\nsomething wrong? roll back",
    gotchas: ["A database change cannot always be rolled back: add first, remove later.", "Without monitoring you learn from your users."],
    deeper: ["Delivery tab", "Follow one change from laptop to production."] });

  add("st-beyond", "st-protecting", { name: "Protecting it", short: "Security", icon: "🔒",
    plain: "Check who is asking and what they may do, and assume some requests are hostile.",
    why: "Anything on the internet is probed within minutes.",
    like: "Locks on the doors and also on the cash drawer.",
    from: ["st-shipping"], to: ["st-intelligence"],
    title: "First five habits", code: "1. HTTPS everywhere\n2. check permission for every object\n3. never build SQL from user text\n4. keep secrets out of code\n5. update dependencies",
    gotchas: ["401 means not signed in, 403 means not allowed: do not confuse the checks.", "Hiding a button is not security."],
    deeper: ["Security tab", "Walk through real attacks and defences."] });

  add("st-beyond", "st-intelligence", { kind: "component", name: "Models that predict", short: "AI", icon: "🧠",
    plain: "For fuzzy problems, such as understanding a sentence, a model trained on examples predicts an answer instead of following written rules.",
    why: "Nobody can write an if-statement for every way people phrase a question.",
    like: "Recognizing a friend's handwriting: hard to write rules for, easy after enough examples.",
    from: ["st-protecting"], to: ["ai-model"],
    title: "Rules or a model?", code: "rules:  tax = price * 0.2              exact, testable\nmodel:  \"is this review angry?\"       judgement\nUse code wherever code can do it.",
    gotchas: ["It can be confidently wrong: design for that, and measure it.", "Calls are slow and cost money compared with ordinary code."],
    deeper: ["AI tab", "Tools, model access and evaluation."] });

  // ---------- rail ----------
  add("st-rail", "st-latency", { name: "Distance and waiting", short: "Latency", icon: "⏱️", offpath: "every step",
    plain: "Every step takes time, and going further takes much longer: memory is nanoseconds, another continent is a tenth of a second.",
    why: "Most performance work is removing or shortening trips.",
    like: "Reaching for a pen on your desk versus flying to fetch it.",
    from: ["st-memory"],
    title: "Order of magnitude", code: "RAM        100 ns\nSSD        100 us    (1,000x RAM)\nsame data centre   ~1 ms\nacross an ocean    ~100 ms",
    gotchas: ["Many small requests in a row add up (N+1).", "A timeout shows as 504 at a gateway."],
    deeper: ["Frontend tab widgets", "Count round trips before the first byte."] });

  add("st-rail", "st-tradeoffs", { name: "Trade-offs", icon: "🔁", offpath: "every step",
    plain: "Each fix costs something: money, freshness, simplicity or speed. There is no best design, only a fitting one.",
    why: "Knowing what you gave up tells you where it will break.",
    like: "A bigger car carries more and parks worse.",
    from: ["st-you"],
    title: "Questions to ask", code: "What does it fix?\nWhat new thing can fail?\nWhat do I pay, in money and attention?\nDo I need it yet?",
    gotchas: ["Adding scale tools before you need them adds failures for nothing.", "A simple design you understand beats a clever one you cannot debug."],
    deeper: ["System design tab", "Every question lists its trade-offs."] });
})(window.CATALOG);
