/* Node modal: seven sections plus card picture, pros and cons and deeper links (cards.js), flashcards, connect-link history, focus trap via <dialog>, focus restoration chain. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h;
  var dlg, history = [], opener = null, downOnBackdrop = false, deck = null;

  var SECTION_TITLES = ["In plain English", "Why it exists", "Analogy", "How it connects", "Config example", "Gotchas"];

  function init() {
    dlg = document.getElementById("modal");
    dlg.addEventListener("pointerdown", function (e) { downOnBackdrop = e.target === dlg; });
    dlg.addEventListener("click", function (e) {
      if (e.target === dlg && downOnBackdrop) close();
      downOnBackdrop = false;
    });
    dlg.addEventListener("cancel", function (e) { e.preventDefault(); close(); });
    dlg.addEventListener("keydown", trapTab);
    App.on(function () { if (dlg.open && history.length) render(history[history.length - 1], true); });
  }

  /** <dialog> showModal makes the page inert; keep Tab cycling inside the dialog too. */
  function trapTab(e) {
    if (e.key !== "Tab") return;
    var f = Array.prototype.filter.call(dlg.querySelectorAll("button, [href], input, select, textarea, summary, [tabindex]:not([tabindex='-1'])"), App.isVisible);
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function open(nodeId, opts) {
    opts = opts || {};
    if (!C.nodes[nodeId]) return;
    if (!dlg.open) {
      var src = opts.opener || document.activeElement;
      opener = { el: src, key: App.focusKeyOf(src), node: opts.fromNode || nodeId, picker: opts.picker || null, layer: opts.layer || null };
      history = [];
      deck = null;
    }
    history.push(nodeId);
    // with flashcards switched on, a card you open starts covered; cards you reach from inside it do not
    if (App.state.flash && !deck && history.length === 1) deck = App.Cards.deckFor(nodeId);
    show();
  }
  /** Flashcards for a list of nodes, starting at the first one. */
  function openDeck(ids, label, src) {
    if (!dlg.open) { opener = { el: src, key: App.focusKeyOf(src), node: ids[0], picker: null, layer: (C.nodes[ids[0]] || {}).layer }; }
    App.state.flash = true;
    history = [ids[0]];
    deck = { ids: ids.slice(), label: label, i: 0, shown: false, hint: false, knew: {}, full: false };
    show();
  }
  function show() {
    render(history[history.length - 1], false);
    if (!dlg.open) dlg.showModal();
    var t = dlg.querySelector("[data-flash-main]") || dlg.querySelector("#modal-title");
    if (t) t.focus();
  }

  function back() {
    if (history.length > 1) { history.pop(); show(); }
  }

  function close() {
    if (!dlg.open) return;
    dlg.close();
    var o = opener; opener = null; history = []; deck = null;
    restore(o);
  }

  /** Focus fallback chain: opener → same focus key → diagram chip → owning picker → band heading. */
  function restore(o) {
    if (!o) return;
    if (o.el && o.el.isConnected && App.isVisible(o.el)) { o.el.focus(); return "opener"; }
    if (App.restoreFocus(o.key)) return "focus-key";
    var chip = document.querySelector('.tab-panel:not([hidden]) [data-node="' + App.cssEscape(o.node) + '"].chip, .tab-panel:not([hidden]) [data-node="' + App.cssEscape(o.node) + '"].wall');
    if (chip && App.isVisible(chip)) { chip.focus(); return "chip"; }
    var p = o.picker || (SE.pickerOf(C, o.node) || {}).id;
    if (p) {
      var dot = document.querySelector('.tab-panel:not([hidden]) [data-picker="' + p + '"] [aria-checked="true"]');
      if (dot && App.isVisible(dot)) { dot.focus(); return "picker"; }
    }
    var layer = o.layer || (C.nodes[o.node] || {}).layer;
    var head = document.querySelector('.tab-panel:not([hidden]) #band-' + layer + ' h2');
    if (head && App.isVisible(head)) { head.focus(); return "band"; }
    var main = document.getElementById("main"); if (main) main.focus();
    return "main";
  }

  function statusLine(id) {
    var view = App.views[(C.nodes[id] || {}).tab];
    var hop = view && view.hopFor ? view.hopFor(id) : null;
    if (!hop || !hop.statuses) return null;
    var parts = [];
    if (hop.statuses.ok) parts.push(h("span", null, "Success at this hop: ", h("span.status-inline", null, hop.statuses.ok.join(", "))));
    if (hop.statuses.err) parts.push(h("span", null, (parts.length ? " · " : "") + "Errors that start here: ", h("span.status-inline", null, hop.statuses.err.join(", "))));
    return h("p", null, parts);
  }

  function notices(n) {
    var out = [];
    var stack = App.state.stack;
    var ab = SE.absence(C, stack, n.id);
    if (ab && ab.reason === "not-selected") {
      var p = C.pickers[ab.picker];
      out.push(h("div.notice", { role: "note" },
        h("p", null, h("strong", null, ab.picker === "persona" ? "Not the current visitor. " : "Not in your stack right now. "), (p ? p.label : "This picker") + " is set to " + App.nodeName(stack.picks[ab.picker]) + "."),
        h("button.btn.primary", { type: "button", "data-focus-key": "use-in-stack", onclick: function () {
          App.setPick(ab.picker, n.id);
          var btn = dlg.querySelector("#modal-title"); if (btn) btn.focus();
        } }, ab.picker === "persona" ? "Switch to this visitor" : "Use this in my stack")));
    } else if (ab && (ab.reason === "picker-hidden" || ab.reason === "not-applicable")) {
      out.push(h("div.notice", { role: "note" },
        h("p", null, h("strong", null, "Does not apply to your stack right now. "), "It applies when " + SE.describe(C, ab.when) + ".")));
    }
    var tgl = n.optional ? SE.toggleForNode(C, n.id) : null;
    if (tgl && !SE.isOn(C, stack, tgl)) {
      out.push(h("div.notice.off", { role: "note" },
        h("p", null, h("strong", null, "Switched off in your stack. "), "The request skips it."),
        h("button.btn.primary", { type: "button", "data-focus-key": "turn-on:" + tgl, onclick: function () {
          App.setToggle(tgl, true);
          var t = dlg.querySelector("#modal-title"); if (t) t.focus();
        } }, "Turn it back on")));
    }
    var view = App.views[n.tab];
    var skip = view && view.skipReason ? view.skipReason(n.id) : null;
    if (skip) out.push(h("div.notice", { role: "note" }, h("p", null, h("strong", null, "Skipped on the current route. "), skip)));
    return out;
  }

  function section(i, title, body) {
    return h("section.modal-section", { "data-section": String(i) }, h("h3", null, title), body);
  }
  function extra(id, title, body) {
    return body ? h("section.modal-section", { "data-extra": id }, h("h3", null, title), body) : null;
  }

  var LEARN = ["start", "computers", "containers", "llm"];   // tabs read in order, rather than a live request path
  var SEVEN = { ai: "Tools and standards", llm: "Tools and standards", containers: "Tools and standards", start: "Go deeper", computers: "Go deeper",
    security: "Security standards and cloud controls", delivery: "Ecosystem / tools and standards" };

  function head(n, titleName, extras) {
    return h("div.modal-head", null,
      history.length > 1 ? h("button.btn.small", { type: "button", id: "modal-back", onclick: back, "aria-label": "Back to " + App.nodeName(history[history.length - 2]) }, "← Back") : null,
      h("h2#modal-title", { tabindex: "-1" }, h("span", { "aria-hidden": "true" }, n.icon || ""), titleName, h("span.sr-only", null, ", "),
        h("span.kind-badge." + n.kind, null, n.kind)),
      h("div.modal-tools", null, extras,
        h("button.btn.small", { type: "button", id: "modal-close", "aria-label": "Close", onclick: close }, "✕")));
  }

  function trail() {
    if (history.length < 2) return null;
    var from = Math.max(0, history.length - 5);
    return h("nav.card-trail", { "aria-label": "How you got here" }, from ? h("span.muted", null, "…") : null, history.slice(from).map(function (id, k) {
      var at = from + k, last = at === history.length - 1, n = C.nodes[id];
      return [k ? h("span.muted", { "aria-hidden": "true" }, "›") : null, last ? h("span", { "aria-current": "page" }, n.short || n.name)
        : h("button.linkish", { type: "button", "data-trail": String(at), onclick: function () { history.length = at + 1; show(); } }, n.short || n.name)];
    }));
  }

  function render(nodeId, keepScroll) {
    var n = C.nodes[nodeId];
    if (deck && !deck.full) { renderFlash(); return; }
    var body = dlg.querySelector(".modal-body");
    var scroll = keepScroll && body ? body.scrollTop : 0;
    var isFe = !!n.standard && !n.gcp;   // Frontend and Delivery explain the ecosystem standard, not a GCP equivalent
    var gcpOn = App.state.cloud === "gcp" && n.gcp;
    var titleName = gcpOn ? n.gcp.name : n.name;
    var learn = LEARN.indexOf(n.tab) !== -1;
    var std = isFe ? n.standard : n.gcp;
    var deeper = App.Cards.deeper(n, open), merged = n.tab === "start" || n.tab === "computers";

    var sections = [
      section(1, SECTION_TITLES[0], [h("p", null, n.plainEnglish), n.pathNote && !learn ? h("p.muted", null, "Not on the request path: " + n.pathNote) : null, App.Cards.picture(n)]),
      section(2, SECTION_TITLES[1], h("p", null, n.whyItExists)),
      section(3, SECTION_TITLES[2], h("p", null, n.analogy)),
      extra("choice", "Pros and cons", App.Cards.choice(n)),
      section(4, SECTION_TITLES[3], App.Cards.map(n, learn, open)),
      section(5, SECTION_TITLES[4], App.renderConfig(n.config)),
      section(6, SECTION_TITLES[5], [statusLine(n.id), h("ul.gotchas", null, n.gotchas.map(function (g) { return h("li", null, g); }))]),
      section(7, isFe ? SEVEN[n.tab] || "Ecosystem / browser standard" : "Google Cloud equivalent", [
        merged ? deeper : null,
        h("p", null, h("strong", null, std.name)),
        h("p", null, std.note),
        merged ? App.Cards.tabLink(std.name, close) : null
      ]),
      merged ? null : extra("deeper", "Go deeper", deeper)
    ];
    // internal review notes are for authors (?debug); learners get one neutral line
    var debug = /[?&]debug\b/.test(location.search);
    var review = n.review && n.review.length ? (debug
      ? h("div.review-flag", null, h("strong", null, "⚑ Being verified: "), n.review.join(" · "))
      : h("p.review-flag", null, "Some details here change often; check the official docs before relying on exact numbers or browser support.")) : null;

    var flash = h("button.btn.small", { type: "button", "data-flash-toggle": "", "aria-pressed": "false", title: "Cover the answer and guess first", onclick: function () {
      App.state.flash = true;
      deck = deck || App.Cards.deckFor(nodeId); deck.full = false; deck.shown = false; deck.hint = false;
      history = [deck.ids[deck.i]];
      show();
    } }, deck ? "← Back to flashcards" : "🃏 Flashcards");
    dlg.innerHTML = "";
    dlg.appendChild(h("div.modal-inner", null, head(n, titleName, flash), trail(),
      h("div.modal-body", null, notices(n), sections, review)));
    var nb = dlg.querySelector(".modal-body");
    if (nb) nb.scrollTop = scroll;
  }

  // ---------- flashcards: guess first, then uncover ----------
  function renderFlash() {
    var id = deck.ids[deck.i], n = C.nodes[id], total = deck.ids.length;
    function off() { App.state.flash = false; var at = id || deck.ids[total - 1]; deck = null; history = [at]; show(); }
    var offBtn = h("button.btn.small", { type: "button", "data-flash-toggle": "", "aria-pressed": "true", title: "Show cards uncovered", onclick: off }, "🃏 Flashcards on");
    dlg.innerHTML = "";
    if (!n) {   // end of the deck
      var missed = deck.ids.filter(function (x) { return !deck.knew[x]; }), knew = total - missed.length;
      dlg.appendChild(h("div.modal-inner", null,
        h("div.modal-head", null, h("h2#modal-title", { tabindex: "-1" }, "Deck finished"), h("div.modal-tools", null, offBtn, h("button.btn.small", { type: "button", id: "modal-close", "aria-label": "Close", onclick: close }, "✕"))),
        h("div.modal-body.flash-end", { "data-flash": "end" },
          h("p.flash-score", null, h("strong", null, "You knew " + knew + " of " + total), " in “" + deck.label + "”."),
          missed.length ? h("div.connect-list", null, missed.map(nodeLinkFull)) : h("p", null, "All of them. Try a harder band next."),
          h("div.btn-row", null,
            missed.length ? h("button.btn.primary", { type: "button", "data-flash-main": "", onclick: function () { openDeck(missed, deck.label); } }, "Go over the " + missed.length + " you missed") : null,
            h("button.btn", { type: "button", "data-flash-main": missed.length ? null : "", onclick: function () { openDeck(deck.ids, deck.label); } }, "Start again")))));
      return;
    }
    history = [id];
    function next(knewIt) { deck.knew[id] = knewIt; deck.i++; deck.shown = false; deck.hint = false; show(); if (deck.i >= total) App.announce("Deck finished"); }
    dlg.appendChild(h("div.modal-inner", null, head(n, App.nodeName(id), offBtn),
      h("div.modal-body.flash", { "data-flash": deck.shown ? "open" : "covered" },
        h("p.flash-count.muted", null, "Card " + (deck.i + 1) + " of " + total + " · " + deck.label),
        h("span.flash-bar", { "aria-hidden": "true" }, h("span", { style: { width: (deck.i + (deck.shown ? 1 : 0)) / total * 100 + "%" } })),
        deck.shown ? [
          section("answer", SECTION_TITLES[0], [h("p.flash-answer", null, n.plainEnglish), App.Cards.picture(n)]),
          section("why", SECTION_TITLES[1], h("p", null, n.whyItExists)),
          section("like", SECTION_TITLES[2], h("p", null, n.analogy)),
          h("div.btn-row.flash-row", null,
            h("button.btn.primary", { type: "button", "data-flash-main": "", "data-flash-knew": "", onclick: function () { next(true); } }, "I knew it"),
            h("button.btn", { type: "button", "data-flash-missed": "", onclick: function () { next(false); } }, "Not yet"),
            h("button.btn.ghost", { type: "button", "data-flash-full": "", onclick: function () { deck.full = true; show(); } }, "Open the full card"))]
        : [
          h("p.flash-ask", null, "What is it, and why does it exist? Say it in a sentence or two, then uncover."),
          h("div.flash-cover", { "aria-hidden": "true" }, h("span"), h("span"), h("span")),
          deck.hint ? h("p.flash-hint", null, h("strong", null, "Hint: "), n.analogy) : null,
          h("div.btn-row.flash-row", null,
            h("button.btn.primary", { type: "button", "data-flash-main": "", "data-flash-show": "", onclick: function () { deck.shown = true; show(); App.announce(n.plainEnglish); } }, "Uncover"),
            deck.hint ? null : h("button.btn", { type: "button", "data-flash-hint": "", onclick: function () { deck.hint = true; show(); App.announce("Hint: " + n.analogy); } }, "Give me a hint"),
            h("button.btn.ghost", { type: "button", "data-flash-skip": "", onclick: function () { next(false); } }, "Skip"))])));
  }
  function nodeLinkFull(id) { return h("button.btn.small", { type: "button", "data-connect": id, onclick: function () { App.state.flash = false; deck = null; history = []; open(id); } }, (C.nodes[id].icon || "") + " " + App.nodeName(id)); }

  // ---------- config rendering ----------
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }

  function leafSpan(v) {
    if (v === null) return h("span.t-null", null, "null");
    if (typeof v === "number") return h("span.t-num", null, String(v));
    if (typeof v === "boolean") return h("span.t-bool", null, String(v));
    return h("span.t-str", null, JSON.stringify(v));
  }

  function tree(value, fmt, key, depth, isLast) {
    var isArr = Array.isArray(value), isObj = value && typeof value === "object";
    var keyPart = key === null ? null : (fmt === "json" ? h("span.t-key", null, JSON.stringify(key)) : h("span.t-key", null, typeof key === "number" ? "-" : key));
    var colon = key === null || (fmt !== "json" && typeof key === "number") ? null : h("span.t-punct", null, ": ");
    var comma = fmt === "json" && !isLast ? h("span.t-punct", null, ",") : null;
    if (!isObj) return h("div.leaf", null, keyPart, colon, leafSpan(value), comma);
    var entries = isArr ? value.map(function (v, i) { return [i, v]; }) : Object.keys(value).map(function (k) { return [k, value[k]]; });
    var openB = fmt === "json" ? (isArr ? "[" : "{") : "", closeB = fmt === "json" ? (isArr ? "]" : "}") : "";
    var det = h("details", depth < 4 ? { open: true } : null,
      h("summary", null, keyPart, colon, h("span.t-punct", null, openB + (entries.length ? "" : closeB)), !entries.length && fmt !== "json" ? h("span.t-null", null, isArr ? "[]" : "{}") : null,
        h("span.t-null", null, entries.length ? "  (" + entries.length + " " + (isArr ? (entries.length === 1 ? "item" : "items") : (entries.length === 1 ? "key" : "keys")) + ")" : "")));
    entries.forEach(function (e, i) { det.appendChild(tree(e[1], fmt, isArr && fmt === "json" ? null : e[0], depth + 1, i === entries.length - 1)); });
    if (fmt === "json" && entries.length) det.appendChild(h("div.leaf", null, h("span.t-punct", null, closeB), comma));
    return det;
  }

  var KW = /^(import|from|export|const|let|var|function|return|new|await|async|if|else|for|of|in|true|false|null|undefined|class|extends|def|type|interface|curl|GET|POST|PUT|DELETE|apiVersion|kind)$/;
  function highlight(code) {
    var out = "", i = 0, n = code.length;
    while (i < n) {
      var ch = code[i], rest = code.slice(i);
      var m;
      if ((m = /^(\/\/[^\n]*|#[^\n{]*$|#(?![{])[^\n]*)/m.exec(rest)) && m.index === 0 && (ch === "/" || ch === "#")) { out += '<span class="c-com">' + esc(m[0]) + "</span>"; i += m[0].length; continue; }
      if (ch === '"' || ch === "'" || ch === "`") {
        var j = i + 1; while (j < n && code[j] !== ch && code[j] !== "\n") { if (code[j] === "\\") j++; j++; }
        out += '<span class="c-str">' + esc(code.slice(i, j + 1)) + "</span>"; i = j + 1; continue;
      }
      if ((m = /^[A-Za-z_$][\w$]*/.exec(rest))) { out += KW.test(m[0]) ? '<span class="c-kw">' + esc(m[0]) + "</span>" : esc(m[0]); i += m[0].length; continue; }
      if ((m = /^\d+(\.\d+)?/.exec(rest))) { out += '<span class="c-num">' + m[0] + "</span>"; i += m[0].length; continue; }
      out += esc(ch); i++;
    }
    return out;
  }

  App.renderConfig = function (config) {
    if (!config) return null;
    var inner;
    if (config.format === "code") {
      var pre = h("pre.code.tree");
      pre.innerHTML = highlight(config.value);
      inner = pre;
    } else {
      inner = h("div.tree", { role: "group", "aria-label": config.title }, tree(config.value, config.format, null, 0, true));
    }
    return h("details.config", { open: true }, h("summary", null, h("strong", null, config.title), " ", h("span.kind-badge", null, config.format.toUpperCase())), inner);
  };
  App.highlight = highlight;

  App.Modal = { init: init, open: open, openDeck: openDeck, close: close, back: back, restore: restore, isOpen: function () { return dlg && dlg.open; } };
})(window);
