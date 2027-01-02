/* ai-llm.js: how a large language model works inside (tokens, transformer, training), plus the pictures for those
   bands and for evals. Arithmetic in the widgets is real; the small models and scores they use are made up. */
(function (C) {
  "use strict";

  function add(layer, id, o) {
    var n = {
      id: id, tab: layer === "ai-evals" ? "ai" : "llm", layer: layer, kind: o.kind || "pattern",
      name: o.name, short: o.short || o.name, icon: o.icon,
      plainEnglish: o.plain, whyItExists: o.why, analogy: o.like,
      connects: { from: o.from || [], to: o.to || [] },
      config: { format: "code", lang: o.lang || "text", title: o.title, value: o.code },
      gotchas: o.gotchas,
      standard: { name: o.std[0], note: o.std[1] }
    };
    // these seven are the route on the LLMs tab; everything else sits beside it
    if (["llm-tokenizer", "llm-embedding", "llm-attention", "llm-mlp", "llm-stack", "llm-logits", "llm-sampling"].indexOf(id) === -1) { n.inPath = false; n.pathNote = o.note; }
    var x = {}; x[id] = n; C.addNodes(x);
  }

  // ---------- tokens ----------
  add("llm-tokens", "llm-tokenizer", { kind: "component", name: "Tokenizer", icon: "✂️", note: "before and after the model",
    plain: "A small, separate program that cuts your text into known pieces and swaps each piece for a number. It also turns the model's numbers back into text.",
    why: "A model only does arithmetic, so text has to become numbers first. Whole words would need an endless list, and single letters would make every text very long.",
    like: "A box of word magnets: common words come whole, rare ones you build from parts.",
    from: ["ai-tokens", "llm-bpe"], to: ["llm-vocab", "llm-embedding"],
    title: "There and back (made-up ids)", code: "text      \"unbelievable!\"\npieces    [\"un\", \"believ\", \"able\", \"!\"]\nids       [403, 18291, 481, 0]\n             -> model ->\nids       [1639, 481]\npieces    [\" you\", \"able\"]",
    gotchas: ["It is fixed before training starts. A model with another tokenizer's ids produces nonsense, with no error.", "It is ordinary code, not AI: the same text always gives the same tokens."],
    std: ["tiktoken, SentencePiece, Hugging Face tokenizers", "Each model family ships its own. Use the one that belongs to your model."] });

  add("llm-tokens", "llm-bpe", { name: "Learning the pieces (byte-pair encoding)", short: "Byte pairs", icon: "🧩", note: "done once, before training",
    plain: "Start with single bytes. Find the two neighbours that appear together most often, glue them into one new piece, and repeat thousands of times.",
    why: "Common words end up as one piece and rare words stay in parts, so text gets short without needing a word list.",
    like: "Inventing shorthand: you make symbols for the phrases you write most.",
    to: ["llm-tokenizer", "llm-vocab"],
    title: "The whole algorithm", lang: "python", code: "pieces = list(text.encode(\"utf-8\"))      # bytes, 0-255\nfor new_id in range(256, vocab_size):\n    pair = most_common_neighbours(pieces)\n    pieces = glue(pieces, pair, new_id)\n    merges.append((pair, new_id))        # order matters\n\n# To tokenize new text: apply the merges in the same order",
    gotchas: ["Languages that were rare in the tokenizer's text get cut into more pieces, so they cost more and fill the context sooner.", "Because it starts from bytes, no input is ever \"unknown\": even a new emoji becomes a few byte tokens."],
    std: ["BPE, WordPiece, Unigram", "GPT and Llama 3 use byte-level BPE. The others differ in how they choose which pieces to keep."] });

  add("llm-tokens", "llm-vocab", { name: "Vocabulary and special tokens", short: "Vocabulary", icon: "📇", note: "a fixed list of pieces",
    plain: "The numbered list of every piece the model knows, often 30,000 to 250,000 entries. A few entries are signals rather than text.",
    why: "The model's answer is a score for each entry on this list, so the list has to be fixed.",
    like: "The keys on a very large piano: any tune is possible, but only with these keys.",
    from: ["llm-bpe"], to: ["llm-logits", "llm-embedding"],
    title: "A chat, as the model sees it (simplified)", code: "<start>\n<user>      What is DNS?      <end_of_turn>\n<assistant> ...model writes from here...\n\nEverything in < > is a single special token.\nWhen the model picks <end_of_turn>, the reply is over.",
    gotchas: ["A chat is one long row of tokens with markers between speakers. The model has no other idea of who said what.", "With an open model, a wrong chat template gives poor or endless answers and no error message."],
    std: ["Chat template", "Hosted APIs apply it for you. Self-hosted models need the matching one."] });

  add("llm-tokens", "llm-token-quirks", { name: "Odd behaviour caused by tokens", short: "Token quirks", icon: "🍓", note: "why some easy things are hard",
    plain: "The model sees numbered pieces, not letters. Spelling, counting letters, rhymes and long sums are therefore harder than they look.",
    why: "Knowing where the pieces are cut explains mistakes that otherwise seem silly.",
    like: "Being asked how many strokes are in a word you have only ever heard spoken.",
    from: ["llm-tokenizer"], to: ["llm-hallucination"],
    title: "Same meaning, different tokens", code: "\"hello\"   \" hello\"   \"Hello\"   -> three different ids\n\"strawberry\"  may arrive as two or three pieces:\n              the r's are hidden inside them\n\"1234567\"     may be cut as 123|456|7\n\nFix: have it write the letters out, or use code.",
    gotchas: ["A space at the end of a prompt can make the reply worse, because most tokens carry their own leading space.", "Models learn a lot of spelling anyway, so these failures come and go. Use a tool when it must be right."],
    std: ["Try the tokenizer in this band", "Then compare with your own model's token counter."] });

  // ---------- transformer ----------
  add("llm-block", "llm-embedding", { name: "Token to vector (embedding)", short: "Embedding", icon: "📍", note: "step 1: look up",
    plain: "Each token id is swapped for a long list of numbers, its vector. Tokens used in similar ways end up with similar vectors.",
    why: "An id such as 481 means nothing by itself. A position among thousands of directions can carry meaning.",
    like: "Map coordinates: the numbers look dull, but near means related.",
    from: ["llm-tokenizer"], to: ["llm-position", "llm-attention"],
    title: "It is one table lookup", lang: "python", code: "table = weights[\"embedding\"]   # one row per token\nvectors = table[token_ids]     # pick those rows\n\n# GPT-2 small: 50,257 rows x 768 numbers = 38.6 million weights",
    gotchas: ["At this point \"bank\" has the same vector in \"river bank\" and \"bank loan\". Attention sorts that out next.", "These are not the sentence embeddings used for search, though the idea is the same."],
    std: ["Embedding matrix", "Learned during training like every other weight."] });

  add("llm-block", "llm-position", { name: "Word order (position)", short: "Position", icon: "🔢", note: "step 2: mark the order",
    plain: "Information about where each token stands is mixed in, so the model can tell \"dog bites man\" from \"man bites dog\".",
    why: "Attention compares all tokens at once and would otherwise treat the text as an unordered bag of words.",
    like: "Page numbers on loose sheets.",
    from: ["llm-embedding"], to: ["llm-attention"],
    title: "Two ways to do it", code: "GPT-2     add a learned vector for position 0, 1, 2...\nRoPE      rotate queries and keys by an angle that\n          depends on position, so what counts is\n          how far apart two tokens are",
    gotchas: ["A model pushed past the length it was trained on gets unreliable, even if the software allows it.", "Information in the middle of a very long context is often used less well than the start and the end."],
    std: ["RoPE (rotary position embedding)", "Used by most open models today."] });

  add("llm-block", "llm-attention", { name: "Attention", icon: "👀", note: "step 3: look at other tokens",
    plain: "Each token looks back at the earlier ones, decides which matter to it, and takes in some of their information. This is how \"it\" finds out what it refers to.",
    why: "The meaning of a word depends on the words around it, sometimes far away.",
    like: "A meeting where you ask one question and listen mostly to the people whose name badge fits it.",
    from: ["llm-embedding", "llm-position"], to: ["llm-heads", "llm-mlp", "inf-kv-cache"],
    title: "Query, key, value", lang: "python", code: "Q = x @ Wq    # what am I looking for?\nK = x @ Wk    # what do I offer?\nV = x @ Wv    # what will I hand over?\n\nscores  = Q @ K.T / sqrt(d)     # how well do they match?\nscores[later_tokens] = -inf     # no peeking ahead\nweights = softmax(scores)       # each row adds up to 1\nout     = weights @ V           # a weighted mix",
    gotchas: ["Every token compares itself with every earlier one, so twice the text means about four times the comparisons.", "High attention weight does not prove that a word caused the answer. Treat attention pictures as a hint."],
    std: ["Scaled dot-product attention", "From \"Attention Is All You Need\" (2017), the paper that introduced the transformer."] });

  add("llm-block", "llm-heads", { name: "Many heads", icon: "🐙", note: "several looks at once",
    plain: "Attention runs many times side by side. Each copy, called a head, can learn to look for something different.",
    why: "One token may need its subject, the previous word and the matching bracket all at once.",
    like: "Several detectives reading the same page, each after a different clue.",
    from: ["llm-attention"], to: ["llm-mlp"],
    title: "Splitting the work", code: "vector of 768 numbers, 12 heads\n-> each head works with 64 numbers\n-> 12 results are joined back to 768\n-> one more matrix mixes them together",
    gotchas: ["Nobody assigns jobs to heads. Some turn out to be readable (\"previous token\"), most do not.", "Many models let heads share keys and values to save memory (grouped-query attention)."],
    std: ["Multi-head attention", "Large models use dozens of heads or more per layer, often with 64 to 128 numbers each."] });

  add("llm-block", "llm-mlp", { name: "Feed-forward network", short: "Feed-forward", icon: "🏭", note: "step 4: think alone",
    plain: "After looking around, each token is processed on its own by a small network. A lot of what the model knows appears to be stored here.",
    why: "Attention moves information between tokens. Something still has to work on it.",
    like: "After the meeting, everyone goes back to their desk and thinks it over.",
    from: ["llm-attention", "llm-heads"], to: ["llm-residual", "inf-moe"],
    title: "Widen, bend, narrow", lang: "python", code: "def feed_forward(x):          # x: 768 numbers\n    h = x @ W_up              # widen to 3,072\n    h = gelu(h)               # bend: keep some, mute others\n    return h @ W_down         # back to 768",
    gotchas: ["In the classic design about two thirds of each layer's weights are here.", "Facts are spread over many weights, so you cannot open the model and correct one line."],
    std: ["MLP block; mixture of experts", "MoE models keep many of these and use only a few per token."] });

  add("llm-block", "llm-residual", { name: "Add and normalize", short: "Add + norm", icon: "➕", note: "around every step",
    plain: "Each step adds its result to what was already there instead of replacing it, and keeps the numbers in a sensible range.",
    why: "Without this, a signal passing through dozens of layers fades out or blows up, and deep models could not be trained.",
    like: "Notes in the margin: each reader adds to the page, and nobody rewrites it.",
    from: ["llm-attention", "llm-mlp"], to: ["llm-stack"],
    title: "One whole layer", lang: "python", code: "def layer(x):\n    x = x + attention(norm(x))\n    x = x + feed_forward(norm(x))\n    return x",
    gotchas: ["Numbers that grow too large turn into NaN (not a number), and then every output is broken.", "Because every layer writes to the same vector, researchers can read part-finished guesses between layers."],
    std: ["Residual connections, LayerNorm, RMSNorm", "The running vector is called the residual stream."] });

  add("llm-block", "llm-stack", { name: "Layers on layers", short: "Layers", icon: "🥞", note: "repeat steps 3 and 4",
    plain: "The same kind of layer is repeated dozens of times, each with its own weights. Each one refines the vectors a little more.",
    why: "Early layers tend to handle spelling and grammar. Later ones can build on that to handle meaning.",
    like: "An essay going through many rounds of editing.",
    from: ["llm-residual"], to: ["llm-logits"],
    title: "Two published models", code: "               GPT-2 small    Llama 3.1 405B\nlayers         12             126\nvector size    768            16,384\nheads          12             128\nvocabulary     50,257         128,256\nweights        124 million    405 billion",
    gotchas: ["Each new token has to pass through every layer, and they are made one after another. That is why output is slower and costs more than input.", "The number of steps per token is fixed. Writing out its reasoning gives a model more steps, which is why thinking first helps."],
    std: ["Transformer decoder", "Claude, GPT, Gemini and Llama all build on the transformer. Makers of closed models do not publish sizes."] });

  add("llm-block", "llm-logits", { name: "A score for every token", short: "Scores", icon: "📊", note: "step 5: score the list",
    plain: "The last vector is compared with every entry in the vocabulary. Each gets a score, and the scores become percentages.",
    why: "The model never decides on a sentence. It says how likely each possible next piece is.",
    like: "A weather forecast for the next word: 53% mat, 24% floor.",
    from: ["llm-stack", "llm-vocab"], to: ["llm-sampling", "llm-loss"],
    title: "Scores to percentages (softmax)", lang: "python", code: "logits = last_vector @ unembedding      # one per token\nprobs  = exp(logits) / sum(exp(logits))\n\n# \" mat\" 5.0 -> 0.53    \" floor\" 4.2 -> 0.24",
    gotchas: ["A high percentage means \"likely text\", not \"true\".", "Some APIs can return these numbers (logprobs), which helps you spot shaky answers."],
    std: ["Logits and softmax", "The only output of a language model. Everything else is built around it."] });

  add("llm-block", "llm-sampling", { name: "Picking one (sampling)", short: "Sampling", icon: "🎲", note: "step 6: choose, then repeat",
    plain: "One token is drawn using those percentages, added to the text, and the whole thing runs again for the next token.",
    why: "Always taking the top token makes dull, repetitive text. A little chance makes it natural.",
    like: "A loaded die: the favourite usually wins, but not every time.",
    from: ["llm-logits"], to: ["llm-tokenizer", "inf-prefill-decode"],
    title: "The dials", code: "temperature  0    always the top token\n             low  safer, more repetitive\n             high more varied, more mistakes\ntop_p 0.9    only draw from the smallest set of\n             tokens that adds up to 90%",
    gotchas: ["Temperature 0 does not guarantee identical replies: batching and rounding on GPUs still vary.", "Some newer models reject these settings with a 400 error. Check your model's page.", "An early odd pick is never taken back. The model carries on from it."],
    std: ["Temperature, top-p, top-k", "This is why you run an eval several times."] });

  add("llm-rail", "llm-weights", { kind: "component", name: "Weights (parameters)", short: "Weights", icon: "🎛️", note: "what the model is",
    plain: "The billions of numbers in all those tables. They are the model. Everything it learned is in them, and they do not change while you chat.",
    why: "The code around them is a few hundred lines and much the same for everyone. The numbers make one model better than another.",
    like: "A mixing desk with billions of sliders, set during training and then taped down.",
    from: ["llm-backprop"], to: ["inf-quantization", "ai-model"],
    title: "How big is that?", code: "8 billion weights x 2 bytes   =  16 GB\n70 billion        x 2 bytes   = 140 GB\n405 billion       x 2 bytes   = 810 GB\n\nA laptop has 16-32 GB of memory in total.",
    gotchas: ["Telling a model something in a chat does not teach it. It is only in the context, and gone next time.", "\"Open weights\" means you can download the numbers, not that you can see the training data."],
    std: ["safetensors, GGUF files", "More weights usually help, but data and training matter as much."] });

  // ---------- training ----------
  add("llm-training", "llm-pretraining", { name: "Pretraining: guess the next token", short: "Pretraining", icon: "📚", note: "months, on thousands of GPUs",
    plain: "Show the model a huge amount of text with the next token hidden. It guesses, sees the real one, and adjusts. Repeat trillions of times.",
    why: "The text contains its own answers, so nobody has to label it. Guessing well requires grammar, facts and some reasoning.",
    like: "Doing fill-in-the-blank exercises for every book in the library.",
    from: ["ai-data-curation"], to: ["llm-loss", "llm-finetune"],
    title: "One published example", code: "Llama 3.1 405B\ntraining text    more than 15 trillion tokens\nhardware         more than 16,000 H100 GPUs\ncompute          about 31 million GPU hours\n\nResult: a base model. It continues text,\nit does not yet answer questions.",
    gotchas: ["Knowledge stops when the data was collected: the training cutoff.", "Test questions that were in the training text inflate benchmark scores (contamination)."],
    std: ["Self-supervised learning", "The expensive part. Most teams start from a finished model instead."] });

  add("llm-training", "llm-loss", { name: "Loss: how wrong was it?", short: "Loss", icon: "🎯", note: "one number to push down",
    plain: "A single number for how surprised the model was by the real next token. Sure and right is near 0. Sure and wrong is large.",
    why: "To improve something automatically you need one number that says better or worse.",
    like: "The game where someone says warmer or colder while you search.",
    from: ["llm-logits", "llm-pretraining"], to: ["llm-backprop"],
    title: "Loss = -ln(chance given to the real token)", code: "gave it 90%    loss 0.11\ngave it 50%    loss 0.69\ngave it 10%    loss 2.30\ngave it  1%    loss 4.61\n\npure guessing over 50,257 tokens: 10.8",
    gotchas: ["It never reaches 0, because real text is not fully predictable.", "Falling on training text but rising on unseen text means memorizing (overfitting)."],
    std: ["Cross-entropy; perplexity = e^loss", "Lower loss means better prediction, not automatically a better assistant."] });

  add("llm-training", "llm-backprop", { name: "Nudging the weights (gradient descent)", short: "Nudging", icon: "⛰️", note: "the actual learning",
    plain: "Work out, for every weight, whether a little more or a little less would have lowered the loss. Move each a tiny step that way.",
    why: "Trying billions of sliders one at a time would take forever. Calculus gives the direction for all of them in one pass.",
    like: "Walking downhill in fog: feel the slope under your feet, take a small step, repeat.",
    from: ["llm-loss"], to: ["llm-weights"],
    title: "The training loop", lang: "python", code: "for batch in data:\n    guess = model(batch.text)\n    loss  = how_wrong(guess, batch.next_token)\n    loss.backward()        # slope for every weight\n    optimizer.step()       # weight -= rate * slope (roughly)\n    optimizer.zero_grad()",
    gotchas: ["Steps too large: the loss jumps around or becomes NaN. Too small: it takes forever.", "It changes weights only during training. Nothing here runs when you send a message."],
    std: ["Backpropagation, Adam", "The same method trains image, speech and language models."] });

  add("llm-training", "llm-finetune", { name: "Fine-tuning: learn to be helpful", short: "Fine-tuning", icon: "🎓", note: "after pretraining",
    plain: "Train a little more on examples of good conversations, so the model answers a question instead of adding more questions to it.",
    why: "A base model only continues text. Ask it a question and it may reply with a list of similar questions.",
    like: "A well-read graduate in the first weeks of a new job.",
    from: ["llm-pretraining"], to: ["llm-rl"],
    title: "One training example", lang: "json", code: "{\"messages\": [\n  {\"role\": \"user\", \"content\": \"What is DNS?\"},\n  {\"role\": \"assistant\", \"content\": \"It turns names into addresses.\"}\n]}",
    gotchas: ["It teaches style and format well and new facts poorly. For facts, use retrieval.", "Too much of it can make the model forget other skills.", "Try a better prompt first. It takes minutes, not weeks."],
    std: ["SFT, LoRA", "LoRA trains a small add-on instead of every weight, so it fits on modest hardware."] });

  add("llm-training", "llm-rl", { name: "Learning from feedback (RL)", short: "Feedback", icon: "🏅", note: "after fine-tuning",
    plain: "The model writes several answers, something scores them, and it is pushed toward the better ones. The score can come from people, another model or a test.",
    why: "It is easier to say which answer is better than to write the perfect one yourself.",
    like: "Training a dog with treats, not with a manual.",
    from: ["llm-finetune"], to: ["llm-weights", "ai-model"],
    title: "Where the score comes from", code: "people        \"B is better than A\"        (RLHF)\na model       judged against principles  (RLAIF)\na checker     the tests pass, the sum is right\n\nThe last kind is a large part of how\nreasoning models learn to work step by step.",
    gotchas: ["It learns what scores well, not what you meant: flattery, long answers or cheating the test (reward hacking).", "People prefer confident answers, which can teach false confidence."],
    std: ["Reinforcement learning: RLHF, DPO, verifiable rewards", "It uses graders just as evals do, so a bad grader trains a bad model."] });

  add("llm-rail", "llm-hallucination", { name: "Why it makes things up", short: "Made-up facts", icon: "🌫️", note: "a result of how it learned",
    plain: "The model always produces likely-sounding text. When it lacks the fact, likely and true come apart, and nothing inside raises an alarm by default.",
    why: "It was trained to predict text, and much of its scoring rewarded a guess over saying \"I don't know\".",
    like: "A student who never leaves an exam question blank.",
    from: ["llm-sampling", "llm-pretraining"], to: ["ai-rag", "eval-evals"],
    title: "What lowers it", code: "give it the source text        retrieval, files\nlet it look things up          search, tools\nask for quotes from the source easy to check\nallow \"I don't know\"           say so in the prompt\nmeasure it                     evals with known answers",
    gotchas: ["Invented citations, links and package names look exactly as tidy as real ones. Attackers register the invented package names.", "Asking \"are you sure?\" often makes it change a correct answer too."],
    std: ["Grounding and factuality evals", "It can be reduced, not removed."] });

  // ---------- evals: how many examples ----------
  add("ai-evals", "eval-sample-size", { name: "How many examples are enough", short: "Sample size", icon: "📏", note: "how you measure it",
    plain: "A score from a few examples can move a lot by luck. More examples make it steadier, and small improvements need many.",
    why: "Otherwise you ship a change because of a lucky run, or drop a good one after an unlucky run.",
    like: "Tossing a coin ten times and getting seven heads does not make it a bad coin.",
    from: ["eval-dataset"], to: ["eval-regression", "eval-evals"],
    title: "95% range around an 80% score", code: "examples     range (about)\n50           67% to 89%\n100          71% to 87%\n400          76% to 84%\n1,600        78% to 82%\n\nFour times the examples, half the range.",
    gotchas: ["Comparing two versions on the same examples, case by case, needs far fewer than comparing two totals.", "Running one example ten times tells you about its luck, not about your users' variety. You need both."],
    std: ["Confidence interval, paired comparison", "Report the range next to every score."] });
})(window.CATALOG);

/* Pictures: tokenizer, transformer, training and evals. */
CATALOG.addTabDiagrams({
  "ai-tokenizer": {
    title: "From text to tokens and back",
    summary: "Counting common neighbours in training text builds a vocabulary once; your text is then cut into bytes, merged into known pieces and sent to the model as ids.",
    zones: [
      { label: "ONCE, BEFORE TRAINING", c0: 0, r0: 0, c1: 2, r1: 0, kind: "default" },
      { label: "EVERY MESSAGE", c0: 0, r0: 2, c1: 3, r1: 2, kind: "default" }
    ],
    nodes: [
      { id: "corpus", label: "Sample text", icon: "📚", col: 0, row: 0, role: "input", tag: "TEXT", sub: "billions of words", glyph: "pkg", node: "llm-bpe" },
      { id: "count", label: "Count neighbours", icon: "🧮", col: 1, row: 0, role: "backend", tag: "COUNT", sub: "which pair is top?", glyph: "rank", node: "llm-bpe" },
      { id: "merge", label: "Glue the top pair", icon: "🧩", col: 2, row: 0, role: "backend", tag: "MERGE", sub: "e + s becomes es", glyph: "code", node: "llm-bpe" },
      { id: "vocab", label: "Vocabulary", icon: "📇", col: 2, row: 1, role: "focal", tag: "LIST", sub: "piece = number", glyph: "db", node: "llm-vocab" },
      { id: "text", label: "Text", icon: "💬", col: 0, row: 2, role: "input", tag: "PEOPLE", sub: "yours, or the reply", glyph: "terminal", node: "ai-prompt" },
      { id: "bytes", label: "Bytes", icon: "🔢", col: 1, row: 2, role: "backend", tag: "UTF-8", sub: "0 to 255", glyph: "queue", node: "st-bits" },
      { id: "pieces", label: "Known pieces", icon: "✂️", col: 2, row: 2, role: "backend", tag: "MERGE", sub: "such as low, est", glyph: "scan", node: "llm-tokenizer" },
      { id: "ids", label: "Token ids", icon: "#️⃣", col: 3, row: 2, role: "store", tag: "NUMBERS", sub: "one per piece", glyph: "calc", node: "llm-tokenizer" },
      { id: "model", label: "The model", icon: "🧠", col: 4, row: 2, role: "external", tag: "LLM", sub: "only sees numbers", glyph: "bot", node: "ai-model" }
    ],
    flows: [
      { id: "learn", label: "1. Learn the pieces (once)", steps: [
        { from: "corpus", to: "count", tag: "AS BYTES", kind: "link", text: "Take a large sample of text and split it into single bytes." },
        { from: "count", to: "merge", tag: "TOP PAIR", kind: "default", text: "Count every pair of neighbours. Suppose e and s sit together most often." },
        { from: "merge", to: "vocab", tag: "NEW PIECE", kind: "accent", text: "Glue them into a new piece, es, give it the next free number and write down the rule." },
        { from: "merge", to: "count", tag: "COUNT AGAIN", kind: "async", text: "Count again with the new piece in place: es and t is now common, so est is next. Repeat thousands of times." }
      ] },
      { id: "encode", label: "2. Cut up your text", steps: [
        { from: "text", to: "bytes", tag: "UTF-8", kind: "link", text: "You type \"lowest\". It is turned into bytes, so any language or emoji works." },
        { from: "bytes", to: "pieces", tag: "START SMALL", kind: "default", text: "At first every byte is its own piece." },
        { from: "vocab", to: "pieces", tag: "RULES IN ORDER", kind: "accent", text: "The saved rules are applied in the order they were learned. \"lowest\" was never in the sample, yet it becomes low + est." },
        { from: "pieces", to: "ids", tag: "LOOK UP", kind: "default", text: "Each piece is replaced by its number." },
        { from: "ids", to: "model", tag: "INPUT", kind: "default", text: "The model receives a row of numbers. It never sees your letters." }
      ] },
      { id: "decode", label: "3. Turn the reply into text", steps: [
        { from: "model", to: "ids", tag: "NEXT ID", kind: "default", text: "The model picks one number at a time." },
        { from: "ids", to: "vocab", tag: "WHICH PIECE?", kind: "accent", text: "The number is looked up in the same list." },
        { from: "vocab", to: "text", tag: "ADD TO REPLY", kind: "link", text: "The piece is added to the reply. This is why answers appear in chunks as they stream." }
      ] }
    ]
  },

  "ai-transformer": {
    title: "Inside the transformer: how one token is made",
    summary: "Text becomes token ids and then vectors, passes through many layers of attention and feed-forward, and ends as a score for every token; one is picked and the loop repeats.",
    zones: [{ label: "ONE LAYER, REPEATED 12-126X", c0: 3, r0: 0, c1: 3, r1: 1, kind: "tx" }],
    nodes: [
      { id: "text", label: "Your text", icon: "💬", col: 0, row: 0, role: "input", tag: "INPUT", sub: "The cat sat on the", glyph: "terminal", node: "ai-context" },
      { id: "tok", label: "Tokenizer", icon: "✂️", col: 1, row: 0, role: "backend", tag: "CUT", sub: "5 token ids", glyph: "scan", node: "llm-tokenizer" },
      { id: "embed", label: "Embedding", icon: "📍", col: 2, row: 0, role: "backend", tag: "LOOK UP", sub: "id to vector + order", glyph: "db", node: "llm-embedding" },
      { id: "attn", label: "Attention", icon: "👀", col: 3, row: 0, role: "focal", tag: "LOOK", sub: "ask earlier tokens", glyph: "eye", node: "llm-attention" },
      { id: "mlp", label: "Feed-forward", icon: "🏭", col: 3, row: 1, role: "focal", tag: "THINK", sub: "each token alone", glyph: "worker", node: "llm-mlp" },
      { id: "logits", label: "Scores", icon: "📊", col: 2, row: 1, role: "backend", tag: "SCORE", sub: "one per known token", glyph: "rank", node: "llm-logits" },
      { id: "pick", label: "Pick one", icon: "🎲", col: 1, row: 1, role: "backend", tag: "SAMPLE", sub: "mat, 53% likely", glyph: "game", node: "llm-sampling" },
      { id: "reply", label: "The reply", icon: "📝", col: 0, row: 1, role: "input", tag: "OUTPUT", sub: "...on the mat", glyph: "browser", node: "llm-tokenizer" }
    ],
    flows: [
      { id: "first", label: "The first new token", steps: [
        { from: "text", to: "tok", tag: "TEXT", kind: "link", text: "Your message, plus everything else in the context, goes in as text." },
        { from: "tok", to: "embed", tag: "IDS", kind: "default", text: "The tokenizer cuts it into known pieces and gives each its number." },
        { from: "embed", to: "attn", tag: "VECTORS", kind: "default", text: "Each number is swapped for a long list of numbers that carries meaning and position." },
        { from: "attn", to: "mlp", tag: "MIXED", kind: "accent", text: "Attention: every token looks at the earlier ones and takes in what matters to it." },
        { from: "mlp", to: "attn", tag: "REPEAT", kind: "accent", text: "Feed-forward: each token is worked on alone. Then the next layer starts, dozens of times over." },
        { from: "mlp", to: "logits", tag: "LAST VECTOR", kind: "default", text: "After the final layer, the vector of the last token holds the model's idea of what comes next." },
        { from: "logits", to: "pick", tag: "CHANCES", kind: "default", text: "It is compared with every token in the vocabulary, which gives a percentage for each." },
        { from: "pick", to: "reply", tag: "NEW TOKEN", kind: "link", text: "One token is drawn and turned back into text. That is the whole output of one pass." }
      ] },
      { id: "loop", label: "And every token after it", steps: [
        { from: "pick", to: "embed", tag: "FEED IT BACK", kind: "accent", text: "The token just chosen becomes the newest input." },
        { from: "embed", to: "attn", tag: "ONE VECTOR", kind: "default", text: "Only the new token is processed. Work on earlier tokens was saved in the KV cache." },
        { from: "attn", to: "mlp", tag: "MIXED", kind: "default", text: "It looks back at everything so far, including what the model itself just wrote." },
        { from: "mlp", to: "logits", tag: "LAST VECTOR", kind: "default", text: "It goes through all the layers again." },
        { from: "logits", to: "pick", tag: "CHANCES", kind: "default", text: "New percentages, now with one more word of context." },
        { from: "pick", to: "reply", tag: "NEXT TOKEN", kind: "link", text: "Repeat until it picks the special \"end\" token or reaches your length limit." }
      ] }
    ]
  },

  "ai-training": {
    title: "How a model learns",
    summary: "The model guesses, the miss is measured and the weights are nudged, first on huge amounts of text, then on good examples, then on scored answers.",
    zones: [{ label: "THE LEARNING LOOP", c0: 1, r0: 0, c1: 2, r1: 1, kind: "tx" }],
    nodes: [
      { id: "corpus", label: "Huge text pile", icon: "📚", col: 0, row: 0, role: "input", tag: "STAGE 1", sub: "trillions of tokens", glyph: "bucket", node: "llm-pretraining" },
      { id: "examples", label: "Good answers", icon: "🎓", col: 0, row: 1, role: "input", tag: "STAGE 2", sub: "written by experts", glyph: "pkg", node: "llm-finetune" },
      { id: "guess", label: "Model guesses", icon: "🧠", col: 1, row: 0, role: "focal", tag: "GUESS", sub: "what comes next?", glyph: "bot", node: "llm-logits" },
      { id: "loss", label: "Measure the miss", icon: "🎯", col: 2, row: 0, role: "backend", tag: "LOSS", sub: "one number", glyph: "scan", node: "llm-loss" },
      { id: "nudge", label: "Find the slope", icon: "⛰️", col: 2, row: 1, role: "backend", tag: "GRADIENT", sub: "more or less of each?", glyph: "calc", node: "llm-backprop" },
      { id: "weights", label: "Weights", icon: "🎛️", col: 1, row: 1, role: "store", tag: "BILLIONS", sub: "of small numbers", glyph: "db", node: "llm-weights" },
      { id: "scorer", label: "Scorer", icon: "🏅", col: 3, row: 0, role: "backend", tag: "STAGE 3", sub: "which one is better?", glyph: "rank", node: "llm-rl" },
      { id: "people", label: "People and tests", icon: "🧑", col: 3, row: 1, role: "external", tag: "JUDGE", sub: "prefer, pass or fail", glyph: "eye", node: "eval-human" }
    ],
    flows: [
      { id: "pretrain", label: "1. Read everything", steps: [
        { from: "corpus", to: "guess", tag: "HIDE NEXT", kind: "link", text: "Show a stretch of text with the next token hidden." },
        { from: "guess", to: "loss", tag: "ITS GUESS", kind: "default", text: "The model gives a percentage to every token. The miss is how little it gave the real one." },
        { from: "loss", to: "nudge", tag: "HOW WRONG", kind: "default", text: "Work backwards through the model to find how each weight contributed to the miss." },
        { from: "nudge", to: "weights", tag: "TINY CHANGE", kind: "accent", text: "Move every weight slightly in the direction that would have helped." },
        { from: "weights", to: "guess", tag: "TRY AGAIN", kind: "async", text: "Next piece of text. After trillions of tokens, guessing well has required learning language and much more." }
      ] },
      { id: "finetune", label: "2. Learn to answer", steps: [
        { from: "examples", to: "guess", tag: "Q AND A", kind: "link", text: "Same loop, new material: conversations that show what a good answer looks like." },
        { from: "guess", to: "loss", tag: "ITS ANSWER", kind: "default", text: "Its words are compared with the good answer." },
        { from: "loss", to: "nudge", tag: "HOW WRONG", kind: "default", text: "The same kind of miss, and the same way of tracing it back." },
        { from: "nudge", to: "weights", tag: "TINY CHANGE", kind: "accent", text: "The model stops continuing your question and starts answering it." }
      ] },
      { id: "feedback", label: "3. Learn from scores", steps: [
        { from: "guess", to: "scorer", tag: "TWO ANSWERS", kind: "default", text: "The model writes several answers to the same question." },
        { from: "people", to: "scorer", tag: "B IS BETTER", kind: "link", text: "People's preferences, or a test that passes or fails, decide which is better." },
        { from: "scorer", to: "nudge", tag: "REWARD", kind: "accent", text: "The score replaces the miss: make the better answer more likely." },
        { from: "nudge", to: "weights", tag: "TINY CHANGE", kind: "default", text: "Repeat. Then the weights are frozen and released. They do not change while you chat." }
      ] }
    ]
  },

  "ai-evals": {
    title: "How an eval works",
    summary: "Test cases run through your AI feature; code checks, a judge model and people grade the output; the score decides whether to ship, and real failures become new cases.",
    zones: [{ label: "THREE KINDS OF GRADER", c0: 2, r0: 0, c1: 2, r1: 2, kind: "default" }],
    nodes: [
      { id: "cases", label: "Test cases", icon: "🗂️", col: 0, row: 1, role: "input", tag: "DATASET", sub: "real, odd, hostile", glyph: "pkg", node: "eval-dataset" },
      { id: "feature", label: "Your AI feature", icon: "🤖", col: 1, row: 1, role: "focal", tag: "TESTED", sub: "prompt+model+tools", glyph: "bot", node: "ai-agent-loop" },
      { id: "sandbox", label: "Sandbox", icon: "🚧", col: 1, row: 0, role: "store", tag: "WORLD", sub: "files, fake accounts", glyph: "lock", node: "eval-agentic" },
      { id: "code", label: "Code checks", icon: "✅", col: 2, row: 0, role: "backend", tag: "EXACT", sub: "tests, valid JSON", glyph: "code", node: "eval-agentic" },
      { id: "judge", label: "Judge model", icon: "👩‍⚖️", col: 2, row: 1, role: "backend", tag: "RUBRIC", sub: "open-ended answers", glyph: "scan", node: "eval-judge" },
      { id: "people", label: "People", icon: "🧑", col: 2, row: 2, role: "backend", tag: "TRUTH", sub: "read a sample", glyph: "eye", node: "eval-human" },
      { id: "score", label: "Score and range", icon: "📏", col: 3, row: 1, role: "store", tag: "RESULT", sub: "82% (78 to 86)", glyph: "rank", node: "eval-sample-size" },
      { id: "gate", label: "Ship or not?", icon: "🚦", col: 4, row: 1, role: "backend", tag: "GATE", sub: "against last version", glyph: "gateway", node: "eval-regression" },
      { id: "live", label: "Real users", icon: "👥", col: 4, row: 2, role: "external", tag: "LIVE", sub: "surprise you", glyph: "phone", node: "ai-tracing" }
    ],
    flows: [
      { id: "ship", label: "1. Before you ship", steps: [
        { from: "cases", to: "feature", tag: "RUN EACH", kind: "link", text: "Every case runs through the whole feature, several times, because answers vary." },
        { from: "feature", to: "code", tag: "CHECKABLE", kind: "default", text: "Anything code can check, code checks: cheap, fast and always the same." },
        { from: "feature", to: "judge", tag: "OPEN-ENDED", kind: "default", text: "The rest goes to a judge model with a rubric, one question at a time." },
        { from: "code", to: "score", tag: "PASS / FAIL", kind: "default", text: "Results are collected per kind of case, so an average cannot hide a weak spot." },
        { from: "judge", to: "score", tag: "PASS / FAIL", kind: "default", text: "The judge's verdicts are added, kept separate from the code checks." },
        { from: "score", to: "gate", tag: "COMPARE", kind: "accent", text: "Is it better than the last version by more than luck would explain? Only then does it ship." }
      ] },
      { id: "trust", label: "2. Can you trust the judge?", steps: [
        { from: "feature", to: "people", tag: "50 ANSWERS", kind: "default", text: "People grade a sample by hand, ideally someone who knows the subject." },
        { from: "feature", to: "judge", tag: "SAME 50", kind: "default", text: "The judge model grades the same ones without seeing the human labels." },
        { from: "people", to: "judge", tag: "COMPARE", kind: "accent", text: "Look at every disagreement. Fix the rubric, not the numbers, and try again on new answers." },
        { from: "judge", to: "score", tag: "NOW TRUSTED", kind: "default", text: "Once they agree about as often as two people do, the judge can grade thousands." }
      ] },
      { id: "agent", label: "3. Testing an agent", steps: [
        { from: "cases", to: "feature", tag: "A TASK", kind: "link", text: "The case is a job, not a question: \"refund order A-100\"." },
        { from: "feature", to: "sandbox", tag: "ACTIONS", kind: "default", text: "The agent works in a clean copy of the world that is reset for every run." },
        { from: "sandbox", to: "code", tag: "END STATE", kind: "accent", text: "Check what is true afterwards. Was the refund made, once, for the right amount?" },
        { from: "feature", to: "judge", tag: "TRANSCRIPT", kind: "default", text: "A judge reads the steps: did it ask before acting, and avoid what it was told not to do?" },
        { from: "code", to: "score", tag: "3 OF 5 TRIES", kind: "default", text: "Run it several times. Working once and working every time are different scores." }
      ] },
      { id: "live", label: "4. After you ship", steps: [
        { from: "gate", to: "live", tag: "RELEASE", kind: "default", text: "Real people ask things you never thought of." },
        { from: "live", to: "people", tag: "BAD ANSWERS", kind: "default", text: "Read complaints and a random sample every week." },
        { from: "people", to: "cases", tag: "NEW CASE", kind: "accent", text: "Each kind of failure becomes a test case, so it cannot quietly come back." },
        { from: "cases", to: "feature", tag: "RUN AGAIN", kind: "link", text: "The next version has to pass it. The test set grows with your product." }
      ] }
    ]
  }
});
