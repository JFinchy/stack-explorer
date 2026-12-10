/* Frontend tab: the same Diagram view, driven by the visitor persona (flow fe-<persona>). */
(function (root) {
  "use strict";
  var App = root.App, h = App.h;

  var FE_KINDS = [
    ["build", "Build (deploy time)"], ["dns", "DNS lookup"], ["request", "Request"], ["response", "Response"],
    ["connection", "Connection (TCP + TLS)"], ["token", "Session cookie"], ["render", "Rendering in the browser"], ["event", "Server push"]
  ];

  var PERSONA_NOTE = {
    "persona-human": "A person: full trip through the edge, the rendering engine, hydration and the running app.",
    "persona-seo-bot": "A search crawler: robots.txt and sitemap first, then it reads metadata and structured data. Set Rendering to CSR to see why that hurts.",
    "persona-ddos-bot": "An attack bot: stopped at the edge with 429 or 403, or absorbed by the cache. Change Scenario to compare.",
    "persona-ai-agent": "An AI agent in a browser: llms.txt first, then it reads the accessibility tree and calls tools the page declares."
  };

  App.frontendView = function (panel) {
    return App.Diagram.create(panel, {
      tab: "frontend",
      flowId: function (state) { return "fe-" + state.stack.picks.persona.replace("persona-", ""); },
      originPicker: "persona",
      title: "How a page reaches the screen",
      intro: "Follow a page from the build step, through the edge, into the browser's rendering engine and out to your backend. Switch the visitor to see how people, crawlers, attack bots and AI agents take different paths.",
      introExtra: function () { return h("p.persona-note", { "data-persona-note": "" }, PERSONA_NOTE[App.state.stack.picks.persona] || ""); },
      legendKinds: FE_KINDS,
      legendHide: ["wall", "switch"]   // the Frontend tab has no walls or optional switches
    });
  };
})(window);
