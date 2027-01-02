/* Widgets for the Computers tab: processor stepper, memory ladder, packet layers, distance vs bandwidth. */
(function (root) {
  "use strict";
  var App = root.App, h = App.h, L = App.lab, W = App.widgets;

  // ---------- the processor ----------
  var PROGRAM = ["LOAD A, [10]", "LOAD B, [11]", "ADD A, B", "STORE [12], A", "HALT"];
  /** State of the toy processor after n phases (fetch, decode, execute, fetch...). Pure. */
  App.cpuState = function (n) {
    var s = { pc: 0, ir: "", a: null, b: null, mem: { 10: 7, 11: 5, 12: 0 }, phase: "ready", say: "Everything is in memory: the program in boxes 0 to 4, the data in boxes 10 to 12. Press Step.", bus: "", active: [], done: false };
    for (var i = 0; i < n && !s.done; i++) {
      var phase = i % 3;
      s.active = []; s.bus = ""; s.dir = "";
      if (phase === 0) {
        s.ir = PROGRAM[s.pc]; s.phase = "fetch"; s.active = ["m" + s.pc, "ir"]; s.bus = "INSTRUCTION"; s.dir = "in";
        s.say = "Fetch: read box " + s.pc + " from memory. The counter moves on to the next box.";
        s.pc++;
      } else if (phase === 1) {
        s.phase = "decode"; s.active = ["ir"];
        s.say = "Decode: work out what \u201c" + s.ir + "\u201d asks for.";
      } else {
        s.phase = "execute";
        if (s.ir === PROGRAM[0]) { s.a = s.mem[10]; s.active = ["m10", "a"]; s.bus = "VALUE 7"; s.dir = "in"; s.say = "Execute: copy the 7 from box 10 into register A."; }
        else if (s.ir === PROGRAM[1]) { s.b = s.mem[11]; s.active = ["m11", "b"]; s.bus = "VALUE 5"; s.dir = "in"; s.say = "Execute: copy the 5 from box 11 into register B."; }
        else if (s.ir === PROGRAM[2]) { s.a += s.b; s.active = ["a", "b", "alu"]; s.say = "Execute: the arithmetic unit adds 7 and 5 and puts 12 in register A. Memory was not needed, so this is the fast kind of step."; }
        else if (s.ir === PROGRAM[3]) { s.mem[12] = s.a; s.active = ["a", "m12"]; s.bus = "VALUE 12"; s.dir = "out"; s.say = "Execute: copy register A out to box 12. The answer is now in memory."; }
        else { s.done = true; s.say = "Done. Five instructions, 15 small phases. A real processor overlaps these phases and finishes billions of instructions a second."; }
      }
    }
    return s;
  };

  function cell(svg, S, x, y, w, ht, label, value, on) {
    S.el("rect", { x: x, y: y, width: w, height: ht, rx: 4, "class": "lab-cell" + (on ? " on" : "") }, svg);
    S.el("text", { x: x + 8, y: y + ht / 2 + 3, "class": "dd-sub" }, svg).textContent = label;
    S.el("text", { x: x + w - 8, y: y + ht / 2 + 4, "text-anchor": "end", "class": "lab-val" }, svg).textContent = value;
  }
  function zone(svg, S, x, y, w, ht, label) {
    S.el("rect", { x: x, y: y, width: w, height: ht, rx: 8, "class": "dd-zone" }, svg);
    S.el("text", { x: x + 12, y: y + 16, "class": "dd-zone-label" }, svg).textContent = label;
  }
  function tag(svg, S, cx, y, text, cls) {
    var w = text.length * 5.6 + 12;
    S.el("rect", { x: cx - w / 2, y: y, width: w, height: 14, rx: 2, "class": "dd-lbl-mask" }, svg);
    S.el("text", { x: cx, y: y + 10, "text-anchor": "middle", "class": "dd-lbl-text " + (cls || "") }, svg).textContent = text;
  }

  W["cpu-cycle"] = function (box) {
    var s = L.ws("cpu-cycle");
    s.n = s.n || 0;
    var out = h("div", { "data-cpu": "result" });
    function go(n) { s.n = n; paint(); App.announce(App.cpuState(n).say); }
    var step = h("button.btn.small.primary", { type: "button", "data-focus-key": "cpu:step", onclick: function () { go(App.cpuState(s.n).done ? 0 : s.n + 1); } }, "Step");
    box.appendChild(h("div.btn-row", null, step,
      h("button.btn.small", { type: "button", "data-focus-key": "cpu:back", onclick: function () { go(Math.max(0, s.n - 1)); } }, "Back"),
      h("button.btn.small.ghost", { type: "button", "data-focus-key": "cpu:reset", onclick: function () { go(0); } }, "Reset")));
    box.appendChild(out);
    box.appendChild(L.learn("pc-cpu"));
    function paint() {
      var c = App.cpuState(s.n), on = function (k) { return c.active.indexOf(k) !== -1; };
      step.textContent = c.done ? "Run it again" : "Step";
      out.innerHTML = "";
      out.setAttribute("data-step", String(s.n)); out.setAttribute("data-answer", String(c.mem[12]));
      out.appendChild(h("ol.phase-row", { "aria-label": "Phase" }, ["fetch", "decode", "execute"].map(function (p) {
        return h("li" + (c.phase === p ? ".on" : ""), { "aria-current": c.phase === p ? "step" : null }, p);
      })));
      var N = L.narrow();
      out.appendChild(L.fig("cpu-fig", N ? 344 : 640, N ? 312 : 292, "Toy processor and memory", c.say, function (svg, S, arrow) {
        if (N) {   // phone: the two halves side by side, the bus underneath
          zone(svg, S, 4, 12, 164, 244, "PROCESSOR"); zone(svg, S, 176, 12, 164, 244, "MEMORY");
          cell(svg, S, 12, 40, 148, 28, "next", String(c.pc), c.phase === "fetch");
          cell(svg, S, 12, 76, 148, 28, "", c.ir || "\u2013", on("ir"));
          cell(svg, S, 12, 124, 70, 32, "A", c.a === null ? "\u2013" : String(c.a), on("a"));
          cell(svg, S, 90, 124, 70, 32, "B", c.b === null ? "\u2013" : String(c.b), on("b"));
          ["M 47,156 V 192", "M 125,156 V 192"].forEach(function (d) { S.el("path", { d: d, "class": on("alu") ? "dd-edge-accent" : "dd-edge", "marker-end": arrow(on("alu") ? "accent" : "muted") }, svg); });
          cell(svg, S, 12, 192, 148, 36, "adder", on("alu") ? "7 + 5 = 12" : "idle", on("alu"));
          PROGRAM.forEach(function (p, i) { cell(svg, S, 184, 40 + i * 24, 148, 22, String(i), p, on("m" + i)); });
          [10, 11, 12].forEach(function (a, i) { cell(svg, S, 184, 176 + i * 24, 148, 22, String(a), String(c.mem[a]), on("m" + a)); });
          S.el("path", { d: c.dir === "out" ? "M 86,256 V 284 H 258 V 260" : "M 258,256 V 284 H 86 V 260", "class": c.bus ? "dd-edge-accent" : "dd-edge-async", "marker-end": c.bus ? arrow("accent") : null }, svg);
          tag(svg, S, 172, 277, c.bus || "NOTHING MOVING", c.bus ? "accent" : "");
          return;
        }
        zone(svg, S, 16, 16, 232, 248, "PROCESSOR");
        zone(svg, S, 392, 16, 232, 248, "MEMORY");
        cell(svg, S, 32, 44, 200, 28, "next box", String(c.pc), c.phase === "fetch");
        cell(svg, S, 32, 80, 200, 28, "instruction", c.ir || "\u2013", on("ir"));
        cell(svg, S, 32, 128, 92, 32, "A", c.a === null ? "\u2013" : String(c.a), on("a"));
        cell(svg, S, 140, 128, 92, 32, "B", c.b === null ? "\u2013" : String(c.b), on("b"));
        ["M 78,160 V 196", "M 186,160 V 196"].forEach(function (d) { S.el("path", { d: d, "class": on("alu") ? "dd-edge-accent" : "dd-edge", "marker-end": arrow(on("alu") ? "accent" : "muted") }, svg); });
        cell(svg, S, 32, 196, 200, 36, "arithmetic unit", on("alu") ? "7 + 5 = 12" : "idle", on("alu"));
        PROGRAM.forEach(function (p, i) { cell(svg, S, 408, 44 + i * 24, 200, 22, String(i), p, on("m" + i)); });
        [10, 11, 12].forEach(function (a, i) { cell(svg, S, 408, 180 + i * 24, 200, 22, String(a), String(c.mem[a]), on("m" + a)); });
        // one bus between the two, lit only when something travels
        var d = c.dir === "out" ? "M 248,140 H 386" : "M 392,140 H 254";
        S.el("path", { d: d, "class": c.bus ? "dd-edge-accent" : "dd-edge-async", "marker-end": c.bus ? arrow("accent") : null }, svg);
        tag(svg, S, 320, 116, c.bus || "NOTHING MOVING", c.bus ? "accent" : "");
      }));
      out.appendChild(h("p.readout.lab-say", null, c.say));
    }
    paint();
  };

  // ---------- memory ladder ----------
  // Typical, rounded figures; they vary by machine.
  var PLACES = [["Register, in the core", 0.3], ["L1 cache", 1], ["L2 cache", 4], ["L3 cache", 20], ["Memory (RAM)", 100], ["SSD", 80000], ["Hard disk", 8e6], ["A server across an ocean", 75e6]];
  App.realTime = function (ns) { return ns < 1000 ? ns + " ns" : ns < 1e6 ? ns / 1000 + " \u00b5s" : ns / 1e6 + " ms"; };
  /** 1 nanosecond becomes 1 second. */
  App.humanTime = function (ns) {
    var u = [[31536000, "year"], [2592000, "month"], [86400, "day"], [3600, "hour"], [60, "minute"]];
    for (var i = 0; i < u.length; i++) if (ns >= u[i][0]) { var v = Math.round(ns / u[i][0] * 10) / 10; if (v >= 10) v = Math.round(v); return v + " " + u[i][1] + (v === 1 ? "" : "s"); }
    return ns + " second" + (ns === 1 ? "" : "s");
  };
  W["memory-ladder"] = function (box) {
    var s = L.ws("memory-ladder");
    s.mode = s.mode || "real";
    var out = h("div");
    box.appendChild(L.choose("Show", "ladder", [["real", "Real time"], ["human", "Human time"]], function () { return s.mode; }, function (v) { s.mode = v; paint(); }));
    box.appendChild(out);
    box.appendChild(L.learn("pc-cache"));
    function paint() {
      out.innerHTML = "";
      var lo = Math.log10(0.1), hi = Math.log10(75e6);
      out.appendChild(h("dl.bar-list", { "data-ladder": s.mode }, PLACES.map(function (p) {
        var t = s.mode === "human" ? App.humanTime(p[1]) : App.realTime(p[1]);
        return h("div", null, h("dt", null, p[0]), h("dd", null,
          h("span.bar-track", { "aria-hidden": "true" }, h("span", { style: { width: (Math.log10(p[1]) - lo) / (hi - lo) * 100 + "%" } })), h("strong", null, t)));
      })));
      out.appendChild(h("p.muted", null, s.mode === "human"
        ? "If the nearest cache took a second, memory would take nearly two minutes and the SSD most of a day. That is why everything is copied closer before it is used."
        : "Each gap between bars is a multiplication: every extra tenth of the full width means roughly eight times slower. Drawn to true scale, the top five bars would be invisible."));
    }
    paint();
  };

  // ---------- packet layers ----------
  var PARTS = [
    { id: "link", w: 92, name: "Wi-Fi / Ethernet", size: "14 bytes", says: "From this box to the next box: two MAC addresses" },
    { id: "ip", w: 92, name: "IP", size: "20 bytes", says: "From 192.168.1.23 to 203.0.113.80, and how many hops are left" },
    { id: "tcp", w: 92, name: "TCP", size: "20 bytes", says: "From port 51000 to port 443, and which piece of the data this is" },
    { id: "tls", w: 84, name: "TLS", size: "22 bytes", says: "A seal: what is inside is encrypted and has not been changed" },
    { id: "http", w: 184, name: "HTTP message", size: "up to ~1,438", says: "GET /cats, please. The only part you care about" },
    { id: "end", w: 64, name: "Check", size: "4 bytes", says: "A checksum: was anything damaged on the way?" }
  ];
  // r = reads, c = reads and changes, anything left out is passed along unopened
  var DEVICES = {
    you: ["Your computer", { link: "c", ip: "c", tcp: "c", tls: "c", http: "c", end: "c" }, "Writes every layer, from the inside out. Each one is the job of a different piece of software; the network card adds the outermost."],
    "switch": ["Switch", { link: "r", end: "r" }, "Reads only the outside label: which device on this local network gets it? It knows nothing about the internet."],
    router: ["Home router", { link: "c", ip: "c", tcp: "c", end: "c" }, "Throws away the outer label and writes a new one for the next box. It lowers the hop count and, because of NAT, puts in its own address and port."],
    backbone: ["Backbone router", { link: "c", ip: "c", end: "c" }, "Reads the destination address, lowers the hop count, writes a new outer label. It sends on millions of these a second and cannot read your message."],
    server: ["Server", { link: "r", ip: "r", tcp: "r", tls: "r", http: "r", end: "r" }, "Opens every layer, from the outside in. It is the only one besides you that can open the seal and read the message."]
  };
  App.packetView = function (device) { return PARTS.map(function (p) { return { id: p.id, does: DEVICES[device][1][p.id] || "" }; }); };
  W["packet-wrap"] = function (box) {
    var s = L.ws("packet-wrap");
    s.device = s.device || "you";
    var out = h("div", { "data-packet": "result" });
    box.appendChild(L.choose("Look at it as", "packet", Object.keys(DEVICES).map(function (k) { return [k, DEVICES[k][0]]; }), function () { return s.device; },
      function (v) { s.device = v; paint(); App.announce(DEVICES[v][0] + ": " + DEVICES[v][2]); }));
    box.appendChild(out);
    box.appendChild(L.learn("pc-netlayers"));
    function paint() {
      out.innerHTML = "";
      var dev = DEVICES[s.device], does = dev[1], word = { r: "READS", c: s.device === "you" ? "WRITES" : "REWRITES" };
      if (L.narrow()) {   // phone: one row per layer, outermost first
        out.appendChild(h("ol.pk-rows", null, PARTS.map(function (p) { var k = does[p.id] || ""; return h("li." + (k === "c" ? "changed" : k === "r" ? "read" : "sealed"), null, h("strong", null, p.name), h("span.muted", null, p.size), h("span.pk-do", null, word[k] || "NOT OPENED")); })));
      } else out.appendChild(L.fig("packet-fig", 656, 176, "A packet, as seen by: " + dev[0], dev[2], function (svg, S) {
        var x = 24;
        PARTS.forEach(function (p) {
          var k = does[p.id] || "";
          S.el("rect", { x: x, y: 24, width: p.w, height: 64, "class": "pk-part " + (k === "c" ? "changed" : k === "r" ? "read" : "sealed") }, svg);
          S.el("text", { x: x + p.w / 2, y: 50, "text-anchor": "middle", "class": "dd-name" + (k ? "" : " dim"), style: "font-size:" + (p.name.length > 12 ? 10 : 12) + "px" }, svg).textContent = p.name;
          S.el("text", { x: x + p.w / 2, y: 66, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = p.size;
          S.el("text", { x: x + p.w / 2, y: 82, "text-anchor": "middle", "class": "dd-lbl-text " + (k === "c" ? "accent" : k === "r" ? "link" : "") }, svg).textContent = word[k] || "NOT OPENED";
          x += p.w;
        });
        // what people call each nested part
        [[116, 568, "PACKET: WHAT CROSSES THE WORLD, UP TO 1,500 BYTES"], [24, 632, "FRAME: WHAT CROSSES ONE LINK, REWRAPPED AT EVERY ROUTER"]].forEach(function (b, i) {
          var y = 104 + i * 34;
          S.el("path", { d: "M " + b[0] + "," + (y - 4) + " V " + (y + 4) + " H " + b[1] + " V " + (y - 4), "class": "dd-edge" }, svg);
          tag(svg, S, (b[0] + b[1]) / 2, y + 8, b[2]);
        });
      }));
      out.appendChild(h("p.readout.lab-say", null, h("strong", null, dev[0] + ". "), dev[2]));
      out.appendChild(h("dl.pa-grid", null, PARTS.map(function (p) { return [h("dt", null, p.name), h("dd", null, p.says)]; })));
    }
    paint();
  };

  // ---------- distance or bandwidth ----------
  // Light in glass covers about 200 km per millisecond. 3 round trips: TCP, TLS 1.3, then the request itself.
  App.netTime = function (km, mbps, mb) { var rtt = 2 * km / 200; return { rtt: rtt, wait: 3 * rtt, pour: mb * 8 / mbps * 1000 }; };
  /** One side has to be at least three quarters of the time before it is the whole story. */
  App.netVerdict = function (r) { var w = r.wait / (r.wait + r.pour); return w >= 0.75 ? "wait" : w <= 0.25 ? "pour" : "both"; };
  W["distance-lab"] = function (box) {
    var s = L.ws("distance-lab");
    if (!s.km) { s.km = 5570; s.mbps = 100; s.mb = 0.1; }
    var out = h("div", { "data-distance": "result" });
    function pick(k) { return [function () { return s[k]; }, function (v) { s[k] = v; paint(); App.announce(out.querySelector(".lab-say").textContent); }]; }
    function row(label, k, opts) { var p = pick(k); box.appendChild(L.choose(label, "dist:" + k, opts, p[0], p[1])); }
    row("From London to", "km", [[50, "a nearby copy (50 km)"], [640, "Frankfurt"], [5570, "New York"], [17000, "Sydney"]]);
    row("Connection", "mbps", [[10, "10 Mbit/s"], [100, "100 Mbit/s"], [1000, "1,000 Mbit/s"]]);
    row("Fetching", "mb", [[0.1, "page text (0.1 MB)"], [3, "a photo (3 MB)"], [200, "an app (200 MB)"]]);
    box.appendChild(out);
    box.appendChild(L.learn("pc-bandwidth"));
    function ms(v) { return v < 1 ? v.toFixed(1) + " ms" : v < 1000 ? Math.round(v) + " ms" : (v / 1000).toFixed(1) + " s"; }
    function paint() {
      out.innerHTML = "";
      var r = App.netTime(s.km, s.mbps, s.mb), top = Math.max(r.wait, r.pour);
      out.setAttribute("data-wait", r.wait.toFixed(1)); out.setAttribute("data-pour", r.pour.toFixed(1));
      out.appendChild(h("dl.bar-list", null, [["Waiting: 3 round trips", r.wait, ""], ["Pouring: the data itself", r.pour, ".alt"]].map(function (b) {
        return h("div", null, h("dt", null, b[0]), h("dd", null, h("span.bar-track", { "aria-hidden": "true" }, h("span" + b[2], { style: { width: Math.max(0.5, b[1] / top * 100) + "%" } })), h("strong", null, ms(b[1]))));
      })));
      var v = App.netVerdict(r);
      out.setAttribute("data-verdict", v);
      out.appendChild(h("p.readout.lab-say", null, h("strong", null, { wait: "Mostly waiting. ", pour: "Mostly pouring. ", both: "Both matter. " }[v]), {
        wait: "A faster connection will hardly help. Moving the data closer, or making fewer trips, will.",
        pour: "A faster connection or a smaller file helps. Distance matters little here.",
        both: "Waiting is " + Math.round(r.wait / (r.wait + r.pour) * 100) + "% of the total. Moving the data closer and a faster connection would each help." }[v]));
      out.appendChild(h("p.muted", null, "Best case: a straight cable and an instant server. Real routes are longer, and TCP also needs a few trips to get up to full speed."));
    }
    paint();
  };
})(window);
