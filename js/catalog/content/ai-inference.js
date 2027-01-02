/* AI tab: how a model is served (inference), extra retrieval and agent ideas, and owning AI in production.
   Written from scratch; topics follow newsletter.systemdesign.one issues #209 and #210. */
(function (C) {
  "use strict";

  function add(layer, id, o) {
    var n = {
      id: id, tab: layer === "ai-inference" ? "llm" : "ai", layer: layer, kind: o.kind || "pattern",
      name: o.name, short: o.short || o.name, icon: o.icon,
      plainEnglish: o.plain, whyItExists: o.why, analogy: o.like,
      connects: { from: o.from || [], to: o.to || [] },
      config: { format: "code", lang: o.lang || "text", title: o.title, value: o.code },
      gotchas: o.gotchas,
      standard: { name: o.std[0], note: o.std[1] },
      inPath: false, pathNote: o.note
    };
    var x = {}; x[id] = n; C.addNodes(x);
  }

  // ---------- inside the model service ----------
  add("ai-inference", "inf-engine", { kind: "component", name: "Inference engine", short: "Engine", icon: "🏎️", note: "runs the model",
    plain: "The software that runs a trained model on the hardware: it takes prompts in, manages GPU memory and streams tokens out.",
    why: "A model file is only numbers. Something has to run it fast and share one expensive GPU between many people.",
    like: "A kitchen line: the recipe is the model, the line decides how many orders cook at once.",
    from: ["ai-model"], to: ["inf-batching", "inf-kv-cache"],
    title: "Common engines", code: "vLLM        pages the KV cache in blocks; common default\nSGLang      reuses work across requests with the same opening\nTensorRT-LLM NVIDIA's library, tuned for its GPUs\nTGI         Hugging Face; in maintenance mode\nllama.cpp   CPUs, laptops and Apple Silicon, quantized models",
    gotchas: ["The right one depends on your model, hardware and latency target: load-test with your own prompts.", "CUDA out of memory usually means the KV cache outgrew the GPU, not the weights.", "Only relevant if you host a model. Behind a provider's API it is their problem."],
    std: ["vLLM, SGLang, TensorRT-LLM, llama.cpp", "Most expose an OpenAI-compatible HTTP API."] });

  add("ai-inference", "inf-prefill-decode", { name: "Prefill and decode", short: "Prefill/decode", icon: "📥", note: "the two phases",
    plain: "A reply has two phases: first the model reads your whole prompt at once, then it writes the answer one token at a time.",
    why: "The phases stress hardware differently, so they are measured and tuned separately.",
    like: "Reading the whole exam question, then writing the answer word by word.",
    from: ["ai-context"], to: ["inf-kv-cache", "ai-latency"],
    title: "Where the wait comes from", code: "queue        waiting for room on a GPU\nprefill      grows with prompt length  -> first token\ndecode       one step per output token -> the rest\ndelivery     network back to your app",
    gotchas: ["A long prompt or a busy queue both look like the same slow first token: measure them apart.", "Decode is mostly limited by memory bandwidth: each step reads the weights and the cache again."],
    std: ["Autoregressive generation", "Every mainstream text model generates this way."] });

  add("ai-inference", "inf-kv-cache", { name: "KV cache", icon: "🧮", note: "saved work per request",
    plain: "Numbers the model already worked out for earlier tokens, kept in GPU memory so it does not redo them for every new one.",
    why: "Without it, each new word would mean reprocessing everything before it.",
    like: "Running totals on a receipt: add the next item without re-adding the whole basket.",
    from: ["inf-prefill-decode"], to: ["ai-caching"],
    title: "GPU memory has to hold both", code: "weights        fixed, one copy per model\nKV cache       grows with every token of every active request\n\nlong prompts x long replies x many users = the memory budget",
    gotchas: ["Budgeting only for weights leaves no room for users.", "Prefix caching reuses it across requests that start identically; one changed character early on breaks the reuse.", "When it is full, new requests queue (or the engine evicts and recomputes)."],
    std: ["Attention keys and values", "PagedAttention (vLLM) and RadixAttention (SGLang) manage it."] });

  add("ai-inference", "inf-batching", { name: "Continuous batching", short: "Batching", icon: "🚌", note: "shares the GPU",
    plain: "The GPU works on many replies at once. When one finishes, a waiting request takes its place straight away.",
    why: "One request alone leaves a GPU mostly idle, and replies finish at very different times.",
    like: "A chairlift that keeps moving: people get on as seats free up, not when the whole lift empties.",
    from: ["inf-engine"], to: ["ai-latency", "ai-cost"],
    title: "Fast for one or fast for everyone", code: "1 request     30 tokens/s each     30 total\n3 requests    20 tokens/s each     60 total\n\nchat          set limits on first-token wait and token gaps\nbatch jobs    push batch size up, nobody is watching",
    gotchas: ["Higher total throughput can mean a slower stream for each person.", "A full server makes new requests wait: that shows up as a high time to first token, or a 429 or 503 if the queue is capped."],
    std: ["Continuous (in-flight) batching", "Try the batching widget in this band."] });

  add("ai-inference", "inf-speculative", { name: "Speculative decoding", short: "Speculation", icon: "🔮", note: "a speed trick",
    plain: "A small fast model guesses the next few tokens and the big model checks them all in one pass, keeping the ones it agrees with.",
    why: "Checking several guesses at once is cheaper than producing them one by one.",
    like: "A clerk drafts the sentence and the manager ticks it through, rewriting from the first wrong word.",
    from: ["inf-prefill-decode"], to: ["ai-latency"],
    title: "One round", code: "draft:   the | bag | is | made | of | plastic\ncheck:   ok    ok    ok    ok    ok    no\nkeep the accepted start, replace the first miss, draft again",
    gotchas: ["\"Verified\" means it matches what the big model would produce, not that it is true.", "If most guesses are rejected it costs more than it saves: measure on your own traffic."],
    std: ["Draft-and-verify", "Built into the major engines."] });

  add("ai-inference", "inf-quantization", { name: "Quantization", icon: "🗜️", note: "smaller weights",
    plain: "Store each of the model's numbers with fewer bits, so it needs less memory and often runs faster.",
    why: "It can turn a model that needs two GPUs into one that fits on one, or on a laptop.",
    like: "Saving a photo as a smaller JPEG: much lighter, and you check it still looks right.",
    from: ["inf-engine"], to: ["inf-parallelism"],
    title: "70 billion parameters", code: "16-bit   2 bytes each    ~140 GB\n 8-bit   1 byte each     ~70 GB\n 4-bit   half a byte     ~35 GB\n(weights only; the KV cache is extra)",
    gotchas: ["Quality can drop, sometimes only on some kinds of task: run your evals again.", "The engine must support the exact quantization format of the file you downloaded."],
    std: ["GGUF, AWQ, GPTQ, FP8", "File formats and methods differ per engine."] });

  add("ai-inference", "inf-parallelism", { name: "Model parallelism", short: "Multi-GPU", icon: "🧩", note: "too big for one GPU",
    plain: "Splitting one model across several GPUs when it will not fit on one, so they answer each request together.",
    why: "Large models' weights exceed any single GPU's memory.",
    like: "Carrying a long table: several people, one job, and they must stay in step.",
    from: ["inf-quantization"], to: ["inf-moe", "inf-replicas"],
    title: "Three ways to split", code: "tensor     each GPU does part of every layer (needs a fast link)\npipeline   each GPU owns a run of layers, passes results on\nexpert     experts of a mixture model live on different GPUs\n\nfits on one GPU already?  copy it instead: that is a replica",
    gotchas: ["GPUs waiting on each other (communication overhead) can eat the gain.", "A pipeline leaves later GPUs idle until work reaches them.", "Splitting solves memory; copying solves traffic. Don't confuse them."],
    std: ["NVLink and data-center networks", "The link between GPUs limits how well splitting works."] });

  add("ai-inference", "inf-moe", { name: "Mixture of experts", short: "MoE", icon: "🧑‍🔬", note: "only part is active",
    plain: "A model with many small sub-networks, where a router picks just a few of them for each token.",
    why: "It adds knowledge without making every token pay to compute all of it.",
    like: "A clinic with many specialists: each patient sees two, but the clinic still has to house them all.",
    from: ["inf-parallelism"], to: ["ai-model-choice"],
    title: "Total versus active parameters", code: "Mixtral 8x7B    ~47 billion total    ~13 billion used per token\nDeepSeek-V3    671 billion total     ~37 billion used per token",
    gotchas: ["Memory is set by the total, speed mostly by the active part.", "If the router keeps choosing experts on the same GPU, that GPU becomes the bottleneck."],
    std: ["Sparse MoE", "Common in large open-weight models."] });

  add("ai-inference", "inf-replicas", { name: "Replicas and autoscaling", short: "Autoscaling", icon: "📈", note: "more copies",
    plain: "A replica is one running copy of the model. The service adds copies when requests queue up and removes them when traffic falls.",
    why: "Keeping enough GPUs for the busiest hour all day is very expensive.",
    like: "Opening more checkout lanes, except each new cashier needs several minutes to warm up.",
    from: ["inf-parallelism"], to: ["ai-cost"],
    title: "What to scale on", code: "waiting time before the first token\nactive and queued requests\nKV cache in use\nGPU utilization\n\ncold start:  start engine, fetch weights, load, warm\ndraining:    stop new requests, finish old ones, then stop",
    gotchas: ["A cold start can take minutes, so scale ahead of a known rush or keep a warm copy.", "Killing a replica mid-reply cuts the stream off: drain first.", "A 4-GPU model scales four GPUs at a time."],
    std: ["KServe, Ray Serve, Kubernetes autoscaling", "LLM-aware load balancers can also route to a replica that already cached your prompt's start."] });

  // ---------- retrieval and agent additions ----------
  add("ai-concepts", "ai-bm25", { name: "Keyword search (BM25)", short: "BM25", icon: "🔡", note: "matches exact words",
    plain: "Classic search that ranks documents by the words they share with your query, giving rare words more weight.",
    why: "Error codes, names and product numbers need exact matches, which meaning-based search can blur.",
    like: "A book's index: the unusual term takes you straight to the page.",
    from: ["ai-query-rewrite"], to: ["ai-rag"],
    title: "What raises a score", code: "rare word matched      counts a lot   (\"E17\")\ncommon word matched    counts little  (\"water\")\nrepeats                help less each time\nlong documents         are adjusted down",
    gotchas: ["It misses synonyms: \"won't drain\" does not match \"water stays inside\".", "Many good systems run keyword and vector search together (hybrid search) and merge the results."],
    std: ["Elasticsearch, OpenSearch, Postgres full-text", "BM25 needs no trained model."] });

  add("ai-concepts", "ai-query-rewrite", { name: "Query rewriting", short: "Rewriting", icon: "✏️", note: "before searching",
    plain: "Turn what the user typed into a better search: fill in what \"it\" means, fix spelling, add equivalent words.",
    why: "Follow-up questions rarely contain the words the documents use.",
    like: "A librarian asking \"do you mean the 2024 edition?\" before going to the shelves.",
    from: ["ai-context"], to: ["ai-bm25", "ai-embeddings"],
    title: "Example", code: "earlier:   I bought shoes yesterday.\nuser:      how do I send them back?\nsearch:    return policy for shoes bought yesterday",
    gotchas: ["A rewrite that invents a detail (\"damaged shoes\") retrieves the wrong policy.", "It adds a model call, so it adds delay and cost."],
    std: ["Query expansion / reformulation", "Judge it by whether retrieval metrics improve."] });

  add("ai-run", "ai-checkpoint", { name: "Checkpoints (durable runs)", short: "Checkpoints", icon: "💾", note: "survive a crash",
    plain: "Save an agent's progress after each step, so a crash or a long wait for approval does not mean starting again.",
    why: "Long runs cross many services, and something will fail part way.",
    like: "A save point in a game: you replay only what happened after it.",
    from: ["ai-agent-loop"], to: ["ai-tracing"],
    title: "Make retries safe", code: "after each step: save notes, results, what is left\non restart:      load the last checkpoint, continue\nfor actions:     send an idempotency key so a retried\n                 \"create ticket\" does not create two",
    gotchas: ["Crashing between doing an action and recording it repeats the action on retry.", "Progress kept only in the process's memory dies with the process."],
    std: ["Temporal, LangGraph checkpointers, AWS Step Functions", "Any durable store works if retries are safe."] });

  // ---------- owning it in production ----------
  add("ai-production", "ai-mlops", { name: "MLOps and operations", short: "MLOps", icon: "🛠️", note: "releases and upkeep",
    plain: "Releasing and maintaining AI like other software: version everything that affects answers, test before shipping, be able to go back.",
    why: "A model, prompt or data change can quietly make answers worse.",
    like: "A bakery that writes down the recipe, supplier and oven setting for every batch.",
    from: ["eval-regression"], to: ["ai-tracing"],
    title: "Version together", code: "model id        prompt and tool definitions\ndata / index    code\nsettings        eval results for this exact combination",
    gotchas: ["Restoring old weights or an old model without its matching prompt and input format can break the app.", "A provider retiring a model turns into a 404 on your calls: track deprecation dates."],
    std: ["MLflow, Weights & Biases, CI pipelines", "For apps on a hosted model, prompts and evals are most of the job."] });

  add("ai-production", "ai-data-curation", { name: "Data curation", icon: "🧹", note: "what goes in",
    plain: "Choosing, cleaning and de-duplicating the examples or documents you train on, search or test with.",
    why: "Junk and repeats in the data become junk and bias in the answers.",
    like: "Sorting a photo album: drop the blurry shots and the accidental copies, keep the odd but real ones.",
    to: ["ai-rag", "eval-dataset"],
    title: "Three jobs", code: "curate       pick what fits the task and reflects real users\nfilter       remove what fails your quality rules\ndeduplicate  drop repeated copies",
    gotchas: ["Over-filtering removes the unusual cases you most need.", "Write the rules down, and look at what they rejected as well as what they kept."],
    std: ["Data pipelines", "The same care applies to a RAG knowledge base."] });

  add("ai-production", "ai-governance", { name: "Responsible AI and privacy", short: "Governance", icon: "⚖️", note: "people affected",
    plain: "Deciding who is accountable, who could be treated unfairly, what personal data you keep, and how someone reports a problem.",
    why: "AI features affect people through both their answers and the way they are run.",
    like: "Running a public event: someone is in charge, access is fair, and the sign-up list is kept safe.",
    to: ["ai-guardrails"],
    title: "Questions to answer before launch", code: "who approves changes, who can switch it off?\ndoes it work as well for different groups of users?\nwhat is recorded, who sees it, how long is it kept?\nhow does a user report a bad answer?",
    gotchas: ["One check before launch is not enough: updates change behavior.", "Some uses (hiring, credit, health) are regulated. Get advice early."],
    std: ["EU AI Act, NIST AI Risk Management Framework", "Which rules apply depends on where you are and what it decides."] });

  add("ai-production", "ai-interpretability", { name: "Explainability", icon: "🔬", note: "why that answer",
    plain: "Methods for working out what influenced a model's output, and honest limits on how much those methods can tell you.",
    why: "People need to challenge a result, and you need to find out when a model relies on the wrong thing.",
    like: "An itemised bill: you can see which lines drove the total.",
    to: ["eval-evals"],
    title: "Simple probes", code: "change one input, see if the answer changes\nask for the sources it used, then open them\ncompare across many cases before generalising",
    gotchas: ["A model's own explanation of why it answered may not match what it actually did.", "One explanation describes one prediction, not the whole model."],
    std: ["Feature attribution (SHAP, LIME), citations", "Use alongside tests, not instead of them."] });
})(window.CATALOG);
