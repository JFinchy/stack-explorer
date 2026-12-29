/* Security tab: attack & defense walkthrough cards, interactive simulators, and security building blocks. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, h = App.h;
  var ORDER = ["sec-ddos", "sec-xss", "sec-csrf-session", "sec-injection", "sec-auth-jwt", "sec-ssrf-imds", "sec-bola-idor", "sec-supply-chain"];
  var EXTRA_BLOCKS = ["shield", "waf", "security-headers", "auth-cookies", "tls-handshake", "iam", "secrets-manager", "kms", "network-firewall", "k8s-network-policy", "k8s-admission-policy", "guardduty-securityhub", "ci-oidc", "artifact-signing", "supply-chain"];
  var FILTERS = [
    ["all", "All (8)"],
    ["edge", "Edge & Network"],
    ["frontend", "Frontend"],
    ["auth-api", "Auth & API"],
    ["cloud-delivery", "Cloud & Delivery"]
  ];
  var SURFACE_GROUP = {
    "Edge & Network": "edge",
    Frontend: "frontend",
    "Frontend ↔ Auth": "frontend",
    "Identity & Auth": "auth-api",
    "API & App": "auth-api",
    "Backend → Data": "auth-api",
    "Backend → VPC/IAM": "cloud-delivery",
    Delivery: "cloud-delivery"
  };

  function nodeBtn(id) {
    var n = C.nodes[id];
    if (!n) return null;
    return h("button.btn.small", { type: "button", "data-node-link": id, onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); } },
      (n.icon ? n.icon + " " : "") + App.nodeName(id));
  }

  App.loadHardenedStack = function (sid) {
    var s = C.securityScenarios[sid];
    if (!s) return;
    var st = App.state.stack;
    Object.keys(s.stack.picks).forEach(function (p) { st.picks[p] = s.stack.picks[p]; });
    (s.stack.on || []).forEach(function (t) { st.toggles[t] = true; });
    (s.stack.off || []).forEach(function (t) { st.toggles[t] = false; });
    App.state.scenario = "miss";
    var picks = Object.keys(s.stack.picks).map(function (p) { return C.pickers[p].label + ": " + App.nodeName(s.stack.picks[p]); });
    App.loadNotice = { sid: sid, text: "Loaded the hardened “" + s.title + "” stack: " + picks.join(", ") + "." };
    App.emit({ type: "load-stack", scenario: sid });
    App.switchTab("infra", { focus: "intro" });
    if (App.views.infra && !App.reducedMotion()) App.views.infra.start();
    App.announce("Loaded the hardened stack for “" + s.title + "” into the Infrastructure tab.");
  };

  App.openSecurityScenario = function (sid) {
    if (!C.securityScenarios[sid]) return;
    App.state.widget["open:" + sid] = true;
    App.state.widget["sec:filter"] = "all";
    App.switchTab("security", { scrollTo: sid });
    var sum = document.querySelector("#" + sid + " > summary");
    if (sum) sum.focus();
    App.announce("Opened security walkthrough: " + C.securityScenarios[sid].title);
  };

  function scenarioCard(s) {
    var ws = App.state.widget;
    var picks = s.stack.picks;
    var diag = C.securityDiagrams && C.securityDiagrams[s.id];
    var det = h("details.q-card.sec-card", { id: s.id, "data-scenario": s.id, open: ws["open:" + s.id] ? true : null },
      h("summary", { "data-focus-key": "sec:" + s.id },
        h("h3", null, s.title, h("span.sec-surface", null, s.surface)),
        h("p", null, s.prompt),
        h("span.q-hint", { "aria-hidden": "true" }, "Open attack & defense walkthrough")),
      h("div.q-body", null,
        h("div.q-listen", null, App.audioButton ? App.audioButton("sec-" + s.id.replace(/^sec-/, ""), s.title) : null),
        diag && App.createStepDiagram ? h("section.q-sec.wide.q-arch", { "data-ssec": "arch" }, h("h4", null, "Attack vs defended flow, step by step"), App.createStepDiagram(s, diag, { tab: "security", keyPrefix: "sdiag" })) : null,
        h("section.q-sec", { "data-ssec": "1" }, h("h4", null, "1. How the attack works"),
          h("p", { style: { fontSize: "13.5px" } }, h("strong", null, "Entry: "), s.mechanism.entry),
          h("ol", { style: { paddingLeft: "18px", fontSize: "13.5px", margin: "4px 0" } }, s.mechanism.steps.map(function (st) { return h("li", null, st); })),
          h("p", { style: { fontSize: "13.5px", marginBottom: 0 } }, h("strong", null, "Attacker goal: "), s.mechanism.goal)),
        h("section.q-sec", { "data-ssec": "2" }, h("h4", null, "2. Blast radius & signals"),
          h("strong", null, "What breaks"), h("ul", null, s.impact.blastRadius.map(function (x) { return h("li", null, x); })),
          h("strong", null, "Signals & HTTP codes"), h("ul", null, s.impact.signals.map(function (x) { return h("li", null, x); }))),
        h("section.q-sec", { "data-ssec": "3" }, h("h4", null, "3. Hardened stack"),
          h("div.stack-chips", null,
            Object.keys(picks).filter(function (p) { return App.SE.matches(C, C.pickers[p].showWhen, { picks: Object.assign({}, App.state.stack.picks, picks), toggles: {} }); })
              .map(function (p) { return h("span", { title: C.pickers[p].label }, C.pickers[p].label + ": " + App.chipName(picks[p]).full); }),
            (s.stack.on || []).map(function (t) { return h("span", null, C.toggles[t].label + " on"); }),
            (s.stack.off || []).map(function (t) { return h("span", null, C.toggles[t].label + " off"); })),
          h("p", { style: { fontSize: "13.5px" } }, s.stack.why),
          h("button.btn.primary", { type: "button", "data-sec-load": s.id, "data-focus-key": "sec-load:" + s.id, onclick: function () { App.loadHardenedStack(s.id); } }, "Load hardened stack →")),
        h("section.q-sec", { "data-ssec": "4" }, h("h4", null, "4. Defenses used"),
          h("ul", { style: { listStyle: "none", paddingLeft: 0 } }, s.defenses.map(function (d) { return h("li", { style: { marginBottom: "6px" } }, nodeBtn(d.id), " ", h("span", { style: { fontSize: "13.5px" } }, d.why)); }))),
        h("section.q-sec", { "data-ssec": "5" }, h("h4", null, "5. Defense trade-offs"),
          s.tradeoffs.map(function (t) {
            return h("div.tradeoff", null, h("div.vs", null, t.a + " vs " + t.b),
              h("div", null, h("strong", null, "Pick " + t.a + ": "), t.pickA), h("div", null, h("strong", null, "Pick " + t.b + ": "), t.pickB));
          })),
        h("section.q-sec", { "data-ssec": "6" }, h("h4", null, "6. How attackers bypass naive fixes"),
          s.bypasses.map(function (b) { return h("div.tradeoff", null, h("div.vs", null, "⚠ " + b.title), h("div", null, b.detail), h("div", null, h("strong", null, "Real fix: "), b.mitigation)); })),
        h("section.q-sec.wide", { "data-ssec": "7" }, h("h4", null, "7. Hardening ladder"),
          h("div.ladder", null, s.ladder.map(function (l) { return h("div", null, h("h5", null, l.tier), h("ul", null, l.changes.map(function (c) { return h("li", null, c); }))); })))));
    det.addEventListener("toggle", function () { ws["open:" + s.id] = det.open; });
    return det;
  }

  // Secrets management: one step diagram and the ideas behind it.
  function secretsSection() {
    var d = C.tabDiagrams["sec-secrets"];
    var ids = Object.keys(C.nodes).filter(function (id) { return C.nodes[id].layer === "sec-secrets"; });
    return h("section.tab-diagram", { "aria-labelledby": "band-title-sec-secrets", id: "band-sec-secrets" },
      h("div.intro-head", null,
        h("h2#band-title-sec-secrets", { tabindex: "-1", style: { marginBottom: "4px" } }, C.layers.filter(function (l) { return l.id === "sec-secrets"; })[0].title),
        App.audioButton ? App.audioButton("sec-sec-secrets", "Secrets management") : null),
      h("p.muted", { style: { marginTop: 0 } }, "A password copied into files and variables is hard to track and harder to change. A secrets manager such as HashiCorp Vault can hand each app its own, briefly. Topics follow newsletter.systemdesign.one #211."),
      App.createStepDiagram({ id: "tab-sec-secrets", title: d.title }, d, { tab: "security", keyPrefix: "map" }),
      h("div.block-grid", null, ids.map(function (id) {
        var n = C.nodes[id];
        return h("button.chip.kind-" + n.kind, { type: "button", "data-node": id, "data-focus-key": "sec-secret:" + id,
          onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); }
        }, h("span.chip-icon", { "aria-hidden": "true" }, n.icon), h("span.chip-text", null, h("span.chip-name", null, App.nodeName(id))));
      })));
  }

  App.renderSecurity = function (panel) {
    if (App.stopStepDiagrams) App.stopStepDiagrams();
    var ws = App.state.widget;
    var filter = ws["sec:filter"] || "all";
    var allScenarios = ORDER.filter(function (id) { return C.securityScenarios[id]; })
      .concat(Object.keys(C.securityScenarios).filter(function (id) { return ORDER.indexOf(id) === -1; }));
    var visibleScenarios = allScenarios.filter(function (id) {
      if (filter === "all") return true;
      return SURFACE_GROUP[C.securityScenarios[id].surface] === filter;
    });
    var ownBlocks = Object.keys(C.nodes).filter(function (id) { return C.nodes[id].layer === "sec-blocks"; });
    var blockIds = ownBlocks.concat(EXTRA_BLOCKS.filter(function (id) { return C.nodes[id] && ownBlocks.indexOf(id) === -1; }));

    App.preservingFocus(function () {
      panel.innerHTML = "";
      panel.appendChild(h("div.tab-intro", null, h("div", null,
        h("div.intro-head", null,
          h("h1", { tabindex: "-1", "data-focus-key": "intro:security" }, "Security & hardening"),
          App.audioButton ? App.audioButton("tab-security", "overview of the Security tab") : null),
        h("p", null, "How attackers target each layer of a modern web stack, how edge, browser, backend, and delivery controls stop them, and how to harden the whole architecture. Open any walkthrough or load its hardened stack straight into the Infrastructure diagram."))));

      panel.appendChild(h("div.sd-layout", null,
        h("section", { "aria-labelledby": "sec-s-title" },
          h("div.sec-head-row", null,
            h("h2#sec-s-title", null, "Attack & defense walkthroughs"),
            h("div.mini-tabs.sec-filter", { role: "group", "aria-label": "Filter walkthroughs by surface" }, FILTERS.map(function (f) {
              var on = filter === f[0];
              return h("button", {
                type: "button",
                "aria-pressed": on ? "true" : "false",
                "data-focus-key": "sec-filter:" + f[0],
                onclick: function () { ws["sec:filter"] = f[0]; App.renderSecurity(panel); App.announce("Showing " + f[1] + " security walkthroughs."); }
              }, f[1]);
            }))),
          h("div.q-grid", null, visibleScenarios.map(function (id) { return scenarioCard(C.securityScenarios[id]); }))),

        secretsSection(),

        h("section", { "aria-labelledby": "sec-w-title" },
          h("h2#sec-w-title", { style: { marginBottom: "8px" } }, "Interactive defense & hardening simulators"),
          h("div.sd-widgets.sec-widgets", null, Object.keys(C.widgets).filter(function (wid) { return C.widgets[wid].tab === "security" && App.widgets[wid]; }).map(function (wid) {
            var w = C.widgets[wid];
            var body = h("div.widget-body", null, h("p.widget-intro", null, w.intro));
            var det = h("details.widget" + (wid === "hardening-audit" ? ".sec-wide" : ""), { open: true, "data-widget": wid }, h("summary", { "data-focus-key": "widget:" + wid }, w.title), body);
            try { App.widgets[wid](body, {}); } catch (e) { body.appendChild(h("p", null, "Widget failed: " + e.message)); if (root.console) console.error(e); }
            return det;
          }))),

        h("section", { "aria-labelledby": "band-title-sec-blocks", id: "band-sec-blocks" },
          h("div.intro-head", null,
            h("h2#band-title-sec-blocks", { tabindex: "-1", style: { marginBottom: "4px" } }, "Security building blocks & controls"),
            App.audioButton ? App.audioButton("sec-sec-blocks", "Security building blocks") : null),
          h("p.muted", { style: { marginTop: 0 } }, "Reusable security patterns plus key edge, auth, network, and supply-chain controls. Each opens its seven-section explainer modal."),
          h("div.block-grid", null, blockIds.map(function (id) {
            var n = C.nodes[id];
            return h("button.chip.kind-" + n.kind, {
              type: "button", "data-node": id, "data-focus-key": "sec-block:" + id,
              onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); }
            }, h("span.chip-icon", { "aria-hidden": "true" }, n.icon), h("span.chip-text", null, h("span.chip-name", null, App.nodeName(id))));
          })))));
    });
  };
})(window);
