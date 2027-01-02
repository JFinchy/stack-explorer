/* Diagram view: renders a tab's bands from CATALOG.layers and drives its Flow. Generic across tabs. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h;

  var LEGEND_KINDS = [
    ["dns", "DNS lookup"], ["request", "Request"], ["response", "Response"], ["token", "Token (sign-in)"],
    ["event", "Async event"], ["connection", "Open connection"], ["dead", "Dead letter"]
  ];

  var ABBR = { "too many connections": "max conn", "failover in progress": "failover", "conditionalcheckfailed": "cond. fail",
    "provisionedthroughputexceeded": "throttled" };
  function compactStatus(s) {
    var c = /^([✓✗])\s*([^:\s]+)/.exec(s);       // Delivery check results: "✓ pass", "✗ rollback"
    if (c) return c[1] + " " + c[2].slice(0, 10);
    var m = /^(\d{3})\b/.exec(s);
    if (m) return m[1];
    var k = /^(\w+):\s*(.*)$/.exec(s);
    if (k) {
      var rest = k[2].replace(/\s*\(.*$/, "").trim(), key = rest.toLowerCase();
      if (ABBR[key]) return ABBR[key];
      if (k[1] === "TCP" || k[1] === "TLS") return k[1];
      return rest.split(/\s+/).slice(0, 2).join(" ").slice(0, 12);
    }
    return s.split(/[:\s/]/)[0];
  }

  // ---------- pickers ----------
  function cycle(pid, dir) {
    var p = C.pickers[pid], cur = App.state.stack.picks[pid];
    var i = p.options.indexOf(cur), n = p.options.length;
    var next = p.options[(i + dir + n) % n];
    return next;
  }

  function renderPicker(pid, opt) {
    var p = C.pickers[pid], stack = App.state.stack;
    var headTag = opt && opt.inline ? "span.picker-label" : "h3";
    if (!SE.pickerVisible(C, pid, stack)) {
      return h("div.picker.hidden-picker", { "data-picker": pid },
        h("div.picker-head", null, h("h3", null, p.label)),
        h("p.best-for", null, "Applies only when " + SE.describe(C, p.showWhen) + "."));
    }
    var cur = stack.picks[pid];
    if (p.display === "segmented") {
      return h("div.picker.segmented", { "data-picker": pid },
        h("div.picker-head", null, h(headTag, { id: "picker-" + pid }, p.label)),
        h("div.seg", { role: "radiogroup", "aria-labelledby": "picker-" + pid, onkeydown: function (e) { dotKeys(e, pid, "seg"); } },
          p.options.map(function (o) {
            var on = o === cur;
            return h("button", { type: "button", role: "radio", "aria-checked": on ? "true" : "false", tabindex: on ? "0" : "-1",
              "data-focus-key": "seg:" + pid + ":" + o, onclick: function () { if (!on) App.setPick(pid, o); } },
              C.nodes[o] && C.nodes[o].icon ? h("span", { "aria-hidden": "true" }, C.nodes[o].icon + " ") : null, App.chipName(o).full);
          })));
    }
    var n = C.nodes[cur], card = n.option || {};
    var idx = p.options.indexOf(cur);
    return h("div.picker", { "data-picker": pid, role: "group", "aria-labelledby": "picker-" + pid },
      h("div.picker-head", null,
        h("h3", { id: "picker-" + pid }, p.label),
        h("div.picker-nav", null,
          h("button.arrow", { type: "button", "aria-label": "Previous " + p.label.toLowerCase() + " option", "data-focus-key": "arrow:" + pid + ":prev",
            onclick: function () { App.setPick(pid, cycle(pid, -1)); } }, "‹"),
          h("div.dots", { role: "radiogroup", "aria-label": p.label + " options", onkeydown: function (e) { dotKeys(e, pid, "dot"); } },
            p.options.map(function (o) {
              var on = o === cur;
              return h("button.dot", { type: "button", role: "radio", "aria-checked": on ? "true" : "false", tabindex: on ? "0" : "-1",
                "aria-label": App.nodeName(o), title: App.nodeName(o), "data-focus-key": "dot:" + pid + ":" + o,
                onclick: function () { if (!on) App.setPick(pid, o); } });
            })),
          h("button.arrow", { type: "button", "aria-label": "Next " + p.label.toLowerCase() + " option", "data-focus-key": "arrow:" + pid + ":next",
            onclick: function () { App.setPick(pid, cycle(pid, 1)); } }, "›"))),
      h("div.option-card", null,
        h("div.opt-title", null, h("span", { "aria-hidden": "true" }, n.icon), App.nodeName(cur), h("span.opt-count", null, (idx + 1) + " / " + p.options.length)),
        h("p.opt-summary", null, card.summary || n.plainEnglish),
        h("div.pros-cons", null,
          h("div.pros", null, h("h4", null, "Pros"), h("ul", null, (card.pros || []).map(function (x) { return h("li", null, x); }))),
          h("div.cons", null, h("h4", null, "Cons"), h("ul", null, (card.cons || []).map(function (x) { return h("li", null, x); })))),
        card.bestFor ? h("p.best-for", null, h("b", null, "Best for: "), card.bestFor) : null,
        h("button.linkish", { type: "button", "data-focus-key": "learn:" + pid, onclick: function (e) { App.Modal.open(cur, { opener: e.currentTarget, picker: pid }); } },
          "Learn more about " + App.nodeName(cur))));
  }

  function dotKeys(e, pid, kind) {
    var dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    var p = C.pickers[pid];
    var target = null;
    if (dir) target = cycle(pid, dir);
    else if (e.key === "Home") target = p.options[0];
    else if (e.key === "End") target = p.options[p.options.length - 1];
    if (!target) return;
    e.preventDefault();
    App.pendingFocus = kind + ":" + pid + ":" + target;
    App.setPick(pid, target);
  }

  // ---------- view ----------
  function View(panel, cfg) {
    this.panel = panel; this.cfg = cfg; this.tab = cfg.tab;
    this.flow = null; this.plan = null; this.playing = false; this.loopToken = 0;
    this.lastEntry = null;
    App.views[this.tab] = this;
  }

  View.prototype.flowId = function () { return typeof this.cfg.flowId === "function" ? this.cfg.flowId(App.state) : this.cfg.flowId; };

  View.prototype.computePlan = function () {
    this.plan = SE.plan(C, this.flowId(), App.state.stack, { scenario: this.tab === "infra" ? App.state.scenario : (App.state.scenarios || {})[this.tab] });
    this.hopMap = {};
    var self = this;
    SE.flatHops(this.plan.forward.length ? this.plan.forward : (this.plan.segments[0] ? this.plan.segments[0].hops : [])).forEach(function (hp) { self.hopMap[hp.node] = hp; });
    this.plan.segments.forEach(function (s) { if (s.type === "pipeline") SE.flatHops(s.hops).forEach(function (hp) { self.hopMap[hp.node] = self.hopMap[hp.node] || hp; }); });
    // skip reasons for placed route stops that this stack skips
    this.skips = {};
    var flow = C.flows[this.flowId()], placed = SE.placedNodes(C, App.state.stack, this.tab);
    (flow.segments || []).forEach(function (seg) {
      if (seg.type !== "request" && seg.type !== "pipeline") return;
      (function walk(stops) {
        stops.forEach(function (s) {
          if (s.fork) { s.fork.forEach(walk); return; }
          var id = SE.resolveRef(C, App.state.stack, s.stop);
          if (!id || !placed[id] || self.hopMap[id]) return;
          if (s.unless && SE.matches(C, s.unless, App.state.stack)) self.skips[id] = s.skipNote || ("This stop is skipped when " + SE.describe(C, s.unless) + ".");
          else if (s.when && !SE.matches(C, s.when, App.state.stack)) self.skips[id] = s.skipNote || ("This stop is only on the route when " + SE.describe(C, s.when) + ".");
        });
      })(seg.stops || []);
    });
    return this.plan;
  };

  View.prototype.hopFor = function (id) { return this.hopMap ? this.hopMap[id] : null; };
  View.prototype.skipReason = function (id) { return this.skips ? this.skips[id] || null : null; };

  View.prototype.chip = function (ref, where) {
    var stack = App.state.stack;
    var id = SE.resolveRef(C, stack, ref);
    if (!id) return null;
    var n = C.nodes[id];
    if (!n || n.none) return null;
    var ab = SE.absence(C, stack, id);
    var unselected = ab && ab.reason === "not-selected" && !SE.util.isSlot(ref);
    if (ab && !unselected) return null;
    var self = this;
    var name = App.chipName(id);
    var tgl = n.optional ? SE.toggleForNode(C, id) : null;
    var off = tgl && !SE.isOn(C, stack, tgl);
    var skip = this.skips[id];
    var cls = "chip.kind-" + n.kind + (n.inPath === false ? ".offpath" : "") + (off ? ".is-off" : "") + (skip ? ".skipped" : "") +
      (this.plan && this.plan.origin === id ? ".selected-client" : "") + (unselected ? ".unselected" : "");
    var note = n.inPath === false && n.pathNote ? n.pathNote : null;
    var label = name.full + (unselected ? " (not selected)" : "") + (n.kind === "pattern" ? " (pattern)" : "") + (off ? ", switched off" : "") + (note ? ". " + note : "") + (skip ? ". Skipped on this route" : "");
    var chip = h("button." + cls, {
      type: "button", "data-node": id, "data-focus-key": "chip:" + id, "aria-label": label,
      title: App.state.cloud === "gcp" && n.gcp ? n.gcp.note : (note || n.plainEnglish),
      onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); },
      onmouseenter: function () { self.trace(id); }, onmouseleave: function () { self.trace(null); },
      onfocus: function () { self.trace(id); }, onblur: function () { self.trace(null); }
    },
      h("span.chip-icon", { "aria-hidden": "true" }, n.icon),
      h("span.chip-text", null,
        h("span.chip-name", null, h("span.full", null, name.full), h("span.abbr", null, name.abbr)),
        note && where !== "spine" ? h("span.chip-note", null, note) : null,
        skip ? h("span.skip-note", null, "skipped on this route") : null));
    if (!tgl || where !== "spine") return chip;
    var on = !off;
    return h("span.chip-wrap", null, chip,
      h("button.switch", { type: "button", role: "switch", "aria-checked": on ? "true" : "false",
        "aria-label": C.toggles[tgl].label + " (optional, turn it off to remove it)", "data-focus-key": "switch:" + tgl,
        onclick: function () { App.pendingFocus = "switch:" + tgl; App.setToggle(tgl, !on); } }),
      h("span.switch-label", { "aria-hidden": "true" }, on ? "on" : "off"));
  };

  View.prototype.pills = function (id) {
    var hop = this.hopMap[id];
    if (!hop || !hop.statuses) return h("div.pills");
    var out = [];
    (hop.statuses.ok || []).forEach(function (s) { out.push(h("span.pill.ok", { title: s }, h("span.code", null, compactStatus(s)), h("span.full", null, s))); });
    (hop.statuses.err || []).forEach(function (s) { out.push(h("span.pill.err", { title: s }, h("span.code", null, compactStatus(s)), h("span.full", null, s))); });
    var word = (this.cfg.pills && this.cfg.pills.word) || "Status codes";
    return h("div.pills", { role: "group", "aria-label": word + " at " + App.nodeName(id) }, h("span.sr-only", null, word + ": "), out);
  };

  View.prototype.wall = function (id) {
    var n = C.nodes[id];
    if (!n || SE.absence(C, App.state.stack, id)) return null;
    var self = this, skip = this.skips[id];
    var r = (n.extras && n.extras.rules) || { ingress: [], egress: [] };
    var stateful = n.extras && n.extras.stateful;
    var retHop = (this.plan.ret || []).filter(function (x) { return x.node === id; })[0];
    function col(title, list) {
      return h("div.rules-col", null, h("b", null, title),
        list.slice(0, 4).map(function (x) { return h("span", null, h("span." + (x.action === "deny" ? "deny" : x.action === "allow" ? "allow" : "none"), null, x.action), " " + x.port + " ← " + x.peer); }));
    }
    var label = App.chipName(id).full;
    return h("button.wall" + (skip ? ".skipped" : ""), {
      type: "button", "data-node": id, "data-focus-key": "chip:" + id,
      "aria-label": label + ", wall, " + (stateful ? "stateful" : "stateless") + (skip ? ". Skipped on this route" : ""),
      onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); },
      onmouseenter: function () { self.trace(id); }, onmouseleave: function () { self.trace(null); },
      onfocus: function () { self.trace(id); }, onblur: function () { self.trace(null); }
    },
      h("span.wall-head", null,
        h("span", { "aria-hidden": "true" }, n.icon), h("span.wall-name", null, label),
        h("span.wall-kind", null, stateful ? "stateful wall" : "stateless wall"),
        retHop && retHop.egressLabel ? h("span.wall-return", null, "↩ " + retHop.egressLabel) : null,
        skip ? h("span.skip-note", null, "skipped on this route") : null),
      h("span.wall-rules", { "aria-hidden": "true" }, col("Ingress (in)", r.ingress), col("Egress (out)", r.egress)));
  };

  View.prototype.row = function (row) {
    var self = this;
    function side(list, cls) { return h("div.side." + cls, null, (list || []).map(function (ref) { return self.chip(ref, "side"); })); }
    if (row.wall) { var w = this.wall(row.wall); return w ? h("div.row.wall-row", null, w) : null; }
    if (row.nodes) return h("div.row.nodes-row", null, row.nodes.map(function (ref) { return self.chip(ref, "row"); }));
    if (row.pair) return h("div.row.pair-row", null, row.pair.map(function (ref) { return self.spineCell(ref); }));
    return h("div.row", null, side(row.left, "left"), row.spine ? this.spineCell(row.spine) : h("div.spine"), side(row.right, "right"));
  };

  View.prototype.spineCell = function (ref) {
    var id = SE.resolveRef(C, App.state.stack, ref);
    var chip = this.chip(ref, "spine");
    if (!chip) return h("div.spine");
    var cell = h("div.spine", null, this.pills(id), chip);
    var c = chip.classList.contains("chip") ? chip : chip.querySelector(".chip");
    c.addEventListener("mouseenter", function () { cell.classList.add("expanded"); });
    c.addEventListener("mouseleave", function () { cell.classList.remove("expanded"); });
    c.addEventListener("focus", function () { cell.classList.add("expanded"); });
    c.addEventListener("blur", function () { cell.classList.remove("expanded"); });
    return cell;
  };

  View.prototype.band = function (layer) {
    var self = this, stack = App.state.stack;
    var rows = layer.rows.map(function (r) { return self.row(r); }).filter(Boolean);
    var rules = App.rulesNow(this.tab).filter(function (r) { return r.layers.indexOf(layer.id) !== -1; });
    var controls = [];
    (layer.pickers || []).forEach(function (pid) { if (C.pickers[pid].display !== "segmented") controls.push(renderPicker(pid)); });
    if (rules.length) controls.push(h("div.rules", { "aria-label": "Notes for " + layer.title }, rules.map(function (r) {
      return h("div.rule." + r.level, { "data-rule": r.id }, h("span.rule-icon", { "aria-hidden": "true" }, r.level === "warn" ? "⚠" : "ℹ"),
        h("span", null, h("span.sr-only", null, r.level === "warn" ? "Warning: " : "Note: "), r.text));
    })));
    var jumps = [].concat(layer.jumps || layer.jump || []).map(function (j, i) {
      return h("a.btn.jump-link", { href: "#", "data-jump": j.tab, "data-focus-key": "jump:" + layer.id + (i ? ":" + i : ""), onclick: function (e) {
        // a link with no layer lands on the other tab's heading
        e.preventDefault();
        // some bands only exist for certain picks (the Kubernetes band needs EKS)
        Object.keys(j.pick || {}).forEach(function (p) { App.setPick(p, j.pick[p], { silent: true }); });
        App.switchTab(j.tab, j.layer ? { scrollTo: "band-" + j.layer } : { focus: "intro" });
        var tab = (C.tabs.filter(function (t) { return t.id === j.tab; })[0] || {}).title;
        var band = (C.layers.filter(function (l) { return l.id === j.layer; })[0] || {}).title;
        App.announce("Switched to the " + tab + " tab" + (band ? ": " + band : "") + ".");
      } }, "↗ " + j.label);
    });
    if (layer.picture) jumps.unshift(h("button.btn.jump-link", { type: "button", "data-see-picture": layer.picture.key, "data-focus-key": "picture:" + layer.id,
      onclick: function () { App.showPicture(layer.tab, layer.picture.key); } }, "▣ " + layer.picture.label));
    if (jumps.length) controls.unshift(h("div.jump-row", null, jumps));
    (layer.widgets || []).forEach(function (wid) { controls.push(self.widget(wid)); });
    var threats = self.bandThreats(layer);
    if (threats) controls.push(threats);
    if (App.state.cloud === "gcp") {
      var ids = Object.keys(SE.placedNodes(C, stack, this.tab)).filter(function (id) { return C.nodes[id].layer === layer.id && C.nodes[id].gcp; });
      if (ids.length) controls.push(h("div.panel.gcp-notes", null, h("h3", null, "On Google Cloud"),
        h("dl", null, ids.map(function (id) { return [h("dt", null, C.nodes[id].name + " → " + C.nodes[id].gcp.name), h("dd", null, C.nodes[id].gcp.note)]; }))));
    }
    var extraTop = layer.vpc && layer.id === "network" && C.nodes.vpc ? h("button.btn.small.vpc-tag", { type: "button", "data-node-link": "vpc", "data-focus-key": "vpc-tag",
      onclick: function (e) { App.Modal.open("vpc", { opener: e.currentTarget, layer: "network" }); } }, "▭ " + App.chipName("vpc").full + " " + ((C.nodes.vpc.extras || {}).cidr || "")) : null;
    return h("section.band" + (layer.vpc ? ".vpc" : "") + (layer.deploy ? ".deploy" : ""), { id: "band-" + layer.id, "data-layer": layer.id, "aria-labelledby": "band-title-" + layer.id },
      h("div.band-head", null,
        h("h2", { id: "band-title-" + layer.id, tabindex: "-1" }, layer.title, layer.deploy ? h("span.band-tag", null, "deploy time · runs once, before any visitor") : null),
        App.audioButton && layer.id !== "realtime" ? App.audioButton(App.audioIdForLayer(layer), layer.title) : null,
        App.Cards.deckButton(layer),
        h("p", null, layer.blurb)),
      h("div.band-diagram", null, extraTop, rows),
      h("div.band-controls", null, controls));
  };

  View.prototype.bandThreats = function (layer) {
    var list = (C.layerAttacks && C.layerAttacks[layer.id]) || [];
    if (!list.length) return null;
    var stack = App.state.stack, ws = App.state.widget;
    function isExposed(a) {
      if (!a.exposedWhen) return false;
      return [].concat(a.exposedWhen).some(function (cond) { return SE.matches(C, cond, stack); });
    }
    var exposedCount = list.filter(isExposed).length;
    var open = !!ws["open:threats:" + layer.id];
    var det = h("details.widget.band-threats", { "data-threats": layer.id, open: open ? true : null },
      h("summary", { "data-focus-key": "threats:" + layer.id },
        h("span", { "aria-hidden": "true" }, "🛡️ "),
        "Attack vectors at this layer (" + list.length + ")",
        exposedCount ? h("span.threat-exp-badge", null, "· " + exposedCount + " exposed in your stack") : null),
      h("div.widget-body", null,
        h("div.threat-list", null, list.map(function (a) {
          var exp = isExposed(a);
          return h("article.threat-item" + (exp ? ".exposed" : ""), { "data-threat": a.id, "data-exposed": exp ? "true" : "false" },
            h("div.threat-head", null,
              h("strong", null, a.name),
              h("span.threat-surface", null, a.surface),
              exp ? h("span.threat-exp-pill", null, "Exposed in current stack") : null),
            h("p.threat-row", null, h("strong", null, "How attackers try it: "), a.how),
            h("p.threat-row", null, h("strong", null, "How we prevent it: "), a.prevent),
            h("div.threat-actions", null,
              (a.defenses || []).map(function (id) {
                var n = C.nodes[id];
                if (!n) return null;
                return h("button.btn.small", { type: "button", "data-node-link": id, onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget, layer: n.layer }); } },
                  (n.icon ? n.icon + " " : "") + App.nodeName(id));
              }),
              a.scenario && App.openSecurityScenario ? h("button.btn.small.primary", { type: "button", "data-open-scenario": a.scenario, onclick: function () { App.openSecurityScenario(a.scenario); } }, "Walk through in Security →") : null));
        }))));
    det.addEventListener("toggle", function () { ws["open:threats:" + layer.id] = det.open; });
    return det;
  };

  View.prototype.widget = function (wid) {
    var w = C.widgets[wid], ws = App.state.widget;
    var body = h("div.widget-body", null, w.intro ? h("p.widget-intro", null, w.intro) : null);
    var det = h("details.widget", { "data-widget": wid, open: ws["open:" + wid] === false ? null : true },
      h("summary", { "data-focus-key": "widget:" + wid }, w.title), body);
    det.addEventListener("toggle", function () { ws["open:" + wid] = det.open; });
    var fn = App.widgets[wid];
    if (fn) { try { fn(body, { state: App.state, view: this }); } catch (e) { body.appendChild(h("p", null, "Widget failed: " + e.message)); if (root.console) console.error(e); } }
    else body.appendChild(h("p.muted", null, "Coming soon."));
    return det;
  };

  View.prototype.legend = function () {
    var kinds = (this.cfg.legendKinds || LEGEND_KINDS), hide = {};
    (this.cfg.legendHide || []).forEach(function (k) { hide[k] = true; });
    return h("details.legend", { open: App.state.widget["open:legend:" + this.tab] === false ? null : true, ontoggle: function (e) { App.state.widget["open:legend:" + this.tab] = e.currentTarget.open; }.bind(this) },
      h("summary", null, "Legend: what the shapes and colors mean"),
      h("div.legend-grid", null,
        h("div.legend-item", null, h("span.legend-swatch.sw-component"), "Solid border = component: a part, a program or a service"),
        hide.wall ? null : h("div.legend-item", null, h("span.legend-swatch.sw-wall"), "Striped bar = wall: traffic is checked as it passes through"),
        h("div.legend-item", null, h("span.legend-swatch.sw-pattern"), "Dotted border = pattern: a technique, not a box you deploy"),
        h("div.legend-item", null, h("span.legend-swatch.sw-offpath"), "Dashed border = not on the request path"),
        hide.switch ? null : h("div.legend-item", null, h("span.legend-swatch.sw-switch"), "Switch = optional, turn it off to remove it"),
        (this.cfg.pills && this.cfg.pills.legend || [[["200", "304"], "Status pills: 2xx/3xx success"], [["429", "502"], "Status pills: 4xx/5xx errors (hover a chip for full text)"]]).map(function (row, i) {
          return h("div.legend-item", null, row[0].map(function (t) { return h("span.pill." + (i ? "err" : "ok"), null, t); }), row[1]);
        }),
        kinds.map(function (k) {
          var svg = document.createElementNS(SVGH.NS, "svg");
          svg.setAttribute("class", "legend-line"); svg.setAttribute("viewBox", "0 0 34 10"); svg.setAttribute("aria-hidden", "true");
          svg.appendChild(SVGH.el("line", { x1: 1, y1: 5, x2: 33, y2: 5, "class": "lane k-" + k[0] }));
          return h("div.legend-item", null, h("span.dot-kind.k-" + k[0], { "aria-hidden": "true" }), svg, "Moving dot: " + k[1]);
        })));
  };

  View.prototype.playbar = function () {
    var self = this, cfg = this.cfg, plan = this.plan;
    var scen = plan.scenarios || [];
    var sel = scen.length > 1 ? h("select", { id: "scenario-" + this.tab, "data-focus-key": "scenario:" + this.tab, onchange: function (e) {
      if (self.tab === "infra") App.state.scenario = e.target.value; else (App.state.scenarios = App.state.scenarios || {})[self.tab] = e.target.value; App.announce("Scenario: " + e.target.options[e.target.selectedIndex].text); App.emit({ type: "scenario" });
    } }, scen.map(function (s) { return h("option", { value: s.id, selected: s.id === plan.scenario.id ? true : null }, s.label); })) : null;
    var reduced = App.reducedMotion();
    this.playBtn = reduced
      ? h("button.btn", { type: "button", "data-focus-key": "play:" + this.tab, onclick: function () { document.getElementById("motion-toggle").click(); } }, "▶ Turn motion on")
      : h("button.btn.primary", { type: "button", "data-focus-key": "play:" + this.tab, "aria-pressed": this.playing ? "true" : "false",
        onclick: function () { self.playing ? self.pause() : self.start(); } }, this.playing ? "⏸ Pause" : "▶ Play route");
    var follow = reduced ? null : h("label.follow", null,
      h("input", { type: "checkbox", "data-focus-key": "follow:" + this.tab, checked: App.state.follow ? true : null,
        onchange: function (e) { App.state.follow = e.target.checked; } }), " Follow the request");
    this.statusEl = h("span.status", { id: "flow-status-" + this.tab }, reduced ? "Routes are drawn as static arrows. Turn Motion on to animate." : (this.playing ? "Playing…" : "Press Play to send a request."));
    this.dnsEl = h("span.dns-cache", { id: "dns-cache-" + this.tab });
    return h("div.playbar", { role: "group", "aria-label": "Animation controls" },
      cfg.originPicker ? renderPicker(cfg.originPicker, { inline: true }) : null,
      sel ? h("span.scenario", null, h("label", { "for": "scenario-" + this.tab }, "Scenario"), sel) : null,
      this.playBtn, follow,
      cfg.dnsReplay !== false && plan.segments.some(function (s) { return s.kind === "dns"; }) ? h("button.btn.small", { type: "button", "data-focus-key": "dns:" + this.tab,
        onclick: function () { self.flow.dnsAt = {}; App.announce("DNS cache cleared. The next request starts with a DNS lookup."); if (!self.playing) self.start(); } }, "Clear DNS cache") : null,
      this.dnsEl, this.statusEl);
  };

  View.prototype.srLists = function (visible) {
    var sr = this.plan.sr, tab = this.tab, hd = visible ? "h3" : "h2";
    function sections(list) {
      return list.map(function (s) { return [h(hd, null, s.title), h("ol", { "data-sr": "step-" + s.id }, s.items.map(function (t) { return h("li", null, t); }))]; });
    }
    var body = [
      sr.dns ? h("p", { "data-sr": "dns" }, sr.dns) : null,
      sections(sr.before || []),
      h(hd, null, "Request route, in order"),
      h("ol", { "data-sr": "forward" }, sr.forward.map(function (t) { return h("li", null, t); })),
      sr.ret.length ? h(hd, null, "Return route, in order") : null,
      sr.ret.length ? h("ol", { "data-sr": "return" }, sr.ret.map(function (t) { return h("li", null, t); })) : null,
      sections(sr.after || [])];
    if (!visible) return h("div.sr-only", { id: "sr-route-" + tab }, body);
    var key = "route-open:" + tab;
    return h("details.route-list", { id: "sr-route-" + tab, open: App.state.widget[key] === false ? null : true,
      ontoggle: function (e) { App.state.widget[key] = e.currentTarget.open; } },
      h("summary", { "data-focus-key": "route-list:" + tab }, this.cfg.routeTitle || "The route, step by step"), h("div.route-body", null, body));
  };

  // Tabs with a picture on top have their own "Play all" there. On phones the route's Play button floats,
  // so it only appears once the route itself is on screen.
  View.prototype.watchStage = function () {
    var bar = this.panel.querySelector(".playbar");
    if (this.stageWatch) this.stageWatch.disconnect();
    if (!root.IntersectionObserver || !this.panel.querySelector(".tab-diagram")) return;
    bar.classList.add("waits");
    this.stageWatch = new IntersectionObserver(function (es) { bar.classList.toggle("near", es[es.length - 1].isIntersecting); });
    this.stageWatch.observe(this.stage);
  };

  View.prototype.render = function () {
    var self = this, panel = this.panel, cfg = this.cfg;
    var wasPlaying = this.playing;
    if (this.flow) this.flow.stop();
    this.computePlan();
    var entryKey = this.plan.entry ? this.plan.entry.node : null;
    if (this.flow && entryKey !== this.lastEntry) this.flow.dnsAt = {};
    this.lastEntry = entryKey;

    App.preservingFocus(function () {
      var layers = C.layers.filter(function (l) { return l.tab === self.tab && !l.hidden && SE.layerVisible(C, l, App.state.stack); });
      var rail = layers.filter(function (l) { return l.rail; })[0];
      var bands = layers.filter(function (l) { return !l.rail; });
      self.stage = h("div.stage", { id: "stage-" + self.tab });
      self.under = document.createElementNS(SVGH.NS, "svg"); self.under.setAttribute("class", "lanes-under"); self.under.setAttribute("aria-hidden", "true");
      self.over = document.createElementNS(SVGH.NS, "svg"); self.over.setAttribute("class", "lanes-over"); self.over.setAttribute("aria-hidden", "true");
      self.labels = h("div.flow-labels", { "aria-hidden": "true" });
      self.stage.appendChild(self.under);
      bands.forEach(function (l) { self.stage.appendChild(self.band(l)); });
      self.stage.appendChild(self.over); self.stage.appendChild(self.labels);
      var railEl = rail ? h("aside.rail", { "aria-labelledby": "band-title-" + rail.id, id: "band-" + rail.id },
        h("h2", { id: "band-title-" + rail.id, tabindex: "-1" }, rail.title),
        App.audioButton ? App.audioButton(App.audioIdForLayer(rail), rail.title) : null, h("p", null, rail.blurb),
        rail.rows.map(function (r) { return (r.nodes || []).map(function (ref) { return self.chip(ref, "rail"); }); })) : null;
      panel.innerHTML = "";
      panel.appendChild(h("div.tab-intro", null, h("div", null,
        h("div.intro-head", null, h("h1", { tabindex: "-1", "data-focus-key": "intro:" + self.tab }, cfg.title),
          App.audioButton ? App.audioButton("tab-" + self.tab, "overview of the " + (C.tabs.filter(function (t) { return t.id === self.tab; })[0] || {}).title + " tab") : null),
        h("p", null, cfg.intro)), cfg.introExtra ? cfg.introExtra() : null));
      var topEl = cfg.top ? cfg.top() : null;
      if (topEl) panel.appendChild(topEl);
      panel.appendChild(self.playbar());
      panel.appendChild(self.legend());
      var still = App.reducedMotion();
      if (still) panel.appendChild(self.srLists(true));   // motion off: show every step in words
      panel.appendChild(h("div.stage-wrap", null, self.stage, railEl));
      if (!still) panel.appendChild(self.srLists(false));
      var afterEl = cfg.after ? cfg.after() : null;
      if (afterEl) panel.appendChild(afterEl);
    });

    if (!this.flow) {
      this.flow = Flow.create({ stage: this.stage, under: this.under, over: this.over, labels: this.labels,
        chipFor: function (id) { return self.stage.querySelector('[data-node="' + id + '"].chip, [data-node="' + id + '"].wall') || (self.panel.querySelector('.rail [data-node="' + id + '"]')); },
        columnFor: function (id) { var el = self.flow.o.chipFor(id); return el ? (el.closest(".band-diagram") || el.closest(".rail")) : null; },
        reducedMotion: App.reducedMotion, onEvent: function (t, d) { self.onFlowEvent(t, d); } });
    } else {
      this.flow.o.stage = this.stage; this.flow.o.under = this.under; this.flow.o.over = this.over; this.flow.o.labels = this.labels;
    }
    this.layoutFlow();
    if (wasPlaying && !App.reducedMotion()) this.start();
    else this.playing = false;
    this.observe();
    if (cfg.top) this.watchStage();
  };

  View.prototype.layoutFlow = function () {
    if (!this.panel.offsetParent && this.panel.hidden) return;
    this.flow.render(this.plan);
    this.drawBoundary();
  };

  View.prototype.drawBoundary = function () {
    var vpcBands = this.stage.querySelectorAll(".band.vpc .band-diagram");
    if (!vpcBands.length) return;
    var a = SVGH.box(vpcBands[0], this.stage), b = SVGH.box(vpcBands[vpcBands.length - 1], this.stage);
    var g = SVGH.el("g", { "class": "vpc" }, this.under);
    this.under.insertBefore(g, this.under.firstChild.nextSibling);
    SVGH.el("rect", { x: a.left + 2, y: a.top + 4, width: a.w - 4, height: b.bottom - a.top - 8, rx: 14, "class": "vpc-boundary" }, g);
  };

  View.prototype.observe = function () {
    var self = this;
    if (this.ro) this.ro.disconnect();
    if (!root.ResizeObserver) return;
    var lastW = this.stage.clientWidth, lastH = this.stage.scrollHeight, t = null;
    this.ro = new ResizeObserver(function () {
      var w = self.stage.clientWidth, hh = self.stage.scrollHeight;
      if (Math.abs(w - lastW) < 2 && Math.abs(hh - lastH) < 2) return;
      lastW = w; lastH = hh;
      clearTimeout(t);
      t = setTimeout(function () {
        var was = self.playing;
        self.flow.stop();
        self.layoutFlow();
        if (was) self.start();
      }, 120);
    });
    this.ro.observe(this.stage);
  };

  View.prototype.trace = function (id) {
    if (!this.flow) return;
    this.flow.trace(id);
  };

  View.prototype.start = function () {
    if (App.reducedMotion() || !this.flow) return;
    var self = this, token = ++this.loopToken;
    this.playing = true;
    if (this.playBtn) { this.playBtn.textContent = "⏸ Pause"; this.playBtn.setAttribute("aria-pressed", "true"); }
    if (this.statusEl) this.statusEl.textContent = "Playing: the request starts now…";
    (function loop() {
      if (token !== self.loopToken || !self.playing) return;
      self.flow.play().then(function (finished) {
        if (token !== self.loopToken || !self.playing) return;
        setTimeout(loop, finished ? 900 : 300);
      }, function (e) { if (root.console) console.error(e); self.pause(); });
    })();
    this.tickDns();
  };

  View.prototype.pause = function () {
    this.playing = false; this.loopToken++;
    if (this.flow) this.flow.stop();
    if (this.playBtn) { this.playBtn.textContent = "▶ Play"; this.playBtn.setAttribute("aria-pressed", "false"); }
    if (this.statusEl) this.statusEl.textContent = "Paused.";
  };

  View.prototype.tickDns = function () {
    var self = this;
    clearInterval(this.dnsTimer);
    this.dnsTimer = setInterval(function () {
      if (!self.dnsEl || !self.plan || !self.plan.entry) return;
      var last = self.flow.dnsAt[self.plan.origin];
      if (!last) { self.dnsEl.textContent = "DNS: not cached"; return; }
      var left = Math.max(0, Math.ceil((self.plan.dnsTtlSeconds * 1000 - (Date.now() - last)) / 1000));
      self.dnsEl.textContent = left > 0 ? "DNS cached → " + App.nodeName(self.plan.entry.node) + " (" + left + " s left)" : "DNS expired: next request looks it up again";
    }, 500);
  };

  View.prototype.onFlowEvent = function (type, d) {
    if (!this.statusEl) return;
    var words = this.cfg.hopWords || {};
    if (type === "hop" && d.phase === "forward") this.statusEl.textContent = (words[d.kind] || { build: "Build", render: "Rendering", dns: "DNS", token: "Session cookie", event: "Server push" }[d.kind] || "Request") + " → " + App.nodeName(d.node);
    else if (type === "hop" && d.phase === "return") this.statusEl.textContent = (words.response || "Response") + " ← " + App.nodeName(d.node);
    else if (type === "dns") this.statusEl.textContent = "DNS answered: " + (d.entry ? App.nodeName(d.entry.node) : "");
    else if (type === "turnaround") this.statusEl.textContent = "Turned around at " + App.nodeName(d.at) + ": " + d.status;
    else if (type === "done") this.statusEl.textContent = "Done: " + (this.plan.turnaround ? this.plan.turnaround.status : (this.plan.okStatus || "200 OK")) + ". " + (this.cfg.nextText || "Next request shortly.");
    if (type === "hop" && App.state.follow && this.flow && d.node) {
      var el = this.flow.o.chipFor(d.node);
      if (el && (d.phase === "forward" || d.phase === "return" || d.phase === "pipeline")) {
        var r = el.getBoundingClientRect(), top = (App.stickyHeight ? App.stickyHeight() : 0);
        if (r.top < top + 20 || r.bottom > innerHeight - 40) el.scrollIntoView({ block: "center", behavior: App.reducedMotion() ? "auto" : "smooth" });
      }
    }
    if (this.cfg.onFlowEvent) this.cfg.onFlowEvent(type, d);
  };

  View.prototype.show = function () { this.render(); if (this.cfg.autoplay !== false && !App.reducedMotion() && !this.autoplayed) { this.autoplayed = true; this.start(); } };
  View.prototype.hide = function () { this.pause(); clearInterval(this.dnsTimer); };

  App.Diagram = { create: function (panel, cfg) { return new View(panel, cfg); }, renderPicker: renderPicker, compactStatus: compactStatus };
})(window);
