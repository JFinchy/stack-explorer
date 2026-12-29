# AI: Cross-cutting

> Audio id: `ai-rail`. Save the NotebookLM audio as `audio/ai-rail.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on true of every AI feature, whatever you build.

## Cross-cutting

True of every AI feature, whatever you build.

### Cost

You pay for tokens in and tokens out, and agents make many calls per task.

**Why it exists:** A feature that is cheap in a demo can be expensive at scale.

**Analogy:** A taxi meter running on both directions of the trip.

**Gotchas:**
- Set a spend limit; a loop bug can run all night.
- Cache the stable prefix and batch non-urgent jobs before switching models.

**Standard or tool:** Usage reports and budgets. Read the usage field on each response.

### Latency and streaming (Latency)

Model replies take seconds. Streaming shows words as they are produced so the wait feels short.

**Why it exists:** People abandon a blank screen.

**Analogy:** Hearing someone speak sentence by sentence rather than waiting for a letter.

**Gotchas:**
- Long non-streaming requests hit HTTP timeouts (504 at a proxy).
- An error can arrive mid-stream after a 200; handle partial replies.
- Two numbers: time to first token (the wait) and the gap between tokens (the rhythm). Track them separately.

**Standard or tool:** Server-sent events. The same SSE used elsewhere in this app.

### Prompt injection (Injection)

Text the model reads, such as a web page or email, contains instructions that try to take it over.

**Why it exists:** A model cannot reliably tell your instructions from text it was asked to process.

**Analogy:** A forged note slipped into the in-tray that says "wire the money".

**Gotchas:**
- Telling the model to ignore injected text lowers the risk but does not remove it.
- Limit tools and require approval for anything that sends or deletes.

**Standard or tool:** OWASP Top 10 for LLM Applications. Prompt injection is its first entry.

### Tracing and logs (Tracing)

Record each call: the input, the reply, tool calls, tokens, time and errors.

**Why it exists:** You cannot fix or evaluate what you did not record.

**Analogy:** A flight recorder: nobody reads it until something goes wrong, and then it is everything.

**Gotchas:**
- Traces often contain secrets and personal data.
- Log the model id and prompt version, or you cannot compare runs.

**Standard or tool:** OpenTelemetry, LLM observability tools. Real traces are the best source of eval cases.
