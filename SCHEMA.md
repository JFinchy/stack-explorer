# Stack Explorer catalog schema (the contract)

All content lives in `window.CATALOG`. Rendering code never hard-codes content: to add a
component, add a node entry (and, if it should appear in the diagram, a reference in a layer row).
`check.mjs` enforces everything marked **(checked)**.

Files load as classic `<script>` tags (no ES modules, so `index.html` works from `file://`).
Each content file calls `CATALOG.addNodes({...})` (or `addQuestions`) and nothing else.

```
js/catalog/core.js               bootstrap: window.CATALOG + add* helpers
js/catalog/structure-infra.js    layers, pickers, toggles, widgets, flows, rules (infra + system design)
js/catalog/structure-frontend.js same for the Frontend tab (Phase 5)
js/catalog/structure-delivery.js same for the Delivery tab, plus readiness stages/items live in structure-readiness.js
js/catalog/structure-security.js same for the Security tab (sec-blocks layer, security widgets, hardening items)
js/catalog/structure-start.js  same for the Start here tab
js/catalog/structure-computers.js same for the Computers tab
js/catalog/structure-containers.js same for the Containers tab
js/catalog/structure-ai.js     same for the AI tab
js/catalog/structure-llm.js    same for the LLMs tab
js/catalog/examples.js           worked examples (Opus)
js/catalog/content/*.js          one file per content agent (sec-*.js for Security scenarios, diagrams, building blocks, layer attacks)
```

**Ids are public.** Tab hashes, widget ids and question ids appear in links (`#frontend/widget:crp-simulator`,
`#system-design/question:url-shortener`), so renaming one breaks links from other apps.

---

## 1. Node (`CATALOG.nodes[id]`)

| field | type | rule |
|---|---|---|
| `id` | string | kebab-case, equals its key **(checked)** |
| `tab` | `"infra"` \| `"system-design"` \| `"frontend"` \| `"delivery"` \| `"security"` \| `"start"` \| `"computers"` \| `"containers"` \| `"ai"` \| `"llm"` | **(checked)** |
| `layer` | layer id | must exist in `CATALOG.layers` **(checked)**. This is the node's *home* for the concept index; the diagram position comes from layer `rows`. |
| `kind` | `"component"` \| `"wall"` \| `"pattern"` | **(checked)**. component = a real thing you deploy/run (solid border). wall = traffic filter you pass *through* (full-width hatched bar). pattern = a technique or idea (dotted border). |
| `name` | string | full name, e.g. "Application Load Balancer" |
| `short` | string | ≤ 14 chars, shown on chips at narrow widths **(checked)** |
| `icon` | string | one emoji |
| `plainEnglish` | string | 1–2 sentences, ≤ 260 chars, no unexplained acronyms in the first sentence **(checked: length)** |
| `whyItExists` | string | 1–3 sentences: the problem it solves |
| `analogy` | string | one everyday comparison |
| `connects` | `{ from: id[], to: id[] }` | upstream / downstream, every id resolves **(checked)**. Ids may point to other tabs. |
| `config` | `{ format, title, value }` | `format`: `"yaml"` \| `"json"` \| `"code"`. For yaml/json `value` is an object (rendered as a collapsible, color-coded tree). For code, `value` is a string and add `lang`. **No real secrets, account ids or keys** – use `123456789012`, `example.com`, `EXAMPLE` **(checked)** |
| `gotchas` | string[] | 2–5 items; at least one names an HTTP status or runtime error mode **(checked: ≥2)** |
| `gcp` | `{ name, note }` | required for `tab` infra / system-design **(checked)**; forbidden on frontend/delivery/security/start/computers/containers/ai/llm nodes **(checked)** — the modal keys section 7 off `!!standard && !gcp`, so a stray `gcp` silently flips it to "Google Cloud equivalent". `note`: one line on the meaningful difference. Patterns use the GCP way to do it. |
| `standard` | `{ name, note }` | required for `tab` frontend / delivery / security / start / computers / containers / ai / llm instead of `gcp` **(checked)**: the ecosystem / browser standard (frontend), tools and standards (delivery, ai), security standard and cloud controls (security), or where to go deeper (start). |
| `resources` | string[] | optional, CloudFormation types |
| `inPath` | boolean | optional. `false` = not on the request path (dashed outline). |
| `pathNote` | string | optional, short note shown on the chip. **Requires `inPath: false`** **(checked)** |
| `optional` | boolean | optional. Adds the on/off switch. Must have a matching entry in `CATALOG.toggles` **(checked)** |
| `none` | boolean | optional. A "no X" picker option (no cache, no pooler, direct-to-service): never drawn as a chip, still has a modal. |
| `appliesWhen` | Condition | optional. When it does not match, the chip is hidden and the modal explains which pick makes it apply. |
| `option` | `{ summary, pros[], cons[], bestFor }` | **required when the node is an option of a `cards` picker** **(checked)**. pros/cons: 2–4 short items each. |
| `alsoBlock` | boolean | optional, `kind: "pattern"` only. Also list this node in the System design building-block grid and allow questions to cite it (e.g. the infra `circuit-breaker`). **(checked)** |
| `pic` | object | optional (set with `addCards`). Small picture on the card: exactly one of `flow`, `stack`, `split`, `rows`, `dots`, `line`, plus `cap` **(checked)**. See below. |
| `choice` | `{ pros[], cons[], bestFor, avoid }` | optional (set with `addCards`). Pros and cons for a card that is not a picker option; 2+ of each **(checked)** |
| `deeper` | `[{ title, items: [{ id, line }] }]` | optional (set with `addCards`). Linked cards, grouped; every id resolves and none is the card itself **(checked)** |
| `extras` | object | optional widget data; shapes in §7 |
| `review` | string[] | optional: claims you are not sure are correct today. Shown with a ⚑ flag in the modal. Prefer flagging over guessing. |

### Cards (`CATALOG.addCards`)

Extra card content lives in `js/catalog/content/cards-*.js`, loaded after the nodes:

```js
C.addCards({ "st-database": {
  pic: { flow: ["Server|asks in a query", ">SELECT ...", "*Database|finds rows"], cap: "One line under the picture." },
  choice: { pros: ["...", "..."], cons: ["...", "..."], bestFor: "...", avoid: "..." },
  deeper: [["Kinds of database", ["db-relational|tables and links", "db-document|whole objects"]]]
} });
```

In `pic`, `"Name|small text"` is a box, a leading `*` highlights it and a leading `>` labels the next arrow. `flow` has 2-6 boxes (`loop` adds a "repeats" line), `stack` 2-5 layers top first, `split` 2-3 columns `["Title", ["item"]]`, `rows` a header row plus up to five, `dots` `[x, y, label, highlighted]` on 320 x 150 with `links` `[from, to, highlighted]`, `line` values from 0 to 1.

Config examples with `lang: "dockerfile"` may not put a comment after an instruction (Docker would read it as an argument), and any `postgres:` image must set a password **(checked)**.

### Writing style

- First sentence of `plainEnglish` must make sense to a developer who has never used AWS
  (or browser internals). Technical detail goes in `whyItExists`, `gotchas`, `config`.
- Present tense, second person ("you"), no marketing words, no exclamation marks.
- Every claim must be true as of late 2026. If unsure, say less, or add to `review`.

---

## 2. Condition

A plain object; every key must match (AND). Within a key, any listed value matches (OR).

```js
{ compute: ["lambda"], db: ["aurora-postgres"] }   // picker id -> option ids
{ on: ["cloudfront"] }                              // toggle ids that must be on
{ off: ["waf"] }                                    // toggle ids that must be off
```

Keys must be picker ids, `on` or `off`; values must resolve **(checked)**.

---

## 3. Layers (`CATALOG.layers`, an ordered array)

```js
{
  id: "edge", tab: "infra", title: "Edge and DNS", blurb: "One sentence shown under the heading.",
  vpc: false,            // true for bands inside the VPC boundary
  deploy: false,         // frontend build band (visually distinct, deploy-time)
  rail: false,           // the sticky cross-cutting rail
  hidden: false,         // a home for nodes that are not drawn as chips (e.g. building blocks)
  showWhen: Condition,   // optional: the whole band hides when it does not match
  pickers: ["lb"],       // picker ids rendered in this band's controls
  widgets: ["dataloader"],
  jumps: [{ tab: "infra", layer: "compute", label: "Compute" }], // optional links to other tabs; layer is optional, both must exist (checked); pick: { compute: "eks" } sets pickers first
  picture: { key: "ai-tokenizer", label: "..." }, // optional: button that opens this CATALOG.tabDiagrams entry at the top of the tab (checked)
  rows: [Row]
}
```

Row shapes (a *ref* is a node id or `"slot:<pickerId>"`, which resolves to that picker's current option):

```js
{ spine: ref, left: [ref], right: [ref] }  // a chip on the request lane, optional side chips
{ wall: id }                               // full-width hatched wall bar on the lane
{ nodes: [ref] }                           // a plain row (clients, rail)
{ pair: [ref, ref] }                       // two parallel lanes side by side (frontend engine)
```

---

## 4. Pickers (`CATALOG.pickers[id]`) and toggles (`CATALOG.toggles[id]`)

```js
CATALOG.pickers.compute = {
  id: "compute", tab: "infra", layer: "compute", label: "Compute",
  options: ["ecs-fargate", "eks", "lambda"],   // node ids (checked)
  default: "ecs-fargate",
  display: "cards",            // "cards" (arrows + dots + option card) | "segmented" (buttons)
  showWhen: { db: ["aurora-postgres"] }        // optional
};
CATALOG.toggles.waf = { id: "waf", node: "waf", label: "WAF", default: true };
```

The *stack* is `{ picks: { pickerId: optionId }, toggles: { toggleId: bool } }`.

---

## 5. Flows (`CATALOG.flows[id]`)

One flow per animated diagram: `infra`, `fe-<persona>` for the Frontend tab, `delivery`, `start`, `computers`, `containers`, `ai` and `llm`.

`CATALOG.tabDiagrams[tab]` (added with `addTabDiagrams`) is the step diagram at the top of the Start here, Computers, Containers, AI and LLMs tabs (plus `computers-network`, `containers-k8s`; `ai-evals` on AI, `ai-tokenizer`, `ai-transformer`, `ai-training` and `ai-inference` on LLMs, and `sec-secrets` on Security), in the same shape as a System design question diagram **(checked: same layout rules)**.

```js
CATALOG.flows.infra = {
  id: "infra", tab: "infra",
  origin: "slot:client",               // where pulses start
  dnsTtlSeconds: 15,
  okStatus: "✓ live: the change reaches users",   // optional: success text when no scenario turns the flow around (default "200 OK")
  entryPoints: [ { node: "cloudfront", host: "d111111abcdef8.cloudfront.net" }, ... ], // first present one answers DNS
  scenarios: [ Scenario ],
  segments: [ Segment ]
};
```

**Segment**

| field | meaning |
|---|---|
| `id` | unique in the flow |
| `kind` | pulse colour + legend: `dns` `request` `token` `event` `connection` `dead` `build` `render` (the request segment's return lane is kind `response`) |
| `type` | `loop` (A→B→A), `request` (forward with hits, then a return lane), `oneway` (A→B→…), `pipeline` (forward only, may fork), `retry` (A↔B `times` times, then on to `then`) |
| `stops` | Stop[] |
| `trigger` | `dns` (first request + after TTL), `once` (first request per client), default every run |
| `label` | text shown at the far end; `{entry}` and `{host}` are filled in |
| `when` / `unless` | Condition, segment included only if it matches / does not match |
| `scenarios` | optional: only in these scenario ids |
| `concurrentWith` | id of a segment (or `"response"`) this plays alongside |
| `variants` | `[{ when, ...overrides }]` – first match is merged over the segment (e.g. `repeat`, `holdAt`, `label`) |

**Stop**

| field | meaning |
|---|---|
| `stop` | ref (node id or `slot:<picker>`) **(checked)** |
| `egress` | return-lane behaviour: `pass` \| `skip` \| `evaluate` \| `auto` **(checked)**. Default `pass`. |
| `egressLabel` | required for `evaluate` ("egress rules checked (stateless)") and `auto` ("reply allowed (stateful)") **(checked)** |
| `statuses` | `{ ok: [], err: [] }`. ok entries start with a 1xx–3xx code; err entries start with a 4xx/5xx code or one of `TCP`, `TLS`, `DB`, `Throttle`. On the Delivery tab they are check results instead: ok starts with `✓ `, err with `✗ ` **(checked)** |
| `turnFor` | `[scenarioId]`: scenarios with `turnAt: "stop"` turn around at the first stop listing them, including stops inside a fork (that lane is cut there; the other lanes still run) **(checked)** |
| `label` / `returnLabel` | text shown when the pulse arrives on the way in / on the way back |
| `edgeCache` / `appCache` / `blocker` | where the matching scenario turns the request around |
| `works` | the stop that does the work (side trips such as async events start here) |
| `unless` / `when` | Condition: skip the stop when `unless` matches / when `when` does not |
| `variants` | `[{ when, statuses?, label?, returnLabel?, egressLabel? }]` – first match merges over the stop |
| `fork` | `[[Stop...], [Stop...]]` in a pipeline or request segment – parallel lanes that run at the same time; the next stop after the fork is where they converge. A request's return lane skips forks |

A stop is skipped when its node is not on the page (absent, `appliesWhen` fails, its layer is
hidden, or it is a `none` option), has `inPath: false`, is optional and switched off, matches
`unless`, or fails `when`.

**Scenario**: `{ id, label, turnAt?: "edgeCache"|"appCache"|"blocker"|"stop", status, statusKind: "ok"|"err", when?, unless? }` (`"stop"` uses the stops' `turnFor`)

---

## 6. Rules, widgets, questions

```js
CATALOG.rules = [{ id, tab, level: "info" | "warn", when: Condition, layers: [layerId], text, review?: [] }];
CATALOG.widgets.dataloader = { id, tab, layer, title, intro };
```

**Question** (`CATALOG.questions[id]`, id starts with `q-`)

```js
{
  id: "q-url-shortener", title: "Design a URL shortener", prompt: "One sentence of what the system does.",
  requirements: { functional: [3-5 strings], nonFunctional: [3-5 strings] },
  estimate: {
    assumptions: ["100M new links / month", ...],
    formulas: [{ label: "Writes per second", expr: "100M ÷ (30 × 86,400 s)", result: "≈ 40 writes/s" }]
  },                                    // the UI labels it "Illustrative"
  stack: {
    picks: { lb: "api-gateway", compute: "lambda", ... },   // picker id -> option id (checked)
    on: ["cloudfront"], off: [],                              // toggle ids (checked)
    why: "One or two sentences on why this stack fits."
  },
  blocks: [{ id: "consistent-hashing", why: "..." }],         // 3–6, nodes in layer "building-blocks" (checked)
  tradeoffs: [{ a: "Option A", b: "Option B", pickA: "when to pick A", pickB: "when to pick B" }],  // 2–4
  breaks: [{ title: "Hot keys", detail: "...", mitigation: "..." }],                                   // 1–3
  ladder: [ { users: "1K", changes: [..] }, { users: "1M", changes: [..] }, { users: "100M", changes: [..] } ]
}
```

**Question diagram** (`CATALOG.diagrams[questionId]`, added with `CATALOG.addQuestionDiagrams({...})` in `sd-diagrams.js`; every question needs one)

```js
{
  summary: "One-sentence description for the SVG <desc>.",                                 // checked
  zones: [{ label: "API & STORAGE", c0: 2, r0: 1, c1: 4, r1: 2, kind: "default" }],       // 1–3 non-overlapping flat zones
  nodes: [{ id: "api", label: "API + Lambda", icon: "λ", col: 2, row: 1,                  // 3–9 nodes, col 0-4, row 0-2, one per cell
            role: "focal", tag: "API", sub: "base62 PutItem", glyph: "lambda",            // 1–2 focal nodes; tag ≤ 8; sub ≤ 22
            node: "lambda" }],                                                            // optional catalog link
  flows: [{ id: "create", label: "Create a short link",
            steps: [{ from: "user", to: "cdn", tag: "POST /LINKS", kind: "link",          // tag ≤ 14; kind: default|link|accent|async
                      text: "POST /links with the long URL" }] }]                         // ≥ 3 steps; every node used (checked)
}
```

The orthogonal layout is computed by `SE.diagramLayout(diagram, flow)` in `js/engine/core.js` on a 4px grid (`r=8` elbows, fanned ports, crossing bridges, masked labels 6–10px off strokes, and a bottom legend strip); `check.mjs` fails any diagram with overlapping zones, missing metadata, duplicate flow ids, or geometry problems.

### Security collections (added with the Security tab)

**Security scenario** (`CATALOG.securityScenarios[id]`, via `CATALOG.addSecurityScenarios({...})` in `sec-scenarios.js`; 8+ required) — same card shape as a question, for attack walkthroughs:

```js
{
  id: "sec-xss", title: "XSS & Browser Script Injection", surface: "Frontend",  // one of the 8 filter surfaces (SURFACE_GROUP in security.js) (checked)
  prompt: "One sentence of what the walkthrough covers.",
  mechanism: { entry: "...", steps: ["...", ...], goal: "..." },               // steps 3+, all strings (checked)
  impact: { blastRadius: ["...", ...], signals: ["...", ...] },                 // 2+ strings each (checked)
  stack: { picks: { lb: "alb", ... }, on: ["waf"], off: [], why: "..." },        // infra pickers only; toggles resolve (checked).
                                                                                 // "Load hardened stack" must trigger no infra/system-design warn rule (checked;
                                                                                 // warn scope is infra/system-design only, since these stacks carry infra picks)
  defenses: [{ id: "csp-policy", why: "..." }],                                  // 3–6, unique catalog ids (checked)
  tradeoffs: [{ a: "...", b: "...", pickA: "...", pickB: "..." }],               // 2–4
  bypasses: [{ title: "...", detail: "...", mitigation: "..." }],                // 2+
  ladder: [{ tier: "Baseline", changes: ["...", ...] },                          // exactly Baseline, Defense in depth, Zero trust; 2+ strings each
           { tier: "Defense in depth", changes: [...] }, { tier: "Zero trust", changes: [...] }]
}
```

**Security diagram** (`CATALOG.securityDiagrams[scenarioId]`, via `CATALOG.addSecurityDiagrams({...})` in `sec-diagrams.js`): the question-diagram contract above, except `flows` is exactly `[attack, defended]` **in that order** (checked), each with ≥3 steps. The shared step-diagram engine keys playback off flow id, so duplicate or reordered flow ids must fail check.

**Layer attacks** (`CATALOG.layerAttacks[layerId]`, via `CATALOG.addLayerAttacks({...})` in `sec-layer-attacks.js`): per-band attack drawers rendered on infra/frontend/delivery diagram bands only.

```js
{ id: "atk-edge-ddos", name: "...", surface: "...", how: "...", prevent: "...",
  defenses: ["shield", ...],              // 1+ catalog ids (checked)
  exposedWhen: { off: ["waf"] },          // optional condition|array: pill "Exposed in current stack" when it matches.
                                         // Omit for config-only risks the picks don't model — a merely-selectable option
                                         // (e.g. picking GraphQL) is not exposure.
  scenario: "sec-ddos" }                  // optional security scenario id for the deep-link (checked)
```

`check.mjs` enforces the expected band set per tab (`SEC_ATTACK_LAYERS`); bands not listed there intentionally have no drawer.

**Hardening blueprint** (`CATALOG.hardening`, via `CATALOG.addHardening([...])` in `structure-security.js`; 18+ items): whole-system controls scored against the current stack.

```js
{ id: "h-edge-waf", layer: "Edge & DDoS", tier: "baseline",  // layer: one of the six HARDENING_LAYERS in widgets-sec.js;
  label: "...", why: "...", nodes: ["waf", ...],              // tier: baseline | defense-in-depth | zero-trust (all checked)
  fail: [{ off: ["waf"] }, { lb: ["nlb"], off: ["cloudfront"] }] }  // pass/fail/when: condition or array, §9 semantics
```

Notes: a `pass` **array** is *any* match (§9), so a conjunction ("TLS end-to-end **and** EKS with a mesh") is one object `{ "tls-mode": [...], compute: [...], mesh: [...] }`, never an array of alternatives. Every layer needs ≥1 baseline item, and the default stack must pass every checkable baseline item (both `fail` and pass-only items) **(checked)**.

---

## 7. `extras` shapes used by widgets

| node(s) | shape |
|---|---|
| walls (`nacl-*`, `sg-*`) | `rules: { ingress: [{ rule, proto, port, peer, action }], egress: [...] }`, `stateful: bool` |
| real-time options (`rt-*`) | `sequence: [{ from: "client"\|"server", label, t, gap? }]` (t = seconds, ≤ 12 messages), `mainAnimation: "one sentence on how the main lane changes"` |
| `jwt` | `token: { header: {...}, payload: {...}, signature: "fake-signature-not-valid" }`, `notes: { header, payload, signature }` |
| `user-token-auth`, `service-auth` | `examples: [{ title, format: "code", lang, value }]` |
| `vpc` | `cidr: "10.0.0.0/16", blocks: [{ cidr: "10.0.0.0/24", tier: "public"\|"private-app"\|"private-data", az: "a"\|"b" }]` |
| compute options | `throughput: { unit, min, max, default, inFlightPerUnit, latencyMs, formula, assumptions: [] }` – rps = units × inFlightPerUnit ÷ (latencyMs / 1000) |
| queue options, `dlq` | `retry: { maxAttempts, visibilityTimeoutS (null for Kafka), label }` – how failures reach the dead-letter queue for this service |
| cache options, `cache-aside` | `flow: { hit, miss, set }` – one-line labels |
| db options | `ha: { "ha-single-az": text, "ha-multi-az": text, "ha-multi-region": text }` – HA widget text per engine |
| `dataloader` | `demo: { query, withoutCalls: [..], withCall }` |
| frontend storage options (`storage-*`) | `storage: { capacity, persistence, network, access, sentToServer }` – short strings for the storage matrix; `sentToServer` is `"yes"`/`"no"` plus a few words |
| rendering options (`render-*`) | `timeline: { ttfb, fcp, lcp, tti, note }` – illustrative milliseconds on the same mid-range phone and 4G network, `fcp ≤ lcp`, `ttfb ≤ fcp`; `note` says what the visitor sees meanwhile |
| branching options (`git-*`) | `graph: { lanes: [name], commits: [{ lane, x, label }], merges: [[fromLane, fromX, toLane, toX]], note }` – lane 0 is main |
| `ver-changesets` | `calc: { packages: [{ name, version: "x.y.z" }], changes: [{ id, pkg, bump: "patch"\|"minor"\|"major", summary }] }` |
| deploy strategies (`deploy-rolling`, `-bluegreen`, `-canary`) | `rollout: { label, steps: [pct rising to 100], detectStep, rollbackSteps, note }` – illustrative; one step = 5 minutes |
| `flag-rollout` | `targeting: { users: [{ id, name, staff, country, plan, bucket: 0-99 }], countries: [..] }` |
| IP version options (`ip-ipv4`, `ip-dual-stack`) | `address: { cidr, subnetPrefix, reserved?, note? }` – IPv6 examples use the 2001:db8::/32 documentation prefix |
| `network-firewall` | `layers: { firewalls: [{ node, sees, stateful, matches }], threats: [{ id, label, verdicts: { [firewallNode]: ["stop"\|"partial"\|"no", why] } }] }` – every threat has at least one `stop`; drives the "Which firewall stops what?" widget |
| `bastion-ssm` | `access: { criteria: [[key, label]], options: [{ id, label, path, verdict: "bad"\|"ok"\|"good", [key]: text }] }` – drives the production-access widget |
| `msk` | `kafka: { partitions, keys: [..] }` – keys hashed onto partitions in the Kafka widget (at least as many keys as partitions) |
| `tls-handshake` | `handshake: { steps: [{ from: "client"\|"server", local?, msg, detail }], failures: [{ id, label, failAt, error, detail, fix }] }` – `failAt` is the index of the step that fails (≥ 1); `error` is what the browser or client shows. Drives the TLS step-through widget |
| mesh options (`mesh-*`) | `mesh: { path: [{ at, does, kind: "lb"\|"proxy"\|"app"\|"svc" }], features: { mtls, l7, cost, ops } }` – drives the cluster path widget |
| node provisioning options (`k8s-nodes` picker) | `provision: { nodeReadyS, podStartS, perPod: bool, how }` – illustrative seconds for the autoscaling widget; `perPod` means one micro-VM per pod (Fargate) |
| `core-web-vitals` | `crp: { baseline: { lcp, inp, cls }, thresholds: { lcp: [good, poor], inp: [good, poor], cls: [good, poor] }, factors: [{ id, label, stage, delta: { lcp, inp, cls }, explain }] }` – factor ids `render-blocking-js`, `unoptimized-images`, `heavy-hydration`; `stage` is the engine node id where the pipeline stalls |

---

## 8. Worked examples

See `js/catalog/examples.js`: `alb` (component + picker option), `nacl-private` (wall),
`circuit-breaker` (pattern), `hydration` (frontend component with `standard`) and the question `q-url-shortener`. Copy their level of detail.

## 9. Production readiness checklist

`CATALOG.readinessStages` lists three stages (`startup`, `growth`, `enterprise`, each `{ id, label, blurb }`). `CATALOG.readiness` lists items:
`{ id, area, stage, label, why, nodes: [node ids on any tab], pass?, fail?, when? }`. `pass` and `fail` are a condition or an array of conditions (any match), in the same shape as rule `when`; `when` hides the item unless it matches (for example `{ compute: ["eks"] }`). An item with `fail` matching is missing; with `pass` it is present only when `pass` matches; with only `fail` it is present when `fail` does not match; with neither it is "set up alongside". `App.readinessStatus(item, stack)` returns `pass`, `fail`, `manual` or `n/a`.

