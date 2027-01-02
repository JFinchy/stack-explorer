/* Structure for the Start here tab: the whole journey from a want, down to bits, out to many users and on to AI.
   Each band links into the tab that goes deeper. Node content is in js/catalog/content/start-nodes.js. */
(function (C) {
  "use strict";

  C.addLayers([
    { id: "st-computer", tab: "start", title: "1. From bits to a computer",
      blurb: "It starts with someone who wants something. A computer can only help by turning that want into numbers and following instructions.",
      widgets: ["bit-view"],
      jumps: [{ tab: "computers", label: "Every part, and how they work together" }],
      rows: [
        { spine: "st-you" },
        { spine: "st-bits" },
        { spine: "st-cpu", left: ["st-memory"], right: ["st-storage"] },
        { spine: "st-program" }
      ] },
    { id: "st-network", tab: "start", title: "2. Sharing a network",
      blurb: "One computer is useful. Computers that can send bytes to each other are far more useful, once they agree on rules.",
      jumps: [{ tab: "computers", layer: "pc-home", label: "From your computer to the world" }, { tab: "frontend", layer: "fe-connection", label: "Connection and protocols" }],
      rows: [
        { spine: "st-address", left: ["st-names"] },
        { spine: "st-protocols" }
      ] },
    { id: "st-serve", tab: "start", title: "3. Serving other people",
      blurb: "Put your program on a computer that stays on, let others send it requests, and remember what they tell you.",
      jumps: [{ tab: "containers", label: "Docker and Kubernetes" }, { tab: "infra", layer: "compute", label: "Compute" }, { tab: "frontend", layer: "fe-engine", label: "What the browser does" }],
      rows: [
        { spine: "st-server", left: ["st-client"] },
        { spine: "st-database" }
      ] },
    { id: "st-scale", tab: "start", title: "4. Fixing scale",
      blurb: "One server and one database run out. Each fix below answers a different kind of \"too much\", and each adds a new way to break.",
      jumps: [{ tab: "infra", layer: "load-balancing", label: "See it on AWS" }, { tab: "system-design", label: "System design questions" }],
      rows: [
        { spine: "st-load-balancer" },
        { spine: "st-cache" },
        { spine: "st-queue" },
        { spine: "st-copies" }
      ] },
    { id: "st-data", tab: "start", title: "5. Data shaped to what people want",
      blurb: "People want different things from data: find one item, see what is near, rank, search, connect. Each want has a shape that answers it fast.",
      widgets: ["need-explorer"],
      jumps: [{ tab: "infra", layer: "data", label: "Databases on AWS" }],
      rows: [
        { nodes: ["ds-hash", "ds-btree"] },
        { nodes: ["ds-log", "ds-sorted-set"] },
        { nodes: ["ds-inverted", "ds-geo"] },
        { nodes: ["ds-graph", "ds-vector"] }
      ] },
    { id: "st-beyond", tab: "start", title: "6. Running it, protecting it, adding AI",
      blurb: "Working once is the start. It has to change safely, survive attackers, and increasingly it uses models that predict.",
      jumps: [{ tab: "delivery", label: "Delivery" }, { tab: "security", label: "Security" }, { tab: "ai", label: "AI for developers" }, { tab: "llm", label: "How an LLM works" }],
      rows: [
        { spine: "st-shipping" },
        { spine: "st-protecting" },
        { spine: "st-intelligence" }
      ] },
    { id: "st-rail", tab: "start", rail: true, title: "Keep in mind",
      blurb: "Two ideas that apply at every step.",
      rows: [{ nodes: ["st-latency", "st-tradeoffs"] }] }
  ]);

  C.addWidgets({
    "bit-view": { id: "bit-view", tab: "start", layer: "st-computer", title: "Your words as bytes and bits",
      intro: "Type something. This is what the computer actually stores and sends (UTF-8 encoding)." },
    "need-explorer": { id: "need-explorer", tab: "start", layer: "st-data", title: "What do you want? Pick a need",
      intro: "Choose something a person wants and see which data structure answers it, and which database gives you that structure." }
  });

  C.addFlows({
    start: {
      id: "start", tab: "start", origin: "st-you", okStatus: "you have seen the whole journey",
      scenarios: [{ id: "journey", label: "The whole journey", status: "200 OK", statusKind: "ok" }],
      segments: [
        { id: "journey", kind: "request", type: "pipeline", stops: [
          { stop: "st-you", label: "someone wants something" },
          { stop: "st-bits", label: "it becomes numbers" },
          { stop: "st-cpu", label: "instructions work on the numbers" },
          { stop: "st-program", label: "a program, run by the operating system" },
          { stop: "st-address", label: "it gets an address on a network" },
          { stop: "st-protocols", label: "both sides follow the same rules" },
          { stop: "st-server", label: "other people send it requests" },
          { stop: "st-database", label: "it remembers" },
          { stop: "st-load-balancer", label: "too many requests: add servers" },
          { stop: "st-cache", label: "same answers again: keep copies close" },
          { stop: "st-queue", label: "slow work: do it later" },
          { stop: "st-copies", label: "too much data: copy and split it" },
          { stop: "st-shipping", label: "change it without breaking it" },
          { stop: "st-protecting", label: "keep attackers out" },
          { stop: "st-intelligence", label: "let a model handle the fuzzy parts" }
        ] }
      ]
    }
  });
})(window.CATALOG);
