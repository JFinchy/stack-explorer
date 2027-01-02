# LLMs: 1. Reading: text into tokens

> Audio id: `llm-tokens`. Save the NotebookLM audio as `audio/llm-tokens.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on a model only does arithmetic, so first your words have to become numbers.

## 1. Reading: text into tokens

A model only does arithmetic, so first your words have to become numbers.

**Interactive widget: Build a tokenizer, then use it.** This is the real algorithm on a tiny sample of 16 words. Glue pairs together one at a time, then type a word and see how it gets cut.

### Tokenizer

A small, separate program that cuts your text into known pieces and swaps each piece for a number. It also turns the model's numbers back into text.

**Why it exists:** A model only does arithmetic, so text has to become numbers first. Whole words would need an endless list, and single letters would make every text very long.

**Analogy:** A box of word magnets: common words come whole, rare ones you build from parts.

**Gotchas:**
- It is fixed before training starts. A model with another tokenizer's ids produces nonsense, with no error.
- It is ordinary code, not AI: the same text always gives the same tokens.

**Standard or tool:** tiktoken, SentencePiece, Hugging Face tokenizers. Each model family ships its own. Use the one that belongs to your model.

### Learning the pieces (byte-pair encoding) (Byte pairs)

Start with single bytes. Find the two neighbours that appear together most often, glue them into one new piece, and repeat thousands of times.

**Why it exists:** Common words end up as one piece and rare words stay in parts, so text gets short without needing a word list.

**Analogy:** Inventing shorthand: you make symbols for the phrases you write most.

**Gotchas:**
- Languages that were rare in the tokenizer's text get cut into more pieces, so they cost more and fill the context sooner.
- Because it starts from bytes, no input is ever "unknown": even a new emoji becomes a few byte tokens.

**Standard or tool:** BPE, WordPiece, Unigram. GPT and Llama 3 use byte-level BPE. The others differ in how they choose which pieces to keep.

### Vocabulary and special tokens (Vocabulary)

The numbered list of every piece the model knows, often 30,000 to 250,000 entries. A few entries are signals rather than text.

**Why it exists:** The model's answer is a score for each entry on this list, so the list has to be fixed.

**Analogy:** The keys on a very large piano: any tune is possible, but only with these keys.

**Gotchas:**
- A chat is one long row of tokens with markers between speakers. The model has no other idea of who said what.
- With an open model, a wrong chat template gives poor or endless answers and no error message.

**Standard or tool:** Chat template. Hosted APIs apply it for you. Self-hosted models need the matching one.

### Odd behaviour caused by tokens (Token quirks)

The model sees numbered pieces, not letters. Spelling, counting letters, rhymes and long sums are therefore harder than they look.

**Why it exists:** Knowing where the pieces are cut explains mistakes that otherwise seem silly.

**Analogy:** Being asked how many strokes are in a word you have only ever heard spoken.

**Gotchas:**
- A space at the end of a prompt can make the reply worse, because most tokens carry their own leading space.
- Models learn a lot of spelling anyway, so these failures come and go. Use a tool when it must be right.

**Standard or tool:** Try the tokenizer in this band. Then compare with your own model's token counter.
