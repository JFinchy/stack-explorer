/* Structure for the AI tab: where you work with AI, what goes into a request, how you reach a model,
   AI through the life of a change, and how you measure quality. Node content is in js/catalog/content/ai-*.js. */
(function (C) {
  "use strict";

  C.addLayers([
    { id: "ai-surfaces", tab: "ai", title: "Where you work with AI",
      blurb: "The path most developers take: chat in a desktop app, then an agent in the terminal, then agents that work on a remote machine while you do something else.",
      pickers: ["ai-surface"],
      rows: [{ nodes: ["ai-desktop", "ai-terminal", "ai-remote"] }] },
    { id: "ai-concepts", tab: "ai", title: "What goes into a request",
      blurb: "A model only knows its training and what you send it. These are the pieces that decide what it sees and what it can do.",
      rows: [
        { spine: "ai-context", left: ["ai-prompt"], right: ["ai-tokens"] },
        { spine: "ai-instructions", left: ["ai-caching"] },
        { spine: "ai-tools", left: ["ai-mcp"], right: ["ai-permissions"] },
        { spine: "ai-rag", left: ["ai-query-rewrite", "ai-embeddings"], right: ["ai-bm25"] }
      ] },
    { id: "ai-access", tab: "ai", title: "Reaching a model",
      blurb: "Your request has to get to a model somehow: straight to the lab that makes it, through your cloud provider, or through a router that fronts many models.",
      pickers: ["ai-access"],
      rows: [{ spine: "slot:ai-access", left: ["ai-rate-limits"] }] },
    { id: "ai-run", tab: "ai", title: "The model and the agent loop",
      blurb: "The model predicts the next words. An agent is the loop around it: ask, run a tool, read the result, ask again.",
      rows: [
        { spine: "ai-guardrails" },
        { spine: "ai-model", left: ["ai-model-choice"] },
        { spine: "ai-agent-loop", right: ["ai-subagents", "ai-checkpoint"] }
      ] },
    { id: "ai-inference", tab: "ai", title: "Inside the model service",
      blurb: "What happens after your request arrives, at a provider or on your own GPUs. Choose \u201cInside the model service\u201d in the picture at the top to step through it. Topics follow newsletter.systemdesign.one #209.",
      widgets: ["batching-sim", "gpu-fit"],
      rows: [
        { nodes: ["inf-engine", "inf-prefill-decode"] },
        { nodes: ["inf-kv-cache", "inf-batching"] },
        { nodes: ["inf-speculative", "inf-quantization"] },
        { nodes: ["inf-parallelism", "inf-moe"] },
        { nodes: ["inf-replicas"] }
      ] },
    { id: "ai-journey", tab: "ai", title: "AI through the journey of a change",
      blurb: "Which AI process helps at each step, from a fuzzy idea to production. Each one exists to catch a different kind of mistake.",
      jump: { tab: "delivery", label: "See the delivery pipeline" },
      rows: [
        { nodes: ["ai-step-question", "ai-step-plan"] },
        { nodes: ["ai-step-test", "ai-step-build"] },
        { nodes: ["ai-step-verify", "ai-step-review"] },
        { nodes: ["ai-step-handoff", "ai-step-observe"] }
      ] },
    { id: "ai-evals", tab: "ai", title: "Is it any good? Ten evaluation ideas",
      blurb: "AI output varies from run to run, so you measure it over many examples. The ten follow newsletter.systemdesign.one #212; human review is the check on the judge.",
      widgets: ["bench-table", "rag-metrics", "elo-arena"],
      rows: [
        { nodes: ["eval-evals", "eval-benchmarks"] },
        { nodes: ["eval-dataset", "eval-rubric"] },
        { nodes: ["eval-judge", "eval-pairwise"] },
        { nodes: ["eval-rag", "eval-agentic"] },
        { nodes: ["eval-regression", "eval-guardrails"] },
        { nodes: ["eval-human"] }
      ] },
    { id: "ai-production", tab: "ai", title: "Owning it in production",
      blurb: "Shipping is the start: releases, data, accountability and being able to explain a result.",
      rows: [
        { nodes: ["ai-mlops", "ai-data-curation"] },
        { nodes: ["ai-governance", "ai-interpretability"] }
      ] },
    { id: "ai-rail", tab: "ai", rail: true, title: "Cross-cutting",
      blurb: "True of every AI feature, whatever you build.",
      rows: [{ nodes: ["ai-cost", "ai-latency", "ai-prompt-injection", "ai-tracing"] }] }
  ]);

  C.addPickers({
    "ai-surface": { id: "ai-surface", tab: "ai", layer: "ai-surfaces", label: "Where you work",
      options: ["ai-desktop", "ai-terminal", "ai-remote"], default: "ai-terminal", display: "segmented" },
    "ai-access": { id: "ai-access", tab: "ai", layer: "ai-access", label: "Model access",
      options: ["ai-direct", "ai-bedrock", "ai-vercel", "ai-openrouter", "ai-litellm"], default: "ai-direct", display: "cards" }
  });

  C.addWidgets({
    "batching-sim": { id: "batching-sim", tab: "ai", layer: "ai-inference", title: "Fast for one, or fast for everyone?",
      intro: "Add requests to one GPU\u2019s batch and watch what each person gets against what the GPU produces in total. The numbers illustrate the shape, not a real GPU." },
    "gpu-fit": { id: "gpu-fit", tab: "ai", layer: "ai-inference", title: "Will the model fit on one GPU?",
      intro: "Weights need about parameters \u00d7 bytes per parameter. The KV cache and working memory need room on top." },
    "bench-table": { id: "bench-table", tab: "ai", layer: "ai-evals", title: "Popular benchmarks, and what each one really tests",
      intro: "A benchmark score only tells you about the kind of task in that benchmark. Scores move monthly, so none are listed here." },
    "rag-metrics": { id: "rag-metrics", tab: "ai", layer: "ai-evals", title: "Retrieval metrics: hit rate, recall, precision, MRR, NDCG",
      intro: "A search returned eight chunks for one question. Mark which are actually relevant, change K, and watch each metric react." },
    "elo-arena": { id: "elo-arena", tab: "ai", layer: "ai-evals", title: "Pairwise comparison and Elo rating",
      intro: "Say which of two answers is better. Beating a stronger rival moves the rating more than beating a weaker one." }
  });

  C.addFlows({
    ai: {
      id: "ai", tab: "ai", origin: "slot:ai-surface", okStatus: "200 OK: the answer is back with you",
      scenarios: [
        { id: "answer", label: "A normal request", status: "200 OK: the answer is back with you", statusKind: "ok" },
        { id: "throttled", label: "Rate limit reached", turnAt: "stop", status: "429 Too Many Requests: wait, then retry", statusKind: "err" },
        { id: "blocked", label: "A guardrail blocks it", turnAt: "stop", status: "403 Forbidden: blocked before the model saw it", statusKind: "err" }
      ],
      segments: [
        { id: "request", kind: "request", type: "request", stops: [
          { stop: "slot:ai-surface", label: "you describe what you want",
            variants: [
              { when: { "ai-surface": ["ai-desktop"] }, label: "you type a question and attach files" },
              { when: { "ai-surface": ["ai-terminal"] }, label: "you give the agent a task in your repository" },
              { when: { "ai-surface": ["ai-remote"] }, label: "you hand off a task to a machine in the cloud" }
            ] },
          { stop: "ai-context", label: "the app assembles everything the model will see" },
          { stop: "ai-instructions", label: "project rules and skills are added" },
          { stop: "slot:ai-access", label: "sent over HTTPS with a key or cloud identity", turnFor: ["throttled"],
            statuses: { ok: ["200"], err: ["429 Too Many Requests"] } },
          { stop: "ai-guardrails", label: "input is checked", turnFor: ["blocked"], returnLabel: "output is checked too",
            statuses: { err: ["403 Forbidden"] } },
          { stop: "ai-model", label: "the model reads it and predicts a reply", works: true, returnLabel: "the reply streams back" }
        ] },
        { id: "tool-loop", kind: "event", type: "loop", scenarios: ["answer"],
          stops: [{ stop: "ai-model" }, { stop: "ai-agent-loop" }, { stop: "ai-tools" }],
          label: "agent loop: model asks for a tool, your program runs it, the result goes back" }
      ]
    }
  });

  C.addRules([
    { id: "ai-terminal-perms", tab: "ai", level: "warn", when: { "ai-surface": ["ai-terminal"] }, layers: ["ai-surfaces"],
      text: "A terminal agent runs commands as you. Keep approval prompts or a sandbox on for anything that deletes, publishes or spends money, and keep secrets out of files it can read." },
    { id: "ai-remote-secrets", tab: "ai", level: "warn", when: { "ai-surface": ["ai-remote"] }, layers: ["ai-surfaces"],
      text: "A remote agent has its own machine, network and credentials. Give it the narrowest ones that work, and review its pull request like any other." },
    { id: "ai-router-data", tab: "ai", level: "info", when: { "ai-access": ["ai-vercel", "ai-openrouter"] }, layers: ["ai-access"],
      text: "A router adds a company between you and the model. Check what it logs, which providers it may send your data to, and what it charges on top." },
    { id: "ai-proxy-ops", tab: "ai", level: "info", when: { "ai-access": ["ai-litellm"] }, layers: ["ai-access"],
      text: "A self-hosted proxy is now part of your production path: it needs deploys, patches, monitoring and a plan for when it is down." }
  ]);
})(window.CATALOG);
