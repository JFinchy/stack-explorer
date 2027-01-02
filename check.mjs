#!/usr/bin/env node
// Stack Explorer catalog + engine checks. Usage: node check.mjs [--allow-missing] [--quiet]
// --allow-missing: references to nodes/questions not written yet count as "pending", not failures
// (used only before the content phases have run).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ALLOW_MISSING = process.argv.includes("--allow-missing");
const QUIET = process.argv.includes("--quiet");

const results = { pass: 0, fail: [], warn: [], pending: new Set() };
const ok = (cond, msg) => { if (cond) results.pass++; else results.fail.push(msg); return !!cond; };
const warn = (msg) => results.warn.push(msg);

// ---------- load scripts in page order ----------
function scriptList() {
  const html = path.join(ROOT, "index.html");
  const catalogDir = path.join(ROOT, "js/catalog");
  const onDisk = [];
  (function walk(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith(".js")) onDisk.push(path.relative(ROOT, p));
    }
  })(catalogDir);
  if (fs.existsSync(html)) {
    const src = fs.readFileSync(html, "utf8");
    const tags = [...src.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    const wanted = tags.filter((s) => s.startsWith("js/catalog/") || s === "js/engine/core.js");
    for (const f of onDisk) ok(wanted.includes(f), `index.html loads ${f}`);
    for (const f of wanted) ok(fs.existsSync(path.join(ROOT, f)), `script exists: ${f}`);
    return wanted.filter((f) => fs.existsSync(path.join(ROOT, f)));
  }
  warn("index.html not found: loading js/catalog in default order");
  const order = (f) => (f.endsWith("core.js") ? 0 : f.includes("structure") ? 1 : f.includes("examples") ? 2 : 3);
  return ["js/catalog/core.js", ...onDisk.filter((f) => !f.endsWith("core.js")).sort((a, b) => order(a) - order(b) || a.localeCompare(b)), "js/engine/core.js"];
}

const files = scriptList();
const sandbox = { console };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const f of files) {
  try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), sandbox, { filename: f }); ok(true, ""); }
  catch (e) { ok(false, `load ${f}: ${e.message}`); }
}
const C = sandbox.CATALOG;
const SE = sandbox.SE;
if (!C || !SE) { console.log("FATAL: CATALOG or SE missing"); process.exit(1); }

// ---------- helpers ----------
const TABS = ["start", "computers", "containers", "infra", "system-design", "frontend", "delivery", "security", "ai", "llm"];
// tabs whose nodes explain an ecosystem standard instead of a Google Cloud equivalent
const STANDARD_TABS = ["frontend", "delivery", "security", "ai", "start", "computers", "containers", "llm"];
const KINDS = ["component", "wall", "pattern"];
const EGRESS = ["pass", "skip", "evaluate", "auto"];
const SEG_KINDS = ["dns", "request", "token", "event", "connection", "dead", "build", "render"];
const SEG_TYPES = ["loop", "request", "oneway", "pipeline", "retry", "connection"];
const EGRESS_LABEL = { evaluate: "egress rules checked (stateless)", auto: "reply allowed (stateful)" };
const layerIds = new Set(C.layers.map((l) => l.id));
const nodeExists = (id, where) => {
  if (C.nodes[id]) return true;
  if (ALLOW_MISSING) { results.pending.add(id); return true; }
  results.fail.push(`${where}: unknown node "${id}"`);
  return false;
};
const str = (v) => typeof v === "string" && v.trim().length > 0;
const arr = (v) => Array.isArray(v);

function checkRef(ref, where) {
  if (SE.util.isSlot(ref)) return ok(C.pickers[SE.util.slotPicker(ref)], `${where}: slot "${ref}" has no picker`);
  return nodeExists(ref, where);
}

function checkCond(cond, where) {
  if (cond == null) return;
  if (!ok(typeof cond === "object" && !arr(cond), `${where}: condition must be an object`)) return;
  for (const [k, vals] of Object.entries(cond)) {
    if (!ok(arr(vals) && vals.length, `${where}: condition "${k}" must be a non-empty array`)) continue;
    if (k === "on" || k === "off") {
      for (const t of vals) ok(C.toggles[t], `${where}: unknown toggle "${t}" in ${k}`);
    } else if (ok(C.pickers[k], `${where}: unknown picker "${k}" in condition`)) {
      for (const v of vals) ok(C.pickers[k].options.includes(v), `${where}: "${v}" is not an option of picker "${k}"`);
    }
  }
}

function checkStatuses(st, where, tab) {
  if (st == null) return;
  ok(typeof st === "object", `${where}: statuses must be an object`);
  for (const k of Object.keys(st)) ok(k === "ok" || k === "err", `${where}: statuses key "${k}" must be ok or err`);
  if (tab === "delivery") {   // pipeline check results, not HTTP codes
    for (const s of st.ok || []) ok(/^✓ \S/.test(s), `${where}: delivery ok status "${s}" must start with "✓ "`);
    for (const s of st.err || []) ok(/^✗ \S/.test(s), `${where}: delivery err status "${s}" must start with "✗ "`);
    return;
  }
  for (const s of st.ok || []) ok(/^[123]\d\d\b/.test(s), `${where}: ok status "${s}" must start with a 1xx-3xx code`);
  for (const s of st.err || []) ok(/^([45]\d\d\b|TCP\b|TLS\b|DB\b|Throttle\b)/.test(s), `${where}: err status "${s}" must start with a 4xx/5xx code or TCP/TLS/DB/Throttle`);
}

// ---------- duplicates ----------
ok(C._dupes.length === 0, `duplicate ids registered: ${C._dupes.join(", ")}`);

// ---------- layers ----------
const seenLayers = new Set();
for (const l of C.layers) {
  const w = `layer ${l.id}`;
  ok(!seenLayers.has(l.id), `${w}: duplicate layer id`); seenLayers.add(l.id);
  ok(TABS.includes(l.tab), `${w}: bad tab`);
  ok(str(l.title) && str(l.blurb), `${w}: needs title and blurb`);
  ok(arr(l.rows), `${w}: rows must be an array`);
  for (const p of l.pickers || []) ok(C.pickers[p], `${w}: unknown picker ${p}`);
  if (l.picture) ok(C.tabDiagrams && C.tabDiagrams[l.picture.key] && str(l.picture.label), `${w}: picture needs a tabDiagrams key and a label`);
  for (const j of l.jumps || []) if (j.pick) for (const [k, v] of Object.entries(j.pick)) ok(C.pickers[k] && C.pickers[k].options.includes(v), `${w}: jump pick ${k}=${v} unknown`);
  for (const j of l.jumps || (l.jump ? [l.jump] : [])) ok(TABS.includes(j.tab) && str(j.label) && (!j.layer || C.layers.some((x) => x.id === j.layer && x.tab === j.tab)), `${w}: jump must name a tab, a label and (if given) a layer on that tab`);
  for (const wd of l.widgets || []) ok(C.widgets[wd], `${w}: unknown widget ${wd}`);
  checkCond(l.showWhen, w);
  for (const row of l.rows || []) {
    const refs = [];
    if (row.spine) refs.push(row.spine);
    for (const k of ["left", "right", "nodes", "pair"]) if (row[k]) refs.push(...row[k]);
    if (row.wall) {
      if (nodeExists(row.wall, `${w} wall row`) && C.nodes[row.wall]) ok(C.nodes[row.wall].kind === "wall", `${w}: wall row "${row.wall}" is not kind wall`);
    }
    if (row.pair) ok(row.pair.length === 2, `${w}: pair rows need exactly 2 refs`);
    for (const r of refs) checkRef(r, w);
  }
}

// ---------- pickers & toggles ----------
for (const [id, p] of Object.entries(C.pickers)) {
  const w = `picker ${id}`;
  ok(p.id === id, `${w}: id mismatch`);
  ok(TABS.includes(p.tab) && layerIds.has(p.layer), `${w}: bad tab/layer`);
  ok(str(p.label), `${w}: needs label`);
  ok(arr(p.options) && p.options.length >= 2, `${w}: needs ≥2 options`);
  ok(p.options.includes(p.default), `${w}: default "${p.default}" not in options`);
  ok(["cards", "segmented"].includes(p.display), `${w}: display must be cards or segmented`);
  checkCond(p.showWhen, w);
  for (const o of p.options) {
    if (!nodeExists(o, w) || !C.nodes[o]) continue;
    const n = C.nodes[o];
    ok(n.tab === p.tab, `${w}: option ${o} is on tab ${n.tab}, picker on ${p.tab}`);
    if (p.display === "cards") {
      const c = n.option;
      if (ok(c && typeof c === "object", `node ${o}: picker option needs an "option" card`)) {
        ok(str(c.summary) && str(c.bestFor), `node ${o}: option card needs summary and bestFor`);
        ok(arr(c.pros) && c.pros.length >= 2 && c.pros.length <= 4, `node ${o}: option.pros needs 2-4 items`);
        ok(arr(c.cons) && c.cons.length >= 2 && c.cons.length <= 4, `node ${o}: option.cons needs 2-4 items`);
      }
    }
  }
}
for (const [id, t] of Object.entries(C.toggles)) {
  ok(t.id === id && str(t.label), `toggle ${id}: needs id and label`);
  if (nodeExists(t.node, `toggle ${id}`) && C.nodes[t.node] && t.chip !== false) ok(C.nodes[t.node].optional === true, `toggle ${id}: node ${t.node} must set optional: true`);
}

// ---------- nodes ----------
const ARN_ACCT = /arn:aws[a-z-]*:[a-z0-9-]*:[a-z0-9-]*:(\d{12})/g;
const FAKE_ACCTS = new Set(["123456789012", "111122223333", "000000000000", "444455556666"]);
for (const [id, n] of Object.entries(C.nodes)) {
  const w = `node ${id}`;
  ok(n.id === id, `${w}: id "${n.id}" does not match key`);
  ok(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id), `${w}: id must be kebab-case`);
  ok(TABS.includes(n.tab), `${w}: bad tab "${n.tab}"`);
  ok(layerIds.has(n.layer), `${w}: unknown layer "${n.layer}"`);
  const layer = C.layers.find((l) => l.id === n.layer);
  if (layer) ok(layer.tab === n.tab, `${w}: tab ${n.tab} but layer ${n.layer} is on ${layer.tab}`);
  ok(KINDS.includes(n.kind), `${w}: bad kind "${n.kind}"`);
  for (const f of ["name", "short", "icon", "plainEnglish", "whyItExists", "analogy"]) ok(str(n[f]), `${w}: missing ${f}`);
  if (str(n.short)) ok(n.short.length <= 14, `${w}: short "${n.short}" longer than 14 chars`);
  if (str(n.plainEnglish)) ok(n.plainEnglish.length <= 260, `${w}: plainEnglish is ${n.plainEnglish.length} chars (max 260)`);
  if (ok(n.connects && arr(n.connects.from) && arr(n.connects.to), `${w}: connects needs from[] and to[]`)) {
    ok(n.connects.from.length + n.connects.to.length > 0, `${w}: connects is empty`);
    for (const c of [...n.connects.from, ...n.connects.to]) { nodeExists(c, `${w} connects`); ok(c !== id, `${w}: connects to itself`); }
  }
  if (ok(n.config && typeof n.config === "object", `${w}: missing config`)) {
    ok(["yaml", "json", "code"].includes(n.config.format), `${w}: config.format must be yaml|json|code`);
    ok(str(n.config.title), `${w}: config.title missing`);
    if (n.config.format === "code") { ok(str(n.config.value), `${w}: code config value must be a string`); ok(str(n.config.lang), `${w}: code config needs lang`); }
    else ok(n.config.value && typeof n.config.value === "object", `${w}: ${n.config.format} config value must be an object`);
  }
  ok(arr(n.gotchas) && n.gotchas.length >= 2 && n.gotchas.length <= 6 && n.gotchas.every(str), `${w}: gotchas needs 2-6 strings`);
  if (STANDARD_TABS.includes(n.tab)) {
    ok(n.standard && str(n.standard.name) && str(n.standard.note), `${w}: ${n.tab} nodes need standard {name, note}`);
    ok(!n.gcp, `${w}: ${n.tab} nodes must not carry gcp (the modal would flip section 7 to the Google Cloud equivalent)`);
  }
  else ok(n.gcp && str(n.gcp.name) && str(n.gcp.note), `${w}: needs gcp {name, note}`);
  if (n.pathNote !== undefined) ok(n.inPath === false, `${w}: pathNote requires inPath: false`);
  if (n.inPath !== undefined) ok(typeof n.inPath === "boolean", `${w}: inPath must be boolean`);
  if (n.optional) ok(SE.toggleForNode(C, id), `${w}: optional node needs a CATALOG.toggles entry`);
  if (n.review !== undefined) ok(arr(n.review) && n.review.every(str), `${w}: review must be an array of strings`);
  if (n.resources !== undefined) ok(arr(n.resources), `${w}: resources must be an array`);
  checkCond(n.appliesWhen, `${w} appliesWhen`);
  if (n.kind === "wall") {
    const r = n.extras && n.extras.rules;
    if (ok(r && arr(r.ingress) && arr(r.egress) && r.ingress.length && r.egress.length, `${w}: walls need extras.rules {ingress[], egress[]}`)) {
      for (const rule of [...r.ingress, ...r.egress]) ok(["rule", "proto", "port", "peer", "action"].every((k) => str(String(rule[k] ?? ""))), `${w}: wall rule needs rule/proto/port/peer/action`);
    }
    ok(typeof (n.extras || {}).stateful === "boolean", `${w}: walls need extras.stateful`);
  }
  // secrets: AWS account ids inside ARNs
  const text = JSON.stringify(n);
  for (const m of text.matchAll(ARN_ACCT)) ok(FAKE_ACCTS.has(m[1]), `${w}: real-looking AWS account id ${m[1]} in an ARN (use 123456789012)`);
}

// widget data shapes for nodes that exist
const has = (id) => !!C.nodes[id];
const ex = (id) => (C.nodes[id] && C.nodes[id].extras) || {};
for (const id of C.pickers.realtime?.options || []) if (has(id)) {
  const s = ex(id).sequence;
  ok(arr(s) && s.length >= 2 && s.length <= 12 && s.every((m) => ["client", "server"].includes(m.from) && str(m.label) && typeof m.t === "number"), `node ${id}: extras.sequence needs 2-12 {from, label, t}`);
  ok(str(ex(id).mainAnimation), `node ${id}: extras.mainAnimation missing`);
}
for (const id of C.pickers.compute?.options || []) if (has(id)) {
  const t = ex(id).throughput;
  ok(t && ["unit", "formula"].every((k) => str(t[k])) && ["min", "max", "default", "inFlightPerUnit", "latencyMs"].every((k) => typeof t[k] === "number") && arr(t.assumptions), `node ${id}: extras.throughput incomplete`);
  if (t) ok(t.min <= t.default && t.default <= t.max, `node ${id}: throughput default outside min..max`);
}
for (const id of C.pickers.db?.options || []) if (has(id)) {
  const h = ex(id).ha;
  ok(h && (C.pickers.ha?.options || []).every((o) => str(h[o])), `node ${id}: extras.ha needs text for every HA option`);
}
for (const id of [...(C.pickers.queue?.options || []), "dlq"]) if (has(id)) {
  const r = ex(id).retry;
  ok(r && typeof r.maxAttempts === "number" && str(r.label), `node ${id}: extras.retry {maxAttempts, label} missing`);
}
for (const id of [...(C.pickers.cache?.options || []).filter((o) => !C.nodes[o]?.none), "cache-aside"]) if (has(id)) {
  const f = ex(id).flow;
  ok(f && str(f.hit) && str(f.miss) && str(f.set), `node ${id}: extras.flow {hit, miss, set} missing`);
}
if (has("jwt")) {
  const t = ex("jwt").token;
  ok(t && t.header && t.payload && str(t.signature), "node jwt: extras.token {header, payload, signature} missing");
  ok(ex("jwt").notes && ["header", "payload", "signature"].every((k) => str(ex("jwt").notes[k])), "node jwt: extras.notes missing");
}
for (const id of ["user-token-auth", "service-auth"]) if (has(id)) {
  const e = ex(id).examples;
  ok(arr(e) && e.length >= 1 && e.every((x) => str(x.title) && str(x.value) && str(x.lang)), `node ${id}: extras.examples [{title, lang, value}] missing`);
}
if (has("vpc")) {
  const v = ex("vpc");
  ok(str(v.cidr) && arr(v.blocks) && v.blocks.length >= 4 && v.blocks.every((b) => /^10\.\d+\.\d+\.0\/24$/.test(b.cidr) && ["public", "private-app", "private-data"].includes(b.tier) && ["a", "b"].includes(b.az)), "node vpc: extras.cidr/blocks invalid");
}
for (const id of C.pickers["ip-version"]?.options || []) if (has(id)) {
  const a = ex(id).address;
  ok(a && str(a.cidr) && typeof a.subnetPrefix === "number", `node ${id}: extras.address {cidr, subnetPrefix} missing`);
  if (a && /:/.test(a.cidr)) ok(/^2001:db8:/i.test(a.cidr), `node ${id}: IPv6 examples must use the 2001:db8::/32 documentation prefix`);
}
if (has("network-firewall")) {
  const L = ex("network-firewall").layers;
  if (ok(L && arr(L.firewalls) && arr(L.threats) && L.threats.length >= 4, "node network-firewall: extras.layers {firewalls[], threats[4+]} missing")) {
    const fw = L.firewalls.map((f) => f.node);
    L.firewalls.forEach((f) => { ok(has(f.node), `firewall-layers: unknown node "${f.node}"`); ok(str(f.sees) && str(f.matches), `firewall-layers ${f.node}: sees/matches missing`); });
    L.threats.forEach((t) => {
      ok(str(t.id) && str(t.label) && t.verdicts && Object.keys(t.verdicts).length >= 2, `firewall-layers threat ${t.id}: needs id, label, 2+ verdicts`);
      Object.entries(t.verdicts || {}).forEach(([k, v]) => ok(fw.includes(k) && arr(v) && ["stop", "partial", "no"].includes(v[0]) && str(v[1]), `firewall-layers threat ${t.id}: bad verdict for "${k}"`));
      ok(Object.values(t.verdicts || {}).some((v) => v[0] === "stop"), `firewall-layers threat ${t.id}: something must stop it`);
    });
  }
}
if (has("bastion-ssm")) {
  const A = ex("bastion-ssm").access;
  if (ok(A && arr(A.criteria) && arr(A.options) && A.options.length >= 3, "node bastion-ssm: extras.access {criteria[], options[3+]} missing"))
    A.options.forEach((o) => ok(str(o.id) && str(o.label) && str(o.path) && ["bad", "ok", "good"].includes(o.verdict) && A.criteria.every((c) => str(o[c[0]])), `prod-access option ${o.id}: incomplete`));
}
if (has("tls-handshake")) {
  const hs = ex("tls-handshake").handshake;
  if (ok(hs && arr(hs.steps) && hs.steps.length >= 4 && arr(hs.failures) && hs.failures.length >= 3, "node tls-handshake: extras.handshake {steps[4+], failures[3+]} missing")) {
    hs.steps.forEach((s, i) => ok(["client", "server"].includes(s.from) && str(s.msg) && str(s.detail), `tls-steps step ${i}: needs from (client|server), msg, detail`));
    hs.failures.forEach((f) => ok(str(f.id) && str(f.label) && Number.isInteger(f.failAt) && f.failAt >= 1 && f.failAt < hs.steps.length && str(f.error) && str(f.detail) && str(f.fix), `tls-steps failure ${f.id}: needs id, label, failAt in range, error, detail, fix`));
    ok(hs.failures.every((f) => /ERR_|unable|expired/i.test(f.error)), "tls-steps: every failure names the error the client shows");
  }
}
for (const id of C.pickers.mesh?.options || []) if (has(id)) {
  const m = ex(id).mesh;
  ok(m && arr(m.path) && m.path.length >= 3 && m.path.every((p) => str(p.at) && str(p.does) && ["lb", "proxy", "app", "svc"].includes(p.kind)), `node ${id}: extras.mesh.path [{at, does, kind}] (3+) missing`);
  ok(m && m.features && ["mtls", "l7", "cost", "ops"].every((k) => str(m.features[k])), `node ${id}: extras.mesh.features {mtls, l7, cost, ops} missing`);
}
for (const id of C.pickers["k8s-nodes"]?.options || []) if (has(id)) {
  const p = ex(id).provision;
  ok(p && typeof p.nodeReadyS === "number" && typeof p.podStartS === "number" && typeof p.perPod === "boolean" && str(p.how), `node ${id}: extras.provision {nodeReadyS, podStartS, perPod, how} missing`);
}
// ---------- production readiness checklist ----------
if (ok(arr(C.readiness) && C.readiness.length >= 20 && arr(C.readinessStages) && C.readinessStages.length === 3, "readiness: C.readiness (20+) and 3 C.readinessStages needed")) {
  const stageIds = C.readinessStages.map((s) => s.id), seenR = new Set();
  for (const r of C.readiness) {
    const w = `readiness ${r.id}`;
    ok(str(r.id) && !seenR.has(r.id), `${w}: missing or duplicate id`); seenR.add(r.id);
    ok(str(r.area) && str(r.label) && str(r.why) && stageIds.includes(r.stage), `${w}: needs area, label, why and a known stage`);
    ok(arr(r.nodes) && r.nodes.length >= 1, `${w}: needs nodes[]`);
    for (const n of r.nodes || []) nodeExists(n, w);
    for (const k of ["pass", "fail"]) if (r[k] !== undefined) [].concat(r[k]).forEach((c) => checkCond(c, `${w} ${k}`));
    if (r.when !== undefined) checkCond(r.when, `${w} when`);
  }
  const areas = new Set(C.readiness.map((r) => r.area));
  ok(["Network and edge", "Identity and security", "Reliability", "Kubernetes", "Observability and operations", "Delivery", "Cost"].every((a) => areas.has(a)), "readiness: every core area covered");
  // a sensible default stack passes every checkable startup item
  const st = SE.defaultStack(C);
  const bad = C.readiness.filter((r) => r.stage === "startup" && SE.matches(C, r.when, st) && r.fail && [].concat(r.fail).some((c) => SE.matches(C, c, st))).map((r) => r.id);
  ok(bad.length === 0, `readiness: the default stack fails startup items ${bad.join(", ")}`);
}
if (has("msk")) {
  const k = ex("msk").kafka;
  ok(k && Number.isInteger(k.partitions) && k.partitions >= 2 && arr(k.keys) && k.keys.length >= k.partitions, "node msk: extras.kafka {partitions, keys[] ≥ partitions} missing");
}
if (has("dataloader")) {
  const d = ex("dataloader").demo;
  ok(d && str(d.query) && arr(d.withoutCalls) && d.withoutCalls.length >= 3 && str(d.withCall), "node dataloader: extras.demo {query, withoutCalls[], withCall} missing");
}

// frontend widget data
for (const id of (C.pickers.render?.options || [])) if (has(id)) {
  const t = ex(id).timeline;
  ok(t && ["ttfb", "fcp", "lcp", "tti"].every((k) => typeof t[k] === "number") && str(t.note), `node ${id}: extras.timeline {ttfb, fcp, lcp, tti, note} missing`);
  if (t) ok(t.ttfb <= t.fcp && t.fcp <= t.lcp && t.fcp <= t.tti, `node ${id}: timeline must satisfy ttfb ≤ fcp ≤ lcp and fcp ≤ tti`);
}
for (const id of (C.pickers.storage?.options || [])) if (has(id)) {
  const st = ex(id).storage;
  ok(st && ["capacity", "persistence", "network", "access", "blocks", "sentToServer"].every((k) => str(st[k])), `node ${id}: extras.storage {capacity, persistence, network, access, blocks, sentToServer} missing`);
}
if (has("core-web-vitals")) {
  const c = ex("core-web-vitals").crp;
  ok(c && c.baseline && ["lcp", "inp", "cls"].every((k) => typeof c.baseline[k] === "number"), "core-web-vitals: extras.crp.baseline {lcp, inp, cls} missing");
  ok(c && c.thresholds && ["lcp", "inp", "cls"].every((k) => arr(c.thresholds[k]) && c.thresholds[k].length === 2), "core-web-vitals: extras.crp.thresholds missing");
  const ids = (c && arr(c.factors) ? c.factors : []).map((f) => f.id).sort().join(",");
  ok(ids === "heavy-hydration,render-blocking-js,unoptimized-images", `core-web-vitals: crp.factors must be the 3 named factors, got ${ids}`);
  for (const f of (c && c.factors) || []) ok(str(f.label) && str(f.explain) && has(f.stage) && f.delta && ["lcp", "inp", "cls"].every((k) => typeof f.delta[k] === "number"), `core-web-vitals: factor ${f.id} incomplete or bad stage`);
  if (c && c.baseline && c.thresholds) ok(["lcp", "inp", "cls"].every((k) => c.baseline[k] <= c.thresholds[k][0]), "core-web-vitals: baseline should be all 'good'");
}

// ---------- widgets ----------
for (const [id, wd] of Object.entries(C.widgets)) {
  ok(wd.id === id && TABS.includes(wd.tab) && layerIds.has(wd.layer) && str(wd.title), `widget ${id}: needs id, tab, layer, title`);
  const wl = C.layers.find((l) => l.id === wd.layer);
  ok(!wl || wl.tab === wd.tab, `widget ${id}: layer "${wd.layer}" belongs to tab "${wl && wl.tab}", not "${wd.tab}"`);
}

// ---------- flows ----------
for (const [fid, f] of Object.entries(C.flows)) {
  const w = `flow ${fid}`;
  ok(TABS.includes(f.tab), `${w}: bad tab`);
  checkRef(f.origin, `${w} origin`);
  for (const e of f.entryPoints || []) { nodeExists(e.node, `${w} entryPoints`); ok(str(e.host), `${w}: entry point needs host`); }
  const segIds = new Set();
  const allStops = [];
  const walk = (stops, where) => {
    for (const s of stops) {
      if (s.fork) { ok(arr(s.fork) && s.fork.length >= 2, `${where}: fork needs ≥2 branches`); s.fork.forEach((b, i) => walk(b, `${where} fork[${i}]`)); continue; }
      allStops.push(s);
      const sw = `${where} stop ${s.stop}`;
      checkRef(s.stop, sw);
      if (s.egress !== undefined) ok(EGRESS.includes(s.egress), `${sw}: bad egress "${s.egress}"`);
      if (EGRESS_LABEL[s.egress]) ok(s.egressLabel === EGRESS_LABEL[s.egress], `${sw}: egress ${s.egress} needs egressLabel "${EGRESS_LABEL[s.egress]}"`);
      checkStatuses(s.statuses, sw, f.tab);
      checkCond(s.unless, `${sw} unless`); checkCond(s.when, `${sw} when`);
      if (s.turnFor !== undefined) ok(arr(s.turnFor) && s.turnFor.every((id) => (f.scenarios || []).some((x) => x.id === id)), `${sw}: turnFor lists an unknown scenario`);
      for (const v of s.variants || []) {
        checkCond(v.when, `${sw} variant`); checkStatuses(v.statuses, `${sw} variant`, f.tab);
        if (v.turnFor !== undefined) ok(arr(v.turnFor) && v.turnFor.every((id) => (f.scenarios || []).some((x) => x.id === id)), `${sw} variant: turnFor lists an unknown scenario`);
      }
      if (C.nodes[s.stop] && C.nodes[s.stop].kind === "wall" && s.egress === undefined) results.fail.push(`${sw}: walls must declare egress`);
    }
  };
  for (const seg of f.segments) {
    const sw = `${w} segment ${seg.id}`;
    ok(!segIds.has(seg.id), `${sw}: duplicate id`); segIds.add(seg.id);
    ok(SEG_KINDS.includes(seg.kind), `${sw}: bad kind "${seg.kind}"`);
    ok(SEG_TYPES.includes(seg.type), `${sw}: bad type "${seg.type}"`);
    checkCond(seg.when, `${sw} when`); checkCond(seg.unless, `${sw} unless`);
    for (const v of seg.variants || []) checkCond(v.when, `${sw} variant`);
    for (const sc of seg.scenarios || []) ok((f.scenarios || []).some((x) => x.id === sc), `${sw}: unknown scenario ${sc}`);
    if (seg.then) nodeExists(seg.then, `${sw} then`);
    if (seg.stops === "@request") ok(f.segments.some((s) => s.type === "request"), `${sw}: @request needs a request segment`);
    else if (ok(arr(seg.stops), `${sw}: stops must be an array or "@request"`)) walk(seg.stops, sw);
    if (seg.concurrentWith) ok(seg.concurrentWith === "response" || f.segments.some((s) => s.id === seg.concurrentWith), `${sw}: concurrentWith unknown`);
  }
  for (const sc of f.scenarios || []) {
    checkCond(sc.when, `${w} scenario ${sc.id}`);
    if (sc.unless) checkCond(sc.unless, `${w} scenario ${sc.id} unless`);
    if (sc.turnAt) {
      ok(["edgeCache", "appCache", "blocker", "stop"].includes(sc.turnAt), `${w} scenario ${sc.id}: bad turnAt`);
      if (sc.turnAt === "stop") ok(allStops.some((s) => (s.turnFor || []).includes(sc.id)), `${w} scenario ${sc.id}: no stop lists it in turnFor`);
      else ok(allStops.some((s) => s[sc.turnAt]), `${w} scenario ${sc.id}: no stop flagged ${sc.turnAt}`);
      if (f.tab === "delivery") ok(str(sc.status) && /^[✓✗] \S/.test(sc.status), `${w} scenario ${sc.id}: delivery status must start with ✓ or ✗`);
      else ok(str(sc.status) && /^[1-5]\d\d\b/.test(sc.status), `${w} scenario ${sc.id}: status must start with an HTTP code`);
    }
  }
}

// ---------- rules ----------
const ruleIds = new Set();
for (const r of C.rules) {
  const w = `rule ${r.id}`;
  ok(str(r.id) && !ruleIds.has(r.id), `${w}: missing or duplicate id`); ruleIds.add(r.id);
  ok(["info", "warn"].includes(r.level), `${w}: level must be info or warn`);
  ok(TABS.includes(r.tab), `${w}: bad tab`);
  ok(str(r.text), `${w}: needs text`);
  ok(arr(r.layers) && r.layers.length && r.layers.every((l) => layerIds.has(l)), `${w}: layers must resolve`);
  ok(r.when && Object.keys(r.when).length, `${w}: needs a when condition`);
  checkCond(r.when, w);
}

// ---------- questions ----------
const n35 = (a) => arr(a) && a.length >= 3 && a.length <= 5 && a.every(str);
for (const [id, q] of Object.entries(C.questions)) {
  const w = `question ${id}`;
  ok(q.id === id && id.startsWith("q-"), `${w}: id must match key and start with q-`);
  ok(str(q.title) && str(q.prompt), `${w}: needs title and prompt`);
  ok(q.requirements && n35(q.requirements.functional) && n35(q.requirements.nonFunctional), `${w}: needs 3-5 functional and 3-5 non-functional requirements`);
  ok(q.estimate && arr(q.estimate.assumptions) && q.estimate.assumptions.length && arr(q.estimate.formulas) && q.estimate.formulas.length && q.estimate.formulas.every((f) => str(f.label) && str(f.expr) && str(f.result)), `${w}: estimate needs assumptions and formulas {label, expr, result}`);
  if (ok(q.stack && q.stack.picks && typeof q.stack.picks === "object", `${w}: stack.picks missing`)) {
    for (const [pk, pv] of Object.entries(q.stack.picks)) {
      if (ok(C.pickers[pk], `${w}: stack key "${pk}" is not a picker`)) {
        ok(C.pickers[pk].tab === "infra", `${w}: stack picker "${pk}" is not an Infrastructure picker`);
        ok(C.pickers[pk].options.includes(pv), `${w}: stack value "${pv}" is not an option of "${pk}"`);
      }
    }
    for (const t of [...(q.stack.on || []), ...(q.stack.off || [])]) ok(C.toggles[t], `${w}: stack toggle "${t}" unknown`);
    ok(!(q.stack.on || []).some((t) => (q.stack.off || []).includes(t)), `${w}: toggle both on and off`);
    ok(str(q.stack.why), `${w}: stack.why missing`);
    // the loaded stack must not trigger a warn rule (a recommended stack should be coherent)
    const st = SE.defaultStack(C);
    Object.assign(st.picks, q.stack.picks);
    for (const t of q.stack.on || []) st.toggles[t] = true;
    for (const t of q.stack.off || []) st.toggles[t] = false;
    const warns = C.rules.filter((r) => r.level === "warn" && (r.tab === "infra" || r.tab === "system-design") && SE.matches(C, r.when, st)).map((r) => r.id);   // questions load an Infrastructure stack
    if (warns.length) warn(`${w}: recommended stack triggers warn rules: ${warns.join(", ")}`);
  }
  if (ok(arr(q.blocks) && q.blocks.length >= 3 && q.blocks.length <= 6, `${w}: needs 3-6 building blocks`)) {
    for (const b of q.blocks) {
      if (nodeExists(b.id, `${w} blocks`) && C.nodes[b.id]) ok((C.nodes[b.id].layer === "building-blocks" || C.nodes[b.id].alsoBlock) && C.nodes[b.id].kind === "pattern", `${w}: block "${b.id}" is not a building-block pattern`);
      ok(str(b.why), `${w}: block ${b.id} needs why`);
    }
  }
  ok(arr(q.tradeoffs) && q.tradeoffs.length >= 2 && q.tradeoffs.length <= 4 && q.tradeoffs.every((t) => ["a", "b", "pickA", "pickB"].every((k) => str(t[k]))), `${w}: needs 2-4 tradeoffs {a, b, pickA, pickB}`);
  ok(arr(q.breaks) && q.breaks.length >= 1 && q.breaks.length <= 3 && q.breaks.every((b) => str(b.title) && str(b.detail) && str(b.mitigation)), `${w}: needs 1-3 breaks {title, detail, mitigation}`);
  ok(arr(q.ladder) && q.ladder.length === 3 && ["1K", "1M", "100M"].every((u, i) => q.ladder[i] && q.ladder[i].users === u && arr(q.ladder[i].changes) && q.ladder[i].changes.length), `${w}: ladder needs 1K, 1M, 100M with changes`);
}

// ---------- reachability (warnings) ----------
const placedSomewhere = new Set();
for (const l of C.layers) for (const row of l.rows) {
  for (const r of [row.spine, row.wall, ...(row.left || []), ...(row.right || []), ...(row.nodes || []), ...(row.pair || [])]) if (r && !SE.util.isSlot(r)) placedSomewhere.add(r);
}
for (const p of Object.values(C.pickers)) p.options.forEach((o) => placedSomewhere.add(o));
for (const wd of Object.values(C.widgets)) (wd.nodes || []).forEach((o) => { nodeExists(o, `widget ${wd.id}`); placedSomewhere.add(o); });
for (const [id, n] of Object.entries(C.nodes)) {
  const layer = C.layers.find((l) => l.id === n.layer);
  if (!placedSomewhere.has(id) && !(layer && layer.hidden)) warn(`node ${id}: not drawn in any row or picker (reachable via concept index and links only)`);
}

// ---------- secrets scan over raw source ----------
const SECRET_PATTERNS = [
  [/\b(AKIA|ASIA)[0-9A-Z]{16}\b/, "AWS access key id"],
  [/aws_secret_access_key\s*[:=]\s*["']?[A-Za-z0-9/+=]{40}/i, "AWS secret access key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key block"],
  [/\bsk_live_[0-9a-zA-Z]{10,}/, "Stripe live key"],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, "GitHub token"],
  [/\bxox[abpr]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, "Google API key"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}/, "encoded JWT (use decoded parts and a fake signature)"]
];
for (const f of files) {
  const src = fs.readFileSync(path.join(ROOT, f), "utf8");
  for (const [re, label] of SECRET_PATTERNS) ok(!re.test(src), `${f}: looks like a real secret (${label})`);
}

// ---------- engine: plans ----------
function stackWith(picks = {}, toggles = {}) {
  const s = SE.defaultStack(C);
  Object.assign(s.picks, picks); Object.assign(s.toggles, toggles);
  return s;
}
// --stub: fill pending ids with minimal placeholder nodes so plan checks can run before content exists
if (process.argv.includes("--stub") && results.pending.size) {
  const NONE = new Set(["no-cache", "no-pooler", "direct-to-service"]);
  for (const id of results.pending) {
    const picker = Object.values(C.pickers).find((p) => p.options.includes(id));
    const layer = picker ? picker.layer : (C.layers.find((l) => l.rows.some((r) => JSON.stringify(r).includes(`"${id}"`))) || { id: "rail" }).id;
    C.nodes[id] = { id, tab: "infra", layer, kind: id.startsWith("nacl") || id.startsWith("sg-") ? "wall" : "component", name: id, none: NONE.has(id) || undefined, optional: Object.values(C.toggles).some((t) => t.node === id && t.chip !== false) || undefined };
  }
  console.log(`(stubbed ${results.pending.size} pending nodes for plan checks)`);
  results.pending.clear();
}
const missingContent = ALLOW_MISSING && results.pending.size > 0;
function planOk(flowId, stack, opts, label) {
  try { return SE.plan(C, flowId, stack, opts); }
  catch (e) { ok(false, `plan ${label}: threw ${e.message}`); return null; }
}
if (C.flows.infra && !missingContent) {
  const names = (hops) => SE.flatHops(hops).map((h) => h.node);
  const def = planOk("infra", stackWith(), {}, "default");
  if (def) {
    const fwd = names(def.forward);
    ok(fwd[0] === def.origin, "infra default: forward route starts at the client");
    ok(["shield", "waf", "cloudfront", "igw", "nacl-public", "sg-lb", "alb", "nacl-private", "sg-app", "ecs-fargate"].every((x) => fwd.includes(x)), `infra default: forward route missing stops (${fwd.join(" → ")})`);
    const retSkip = def.ret.filter((h) => h.egress === "skip").map((h) => h.node);
    ok(retSkip.includes("shield") && retSkip.includes("waf"), "infra default: return lane skips Shield and WAF");
    ok(def.ret.filter((h) => C.nodes[h.node]?.kind === "wall").every((h) => h.node.startsWith("nacl") ? h.egressLabel === EGRESS_LABEL.evaluate : h.egressLabel === EGRESS_LABEL.auto), "infra default: NACL egress = evaluate (stateless), SG egress = auto (stateful)");
    ok(def.entry && def.entry.node === "cloudfront", "infra default: DNS answers CloudFront");
    ok(def.segments.some((s) => s.kind === "dns") && def.segments.some((s) => s.kind === "token"), "infra default: DNS and token side trips present");
    ok((def.touch.shield || []).includes("request") && !(def.touch.shield || []).includes("response"), "infra trace: Shield touches request but not response");
    const ct = def.touch[def.origin] || [];
    ok(["request", "response", "dns", "token"].every((t) => ct.includes(t)), `infra trace: client touches its four lines (got ${ct.join(", ")})`);
    ok(def.sr.forward.length === fwd.length && def.sr.ret.length > 0 && /Route 53/.test(def.sr.dns), "infra sr text: forward, return and DNS present");
  }
  const cfOff = planOk("infra", stackWith({}, { cloudfront: false }), {}, "cloudfront off");
  if (cfOff) { ok(!names(cfOff.forward).includes("cloudfront"), "cloudfront off: removed from route"); ok(cfOff.entry && cfOff.entry.node === "alb", "cloudfront off: DNS answers the load balancer"); }
  const wafOff = planOk("infra", stackWith({}, { waf: false }), { scenario: "waf-block" }, "waf off");
  if (wafOff) { ok(!names(wafOff.forward).includes("waf"), "waf off: removed from route"); ok(wafOff.scenarioFallback && !wafOff.turnaround, "waf off: waf-block scenario falls back to a normal request"); }
  const lam = planOk("infra", stackWith({ compute: "lambda", lb: "api-gateway" }), {}, "lambda");
  if (lam) { const f = names(lam.forward); ok(!f.includes("nacl-private") && !f.includes("sg-app") && !f.includes("igw"), "lambda + API Gateway: skips private NACL, app SG and IGW"); }
  const hit = planOk("infra", stackWith(), { scenario: "edge-hit" }, "edge hit");
  if (hit) { ok(hit.turnaround && hit.turnaround.at === "cloudfront" && names(hit.forward).slice(-1)[0] === "cloudfront", "edge-hit: turns around at CloudFront"); ok(!hit.segments.some((s) => s.kind === "event"), "edge-hit: no async event (compute never reached)"); }
  const app = planOk("infra", stackWith(), { scenario: "app-hit" }, "app hit");
  if (app) ok(app.turnaround && app.turnaround.at === "elasticache-valkey", "app-hit: turns around at the cache");
  const blk = planOk("infra", stackWith(), { scenario: "waf-block" }, "waf block");
  if (blk) ok(blk.turnaround && blk.turnaround.at === "waf" && /^403/.test(blk.turnaround.status), "waf-block: 403 at WAF");
  const dynamo = planOk("infra", stackWith({ db: "dynamodb", cache: "no-cache" }), {}, "dynamodb");
  if (dynamo) { const f = names(dynamo.forward); ok(!f.includes("rds-proxy") && !f.includes("sg-data") && f.includes("dynamodb"), "dynamodb + no cache: no pooler, no data SG"); }
  const poison = planOk("infra", stackWith(), { scenario: "poison" }, "poison");
  if (poison) ok(poison.segments.some((s) => s.kind === "dead" && s.thenHop && s.thenHop.node === "dlq"), "poison: retries end in the DLQ");
  const ws = planOk("infra", stackWith({ realtime: "rt-websocket" }), {}, "websocket");
  if (ws) ok(ws.segments.some((s) => s.kind === "connection" && s.direction === "both"), "websocket: persistent both-way connection lane");
  const sp = planOk("infra", stackWith({ realtime: "rt-short-polling" }), {}, "short polling");
  if (sp) ok(sp.segments.find((s) => s.type === "request").repeat > 1, "short polling: request repeats");
  // every client, every option, every scenario
  for (const [pid, p] of Object.entries(C.pickers)) if (p.tab === "infra") for (const o of p.options) {
    for (const sc of C.flows.infra.scenarios) planOk("infra", stackWith({ [pid]: o }), { scenario: sc.id }, `${pid}=${o} / ${sc.id}`);
  }
  // random stacks
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 400; i++) {
    const picks = {};
    for (const [pid, p] of Object.entries(C.pickers)) if (p.tab === "infra") picks[pid] = p.options[Math.floor(rnd() * p.options.length)];
    const st = stackWith(picks, { waf: rnd() > 0.3, cloudfront: rnd() > 0.3, dataloader: rnd() > 0.5 });
    const pl = planOk("infra", st, { scenario: C.flows.infra.scenarios[i % C.flows.infra.scenarios.length].id }, `random #${i}`);
    if (!pl) continue;
    const f = names(pl.forward);
    ok(f.length >= 2 && f[0] === st.picks.client, `random #${i}: route starts at client`);
    ok(new Set(f).size === f.length, `random #${i}: no stop visited twice`);
    ok(pl.ret.every((h) => EGRESS.includes(h.egress)), `random #${i}: return egress valid`);
    ok(pl.entry, `random #${i}: DNS has an entry point`);
    if (st.picks.compute === "lambda") ok(!f.includes("nacl-private") && !f.includes("sg-app"), `random #${i}: lambda skips private NACL + app SG`);
  }
}

// ---------- engine: frontend persona flows ----------
if (C.flows["fe-human"] && !missingContent) {
  const names = (hops) => SE.flatHops(hops).map((h) => h.node);
  const fe = (persona, picks = {}) => stackWith(Object.assign({ persona }, picks));
  const segOf = (pl, id) => pl.segments.find((s) => s.id === id);
  for (const persona of C.pickers.persona.options) {
    const fid = "fe-" + persona.replace("persona-", "");
    ok(!!C.flows[fid], `frontend: flow ${fid} exists for ${persona}`);
    for (const r of C.pickers.render.options) for (const sc of (C.flows[fid]?.scenarios || [])) {
      const pl = planOk(fid, fe(persona, { render: r }), { scenario: sc.id }, `${fid}/${r}/${sc.id}`);
      if (pl) ok(pl.forward.length >= 2 && pl.forward[0].node === persona && pl.entry && pl.entry.node === "fe-cdn", `${fid}/${r}/${sc.id}: route starts at the persona, DNS answers with the CDN`);
    }
  }
  const h = planOk("fe-human", fe("persona-human"), {}, "fe-human default");
  if (h) {
    const f = names(h.forward);
    ok(f.join(">") === "persona-human>fe-waf>edge-middleware>fe-cdn>security-headers>render-ssr", `fe-human: request route ${f.join(">")}`);
    ok(h.ret.find((x) => x.node === "fe-waf")?.egress === "skip", "fe-human: return lane skips the WAF");
    const rp = segOf(h, "render"), fk = rp && rp.hops.find((x) => x.fork);
    ok(fk && fk.fork.length === 2 && names(fk.fork[0]).join(">") === "html-doc>dom-tree" && names(fk.fork[1]).join(">") === "css-doc>cssom", "fe-human: HTML→DOM and CSS→CSSOM run as parallel lanes");
    const after = rp ? rp.hops[rp.hops.indexOf(fk) + 1] : null;
    ok(after && after.node === "render-tree", "fe-human: parallel lanes converge at the render tree");
    ok(names(rp.hops).includes("hydration"), "fe-human SSR: hydration on the pipeline");
    ok(segOf(h, "build") && segOf(h, "build").kind === "build", "fe-human: deploy-time build pipeline");
  }
  const csr = planOk("fe-human", fe("persona-human", { render: "render-csr" }), {}, "fe-human csr");
  if (csr) ok(!names(segOf(csr, "render").hops).includes("hydration"), "fe-human CSR: no hydration step");
  const ddos = planOk("fe-ddos-bot", fe("persona-ddos-bot"), {}, "fe-ddos default");
  if (ddos) {
    ok(ddos.turnaround && ddos.turnaround.at === "fe-waf" && /^429/.test(ddos.turnaround.status), "fe-ddos-bot: default turns around at the WAF with 429");
    ok(!ddos.segments.some((s) => s.kind === "render"), "fe-ddos-bot: no rendering");
  }
  const blk = planOk("fe-ddos-bot", fe("persona-ddos-bot"), { scenario: "waf-block" }, "fe-ddos 403");
  if (blk) ok(blk.turnaround && /^403/.test(blk.turnaround.status), "fe-ddos-bot: waf-block scenario returns 403");
  const seo = planOk("fe-seo-bot", fe("persona-seo-bot"), {}, "fe-seo");
  if (seo) {
    const all = seo.segments.flatMap((s) => names(s.hops));
    ok(["robots-txt", "sitemap-xml", "html-metadata", "opengraph", "json-ld"].every((n) => all.includes(n)), "fe-seo-bot: robots.txt, sitemap.xml, metadata, OpenGraph and JSON-LD on the route");
    ok(!all.includes("hydration"), "fe-seo-bot: no hydration");
  }
  const seoCsr = SE.plan(C, "fe-seo-bot", fe("persona-seo-bot", { render: "render-csr" }), {});
  ok(C.rules.some((r) => r.id === "csr-seo" && SE.matches(C, r.when, fe("persona-seo-bot", { render: "render-csr" }))), "fe-seo-bot + CSR: crawlability warning applies");
  ok(/empty/.test(SE.flatHops(segOf(seoCsr, "render").hops).find((x) => x.node === "dom-tree").label), "fe-seo-bot + CSR: DOM label says the content is empty");
  const ai = planOk("fe-ai-agent", fe("persona-ai-agent"), {}, "fe-ai");
  if (ai) {
    const all = ai.segments.flatMap((s) => names(s.hops));
    ok(["llms-txt", "accessibility-tree", "webmcp"].every((n) => all.includes(n)), "fe-ai-agent: llms.txt, accessibility tree and WebMCP on the route");
  }
}

// ---------- engine: parallel lanes (synthetic, independent of content) ----------
{
  const T = { nodes: {}, layers: [{ id: "t", tab: "frontend", title: "t", blurb: "t", rows: [{ nodes: ["a", "b1", "b2", "c1", "c2", "j"] }] }], pickers: {}, toggles: {}, rules: [], flows: {} };
  for (const id of ["a", "b1", "b2", "c1", "c2", "j"]) T.nodes[id] = { id, tab: "frontend", layer: "t", kind: "component", name: id };
  T.flows.t = { id: "t", tab: "frontend", origin: "a", segments: [{ id: "p", kind: "render", type: "pipeline",
    stops: [{ stop: "a" }, { fork: [[{ stop: "b1" }, { stop: "b2" }], [{ stop: "c1" }, { stop: "c2" }]] }, { stop: "j" }] }] };
  try {
    const p = SE.plan(T, "t", SE.defaultStack(T), {});
    const hops = p.segments[0].hops;
    ok(hops.length === 3 && hops[1].fork && hops[1].fork.length === 2 && hops[2].node === "j", "engine: pipeline fork resolves into 2 branches converging at the next stop");
    ok(SE.flatHops(hops).length === 6, "engine: flatHops covers both branches");
  } catch (e) { ok(false, `engine fork plan threw: ${e.message}`); }
}

// ---------- system design & security diagrams ----------
const SD_ROLES = ["input", "backend", "store", "external", "focal", "optional"];
const SD_ZONE_KINDS = ["default", "security", "tx"];
const SD_STEP_KINDS = ["default", "link", "accent", "async"];
function validateStepDiagram(w, d) {
  ok(str(d.summary), `${w}: needs summary for accessible <desc>`);
  ok(arr(d.nodes) && d.nodes.length >= 3 && d.nodes.length <= 9, `${w}: needs 3-9 nodes`);
  ok(arr(d.zones) && d.zones.length >= 1 && d.zones.length <= 3, `${w}: needs 1-3 flat zones`);
  const zoneCells = new Set();
  for (const z of d.zones || []) {
    ok(str(z.label) && z.label.length <= 28, `${w}: zone "${z.label}" needs 1-28 char label`);
    ok(SD_ZONE_KINDS.includes(z.kind || "default"), `${w}: zone "${z.label}" bad kind`);
    ok(Number.isInteger(z.c0) && Number.isInteger(z.c1) && z.c0 >= 0 && z.c1 >= z.c0 && z.c1 <= 4, `${w}: zone "${z.label}" bad cols`);
    ok(Number.isInteger(z.r0) && Number.isInteger(z.r1) && z.r0 >= 0 && z.r1 >= z.r0 && z.r1 <= 2, `${w}: zone "${z.label}" bad rows`);
    for (let c = z.c0; c <= z.c1; c++) for (let r = z.r0; r <= z.r1; r++) {
      ok(!zoneCells.has(c + ":" + r), `${w}: overlapping zones at ${c},${r}`);
      zoneCells.add(c + ":" + r);
    }
  }
  const ids = new Set(), cells = new Set();
  let focalCount = 0;
  for (const n of d.nodes || []) {
    ok(str(n.id) && !ids.has(n.id), `${w}: node id "${n.id}" missing or duplicate`); ids.add(n.id);
    ok(str(n.label) && n.label.length <= 18, `${w}: node "${n.id}" label must be 1-18 characters to fit its box`);
    ok(SD_ROLES.includes(n.role), `${w}: node "${n.id}" invalid role "${n.role}"`);
    if (n.role === "focal") focalCount++;
    ok(str(n.tag) && n.tag.length <= 8, `${w}: node "${n.id}" tag must be 1-8 chars`);
    ok(str(n.sub) && n.sub.length <= 22, `${w}: node "${n.id}" sublabel must be 1-22 chars`);
    ok(str(n.glyph), `${w}: node "${n.id}" missing glyph`);
    ok(Number.isInteger(n.col) && n.col >= 0 && n.col <= 4 && Number.isInteger(n.row) && n.row >= 0 && n.row <= 2, `${w}: node "${n.id}" needs col 0-4 and row 0-2`);
    ok(!cells.has(n.col + ":" + n.row), `${w}: two nodes share cell ${n.col},${n.row}`); cells.add(n.col + ":" + n.row);
    if (n.node) ok(C.nodes[n.node], `${w}: node "${n.id}" links unknown catalog node "${n.node}"`);
  }
  ok(focalCount >= 1 && focalCount <= 2, `${w}: needs 1-2 focal nodes (got ${focalCount})`);
  ok(arr(d.flows) && d.flows.length >= 1, `${w}: needs at least one flow`);
  const used = new Set(), flowIds = new Set();
  for (const f of d.flows || []) {
    ok(str(f.id) && !flowIds.has(f.id), `${w}: flow id "${f.id}" missing or duplicate`); flowIds.add(f.id);
    ok(str(f.label) && arr(f.steps) && f.steps.length >= 3, `${w}: flow "${f.id}" needs id, label and at least 3 steps`);
    for (const st of f.steps || []) {
      ok(ids.has(st.from) && ids.has(st.to) && st.from !== st.to, `${w}/${f.id}: step "${st.text}" must join two different known nodes`);
      ok(str(st.tag) && st.tag.length <= 14, `${w}/${f.id}: step tag "${st.tag}" must be 1-14 chars`);
      ok(SD_STEP_KINDS.includes(st.kind || "default"), `${w}/${f.id}: bad step kind "${st.kind}"`);
      ok(str(st.text), `${w}/${f.id}: every step needs text`);
      used.add(st.from); used.add(st.to);
    }
  }
  for (const id of ids) ok(used.has(id), `${w}: node "${id}" is not used by any step`);
  for (const f of d.flows || []) {
    try { const L = SE.diagramLayout(d, f); ok(L.problems.length === 0, `${w}/${f.id}: layout ${L.problems.join("; ")}`); }
    catch (e) { ok(false, `${w}/${f.id}: layout threw ${e.message}`); }
  }
}
// ---------- cards: pictures, pros and cons, deeper links ----------
ok(C._cardProblems.length === 0, `cards: ${C._cardProblems.join("; ")}`);
const PIC_KINDS = ["flow", "stack", "split", "rows", "dots", "line"];
for (const [id, n] of Object.entries(C.nodes)) {
  const w = `card ${id}`;
  if (n.pic && Object.keys(n.pic).length) {
    const kinds = PIC_KINDS.filter((k) => n.pic[k]);
    if (ok(kinds.length === 1, `${w}: picture needs exactly one kind`)) {
      const p = n.pic;
      if (p.flow) ok(p.flow.filter((s) => s[0] !== ">").length >= 2 && p.flow.filter((s) => s[0] !== ">").length <= 6 && p.flow[0][0] !== ">" && p.flow.at(-1)[0] !== ">", `${w}: flow needs 2-6 boxes and arrows only between them`);
      if (p.stack) ok(p.stack.length >= 2 && p.stack.length <= 5, `${w}: stack needs 2-5 layers`);
      if (p.split) ok(p.split.length >= 2 && p.split.length <= 3 && p.split.every((c) => str(c[0]) && arr(c[1]) && c[1].length), `${w}: split needs 2-3 columns with items`);
      if (p.rows) ok(p.rows.length >= 2 && p.rows.length <= 6 && p.rows.every((r) => r.length === p.rows[0].length), `${w}: rows must all have the header's length`);
      if (p.dots) ok(p.dots.every((d) => d[0] >= 0 && d[0] <= 320 && d[1] >= 24 && d[1] <= 150) && (p.links || []).every((l) => p.dots[l[0]] && p.dots[l[1]]), `${w}: dots out of range or a link to nothing`);
    }
  }
  if (n.choice) ok(arr(n.choice.pros) && n.choice.pros.length >= 2 && arr(n.choice.cons) && n.choice.cons.length >= 2 && str(n.choice.bestFor), `${w}: choice needs 2+ pros, 2+ cons and bestFor`);
  for (const g of n.deeper || []) {
    ok(str(g.title) && g.items.length, `${w}: deeper group needs a title and items`);
    for (const it of g.items) { nodeExists(it.id, `${w} deeper`); ok(it.id !== id, `${w}: goes deeper into itself`); }
  }
  // Docker reads "# ..." after an instruction as part of it; only RUN hands the line to a shell, which ignores it
  if (n.config && n.config.lang === "dockerfile") for (const ln of n.config.value.split("\n")) ok(/^\s*#/.test(ln) || /^RUN\b/.test(ln) || !/\s#/.test(ln), `${w}: Dockerfile comment must be on its own line: "${ln}"`);
  const txt = n.config && typeof n.config.value === "string" ? n.config.value : "";
  if (/postgres:\d/.test(txt)) ok(/POSTGRES_PASSWORD/.test(txt), `${w}: the postgres image will not start without POSTGRES_PASSWORD`);
}
for (const id of Object.keys(C.nodes).filter((k) => C.nodes[k].layer === "db-kinds")) ok(C.nodes[id].choice && C.nodes[id].pic, `${id}: every kind of database needs pros, cons and a picture`);
const EXTRA_DIAGRAMS = ["computers-network", "containers-k8s", "ai-tokenizer", "ai-transformer", "ai-training", "ai-inference", "ai-evals", "sec-secrets"];
for (const tab of ["start", "computers", "containers", "ai", ...EXTRA_DIAGRAMS]) ok(C.tabDiagrams && C.tabDiagrams[tab], `tab ${tab}: needs its overview diagram (tab-diagrams.js)`);
for (const [tab, d] of Object.entries(C.tabDiagrams || {})) { ok((TABS.includes(tab) || EXTRA_DIAGRAMS.includes(tab)) && str(d.title), `tab diagram ${tab}: needs a known tab and a title`); validateStepDiagram(`tab diagram ${tab}`, d); }
for (const qid of Object.keys(C.questions)) ok(C.diagrams && C.diagrams[qid], `question ${qid}: needs an architecture diagram (sd-diagrams.js)`);
for (const [qid, d] of Object.entries(C.diagrams || {})) {
  const w = `diagram ${qid}`;
  if (!ok(C.questions[qid], `${w}: no such question`)) continue;
  validateStepDiagram(w, d);
}

// ---------- security scenarios, diagrams, layer attacks & hardening ----------
const SEC_TIERS = ["baseline", "defense-in-depth", "zero-trust"];
const SEC_LADDER = ["Baseline", "Defense in depth", "Zero trust"];
const SEC_SURFACES = ["Edge & Network", "Frontend", "Frontend ↔ Auth", "Identity & Auth", "API & App", "Backend → Data", "Backend → VPC/IAM", "Delivery"];
const SEC_HARDENING_LAYERS = ["Edge & DDoS", "Auth & Session", "Network & VPC", "Backend & Data", "Frontend & Browser", "Delivery & Supply Chain"];
// Layers that carry per-band attack drawers. Intentionally none: infra clients/realtime/foundations/rail,
// frontend fe-personas/fe-rail, delivery dl-operate/dl-rail; system-design and security have no diagram bands.
const SEC_ATTACK_LAYERS = {
  infra: ["edge", "auth", "network", "load-balancing", "middle", "compute", "async", "caching", "data", "kubernetes", "private-access"],
  frontend: ["fe-build", "fe-connection", "fe-edge", "fe-rendering", "fe-engine", "fe-runtime", "fe-bridge"],
  delivery: ["dl-code", "dl-branching", "dl-ci", "dl-release", "dl-deploy", "dl-progressive"]
};
ok(Object.keys(C.securityScenarios || {}).length >= 8, "security: at least 8 security scenarios needed");
for (const [sid, s] of Object.entries(C.securityScenarios || {})) {
  const w = `security scenario ${sid}`;
  ok(s.id === sid && sid.startsWith("sec-"), `${w}: id must match key and start with sec-`);
  ok(str(s.title) && str(s.surface) && str(s.prompt), `${w}: needs title, surface and prompt`);
  ok(SEC_SURFACES.includes(s.surface), `${w}: surface "${s.surface}" is not in the Security filter map (SURFACE_GROUP in js/app/security.js)`);
  ok(s.mechanism && str(s.mechanism.entry) && arr(s.mechanism.steps) && s.mechanism.steps.length >= 3 && s.mechanism.steps.every(str) && str(s.mechanism.goal), `${w}: mechanism incomplete`);
  ok(s.impact && arr(s.impact.blastRadius) && s.impact.blastRadius.length >= 2 && s.impact.blastRadius.every(str) && arr(s.impact.signals) && s.impact.signals.length >= 2 && s.impact.signals.every(str), `${w}: impact incomplete`);
  if (ok(s.stack && s.stack.picks && typeof s.stack.picks === "object", `${w}: stack.picks missing`)) {
    for (const [pk, pv] of Object.entries(s.stack.picks)) {
      if (ok(C.pickers[pk], `${w}: stack key "${pk}" is not a picker`)) {
        ok(C.pickers[pk].tab === "infra", `${w}: stack picker "${pk}" is not an Infrastructure picker`);
        ok(C.pickers[pk].options.includes(pv), `${w}: stack value "${pv}" is not an option of "${pk}"`);
      }
    }
    for (const t of [...(s.stack.on || []), ...(s.stack.off || [])]) ok(C.toggles[t], `${w}: stack toggle "${t}" unknown`);
    ok(str(s.stack.why), `${w}: stack.why missing`);
    const st = SE.defaultStack(C);
    Object.assign(st.picks, s.stack.picks);
    for (const t of s.stack.on || []) st.toggles[t] = true;
    for (const t of s.stack.off || []) st.toggles[t] = false;
    const warns = C.rules.filter((r) => r.level === "warn" && (r.tab === "infra" || r.tab === "system-design") && SE.matches(C, r.when, st)).map((r) => r.id);
    ok(warns.length === 0, `${w}: hardened stack triggers warn rules: ${warns.join(", ")} (scope: infra/system-design warns only — scenario stacks load Infrastructure picks, so Delivery-tab warns like push-creds are out of scope)`);
  }
  if (ok(arr(s.defenses) && s.defenses.length >= 3 && s.defenses.length <= 6, `${w}: needs 3-6 defenses`)) {
    ok(new Set(s.defenses.map((df) => df.id)).size === s.defenses.length, `${w}: defense ids must be unique`);
    for (const df of s.defenses) { nodeExists(df.id, `${w} defenses`); ok(str(df.why), `${w}: defense ${df.id} needs why`); }
  }
  ok(arr(s.tradeoffs) && s.tradeoffs.length >= 2 && s.tradeoffs.length <= 4 && s.tradeoffs.every((t) => ["a", "b", "pickA", "pickB"].every((k) => str(t[k]))), `${w}: needs 2-4 tradeoffs`);
  ok(arr(s.bypasses) && s.bypasses.length >= 2 && s.bypasses.every((b) => str(b.title) && str(b.detail) && str(b.mitigation)), `${w}: needs 2+ bypasses`);
  ok(arr(s.ladder) && s.ladder.length === 3 && SEC_LADDER.every((t, i) => s.ladder[i] && s.ladder[i].tier === t && arr(s.ladder[i].changes) && s.ladder[i].changes.length >= 2 && s.ladder[i].changes.every(str)), `${w}: ladder needs Baseline, Defense in depth, Zero trust`);
  ok(C.securityDiagrams && C.securityDiagrams[sid], `${w}: needs a diagram in sec-diagrams.js`);
}
for (const [sid, d] of Object.entries(C.securityDiagrams || {})) {
  const w = `security diagram ${sid}`;
  if (!ok(C.securityScenarios && C.securityScenarios[sid], `${w}: no such security scenario`)) continue;
  ok(arr(d.flows) && d.flows.length >= 2, `${w}: needs attack and defended flows`);
  ok(arr(d.flows) && d.flows[0] && d.flows[0].id === "attack" && d.flows[1] && d.flows[1].id === "defended", `${w}: first two flows must be attack then defended (got ${(d.flows || []).map((f) => f.id).join(", ")})`);
  validateStepDiagram(w, d);
}
const seenAttacks = new Set();
const layerById = new Map(C.layers.map((l) => [l.id, l]));
for (const [lid, list] of Object.entries(C.layerAttacks || {})) {
  ok(layerIds.has(lid), `layerAttacks: unknown layer "${lid}"`);
  ok(["infra", "frontend", "delivery"].includes((layerById.get(lid) || {}).tab), `layerAttacks ${lid}: attack drawers render only on infra/frontend/delivery diagram bands`);
  ok(arr(list) && list.length >= 1, `layerAttacks ${lid}: needs non-empty array`);
  for (const a of list || []) {
    const w = `layerAttack ${lid}/${a.id}`;
    ok(str(a.id) && !seenAttacks.has(a.id), `${w}: missing or duplicate id`); seenAttacks.add(a.id);
    ok(str(a.name) && str(a.surface) && str(a.how) && str(a.prevent), `${w}: needs name, surface, how, prevent`);
    ok(arr(a.defenses) && a.defenses.length >= 1, `${w}: needs defenses[]`);
    for (const id of a.defenses || []) nodeExists(id, w);
    if (a.exposedWhen !== undefined) [].concat(a.exposedWhen).forEach((c) => checkCond(c, `${w} exposedWhen`));
    if (a.scenario !== undefined) ok(C.securityScenarios && C.securityScenarios[a.scenario], `${w}: unknown scenario "${a.scenario}"`);
  }
}
for (const [tab, lids] of Object.entries(SEC_ATTACK_LAYERS)) for (const lid of lids) ok(arr(C.layerAttacks && C.layerAttacks[lid]) && C.layerAttacks[lid].length >= 1, `layerAttacks: ${tab} layer "${lid}" has no attack vectors (update SEC_ATTACK_LAYERS in check.mjs if that is intentional)`);
if (ok(arr(C.hardening) && C.hardening.length >= 18, "hardening: C.hardening (18+) needed")) {
  const seenH = new Set();
  for (const r of C.hardening) {
    const w = `hardening ${r.id}`;
    ok(str(r.id) && !seenH.has(r.id), `${w}: missing or duplicate id`); seenH.add(r.id);
    ok(SEC_HARDENING_LAYERS.includes(r.layer) && SEC_TIERS.includes(r.tier) && str(r.label) && str(r.why), `${w}: needs a known layer (HARDENING_LAYERS in js/app/widgets-sec.js), tier, label, why`);
    ok(arr(r.nodes) && r.nodes.length >= 1, `${w}: needs nodes[]`);
    for (const n of r.nodes || []) nodeExists(n, w);
    for (const k of ["pass", "fail"]) if (r[k] !== undefined) [].concat(r[k]).forEach((c) => checkCond(c, `${w} ${k}`));
    if (r.when !== undefined) checkCond(r.when, `${w} when`);
  }
  for (const l of SEC_HARDENING_LAYERS) ok(C.hardening.some((r) => r.layer === l), `hardening: no items for layer "${l}" (the widget renders only these six layers)`);
  ok(SEC_HARDENING_LAYERS.every((l) => C.hardening.some((r) => r.layer === l && r.tier === "baseline")), "hardening: every layer needs a baseline item");
  const st = SE.defaultStack(C);
  const badH = C.hardening.filter((r) => r.tier === "baseline" && SE.matches(C, r.when, st) && r.fail && [].concat(r.fail).some((c) => SE.matches(C, c, st))).map((r) => r.id);
  ok(badH.length === 0, `hardening: default stack fails baseline items ${badH.join(", ")}`);
  const badPass = C.hardening.filter((r) => r.tier === "baseline" && !r.fail && r.pass && (!r.when || SE.matches(C, r.when, st)) && ![].concat(r.pass).some((c) => SE.matches(C, c, st))).map((r) => r.id);
  ok(badPass.length === 0, `hardening: default stack does not pass baseline pass-only items ${badPass.join(", ")}`);
}

// ---------- delivery widget data and scenarios ----------
if (C.flows.delivery) {
  for (const id of C.pickers["git-strategy"].options) {
    const g = C.nodes[id] && C.nodes[id].extras && C.nodes[id].extras.graph;
    if (!ok(g && arr(g.lanes) && arr(g.commits) && arr(g.merges) && str(g.note), `${id}: extras.graph needs lanes, commits, merges, note`)) continue;
    const lane = (l) => Number.isInteger(l) && l >= 0 && l < g.lanes.length;
    for (const c of g.commits) ok(lane(c.lane) && typeof c.x === "number" && c.x >= 0, `${id}: commit ${JSON.stringify(c)} has a bad lane or x`);
    for (const m of g.merges) ok(arr(m) && m.length === 4 && lane(m[0]) && lane(m[2]) && typeof m[1] === "number" && typeof m[3] === "number" && m[1] >= 0 && m[3] > m[1], `${id}: merge ${JSON.stringify(m)} must be [fromLane, fromX, toLane, toX] with toX after fromX`);
  }
  const calc = C.nodes["ver-changesets"].extras && C.nodes["ver-changesets"].extras.calc;
  if (ok(calc && arr(calc.packages) && arr(calc.changes), "ver-changesets: extras.calc needs packages and changes")) {
    const pk = new Set(calc.packages.map((p) => p.name));
    for (const p of calc.packages) ok(/^\d+\.\d+\.\d+$/.test(p.version), `changeset package ${p.name}: version must be x.y.z`);
    for (const c of calc.changes) ok(pk.has(c.pkg) && ["patch", "minor", "major"].includes(c.bump) && str(c.summary), `changeset ${c.id}: needs a known pkg, a bump and a summary`);
  }
  for (const id of C.pickers["deploy-strategy"].options) {
    const r = C.nodes[id].extras && C.nodes[id].extras.rollout;
    if (!ok(r && arr(r.steps) && r.steps.length >= 3, `${id}: extras.rollout needs at least 3 steps`)) continue;
    ok(r.steps[r.steps.length - 1] === 100 && r.steps.every((v, i) => v >= 0 && v <= 100 && (i === 0 || v >= r.steps[i - 1])), `${id}: rollout steps must rise to 100`);
    ok(Number.isInteger(r.detectStep) && r.detectStep < r.steps.length && r.rollbackSteps >= 1 && str(r.note) && str(r.label), `${id}: rollout needs detectStep, rollbackSteps, label, note`);
  }
  const tg = C.nodes["flag-rollout"].extras && C.nodes["flag-rollout"].extras.targeting;
  if (ok(tg && arr(tg.users) && arr(tg.countries), "flag-rollout: extras.targeting needs users and countries")) {
    for (const u of tg.users) ok(Number.isInteger(u.bucket) && u.bucket >= 0 && u.bucket < 100 && tg.countries.includes(u.country), `flag user ${u.id}: bucket 0-99 and a listed country`);
  }
  // every change × strategy starts at the change and reaches production; each scenario turns where it should
  const TURN = { "review-changes": "pull-request", "ci-fail": "ci-test", "deploy-rollback": "slot:deploy-strategy", "kill-switch": "flag-rollout" };
  const base = SE.defaultStack(C);
  for (const change of C.pickers.change.options) for (const strat of C.pickers["deploy-strategy"].options) for (const git of C.pickers["git-strategy"].options) {
    const st = JSON.parse(JSON.stringify(base)); st.picks.change = change; st.picks["deploy-strategy"] = strat; st.picks["git-strategy"] = git;
    try {
      const p = SE.plan(C, "delivery", st, { scenario: "ship" });
      ok(p.forward[0].node === change && p.forward.some((h) => h.node === "env-production"), `delivery ${change}/${strat}/${git}: route starts at the change and reaches production`);
      const req = p.segments.find((s) => s.id === "request");
      const fi = req.hops.findIndex((h) => h.fork);
      ok(fi > 0 && req.hops[fi + 1] && req.hops[fi + 1].node === "ci-build", `delivery ${change}/${strat}/${git}: parallel CI jobs converge at ci-build`);
    } catch (e) { ok(false, `delivery plan ${change}/${strat}/${git} threw: ${e.message}`); }
  }
  for (const [sc, at] of Object.entries(TURN)) for (const strat of C.pickers["deploy-strategy"].options) for (const git of C.pickers["git-strategy"].options) for (const ver of C.pickers.versioning.options) {
    const st = JSON.parse(JSON.stringify(base)); st.picks.change = "change-feature"; st.toggles["flag-rollout"] = true;
    st.picks["deploy-strategy"] = strat; st.picks["git-strategy"] = git; st.picks.versioning = ver;
    const w = `delivery scenario ${sc} (${strat}/${git}/${ver})`;
    try {
      const p = SE.plan(C, "delivery", st, { scenario: sc });
      const want = at.startsWith("slot:") ? st.picks[at.slice(5)] : at;
      ok(p.turnaround && p.turnaround.at === want, `${w}: turns at ${want} (got ${p.turnaround && p.turnaround.at})`);
      ok(p.ret.every((h) => !h.fork) && p.ret[p.ret.length - 1].node === "change-feature", `${w}: feedback returns along the main lane to the change`);
      if (sc === "ci-fail") {
        const fork = p.segments.find((s) => s.id === "request").hops.find((h) => h.fork);
        const cut = fork && fork.fork.find((b) => b.some((x) => x.node === "ci-test"));
        const other = fork && fork.fork.find((b) => b !== cut);
        ok(cut && cut[cut.length - 1].node === "ci-test" && other && other.length === 2, `${w}: the failing lane ends at ci-test and the other lane runs in full`);
        ok(!p.forward.some((h) => h.node === "ci-build"), `${w}: nothing after the parallel jobs runs`);
      }
    } catch (e) { ok(false, `${w} threw: ${e.message}`); }
  }
}

// ---------- audio source packs match the Listen buttons ----------
{
  const layersArr = Array.isArray(C.layers) ? C.layers : Object.values(C.layers);
  const want = new Set([...C.tabs.map((t) => "tab-" + t.id),
    ...layersArr.filter((l) => l.tab === "infra" && l.id !== "realtime").map((l) => "infra-" + l.id),
    ...layersArr.filter((l) => ["frontend", "delivery", "ai", "llm", "start", "computers", "containers"].includes(l.tab) && !l.hidden).map((l) => l.id),
    ...layersArr.filter((l) => l.tab === "system-design").map((l) => "sd-" + l.id),
    ...layersArr.filter((l) => l.tab === "security").map((l) => "sec-" + l.id),
    ...Object.keys(C.questions).map((q) => "sd-" + q.replace(/^q-/, "")),
    ...Object.keys(C.securityScenarios || {}).map((s) => "sec-" + s.replace(/^sec-/, ""))]);
  const dir = path.join(ROOT, "audio", "sources");
  const have = new Set(fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "INDEX.md").map((f) => f.slice(0, -3)) : []);
  for (const id of want) ok(have.has(id), `audio: no source pack audio/sources/${id}.md (run node tools/audio-sources.mjs)`);
  for (const id of have) ok(want.has(id), `audio: source pack ${id}.md has no Listen button`);
  try {
    const r = spawnSync(process.execPath, [path.join(ROOT, "tools/audio-sources.mjs"), "--check"], { encoding: "utf8" });
    ok(r.status === 0, `audio: source packs are stale — run node tools/audio-sources.mjs (${String(r.stderr || r.stdout || "").trim().split("\n").slice(0, 4).join("; ")})`);
  } catch (e) { ok(false, `audio: freshness check threw: ${e.message}`); }
}

// ---------- spec export ----------
try {
  const spec = SE.spec(C, SE.defaultStack(C), { cloud: "aws" });
  const round = JSON.parse(JSON.stringify(spec));
  ok(round.schema === "stack-explorer/spec@1" && Object.keys(round.picks).length === Object.keys(C.pickers).length, "spec export: valid JSON with every picker");
} catch (e) { ok(false, `spec export threw: ${e.message}`); }

// ---------- report ----------
const counts = {
  nodes: Object.keys(C.nodes).length,
  byTab: TABS.map((t) => `${t}=${Object.values(C.nodes).filter((n) => n.tab === t).length}`).join(" "),
  questions: Object.keys(C.questions).length, rules: C.rules.length, pickers: Object.keys(C.pickers).length, flows: Object.keys(C.flows).length
};
console.log(`Stack Explorer check — ${files.length} files loaded`);
console.log(`catalog: ${counts.nodes} nodes (${counts.byTab}), ${counts.questions} questions, ${counts.pickers} pickers, ${counts.rules} rules, ${counts.flows} flows`);
if (results.pending.size) console.log(`pending (not written yet, --allow-missing): ${results.pending.size} node ids${missingContent ? "; route/plan checks deferred until content exists" : ""}`);
if (!QUIET || results.warn.length < 30) for (const w of results.warn) console.log(`WARN  ${w}`);
for (const f of results.fail) console.log(`FAIL  ${f}`);
console.log(`\n${results.pass} passed, ${results.fail.length} failed, ${results.warn.length} warnings`);
process.exit(results.fail.length ? 1 : 0);
