# AI: Where you work with AI

> Audio id: `ai-surfaces`. Save the NotebookLM audio as `audio/ai-surfaces.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the path most developers take: chat in a desktop app, then an agent in the terminal, then agents that work on a remote machine while you do something else.

## Where you work with AI

The path most developers take: chat in a desktop app, then an agent in the terminal, then agents that work on a remote machine while you do something else.

**Choice on the page: Where you work.** Options: Desktop or web chat app, Terminal coding agent, Remote or cloud agent.

**Warnings the page shows for some combinations:**
- A terminal agent runs commands as you. Keep approval prompts or a sandbox on for anything that deletes, publishes or spends money, and keep secrets out of files it can read.
- A remote agent has its own machine, network and credentials. Give it the narrowest ones that work, and review its pull request like any other.

### Desktop or web chat app (Desktop app)

A chat window where you ask, paste or attach things, and read the answer. You carry results back into your project yourself.

**Why it exists:** It is the lowest-risk way to start: nothing changes on your machine unless you copy it there. Projects, memory and connectors add your own context.

**Analogy:** Asking a knowledgeable colleague across the table: great advice, but you still do the typing.

**Gotchas:**
- A very long chat gets slow, costly and forgetful: start a new one for a new topic.
- Pasting secrets or customer data sends it to the provider. Check your plan's data terms first.
- The app can sound certain and be wrong. Verify facts, commands and package names before running them.

**Standard or tool:** Claude, ChatGPT, Gemini apps. Products differ in names and limits; the ideas above carry over.

### Terminal coding agent (Terminal agent)

An AI that works inside your project folder. It reads files, edits them and runs commands, checking its own results and asking you before risky steps.

**Why it exists:** Copying code back and forth does not scale. An agent with access to the repository can search it, run the tests and fix what fails.

**Analogy:** A contractor working in your house: far more useful than advice by phone, and you decide which rooms are open.

**Gotchas:**
- It has your user's access: a mistaken command can delete work. Commit first, and keep approvals on for destructive commands.
- Exit code 0 is not proof. Ask for the command output and check the behaviour yourself.
- Text it reads from web pages or files can contain instructions (prompt injection).

**Standard or tool:** Claude Code, Codex CLI, Gemini CLI, OpenCode. All follow the same loop; permission and config details differ.

### Remote or cloud agent (Remote agent)

An agent running on a machine in the cloud. You give it a task, close your laptop, and come back to a branch or a pull request.

**Why it exists:** Long tasks should not depend on your computer staying awake, and several can run at once in separate sandboxes.

**Analogy:** Sending work to another office: you get a finished draft back, so the brief has to be good.

**Gotchas:**
- A vague task costs a full run before you find out. State the goal, the limits and how to verify.
- A 403 from a package registry or API usually means the sandbox network policy blocks it.
- Parallel agents editing the same files produce merge conflicts. Split work by files.

**Standard or tool:** Claude Code on the web, Codex cloud, GitHub Copilot coding agent. Check each one's sandbox, network and data-retention settings.
