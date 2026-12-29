# Start here: 6. Running it, protecting it, adding AI

> Audio id: `st-beyond`. Save the NotebookLM audio as `audio/st-beyond.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on working once is the start. It has to change safely, survive attackers, and increasingly it uses models that predict.

## 6. Running it, protecting it, adding AI

Working once is the start. It has to change safely, survive attackers, and increasingly it uses models that predict.

### Shipping changes safely (Shipping)

Version the code, test it automatically, release it gradually and be able to undo it.

**Why it exists:** Most outages start with a change.

**Analogy:** Tasting a spoonful before serving the pot.

**Gotchas:**
- A database change cannot always be rolled back: add first, remove later.
- Without monitoring you learn from your users.

**Standard or tool:** Delivery tab. Follow one change from laptop to production.

### Protecting it (Security)

Check who is asking and what they may do, and assume some requests are hostile.

**Why it exists:** Anything on the internet is probed within minutes.

**Analogy:** Locks on the doors and also on the cash drawer.

**Gotchas:**
- 401 means not signed in, 403 means not allowed: do not confuse the checks.
- Hiding a button is not security.

**Standard or tool:** Security tab. Walk through real attacks and defences.

### Models that predict (AI)

For fuzzy problems, such as understanding a sentence, a model trained on examples predicts an answer instead of following written rules.

**Why it exists:** Nobody can write an if-statement for every way people phrase a question.

**Analogy:** Recognizing a friend's handwriting: hard to write rules for, easy after enough examples.

**Gotchas:**
- It can be confidently wrong: design for that, and measure it.
- Calls are slow and cost money compared with ordinary code.

**Standard or tool:** AI tab. Tools, model access and evaluation.
