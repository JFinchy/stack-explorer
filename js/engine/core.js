/* Stack Explorer engine core: pure functions over (CATALOG, stack). No DOM.
   Loaded by the page and by check.mjs (Node vm), so it must stay DOM-free. */
(function (root) {
  "use strict";
  var SE = root.SE = root.SE || {};

  // ---------- small utils ----------
  function isSlot(ref) { return typeof ref === "string" && ref.indexOf("slot:") === 0; }
  function slotPicker(ref) { return ref.slice(5); }
  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (src) Object.keys(src).forEach(function (k) { target[k] = src[k]; });
    }
    return target;
  }
  function fill(template, vars) {
    if (!template) return template;
    return String(template).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }
  SE.util = { isSlot: isSlot, slotPicker: slotPicker, assign: assign, fill: fill };

  // ---------- stack ----------
  SE.defaultStack = function (C) {
    var picks = {}, toggles = {};
    Object.keys(C.pickers).forEach(function (id) { picks[id] = C.pickers[id].default; });
    Object.keys(C.toggles).forEach(function (id) { toggles[id] = C.toggles[id].default !== false; });
    return { picks: picks, toggles: toggles };
  };

  SE.toggleForNode = function (C, nodeId) {
    var ids = Object.keys(C.toggles);
    for (var i = 0; i < ids.length; i++) if (C.toggles[ids[i]].node === nodeId) return ids[i];
    return null;
  };

  SE.isOn = function (C, stack, toggleId) {
    if (!(toggleId in C.toggles)) return false;
    var v = stack.toggles && stack.toggles[toggleId];
    return v === undefined ? C.toggles[toggleId].default !== false : !!v;
  };

  // ---------- conditions ----------
  SE.matches = function (C, cond, stack) {
    if (!cond) return true;
    return Object.keys(cond).every(function (key) {
      var vals = cond[key] || [];
      if (key === "on") return vals.every(function (t) { return SE.isOn(C, stack, t); });
      if (key === "off") return vals.every(function (t) { return !SE.isOn(C, stack, t); });
      return vals.indexOf(stack.picks[key]) !== -1;
    });
  };

  function nodeName(C, id) { var n = C.nodes[id]; return n ? n.name : id; }
  function joinOr(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " or " + list[list.length - 1]; }

  /** Plain-English description of a condition, e.g. "Compute is Lambda and Database is Aurora". */
  SE.describe = function (C, cond) {
    if (!cond) return "";
    return Object.keys(cond).map(function (key) {
      var vals = cond[key] || [];
      if (key === "on") return vals.map(function (t) { return (C.toggles[t] || {}).label + " is on"; }).join(" and ");
      if (key === "off") return vals.map(function (t) { return (C.toggles[t] || {}).label + " is off"; }).join(" and ");
      var p = C.pickers[key];
      return (p ? p.label : key) + " is " + joinOr(vals.map(function (v) { return nodeName(C, v); }));
    }).join(" and ");
  };

  // ---------- presence ----------
  SE.pickerVisible = function (C, pickerId, stack) {
    var p = C.pickers[pickerId];
    return !!p && SE.matches(C, p.showWhen, stack);
  };

  SE.layerVisible = function (C, layer, stack) { return SE.matches(C, layer.showWhen, stack); };

  SE.resolveRef = function (C, stack, ref) {
    if (!ref) return null;
    if (isSlot(ref)) {
      var pid = slotPicker(ref);
      if (!SE.pickerVisible(C, pid, stack)) return null;
      return stack.picks[pid] || null;
    }
    return ref;
  };

  /** The picker a node is an option of (or null). */
  SE.pickerOf = function (C, nodeId) {
    var ids = Object.keys(C.pickers);
    for (var i = 0; i < ids.length; i++) if (C.pickers[ids[i]].options.indexOf(nodeId) !== -1) return C.pickers[ids[i]];
    return null;
  };

  /** Why a node is not part of the current stack, or null if it is. */
  SE.absence = function (C, stack, nodeId) {
    var n = C.nodes[nodeId];
    if (!n) return { reason: "missing" };
    var p = SE.pickerOf(C, nodeId);
    if (p) {
      if (!SE.pickerVisible(C, p.id, stack)) return { reason: "picker-hidden", picker: p.id, when: p.showWhen };
      if (stack.picks[p.id] !== nodeId) return { reason: "not-selected", picker: p.id };
    }
    if (n.appliesWhen && !SE.matches(C, n.appliesWhen, stack)) return { reason: "not-applicable", when: n.appliesWhen };
    return null;
  };

  /** Node ids drawn on the page for this stack (refs in visible layer rows, resolved). */
  SE.placedNodes = function (C, stack, tab) {
    var set = {};
    C.layers.forEach(function (layer) {
      if (tab && layer.tab !== tab) return;
      if (layer.hidden || !SE.layerVisible(C, layer, stack)) return;
      layer.rows.forEach(function (row) {
        var refs = [];
        if (row.spine) refs.push(row.spine);
        if (row.wall) refs.push(row.wall);
        ["left", "right", "nodes", "pair"].forEach(function (k) { if (row[k]) refs = refs.concat(row[k]); });
        refs.forEach(function (ref) {
          var id = SE.resolveRef(C, stack, ref);
          if (!id || !C.nodes[id] || C.nodes[id].none) return;
          if (SE.absence(C, stack, id)) return;
          set[id] = true;
        });
      });
    });
    return set;
  };

  function variantOf(C, obj, stack) {
    if (!obj.variants) return obj;
    for (var i = 0; i < obj.variants.length; i++) {
      var v = obj.variants[i];
      if (SE.matches(C, v.when, stack)) {
        var merged = assign({}, obj, v);
        delete merged.when; delete merged.variants;
        return merged;
      }
    }
    return obj;
  }
  SE.variantOf = variantOf;

  // ---------- flow planning ----------
  /**
   * Resolve a flow definition into a plan the animator (or a test) can play.
   * opts: { scenario }
   */
  SE.plan = function (C, flowId, stack, opts) {
    opts = opts || {};
    var flow = C.flows[flowId];
    if (!flow) throw new Error("Unknown flow " + flowId);
    var placed = SE.placedNodes(C, stack, flow.tab);
    var scenarios = (flow.scenarios || []).filter(function (s) { return SE.matches(C, s.when, stack) && !(s.unless && SE.matches(C, s.unless, stack)); });
    var scenario = null;
    for (var i = 0; i < scenarios.length; i++) if (scenarios[i].id === opts.scenario) scenario = scenarios[i];
    var scenarioFallback = !!opts.scenario && !scenario;
    if (!scenario) scenario = scenarios[0] || { id: "default" };

    function nodeOn(id) {
      var n = C.nodes[id];
      if (!n || !placed[id]) return false;
      if (n.optional) { var t = SE.toggleForNode(C, id); if (t && !SE.isOn(C, stack, t)) return false; }
      return true;
    }
    function stopActive(s, id, requirePath) {
      if (!id || !nodeOn(id)) return false;
      if (requirePath && C.nodes[id].inPath === false) return false;
      if (s.unless && SE.matches(C, s.unless, stack)) return false;
      if (s.when && !SE.matches(C, s.when, stack)) return false;
      return true;
    }
    function toHop(s, id) {
      var v = variantOf(C, s, stack);
      return {
        node: id, ref: s.stop,
        egress: v.egress || "pass", egressLabel: v.egressLabel || null,
        statuses: v.statuses || null, label: v.label || null, returnLabel: v.returnLabel || null,
        works: !!v.works, edgeCache: !!v.edgeCache, appCache: !!v.appCache, blocker: !!v.blocker,
        turnFor: v.turnFor || null
      };
    }
    function resolveStops(stops, requirePath) {
      var out = [];
      (stops || []).forEach(function (s) {
        if (s.fork) {
          var branches = s.fork.map(function (b) { return resolveStops(b, requirePath); })
            .filter(function (b) { return b.length; });
          if (branches.length) out.push({ fork: branches });
          return;
        }
        var id = SE.resolveRef(C, stack, s.stop);
        if (stopActive(s, id, requirePath)) out.push(toHop(s, id));
      });
      return out;
    }

    // entry point for DNS
    var entry = null;
    (flow.entryPoints || []).forEach(function (e) { if (!entry && nodeOn(e.node)) entry = e; });

    var origin = SE.resolveRef(C, stack, flow.origin);
    var plan = {
      flowId: flowId, tab: flow.tab, origin: origin, scenario: scenario, scenarioFallback: scenarioFallback,
      scenarios: scenarios, dnsTtlSeconds: flow.dnsTtlSeconds || 0, okStatus: scenario.statusKind === "ok" && !scenario.turnAt ? (flow.okStatus || null) : null,
      entry: entry ? { node: entry.node, host: entry.host, name: nodeName(C, entry.node) } : null,
      segments: [], turnaround: null, forward: [], ret: [], works: null
    };
    var vars = { entry: plan.entry ? plan.entry.name : "?", host: plan.entry ? plan.entry.host : "?" };

    var requestSeg = null;
    flow.segments.forEach(function (raw) {
      var seg = variantOf(C, raw, stack);
      if (seg.when && !SE.matches(C, seg.when, stack)) return;
      if (seg.unless && SE.matches(C, seg.unless, stack)) return;
      if (seg.scenarios && seg.scenarios.indexOf(scenario.id) === -1) return;
      var out = {
        id: seg.id, kind: seg.kind, type: seg.type, trigger: seg.trigger || "always",
        label: fill(seg.label, vars), host: seg.host || null, concurrentWith: seg.concurrentWith || null,
        repeat: seg.repeat || 1, repeatLabel: seg.repeatLabel || null,
        holdAt: seg.holdAt || null, holdLabel: seg.holdLabel || null,
        times: seg.times || 0, then: seg.then || null, direction: seg.direction || null,
        requiresWorks: !!seg.requiresWorks, hops: []
      };
      if (seg.type === "request" || seg.type === "pipeline") {
        out.hops = resolveStops(seg.stops, true);
        if (seg.type === "request") {
          var turnAt = scenario.turnAt, idx = -1, turnNode = null;
          var isTurn = function (h) { return turnAt === "stop" ? !!(h.turnFor && h.turnFor.indexOf(scenario.id) !== -1) : !!h[turnAt]; };
          // "stop": the first hop whose turnFor lists this scenario (Delivery: CI, review, rollback...).
          // A turn inside a fork cuts that branch at the failing job; the parallel branches still run to the end.
          if (turnAt) out.hops.forEach(function (h, j) {
            if (idx !== -1) return;
            if (h.fork) {
              var cutFork = null;
              h.fork.forEach(function (branch, b) {
                if (cutFork) return;
                for (var k = 0; k < branch.length; k++) if (isTurn(branch[k])) { cutFork = { b: b, k: k, node: branch[k].node }; break; }
              });
              if (cutFork) {
                idx = j; turnNode = cutFork.node;
                out.hops[j] = assign({}, h, { fork: h.fork.map(function (branch, b) { return b === cutFork.b ? branch.slice(0, cutFork.k + 1) : branch; }) });
              }
            } else if (isTurn(h)) { idx = j; turnNode = h.node; }
          });
          if (idx >= 0) {
            out.hops = out.hops.slice(0, idx + 1);
            plan.turnaround = { at: turnNode, status: scenario.status, statusKind: scenario.statusKind || "ok", label: scenario.label };
          }
          // feedback returns along the main lane only: parallel jobs (a fork) are not revisited
          out.ret = out.hops.filter(function (h) { return !h.fork; }).reverse();
          var worksHop = out.hops.filter(function (h) { return h.works; })[0];
          plan.works = worksHop ? worksHop.node : null;
          plan.forward = flatHops(out.hops); plan.ret = out.ret;
          requestSeg = out;
        }
      } else if (seg.stops === "@request") {
        if (!requestSeg || !plan.works) return;
        var cut = -1;
        requestSeg.hops.forEach(function (h, j) { if (h.node === plan.works) cut = j; });
        out.hops = requestSeg.hops.slice(0, cut + 1).map(function (h) { return assign({}, h); });
      } else {
        out.hops = resolveStops(seg.stops, false);
        if (out.hops.length < 2) return;            // a side trip needs both ends present
        if (seg.then) {
          if (!nodeOn(seg.then)) return;
          out.thenHop = { node: seg.then };
        }
      }
      if (out.requiresWorks && !plan.works) return;
      if (!out.hops.length) return;
      plan.segments.push(out);
    });

    plan.touch = SE.touchMap(plan);
    plan.sr = SE.srText(C, plan);
    return plan;
  };

  function flatHops(hops) {
    var out = [];
    hops.forEach(function (h) {
      if (h.fork) h.fork.forEach(function (b) { out = out.concat(flatHops(b)); });
      else out.push(h);
    });
    return out;
  }
  SE.flatHops = flatHops;

  /** Route tag of a segment's lanes. The request segment yields "request" and "response". */
  SE.touchMap = function (plan) {
    var map = {};
    function add(id, tag) { (map[id] = map[id] || {})[tag] = true; }
    plan.segments.forEach(function (seg) {
      flatHops(seg.hops).forEach(function (h) { add(h.node, seg.kind); });
      if (seg.thenHop) add(seg.thenHop.node, seg.kind);
      if (seg.type === "request") {
        (seg.ret || []).forEach(function (h) { if (h.egress !== "skip") add(h.node, "response"); });
      }
    });
    var out = {};
    Object.keys(map).forEach(function (k) { out[k] = Object.keys(map[k]); });
    return out;
  };

  function statusText(st) {
    if (!st) return "";
    var parts = [];
    if (st.ok && st.ok.length) parts.push("success: " + st.ok.join(", "));
    if (st.err && st.err.length) parts.push("errors: " + st.err.join(", "));
    return parts.join("; ");
  }
  SE.statusText = statusText;

  /** Screen-reader text: forward list, return list, DNS sentence. */
  SE.srText = function (C, plan) {
    // after a parallel step: say where the lanes meet, unless the route stops inside them
    function forkEnd(h, j, arr) {
      var turnsInside = plan.turnaround && h.fork.some(function (b) { return b.some(function (x) { return x.node === plan.turnaround.at; }); });
      if (turnsInside) return ". The change is stopped inside these parallel jobs.";
      return j < arr.length - 1 ? ". The lanes meet at " + nodeName(C, arr[j + 1].node) + "." : ".";
    }
    var fwd = [], ret = [], dns = "", before = [], after = [];
    var reqSeg = plan.segments.filter(function (s) { return s.type === "request"; })[0] ||
      plan.segments.filter(function (s) { return s.type === "pipeline"; })[0];
    function hopText(h) {
      var t = nodeName(C, h.node);
      if (h.label) t += " — " + h.label;
      var st = statusText(h.statuses);
      if (st) t += " (" + st + ")";
      return t;
    }
    // every other segment (build, side trips, rendering pipeline, API calls), in the order it plays
    var seenReq = false, trips = null;
    plan.segments.forEach(function (s) {
      if (s === reqSeg) { seenReq = true; trips = null; return; }
      if (s.kind === "dns") return;
      var into = seenReq ? after : before;
      var once = s.trigger === "once" ? " (first visit only)" : "";
      if (s.type === "pipeline") {
        trips = null;
        var items = [];
        s.hops.forEach(function (h, j, arr) {
          if (h.fork) items.push("In parallel: " + h.fork.map(function (b) { return b.map(hopText).join(", then "); }).join("; and at the same time, ") + forkEnd(h, j, arr));
          else items.push(hopText(h));
        });
        into.push({ id: s.id, title: (s.kind === "build" ? "Build step, once at deploy time" : s.kind === "render" ? "Rendering in the browser, in order" : (s.label || s.id)) + (s.kind === "build" ? "" : once), items: items });
        return;
      }
      var line = flatHops(s.hops).map(function (h) { return nodeName(C, h.node); }).join(" → ") + (s.label ? ": " + s.label : "") + once;
      if (!trips) { trips = { id: s.id, title: seenReq ? "After the response" : "Before the request", items: [] }; into.push(trips); }
      trips.items.push(line);
    });
    if (reqSeg) {
      reqSeg.hops.forEach(function (h, j, arr) {
        if (h.fork) fwd.push("In parallel: " + h.fork.map(function (b) { return b.map(hopText).join(", then "); }).join("; and at the same time, ") + forkEnd(h, j, arr));
        else fwd.push(hopText(h));
      });
      if (plan.turnaround) fwd.push("Turns around at " + nodeName(C, plan.turnaround.at) + ": " + plan.turnaround.status);
      (reqSeg.ret || []).forEach(function (h) {
        var t = nodeName(C, h.node);
        if (h.egress === "skip") t += " — skipped on the way back";
        else if (h.egressLabel) t += " — " + h.egressLabel;
        else if (h.returnLabel && !plan.turnaround) t += " — " + h.returnLabel;
        ret.push(t);
      });
    }
    var dnsSeg = plan.segments.filter(function (s) { return s.kind === "dns"; })[0];
    if (dnsSeg && plan.entry) {
      dns = "Before the first request, and again every " + plan.dnsTtlSeconds + " seconds when the DNS answer expires, " +
        nodeName(C, plan.origin) + " looks up " + (dnsSeg.host || "app.example.com") + ". " +
        (dnsSeg.hops[1] ? nodeName(C, dnsSeg.hops[1].node) : "DNS") + " answers with " + plan.entry.name +
        " (" + plan.entry.host + "). The DNS lookup happens before, and separately from, the HTTP request.";
    }
    return { forward: fwd, ret: ret, dns: dns, before: before, after: after };
  };

  /** A JSON-friendly spec of the current selection (future IaC / OTel input). */
  SE.spec = function (C, stack, extra) {
    var picks = {};
    Object.keys(stack.picks).forEach(function (pid) {
      var p = C.pickers[pid];
      if (!p) return;
      var visible = SE.pickerVisible(C, pid, stack);
      var n = C.nodes[stack.picks[pid]] || {};
      picks[pid] = { label: p.label, value: stack.picks[pid], name: n.name || null, active: visible,
        resources: n.resources || [], gcp: n.gcp ? n.gcp.name : null, tab: p.tab };
    });
    var toggles = {};
    Object.keys(C.toggles).forEach(function (t) { toggles[t] = SE.isOn(C, stack, t); });
    var rules = C.rules.filter(function (r) { return SE.matches(C, r.when, stack); })
      .map(function (r) { return { id: r.id, level: r.level, text: r.text }; });
    return assign({ schema: "stack-explorer/spec@1", picks: picks, toggles: toggles, rules: rules }, extra || {});
  };

  /** System design diagram geometry (pure, shared by the renderer and check.mjs).
      Boxes sit on a 5 × 3 grid. Each step is a quadratic curve: straight when nothing is in the way,
      bent around any box it would cross. Repeated pairs get separate lanes; numbers avoid boxes and each other.
      Returns { width, height, boxes: {id: {x,y,w,h}}, edges: [{ from, to, p0, c, p2, num: {x,y} }], problems: [] }. */
  var DG = { COLW: 180, ROWH: 98, BW: 136, BH: 46, TOP: 40, LEFT: 8, R: 11 };
  SE.diagramGeometry = DG;
  SE.diagramLayout = function (d, flow) {
    var boxes = {}, problems = [], width = 5 * DG.COLW + 2 * DG.LEFT, height = 3 * DG.ROWH + 2 * DG.TOP - (DG.ROWH - DG.BH);
    d.nodes.forEach(function (n) { boxes[n.id] = { x: DG.LEFT + n.col * DG.COLW + (DG.COLW - DG.BW) / 2, y: DG.TOP + n.row * DG.ROWH, w: DG.BW, h: DG.BH }; });
    function ctr(b) { return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
    function inside(p, b, pad) { return p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad; }
    function q(p0, c, p2, t) { var u = 1 - t; return { x: u * u * p0.x + 2 * u * t * c.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * c.y + t * t * p2.y }; }
    function blocked(p0, c, p2, from, to) {
      for (var i = 1; i < 60; i++) {
        var p = q(p0, c, p2, i / 60);
        if (p.x < 2 || p.x > width - 2 || p.y < 2 || p.y > height - 2) return true;
        for (var id in boxes) if (id !== from && id !== to && inside(p, boxes[id], 8)) return true;
      }
      return false;
    }
    var steps = flow.steps, pairTotal = {}, pairSeen = {};
    function pk(s) { return s.from < s.to ? s.from + "|" + s.to : s.to + "|" + s.from; }
    steps.forEach(function (s) { pairTotal[pk(s)] = (pairTotal[pk(s)] || 0) + 1; });
    var nums = [], edges = steps.map(function (s, i) {
      var A = boxes[s.from], B = boxes[s.to];
      if (!A || !B) { problems.push("step " + (i + 1) + ": unknown box"); return null; }
      var key = pk(s), k = pairSeen[key] = (pairSeen[key] == null ? 0 : pairSeen[key] + 1), m = pairTotal[key];
      // a perpendicular that does not flip with direction, so A→B and B→A take different lanes
      var lo = s.from < s.to ? A : B, hi = s.from < s.to ? B : A, cl = ctr(lo), ch = ctr(hi);
      var dx = ch.x - cl.x, dy = ch.y - cl.y, len = Math.sqrt(dx * dx + dy * dy) || 1, px = -dy / len, py = dx / len;
      var lane = (k - (m - 1) / 2) * 28;
      var a = ctr(A), b = ctr(B);
      var p0 = { x: a.x + px * lane, y: a.y + py * lane }, p2 = { x: b.x + px * lane, y: b.y + py * lane };
      var mid = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 }, c = mid;
      if (blocked(p0, c, p2, s.from, s.to)) {
        var bends = [60, -60, 90, -90, 120, -120, 150, -150, 190, -190], found = false;
        for (var j = 0; j < bends.length && !found; j++) {
          var cc = { x: mid.x + px * bends[j], y: mid.y + py * bends[j] };
          if (!blocked(p0, cc, p2, s.from, s.to)) { c = cc; found = true; }
        }
        if (!found) problems.push("step " + (i + 1) + " (" + s.from + " → " + s.to + ") crosses another box");
      }
      // clip to the box edges (with a small gap) and keep the exact sub-curve
      var t0 = 0, t1 = 1, N = 200;
      for (var t = 0; t <= N; t++) if (!inside(q(p0, c, p2, t / N), A, 5)) { t0 = t / N; break; }
      for (t = N; t >= 0; t--) if (!inside(q(p0, c, p2, t / N), B, 7)) { t1 = t / N; break; }
      var P0 = q(p0, c, p2, t0), P2 = q(p0, c, p2, t1);
      var C2 = { x: (1 - t0) * (1 - t1) * p0.x + ((1 - t0) * t1 + t0 * (1 - t1)) * c.x + t0 * t1 * p2.x,
                 y: (1 - t0) * (1 - t1) * p0.y + ((1 - t0) * t1 + t0 * (1 - t1)) * c.y + t0 * t1 * p2.y };
      // number: the first spot along the curve clear of every box and every earlier number
      var tries = [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8], num = null;
      for (j = 0; j < tries.length && !num; j++) {
        var p = q(P0, C2, P2, tries[j]), ok = true;
        for (var id in boxes) if (inside(p, boxes[id], DG.R + 1)) ok = false;
        for (var n2 = 0; n2 < nums.length; n2++) if (Math.abs(nums[n2].x - p.x) < 2 * DG.R + 2 && Math.abs(nums[n2].y - p.y) < 2 * DG.R + 2) ok = false;
        if (ok) num = p;
      }
      if (!num) { num = q(P0, C2, P2, 0.5); problems.push("step " + (i + 1) + " (" + s.from + " → " + s.to + "): number has no clear spot"); }
      nums.push(num);
      return { from: s.from, to: s.to, p0: P0, c: C2, p2: P2, num: num };
    });
    return { width: width, height: height, boxes: boxes, edges: edges, problems: problems };
  };
})(typeof window !== "undefined" ? window : globalThis);
