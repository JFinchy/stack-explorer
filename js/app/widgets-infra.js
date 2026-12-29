/* Infrastructure tab widgets. Each: function (container, ctx). Data comes from CATALOG nodes' extras.
   Every animated widget has a static rendering when motion is off. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h, S = root.SVGH;
  var W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function sel(pid) { return App.state.stack.picks[pid]; }
  function ex(id) { return (C.nodes[id] && C.nodes[id].extras) || {}; }
  function learn(id, text) { return h("button.linkish", { type: "button", onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget }); } }, text || "Learn more about " + App.nodeName(id)); }
  function timers(id) { var s = ws(id); (s.timers || []).forEach(clearTimeout); s.timers = []; return s.timers; }
  App.widgetTimers = timers;

  // 1. Real-time timeline -------------------------------------------------------
  W["realtime-timeline"] = function (box) {
    var id = sel("realtime"), seq = ex(id).sequence || [];
    // a sequence diagram: client on the left, server on the right, time runs downward, one row per message
    var Wd = 560, row = 30, top = 34, H = top + seq.length * row + 12, xc = 120, xs = 440;
    var svg = S.el("svg", { "class": "rt-svg", viewBox: "0 0 " + Wd + " " + H, role: "img", "aria-label": "Timeline of messages for " + App.nodeName(id) });
    S.el("text", { x: xc, y: 18, "text-anchor": "middle", fill: "#8fc1ff", "font-size": 13, text: "Client" }, svg);
    S.el("text", { x: xs, y: 18, "text-anchor": "middle", fill: "#8fc1ff", "font-size": 13, text: "Server" }, svg);
    S.el("line", { x1: xc, y1: 24, x2: xc, y2: H - 4, stroke: "#3d4f86", "stroke-width": 2 }, svg);
    S.el("line", { x1: xs, y1: 24, x2: xs, y2: H - 4, stroke: "#3d4f86", "stroke-width": 2 }, svg);
    var defs = S.el("defs", null, svg);
    ["up", "down"].forEach(function (d) {
      var m = S.el("marker", { id: "rt-" + d, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, defs);
      S.el("path", { d: "M0 0 L10 5 L0 10 z", fill: d === "down" ? "#38bdf8" : "#4ade80" }, m);
    });
    var arrows = seq.map(function (m, i) {
      var down = m.from === "client", y = top + i * row + 18;
      var g = S.el("g", { "class": "rt-msg", opacity: App.reducedMotion() ? 1 : 0 }, svg);
      S.el("text", { x: 14, y: y + 4, fill: "#8a95b8", "font-size": 11, text: m.t + " s" }, g);
      S.el("line", { x1: down ? xc + 2 : xs - 2, y1: y, x2: down ? xs - 4 : xc + 4, y2: y + 6, stroke: down ? "#38bdf8" : "#4ade80", "stroke-width": 2, "marker-end": "url(#rt-" + (down ? "down" : "up") + ")" }, g);
      var lbl = m.label.length > 40 ? m.label.slice(0, 39) + "…" : m.label;
      S.el("text", { x: (xc + xs) / 2, y: y - 5, "text-anchor": "middle", fill: down ? "#9ad8ff" : "#a7f3c0", "font-size": 12, text: lbl }, g);
      return g;
    });
    box.appendChild(svg);
    box.appendChild(h("p.widget-intro", null, h("strong", null, "In the main diagram: "), ex(id).mainAnimation || ""));
    box.appendChild(h("ol.sr-only.rt-list", null, seq.map(function (m) { return h("li", null, m.t + " s: " + m.from + " → " + (m.from === "client" ? "server" : "client") + ": " + m.label); })));
    function play() {
      var t = timers("realtime-timeline");
      arrows.forEach(function (g) { g.setAttribute("opacity", 0); });
      arrows.forEach(function (g, i) { t.push(setTimeout(function () { g.setAttribute("opacity", 1); }, 350 * i + 150)); });
    }
    if (!App.reducedMotion()) {
      box.appendChild(h("div.widget-controls", null, h("button.btn.small", { type: "button", onclick: play }, "↻ Replay timeline")));
      play();
    }
  };

  // 2. JWT anatomy ---------------------------------------------------------------
  function b64url(str) {
    try { return btoa(unescape(encodeURIComponent(str))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_"); } catch (e) { return ""; }
  }
  W["jwt-anatomy"] = function (box) {
    var j = ex("jwt");
    if (!j.token) return;
    var parts = [
      { k: "header", color: "#ff6b9a", title: "Header", obj: j.token.header },
      { k: "payload", color: "#b38cff", title: "Payload (claims)", obj: j.token.payload },
      { k: "signature", color: "#38bdf8", title: "Signature", obj: j.token.signature }
    ];
    var enc = parts.map(function (p) { return b64url(typeof p.obj === "string" ? p.obj : JSON.stringify(p.obj)); });
    box.appendChild(h("p.readout", { "aria-label": "Encoded token, three parts separated by dots" },
      parts.map(function (p, i) { return [h("span", { style: { color: p.color } }, enc[i].slice(0, 22) + "…"), i < 2 ? h("span.t-punct", null, ".") : null]; })));
    var grid = h("div.jwt-grid", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px" } });
    parts.forEach(function (p) {
      var body = typeof p.obj === "string" ? h("pre.code.tree", null, p.obj) : h("pre.code.tree", null, JSON.stringify(p.obj, null, 2));
      grid.appendChild(h("div", { style: { border: "2px solid " + p.color, borderRadius: "8px", padding: "6px", minWidth: "0" } },
        h("strong", { style: { color: p.color } }, p.title), body, h("p.widget-intro", { style: { marginTop: "6px" } }, (j.notes || {})[p.k] || "")));
    });
    box.appendChild(grid);
    var exp = j.token.payload && j.token.payload.exp;
    if (exp) box.appendChild(h("p.widget-intro", null, "exp " + exp + " = " + new Date(exp * 1000).toISOString().replace(".000Z", "Z") + " — after this the API answers 401 Unauthorized."));
    box.appendChild(learn("jwt"));
  };

  // 3. Auth modes ------------------------------------------------------------------
  W["auth-modes"] = function (box) {
    var s = ws("auth-modes");
    var cols = h("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "10px" } });
    [["user-token-auth", "A person signs in (client → service)"], ["service-auth", "A server calls a server (service → service)"]].forEach(function (pair) {
      var id = pair[0], exs = ex(id).examples || [];
      if (!C.nodes[id]) return;
      var cur = Math.min(s[id] || 0, Math.max(0, exs.length - 1));
      var code = h("pre.code.tree");
      if (exs[cur]) code.innerHTML = App.highlight(exs[cur].value);
      cols.appendChild(h("div.panel", null,
        h("h4", null, pair[1]), h("p.widget-intro", null, C.nodes[id].plainEnglish),
        exs.length > 1 ? h("div.mini-tabs", { role: "group", "aria-label": "Examples" }, exs.map(function (e, i) {
          return h("button", { type: "button", "aria-pressed": i === cur ? "true" : "false", "data-focus-key": "auth-ex:" + id + ":" + i,
            onclick: function () { s[id] = i; App.emit({ type: "widget" }); } }, e.title);
        })) : h("strong", null, exs[0] ? exs[0].title : ""),
        code, learn(id)));
    });
    box.appendChild(cols);
  };

  // 4. CIDR grid -------------------------------------------------------------------
  var TIER = { "public": ["#38bdf8", "Public subnet"], "private-app": ["#a78bfa", "Private app subnet"], "private-data": ["#3ddc97", "Private data subnet"] };
  W["cidr-grid"] = function (box) {
    var v = ex("vpc");
    if (!v.cidr) return;
    var map = {};
    (v.blocks || []).forEach(function (b) { map[+b.cidr.split(".")[2]] = b; });
    var cell = 18, gap = 2, n = 16, size = n * (cell + gap);
    var svg = S.el("svg", { viewBox: "0 0 " + size + " " + size, width: size, role: "img", "aria-label": "VPC " + v.cidr + " shown as 256 blocks of /24; " + (v.blocks || []).length + " are allocated to subnets" });
    var info = h("p.readout", { "aria-live": "polite" }, "Hover or focus a block. The whole " + v.cidr + " holds 65,536 addresses = 256 × /24.");
    for (var i = 0; i < 256; i++) (function (i) {
      var b = map[i], color = b ? TIER[b.tier][0] : "#1b2546";
      var r = S.el("rect", { x: (i % n) * (cell + gap), y: Math.floor(i / n) * (cell + gap), width: cell, height: cell, rx: 3, fill: color, opacity: b ? 0.95 : 1, stroke: "#2c3a66" }, svg);
      if (b) { r.setAttribute("tabindex", "0"); r.setAttribute("role", "img"); r.setAttribute("aria-label", b.cidr + ", " + TIER[b.tier][1] + ", AZ " + b.az); }
      var show = function () { info.textContent = "10.0." + i + ".0/24 — " + (b ? TIER[b.tier][1] + " in AZ " + b.az + " (256 addresses; AWS reserves 5 in each subnet)" : "unallocated: room to grow"); };
      r.addEventListener("mouseenter", show); r.addEventListener("focus", show);
    })(i);
    box.appendChild(h("div", { style: { display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-start" } }, svg,
      h("ul", { style: { listStyle: "none", padding: 0, margin: 0, fontSize: "13px" } },
        Object.keys(TIER).map(function (t) { return h("li", null, h("span", { style: { display: "inline-block", width: "12px", height: "12px", background: TIER[t][0], borderRadius: "3px", marginRight: "6px" } }), TIER[t][1]); }),
        h("li", null, h("span", { style: { display: "inline-block", width: "12px", height: "12px", background: "#1b2546", border: "1px solid #3d4f86", borderRadius: "3px", marginRight: "6px" } }), "Unallocated"))));
    box.appendChild(info);
    box.appendChild(learn("vpc"));
  };

  // 5. Subnets across AZs -------------------------------------------------------------
  W["subnets-az"] = function (box) {
    var s = ws("subnets-az"), v = ex("vpc"), failed = s.failed;
    var stack = App.state.stack, lb = App.nodeName(stack.picks.lb), comp = App.nodeName(stack.picks.compute), db = App.nodeName(stack.picks.db);
    function cidr(tier, az) { var b = (v.blocks || []).filter(function (x) { return x.tier === tier && x.az === az; })[0]; return b ? b.cidr : ""; }
    var rows = [["public", "Public", [lb + " node", "NAT Gateway"]], ["private-app", "Private app", [comp]], ["private-data", "Private data", [db]]];
    var grid = h("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr 1fr", gap: "6px", fontSize: "13px" } },
      h("div"), h("strong", null, "AZ a" + (failed ? " (failed)" : "")), h("strong", null, "AZ b"));
    rows.forEach(function (r) {
      grid.appendChild(h("div", { style: { color: TIER[r[0]][0], fontWeight: 600 } }, r[1]));
      ["a", "b"].forEach(function (az) {
        var dead = failed && az === "a";
        var label = r[2].map(function (x, i) { return r[0] === "private-data" ? (az === "a" ? (dead ? "primary lost" : x + " (primary)") : (failed ? x + " (promoted)" : x + " (standby/replica)")) : x; });
        grid.appendChild(h("div", { style: { border: "1.5px solid " + TIER[r[0]][0], borderRadius: "8px", padding: "6px", opacity: dead ? 0.35 : 1, textDecoration: dead ? "line-through" : "none" } },
          h("div", { style: { fontFamily: "var(--mono)", fontSize: "11px", color: "var(--muted)" } }, cidr(r[0], az)), label.join(" · ")));
      });
    });
    box.appendChild(grid);
    box.appendChild(h("p.readout", { "aria-live": "polite" }, failed
      ? "AZ a is down. The load balancer stops routing to it, AZ b's copies keep serving, and the database fails over to the standby (Multi-AZ). Expect a short blip of errors, not an outage."
      : "Both AZs serve traffic. Each tier has a subnet in each AZ, so one data center failing does not take the app down."));
    box.appendChild(h("div.widget-controls", null,
      h("button.btn.small", { type: "button", "aria-pressed": failed ? "true" : "false", "data-focus-key": "az-fail", onclick: function () { s.failed = !failed; App.announce(s.failed ? "Simulating an outage of Availability Zone a." : "Availability Zone a restored."); App.emit({ type: "widget" }); } },
        failed ? "Restore AZ a" : "Simulate AZ a failure"), learn("subnets-az")));
  };

  // 6. DataLoader ---------------------------------------------------------------------
  W.dataloader = function (box) {
    var d = ex("dataloader").demo;
    if (!d) return;
    var on = SE.isOn(C, App.state.stack, "dataloader");
    var applies = !SE.absence(C, App.state.stack, "dataloader");
    if (!applies) box.appendChild(h("p.notice", null, "DataLoader runs inside a GraphQL gateway or BFF. Your middle layer is " + App.nodeName(sel("middle")) + ", so this shows the idea on its own."));
    box.appendChild(h("pre.code.tree", null, d.query));
    var calls = on ? [d.withoutCalls[0], d.withCall] : d.withoutCalls;
    var list = h("ol", { style: { fontFamily: "var(--mono)", fontSize: "12px", margin: "6px 0", paddingLeft: "22px" } });
    calls.forEach(function (c, i) {
      var li = h("li", { style: { opacity: App.reducedMotion() ? 1 : 0, transition: "opacity .25s", color: i === 0 ? "#e8ecf8" : on ? "#3ddc97" : "#ff6b7a" } }, c);
      list.appendChild(li);
    });
    box.appendChild(h("div.widget-controls", null,
      h("button.switch", { type: "button", role: "switch", "aria-checked": on ? "true" : "false", "aria-label": "DataLoader batching", "data-focus-key": "switch:dataloader-widget",
        style: { position: "relative", left: "auto", top: "auto", transform: "none" },
        onclick: function () { App.setToggle("dataloader", !on); } }),
      h("strong", null, on ? "DataLoader on: duplicate lookups collapse into one batched call" : "DataLoader off: one database call per author (N+1)")));
    box.appendChild(list);
    box.appendChild(h("p.readout", null, h("span.big", null, String(calls.length)), " database calls for one request" + (on ? " (the repeated id 7 is fetched once)" : "")));
    box.appendChild(h("p.widget-intro", null, h("strong", null, "Per request, not shared: "), "a new DataLoader is created for every incoming request, so its cache never mixes data between users and never serves stale data across requests."));
    if (!App.reducedMotion()) {
      var t = timers("dataloader");
      Array.prototype.forEach.call(list.children, function (li, i) { t.push(setTimeout(function () { li.style.opacity = 1; }, 120 + i * 260)); });
    }
    box.appendChild(learn("dataloader"));
  };

  // 7. Throughput ------------------------------------------------------------------------
  W.throughput = function (box) {
    var est = App.throughputEstimate();
    if (!est) return;
    var t = est.t, cid = est.node;
    var out = h("div.readout", { "aria-live": "polite", id: "throughput-readout" });
    function paint(units) {
      var rps = Math.round(units * t.inFlightPerUnit / (t.latencyMs / 1000));
      out.innerHTML = "";
      out.appendChild(h("div", null, h("span.big", null, "≈ " + rps.toLocaleString("en-US") + " req/s")));
      out.appendChild(h("div", null, t.formula));
      out.appendChild(h("div", null, units + " " + t.unit + " × " + t.inFlightPerUnit + " handled at once ÷ " + (t.latencyMs / 1000) + " s = " + rps.toLocaleString("en-US") + " req/s"));
    }
    var slider = h("input", { type: "range", min: t.min, max: t.max, value: est.units, step: 1, id: "throughput-slider", "data-focus-key": "throughput-slider",
      "aria-label": "Number of " + t.unit, "aria-valuetext": est.units + " " + t.unit,
      oninput: function (e) { var u = +e.target.value; App.state.throughput[cid] = u; e.target.setAttribute("aria-valuetext", u + " " + t.unit); paint(u); lbl.textContent = u + " " + t.unit; },
      onchange: function () { App.emit({ type: "throughput" }); } });
    var lbl = h("strong", null, est.units + " " + t.unit);
    box.appendChild(h("label", { "for": "throughput-slider" }, App.nodeName(cid) + ": ", lbl));
    box.appendChild(slider);
    paint(est.units);
    box.appendChild(out);
    box.appendChild(h("p.widget-intro", { style: { marginTop: "8px" } }, h("strong", null, "Assumptions (illustrative): ")));
    box.appendChild(h("ul", { style: { fontSize: "13px", margin: 0 } }, t.assumptions.map(function (a) { return h("li", null, a); })));
  };

  // 8. DLQ retries -------------------------------------------------------------------------
  W["dlq-retries"] = function (box) {
    var q = sel("queue"), r = ex(q).retry || ex("dlq").retry || { maxAttempts: 3, label: "" };
    var max = r.maxAttempts || 3;
    var steps = [];
    for (var i = 1; i <= max; i++) steps.push({ t: "Attempt " + i + ": consumer throws an error" + (r.visibilityTimeoutS ? "; message reappears after " + r.visibilityTimeoutS + " s" : ""), k: "err" });
    steps.push({ t: "Moved to the dead-letter queue after " + max + " failed attempts. The rest of the queue keeps flowing.", k: "dead" });
    var lane = h("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", margin: "6px 0" } },
      h("span.btn.small", null, "📨 " + App.chipName(q).full), h("span", { "aria-hidden": "true" }, "⇄"), h("span.btn.small", null, "⚙️ consumer"), h("span", { "aria-hidden": "true" }, "→"), h("span.btn.small", { style: { borderColor: "var(--k-dead)" } }, "🪦 DLQ"));
    var list = h("ol", { style: { fontSize: "13px", paddingLeft: "20px", margin: "6px 0" } });
    steps.forEach(function (s) { list.appendChild(h("li", { style: { color: s.k === "dead" ? "var(--k-dead)" : "#ffb547", opacity: App.reducedMotion() ? 1 : 0, transition: "opacity .25s" } }, s.t)); });
    box.appendChild(lane);
    box.appendChild(h("p.widget-intro", null, r.label));
    box.appendChild(list);
    function play() {
      var t = timers("dlq-retries");
      Array.prototype.forEach.call(list.children, function (li, i) { li.style.opacity = 0; t.push(setTimeout(function () { li.style.opacity = 1; }, 200 + i * 600)); });
    }
    if (!App.reducedMotion()) { box.appendChild(h("div.widget-controls", null, h("button.btn.small", { type: "button", onclick: play }, "☠ Send a poison message"))); play(); }
    box.appendChild(h("p.widget-intro", null, "Tip: choose the “Async failure → DLQ” scenario in the play bar to watch it in the main diagram."));
  };

  // 9. Cache-aside ----------------------------------------------------------------------------
  W["cache-aside"] = function (box) {
    var c = sel("cache"), s = ws("cache-aside");
    if (C.nodes[c] && C.nodes[c].none) {
      box.appendChild(h("p.notice", null, "No cache in this stack: every read goes to " + App.nodeName(sel("db")) + ". Pick a cache to try cache-aside."));
      return;
    }
    var f = ex(c).flow || ex("cache-aside").flow;
    var TTL = 6;
    var now = Date.now();
    var alive = s.setAt && (now - s.setAt) / 1000 < TTL;
    var log = s.log || [];
    var ttlEl = h("span.readout", { "aria-live": "off" }, alive ? "cached: " + Math.ceil(TTL - (now - s.setAt) / 1000) + " s left" : "cache empty");
    function read() {
      var live = s.setAt && (Date.now() - s.setAt) / 1000 < TTL;
      if (live) s.log = [{ k: "ok", t: "HIT — " + f.hit }];
      else { s.log = [{ k: "err", t: "MISS — " + f.miss }, { k: "ok", t: "SET — " + f.set }]; s.setAt = Date.now(); }
      App.announce(s.log.map(function (x) { return x.t; }).join(". "));
      App.emit({ type: "widget" });
    }
    box.appendChild(h("div.widget-controls", null,
      h("button.btn.small", { type: "button", "data-focus-key": "cache-read", onclick: read }, "Read user:42"),
      h("button.btn.small", { type: "button", "data-focus-key": "cache-expire", onclick: function () { s.setAt = 0; s.log = [{ k: "dead", t: "TTL expired: the next read is a miss" }]; App.emit({ type: "widget" }); } }, "Expire now"),
      ttlEl));
    box.appendChild(h("ol", { style: { fontFamily: "var(--mono)", fontSize: "12px", paddingLeft: "20px" } },
      (log.length ? log : [{ k: "", t: "Press Read: the first read misses and fills the cache; read again within " + TTL + " s to hit." }]).map(function (x) {
        return h("li", { style: { color: x.k === "ok" ? "var(--ok)" : x.k === "err" ? "var(--warn)" : x.k === "dead" ? "var(--k-dead)" : "var(--muted)" } }, x.t);
      })));
    if (c === "dax") box.appendChild(h("p.widget-intro", null, "DAX is read-through: your code calls DAX and DAX reads DynamoDB on a miss, so the app does not write the cache itself."));
    if (alive && !App.reducedMotion()) {
      var t = timers("cache-aside");
      var tick = function () { var left = Math.ceil(TTL - (Date.now() - s.setAt) / 1000); ttlEl.textContent = left > 0 ? "cached: " + left + " s left" : "expired"; if (left > 0) t.push(setTimeout(tick, 500)); };
      tick();
    }
    box.appendChild(learn("cache-aside"));
  };

  // 10. High availability -----------------------------------------------------------------------
  W.ha = function (box) {
    var db = sel("db"), ha = sel("ha"), s = ws("ha");
    var text = (ex(db).ha || {})[ha] || "";
    var failed = s.failed === db + ha;
    var boxes;
    if (ha === "ha-single-az") boxes = [["AZ a", App.chipName(db).full + " (only copy)", true]];
    else if (ha === "ha-multi-az") boxes = [["AZ a", "writer / primary", true], ["AZ b", failed ? "promoted to writer" : "standby / replica", false]];
    else boxes = [["Region 1", "serves its users", true], ["Region 2", failed ? "takes all traffic" : "serves its users", false]];
    var row = h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap", margin: "6px 0" } }, boxes.map(function (b) {
      var dead = failed && b[2];
      return h("div", { style: { flex: "1 1 140px", border: "1.5px solid " + (dead ? "var(--err)" : "var(--ok)"), borderRadius: "8px", padding: "8px", opacity: dead ? 0.45 : 1 } },
        h("strong", null, b[0]), h("div", { style: { fontSize: "13px", textDecoration: dead ? "line-through" : "none" } }, dead ? "failed" : b[1]));
    }));
    box.appendChild(h("p", null, h("strong", null, App.nodeName(db) + " · " + App.nodeName(ha))));
    box.appendChild(row);
    box.appendChild(h("p.readout", { "data-ha-text": db + ":" + ha }, text));
    box.appendChild(h("div.widget-controls", null,
      h("button.btn.small", { type: "button", "aria-pressed": failed ? "true" : "false", "data-focus-key": "ha-fail", onclick: function () {
        s.failed = failed ? null : db + ha;
        App.announce(s.failed ? (ha === "ha-single-az" ? "The only copy failed: the database is unavailable until it recovers." : "Primary failed: traffic moves to the other copy.") : "Restored.");
        App.emit({ type: "widget" });
      } }, failed ? "Restore" : (ha === "ha-multi-region" ? "Simulate Region 1 failure" : "Simulate primary failure"))));
    if (failed) box.appendChild(h("p.widget-intro", null, ha === "ha-single-az" ? "Nothing to fail over to: requests get errors (DB: connection refused → your API returns 503) until the instance recovers or you restore a backup." : "Clients reconnect to the new primary; in-flight transactions fail and must be retried."));
  };

  // IPv4 vs IPv6 anatomy ----------------------------------------------------------------
  /** Address counts for a prefix length in each family, as exact strings (IPv6 counts exceed Number precision). */
  App.ipBlock = function (fam, prefix) {
    var bits = (fam === 4 ? 32 : 128) - prefix;
    var n = BigInt(2) ** BigInt(bits);
    return { hostBits: bits, count: n.toLocaleString("en-US"), usableAws: fam === 4 ? (n > BigInt(5) ? (n - BigInt(5)).toLocaleString("en-US") : "0") : null };
  };
  W["ip-anatomy"] = function (box) {
    var s = ws("ip-anatomy"); if (!s.fam) { s.fam = sel("ip-version") === "ip-dual-stack" ? 6 : 4; s.p4 = 24; s.p6 = 64; }
    var EX = { 4: { addr: "10.0.1.25", groups: ["00001010", "00000000", "00000001", "00011001"], total: 32, step: 8 },
               6: { addr: "2001:db8:1234:1a01::25", groups: ["2001", "0db8", "1234", "1a01", "0000", "0000", "0000", "0025"], total: 128, step: 16 } };
    function draw(b) {
      var e = EX[s.fam], pfx = s.fam === 4 ? s.p4 : s.p6, blk = App.ipBlock(s.fam, pfx);
      b.appendChild(h("div.rs-controls", { role: "group", "aria-label": "Address family" }, [[4, "IPv4 (32 bits)"], [6, "IPv6 (128 bits)"]].map(function (o) {
        var on = s.fam === o[0];
        return h("button.btn.small" + (on ? ".primary" : ""), { type: "button", "aria-pressed": on ? "true" : "false", "data-focus-key": "ip:" + o[0],
          onclick: function () { s.fam = o[0]; again(); } }, o[1]);
      })));
      var min = s.fam === 4 ? 16 : 48, max = s.fam === 4 ? 28 : 64;
      b.appendChild(h("div.ft-row", null, h("label", { "for": "ip-pfx" }, "Prefix length "),
        h("input", { type: "range", id: "ip-pfx", min: min, max: max, step: s.fam === 4 ? 1 : 4, value: pfx, "data-focus-key": "ip:pfx", "aria-valuetext": "/" + pfx,
          onchange: function (ev) { if (s.fam === 4) s.p4 = +ev.target.value; else s.p6 = +ev.target.value; again(); } }), h("strong", null, " /" + pfx)));
      // bit strip: network part vs host part
      var digitsPer = s.fam === 4 ? 8 : 4, bitsPerDigit = s.fam === 4 ? 1 : 4;
      var strip = h("div.ip-strip", { "data-ip": "strip", "aria-hidden": "true" }, e.groups.map(function (g, gi) {
        return h("span.ip-group", null, g.split("").map(function (ch, ci) {
          var bitStart = gi * e.step + ci * bitsPerDigit, net = bitStart + bitsPerDigit <= pfx, mixed = !net && bitStart < pfx;
          return h("span.ip-d" + (net ? ".net" : mixed ? ".mixed" : ".host"), null, ch);
        }));
      }));
      b.appendChild(h("p.mono", null, (s.fam === 4 ? "Dotted decimal: " : "Hex groups, with :: for runs of zeros: ") + e.addr + "/" + pfx));
      b.appendChild(h("div.git-scroll", null, strip));
      b.appendChild(h("p.rs-key", { "aria-hidden": "true" }, h("span", null, h("i.ip-k.net"), "network part (" + pfx + " bits)"), h("span", null, h("i.ip-k.host"), "host part (" + blk.hostBits + " bits)")));
      b.appendChild(h("div.readout", { "data-ip": "result" },
        h("p", null, "A /" + pfx + " holds ", h("strong", { "data-ip": "count" }, blk.count), " addresses" + (blk.usableAws ? " (" + blk.usableAws + " usable in an AWS subnet, which reserves 5)." : ".")),
        h("p", null, s.fam === 4 ? "There are about 4.3 billion IPv4 addresses in total, which is why servers sit on private ranges behind NAT."
          : "AWS gives a VPC a /56 and each subnet a /64: 2^64 addresses per subnet, so you never run out and no NAT is needed. 2001:db8::/32 is reserved for documentation."),
        h("p", null, s.fam === 4 ? "Written as 4 numbers (0–255), one per 8 bits." : "Written as 8 groups of 4 hex digits, one per 16 bits; leading zeros drop and one run of zero groups becomes ::.")));
      b.appendChild(h("p", null, learn("ip-ipv4"), " · ", learn("ip-dual-stack")));
    }
    function again() {
      var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
      box.innerHTML = ""; draw(box);
      if (key) { var el = box.querySelector('[data-focus-key="' + key + '"]'); if (el) el.focus(); }
      var pfx = s.fam === 4 ? s.p4 : s.p6; App.announce("IPv" + s.fam + " /" + pfx + ": " + App.ipBlock(s.fam, pfx).count + " addresses.");
    }
    draw(box);
  };

  // Which firewall stops what -----------------------------------------------------------
  W["firewall-layers"] = function (box) {
    var L = ex("network-firewall").layers; if (!L) return;
    var s = ws("firewall-layers"); if (!s.t) s.t = L.threats[0].id;
    var WORD = { stop: "✓ stops it", partial: "◐ partly", no: "✗ cannot" };
    function draw(b) {
      var th = L.threats.filter(function (t) { return t.id === s.t; })[0];
      b.appendChild(h("div.ft-row", null, h("label", { "for": "fw-threat" }, "Attack "),
        h("select", { id: "fw-threat", "data-focus-key": "fw:t", onchange: function (e) { s.t = e.target.value; again(); } },
          L.threats.map(function (t) { return h("option", { value: t.id, selected: t.id === s.t ? true : null }, t.label); }))));
      b.appendChild(h("div.table-scroll", { tabindex: "0", role: "region", "aria-label": "Firewalls compared for this attack" }, h("table.ft-table.fw-table", null,
        h("caption.sr-only", null, "What each firewall can do against: " + th.label),
        h("thead", null, h("tr", null, ["Firewall", "Sees", "Matches on", "Against this attack"].map(function (t) { return h("th", { scope: "col" }, t); }))),
        h("tbody", null, L.firewalls.map(function (f) {
          var v = th.verdicts[f.node];
          return h("tr", { "data-fw": f.node, "class": v ? "fw-" + v[0] : "fw-na" },
            h("th", { scope: "row" }, h("button.linkish", { type: "button", onclick: function (e) { App.Modal.open(f.node, { opener: e.currentTarget }); } }, App.nodeName(f.node))),
            h("td", null, f.sees), h("td", null, f.matches),
            h("td", { "data-verdict": v ? v[0] : "na" }, v ? [h("strong", null, WORD[v[0]]), " · " + v[1]] : h("span.muted", null, "not relevant here")));
        })))));
      var stoppers = L.firewalls.filter(function (f) { var v = th.verdicts[f.node]; return v && v[0] === "stop"; }).map(function (f) { return App.nodeName(f.node); });
      b.appendChild(h("p.readout", { "data-fw": "result" }, stoppers.length ? "Stopped by: " + stoppers.join(" and ") + ". No single firewall covers every attack, which is why they are layered." : "Nothing here stops it fully."));
    }
    function again() {
      var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
      box.innerHTML = ""; draw(box);
      if (key) { var el = box.querySelector('[data-focus-key="' + key + '"]'); if (el) el.focus(); }
      var th = L.threats.filter(function (t) { return t.id === s.t; })[0];
      App.announce(box.querySelector('[data-fw="result"]').textContent + " (" + th.label + ")");
    }
    draw(box);
  };

  // How an engineer reaches production ---------------------------------------------------
  W["prod-access"] = function (box) {
    var A = ex("bastion-ssm").access; if (!A) return;
    var s = ws("prod-access"); if (!s.o) s.o = "bastion";
    var MARK = { bad: "✗ avoid", ok: "◐ acceptable", good: "✓ recommended" };
    function draw(b) {
      var o = A.options.filter(function (x) { return x.id === s.o; })[0];
      b.appendChild(h("div.rs-controls", { role: "group", "aria-label": "Access method" }, A.options.map(function (x) {
        var on = x.id === s.o;
        return h("button.btn.small" + (on ? ".primary" : ""), { type: "button", "aria-pressed": on ? "true" : "false", "data-focus-key": "pa:" + x.id,
          onclick: function () { s.o = x.id; again(); } }, x.label);
      })));
      b.appendChild(h("p.mono.pa-path", { "data-pa": "path" }, o.path));
      b.appendChild(h("dl.pa-grid", { "data-pa": "result" }, A.criteria.map(function (c) { return [h("dt", null, c[1]), h("dd", null, o[c[0]])]; }),
        h("dt", null, "Verdict"), h("dd", { "class": "pa-" + o.verdict }, h("strong", null, MARK[o.verdict]))));
      b.appendChild(h("p", null, learn("bastion-ssm"), " · ", learn("sse-ztna"), " · ", learn("client-vpn")));
    }
    function again() {
      var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
      box.innerHTML = ""; draw(box);
      if (key) { var el = box.querySelector('[data-focus-key="' + key + '"]'); if (el) el.focus(); }
      var o = A.options.filter(function (x) { return x.id === s.o; })[0];
      App.announce(o.label + ": " + MARK[o.verdict] + ". Inbound ports: " + o.ports + ".");
    }
    draw(box);
  };

})(window);
