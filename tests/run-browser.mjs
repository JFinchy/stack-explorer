#!/usr/bin/env node
// Browser behaviour suites for Stack Explorer, driven by agent-browser.
// Usage: node tests/run-browser.mjs [--session NAME] [--groups route,dns,...] [--capture]
//   --capture  also saves full-page screenshots of each tab to ~/.claude/captures/ and logs them in manifest.jsonl
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const SESSION = arg("--session", process.env.AGENT_BROWSER_SESSION || "stack-explorer-tests");
const GROUPS = (arg("--groups", "") || "").split(",").filter(Boolean);
const CAPTURE = process.argv.includes("--capture");
const URL = "file://" + path.join(ROOT, "index.html");

function ab(args, input) {
  return execFileSync("agent-browser", ["--session", SESSION, ...args], { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 600000 }).trim();
}
function evalJs(code) {
  const out = ab(["eval", "--stdin"], code);
  try { return JSON.parse(out); } catch { return out; }
}
const results = { pass: [], fail: [] };
const check = (name, cond, detail) => { (cond ? results.pass : results.fail).push(cond ? name : `${name}${detail ? " — " + detail : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function load(hash = "", width = 1440, height = 900) {
  ab(["set", "viewport", String(width), String(height)]);
  ab(["open", URL + hash]);
  ab(["reload"]);
  for (let i = 0; i < 40; i++) { if (evalJs("!!window.__stackExplorerReady") === true) break; await sleep(100); }
}

async function main() {
  // 1. clean load, no console errors
  await load();
  ab(["errors", "--clear"]); ab(["console", "--clear"]);
  await load();
  await sleep(600);
  const errs = ab(["errors"]);
  check("loads from disk with no page errors", !errs, errs);
  const cons = ab(["console"]);
  check("no console errors or warnings on load", !/error|warn/i.test(cons), cons.slice(0, 400));
  check("no network requests leave file://", evalJs("performance.getEntriesByType('resource').every(e => e.name.startsWith('file:'))") === true);

  // 2. in-page suites
  // load the suite with a script tag (large stdin evals are unreliable), then poll for the result
  evalJs("(function(){var s=document.createElement('script');s.src='tests/browser-suite.js?'+Date.now();document.head.appendChild(s);return true})()");
  for (let i = 0; i < 50 && evalJs("typeof window.__runSuite") !== "function"; i++) await sleep(100);
  const groups = evalJs("window.__suiteGroups()");
  evalJs(`window.__suiteResult = null; window.__runSuite(${JSON.stringify(GROUPS)}).then(r => { window.__suiteResult = r; }, e => { window.__suiteResult = { passed: [], failed: [{ name: "suite crashed", error: String(e) }] }; }); true`);
  let res = null;
  for (let i = 0; i < 600 && !res; i++) { await sleep(500); const r = evalJs("window.__suiteResult ? JSON.stringify(window.__suiteResult) : ''"); if (r) res = typeof r === "string" ? JSON.parse(r) : r; }
  if (!res || !res.passed) { check("suite ran", false, JSON.stringify(res).slice(0, 500)); }
  else {
    res.passed.forEach((n) => check(n, true));
    res.failed.forEach((f) => check(f.name, false, f.error));
  }

  // 3. real keyboard: Enter opens, Tab stays trapped, Escape closes and restores focus
  if (!GROUPS.length || GROUPS.includes("keyboard")) {
    await load("#infrastructure");
    evalJs("App.views.infra.pause(); document.querySelector('[data-node=\"alb\"].chip').focus(); true");
    ab(["press", "Enter"]);
    check("keyboard: Enter on a chip opens the modal", evalJs("document.getElementById('modal').open") === true);
    for (let i = 0; i < 25; i++) ab(["press", "Tab"]);
    check("keyboard: Tab stays inside the modal", evalJs("document.getElementById('modal').contains(document.activeElement)") === true);
    ab(["press", "Escape"]);
    check("keyboard: Escape closes the modal", evalJs("document.getElementById('modal').open") === false);
    check("keyboard: focus returns to the chip", evalJs("document.activeElement && document.activeElement.getAttribute('data-node')") === "alb");
    evalJs("document.querySelector('[data-focus-key=\"dot:compute:ecs-fargate\"]').focus(); true");
    ab(["press", "ArrowRight"]);
    check("keyboard: ArrowRight on a picker dot selects the next option and keeps focus on it",
      evalJs("App.state.stack.picks.compute + '|' + document.activeElement.getAttribute('data-focus-key')") === "eks|dot:compute:eks");
    evalJs("document.getElementById('tab-infra').focus(); true");
    ab(["press", "ArrowRight"]);
    check("keyboard: arrow keys move between tabs and update the hash", evalJs("location.hash") === "#system-design");
  }

  // 3a. a deep link opened from outside lands on its target, below the sticky bars
  if (!GROUPS.length || GROUPS.includes("links")) {
    for (const width of [1440, 390]) {
      await load("#frontend/widget:crp-simulator", width);
      await sleep(900);
      const at = evalJs(`(function(){ var d=document.querySelector('#panel-frontend [data-widget="crp-simulator"]'), r=d.getBoundingClientRect(); return [d.open, r.top >= App.stickyHeight() - 1, r.top < innerHeight / 2, location.hash].join('|') + ' top=' + Math.round(r.top) + ' sticky=' + App.stickyHeight(); })()`);
      check(`links: a widget link works on first load at ${width}px`, String(at).startsWith("true|true|true|#frontend/widget:crp-simulator"), at);
    }
  }

  // 3b. Listen buttons with real clicks (a scripted click is not a user gesture, so play() would be refused)
  if (!GROUPS.length || GROUPS.includes("audio")) {
    const wav = path.join(ROOT, "audio", "tab-delivery.wav");   // git-ignored; removed again below
    const made = !fs.existsSync(wav);
    if (made) {
      const rate = 8000, n = rate * 20, buf = Buffer.alloc(44 + n * 2);
      buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
      buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
      for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(2000 * Math.sin(i / 8)), 44 + i * 2);
      fs.writeFileSync(wav, buf);
    }
    try {
      await load("#delivery");
      evalJs("App.views.delivery.pause(); true");
      evalJs("document.querySelector('[data-audio=\"dl-ci\"]').scrollIntoView({ block: 'center', behavior: 'instant' }); true"); await sleep(150);
      ab(["click", '[data-audio="dl-ci"]']); await sleep(1200);
      check("audio: a missing file says so", /Audio not added yet \(audio\/dl-ci\.m4a\)/.test(evalJs("document.querySelector('[data-audio=\"dl-ci\"]').parentNode.textContent")));
      evalJs("document.querySelector('[data-audio=\"tab-delivery\"]').scrollIntoView({ block: 'center', behavior: 'instant' }); true"); await sleep(150);
      ab(["click", '[data-audio="tab-delivery"]']); await sleep(1500);
      evalJs("document.querySelectorAll('audio').forEach(function (a) { a.muted = true; }); true");
      const st = evalJs("(function(){ var b=document.querySelector('[data-audio=\"tab-delivery\"]'), el=document.querySelector('[data-audio-el=\"tab-delivery\"]'); return b.getAttribute('data-state') + '|' + b.getAttribute('aria-label') + '|' + (!el.paused); })()");
      check("audio: an existing file plays and the button says Pause", /^playing\|Pause: .*\|true$/.test(st), st);
      evalJs("App.setPick('deploy-strategy', 'deploy-rolling'); true"); await sleep(400);
      check("audio: playback survives a re-render of the tab", evalJs("!document.querySelector('[data-audio-el=\"tab-delivery\"]').paused && document.querySelector('[data-audio=\"tab-delivery\"]').getAttribute('data-state') === 'playing'") === true);
      evalJs("App.switchTab('frontend'); true"); await sleep(300);
      check("audio: switching tabs pauses it", evalJs("document.querySelector('[data-audio-el=\"tab-delivery\"]').paused") === true);
    } finally { if (made) fs.rmSync(wav, { force: true }); }
  }

  // 4. no horizontal overflow
  if (!GROUPS.length || GROUPS.includes("overflow")) {
    for (const w of [320, 390, 575, 768, 1024]) {
      for (const hash of ["", "#computers", "#containers", "#infrastructure", "#system-design", "#frontend", "#delivery", "#security", "#ai", "#llm"]) {
        await load(hash, w, 900);
        await sleep(300);
        // body has overflow-x:hidden, so also measure body and the lane SVGs, which would otherwise hide overflow
        const r = evalJs("JSON.stringify({sw: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), svg: Math.max.apply(null, Array.prototype.map.call(document.querySelectorAll('.tab-panel:not([hidden]) .stage > svg'), function (s) { return s.getBoundingClientRect().right; }).concat([0])), iw: innerWidth})");
        const o = typeof r === "string" ? JSON.parse(r) : r;
        check(`no horizontal overflow at ${w}px on ${hash || "#start"}`, o.sw <= o.iw && o.svg <= o.iw + 1, `scrollWidth ${o.sw}, lane SVG right ${Math.round(o.svg)}, viewport ${o.iw}`);
      }
    }
  }

  // 4b. phone behaviour: active tab in view, diagram follows the step, Play stays reachable
  if (!GROUPS.length || GROUPS.includes("mobile")) {
    await load("#ai", 390, 844);
    check("mobile: the selected tab is scrolled into the tab strip", evalJs("(function(){var t=document.getElementById('tab-ai').getBoundingClientRect(),n=document.getElementById('tabs').getBoundingClientRect();return t.left>=n.left-1&&t.right<=n.right+1})()") === true);
    check("mobile: header stays within two rows", evalJs("document.querySelector('.topbar').offsetHeight") <= 120);
    await load("", 390, 844);
    const onScreen = "(function(){var d=document.querySelector('.tab-diagram'),box=d.querySelector('.sd-svg-scroll').getBoundingClientRect(),n=d.querySelector('.sd-node.lit');return Array.prototype.some.call(d.querySelectorAll('.sd-node.lit'),function(n){var r=n.getBoundingClientRect();return r.left>=box.left-1&&r.right<=box.right+1})})()";
    for (let step = 1; step <= 5; step++) {
      await sleep(900);
      check(`mobile: diagram step ${step} has its box on screen`, evalJs(onScreen) === true);
      evalJs("(function(){var b=document.querySelector('.tab-diagram [data-focus-key^=\"diag-next:\"], .tab-diagram [data-focus-key*=\"-next:\"]');if(b&&!b.disabled)b.click();return true})()");
    }
    for (const [w, ht] of [[390, 844], [844, 390]]) {
      await load("#infrastructure", w, ht);
      evalJs("window.scrollTo({top: 6000, behavior: 'instant'}); true"); await sleep(200);
      check(`mobile: Play/Pause stays on screen after scrolling at ${w}x${ht}`, evalJs("(function(){var r=document.querySelector('#panel-infra .playbar .btn.primary').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth})()") === true);
    }
    // no card or flashcard runs off the side: long identifiers must wrap, not widen the modal
    await load("", 390, 844);
    const wide = evalJs("(function(){var bad=[],m=document.getElementById('modal');Object.keys(CATALOG.nodes).forEach(function(id){App.Modal.open(id);var b=document.querySelector('.modal-body');if(m.scrollWidth>m.clientWidth+1||(b&&b.scrollWidth>b.clientWidth+1))bad.push(id);App.Modal.close();});return JSON.stringify({n:Object.keys(CATALOG.nodes).length,bad:bad});})()");
    const wres = typeof wide === "string" ? JSON.parse(wide) : wide;
    check(`mobile: no card runs off a 390px phone (${wres.n} checked)`, Array.isArray(wres.bad) && wres.bad.length === 0, (wres.bad || []).slice(0, 8).join(","));
    evalJs("App.Modal.openDeck(['db-graph','db-wal'],'Kinds of database');1"); await sleep(200);
    const flashWide = () => { const o = evalJs("(function(){var m=document.getElementById('modal'),b=document.querySelector('.modal-body');return JSON.stringify({sw:Math.max(m.scrollWidth,b?b.scrollWidth:0),cw:Math.min(m.clientWidth,b?b.clientWidth:m.clientWidth)})})()"); return typeof o === "string" ? JSON.parse(o) : o; };
    const fc = flashWide();
    check("mobile: flashcard fits the phone while covered", fc.sw <= fc.cw + 1, `scrollWidth ${fc.sw}, clientWidth ${fc.cw}`);
    evalJs("document.querySelector('[data-flash-show]').click();1"); await sleep(200);
    const fa = flashWide();
    check("mobile: flashcard fits the phone with the answer shown", fa.sw <= fa.cw + 1, `scrollWidth ${fa.sw}, clientWidth ${fa.cw}`);
    evalJs("App.Modal.close();1");
  }

  // 5. no errors accumulated during the run
  const errs2 = ab(["errors"]);
  check("no page errors during the whole run", !errs2, errs2.slice(0, 400));

  // 6. captures
  if (CAPTURE) {
    const dir = path.join(os.homedir(), ".claude", "captures");
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    for (const [hash, name] of [["", "start"], ["#computers", "computers"], ["#containers", "containers"], ["#infrastructure", "infrastructure"], ["#system-design", "system-design"], ["#frontend", "frontend"], ["#delivery", "delivery"], ["#security", "security"], ["#ai", "ai"], ["#llm", "llm"]]) {
      await load(hash, 1440, 900);
      await sleep(1500);
      evalJs("Object.values(App.views).forEach(v => v && v.pause && v.pause()); true");
      const file = path.join(dir, `stack-explorer-${name}-${stamp}.png`);
      ab(["screenshot", "--full", file]);
      fs.appendFileSync(path.join(dir, "manifest.jsonl"), JSON.stringify({ file, tab: name, project: "stack-explorer", url: URL + hash, viewport: "1440x900", fullPage: true, tool: "agent-browser", at: new Date().toISOString() }) + "\n");
      check(`captured ${name}`, fs.existsSync(file), file);
      console.log("capture:", file);
    }
  }

  console.log(`Browser suites (session ${SESSION}) — groups: ${JSON.stringify(groups)}`);
  results.pass.forEach((n) => console.log("PASS  " + n));
  results.fail.forEach((n) => console.log("FAIL  " + n));
  console.log(`\n${results.pass.length} passed, ${results.fail.length} failed`);
  process.exit(results.fail.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
