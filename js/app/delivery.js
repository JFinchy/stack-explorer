/* Delivery tab: the same Diagram view, following one code change from a laptop to production.
   The request lane is the change moving forward; the return lane is feedback to the developer. */
(function (root) {
  "use strict";
  var App = root.App, h = App.h;

  var DL_KINDS = [
    ["request", "Change moving toward production"], ["response", "Feedback to the developer"],
    ["build", "Release automation"], ["event", "Metrics and alerts"]
  ];

  var CHANGE_NOTE = {
    "change-feature": "A new feature: the full path, ending behind a feature flag so it can be released to users gradually.",
    "change-hotfix": "A production bug fix: the same pipeline, kept fast by keeping the change tiny. Try Branching strategy = GitFlow.",
    "change-deps": "A bot's dependency update: no local hooks, the bot opens the pull request and safe updates can merge themselves."
  };

  App.deliveryView = function (panel) {
    return App.Diagram.create(panel, {
      tab: "delivery",
      flowId: "delivery",
      originPicker: "change",
      title: "How a change reaches production",
      intro: "Follow one code change from a laptop through review, CI, versioning and deploy, to users and back. Pick the branching, release and deployment strategies, and switch the scenario to see where a change gets stopped.",
      introExtra: function () { return h("p.persona-note", { "data-change-note": "" }, CHANGE_NOTE[App.state.stack.picks.change] || ""); },
      legendKinds: DL_KINDS,
      legendHide: ["wall"],
      routeTitle: "The change, step by step",
      nextText: "Next change shortly.",
      hopWords: { request: "Change", response: "Feedback", build: "Automation", event: "Alert" },
      pills: {
        word: "Check results",
        legend: [[["✓ pass", "✓ live"], "Check pills: passed or released"],
          [["✗ fail", "✗ rollback"], "Check pills: failed, blocked or rolled back (hover a chip for full text)"]]
      }
    });
  };
})(window);
