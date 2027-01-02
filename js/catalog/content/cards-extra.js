/* Small pictures and deeper links for cards on Start here, Computers, Containers and LLMs. See C.addCards in core.js. */
(function (C) {
  "use strict";
  function F(cap) { return { pic: { flow: [].slice.call(arguments, 1), cap: cap } }; }
  function K(cap) { return { pic: { stack: [].slice.call(arguments, 1), cap: cap } }; }
  function V(cap) { return { pic: { split: [].slice.call(arguments, 1), cap: cap } }; }
  function R(cap, rows) { return { pic: { rows: rows, cap: cap } }; }
  function loop(c, text) { c.pic.loop = text; return c; }
  function D(c) { c.deeper = [].slice.call(arguments, 1); return c; }
  function PC(c, pros, cons, best, avoid) { c.choice = { pros: pros, cons: cons, bestFor: best, avoid: avoid }; return c; }

  // ---------- Start here ----------
  C.addCards({
    "st-you": F("Start from the left, always.", "A want|\"share this photo\"", "*What it must do|upload, list, view", "How many, how fast|10 people or 10 million", "Technology|chosen last"),
    "st-bits": D(R("The same eight switches, read two ways.", [["bits", "as a number", "as text"], ["01000001", "65", "*A"], ["01000010", "66", "*B"], ["00100001", "33", "*!"]]), ["Keep going", ["pc-cpu|what does the arithmetic", "llm-tokenizer|how an AI turns bytes into words"]]),
    "st-cpu": D(loop(F("", "Fetch|read the next step", "Decode|what does it ask?", "*Execute|do it"), "billions of times a second"), ["Keep going", ["pc-cpu|the same part, in depth", "pc-cores|doing several things at once", "pc-gpu|thousands of small workers"]]),
    "st-memory": D(V("", ["*Memory", ["fast", "small", "empty after power off"]], ["Storage", ["slower", "large", "keeps everything"]]), ["Keep going", ["pc-ram|inside the memory stick", "pc-cache|even closer to the processor", "st-cache|the same idea between servers"]]),
    "st-storage": D(V("Three ways to store the same bytes.", ["Files", ["folders and names", "one machine"]], ["Blocks", ["a bare disk", "for databases"]], ["Objects", ["by name over HTTP", "any size"]]), ["Keep going", ["pc-storage|SSD and hard disk", "s3|object storage on AWS", "st-database|when you need to search it"]]),
    "st-program": D(K("The operating system shares one machine between many programs.", "*Programs|browser, editor, your server", "Operating system|takes turns, keeps them apart", "Hardware|processor, memory, disk"), ["Keep going", ["pc-os|what an operating system does", "ct-namespaces|walls around one program", "ct-container|a program in its own room"]]),
    "st-address": D(F("The address finds the machine, the port finds the program.", "Your computer", ">203.0.113.7", "*The right machine", ">port 443", "The web server on it"), ["Keep going", ["pc-mac|two addresses, two jobs", "pc-nat|many devices, one address", "vpc|private addresses in the cloud"]]),
    "st-names": D(F("The answer is remembered for a while, so most lookups stop early.", "example.com", ">asks", "*DNS", ">answers", "203.0.113.7"), ["Keep going", ["pc-dns|what happens when you look up a name", "route53|DNS on AWS"]]),
    "st-protocols": D(K("Each layer trusts the one below and ignores the one above.", "*HTTP|what you are asking for", "TLS|nobody else can read it", "TCP|everything arrives, in order", "IP|gets packets to the machine"), ["Keep going", ["tls-handshake|how the secret is agreed", "http-3|the newest version", "pc-netlayers|the layers, one by one"]]),
    "st-client": F("", "You tap", "*Client|draws the screen", ">request", "Server", ">data", "Client|shows it"),
    "st-server": D(loop(F("", "Wait|for a request", "Check|who is asking?", "*Work|read, compute, save", "Answer|200, or an error"), "for everyone, all day"), ["Ways to run one", ["ecs-fargate|containers, no machines to manage", "eks|Kubernetes", "lambda|a function per request"]], ["Keep going", ["monolith|one program", "microservices|many small ones"]]),
    "st-load-balancer": D(F("If one server dies, the others carry on.", "Everyone", "*Load balancer|one front door", ">spreads", "Server A, B, C|identical"), ["Kinds of front door", ["alb|understands web requests", "nlb|fast, just passes connections", "api-gateway|adds keys, limits and billing"]]),
    "st-cache": D(F("A hit skips the slow part entirely.", "Request", "*Cache|seen this lately?", ">no", "Database|slow, always right", ">keep a copy", "Cache|ready for next time"), ["Keep going", ["cache-aside|the usual pattern", "cache-stampede|when a copy expires under load", "cloudfront|a cache near the visitor"]], ["What to use", ["elasticache-valkey|the common choice", "elasticache-memcached|simpler", "dax|only for DynamoDB"]]),
    "st-queue": D(F("The visitor does not wait for the slow part.", "Request", ">add a job", "*Queue|holds it safely", ">when free", "Worker|sends the email"), ["Kinds of queue", ["sqs|a to-do list", "sns|tell everyone", "eventbridge|route by rules", "msk|a log that can be replayed"]], ["When it goes wrong", ["dlq|jobs that keep failing", "idempotency-keys|the same job twice", "backpressure|more work than workers"]]),
    "st-copies": D(V("Copies help reading. Splitting helps writing.", ["Replicas", ["same data, several places", "more reads", "survive a failure"]], ["*Shards", ["different data in each", "more writes", "harder questions"]]), ["Keep going", ["replication|how copies follow", "sharding|how to split", "cap-pacelc|what you give up"]]),
    "st-shipping": D(F("", "Change", "Review|a second pair of eyes", "Tests|automatic", "*5% of users|watch closely", "Everyone|or roll back"), ["Ways to release", ["deploy-rolling|a few at a time", "deploy-bluegreen|switch all at once", "deploy-canary|a small group first"]]),
    "st-protecting": D(K("An attacker has to get through all of them.", "Who are you?|sign in", "*May you do this?|check every object", "Is this input safe?|never trust it", "What if one fails?|limit the damage"), ["Keep going", ["zero-trust|trust nothing by default", "least-privilege|only what is needed"]]),
    "st-intelligence": D(V("", ["Code", ["exact rules", "same answer every time", "easy to test"]], ["*Model", ["learned from examples", "handles fuzzy input", "can be wrong"]]), ["How it works", ["llm-tokenizer|words into numbers", "llm-attention|each word looks at the others", "llm-pretraining|how it learned"]], ["Using one well", ["ai-context|what the model sees", "eval-evals|is it any good?"]]),
    "st-latency": R("Each row is a different world.", [["trip", "takes", "if 1 ns were 1 s"], ["memory", "100 ns", "under 2 minutes"], ["SSD", "0.1 ms", "about a day"], ["*across an ocean", "*100 ms", "*about 3 years"]]),
    "st-tradeoffs": V("Every fix brings its own new problem.", ["You gain", ["a cache: speed", "copies: safety", "a queue: calm"]], ["*You pay", ["old data", "copies that disagree", "answers that come later"]]),
    "ds-hash": D(F("No searching: the key itself says where to look.", "key|cart:7", ">hash", "*slot 3", ">holds", "value|2 items"), ["Databases built on it", ["db-keyvalue|one key, one value"]]),
    "ds-btree": D(F("Three steps find one row among millions, because each step rules out most of them.", "Looking for 42", "1 to 100|go left", "*26 to 50|go right", "40 to 45|found"), ["Databases built on it", ["db-relational|its default index", "db-query-plan|is my index being used?"]]),
    "ds-log": D(F("", "event 1", "event 2", "event 3", "*event 4|always at the end"), ["Where you meet it", ["db-wal|inside every database", "msk|as a service", "db-timeseries|measurements"]]),
    "ds-sorted-set": R("Always in order, so \"top 3\" is instant.", [["rank", "player", "score"], ["*1", "*Ana", "*9,120"], ["2", "Ben", "8,700"], ["3", "Cy", "8,655"]]),
    "ds-inverted": D(R("Looking up two words means comparing two short lists.", [["word", "documents"], ["*coffee", "*2, 5, 9"], ["oslo", "5, 7"]]), ["Databases built on it", ["db-search|find text, best match first"]]),
    "ds-geo": R("Nearby places share the start of their code (example codes).", [["place", "cell"], ["you", "*9q8yy"], ["cafe", "*9q8yy"], ["museum", "9q8yz"], ["airport", "9q9hv"]]),
    "ds-graph": D({ pic: { dots: [[40, 75, "Ana", 1], [130, 40, "Ben", 1], [130, 118, "Di", 0], [225, 40, "Cy", 1], [285, 110, "Eve", 0]], links: [[0, 1, 1], [1, 3, 1], [0, 2], [3, 4]], cap: "Ana, Ben, Cy: two links away is \"people you may know\"." } }, ["Databases built on it", ["db-graph|following links many steps"]]),
    "ds-vector": D({ pic: { dots: [[60, 60, "cat", 1], [100, 90, "kitten", 1], [215, 55, "car", 0], [258, 92, "truck", 0]], links: [[0, 1, 1], [2, 3]], cap: "Close together means similar in meaning." } }, ["Databases built on it", ["db-vector|find by meaning"]])
  });

  // ---------- Computers ----------
  C.addCards({
    "pc-motherboard": F("", "Storage", "*Motherboard|sockets and copper tracks", "Processor and memory"),
    "pc-power": F("", "Wall socket|high voltage AC", "*Power supply|converts it", "Parts|low voltage DC"),
    "pc-cooling": F("Too hot, and the processor slows itself down.", "Processor|makes heat", "Metal|spreads it", "*Fan|blows it out"),
    "pc-firmware": F("", "Power on", "*Firmware|checks the parts", "Boot loader|from the drive", "Operating system", "You sign in"),
    "pc-input": F("", "You press a key", ">interrupt", "*Processor", "Operating system|which app?", "The app"),
    "pc-display": F("", "Graphics chip|draws a frame", ">60+ times a second", "*Screen|lights each pixel"),
    "pc-ports": R("One shape can hide different speeds.", [["same USB-C plug", "can be"], ["cheap cable", "USB 2, slow"], ["*good cable", "*USB4, about 80x faster"]]),
    "pc-os": D(K("", "Apps|ask for things", "*Operating system|decides, shares, protects", "Drivers|speak to each device", "Hardware"), ["Keep going", ["ct-namespaces|giving a program its own view", "ct-cgroups|limits for a program", "ct-vm|a whole second computer"]]),
    "pc-cpu": D(loop(F("", "Fetch", "Decode", "*Execute"), "billions of times a second"), ["Keep going", ["pc-cores|several at once", "pc-cache|why data has to be close", "pc-gpu|when there is a lot of the same work"]]),
    "pc-cores": V("Extra cores help only if the work can be split.", ["Can be split", ["editing 100 photos", "serving many visitors"]], ["*Cannot", ["each step needs the last", "one long sum"]]),
    "pc-cache": K("Nearer is faster and smaller.", "Registers|a few hundred bytes", "*Cache|megabytes", "Memory|gigabytes", "Storage|terabytes"),
    "pc-ram": V("", ["In memory", ["open documents", "running apps", "gone at power off"]], ["On the drive", ["saved files", "installed apps", "still there tomorrow"]]),
    "pc-storage": PC(V("", ["SSD", ["no moving parts", "about 0.1 ms to find data"]], ["Hard disk", ["spinning plates", "about 8 ms to find data"]]),
      ["SSD: fast, silent, survives knocks", "Hard disk: cheapest per terabyte"], ["SSD: costs more per terabyte and wears out with very heavy writing", "Hard disk: slow at small reads, breaks when dropped"], "an SSD for anything you work on, hard disks for large archives and backups."),
    "pc-gpu": D(V("", ["Processor (CPU)", ["a few very clever workers", "any kind of task"]], ["*Graphics chip (GPU)", ["thousands of simple workers", "the same task, all at once"]]), ["Keep going", ["llm-weights|why AI needs so many", "inf-parallelism|using many at once"]]),
    "pc-nic": F("", "Bytes in memory", "*Network card|cuts into frames", ">cable or radio", "The next box"),
    "pc-mac": R("One changes at every stop, the other does not.", [["", "MAC address", "IP address"], ["says", "which device here", "where in the world"], ["changes", "*at every router", "stays (except for NAT)"]]),
    "pc-wifi": PC({}, ["Wi-Fi: no cable, works anywhere in reach", "Cable: steady, fast, hard to overhear"], ["Wi-Fi: shared with neighbours, weaker through walls", "Cable: you have to run it there"], "a cable for anything that stays put, Wi-Fi for the rest."),
    "pc-switch": F("It learns who is on which port, so others are not disturbed.", "Laptop|port 1", "*Switch|who has this MAC?", "Printer|port 4"),
    "pc-router": D(F("", "Your devices|192.168.1.x", "*Router|swaps the address", "Internet|sees one address"), ["Keep going", ["pc-nat|how the swap works", "pc-switch|often in the same box", "nat-gateway|the cloud version"]]),
    "pc-nat": R("The router's notebook.", [["inside", "outside", "talking to"], ["laptop :51000", "*port 40001", "203.0.113.80"], ["phone :49822", "*port 40002", "198.51.100.5"]]),
    "pc-isp": F("", "Your home", ">last mile", "*Provider", "Other networks|the rest of the world"),
    "pc-dns": D(F("Each one knows only who to ask next.", "Resolver", "Root|knows .com", ".com|knows example.com", "*example.com|knows the address"), ["Keep going", ["route53|running your own names"]]),
    "pc-backbone": F("No router knows the whole way, only the next step.", "Network A", ">next hop", "*Network B", ">next hop", "Network C", "You have arrived"),
    "pc-cables": R("Even light needs time.", [["London to", "there and back, at best"], ["Frankfurt", "6 ms"], ["New York", "56 ms"], ["*Sydney", "*170 ms"]]),
    "pc-server": D(V("Same parts, different life.", ["Your laptop", ["one person", "sleeps at night", "a screen"]], ["*A server", ["thousands of people", "never off", "spare parts built in"]]), ["Keep going", ["st-server|the program it runs", "ct-container|how programs are packed on it", "st-load-balancer|when one is not enough"]]),
    "pc-bandwidth": V("You can buy a wider pipe. You cannot buy a shorter ocean.", ["Latency", ["how long until the first drop", "set by distance"]], ["*Bandwidth", ["how much per second", "set by your connection"]]),
    "pc-netlayers": K("", "*App|what you want", "TCP|all of it, in order", "IP|which machine", "Link|the next box")
  });

  // ---------- Containers ----------
  C.addCards({
    "ct-problem": V("", ["Your laptop", ["Node 24", "the right library", "works"]], ["*The server", ["Node 18", "library missing", "crashes"]]),
    "ct-vm": PC(V("", ["Container", ["your app", "its libraries", "shares the system kernel"]], ["Virtual machine", ["your app", "its libraries", "a whole operating system"]]),
      ["Container: starts in under a second, adds megabytes", "Virtual machine: a stronger wall, can run another operating system"], ["Container: one shared kernel is one shared risk", "Virtual machine: gigabytes each, slower to start"], "containers for your own apps, virtual machines between people who do not trust each other."),
    "ct-namespaces": V("One process, two points of view.", ["*From inside", ["I am process 1", "I see my files only", "my own network"]], ["From the host", ["it is process 48213", "one of hundreds", "can be stopped"]]),
    "ct-cgroups": R("", [["goes over", "what happens"], ["CPU limit", "slowed down"], ["*memory limit", "*killed, exit code 137"]]),
    "ct-dockerfile": F("", "*Dockerfile|the recipe", ">docker build", "Image|the finished package", ">docker run", "Container|a running copy"),
    "ct-build-cache": K("Change one layer, and all layers above it in this stack are rebuilt.", "*Your code|changes every build", "Installed packages|changes weekly", "Base image|changes monthly"),
    "ct-multistage": F("", "Stage 1|compiler, tests, 900 MB", ">copy only the result", "*Stage 2|your program, 15 MB"),
    "ct-image": D(K("Read-only layers. Images with the same base share it on disk.", "*Your code", "Packages", "Base system"), ["Keep going", ["ct-tags|naming a version exactly", "ct-multistage|making it small", "ct-safety|making it safe", "ci-build|building it automatically"]]),
    "ct-registry": D(F("", "Your machine", ">push", "*Registry", ">pull", "Any server"), ["Keep going", ["artifact-registry|in a delivery pipeline"]]),
    "ct-tags": R("", [["name", "can change?"], ["shop:latest", "yes, any time"], ["shop:1.4.2", "yes, if someone reuses it"], ["*shop@sha256:4f1c...", "*never"]]),
    "ct-container": D(K("", "*Writable layer|gone with the container", "Image layers|read-only, shared", "Kernel|the host's own"), ["Keep going", ["ct-volumes|keeping data", "ct-ports|reaching it", "kb-pod|how Kubernetes runs it"]]),
    "ct-runtime": F("", "docker run", "dockerd", "containerd", "runc", "*Your process"),
    "ct-ports": F("", "Your browser|localhost:8080", ">-p 8080:3000", "*Container|listens on 3000"),
    "ct-volumes": F("", "Old container|thrown away", ">same volume", "*Data|stays", ">plugged into", "New container"),
    "ct-compose": D(F("One command starts all three.", "compose.yaml", "*web", ">finds by name", "db and cache"), ["Keep going", ["kb-need|when is this not enough?"]]),
    "kb-pod": D(K("You ask for the top one. The rest follows.", "*Deployment|\"3 copies of version 1.4.2\"", "ReplicaSet|counts them", "Pods|one container each, usually", "Nodes|the machines they run on"), ["On AWS", ["k8s-pod|pods on EKS", "k8s-deployment|deployments in production", "eks|Kubernetes run by AWS"]]),
    "kb-desired": loop(F("", "Wanted|3", "*Compare", "Running|2", "Act|start 1"), "forever"),
    "kb-manifest": K("", "kind|a Deployment", "name|shop", "*spec|3 copies of this pod", "labels|how others find it"),
    "kb-api": F("", "kubectl apply", "Who are you?|401", "May you?|403", "*Saved|in etcd"),
    "kb-controllers": loop(F("", "Watch", "*Compare", "Fix one thing"), "each controller, for its own kind of thing"),
    "kb-scheduler": R("Asking for 1.5 CPUs:", [["node", "free", "fits?"], ["A", "0.5", "no"], ["*B", "*3.0", "*yes, most room"], ["C", "2.0", "yes"]]),
    "kb-requests": R("", [["", "means", "used by"], ["request", "set aside for me", "scheduler"], ["*limit", "*never more than this", "*the node"]]),
    "kb-kubelet": F("", "\"This pod is yours\"", "Pull image", "*Start it", "Check it", "Report back"),
    "kb-probes": R("", [["question", "if the answer is no"], ["finished starting?", "wait"], ["*ready for visitors?", "*send none"], ["still alive?", "restart"]]),
    "kb-rollout": D(F("At no moment are there too few.", "3 old", "3 old + 1 new", "*2 old + 1 new ready", "3 new"), ["Ways to release", ["deploy-rolling|this one", "deploy-bluegreen|all at once", "deploy-canary|a small group first"]]),
    "kb-traffic": D(F("", "Internet", "Gateway|by web address", "*Service|one steady name", "A ready pod"), ["On AWS", ["k8s-service|Services and CoreDNS", "eks-ingress-controller|the front door"]]),
    "kb-helm": PC({}, ["Helm: one command installs other people's software", "Kustomize: plain YAML, built into kubectl"], ["Helm: templates inside YAML get hard to read", "Kustomize: awkward when the differences are large"], "Helm for installing third-party software, Kustomize for small differences between your own environments."),
    "kb-debug": F("", "get|which state?", "describe|what happened?", "*logs --previous|last words", "debug|look inside"),
    "kb-need": PC({}, ["Repairs itself and packs machines well", "The same tools on every cloud", "A huge choice of add-ons"], ["Regular upgrades you cannot skip", "Much to learn and to secure", "Costs more than it saves for a few services"], "many services, several teams, or special hardware.", "you have one app and a database."),
    "ct-immutable": F("", "Change the recipe", "New image", "*Replace the container", "Old one is gone"),
    "ct-safety": K("", "Small base image", "*Not root", "No secrets inside", "Scanned and rebuilt often")
  });

  // ---------- LLMs ----------
  C.addCards({
    "llm-tokenizer": F("", "unbelievable!", ">cut", "*un | believ | able | !", ">look up", "403, 18291, 481, 0"),
    "llm-bpe": loop(F("", "l o w e s t", ">glue e + s", "l o w es t", ">glue es + t", "*l o w est"), "thousands of times"),
    "llm-vocab": R("Made-up ids.", [["id", "piece"], ["481", "able"], ["*1639", "* you"], ["50256", "<end>"]]),
    "llm-token-quirks": V("", ["You see", ["s t r a w b e r r y", "three r's"]], ["*It sees", ["straw + berry", "two numbers"]]),
    "llm-embedding": { pic: { dots: [[55, 60, "king", 0], [95, 95, "queen", 0], [200, 50, "apple", 1], [245, 88, "pear", 1]], links: [[0, 1], [2, 3, 1]], cap: "Tokens used alike end up near each other." } },
    "llm-position": V("Same words, different order, different meaning.", ["dog bites man", ["1 dog", "2 bites", "3 man"]], ["*man bites dog", ["1 man", "2 bites", "3 dog"]]),
    "llm-attention": D(R("\"The cat sat because it was tired.\" Who is \"it\"? Example shares.", [["it looks at", "share"], ["The", "4%"], ["*cat", "*78%"], ["sat", "10%"], ["it", "8%"]]), ["Keep going", ["llm-heads|many looks at once", "inf-kv-cache|not doing it twice", "ai-context|how far back it can look"]]),
    "llm-heads": V("", ["Head 1", ["who is it about?"]], ["Head 2", ["what came just before?"]], ["Head 3", ["nobody knows"]]),
    "llm-mlp": F("", "768 numbers", ">widen", "*3,072|keep some, mute others", ">narrow", "768 numbers"),
    "llm-residual": F("", "x", ">keep x", "*x + what attention found", ">keep that", "+ what feed-forward made"),
    "llm-stack": K("", "Layer 32|what comes next?", "Layer 16|meaning", "*Layer 2|grammar", "Layer 1|spelling"),
    "llm-logits": R("\"The cat sat on the ...\"", [["token", "score", "chance"], ["*mat", "*5.0", "*53%"], ["floor", "4.2", "24%"], ["sofa", "3.4", "11%"]]),
    "llm-sampling": loop(F("", "Percentages", ">draw one", "*mat", ">add to text", "...on the mat"), "once per token"),
    "llm-weights": D(R("2 bytes per weight.", [["weights", "memory"], ["8 billion", "16 GB"], ["70 billion", "140 GB"], ["*405 billion", "*810 GB"]]), ["Keep going", ["inf-quantization|making them smaller", "inf-parallelism|spreading them over GPUs", "llm-backprop|how they were set"]]),
    "llm-pretraining": loop(F("", "The cat sat on the ___", ">guess", "*\"floor\"", ">compare", "it was \"mat\""), "trillions of times"),
    "llm-loss": R("", [["gave the right word", "loss"], ["90%", "0.11"], ["50%", "0.69"], ["*1%", "*4.61"]]),
    "llm-backprop": loop(F("", "How wrong?", "*Which way is down?|for each weight", "Take a tiny step"), "until it stops getting better"),
    "llm-finetune": V("Asked \"What is DNS?\"", ["Before", ["What is TCP?", "What is HTTP?", "(more questions)"]], ["*After", ["It turns names", "into addresses."]]),
    "llm-rl": loop(F("", "Several answers", ">scored by people or tests", "*Best one", "Make it more likely"), "many rounds"),
    "llm-hallucination": D(V("It produces both in the same way.", ["Likely and true", ["Paris is in France"]], ["*Likely, not true", ["a book that", "does not exist"]]), ["What helps", ["ai-rag|give it the source", "ai-tools|let it look things up", "eval-evals|measure how often"]])
  });
})(window.CATALOG);
