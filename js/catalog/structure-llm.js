/* Structure for the LLMs tab: how a language model reads, thinks, learns and is served.
   Node content is in js/catalog/content/ai-llm.js and ai-inference.js; using one is the AI tab. */
(function (C) {
  "use strict";

  C.addLayers([
    { id: "llm-tokens", tab: "llm", title: "1. Reading: text into tokens",
      blurb: "A model only does arithmetic, so first your words have to become numbers.",
      picture: { key: "ai-tokenizer", label: "See tokenizing step by step" },
      widgets: ["bpe-lab"],
      jumps: [{ tab: "start", layer: "st-computer", label: "Text as bytes and bits" }],
      rows: [
        { spine: "llm-tokenizer", left: ["llm-bpe"], right: ["llm-vocab"] },
        { nodes: ["llm-token-quirks"] }
      ] },
    { id: "llm-block", tab: "llm", title: "2. Thinking: the transformer",
      blurb: "These steps turn the numbers into one new token. Then it all runs again for the next.",
      picture: { key: "ai-transformer", label: "See one token being made" },
      widgets: ["attention-lab", "sampling-lab"],
      rows: [
        { spine: "llm-embedding", right: ["llm-position"] },
        { spine: "llm-attention", left: ["llm-heads"] },
        { spine: "llm-mlp", right: ["llm-residual"] },
        { spine: "llm-stack" },
        { spine: "llm-logits" },
        { spine: "llm-sampling" }
      ] },
    { id: "llm-training", tab: "llm", title: "3. Learning: training",
      blurb: "Guess, measure the miss, nudge the weights. Everything it knows comes from that loop.",
      picture: { key: "ai-training", label: "See the learning loop" },
      widgets: ["training-lab"],
      jumps: [{ tab: "computers", layer: "pc-brain", label: "Why this needs GPUs" }],
      rows: [
        { nodes: ["llm-pretraining", "llm-loss"] },
        { nodes: ["llm-backprop", "llm-finetune"] },
        { nodes: ["llm-rl"] }
      ] },
    { id: "ai-inference", tab: "llm", title: "4. Serving: one model, many people",
      picture: { key: "ai-inference", label: "See the model service" },
      blurb: "What happens after your request arrives, at a provider or on your own GPUs. Topics follow newsletter.systemdesign.one #209.",
      widgets: ["batching-sim", "gpu-fit"],
      rows: [
        { nodes: ["inf-engine", "inf-prefill-decode"] },
        { nodes: ["inf-kv-cache", "inf-batching"] },
        { nodes: ["inf-speculative", "inf-quantization"] },
        { nodes: ["inf-parallelism", "inf-moe"] },
        { nodes: ["inf-replicas"] }
      ] },
    { id: "llm-rail", tab: "llm", rail: true, title: "Keep in mind",
      blurb: "What a model is, and why it can be wrong.",
      rows: [{ nodes: ["llm-weights", "llm-hallucination"] }] }
  ]);

  C.addWidgets({
    "bpe-lab": { id: "bpe-lab", tab: "llm", layer: "llm-tokens", title: "Build a tokenizer, then use it",
      intro: "This is the real algorithm on a tiny sample of 16 words. Glue pairs together one at a time, then type a word and see how it gets cut." },
    "attention-lab": { id: "attention-lab", tab: "llm", layer: "llm-block", title: "Attention: who is each word looking at?",
      intro: "Choose a word and a head. Thicker arcs mean more attention. The matching scores are made up to show the idea; the arithmetic that turns them into percentages is the real one." },
    "sampling-lab": { id: "sampling-lab", tab: "llm", layer: "llm-block", title: "Picking the next token",
      intro: "The model has scored what could follow \u201cThe cat sat on the\u201d. Turn the dials, then draw a few times." },
    "training-lab": { id: "training-lab", tab: "llm", layer: "llm-training", title: "Train a tiny language model, right here",
      intro: "A real model with 36 weights that learns from 12 words. It starts out knowing nothing. Each step is one round of guess, measure, nudge." },
    "batching-sim": { id: "batching-sim", tab: "llm", layer: "ai-inference", title: "Fast for one, or fast for everyone?",
      intro: "Add requests to one GPU\u2019s batch and watch what each person gets against what the GPU produces in total. The numbers illustrate the shape, not a real GPU." },
    "gpu-fit": { id: "gpu-fit", tab: "llm", layer: "ai-inference", title: "Will the model fit on one GPU?",
      intro: "Weights need about parameters \u00d7 bytes per parameter. The KV cache and working memory need room on top." }
  });

  C.addFlows({
    llm: {
      id: "llm", tab: "llm", origin: "llm-tokenizer", okStatus: "one new token, then it starts again",
      scenarios: [{ id: "token", label: "Make one token", status: "200 OK", statusKind: "ok" }],
      segments: [{ id: "token", kind: "request", type: "pipeline", stops: [
        { stop: "llm-tokenizer", label: "text is cut into numbered pieces" },
        { stop: "llm-embedding", label: "each number becomes a vector" },
        { stop: "llm-attention", label: "each token looks back at the others" },
        { stop: "llm-mlp", label: "then it is worked on alone" },
        { stop: "llm-stack", label: "the last two steps repeat, dozens of times" },
        { stop: "llm-logits", label: "every known token gets a score" },
        { stop: "llm-sampling", label: "one is drawn, and it all runs again" }
      ] }]
    }
  });
})(window.CATALOG);
