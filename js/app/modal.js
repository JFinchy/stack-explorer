/* Node modal: seven sections, connect-link history, focus trap via <dialog>, focus restoration chain. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h;
  var dlg, history = [], opener = null, downOnBackdrop = false;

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
    }
    history.push(nodeId);
    render(nodeId, false);
    if (!dlg.open) dlg.showModal();
    var t = dlg.querySelector("#modal-title");
    if (t) t.focus();
  }

  function back() {
    if (history.length > 1) { history.pop(); render(history[history.length - 1], false); dlg.querySelector("#modal-title").focus(); }
  }

  function close() {
    if (!dlg.open) return;
    dlg.close();
    var o = opener; opener = null; history = [];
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

  function nodeLink(id) {
    var n = C.nodes[id];
    if (!n) return null;
    return h("button.btn.small", { type: "button", "data-connect": id, onclick: function () { open(id); } }, (n.icon ? n.icon + " " : "") + App.nodeName(id));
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
    return h("section.modal-section", { "data-section": String(i) }, h("h3", null, i + ". " + title), body);
  }

  function render(nodeId, keepScroll) {
    var n = C.nodes[nodeId];
    var body = dlg.querySelector(".modal-body");
    var scroll = keepScroll && body ? body.scrollTop : 0;
    var isFe = !!n.standard && !n.gcp;   // Frontend and Delivery explain the ecosystem standard, not a GCP equivalent
    var gcpOn = App.state.cloud === "gcp" && n.gcp;
    var titleName = gcpOn ? n.gcp.name : n.name;
    var connectsFrom = (n.connects.from || []).map(nodeLink).filter(Boolean);
    var connectsTo = (n.connects.to || []).map(nodeLink).filter(Boolean);
    var std = isFe ? n.standard : n.gcp;

    var sections = [
      section(1, SECTION_TITLES[0], [h("p", null, n.plainEnglish), n.pathNote ? h("p.muted", null, "Not on the request path: " + n.pathNote) : null]),
      section(2, SECTION_TITLES[1], h("p", null, n.whyItExists)),
      section(3, SECTION_TITLES[2], h("p", null, n.analogy)),
      section(4, SECTION_TITLES[3], [
        h("p", null, h("strong", null, "Upstream (sends to it): ")),
        connectsFrom.length ? h("div.connect-list", null, connectsFrom) : h("p.muted", null, "Nothing upstream: requests start here."),
        h("p", null, h("strong", null, "Downstream (it sends to): ")),
        connectsTo.length ? h("div.connect-list", null, connectsTo) : h("p.muted", null, "Nothing downstream: this is where the work ends.")
      ]),
      section(5, SECTION_TITLES[4], App.renderConfig(n.config)),
      section(6, SECTION_TITLES[5], [statusLine(n.id), h("ul.gotchas", null, n.gotchas.map(function (g) { return h("li", null, g); }))]),
      section(7, isFe ? (n.tab === "ai" ? "Tools and standards" : n.tab === "start" ? "Where to go deeper" : n.tab === "security" ? "Security standards and cloud controls" : n.tab === "delivery" ? "Ecosystem / tools and standards" : "Ecosystem / browser standard") : "Google Cloud equivalent", [
        h("p", null, h("strong", null, std.name)),
        h("p", null, std.note)
      ])
    ];
    // internal review notes are for authors (?debug); learners get one neutral line
    var debug = /[?&]debug\b/.test(location.search);
    var review = n.review && n.review.length ? (debug
      ? h("div.review-flag", null, h("strong", null, "⚑ Being verified: "), n.review.join(" · "))
      : h("p.review-flag", null, "Some details here change often; check the official docs before relying on exact numbers or browser support.")) : null;

    dlg.innerHTML = "";
    dlg.appendChild(h("div.modal-inner", null,
      h("div.modal-head", null,
        history.length > 1 ? h("button.btn.small", { type: "button", id: "modal-back", onclick: back, "aria-label": "Back to " + App.nodeName(history[history.length - 2]) }, "← Back") : null,
        h("h2#modal-title", { tabindex: "-1" }, h("span", { "aria-hidden": "true" }, n.icon || ""), titleName, h("span.sr-only", null, ", "),
          h("span.kind-badge." + n.kind, null, n.kind === "wall" ? "wall" : n.kind)),
        h("button.btn.small", { type: "button", id: "modal-close", "aria-label": "Close", onclick: close }, "✕")),
      h("div.modal-body", null, notices(n), sections, review)));
    var nb = dlg.querySelector(".modal-body");
    if (nb) nb.scrollTop = scroll;
  }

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

  App.Modal = { init: init, open: open, close: close, back: back, restore: restore, isOpen: function () { return dlg && dlg.open; } };
})(window);
