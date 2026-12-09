/* Stack Summary panel, Export spec dialog, Concept index dialog. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h;

  App.throughputEstimate = function () {
    var cid = App.state.stack.picks.compute, n = C.nodes[cid];
    var t = n && n.extras && n.extras.throughput;
    if (!t) return null;
    var units = App.state.throughput[cid] != null ? App.state.throughput[cid] : t.default;
    var rps = units * t.inFlightPerUnit / (t.latencyMs / 1000);
    return { node: cid, units: units, unit: t.unit, rps: Math.round(rps), t: t };
  };

  function archetype(picks) {
    var parts = [];
    var micro = picks.arch === "microservices";
    if (picks.compute === "lambda") parts.push("Serverless " + (micro ? "microservices" : "API") + " on Lambda");
    else if (picks.compute === "eks") parts.push("Kubernetes " + (micro ? "microservices" : "monolith") + " on EKS");
    else parts.push("Containerized " + (micro ? "microservices" : "monolith") + " on Fargate");
    var data = { "aurora-postgres": "relational data", dynamodb: "key-value data", documentdb: "document data" }[picks.db];
    if (data) parts.push(data);
    var rt = { "rt-websocket": "real-time WebSockets", "rt-sse": "server push (SSE)", "rt-long-polling": "long polling" }[picks.realtime];
    if (rt) parts.push(rt);
    return parts.join(", ");
  }

  App.renderSummary = function () {
    var stack = App.state.stack, picks = stack.picks;
    var infraPickers = Object.keys(C.pickers).filter(function (p) { return C.pickers[p].tab === "infra"; });
    var est = App.throughputEstimate();
    var main = ["realtime", "lb", "middle", "compute", "queue", "cache", "db", "pooling", "ha"].filter(function (p) { return SE.pickerVisible(C, p, stack); });
    var supports = [], fits = [], accepts = [];
    main.forEach(function (p) {
      var n = C.nodes[picks[p]], o = n && n.option;
      if (!o) return;
      if (o.pros[0]) supports.push(App.nodeName(n.id) + ": " + o.pros[0]);
      fits.push(App.nodeName(n.id) + ": " + o.bestFor);
      if (o.cons[0]) accepts.push(App.nodeName(n.id) + ": " + o.cons[0]);
    });
    var warns = App.rulesNow("infra").filter(function (r) { return r.level === "warn"; });
    return h("section.summary.panel", { id: "stack-summary", "aria-labelledby": "summary-title" },
      h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", justifyContent: "space-between" } },
        h("h2#summary-title", { tabindex: "-1" }, "Stack Summary"),
        h("button.btn", { type: "button", id: "export-spec", "data-focus-key": "export-spec", onclick: function (e) { openSpec(e.currentTarget); } }, "{ } Export spec")),
      h("p.headline", { "data-summary": "headline" }, archetype(picks)),
      h("div.summary-grid", null,
        h("div", null, h("h3", null, "Every pick"),
          h("dl", { "data-summary": "picks" }, infraPickers.map(function (p) {
            var vis = SE.pickerVisible(C, p, stack);
            return [h("dt", null, C.pickers[p].label), h("dd", { "data-pick": p }, vis ? App.nodeName(picks[p]) : "not used (" + SE.describe(C, C.pickers[p].showWhen) + " only)")];
          }))),
        h("div", null, h("h3", null, "Optional components"),
          h("dl", { "data-summary": "toggles" }, Object.keys(C.toggles).map(function (t) {
            var on = SE.isOn(C, stack, t);
            return [h("dt", null, C.toggles[t].label), h("dd", { "data-toggle": t }, on ? "on" : "off")];
          })),
          h("h3", { style: { marginTop: "10px" } }, "Throughput estimate"),
          est ? h("p", { "data-summary": "throughput" }, "≈ " + est.rps.toLocaleString("en-US") + " requests/s with " + est.units + " " + est.unit + " (illustrative; see the Compute band for the formula)") : h("p", null, "—"),
          warns.length ? h("div", null, h("h3", { style: { marginTop: "10px" } }, "Warnings"), h("ul", null, warns.map(function (r) { return h("li", null, r.text); }))) : null),
        h("div", null, h("h3", null, "What it supports"), h("ul", { "data-summary": "supports" }, supports.map(function (x) { return h("li", null, x); }))),
        h("div", null, h("h3", null, "What it fits"), h("ul", { "data-summary": "fits" }, fits.map(function (x) { return h("li", null, x); }))),
        h("div", null, h("h3", null, "Trade-offs you accept"), h("ul", { "data-summary": "tradeoffs" }, accepts.map(function (x) { return h("li", null, x); })))));
  };

  // ---------- export spec ----------
  App.currentSpec = function () {
    var est = App.throughputEstimate();
    return SE.spec(C, App.state.stack, {
      cloud: App.state.cloud, scenario: App.state.scenario,
      throughput: est ? { compute: est.node, units: est.units, unit: est.unit, requestsPerSecond: est.rps, illustrative: true } : null
    });
  };

  function openSpec(opener) {
    var dlg = document.getElementById("spec-dialog");
    var json = JSON.stringify(App.currentSpec(), null, 2);
    var pre = h("pre.spec-pre", { id: "spec-json", tabindex: "0", "aria-label": "Spec JSON" }, json);
    var done = h("span.muted", { "aria-live": "polite" });
    dlg.innerHTML = "";
    dlg.appendChild(h("div.modal-inner", null,
      h("div.modal-head", null, h("h2#spec-title", { tabindex: "-1" }, "Export spec (JSON)"),
        h("button.btn.small", { type: "button", "aria-label": "Close", onclick: function () { dlg.close(); } }, "✕")),
      h("div.modal-body", null,
        h("p.muted", null, "Your current selection as JSON. Later this can feed infrastructure-as-code (Terraform, CDK) or trace tooling; for now it is a plain description of the stack."),
        pre,
        h("div.widget-controls", null,
          h("button.btn", { type: "button", onclick: function () {
            var ok = function () { done.textContent = "Copied."; };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(json).then(ok, function () { selectPre(pre); done.textContent = "Selected: press Ctrl/Cmd+C to copy."; });
            else { selectPre(pre); done.textContent = "Selected: press Ctrl/Cmd+C to copy."; }
          } }, "Copy"), done))));
    wireDialog(dlg, opener);
    dlg.showModal();
    dlg.querySelector("#spec-title").focus();
  }
  function selectPre(pre) { var r = document.createRange(); r.selectNodeContents(pre); var s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  function wireDialog(dlg, opener) {
    var down = false;
    var key = App.focusKeyOf(opener);
    dlg.onpointerdown = function (e) { down = e.target === dlg; };
    dlg.onclick = function (e) { if (e.target === dlg && down) dlg.close(); down = false; };
    dlg.onclose = function () { if (opener && opener.isConnected) opener.focus(); else App.restoreFocus(key); };
  }
  App.wireDialog = wireDialog;

  // ---------- concept index ----------
  var indexState = { q: "", scope: "current" };
  App.openIndex = function (opener) {
    var dlg = document.getElementById("index-dialog");
    var list = h("ul.index-list", { id: "index-list" });
    var count = h("span.muted", { id: "index-count", "aria-live": "polite" });
    var input = h("input", { type: "search", id: "index-search", placeholder: "Search components, walls, patterns…", "aria-label": "Search concepts", value: indexState.q,
      oninput: function (e) { indexState.q = e.target.value; fill(); } });
    function scopeBtn(v, label) {
      return h("button", { type: "button", "aria-pressed": indexState.scope === v ? "true" : "false", "data-scope": v,
        onclick: function (e) { indexState.scope = v; e.currentTarget.parentNode.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-scope") === v ? "true" : "false"); }); fill(); } }, label);
    }
    function fill() {
      var q = indexState.q.trim().toLowerCase();
      var tabTitle = {}; C.tabs.forEach(function (t) { tabTitle[t.id] = t.title; });
      var items = Object.keys(C.nodes).map(function (id) { return C.nodes[id]; }).filter(function (n) {
        if (indexState.scope === "current" && n.tab !== App.state.tab) return false;
        if (!q) return true;
        return (n.name + " " + n.short + " " + n.id + " " + n.kind + " " + (n.gcp ? n.gcp.name : "") + " " + (n.standard ? n.standard.name : "") + " " + n.plainEnglish).toLowerCase().indexOf(q) !== -1;
      }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      list.innerHTML = "";
      items.forEach(function (n) {
        var layer = C.layers.filter(function (l) { return l.id === n.layer; })[0];
        list.appendChild(h("li", null, h("button", { type: "button", "data-index-node": n.id, onclick: function () {
          dlg.close();
          App.Modal.open(n.id, { opener: document.getElementById("index-open"), layer: n.layer });
        } }, h("span", { "aria-hidden": "true" }, n.icon), h("strong", null, App.nodeName(n.id)), h("span.sr-only", null, ", "),
          h("span.kind-badge." + n.kind, null, n.kind), h("span.sr-only", null, ", "),
          h("span.index-meta", null, tabTitle[n.tab] + " · " + (layer ? layer.title : n.layer)))));
      });
      count.textContent = items.length + (items.length === 1 ? " match" : " matches");
    }
    dlg.innerHTML = "";
    dlg.appendChild(h("div.modal-inner", null,
      h("div.modal-head", null, h("h2#index-title", null, "Concept index"),
        h("button.btn.small", { type: "button", "aria-label": "Close", onclick: function () { dlg.close(); } }, "✕")),
      h("div.modal-body", null,
        h("div.index-controls", null, input,
          h("div.seg", { role: "group", "aria-label": "Which tabs to search" }, scopeBtn("current", "Current tab"), scopeBtn("all", "All tabs")),
          count),
        list)));
    fill();
    wireDialog(dlg, opener);
    dlg.showModal();
    input.focus();
  };
})(window);
