# AI tab: overview

> Audio id: `tab-ai`. Save the NotebookLM audio as `audio/tab-ai.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how developers work with AI in desktop, terminal and remote agents, how a request reaches a model, and how to evaluate the results.

## The AI tab at a glance

- **Where you work with AI:** The path most developers take: chat in a desktop app, then an agent in the terminal, then agents that work on a remote machine while you do something else.
- **What goes into a request:** A model only knows its training and what you send it. These are the pieces that decide what it sees and what it can do.
- **Reaching a model:** Your request has to get to a model somehow: straight to the lab that makes it, through your cloud provider, or through a router that fronts many models.
- **The model and the agent loop:** The model predicts the next words. An agent is the loop around it: ask, run a tool, read the result, ask again.
- **Inside the model service:** What happens after your request arrives, at a provider or on your own GPUs. Choose “Inside the model service” in the picture at the top to step through it. Topics follow newsletter.systemdesign.one #209.
- **AI through the journey of a change:** Which AI process helps at each step, from a fuzzy idea to production. Each one exists to catch a different kind of mistake.
- **Is it any good? Ten evaluation ideas:** AI output varies from run to run, so you measure it over many examples. The ten follow newsletter.systemdesign.one #212; human review is the check on the judge.
- **Owning it in production:** Shipping is the start: releases, data, accountability and being able to explain a result.
- **Cross-cutting:** True of every AI feature, whatever you build.
- Scenario "A normal request": ends with 200 OK: the answer is back with you
- Scenario "Rate limit reached": ends with 429 Too Many Requests: wait, then retry
- Scenario "A guardrail blocks it": ends with 403 Forbidden: blocked before the model saw it
