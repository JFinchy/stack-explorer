# Containers: 4. Kubernetes: keep it running

> Audio id: `ct-k8s`. Save the NotebookLM audio as `audio/ct-k8s.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on docker runs containers on one machine. Kubernetes looks after many machines, called nodes, and runs your containers on them in units called pods. You say what you want, and it keeps making that true.

## 4. Kubernetes: keep it running

Docker runs containers on one machine. Kubernetes looks after many machines, called nodes, and runs your containers on them in units called pods. You say what you want, and it keeps making that true.

**Interactive widget: Break the cluster and watch it heal.** Three machines, one app. Cause some trouble, then press “Let Kubernetes act” to see one decision at a time. Real clusters do this continuously.

**Interactive widget: Will it fit? Be the scheduler.** Three nodes with 4 CPUs and 8 GB each. The scheduler counts what pods ask for, not what they really use.

### Pod, node, Deployment (Pod and node)

A pod is the smallest thing Kubernetes runs: one container, or a few that belong together. A node is a machine that runs pods. A Deployment says how many copies of a pod you want.

**Why it exists:** You rarely care about one container on one machine. You care that, say, three copies are running somewhere.

**Analogy:** A food truck (pod), the parking spot it stands on (node), and the company plan: three trucks out at all times (Deployment).

**Gotchas:**
- Pods are disposable. Each new one gets a new name and a new address, so never rely on a particular pod.
- Put two containers in one pod only if they must live and die together. Your app and its database should be separate.

**Standard or tool:** Pod, Node, ReplicaSet, Deployment. You write the Deployment. It makes a ReplicaSet for each version, and that makes the pods.

### Desired state (the big idea) (Desired state)

You do not tell Kubernetes what to do. You tell it what should be true, and it keeps comparing that with reality and fixing the difference.

**Why it exists:** A script runs once and cannot know what breaks at 3 a.m. A loop that never stops comparing can repair it.

**Analogy:** A thermostat: you set 20 degrees and never mention the boiler.

**Gotchas:**
- Delete a pod by hand and it comes straight back. Change what you asked for instead.
- A manual fix in the cluster is undone by the next apply. Change the file.

**Standard or tool:** Declarative configuration, reconciliation. Terraform and GitOps tools work the same way.

### Manifest (the YAML) (Manifest)

A file that describes one thing you want: what kind it is, what it is called and what it should look like.

**Why it exists:** A file can be reviewed, versioned and applied again. Clicks in a console cannot.

**Analogy:** An order form, not a set of instructions.

**Gotchas:**
- Labels are the glue. A Service whose selector does not match the pod labels sends traffic nowhere, without an error.
- kubectl diff -f shows what would change before you apply it.

**Standard or tool:** Kubernetes API reference; kubectl explain. kubectl explain deployment.spec documents every field in your terminal.

### API server and etcd (API server)

The front desk of the cluster. Every request goes through it. It checks who you are, then writes what you want into a database called etcd.

**Why it exists:** With one place that holds the truth, all the other parts can be simple and can restart at any time.

**Analogy:** A town hall with a single register: nothing is official until it is written there.

**Gotchas:**
- "deployment configured" means saved, not working. Check with kubectl rollout status.
- If the API server is down, running pods keep serving. You just cannot change anything.
- etcd needs a majority of its members, so clusters run three or five.

**Standard or tool:** Control plane. Managed services such as EKS and GKE run this part for you.

### Controllers

Small programs that each watch one kind of thing and run the compare-and-fix loop for it. One counts pods, another watches machines.

**Why it exists:** Many simple loops are easier to trust than one clever program that knows everything.

**Analogy:** Stagehands who each look after one prop and put it back whenever it moves.

**Gotchas:**
- A dead machine is not noticed at once. It is marked NotReady after about 50 seconds (40 in older versions), and its pods are replaced about 5 minutes later by default.
- They work at different moments, so for a second or two the cluster can look half done. That is normal.

**Standard or tool:** kube-controller-manager; operators. An operator is a controller someone else wrote, for example one that runs PostgreSQL.

### Scheduler

Chooses a machine for every new pod. It rules out the ones that do not fit, scores the rest and picks the best.

**Why it exists:** Placing hundreds of pods by hand, and again after every failure, is not a job for people.

**Analogy:** A restaurant host who knows table sizes and spreads guests between waiters.

**Gotchas:**
- "0/3 nodes are available: insufficient cpu" can appear on a nearly idle cluster, because requests are counted, not real use.
- Without spread rules, all copies can land on one machine and go down with it.

**Standard or tool:** kube-scheduler, topology spread constraints. It only decides. The kubelet does the starting.

### Requests and limits (Requests)

A request is how much CPU and memory is set aside for a pod. A limit is the most it may use.

**Why it exists:** The scheduler needs honest numbers to fill machines without overfilling them.

**Analogy:** Booking a table for four (request), in a room where the fire rules allow six (limit).

**Gotchas:**
- Too high: you pay for idle machines. Too low: pods crowd together and slow each other down.
- Pods without requests are the first to be thrown out when a node runs short of memory.
- 512m of memory means half a byte. You want 512Mi.

**Standard or tool:** Quality of Service classes, Vertical Pod Autoscaler. Measure a week of real use, then set the numbers.

### Kubelet (on every machine) (Kubelet)

The agent on each machine. It sees that a pod has been given to it, pulls the image, starts the containers, and reports how they are doing.

**Why it exists:** The control plane only makes decisions. Something on each machine has to carry them out.

**Analogy:** The site manager who gets plans from head office and sends back progress.

**Gotchas:**
- It restarts crashed containers with growing pauses: 10 s, 20 s, 40 s, up to 5 minutes. That pause is CrashLoopBackOff.
- A full disk makes it evict pods, often because of old images and logs.

**Standard or tool:** kubelet, Container Runtime Interface. kube-proxy (or eBPF) next to it handles Service addresses.
