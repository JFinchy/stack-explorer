/* System design widgets: consistent hashing ring, token bucket, fan-out, idempotency. */
(function (root) {
  "use strict";
  var App = root.App, h = App.h, S = root.SVGH, W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function rerender() { App.emit({ type: "widget" }); }
  function fnv(str) { var x = 0x811c9dc5; for (var i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
    // murmur3 finalizer: spreads similar inputs around the whole ring
    x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
    return x >>> 0; }
  var COLORS = ["#38bdf8", "#a78bfa", "#3ddc97", "#fbbf24", "#f472b6", "#fb923c", "#2dd4bf", "#f87171"];

  // ---------- consistent hashing ----------
  function ringOwner(keyH, servers) {
    var best = null;
    servers.forEach(function (s) { if (s.h >= keyH && (!best || s.h < best.h)) best = s; });
    if (!best) servers.forEach(function (s) { if (!best || s.h < best.h) best = s; });
    return best.name;
  }
  App.hashRing = function (n) {
    var servers = []; for (var i = 0; i < n; i++) servers.push({ name: "S" + (i + 1), h: fnv("server-171-" + (i + 1)) });
    var keys = []; for (var k = 0; k < 24; k++) keys.push({ name: "key" + k, h: fnv("user:" + k) });
    return { servers: servers, keys: keys.map(function (kk) { return { name: kk.name, h: kk.h, ring: ringOwner(kk.h, servers), mod: "S" + ((kk.h % n) + 1) }; }) };
  };
  W["hash-ring"] = function (box) {
    var s = ws("hash-ring");
    if (!s.n) { s.n = 4; s.prev = null; }
    var cur = App.hashRing(s.n), prev = s.prev ? App.hashRing(s.prev) : null;
    var movedRing = 0, movedMod = 0;
    if (prev) cur.keys.forEach(function (k, i) { if (k.ring !== prev.keys[i].ring) movedRing++; if (k.mod !== prev.keys[i].mod) movedMod++; });
    var R = 110, cx = 140, cy = 140, MAX = 4294967296;
    var svg = S.el("svg", { viewBox: "0 0 280 280", width: 280, role: "img", "aria-label": "Hash ring with " + s.n + " servers and 24 keys" });
    S.el("circle", { cx: cx, cy: cy, r: R, fill: "none", stroke: "#3d4f86", "stroke-width": 2 }, svg);
    function pos(hv, r) { var a = (hv / MAX) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; }
    var colorOf = {}; cur.servers.forEach(function (sv, i) { colorOf[sv.name] = COLORS[i % COLORS.length]; });
    cur.keys.forEach(function (k, i) {
      var p = pos(k.h, R - 14);
      var moved = prev && k.ring !== prev.keys[i].ring;
      S.el("circle", { cx: p[0], cy: p[1], r: moved ? 6 : 4, fill: colorOf[k.ring], stroke: moved ? "#fff" : "none", "stroke-width": 2 }, svg);
    });
    cur.servers.forEach(function (sv) {
      var p = pos(sv.h, R), lp = pos(sv.h, R + 18);
      S.el("rect", { x: p[0] - 7, y: p[1] - 7, width: 14, height: 14, rx: 3, fill: colorOf[sv.name], stroke: "#0b1020", "stroke-width": 2 }, svg);
      S.el("text", { x: lp[0] - 8, y: lp[1] + 4, fill: "#e8ecf8", "font-size": 11, text: sv.name }, svg);
    });
    box.appendChild(svg);
    box.appendChild(h("div.widget-controls", null,
      h("button.btn.small", { type: "button", "data-focus-key": "ring-add", disabled: s.n >= 8 ? true : null, onclick: function () { s.prev = s.n; s.n++; rerender(); App.announce("Added a server. " + summary()); } }, "+ Add server"),
      h("button.btn.small", { type: "button", "data-focus-key": "ring-remove", disabled: s.n <= 2 ? true : null, onclick: function () { s.prev = s.n; s.n--; rerender(); App.announce("Removed a server. " + summary()); } }, "− Remove server"),
      h("span.muted", null, s.n + " servers, 24 keys")));
    function summary() {
      var c = App.hashRing(s.n), p = App.hashRing(s.prev), r = 0, m = 0;
      c.keys.forEach(function (k, i) { if (k.ring !== p.keys[i].ring) r++; if (k.mod !== p.keys[i].mod) m++; });
      return "Consistent hashing moved " + r + " of 24 keys; modulo hashing would move " + m + ".";
    }
    box.appendChild(h("p.readout", { "data-ring": "result" }, prev
      ? h("span", null, h("span.big", null, movedRing + " / 24"), " keys moved on the ring (white outline) vs ", h("strong", { style: { color: "var(--err)" } }, movedMod + " / 24"), " with hash % N")
      : "Each key belongs to the first server clockwise from it. Add or remove a server and compare."));
    box.appendChild(h("p.widget-intro", null, "Real systems give each server many virtual points on the ring so keys spread evenly."));
  };

  // ---------- token bucket ----------
  App.tokenBucket = function (capacity, refillPerSec, arrivals) {
    var tokens = capacity, last = 0;
    return arrivals.map(function (t) {
      tokens = Math.min(capacity, tokens + (t - last) * refillPerSec); last = t;
      if (tokens >= 1) { tokens -= 1; return { t: t, ok: true, left: tokens }; }
      return { t: t, ok: false, left: tokens };
    });
  };
  var ARRIVALS = (function () { var a = []; for (var i = 0; i < 8; i++) a.push(i * 0.05); for (var j = 1; j <= 14; j++) a.push(0.4 + j * 0.25); return a; })();
  W["token-bucket"] = function (box) {
    var s = ws("token-bucket");
    if (!s.cap) s.cap = 5;
    var rate = 2, res = App.tokenBucket(s.cap, rate, ARRIVALS);
    var rejected = res.filter(function (r) { return !r.ok; }).length;
    var grid = h("div", { role: "img", "aria-label": res.length + " requests: " + (res.length - rejected) + " allowed, " + rejected + " rejected with 429", style: { display: "flex", flexWrap: "wrap", gap: "4px", margin: "8px 0" } });
    var dots = res.map(function (r, i) {
      var cell = h("span", { title: "t=" + r.t.toFixed(2) + " s, tokens left " + r.left.toFixed(1),
        style: { width: "40px", textAlign: "center", padding: "4px 0", borderRadius: "6px", font: "600 11px var(--mono)",
          color: "#0b1020", background: r.ok ? "var(--ok)" : "var(--err)", opacity: App.reducedMotion() ? 1 : 0, transition: "opacity .2s",
          outline: i < 8 ? "2px solid rgba(255,255,255,.35)" : "none" } }, r.ok ? "200" : "429");
      grid.appendChild(cell);
      return { setAttribute: function (k, v) { cell.style.opacity = v; } };
    });
    var svg = h("div", null, grid, h("p.widget-intro", null, "Outlined: a burst of 8 requests at once. Then 1 request every 0.25 s while the bucket refills at " + rate + " tokens per second."));
    box.appendChild(h("label", { "for": "tb-burst" }, "Bucket size (burst): ", h("strong", null, String(s.cap))));
    box.appendChild(h("input", { type: "range", id: "tb-burst", min: 1, max: 10, value: s.cap, "data-focus-key": "tb-burst", "aria-valuetext": s.cap + " tokens",
      onchange: function (e) { s.cap = +e.target.value; rerender(); App.announce("Bucket size " + s.cap + ": " + App.tokenBucket(s.cap, rate, ARRIVALS).filter(function (r) { return !r.ok; }).length + " requests get 429."); } }));
    box.appendChild(svg);
    box.appendChild(h("p.readout", { "data-tb": "result" }, h("span.big", null, (res.length - rejected) + " × 200"), "  ", h("strong", { style: { color: "var(--err)" } }, rejected + " × 429 Too Many Requests"), " — a bigger bucket absorbs bursts; the refill rate caps the long-run average."));
    if (!App.reducedMotion()) {
      var t = App.widgetTimers("token-bucket");
      dots.forEach(function (g, i) { t.push(setTimeout(function () { g.setAttribute("opacity", 1); }, 80 + res[i].t * 600)); });
    }
  };

  // ---------- fan-out ----------
  W["fan-out"] = function (box) {
    var s = ws("fan-out");
    if (!s.mode) s.mode = "write";
    var celeb = !!s.celeb, followers = celeb ? 10000000 : 6;
    var fmt = function (n) { return n.toLocaleString("en-US"); };
    var Wd = 360, H = 170;
    var svg = S.el("svg", { viewBox: "0 0 " + Wd + " " + H, role: "img", "aria-label": s.mode === "write" ? "Fan-out on write: the post is copied into each follower's feed" : "Fan-out on read: each feed pulls posts when opened" });
    S.el("rect", { x: 6, y: 65, width: 104, height: 40, rx: 8, fill: "#151d38", stroke: "#38bdf8" }, svg);
    S.el("text", { x: 14, y: 90, fill: "#e8ecf8", "font-size": 13, text: celeb ? "⭐ Celebrity" : "👤 Author" }, svg);
    var feeds = [];
    for (var i = 0; i < 6; i++) {
      var y = 10 + i * 26;
      S.el("rect", { x: 196, y: y, width: 160, height: 22, rx: 5, fill: "#151d38", stroke: "#3d4f86" }, svg);
      S.el("text", { x: 204, y: y + 16, fill: "#c3cbe4", "font-size": 13, text: celeb && i === 5 ? "… +9,999,994 more" : "Follower " + (i + 1) + " feed" }, svg);
      var write = s.mode === "write";
      var line = S.el("line", { x1: write ? 110 : 196, y1: write ? 85 : y + 11, x2: write ? 196 : 110, y2: write ? y + 11 : 85, stroke: write ? "#a78bfa" : "#38bdf8", "stroke-width": 2, "stroke-dasharray": write ? "0" : "5 4", opacity: App.reducedMotion() ? 0.9 : 0 }, svg);
      feeds.push(line);
    }
    var cost = s.mode === "write"
      ? "Each post costs " + fmt(followers) + " feed writes; reading a feed is one cheap lookup."
      : "Each post is one write; every feed open reads from everyone you follow and merges (say 300 reads per open).";
    box.appendChild(h("div.widget-controls", null,
      h("div.seg", { role: "group", "aria-label": "Fan-out strategy" },
        h("button", { type: "button", "aria-pressed": s.mode === "write" ? "true" : "false", "data-focus-key": "fo-write", onclick: function () { s.mode = "write"; rerender(); } }, "Fan-out on write"),
        h("button", { type: "button", "aria-pressed": s.mode === "read" ? "true" : "false", "data-focus-key": "fo-read", onclick: function () { s.mode = "read"; rerender(); } }, "Fan-out on read")),
      h("button.btn.small", { type: "button", "aria-pressed": celeb ? "true" : "false", "data-focus-key": "fo-celeb", onclick: function () { s.celeb = !celeb; rerender(); App.announce(s.celeb ? "Celebrity with 10 million followers." : "Normal author with 6 followers."); } }, celeb ? "⭐ Celebrity: on" : "⭐ Celebrity: off")));
    box.appendChild(svg);
    box.appendChild(h("p.readout", { "data-fo": "result" }, cost));
    box.appendChild(h("p.widget-intro", null, celeb && s.mode === "write"
      ? "10 million writes for one post is why pure fan-out on write breaks. Hybrid: push posts from normal accounts at write time, and pull celebrity posts at read time and merge them in."
      : "Hybrids exist because neither extreme works for everyone: write fan-out makes reads fast, read fan-out makes celebrity posts cheap."));
    if (!App.reducedMotion()) {
      var t = App.widgetTimers("fan-out");
      feeds.forEach(function (l, i) { t.push(setTimeout(function () { l.setAttribute("opacity", 0.9); }, 120 + i * 180)); });
    }
  };

  // ---------- idempotency ----------
  App.idempotencyRun = function (withKey) {
    var steps = [
      { t: "Client: POST /payments  amount=$20" + (withKey ? "  Idempotency-Key: 7f3c-EXAMPLE" : ""), k: "req" },
      { t: "Server: charges the card $20" + (withKey ? " and stores key → result" : ""), k: "ok" },
      { t: "Network drops the 201 response; the client times out", k: "err" },
      { t: "Client retries the same request" + (withKey ? " with the same key" : ""), k: "req" }
    ];
    if (withKey) steps.push({ t: "Server: key seen before → returns the stored 201 without charging again", k: "ok" });
    else steps.push({ t: "Server: looks like a new payment → charges $20 again", k: "err" });
    return { steps: steps, charges: withKey ? 1 : 2 };
  };
  W.idempotency = function (box) {
    var s = ws("idempotency");
    var withKey = s.withKey !== false;
    var run = App.idempotencyRun(withKey);
    box.appendChild(h("div.widget-controls", null,
      h("div.seg", { role: "group", "aria-label": "Idempotency key" },
        h("button", { type: "button", "aria-pressed": withKey ? "true" : "false", "data-focus-key": "idem-with", onclick: function () { s.withKey = true; rerender(); } }, "With key"),
        h("button", { type: "button", "aria-pressed": !withKey ? "true" : "false", "data-focus-key": "idem-without", onclick: function () { s.withKey = false; rerender(); } }, "Without key"))));
    var list = h("ol", { style: { fontFamily: "var(--mono)", fontSize: "12px", paddingLeft: "20px" } }, run.steps.map(function (st) {
      return h("li", { style: { color: st.k === "err" ? "var(--err)" : st.k === "ok" ? "var(--ok)" : "var(--k-request)", opacity: App.reducedMotion() ? 1 : 0, transition: "opacity .25s" } }, st.t);
    }));
    box.appendChild(list);
    box.appendChild(h("p.readout", { "data-idem": "result" }, h("span.big", { style: { color: run.charges === 1 ? "var(--ok)" : "var(--err)" } }, run.charges === 1 ? "1 charge ($20)" : "2 charges ($40)"),
      run.charges === 1 ? " — the retry is safe." : " — the customer paid twice."));
    if (!App.reducedMotion()) {
      var t = App.widgetTimers("idempotency");
      Array.prototype.forEach.call(list.children, function (li, i) { t.push(setTimeout(function () { li.style.opacity = 1; }, 100 + i * 450)); });
    }
  };
})(window);
