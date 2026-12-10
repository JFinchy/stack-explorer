# Infrastructure: Inside the Kubernetes cluster (EKS)

> Audio id: `infra-kubernetes`. Save the NotebookLM audio as `audio/infra-kubernetes.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on your Compute pick is EKS, so this is what runs inside it: the control plane, nodes, pods and the Services between them, how they scale, get permissions and secrets, and whether a service mesh carries the traffic.

## Inside the Kubernetes cluster (EKS)

Your Compute pick is EKS, so this is what runs inside it: the control plane, nodes, pods and the Services between them, how they scale, get permissions and secrets, and whether a service mesh carries the traffic.

**Choice on the page: Node provisioning.** Options: Karpenter, Managed node groups + Cluster Autoscaler, EKS Auto Mode, EKS on Fargate.

**Choice on the page: Service mesh.** Options: No service mesh, Istio (sidecar mode), Istio ambient mode, Linkerd.

**Interactive widget: Inside the cluster: one request's path.** The orders service calls the payments service. Pick a mesh and see every hop, what it does, and what you get for it.

**Interactive widget: Pods, nodes and autoscaling.** Traffic jumps. Watch the autoscaler ask for more pods, the pods that do not fit wait for nodes, and how long your node provisioning takes to catch up (illustrative numbers).

**Warnings the page shows for some combinations:**
- Kubernetes lets every pod reach every other pod by default. Enable network policy enforcement in the VPC CNI (or Calico/Cilium) and start with a default-deny policy per namespace.
- Every pod now runs an Envoy sidecar: extra memory and CPU per pod, a little latency per hop, and a rolling restart of every workload to upgrade Istio. Ambient mode gives mTLS without per-pod proxies.
- A service mesh pays off with many services calling each other. A monolith has few internal calls, so the mesh adds moving parts for little gain beyond mTLS.
- The mesh encrypts pod-to-pod traffic with mutual TLS and gives each service an identity, which covers "TLS all the way to the app" inside the cluster without certificates in your code.
- Istio ambient mode needs its ztunnel DaemonSet on every node, and EKS on Fargate cannot run DaemonSets. Use sidecar mode, or run meshed pods on EC2 nodes (Karpenter, node groups or Auto Mode).
- EKS on Fargate has no nodes, so no DaemonSets: log shippers, monitoring and security agents must run as sidecars, and privileged pods and GPUs are not available.
- Cluster Autoscaler adds nodes in steps through Auto Scaling groups, often taking a few minutes. Keep spare replicas for sudden spikes, or let Karpenter launch right-sized nodes faster.

### Kubernetes NetworkPolicy (NetworkPolicy)

Firewall rules between pods inside a Kubernetes cluster: which pods may talk to which, on which ports, chosen by labels rather than IP addresses.

**Why it exists:** By default every pod can reach every other pod. If one is compromised, it can probe the whole cluster. NetworkPolicies turn that into allow lists, so the payments pods accept connections only from the checkout pods.

**Analogy:** Interior doors with badge readers, so getting into the building does not open every office.

**Gotchas:**
- Policies only work if the network plugin enforces them (the Amazon VPC CNI with network policy enabled, Calico or Cilium). Otherwise they are accepted and silently ignored.
- Once any policy selects a pod, everything not allowed is denied, including DNS. Forget to allow port 53 to CoreDNS and every lookup fails with timeouts.
- Rules match labels, so a pod that can set its own labels can sometimes grant itself access; control who can label pods.

**On Google Cloud:** GKE network policy (Dataplane V2). GKE Dataplane V2 is built on Cilium and enforces NetworkPolicy natively.

### EKS control plane (Control plane)

The brain of the cluster: the API server you talk to with kubectl, etcd where the desired state is stored, the scheduler that places pods on nodes, and controllers that keep reality matching what you declared.

**Why it exists:** Kubernetes is declarative: you say "6 copies of web, version 1.4.2" and controllers keep making it true when pods crash or nodes die. EKS runs this control plane across three Availability Zones, patches it and backs up etcd, so you only manage your workloads and nodes.

**Analogy:** An air traffic control tower: it never flies a plane, but it decides where every plane goes and reroutes them when a runway closes.

**Gotchas:**
- Upgrades are yours: one minor version at a time, control plane first, then add-ons and nodes. Clusters left on old versions move to extended support, which costs several times more per hour.
- Removed APIs break deploys after an upgrade: kubectl apply fails with "no matches for kind ... in version ...". Scan manifests and Helm charts for deprecated APIs before upgrading.
- A public API endpoint open to 0.0.0.0/0 is common in tutorials. Restrict it to known IP ranges or make it private, and give access through EKS access entries, not shared kubeconfigs.
- Too many controllers or clients polling the API server cause throttling (HTTP 429 from the API server) and slow deploys; watch API server request metrics.

**On Google Cloud:** GKE control plane. Also managed and free of node management in Autopilot; GKE release channels upgrade the control plane automatically unless you opt out.

### Karpenter

An open-source autoscaler that watches for pods that cannot be scheduled and launches exactly the EC2 instance that fits them, often in under a minute. It also removes or replaces nodes that are empty or too big.

**Why it exists:** Node groups force you to pick instance types up front and scale in fixed steps. Karpenter reads each pending pod's CPU, memory, architecture and zone needs, picks from many instance types (including Spot) and packs pods tightly, which cuts both scaling time and cost.

**Analogy:** A taxi dispatcher who sends exactly the right size of car for each group waiting at the rank, instead of a fixed fleet of buses.

**As a choice:** Launches right-sized instances directly for pending pods; consolidates idle capacity.

Pros:
- Fast scale-up (often under a minute)
- Many instance types and Spot
- Packs pods tightly to cut cost

Cons:
- Another controller to run and upgrade
- Consolidation churn needs PDBs
- You still own node images and patching

**Best for:** Most EKS clusters that run varied workloads and care about cost.

**Gotchas:**
- Consolidation moves pods to cheaper nodes. Without PodDisruptionBudgets and enough replicas, that churn shows up as dropped requests or 502s from the load balancer.
- Spot capacity can be reclaimed with two minutes' notice; keep critical workloads able to run on on-demand, and spread across many instance types.
- Set limits on each NodePool. A runaway Deployment otherwise turns into a very large EC2 bill.
- Karpenter itself must run somewhere stable (a small managed node group or Fargate), not on nodes it manages.

**On Google Cloud:** GKE node auto-provisioning and Autopilot. GKE can create node pools to fit pending pods, and Autopilot removes node management entirely.

### Managed node groups + Cluster Autoscaler (Node groups)

Groups of identical EC2 instances that EKS creates and updates for you. The Cluster Autoscaler adds an instance to a group when pods are pending and removes one when nodes are underused.

**Why it exists:** It is the classic, predictable model: you choose instance types per group, EKS handles node updates with draining, and capacity changes in steps through Auto Scaling groups. Many companies standardize on it for compliance and simplicity.

**Analogy:** A fleet of identical buses: easy to manage, but a group of three still gets a whole bus.

**As a choice:** Fixed instance types in EKS-managed groups, scaled by Cluster Autoscaler.

Pros:
- Predictable and widely understood
- EKS drains nodes during updates
- Simple capacity and compliance reviews

Cons:
- Slower scale-up (minutes)
- Bin-packing waste with one instance type
- More groups to manage per AZ and shape

**Best for:** Steady workloads and teams that prefer fixed, reviewed instance types.

**Gotchas:**
- Scaling is slower: the autoscaler notices pending pods, raises the Auto Scaling group, and the instance boots and joins, often two to four minutes. Meanwhile traffic queues and can time out with 504s.
- One instance type per group means bin-packing waste: pods that need a lot of memory leave CPU idle, and vice versa.
- Groups pinned to one AZ plus EBS-backed pods: the autoscaler must scale the group in the volume's AZ, so configure one group per AZ for stateful workloads.

**On Google Cloud:** GKE Standard node pools with cluster autoscaler. The same model: fixed machine types per pool, scaled in steps.

### EKS Auto Mode (Auto Mode)

AWS manages the nodes as well as the control plane: it picks and patches instances (using Karpenter under the hood) and runs core add-ons such as the load balancer controller, storage driver and pod networking.

**Why it exists:** Most of the work of running EKS is the node layer: AMIs, patching, scaling and add-on upgrades. Auto Mode hands that to AWS for a management fee on top of the instance price, so small platform teams can run Kubernetes without becoming node operators.

**Analogy:** Leasing cars with servicing included: you still choose where to drive, but someone else changes the oil and swaps the tyres.

**As a choice:** AWS manages nodes, scaling and core add-ons for an extra fee.

Pros:
- No node AMIs or patching to own
- Karpenter-style fast scaling built in
- Core add-ons kept up to date

Cons:
- Management fee per instance
- Less control over nodes
- Regular node replacement

**Best for:** Small platform teams that want Kubernetes without operating the node layer.

**Gotchas:**
- Nodes are locked down and replaced on a schedule; you cannot SSH in or customize the AMI freely, and workloads must handle regular restarts with PDBs.
- There is a per-instance management fee on top of EC2 pricing; compare it with the cost of the engineering time it saves.
- Existing clusters with self-managed add-ons need a migration plan: running both the built-in and your own load balancer controller leads to conflicting target groups and 503s.

**On Google Cloud:** GKE Autopilot. The closest match: Google manages nodes and charges per pod resource request rather than per node.

### EKS on Fargate (Fargate pods)

Each pod runs in its own small virtual machine that AWS provides on demand. There are no nodes to see, patch or scale; you pay for the CPU and memory each pod requests.

**Why it exists:** It gives strong isolation between pods and no node management at all, which suits small or spiky workloads and teams that want serverless operations with Kubernetes APIs.

**Analogy:** Booking a hotel room per guest instead of renting a whole house and deciding who shares which room.

**As a choice:** Every pod in its own AWS-managed micro-VM; no nodes at all.

Pros:
- No nodes to patch or scale
- Strong isolation per pod
- Pay per pod request

Cons:
- No DaemonSets, privileged pods or GPUs
- Slower pod start
- Higher price per vCPU at steady load

**Best for:** Small or spiky workloads, batch jobs, and teams that want no node operations.

**Gotchas:**
- No DaemonSets, privileged containers or GPUs. Agents that run per node (log shippers, Istio ambient's ztunnel, many security tools) must become sidecars or will not work.
- Each new pod waits for its own micro-VM, typically up to a minute, so spikes are absorbed more slowly than with warm nodes; requests may time out with 504s meanwhile.
- You pay for requested CPU and memory rounded up to Fargate sizes, so oversized requests cost real money.

**On Google Cloud:** GKE Autopilot. Autopilot also bills per pod request without visible nodes, but supports DaemonSets within its rules.

### Pods and containers (Pods)

A pod is one or more containers that share an IP address and storage and always run together on one node. Your app container lives in a pod, sometimes with helpers such as a log shipper or mesh proxy.

**Why it exists:** Kubernetes schedules, restarts and scales pods, not processes. Requests tell the scheduler how much CPU and memory a pod needs, limits cap it, and probes tell Kubernetes when the pod is alive and ready for traffic.

**Analogy:** A shipping container that may hold a main crate plus a small toolbox strapped to it: they always travel on the same truck.

**Gotchas:**
- A liveness probe that checks the database restarts every pod when the database blips, turning a small outage into a big one. Liveness checks the process only; readiness can check dependencies.
- Going over the memory limit kills the container (OOMKilled) and it restarts in CrashLoopBackOff. Without a CPU request, the scheduler overpacks nodes and everything slows.
- Pods get no traffic until readiness passes. If none pass, the Service has no endpoints and the load balancer answers 503.
- On shutdown the pod gets SIGTERM while load balancers may still send requests for a few seconds; a short preStop sleep avoids 502s during every deploy.

**On Google Cloud:** Pods on GKE. Identical Kubernetes objects; Autopilot bills per pod request and enforces requests on every container.

### Deployments and disruption budgets (Deployments)

A Deployment keeps a set number of identical pods running and replaces them gradually when you ship a new version. A PodDisruptionBudget limits how many can be taken down at once for maintenance.

**Why it exists:** You want zero-downtime releases and self-healing: if a node dies, its pods are recreated elsewhere. StatefulSets do the same for pods that need stable names and disks, DaemonSets run one pod per node, and Jobs or CronJobs run work to completion.

**Analogy:** A shift manager who always keeps six cashiers on the floor and swaps them one at a time when the new uniform arrives.

**Gotchas:**
- Without a PodDisruptionBudget, a node upgrade or Karpenter consolidation can drain every replica at once and the service returns 503 until pods are back.
- Without topology spread, the scheduler may put all replicas in one AZ; losing that zone takes the service down despite multi-AZ subnets.
- A rollout with a broken image stalls (ImagePullBackOff or failing readiness) but keeps old pods serving; `kubectl rollout undo` or a GitOps revert brings back the previous version.
- A PDB of minAvailable 100% blocks every drain, so node upgrades hang. Leave room for at least one pod to move.

**On Google Cloud:** Deployments on GKE. Same objects; GKE surge upgrades respect PodDisruptionBudgets the same way.

### Services, CoreDNS and Gateway API (Services)

Pods come and go with new IPs, so a Service gives a group of pods one stable name, such as payments.payments.svc.cluster.local. CoreDNS answers that name and traffic is spread across the ready pods.

**Why it exists:** Services are how pods find each other without hard-coded addresses. ClusterIP Services are internal; traffic from outside arrives through an Ingress or the newer Gateway API, which the AWS Load Balancer Controller turns into an ALB that targets pod IPs directly.

**Analogy:** A department's main phone number that always rings whoever is on duty, however often staff change desks.

**Gotchas:**
- A Service selector that matches no ready pods has no endpoints: callers get connection refused, and an ALB in front returns 503.
- Long-lived connections (gRPC, HTTP/2 keep-alive) stick to one pod, because kube-proxy balances connections, not requests. Use client-side balancing or a mesh for gRPC.
- CoreDNS is on the path of every call: under-provisioned CoreDNS or ndots:5 search-path lookups cause slow resolution and intermittent getaddrinfo EAI_AGAIN errors.
- Ingress-NGINX, the most common community ingress controller, has been retired by the Kubernetes project; new clusters should use the Gateway API or the AWS Load Balancer Controller.

**On Google Cloud:** Services and Gateway API on GKE. The GKE Gateway controller provisions Google load balancers from Gateway API resources.

### Pod autoscaling (HPA, KEDA) (Autoscaling)

The Horizontal Pod Autoscaler adds or removes pods to keep a metric, usually CPU, near a target. KEDA scales on events such as queue length, down to zero. New pods that do not fit trigger more nodes.

**Why it exists:** Traffic changes through the day. Scaling pods on load keeps latency steady without paying for peak capacity all the time, and pairing it with node provisioning (Karpenter, node groups) makes room for the new pods.

**Analogy:** Opening more checkout lanes when the queue grows, and calling in more staff when every lane is open.

**Gotchas:**
- HPA on CPU needs CPU requests set on every container and the metrics server installed; without them the HPA shows <unknown> and never scales.
- Scaling reacts in tens of seconds and new nodes take a minute or more; sudden spikes still queue. Keep headroom (higher minReplicas) for known peaks.
- Do not let HPA and a fixed replicas field in Git fight: GitOps tools reset the count and pods flap. Leave replicas out of the manifest when HPA owns it.
- Scale-in too fast and in-flight requests are cut off with 502s; use a stabilization window and graceful shutdown.

**On Google Cloud:** HPA and KEDA on GKE. Identical tools; GKE also offers multidimensional and vertical pod autoscaling.

### Pod networking (Amazon VPC CNI) (VPC CNI)

On EKS every pod gets a real IP address from your VPC subnets, so load balancers, security groups and other AWS services can reach pods directly, without an overlay network.

**Why it exists:** Direct VPC addressing makes pods first-class network citizens: an ALB can target pod IPs, VPC flow logs show pods, and security groups can apply per pod. The cost is that pods consume subnet addresses quickly.

**Analogy:** Giving every employee a direct-dial number on the company switchboard rather than routing everyone through their manager's extension.

**Gotchas:**
- Pods stuck in ContainerCreating with "failed to assign an IP address to container" mean the subnet or the node's interfaces are out of IPs. Size pod subnets generously or use prefix delegation.
- Max pods per node is set by the instance type's network interfaces, not just CPU and memory; small instances fit surprisingly few pods.
- Pod-to-pod traffic inside one subnet never passes your Network Firewall; use NetworkPolicies or security groups for pods to control it.

**On Google Cloud:** GKE VPC-native clusters (alias IPs). Pods also get routable VPC addresses from a secondary range; Dataplane V2 (Cilium) handles policy.

### IAM for pods (EKS Pod Identity, IRSA) (Pod Identity)

Gives each Kubernetes service account its own IAM role, so the payments pods can read their secret and nothing else, instead of every pod borrowing the node's permissions.

**Why it exists:** Without it, pods use the node's instance role, so any compromised pod gets every permission any pod on that node needs. EKS Pod Identity (or the older IRSA, IAM roles for service accounts) hands out short-lived credentials per service account.

**Analogy:** Individual key cards per employee instead of one master key hanging by the door of each floor.

**Gotchas:**
- If the instance metadata service is reachable from pods, a compromised pod can still take the node's role. Require IMDSv2 with a hop limit of 1.
- Wrong association or namespace and the SDK quietly falls back to the node role, or fails with AccessDenied (HTTP 403) on the first AWS call.
- Roles per service account, not per cluster: one shared "app" role recreates the problem it was meant to solve.

**On Google Cloud:** Workload Identity Federation for GKE. Maps Kubernetes service accounts to Google service accounts or IAM principals in the same way.

### ConfigMaps and Secrets (Config)

ConfigMaps hold settings and Secrets hold passwords and keys for pods, as environment variables or files. In production the real secret usually lives in AWS Secrets Manager and an operator syncs it in.

**Why it exists:** Images should be the same in every environment, with configuration injected at run time. Kubernetes Secrets are only base64-encoded, so teams keep the source of truth in Secrets Manager (with rotation and audit) and sync it with External Secrets Operator or the Secrets Store CSI driver.

**Analogy:** The building's key safe: staff get the keys they need at the start of the shift, and the master copies stay in the bank vault.

**Gotchas:**
- base64 is not encryption: anyone who can read Secrets in a namespace can read the values. Limit get/list on Secrets with RBAC; EKS encrypts them at rest with KMS.
- Environment variables do not update when a secret rotates; pods keep the old password until restart and then fail with authentication errors. Mount files or restart on change.
- Secrets committed to Git in plain YAML are leaked forever; use sealed or external secrets in GitOps repos.
- A missing ConfigMap or Secret key stops the pod from starting (CreateContainerConfigError), which looks like a stuck rollout.

**On Google Cloud:** Secret Manager with the Secret Manager add-on or External Secrets. GKE can mount Secret Manager secrets through a CSI add-on, the same pattern as the Secrets Store CSI driver.

### Namespaces, RBAC and quotas (RBAC)

Namespaces split one cluster into areas per team or app. RBAC rules decide who can view, deploy or delete in each, and quotas cap how much CPU and memory each namespace may claim.

**Why it exists:** Shared clusters need guardrails: one team's runaway deploy should not starve others, and a developer's credentials should not be able to delete production. EKS maps IAM identities to Kubernetes groups through access entries.

**Analogy:** Floors in an office building, each with its own badge access and a cap on how many desks a team may take.

**Gotchas:**
- cluster-admin handed out "temporarily" tends to stay. Use namespaced roles, and review bindings regularly.
- Namespaces are not a hard security boundary: pods on the same node share a kernel. Truly untrusted tenants need separate node pools or clusters.
- A namespace quota rejects new pods with "exceeded quota" (HTTP 403 from the API server), which shows up as a Deployment stuck below its replica count.

**On Google Cloud:** Namespaces and RBAC with Google groups. GKE maps Google Groups to RBAC subjects; Fleet team scopes help multi-tenant clusters.

### Admission policy (Kyverno, Pod Security) (Policy)

Rules checked by the API server before anything is created: no privileged containers, images only from your registry, every pod must set resource requests. Bad manifests are rejected at deploy time.

**Why it exists:** Reviews miss things, and one privileged pod can take over a node. Pod Security Admission enforces the built-in baseline and restricted profiles per namespace; Kyverno, OPA Gatekeeper or ValidatingAdmissionPolicy add your own rules.

**Analogy:** Building control signing off on plans before construction, instead of inspecting after the walls are up.

**Gotchas:**
- Rejected manifests fail the deploy with an admission webhook error (HTTP 400 or 403 from the API server). Roll new rules out in audit or warn mode first.
- A policy webhook that is down can block every deploy, including the fix. Use failure policies deliberately and keep the policy engine highly available.
- Policies only check new objects; run reports to find existing workloads that break the rules.

**On Google Cloud:** Policy Controller (Gatekeeper-based) and Pod Security Admission. GKE Enterprise includes Policy Controller; Pod Security Admission is built into Kubernetes everywhere.

### Persistent volumes and StatefulSets (Volumes)

Containers lose their files when they restart. A PersistentVolumeClaim asks for a disk (EBS through the EBS CSI driver, or shared EFS) that survives restarts, and a StatefulSet gives each pod its own disk and stable name.

**Why it exists:** Some things need local state: a search index, a self-run database, a cache that should survive restarts. Most teams keep primary data in managed services (Aurora, DynamoDB, S3) and use volumes only where they must.

**Analogy:** A locker with your name on it at the gym, instead of leaving your things on the bench.

**Gotchas:**
- EBS volumes live in one AZ. A pod whose volume is in us-east-1a cannot start in 1b, so a zone outage strands it in Pending.
- Deleting a StatefulSet does not delete its volumes (by design); orphaned volumes keep costing money until cleaned up.
- Running your own database on Kubernetes means you own backups, failover and upgrades. Prefer a managed database unless you have a strong reason.

**On Google Cloud:** Persistent Disk and Filestore CSI drivers. Regional persistent disks can replicate across two zones, unlike single-AZ EBS volumes.

### Cluster observability (Cluster obs.)

Agents in the cluster collect pod metrics (Prometheus format), ship container logs (Fluent Bit) and forward traces (OpenTelemetry Collector) to a backend such as CloudWatch, Amazon Managed Prometheus and Grafana.

**Why it exists:** Pods are short-lived and spread across nodes, so you cannot SSH in and read a log file. Kubernetes exposes rich metrics (restarts, throttling, pending pods) that only help if something scrapes and stores them, with alerts on what matters.

**Analogy:** Flight recorders fitted to every plane, sending data to one control room instead of being read after each landing.

**Gotchas:**
- High-cardinality labels (user id, request id) explode metric storage and cost. Keep labels to bounded values.
- Logs at debug level from hundreds of pods quickly become the largest line on the bill; set retention and sample noisy logs.
- Alert on symptoms users feel (5xx rate, latency) more than causes (CPU), or on-call drowns in noise.

**On Google Cloud:** Google Cloud Managed Service for Prometheus and Cloud Logging. GKE ships logs and system metrics by default; managed Prometheus collects application metrics.

### No service mesh (No mesh)

Services call each other through plain Kubernetes Services. Retries, timeouts, encryption and metrics between services are handled in each app's code or libraries.

**Why it exists:** A mesh adds real complexity. With a handful of services, good HTTP client libraries, OpenTelemetry and NetworkPolicies cover most needs, and many successful companies run this way for years.

**Analogy:** Colleagues phoning each other directly and agreeing their own etiquette, without a switchboard that enforces it.

**As a choice:** Plain Kubernetes Services; resilience and security handled in app code.

Pros:
- Nothing extra to run or upgrade
- No proxy latency or memory
- Easy to debug

Cons:
- Retries and timeouts vary by team
- No automatic mTLS
- Harder internal canaries and per-call metrics

**Best for:** Monoliths and small numbers of services.

**Gotchas:**
- Every team implements retries and timeouts differently; one service with no timeout can tie up callers until they all return 504s.
- Traffic between pods is plain HTTP unless you add TLS, which some compliance reviews reject.
- Percentage-based canaries between internal services are hard without a proxy that can split traffic.

**On Google Cloud:** No mesh on GKE. Same trade-off: client libraries plus NetworkPolicy.

### Istio (sidecar mode) (Istio sidecar)

Istio injects an Envoy proxy container into every pod. All traffic in and out passes through it, so the mesh can encrypt it with mutual TLS, retry, split traffic between versions and record metrics without code changes.

**Why it exists:** With dozens of services, consistent security and traffic control in every codebase is impossible. The istiod control plane gives each workload a cryptographic identity (SPIFFE) and pushes routing and authorization rules to every proxy.

**Analogy:** A personal assistant at every desk who screens calls, checks ID, redials when a line drops and logs every conversation.

**As a choice:** Envoy sidecar in every pod: mTLS, traffic control and telemetry without code changes.

Pros:
- Full L7 features in every pod
- Automatic mTLS and service identity
- Huge ecosystem and docs

Cons:
- Memory and CPU per pod
- Pod restarts to upgrade
- Steep learning curve

**Best for:** Many services with strict security or traffic-management needs, and a platform team to run it.

**Gotchas:**
- Every pod pays for a proxy: tens of MB of memory, some CPU and a little latency per hop. Across thousands of pods that is a noticeable bill.
- Upgrading Istio means restarting every pod to get the new sidecar; plan rolling restarts per namespace.
- Mesh retries stack with app retries: 3 × 3 attempts turns one failure into nine calls and can cause a retry storm. Retry in one layer only.
- Strict mTLS breaks callers outside the mesh with connection resets or 503 ("upstream connect error"); migrate namespaces in permissive mode first.

**On Google Cloud:** Cloud Service Mesh. Google's managed, Istio-based mesh for GKE, with a managed control plane.

### Istio ambient mode (Istio ambient)

Istio without sidecars. A shared ztunnel proxy on each node encrypts all pod traffic with mTLS; optional waypoint proxies add retries, traffic splitting and HTTP rules only for the services that need them.

**Why it exists:** Sidecars cost memory in every pod and force restarts to upgrade. Ambient mode splits the mesh into a cheap secure layer (L4, ztunnel per node) and an optional L7 layer (waypoints), so most workloads get mTLS with almost no overhead.

**Analogy:** A secure courier service per building that seals every envelope, plus a mailroom clerk only for the departments that need parcels sorted and redirected.

**As a choice:** mTLS from a per-node ztunnel; L7 waypoint proxies only where needed.

Pros:
- No sidecar per pod
- Upgrade without restarting apps
- mTLS for everything cheaply

Cons:
- Newer, fewer integrations
- L7 needs waypoints deployed
- Node-level blast radius

**Best for:** Clusters that want mesh-wide mTLS without per-pod proxy cost.

**Gotchas:**
- ztunnel runs as a DaemonSet, so pods on EKS Fargate (no DaemonSets) cannot join the ambient mesh.
- L7 features (retries, header routing, HTTP authorization) only apply where a waypoint is deployed; without one you get mTLS and L4 rules only.
- A ztunnel problem affects every pod on that node at once, showing as connection resets or 503 upstream errors across services; monitor it closely.
- Newer than sidecar mode: check that the features and integrations you depend on are supported in ambient.

**On Google Cloud:** Istio ambient on GKE. Open-source Istio ambient runs on GKE; check Cloud Service Mesh documentation for managed ambient support.

### Linkerd

A lighter service mesh that adds a small proxy written in Rust to each pod. It turns on mutual TLS, retries, timeouts and per-route metrics with very little configuration.

**Why it exists:** Many teams want the core of a mesh (encryption, golden metrics, sensible load balancing) without Istio's size and learning curve. Linkerd focuses on doing a smaller set of things simply, with low per-pod overhead.

**Analogy:** A compact hatchback instead of a fully loaded truck: fewer features, much easier to drive every day.

**As a choice:** Lightweight Rust sidecars: mTLS, retries and golden metrics with little setup.

Pros:
- Simple to install and run
- Low per-pod overhead
- Great default metrics

Cons:
- Fewer advanced L7 features
- Stable builds via a vendor
- Still a sidecar per pod

**Best for:** Teams that want mesh basics quickly without Istio's complexity.

**Gotchas:**
- Stable releases come from Buoyant (free for small companies, paid above that); the open-source project publishes edge releases. Check the licensing fits before standardizing.
- Fewer advanced traffic features than Istio (for example, complex header-based routing and fault injection need extra pieces).
- Like any sidecar mesh, pods restart to pick up a new proxy version, and calls from outside the mesh fail mTLS with connection resets until permissive rules are set.

**On Google Cloud:** Linkerd on GKE. Runs the same on any Kubernetes; no managed Google offering.
