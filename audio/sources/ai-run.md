# AI: The model and the agent loop

> Audio id: `ai-run`. Save the NotebookLM audio as `audio/ai-run.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the model predicts the next words. An agent is the loop around it: ask, run a tool, read the result, ask again.

## The model and the agent loop

The model predicts the next words. An agent is the loop around it: ask, run a tool, read the result, ask again.

### Runtime guardrails (Guardrails)

Checks on what goes into the model and what comes out: blocking attacks, private data or off-limits topics.

**Why it exists:** A model is persuadable. Important limits need code or a separate checker outside it.

**Analogy:** Security at the door in both directions.

**Gotchas:**
- Too strict and users get refusals for normal questions: measure both misses and false blocks.
- A blocked request should return a clear error, often 400 or 403 from your API, not an empty 200.

**Standard or tool:** Bedrock Guardrails, provider safety filters, your own validators. Layer them; no single filter catches everything.

### Large language model (Model)

A program trained on huge amounts of text that predicts what should come next. That one skill covers answering, writing and coding.

**Why it exists:** Training packs general knowledge and reasoning into one reusable system you steer with words.

**Analogy:** A very well-read improviser: fluent about almost anything, and sometimes confidently wrong.

**Gotchas:**
- The same input can give different outputs, so test behaviour over many examples.
- Its knowledge stops at a training cutoff; give it current facts or a search tool.
- It can invent APIs, packages and citations (hallucination).

**Standard or tool:** Frontier (hosted) and open-weight models. Open-weight models can run on your own hardware.

### Model choice and routing (Model choice)

Bigger models reason better and cost more; small ones are fast and cheap. Many tools also let you choose how hard it thinks.

**Why it exists:** Using the strongest model for everything wastes money; using a small one for hard work wastes time.

**Analogy:** You don't send a surgeon to apply a plaster.

**Gotchas:**
- Compare cost per finished task, not per token: a cheap model that needs three tries is not cheap.
- Pinning a retired model id returns a 404.
- Model routing picks automatically per request. Short does not mean easy: test the router on real tasks.

**Standard or tool:** Model tiers. Names change often; the trade-off does not.

### Agent loop

Ask the model, run the tool it asks for, give it the result, and repeat until it says it is done.

**Why it exists:** Real tasks need many steps, and each step depends on what the last one revealed.

**Analogy:** A mechanic: check, try, listen to the engine, try the next thing.

**Gotchas:**
- Set a limit on steps, time and spend, or a stuck loop keeps paying.
- Long loops fill the context; summarize (compaction) or hand off to a fresh session.

**Standard or tool:** Agent harness. Claude Code, Codex and agent SDKs are harnesses around this loop.

### Subagents

An agent starts other agents for separate pieces of work and collects their results.

**Why it exists:** Each helper gets a clean context, and independent pieces can run at the same time.

**Analogy:** A lead handing research to three people and reading their summaries.

**Gotchas:**
- Each helper starts from nothing and must be briefed, which costs tokens.
- Check their claims: a report that says tests passed is not the test output.

**Standard or tool:** Orchestrator and worker pattern. Support and limits differ by tool.

### Checkpoints (durable runs) (Checkpoints)

Save an agent's progress after each step, so a crash or a long wait for approval does not mean starting again.

**Why it exists:** Long runs cross many services, and something will fail part way.

**Analogy:** A save point in a game: you replay only what happened after it.

**Gotchas:**
- Crashing between doing an action and recording it repeats the action on retry.
- Progress kept only in the process's memory dies with the process.

**Standard or tool:** Temporal, LangGraph checkpointers, AWS Step Functions. Any durable store works if retries are safe.
