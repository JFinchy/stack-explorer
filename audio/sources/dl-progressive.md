# Delivery: Progressive delivery

> Audio id: `dl-progressive`. Save the NotebookLM audio as `audio/dl-progressive.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on deploying is not releasing: the code can sit in production switched off, then reach users a slice at a time.

## Progressive delivery

Deploying is not releasing: the code can sit in production switched off, then reach users a slice at a time.

**Interactive widget: Feature flag targeting.** Decide who sees the new checkout. Each user lands in a stable bucket, so raising the percentage only ever adds people.

**Warnings the page shows for some combinations:**
- Trunk-based development merges unfinished work every day. Without feature flags, half-built features reach users as soon as main is deployed.
- With flags off, deploying and releasing are the same moment: every user gets the change as soon as it is in production, and undoing it means another deploy.

### Feature flag rollout (Feature flags)

An on/off switch around new code, controlled from a dashboard. The code is already in production; the flag decides who sees it: staff first, then 10% of users, then everyone.

**Why it exists:** It separates deploying (code reaches servers) from releasing (users get the feature). Releases become gradual, targeted and instantly reversible without a new deploy.

**Analogy:** A dimmer switch rather than a light switch: you bring the light up slowly, and you can turn it off at any moment.

**Gotchas:**
- Always pass a safe default. If the flag service is unreachable (a timeout or 503), the code must fall back to the old behaviour.
- Bucketing by a random number per request shows a user the feature on one page and not the next. Bucket by a stable user id.
- Every flag doubles the paths to test. Remove a flag as soon as the rollout is finished.

**Standard or tool:** OpenFeature (CNCF); tools (LaunchDarkly, Unleash, Flagsmith, GrowthBook, AWS AppConfig). OpenFeature is a vendor-neutral flag API, so you can switch providers without changing call sites.

### Dark launch

New code runs in production on real traffic, but its results are thrown away or only logged. Users keep seeing the old behaviour while you measure the new one.

**Why it exists:** Load and edge cases from real users are hard to fake. Running the new path silently shows how it performs before anyone depends on it.

**Analogy:** A new chef cooking every order in the back kitchen while the old chef's plates still go out to diners.

**Gotchas:**
- Shadow calls double the load on shared systems. Sample a percentage of requests.
- Never shadow writes with side effects (charging a card, sending an email) without a dry-run mode.
- Errors in the shadow path must be caught; an unhandled rejection can crash the process and take the real path with it.

**Standard or tool:** Practice (dark launching, shadow traffic, traffic mirroring). Service meshes such as Istio can mirror traffic; most teams use a flag in code.
