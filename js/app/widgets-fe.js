/* Frontend tab widgets: rendering & hydration timeline, critical rendering path & Core Web Vitals, storage matrix.
   Data comes from CATALOG extras (render-* timeline, core-web-vitals crp, storage-* storage). Static when motion is off. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, h = App.h, S = root.SVGH;
  var W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function ex(id) { return (C.nodes[id] && C.nodes[id].extras) || {}; }
  function learn(id, text) { return h("button.linkish", { type: "button", onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget }); } }, text || "Learn more about " + App.nodeName(id)); }
  function secs(ms) { return (ms / 1000).toFixed(1) + " s"; }

  // 1. Rendering & hydration timeline --------------------------------------------
  // Compares rendering strategies on the same page and network: TTFB, FCP, LCP, TTI.
  var MARKS = [["ttfb", "TTFB", "first byte of HTML arrives"], ["fcp", "FCP", "first content painted"], ["lcp", "LCP", "main content painted"], ["tti", "TTI", "page responds to taps"]];
  W["hydration-timeline"] = function (box) {
    var s = ws("hydration-timeline");
    var all = C.pickers.render.options;
    if (!s.compare) s.compare = ["render-csr", "render-streaming-ssr", "render-islands"];
    var cur = App.state.stack.picks.render;
    var shown = s.compare.slice();
    if (shown.indexOf(cur) === -1) shown.push(cur);
    shown = all.filter(function (id) { return shown.indexOf(id) !== -1; });
    // leave room after the slowest TTI so every row shows its "usable" stretch
    var maxT = Math.max.apply(null, shown.map(function (id) { return ex(id).timeline.tti; }).concat([1000])) * 1.12;
    var chooser = h("div.mini-tabs", { role: "group", "aria-label": "Strategies to compare" }, all.map(function (id) {
      var on = s.compare.indexOf(id) !== -1, isCur = id === cur;
      if (isCur) return h("button", { type: "button", "aria-pressed": "true", "aria-disabled": "true", "data-focus-key": "ht:" + id,
        title: "Always shown: it is your current Rendering pick" }, App.chipName(id).abbr + " (your pick)");
      return h("button", { type: "button", "aria-pressed": on ? "true" : "false", "data-focus-key": "ht:" + id, onclick: function () {
        if (on) { if (s.compare.length > 1) s.compare.splice(s.compare.indexOf(id), 1); } else s.compare.push(id);
        var list = all.filter(function (x) { return x === cur || s.compare.indexOf(x) !== -1; });
        var fastest = list.slice().sort(function (a, b) { return ex(a).timeline.tti - ex(b).timeline.tti; })[0];
        App.announce("Comparing " + list.map(function (x) { return App.chipName(x).abbr; }).join(", ") + ". " + App.chipName(fastest).full + " is usable first, at " + secs(ex(fastest).timeline.tti) + ".");
        App.emit({ type: "widget" });
      } }, App.chipName(id).abbr);
    }));
    box.appendChild(chooser);
    box.appendChild(h("p.ht-key", null, MARKS.map(function (m) { return h("span", null, h("strong", null, m[1]), ": " + m[2]); })));
    var rows = h("div.ht-rows");
    shown.forEach(function (id) {
      var t = ex(id).timeline, isCur = id === cur;
      var track = h("div.ht-track", { role: "img", "aria-label": App.nodeName(id) + ": " + MARKS.map(function (m) { return m[1] + " (" + m[2] + ") " + secs(t[m[0]]); }).join(", ") });
      // what the visitor sees: blank until FCP, content but frozen until TTI, then usable
      track.appendChild(h("span.ht-seg.blank", { style: { width: (t.fcp / maxT * 100) + "%" } }));
      track.appendChild(h("span.ht-seg.frozen", { style: { left: (t.fcp / maxT * 100) + "%", width: (Math.max(0, t.tti - t.fcp) / maxT * 100) + "%" } }));
      track.appendChild(h("span.ht-seg.usable", { style: { left: (t.tti / maxT * 100) + "%", right: "0" } }));
      MARKS.forEach(function (m, i) {
        track.appendChild(h("span.ht-mark.m-" + m[0], { title: m[1] + " " + secs(t[m[0]]) + ": " + m[2], style: { left: (t[m[0]] / maxT * 100) + "%", top: (i % 2 ? 22 : 0) + "px" } }, m[1]));
      });
      rows.appendChild(h("div.ht-row" + (isCur ? ".current" : ""), { "data-ht": id },
        h("div.ht-name", null, App.nodeName(id), isCur ? h("span.ht-badge", null, "your pick") : null),
        track,
        h("p.ht-note", null, MARKS.map(function (m) { return m[1] + " " + secs(t[m[0]]); }).join(" · ") + ". " + t.note)));
    });
    box.appendChild(rows);
    box.appendChild(h("div.ht-legend", { "aria-hidden": "true" },
      h("span", null, h("i.blank"), "blank screen"), h("span", null, h("i.frozen"), "visible but not interactive yet"), h("span", null, h("i.usable"), "usable")));
    var best = shown.slice().sort(function (a, b) { return ex(a).timeline.tti - ex(b).timeline.tti; })[0];
    box.appendChild(h("div.readout", { "data-ht": "result" }, h("span.big", null, App.chipName(best).full), " becomes usable first (" + secs(ex(best).timeline.tti) + "). Illustrative numbers: same page, mid-range phone, 4G."));
  };

  // 2. Critical rendering path & Core Web Vitals ------------------------------
  // Parallel HTML→DOM and CSS→CSSOM lanes converge at Render Tree → Layout → Paint → Composite → Hydration.
  function grade(v, th) { return v <= th[0] ? "good" : v <= th[1] ? "needs-improvement" : "poor"; }
  var GRADE_TEXT = { good: "good", "needs-improvement": "needs improvement", poor: "poor" };
  var CRP_NODES = [
    { id: "html-doc", x: 20, y: 100, w: 68, h: 52, role: "input", tag: "INPUT", name: "HTML", sub: "bytes→tags", rank: 0 },
    { id: "dom-tree", x: 112, y: 52, w: 76, h: 52, role: "store", tag: "TREE", name: "DOM", sub: "elements", rank: 1 },
    { id: "cssom", x: 112, y: 148, w: 76, h: 52, role: "store", tag: "TREE", name: "CSSOM", sub: "cascade", rank: 1 },
    { id: "render-tree", x: 212, y: 100, w: 84, h: 52, role: "backend", tag: "MERGE", name: "Render tree", sub: "visible box", rank: 2 },
    { id: "layout", x: 316, y: 100, w: 72, h: 52, role: "backend", tag: "GEOM", name: "Layout", sub: "x, y, size", rank: 3 },
    { id: "paint", x: 404, y: 100, w: 68, h: 52, role: "backend", tag: "RASTER", name: "Paint", sub: "pixels", rank: 4 },
    { id: "composite", x: 488, y: 100, w: 76, h: 52, role: "backend", tag: "GPU", name: "Composite", sub: "layers", rank: 5 },
    { id: "hydration", x: 580, y: 100, w: 76, h: 52, role: "backend", tag: "JS", name: "Hydration", sub: "handlers", rank: 6 }
  ];
  var CRP_EDGES = [
    { from: "html-doc", to: "dom-tree", d: "M 88,120 H 94 Q 100,120 100,114 V 84 Q 100,78 106,78 H 112" },
    { from: "html-doc", to: "cssom", d: "M 88,132 H 94 Q 100,132 100,138 V 168 Q 100,174 106,174 H 112" },
    { from: "dom-tree", to: "render-tree", d: "M 188,78 H 194 Q 200,78 200,84 V 114 Q 200,120 206,120 H 212" },
    { from: "cssom", to: "render-tree", d: "M 188,174 H 194 Q 200,174 200,168 V 138 Q 200,132 206,132 H 212" },
    { from: "render-tree", to: "layout", d: "M 296,126 H 316" },
    { from: "layout", to: "paint", d: "M 388,126 H 404" },
    { from: "paint", to: "composite", d: "M 472,126 H 488" },
    { from: "composite", to: "hydration", d: "M 564,126 H 580" }
  ];
  function crpSvg(stalls, grades) {
    var Wd = 676, H = 276;
    var svg = S.el("svg", {
      viewBox: "0 0 " + Wd + " " + H, "class": "dd-svg", role: "img",
      "aria-labelledby": "crp-svg-title crp-svg-desc",
      style: "min-width:" + Wd + "px"
    });
    S.el("title", { id: "crp-svg-title" }, svg).textContent = "Browser critical rendering path";
    var stallList = Object.keys(stalls);
    S.el("desc", { id: "crp-svg-desc" }, svg).textContent = stallList.length
      ? "Rendering pipeline stalled at " + stallList.map(function (id) { return App.chipName(id).abbr; }).join(", ") + "."
      : "Parallel HTML to DOM and CSS to CSSOM lanes converge at Render Tree, followed by Layout, Paint, Composite, and Hydration.";
    var defs = S.el("defs", null, svg);
    [["muted", "dd-m-muted"], ["accent", "dd-m-accent"]].forEach(function (pair) {
      var m = S.el("marker", { id: "crp-m-" + pair[0], viewBox: "0 0 8 6", refX: 7, refY: 3, markerWidth: 8, markerHeight: 6, orient: "auto", "class": pair[1] }, defs);
      S.el("polygon", { points: "0 0, 8 3, 0 6" }, m);
    });
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);

    // 1. Flat zones
    var gZ = S.el("g", null, svg);
    [
      { x: 12, y: 16, w: 292, h: 196, mw: 124, lbl: "PARSE & TREE BUILD" },
      { x: 308, y: 16, w: 356, h: 196, mw: 148, lbl: "PIXELS & INTERACTIVITY" }
    ].forEach(function (z) {
      S.el("rect", { x: z.x, y: z.y, width: z.w, height: z.h, rx: 8, "class": "dd-zone" }, gZ);
      S.el("rect", { x: z.x + 12, y: z.y + 4, width: z.mw, height: 12, rx: 2, "class": "dd-zone-mask" }, gZ);
      S.el("text", { x: z.x + 12 + z.mw / 2, y: z.y + 13, "text-anchor": "middle", "class": "dd-zone-label" }, gZ).textContent = z.lbl;
    });

    // Determine earliest stalled rank to highlight cascading downstream delay
    var rankOf = {}; CRP_NODES.forEach(function (n) { rankOf[n.id] = n.rank; });
    var minStallRank = 99;
    stallList.forEach(function (id) { if (rankOf[id] != null && rankOf[id] < minStallRank) minStallRank = rankOf[id]; });

    // 2. Orthogonal connectors (drawn BEFORE nodes)
    var gE = S.el("g", null, svg);
    CRP_EDGES.forEach(function (e) {
      var delayed = rankOf[e.from] >= minStallRank || !!stalls[e.to];
      S.el("path", {
        d: e.d,
        "class": delayed ? "dd-edge-delay" : "dd-edge",
        "marker-end": "url(#crp-m-" + (delayed ? "accent" : "muted") + ")"
      }, gE);
    });

    // 3. Stage nodes
    var gN = S.el("g", null, svg);
    CRP_NODES.forEach(function (n) {
      var st = stalls[n.id];
      var g = S.el("g", { "class": "dd-node crp-stage role-" + n.role + (st ? " stalled" : ""), "data-stage": n.id }, gN);
      S.el("rect", { x: n.x, y: n.y, width: n.w, height: n.h, rx: 6, "class": "dd-node-mask" }, g);
      S.el("rect", { x: n.x, y: n.y, width: n.w, height: n.h, rx: 6, "class": "dd-node-box" }, g);
      var tagW = Math.max(24, Math.ceil((n.tag.length * 7 * 0.74 + 8) / 4) * 4);
      S.el("rect", { x: n.x + 6, y: n.y + 5, width: tagW, height: 11, rx: 2, "class": "dd-tag-box" }, g);
      S.el("text", { x: n.x + 6 + tagW / 2, y: n.y + 13, "text-anchor": "middle", "class": "dd-tag-text" }, g).textContent = n.tag;
      S.el("text", { x: n.x + n.w / 2, y: n.y + 31, "text-anchor": "middle", "class": "dd-name", style: "font-size:11px" }, g).textContent = n.name;
      S.el("text", { x: n.x + n.w / 2, y: n.y + 44, "text-anchor": "middle", "class": "dd-sub" }, g).textContent = n.sub;
      if (st) {
        var bw = 64, bx = Math.round(n.x + (n.w - bw) / 2), by = n.y - 18;
        S.el("rect", { x: bx, y: by, width: bw, height: 14, rx: 2, "class": "dd-badge-stall" }, g);
        S.el("text", { x: bx + bw / 2, y: by + 10, "text-anchor": "middle", "class": "dd-badge-stall-txt" }, g).textContent = "⏸ STALLED";
      }
    });

    // 4. Web Vitals impact markers under Layout / Paint / Hydration
    [
      { key: "cls", label: "CLS", cx: 352, w: 36 },
      { key: "lcp", label: "LCP", cx: 438, w: 36 },
      { key: "inp", label: "INP", cx: 618, w: 36 }
    ].forEach(function (m) {
      var warn = grades[m.key] !== "good";
      S.el("rect", { x: m.cx - m.w / 2, y: 168, width: m.w, height: 16, rx: 2, "class": "dd-cwv-tag" + (warn ? " warn" : "") }, svg);
      S.el("text", { x: m.cx, y: 179, "text-anchor": "middle", "class": "dd-cwv-txt" + (warn ? " warn" : "") }, svg).textContent = m.label;
    });

    // 5. Horizontal bottom legend strip
    var ly = 228;
    S.el("line", { x1: 16, y1: ly, x2: Wd - 16, y2: ly, "class": "dd-legend-rule" }, svg);
    S.el("text", { x: 16, y: ly + 24, "class": "dd-legend-head" }, svg).textContent = "LEGEND";
    [
      { kind: "box", cls: "role-backend", x: 88, txt: "Rendering stage" },
      { kind: "box", cls: "role-focal", x: 232, txt: "Stalled stage" },
      { kind: "line", cls: "dd-edge-delay", x: 368, txt: "Cascading delay" },
      { kind: "line", cls: "dd-edge", x: 520, txt: "Normal handoff" }
    ].forEach(function (it) {
      if (it.kind === "box") S.el("rect", { x: it.x, y: ly + 15, width: 18, height: 12, rx: 3, "class": "dd-node-box " + it.cls, style: it.cls === "role-focal" ? "fill:var(--dd-accent-tint);stroke:var(--dd-accent)" : "fill:#161f3b;stroke:var(--dd-ink)" }, svg);
      else S.el("line", { x1: it.x, y1: ly + 21, x2: it.x + 20, y2: ly + 21, "class": it.cls }, svg);
      S.el("text", { x: it.x + 26, y: ly + 24, "class": "dd-legend-txt" }, svg).textContent = it.txt;
    });

    return h("div.dd-fig", null, h("div.dd-svg-scroll", null, svg));
  }
  W["crp-simulator"] = function (box) {
    var s = ws("crp-simulator"), crp = ex("core-web-vitals").crp;
    if (!s.on) s.on = {};
    var v = { lcp: crp.baseline.lcp, inp: crp.baseline.inp, cls: crp.baseline.cls }, stalls = {};
    crp.factors.forEach(function (f) {
      if (!s.on[f.id]) return;
      v.lcp += f.delta.lcp; v.inp += f.delta.inp; v.cls += f.delta.cls; stalls[f.stage] = f;
    });
    v.cls = Math.round(v.cls * 100) / 100;
    var grades = {
      lcp: grade(v.lcp, crp.thresholds.lcp),
      inp: grade(v.inp, crp.thresholds.inp),
      cls: grade(v.cls, crp.thresholds.cls)
    };
    box.appendChild(h("fieldset.crp-toggles", null, h("legend", null, "Common mistakes"),
      crp.factors.map(function (f) {
        return h("label.crp-toggle", null, h("input", { type: "checkbox", "data-focus-key": "crp:" + f.id, "data-crp": f.id, checked: s.on[f.id] ? true : null,
          onchange: function (e) {
            s.on[f.id] = e.target.checked;
            var nv = { lcp: crp.baseline.lcp, inp: crp.baseline.inp, cls: crp.baseline.cls };
            crp.factors.forEach(function (g) { if (s.on[g.id]) { nv.lcp += g.delta.lcp; nv.inp += g.delta.inp; nv.cls += g.delta.cls; } });
            nv.cls = Math.round(nv.cls * 100) / 100;
            App.announce("LCP " + secs(nv.lcp) + ", " + GRADE_TEXT[grade(nv.lcp, crp.thresholds.lcp)] + "; INP " + nv.inp + " ms, " + GRADE_TEXT[grade(nv.inp, crp.thresholds.inp)] +
              "; CLS " + nv.cls.toFixed(2) + ", " + GRADE_TEXT[grade(nv.cls, crp.thresholds.cls)] + ".");
            App.emit({ type: "widget" });
          } }), " " + f.label);
      })));
    box.appendChild(crpSvg(stalls, grades));
    var cards = h("div.cwv", null, [["lcp", "LCP", "Largest Contentful Paint", secs], ["inp", "INP", "Interaction to Next Paint", function (x) { return x + " ms"; }], ["cls", "CLS", "Cumulative Layout Shift", function (x) { return x.toFixed(2); }]].map(function (m) {
      var g = grades[m[0]];
      return h("div.cwv-card." + g, { "data-cwv": m[0], "data-grade": g, title: m[2] },
        h("span.cwv-key", null, m[1]), h("span.cwv-val", null, m[3](v[m[0]])), h("span.cwv-grade", null, GRADE_TEXT[g]));
    }));
    box.appendChild(cards);
    var on = crp.factors.filter(function (f) { return s.on[f.id]; });
    box.appendChild(h("div.readout", { "data-crp": "result", role: "status" }, on.length
      ? on.map(function (f) { return h("p", null, h("strong", null, f.label + ": "), f.explain); })
      : h("p", null, "A healthy page: all three metrics are within Google's \u201cgood\u201d limits, which at least 3 in 4 visits must meet: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1. Tick a mistake to see what moves.")));
    box.appendChild(learn("core-web-vitals", "Learn more about Core Web Vitals"));
  };

  // 3. Storage & caching matrix -------------------------------------------------
  var COLS = [["capacity", "Capacity"], ["persistence", "How long it lasts"], ["access", "Who can read it"], ["blocks", "Blocks the page?"], ["sentToServer", "Sent to the server?"]];
  W["storage-matrix"] = function (box) {
    var cur = App.state.stack.picks.storage;
    box.appendChild(h("p.widget-intro", null, "Click a name to pick it for your stack. Rule of thumb: session ids in HttpOnly cookies, app data in IndexedDB, offline files in the Cache API, never tokens in localStorage."));
    var table = h("table.storage-matrix", null,
      h("caption.sr-only", null, "Browser storage options compared"),
      h("thead", null, h("tr", null, h("th", { scope: "col" }, "Storage"), COLS.map(function (c) { return h("th", { scope: "col" }, c[1]); }))),
      h("tbody", null, C.pickers.storage.options.map(function (id) {
        var st = ex(id).storage || {}, isCur = id === cur;
        return h("tr" + (isCur ? ".current" : ""), { "data-storage": id },
          h("th", { scope: "row" }, h("button.linkish", { type: "button", "data-focus-key": "sm:" + id, "aria-pressed": isCur ? "true" : "false",
            onclick: function () { App.pendingFocus = "sm:" + id; App.setPick("storage", id); } }, App.nodeName(id)),
            isCur ? h("span.ht-badge", null, "your pick") : null),
          COLS.map(function (c) { return h("td" + ((c[0] === "sentToServer" || c[0] === "blocks") && /^yes/i.test(st[c[0]] || "") ? ".warn" : ""), null, st[c[0]] || ""); }));
      })));
    box.appendChild(h("div.table-scroll", { tabindex: "0", role: "region", "aria-label": "Storage comparison table" }, table));
  };
})(window);
