# Delivery: Write and commit

> Audio id: `dl-code`. Save the NotebookLM audio as `audio/dl-code.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on every change starts on a laptop: a branch, a few commits, and quick checks that run before anything leaves your machine.

## Write and commit

Every change starts on a laptop: a branch, a few commits, and quick checks that run before anything leaves your machine.

**Choice on the page: Change.** Options: New feature, Hotfix, Dependency update (bot).

**Warnings the page shows for some combinations:**
- semantic-release reads commit messages to choose the version, so a mistyped prefix ships the wrong number. Enforce Conventional Commits with a commit-msg hook and squash-merge titles.
- Let the bot auto-merge patch updates that pass CI, group minor ones, and review major versions by hand: their changelogs list breaking changes.

### New feature (Feature)

A developer builds something new, such as a redesigned checkout. It ships hidden behind a feature flag, so it can reach production before anyone sees it.

**Why it exists:** Most changes are features. Following one end to end shows every stage of the pipeline, including the last one people forget: releasing it to users separately from deploying it.

**Analogy:** Building a new room in a house you live in: the work happens behind a closed door until it is ready to open.

**Gotchas:**
- A branch that lives for weeks drifts away from main and ends in a painful merge conflict. Merge small slices daily and hide unfinished parts behind a flag.
- Feature work mixed with refactoring makes review slow and rollbacks risky. Split them into separate pull requests.
- "Works on my machine": a missing environment variable or a different Node version fails in CI with exit code 1. Pin tool versions in the repository.

**Standard or tool:** Git (branches and commits). Git is the de facto standard for source control; GitHub, GitLab and Bitbucket host it with their own pull request tools.

### Hotfix

An urgent fix for a bug that users are hitting in production right now. It takes the same path as any change, just smaller and faster.

**Why it exists:** Production breaks. A team that can only fix it by skipping its own checks turns one incident into two, so the hotfix path should be the normal pipeline, kept short by keeping the change tiny.

**Analogy:** A paramedic follows the same hospital procedures as everyone else, just with the lights on.

**Gotchas:**
- Skipping CI "just this once" is how a typo becomes a second outage. Keep the pipeline fast enough that nobody wants to skip it.
- Rolling back the bad deploy is often faster than writing a fix. Restore service first, then fix calmly.
- In GitFlow, a hotfix merged into main but not into develop comes back with the next release.

**Standard or tool:** Practice (incident fix through the normal pipeline). Not a standard: a team habit. Trunk-based teams fix forward on main; GitFlow defines a separate hotfix branch.

### Dependency update (bot) (Dependency)

A bot such as Renovate or Dependabot notices a newer version of a library and opens a pull request to upgrade it.

**Why it exists:** Libraries get security fixes every week. Updating by hand falls behind, and a year of skipped updates turns into a risky big-bang upgrade.

**Analogy:** A subscription that delivers spare parts before the old ones wear out.

**Gotchas:**
- Auto-merging without good tests ships breaking changes silently. Only auto-merge what CI can actually verify.
- A flood of one-PR-per-library updates gets ignored. Group minor updates and schedule them weekly.
- Lockfile-only updates can still change behaviour: a transitive dependency moves too.

**Standard or tool:** Tool family (Renovate, Dependabot). Both read your manifest and lockfile and open pull requests; Dependabot is built into GitHub, Renovate runs on many hosts.

### Pre-commit hooks (Git hooks)

Small scripts Git runs on your laptop before a commit or push: format the code, lint it, run the tests for the files you changed.

**Why it exists:** Catching a lint error in two seconds on your machine beats waiting ten minutes for CI to report it. Hooks keep obvious mistakes out of the shared history.

**Analogy:** Checking your pockets for keys before the front door locks behind you.

**Gotchas:**
- Hooks are local and can be skipped with --no-verify. They are a convenience; CI is the gate that cannot be skipped.
- A slow hook (the full test suite) trains people to bypass it. Run only checks on staged files.
- A hook that exits with code 1 aborts the commit, which confuses people who do not know hooks exist. Print a clear message.

**Standard or tool:** Git hooks; tool family (husky, lint-staged, lefthook, pre-commit). Hooks are a built-in Git feature; these tools install and share them across a team.

### Conventional Commits (Commit format)

A simple format for commit messages: a type such as feat or fix, an optional scope, then a short summary. Tools can read it to pick version numbers.

**Why it exists:** Free-form messages cannot be automated. With a type on every commit, a tool can tell that feat means a new minor version, fix a patch, and a breaking change a major one.

**Analogy:** Labelling moving boxes by room so the movers know where each one goes without opening it.

**Gotchas:**
- With squash merging, the pull request title becomes the commit message. Lint the PR title, not just local commits.
- A missing ! or BREAKING CHANGE footer releases a breaking change as a minor version, and users' builds fail on upgrade.
- Enforce it with a commit-msg hook (commitlint); otherwise the format decays within weeks.

**Standard or tool:** Conventional Commits 1.0.0. A community specification, aligned with Semantic Versioning; read by semantic-release, commitlint and changelog generators.
