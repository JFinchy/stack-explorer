/* Content: inside the Kubernetes cluster (EKS) — control plane, node provisioning, pods, workloads, services,
   autoscaling, pod networking and identity, config and secrets, RBAC, admission policy, storage, observability,
   and service meshes (Istio sidecar, Istio ambient, Linkerd). Shown when Compute is EKS. */
(function (C) {
  "use strict";
  C.addNodes({
    "k8s-control-plane": {
      id: "k8s-control-plane", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "decides where pods run",
      name: "EKS control plane", short: "Control plane", icon: "🧭",
      plainEnglish: "The brain of the cluster: the API server you talk to with kubectl, etcd where the desired state is stored, the scheduler that places pods on nodes, and controllers that keep reality matching what you declared.",
      whyItExists: "Kubernetes is declarative: you say \"6 copies of web, version 1.4.2\" and controllers keep making it true when pods crash or nodes die. EKS runs this control plane across three Availability Zones, patches it and backs up etcd, so you only manage your workloads and nodes.",
      analogy: "An air traffic control tower: it never flies a plane, but it decides where every plane goes and reroutes them when a runway closes.",
      connects: { from: ["iam"], to: ["k8s-deployment", "karpenter", "k8s-admission-policy", "k8s-rbac-namespaces"] },
      config: { format: "code", lang: "bash", title: "Talking to the control plane",
        value: "aws eks update-kubeconfig --name prod --region us-east-1   # IAM identity -> cluster access entry\nkubectl get nodes\nkubectl apply -f deployment.yaml      # stored in etcd; controllers act on it\nkubectl get events --sort-by=.lastTimestamp   # why a pod is Pending, failing probes, OOMKilled\n\n# versions: about 14 months of standard support each, then paid extended support (higher hourly rate)" },
      gotchas: [
        "Upgrades are yours: one minor version at a time, control plane first, then add-ons and nodes. Clusters left on old versions move to extended support, which costs several times more per hour.",
        "Removed APIs break deploys after an upgrade: kubectl apply fails with \"no matches for kind ... in version ...\". Scan manifests and Helm charts for deprecated APIs before upgrading.",
        "A public API endpoint open to 0.0.0.0/0 is common in tutorials. Restrict it to known IP ranges or make it private, and give access through EKS access entries, not shared kubeconfigs.",
        "Too many controllers or clients polling the API server cause throttling (HTTP 429 from the API server) and slow deploys; watch API server request metrics."
      ],
      gcp: { name: "GKE control plane", note: "Also managed and free of node management in Autopilot; GKE release channels upgrade the control plane automatically unless you opt out." },
      resources: ["AWS::EKS::Cluster", "AWS::EKS::AccessEntry"],
      review: ["EKS standard and extended support durations and prices change; check the current Kubernetes version calendar."]
    },

    // ---------------- Node provisioning (picker "k8s-nodes") ----------------
    karpenter: {
      id: "karpenter", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "adds nodes when pods wait",
      name: "Karpenter", short: "Karpenter", icon: "🪄",
      plainEnglish: "An open-source autoscaler that watches for pods that cannot be scheduled and launches exactly the EC2 instance that fits them, often in under a minute. It also removes or replaces nodes that are empty or too big.",
      whyItExists: "Node groups force you to pick instance types up front and scale in fixed steps. Karpenter reads each pending pod's CPU, memory, architecture and zone needs, picks from many instance types (including Spot) and packs pods tightly, which cuts both scaling time and cost.",
      analogy: "A taxi dispatcher who sends exactly the right size of car for each group waiting at the rank, instead of a fixed fleet of buses.",
      connects: { from: ["k8s-autoscaling", "k8s-control-plane"], to: ["eks", "k8s-pod"] },
      config: { format: "yaml", title: "NodePool: Spot first, Graviton or x86, consolidate idle nodes",
        value: { apiVersion: "karpenter.sh/v1", kind: "NodePool", metadata: { name: "default" },
          spec: { template: { spec: { requirements: [
            { key: "karpenter.sh/capacity-type", operator: "In", values: ["spot", "on-demand"] },
            { key: "kubernetes.io/arch", operator: "In", values: ["arm64", "amd64"] }],
            nodeClassRef: { group: "karpenter.k8s.aws", kind: "EC2NodeClass", name: "default" } } },
            limits: { cpu: "200" }, disruption: { consolidationPolicy: "WhenEmptyOrUnderutilized", consolidateAfter: "1m" } } } },
      gotchas: [
        "Consolidation moves pods to cheaper nodes. Without PodDisruptionBudgets and enough replicas, that churn shows up as dropped requests or 502s from the load balancer.",
        "Spot capacity can be reclaimed with two minutes' notice; keep critical workloads able to run on on-demand, and spread across many instance types.",
        "Set limits on each NodePool. A runaway Deployment otherwise turns into a very large EC2 bill.",
        "Karpenter itself must run somewhere stable (a small managed node group or Fargate), not on nodes it manages."
      ],
      gcp: { name: "GKE node auto-provisioning and Autopilot", note: "GKE can create node pools to fit pending pods, and Autopilot removes node management entirely." },
      option: {
        summary: "Launches right-sized instances directly for pending pods; consolidates idle capacity.",
        pros: ["Fast scale-up (often under a minute)", "Many instance types and Spot", "Packs pods tightly to cut cost"],
        cons: ["Another controller to run and upgrade", "Consolidation churn needs PDBs", "You still own node images and patching"],
        bestFor: "Most EKS clusters that run varied workloads and care about cost."
      },
      extras: { provision: { nodeReadyS: 60, podStartS: 10, perPod: false, how: "Karpenter sees pending pods and launches a right-sized instance directly." } }
    },
    "managed-node-groups": {
      id: "managed-node-groups", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "fixed instance types in Auto Scaling groups",
      name: "Managed node groups + Cluster Autoscaler", short: "Node groups", icon: "🧱",
      plainEnglish: "Groups of identical EC2 instances that EKS creates and updates for you. The Cluster Autoscaler adds an instance to a group when pods are pending and removes one when nodes are underused.",
      whyItExists: "It is the classic, predictable model: you choose instance types per group, EKS handles node updates with draining, and capacity changes in steps through Auto Scaling groups. Many companies standardize on it for compliance and simplicity.",
      analogy: "A fleet of identical buses: easy to manage, but a group of three still gets a whole bus.",
      connects: { from: ["k8s-autoscaling"], to: ["eks", "k8s-pod"] },
      config: { format: "yaml", title: "Managed node group across two AZs (CloudFormation excerpt)",
        value: { AppNodes: { Type: "AWS::EKS::Nodegroup", Properties: { ClusterName: "prod", InstanceTypes: ["m7g.large"], AmiType: "AL2023_ARM_64_STANDARD",
          ScalingConfig: { MinSize: 2, DesiredSize: 3, MaxSize: 20 }, Subnets: ["!Ref PrivateSubnetA", "!Ref PrivateSubnetB"], UpdateConfig: { MaxUnavailable: 1 } } } } },
      gotchas: [
        "Scaling is slower: the autoscaler notices pending pods, raises the Auto Scaling group, and the instance boots and joins, often two to four minutes. Meanwhile traffic queues and can time out with 504s.",
        "One instance type per group means bin-packing waste: pods that need a lot of memory leave CPU idle, and vice versa.",
        "Groups pinned to one AZ plus EBS-backed pods: the autoscaler must scale the group in the volume's AZ, so configure one group per AZ for stateful workloads."
      ],
      gcp: { name: "GKE Standard node pools with cluster autoscaler", note: "The same model: fixed machine types per pool, scaled in steps." },
      resources: ["AWS::EKS::Nodegroup"],
      option: {
        summary: "Fixed instance types in EKS-managed groups, scaled by Cluster Autoscaler.",
        pros: ["Predictable and widely understood", "EKS drains nodes during updates", "Simple capacity and compliance reviews"],
        cons: ["Slower scale-up (minutes)", "Bin-packing waste with one instance type", "More groups to manage per AZ and shape"],
        bestFor: "Steady workloads and teams that prefer fixed, reviewed instance types."
      },
      extras: { provision: { nodeReadyS: 150, podStartS: 10, perPod: false, how: "Cluster Autoscaler raises an Auto Scaling group; the instance boots and joins the cluster." } }
    },
    "eks-auto-mode": {
      id: "eks-auto-mode", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "AWS runs nodes and core add-ons",
      name: "EKS Auto Mode", short: "Auto Mode", icon: "🤖",
      plainEnglish: "AWS manages the nodes as well as the control plane: it picks and patches instances (using Karpenter under the hood) and runs core add-ons such as the load balancer controller, storage driver and pod networking.",
      whyItExists: "Most of the work of running EKS is the node layer: AMIs, patching, scaling and add-on upgrades. Auto Mode hands that to AWS for a management fee on top of the instance price, so small platform teams can run Kubernetes without becoming node operators.",
      analogy: "Leasing cars with servicing included: you still choose where to drive, but someone else changes the oil and swaps the tyres.",
      connects: { from: ["k8s-control-plane"], to: ["eks", "k8s-pod", "eks-ingress-controller", "k8s-storage"] },
      config: { format: "code", lang: "bash", title: "Turning it on for a new cluster",
        value: "eksctl create cluster --name prod --enable-auto-mode\n# nodes are replaced regularly (a maximum node lifetime), so pods must tolerate restarts\n# built in: compute autoscaling, Load Balancer Controller, EBS CSI driver, VPC CNI, CoreDNS, kube-proxy" },
      gotchas: [
        "Nodes are locked down and replaced on a schedule; you cannot SSH in or customize the AMI freely, and workloads must handle regular restarts with PDBs.",
        "There is a per-instance management fee on top of EC2 pricing; compare it with the cost of the engineering time it saves.",
        "Existing clusters with self-managed add-ons need a migration plan: running both the built-in and your own load balancer controller leads to conflicting target groups and 503s."
      ],
      gcp: { name: "GKE Autopilot", note: "The closest match: Google manages nodes and charges per pod resource request rather than per node." },
      option: {
        summary: "AWS manages nodes, scaling and core add-ons for an extra fee.",
        pros: ["No node AMIs or patching to own", "Karpenter-style fast scaling built in", "Core add-ons kept up to date"],
        cons: ["Management fee per instance", "Less control over nodes", "Regular node replacement"],
        bestFor: "Small platform teams that want Kubernetes without operating the node layer."
      },
      extras: { provision: { nodeReadyS: 60, podStartS: 10, perPod: false, how: "AWS-managed Karpenter launches a right-sized instance; you never see the node group." } },
      review: ["EKS Auto Mode pricing and the set of managed add-ons change; check the current documentation."]
    },
    "eks-fargate-pods": {
      id: "eks-fargate-pods", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "one micro-VM per pod, no nodes",
      name: "EKS on Fargate", short: "Fargate pods", icon: "🫧",
      plainEnglish: "Each pod runs in its own small virtual machine that AWS provides on demand. There are no nodes to see, patch or scale; you pay for the CPU and memory each pod requests.",
      whyItExists: "It gives strong isolation between pods and no node management at all, which suits small or spiky workloads and teams that want serverless operations with Kubernetes APIs.",
      analogy: "Booking a hotel room per guest instead of renting a whole house and deciding who shares which room.",
      connects: { from: ["k8s-control-plane"], to: ["eks", "k8s-pod"] },
      config: { format: "yaml", title: "Fargate profile: pods in these namespaces run on Fargate",
        value: { AppProfile: { Type: "AWS::EKS::FargateProfile", Properties: { ClusterName: "prod", PodExecutionRoleArn: "arn:aws:iam::123456789012:role/eks-fargate-pods",
          Selectors: [{ Namespace: "web" }, { Namespace: "jobs", Labels: [{ Key: "runtime", Value: "fargate" }] }], Subnets: ["!Ref PrivateSubnetA", "!Ref PrivateSubnetB"] } } } },
      gotchas: [
        "No DaemonSets, privileged containers or GPUs. Agents that run per node (log shippers, Istio ambient's ztunnel, many security tools) must become sidecars or will not work.",
        "Each new pod waits for its own micro-VM, typically up to a minute, so spikes are absorbed more slowly than with warm nodes; requests may time out with 504s meanwhile.",
        "You pay for requested CPU and memory rounded up to Fargate sizes, so oversized requests cost real money."
      ],
      gcp: { name: "GKE Autopilot", note: "Autopilot also bills per pod request without visible nodes, but supports DaemonSets within its rules." },
      resources: ["AWS::EKS::FargateProfile"],
      option: {
        summary: "Every pod in its own AWS-managed micro-VM; no nodes at all.",
        pros: ["No nodes to patch or scale", "Strong isolation per pod", "Pay per pod request"],
        cons: ["No DaemonSets, privileged pods or GPUs", "Slower pod start", "Higher price per vCPU at steady load"],
        bestFor: "Small or spiky workloads, batch jobs, and teams that want no node operations."
      },
      extras: { provision: { nodeReadyS: 0, podStartS: 60, perPod: true, how: "Each pod gets its own micro-VM; there are no nodes to add." } }
    },

    // ---------------- Workloads ----------------
    "k8s-pod": {
      id: "k8s-pod", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "where your container actually runs",
      name: "Pods and containers", short: "Pods", icon: "🫛",
      plainEnglish: "A pod is one or more containers that share an IP address and storage and always run together on one node. Your app container lives in a pod, sometimes with helpers such as a log shipper or mesh proxy.",
      whyItExists: "Kubernetes schedules, restarts and scales pods, not processes. Requests tell the scheduler how much CPU and memory a pod needs, limits cap it, and probes tell Kubernetes when the pod is alive and ready for traffic.",
      analogy: "A shipping container that may hold a main crate plus a small toolbox strapped to it: they always travel on the same truck.",
      connects: { from: ["k8s-deployment", "karpenter"], to: ["k8s-service", "vpc-cni", "pod-identity", "k8s-config-secrets"] },
      config: { format: "yaml", title: "Requests, limits, probes and a graceful shutdown",
        value: { containers: [{ name: "web", image: "123456789012.dkr.ecr.us-east-1.amazonaws.com/web:1.4.2",
          resources: { requests: { cpu: "500m", memory: "512Mi" }, limits: { memory: "512Mi" } },
          startupProbe: { httpGet: { path: "/healthz", port: 8080 }, failureThreshold: 30, periodSeconds: 2 },
          readinessProbe: { httpGet: { path: "/ready", port: 8080 }, periodSeconds: 5 },
          livenessProbe: { httpGet: { path: "/healthz", port: 8080 }, periodSeconds: 10 },
          lifecycle: { preStop: { sleep: { seconds: 10 } } } }], terminationGracePeriodSeconds: 30 } },
      gotchas: [
        "A liveness probe that checks the database restarts every pod when the database blips, turning a small outage into a big one. Liveness checks the process only; readiness can check dependencies.",
        "Going over the memory limit kills the container (OOMKilled) and it restarts in CrashLoopBackOff. Without a CPU request, the scheduler overpacks nodes and everything slows.",
        "Pods get no traffic until readiness passes. If none pass, the Service has no endpoints and the load balancer answers 503.",
        "On shutdown the pod gets SIGTERM while load balancers may still send requests for a few seconds; a short preStop sleep avoids 502s during every deploy."
      ],
      gcp: { name: "Pods on GKE", note: "Identical Kubernetes objects; Autopilot bills per pod request and enforces requests on every container." }
    },
    "k8s-deployment": {
      id: "k8s-deployment", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "keeps N copies running",
      name: "Deployments and disruption budgets", short: "Deployments", icon: "📦",
      plainEnglish: "A Deployment keeps a set number of identical pods running and replaces them gradually when you ship a new version. A PodDisruptionBudget limits how many can be taken down at once for maintenance.",
      whyItExists: "You want zero-downtime releases and self-healing: if a node dies, its pods are recreated elsewhere. StatefulSets do the same for pods that need stable names and disks, DaemonSets run one pod per node, and Jobs or CronJobs run work to completion.",
      analogy: "A shift manager who always keeps six cashiers on the floor and swaps them one at a time when the new uniform arrives.",
      connects: { from: ["k8s-control-plane"], to: ["k8s-pod", "k8s-autoscaling"] },
      config: { format: "yaml", title: "Rolling update, spread across zones, and a disruption budget",
        value: { Deployment: { spec: { replicas: 6, strategy: { rollingUpdate: { maxSurge: "25%", maxUnavailable: 0 } },
          template: { spec: { topologySpreadConstraints: [{ maxSkew: 1, topologyKey: "topology.kubernetes.io/zone", whenUnsatisfiable: "DoNotSchedule", labelSelector: { matchLabels: { app: "web" } } }] } } } },
          PodDisruptionBudget: { spec: { minAvailable: "80%", selector: { matchLabels: { app: "web" } } } } } },
      gotchas: [
        "Without a PodDisruptionBudget, a node upgrade or Karpenter consolidation can drain every replica at once and the service returns 503 until pods are back.",
        "Without topology spread, the scheduler may put all replicas in one AZ; losing that zone takes the service down despite multi-AZ subnets.",
        "A rollout with a broken image stalls (ImagePullBackOff or failing readiness) but keeps old pods serving; `kubectl rollout undo` or a GitOps revert brings back the previous version.",
        "A PDB of minAvailable 100% blocks every drain, so node upgrades hang. Leave room for at least one pod to move."
      ],
      gcp: { name: "Deployments on GKE", note: "Same objects; GKE surge upgrades respect PodDisruptionBudgets the same way." }
    },
    "k8s-service": {
      id: "k8s-service", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "a stable name in front of moving pods",
      name: "Services, CoreDNS and Gateway API", short: "Services", icon: "🪧",
      plainEnglish: "Pods come and go with new IPs, so a Service gives a group of pods one stable name, such as payments.payments.svc.cluster.local. CoreDNS answers that name and traffic is spread across the ready pods.",
      whyItExists: "Services are how pods find each other without hard-coded addresses. ClusterIP Services are internal; traffic from outside arrives through an Ingress or the newer Gateway API, which the AWS Load Balancer Controller turns into an ALB that targets pod IPs directly.",
      analogy: "A department's main phone number that always rings whoever is on duty, however often staff change desks.",
      connects: { from: ["eks-ingress-controller", "alb"], to: ["k8s-pod", "mesh-istio-sidecar"] },
      config: { format: "yaml", title: "ClusterIP Service, and Gateway API routing from outside",
        value: { Service: { apiVersion: "v1", kind: "Service", metadata: { name: "payments", namespace: "payments" },
          spec: { selector: { app: "payments" }, ports: [{ port: 80, targetPort: 8080 }] } },
          HTTPRoute: { apiVersion: "gateway.networking.k8s.io/v1", kind: "HTTPRoute", metadata: { name: "web" },
            spec: { parentRefs: [{ name: "public-gateway" }], hostnames: ["app.example.com"], rules: [{ matches: [{ path: { type: "PathPrefix", value: "/api" } }], backendRefs: [{ name: "api", port: 80 }] }] } } } },
      gotchas: [
        "A Service selector that matches no ready pods has no endpoints: callers get connection refused, and an ALB in front returns 503.",
        "Long-lived connections (gRPC, HTTP/2 keep-alive) stick to one pod, because kube-proxy balances connections, not requests. Use client-side balancing or a mesh for gRPC.",
        "CoreDNS is on the path of every call: under-provisioned CoreDNS or ndots:5 search-path lookups cause slow resolution and intermittent getaddrinfo EAI_AGAIN errors.",
        "Ingress-NGINX, the most common community ingress controller, has been retired by the Kubernetes project; new clusters should use the Gateway API or the AWS Load Balancer Controller."
      ],
      gcp: { name: "Services and Gateway API on GKE", note: "The GKE Gateway controller provisions Google load balancers from Gateway API resources." },
      review: ["Gateway API versions and the ingress-nginx retirement timeline change; check the current Kubernetes announcements."]
    },
    "k8s-autoscaling": {
      id: "k8s-autoscaling", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "adds pods as load grows",
      name: "Pod autoscaling (HPA, KEDA)", short: "Autoscaling", icon: "📈",
      plainEnglish: "The Horizontal Pod Autoscaler adds or removes pods to keep a metric, usually CPU, near a target. KEDA scales on events such as queue length, down to zero. New pods that do not fit trigger more nodes.",
      whyItExists: "Traffic changes through the day. Scaling pods on load keeps latency steady without paying for peak capacity all the time, and pairing it with node provisioning (Karpenter, node groups) makes room for the new pods.",
      analogy: "Opening more checkout lanes when the queue grows, and calling in more staff when every lane is open.",
      connects: { from: ["k8s-deployment", "k8s-observability"], to: ["karpenter", "k8s-pod"] },
      config: { format: "yaml", title: "HPA on CPU, and KEDA on SQS queue depth",
        value: { HorizontalPodAutoscaler: { apiVersion: "autoscaling/v2", kind: "HorizontalPodAutoscaler", metadata: { name: "web" },
          spec: { scaleTargetRef: { apiVersion: "apps/v1", kind: "Deployment", name: "web" }, minReplicas: 3, maxReplicas: 60,
            metrics: [{ type: "Resource", resource: { name: "cpu", target: { type: "Utilization", averageUtilization: 70 } } }] } },
          KedaScaledObject: { spec: { scaleTargetRef: { name: "worker" }, minReplicaCount: 0, maxReplicaCount: 100,
            triggers: [{ type: "aws-sqs-queue", metadata: { queueURL: "https://sqs.us-east-1.amazonaws.com/123456789012/orders", queueLength: "20" } }] } } } },
      gotchas: [
        "HPA on CPU needs CPU requests set on every container and the metrics server installed; without them the HPA shows <unknown> and never scales.",
        "Scaling reacts in tens of seconds and new nodes take a minute or more; sudden spikes still queue. Keep headroom (higher minReplicas) for known peaks.",
        "Do not let HPA and a fixed replicas field in Git fight: GitOps tools reset the count and pods flap. Leave replicas out of the manifest when HPA owns it.",
        "Scale-in too fast and in-flight requests are cut off with 502s; use a stabilization window and graceful shutdown."
      ],
      gcp: { name: "HPA and KEDA on GKE", note: "Identical tools; GKE also offers multidimensional and vertical pod autoscaling." }
    },

    // ---------------- Networking and identity ----------------
    "vpc-cni": {
      id: "vpc-cni", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "every pod gets a VPC IP",
      name: "Pod networking (Amazon VPC CNI)", short: "VPC CNI", icon: "🧬",
      plainEnglish: "On EKS every pod gets a real IP address from your VPC subnets, so load balancers, security groups and other AWS services can reach pods directly, without an overlay network.",
      whyItExists: "Direct VPC addressing makes pods first-class network citizens: an ALB can target pod IPs, VPC flow logs show pods, and security groups can apply per pod. The cost is that pods consume subnet addresses quickly.",
      analogy: "Giving every employee a direct-dial number on the company switchboard rather than routing everyone through their manager's extension.",
      connects: { from: ["subnets-az", "vpc"], to: ["k8s-pod", "k8s-network-policy", "sg-app"] },
      config: { format: "code", lang: "bash", title: "Settings that decide how many pods fit",
        value: "# max pods per node depends on the instance's network interfaces and IPs\n# prefix delegation hands each interface /28 blocks: far more pods per node\nkubectl set env daemonset aws-node -n kube-system ENABLE_PREFIX_DELEGATION=true\n# running out of subnet space? add a secondary CIDR (100.64.0.0/16) for pods (custom networking)\n# or run IPv6 pods: no address shortage at all" },
      gotchas: [
        "Pods stuck in ContainerCreating with \"failed to assign an IP address to container\" mean the subnet or the node's interfaces are out of IPs. Size pod subnets generously or use prefix delegation.",
        "Max pods per node is set by the instance type's network interfaces, not just CPU and memory; small instances fit surprisingly few pods.",
        "Pod-to-pod traffic inside one subnet never passes your Network Firewall; use NetworkPolicies or security groups for pods to control it."
      ],
      gcp: { name: "GKE VPC-native clusters (alias IPs)", note: "Pods also get routable VPC addresses from a secondary range; Dataplane V2 (Cilium) handles policy." }
    },
    "pod-identity": {
      id: "pod-identity", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "AWS permissions per service account",
      name: "IAM for pods (EKS Pod Identity, IRSA)", short: "Pod Identity", icon: "🪪",
      plainEnglish: "Gives each Kubernetes service account its own IAM role, so the payments pods can read their secret and nothing else, instead of every pod borrowing the node's permissions.",
      whyItExists: "Without it, pods use the node's instance role, so any compromised pod gets every permission any pod on that node needs. EKS Pod Identity (or the older IRSA, IAM roles for service accounts) hands out short-lived credentials per service account.",
      analogy: "Individual key cards per employee instead of one master key hanging by the door of each floor.",
      connects: { from: ["k8s-pod", "iam"], to: ["secrets-manager", "s3", "dynamodb", "sqs"] },
      config: { format: "code", lang: "bash", title: "Link a role to a service account with Pod Identity",
        value: "aws eks create-pod-identity-association \\\n  --cluster-name prod --namespace payments \\\n  --service-account payments-api \\\n  --role-arn arn:aws:iam::123456789012:role/payments-api\n# pods using serviceAccountName: payments-api now get this role's short-lived credentials\n# block the node role from pods: require IMDSv2 with hop limit 1" },
      gotchas: [
        "If the instance metadata service is reachable from pods, a compromised pod can still take the node's role. Require IMDSv2 with a hop limit of 1.",
        "Wrong association or namespace and the SDK quietly falls back to the node role, or fails with AccessDenied (HTTP 403) on the first AWS call.",
        "Roles per service account, not per cluster: one shared \"app\" role recreates the problem it was meant to solve."
      ],
      gcp: { name: "Workload Identity Federation for GKE", note: "Maps Kubernetes service accounts to Google service accounts or IAM principals in the same way." }
    },
    "k8s-config-secrets": {
      id: "k8s-config-secrets", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "settings and secrets for pods",
      name: "ConfigMaps and Secrets", short: "Config", icon: "🗝️",
      plainEnglish: "ConfigMaps hold settings and Secrets hold passwords and keys for pods, as environment variables or files. In production the real secret usually lives in AWS Secrets Manager and an operator syncs it in.",
      whyItExists: "Images should be the same in every environment, with configuration injected at run time. Kubernetes Secrets are only base64-encoded, so teams keep the source of truth in Secrets Manager (with rotation and audit) and sync it with External Secrets Operator or the Secrets Store CSI driver.",
      analogy: "The building's key safe: staff get the keys they need at the start of the shift, and the master copies stay in the bank vault.",
      connects: { from: ["secrets-manager", "pod-identity"], to: ["k8s-pod"] },
      config: { format: "yaml", title: "External Secrets Operator: sync one secret from Secrets Manager",
        value: { apiVersion: "external-secrets.io/v1", kind: "ExternalSecret", metadata: { name: "db-credentials", namespace: "payments" },
          spec: { refreshInterval: "1h", secretStoreRef: { name: "aws-secrets-manager", kind: "ClusterSecretStore" },
            target: { name: "db-credentials" }, data: [{ secretKey: "password", remoteRef: { key: "prod/payments/db", property: "password" } }] } } },
      gotchas: [
        "base64 is not encryption: anyone who can read Secrets in a namespace can read the values. Limit get/list on Secrets with RBAC; EKS encrypts them at rest with KMS.",
        "Environment variables do not update when a secret rotates; pods keep the old password until restart and then fail with authentication errors. Mount files or restart on change.",
        "Secrets committed to Git in plain YAML are leaked forever; use sealed or external secrets in GitOps repos.",
        "A missing ConfigMap or Secret key stops the pod from starting (CreateContainerConfigError), which looks like a stuck rollout."
      ],
      gcp: { name: "Secret Manager with the Secret Manager add-on or External Secrets", note: "GKE can mount Secret Manager secrets through a CSI add-on, the same pattern as the Secrets Store CSI driver." }
    },
    "k8s-rbac-namespaces": {
      id: "k8s-rbac-namespaces", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "who may do what, where",
      name: "Namespaces, RBAC and quotas", short: "RBAC", icon: "🏢",
      plainEnglish: "Namespaces split one cluster into areas per team or app. RBAC rules decide who can view, deploy or delete in each, and quotas cap how much CPU and memory each namespace may claim.",
      whyItExists: "Shared clusters need guardrails: one team's runaway deploy should not starve others, and a developer's credentials should not be able to delete production. EKS maps IAM identities to Kubernetes groups through access entries.",
      analogy: "Floors in an office building, each with its own badge access and a cap on how many desks a team may take.",
      connects: { from: ["k8s-control-plane", "iam"], to: ["k8s-config-secrets", "k8s-admission-policy"] },
      config: { format: "yaml", title: "Read-only access for developers in one namespace, and a quota",
        value: { RoleBinding: { kind: "RoleBinding", metadata: { name: "devs-view", namespace: "payments" }, subjects: [{ kind: "Group", name: "payments-devs" }], roleRef: { kind: "ClusterRole", name: "view" } },
          ResourceQuota: { kind: "ResourceQuota", metadata: { name: "payments", namespace: "payments" }, spec: { hard: { "requests.cpu": "40", "requests.memory": "80Gi", pods: "200" } } } } },
      gotchas: [
        "cluster-admin handed out \"temporarily\" tends to stay. Use namespaced roles, and review bindings regularly.",
        "Namespaces are not a hard security boundary: pods on the same node share a kernel. Truly untrusted tenants need separate node pools or clusters.",
        "A namespace quota rejects new pods with \"exceeded quota\" (HTTP 403 from the API server), which shows up as a Deployment stuck below its replica count."
      ],
      gcp: { name: "Namespaces and RBAC with Google groups", note: "GKE maps Google Groups to RBAC subjects; Fleet team scopes help multi-tenant clusters." }
    },
    "k8s-admission-policy": {
      id: "k8s-admission-policy", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "rejects unsafe manifests",
      name: "Admission policy (Kyverno, Pod Security)", short: "Policy", icon: "🚦",
      plainEnglish: "Rules checked by the API server before anything is created: no privileged containers, images only from your registry, every pod must set resource requests. Bad manifests are rejected at deploy time.",
      whyItExists: "Reviews miss things, and one privileged pod can take over a node. Pod Security Admission enforces the built-in baseline and restricted profiles per namespace; Kyverno, OPA Gatekeeper or ValidatingAdmissionPolicy add your own rules.",
      analogy: "Building control signing off on plans before construction, instead of inspecting after the walls are up.",
      connects: { from: ["k8s-control-plane"], to: ["k8s-pod", "k8s-rbac-namespaces"] },
      config: { format: "yaml", title: "Restricted Pod Security on a namespace, plus a Kyverno rule",
        value: { Namespace: { metadata: { name: "payments", labels: { "pod-security.kubernetes.io/enforce": "restricted" } } },
          KyvernoClusterPolicy: { spec: { validationFailureAction: "Enforce", rules: [{ name: "images-from-ecr", match: { any: [{ resources: { kinds: ["Pod"] } }] },
            validate: { message: "Images must come from our ECR registry", pattern: { spec: { containers: [{ image: "123456789012.dkr.ecr.*" }] } } } }] } } } },
      gotchas: [
        "Rejected manifests fail the deploy with an admission webhook error (HTTP 400 or 403 from the API server). Roll new rules out in audit or warn mode first.",
        "A policy webhook that is down can block every deploy, including the fix. Use failure policies deliberately and keep the policy engine highly available.",
        "Policies only check new objects; run reports to find existing workloads that break the rules."
      ],
      gcp: { name: "Policy Controller (Gatekeeper-based) and Pod Security Admission", note: "GKE Enterprise includes Policy Controller; Pod Security Admission is built into Kubernetes everywhere." }
    },
    "k8s-storage": {
      id: "k8s-storage", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "disks that outlive a pod",
      name: "Persistent volumes and StatefulSets", short: "Volumes", icon: "💽",
      plainEnglish: "Containers lose their files when they restart. A PersistentVolumeClaim asks for a disk (EBS through the EBS CSI driver, or shared EFS) that survives restarts, and a StatefulSet gives each pod its own disk and stable name.",
      whyItExists: "Some things need local state: a search index, a self-run database, a cache that should survive restarts. Most teams keep primary data in managed services (Aurora, DynamoDB, S3) and use volumes only where they must.",
      analogy: "A locker with your name on it at the gym, instead of leaving your things on the bench.",
      connects: { from: ["k8s-pod"], to: ["s3", "aurora-postgres"] },
      config: { format: "yaml", title: "StatefulSet with one EBS volume per pod",
        value: { apiVersion: "apps/v1", kind: "StatefulSet", metadata: { name: "search" },
          spec: { serviceName: "search", replicas: 3, volumeClaimTemplates: [{ metadata: { name: "data" },
            spec: { accessModes: ["ReadWriteOnce"], storageClassName: "gp3", resources: { requests: { storage: "100Gi" } } } }] } } },
      gotchas: [
        "EBS volumes live in one AZ. A pod whose volume is in us-east-1a cannot start in 1b, so a zone outage strands it in Pending.",
        "Deleting a StatefulSet does not delete its volumes (by design); orphaned volumes keep costing money until cleaned up.",
        "Running your own database on Kubernetes means you own backups, failover and upgrades. Prefer a managed database unless you have a strong reason."
      ],
      gcp: { name: "Persistent Disk and Filestore CSI drivers", note: "Regional persistent disks can replicate across two zones, unlike single-AZ EBS volumes." }
    },
    "k8s-observability": {
      id: "k8s-observability", tab: "infra", layer: "kubernetes", kind: "component", inPath: false, pathNote: "metrics, logs and traces from pods",
      name: "Cluster observability", short: "Cluster obs.", icon: "🔭",
      plainEnglish: "Agents in the cluster collect pod metrics (Prometheus format), ship container logs (Fluent Bit) and forward traces (OpenTelemetry Collector) to a backend such as CloudWatch, Amazon Managed Prometheus and Grafana.",
      whyItExists: "Pods are short-lived and spread across nodes, so you cannot SSH in and read a log file. Kubernetes exposes rich metrics (restarts, throttling, pending pods) that only help if something scrapes and stores them, with alerts on what matters.",
      analogy: "Flight recorders fitted to every plane, sending data to one control room instead of being read after each landing.",
      connects: { from: ["k8s-pod", "mesh-istio-sidecar"], to: ["cloudwatch", "tracing-otel", "k8s-autoscaling"] },
      config: { format: "code", lang: "text", title: "A typical EKS telemetry setup",
        value: "metrics: Prometheus scraping (or the ADOT collector) -> Amazon Managed Service for Prometheus -> Amazon Managed Grafana\nlogs:    Fluent Bit DaemonSet -> CloudWatch Logs (or S3 / OpenSearch)\ntraces:  OpenTelemetry SDK in the app -> OpenTelemetry Collector -> X-Ray / CloudWatch / a vendor\nalerts:  pods restarting, pending pods, CPU throttling, node pressure, 5xx rate per service\n# CloudWatch Container Insights bundles much of this as an EKS add-on" },
      gotchas: [
        "High-cardinality labels (user id, request id) explode metric storage and cost. Keep labels to bounded values.",
        "Logs at debug level from hundreds of pods quickly become the largest line on the bill; set retention and sample noisy logs.",
        "Alert on symptoms users feel (5xx rate, latency) more than causes (CPU), or on-call drowns in noise."
      ],
      gcp: { name: "Google Cloud Managed Service for Prometheus and Cloud Logging", note: "GKE ships logs and system metrics by default; managed Prometheus collects application metrics." }
    },

    // ---------------- Service mesh (picker "mesh") ----------------
    "mesh-none": {
      id: "mesh-none", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "services call each other directly",
      name: "No service mesh", short: "No mesh", icon: "➖",
      plainEnglish: "Services call each other through plain Kubernetes Services. Retries, timeouts, encryption and metrics between services are handled in each app's code or libraries.",
      whyItExists: "A mesh adds real complexity. With a handful of services, good HTTP client libraries, OpenTelemetry and NetworkPolicies cover most needs, and many successful companies run this way for years.",
      analogy: "Colleagues phoning each other directly and agreeing their own etiquette, without a switchboard that enforces it.",
      connects: { from: ["k8s-service"], to: ["k8s-pod", "k8s-network-policy"] },
      config: { format: "code", lang: "text", title: "What you do yourself without a mesh",
        value: "timeouts + retries with backoff:  in the HTTP client of every service\nencryption between services:     TLS in the app, or accept plain HTTP inside the VPC\nwho may call whom:               NetworkPolicies (layer 4) and app-level auth tokens\nmetrics + traces:                OpenTelemetry SDK in each service\ncanary by percentage:            at the load balancer, or with Argo Rollouts" },
      gotchas: [
        "Every team implements retries and timeouts differently; one service with no timeout can tie up callers until they all return 504s.",
        "Traffic between pods is plain HTTP unless you add TLS, which some compliance reviews reject.",
        "Percentage-based canaries between internal services are hard without a proxy that can split traffic."
      ],
      gcp: { name: "No mesh on GKE", note: "Same trade-off: client libraries plus NetworkPolicy." },
      option: {
        summary: "Plain Kubernetes Services; resilience and security handled in app code.",
        pros: ["Nothing extra to run or upgrade", "No proxy latency or memory", "Easy to debug"],
        cons: ["Retries and timeouts vary by team", "No automatic mTLS", "Harder internal canaries and per-call metrics"],
        bestFor: "Monoliths and small numbers of services."
      },
      extras: { mesh: {
        path: [
          { at: "ALB", does: "Targets pod IPs directly (Load Balancer Controller, IP mode)", kind: "lb" },
          { at: "orders pod: app container", does: "Business logic. Timeouts, retries and TLS are whatever the code does", kind: "app" },
          { at: "Service payments", does: "CoreDNS resolves payments.payments.svc.cluster.local; kube-proxy picks a pod", kind: "svc" },
          { at: "payments pod: app container", does: "Receives plain HTTP from inside the cluster", kind: "app" }
        ],
        features: { mtls: "No: plain HTTP unless the app adds TLS", l7: "In each app's HTTP client", cost: "None", ops: "Nothing extra" } } }
    },
    "mesh-istio-sidecar": {
      id: "mesh-istio-sidecar", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "an Envoy proxy inside every pod",
      name: "Istio (sidecar mode)", short: "Istio sidecar", icon: "⛵",
      plainEnglish: "Istio injects an Envoy proxy container into every pod. All traffic in and out passes through it, so the mesh can encrypt it with mutual TLS, retry, split traffic between versions and record metrics without code changes.",
      whyItExists: "With dozens of services, consistent security and traffic control in every codebase is impossible. The istiod control plane gives each workload a cryptographic identity (SPIFFE) and pushes routing and authorization rules to every proxy.",
      analogy: "A personal assistant at every desk who screens calls, checks ID, redials when a line drops and logs every conversation.",
      connects: { from: ["k8s-service", "eks-ingress-controller"], to: ["k8s-pod", "k8s-observability", "tls-end-to-end"] },
      config: { format: "yaml", title: "Strict mTLS, a 90/10 canary and a retry policy",
        value: { PeerAuthentication: { apiVersion: "security.istio.io/v1", kind: "PeerAuthentication", metadata: { name: "default", namespace: "istio-system" }, spec: { mtls: { mode: "STRICT" } } },
          VirtualService: { apiVersion: "networking.istio.io/v1", kind: "VirtualService", metadata: { name: "payments" },
            spec: { hosts: ["payments"], http: [{ retries: { attempts: 2, perTryTimeout: "2s", retryOn: "5xx,reset" },
              route: [{ destination: { host: "payments", subset: "v1" }, weight: 90 }, { destination: { host: "payments", subset: "v2" }, weight: 10 }] }] } } } },
      gotchas: [
        "Every pod pays for a proxy: tens of MB of memory, some CPU and a little latency per hop. Across thousands of pods that is a noticeable bill.",
        "Upgrading Istio means restarting every pod to get the new sidecar; plan rolling restarts per namespace.",
        "Mesh retries stack with app retries: 3 × 3 attempts turns one failure into nine calls and can cause a retry storm. Retry in one layer only.",
        "Strict mTLS breaks callers outside the mesh with connection resets or 503 (\"upstream connect error\"); migrate namespaces in permissive mode first."
      ],
      gcp: { name: "Cloud Service Mesh", note: "Google's managed, Istio-based mesh for GKE, with a managed control plane." },
      option: {
        summary: "Envoy sidecar in every pod: mTLS, traffic control and telemetry without code changes.",
        pros: ["Full L7 features in every pod", "Automatic mTLS and service identity", "Huge ecosystem and docs"],
        cons: ["Memory and CPU per pod", "Pod restarts to upgrade", "Steep learning curve"],
        bestFor: "Many services with strict security or traffic-management needs, and a platform team to run it."
      },
      extras: { mesh: {
        path: [
          { at: "ALB → Istio ingress gateway", does: "An Envoy gateway receives outside traffic and applies routing rules", kind: "lb" },
          { at: "orders pod: Envoy sidecar (inbound)", does: "Terminates mTLS, checks AuthorizationPolicy, records metrics", kind: "proxy" },
          { at: "orders pod: app container", does: "Business logic; calls http://payments as plain HTTP to its own sidecar", kind: "app" },
          { at: "orders pod: Envoy sidecar (outbound)", does: "Picks a payments pod, sends 10% to v2, applies retries and timeouts, starts mTLS", kind: "proxy" },
          { at: "payments pod: Envoy sidecar (inbound)", does: "Verifies the caller's identity (spiffe://…/sa/orders) and the policy", kind: "proxy" },
          { at: "payments pod: app container", does: "Receives the request; never touched a certificate", kind: "app" }
        ],
        features: { mtls: "Yes, automatic, with per-workload identity", l7: "Retries, timeouts, traffic split, fault injection in every pod", cost: "One Envoy per pod (memory + CPU each)", ops: "istiod plus sidecar injection; restart pods to upgrade" } } }
    },
    "mesh-istio-ambient": {
      id: "mesh-istio-ambient", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "per-node proxy, no sidecars",
      name: "Istio ambient mode", short: "Istio ambient", icon: "🌫️",
      plainEnglish: "Istio without sidecars. A shared ztunnel proxy on each node encrypts all pod traffic with mTLS; optional waypoint proxies add retries, traffic splitting and HTTP rules only for the services that need them.",
      whyItExists: "Sidecars cost memory in every pod and force restarts to upgrade. Ambient mode splits the mesh into a cheap secure layer (L4, ztunnel per node) and an optional L7 layer (waypoints), so most workloads get mTLS with almost no overhead.",
      analogy: "A secure courier service per building that seals every envelope, plus a mailroom clerk only for the departments that need parcels sorted and redirected.",
      connects: { from: ["k8s-service", "eks-ingress-controller"], to: ["k8s-pod", "k8s-observability", "tls-end-to-end"] },
      config: { format: "yaml", title: "Add a namespace to the ambient mesh, with a waypoint for L7",
        value: { Namespace: { apiVersion: "v1", kind: "Namespace", metadata: { name: "payments", labels: { "istio.io/dataplane-mode": "ambient", "istio.io/use-waypoint": "waypoint" } } },
          Waypoint: { apiVersion: "gateway.networking.k8s.io/v1", kind: "Gateway", metadata: { name: "waypoint", namespace: "payments", labels: { "istio.io/waypoint-for": "service" } },
            spec: { gatewayClassName: "istio-waypoint", listeners: [{ name: "mesh", port: 15008, protocol: "HBONE" }] } } } },
      gotchas: [
        "ztunnel runs as a DaemonSet, so pods on EKS Fargate (no DaemonSets) cannot join the ambient mesh.",
        "L7 features (retries, header routing, HTTP authorization) only apply where a waypoint is deployed; without one you get mTLS and L4 rules only.",
        "A ztunnel problem affects every pod on that node at once, showing as connection resets or 503 upstream errors across services; monitor it closely.",
        "Newer than sidecar mode: check that the features and integrations you depend on are supported in ambient."
      ],
      gcp: { name: "Istio ambient on GKE", note: "Open-source Istio ambient runs on GKE; check Cloud Service Mesh documentation for managed ambient support." },
      option: {
        summary: "mTLS from a per-node ztunnel; L7 waypoint proxies only where needed.",
        pros: ["No sidecar per pod", "Upgrade without restarting apps", "mTLS for everything cheaply"],
        cons: ["Newer, fewer integrations", "L7 needs waypoints deployed", "Node-level blast radius"],
        bestFor: "Clusters that want mesh-wide mTLS without per-pod proxy cost."
      },
      extras: { mesh: {
        path: [
          { at: "ALB → Istio ingress gateway", does: "Envoy gateway receives outside traffic", kind: "lb" },
          { at: "node ztunnel (orders' node)", does: "Unwraps mTLS (HBONE tunnel), applies L4 authorization, counts bytes", kind: "proxy" },
          { at: "orders pod: app container", does: "Business logic; no proxy inside the pod", kind: "app" },
          { at: "payments waypoint (optional, L7)", does: "Receives HBONE mTLS from orders' node ztunnel; handles retries, timeouts, 90/10 split and HTTP authorization", kind: "proxy" },
          { at: "node ztunnel (payments' node)", does: "Carries the call over mTLS and hands it to the pod", kind: "proxy" },
          { at: "payments pod: app container", does: "Receives the request", kind: "app" }
        ],
        features: { mtls: "Yes, automatic, from the node's ztunnel", l7: "Only through waypoint proxies you deploy", cost: "One ztunnel per node, waypoints per namespace or service", ops: "istiod, ztunnel and waypoints; apps never restart for upgrades" } } },
      review: ["Istio ambient mode feature coverage and managed support on cloud providers are evolving; check current Istio and vendor documentation."]
    },
    "mesh-linkerd": {
      id: "mesh-linkerd", tab: "infra", layer: "kubernetes", kind: "pattern", inPath: false, pathNote: "lightweight Rust sidecars",
      name: "Linkerd", short: "Linkerd", icon: "🔗",
      plainEnglish: "A lighter service mesh that adds a small proxy written in Rust to each pod. It turns on mutual TLS, retries, timeouts and per-route metrics with very little configuration.",
      whyItExists: "Many teams want the core of a mesh (encryption, golden metrics, sensible load balancing) without Istio's size and learning curve. Linkerd focuses on doing a smaller set of things simply, with low per-pod overhead.",
      analogy: "A compact hatchback instead of a fully loaded truck: fewer features, much easier to drive every day.",
      connects: { from: ["k8s-service"], to: ["k8s-pod", "k8s-observability", "tls-end-to-end"] },
      config: { format: "code", lang: "bash", title: "Mesh a namespace and see live golden metrics",
        value: "linkerd install --crds | kubectl apply -f - && linkerd install | kubectl apply -f -\nkubectl annotate namespace payments linkerd.io/inject=enabled\nkubectl rollout restart deployment -n payments      # pods come back with linkerd-proxy\nlinkerd viz stat deploy -n payments                 # success rate, requests/s, p50/p95/p99 latency" },
      gotchas: [
        "Stable releases come from Buoyant (free for small companies, paid above that); the open-source project publishes edge releases. Check the licensing fits before standardizing.",
        "Fewer advanced traffic features than Istio (for example, complex header-based routing and fault injection need extra pieces).",
        "Like any sidecar mesh, pods restart to pick up a new proxy version, and calls from outside the mesh fail mTLS with connection resets until permissive rules are set."
      ],
      gcp: { name: "Linkerd on GKE", note: "Runs the same on any Kubernetes; no managed Google offering." },
      option: {
        summary: "Lightweight Rust sidecars: mTLS, retries and golden metrics with little setup.",
        pros: ["Simple to install and run", "Low per-pod overhead", "Great default metrics"],
        cons: ["Fewer advanced L7 features", "Stable builds via a vendor", "Still a sidecar per pod"],
        bestFor: "Teams that want mesh basics quickly without Istio's complexity."
      },
      extras: { mesh: {
        path: [
          { at: "ALB", does: "Targets pod IPs; the proxy accepts outside traffic in permissive mode", kind: "lb" },
          { at: "orders pod: linkerd-proxy (inbound)", does: "Terminates mTLS, records success rate and latency", kind: "proxy" },
          { at: "orders pod: app container", does: "Business logic; calls payments as plain HTTP to its proxy", kind: "app" },
          { at: "orders pod: linkerd-proxy (outbound)", does: "Latency-aware load balancing across payments pods, retries and timeouts per route, mTLS", kind: "proxy" },
          { at: "payments pod: linkerd-proxy (inbound)", does: "Verifies identity, records metrics", kind: "proxy" },
          { at: "payments pod: app container", does: "Receives the request", kind: "app" }
        ],
        features: { mtls: "Yes, on by default", l7: "Retries, timeouts, traffic split via Gateway API routes", cost: "One small Rust proxy per pod", ops: "Simple control plane; restart pods to upgrade" } } },
      review: ["Linkerd's release and licensing model (Buoyant Enterprise for Linkerd) has changed; check the current terms."]
    }
  });
})(window.CATALOG);
