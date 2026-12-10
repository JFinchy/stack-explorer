# Delivery: Observe and respond

> Audio id: `dl-operate`. Save the NotebookLM audio as `audio/dl-operate.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on after the release: watch what users experience, page someone when it breaks, and learn from every incident.

## Observe and respond

After the release: watch what users experience, page someone when it breaks, and learn from every incident.

### Flag lifecycle and cleanup (Flag cleanup)

Each flag gets an owner, a type and an expiry. Release flags are deleted, code included, once the feature is fully on.

**Why it exists:** Forgotten flags pile up into dead branches nobody dares to remove. Kinds differ too: release flags are temporary, kill switches and permission flags can live for years.

**Analogy:** Taking down the scaffolding once the building is finished.

**Gotchas:**
- An old flag flipped by accident can resurrect code paths that no longer work with today's data.
- Removing the flag from the dashboard before the code leaves the code reading a missing flag, which silently returns the default.
- Mixing experiment, release and permission flags in one list hides which ones are safe to delete.

**Standard or tool:** Practice (flag types: release, experiment, ops, permission). The categories come from Pete Hodgson's widely cited article on feature toggles; flag tools add stale-flag reports.

### Monitoring and observability (Observability)

Metrics, logs and traces from production, with dashboards and alerts. They tell you whether a release made things better or worse for real users.

**Why it exists:** A deploy is only safe if you can see its effect within minutes. Without that, problems surface as customer complaints hours later.

**Analogy:** A car's dashboard and warning lights.

**Gotchas:**
- Dashboards without deploy markers make it hard to connect a spike to a release. Annotate every deploy.
- Averages hide pain: a fine average latency can hide a p99 of 8 seconds. Watch percentiles.
- Alerts on every 5xx page people at night for nothing. Alert on user impact over a window, not single errors.

**Standard or tool:** OpenTelemetry (CNCF); tools (Prometheus, Grafana, CloudWatch, Datadog, Honeycomb). OpenTelemetry is the vendor-neutral standard for emitting traces, metrics and logs.

### SLOs and error budgets (SLO)

A target such as "99.9% of checkout requests succeed in under 1 second over 30 days". The 0.1% you are allowed to miss is the error budget.

**Why it exists:** It gives product and engineering a shared rule: while budget remains, ship freely; when it runs out, slow down and fix reliability.

**Analogy:** A monthly spending allowance: spend it on risk, but when it is gone, you stop.

**Gotchas:**
- A 100% target is impossible and freezes all change. Pick what users actually need.
- Measuring at the server misses failures users see (DNS, CDN, the browser). Measure as close to the user as you can.
- Alerting when the budget is gone is too late. Alert on burn rate: how fast it is being spent.

**Standard or tool:** Practice (Google SRE books); OpenSLO specification. Popularised by Google's Site Reliability Engineering books; OpenSLO is a vendor-neutral format for defining SLOs.

### On-call and incident response (On-call)

When an alert fires, the on-call engineer is paged, declares an incident if needed, and the first goal is to restore service, often by rolling back or turning off a flag.

**Why it exists:** Outages are inevitable; a clear routine for who responds and how keeps them short and calm.

**Analogy:** A fire drill: everyone knows their role before the alarm rings.

**Gotchas:**
- Debugging live before rolling back extends the outage. Restore service first.
- Alerts without a runbook leave a half-awake engineer guessing at 3 a.m.
- Unowned alerts that fire every night lead to pages being ignored, including the real one.

**Standard or tool:** Practice; tools (PagerDuty, incident.io, Rootly, status pages). Incident roles such as incident commander come from emergency services practice, adapted by SRE teams.

### Blameless postmortem (Postmortem)

After an incident, the team writes down what happened, why it was possible and what will change, without blaming individuals.

**Why it exists:** People hide mistakes when they fear blame, so the same failure happens again. Focusing on the system finds the missing test, alert or guard rail.

**Analogy:** Air accident investigations: the goal is safer planes, not punishing pilots.

**Gotchas:**
- "Human error" as the root cause ends learning. Ask why the system let the error through.
- Action items without owners and dates never happen.
- Writing it a week later loses details. Draft it within two working days.

**Standard or tool:** Practice (Google SRE, Etsy's blameless culture). A cultural practice; incident tools generate timelines to start the document.
