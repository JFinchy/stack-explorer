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
  // DOM and CSSOM are built side by side, so they share one cell
  var STAGES = ["html-doc", ["dom-tree", "cssom"], "render-tree", "layout", "paint", "composite", "hydration"];
  function grade(v, th) { return v <= th[0] ? "good" : v <= th[1] ? "needs-improvement" : "poor"; }
  var GRADE_TEXT = { good: "good", "needs-improvement": "needs improvement", poor: "poor" };
  W["crp-simulator"] = function (box) {
    var s = ws("crp-simulator"), crp = ex("core-web-vitals").crp;
    if (!s.on) s.on = {};
    var v = { lcp: crp.baseline.lcp, inp: crp.baseline.inp, cls: crp.baseline.cls }, stalls = {};
    crp.factors.forEach(function (f) {
      if (!s.on[f.id]) return;
      v.lcp += f.delta.lcp; v.inp += f.delta.inp; v.cls += f.delta.cls; stalls[f.stage] = f;
    });
    v.cls = Math.round(v.cls * 100) / 100;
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
    function stage(id) {
      var st = stalls[id];
      return h("span.crp-stage" + (st ? ".stalled" : ""), { "data-stage": id },
        h("span", null, App.chipName(id).abbr), st ? h("span.crp-stall", null, h("span", { "aria-hidden": "true" }, "⏸ "), "stalls here") : null);
    }
    var pipe = h("ol.crp-pipe", { "aria-label": "Rendering pipeline" }, STAGES.map(function (id) {
      if (Array.isArray(id)) return h("li.crp-par", { "aria-label": "DOM and CSSOM, in parallel" }, id.map(stage));
      return h("li", null, stage(id));
    }));
    box.appendChild(pipe);
    var cards = h("div.cwv", null, [["lcp", "LCP", "Largest Contentful Paint", secs], ["inp", "INP", "Interaction to Next Paint", function (x) { return x + " ms"; }], ["cls", "CLS", "Cumulative Layout Shift", function (x) { return x.toFixed(2); }]].map(function (m) {
      var g = grade(v[m[0]], crp.thresholds[m[0]]);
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
