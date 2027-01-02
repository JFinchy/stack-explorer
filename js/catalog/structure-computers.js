/* Structure for the Computers tab: the parts in the box, how they work together, and how the box reaches
   the rest of the world. Node content is in js/catalog/content/computers.js. */
(function (C) {
  "use strict";

  C.addLayers([
    { id: "pc-case", tab: "computers", title: "1. Open the case",
      blurb: "Before anything can think, something has to hold the parts, feed them power, keep them cool and wake them up.",
      rows: [
        { nodes: ["pc-motherboard", "pc-power"] },
        { nodes: ["pc-cooling", "pc-firmware"] }
      ] },
    { id: "pc-you", tab: "computers", title: "2. You and the machine",
      blurb: "You press something, a program reacts, and the screen changes. The operating system sits in the middle of all three.",
      picture: { key: "computers", label: "Watch it happen inside the box" },
      rows: [
        { spine: "pc-input", left: ["pc-display"], right: ["pc-ports"] },
        { spine: "pc-os" }
      ] },
    { id: "pc-brain", tab: "computers", title: "3. Thinking and remembering",
      blurb: "The processor is so fast that most of the design around it exists to stop it waiting for data.",
      widgets: ["cpu-cycle", "memory-ladder"],
      jumps: [{ tab: "start", layer: "st-computer", label: "The short version: from bits to a computer" }],
      rows: [
        { spine: "pc-cpu", left: ["pc-gpu"], right: ["pc-cores"] },
        { spine: "pc-cache" },
        { spine: "pc-ram", right: ["pc-storage"] }
      ] },
    { id: "pc-home", tab: "computers", title: "4. Onto your own network",
      blurb: "Bytes leave the box as radio waves or electrical pulses, and the first stop is usually a small box in the hallway.",
      picture: { key: "computers-network", label: "Follow a page across the world" },
      widgets: ["packet-wrap"],
      rows: [
        { spine: "pc-nic", left: ["pc-mac"] },
        { spine: "pc-wifi", right: ["pc-switch"] },
        { spine: "pc-router", left: ["pc-nat"] }
      ] },
    { id: "pc-world", tab: "computers", title: "5. Out to the rest of the world",
      blurb: "The internet is thousands of separate networks that agreed to pass each other's packets along, mostly through glass.",
      widgets: ["distance-lab"],
      jumps: [
        { tab: "frontend", layer: "fe-connection", label: "Connection and protocols" },
        { tab: "infra", layer: "edge", label: "What waits at the other end" }
      ],
      rows: [
        { spine: "pc-isp", left: ["pc-dns"] },
        { spine: "pc-backbone", right: ["pc-cables"] },
        { spine: "pc-server" }
      ] },
    { id: "pc-rail", tab: "computers", rail: true, title: "Keep in mind",
      blurb: "Two ideas that explain most slow computers and slow networks.",
      rows: [{ nodes: ["pc-bandwidth", "pc-netlayers"] }] }
  ]);

  C.addWidgets({
    "cpu-cycle": { id: "cpu-cycle", tab: "computers", layer: "pc-brain", title: "Be the processor: fetch, decode, execute",
      intro: "A five-line program that adds two numbers. Step through it and watch what moves between memory and the processor." },
    "memory-ladder": { id: "memory-ladder", tab: "computers", layer: "pc-brain", title: "How far away is the data?",
      intro: "Typical times to fetch something from each place. Switch to human time to feel the gaps: one nanosecond becomes one second." },
    "packet-wrap": { id: "packet-wrap", tab: "computers", layer: "pc-home", title: "What a packet looks like, and who reads which part",
      intro: "Each layer adds its own label around the one inside, like envelopes in envelopes. Choose a device to see which labels it reads." },
    "distance-lab": { id: "distance-lab", tab: "computers", layer: "pc-world", title: "Distance or bandwidth: what are you waiting for?",
      intro: "A new secure connection needs three round trips before the first byte of a page arrives. Change the choices and see which bar shrinks." }
  });

  C.addFlows({
    computers: {
      id: "computers", tab: "computers", origin: "pc-input", okStatus: "done: it is on your screen",
      scenarios: [
        { id: "page", label: "Open a web page", status: "200 OK", statusKind: "ok" },
        { id: "app", label: "Open an app on your computer", status: "200 OK", statusKind: "ok" }
      ],
      segments: [
        { id: "page", kind: "request", type: "request", scenarios: ["page"], stops: [
          { stop: "pc-input", label: "you press Enter", returnLabel: "the page is ready to draw" },
          { stop: "pc-os", label: "the operating system hands the key press to the browser", returnLabel: "the browser is woken with the data" },
          { stop: "pc-cpu", label: "browser code builds a request", returnLabel: "the browser works out the page" },
          { stop: "pc-ram", label: "the request is written in memory", returnLabel: "the reply lands in memory" },
          { stop: "pc-nic", label: "the network card picks it up", returnLabel: "signals become bytes again" },
          { stop: "pc-wifi", label: "sent as radio waves" },
          { stop: "pc-router", label: "your router puts its own address on it", returnLabel: "the router remembers it was for you" },
          { stop: "pc-isp", label: "your provider passes it on" },
          { stop: "pc-backbone", label: "routers hand it from network to network" },
          { stop: "pc-server", label: "another computer answers", works: true }
        ] },
        { id: "app", kind: "build", type: "pipeline", scenarios: ["app"], stops: [
          { stop: "pc-input", label: "you double-click an icon" },
          { stop: "pc-os", label: "the operating system finds the program" },
          { stop: "pc-storage", label: "its file is read from the drive" },
          { stop: "pc-ram", label: "copied into memory, where it can run" },
          { stop: "pc-cache", label: "the busy parts are kept close" },
          { stop: "pc-cpu", label: "instructions run" }
        ] },
        { id: "draw", kind: "render", type: "oneway",
          stops: [{ stop: "pc-cpu" }, { stop: "pc-gpu" }, { stop: "pc-display" }],
          label: "the graphics chip draws it and the screen lights up" }
      ]
    }
  });
})(window.CATALOG);
