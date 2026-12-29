# AI: Reaching a model

> Audio id: `ai-access`. Save the NotebookLM audio as `audio/ai-access.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on your request has to get to a model somehow: straight to the lab that makes it, through your cloud provider, or through a router that fronts many models.

## Reaching a model

Your request has to get to a model somehow: straight to the lab that makes it, through your cloud provider, or through a router that fronts many models.

**Choice on the page: Model access.** Options: Direct provider API, Amazon Bedrock, Vercel AI Gateway, OpenRouter, LiteLLM proxy (self-hosted).

**Warnings the page shows for some combinations:**
- A router adds a company between you and the model. Check what it logs, which providers it may send your data to, and what it charges on top.
- A self-hosted proxy is now part of your production path: it needs deploys, patches, monitoring and a plan for when it is down.

### Direct provider API (Direct API)

You call the company that makes the model, using its own API and key.

**Why it exists:** It is the shortest path: new features and models usually appear here first.

**Analogy:** Buying from the maker rather than a shop.

**As a choice:** Call the model's maker with its own SDK.

Pros:
- Newest models and features first
- One fewer company handles your data

Cons:
- One vendor's models only
- Separate billing and keys per provider

**Best for:** a product built mainly on one model family

**Gotchas:**
- 401 means a bad or expired credential; 429 means a rate limit; 529 means the service is overloaded. Retry the last two with backoff.
- Read stop_reason: a reply can end because it hit max_tokens or was refused.

**Standard or tool:** Anthropic, OpenAI, Google APIs. Each has its own request shape and SDK.

### Amazon Bedrock (Bedrock)

Models from several labs, called through AWS, with AWS sign-in, permissions, logging and billing.

**Why it exists:** If your app already runs on AWS, this keeps access control, audit and the bill in one place.

**Analogy:** Ordering through your company's purchasing department: approved, logged, one invoice.

**As a choice:** Models behind AWS identity, logging and billing.

Pros:
- IAM instead of model API keys
- One AWS bill and audit trail

Cons:
- Some features arrive later
- Quotas and model access to manage per Region

**Best for:** apps already on AWS, or with strict compliance needs

**Gotchas:**
- AccessDeniedException usually means the IAM role may not invoke that model or inference profile.
- ThrottlingException (429) is a per-model, per-Region quota.
- Features and new models can arrive later than on the maker's own API. A global profile may process requests outside your Region.

**Standard or tool:** Bedrock (AWS); Vertex AI and Microsoft Foundry are the Google and Azure equivalents. Pick the one that matches where your app already runs.

### Vercel AI Gateway (Vercel Gateway)

One endpoint and key from Vercel that reaches models from many providers, with usage tracking and fallbacks.

**Why it exists:** Switching or comparing models becomes changing a string instead of adding a new SDK and account.

**Analogy:** A universal travel adapter for models.

**As a choice:** Many providers behind one Vercel key.

Pros:
- Swap models by changing a string
- Built-in usage view and fallbacks

Cons:
- Another company in the data path
- Provider-specific features may lag

**Best for:** web apps, especially on Vercel, that mix models

**Gotchas:**
- A model string that is not in the gateway's list fails with a not-found error.
- Vercel says it adds no token markup; check current terms for other fees and data handling.

**Standard or tool:** Cloudflare AI Gateway is a similar managed gateway. Fits best with the AI SDK and a Vercel deployment, but works elsewhere.

### OpenRouter

A marketplace router: one account reaches a very large catalog of models, including small and open-weight ones.

**Why it exists:** Trying many models should not mean signing up with many companies.

**Analogy:** A travel booking site: many airlines, one checkout.

**As a choice:** Huge model catalog behind one account.

Pros:
- Widest choice, including open models
- Easy side-by-side experiments

Cons:
- Fees on top of model prices
- Data passes through more parties

**Best for:** experiments and comparing many models

**Gotchas:**
- The same model name can be served by different hosts with different quality, limits and data policies.
- 402 means you are out of credits; it charges a fee on credit purchases, so check current pricing.

**Standard or tool:** OpenAI-compatible chat completions. A common shape that many routers accept.

### LiteLLM proxy (self-hosted) (LiteLLM)

An open-source router you run yourself. Your apps call it, and it calls whichever provider you configured.

**Why it exists:** Teams get one place for keys, budgets and logs without sending traffic through an outside router.

**Analogy:** Running your own switchboard.

**As a choice:** Your own router, your keys, your logs.

Pros:
- Full control of data and budgets
- No per-token router fee

Cons:
- You operate and patch it
- New provider features need upgrades

**Best for:** teams with several apps and someone to run infrastructure

**Gotchas:**
- If the proxy is down, every AI feature is down: run more than one copy.
- It holds your provider keys, so patch it and restrict who can reach it.

**Standard or tool:** Open-source LLM gateways. Self-hosting trades fees for operations work.

### Rate limits and retries (Rate limits)

Providers cap how many requests and tokens you can send per minute. Past the cap you are told to wait.

**Why it exists:** Model hardware is shared and expensive, so limits keep one customer from taking it all.

**Analogy:** A ticket counter serving a set number per minute.

**Gotchas:**
- Retrying immediately makes the queue worse and keeps you limited.
- Token-per-minute limits can trip with only a few very large requests.

**Standard or tool:** HTTP 429 and Retry-After. Same pattern as any API.
