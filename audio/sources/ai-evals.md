# AI: Is it any good? Ten evaluation ideas

> Audio id: `ai-evals`. Save the NotebookLM audio as `audio/ai-evals.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on aI output varies from run to run, so you measure it over many examples. Start with the first three charts: is the difference real, can you trust the judge, and does it work every time? The ten follow newsletter.systemdesign.one #212; human review is the check on the judge.

## Is it any good? Ten evaluation ideas

AI output varies from run to run, so you measure it over many examples. Start with the first three charts: is the difference real, can you trust the judge, and does it work every time? The ten follow newsletter.systemdesign.one #212; human review is the check on the judge.

**Interactive widget: Is version B really better, or just lucky?.** Each bar shows where the true pass rate probably lies (95% range). Few examples make wide bars.

**Interactive widget: Does the judge agree with people?.** Twenty answers, each labelled by a person and scored 1 to 10 by a judge model. Move the pass mark and watch which mistakes you get.

**Interactive widget: Works once, or works every time?.** The same agent looks great or poor depending on which question you ask about repeated tries. This assumes each try is independent.

**Interactive widget: Retrieval metrics: hit rate, recall, precision, MRR, NDCG.** A search returned eight chunks for one question. Mark which are actually relevant, change K, and watch each metric react.

**Interactive widget: Pairwise comparison and Elo rating.** Say which of two answers is better. Beating a stronger rival moves the rating more than beating a weaker one.

**Interactive widget: Popular benchmarks, and what each one really tests.** A benchmark score only tells you about the kind of task in that benchmark. Scores move monthly, so none are listed here.

### 1. Evals

Structured tests of how well a model or AI feature does a task. They give a score you can compare over time.

**Why it exists:** Answers vary from run to run and often have no single right one, so an ordinary pass/fail test is not enough.

**Analogy:** Tasting several bowls from a batch of soup rather than trusting one spoonful.

**Gotchas:**
- One run proves little: repeat and compare.
- Errors such as timeouts or 429s must be recorded, not silently scored as wrong answers.

**Standard or tool:** Unit tests, for behavior that varies. Evals cover summaries, safety, accuracy and task completion.

### 2. Benchmarks

Public, fixed sets of tasks used to compare models with each other.

**Why it exists:** They give a shared yardstick for a first shortlist of models.

**Analogy:** A standardized exam: useful for ranking, silent about how someone does your job.

**Gotchas:**
- Contamination: tasks that leak into training data inflate scores.
- Saturation: when every model scores near the top, it no longer separates them.
- A run that crashes or times out may count as a failure or be excluded; check which.

**Standard or tool:** Public leaderboards. Open the table below this band for popular ones.

### 3. Test dataset (3. Dataset)

Your own collection of inputs to run the model on, ideally with what a good answer looks like.

**Why it exists:** Only your examples show whether it works for your users.

**Analogy:** A driving test route made of the streets you actually drive.

**Gotchas:**
- Include hard, odd and hostile inputs, not only happy paths.
- Tuning prompts on the same cases you report overfits: hold some out.

**Standard or tool:** Golden set / eval set. Start with 20 real failures; grow from production.

### 4. Rubric

A written scoring guide: separate questions about an answer, such as is it safe, correct, complete and on topic.

**Why it exists:** "Good" means different things to different graders until it is spelled out.

**Analogy:** A marking scheme for an essay.

**Gotchas:**
- Vague criteria such as "is helpful" give noisy scores.
- HealthBench Professional, for example, scores safety, accuracy, completeness and context with physician-written rubrics.
- One blended score hides a safety failure behind good style: keep criteria separate.

**Standard or tool:** Analytic rubric. Pass/fail criteria are easier to agree on than 1-10 scales.

### 5. LLM as a judge (5. LLM judge)

Ask a model to grade another model's answer against your rubric.

**Why it exists:** It can grade thousands of open-ended answers that no exact-match check could.

**Analogy:** A teaching assistant marking with the professor's answer guide.

**Gotchas:**
- Judges favour longer and confident answers, and often whichever is shown first.
- Check the judge against human labels before trusting it.
- Use code, not a judge, for anything code can check (valid JSON, a status 200).
- Judges tend to favor longer, more confident answers, their own model family, and whichever answer came first: swap the order and rerun.
- Scores vary between runs: take the majority of several. Setting temperature to 0 helps where the API still accepts it.

**Standard or tool:** Model-graded evals. A cheaper model often works once the rubric is precise.

### Human review (Humans)

People read a sample of answers and score them. Their labels are the standard the automated graders are checked against.

**Why it exists:** Only people, ideally experts in the subject, can say what counts as right in your domain.

**Analogy:** A head chef tasting the dish before trusting the recipe card.

**Gotchas:**
- Two reviewers often disagree; measure agreement and tighten the rubric.
- It is slow and costly, so sample rather than read everything.

**Standard or tool:** Human annotation / error analysis. Reading real outputs is where most insight comes from.

### 6. Pairwise comparison and Elo (6. Elo)

Show two answers to the same question and pick the better one. Many such matches add up to a ranking.

**Why it exists:** Choosing between two is easier and more consistent than giving a score out of ten.

**Analogy:** Chess ratings: you learn who is stronger from who beats whom.

**Gotchas:**
- A ranking says which is preferred, not whether either is good enough.
- Randomize which answer appears first and hide the model names.
- Arena (formerly LMArena) fits all votes at once with a Bradley-Terry model rather than updating Elo after each match.

**Standard or tool:** Arena-style leaderboards. Public arenas rank by crowd votes, which reward style as well as substance.

### 7. RAG evals

Test a search-then-answer system in two halves: did it fetch the right text, and did it answer well from it?

**Why it exists:** The fix for bad retrieval is completely different from the fix for bad writing.

**Analogy:** Checking both that the librarian brought the right book and that you read it correctly.

**Gotchas:**
- An answer can be faithful to a wrong or outdated document: faithfulness is not correctness.
- A low rejection rate can mean it guesses; a high one that it gives up too easily. Include unanswerable questions.
- Faithfulness is the share of claims the context supports; hallucination rate is 1 minus it. Also check it says "I don't know" when the context has no answer.

**Standard or tool:** Ragas and similar libraries. Try the metrics in the table below this band.

### 8. Agentic evals (8. Agents)

Test an agent on whole tasks: did it end in the right state, and did it get there sensibly and safely?

**Why it exists:** An agent can write a convincing report of work it did not do.

**Analogy:** Judging a removal company by where the furniture ended up, not by what they said.

**Gotchas:**
- Reset the environment between runs, or one task leaks into the next.
- A single successful run proves little; report the success rate.
- Agents sometimes game the check, for example by editing the test.
- Named agent benchmarks: OSWorld (operating a computer), GAIA (general assistant tasks), MLE-bench (ML engineering), AgentDojo (resisting prompt injection).

**Standard or tool:** Task-based harnesses (such as Terminal-Bench style). Grade outcomes first, transcripts second.

### 9. Regression testing (9. Regression)

Rerun the same eval set after every change to a prompt, model or tool, and compare with the last result.

**Why it exists:** A fix for one question often breaks three others.

**Analogy:** Rechecking every light in the house after rewiring one room.

**Gotchas:**
- Outputs vary, so small changes may be noise: run more cases or repeats.
- Read which cases flipped, not only the average.
- Judge drift: the grader itself changes. Pin its exact model ID and prompt, and recheck it against human labels.

**Standard or tool:** Evals in CI. The same idea as software regression tests.

### 10. Guardrails

Guardrails block unsafe inputs and outputs while the app runs. Guardrail evals test that they catch what they should and nothing else.

**Why it exists:** An untested filter gives a feeling of safety without the fact of it.

**Analogy:** A smoke alarm: press the test button, and notice if toast sets it off.

**Gotchas:**
- Lowering misses usually raises false blocks: choose the balance on purpose.
- Attackers adapt, so add new attacks to the set regularly.
- Measure three things: legitimate requests let through, harmful ones blocked, and delay added.

**Standard or tool:** Red teaming and safety evals. Test other languages and encodings, not just plain English.

### How many examples are enough (Sample size)

A score from a few examples can move a lot by luck. More examples make it steadier, and small improvements need many.

**Why it exists:** Otherwise you ship a change because of a lucky run, or drop a good one after an unlucky run.

**Analogy:** Tossing a coin ten times and getting seven heads does not make it a bad coin.

**Gotchas:**
- Comparing two versions on the same examples, case by case, needs far fewer than comparing two totals.
- Running one example ten times tells you about its luck, not about your users' variety. You need both.

**Standard or tool:** Confidence interval, paired comparison. Report the range next to every score.
