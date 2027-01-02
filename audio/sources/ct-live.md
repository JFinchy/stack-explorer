# Containers: 5. Living with it

> Audio id: `ct-live`. Save the NotebookLM audio as `audio/ct-live.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on new versions, health checks, traffic, and reading what a broken pod is telling you.

## 5. Living with it

New versions, health checks, traffic, and reading what a broken pod is telling you.

**Interactive widget: What is my pod trying to tell me?.** Pick the status you see in kubectl get pods.

### Health checks (probes) (Probes)

Questions Kubernetes keeps asking your app. "Are you ready for traffic?" and "Are you still alive?" lead to different actions.

**Why it exists:** A process can be running and still be useless: starting up, stuck, or cut off from its database.

**Analogy:** Asking a waiter "can you take another table?" is not the same as checking for a pulse.

**Gotchas:**
- Never check the database in a liveness probe. A short database outage would then restart every pod at once.
- With no readiness probe, traffic arrives the moment the process starts, and users see 502 and 503 during each deploy.

**Standard or tool:** Liveness, readiness and startup probes. Readiness is the one to add first.

### Rolling update and rollback (Rollout)

Change the image in your file and apply it. New pods start, old ones leave only once the new ones are ready, a few at a time.

**Why it exists:** Users should not notice that you shipped something.

**Analogy:** Changing the tires one by one while the car is held up.

**Gotchas:**
- Old and new versions run side by side for a while, so both must work with the same database.
- A rollback restores the image and settings, not your data.

**Standard or tool:** Deployment strategy; Argo Rollouts, Flagger. The Delivery tab compares rolling, blue/green and canary.

### How traffic finds a pod (Traffic)

Pods come and go, each with a new address. A Service gives them one steady name, and a Gateway or Ingress lets the outside world in.

**Why it exists:** No caller could keep up with addresses that change all day.

**Analogy:** A switchboard: the number stays the same, whoever is on shift.

**Gotchas:**
- 503 from the front door with healthy pods nearly always means no endpoints: wrong labels, or nothing ready.
- A Service's port and targetPort are often swapped. targetPort is the one your app listens on.

**Standard or tool:** Service, Gateway API, Ingress. Gateway API is the newer way in.

### Helm and Kustomize (Helm)

Tools that produce manifests for you, so that test and production share one set of files and differ only where they should.

**Why it exists:** Copies of the same YAML for each environment drift apart within weeks.

**Analogy:** A form letter with blanks (Helm), or one original with sticky-note corrections (Kustomize).

**Gotchas:**
- A chart from the internet can create anything in your cluster. Read helm template output before you install.
- Two people running these by hand overwrite each other. Let CI or GitOps do it.

**Standard or tool:** Helm, Kustomize, Argo CD, Flux. Start with plain YAML. Add one when copying starts to hurt.

### Finding out what is wrong (Debugging)

Four commands answer most questions: what state is it in, what happened to it, what did it say, and what does it look like inside.

**Why it exists:** Guessing and restarting hides the cause. The cluster has usually written it down already.

**Analogy:** A doctor's routine: look, read the chart, ask, then examine.

**Gotchas:**
- Plain kubectl logs shows the new container. After a crash you want --previous.
- Events are deleted after about an hour, so look soon or send them somewhere.
- Check the context first: kubectl config current-context. Many accidents happen in the wrong cluster.

**Standard or tool:** kubectl, k9s, Lens. Use the widget in this band to read a status.

### Do you need Kubernetes? (Need it?)

It pays off with many services, several teams or special needs. For one app and a database it mostly adds work.

**Why it exists:** It solves problems of scale. Without those problems you only get the cost: upgrades, security and things to learn.

**Analogy:** A container port is wonderful, unless you have one parcel.

**Gotchas:**
- A new version comes out about three times a year, and managed services charge extra or force upgrades on old ones.
- Containers alone already give you most of the benefit, and your images move to Kubernetes unchanged later.

**Standard or tool:** Managed container platforms. The Infrastructure tab compares ECS, EKS and Lambda.
