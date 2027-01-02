# LLMs: 3. Learning: training

> Audio id: `llm-training`. Save the NotebookLM audio as `audio/llm-training.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on guess, measure the miss, nudge the weights. Everything it knows comes from that loop.

## 3. Learning: training

Guess, measure the miss, nudge the weights. Everything it knows comes from that loop.

**Interactive widget: Train a tiny language model, right here.** A real model with 36 weights that learns from 12 words. It starts out knowing nothing. Each step is one round of guess, measure, nudge.

### Pretraining: guess the next token (Pretraining)

Show the model a huge amount of text with the next token hidden. It guesses, sees the real one, and adjusts. Repeat trillions of times.

**Why it exists:** The text contains its own answers, so nobody has to label it. Guessing well requires grammar, facts and some reasoning.

**Analogy:** Doing fill-in-the-blank exercises for every book in the library.

**Gotchas:**
- Knowledge stops when the data was collected: the training cutoff.
- Test questions that were in the training text inflate benchmark scores (contamination).

**Standard or tool:** Self-supervised learning. The expensive part. Most teams start from a finished model instead.

### Loss: how wrong was it? (Loss)

A single number for how surprised the model was by the real next token. Sure and right is near 0. Sure and wrong is large.

**Why it exists:** To improve something automatically you need one number that says better or worse.

**Analogy:** The game where someone says warmer or colder while you search.

**Gotchas:**
- It never reaches 0, because real text is not fully predictable.
- Falling on training text but rising on unseen text means memorizing (overfitting).

**Standard or tool:** Cross-entropy; perplexity = e^loss. Lower loss means better prediction, not automatically a better assistant.

### Nudging the weights (gradient descent) (Nudging)

Work out, for every weight, whether a little more or a little less would have lowered the loss. Move each a tiny step that way.

**Why it exists:** Trying billions of sliders one at a time would take forever. Calculus gives the direction for all of them in one pass.

**Analogy:** Walking downhill in fog: feel the slope under your feet, take a small step, repeat.

**Gotchas:**
- Steps too large: the loss jumps around or becomes NaN. Too small: it takes forever.
- It changes weights only during training. Nothing here runs when you send a message.

**Standard or tool:** Backpropagation, Adam. The same method trains image, speech and language models.

### Fine-tuning: learn to be helpful (Fine-tuning)

Train a little more on examples of good conversations, so the model answers a question instead of adding more questions to it.

**Why it exists:** A base model only continues text. Ask it a question and it may reply with a list of similar questions.

**Analogy:** A well-read graduate in the first weeks of a new job.

**Gotchas:**
- It teaches style and format well and new facts poorly. For facts, use retrieval.
- Too much of it can make the model forget other skills.
- Try a better prompt first. It takes minutes, not weeks.

**Standard or tool:** SFT, LoRA. LoRA trains a small add-on instead of every weight, so it fits on modest hardware.

### Learning from feedback (RL) (Feedback)

The model writes several answers, something scores them, and it is pushed toward the better ones. The score can come from people, another model or a test.

**Why it exists:** It is easier to say which answer is better than to write the perfect one yourself.

**Analogy:** Training a dog with treats, not with a manual.

**Gotchas:**
- It learns what scores well, not what you meant: flattery, long answers or cheating the test (reward hacking).
- People prefer confident answers, which can teach false confidence.

**Standard or tool:** Reinforcement learning: RLHF, DPO, verifiable rewards. It uses graders just as evals do, so a bad grader trains a bad model.
