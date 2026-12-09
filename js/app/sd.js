/* System design tab: question cards (7 sections each), building blocks, widgets. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h;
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

  function questionCard(q) {
    var ws = App.state.widget;
    var picks = q.stack.picks;
    var det = h("details.q-card", { id: q.id, "data-question": q.id, open: ws["open:" + q.id] ? true : null },
      h("summary", { "data-focus-key": "q:" + q.id }, h("h3", null, q.title), h("p", null, q.prompt), h("span.q-hint", { "aria-hidden": "true" }, "Open the walkthrough")),
      h("div.q-body", null,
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
        h("h1", null, "System design"),
        h("p", null, "Classic design questions mapped onto the same stack. Open a question to see its requirements, a rough estimate, the stack that fits and why, then load that stack into the Infrastructure diagram. For study and exploration: no timers, no scoring."))));
      panel.appendChild(h("div.sd-layout", null,
        h("section", { "aria-labelledby": "sd-q-title" }, h("h2#sd-q-title", { style: { marginBottom: "8px" } }, "Questions"), h("div.q-grid", null, qs.map(function (id) { return questionCard(C.questions[id]); }))),
        h("section", { "aria-labelledby": "band-title-building-blocks", id: "band-building-blocks" },
          h("h2#band-title-building-blocks", { tabindex: "-1", style: { marginBottom: "4px" } }, "Building blocks"),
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
