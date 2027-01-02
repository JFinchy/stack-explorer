/* Boot: tabs + hash routing, global controls, change routing. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, h = App.h;
  var views = {};

  function panelOf(tab) { return document.getElementById("panel-" + tab); }

  function buildTabs() {
    var nav = document.getElementById("tabs");
    nav.innerHTML = "";
    C.tabs.forEach(function (t) {
      nav.appendChild(h("button", { type: "button", role: "tab", id: "tab-" + t.id, "aria-controls": "panel-" + t.id, "data-tab": t.id,
        "aria-selected": App.state.tab === t.id ? "true" : "false", tabindex: App.state.tab === t.id ? "0" : "-1",
        onclick: function () { App.switchTab(t.id); },
        onkeydown: function (e) {
          var i = C.tabs.findIndex(function (x) { return x.id === t.id; }), n = C.tabs.length;
          var j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
          if (j < 0) return;
          e.preventDefault(); App.switchTab(C.tabs[j].id); document.getElementById("tab-" + C.tabs[j].id).focus();
        } }, t.title));
    });
  }

  /* Addresses: #frontend, #frontend/widget:crp-simulator, #system-design/question:url-shortener.
     An unknown target falls back to its tab, and an unknown tab to Start. */
  function parseHash() {
    var parts = (location.hash || "").replace(/^#/, "").split("/");
    var t = C.tabs.filter(function (x) { return x.hash && x.hash === parts[0]; })[0];
    if (!t) return { tab: "start" };
    var m = parts.length === 2 && /^(widget|question):([a-z0-9-]+)$/.exec(parts[1]);
    if (!m) return { tab: t.id };
    var known = m[1] === "widget"
      ? own(C.widgets, m[2]) && C.widgets[m[2]].tab === t.id
      : t.id === "system-design" && own(C.questions, "q-" + m[2]);
    return known ? { tab: t.id, target: { kind: m[1], id: m[2] } } : { tab: t.id };
  }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function openFromHash() { var p = parseHash(); App.switchTab(p.tab, { target: p.target }); }

  function openTarget(tab, target) {
    var el = target.kind === "widget"
      ? panelOf(tab).querySelector('details.widget[data-widget="' + target.id + '"]')
      : document.getElementById("q-" + target.id);
    if (!el) return;
    el.open = true;
    if (App.updateSticky) App.updateSticky(); // this tab's own play bar counts too
    el.scrollIntoView({ block: "start", behavior: "instant" });
    var sum = el.querySelector("summary");
    if (sum) sum.focus({ preventScroll: true });
  }

  App.switchTab = function (id, opts) {
    opts = opts || {};
    var prev = App.state.tab;
    if (prev !== id && App.pauseAudio) App.pauseAudio();
    App.state.tab = id;
    var t = C.tabs.filter(function (x) { return x.id === id; })[0];
    var want = t && t.hash ? "#" + t.hash + (opts.target ? "/" + opts.target.kind + ":" + opts.target.id : "") : "";
    // On reload the browser would restore the old scroll position over the link's target.
    if ("scrollRestoration" in history) history.scrollRestoration = opts.target ? "manual" : "auto";
    if ((location.hash || "") !== want) {
      if (want) history.replaceState(null, "", want); else history.replaceState(null, "", location.pathname + location.search);
    }
    C.tabs.forEach(function (x) {
      var on = x.id === id;
      panelOf(x.id).hidden = !on;
      var b = document.getElementById("tab-" + x.id);
      if (b) { b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; }
    });
    if (prev !== id && views[prev] && views[prev].hide) views[prev].hide();
    show(id);
    document.getElementById("cloud-toggle").hidden = id !== "infra" && id !== "system-design" && id !== "security";
    revealTab(id);
    if (opts.focus === "intro") { var h1 = panelOf(id).querySelector(".tab-intro h1"); if (h1) { h1.tabIndex = -1; h1.focus(); } }
    if (opts.scrollTo) { var el = document.getElementById(opts.scrollTo); if (el) { el.scrollIntoView({ block: "start" }); var hd = el.querySelector("h2"); if (hd) hd.focus({ preventScroll: true }); } }
    if (opts.target) openTarget(id, opts.target);
  };

  // phones: the tabs are one swipeable row, so bring the selected one into it
  function revealTab(id) {
    var b = document.getElementById("tab-" + id);
    if (!b) return;
    var nav = b.parentNode, n = nav.getBoundingClientRect(), r = b.getBoundingClientRect();
    nav.scrollLeft += r.left - n.left - (n.width - r.width) / 2;
  }

  function show(id) {
    var v = views[id];
    if (!v) return;
    if (v.show) v.show(); else v.render();
  }

  function refreshWidgets(tab) {
    var v = views[tab], panel = panelOf(tab);
    if (tab === "system-design") { App.renderSD(panel); return; }
    if (tab === "security") { App.renderSecurity(panel); return; }
    App.preservingFocus(function () {
      panel.querySelectorAll("details.widget[data-widget]").forEach(function (det) {
        var wid = det.getAttribute("data-widget"), w = C.widgets[wid];
        var body = det.querySelector(".widget-body");
        body.innerHTML = "";
        if (w.intro) body.appendChild(h("p.widget-intro", null, w.intro));
        try { App.widgets[wid](body, { state: App.state, view: v }); } catch (e) { console.error(e); }
      });
      var sum = panel.querySelector("#stack-summary");
      if (sum && App.renderSummary) sum.parentNode.replaceChild(App.renderSummary(), sum);
    });
  }

  function onChange(reason) {
    var tab = App.state.tab;
    if (reason.type === "widget" || reason.type === "throughput") { refreshWidgets(tab); return; }
    var v = views[tab];
    if (v) v.render();
    // other tabs pick up the new state when shown
  }

  function initControls() {
    var cloud = document.getElementById("cloud-toggle");
    cloud.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-cloud]");
      if (!b) return;
      App.state.cloud = b.getAttribute("data-cloud");
      cloud.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      App.announce(App.state.cloud === "gcp" ? "Showing Google Cloud names. Each band lists the meaningful differences." : "Showing AWS names.");
      App.emit({ type: "cloud" });
    });
    var motion = document.getElementById("motion-toggle");
    function paintMotion() { motion.setAttribute("aria-checked", App.state.motion ? "true" : "false"); motion.textContent = "Motion: " + (App.state.motion ? "on" : "off"); }
    paintMotion();
    motion.addEventListener("click", function () {
      App.state.motion = !App.state.motion;
      paintMotion();
      App.announce(App.state.motion ? "Motion on: requests animate." : "Motion off: routes are drawn as static arrows.");
      var v = views[App.state.tab];
      if (v && v.pause && !App.state.motion) v.pause();
      App.emit({ type: "motion" });
      if (v && v.start && App.state.motion) v.start();
    });
    document.getElementById("index-open").addEventListener("click", function (e) { App.openIndex(e.currentTarget); });
    root.addEventListener("hashchange", openFromHash);
  }

  // Sticky offsets: the play bar sits under the top bar, and scroll-padding keeps focused controls out from under both.
  function stickyHeight() {
    var top = document.querySelector(".topbar"), tb = top && getComputedStyle(top).position === "sticky" ? top.offsetHeight : 0;
    var panel = document.querySelector(".tab-panel:not([hidden])"), pb = panel && panel.querySelector(".playbar");
    var pbh = pb && getComputedStyle(pb).position === "sticky" ? pb.offsetHeight + 8 : 0;
    return tb + pbh;
  }
  function watchSticky() {
    var top = document.querySelector(".topbar");
    function apply() {
      var tb = top && getComputedStyle(top).position === "sticky" ? top.offsetHeight : 0;
      document.documentElement.style.setProperty("--topbar-h", tb + "px");
      document.documentElement.style.setProperty("--sticky-h", (stickyHeight() + 12) + "px");
    }
    App.updateSticky = apply;
    apply();
    if (root.ResizeObserver && top) new ResizeObserver(apply).observe(top);
    root.addEventListener("resize", apply);
    App.on(function () { requestAnimationFrame(apply); });
  }
  App.stickyHeight = stickyHeight;

  function boot() {
    App.Modal.init();
    buildTabs();
    views.infra = App.Diagram.create(panelOf("infra"), {
      tab: "infra", flowId: "infra", originPicker: "client",
      title: "How a request travels through AWS",
      intro: "Follow one request from a device down to the database and back. Change any layer with the arrows, switch optional pieces off, hover a box to trace its lines, and click anything for a plain-English explanation.",
      top: function () {
        var ln = App.loadNotice;
        if (!ln) return null;
        return h("div.load-notice", { role: "status" }, h("span", null, ln.text),
          h("button.btn.small", { type: "button", "data-focus-key": "dismiss-load", onclick: function () { App.loadNotice = null; views.infra.render(); App.restoreFocus("play:infra"); } }, "Dismiss"));
      },
      after: function () { return App.renderSummary(); }
    });
    views["system-design"] = {
      render: function () { if (App.stopStepDiagrams) App.stopStepDiagrams(); App.renderSD(panelOf("system-design")); },
      hide: function () { if (App.stopStepDiagrams) App.stopStepDiagrams(); }
    };
    views.security = {
      render: function () { if (App.stopStepDiagrams) App.stopStepDiagrams(); App.renderSecurity(panelOf("security")); },
      hide: function () { if (App.stopStepDiagrams) App.stopStepDiagrams(); }
    };
    views.frontend = App.frontendView ? App.frontendView(panelOf("frontend")) : { render: function () {
      var p = panelOf("frontend"); p.innerHTML = "";
      p.appendChild(h("div.tab-intro", null, h("div", null, h("h1", null, "Frontend"), h("p", null, "The frontend lifecycle tab is being built."))));
    } };
    App.views.frontend = App.views.frontend || views.frontend;
    if (App.deliveryView) { views.delivery = App.deliveryView(panelOf("delivery")); App.views.delivery = App.views.delivery || views.delivery; }
    views.ai = App.aiView(panelOf("ai"));
    views.llm = App.llmView(panelOf("llm"));
    views.computers = App.computersView(panelOf("computers"));
    views.containers = App.containersView(panelOf("containers"));
    views.start = App.startView(panelOf("start"));
    initControls();
    App.on(onChange);
    watchSticky(); // before opening a deep link, which scrolls to just below the sticky bars
    openFromHash();
    root.__stackExplorerReady = true;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})(window);
