/* System design "Try the mechanisms" widgets: consistency vs availability, circuit breaker, retries with jitter,
   Kafka partitions, Bloom filter, leader election, backpressure. Every simulation is a deterministic pure
   function on App (tested in tests/browser-suite.js); the widgets draw static results, so motion settings
   do not change what you learn. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, h = App.h, S = root.SVGH, W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function learn(id) { return h("button.linkish", { type: "button", onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget }); } }, "Learn more about " + App.nodeName(id)); }
  function redraw(box, fn) {
    var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
    box.innerHTML = ""; fn(box);
    if (key) { var el = box.querySelector('[data-focus-key="' + key + '"]'); if (el) el.focus(); }
  }
  function seg(label, opts, cur, key, onPick) {
    return h("div.rs-controls", { role: "group", "aria-label": label }, opts.map(function (o) {
      var on = o[0] === cur;
      return h("button.btn.small" + (on ? ".primary" : ""), { type: "button", "aria-pressed": on ? "true" : "false", "data-focus-key": key + ":" + o[0], onclick: function () { onPick(o[0]); } }, o[1]);
    }));
  }
  function hash(str, seed) { var x = (0x811c9dc5 ^ (seed || 0)) >>> 0; for (var i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
    x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b) >>> 0; x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35) >>> 0; x ^= x >>> 16; return x >>> 0; }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function key(cls, label) { return h("span", null, h("i.mech-k." + cls), label); }
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US"); };

  // 1. Consistency vs availability ---------------------------------------------------------
  var REPLICAS = [{ id: "A", where: "us-east-1a", fromWriter: 1, fromReader: 65, side: "east" },
                  { id: "B", where: "us-east-1b", fromWriter: 2, fromReader: 66, side: "east" },
                  { id: "C", where: "us-west-2", fromWriter: 65, fromReader: 1, side: "west" }];
  /** Writer is in the east, reader in the west. Worst case: replicas that did not ack the write still hold the old value. */
  App.capOutcome = function (o) {
    var wReach = REPLICAS.filter(function (r) { return !o.part || r.side === "east"; }).sort(function (a, b) { return a.fromWriter - b.fromWriter; });
    var rReach = REPLICAS.filter(function (r) { return !o.part || r.side === "west"; }).sort(function (a, b) { return a.fromReader - b.fromReader; });
    var wOk = wReach.length >= o.w, acks = wOk ? wReach.slice(0, o.w).map(function (r) { return r.id; }) : [];
    var rOk = rReach.length >= o.r, asked = rOk ? rReach.slice(0, o.r).map(function (r) { return r.id; }) : [];
    var sawNew = asked.some(function (id) { return acks.indexOf(id) !== -1; });
    return {
      write: { ok: wOk, acks: acks, reachable: wReach.length, ms: wOk ? wReach[o.w - 1].fromWriter : 0 },
      read: { ok: rOk, asked: asked, reachable: rReach.length, value: !rOk ? null : (wOk && sawNew ? 2 : 1), stale: rOk && wOk && !sawNew, ms: rOk ? rReach[o.r - 1].fromReader : 0 },
      overlap: o.r + o.w > 3
    };
  };
  W["cap-partition"] = function (box) {
    var s = ws("cap-partition"); if (!s.w) { s.w = 2; s.r = 2; s.part = false; }
    function draw(b) {
      var out = App.capOutcome(s);
      b.appendChild(seg("Preset", [["ap", "Favor availability (W=1, R=1)"], ["q", "Majority quorum (W=2, R=2)"], ["all", "Write to all (W=3, R=1)"]],
        s.w === 1 && s.r === 1 ? "ap" : s.w === 2 && s.r === 2 ? "q" : s.w === 3 && s.r === 1 ? "all" : "", "cap-preset", function (k) {
          if (k === "ap") { s.w = 1; s.r = 1; } else if (k === "q") { s.w = 2; s.r = 2; } else { s.w = 3; s.r = 1; }
          redraw(b, draw); announce();
        }));
      function slider(id, label) {
        return h("div.ft-row", null, h("label", { "for": "cap-" + id }, label + " "),
          h("input", { type: "range", id: "cap-" + id, min: 1, max: 3, step: 1, value: s[id], "data-focus-key": "cap:" + id, "aria-valuetext": s[id] + " of 3 replicas",
            onchange: function (e) { s[id] = +e.target.value; redraw(b, draw); announce(); } }), h("strong", null, " " + s[id] + " of 3"));
      }
      b.appendChild(h("div.ft-controls", null, slider("w", "Write waits for (W)"), slider("r", "Read asks (R)"),
        h("label.mech-check", null, h("input", { type: "checkbox", checked: s.part ? true : null, "data-focus-key": "cap:part", "data-cap": "part",
          onchange: function (e) { s.part = e.target.checked; redraw(b, draw); announce(); } }), " Cut the network between the Regions (a partition)")));
      // picture
      var svg = S.el("svg", { viewBox: "0 0 420 150", "class": "mech-svg", role: "img",
        "aria-label": "Replicas A and B in us-east-1, C in us-west-2" + (s.part ? ", network cut between the Regions" : "") + ". " + summary(out) });
      [["✍️ Writer", 30, 20], ["📖 Reader", 330, 20]].forEach(function (c) { S.el("text", { x: c[1], y: c[2], "class": "mech-label" }, svg).textContent = c[0]; });
      REPLICAS.forEach(function (r, i) {
        var x = [20, 125, 300][i], acked = out.write.acks.indexOf(r.id) !== -1, asked = out.read.asked.indexOf(r.id) !== -1;
        S.el("rect", { x: x, y: 50, width: 96, height: 56, rx: 8, "class": "mech-box" + (acked ? " good" : "") + (asked ? " asked" : "") }, svg);
        S.el("text", { x: x + 48, y: 72, "text-anchor": "middle", "class": "mech-label" }, svg).textContent = "Replica " + r.id;
        S.el("text", { x: x + 48, y: 88, "text-anchor": "middle", "class": "mech-small" }, svg).textContent = r.where;
        S.el("text", { x: x + 48, y: 101, "text-anchor": "middle", "class": "mech-small" }, svg).textContent = "x = " + (acked ? "2 (new)" : "1 (old)");
      });
      if (s.part) { S.el("line", { x1: 258, y1: 30, x2: 258, y2: 140, "class": "mech-cut" }, svg); S.el("text", { x: 262, y: 42, "class": "mech-small bad" }, svg).textContent = "✂ partition"; }
      S.el("text", { x: 20, y: 132, "class": "mech-small" }, svg).textContent = "green = acknowledged the write · outlined = asked by the read";
      b.appendChild(h("div.git-scroll", null, svg));
      var wTxt = out.write.ok ? "✓ write x = 2 stored on " + out.write.acks.join(", ") + " in " + out.write.ms + " ms" : "✗ 503: the writer reaches " + out.write.reachable + " replica" + (out.write.reachable > 1 ? "s" : "") + ", W needs " + s.w;
      var rTxt = !out.read.ok ? "✗ 503: the reader reaches " + out.read.reachable + " replica" + (out.read.reachable > 1 ? "s" : "") + ", R needs " + s.r
        : out.read.stale ? "⚠ read x = 1 (stale) in " + out.read.ms + " ms: none of the replicas asked has the new write" : "✓ read x = " + out.read.value + (out.write.ok ? " (latest)" : " (the write never happened)") + " in " + out.read.ms + " ms";
      b.appendChild(h("div.readout", { "data-cap": "result" },
        h("p", { "data-cap": "write" }, wTxt), h("p", { "data-cap": "read" }, rTxt),
        h("p", { "data-cap": "rule" }, "R + W = " + (s.r + s.w) + (out.overlap ? " > 3: every read overlaps the latest write." : " ≤ 3: a read can miss the latest write.")),
        h("p", { "data-cap": "verdict" }, h("strong", null, verdict(out)))));
      b.appendChild(h("p", null, learn("cap-pacelc"), " · ", learn("quorum")));
    }
    function verdict(out) {
      if (s.part) return out.write.ok && out.read.ok ? (out.read.stale ? "Available but not consistent (AP): both sides answer, the reader sees old data." : "Both sides answered and the read is current.")
        : "Consistent but not available (CP): one side refuses rather than return something wrong.";
      return out.write.ms > 10 || out.read.ms > 10 ? "No partition, but waiting for the far Region costs up to " + Math.max(out.write.ms, out.read.ms) + " ms: the latency vs consistency side of PACELC."
        : out.read.stale ? "No partition, yet the read can be stale: replication to C has not happened yet." : "No partition: fast and consistent.";
    }
    function summary(out) { return (out.write.ok ? "Write stored on " + out.write.acks.join(", ") : "Write refused") + "; " + (!out.read.ok ? "read refused" : out.read.stale ? "read stale" : "read current") + "."; }
    function announce() { var o = App.capOutcome(s); App.announce("W " + s.w + ", R " + s.r + (s.part ? ", partitioned. " : ". ") + summary(o) + " " + verdict(o)); }
    draw(box);
  };

  // 2. Circuit breaker ----------------------------------------------------------------------
  /** 40 calls, one per second. The dependency times out (2 s) from t=8 to t=25. Breaker: last 6 calls, at least 4,
      opens at the failure ratio threshold for 5 s, then lets one trial call through (half-open). */
  App.breakerSim = function (o) {
    var calls = [], hist = [], state = "closed", openUntil = -1;
    for (var t = 0; t < 40; t++) {
      var failing = t >= 8 && t < 26, rec = { t: t };
      if (o.on && state === "open" && t >= openUntil) state = "half";
      if (o.on && state === "open") { rec.state = "open"; rec.result = "fast"; }
      else {
        rec.state = o.on ? state : "none"; rec.result = failing ? "timeout" : "ok";
        if (o.on) {
          if (state === "half") { if (failing) { state = "open"; openUntil = t + 5; } else { state = "closed"; hist = []; } }
          else {
            hist.push(failing); if (hist.length > 6) hist.shift();
            var fails = hist.filter(Boolean).length;
            if (hist.length >= 4 && fails / hist.length >= o.threshold / 100) { state = "open"; openUntil = t + 5; hist = []; }
          }
        }
      }
      calls.push(rec);
    }
    var sent = calls.filter(function (c) { return c.result !== "fast"; });
    return { calls: calls,
      hits: sent.filter(function (c) { return c.t >= 8 && c.t < 26; }).length,
      waited: calls.filter(function (c) { return c.result === "timeout"; }).length * 2,
      fast: calls.filter(function (c) { return c.result === "fast"; }).length,
      firstOk: (calls.filter(function (c) { return c.t >= 26 && c.result === "ok"; })[0] || {}).t };
  };
  W["circuit-breaker-sim"] = function (box) {
    var s = ws("circuit-breaker-sim"); if (s.on == null) { s.on = true; s.threshold = 50; }
    function draw(b) {
      var r = App.breakerSim(s);
      b.appendChild(seg("Circuit breaker", [["on", "With a breaker"], ["off", "No breaker"]], s.on ? "on" : "off", "cb", function (k) { s.on = k === "on"; redraw(b, draw); say(); }));
      if (s.on) b.appendChild(h("div.ft-row", null, h("label", { "for": "cb-th" }, "Open when failures reach "),
        h("input", { type: "range", id: "cb-th", min: 30, max: 80, step: 10, value: s.threshold, "data-focus-key": "cb:th", "aria-valuetext": s.threshold + "% of the last 6 calls",
          onchange: function (e) { s.threshold = +e.target.value; redraw(b, draw); say(); } }), h("strong", null, " " + s.threshold + "% of the last 6 calls")));
      var svg = S.el("svg", { viewBox: "0 0 440 92", "class": "mech-svg", role: "img", "aria-label": "40 calls: " + r.waited + " seconds spent waiting on timeouts, " + r.fast + " calls failed fast" });
      S.el("rect", { x: 8 + 8 * 10.6, y: 4, width: 18 * 10.6, height: 10, rx: 2, "class": "mech-outage" }, svg);
      S.el("text", { x: 8 + 8 * 10.6 + 4, y: 12, "class": "mech-small" }, svg).textContent = "dependency down (t = 8–25 s)";
      r.calls.forEach(function (c, i) {
        var x = 8 + i * 10.6;
        S.el("rect", { x: x, y: 22, width: 9, height: 26, rx: 2, "class": "mech-call " + c.result, "data-call": c.result }, svg);
        if (s.on) S.el("rect", { x: x, y: 52, width: 9, height: 8, "class": "mech-state " + c.state }, svg);
      });
      S.el("text", { x: 8, y: 76, "class": "mech-small" }, svg).textContent = "0 s";
      S.el("text", { x: 400, y: 76, "class": "mech-small" }, svg).textContent = "40 s";
      b.appendChild(h("div.git-scroll", null, svg));
      b.appendChild(h("p.rs-key", { "aria-hidden": "true" }, key("ok", "success"), key("timeout", "timed out after 2 s"), key("fast", "failed fast (breaker open)"),
        s.on ? [h("span", null, "Breaker state:"), key("closed", "closed"), key("open", "open"), key("half", "half-open")] : null));
      b.appendChild(h("div.readout", { "data-cb": "result" }, h("p", null, h("strong", null, r.waited + " s"), " spent waiting on timeouts; ",
        h("strong", null, String(r.hits)), " calls sent to the failing dependency; ", h("strong", null, String(r.fast)), " failed fast in about 1 ms."),
        h("p", null, s.on ? "The breaker stops sending traffic to a dependency that is already down, so callers get a quick error (or a fallback) and the dependency gets room to recover. Half-open trial calls detect recovery" + (r.firstOk != null ? " (first success at " + r.firstOk + " s)." : ".")
          : "Every call waits the full 2 s timeout while the dependency is down: threads pile up, and the caller's own users wait too.")));
      b.appendChild(learn("circuit-breaker"));
    }
    function say() { var r = App.breakerSim(s); App.announce((s.on ? "With a breaker at " + s.threshold + "%: " : "No breaker: ") + r.waited + " seconds waiting on timeouts, " + r.fast + " calls failed fast."); }
    draw(box);
  };

  // 3. Retries with jitter ------------------------------------------------------------------
  /** 1,000 clients fail at t=0; the service is down for the first second, then serves 100 requests per 100 ms.
      Above 1.5× capacity it spends its time on requests that time out, so goodput falls (congestion collapse).
      Clients keep retrying for the whole 8 s window. Times are integer milliseconds. */
  App.retrySim = function (strategy) {
    var rand = rng(7), N = 1000, CAP = 100, DOWN = 1000, B = 80, buckets = [];
    for (var i = 0; i < B; i++) buckets.push([]);
    function delay(n) { var exp = Math.min(1600, 100 * Math.pow(2, n)); return strategy === "immediate" ? 100 : strategy === "backoff" ? exp : Math.round(rand() * exp); }
    for (i = 0; i < N; i++) buckets[0].push({ t: 0, n: 0 });
    var tries = [], served = [], left = N, doneAt = null, total = 0;
    for (var b = 0; b < B; b++) {
      var list = buckets[b].sort(function (x, y) { return x.t - y.t; }), L = list.length;
      var good = b * 100 < DOWN ? 0 : L <= 1.5 * CAP ? Math.min(L, CAP) : Math.floor(CAP * 1.5 * CAP / L);
      list.forEach(function (a, k) {
        if (k < good) return;
        var t = a.t + delay(a.n), nb = Math.max(b + 1, Math.floor(t / 100));
        if (nb < B) buckets[nb].push({ t: t, n: a.n + 1 });
      });
      tries.push(L); served.push(good); left -= good; total += L;
      if (left === 0 && doneAt == null) doneAt = (b + 1) / 10;
    }
    return { tries: tries, served: served, cap: CAP, peak: Math.max.apply(null, tries.slice(10)), doneAt: doneAt, left: left, total: total };
  };
  W["retry-jitter"] = function (box) {
    var s = ws("retry-jitter"); if (!s.k) s.k = "immediate";
    var NAMES = { immediate: "Retry immediately", backoff: "Exponential backoff", jitter: "Backoff + full jitter" };
    function draw(b) {
      var r = App.retrySim(s.k);
      b.appendChild(seg("Retry strategy", Object.keys(NAMES).map(function (k) { return [k, NAMES[k]]; }), s.k, "rj", function (k) { s.k = k; redraw(b, draw); say(); }));
      var maxY = Math.max.apply(null, r.tries.concat([r.cap * 2])), Hh = 110, svg = S.el("svg", { viewBox: "0 0 420 140", "class": "mech-svg", role: "img",
        "aria-label": NAMES[s.k] + ": after the service recovers, the busiest 100 ms gets " + r.peak + " requests against a capacity of " + r.cap + "." });
      r.tries.forEach(function (n, i) {
        var x = 10 + i * 5, hgt = n / maxY * Hh, okh = r.served[i] / maxY * Hh;
        if (hgt) S.el("rect", { x: x, y: 120 - hgt, width: 4, height: hgt - okh, "class": "mech-bar bad" }, svg);
        if (okh) S.el("rect", { x: x, y: 120 - okh, width: 4, height: okh, "class": "mech-bar good" }, svg);
      });
      var capY = 120 - r.cap / maxY * Hh;
      S.el("line", { x1: 10, y1: capY, x2: 410, y2: capY, "class": "mech-capline" }, svg);
      S.el("text", { x: 300, y: capY - 4, "class": "mech-small" }, svg).textContent = "capacity: 100 per 100 ms";
      S.el("rect", { x: 10, y: 122, width: 50, height: 4, "class": "mech-outage" }, svg);
      S.el("text", { x: 10, y: 136, "class": "mech-small" }, svg).textContent = "down 0–1 s";
      S.el("text", { x: 380, y: 136, "class": "mech-small" }, svg).textContent = "8 s";
      b.appendChild(h("div.git-scroll", null, svg));
      b.appendChild(h("p.rs-key", { "aria-hidden": "true" }, key("ok", "served"), key("timeout", "failed (down or overloaded), retried later")));
      b.appendChild(h("div.readout", { "data-rj": "result" },
        h("p", null, "Busiest 100 ms after recovery: ", h("strong", null, fmt(r.peak) + " requests"), " (" + (r.peak / r.cap).toFixed(1) + "× capacity). ",
          r.doneAt != null ? "All 1,000 clients are served by " + r.doneAt.toFixed(1) + " s." : fmt(r.left) + " clients are still failing after 8 s.", " Requests sent in total: " + fmt(r.total) + "."),
        h("p", null, s.k === "immediate" ? "Every client retries every 100 ms, so the recovering service is buried at 10× capacity. Overloaded, it spends its time on requests that time out and serves only a fraction of what it could." : s.k === "backoff" ? "Waits double each time, but every client doubles in step, so the retries still arrive as one wave and overload the service each time."
          : "Random waits spread the same retries across the window, so the load stays near capacity and clients finish sooner.")));
      b.appendChild(learn("retries-backoff"));
    }
    function say() { var r = App.retrySim(s.k); App.announce(NAMES[s.k] + ": peak " + r.peak + " requests per 100 milliseconds against capacity " + r.cap + "."); }
    draw(box);
  };

  // 4. Kafka partitions ---------------------------------------------------------------------
  App.kafkaPartition = function (key, partitions) { return hash(key, 1) % partitions; };
  App.kafkaAssign = function (partitions, consumers) {
    var map = []; for (var p = 0; p < partitions; p++) map.push(p % consumers);
    return { owner: map, idle: Math.max(0, consumers - partitions) };
  };
  W["kafka-partitions"] = function (box) {
    var cfg = ((C.nodes.msk || {}).extras || {}).kafka || { partitions: 6, keys: [] }, s = ws("kafka-partitions");
    if (!s.c) { s.c = 2; s.more = false; s.group2 = false; }
    var COLORS = ["#38bdf8", "#a78bfa", "#3ddc97", "#fbbf24", "#f472b6", "#fb923c", "#2dd4bf", "#f87171"];
    function draw(b) {
      var P = s.more ? cfg.partitions + 2 : cfg.partitions, a = App.kafkaAssign(P, s.c);
      b.appendChild(h("div.ft-controls", null,
        h("div.ft-row", null, h("label", { "for": "kp-c" }, "Consumers in the billing group "),
          h("input", { type: "range", id: "kp-c", min: 1, max: 8, step: 1, value: s.c, "data-focus-key": "kp:c", "aria-valuetext": s.c + " consumers",
            onchange: function (e) { s.c = +e.target.value; redraw(b, draw); say(); } }), h("strong", null, " " + s.c)),
        h("label.mech-check", null, h("input", { type: "checkbox", checked: s.more ? true : null, "data-focus-key": "kp:more", onchange: function (e) { s.more = e.target.checked; redraw(b, draw); say(); } }),
          " Add 2 partitions (" + cfg.partitions + " → " + (cfg.partitions + 2) + ")"),
        h("label.mech-check", null, h("input", { type: "checkbox", checked: s.group2 ? true : null, "data-focus-key": "kp:g2", onchange: function (e) { s.group2 = e.target.checked; redraw(b, draw); say(); } }),
          " Add a second consumer group (analytics)")));
      var rows = [];
      for (var p = 0; p < P; p++) rows.push({ p: p, events: [] });
      var moved = [];
      cfg.keys.forEach(function (k, i) {
        var part = App.kafkaPartition(k, P);
        if (s.more && part !== App.kafkaPartition(k, cfg.partitions)) moved.push(k);
        for (var n = 1; n <= 2; n++) rows[part].events.push({ k: k, n: n, color: COLORS[i % COLORS.length] });
      });
      b.appendChild(h("div.table-scroll", { tabindex: "0", role: "region", "aria-label": "Partitions and their consumers" }, h("table.ft-table.kp-table", null,
        h("caption.sr-only", null, "Which events land in each partition and who reads it"),
        h("thead", null, h("tr", null, ["Partition", "Events (key #order)", "Billing group reader"].concat(s.group2 ? ["Analytics reader"] : []).map(function (t) { return h("th", { scope: "col" }, t); }))),
        h("tbody", null, rows.map(function (r) {
          return h("tr", { "data-partition": r.p }, h("th", { scope: "row" }, "P" + r.p),
            h("td", null, r.events.length ? r.events.map(function (e) { return h("span.kp-ev" + (moved.indexOf(e.k) !== -1 ? ".moved" : ""), { style: { borderColor: e.color } }, e.k + " #" + e.n); }) : h("span.muted", null, "empty")),
            h("td", { "data-owner": a.owner[r.p] }, "consumer " + (a.owner[r.p] + 1)), s.group2 ? h("td", null, "analytics " + (r.p % 2 + 1)) : null);
        })))));
      var perC = []; for (var c = 0; c < s.c; c++) perC.push(a.owner.filter(function (o) { return o === c; }).length);
      b.appendChild(h("div.readout", { "data-kp": "result" },
        h("p", null, s.c + " consumer" + (s.c > 1 ? "s" : "") + " share " + P + " partitions (" + perC.join(" / ") + "). ",
          a.idle ? h("strong", null, a.idle + " consumer" + (a.idle > 1 ? "s sit" : " sits") + " idle: a group cannot use more consumers than partitions. ") : null),
        h("p", null, "Every event with the same key lands in the same partition, so its #1 and #2 are read in order by one consumer."),
        s.more ? h("p", { "data-kp": "moved" }, moved.length + " of " + cfg.keys.length + " keys moved to a different partition (outlined). Events already written stay in the old partition, so per-key order is not guaranteed across the change.") : null,
        s.group2 ? h("p", null, "The analytics group reads the same events with its own position. In a queue such as SQS, each message goes to only one consumer.") : null));
      b.appendChild(learn("msk"));
    }
    function say() { var P = s.more ? cfg.partitions + 2 : cfg.partitions, a = App.kafkaAssign(P, s.c); App.announce(s.c + " consumers, " + P + " partitions" + (a.idle ? ", " + a.idle + " idle." : ".")); }
    draw(box);
  };

  // 5. Bloom filter -------------------------------------------------------------------------
  var BM = 32, BK = 3;
  App.bloomBits = function (word) { var a = hash(word, 11), c = (hash(word, 97) | 1) >>> 0, out = []; for (var i = 0; i < BK; i++) out.push(((a + i * c) >>> 0) % BM); return out; };
  App.bloomFpRate = function (n) { return Math.pow(1 - Math.exp(-BK * n / BM), BK); };
  var EXTRA = ["frank", "grace", "heidi", "ivan", "judy", "ken", "lena", "mike", "nina", "omar"];
  var PROBES = ["erin", "mallory", "trent", "peggy", "victor", "walter", "zoe", "yusuf", "xena", "sybil", "quinn", "rosa", "uma", "tariq", "paul",
    "amir", "bea", "chen", "dina", "eli", "fatima", "gus", "hana", "igor", "jin", "kofi", "lucia", "marta", "noor", "otto", "priya", "raj", "sara", "tom", "vera", "wen", "yara", "zane"];
  W["bloom-filter-sim"] = function (box) {
    var s = ws("bloom-filter-sim"); if (!s.added) { s.added = ["alice", "bob", "carol", "dave"]; s.last = null; }
    function bits() { var b = []; for (var i = 0; i < BM; i++) b.push(0); s.added.forEach(function (w) { App.bloomBits(w).forEach(function (i) { b[i] = 1; }); }); return b; }
    function test(word) {
      var bs = bits(), pos = App.bloomBits(word), hit = pos.every(function (i) { return bs[i]; });
      return { word: word, pos: pos, hit: hit, real: s.added.indexOf(word) !== -1 };
    }
    function draw(b) {
      var bs = bits(), last = s.last ? test(s.last) : null;
      var input = h("input", { type: "text", id: "bf-word", value: s.draft || "", "data-focus-key": "bf:word", autocomplete: "off", spellcheck: "false", oninput: function (e) { s.draft = e.target.value.trim().toLowerCase(); } });
      function act(kind) {
        var w = (s.draft || "").trim().toLowerCase(); if (!w) return;
        if (kind === "add" && s.added.indexOf(w) === -1) s.added.push(w);
        s.last = w; redraw(b, draw); say(kind);
      }
      b.appendChild(h("div.ft-row", null, h("label", { "for": "bf-word" }, "Username "), input,
        h("button.btn.small", { type: "button", "data-focus-key": "bf:add", onclick: function () { act("add"); } }, "Add"),
        h("button.btn.small", { type: "button", "data-focus-key": "bf:check", onclick: function () { act("check"); } }, "Check")));
      var fp = PROBES.filter(function (w) { return w !== "erin" && s.added.indexOf(w) === -1 && test(w).hit; })[0];
      b.appendChild(h("div.ft-row", null, "Try: ", ["erin", "bob"].concat(fp ? [fp] : []).map(function (w) {
        return h("button.btn.small", { type: "button", "data-focus-key": "bf:try:" + w, onclick: function () { s.draft = w; s.last = w; redraw(b, draw); say("check"); } }, w);
      }), h("button.btn.small", { type: "button", "data-focus-key": "bf:more", disabled: s.added.length >= 4 + EXTRA.length ? true : null,
        onclick: function () { EXTRA.forEach(function (w) { if (s.added.indexOf(w) === -1) s.added.push(w); }); redraw(b, draw); App.announce(s.added.length + " names added. Estimated false positive rate " + Math.round(App.bloomFpRate(s.added.length) * 100) + "%."); } }, "Add 10 more names")));
      var svg = S.el("svg", { viewBox: "0 0 420 52", "class": "mech-svg", role: "img", "aria-label": bs.filter(Boolean).length + " of 32 bits set" + (last ? "; " + last.word + " checks bits " + last.pos.join(", ") : "") });
      bs.forEach(function (v, i) {
        var x = 6 + i * 12.8, mark = last && last.pos.indexOf(i) !== -1;
        S.el("rect", { x: x, y: 8, width: 11, height: 22, rx: 2, "class": "mech-bit" + (v ? " on" : "") + (mark ? " probe" : ""), "data-bit": v }, svg);
        if (i % 4 === 0) S.el("text", { x: x, y: 44, "class": "mech-small" }, svg).textContent = String(i);
      });
      b.appendChild(h("div.git-scroll", null, svg));
      var verdict = !last ? "Add or check a name." : !last.hit ? "“" + last.word + "”: definitely not in the set (bit " + last.pos.filter(function (i) { return !bs[i]; })[0] + " is 0). No database lookup needed."
        : last.real ? "“" + last.word + "”: probably in the set, and it really was added. Confirm with the database."
        : "“" + last.word + "”: probably in the set, but it was never added: a false positive. Its 3 bits were all set by other names.";
      b.appendChild(h("div.readout", { "data-bf": "result" }, h("p", { "data-bf": "verdict" }, verdict),
        h("p", null, s.added.length + " names in 32 bits: estimated false positive rate ", h("strong", null, Math.round(App.bloomFpRate(s.added.length) * 100) + "%"), ". Added: " + s.added.join(", ") + ".")));
      b.appendChild(learn("bloom-filter"));
    }
    function say(kind) { var t = test(s.last); App.announce(kind === "add" ? t.word + " added; bits " + t.pos.join(", ") + " set." : t.word + ": " + (!t.hit ? "definitely not in the set." : t.real ? "probably in the set, correctly." : "probably in the set, a false positive.")); }
    draw(box);
  };

  // 6. Leader election ----------------------------------------------------------------------
  /** Five servers S1–S5. split puts S1, S2 on one side and S3–S5 on the other. A side with a majority (3) elects
      the lowest-numbered running server it holds if it lacks a leader (illustrative; in Raft it is whoever times out first). */
  App.raftStep = function (st, action) {
    var n = { down: st.down.slice(), split: st.split, leader: st.leader, term: st.term, stale: null };
    if (action === "stop-leader" && n.leader && n.down.indexOf(n.leader) === -1) n.down.push(n.leader);
    if (action === "stop-follower") { for (var i = 5; i >= 1; i--) if (i !== n.leader && n.down.indexOf(i) === -1) { n.down.push(i); break; } }
    if (action === "split") n.split = !n.split;
    if (action === "restart") { n.down = []; n.split = false; }
    var groups = n.split ? [[1, 2], [3, 4, 5]] : [[1, 2, 3, 4, 5]];
    var up = function (g) { return g.filter(function (x) { return n.down.indexOf(x) === -1; }); };
    var major = groups.filter(function (g) { return up(g).length >= 3; })[0] || null;
    if (!major) { if (n.leader && n.down.indexOf(n.leader) === -1) n.stale = n.leader; n.leader = null; }
    else if (!n.leader || up(major).indexOf(n.leader) === -1) {
      if (n.leader && n.down.indexOf(n.leader) === -1) n.stale = n.leader;   // cut off on the minority side
      n.leader = up(major)[0]; n.term++;
    }
    n.majority = major ? up(major) : [];
    n.canWrite = !!(major && n.leader);
    return n;
  };
  W["leader-election-sim"] = function (box) {
    var s = ws("leader-election-sim"); if (!s.st) s.st = App.raftStep({ down: [], split: false, leader: 1, term: 1 }, "none");
    function draw(b) {
      var st = s.st;
      b.appendChild(h("div.rs-controls", { role: "group", "aria-label": "Cluster actions" },
        h("button.btn.small", { type: "button", "data-focus-key": "le:stop-leader", disabled: st.leader ? null : true, onclick: function () { act("stop-leader"); } }, "Stop the leader"),
        h("button.btn.small", { type: "button", "data-focus-key": "le:stop-follower", disabled: st.down.length >= 4 ? true : null, onclick: function () { act("stop-follower"); } }, "Stop a follower"),
        h("button.btn.small", { type: "button", "aria-pressed": st.split ? "true" : "false", "data-focus-key": "le:split", onclick: function () { act("split"); } }, st.split ? "Heal the network" : "Split the network (2 | 3)"),
        h("button.btn.small", { type: "button", "data-focus-key": "le:restart", onclick: function () { act("restart"); } }, "Restart all")));
      var svg = S.el("svg", { viewBox: "0 0 420 120", "class": "mech-svg", role: "img", "aria-label": describe(st) });
      for (var i = 1; i <= 5; i++) {
        var x = 18 + (i - 1) * 78 + (st.split && i >= 3 ? 24 : 0), down = st.down.indexOf(i) !== -1, lead = st.leader === i, stale = st.stale === i;
        S.el("circle", { cx: x + 20, cy: 50, r: 24, "class": "mech-node" + (down ? " down" : lead ? " leader" : stale ? " stale" : st.majority.indexOf(i) !== -1 ? " voter" : " minority"), "data-server": i }, svg);
        S.el("text", { x: x + 20, y: 55, "text-anchor": "middle", "class": "mech-label" }, svg).textContent = "S" + i;
        S.el("text", { x: x + 20, y: 92, "text-anchor": "middle", "class": "mech-small" }, svg).textContent = down ? "stopped" : lead ? "👑 leader" : stale ? "old leader" : st.majority.indexOf(i) !== -1 ? "follower" : "no quorum";
      }
      if (st.split) S.el("line", { x1: 186, y1: 10, x2: 186, y2: 110, "class": "mech-cut" }, svg);
      b.appendChild(h("div.git-scroll", null, svg));
      b.appendChild(h("div.readout", { "data-le": "result" }, h("p", null, h("strong", null, "Term " + st.term + ". "), describe(st))));
      b.appendChild(learn("leader-election"));
    }
    function describe(st) {
      var txt = st.canWrite ? "S" + st.leader + " leads with " + st.majority.map(function (x) { return "S" + x; }).join(", ") + " (" + st.majority.length + " of 5): writes are accepted."
        : "No side has 3 of 5 servers, so no leader can be elected and every write fails until enough servers return.";
      if (st.stale) txt += " S" + st.stale + " was cut off: it cannot reach a majority, so its writes fail instead of creating a second history.";
      return txt;
    }
    function act(a) { s.st = App.raftStep(s.st, a); var bx = box; redraw(bx, draw); App.announce("Term " + s.st.term + ". " + describe(s.st)); }
    draw(box);
  };

  // 7. Backpressure -------------------------------------------------------------------------
  App.backpressureSim = function (o) {
    var q = 0, shed = 0, series = [], BOUND = 500;
    for (var t = 1; t <= 60; t++) {
      q += o.prod; q -= Math.min(q, o.cons);
      if (o.bounded && q > BOUND) { shed += q - BOUND; q = BOUND; }
      series.push(q);
    }
    return { series: series, depth: q, wait: q / o.cons, shed: shed, bound: BOUND };
  };
  W["backpressure-sim"] = function (box) {
    var s = ws("backpressure-sim"); if (!s.prod) { s.prod = 150; s.bounded = false; }
    var CONS = 100;
    function draw(b) {
      var r = App.backpressureSim({ prod: s.prod, cons: CONS, bounded: s.bounded });
      b.appendChild(h("div.ft-row", null, h("label", { "for": "bp-prod" }, "Producers send "),
        h("input", { type: "range", id: "bp-prod", min: 50, max: 300, step: 10, value: s.prod, "data-focus-key": "bp:prod", "aria-valuetext": s.prod + " messages per second",
          onchange: function (e) { s.prod = +e.target.value; redraw(b, draw); say(); } }), h("strong", null, " " + s.prod + "/s")));
      b.appendChild(h("p.muted", null, "Consumers handle " + CONS + " messages per second."));
      b.appendChild(seg("Queue", [["unbounded", "Unbounded queue"], ["bounded", "Bounded at 500, reject the rest (429)"]], s.bounded ? "bounded" : "unbounded", "bp", function (k) { s.bounded = k === "bounded"; redraw(b, draw); say(); }));
      var max = Math.max(600, Math.max.apply(null, r.series)), svg = S.el("svg", { viewBox: "0 0 420 130", "class": "mech-svg", role: "img",
        "aria-label": "Queue depth over 60 seconds ends at " + fmt(r.depth) + " messages; the newest waits " + r.wait.toFixed(1) + " seconds" });
      var pts = r.series.map(function (v, i) { return (10 + i * 6.7).toFixed(1) + "," + (110 - v / max * 100).toFixed(1); }).join(" ");
      S.el("polyline", { points: "10,110 " + pts, "class": "mech-line" }, svg);
      if (s.bounded) { var by = 110 - r.bound / max * 100; S.el("line", { x1: 10, y1: by, x2: 410, y2: by, "class": "mech-capline" }, svg); S.el("text", { x: 300, y: by - 4, "class": "mech-small" }, svg).textContent = "bound: 500"; }
      S.el("text", { x: 10, y: 126, "class": "mech-small" }, svg).textContent = "0 s";
      S.el("text", { x: 385, y: 126, "class": "mech-small" }, svg).textContent = "60 s";
      S.el("text", { x: 14, y: 14, "class": "mech-small" }, svg).textContent = "queue depth (max " + fmt(max) + ")";
      b.appendChild(h("div.git-scroll", null, svg));
      b.appendChild(h("div.readout", { "data-bp": "result" },
        h("p", null, "After 60 s: ", h("strong", null, fmt(r.depth) + " messages waiting"), ", so a new message waits about ", h("strong", null, r.wait.toFixed(1) + " s"), ". ",
          r.shed ? fmt(r.shed) + " messages were rejected with 429 so producers back off." : ""),
        h("p", null, s.prod <= CONS ? "Consumers keep up, so the queue stays empty either way." : s.bounded ? "The bound keeps waiting time under " + (r.bound / CONS) + " s: some work is refused early instead of all work arriving too late."
          : "The queue grows by " + (s.prod - CONS) + " messages every second with no limit: waiting time keeps rising until messages are useless or retention deletes them.")));
      b.appendChild(learn("backpressure"));
    }
    function say() { var r = App.backpressureSim({ prod: s.prod, cons: CONS, bounded: s.bounded }); App.announce("After 60 seconds, " + Math.round(r.depth) + " messages waiting, about " + r.wait.toFixed(1) + " seconds each" + (r.shed ? "; " + Math.round(r.shed) + " rejected." : ".")); }
    draw(box);
  };
})(window);
