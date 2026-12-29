# AI: Owning it in production

> Audio id: `ai-production`. Save the NotebookLM audio as `audio/ai-production.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on shipping is the start: releases, data, accountability and being able to explain a result.

## Owning it in production

Shipping is the start: releases, data, accountability and being able to explain a result.

### MLOps and operations (MLOps)

Releasing and maintaining AI like other software: version everything that affects answers, test before shipping, be able to go back.

**Why it exists:** A model, prompt or data change can quietly make answers worse.

**Analogy:** A bakery that writes down the recipe, supplier and oven setting for every batch.

**Gotchas:**
- Restoring old weights or an old model without its matching prompt and input format can break the app.
- A provider retiring a model turns into a 404 on your calls: track deprecation dates.

**Standard or tool:** MLflow, Weights & Biases, CI pipelines. For apps on a hosted model, prompts and evals are most of the job.

### Data curation

Choosing, cleaning and de-duplicating the examples or documents you train on, search or test with.

**Why it exists:** Junk and repeats in the data become junk and bias in the answers.

**Analogy:** Sorting a photo album: drop the blurry shots and the accidental copies, keep the odd but real ones.

**Gotchas:**
- Over-filtering removes the unusual cases you most need.
- Write the rules down, and look at what they rejected as well as what they kept.

**Standard or tool:** Data pipelines. The same care applies to a RAG knowledge base.

### Responsible AI and privacy (Governance)

Deciding who is accountable, who could be treated unfairly, what personal data you keep, and how someone reports a problem.

**Why it exists:** AI features affect people through both their answers and the way they are run.

**Analogy:** Running a public event: someone is in charge, access is fair, and the sign-up list is kept safe.

**Gotchas:**
- One check before launch is not enough: updates change behavior.
- Some uses (hiring, credit, health) are regulated. Get advice early.

**Standard or tool:** EU AI Act, NIST AI Risk Management Framework. Which rules apply depends on where you are and what it decides.

### Explainability

Methods for working out what influenced a model's output, and honest limits on how much those methods can tell you.

**Why it exists:** People need to challenge a result, and you need to find out when a model relies on the wrong thing.

**Analogy:** An itemised bill: you can see which lines drove the total.

**Gotchas:**
- A model's own explanation of why it answered may not match what it actually did.
- One explanation describes one prediction, not the whole model.

**Standard or tool:** Feature attribution (SHAP, LIME), citations. Use alongside tests, not instead of them.
