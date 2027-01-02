/* containers.js: nodes and pictures for the Containers tab. */
(function (C) {
  "use strict";

  function add(layer, id, o) {
    var n = {
      id: id, tab: "containers", layer: layer, kind: o.kind || "pattern",
      name: o.name, short: o.short || o.name, icon: o.icon,
      plainEnglish: o.plain, whyItExists: o.why, analogy: o.like,
      connects: { from: o.from || [], to: o.to || [] },
      config: { format: "code", lang: o.lang || "text", title: o.title, value: o.code },
      gotchas: o.gotchas,
      standard: { name: o.std[0], note: o.std[1] }
    };
    if (o.note) { n.inPath = false; n.pathNote = o.note; }
    var x = {}; x[id] = n; C.addNodes(x);
  }

  // ---------- 1. what it is ----------
  add("ct-what", "ct-problem", { name: "\"It works on my machine\"", short: "The problem", icon: "🤷", note: "why containers exist",
    plain: "A program needs more than its own code: a language version, libraries, settings. If the server has different ones, it breaks there.",
    why: "Listing the differences by hand never ends. Shipping the program together with everything it needs does.",
    like: "Sending a meal kit with every ingredient, rather than a recipe and hoping the kitchen has saffron.",
    to: ["ct-dockerfile", "ct-image"],
    title: "What goes in the box", code: "in the image        your code, libraries, language runtime,\n                    system tools, default settings\nnot in the image    the kernel, secrets, your data,\n                    settings that differ per environment",
    gotchas: ["The box does not include the processor type. An image built on an Arm laptop fails on an x86 server with \"exec format error\".", "A container still behaves differently if its settings or data differ."],
    std: ["Twelve-factor app", "An older list of habits that containers made easy to follow."] });

  add("ct-what", "ct-vm", { name: "Container or virtual machine", short: "VM or not", icon: "🏘️", note: "two ways to separate",
    plain: "A virtual machine pretends to be a whole computer and runs its own operating system. A container shares the one that is already running.",
    why: "Sharing makes containers start in well under a second and take little space. Not sharing makes virtual machines harder to break out of.",
    like: "Flats in one building compared with separate houses: shared pipes are cheaper, separate ones are more private.",
    from: ["pc-os"], to: ["ct-namespaces"],
    title: "Side by side (typical)", code: "              container        virtual machine\nstarts in     under 1 s        seconds to a minute\nsize          10-500 MB        gigabytes\nkernel        shared           its own\nisolation     good             stronger",
    gotchas: ["Linux containers need a Linux kernel. On a Mac or Windows, Docker quietly runs a small Linux virtual machine for them.", "Cloud providers run different customers in separate virtual machines, because one shared kernel is one shared risk."],
    std: ["Hypervisors; gVisor, Kata, Firecracker", "The last three sit in between: close to container speed with a stronger wall."] });

  add("ct-what", "ct-namespaces", { name: "Linux namespaces", short: "Namespaces", icon: "🕶️", note: "what it can see",
    plain: "A Linux feature that changes what a program can see. Inside, it sees only its own processes, its own files and its own network.",
    why: "Programs cannot interfere with what they cannot see.",
    like: "A hotel room: you know other guests exist, but your key opens one door.",
    from: ["ct-vm"], to: ["ct-container"],
    title: "The same program, seen from two sides", lang: "bash", code: "# inside the container\n$ ps\nPID 1    node server.js\n\n# on the host: the same process\n$ ps aux | grep server.js\nPID 48213  node server.js",
    gotchas: ["A container is a normal process on the host, which is why the host can see and stop it.", "These are not Kubernetes namespaces, which only group names inside a cluster."],
    std: ["pid, net, mnt, uts, ipc, user namespaces", "Docker did not invent them. It made them easy to use."] });

  add("ct-what", "ct-cgroups", { name: "Limits (cgroups)", short: "Limits", icon: "⚖️", note: "how much it can use",
    plain: "A Linux feature that caps how much processor time and memory a group of programs may use.",
    why: "Without limits, one leaking program takes the memory of everything else on the machine.",
    like: "A prepaid card instead of the company credit card.",
    from: ["ct-vm"], to: ["ct-container", "kb-requests"],
    title: "Set a limit", lang: "bash", code: "docker run --memory 512m --cpus 1.5 my-app\n\n# too much memory:  killed, exit code 137\n# too much CPU:     slowed down, never killed",
    gotchas: ["Exit code 137 (128 + signal 9) often means out of memory. Confirm with docker inspect: OOMKilled true.", "A program may read the machine's total memory instead of its limit and size itself too big. Older Java versions did."],
    std: ["cgroups v2", "Kubernetes limits are passed down to exactly this."] });

  // ---------- 2. build ----------
  add("ct-build", "ct-dockerfile", { kind: "component", name: "Dockerfile", icon: "📜",
    plain: "A text file with the steps to build an image: start from this, copy these files, run this command, start the app like so.",
    why: "Setup steps in someone's memory get lost. In a file they can be reviewed, repeated and versioned with the code.",
    like: "A recipe card that a machine follows exactly.",
    from: ["ct-problem"], to: ["ct-image", "ct-build-cache"],
    title: "A small, sensible Dockerfile", lang: "dockerfile", code: "# start from a known base\nFROM node:24-slim\nWORKDIR /app\n\n# the dependency list first: slow to install, rarely changes\nCOPY package*.json ./\nRUN npm ci --omit=dev\n\n# your code last: it changes often\nCOPY . .\n\n# not root\nUSER node\nCMD [\"node\", \"server.js\"]",
    gotchas: ["COPY . . copies everything, .env and .git included, unless a .dockerignore file leaves them out.", "Write CMD as a list. As plain text it is wrapped in a shell, which may not pass on the stop signal."],
    std: ["Dockerfile reference, BuildKit", "Podman and other tools read the same file."] });

  add("ct-build", "ct-build-cache", { name: "Build cache", icon: "⏩", note: "why order matters",
    plain: "Docker keeps the result of each line. If nothing above and in a line has changed, it reuses the saved result instead of running it again.",
    why: "Installing dependencies can take minutes. You do not want that after every one-character fix.",
    like: "Repainting a wall: change the undercoat and every coat on top has to be redone.",
    from: ["ct-dockerfile"], to: ["ct-image"],
    title: "Put what changes least at the top", code: "1. base image          changes monthly\n2. system packages     changes rarely\n3. dependency list     changes weekly\n4. install             follows the list\n5. your code           changes every build",
    gotchas: ["RUN apt-get update on its own line is reused for months, and a later install then fails with 404. Join them in one RUN.", "CI machines start empty, so the cache has to be saved and loaded there, or every build is a full one."],
    std: ["BuildKit cache, docker buildx --cache-from", "Try the widget in this band."] });

  add("ct-build", "ct-multistage", { name: "Multi-stage build", short: "Multi-stage", icon: "🎭", note: "keeps images small",
    plain: "Build in one image that has all the tools, then copy only the finished result into a second, nearly empty image.",
    why: "Compilers and test tools are needed to build, not to run. Leaving them in makes the image large and gives attackers more to use.",
    like: "Building furniture in a workshop and delivering only the chair.",
    from: ["ct-dockerfile"], to: ["ct-image"],
    title: "Two FROM lines", lang: "dockerfile", code: "FROM golang:1 AS build\nWORKDIR /src\nCOPY . .\nRUN CGO_ENABLED=0 go build -o /app .\n\n# a few MB, no shell\nFROM gcr.io/distroless/static\nCOPY --from=build /app /app\nCMD [\"/app\"]",
    gotchas: ["Deleting a file in a later line does not shrink the image: the earlier layer still contains it. That includes secrets.", "An image without a shell is safer but you cannot exec into it. Use kubectl debug, or docker debug if you have Docker Desktop."],
    std: ["Distroless, Alpine, slim images", "Alpine uses a different C library (musl), which now and then surprises Python and Node packages."] });

  add("ct-build", "ct-image", { kind: "component", name: "Image", icon: "📦",
    plain: "The finished package: a stack of read-only layers plus a note saying what to start. It never changes after it is built.",
    why: "If the thing you tested is byte for byte the thing you deploy, one whole kind of surprise is gone.",
    like: "A pressed record: you can play it a thousand times and it stays the same.",
    from: ["ct-dockerfile", "ct-build-cache"], to: ["ct-registry", "ct-container"],
    title: "Look inside", lang: "bash", code: "docker history my-app:1.4.2\n\nCOPY . .                 2.1 MB\nRUN npm ci              84.0 MB\nCOPY package*.json      12.0 kB\nnode:24-slim           (shared with other images)\n\n# ten images on the same base store that base once",
    gotchas: ["Anything ever copied in can be read by whoever has the image. Never build secrets into it.", "An image is not a container. Image = the package, container = one running copy, and you can have many."],
    std: ["OCI image format", "An open standard, so Docker images run under containerd, Podman and Kubernetes."] });

  add("ct-build", "ct-registry", { kind: "component", name: "Registry", icon: "🏬",
    plain: "A server that stores images. You push yours there, and every other machine pulls it from there.",
    why: "The laptop or CI machine that builds an image is not where it will run.",
    like: "An app store for your own programs.",
    from: ["ct-image"], to: ["kb-kubelet", "artifact-registry"],
    title: "The parts of an image name", code: "ghcr.io / acme / shop : 1.4.2\nregistry  owner  image  tag\n\ndocker push ghcr.io/acme/shop:1.4.2\ndocker pull ghcr.io/acme/shop:1.4.2\n\nno registry given = Docker Hub",
    gotchas: ["Docker Hub limits anonymous pulls. A busy cluster or CI gets 429 Too Many Requests, so sign in or keep a mirror.", "401 or \"pull access denied\" means wrong credentials, or a typo in the name."],
    std: ["Docker Hub, GHCR, Amazon ECR, Google Artifact Registry", "They all speak the same protocol."] });

  add("ct-build", "ct-tags", { name: "Tags and digests", short: "Tags", icon: "🏷️", note: "which version exactly",
    plain: "A tag such as 1.4.2 is a label someone can move to another image. A digest is a fingerprint of the content and can never move.",
    why: "You need to know exactly what is running, above all when it breaks.",
    like: "\"The red car\" compared with its chassis number.",
    from: ["ct-registry"], to: ["kb-rollout"],
    title: "From loose to exact", code: "shop:latest               whatever was pushed last\nshop:1.4.2                fine, if nobody re-uses it\nshop:1.4.2-9c4de53        version + commit\nshop@sha256:4f1c...       exactly these bytes",
    gotchas: ["latest does not mean newest. It is only the default label, and two machines can hold different ones.", "With :latest, a rollback has nothing to go back to."],
    std: ["Image digests; signing with Sigstore cosign", "Many registries can forbid moving a tag (immutable tags)."] });

  // ---------- 3. run ----------
  add("ct-run", "ct-container", { kind: "component", name: "Container", icon: "🚢",
    plain: "One running copy of an image: its process, in its own room, with a thin writable layer on top for temporary files.",
    why: "Starting a fresh copy is so cheap that you replace a container instead of repairing it.",
    like: "A paper cup: made in an instant, used, thrown away.",
    from: ["ct-image", "ct-namespaces", "ct-cgroups"], to: ["ct-ports", "ct-volumes", "k8s-pod"],
    title: "Everyday commands", lang: "bash", code: "docker run -d --name shop -p 8080:3000 acme/shop:1.4.2\ndocker ps                 # what is running?\ndocker logs -f shop       # what does it say?\ndocker exec -it shop sh   # look around inside\ndocker stop shop          # ask politely, kill after 10 s",
    gotchas: ["It lives only as long as its main process. If that ends, the container stops, even with other work going on.", "Files written inside are gone once it is removed.", "Ignoring the stop signal (SIGTERM) means being killed 10 seconds later, in the middle of requests."],
    std: ["OCI runtime specification", "Log to standard output and let the platform collect it."] });

  add("ct-run", "ct-runtime", { name: "What \"Docker\" is made of", short: "Docker parts", icon: "🪆", note: "who actually starts it",
    plain: "The docker command talks to a background service, which hands the work to containerd, which uses a small tool called runc to start the process.",
    why: "Each part can be used alone. Kubernetes uses containerd directly and does not need Docker.",
    like: "Waiter, head chef, cook: you only ever speak to the waiter.",
    from: ["ct-image"], to: ["ct-container", "kb-kubelet"],
    title: "From command to process", code: "docker run ...\n  -> dockerd      images, networks, volumes\n  -> containerd   pulls images, supervises\n  -> runc         sets up namespaces + cgroups\n  -> your process",
    gotchas: ["\"Cannot connect to the Docker daemon\" means the background service is not running. Your command was fine.", "Access to the Docker socket is as good as root on that machine. Do not mount it into containers."],
    std: ["containerd, runc, CRI-O, Podman", "Kubernetes removed its Docker adapter in 1.24. Docker-built images work as before."] });

  add("ct-run", "ct-ports", { name: "Ports and container networks", short: "Ports", icon: "🚪", note: "how to reach it",
    plain: "A container has its own private network. Nothing outside reaches it until you connect a port on your machine to a port inside.",
    why: "Ten containers can all listen on port 3000 without getting in each other's way.",
    like: "A phone extension: outside callers dial the main number and are put through.",
    from: ["ct-container"], to: ["ct-compose", "kb-traffic"],
    title: "Outside : inside", lang: "bash", code: "docker run -p 8080:3000 shop\n#          |    +- the app listens here\n#          +- you open http://localhost:8080\n\n# containers on one network find each other by name\ndocker network create app\ndocker run --network app --name db \\\n  -e POSTGRES_PASSWORD=dev-only postgres:18",
    gotchas: ["An app that listens on 127.0.0.1 inside is unreachable from outside. It has to listen on 0.0.0.0.", "localhost inside a container is the container itself, not your laptop. Use the other container's name.", "-p opens the port on every network card. On a server, write 127.0.0.1:8080:3000 to keep it private."],
    std: ["Bridge networks", "The same address swap as your home router: NAT."] });

  add("ct-run", "ct-volumes", { name: "Volumes", icon: "🧳", note: "what must survive",
    plain: "A folder that lives outside the container and is plugged into it. The container can be thrown away and the folder stays.",
    why: "Containers are disposable. Your database is not.",
    like: "A removable drive you move from one laptop to the next.",
    from: ["ct-container"], to: ["ct-compose", "k8s-storage"],
    title: "Two kinds", lang: "bash", code: "# named volume: Docker looks after it. For data.\ndocker run -e POSTGRES_PASSWORD=dev-only \\\n  -v pgdata:/var/lib/postgresql postgres:18\n\n# bind mount: a folder of yours. For development.\ndocker run -v \"$PWD:/app\" shop",
    gotchas: ["docker compose down -v also deletes the volumes, and the data in them.", "\"Permission denied\" on a mounted folder usually means the user inside has a different number from the owner outside."],
    std: ["Persistent volumes in Kubernetes", "Same idea, but the disk can follow the pod to another machine."] });

  add("ct-run", "ct-compose", { name: "Docker Compose", short: "Compose", icon: "🎼", note: "several at once",
    plain: "One file that describes all the containers your app needs, such as web, database and cache. One command starts them together.",
    why: "Five long docker run commands in the right order are easy to get wrong.",
    like: "Sheet music for the whole band, rather than telling each player separately.",
    from: ["ct-ports", "ct-volumes"], to: ["kb-manifest"],
    title: "compose.yaml", lang: "yaml", code: "services:\n  web:\n    build: .\n    ports: [\"8080:3000\"]\n    environment: { DB_HOST: db }   # found by name\n    secrets: [db_password]\n    depends_on:\n      db: { condition: service_healthy }\n  db:\n    image: postgres:18\n    environment:\n      POSTGRES_PASSWORD_FILE: /run/secrets/db_password\n    secrets: [db_password]\n    volumes: [\"pgdata:/var/lib/postgresql\"]\n    healthcheck: { test: [\"CMD\", \"pg_isready\"] }\nsecrets:\n  db_password: { file: ./db_password.txt }   # keep out of Git\nvolumes: { pgdata: {} }",
    gotchas: ["depends_on alone waits for the container to start, not for the database to be ready. Add a health check.", "It manages one machine. If that machine dies, so does everything on it."],
    std: ["Compose specification", "Ideal for development and tests, and honestly enough for some small products."] });

  // ---------- 4. kubernetes ----------
  add("ct-k8s", "kb-pod", { name: "Pod, node, Deployment", short: "Pod and node", icon: "🫛", note: "the three words you need",
    plain: "A pod is the smallest thing Kubernetes runs: one container, or a few that belong together. A node is a machine that runs pods. A Deployment says how many copies of a pod you want.",
    why: "You rarely care about one container on one machine. You care that, say, three copies are running somewhere.",
    like: "A food truck (pod), the parking spot it stands on (node), and the company plan: three trucks out at all times (Deployment).",
    from: ["ct-container"], to: ["kb-desired", "k8s-pod"],
    title: "Who contains what", code: "cluster\n  node A (a machine)\n    pod shop-7d9f-a   -> container \"web\"\n  node B\n    pod shop-7d9f-b   -> container \"web\"\n  node C\n    pod shop-7d9f-c   -> container \"web\"\n\nDeployment \"shop\"     wants 3 copies of version 1.4.2\n  ReplicaSet 7d9f     keeps the count for that version",
    gotchas: ["Pods are disposable. Each new one gets a new name and a new address, so never rely on a particular pod.", "Put two containers in one pod only if they must live and die together. Your app and its database should be separate."],
    std: ["Pod, Node, ReplicaSet, Deployment", "You write the Deployment. It makes a ReplicaSet for each version, and that makes the pods."] });

  add("ct-k8s", "kb-desired", { name: "Desired state (the big idea)", short: "Desired state", icon: "🌡️", note: "the one idea to keep",
    plain: "You do not tell Kubernetes what to do. You tell it what should be true, and it keeps comparing that with reality and fixing the difference.",
    why: "A script runs once and cannot know what breaks at 3 a.m. A loop that never stops comparing can repair it.",
    like: "A thermostat: you set 20 degrees and never mention the boiler.",
    to: ["kb-api", "kb-controllers"],
    title: "The loop behind everything", lang: "python", code: "while True:\n    want = what_you_asked_for()    # 3 copies\n    have = what_is_running()       # 2 copies\n    if have != want:\n        take_one_step_closer()     # start 1",
    gotchas: ["Delete a pod by hand and it comes straight back. Change what you asked for instead.", "A manual fix in the cluster is undone by the next apply. Change the file."],
    std: ["Declarative configuration, reconciliation", "Terraform and GitOps tools work the same way."] });

  add("ct-k8s", "kb-manifest", { name: "Manifest (the YAML)", short: "Manifest", icon: "📄", note: "what you ask for",
    plain: "A file that describes one thing you want: what kind it is, what it is called and what it should look like.",
    why: "A file can be reviewed, versioned and applied again. Clicks in a console cannot.",
    like: "An order form, not a set of instructions.",
    from: ["kb-desired"], to: ["kb-api", "k8s-deployment"],
    title: "Every manifest has these four parts", lang: "yaml", code: "apiVersion: apps/v1\nkind: Deployment          # what kind of thing\nmetadata: { name: shop }  # its name\nspec:                     # how you want it to be\n  replicas: 3\n  selector: { matchLabels: { app: shop } }\n  template:               # the pod to copy\n    metadata: { labels: { app: shop } }\n    spec:\n      containers:\n        - name: web\n          image: ghcr.io/acme/shop:1.4.2",
    gotchas: ["Labels are the glue. A Service whose selector does not match the pod labels sends traffic nowhere, without an error.", "kubectl diff -f shows what would change before you apply it."],
    std: ["Kubernetes API reference; kubectl explain", "kubectl explain deployment.spec documents every field in your terminal."] });

  add("ct-k8s", "kb-api", { kind: "component", name: "API server and etcd", short: "API server", icon: "🏛️",
    plain: "The front desk of the cluster. Every request goes through it. It checks who you are, then writes what you want into a database called etcd.",
    why: "With one place that holds the truth, all the other parts can be simple and can restart at any time.",
    like: "A town hall with a single register: nothing is official until it is written there.",
    from: ["kb-manifest"], to: ["kb-controllers", "kb-scheduler", "k8s-control-plane"],
    title: "What kubectl apply goes through", code: "1. who are you?            authentication   401\n2. may you do this?        RBAC             403\n3. is it allowed here?     admission rules  denied\n4. is it valid?            schema           422\n5. write it to etcd        done: \"configured\"\n\nNothing is running yet. Your wish is only recorded.",
    gotchas: ["\"deployment configured\" means saved, not working. Check with kubectl rollout status.", "If the API server is down, running pods keep serving. You just cannot change anything.", "etcd needs a majority of its members, so clusters run three or five."],
    std: ["Control plane", "Managed services such as EKS and GKE run this part for you."] });

  add("ct-k8s", "kb-controllers", { kind: "component", name: "Controllers", icon: "🔁",
    plain: "Small programs that each watch one kind of thing and run the compare-and-fix loop for it. One counts pods, another watches machines.",
    why: "Many simple loops are easier to trust than one clever program that knows everything.",
    like: "Stagehands who each look after one prop and put it back whenever it moves.",
    from: ["kb-api", "kb-desired"], to: ["kb-scheduler", "kb-rollout"],
    title: "A chain of small jobs", code: "Deployment controller   \"version 1.4.2 needs a ReplicaSet\"\nReplicaSet controller   \"it needs 3 pods, I see 0\" -> creates 3\nNode controller         \"node B has gone quiet\"\nJob controller          \"run this once until it succeeds\"",
    gotchas: ["A dead machine is not noticed at once. It is marked NotReady after about 50 seconds (40 in older versions), and its pods are replaced about 5 minutes later by default.", "They work at different moments, so for a second or two the cluster can look half done. That is normal."],
    std: ["kube-controller-manager; operators", "An operator is a controller someone else wrote, for example one that runs PostgreSQL."] });

  add("ct-k8s", "kb-scheduler", { kind: "component", name: "Scheduler", icon: "🧩",
    plain: "Chooses a machine for every new pod. It rules out the ones that do not fit, scores the rest and picks the best.",
    why: "Placing hundreds of pods by hand, and again after every failure, is not a job for people.",
    like: "A restaurant host who knows table sizes and spreads guests between waiters.",
    from: ["kb-api", "kb-controllers"], to: ["kb-kubelet"],
    title: "Filter, then score", code: "Filter   enough CPU and memory left to promise?\n         right labels, zone, disk, GPU?\n         is the node closed to this pod (taint)?\nScore    spread copies over machines and zones\n         prefer nodes that already hold the image\n\nNobody fits -> the pod stays Pending",
    gotchas: ["\"0/3 nodes are available: insufficient cpu\" can appear on a nearly idle cluster, because requests are counted, not real use.", "Without spread rules, all copies can land on one machine and go down with it."],
    std: ["kube-scheduler, topology spread constraints", "It only decides. The kubelet does the starting."] });

  add("ct-k8s", "kb-requests", { name: "Requests and limits", short: "Requests", icon: "🎟️", note: "what a pod reserves",
    plain: "A request is how much CPU and memory is set aside for a pod. A limit is the most it may use.",
    why: "The scheduler needs honest numbers to fill machines without overfilling them.",
    like: "Booking a table for four (request), in a room where the fire rules allow six (limit).",
    from: ["ct-cgroups"], to: ["kb-scheduler", "k8s-autoscaling"],
    title: "In the pod spec", lang: "yaml", code: "resources:\n  requests:\n    cpu: 250m        # a quarter of a CPU\n    memory: 256Mi\n  limits:\n    memory: 256Mi    # over this: OOMKilled\n    # many teams leave out a CPU limit, because\n    # it slows pods down even when CPU is free",
    gotchas: ["Too high: you pay for idle machines. Too low: pods crowd together and slow each other down.", "Pods without requests are the first to be thrown out when a node runs short of memory.", "512m of memory means half a byte. You want 512Mi."],
    std: ["Quality of Service classes, Vertical Pod Autoscaler", "Measure a week of real use, then set the numbers."] });

  add("ct-k8s", "kb-kubelet", { kind: "component", name: "Kubelet (on every machine)", short: "Kubelet", icon: "👷",
    plain: "The agent on each machine. It sees that a pod has been given to it, pulls the image, starts the containers, and reports how they are doing.",
    why: "The control plane only makes decisions. Something on each machine has to carry them out.",
    like: "The site manager who gets plans from head office and sends back progress.",
    from: ["kb-scheduler", "ct-registry"], to: ["k8s-pod", "kb-probes"],
    title: "Starting one pod", code: "1. see it:    \"pod shop-7d9f is assigned to me\"\n2. network:   give the pod an IP address\n3. image:     pull it, unless it is already here\n4. start:     ask containerd to run it\n5. watch:     run health checks, restart on failure\n6. report:    Running, Ready, or what went wrong",
    gotchas: ["It restarts crashed containers with growing pauses: 10 s, 20 s, 40 s, up to 5 minutes. That pause is CrashLoopBackOff.", "A full disk makes it evict pods, often because of old images and logs."],
    std: ["kubelet, Container Runtime Interface", "kube-proxy (or eBPF) next to it handles Service addresses."] });

  // ---------- 5. living with it ----------
  add("ct-live", "kb-probes", { name: "Health checks (probes)", short: "Probes", icon: "🩺", note: "is it well?",
    plain: "Questions Kubernetes keeps asking your app. \"Are you ready for traffic?\" and \"Are you still alive?\" lead to different actions.",
    why: "A process can be running and still be useless: starting up, stuck, or cut off from its database.",
    like: "Asking a waiter \"can you take another table?\" is not the same as checking for a pulse.",
    from: ["kb-kubelet"], to: ["kb-rollout", "kb-traffic"],
    title: "Three questions", lang: "yaml", code: "startupProbe:     # finished starting? (others wait)\n  httpGet: { path: /healthz, port: 3000 }\n  failureThreshold: 30\nreadinessProbe:   # no -> stop sending traffic\n  httpGet: { path: /ready, port: 3000 }\nlivenessProbe:    # no -> restart the container\n  httpGet: { path: /healthz, port: 3000 }",
    gotchas: ["Never check the database in a liveness probe. A short database outage would then restart every pod at once.", "With no readiness probe, traffic arrives the moment the process starts, and users see 502 and 503 during each deploy."],
    std: ["Liveness, readiness and startup probes", "Readiness is the one to add first."] });

  add("ct-live", "kb-rollout", { name: "Rolling update and rollback", short: "Rollout", icon: "🎢", note: "shipping a new version",
    plain: "Change the image in your file and apply it. New pods start, old ones leave only once the new ones are ready, a few at a time.",
    why: "Users should not notice that you shipped something.",
    like: "Changing the tires one by one while the car is held up.",
    from: ["kb-controllers", "kb-probes", "ct-tags"], to: ["deploy-rolling", "k8s-deployment"],
    title: "Ship, watch, go back", lang: "bash", code: "kubectl set image deploy/shop web=ghcr.io/acme/shop:1.5.0\nkubectl rollout status deploy/shop\nkubectl rollout undo deploy/shop\n\n# default: at most 25% extra pods and 25% missing",
    gotchas: ["Old and new versions run side by side for a while, so both must work with the same database.", "A rollback restores the image and settings, not your data."],
    std: ["Deployment strategy; Argo Rollouts, Flagger", "The Delivery tab compares rolling, blue/green and canary."] });

  add("ct-live", "kb-traffic", { name: "How traffic finds a pod", short: "Traffic", icon: "🧭", note: "from the internet inward",
    plain: "Pods come and go, each with a new address. A Service gives them one steady name, and a Gateway or Ingress lets the outside world in.",
    why: "No caller could keep up with addresses that change all day.",
    like: "A switchboard: the number stays the same, whoever is on shift.",
    from: ["ct-ports", "kb-probes"], to: ["k8s-service", "eks-ingress-controller"],
    title: "Three ways to test, from the inside out", lang: "bash", code: "# 1. the pod itself\nkubectl port-forward pod/shop-7d9f 8080:3000\n# 2. the Service: does it have any pods behind it?\nkubectl get endpointslices -l kubernetes.io/service-name=shop\n# 3. the front door\ncurl -v https://shop.example.com",
    gotchas: ["503 from the front door with healthy pods nearly always means no endpoints: wrong labels, or nothing ready.", "A Service's port and targetPort are often swapped. targetPort is the one your app listens on."],
    std: ["Service, Gateway API, Ingress", "Gateway API is the newer way in."] });

  add("ct-live", "kb-helm", { name: "Helm and Kustomize", short: "Helm", icon: "🧰", note: "many similar files",
    plain: "Tools that produce manifests for you, so that test and production share one set of files and differ only where they should.",
    why: "Copies of the same YAML for each environment drift apart within weeks.",
    like: "A form letter with blanks (Helm), or one original with sticky-note corrections (Kustomize).",
    from: ["kb-manifest"], to: ["kb-api", "deploy-gitops"],
    title: "Two approaches", lang: "bash", code: "# Helm: templates + values, and packages made by others\nhelm upgrade --install shop ./chart -f values-prod.yaml\n\n# Kustomize: a base + patches, built into kubectl\nkubectl apply -k overlays/production",
    gotchas: ["A chart from the internet can create anything in your cluster. Read helm template output before you install.", "Two people running these by hand overwrite each other. Let CI or GitOps do it."],
    std: ["Helm, Kustomize, Argo CD, Flux", "Start with plain YAML. Add one when copying starts to hurt."] });

  add("ct-live", "kb-debug", { name: "Finding out what is wrong", short: "Debugging", icon: "🔦", note: "always the same order",
    plain: "Four commands answer most questions: what state is it in, what happened to it, what did it say, and what does it look like inside.",
    why: "Guessing and restarting hides the cause. The cluster has usually written it down already.",
    like: "A doctor's routine: look, read the chart, ask, then examine.",
    from: ["kb-kubelet"], to: ["k8s-observability"],
    title: "In this order", lang: "bash", code: "kubectl get pods                     # which state?\nkubectl describe pod shop-7d9f       # events, at the end\nkubectl logs shop-7d9f --previous    # words of the crashed one\nkubectl debug -it shop-7d9f --image=busybox   # look around",
    gotchas: ["Plain kubectl logs shows the new container. After a crash you want --previous.", "Events are deleted after about an hour, so look soon or send them somewhere.", "Check the context first: kubectl config current-context. Many accidents happen in the wrong cluster."],
    std: ["kubectl, k9s, Lens", "Use the widget in this band to read a status."] });

  add("ct-live", "kb-need", { name: "Do you need Kubernetes?", short: "Need it?", icon: "🤔", note: "often: not yet",
    plain: "It pays off with many services, several teams or special needs. For one app and a database it mostly adds work.",
    why: "It solves problems of scale. Without those problems you only get the cost: upgrades, security and things to learn.",
    like: "A container port is wonderful, unless you have one parcel.",
    from: ["ct-compose"], to: ["eks", "ecs-fargate"],
    title: "A rough ladder", code: "one small app          a platform (Vercel, Render, Fly) or Compose\na few services         ECS on Fargate, Cloud Run\nmany services, teams   managed Kubernetes (EKS, GKE, AKS)\nown hardware, GPUs     Kubernetes, with people to run it",
    gotchas: ["A new version comes out about three times a year, and managed services charge extra or force upgrades on old ones.", "Containers alone already give you most of the benefit, and your images move to Kubernetes unchanged later."],
    std: ["Managed container platforms", "The Infrastructure tab compares ECS, EKS and Lambda."] });

  // ---------- rail ----------
  add("ct-rail", "ct-immutable", { name: "Replace, never repair", short: "Replace", icon: "♻️", note: "for every change",
    plain: "Do not log in and fix a running container. Change the recipe, build a new image and replace the old one.",
    why: "A fix made by hand disappears at the next restart, and nobody knows it was there.",
    like: "Correct the master copy and print again, instead of writing on one printout.",
    to: ["ct-image", "kb-rollout"],
    title: "One image, every environment", code: "build once   -> shop:1.5.0\ntest         -> shop:1.5.0 + test settings\nproduction   -> shop:1.5.0 + production settings\n\nSettings come from outside. The image is the same.",
    gotchas: ["Building again for production means you ship something you did not test.", "A container that works only after someone \"did something\" in it is a bug in the Dockerfile."],
    std: ["Immutable infrastructure", "Also called cattle, not pets."] });

  add("ct-rail", "ct-safety", { name: "Container security basics", short: "Safety", icon: "🦺", note: "for every image",
    plain: "Run as an ordinary user, use small base images, keep secrets out, and scan for known holes.",
    why: "The wall around a container is thinner than that of a virtual machine, so leave an intruder as little as possible.",
    like: "Locking inner doors too, not only the front gate.",
    to: ["ct-dockerfile", "k8s-admission-policy"],
    title: "A safer pod", lang: "yaml", code: "securityContext:\n  runAsNonRoot: true\n  allowPrivilegeEscalation: false\n  readOnlyRootFilesystem: true\n  capabilities: { drop: [\"ALL\"] }\n  seccompProfile: { type: RuntimeDefault }",
    gotchas: ["--privileged turns nearly all of the walls off. Fixing \"operation not permitted\" that way is a bad trade.", "An image that was clean in March has known holes by June. Rebuild regularly, even without code changes."],
    std: ["CIS Benchmarks, Pod Security Standards, Trivy", "The Security tab covers supply-chain attacks."] });

  // ---------- pictures ----------
  C.addTabDiagrams({
    containers: {
      title: "Build, ship, run",
      summary: "A Dockerfile and code are built into an image, pushed to a registry, pulled by a server and run as a container that keeps its data in a volume.",
      zones: [
        { label: "YOUR LAPTOP OR CI", c0: 0, r0: 0, c1: 1, r1: 1, kind: "default" },
        { label: "ANY SERVER", c0: 3, r0: 0, c1: 4, r1: 1, kind: "default" }
      ],
      nodes: [
        { id: "file", label: "Dockerfile", icon: "📜", col: 0, row: 0, role: "input", tag: "RECIPE", sub: "about 10 lines", glyph: "code", node: "ct-dockerfile" },
        { id: "code", label: "Your code", icon: "💻", col: 0, row: 1, role: "input", tag: "FILES", sub: "app + package list", glyph: "terminal", node: "st-program" },
        { id: "build", label: "docker build", icon: "🏗️", col: 1, row: 0, role: "backend", tag: "BUILD", sub: "one layer per line", glyph: "worker", node: "ct-build-cache" },
        { id: "image", label: "Image", icon: "📦", col: 1, row: 1, role: "focal", tag: "FROZEN", sub: "never changes", glyph: "pkg", node: "ct-image" },
        { id: "reg", label: "Registry", icon: "🏬", col: 2, row: 1, role: "store", tag: "STORE", sub: "every version", glyph: "bucket", node: "ct-registry" },
        { id: "engine", label: "Container engine", icon: "🪆", col: 3, row: 1, role: "backend", tag: "DOCKER", sub: "sets up the room", glyph: "gateway", node: "ct-runtime" },
        { id: "box", label: "Container", icon: "🚢", col: 3, row: 0, role: "focal", tag: "RUNNING", sub: "one process, alone", glyph: "server", node: "ct-container" },
        { id: "vol", label: "Volume", icon: "🧳", col: 4, row: 0, role: "store", tag: "KEPT", sub: "survives the box", glyph: "db", node: "ct-volumes" }
      ],
      flows: [
        { id: "build", label: "1. Build", steps: [
          { from: "file", to: "build", tag: "READ", kind: "link", text: "Docker reads your recipe from top to bottom." },
          { from: "code", to: "build", tag: "COPY IN", kind: "default", text: "Your files are copied in, except what .dockerignore leaves out." },
          { from: "build", to: "image", tag: "STACK LAYERS", kind: "accent", text: "Every line that changes files adds a layer. Unchanged lines are taken from the cache." },
          { from: "image", to: "reg", tag: "PUSH", kind: "default", text: "The image is uploaded under a name and version. Layers that are already there are skipped." }
        ] },
        { id: "run", label: "2. Run", steps: [
          { from: "reg", to: "engine", tag: "PULL", kind: "link", text: "A server downloads the image. It needs nothing else installed: no Node, no Python." },
          { from: "engine", to: "box", tag: "START", kind: "accent", text: "The engine creates the separate view and the limits, then starts your process inside." },
          { from: "box", to: "vol", tag: "SAVE DATA", kind: "default", text: "Anything that must last is written to a volume outside the container." }
        ] },
        { id: "update", label: "3. Update", steps: [
          { from: "code", to: "build", tag: "NEW CODE", kind: "link", text: "You fix a bug. Only the layers from your code downwards are rebuilt." },
          { from: "build", to: "image", tag: "1.4.3", kind: "default", text: "A new image appears next to the old one. The old one is still there to go back to." },
          { from: "image", to: "reg", tag: "PUSH", kind: "default", text: "Only the changed layers are uploaded, often a few megabytes." },
          { from: "reg", to: "engine", tag: "PULL", kind: "default", text: "The server fetches the same few layers." },
          { from: "engine", to: "box", tag: "REPLACE", kind: "accent", text: "The old container is stopped and a new one takes its place. Nobody edits a running one." },
          { from: "box", to: "vol", tag: "SAME DATA", kind: "default", text: "The new container plugs into the same volume and carries on." }
        ] }
      ]
    },
    "containers-k8s": {
      title: "What Kubernetes does with your YAML",
      summary: "kubectl sends a manifest to the API server; controllers create pods, the scheduler picks machines and the kubelet starts them; a Service sends traffic to pods that are ready.",
      zones: [
        { label: "CONTROL PLANE: DECIDES", c0: 1, r0: 0, c1: 2, r1: 1, kind: "default" },
        { label: "EACH NODE", c0: 3, r0: 0, c1: 3, r1: 1, kind: "default" }
      ],
      nodes: [
        { id: "you", label: "You", icon: "🙋", col: 0, row: 0, role: "input", tag: "KUBECTL", sub: "I want 3 copies", glyph: "terminal", node: "kb-manifest" },
        { id: "api", label: "API server", icon: "🏛️", col: 1, row: 0, role: "focal", tag: "TRUTH", sub: "writes it in etcd", glyph: "db", node: "kb-api" },
        { id: "ctl", label: "Controllers", icon: "🔁", col: 1, row: 1, role: "backend", tag: "COMPARE", sub: "wanted vs running", glyph: "worker", node: "kb-controllers" },
        { id: "sched", label: "Scheduler", icon: "🧩", col: 2, row: 1, role: "backend", tag: "PLACE", sub: "which machine?", glyph: "tree", node: "kb-scheduler" },
        { id: "kubelet", label: "Kubelet", icon: "👷", col: 3, row: 0, role: "backend", tag: "AGENT", sub: "one per machine", glyph: "bot", node: "kb-kubelet" },
        { id: "pod", label: "Pods", icon: "🫛", col: 3, row: 1, role: "focal", tag: "YOUR APP", sub: "on several nodes", glyph: "pkg", node: "kb-pod" },
        { id: "reg", label: "Registry", icon: "🏬", col: 4, row: 0, role: "external", tag: "IMAGES", sub: "every version", glyph: "bucket", node: "ct-registry" },
        { id: "svc", label: "Service", icon: "🧭", col: 3, row: 2, role: "backend", tag: "ADDRESS", sub: "whole cluster", glyph: "lb", node: "k8s-service" },
        { id: "user", label: "Visitor", icon: "👤", col: 0, row: 2, role: "input", tag: "REQUEST", sub: "via a load balancer", glyph: "phone", node: "kb-traffic" }
      ],
      flows: [
        { id: "apply", label: "1. kubectl apply", steps: [
          { from: "you", to: "api", tag: "APPLY YAML", kind: "link", text: "You send a file that says: three copies of shop 1.4.2. It is checked and saved. Nothing runs yet." },
          { from: "api", to: "ctl", tag: "CHANGED", kind: "default", text: "A controller sees the new wish, counts zero pods, and asks for three." },
          { from: "api", to: "sched", tag: "3 HOMELESS", kind: "default", text: "The scheduler sees pods without a machine and gives each one a node with room." },
          { from: "api", to: "kubelet", tag: "ONE IS YOURS", kind: "accent", text: "The agent on that node sees a pod assigned to it. All parts talk through the API server, never to each other." },
          { from: "kubelet", to: "reg", tag: "PULL", kind: "default", text: "It downloads the image, unless it already has it." },
          { from: "kubelet", to: "pod", tag: "START", kind: "accent", text: "It starts the containers, asks whether they are ready, and reports back." }
        ] },
        { id: "crash", label: "2. The app crashes", steps: [
          { from: "pod", to: "kubelet", tag: "IT EXITED", kind: "default", text: "The process inside a pod ends. The agent on the same machine notices at once." },
          { from: "kubelet", to: "pod", tag: "RESTART", kind: "accent", text: "It starts the container again, in the same pod on the same machine. If it keeps crashing, the pauses get longer." },
          { from: "kubelet", to: "api", tag: "REPORT", kind: "async", text: "It reports the restart. Three pods still exist, so the controllers and the scheduler have nothing to do." }
        ] },
        { id: "heal", label: "3. A machine dies", steps: [
          { from: "kubelet", to: "api", tag: "SILENCE", kind: "async", text: "The whole machine is gone, so its reports stop. After a while the cluster gives up on the pods it held." },
          { from: "api", to: "ctl", tag: "ONLY 2 LEFT", kind: "accent", text: "A controller counts two pods where you asked for three, and creates another." },
          { from: "api", to: "sched", tag: "1 HOMELESS", kind: "default", text: "The scheduler finds it a healthy machine." },
          { from: "api", to: "kubelet", tag: "YOURS NOW", kind: "default", text: "The agent on that other machine sees its new pod." },
          { from: "kubelet", to: "pod", tag: "START", kind: "accent", text: "It starts the pod, and there are three again. Nobody had to wake up." }
        ] },
        { id: "visit", label: "4. A visitor arrives", steps: [
          { from: "user", to: "svc", tag: "GET /", kind: "link", text: "The request comes through a load balancer to the Service, whose address never changes." },
          { from: "svc", to: "pod", tag: "A READY ONE", kind: "accent", text: "It goes to one of the pods that say they are ready. The others get nothing." },
          { from: "pod", to: "svc", tag: "THE PAGE", kind: "default", text: "The pod answers." },
          { from: "svc", to: "user", tag: "200 OK", kind: "async", text: "The reply goes back the way it came. The control plane was not involved, so visitors are served even while it is down." }
        ] }
      ]
    }
  });
})(window.CATALOG);
