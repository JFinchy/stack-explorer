#!/usr/bin/env node
// Builds NotebookLM source packs: audio/sources/<id>.md, one per Listen button.
// Each pack is plain Markdown made from window.CATALOG, so the audio says what the page says.
// Usage: node tools/audio-sources.mjs        (writes every pack and audio/sources/INDEX.md)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ctx = { console };
ctx.window = ctx;
vm.createContext(ctx);
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
for (const m of html.matchAll(/<script src="(js\/catalog\/[^"]+)"/g)) vm.runInContext(fs.readFileSync(path.join(ROOT, m[1]), "utf8"), ctx, { filename: m[1] });
const C = ctx.CATALOG;
const layers = Array.isArray(C.layers) ? C.layers : Object.values(C.layers);
const layer = (id) => layers.find((l) => l.id === id);
const tabTitle = (t) => (C.tabs.find((x) => x.id === t) || {}).title || t;
const name = (id) => (C.nodes[id] ? C.nodes[id].name : id);

const BASE = "Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. " +
  "Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes.";

function list(arr) { return (arr || []).map((x) => "- " + x).join("\n"); }
function nodeSection(n) {
  const out = [`### ${n.name}${n.short && n.short !== n.name ? ` (${n.short})` : ""}`];
  if (n.plainEnglish) out.push(n.plainEnglish);
  if (n.whyItExists) out.push("**Why it exists:** " + n.whyItExists);
  if (n.analogy) out.push("**Analogy:** " + n.analogy);
  if (n.option) {
    if (n.option.summary) out.push("**As a choice:** " + n.option.summary);
    if (n.option.pros) out.push("Pros:\n" + list(n.option.pros));
    if (n.option.cons) out.push("Cons:\n" + list(n.option.cons));
    if (n.option.bestFor) out.push("**Best for:** " + n.option.bestFor);
  }
  if (n.gotchas && n.gotchas.length) out.push("**Gotchas:**\n" + list(n.gotchas));
  if (n.standard) out.push("**Standard or tool:** " + n.standard.name + (n.standard.note ? ". " + n.standard.note : ""));
  if (n.aws && n.aws.name) out.push("**On AWS:** " + n.aws.name + (n.aws.note ? ". " + n.aws.note : ""));
  if (n.gcp && n.gcp.name) out.push("**On Google Cloud:** " + n.gcp.name + (n.gcp.note ? ". " + n.gcp.note : ""));
  return out.join("\n\n");
}
function layerBody(l) {
  const out = [`## ${l.title}`, l.blurb];
  (l.pickers || []).forEach((p) => { const pk = C.pickers[p]; if (pk) out.push(`**Choice on the page: ${pk.label}.** Options: ${pk.options.map(name).join(", ")}.`); });
  (l.widgets || []).forEach((w) => { const wd = C.widgets[w]; if (wd) out.push(`**Interactive widget: ${wd.title}.** ${wd.intro || ""}`); });
  const rules = C.rules.filter((r) => (r.layers || []).includes(l.id));
  if (rules.length) out.push("**Warnings the page shows for some combinations:**\n" + list(rules.map((r) => r.text)));
  Object.values(C.nodes).filter((n) => n.layer === l.id).forEach((n) => out.push(nodeSection(n)));
  return out.join("\n\n");
}
function tabBody(tab) {
  const out = [];
  layers.filter((l) => l.tab === tab).forEach((l) => out.push(`- **${l.title}:** ${l.blurb}`));
  const flows = Object.values(C.flows).filter((f) => f.tab === tab);
  flows.forEach((f) => (f.scenarios || []).forEach((s) => out.push(`- Scenario "${s.label || s.id}"${s.status ? `: ends with ${s.status}` : ""}`)));
  if (tab === "system-design") {
    out.push("", "Each question card has requirements, a rough estimate, a recommended stack you can load into the Infrastructure tab, an architecture diagram stepped through flow by flow, trade-offs, failure modes and a scaling ladder.", "");
    Object.values(C.questions).forEach((q) => out.push(`- **${q.title}:** ${q.prompt} Building blocks: ${q.blocks.map((b) => name(b.id)).join(", ")}.`));
    out.push("", "Interactive widgets: " + Object.values(C.widgets).filter((w) => w.tab === "system-design").map((w) => `${w.title} (${w.intro || ""})`).join("; "));
  }
  if (tab === "security") {
    out.push("", "Each walkthrough examines how an attack enters the stack, what breaks, how hardened controls mitigate it step by step, bypasses to watch for, and a progressive hardening ladder.", "");
    Object.values(C.securityScenarios || {}).forEach((s) => out.push(`- **${s.title} (${s.surface}):** ${s.prompt} Defenses: ${s.defenses.map((d) => name(d.id)).join(", ")}.`));
    out.push("", "Interactive simulators: " + Object.values(C.widgets).filter((w) => w.tab === "security").map((w) => `${w.title} (${w.intro || ""})`).join("; "));
  }
  return out.join("\n");
}
function securityBody(s) {
  const stackLines = [
    ...Object.entries(s.stack.picks).map(([p, v]) => `- ${C.pickers[p] ? C.pickers[p].label : p}: ${name(v)}`),
    ...(s.stack.on || []).map((t) => `- ${C.toggles[t] ? C.toggles[t].label : t}: on`),
    ...(s.stack.off || []).map((t) => `- ${C.toggles[t] ? C.toggles[t].label : t}: off`)
  ].join("\n");
  const out = [`## ${s.title}`, `**Attack surface:** ${s.surface}`, s.prompt,
    "### How the attack works\n**Entry:** " + s.mechanism.entry + "\n" + list(s.mechanism.steps) + "\n\n**Attacker goal:** " + s.mechanism.goal,
    "### Blast radius & signals\nWhat breaks:\n" + list(s.impact.blastRadius) + "\n\nSignals & HTTP codes:\n" + list(s.impact.signals),
    "### Hardened stack\n" + stackLines + "\n\n" + s.stack.why];
  const d = C.securityDiagrams && C.securityDiagrams[s.id];
  if (d) d.flows.forEach((f) => {
    const lab = (id) => (d.nodes.find((n) => n.id === id) || {}).label || id;
    out.push(`### Flow: ${f.label}\n` + f.steps.map((st, i) => `${i + 1}. ${lab(st.from)} → ${lab(st.to)}: ${st.text}`).join("\n"));
  });
  out.push("### Defenses used\n" + s.defenses.map((x) => `- **${name(x.id)}:** ${x.why}`).join("\n"));
  out.push("### Defense trade-offs\n" + s.tradeoffs.map((t) => `- **${t.a} vs ${t.b}.** Pick ${t.a}: ${t.pickA} Pick ${t.b}: ${t.pickB}`).join("\n"));
  out.push("### Bypass modes & real fixes\n" + s.bypasses.map((b) => `- **${b.title}.** ${b.detail} Real fix: ${b.mitigation}`).join("\n"));
  out.push("### Hardening ladder\n" + s.ladder.map((l) => `- **${l.tier}:** ${l.changes.join("; ")}`).join("\n"));
  return out.join("\n\n");
}
function questionBody(q) {
  const out = [`## ${q.title}`, q.prompt,
    "### Requirements\nFunctional:\n" + list(q.requirements.functional) + "\n\nNon-functional:\n" + list(q.requirements.nonFunctional),
    "### Back-of-envelope (illustrative)\n" + list(q.estimate.assumptions) + "\n\n" + q.estimate.formulas.map((f) => `- ${f.label}: ${f.expr} → ${f.result}`).join("\n"),
    "### Recommended stack\n" + Object.entries(q.stack.picks).map(([p, v]) => `- ${C.pickers[p] ? C.pickers[p].label : p}: ${name(v)}`).join("\n") + "\n\n" + q.stack.why];
  const d = C.diagrams && C.diagrams[q.id];
  if (d) d.flows.forEach((f) => {
    const lab = (id) => (d.nodes.find((n) => n.id === id) || {}).label || id;
    out.push(`### Architecture flow: ${f.label}\n` + f.steps.map((s, i) => `${i + 1}. ${lab(s.from)} → ${lab(s.to)}: ${s.text}`).join("\n"));
  });
  out.push("### Building blocks used\n" + q.blocks.map((b) => `- **${name(b.id)}:** ${b.why}`).join("\n"));
  out.push("### Key trade-offs\n" + q.tradeoffs.map((t) => `- **${t.a} vs ${t.b}.** Pick ${t.a}: ${t.pickA} Pick ${t.b}: ${t.pickB}`).join("\n"));
  out.push("### Where it breaks\n" + q.breaks.map((b) => `- **${b.title}.** ${b.detail} Handle it: ${b.mitigation}`).join("\n"));
  out.push("### Scaling ladder\n" + q.ladder.map((l) => `- **About ${l.users} users:** ${l.changes.join("; ")}`).join("\n"));
  return out.join("\n\n");
}

// id → { title, focus, body }
const packs = [];
const TAB_FOCUS = {
  start: "the whole journey from a person's want, through bits, computers, networks, servers, scaling and data shapes, to delivery, security and AI",
  containers: "what a container really is, how Docker builds, ships and runs images, and how Kubernetes keeps containers running across many machines",
  computers: "what each part inside a computer does, how the parts work together, and how a computer reaches the rest of the world through a router, a provider, the backbone and undersea cables",
  ai: "how developers work with AI in desktop, terminal and remote agents, how a request reaches a model, and how to evaluate the results",
  llm: "how a language model works inside: text into tokens, the transformer and attention, training, and serving one model to many people",
  infra: "how a request travels from a client through the edge, auth, network, compute, caches and databases, and what each layer protects against",
  "system-design": "how classic system design questions map onto a small set of reusable building blocks, and how to reason about trade-offs",
  frontend: "how a page gets built, delivered, rendered and made interactive in the browser, and how each rendering strategy changes what users wait for",
  delivery: "how a code change travels from a laptop through review, CI, versioning and deploy strategies to users, and how teams limit damage when it is bad",
  security: "how attackers target each layer of a modern web stack, how DDoS/XSS/CSRF/SQLi/SSRF/BOLA and supply-chain attacks work, and how layered defenses harden the whole architecture"
};
for (const t of C.tabs) packs.push({ id: "tab-" + t.id, title: `${t.title} tab: overview`, focus: TAB_FOCUS[t.id] || t.title, body: `## The ${t.title} tab at a glance\n\n` + tabBody(t.id) });

for (const l of layers.filter((x) => x.tab === "infra" && x.id !== "realtime")) {
  const parts = [l];
  if (l.id === "clients" && layer("realtime")) parts.push(layer("realtime"));
  packs.push({ id: "infra-" + l.id, title: "Infrastructure: " + parts.map((p) => p.title).join(" and "), focus: l.blurb, body: parts.map(layerBody).join("\n\n") });
}
const bb = layer("building-blocks");
if (bb) packs.push({ id: "sd-building-blocks", title: "System design: building blocks", focus: "the reusable techniques behind most system design answers, when to reach for each, and how they fail", body: layerBody(bb) });
for (const q of Object.values(C.questions)) packs.push({ id: "sd-" + q.id.replace(/^q-/, ""), title: "System design: " + q.title, focus: "walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks", body: questionBody(q) });
for (const l of layers.filter((x) => x.tab === "security")) packs.push({ id: "sec-" + l.id, title: l.id === "sec-blocks" ? "Security: building blocks" : "Security: " + l.title, focus: l.id === "sec-blocks" ? "the foundational security patterns behind defense in depth, zero trust, CSP, CSRF, parameterized queries, BOLA and DDoS mitigation" : l.blurb, body: layerBody(l) });
for (const s of Object.values(C.securityScenarios || {})) packs.push({ id: "sec-" + s.id.replace(/^sec-/, ""), title: "Security: " + s.title, focus: "walk through how this attack enters the system, what breaks, how hardened controls block it, common bypasses and a progressive hardening ladder", body: securityBody(s) });
for (const tab of ["frontend", "delivery", "ai", "llm", "start", "computers", "containers"]) for (const l of layers.filter((x) => x.tab === tab && !x.hidden)) packs.push({ id: l.id, title: tabTitle(tab) + ": " + l.title, focus: l.blurb, body: layerBody(l) });

const seenPackIds = new Set();
for (const p of packs) {
  if (seenPackIds.has(p.id)) { console.error(`duplicate audio pack id "${p.id}" — two Listen buttons would share one pack`); process.exit(1); }
  seenPackIds.add(p.id);
}

const dir = path.join(ROOT, "audio", "sources");
const files = new Map();
for (const p of packs) {
  files.set(p.id + ".md", `# ${p.title}\n\n` +
    `> Audio id: \`${p.id}\`. Save the NotebookLM audio as \`audio/${p.id}.m4a\` (or .mp3 / .wav).\n>\n` +
    `> Suggested NotebookLM prompt: ${BASE} Focus on ${p.focus.charAt(0).toLowerCase() + p.focus.slice(1).replace(/\.$/, "")}.\n\n` +
    p.body.trim() + "\n");
}
files.set("INDEX.md", "# Audio source packs\n\nGenerated by `node tools/audio-sources.mjs`. One pack per Listen button.\n\n| Audio id | Topic |\n|---|---|\n" +
  packs.map((p) => `| [\`${p.id}\`](${p.id}.md) | ${p.title} |`).join("\n") + "\n");

if (process.argv.includes("--check")) {
  const stale = [];
  for (const [name, content] of files) {
    const fp = path.join(dir, name);
    if (!fs.existsSync(fp) || fs.readFileSync(fp, "utf8") !== content) stale.push(name);
  }
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) if (!files.has(f)) stale.push("orphan: " + f);
  if (stale.length) {
    console.error("audio source packs are stale or orphaned — run node tools/audio-sources.mjs:\n" + stale.map((s) => "  " + s).join("\n"));
    process.exit(1);
  }
  console.log(`${packs.length} source packs are up to date`);
} else {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, content] of files) fs.writeFileSync(path.join(dir, name), content);
  console.log(`${packs.length} source packs written to audio/sources/`);
}
