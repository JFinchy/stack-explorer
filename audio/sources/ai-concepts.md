# AI: What goes into a request

> Audio id: `ai-concepts`. Save the NotebookLM audio as `audio/ai-concepts.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on a model only knows its training and what you send it. These are the pieces that decide what it sees and what it can do.

## What goes into a request

A model only knows its training and what you send it. These are the pieces that decide what it sees and what it can do.

### Context window

Everything the model can see for one reply: your instructions, the conversation, files and tool results. It has a size limit.

**Why it exists:** The model does not remember between calls. The app sends the history again every time, so what you include decides quality and cost.

**Analogy:** A desk: only what is on it can be used, and a crowded desk hides the important page.

**Gotchas:**
- Going over the limit returns a 400 error, or the app silently summarizes old turns and loses detail.
- More context is not better: irrelevant text lowers answer quality.

**Standard or tool:** Measured in tokens. Sizes differ per model; check the model's page rather than memorizing them.

### Prompt

The instructions you give. Good ones say what you want, why, what done looks like and what to leave alone.

**Why it exists:** The model fills every gap with a guess. A clear brief removes guesses.

**Analogy:** A work order: a new hire could follow a good one without asking you ten questions.

**Gotchas:**
- Shouting (IMPORTANT, NEVER) tends to make newer models overreact. Explain the reason instead.
- An example pulls the output strongly toward it. Give several varied ones or describe the property you want.

**Standard or tool:** System prompt and user prompt. The system prompt sets standing rules; user turns carry the task.

### Tokens

Models read and write small pieces of text called tokens, often parts of words. Limits, speed and price are counted in them.

**Why it exists:** A fixed vocabulary of pieces lets a model handle any text, including code and new words.

**Analogy:** Syllables: words break into a smaller set of reusable sounds.

**Gotchas:**
- Count with the provider's token counting endpoint; another model's tokenizer gives wrong numbers.
- A reply cut off mid-sentence usually hit the max output tokens setting (stop reason max_tokens).

**Standard or tool:** Tokenizer (differs per model family). Non-English text and dense code use more tokens per character.

### Project instructions and skills (Instructions)

Files in your repository that tell an agent how this project works, loaded into the context so you don't repeat yourself.

**Why it exists:** Every new session starts blank. Written rules carry conventions, commands and past mistakes forward.

**Analogy:** The onboarding note you would hand a new teammate on day one.

**Gotchas:**
- Long instruction files are partly ignored and always paid for. Keep them short and link out.
- An instruction is advice, not enforcement. Use permissions or hooks for things that must never happen.

**Standard or tool:** AGENTS.md, CLAUDE.md, Agent Skills (SKILL.md). Instruction files load every time; skills load only when relevant.

### Prompt caching (Prompt cache)

When the start of your request is the same as last time, the provider can reuse its work on it, which is much cheaper and faster.

**Why it exists:** Agents resend a long, unchanging prefix on every step. Paying full price each time would dominate the bill.

**Analogy:** A chef who preps the base sauce once and only finishes each plate to order.

**Gotchas:**
- It is a prefix match: a timestamp or reordered tool list near the top invalidates everything after it.
- Zero cache-read tokens in the usage report on repeated calls means something in the prefix keeps changing.

**Standard or tool:** Provider prompt caching. Some are automatic, some need you to mark cache points; lifetimes are short.

### Tool use

You describe functions the model may ask for. It replies with a request to call one; your program runs it and sends back the result.

**Why it exists:** A model alone can only produce text. Tools let it look things up and change things, with your code staying in control.

**Analogy:** A dispatcher who says which van to send, while someone else actually drives it.

**Gotchas:**
- The model never runs anything itself. Validate the input before your code acts on it.
- Return errors as results with a clear message so the model can correct itself; do not drop the call.

**Standard or tool:** Function calling / tool use. Each provider's field names differ; the loop is the same.

### MCP

Model Context Protocol (MCP) is an open standard for connecting AI apps to tools and data. Write a server once and many apps can use it.

**Why it exists:** Without a standard, every app needs its own integration for every service.

**Analogy:** A USB port: one plug shape, many devices.

**Gotchas:**
- A server's tool descriptions and results enter the context: only add servers you trust.
- A 401 usually means the server wants you to sign in (OAuth) again.
- Many connected tools use up context before you ask anything.

**Standard or tool:** modelcontextprotocol.io. Local servers talk over stdio, remote ones over HTTP.

### Permissions

Rules about which actions an agent may take on its own, and a walled-off space that limits damage if it gets one wrong.

**Why it exists:** Approving every step is tiring and approving nothing is dangerous. Limits let safe work run freely.

**Analogy:** A workshop where the hand tools are out, and the chainsaw needs a key.

**Gotchas:**
- Command pattern rules are easy to get around with scripts. A sandbox is the stronger boundary.
- A blocked action surfaces as permission denied; the agent should report it, not route around it.

**Standard or tool:** Harness permission modes, containers, VMs. Least privilege, the same rule as for people and services.

### Retrieval (RAG) (RAG)

Look up the relevant pieces of your own documents first, and put them in the request so the model answers from them.

**Why it exists:** The model was not trained on your private or latest data, and everything will not fit in the context window.

**Analogy:** An open-book exam: find the right page, then answer.

**Gotchas:**
- Most bad answers come from retrieving the wrong chunks, so measure retrieval separately.
- Filter by the user's permissions before retrieval, or the model can leak documents they may not see.

**Standard or tool:** Retrieval-augmented generation. Search can be keyword, vector, or both (hybrid).

### Embeddings

Turning text into a list of numbers so that things with similar meaning sit close together and can be found by distance.

**Why it exists:** Keyword search misses "cancel my plan" when the document says "end your subscription".

**Analogy:** Shelving books by topic, so neighbours are related even with different titles.

**Gotchas:**
- Vectors from different embedding models are not comparable: changing models means re-indexing everything.
- Exact ids and error codes are often found better by keyword search.
- A vector database stores these and finds the nearest ones: that is semantic search. Re-embed text when it changes.

**Standard or tool:** pgvector, OpenSearch k-NN, dedicated vector databases. Start with the database you already run.

### Keyword search (BM25) (BM25)

Classic search that ranks documents by the words they share with your query, giving rare words more weight.

**Why it exists:** Error codes, names and product numbers need exact matches, which meaning-based search can blur.

**Analogy:** A book's index: the unusual term takes you straight to the page.

**Gotchas:**
- It misses synonyms: "won't drain" does not match "water stays inside".
- Many good systems run keyword and vector search together (hybrid search) and merge the results.

**Standard or tool:** Elasticsearch, OpenSearch, Postgres full-text. BM25 needs no trained model.

### Query rewriting (Rewriting)

Turn what the user typed into a better search: fill in what "it" means, fix spelling, add equivalent words.

**Why it exists:** Follow-up questions rarely contain the words the documents use.

**Analogy:** A librarian asking "do you mean the 2024 edition?" before going to the shelves.

**Gotchas:**
- A rewrite that invents a detail ("damaged shoes") retrieves the wrong policy.
- It adds a model call, so it adds delay and cost.

**Standard or tool:** Query expansion / reformulation. Judge it by whether retrieval metrics improve.
