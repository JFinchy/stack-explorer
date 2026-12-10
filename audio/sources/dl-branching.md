# Delivery: Branches and pull requests

> Audio id: `dl-branching`. Save the NotebookLM audio as `audio/dl-branching.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how work gets from your branch into the shared main branch: the branching strategy, code review and the rules that protect main.

## Branches and pull requests

How work gets from your branch into the shared main branch: the branching strategy, code review and the rules that protect main.

**Choice on the page: Branching strategy.** Options: Trunk-based development, GitHub flow, GitFlow.

**Interactive widget: Branching strategies side by side.** The same two features and one hotfix, drawn as commit graphs. Compare how long work stays away from main.

**Warnings the page shows for some combinations:**
- GitFlow's long-lived develop and release branches suit software shipped in versions, like apps and libraries. Teams deploying a web service several times a day usually find trunk-based development or GitHub flow faster.
- Trunk-based development merges unfinished work every day. Without feature flags, half-built features reach users as soon as main is deployed.
- Without a merge queue, two pull requests can each pass CI and still break main together. Busy repositories need it most.
- Let the bot auto-merge patch updates that pass CI, group minor ones, and review major versions by hand: their changelogs list breaking changes.
- A GitFlow hotfix branches from main and must be merged back into both main and develop, or the next release brings the bug back.

### Trunk-based development (Trunk-based)

Everyone merges small changes into one main branch at least once a day. Unfinished work is hidden behind feature flags instead of living on long branches.

**Why it exists:** The longer code stays on a branch, the harder it is to merge and the later problems show up. Integrating daily keeps main always releasable and makes continuous deployment possible.

**Analogy:** Washing each dish right after you use it instead of facing a sink full on Sunday.

**As a choice:** One shared main branch, merged into every day; flags hide unfinished work.

Pros:
- Fewest merge conflicts
- Main is always deployable
- Enables continuous deployment

Cons:
- Needs strong CI and tests
- Needs feature flags for big work

**Best for:** Web services deployed many times a day by teams with good automated tests.

**Gotchas:**
- It needs fast, reliable CI and good tests. On a flaky pipeline, people stop merging daily and branches grow again.
- Without feature flags, half-built features reach users as soon as main deploys.
- Very large teams add short-lived release branches for hardening, but nothing is developed on them.

**Standard or tool:** Practice (trunkbaseddevelopment.com; DORA research). A practice, not a tool. DORA's research links it with higher delivery performance.

### GitHub flow

Each change gets its own branch off main and a pull request. After review and passing checks it merges into main, which is deployed.

**Why it exists:** It adds just enough structure for review without extra long-lived branches. Main stays deployable, and every change is discussed in one place.

**Analogy:** Drafting a letter on a separate sheet, getting it proofread, then copying it into the final book.

**As a choice:** A short branch and a pull request per change, merged into a main branch that is always deployable.

Pros:
- Simple to learn
- Review on every change
- Fits continuous delivery

Cons:
- Branches can grow long without discipline
- No built-in place to stabilise a release

**Best for:** Most web teams: the default on GitHub and similar hosts.

**Gotchas:**
- Branches that stay open for a week drift into trunk-based's opposite. Keep pull requests small and short-lived.
- If main is not deployed automatically after merge, finished work piles up undeployed and the next deploy is risky.
- Two pull requests can pass separately and break main together; a merge queue fixes that.

**Standard or tool:** Practice (described in GitHub's docs). Named after GitHub but works on any Git host; GitLab and Bitbucket use the same pull or merge request model.

### GitFlow

Features branch from a develop branch. Releases are stabilised on release branches, then merged into main and tagged. Urgent fixes branch from main.

**Why it exists:** It was designed for software shipped as numbered versions, where several versions are supported at once and each release needs a hardening period.

**Analogy:** A publisher with a manuscript in editing, the next edition at the printer and the current edition in shops, all at the same time.

**As a choice:** develop, feature, release and hotfix branches around a tagged main.

Pros:
- Clear home for each release
- Supports several maintained versions

Cons:
- Slow for continuous delivery
- More merges and more conflicts
- Hard to keep branches in sync

**Best for:** Mobile apps, desktop software and libraries released as versions on a schedule.

**Gotchas:**
- Its author added a note in 2020 recommending simpler flows for continuously delivered web apps.
- Long-lived develop and release branches delay integration, so conflicts and bugs surface late.
- Hotfixes must be merged into both main and develop; forgetting develop brings the bug back in the next release.

**Standard or tool:** Practice (Vincent Driessen, 2010; git-flow tooling). A widely copied branching model, not a standard; GitLab flow and release-branch variants are lighter alternatives.

### Pull request and code review (Pull request)

A request to merge your branch into main. Teammates review the diff, automated checks report their results, and it merges only when both are green.

**Why it exists:** A second pair of eyes catches bugs, spreads knowledge of the code, and leaves a record of why each change was made.

**Analogy:** A co-pilot reading the checklist back before take-off.

**Gotchas:**
- Huge pull requests get rubber-stamped. Reviews work best under about 400 changed lines.
- A review that waits a day blocks the author. Agree on a response time, for example within four working hours.
- Approving with red checks, or merging past a failed required check, is how broken code reaches main.

**Standard or tool:** Platform feature (GitHub pull requests, GitLab merge requests, Bitbucket). Not a Git feature: each host implements review its own way, with similar concepts.

### CODEOWNERS

A file that maps folders to the teams responsible for them. When a pull request touches those files, the owning team is asked to review automatically.

**Why it exists:** In a large codebase nobody knows who should review what. Ownership makes the right experts review risky areas such as payments or infrastructure.

**Analogy:** The sign on each office door saying who to ask about that department.

**Gotchas:**
- The last matching line wins, so a catch-all rule must come first.
- An owner team with no active members blocks every pull request that needs its approval.
- Owners are only required reviewers if branch protection or a ruleset says so.

**Standard or tool:** Platform feature (GitHub, GitLab, Bitbucket CODEOWNERS). Same file name and similar syntax on the major hosts; details of matching differ.

### Branch protection and rulesets (Protect main)

Rules on the main branch: nobody pushes to it directly, and a merge needs approved reviews and passing checks.

**Why it exists:** Without rules, one tired push can skip every check. Protection turns the team's agreements into settings the host enforces.

**Analogy:** A bank vault that opens only when two keyholders and the timer agree.

**Gotchas:**
- A required check that is renamed in the workflow never reports, and every pull request waits forever on "Expected - waiting for status".
- Admins can often bypass the rules. Decide whether that is allowed and log it.
- Rules that differ between repositories surprise people. Organisation-wide rulesets keep them consistent.

**Standard or tool:** Platform feature (GitHub rulesets and branch protection, GitLab protected branches). Each host has its own settings; the idea of protected main branches is universal.

### Merge queue

Approved pull requests wait in line. Each one is tested again on top of the latest main plus everything ahead of it, then merged automatically.

**Why it exists:** Two pull requests can each pass CI and still break main when combined. The queue tests the combination before it lands, so main stays green on busy repositories.

**Analogy:** A traffic light at a merge lane: cars join one at a time instead of all at once.

**Gotchas:**
- Workflows that do not listen for the merge_group event never report, and the queue waits until it times out.
- A slow pipeline makes the queue a bottleneck. Queues batch several pull requests per run to keep up.
- One flaky test ejects innocent pull requests from the queue. Fix or quarantine flaky tests quickly.

**Standard or tool:** Platform feature (GitHub merge queue, GitLab merge trains, Mergify, Graphite). Different names, same idea: test the merge result before it reaches main.
