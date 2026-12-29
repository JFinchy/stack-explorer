/* ai-concepts.js: AI tab nodes for surfaces, request concepts, model access, the agent loop, the journey and the rail. */
(function (C) {
  "use strict";

  // Every node here has the same shape; this keeps each entry to its own content.
  function add(layer, id, o) {
    var n = {
      id: id, tab: "ai", layer: layer, kind: o.kind || "pattern",
      name: o.name, short: o.short || o.name, icon: o.icon,
      plainEnglish: o.plain, whyItExists: o.why, analogy: o.like,
      connects: { from: o.from || [], to: o.to || [] },
      config: { format: "code", lang: o.lang || "text", title: o.title, value: o.code },
      gotchas: o.gotchas,
      standard: { name: o.std[0], note: o.std[1] }
    };
    if (o.offpath) { n.inPath = false; n.pathNote = o.offpath; }
    if (o.option) n.option = o.option;
    var x = {}; x[id] = n; C.addNodes(x);
  }

  // ---------- where you work ----------
  add("ai-surfaces", "ai-desktop", { kind: "component", name: "Desktop or web chat app", short: "Desktop app", icon: "💬",
    plain: "A chat window where you ask, paste or attach things, and read the answer. You carry results back into your project yourself.",
    why: "It is the lowest-risk way to start: nothing changes on your machine unless you copy it there. Projects, memory and connectors add your own context.",
    like: "Asking a knowledgeable colleague across the table: great advice, but you still do the typing.",
    to: ["ai-context"],
    title: "Key ideas at this stage",
    code: "Conversation      one thread; everything in it is resent each turn\nProject           files and instructions shared by many chats\nMemory            facts the app keeps between chats\nConnector         a link to your docs, mail or tracker (often MCP)\nArtifact / canvas a document or page built beside the chat",
    gotchas: ["A very long chat gets slow, costly and forgetful: start a new one for a new topic.", "Pasting secrets or customer data sends it to the provider. Check your plan's data terms first.", "The app can sound certain and be wrong. Verify facts, commands and package names before running them."],
    std: ["Claude, ChatGPT, Gemini apps", "Products differ in names and limits; the ideas above carry over."] });

  add("ai-surfaces", "ai-terminal", { kind: "component", name: "Terminal coding agent", short: "Terminal agent", icon: "⌨️",
    plain: "An AI that works inside your project folder. It reads files, edits them and runs commands, checking its own results and asking you before risky steps.",
    why: "Copying code back and forth does not scale. An agent with access to the repository can search it, run the tests and fix what fails.",
    like: "A contractor working in your house: far more useful than advice by phone, and you decide which rooms are open.",
    to: ["ai-context", "ai-tools"],
    title: "Key ideas at this stage",
    code: "Instruction file   AGENTS.md / CLAUDE.md, read at the start of work\nTools              read, edit, search, run shell commands\nPermissions        which tools run without asking\nSkills             saved instructions loaded when a task needs them\nHooks              your scripts that run before or after actions\nWorktree           a separate checkout so agents don't collide",
    gotchas: ["It has your user's access: a mistaken command can delete work. Commit first, and keep approvals on for destructive commands.", "Exit code 0 is not proof. Ask for the command output and check the behaviour yourself.", "Text it reads from web pages or files can contain instructions (prompt injection)."],
    std: ["Claude Code, Codex CLI, Gemini CLI, OpenCode", "All follow the same loop; permission and config details differ."] });

  add("ai-surfaces", "ai-remote", { kind: "component", name: "Remote or cloud agent", short: "Remote agent", icon: "☁️",
    plain: "An agent running on a machine in the cloud. You give it a task, close your laptop, and come back to a branch or a pull request.",
    why: "Long tasks should not depend on your computer staying awake, and several can run at once in separate sandboxes.",
    like: "Sending work to another office: you get a finished draft back, so the brief has to be good.",
    to: ["ai-context", "ai-tools"],
    title: "Key ideas at this stage",
    code: "Sandbox           an isolated machine or container per task\nSetup script      installs what the project needs\nNetwork policy    which hosts it may reach\nScoped secrets    only what this task needs\nPull request      where you review the result\nSchedule/trigger  runs nightly or when an issue is labelled",
    gotchas: ["A vague task costs a full run before you find out. State the goal, the limits and how to verify.", "A 403 from a package registry or API usually means the sandbox network policy blocks it.", "Parallel agents editing the same files produce merge conflicts. Split work by files."],
    std: ["Claude Code on the web, Codex cloud, GitHub Copilot coding agent", "Check each one's sandbox, network and data-retention settings."] });

  // ---------- what goes into a request ----------
  add("ai-concepts", "ai-context", { name: "Context window", icon: "🪟",
    plain: "Everything the model can see for one reply: your instructions, the conversation, files and tool results. It has a size limit.",
    why: "The model does not remember between calls. The app sends the history again every time, so what you include decides quality and cost.",
    like: "A desk: only what is on it can be used, and a crowded desk hides the important page.",
    from: ["ai-desktop", "ai-terminal", "ai-remote"], to: ["ai-instructions", "ai-model"],
    title: "What fills the window", code: "system prompt        who the assistant is, rules\ntool definitions     names and input shapes\nproject instructions AGENTS.md and friends\nconversation         every earlier turn\nfiles and results    usually the largest part\n+ room for the reply",
    gotchas: ["Going over the limit returns a 400 error, or the app silently summarizes old turns and loses detail.", "More context is not better: irrelevant text lowers answer quality."],
    std: ["Measured in tokens", "Sizes differ per model; check the model's page rather than memorizing them."] });

  add("ai-concepts", "ai-prompt", { name: "Prompt", icon: "📝", offpath: "what you write into the context",
    plain: "The instructions you give. Good ones say what you want, why, what done looks like and what to leave alone.",
    why: "The model fills every gap with a guess. A clear brief removes guesses.",
    like: "A work order: a new hire could follow a good one without asking you ten questions.",
    to: ["ai-context"],
    title: "A brief that works", code: "Goal:      add rate limiting to POST /login\nWhy:       we saw credential stuffing last week\nLimits:    no new services, don't change the API shape\nDone when: a test shows the 6th attempt in a minute gets 429",
    gotchas: ["Shouting (IMPORTANT, NEVER) tends to make newer models overreact. Explain the reason instead.", "An example pulls the output strongly toward it. Give several varied ones or describe the property you want."],
    std: ["System prompt and user prompt", "The system prompt sets standing rules; user turns carry the task."] });

  add("ai-concepts", "ai-tokens", { name: "Tokens", icon: "🔤", offpath: "the unit of size and price",
    plain: "Models read and write small pieces of text called tokens, often parts of words. Limits, speed and price are counted in them.",
    why: "A fixed vocabulary of pieces lets a model handle any text, including code and new words.",
    like: "Syllables: words break into a smaller set of reusable sounds.",
    to: ["ai-context", "ai-cost"],
    title: "Rough feel for size (English)", code: "1 token        about 3-4 characters\n1 page         several hundred tokens\nlarge codebase can be millions: it will not all fit\n\nYou pay for input tokens and output tokens,\nand output usually costs several times more.",
    gotchas: ["Count with the provider's token counting endpoint; another model's tokenizer gives wrong numbers.", "A reply cut off mid-sentence usually hit the max output tokens setting (stop reason max_tokens)."],
    std: ["Tokenizer (differs per model family)", "Non-English text and dense code use more tokens per character."] });

  add("ai-concepts", "ai-instructions", { name: "Project instructions and skills", short: "Instructions", icon: "📌",
    plain: "Files in your repository that tell an agent how this project works, loaded into the context so you don't repeat yourself.",
    why: "Every new session starts blank. Written rules carry conventions, commands and past mistakes forward.",
    like: "The onboarding note you would hand a new teammate on day one.",
    from: ["ai-context"], to: ["ai-model"],
    title: "A short AGENTS.md", lang: "md", code: "# Commands\n- Test: npm test   - Lint: npm run lint\n\n# Rules\n- Ask before adding a dependency.\n- Never read .env files.\n\n# Where things are\n- docs/SPEC.md is the source of truth.",
    gotchas: ["Long instruction files are partly ignored and always paid for. Keep them short and link out.", "An instruction is advice, not enforcement. Use permissions or hooks for things that must never happen."],
    std: ["AGENTS.md, CLAUDE.md, Agent Skills (SKILL.md)", "Instruction files load every time; skills load only when relevant."] });

  add("ai-concepts", "ai-caching", { name: "Prompt caching", short: "Prompt cache", icon: "🗄️", offpath: "a discount on repeated input",
    plain: "When the start of your request is the same as last time, the provider can reuse its work on it, which is much cheaper and faster.",
    why: "Agents resend a long, unchanging prefix on every step. Paying full price each time would dominate the bill.",
    like: "A chef who preps the base sauce once and only finishes each plate to order.",
    to: ["ai-cost", "ai-latency"],
    title: "Stable first, changing last", code: "[tools]          never changes      <- cache\n[system rules]   never changes      <- cache\n[documents]      changes rarely     <- cache\n[conversation]   grows at the end\n[new question]   changes every time",
    gotchas: ["It is a prefix match: a timestamp or reordered tool list near the top invalidates everything after it.", "Zero cache-read tokens in the usage report on repeated calls means something in the prefix keeps changing."],
    std: ["Provider prompt caching", "Some are automatic, some need you to mark cache points; lifetimes are short."] });

  add("ai-concepts", "ai-tools", { name: "Tool use", icon: "🔧",
    plain: "You describe functions the model may ask for. It replies with a request to call one; your program runs it and sends back the result.",
    why: "A model alone can only produce text. Tools let it look things up and change things, with your code staying in control.",
    like: "A dispatcher who says which van to send, while someone else actually drives it.",
    from: ["ai-agent-loop"], to: ["ai-permissions", "ai-agent-loop"],
    title: "Tool definition and the model's request", lang: "json", code: "{ \"name\": \"get_order\",\n  \"description\": \"Look up one order by id. Use for delivery questions.\",\n  \"input_schema\": { \"type\": \"object\",\n    \"properties\": { \"id\": { \"type\": \"string\" } },\n    \"required\": [\"id\"] } }\n\n// model replies\n{ \"type\": \"tool_use\", \"name\": \"get_order\", \"input\": { \"id\": \"A-100\" } }",
    gotchas: ["The model never runs anything itself. Validate the input before your code acts on it.", "Return errors as results with a clear message so the model can correct itself; do not drop the call."],
    std: ["Function calling / tool use", "Each provider's field names differ; the loop is the same."] });

  add("ai-concepts", "ai-mcp", { name: "MCP", short: "MCP", icon: "🔌", offpath: "a standard plug for tools",
    plain: "Model Context Protocol (MCP) is an open standard for connecting AI apps to tools and data. Write a server once and many apps can use it.",
    why: "Without a standard, every app needs its own integration for every service.",
    like: "A USB port: one plug shape, many devices.",
    to: ["ai-tools"],
    title: "Register a server (shape varies by app)", lang: "json", code: "{ \"mcpServers\": {\n    \"tracker\": { \"type\": \"http\",\n      \"url\": \"https://mcp.example.com/mcp\" }\n} }",
    gotchas: ["A server's tool descriptions and results enter the context: only add servers you trust.", "A 401 usually means the server wants you to sign in (OAuth) again.", "Many connected tools use up context before you ask anything."],
    std: ["modelcontextprotocol.io", "Local servers talk over stdio, remote ones over HTTP."] });

  add("ai-concepts", "ai-permissions", { name: "Permissions", icon: "🚧", offpath: "limits what tools can do",
    plain: "Rules about which actions an agent may take on its own, and a walled-off space that limits damage if it gets one wrong.",
    why: "Approving every step is tiring and approving nothing is dangerous. Limits let safe work run freely.",
    like: "A workshop where the hand tools are out, and the chainsaw needs a key.",
    from: ["ai-tools"], to: ["ai-agent-loop"],
    title: "Typical policy", code: "allow   read, search, run tests\nask     install packages, git push, call paid APIs\ndeny    read .env and keys, delete outside the project\nsandbox no network except the hosts you list",
    gotchas: ["Command pattern rules are easy to get around with scripts. A sandbox is the stronger boundary.", "A blocked action surfaces as permission denied; the agent should report it, not route around it."],
    std: ["Harness permission modes, containers, VMs", "Least privilege, the same rule as for people and services."] });

  add("ai-concepts", "ai-rag", { name: "Retrieval (RAG)", short: "RAG", icon: "📚",
    plain: "Look up the relevant pieces of your own documents first, and put them in the request so the model answers from them.",
    why: "The model was not trained on your private or latest data, and everything will not fit in the context window.",
    like: "An open-book exam: find the right page, then answer.",
    from: ["ai-context", "ai-embeddings"], to: ["ai-model", "eval-rag"],
    title: "Two stages", code: "Ahead of time: split docs into chunks -> index them\nPer question:  search the index -> take the top K chunks\n               -> \"Answer using only these:\" + chunks + question",
    gotchas: ["Most bad answers come from retrieving the wrong chunks, so measure retrieval separately.", "Filter by the user's permissions before retrieval, or the model can leak documents they may not see."],
    std: ["Retrieval-augmented generation", "Search can be keyword, vector, or both (hybrid)."] });

  add("ai-concepts", "ai-embeddings", { name: "Embeddings", icon: "🧭", offpath: "how meaning is searched",
    plain: "Turning text into a list of numbers so that things with similar meaning sit close together and can be found by distance.",
    why: "Keyword search misses \"cancel my plan\" when the document says \"end your subscription\".",
    like: "Shelving books by topic, so neighbours are related even with different titles.",
    to: ["ai-rag"],
    title: "Nearest by meaning (pgvector)", lang: "sql", code: "SELECT id, body\nFROM chunks\nORDER BY embedding <=> $1   -- $1 is the question's embedding\nLIMIT 5;",
    gotchas: ["Vectors from different embedding models are not comparable: changing models means re-indexing everything.", "Exact ids and error codes are often found better by keyword search.", "A vector database stores these and finds the nearest ones: that is semantic search. Re-embed text when it changes."],
    std: ["pgvector, OpenSearch k-NN, dedicated vector databases", "Start with the database you already run."] });

  // ---------- model access ----------
  add("ai-access", "ai-direct", { kind: "component", name: "Direct provider API", short: "Direct API", icon: "🎯",
    plain: "You call the company that makes the model, using its own API and key.",
    why: "It is the shortest path: new features and models usually appear here first.",
    like: "Buying from the maker rather than a shop.",
    from: ["ai-context"], to: ["ai-model"],
    title: "Claude, direct (Python)", lang: "python", code: "import anthropic\n\nclient = anthropic.Anthropic()   # credentials from your sign-in or env\nmsg = client.messages.create(\n    model=\"claude-opus-5-6\",\n    max_tokens=1024,\n    messages=[{\"role\": \"user\", \"content\": \"Explain DNS in two lines.\"}],\n)\nprint([b.text for b in msg.content if b.type == \"text\"])",
    gotchas: ["401 means a bad or expired credential; 429 means a rate limit; 529 means the service is overloaded. Retry the last two with backoff.", "Read stop_reason: a reply can end because it hit max_tokens or was refused."],
    std: ["Anthropic, OpenAI, Google APIs", "Each has its own request shape and SDK."],
    option: { summary: "Call the model's maker with its own SDK.", pros: ["Newest models and features first", "One fewer company handles your data"], cons: ["One vendor's models only", "Separate billing and keys per provider"], bestFor: "a product built mainly on one model family" } });

  add("ai-access", "ai-bedrock", { kind: "component", name: "Amazon Bedrock", short: "Bedrock", icon: "🟧",
    plain: "Models from several labs, called through AWS, with AWS sign-in, permissions, logging and billing.",
    why: "If your app already runs on AWS, this keeps access control, audit and the bill in one place.",
    like: "Ordering through your company's purchasing department: approved, logged, one invoice.",
    from: ["ai-context"], to: ["ai-model"],
    title: "Claude on Bedrock (Python)", lang: "python", code: "from anthropic import AnthropicBedrock\n\n# Uses your AWS credentials and IAM permissions, no model API key\nclient = AnthropicBedrock(aws_region=\"us-east-1\")\nmsg = client.messages.create(\n    model=\"global.anthropic.claude-opus-5-6\",\n    max_tokens=1024,\n    messages=[{\"role\": \"user\", \"content\": \"Explain DNS in two lines.\"}],\n)",
    gotchas: ["AccessDeniedException usually means the IAM role may not invoke that model or inference profile.", "ThrottlingException (429) is a per-model, per-Region quota.", "Features and new models can arrive later than on the maker's own API. A global profile may process requests outside your Region."],
    std: ["Bedrock (AWS); Vertex AI and Microsoft Foundry are the Google and Azure equivalents", "Pick the one that matches where your app already runs."],
    option: { summary: "Models behind AWS identity, logging and billing.", pros: ["IAM instead of model API keys", "One AWS bill and audit trail"], cons: ["Some features arrive later", "Quotas and model access to manage per Region"], bestFor: "apps already on AWS, or with strict compliance needs" } });

  add("ai-access", "ai-vercel", { kind: "component", name: "Vercel AI Gateway", short: "Vercel Gateway", icon: "▲",
    plain: "One endpoint and key from Vercel that reaches models from many providers, with usage tracking and fallbacks.",
    why: "Switching or comparing models becomes changing a string instead of adding a new SDK and account.",
    like: "A universal travel adapter for models.",
    from: ["ai-context"], to: ["ai-model"],
    title: "AI SDK through the gateway", lang: "js", code: "import { generateText } from \"ai\";\n\nconst { text } = await generateText({\n  model: \"anthropic/MODEL_ID\",   // provider/model from the gateway list\n  prompt: \"Explain DNS in two lines.\",\n});\n// AI_GATEWAY_API_KEY, or Vercel's OIDC token when deployed there",
    gotchas: ["A model string that is not in the gateway's list fails with a not-found error.", "Vercel says it adds no token markup; check current terms for other fees and data handling."],
    std: ["Cloudflare AI Gateway is a similar managed gateway", "Fits best with the AI SDK and a Vercel deployment, but works elsewhere."],
    option: { summary: "Many providers behind one Vercel key.", pros: ["Swap models by changing a string", "Built-in usage view and fallbacks"], cons: ["Another company in the data path", "Provider-specific features may lag"], bestFor: "web apps, especially on Vercel, that mix models" } });

  add("ai-access", "ai-openrouter", { kind: "component", name: "OpenRouter", icon: "🔀",
    plain: "A marketplace router: one account reaches a very large catalog of models, including small and open-weight ones.",
    why: "Trying many models should not mean signing up with many companies.",
    like: "A travel booking site: many airlines, one checkout.",
    from: ["ai-context"], to: ["ai-model"],
    title: "OpenAI-style request", lang: "bash", code: "curl https://openrouter.ai/api/v1/chat/completions \\\n  -H \"Authorization: Bearer $OPENROUTER_API_KEY\" \\\n  -d '{\"model\": \"vendor/MODEL_ID\",\n       \"messages\": [{\"role\":\"user\",\"content\":\"Hi\"}]}'",
    gotchas: ["The same model name can be served by different hosts with different quality, limits and data policies.", "402 means you are out of credits; it charges a fee on credit purchases, so check current pricing."],
    std: ["OpenAI-compatible chat completions", "A common shape that many routers accept."],
    option: { summary: "Huge model catalog behind one account.", pros: ["Widest choice, including open models", "Easy side-by-side experiments"], cons: ["Fees on top of model prices", "Data passes through more parties"], bestFor: "experiments and comparing many models" } });

  add("ai-access", "ai-litellm", { kind: "component", name: "LiteLLM proxy (self-hosted)", short: "LiteLLM", icon: "🏠",
    plain: "An open-source router you run yourself. Your apps call it, and it calls whichever provider you configured.",
    why: "Teams get one place for keys, budgets and logs without sending traffic through an outside router.",
    like: "Running your own switchboard.",
    from: ["ai-context"], to: ["ai-model"],
    title: "Proxy config", lang: "yaml", code: "model_list:\n  - model_name: smart            # what your apps ask for\n    litellm_params:\n      model: anthropic/claude-opus-5-6\n      api_key: os.environ/ANTHROPIC_API_KEY",
    gotchas: ["If the proxy is down, every AI feature is down: run more than one copy.", "It holds your provider keys, so patch it and restrict who can reach it."],
    std: ["Open-source LLM gateways", "Self-hosting trades fees for operations work."],
    option: { summary: "Your own router, your keys, your logs.", pros: ["Full control of data and budgets", "No per-token router fee"], cons: ["You operate and patch it", "New provider features need upgrades"], bestFor: "teams with several apps and someone to run infrastructure" } });

  add("ai-access", "ai-rate-limits", { name: "Rate limits and retries", short: "Rate limits", icon: "⏳", offpath: "why a 429 happens",
    plain: "Providers cap how many requests and tokens you can send per minute. Past the cap you are told to wait.",
    why: "Model hardware is shared and expensive, so limits keep one customer from taking it all.",
    like: "A ticket counter serving a set number per minute.",
    from: ["ai-direct", "ai-bedrock"], to: ["ai-latency"],
    title: "Retry politely", code: "429  -> wait for the retry-after header, then retry\n529/503 -> back off: 1s, 2s, 4s + random jitter\n400  -> do not retry: fix the request\n\nOfficial SDKs already retry the first two.",
    gotchas: ["Retrying immediately makes the queue worse and keeps you limited.", "Token-per-minute limits can trip with only a few very large requests."],
    std: ["HTTP 429 and Retry-After", "Same pattern as any API."] });

  // ---------- model and loop ----------
  add("ai-run", "ai-guardrails", { kind: "component", name: "Runtime guardrails", short: "Guardrails", icon: "🛡️",
    plain: "Checks on what goes into the model and what comes out: blocking attacks, private data or off-limits topics.",
    why: "A model is persuadable. Important limits need code or a separate checker outside it.",
    like: "Security at the door in both directions.",
    from: ["ai-direct", "ai-bedrock"], to: ["ai-model", "eval-guardrails"],
    title: "Layers", code: "input   block injection patterns, strip secrets and personal data\nmodel   system rules (helpful, not a hard limit)\noutput  validate format, check claims, filter unsafe content\naction  require a human for payments, deletes, sends",
    gotchas: ["Too strict and users get refusals for normal questions: measure both misses and false blocks.", "A blocked request should return a clear error, often 400 or 403 from your API, not an empty 200."],
    std: ["Bedrock Guardrails, provider safety filters, your own validators", "Layer them; no single filter catches everything."] });

  add("ai-run", "ai-model", { kind: "component", name: "Large language model", short: "Model", icon: "🧠",
    plain: "A program trained on huge amounts of text that predicts what should come next. That one skill covers answering, writing and coding.",
    why: "Training packs general knowledge and reasoning into one reusable system you steer with words.",
    like: "A very well-read improviser: fluent about almost anything, and sometimes confidently wrong.",
    from: ["ai-context", "ai-guardrails"], to: ["ai-agent-loop"],
    title: "Request and reply", lang: "json", code: "{ \"role\": \"assistant\",\n  \"content\": [{ \"type\": \"text\", \"text\": \"DNS turns names into addresses.\" }],\n  \"stop_reason\": \"end_turn\",\n  \"usage\": { \"input_tokens\": 18, \"output_tokens\": 9 } }",
    gotchas: ["The same input can give different outputs, so test behaviour over many examples.", "Its knowledge stops at a training cutoff; give it current facts or a search tool.", "It can invent APIs, packages and citations (hallucination)."],
    std: ["Frontier (hosted) and open-weight models", "Open-weight models can run on your own hardware."] });

  add("ai-run", "ai-model-choice", { name: "Model choice and routing", short: "Model choice", icon: "⚖️", offpath: "a decision per task",
    plain: "Bigger models reason better and cost more; small ones are fast and cheap. Many tools also let you choose how hard it thinks.",
    why: "Using the strongest model for everything wastes money; using a small one for hard work wastes time.",
    like: "You don't send a surgeon to apply a plaster.",
    to: ["ai-model"],
    title: "A starting rule", code: "large / high effort   design, hard bugs, long agent tasks, final review\nmid-size              everyday coding and drafting\nsmall / fast          classify, extract, summarize in bulk\nThen check with your own test set, not a leaderboard.",
    gotchas: ["Compare cost per finished task, not per token: a cheap model that needs three tries is not cheap.", "Pinning a retired model id returns a 404.", "Model routing picks automatically per request. Short does not mean easy: test the router on real tasks."],
    std: ["Model tiers", "Names change often; the trade-off does not."] });

  add("ai-run", "ai-agent-loop", { name: "Agent loop", icon: "🔁",
    plain: "Ask the model, run the tool it asks for, give it the result, and repeat until it says it is done.",
    why: "Real tasks need many steps, and each step depends on what the last one revealed.",
    like: "A mechanic: check, try, listen to the engine, try the next thing.",
    from: ["ai-model", "ai-tools"], to: ["ai-tools", "ai-model"],
    title: "The whole idea", lang: "python", code: "while True:\n    reply = model(messages, tools)\n    messages.append(reply)\n    if reply.stop_reason != \"tool_use\":\n        break\n    messages.append(run_tools(reply))   # your code, your rules",
    gotchas: ["Set a limit on steps, time and spend, or a stuck loop keeps paying.", "Long loops fill the context; summarize (compaction) or hand off to a fresh session."],
    std: ["Agent harness", "Claude Code, Codex and agent SDKs are harnesses around this loop."] });

  add("ai-run", "ai-subagents", { name: "Subagents", icon: "👥", offpath: "optional parallel helpers",
    plain: "An agent starts other agents for separate pieces of work and collects their results.",
    why: "Each helper gets a clean context, and independent pieces can run at the same time.",
    like: "A lead handing research to three people and reading their summaries.",
    to: ["ai-agent-loop"],
    title: "When it pays", code: "good  independent searches, reviews from fresh eyes, separate files\npoor  small tasks, steps that depend on each other",
    gotchas: ["Each helper starts from nothing and must be briefed, which costs tokens.", "Check their claims: a report that says tests passed is not the test output."],
    std: ["Orchestrator and worker pattern", "Support and limits differ by tool."] });

  // ---------- the journey ----------
  function step(id, icon, name, short, plain, why, like, to, code, gotchas) {
    add("ai-journey", id, { icon: icon, name: name, short: short, plain: plain, why: why, like: like, to: to,
      offpath: "a way of working", title: "Try saying", code: code, gotchas: gotchas,
      std: ["Agent skills and team habits", "Tool names differ; write the step down as a reusable skill or checklist."] });
  }
  step("ai-step-question", "❓", "1. Question the idea", "Question it",
    "Before building, have the AI interview you until the goal, the limits and the unknowns are clear.",
    "The costliest mistake is building the wrong thing well.", "A good architect asks how you live before drawing a house.", ["ai-step-plan"],
    "\"Ask me one question at a time until you could\nexplain this feature back to me. Challenge weak assumptions.\"",
    ["If it agrees with everything, ask it to argue against the plan.", "Write the answers down; a new session will not remember them."]);
  step("ai-step-plan", "🗺️", "2. Plan and slice", "Plan and slice",
    "Turn the idea into a short spec and small tasks that can each be finished and checked on their own.",
    "Small tasks fit in one context window and fail cheaply.", "Cutting a long road into stretches with milestones.", ["ai-step-test"],
    "\"Write the spec, then split it into tickets with the files each\ntouches and what blocks what. Don't write code yet.\"",
    ["Two agents on one file will conflict.", "Review the plan before the code: it is far cheaper to change."]);
  step("ai-step-test", "🧪", "3. Write the test first", "Test first",
    "Have it write a failing check that describes the behaviour, before the code exists.",
    "It gives the agent a target it can run, instead of its own opinion that the work is done.", "Drawing the target before shooting.", ["ai-step-build"],
    "\"Write a test for the 429 after five logins. Run it and\nshow me it fails for the right reason.\"",
    ["Watch for tests changed to match buggy code.", "A test that passes before the change proves nothing."]);
  step("ai-step-build", "🔨", "4. Build in small steps", "Build",
    "Let the agent implement one task, running the checks as it goes.",
    "Feedback while building beats a large review at the end.", "Cooking with tasting, not tasting once at the table.", ["ai-step-verify"],
    "\"Implement ticket 2 only. Run the tests after each change.\nIf you're guessing at a bug, stop and reproduce it first.\"",
    ["Ask it to diagnose before fixing, or it patches symptoms.", "Scope creep: say what not to touch."]);
  step("ai-step-verify", "✅", "5. Verify for real", "Verify",
    "Run the app and look, not only the tests: screenshots, real requests, actual output.",
    "Green tests can sit beside a broken screen.", "A test drive after the garage says it's fixed.", ["ai-step-review"],
    "\"Open it in a browser, click the flow and show me a screenshot\nand the exact command output.\"",
    ["\"Should work\" means it was not run.", "Some things still need a person: keep a manual-testing list."]);
  step("ai-step-review", "🔍", "6. Review with fresh eyes", "Review",
    "A second agent or model that did not write the code reads the change and looks for problems, then a person approves.",
    "Authors miss their own assumptions, and so do models.", "A proofreader who has not seen the drafts.", ["ai-step-handoff"],
    "\"Review this diff for bugs and security issues. For each, give\nthe input that breaks it.\"",
    ["Verify each finding; reviewers report false positives.", "AI review supports a human owner, it does not replace one."]);
  step("ai-step-handoff", "🤝", "7. Hand off and remember", "Hand off",
    "Write down where things stand so the next session, model or person can continue.",
    "Context is lost when a session ends or fills up.", "A shift-change note on a hospital ward.", ["ai-step-observe"],
    "\"Write a handoff: done, not done, what failed and why,\nand the command that shows the current state.\"",
    ["Record dead ends, or they get tried again.", "Stale notes mislead: check them against the code."]);
  step("ai-step-observe", "📈", "8. Watch and improve", "Watch",
    "In production, watch errors, cost and answer quality, and turn each failure into a new test case.",
    "AI features drift as models, prompts and users change.", "A gardener who keeps checking after planting.", ["eval-regression"],
    "\"Here are yesterday's bad answers. Group them by cause and add\nan eval case for each.\"",
    ["Without logs you cannot reproduce a bad answer.", "Logs may hold personal data: redact and set retention."]);

  // ---------- rail ----------
  add("ai-rail", "ai-cost", { name: "Cost", icon: "💸", offpath: "on every call",
    plain: "You pay for tokens in and tokens out, and agents make many calls per task.",
    why: "A feature that is cheap in a demo can be expensive at scale.",
    like: "A taxi meter running on both directions of the trip.",
    from: ["ai-tokens", "ai-model"],
    title: "Estimate before you ship", code: "cost per call = input tokens  x input price\n              + output tokens x output price\nper month     = cost per call x calls per task x tasks",
    gotchas: ["Set a spend limit; a loop bug can run all night.", "Cache the stable prefix and batch non-urgent jobs before switching models."],
    std: ["Usage reports and budgets", "Read the usage field on each response."] });
  add("ai-rail", "ai-latency", { name: "Latency and streaming", short: "Latency", icon: "⚡", offpath: "on every call",
    plain: "Model replies take seconds. Streaming shows words as they are produced so the wait feels short.",
    why: "People abandon a blank screen.",
    like: "Hearing someone speak sentence by sentence rather than waiting for a letter.",
    from: ["ai-model"],
    title: "Stream the reply", lang: "python", code: "with client.messages.stream(model=\"claude-opus-5-6\", max_tokens=64000,\n                            messages=messages) as stream:\n    for text in stream.text_stream:\n        print(text, end=\"\")",
    gotchas: ["Long non-streaming requests hit HTTP timeouts (504 at a proxy).", "An error can arrive mid-stream after a 200; handle partial replies.", "Two numbers: time to first token (the wait) and the gap between tokens (the rhythm). Track them separately."],
    std: ["Server-sent events", "The same SSE used elsewhere in this app."] });
  add("ai-rail", "ai-prompt-injection", { name: "Prompt injection", short: "Injection", icon: "🪤", offpath: "the main AI security risk",
    plain: "Text the model reads, such as a web page or email, contains instructions that try to take it over.",
    why: "A model cannot reliably tell your instructions from text it was asked to process.",
    like: "A forged note slipped into the in-tray that says \"wire the money\".",
    to: ["ai-guardrails", "ai-permissions"],
    title: "The dangerous combination", code: "1. access to private data\n2. reads untrusted content\n3. can send data out\nHave all three and an attacker can steal from you.\nRemove at least one.",
    gotchas: ["Telling the model to ignore injected text lowers the risk but does not remove it.", "Limit tools and require approval for anything that sends or deletes."],
    std: ["OWASP Top 10 for LLM Applications", "Prompt injection is its first entry."] });
  add("ai-rail", "ai-tracing", { name: "Tracing and logs", short: "Tracing", icon: "🔭", offpath: "so you can debug it",
    plain: "Record each call: the input, the reply, tool calls, tokens, time and errors.",
    why: "You cannot fix or evaluate what you did not record.",
    like: "A flight recorder: nobody reads it until something goes wrong, and then it is everything.",
    from: ["ai-agent-loop"], to: ["eval-dataset"],
    title: "One trace", code: "task 42\n  model call   2.1 s  in 8,400  out 310\n  tool get_order 120 ms  ok\n  model call   1.4 s  in 8,900  out 140  -> answered",
    gotchas: ["Traces often contain secrets and personal data.", "Log the model id and prompt version, or you cannot compare runs."],
    std: ["OpenTelemetry, LLM observability tools", "Real traces are the best source of eval cases."] });
})(window.CATALOG);
