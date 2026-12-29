# AI: Inside the model service

> Audio id: `ai-inference`. Save the NotebookLM audio as `audio/ai-inference.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on what happens after your request arrives, at a provider or on your own GPUs. Choose “Inside the model service” in the picture at the top to step through it. Topics follow newsletter.systemdesign.one #209.

## Inside the model service

What happens after your request arrives, at a provider or on your own GPUs. Choose “Inside the model service” in the picture at the top to step through it. Topics follow newsletter.systemdesign.one #209.

**Interactive widget: Fast for one, or fast for everyone?.** Add requests to one GPU’s batch and watch what each person gets against what the GPU produces in total. The numbers illustrate the shape, not a real GPU.

**Interactive widget: Will the model fit on one GPU?.** Weights need about parameters × bytes per parameter. The KV cache and working memory need room on top.

### Inference engine (Engine)

The software that runs a trained model on the hardware: it takes prompts in, manages GPU memory and streams tokens out.

**Why it exists:** A model file is only numbers. Something has to run it fast and share one expensive GPU between many people.

**Analogy:** A kitchen line: the recipe is the model, the line decides how many orders cook at once.

**Gotchas:**
- The right one depends on your model, hardware and latency target: load-test with your own prompts.
- CUDA out of memory usually means the KV cache outgrew the GPU, not the weights.
- Only relevant if you host a model. Behind a provider's API it is their problem.

**Standard or tool:** vLLM, SGLang, TensorRT-LLM, llama.cpp. Most expose an OpenAI-compatible HTTP API.

### Prefill and decode (Prefill/decode)

A reply has two phases: first the model reads your whole prompt at once, then it writes the answer one token at a time.

**Why it exists:** The phases stress hardware differently, so they are measured and tuned separately.

**Analogy:** Reading the whole exam question, then writing the answer word by word.

**Gotchas:**
- A long prompt or a busy queue both look like the same slow first token: measure them apart.
- Decode is mostly limited by memory bandwidth: each step reads the weights and the cache again.

**Standard or tool:** Autoregressive generation. Every mainstream text model generates this way.

### KV cache

Numbers the model already worked out for earlier tokens, kept in GPU memory so it does not redo them for every new one.

**Why it exists:** Without it, each new word would mean reprocessing everything before it.

**Analogy:** Running totals on a receipt: add the next item without re-adding the whole basket.

**Gotchas:**
- Budgeting only for weights leaves no room for users.
- Prefix caching reuses it across requests that start identically; one changed character early on breaks the reuse.
- When it is full, new requests queue (or the engine evicts and recomputes).

**Standard or tool:** Attention keys and values. PagedAttention (vLLM) and RadixAttention (SGLang) manage it.

### Continuous batching (Batching)

The GPU works on many replies at once. When one finishes, a waiting request takes its place straight away.

**Why it exists:** One request alone leaves a GPU mostly idle, and replies finish at very different times.

**Analogy:** A chairlift that keeps moving: people get on as seats free up, not when the whole lift empties.

**Gotchas:**
- Higher total throughput can mean a slower stream for each person.
- A full server makes new requests wait: that shows up as a high time to first token, or a 429 or 503 if the queue is capped.

**Standard or tool:** Continuous (in-flight) batching. Try the batching widget in this band.

### Speculative decoding (Speculation)

A small fast model guesses the next few tokens and the big model checks them all in one pass, keeping the ones it agrees with.

**Why it exists:** Checking several guesses at once is cheaper than producing them one by one.

**Analogy:** A clerk drafts the sentence and the manager ticks it through, rewriting from the first wrong word.

**Gotchas:**
- "Verified" means it matches what the big model would produce, not that it is true.
- If most guesses are rejected it costs more than it saves: measure on your own traffic.

**Standard or tool:** Draft-and-verify. Built into the major engines.

### Quantization

Store each of the model's numbers with fewer bits, so it needs less memory and often runs faster.

**Why it exists:** It can turn a model that needs two GPUs into one that fits on one, or on a laptop.

**Analogy:** Saving a photo as a smaller JPEG: much lighter, and you check it still looks right.

**Gotchas:**
- Quality can drop, sometimes only on some kinds of task: run your evals again.
- The engine must support the exact quantization format of the file you downloaded.

**Standard or tool:** GGUF, AWQ, GPTQ, FP8. File formats and methods differ per engine.

### Model parallelism (Multi-GPU)

Splitting one model across several GPUs when it will not fit on one, so they answer each request together.

**Why it exists:** Large models' weights exceed any single GPU's memory.

**Analogy:** Carrying a long table: several people, one job, and they must stay in step.

**Gotchas:**
- GPUs waiting on each other (communication overhead) can eat the gain.
- A pipeline leaves later GPUs idle until work reaches them.
- Splitting solves memory; copying solves traffic. Don't confuse them.

**Standard or tool:** NVLink and data-center networks. The link between GPUs limits how well splitting works.

### Mixture of experts (MoE)

A model with many small sub-networks, where a router picks just a few of them for each token.

**Why it exists:** It adds knowledge without making every token pay to compute all of it.

**Analogy:** A clinic with many specialists: each patient sees two, but the clinic still has to house them all.

**Gotchas:**
- Memory is set by the total, speed mostly by the active part.
- If the router keeps choosing experts on the same GPU, that GPU becomes the bottleneck.

**Standard or tool:** Sparse MoE. Common in large open-weight models.

### Replicas and autoscaling (Autoscaling)

A replica is one running copy of the model. The service adds copies when requests queue up and removes them when traffic falls.

**Why it exists:** Keeping enough GPUs for the busiest hour all day is very expensive.

**Analogy:** Opening more checkout lanes, except each new cashier needs several minutes to warm up.

**Gotchas:**
- A cold start can take minutes, so scale ahead of a known rush or keep a warm copy.
- Killing a replica mid-reply cuts the stream off: drain first.
- A 4-GPU model scales four GPUs at a time.

**Standard or tool:** KServe, Ray Serve, Kubernetes autoscaling. LLM-aware load balancers can also route to a replica that already cached your prompt's start.
