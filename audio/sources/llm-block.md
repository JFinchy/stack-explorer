# LLMs: 2. Thinking: the transformer

> Audio id: `llm-block`. Save the NotebookLM audio as `audio/llm-block.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on these steps turn the numbers into one new token. Then it all runs again for the next.

## 2. Thinking: the transformer

These steps turn the numbers into one new token. Then it all runs again for the next.

**Interactive widget: Attention: who is each word looking at?.** Choose a word and a head. Thicker arcs mean more attention. The matching scores are made up to show the idea; the arithmetic that turns them into percentages is the real one.

**Interactive widget: Picking the next token.** The model has scored what could follow “The cat sat on the”. Turn the dials, then draw a few times.

### Token to vector (embedding) (Embedding)

Each token id is swapped for a long list of numbers, its vector. Tokens used in similar ways end up with similar vectors.

**Why it exists:** An id such as 481 means nothing by itself. A position among thousands of directions can carry meaning.

**Analogy:** Map coordinates: the numbers look dull, but near means related.

**Gotchas:**
- At this point "bank" has the same vector in "river bank" and "bank loan". Attention sorts that out next.
- These are not the sentence embeddings used for search, though the idea is the same.

**Standard or tool:** Embedding matrix. Learned during training like every other weight.

### Word order (position) (Position)

Information about where each token stands is mixed in, so the model can tell "dog bites man" from "man bites dog".

**Why it exists:** Attention compares all tokens at once and would otherwise treat the text as an unordered bag of words.

**Analogy:** Page numbers on loose sheets.

**Gotchas:**
- A model pushed past the length it was trained on gets unreliable, even if the software allows it.
- Information in the middle of a very long context is often used less well than the start and the end.

**Standard or tool:** RoPE (rotary position embedding). Used by most open models today.

### Attention

Each token looks back at the earlier ones, decides which matter to it, and takes in some of their information. This is how "it" finds out what it refers to.

**Why it exists:** The meaning of a word depends on the words around it, sometimes far away.

**Analogy:** A meeting where you ask one question and listen mostly to the people whose name badge fits it.

**Gotchas:**
- Every token compares itself with every earlier one, so twice the text means about four times the comparisons.
- High attention weight does not prove that a word caused the answer. Treat attention pictures as a hint.

**Standard or tool:** Scaled dot-product attention. From "Attention Is All You Need" (2017), the paper that introduced the transformer.

### Many heads

Attention runs many times side by side. Each copy, called a head, can learn to look for something different.

**Why it exists:** One token may need its subject, the previous word and the matching bracket all at once.

**Analogy:** Several detectives reading the same page, each after a different clue.

**Gotchas:**
- Nobody assigns jobs to heads. Some turn out to be readable ("previous token"), most do not.
- Many models let heads share keys and values to save memory (grouped-query attention).

**Standard or tool:** Multi-head attention. Large models use dozens of heads or more per layer, often with 64 to 128 numbers each.

### Feed-forward network (Feed-forward)

After looking around, each token is processed on its own by a small network. A lot of what the model knows appears to be stored here.

**Why it exists:** Attention moves information between tokens. Something still has to work on it.

**Analogy:** After the meeting, everyone goes back to their desk and thinks it over.

**Gotchas:**
- In the classic design about two thirds of each layer's weights are here.
- Facts are spread over many weights, so you cannot open the model and correct one line.

**Standard or tool:** MLP block; mixture of experts. MoE models keep many of these and use only a few per token.

### Add and normalize (Add + norm)

Each step adds its result to what was already there instead of replacing it, and keeps the numbers in a sensible range.

**Why it exists:** Without this, a signal passing through dozens of layers fades out or blows up, and deep models could not be trained.

**Analogy:** Notes in the margin: each reader adds to the page, and nobody rewrites it.

**Gotchas:**
- Numbers that grow too large turn into NaN (not a number), and then every output is broken.
- Because every layer writes to the same vector, researchers can read part-finished guesses between layers.

**Standard or tool:** Residual connections, LayerNorm, RMSNorm. The running vector is called the residual stream.

### Layers on layers (Layers)

The same kind of layer is repeated dozens of times, each with its own weights. Each one refines the vectors a little more.

**Why it exists:** Early layers tend to handle spelling and grammar. Later ones can build on that to handle meaning.

**Analogy:** An essay going through many rounds of editing.

**Gotchas:**
- Each new token has to pass through every layer, and they are made one after another. That is why output is slower and costs more than input.
- The number of steps per token is fixed. Writing out its reasoning gives a model more steps, which is why thinking first helps.

**Standard or tool:** Transformer decoder. Claude, GPT, Gemini and Llama all build on the transformer. Makers of closed models do not publish sizes.

### A score for every token (Scores)

The last vector is compared with every entry in the vocabulary. Each gets a score, and the scores become percentages.

**Why it exists:** The model never decides on a sentence. It says how likely each possible next piece is.

**Analogy:** A weather forecast for the next word: 53% mat, 24% floor.

**Gotchas:**
- A high percentage means "likely text", not "true".
- Some APIs can return these numbers (logprobs), which helps you spot shaky answers.

**Standard or tool:** Logits and softmax. The only output of a language model. Everything else is built around it.

### Picking one (sampling) (Sampling)

One token is drawn using those percentages, added to the text, and the whole thing runs again for the next token.

**Why it exists:** Always taking the top token makes dull, repetitive text. A little chance makes it natural.

**Analogy:** A loaded die: the favourite usually wins, but not every time.

**Gotchas:**
- Temperature 0 does not guarantee identical replies: batching and rounding on GPUs still vary.
- Some newer models reject these settings with a 400 error. Check your model's page.
- An early odd pick is never taken back. The model carries on from it.

**Standard or tool:** Temperature, top-p, top-k. This is why you run an eval several times.
