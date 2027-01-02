# LLMs: Keep in mind

> Audio id: `llm-rail`. Save the NotebookLM audio as `audio/llm-rail.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on what a model is, and why it can be wrong.

## Keep in mind

What a model is, and why it can be wrong.

### Weights (parameters) (Weights)

The billions of numbers in all those tables. They are the model. Everything it learned is in them, and they do not change while you chat.

**Why it exists:** The code around them is a few hundred lines and much the same for everyone. The numbers make one model better than another.

**Analogy:** A mixing desk with billions of sliders, set during training and then taped down.

**Gotchas:**
- Telling a model something in a chat does not teach it. It is only in the context, and gone next time.
- "Open weights" means you can download the numbers, not that you can see the training data.

**Standard or tool:** safetensors, GGUF files. More weights usually help, but data and training matter as much.

### Why it makes things up (Made-up facts)

The model always produces likely-sounding text. When it lacks the fact, likely and true come apart, and nothing inside raises an alarm by default.

**Why it exists:** It was trained to predict text, and much of its scoring rewarded a guess over saying "I don't know".

**Analogy:** A student who never leaves an exam question blank.

**Gotchas:**
- Invented citations, links and package names look exactly as tidy as real ones. Attackers register the invented package names.
- Asking "are you sure?" often makes it change a correct answer too.

**Standard or tool:** Grounding and factuality evals. It can be reduced, not removed.
