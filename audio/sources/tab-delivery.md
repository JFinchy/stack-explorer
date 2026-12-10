# Delivery tab: overview

> Audio id: `tab-delivery`. Save the NotebookLM audio as `audio/tab-delivery.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how a code change travels from a laptop through review, CI, versioning and deploy strategies to users, and how teams limit damage when it is bad.

## The Delivery tab at a glance

- **Write and commit:** Every change starts on a laptop: a branch, a few commits, and quick checks that run before anything leaves your machine.
- **Branches and pull requests:** How work gets from your branch into the shared main branch: the branching strategy, code review and the rules that protect main.
- **Continuous integration:** Automated jobs that run on every pull request. Independent jobs run side by side, then one build makes the artifact every environment will use.
- **Versioning and release:** Turning merged commits into a numbered release: the version, the changelog, and a signed artifact stored in a registry.
- **Deploy:** Moving the artifact into running environments: staging first, then production, with a strategy that limits the damage if the new version is bad.
- **Progressive delivery:** Deploying is not releasing: the code can sit in production switched off, then reach users a slice at a time.
- **Observe and respond:** After the release: watch what users experience, page someone when it breaks, and learn from every incident.
- **Cross-cutting:** Measured and enforced across the whole pipeline.
- Scenario "Everything passes: released": ends with ✓ live: the change reaches users
- Scenario "Reviewer requests changes": ends with ✗ changes requested: back to the author
- Scenario "A unit test fails in CI": ends with ✗ fail: a unit test broke, merging is blocked
- Scenario "Bad version: automatic rollback": ends with ✗ rollback: error rate over the limit, previous version restored
- Scenario "Feature misbehaves: flag turned off": ends with ✓ kill switch: feature off in seconds, no redeploy
