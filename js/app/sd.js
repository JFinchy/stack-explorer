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

  // Architecture diagram: boxes on a 5 × 3 grid, one flow at a time, stepped through with Next / Previous / Play.
  var COLW = 160, ROWH = 92, BW = 140, BH = 46;
  function sdDiagram(q, d) {
    var ws = App.state.widget, key = "diag:" + q.id;
    var st = ws[key] = ws[key] || { flow: d.flows[0].id, step: 0 };
    var wrap = h("div.sd-diag", { "data-diagram": q.id });
    var timer = null;
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function draw(focusKey) {
      stop();
      var flow = d.flows.filter(function (f) { return f.id === st.flow; })[0] || d.flows[0];
      var steps = flow.steps, cur = Math.min(st.step, steps.length - 1);
      var box = {}; d.nodes.forEach(function (n) { box[n.id] = { x: n.col * COLW + (COLW - BW) / 2 + 4, y: n.row * ROWH + 18, n: n }; });
      var svg = SVGH.el("svg", { viewBox: "0 0 " + (5 * COLW + 8) + " " + (3 * ROWH + 20), "class": "sd-svg", "aria-hidden": "true" });
      SVGH.el("defs", null, svg).innerHTML = '<marker id="sd-arrow-' + q.id + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker>';
      var lit = {};
      steps.forEach(function (s, i) {
        var a = box[s.from], b = box[s.to]; if (!a || !b) return;
        var ax = a.x + BW / 2, ay = a.y + BH / 2, bx = b.x + BW / 2, by = b.y + BH / 2;
        // clip the line to the box edges; offset return trips so A→B and B→A do not overlap
        var dx = bx - ax, dy = by - ay, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
        function edge(cx, cy, sx, sy) { var tx = Math.abs(sx) > 1e-6 ? (BW / 2 + 4) / Math.abs(sx) : 1e9, ty = Math.abs(sy) > 1e-6 ? (BH / 2 + 4) / Math.abs(sy) : 1e9, t = Math.min(tx, ty); return [cx + sx * t, cy + sy * t]; }
        var p1 = edge(ax, ay, ux, uy), p2 = edge(bx, by, -ux, -uy);
        var back = steps.some(function (o, j) { return j < i && o.from === s.to && o.to === s.from; }) ? 7 : 0;
        var ox = -uy * back, oy = ux * back;
        var cls = "sd-edge" + (i === cur ? " current" : i < cur ? " done" : "");
        var g = SVGH.el("g", { "class": cls }, svg);
        SVGH.el("line", { x1: p1[0] + ox, y1: p1[1] + oy, x2: p2[0] + ox, y2: p2[1] + oy, "marker-end": "url(#sd-arrow-" + q.id + ")" }, g);
        var mx = (p1[0] + p2[0]) / 2 + ox * 2, my = (p1[1] + p2[1]) / 2 + oy * 2;
        SVGH.el("circle", { cx: mx, cy: my, r: 10 }, g);
        SVGH.el("text", { x: mx, y: my + 4, "text-anchor": "middle" }, g).textContent = String(i + 1);
        if (i === cur) { lit[s.from] = true; lit[s.to] = true; }
      });
      d.nodes.forEach(function (n) {
        var b = box[n.id];
        var g = SVGH.el("g", { "class": "sd-node" + (lit[n.id] ? " lit" : "") }, svg);
        SVGH.el("rect", { x: b.x, y: b.y, width: BW, height: BH, rx: 8 }, g);
        SVGH.el("text", { x: b.x + BW / 2, y: b.y + 19, "text-anchor": "middle", "class": "sd-icon" }, g).textContent = n.icon || "";
        SVGH.el("text", { x: b.x + BW / 2, y: b.y + 37, "text-anchor": "middle" }, g).textContent = n.label;
      });
      wrap.innerHTML = "";
      wrap.appendChild(h("div.sd-diag-bar", null,
        h("div.mini-tabs", { role: "group", "aria-label": "Flow to show" }, d.flows.map(function (f) {
          return h("button", { type: "button", "aria-pressed": f.id === flow.id ? "true" : "false", "data-focus-key": "diag-flow:" + q.id + ":" + f.id,
            onclick: function () { st.flow = f.id; st.step = 0; draw("diag-flow:" + q.id + ":" + f.id); App.announce(f.label + ", step 1 of " + f.steps.length + ": " + f.steps[0].text); } }, f.label);
        })),
        h("div.sd-step-ctl", null,
          h("button.btn.small", { type: "button", "data-focus-key": "diag-prev:" + q.id, disabled: cur === 0 ? true : null, onclick: function () { go(cur - 1, "diag-prev:" + q.id); } }, "◀ Previous"),
          h("span.sd-step-count", { "aria-live": "polite" }, "Step " + (cur + 1) + " of " + steps.length),
          h("button.btn.small", { type: "button", "data-focus-key": "diag-next:" + q.id, disabled: cur === steps.length - 1 ? true : null, onclick: function () { go(cur + 1, "diag-next:" + q.id); } }, "Next ▶"),
          App.reducedMotion() ? null : h("button.btn.small", { type: "button", "data-focus-key": "diag-play:" + q.id, onclick: function () { play(); } }, "▶ Play all"))));
      wrap.appendChild(h("div.sd-svg-scroll", null, svg));
      wrap.appendChild(h("ol.sd-steps", { "aria-label": flow.label + ", steps" }, steps.map(function (s, i) {
        var a = box[s.from] ? box[s.from].n.label : s.from, b = box[s.to] ? box[s.to].n.label : s.to;
        return h("li" + (i === cur ? ".current" : ""), { "aria-current": i === cur ? "step" : null, "data-step": i },
          h("button.linkish", { type: "button", "data-focus-key": "diag-step:" + q.id + ":" + i, onclick: function () { go(i, "diag-step:" + q.id + ":" + i); } },
            h("strong", null, a + " → " + b + ": "), s.text));
      })));
      var links = d.nodes.filter(function (n) { return n.node && C.nodes[n.node]; });
      if (links.length) wrap.appendChild(h("p.sd-node-links", null, "Explain a box: ", links.map(function (n) {
        var full = App.nodeName(n.node);
        return h("button.btn.small", { type: "button", "data-node-link": n.node, title: full, "aria-label": "Explain " + n.label + (n.label !== full ? ": " + full : ""),
          onclick: function (e) { App.Modal.open(n.node, { opener: e.currentTarget, layer: C.nodes[n.node].layer }); } }, (n.icon ? n.icon + " " : "") + n.label);
      })));
      if (focusKey) { var el = wrap.querySelector('[data-focus-key="' + focusKey + '"]'); if (el && !el.disabled) el.focus(); }
    }
    function go(i, focusKey) {
      var flow = d.flows.filter(function (f) { return f.id === st.flow; })[0] || d.flows[0];
      st.step = Math.max(0, Math.min(flow.steps.length - 1, i));
      draw(focusKey);
      App.announce("Step " + (st.step + 1) + " of " + flow.steps.length + ": " + flow.steps[st.step].text);
    }
    function play() {
      var flow = d.flows.filter(function (f) { return f.id === st.flow; })[0] || d.flows[0];
      st.step = 0; draw("diag-play:" + q.id);
      timer = setInterval(function () {
        if (!document.body.contains(wrap) || st.step >= flow.steps.length - 1) { stop(); return; }
        st.step++; var keep = timer; timer = null; draw(null); timer = keep;
      }, 1800);
    }
    draw(null);
    return wrap;
  }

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
    var blocks = Object.keys(C.nodes).filter(function (id) { return C.nodes[id].layer === "building-blocks"; });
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
            App.audioButton ? App.audioButton("sd-building-blocks", "Building blocks") : null),
          h("p.muted", { style: { marginTop: 0 } }, "Reusable techniques that answer most questions. Each opens the same seven-section explainer."),
          h("div.block-grid", null, blocks.map(function (id) {
            var n = C.nodes[id];
            return h("button.chip.kind-pattern", { type: "button", "data-node": id, "data-focus-key": "chip:" + id, onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); } },
              h("span.chip-icon", { "aria-hidden": "true" }, n.icon), h("span.chip-text", null, h("span.chip-name", null, n.name)));
          }))),
        h("section", { "aria-labelledby": "sd-w-title" }, h("h2#sd-w-title", { style: { marginBottom: "8px" } }, "Try the mechanisms"),
          h("div.sd-widgets", null, ["hash-ring", "token-bucket", "fan-out", "idempotency"].map(function (wid) {
            var w = C.widgets[wid];
            var body = h("div.widget-body", null, h("p.widget-intro", null, w.intro));
            var det = h("details.widget", { open: true, "data-widget": wid }, h("summary", { "data-focus-key": "widget:" + wid }, w.title), body);
            try { App.widgets[wid](body, {}); } catch (e) { body.appendChild(h("p", null, "Widget failed: " + e.message)); console.error(e); }
            return det;
          })))));
    });
  };
})(window);
