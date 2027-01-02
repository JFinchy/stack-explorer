/* Structure for the Containers tab: what a container is, Docker, and how Kubernetes works underneath.
   AWS specifics (EKS nodes, mesh, IAM for pods) stay in the Infrastructure tab's Kubernetes band; this tab links there. */
(function (C) {
  "use strict";

  C.addLayers([
    { id: "ct-what", tab: "containers", title: "1. What a container really is",
      blurb: "Not a small computer. It is an ordinary program that the operating system has put in a room with the door shut.",
      widgets: ["isolation-stack"],
      jumps: [{ tab: "computers", layer: "pc-you", label: "What an operating system does" }],
      rows: [
        { nodes: ["ct-problem", "ct-vm"] },
        { nodes: ["ct-namespaces", "ct-cgroups"] }
      ] },
    { id: "ct-build", tab: "containers", title: "2. Docker: pack it once",
      blurb: "You write a recipe, Docker turns it into an image, and the image is the same on every machine.",
      picture: { key: "containers", label: "Watch build, ship, run" },
      widgets: ["layer-cache"],
      jumps: [{ tab: "delivery", layer: "dl-ci", label: "Building images in CI" }],
      rows: [
        { spine: "ct-dockerfile", left: ["ct-build-cache"], right: ["ct-multistage"] },
        { spine: "ct-image" },
        { spine: "ct-registry", right: ["ct-tags"] }
      ] },
    { id: "ct-run", tab: "containers", title: "3. Docker: run it anywhere",
      blurb: "An image is a file. Running it makes a container, and a container forgets everything unless you tell it where to keep things.",
      rows: [
        { spine: "ct-container", left: ["ct-runtime"], right: ["ct-ports"] },
        { nodes: ["ct-volumes", "ct-compose"] }
      ] },
    { id: "ct-k8s", tab: "containers", title: "4. Kubernetes: keep it running",
      blurb: "Docker runs containers on one machine. Kubernetes looks after many machines, called nodes, and runs your containers on them in units called pods. You say what you want, and it keeps making that true.",
      picture: { key: "containers-k8s", label: "See what kubectl apply does" },
      widgets: ["reconcile-lab", "scheduler-lab"],
      jumps: [{ tab: "infra", layer: "kubernetes", pick: { compute: "eks" }, label: "Kubernetes on AWS (switches Compute to EKS)" }],
      rows: [
        { nodes: ["kb-pod", "kb-desired"] },
        { spine: "kb-api", left: ["kb-manifest"] },
        { spine: "kb-controllers" },
        { spine: "kb-scheduler", right: ["kb-requests"] },
        { spine: "kb-kubelet" }
      ] },
    { id: "ct-live", tab: "containers", title: "5. Living with it",
      blurb: "New versions, health checks, traffic, and reading what a broken pod is telling you.",
      widgets: ["pod-doctor"],
      rows: [
        { nodes: ["kb-probes", "kb-rollout"] },
        { nodes: ["kb-traffic", "kb-helm"] },
        { nodes: ["kb-debug", "kb-need"] }
      ] },
    { id: "ct-rail", tab: "containers", rail: true, title: "Keep in mind",
      blurb: "Two habits that prevent most container trouble.",
      rows: [{ nodes: ["ct-immutable", "ct-safety"] }] }
  ]);

  C.addWidgets({
    "isolation-stack": { id: "isolation-stack", tab: "containers", layer: "ct-what", title: "Program, container or virtual machine?",
      intro: "Two apps on one server, kept apart in three ways. Compare what is shared and what is repeated. Sizes and times are typical, not exact." },
    "layer-cache": { id: "layer-cache", tab: "containers", layer: "ct-build", title: "Why one line's position costs you a minute",
      intro: "Each Dockerfile line makes a layer. When one changes, it and everything below it is built again. Times are illustrative." },
    "reconcile-lab": { id: "reconcile-lab", tab: "containers", layer: "ct-k8s", title: "Break the cluster and watch it heal",
      intro: "Three machines, one app. Cause some trouble, then press \u201cLet Kubernetes act\u201d to see one decision at a time. Real clusters do this continuously." },
    "scheduler-lab": { id: "scheduler-lab", tab: "containers", layer: "ct-k8s", title: "Will it fit? Be the scheduler",
      intro: "Three nodes with 4 CPUs and 8 GB each. The scheduler counts what pods ask for, not what they really use." },
    "pod-doctor": { id: "pod-doctor", tab: "containers", layer: "ct-live", title: "What is my pod trying to tell me?",
      intro: "Pick the status you see in kubectl get pods." }
  });

  C.addFlows({
    containers: {
      id: "containers", tab: "containers", origin: "ct-dockerfile", okStatus: "done: your app is running",
      scenarios: [
        { id: "cluster", label: "Ship it to Kubernetes", status: "200 OK", statusKind: "ok" },
        { id: "laptop", label: "Run it on your laptop", status: "200 OK", statusKind: "ok" }
      ],
      segments: [
        { id: "cluster", kind: "build", type: "pipeline", scenarios: ["cluster"], stops: [
          { stop: "ct-dockerfile", label: "docker build reads the recipe" },
          { stop: "ct-image", label: "an image, made of layers" },
          { stop: "ct-registry", label: "docker push stores it" },
          { stop: "kb-api", label: "kubectl apply: I want 3 of these" },
          { stop: "kb-controllers", label: "0 exist, so 3 pods are created" },
          { stop: "kb-scheduler", label: "each pod gets a machine" },
          { stop: "kb-kubelet", label: "that machine pulls the image and starts it" }
        ] },
        { id: "laptop", kind: "build", type: "pipeline", scenarios: ["laptop"], stops: [
          { stop: "ct-dockerfile", label: "docker build reads the recipe" },
          { stop: "ct-image", label: "an image on your own disk" },
          { stop: "ct-container", label: "docker run starts it" }
        ] }
      ]
    }
  });
})(window.CATALOG);
