/* AI and Start here tabs: the same Diagram view as the other tabs. */
(function (root) {
  "use strict";
  var App = root.App, h = App.h;

  // The big picture above the bands: the editorial step diagram, full width.
  function overview(tab, lede, key, picker) {
    var d = App.C.tabDiagrams[key || tab];
    App.stopStepDiagrams();   // a re-render replaces the diagram, so end any playback first
    return h("section.tab-diagram", { "aria-labelledby": "map-" + tab }, picker,
      h("h2", { id: "map-" + tab }, d.title), h("p", null, lede),
      App.createStepDiagram({ id: "tab-" + (key || tab), title: d.title }, d, { tab: tab, keyPrefix: "map" }));
  }

  // The AI tab has two pictures: your side of a request, and the model service's side.
  var AI_PICTURES = [
    ["ai", "Where you work", "What changes as you move along the path is who does the work, and what the AI can touch."],
    ["ai-inference", "Inside the model service", "What your prompt goes through between arriving and coming back, and what happens when everyone asks at once."]
  ];
  function aiPicture() {
    var key = App.state.widget["ai:picture"] || "ai";
    var chosen = AI_PICTURES.filter(function (p) { return p[0] === key; })[0];
    var picker = h("div.mini-tabs", { role: "group", "aria-label": "Which picture" }, AI_PICTURES.map(function (p) {
      return h("button", { type: "button", "aria-pressed": p[0] === key ? "true" : "false", "data-focus-key": "ai-picture:" + p[0], "data-picture": p[0],
        onclick: function () { App.state.widget["ai:picture"] = p[0]; App.emit({ type: "picture" }); App.announce("Showing " + p[1]); } }, p[1]);
    }));
    return overview("ai", chosen[2], key, picker);
  }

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
      top: function () { followSurface(); return aiPicture(); },
      title: "Working with AI, as a developer",
      intro: "Follow one request from the app you type into, through context and model access, to the model and back. Change where you work and how you reach the model, then see how to judge the results.",
      legendKinds: [["request", "Your request"], ["response", "The reply"], ["event", "Agent loop: tool calls"]],
      legendHide: ["wall", "switch"],
      routeTitle: "The request, step by step",
      hopWords: { request: "Request", response: "Reply", event: "Tool loop" }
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
