/* What a pop-out card adds to its seven sections: a small picture, pros and cons, a map of what it connects to,
   and links that go deeper. Data: node.pic, node.choice (or node.option), node.deeper, in js/catalog/content/cards-*.js. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h;
  function two(s) { var f = s.charAt(0) === "*", p = (f ? s.slice(1) : s).split("|"); return { focal: f, name: p[0], sub: p[1] || "" }; }
  function cell(s, cls) { var t = two(s); return h((cls || "div.cp-box") + (t.focal ? ".focal" : ""), null, h("strong", null, t.name), t.sub ? h("span", null, t.sub) : null); }

  // Every drawing is plain HTML (or a small SVG) so it reflows on a phone and its text stays readable.
  var DRAW = {
    /** ["A|note", ">arrow text", "*B|note"]: a chain, left to right; top to bottom on a phone. */
    flow: function (p) {
      var out = [], label = "";
      p.flow.forEach(function (s, i) {
        if (s.charAt(0) === ">") { label = s.slice(1); return; }
        if (i) out.push(h("div.cp-arrow", null, label ? h("span", null, label) : null, h("i", { "aria-hidden": "true" })));
        label = "";
        out.push(cell(s));
      });
      return h("div.cp-flow", null, out, p.loop ? h("p.cp-loop", null, "↺ " + p.loop) : null);
    },
    /** Layers, top one first. */
    stack: function (p) { return h("div.cp-stack", null, p.stack.map(function (s) { return cell(s); })); },
    /** Two or three columns to compare. */
    split: function (p) { return h("div.cp-split", null, p.split.map(function (c) { var t = two(c[0]); return h("div.cp-col" + (t.focal ? ".focal" : ""), null, h("strong", null, t.name), t.sub ? h("span", null, t.sub) : null, h("ul", null, c[1].map(function (x) { return h("li", null, x); }))); })); },
    /** A table: first row is the header. Cells starting with * are highlighted. */
    rows: function (p) {
      return h("div.cp-rows", null, h("table", null,
        h("thead", null, h("tr", null, p.rows[0].map(function (x) { return h("th", { scope: "col" }, x); }))),
        h("tbody", null, p.rows.slice(1).map(function (r) { return h("tr", null, r.map(function (x) { var f = x.charAt(0) === "*"; return h("td" + (f ? ".focal" : x ? "" : ".empty"), null, f ? x.slice(1) : x); })); }))));
    },
    /** Dots and lines: dots [x, y, label, focal], x 0-320, y 0-150; links [from, to]. */
    dots: function (p) {
      var S = root.SVGH, svg = S.el("svg", { viewBox: "0 0 320 150", "class": "cp-svg", "aria-hidden": "true" });
      (p.links || []).forEach(function (l) { var a = p.dots[l[0]], b = p.dots[l[1]]; S.el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], "class": l[2] ? "on" : "" }, svg); });
      p.dots.forEach(function (d) { S.el("circle", { cx: d[0], cy: d[1], r: 6, "class": d[3] ? "on" : "" }, svg); S.el("text", { x: d[0], y: d[1] - 12, "text-anchor": "middle" }, svg).textContent = d[2]; });
      return svg;
    },
    /** Values over time, 0 to 1. */
    line: function (p) {
      var S = root.SVGH, svg = S.el("svg", { viewBox: "0 0 320 110", "class": "cp-svg", "aria-hidden": "true" }), n = p.line.length;
      S.el("line", { x1: 12, y1: 96, x2: 308, y2: 96 }, svg);
      S.el("path", { d: p.line.map(function (v, i) { return (i ? "L" : "M") + (12 + i / (n - 1) * 296).toFixed(1) + "," + (92 - v * 76).toFixed(1); }).join(" "), "class": "on" }, svg);
      return svg;
    }
  };
  var KINDS = Object.keys(DRAW);

  function picture(n) {
    var p = n.pic;
    if (!p) return null;
    var kind = KINDS.filter(function (k) { return p[k]; })[0];
    return h("figure.card-pic", { "data-card-pic": kind }, DRAW[kind](p), p.cap ? h("figcaption", null, p.cap) : null);
  }

  function choice(n) {
    var c = n.choice || n.option;
    if (!c || !c.pros) return null;
    function list(cls, title, items) { return h("div." + cls, null, h("strong", null, title), h("ul", null, items.map(function (x) { return h("li", null, x); }))); }
    return h("div", { "data-choice": n.id }, h("div.pros-cons", null, list("pros", "👍 Pros", c.pros), list("cons", "👎 Cons", c.cons)),
      c.bestFor ? h("p", null, h("strong", null, "Good fit: "), c.bestFor) : null,
      c.avoid ? h("p", null, h("strong", null, "Look elsewhere if: "), c.avoid) : null);
  }

  /** What comes in, this card, what goes out. */
  function map(n, learn, open) {
    function link(id) { var x = C.nodes[id]; return x ? h("button.btn.small", { type: "button", "data-connect": id, onclick: function () { open(id); } }, (x.icon ? x.icon + " " : "") + App.nodeName(id)) : null; }
    function side(title, ids, none) { return h("div.cm-side", null, h("p.cm-title", null, title), ids.length ? h("div.connect-list", null, ids.map(link)) : h("p.muted", null, none)); }
    return h("div.card-map", null,
      side(learn ? "Builds on" : "Upstream (sends to it)", n.connects.from || [], learn ? "Nothing: start here." : "Nothing upstream: requests start here."),
      h("i.cm-arrow", { "aria-hidden": "true" }),
      h("div.cm-me", null, h("span", { "aria-hidden": "true" }, n.icon), h("strong", null, App.nodeName(n.id))),
      h("i.cm-arrow", { "aria-hidden": "true" }),
      side(learn ? "Leads to" : "Downstream (it sends to)", n.connects.to || [], learn ? (groups(n).length ? "See “Go deeper” below." : "The end of this chain.") : "Nothing downstream: this is where the work ends."));
  }

  // id -> cards whose "deeper" list names it, so a chain can be walked back up
  var parents = null;
  function parentsOf(id) {
    if (!parents) { parents = {}; Object.keys(C.nodes).forEach(function (k) { (C.nodes[k].deeper || []).forEach(function (g) { g.items.forEach(function (it) { (parents[it.id] = parents[it.id] || []).push(k); }); }); }); }
    return (parents[id] || []).filter(function (k, i, a) { return a.indexOf(k) === i; });
  }
  /** Written groups first, then the other options of the same choice, then where it came from, then pictures. */
  function groups(n) {
    var out = (n.deeper || []).slice(), p = SE.pickerOf(C, n.id);
    if (p) out.push({ title: "Other choices: " + p.label, items: p.options.filter(function (o) { return o !== n.id; }).map(function (o) { var c = C.nodes[o].option; return { id: o, line: c && c.summary ? c.summary : "" }; }) });
    var up = parentsOf(n.id).filter(function (k) { return !(n.deeper || []).some(function (g) { return g.items.some(function (it) { return it.id === k; }); }); }).slice(0, 4);
    if (up.length) out.push({ title: "Part of a bigger idea", items: up.map(function (k) { return { id: k, line: "" }; }) });
    return out;
  }
  function deeper(n, open) {
    var gs = groups(n), pics = App.picturesWith ? App.picturesWith(n.id) : [];
    if (!gs.length && !pics.length) return null;
    return h("div.deeper", null, gs.map(function (g) {
      return h("div.deeper-group", null, h("div.deeper-head", null, h("h4", null, g.title),
          g.items.length > 2 && g.title.indexOf("Part of") ? h("button.linkish", { type: "button", "data-flash-group": g.title, onclick: function () { App.Modal.openDeck(g.items.map(function (x) { return x.id; }), g.title); } }, "🃏 Test me on these") : null),
        h("ul.deeper-list", null, g.items.map(function (it) {
          var x = C.nodes[it.id];
          return h("li", null, h("button", { type: "button", "data-deeper": it.id, onclick: function () { open(it.id); } },
            h("span.d-icon", { "aria-hidden": "true" }, x.icon), h("span", null, h("strong", null, App.nodeName(it.id)), it.line ? h("span.d-line", null, it.line) : null)));
        })));
    }), pics.length ? h("div.deeper-group", null, h("h4", null, "See it in a picture"), h("div.connect-list", null, pics.map(function (x) {
      return h("button.btn.small", { type: "button", "data-card-picture": x.key, onclick: function () { App.Modal.close(); App.switchTab(x.tab); App.showPicture(x.tab, x.key); } }, "▣ " + x.title);
    }))) : null);
  }

  /** "Data on the Infrastructure tab" names a place, so make it a link. */
  function tabLink(text, close) {
    var m = /^(?:(.+?) on the )?(.+?) tab\b/.exec(text), t = m && C.tabs.filter(function (x) { return x.title.toLowerCase() === m[2].toLowerCase(); })[0];
    if (!t) return null;
    var l = m[1] && C.layers.filter(function (x) { return x.tab === t.id && !x.hidden && x.title.toLowerCase().indexOf(m[1].toLowerCase()) === 0; })[0];
    return h("button.btn.small", { type: "button", "data-card-tab": t.id, onclick: function () { close(); App.switchTab(t.id, l ? { scrollTo: "band-" + l.id } : { focus: "intro" }); } }, "↗ Go to " + (l ? l.title + " on " : "") + t.title);
  }

  function deckFor(id) {
    var l = C.layers.filter(function (x) { return x.id === C.nodes[id].layer; })[0];
    var ids = Object.keys(C.nodes).filter(function (k) { return C.nodes[k].layer === l.id && !C.nodes[k].none; });
    if (ids.indexOf(id) === -1) ids.unshift(id);
    return { ids: ids, label: l.title, i: ids.indexOf(id), shown: false, hint: false, knew: {}, full: false };
  }
  /** "Flashcards" button for a band. */
  function deckButton(layer) {
    var ids = Object.keys(C.nodes).filter(function (k) { return C.nodes[k].layer === layer.id && !C.nodes[k].none; });
    if (ids.length < 2) return null;
    return h("button.btn.small.flash-btn", { type: "button", "data-flash-deck": layer.id, "data-focus-key": "flash:" + layer.id, "aria-label": "Flashcards: " + layer.title,
      onclick: function (e) { App.Modal.openDeck(ids, layer.title, e.currentTarget); } }, h("span", { "aria-hidden": "true" }, "🃏 "), "Flashcards");
  }

  App.Cards = { picture: picture, choice: choice, map: map, deeper: deeper, groups: groups, tabLink: tabLink, deckFor: deckFor, deckButton: deckButton, kinds: KINDS };
})(window);
