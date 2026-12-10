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

  // Architecture diagram: boxes on a 5 × 3 grid, one flow at a time, stepped through with Previous / Next / Play.
  // Geometry comes from SE.diagramLayout (shared with check.mjs). Controls are built once per flow and updated in place,
  // so keyboard focus and the live announcements survive every step.
  function sdDiagram(q, d) {
    var ws = App.state.widget, key = "diag:" + q.id;
    var st = ws[key] = ws[key] || { flow: d.flows[0].id, step: 0 };
    var wrap = h("div.sd-diag", { "data-diagram": q.id });
    var timer = null, ui = {};
    function flowOf() { return d.flows.filter(function (f) { return f.id === st.flow; })[0] || d.flows[0]; }
    function label(id) { var n = d.nodes.filter(function (x) { return x.id === id; })[0]; return n ? n.label : id; }
    function say(i) { var f = flowOf(); App.announce("Step " + (i + 1) + " of " + f.steps.length + ": " + label(f.steps[i].from) + " to " + label(f.steps[i].to) + ". " + f.steps[i].text); }
    function stop() {
      if (timer) { clearInterval(timer); timer = null; }
      if (ui.play) { ui.play.textContent = "▶ Play all"; ui.play.setAttribute("aria-pressed", "false"); }
    }
    function svgFor(flow) {
      var L = SE.diagramLayout(d, flow);
      var svg = SVGH.el("svg", { viewBox: "0 0 " + L.width + " " + L.height, "class": "sd-svg", "aria-hidden": "true" });
      var defs = SVGH.el("defs", null, svg);
      ["todo", "done", "cur"].forEach(function (k) {
        var m = SVGH.el("marker", { id: "sd-m-" + k + "-" + q.id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse", "class": "sd-m-" + k }, defs);
        SVGH.el("path", { d: "M0,0 L10,5 L0,10 z" }, m);
      });
      var edges = [], nodes = {};
      // boxes first, then arrows and numbers on top, so nothing is hidden
      d.nodes.forEach(function (n) {
        var b = L.boxes[n.id], g = SVGH.el("g", { "class": "sd-node" }, svg);
        SVGH.el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 8 }, g);
        SVGH.el("text", { x: b.x + b.w / 2, y: b.y + 19, "text-anchor": "middle", "class": "sd-icon" }, g).textContent = n.icon || "";
        SVGH.el("text", { x: b.x + b.w / 2, y: b.y + 37, "text-anchor": "middle" }, g).textContent = n.label;
        nodes[n.id] = g;
      });
      L.edges.forEach(function (e, i) {
        if (!e) return;
        var g = SVGH.el("g", { "class": "sd-edge" }, svg);
        var path = SVGH.el("path", { d: "M" + e.p0.x.toFixed(1) + " " + e.p0.y.toFixed(1) + " Q" + e.c.x.toFixed(1) + " " + e.c.y.toFixed(1) + " " + e.p2.x.toFixed(1) + " " + e.p2.y.toFixed(1), fill: "none" }, g);
        SVGH.el("circle", { cx: e.num.x, cy: e.num.y, r: SE.diagramGeometry.R }, g);
        SVGH.el("text", { x: e.num.x, y: e.num.y + 4, "text-anchor": "middle" }, g).textContent = String(i + 1);
        edges.push({ g: g, path: path, from: e.from, to: e.to });
      });
      return { svg: svg, edges: edges, nodes: nodes };
    }
    function update(focusKey) {
      var f = flowOf(), n = f.steps.length, cur = Math.max(0, Math.min(st.step, n - 1));
      st.step = cur;
      ui.pic.edges.forEach(function (e, i) {
        var k = i === cur ? "cur" : i < cur ? "done" : "todo";
        e.g.setAttribute("class", "sd-edge " + k);
        e.path.setAttribute("marker-end", "url(#sd-m-" + k + "-" + q.id + ")");
      });
      Object.keys(ui.pic.nodes).forEach(function (id) { ui.pic.nodes[id].setAttribute("class", "sd-node" + (id === f.steps[cur].from || id === f.steps[cur].to ? " lit" : "")); });
      Array.prototype.forEach.call(ui.list.children, function (li, i) {
        li.className = i === cur ? "current" : "";
        if (i === cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      });
      ui.count.textContent = "Step " + (cur + 1) + " of " + n;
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
      ui.prev = h("button.btn.small", { type: "button", "data-focus-key": "diag-prev:" + q.id, onclick: function () { stop(); st.step--; update("diag-prev:" + q.id); say(st.step); } }, "◀ Previous");
      ui.next = h("button.btn.small", { type: "button", "data-focus-key": "diag-next:" + q.id, onclick: function () { stop(); st.step++; update("diag-next:" + q.id); say(st.step); } }, "Next ▶");
      ui.count = h("span.sd-step-count", null, "");
      ui.play = App.reducedMotion() ? null : h("button.btn.small", { type: "button", "aria-pressed": "false", "data-focus-key": "diag-play:" + q.id, onclick: function () { if (timer) stop(); else play(); } }, "▶ Play all");
      wrap.appendChild(h("div.sd-diag-bar", null,
        h("div.mini-tabs", { role: "group", "aria-label": "Flow to show" }, d.flows.map(function (fl) {
          return h("button", { type: "button", "aria-pressed": fl.id === f.id ? "true" : "false", "data-focus-key": "diag-flow:" + q.id + ":" + fl.id,
            onclick: function () { st.flow = fl.id; st.step = 0; build(); update("diag-flow:" + q.id + ":" + fl.id); App.announce(fl.label + ", " + fl.steps.length + " steps."); } }, fl.label);
        })),
        h("div.sd-step-ctl", null, ui.prev, ui.count, ui.next, ui.play)));
      wrap.appendChild(h("div.sd-svg-scroll", null, ui.pic.svg));
      ui.list = h("ol.sd-steps", { "aria-label": f.label + ", steps" }, f.steps.map(function (s, i) {
        return h("li", { "data-step": i },
          h("button.linkish", { type: "button", "data-focus-key": "diag-step:" + q.id + ":" + i, onclick: function () { stop(); st.step = i; update("diag-step:" + q.id + ":" + i); say(i); } },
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
      var f = flowOf();
      st.step = 0; update(null); say(0);
      ui.play.textContent = "■ Stop"; ui.play.setAttribute("aria-pressed", "true");
      timer = setInterval(function () {
        if (!document.body.contains(wrap) || st.step >= f.steps.length - 1) { stop(); return; }
        st.step++; update(null); say(st.step);
      }, 2200);
    }
    build(); update(null);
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
            App.audioButton ? App.audioButton("sd-building-blocks", "Building blocks") : null),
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
