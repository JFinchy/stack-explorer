/* System design tab: question cards (7 sections each), building blocks, widgets. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h, SVGH = root.SVGH;
  var ORDER = ["q-url-shortener", "q-rate-limiter", "q-news-feed", "q-chat", "q-notifications", "q-file-upload", "q-video-streaming", "q-typeahead", "q-ride-hailing", "q-ticket-booking", "q-payments", "q-leaderboard"];

  function nodeBtn(id, extra) {
    var n = C.nodes[id];
    if (!n) return null;
    return h("button.btn.small", { type: "button", "data-node-link": id, onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); } }, (n.icon ? n.icon + " " : "") + App.nodeName(id) + (extra || ""));
  }

  App.loadStack = function (qid) {
    var q = C.questions[qid];
    if (!q) return;
    var st = App.state.stack;
    Object.keys(q.stack.picks).forEach(function (p) { st.picks[p] = q.stack.picks[p]; });
    (q.stack.on || []).forEach(function (t) { st.toggles[t] = true; });
    (q.stack.off || []).forEach(function (t) { st.toggles[t] = false; });
    App.state.scenario = "miss";
    var picks = Object.keys(q.stack.picks).map(function (p) { return C.pickers[p].label + ": " + App.nodeName(q.stack.picks[p]); });
    App.loadNotice = { qid: qid, text: "Loaded the “" + q.title.replace(/^Design an? /, "") + "” stack: " + picks.join(", ") + "." };
    App.emit({ type: "load-stack", question: qid });   // re-render first, then move focus, so focus is not lost
    App.switchTab("infra", { focus: "intro" });
    if (App.views.infra && !App.reducedMotion()) App.views.infra.start();
    App.announce("Loaded the stack for “" + q.title + "” into the Infrastructure tab. " + picks.join("; ") + ".");
  };

  // Monochrome 24x24 stroked icons (Tabler-style, currentColor) matching diagram-design/references/primitive-icons.md
  var SD_GLYPHS = {
    browser: '<path d="M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5z"/><path d="M7 20h10"/><path d="M9 16v4"/><path d="M15 16v4"/>',
    phone: '<path d="M7 4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V4z"/><path d="M11 5h2"/><path d="M12 18v.01"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M11.5 3a17 17 0 0 0 0 18M12.5 3a17 17 0 0 1 0 18"/>',
    shield: '<path d="M12 3a12 12 0 0 0 8.5 3A12 12 0 0 1 12 21 12 12 0 0 1 3.5 6 12 12 0 0 0 12 3z"/>',
    lb: '<path d="M12 4v16M4 12h16M7 7l10 10M17 7L7 17"/>',
    lambda: '<path d="M6 19l5.5-11M18 19L10.5 5H7"/>',
    server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    bolt: '<path d="M13 3L4 14h7l-1 7 9-11h-7l1-7z"/>',
    db: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6"/><path d="M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/>',
    stream: '<path d="M3 8c3-2 6 2 9 0s6 2 9 0M3 16c3-2 6 2 9 0s6 2 9 0"/>',
    queue: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 9h8M8 12h8M8 15h5"/>',
    dlq: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    bucket: '<path d="M5 7c0-1.66 3.13-3 7-3s7 1.34 7 3l-1.5 12c0 1.1-2.46 2-5.5 2s-5.5-.9-5.5-2L5 7z"/><path d="M5 7c0 1.66 3.13 3 7 3s7-1.34 7-3"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>',
    bell: '<path d="M10 5a2 2 0 1 1 4 0 7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    tree: '<circle cx="12" cy="5" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M12 7v4M6 16v-3h12v3"/>',
    pin: '<path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>',
    outbox: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 13h4l2 3h4l2-3h4M12 10V6m0 0l-2 2m2-2l2 2"/>',
    worker: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    gateway: '<path d="M4 12h5M15 12h5M9 7v10M15 7v10M9 9h6M9 15h6"/>',
    rank: '<path d="M4 19h16M6 19v-6h3v6M10.5 19V7h3v12M15 19v-9h3v9"/>',
    scan: '<path d="M4 7V5h2M18 5h2v2M4 17v2h2M18 19h2v-2M7 12h10"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="M4 17l5-5 4 4 3-3 5 4"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>',
    game: '<rect x="3" y="7" width="18" height="10" rx="4"/><path d="M7 12h4M9 10v4M15.5 11h.01M17.5 13h.01"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h4M8 15h2M12 15h4"/>',
    storefront: '<path d="M4 7l1-3h14l1 3M4 7v2a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0V7M5 11v9h14v-9"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/><circle cx="12" cy="16" r="1"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L19 4m-3 3l2 2m-4-1l2 2"/>',
    alert: '<path d="M12 3L2 20h20L12 3z"/><path d="M12 9v5m0 3h.01"/>',
    bot: '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3v4M9 12h.01M15 12h.01M9 16h6"/>',
    code: '<path d="M7 8l-4 4 4 4M17 8l4 4-4 4M14 4l-4 16"/>',
    cookie: '<path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5z"/><path d="M8.5 8.5h.01M11 15h.01M15.5 13.5h.01"/>',
    eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3m5 0h5"/>',
    pkg: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>'
  };

  function makeGlyph(key, x, y) {
    var d = SD_GLYPHS[key] || SD_GLYPHS.server;
    var g = SVGH.el("g", { transform: "translate(" + x + " " + y + ") scale(0.583)", "class": "sd-glyph", "aria-hidden": "true" });
    g.innerHTML = d;
    return g;
  }

  /** How long a step stays up during Play all: about 200 words a minute, plus a moment to look at the drawing. */
  App.readingTime = function (text) { return Math.max(3000, 1500 + text.split(/\s+/).length * 300); };

  var activeStop = null;
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && activeStop) activeStop();
  });
  // closing the card that holds the playing diagram stops it at once ("toggle" does not bubble, so listen on the way down)
  document.addEventListener("toggle", function (e) { if (activeStop && !e.target.open && e.target.contains(activeStop.wrap)) activeStop(); }, true);
  App.stopSD = function () { if (activeStop) activeStop(); };
  App.stopStepDiagrams = App.stopSD;

  // Architecture diagram: editorial diagram-design SVG with orthogonal r=8 connectors, zones, masked labels,
  // role-differentiated nodes, bottom legend strip, and stepped Previous / Next / Play playback.
  function createStepDiagram(q, d, opts) {
    opts = opts || {};
    var tabId = opts.tab || "system-design";
    var keyPrefix = opts.keyPrefix || "diag";
    var ws = App.state.widget, key = keyPrefix + ":" + q.id;
    var st = ws[key] = ws[key] || { flow: d.flows[0].id, step: 0 };
    var wrap = h("div.sd-diag", { "data-diagram": q.id });
    var timer = null, ui = {}, playing = false;
    function flowOf() { return d.flows.filter(function (f) { return f.id === st.flow; })[0] || d.flows[0]; }
    function label(id) { var n = d.nodes.filter(function (x) { return x.id === id; })[0]; return n ? n.label : id; }
    function say(i) { var f = flowOf(); App.announce("Step " + (i + 1) + " of " + f.steps.length + ": " + label(f.steps[i].from) + " to " + label(f.steps[i].to) + ". " + f.steps[i].text); }
    function stop() {
      playing = false;
      if (activeStop === stop) activeStop = null;
      if (timer) { clearTimeout(timer); timer = null; }
      if (ui.play) { ui.play.textContent = "▶ Play all"; ui.play.setAttribute("aria-pressed", "false"); }
    }
    function svgFor(flow) {
      var L = SE.diagramLayout(d, flow);
      var slug = q.id + "-" + flow.id;
      var titleId = "sd-title-" + slug, descId = "sd-desc-" + slug;
      var svg = SVGH.el("svg", {
        viewBox: "0 0 " + L.width + " " + L.height,
        "class": "sd-svg",
        role: "img",
        "aria-labelledby": titleId + " " + descId,
        style: "min-width:calc(" + L.width + "px * var(--diag-scale, 1))"
      });
      SVGH.el("title", { id: titleId }, svg).textContent = q.title + " — " + flow.label;
      SVGH.el("desc", { id: descId }, svg).textContent = d.summary || flow.label;

      var defs = SVGH.el("defs", null, svg);
      ["todo", "done", "cur"].forEach(function (k) {
        var m = SVGH.el("marker", { id: "sd-m-" + k + "-" + q.id, viewBox: "0 0 8 6", refX: 7, refY: 3, markerWidth: 8, markerHeight: 6, orient: "auto", "class": "sd-m-" + k }, defs);
        SVGH.el("polygon", { points: "0 0, 8 3, 0 6" }, m);
      });

      // 1. Background paper
      SVGH.el("rect", { width: "100%", height: "100%", "class": "sd-paper" }, svg);

      // 2. Flat zones (behind arrows & nodes)
      var gZones = SVGH.el("g", { "class": "sd-zones" }, svg);
      L.zones.forEach(function (z) {
        SVGH.el("rect", { x: z.x, y: z.y, width: z.w, height: z.h, rx: 8, "class": "sd-zone sd-zone-" + z.kind }, gZones);
        SVGH.el("rect", { x: z.mask.x, y: z.mask.y, width: z.mask.w, height: z.mask.h, rx: 2, "class": "sd-zone-mask" }, gZones);
        SVGH.el("text", { x: z.mask.x + z.mask.w / 2, y: z.mask.y + 9, "text-anchor": "middle", "class": "sd-zone-label" }, gZones).textContent = z.label;
      });

      // 3. Connectors & masked labels (drawn BEFORE nodes)
      var gEdges = SVGH.el("g", { "class": "sd-edges" }, svg);
      var edges = [];
      L.edges.forEach(function (e, i) {
        if (!e) return;
        var g = SVGH.el("g", { "class": "sd-edge todo" }, gEdges);
        var path = SVGH.el("path", { d: e.d, fill: "none", "class": "sd-edge-path kind-" + (e.kind || "default") }, g);
        var lg = SVGH.el("g", { "class": "sd-edge-lbl" }, g);
        SVGH.el("rect", { x: e.label.x, y: e.label.y, width: e.label.w, height: e.label.h, rx: 2, "class": "sd-lbl-mask" }, lg);
        SVGH.el("text", { x: e.label.x + e.label.w / 2, y: e.label.y + 12, "text-anchor": "middle", "class": "sd-lbl-text" }, lg).textContent = e.label.text;
        edges.push({ g: g, path: path, from: e.from, to: e.to });
      });

      // 4. Nodes (with opaque paper backing mask)
      var gNodes = SVGH.el("g", { "class": "sd-nodes" }, svg);
      var nodes = {};
      d.nodes.forEach(function (n) {
        var b = L.boxes[n.id], role = n.role || "backend";
        var hasModal = !!(n.node && C.nodes[n.node]);
        var attrs = { "class": "sd-node role-" + role + (hasModal ? " clickable" : "") };
        if (hasModal) {
          attrs.role = "button";
          attrs.tabindex = "0";
          attrs["data-svg-node"] = n.node;
          attrs["data-focus-key"] = "sd-svg:" + q.id + ":" + n.id;
          attrs["aria-label"] = "Explain " + n.label;
        }
        var g = SVGH.el("g", attrs, gNodes);
        SVGH.el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 6, "class": "sd-node-mask" }, g);
        SVGH.el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 6, "class": "sd-node-box" }, g);
        var tagStr = n.tag || "SVC";
        var tagW = Math.max(32, Math.ceil((tagStr.length * 6.2 + 10) / 4) * 4);
        SVGH.el("rect", { x: b.x + 8, y: b.y + 7, width: tagW, height: 14, rx: 2, "class": "sd-tag-box" }, g);
        SVGH.el("text", { x: b.x + 8 + tagW / 2, y: b.y + 17.5, "text-anchor": "middle", "class": "sd-tag-text" }, g).textContent = tagStr;
        g.appendChild(makeGlyph(n.glyph, b.x + b.w - 22, b.y + 6));
        SVGH.el("text", { x: b.cx, y: b.y + 41, "text-anchor": "middle", "class": "sd-node-name" }, g).textContent = n.label;
        if (n.sub) SVGH.el("text", { x: b.cx, y: b.y + 57, "text-anchor": "middle", "class": "sd-node-sub" }, g).textContent = n.sub;
        if (hasModal) {
          g.addEventListener("click", function () { App.Modal.open(n.node, { opener: g, layer: C.nodes[n.node].layer }); });
          g.addEventListener("keydown", function (ev) {
            if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); App.Modal.open(n.node, { opener: g, layer: C.nodes[n.node].layer }); }
          });
        }
        nodes[n.id] = g;
      });

      // 5. Horizontal bottom legend strip
      var ly = L.legendY;
      var gLeg = SVGH.el("g", { "class": "sd-legend", "aria-hidden": "true" }, svg);
      SVGH.el("line", { x1: 40, y1: ly, x2: L.width - 40, y2: ly, "class": "sd-legend-rule" }, gLeg);
      SVGH.el("text", { x: 40, y: ly + 24, "class": "sd-legend-head" }, gLeg).textContent = "LEGEND";
      var items = [
        { kind: "focal", text: "Focal component" },
        { kind: "store", text: "Store / queue" },
        { kind: "cur", text: "Current step" },
        { kind: "done", text: "Completed step" },
        { kind: "todo", text: "Pending / async" }
      ];
      var lx = 112;
      items.forEach(function (it) {
        if (it.kind === "focal" || it.kind === "store") {
          SVGH.el("rect", { x: lx, y: ly + 15, width: 18, height: 12, rx: 3, "class": "sd-leg-box role-" + it.kind }, gLeg);
        } else {
          SVGH.el("line", { x1: lx, y1: ly + 21, x2: lx + 20, y2: ly + 21, "class": "sd-leg-line " + it.kind }, gLeg);
        }
        SVGH.el("text", { x: lx + 26, y: ly + 24, "class": "sd-legend-text" }, gLeg).textContent = it.text;
        lx += 164;
      });

      return { svg: svg, edges: edges, nodes: nodes };
    }
    // On narrow screens the drawing is wider than its box: keep the current step on screen.
    function pan() {
      var box = ui.scroll;
      if (!box || box.scrollWidth <= box.clientWidth + 1) return;
      var s = flowOf().steps[st.step], from = ui.pic.nodes[s.from], to = ui.pic.nodes[s.to];
      if (!from || !to) return;
      var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      var origin = box.getBoundingClientRect().left + box.clientLeft - box.scrollLeft;
      var lo = Math.min(a.left, b.left), hi = Math.max(a.right, b.right), left;
      if (hi - lo <= box.clientWidth) left = (lo + hi) / 2 - origin - box.clientWidth / 2;
      // both ends do not fit: show the sender, with the arrow leading off towards the receiver
      else if (b.left >= a.left) left = a.left - origin - 8;
      else left = a.right - origin + 8 - box.clientWidth;
      box.scrollTo({ left: left, behavior: App.reducedMotion() || !App.state.motion ? "auto" : "smooth" });
    }
    function update(focusKey) {
      var f = flowOf(), n = f.steps.length, cur = Math.max(0, Math.min(st.step, n - 1));
      st.step = cur;
      ui.pic.edges.forEach(function (e, i) {
        var k = i === cur ? "cur" : i < cur ? "done" : "todo";
        e.g.setAttribute("class", "sd-edge " + k);
        e.path.setAttribute("marker-end", "url(#sd-m-" + k + "-" + q.id + ")");
      });
      // boxes this flow never visits step back, so the eye stays on the ones it does
      var used = {}; f.steps.forEach(function (s) { used[s.from] = used[s.to] = true; });
      Object.keys(ui.pic.nodes).forEach(function (id) {
        var g = ui.pic.nodes[id];
        var base = g.getAttribute("class").replace(/\s*\b(lit|unused)\b/g, "");
        var isLit = id === f.steps[cur].from || id === f.steps[cur].to;
        g.setAttribute("class", base + (isLit ? " lit" : "") + (used[id] ? "" : " unused"));
      });
      Array.prototype.forEach.call(ui.list.children, function (li, i) {
        li.className = i === cur ? "current" : "";
        if (i === cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      });
      ui.count.textContent = "Step " + (cur + 1) + " of " + n;
      var s = f.steps[cur];
      ui.now.innerHTML = "";
      ui.now.appendChild(h("span", null, h("span.sd-now-n", null, String(cur + 1)), h("strong", null, label(s.from) + " → " + label(s.to) + ": "), s.text));
      pan();
      ui.prev.disabled = cur === 0; ui.next.disabled = cur === n - 1;
      // a button that just became disabled cannot keep focus: hand it to its partner
      var want = focusKey && wrap.querySelector('[data-focus-key="' + focusKey + '"]');
      if (want && want.disabled) want = want === ui.next ? ui.prev : ui.next;
      if (want && !want.disabled) want.focus();
    }
    function build() {
      stop();
      var f = flowOf();
      ui.pic = svgFor(f);
      wrap.innerHTML = "";
      ui.prev = h("button.btn.small", { type: "button", "data-focus-key": keyPrefix + "-prev:" + q.id, onclick: function () { stop(); st.step--; update(keyPrefix + "-prev:" + q.id); say(st.step); } }, "◀ Previous");
      ui.next = h("button.btn.small", { type: "button", "data-focus-key": keyPrefix + "-next:" + q.id, onclick: function () { stop(); st.step++; update(keyPrefix + "-next:" + q.id); say(st.step); } }, "Next ▶");
      ui.count = h("span.sd-step-count", null, "");
      ui.play = App.reducedMotion() ? null : h("button.btn.small", { type: "button", "aria-pressed": "false", "data-focus-key": keyPrefix + "-play:" + q.id, onclick: function () { if (playing) stop(); else play(); } }, "▶ Play all");
      wrap.appendChild(h("div.sd-diag-bar", null,
        h("div.mini-tabs", { role: "group", "aria-label": "Flow to show" }, d.flows.map(function (fl) {
          return h("button", { type: "button", "aria-pressed": fl.id === f.id ? "true" : "false", "data-focus-key": keyPrefix + "-flow:" + q.id + ":" + fl.id,
            onclick: function () { st.flow = fl.id; st.step = 0; build(); update(keyPrefix + "-flow:" + q.id + ":" + fl.id); App.announce(fl.label + ", " + fl.steps.length + " steps."); } }, fl.label);
        })),
        h("div.sd-step-ctl", null, ui.prev, ui.count, ui.next, ui.play)));
      // the current step sits above the drawing so both fit on one screen; the list below repeats it for screen readers
      ui.now = h("p.sd-now", { "aria-hidden": "true" });
      wrap.appendChild(ui.now);
      ui.scroll = h("div.sd-svg-scroll", null, ui.pic.svg);
      wrap.appendChild(ui.scroll);
      // fires when the box first gets a size (hidden tab, closed card) and on rotation
      if (window.ResizeObserver) new ResizeObserver(pan).observe(ui.scroll);
      ui.list = h("ol.sd-steps", { "aria-label": f.label + ", steps" }, f.steps.map(function (s, i) {
        return h("li", { "data-step": i },
          h("button.linkish", { type: "button", "data-focus-key": keyPrefix + "-step:" + q.id + ":" + i, onclick: function () { stop(); st.step = i; update(keyPrefix + "-step:" + q.id + ":" + i); say(i); } },
            h("strong", null, label(s.from) + " → " + label(s.to) + ": "), s.text));
      }));
      wrap.appendChild(ui.list);
      var links = d.nodes.filter(function (n) { return n.node && C.nodes[n.node]; });
      if (links.length) wrap.appendChild(h("p.sd-node-links", null, "Explain a box: ", links.map(function (n) {
        var full = App.nodeName(n.node);
        return h("button.btn.small", { type: "button", "data-node-link": n.node, title: full, "aria-label": "Explain " + n.label + (n.label !== full ? ": " + full : ""),
          onclick: function (e) { App.Modal.open(n.node, { opener: e.currentTarget, layer: C.nodes[n.node].layer }); } }, (n.icon ? n.icon + " " : "") + n.label);
      })));
    }
    function play() {
      if (!ui.play) return;
      var f = flowOf();
      if (activeStop && activeStop !== stop) activeStop();
      stop();
      playing = true;
      activeStop = stop; stop.wrap = wrap;
      st.step = 0; update(null); say(0);
      ui.play.textContent = "■ Stop"; ui.play.setAttribute("aria-pressed", "true");
      function tick() {
        if (!playing || !document.body.contains(wrap) || (wrap.closest && wrap.closest("details:not([open])")) || App.state.tab !== tabId || st.step >= f.steps.length - 1) { stop(); return; }
        st.step++; update(null); say(st.step);
        if (st.step >= f.steps.length - 1) { stop(); return; }
        timer = setTimeout(tick, App.readingTime(f.steps[st.step].text));
      }
      if (f.steps.length > 1) timer = setTimeout(tick, App.readingTime(f.steps[0].text));
      else stop();
    }
    build(); update(null);
    return wrap;
  }
  App.createStepDiagram = createStepDiagram;
  function sdDiagram(q, d) { return createStepDiagram(q, d, { tab: "system-design", keyPrefix: "diag" }); }

  function questionCard(q) {
    var ws = App.state.widget;
    var picks = q.stack.picks;
    var det = h("details.q-card", { id: q.id, "data-question": q.id, open: ws["open:" + q.id] ? true : null },
      h("summary", { "data-focus-key": "q:" + q.id }, h("h3", null, q.title), h("p", null, q.prompt), h("span.q-hint", { "aria-hidden": "true" }, "Open the walkthrough")),
      h("div.q-body", null,
        h("div.q-listen", null, App.audioButton ? App.audioButton("sd-" + q.id.replace(/^q-/, ""), q.title) : null),
        C.diagrams[q.id] ? h("section.q-sec.wide.q-arch", { "data-qsec": "arch" }, h("h4", null, "Architecture, step by step"), sdDiagram(q, C.diagrams[q.id])) : null,
        h("section.q-sec", { "data-qsec": "1" }, h("h4", null, "1. Requirements"),
          h("strong", null, "Functional"), h("ul", null, q.requirements.functional.map(function (x) { return h("li", null, x); })),
          h("strong", null, "Non-functional"), h("ul", null, q.requirements.nonFunctional.map(function (x) { return h("li", null, x); }))),
        h("section.q-sec", { "data-qsec": "2" }, h("h4", null, "2. Back-of-envelope", h("span.sr-only", null, ", "), h("span.illus", null, "Illustrative")),
          h("ul", null, q.estimate.assumptions.map(function (x) { return h("li", null, x); })),
          q.estimate.formulas.map(function (f) { return h("p.formula", null, h("strong", null, f.label + ": "), f.expr + " → " + f.result); })),
        h("section.q-sec", { "data-qsec": "3" }, h("h4", null, "3. Recommended stack"),
          h("div.stack-chips", null,
            Object.keys(picks).filter(function (p) { return SE.matches(C, C.pickers[p].showWhen, { picks: Object.assign({}, App.state.stack.picks, picks), toggles: {} }); })
              .map(function (p) { return h("span", { title: C.pickers[p].label }, C.pickers[p].label + ": " + App.chipName(picks[p]).full); }),
            (q.stack.on || []).map(function (t) { return h("span", null, C.toggles[t].label + " on"); }),
            (q.stack.off || []).map(function (t) { return h("span", null, C.toggles[t].label + " off"); })),
          h("p", { style: { fontSize: "13.5px" } }, q.stack.why),
          h("button.btn.primary", { type: "button", "data-load": q.id, "data-focus-key": "load:" + q.id, onclick: function () { App.loadStack(q.id); } }, "Load this stack →")),
        h("section.q-sec", { "data-qsec": "4" }, h("h4", null, "4. Building blocks used"),
          h("ul", { style: { listStyle: "none", paddingLeft: 0 } }, q.blocks.map(function (b) { return h("li", { style: { marginBottom: "6px" } }, nodeBtn(b.id), " ", h("span", { style: { fontSize: "13.5px" } }, b.why)); }))),
        h("section.q-sec", { "data-qsec": "5" }, h("h4", null, "5. Key trade-offs"),
          q.tradeoffs.map(function (t) {
            return h("div.tradeoff", null, h("div.vs", null, t.a + " vs " + t.b),
              h("div", null, h("strong", null, "Pick " + t.a + ": "), t.pickA), h("div", null, h("strong", null, "Pick " + t.b + ": "), t.pickB));
          })),
        h("section.q-sec", { "data-qsec": "6" }, h("h4", null, "6. Where it breaks"),
          q.breaks.map(function (b) { return h("div.tradeoff", null, h("div.vs", null, "⚠ " + b.title), h("div", null, b.detail), h("div", null, h("strong", null, "Handle it: "), b.mitigation)); })),
        h("section.q-sec.wide", { "data-qsec": "7" }, h("h4", null, "7. Scaling ladder"),
          h("div.ladder", null, q.ladder.map(function (l) { return h("div", null, h("h5", null, "≈ " + l.users + " users"), h("ul", null, l.changes.map(function (c) { return h("li", null, c); }))); })))));
    det.addEventListener("toggle", function () { ws["open:" + q.id] = det.open; });
    return det;
  }

  App.renderSD = function (panel) {
    var blocks = Object.keys(C.nodes).filter(function (id) { return C.nodes[id].layer === "building-blocks" || C.nodes[id].alsoBlock; });
    var qs = ORDER.filter(function (id) { return C.questions[id]; }).concat(Object.keys(C.questions).filter(function (id) { return ORDER.indexOf(id) === -1; }));
    App.preservingFocus(function () {
      panel.innerHTML = "";
      panel.appendChild(h("div.tab-intro", null, h("div", null,
        h("div.intro-head", null, h("h1", { tabindex: "-1", "data-focus-key": "intro:system-design" }, "System design"),
          App.audioButton ? App.audioButton("tab-system-design", "overview of the System design tab") : null),
        h("p", null, "Classic design questions mapped onto the same stack. Open a question to see its requirements, a rough estimate, the stack that fits and why, then load that stack into the Infrastructure diagram. For study and exploration: no timers, no scoring."))));
      panel.appendChild(h("div.sd-layout", null,
        h("section", { "aria-labelledby": "sd-q-title" }, h("h2#sd-q-title", { style: { marginBottom: "8px" } }, "Questions"), h("div.q-grid", null, qs.map(function (id) { return questionCard(C.questions[id]); }))),
        h("section", { "aria-labelledby": "band-title-building-blocks", id: "band-building-blocks" },
          h("div.intro-head", null, h("h2#band-title-building-blocks", { tabindex: "-1", style: { marginBottom: "4px" } }, "Building blocks"),
            App.audioButton ? App.audioButton("sd-building-blocks", "Building blocks") : null,
            App.Cards.deckButton(C.layers.filter(function (l) { return l.id === "building-blocks"; })[0])),
          h("p.muted", { style: { marginTop: 0 } }, "Reusable techniques that answer most questions. Each opens the same seven-section explainer."),
          h("div.block-grid", null, blocks.map(function (id) {
            var n = C.nodes[id];
            return h("button.chip.kind-pattern", { type: "button", "data-node": id, "data-focus-key": "chip:" + id, onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); } },
              h("span.chip-icon", { "aria-hidden": "true" }, n.icon), h("span.chip-text", null, h("span.chip-name", null, n.name)));
          }))),
        h("section", { "aria-labelledby": "sd-w-title" }, h("h2#sd-w-title", { style: { marginBottom: "8px" } }, "Try the mechanisms"),
          h("div.sd-widgets", null, Object.keys(C.widgets).filter(function (wid) { return C.widgets[wid].tab === "system-design" && App.widgets[wid]; }).map(function (wid) {
            var w = C.widgets[wid];
            var body = h("div.widget-body", null, h("p.widget-intro", null, w.intro));
            var det = h("details.widget", { open: true, "data-widget": wid }, h("summary", { "data-focus-key": "widget:" + wid }, w.title), body);
            try { App.widgets[wid](body, {}); } catch (e) { body.appendChild(h("p", null, "Widget failed: " + e.message)); console.error(e); }
            return det;
          })))));
    });
  };
})(window);
