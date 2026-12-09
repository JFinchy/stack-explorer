/* App core: DOM helpers, state, change bus, announcements, focus keys. */
(function (root) {
  "use strict";
  var C = root.CATALOG, SE = root.SE;

  /** h("div.cls#id", {attrs}, children...) */
  function h(spec, attrs) {
    var m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(spec) || [];
    var e = document.createElement(m[1] || "div");
    (m[2] || "").replace(/([.#])([\w-]+)/g, function (_, t, v) { if (t === ".") e.classList.add(v); else e.id = v; });
    var kids = Array.prototype.slice.call(arguments, 2);
    if (attrs && (typeof attrs !== "object" || attrs.nodeType || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") e.textContent = v;
      else if (k === "html") e.innerHTML = v;
      else if (k === "class") String(v).split(/\s+/).filter(Boolean).forEach(function (c) { e.classList.add(c); });
      else if (k.indexOf("on") === 0 && typeof v === "function") e.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === "style" && typeof v === "object") Object.keys(v).forEach(function (s) { e.style[s] = v[s]; });
      else e.setAttribute(k, v === true ? "" : v);
    });
    append(e, kids);
    return e;
  }
  function append(e, kids) {
    kids.forEach(function (k) {
      if (k === null || k === undefined || k === false) return;
      if (Array.isArray(k)) append(e, k);
      else e.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
    });
  }

  // ---------- state ----------
  var prefersReduced = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var state = {
    tab: "infra",
    cloud: "aws",
    motion: !prefersReduced,
    stack: SE.defaultStack(C),
    scenario: "miss",
    throughput: {},          // compute option id -> units
    widget: {}               // widget-local state by id
  };
  var listeners = [];
  function on(fn) { listeners.push(fn); }
  function emit(reason) { listeners.forEach(function (fn) { fn(reason || {}); }); }

  function nodeName(id) {
    var n = C.nodes[id];
    if (!n) return id;
    return state.cloud === "gcp" && n.gcp && n.layer !== "clients" ? n.gcp.name : n.name;
  }
  function shortGcp(name) { return String(name).replace(/\s*\(.*\)\s*$/, ""); }
  function chipName(id) {
    var n = C.nodes[id];
    if (!n) return { full: id, abbr: id };
    if (state.cloud === "gcp" && n.gcp && n.layer !== "clients") { var g = shortGcp(n.gcp.name); return { full: g, abbr: g.length > 14 ? g.slice(0, 13) + "…" : g }; }
    return { full: n.name, abbr: n.short || n.name };
  }

  function rulesNow(tab) {
    return C.rules.filter(function (r) { return (!tab || r.tab === tab) && SE.matches(C, r.when, state.stack); });
  }

  /** Change one picker, announce it and the rule changes it causes. */
  function setPick(pickerId, optionId, opts) {
    opts = opts || {};
    var before = rulesNow().map(function (r) { return r.id; });
    state.stack.picks[pickerId] = optionId;
    var after = rulesNow();
    var added = after.filter(function (r) { return before.indexOf(r.id) === -1; });
    var p = C.pickers[pickerId];
    var msg = (p ? p.label : pickerId) + " set to " + nodeName(optionId) + ".";
    if (added.length) msg += " " + added.map(function (r) { return (r.level === "warn" ? "Warning: " : "Note: ") + r.text; }).join(" ");
    if (!opts.silent) announce(msg);
    emit({ type: "pick", picker: pickerId });
  }

  function setToggle(toggleId, on, opts) {
    opts = opts || {};
    var before = rulesNow().map(function (r) { return r.id; });
    state.stack.toggles[toggleId] = !!on;
    var added = rulesNow().filter(function (r) { return before.indexOf(r.id) === -1; });
    var t = C.toggles[toggleId];
    var msg = t.label + (on ? " on." : " off.");
    if (t.chip !== false) msg += on ? " The request passes through it again." : " The request now skips it.";
    if (toggleId === "cloudfront") msg += " DNS now answers with " + (on ? "CloudFront." : "the load balancer.");
    if (added.length) msg += " " + added.map(function (r) { return (r.level === "warn" ? "Warning: " : "Note: ") + r.text; }).join(" ");
    if (!opts.silent) announce(msg);
    emit({ type: "toggle", toggle: toggleId });
  }

  var announceTimer = null;
  function announce(text) {
    var el = document.getElementById("announcer");
    if (!el) return;
    el.textContent = "";
    clearTimeout(announceTimer);
    announceTimer = setTimeout(function () { el.textContent = text; }, 60);
  }

  // ---------- focus keys (survive re-render) ----------
  function focusKeyOf(elem) {
    var e = elem;
    while (e && e !== document.body) {
      if (e.getAttribute && e.getAttribute("data-focus-key")) return e.getAttribute("data-focus-key");
      e = e.parentNode;
    }
    return null;
  }
  function restoreFocus(key) {
    if (!key) return false;
    var el = document.querySelector('[data-focus-key="' + cssEscape(key) + '"]');
    if (el && isVisible(el)) { el.focus({ preventScroll: false }); return true; }
    return false;
  }
  function isVisible(el) { return !!(el && el.isConnected && (el.offsetWidth || el.offsetHeight || el.getClientRects().length)); }
  function cssEscape(s) { return root.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, "\\$&"); }

  /** Re-render helper: keeps keyboard focus on the element with the same focus key. */
  // An explicit App.pendingFocus (set by arrow-key dot moves or a switch click) wins over the old key.
  function preservingFocus(fn) {
    var key = focusKeyOf(document.activeElement);
    fn();
    var pending = App.pendingFocus; App.pendingFocus = null;
    if (document.querySelector("dialog[open]")) return;
    if (!(pending && restoreFocus(pending)) && key) restoreFocus(key);
  }

  function reducedMotion() { return !state.motion; }

  root.App = {
    C: C, SE: SE, h: h, state: state, on: on, emit: emit, announce: announce,
    nodeName: nodeName, chipName: chipName, rulesNow: rulesNow, setPick: setPick, setToggle: setToggle,
    focusKeyOf: focusKeyOf, restoreFocus: restoreFocus, preservingFocus: preservingFocus, isVisible: isVisible,
    cssEscape: cssEscape, reducedMotion: reducedMotion, widgets: {}, views: {}
  };
})(window);
