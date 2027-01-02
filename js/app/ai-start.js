/* AI, LLMs, Computers, Containers and Start here tabs: the same Diagram view as the other tabs. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, h = App.h;

  // The big picture above the bands: the editorial step diagram, full width.
  function overview(tab, lede, key, picker) {
    var d = App.C.tabDiagrams[key || tab];
    App.stopStepDiagrams();   // a re-render replaces the diagram, so end any playback first
    return h("section.tab-diagram", { "aria-labelledby": "map-" + tab }, picker,
      h("h2", { id: "map-" + tab }, d.title), h("p", null, lede),
      App.createStepDiagram({ id: "tab-" + (key || tab), title: d.title }, d, { tab: tab, keyPrefix: "map" }));
  }

  // Tabs with more than one picture: [key in CATALOG.tabDiagrams, button text, lede, band that explains it].
  var PICTURES = {
    computers: [
      ["computers", "Inside the box", "Three everyday moments, and which part does what in each. Press Play all, or step through.", "pc-you"],
      ["computers-network", "Out to the world", "The same computer, now talking to another one far away. Follow the packets there and back.", "pc-home"]
    ],
    containers: [
      ["containers", "Build, ship, run", "Docker in one picture: pack your app once, then run the same package anywhere.", "ct-build"],
      ["containers-k8s", "Inside Kubernetes", "You hand over a wish. These parts make it true, and keep it true.", "ct-k8s"]
    ],
    ai: [
      ["ai", "Where you work", "What changes as you move along the path is who does the work, and what the AI can touch.", "ai-surfaces"],
      ["ai-evals", "How evals work", "How to find out whether an AI feature is good, and keep finding out after you ship it.", "ai-evals"]
    ],
    llm: [
      ["ai-tokenizer", "Text to tokens", "A model never sees letters. This is how your words become numbers, and how its numbers become words.", "llm-tokens"],
      ["ai-transformer", "Inside the transformer", "One pass through the model makes one token. Follow it once, then see why it loops.", "llm-block"],
      ["ai-training", "How it learns", "The same small loop, run with three kinds of material.", "llm-training"],
      ["ai-inference", "Inside the model service", "What your prompt goes through between arriving and coming back, and what happens when everyone asks at once.", "ai-inference"]
    ]
  };
  /** Pictures on any tab that contain this card. */
  App.picturesWith = function (id) {
    var out = [];
    Object.keys(PICTURES).forEach(function (tab) { PICTURES[tab].forEach(function (p) { if (C.tabDiagrams[p[0]].nodes.some(function (n) { return n.node === id; })) out.push({ tab: tab, key: p[0], title: p[1] }); }); });
    return out;
  };
  function pictures(tab) {
    var list = PICTURES[tab], wkey = tab + ":picture";
    var chosen = list.filter(function (p) { return p[0] === App.state.widget[wkey]; })[0] || list[0];
    var picker = h("div.mini-tabs", { role: "group", "aria-label": "Which picture" }, list.map(function (p) {
      return h("button", { type: "button", "aria-pressed": p === chosen ? "true" : "false", "data-focus-key": tab + "-picture:" + p[0], "data-picture": p[0],
        onclick: function () { App.state.widget[wkey] = p[0]; App.emit({ type: "picture" }); App.announce("Showing " + p[1]); } }, p[1]);
    }));
    var box = overview(tab, chosen[2], chosen[0], picker);
    box.appendChild(h("button.btn.small.read-band", { type: "button", "data-read-band": chosen[3], "data-focus-key": tab + "-read:" + chosen[0], onclick: function () {
      var band = document.getElementById("band-" + chosen[3]);
      band.scrollIntoView({ block: "start" });
      band.querySelector("h2").focus({ preventScroll: true });
    } }, "↓ Read more: " + C.layers.filter(function (l) { return l.id === chosen[3]; })[0].title));
    return box;
  }
  /** From a band: put its picture at the top of the tab and go there. */
  App.showPicture = function (tab, key) {
    App.state.widget[tab + ":picture"] = key;
    App.emit({ type: "picture" });
    var box = document.querySelector("#panel-" + tab + " .tab-diagram");
    box.scrollIntoView({ block: "start" });
    box.querySelector('[data-picture="' + key + '"]').focus({ preventScroll: true });
    App.announce("Showing " + C.tabDiagrams[key].title);
  };

  // Picking where you work opens the matching flow in the picture; its own tabs still switch freely.
  var shownSurface = null;
  function followSurface() {
    var surface = App.state.stack.picks["ai-surface"];
    if (surface === shownSurface) return;
    shownSurface = surface;
    App.state.widget["map:tab-ai"] = { flow: surface.replace("ai-", ""), step: 0 };
    App.state.widget["ai:picture"] = "ai";
  }

  App.aiView = function (panel) {
    return App.Diagram.create(panel, {
      tab: "ai", flowId: "ai", originPicker: "ai-surface",
      top: function () { followSurface(); return pictures("ai"); },
      title: "Working with AI, as a developer",
      intro: "Follow one request from the app you type into, through context and model access, to the model and back, then see how to judge the results. How the model itself works is on the LLMs tab.",
      legendKinds: [["request", "Your request"], ["response", "The reply"], ["event", "Agent loop: tool calls"]],
      legendHide: ["wall", "switch"],
      routeTitle: "The request, step by step",
      hopWords: { request: "Request", response: "Reply", event: "Tool loop" }
    });
  };

  App.llmView = function (panel) {
    return App.Diagram.create(panel, {
      tab: "llm", flowId: "llm",
      top: function () { return pictures("llm"); },
      title: "How a language model works",
      intro: "Under the hood, one idea at a time: text becomes numbers, a transformer turns them into one likely next piece, training is how it learned to, and serving is how millions share it. No maths needed.",
      legendKinds: [["request", "One token being made"]],
      legendHide: ["wall", "switch"],
      routeTitle: "One token, step by step",
      nextText: "And again for the next token.",
      hopWords: { request: "Step" },
      pills: { legend: [] }
    });
  };

  App.computersView = function (panel) {
    return App.Diagram.create(panel, {
      tab: "computers", flowId: "computers",
      top: function () { return pictures("computers"); },
      title: "Computers, and how they reach the world",
      intro: "What each part in the box does, how they work together when you press a key, and how your computer talks to one on the other side of the planet. Click any part for a plain-English explanation.",
      legendKinds: [["request", "Going out"], ["response", "Coming back"], ["build", "Opening an app"], ["render", "Drawing the screen"]],
      legendHide: ["wall", "switch"],
      routeTitle: "The trip, step by step",
      nextText: "Again shortly.",
      hopWords: { request: "Out", response: "Back", build: "Open", render: "Draw" },
      pills: { legend: [] }
    });
  };

  App.containersView = function (panel) {
    return App.Diagram.create(panel, {
      tab: "containers", flowId: "containers",
      top: function () { return pictures("containers"); },
      title: "Containers: Docker and Kubernetes",
      intro: "What a container really is, how Docker packs and runs your app, and how Kubernetes keeps it running across many machines. Break the cluster in band 4 and watch it repair itself.",
      legendKinds: [["build", "Your app, on its way"]],
      legendHide: ["wall", "switch"],
      routeTitle: "From recipe to running, step by step",
      nextText: "Again shortly.",
      hopWords: { build: "Step" },
      pills: { legend: [] }
    });
  };

  App.startView = function (panel) {
    return App.Diagram.create(panel, {
      tab: "start", flowId: "start",
      top: function () { return overview("start", "One picture, built up in three stages. Press Play all, or step through it, then read the layers underneath."); },
      title: "Start here: the whole journey",
      intro: "From someone wanting something, down to bits, across a network, out to millions of users and on to AI. Read it top to bottom, click anything, and follow the ↗ links where you want more depth.",
      legendKinds: [["request", "The journey"]],
      legendHide: ["wall", "switch"],
      routeTitle: "The journey, step by step",
      nextText: "Again shortly.",
      hopWords: { request: "Step" },
      pills: { legend: [] }
    });
  };
})(window);
