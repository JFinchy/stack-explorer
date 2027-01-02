/* Stack Explorer catalog bootstrap. Every other catalog file adds to this object.
   Classic script (no modules) so index.html works from file://. */
(function (root) {
  "use strict";
  var C = root.CATALOG || {};
  C.version = 1;
  C.nodes = C.nodes || {};
  C.layers = C.layers || [];
  C.pickers = C.pickers || {};
  C.toggles = C.toggles || {};
  C.widgets = C.widgets || {};
  C.flows = C.flows || {};
  C.rules = C.rules || [];
  C.questions = C.questions || {};
  C.tabs = C.tabs || [
    { id: "start", title: "Start here", hash: "" },
    { id: "computers", title: "Computers", hash: "computers" },
    { id: "containers", title: "Containers", hash: "containers" },
    { id: "infra", title: "Infrastructure", hash: "infrastructure" },
    { id: "system-design", title: "System design", hash: "system-design" },
    { id: "frontend", title: "Frontend", hash: "frontend" },
    { id: "delivery", title: "Delivery", hash: "delivery" },
    { id: "security", title: "Security", hash: "security" },
    { id: "ai", title: "AI", hash: "ai" },
    { id: "llm", title: "LLMs", hash: "llm" }
  ];
  C._dupes = C._dupes || [];

  function add(bucket, entries, label) {
    Object.keys(entries).forEach(function (id) {
      if (bucket[id]) C._dupes.push(label + ":" + id);
      bucket[id] = entries[id];
    });
  }
  C.addNodes = function (entries) { add(C.nodes, entries, "node"); };
  C.addQuestions = function (entries) { add(C.questions, entries, "question"); };
  C.addPickers = function (entries) { add(C.pickers, entries, "picker"); };
  C.addToggles = function (entries) { add(C.toggles, entries, "toggle"); };
  C.addWidgets = function (entries) { add(C.widgets, entries, "widget"); };
  C.addFlows = function (entries) { add(C.flows, entries, "flow"); };
  C.addLayers = function (list) { list.forEach(function (l) { C.layers.push(l); }); };
  C.addRules = function (list) { list.forEach(function (r) { C.rules.push(r); }); };
  C.diagrams = C.diagrams || {};
  C.addQuestionDiagrams = function (entries) { add(C.diagrams, entries, "diagram"); };
  C.tabDiagrams = C.tabDiagrams || {};
  C.addTabDiagrams = function (entries) { add(C.tabDiagrams, entries, "tab-diagram"); };
  C.securityScenarios = C.securityScenarios || {};
  C.securityDiagrams = C.securityDiagrams || {};
  C.layerAttacks = C.layerAttacks || {};
  C.hardening = C.hardening || [];
  C.addSecurityScenarios = function (entries) { add(C.securityScenarios, entries, "security-scenario"); };
  C.addSecurityDiagrams = function (entries) { add(C.securityDiagrams, entries, "security-diagram"); };
  C.addLayerAttacks = function (entries) {
    Object.keys(entries).forEach(function (k) { C.layerAttacks[k] = (C.layerAttacks[k] || []).concat(entries[k]); });
  };
  C.addHardening = function (list) { list.forEach(function (x) { C.hardening.push(x); }); };

  root.CATALOG = C;
})(typeof window !== "undefined" ? window : globalThis);
/* Cards: what a pop-out shows beyond its seven sections. Kept apart from the nodes so one file can add to many.
   entry = { pic: {flow|stack|split|rows|dots|line, cap}, choice: {pros, cons, bestFor, avoid}, deeper: [["Title", ["node-id|one line"]]] } */
(function (C) {
  "use strict";
  C._cardProblems = [];
  C.addCards = function (entries) {
    Object.keys(entries).forEach(function (id) {
      var n = C.nodes[id], e = entries[id];
      if (!n) { C._cardProblems.push("card for unknown node " + id); return; }
      if (e.pic) { if (n.pic) C._cardProblems.push("two pictures for " + id); n.pic = e.pic; }
      if (e.choice) n.choice = e.choice;
      if (e.deeper) n.deeper = (n.deeper || []).concat(e.deeper.map(function (g) {
        return { title: g[0], items: g[1].map(function (s) { var i = s.indexOf("|"); return { id: i < 0 ? s : s.slice(0, i), line: i < 0 ? "" : s.slice(i + 1) }; }) };
      }));
    });
  };
})(typeof window !== "undefined" ? window.CATALOG : globalThis.CATALOG);
