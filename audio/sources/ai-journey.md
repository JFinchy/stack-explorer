# AI: AI through the journey of a change

> Audio id: `ai-journey`. Save the NotebookLM audio as `audio/ai-journey.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on which AI process helps at each step, from a fuzzy idea to production. Each one exists to catch a different kind of mistake.

## AI through the journey of a change

Which AI process helps at each step, from a fuzzy idea to production. Each one exists to catch a different kind of mistake.

### 1. Question the idea (Question it)

Before building, have the AI interview you until the goal, the limits and the unknowns are clear.

**Why it exists:** The costliest mistake is building the wrong thing well.

**Analogy:** A good architect asks how you live before drawing a house.

**Gotchas:**
- If it agrees with everything, ask it to argue against the plan.
- Write the answers down; a new session will not remember them.

**Standard or tool:** Agent skills and team habits. Tool names differ; write the step down as a reusable skill or checklist.

### 2. Plan and slice (Plan and slice)

Turn the idea into a short spec and small tasks that can each be finished and checked on their own.

**Why it exists:** Small tasks fit in one context window and fail cheaply.

**Analogy:** Cutting a long road into stretches with milestones.

**Gotchas:**
- Two agents on one file will conflict.
- Review the plan before the code: it is far cheaper to change.

**Standard or tool:** Agent skills and team habits. Tool names differ; write the step down as a reusable skill or checklist.

### 3. Write the test first (Test first)

Have it write a failing check that describes the behaviour, before the code exists.

**Why it exists:** It gives the agent a target it can run, instead of its own opinion that the work is done.

**Analogy:** Drawing the target before shooting.

**Gotchas:**
- Watch for tests changed to match buggy code.
- A test that passes before the change proves nothing.

**Standard or tool:** Agent skills and team habits. Tool names differ; write the step down as a reusable skill or checklist.

### 4. Build in small steps (Build)

Let the agent implement one task, running the checks as it goes.

**Why it exists:** Feedback while building beats a large review at the end.

**Analogy:** Cooking with tasting, not tasting once at the table.

**Gotchas:**
- Ask it to diagnose before fixing, or it patches symptoms.
- Scope creep: say what not to touch.

**Standard or tool:** Agent skills and team habits. Tool names differ; write the step down as a reusable skill or checklist.

### 5. Verify for real (Verify)

Run the app and look, not only the tests: screenshots, real requests, actual output.

**Why it exists:** Green tests can sit beside a broken screen.

**Analogy:** A test drive after the garage says it's fixed.

**Gotchas:**
- "Should work" means it was not run.
- Some things still need a person: keep a manual-testing list.

**Standard or tool:** Agent skills and team habits. Tool names differ; write the step down as a reusable skill or checklist.

### 6. Review with fresh eyes (Review)

A second agent or model that did not write the code reads the change and looks for problems, then a person approves.

**Why it exists:** Authors miss their own assumptions, and so do models.

**Analogy:** A proofreader who has not seen the drafts.

**Gotchas:**
- Verify each finding; reviewers report false positives.
- AI review supports a human owner, it does not replace one.

**Standard or tool:** Agent skills and team habits. Tool names differ; write the step down as a reusable skill or checklist.

### 7. Hand off and remember (Hand off)

Write down where things stand so the next session, model or person can continue.

**Why it exists:** Context is lost when a session ends or fills up.

**Analogy:** A shift-change note on a hospital ward.

**Gotchas:**
- Record dead ends, or they get tried again.
- Stale notes mislead: check them against the code.

**Standard or tool:** Agent skills and team habits. Tool names differ; write the step down as a reusable skill or checklist.

### 8. Watch and improve (Watch)

In production, watch errors, cost and answer quality, and turn each failure into a new test case.

**Why it exists:** AI features drift as models, prompts and users change.

**Analogy:** A gardener who keeps checking after planting.

**Gotchas:**
- Without logs you cannot reproduce a bad answer.
- Logs may hold personal data: redact and set retention.

**Standard or tool:** Agent skills and team habits. Tool names differ; write the step down as a reusable skill or checklist.
