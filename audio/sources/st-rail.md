# Start here: Keep in mind

> Audio id: `st-rail`. Save the NotebookLM audio as `audio/st-rail.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on two ideas that apply at every step.

## Keep in mind

Two ideas that apply at every step.

### Distance and waiting (Latency)

Every step takes time, and going further takes much longer: memory is nanoseconds, another continent is a tenth of a second.

**Why it exists:** Most performance work is removing or shortening trips.

**Analogy:** Reaching for a pen on your desk versus flying to fetch it.

**Gotchas:**
- Many small requests in a row add up (N+1).
- A timeout shows as 504 at a gateway.

**Standard or tool:** Frontend tab widgets. Count round trips before the first byte.

### Trade-offs

Each fix costs something: money, freshness, simplicity or speed. There is no best design, only a fitting one.

**Why it exists:** Knowing what you gave up tells you where it will break.

**Analogy:** A bigger car carries more and parks worse.

**Gotchas:**
- Adding scale tools before you need them adds failures for nothing.
- A simple design you understand beats a clever one you cannot debug.

**Standard or tool:** System design tab. Every question lists its trade-offs.
