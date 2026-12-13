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
      Boxes sit on a 4px-aligned 5 × 3 grid with flat zones, orthogonal r=8 connectors,
      fanned edge ports, crossing bridges, masked arrow labels (8px off stroke), and a bottom legend strip.
      Returns { width, height, legendY, boxes, zones, edges, problems }. */
  var DG = {
    COLW: 272, ROWH: 144, BW: 156, BH: 68,
    TOP: 64, LEFT: 56, RIGHT: 56, BOTTOM: 52, LEGEND_H: 52,
    CORNER_R: 8, PORT_PAD: 10, LABEL_GAP: 8, LABEL_PAD: 4, TRACK_GAP: 14
  };
  SE.diagramGeometry = DG;
  SE.diagramLayout = function (d, flow) {
    var problems = [];
    var nodes = d.nodes || [];
    if (nodes.length > 9) problems.push("exceeds 9-node complexity budget (" + nodes.length + ")");
    var focalCount = nodes.filter(function (n) { return n.role === "focal"; }).length;
    if (focalCount > 2) problems.push("exceeds 2-focal-node limit (" + focalCount + ")");

    var minCol = 4, maxCol = 0, minRow = 2, maxRow = 0;
    nodes.forEach(function (n) {
      if (n.col < minCol) minCol = n.col;
      if (n.col > maxCol) maxCol = n.col;
      if (n.row < minRow) minRow = n.row;
      if (n.row > maxRow) maxRow = n.row;
    });
    if (minCol > maxCol) { minCol = 0; maxCol = 4; }
    if (minRow > maxRow) { minRow = 0; maxRow = 2; }

    var cols = maxCol - minCol + 1;
    var rows = maxRow - minRow + 1;
    var width = DG.LEFT + (cols - 1) * DG.COLW + DG.BW + DG.RIGHT;
    var legendY = DG.TOP + (rows - 1) * DG.ROWH + DG.BH + DG.BOTTOM;
    var height = legendY + DG.LEGEND_H;

    var boxes = {};
    nodes.forEach(function (n) {
      var x = DG.LEFT + (n.col - minCol) * DG.COLW;
      var y = DG.TOP + (n.row - minRow) * DG.ROWH;
      boxes[n.id] = { id: n.id, x: x, y: y, w: DG.BW, h: DG.BH, cx: x + DG.BW / 2, cy: y + DG.BH / 2, right: x + DG.BW, bottom: y + DG.BH };
    });

    function round4(v) { return Math.ceil(v / 4) * 4; }
    var zones = (d.zones || []).map(function (z) {
      var x = DG.LEFT + (z.c0 - minCol) * DG.COLW - 12;
      var y = DG.TOP + (z.r0 - minRow) * DG.ROWH - 32;
      var w = (z.c1 - z.c0) * DG.COLW + DG.BW + 24;
      var h = (z.r1 - z.r0) * DG.ROWH + DG.BH + 44;
      var mw = round4(String(z.label || "").length * 7 * 0.68 + 12);
      var mx = x + 8, my = y + 4, mh = 12;
      return {
        label: z.label, kind: z.kind || "default",
        x: x, y: y, w: w, h: h,
        mask: { x: mx, y: my, w: mw, h: mh }
      };
    });

    function boxHit(x1, y1, x2, y2, b, pad) {
      var lx = Math.min(x1, x2), rx = Math.max(x1, x2);
      var ty = Math.min(y1, y2), by = Math.max(y1, y2);
      return rx > b.x - pad && lx < b.right + pad && by > b.y - pad && ty < b.bottom + pad;
    }
    function segClear(x1, y1, x2, y2, fromId, toId, pad) {
      if (Math.min(x1, x2) < 8 || Math.max(x1, x2) > width - 8 || Math.min(y1, y2) < 8 || Math.max(y1, y2) > legendY - 12) return false;
      for (var id in boxes) {
        if (id === fromId || id === toId) continue;
        if (boxHit(x1, y1, x2, y2, boxes[id], pad)) return false;
      }
      return true;
    }
    function polyClear(pts, fromId, toId, pad) {
      for (var i = 0; i < pts.length - 1; i++) {
        if (!segClear(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], fromId, toId, pad)) return false;
      }
      return true;
    }
    function simplify(pts) {
      var out = [];
      for (var i = 0; i < pts.length; i++) {
        var p = [Math.round(pts[i][0] * 10) / 10, Math.round(pts[i][1] * 10) / 10];
        if (out.length && Math.abs(out[out.length - 1][0] - p[0]) < 0.5 && Math.abs(out[out.length - 1][1] - p[1]) < 0.5) continue;
        out.push(p);
        while (out.length >= 3) {
          var a = out[out.length - 3], b = out[out.length - 2], c = out[out.length - 1];
          if ((Math.abs(a[0] - b[0]) < 0.5 && Math.abs(b[0] - c[0]) < 0.5) ||
              (Math.abs(a[1] - b[1]) < 0.5 && Math.abs(b[1] - c[1]) < 0.5)) {
            out.splice(out.length - 2, 1);
          } else break;
        }
      }
      return out;
    }
    function anchor(b, side, frac) {
      frac = frac == null ? 0.5 : frac;
      if (side === "left") return [b.x, b.y + b.h * frac];
      if (side === "right") return [b.right, b.y + b.h * frac];
      if (side === "top") return [b.x + b.w * frac, b.y];
      return [b.x + b.w * frac, b.bottom];
    }
    function portSideOf(b, pt) {
      if (Math.abs(pt[0] - b.x) < 1) return "left";
      if (Math.abs(pt[0] - b.right) < 1) return "right";
      if (Math.abs(pt[1] - b.y) < 1) return "top";
      return "bottom";
    }
    function manhattan(pts) {
      var len = 0;
      for (var i = 0; i < pts.length - 1; i++) len += Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
      return len;
    }

    // Build horizontal and vertical corridor tracks (with 16px sub-lanes for parallel paths)
    var baseHY = [16, DG.TOP + (rows - 1) * DG.ROWH + DG.BH + 28];
    for (var r = 0; r < rows - 1; r++) baseHY.push(DG.TOP + r * DG.ROWH + DG.BH + 28);
    var hyTracks = [];
    baseHY.forEach(function (y) {
      [0, -14, 14].forEach(function (off) {
        var yy = y + off;
        if (yy >= 12 && yy <= legendY - 14) hyTracks.push(yy);
      });
    });

    var vxTracks = [];
    [24, width - 24].forEach(function (x) {
      [0, -10, 10].forEach(function (off) {
        var xx = x + off;
        if (xx >= 12 && xx <= width - 12) vxTracks.push(xx);
      });
    });
    for (var c = 0; c < cols - 1; c++) {
      var midX = DG.LEFT + c * DG.COLW + DG.BW + Math.round((DG.COLW - DG.BW) / 2);
      [0, -24, 24].forEach(function (off) { vxTracks.push(midX + off); });
    }

    var steps = flow.steps || [];
    var placedSegs = []; // { edgeIdx, x1, y1, x2, y2 }
    var rawEdges = [];

    function segOverlapDist(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
      var ah = Math.abs(ay1 - ay2) < 0.5, bh = Math.abs(by1 - by2) < 0.5;
      if (ah !== bh) return { type: "cross", hit: (ah ? (Math.min(ax1, ax2) < bx1 - 2 && Math.max(ax1, ax2) > bx1 + 2 && Math.min(by1, by2) < ay1 - 2 && Math.max(by1, by2) > ay1 + 2) : (Math.min(bx1, bx2) < ax1 - 2 && Math.max(bx1, bx2) > ax1 + 2 && Math.min(ay1, ay2) < by1 - 2 && Math.max(ay1, ay2) > by1 + 2)) };
      if (ah) {
        var dy = Math.abs(ay1 - by1);
        var ox = Math.min(Math.max(ax1, ax2), Math.max(bx1, bx2)) - Math.max(Math.min(ax1, ax2), Math.min(bx1, bx2));
        return { type: "parallel", dist: dy, overlap: ox };
      } else {
        var dx = Math.abs(ax1 - bx1);
        var oy = Math.min(Math.max(ay1, ay2), Math.max(by1, by2)) - Math.max(Math.min(ay1, ay2), Math.min(by1, by2));
        return { type: "parallel", dist: dx, overlap: oy };
      }
    }

    function scoreCandidate(pts, fromSide, toSide, fromId, toId) {
      if (pts.length < 2) return 1e9;
      // Ensure perpendicular exit and entry
      var s0 = pts[0], s1 = pts[1], e0 = pts[pts.length - 2], e1 = pts[pts.length - 1];
      if ((fromSide === "left" || fromSide === "right") && Math.abs(s0[1] - s1[1]) > 0.5) return 1e9;
      if ((fromSide === "top" || fromSide === "bottom") && Math.abs(s0[0] - s1[0]) > 0.5) return 1e9;
      if ((toSide === "left" || toSide === "right") && Math.abs(e0[1] - e1[1]) > 0.5) return 1e9;
      if ((toSide === "top" || toSide === "bottom") && Math.abs(e0[0] - e1[0]) > 0.5) return 1e9;
      // Must exit/enter toward outside of box (not through interior)
      var A = boxes[fromId], B = boxes[toId];
      if (fromSide === "left" && s1[0] >= s0[0]) return 1e9;
      if (fromSide === "right" && s1[0] <= s0[0]) return 1e9;
      if (fromSide === "top" && s1[1] >= s0[1]) return 1e9;
      if (fromSide === "bottom" && s1[1] <= s0[1]) return 1e9;
      if (toSide === "left" && e0[0] >= e1[0]) return 1e9;
      if (toSide === "right" && e0[0] <= e1[0]) return 1e9;
      if (toSide === "top" && e0[1] >= e1[1]) return 1e9;
      if (toSide === "bottom" && e0[1] <= e1[1]) return 1e9;

      if (!polyClear(pts, fromId, toId, 8)) return 1e9;
      // Check first/last segment doesn't immediately cut across own endpoint box
      if (pts.length >= 3 && boxHit(pts[1][0], pts[1][1], pts[2][0], pts[2][1], A, 6)) return 1e9;
      if (pts.length >= 3 && boxHit(pts[pts.length - 3][0], pts[pts.length - 3][1], pts[pts.length - 2][0], pts[pts.length - 2][1], B, 6)) return 1e9;

      var bends = pts.length - 2;
      var cost = bends * 110 + manhattan(pts);
      for (var i = 0; i < pts.length - 1; i++) {
        var x1 = pts[i][0], y1 = pts[i][1], x2 = pts[i + 1][0], y2 = pts[i + 1][1];
        for (var j = 0; j < placedSegs.length; j++) {
          var ps = placedSegs[j];
          var rel = segOverlapDist(x1, y1, x2, y2, ps.x1, ps.y1, ps.x2, ps.y2);
          if (rel.type === "cross" && rel.hit) {
            cost += 75;
            // Prefer sub-lanes instead of bisecting a short horizontal segment where its label sits
            var hLen = Math.abs(x1 - x2) > Math.abs(ps.x1 - ps.x2) ? Math.abs(x1 - x2) : Math.abs(ps.x1 - ps.x2);
            if (hLen <= 140) {
              var hMid = Math.abs(x1 - x2) > 0.5 ? (x1 + x2) / 2 : (ps.x1 + ps.x2) / 2;
              var vX = Math.abs(x1 - x2) < 0.5 ? x1 : ps.x1;
              if (Math.abs(vX - hMid) < 16) cost += 90;
            }
          }
          if (rel.type === "parallel" && rel.overlap > 2) {
            if (rel.dist < 10) cost += 900;
            else if (rel.dist < 16) cost += 40;
          }
        }
      }
      return cost;
    }

    steps.forEach(function (s, idx) {
      var A = boxes[s.from], B = boxes[s.to];
      if (!A || !B) { problems.push("step " + (idx + 1) + ": unknown box"); rawEdges.push(null); return; }

      var candidates = [];
      function pushCand(rawPts, fs, ts) {
        var pts = simplify(rawPts);
        var sc = scoreCandidate(pts, fs, ts, s.from, s.to);
        if (sc < 1e8) candidates.push({ pts: pts, fs: fs, ts: ts, score: sc });
      }

      // 1. Direct straight line (same row or same col)
      if (Math.abs(A.cy - B.cy) < 1) {
        var fs = B.cx > A.cx ? "right" : "left", ts = B.cx > A.cx ? "left" : "right";
        pushCand([anchor(A, fs), anchor(B, ts)], fs, ts);
      }
      if (Math.abs(A.cx - B.cx) < 1) {
        var fs2 = B.cy > A.cy ? "bottom" : "top", ts2 = B.cy > A.cy ? "top" : "bottom";
        pushCand([anchor(A, fs2), anchor(B, ts2)], fs2, ts2);
      }

      // 2. 1-bend L-paths
      ["left", "right"].forEach(function (fs) {
        ["top", "bottom"].forEach(function (ts) {
          var p0 = anchor(A, fs), p2 = anchor(B, ts);
          pushCand([p0, [p2[0], p0[1]], p2], fs, ts);
        });
      });
      ["top", "bottom"].forEach(function (fs) {
        ["left", "right"].forEach(function (ts) {
          var p0 = anchor(A, fs), p2 = anchor(B, ts);
          pushCand([p0, [p0[0], p2[1]], p2], fs, ts);
        });
      });

      // 3. 2-bend Z/U-paths via vertical corridors
      ["left", "right"].forEach(function (fs) {
        ["left", "right"].forEach(function (ts) {
          var p0 = anchor(A, fs), p3 = anchor(B, ts);
          vxTracks.forEach(function (vx) {
            pushCand([p0, [vx, p0[1]], [vx, p3[1]], p3], fs, ts);
          });
        });
      });

      // 4. 2-bend Z/U-paths via horizontal corridors
      ["top", "bottom"].forEach(function (fs) {
        ["top", "bottom"].forEach(function (ts) {
          var p0 = anchor(A, fs), p3 = anchor(B, ts);
          hyTracks.forEach(function (hy) {
            pushCand([p0, [p0[0], hy], [p3[0], hy], p3], fs, ts);
          });
        });
      });

      // 5. 3-bend corridor paths (side -> vx -> hy -> top/bottom and vice-versa)
      ["left", "right"].forEach(function (fs) {
        ["top", "bottom"].forEach(function (ts) {
          var p0 = anchor(A, fs), p4 = anchor(B, ts);
          vxTracks.forEach(function (vx) {
            hyTracks.forEach(function (hy) {
              pushCand([p0, [vx, p0[1]], [vx, hy], [p4[0], hy], p4], fs, ts);
            });
          });
        });
      });
      ["top", "bottom"].forEach(function (fs) {
        ["left", "right"].forEach(function (ts) {
          var p0 = anchor(A, fs), p4 = anchor(B, ts);
          hyTracks.forEach(function (hy) {
            vxTracks.forEach(function (vx) {
              pushCand([p0, [p0[0], hy], [vx, hy], [vx, p4[1]], p4], fs, ts);
            });
          });
        });
      });

      candidates.sort(function (a, b) { return a.score - b.score; });
      if (!candidates.length) {
        problems.push("step " + (idx + 1) + " (" + s.from + " -> " + s.to + "): no orthogonal route");
        rawEdges.push(null);
        return;
      }
      var best = candidates[0];
      for (var i = 0; i < best.pts.length - 1; i++) {
        placedSegs.push({ edgeIdx: idx, x1: best.pts[i][0], y1: best.pts[i][1], x2: best.pts[i + 1][0], y2: best.pts[i + 1][1] });
      }
      rawEdges.push({ idx: idx, from: s.from, to: s.to, tag: s.tag || "", kind: s.kind || "default", pts: best.pts, fs: best.fs, ts: best.ts });
    });

    // Rule 4: Fan attach points on shared edges (keep 1-port straight lines centered)
    var edgePorts = {};
    rawEdges.forEach(function (e) {
      if (!e) return;
      var fk = e.from + ":" + e.fs, tk = e.to + ":" + e.ts;
      (edgePorts[fk] = edgePorts[fk] || []).push({ edge: e, end: "from", box: boxes[e.from], side: e.fs, guide: (e.fs === "left" || e.fs === "right") ? e.pts[1][1] : e.pts[1][0], otherC: (e.fs === "left" || e.fs === "right") ? boxes[e.to].cy : boxes[e.to].cx });
      (edgePorts[tk] = edgePorts[tk] || []).push({ edge: e, end: "to", box: boxes[e.to], side: e.ts, guide: (e.ts === "left" || e.ts === "right") ? e.pts[e.pts.length - 2][1] : e.pts[e.pts.length - 2][0], otherC: (e.ts === "left" || e.ts === "right") ? boxes[e.from].cy : boxes[e.from].cx });
    });

    Object.keys(edgePorts).forEach(function (key) {
      var list = edgePorts[key];
      if (list.length <= 1) return;
      list.sort(function (a, b) {
        if (Math.abs(a.guide - b.guide) > 1) return a.guide - b.guide;
        if (Math.abs(a.otherC - b.otherC) > 1) return a.otherC - b.otherC;
        return a.edge.idx - b.edge.idx;
      });
      var b = list[0].box, side = list[0].side;
      var horiz = (side === "top" || side === "bottom");
      var pad = horiz ? 16 : (list.length >= 4 ? 8 : 10);
      var span = (horiz ? b.w : b.h) - 2 * pad;
      var start = (horiz ? b.x : b.y) + pad;
      list.forEach(function (item, k) {
        var coord = Math.round((start + (span * (k + 1)) / (list.length + 1)) * 10) / 10;
        var pts = item.edge.pts;
        if (pts.length === 2) {
          // Promote straight 2-pt segment to Z-path if end coordinates diverge later
          var mid = horiz ? (pts[0][1] + pts[1][1]) / 2 : (pts[0][0] + pts[1][0]) / 2;
          pts = horiz ? [pts[0], [pts[0][0], mid], [pts[1][0], mid], pts[1]] : [pts[0], [mid, pts[0][1]], [mid, pts[1][1]], pts[1]];
          item.edge.pts = pts;
        }
        if (item.end === "from") {
          if (horiz) { pts[0][0] = coord; pts[1][0] = coord; }
          else { pts[0][1] = coord; pts[1][1] = coord; }
        } else {
          var L = pts.length;
          if (horiz) { pts[L - 1][0] = coord; pts[L - 2][0] = coord; }
          else { pts[L - 1][1] = coord; pts[L - 2][1] = coord; }
        }
      });
    });

    rawEdges.forEach(function (e) { if (e) e.pts = simplify(e.pts); });

    // Clear zone eyebrow masks from top-row ports and crossing vertical segments
    zones.forEach(function (z) {
      var topPorts = [];
      rawEdges.forEach(function (e) {
        if (!e) return;
        [["from", e.fs, 0], ["to", e.ts, e.pts.length - 1]].forEach(function (spec) {
          var end = spec[0], side = spec[1], idxP = spec[2];
          if (side !== "top") return;
          var b = boxes[e[end]];
          if (Math.abs(b.y - (z.y + 32)) < 2 && b.x >= z.x && b.right <= z.x + z.w) {
            topPorts.push({ edge: e, end: end, b: b, x: e.pts[idxP][0] });
          }
        });
      });
      topPorts.forEach(function (tp) {
        if (tp.x >= z.mask.x - 6 && tp.x <= z.mask.x + z.mask.w + 6) {
          var nx = Math.min(tp.b.right - 14, z.mask.x + z.mask.w + 10);
          var pts = tp.edge.pts;
          var conflict = topPorts.some(function (o) { return o !== tp && o.b === tp.b && Math.abs(o.x - nx) < 12; });
          if (nx > z.mask.x + z.mask.w + 4 && !conflict && pts.length >= 3) {
            if (tp.end === "from") {
              if (segClear(nx, pts[0][1], nx, pts[1][1], tp.edge.from, tp.edge.to, 6) &&
                  segClear(nx, pts[1][1], pts[2][0], pts[2][1], tp.edge.from, tp.edge.to, 6)) {
                pts[0][0] = nx; pts[1][0] = nx; tp.x = nx;
              }
            } else {
              var L = pts.length;
              if (segClear(pts[L - 3][0], pts[L - 3][1], nx, pts[L - 2][1], tp.edge.from, tp.edge.to, 6) &&
                  segClear(nx, pts[L - 2][1], nx, pts[L - 1][1], tp.edge.from, tp.edge.to, 6)) {
                pts[L - 1][0] = nx; pts[L - 2][0] = nx; tp.x = nx;
              }
            }
          }
        }
      });
      // If any segment still crosses the left-aligned mask, try centered or right-aligned mask positions
      function maskHits(mx) {
        var m = { x: mx, y: z.mask.y, w: z.mask.w, h: z.mask.h, right: mx + z.mask.w, bottom: z.mask.y + z.mask.h };
        var hits = 0;
        rawEdges.forEach(function (e) {
          if (!e) return;
          for (var si = 0; si < e.pts.length - 1; si++) {
            if (boxHit(e.pts[si][0], e.pts[si][1], e.pts[si + 1][0], e.pts[si + 1][1], m, 4)) hits++;
          }
        });
        return hits;
      }
      var rightMx = z.x + z.w - 8 - z.mask.w;
      var centerMx = Math.round(z.x + (z.w - z.mask.w) / 2);
      var bestMx = z.mask.x, bestHits = maskHits(z.mask.x);
      if (bestHits > 0) {
        [centerMx, rightMx].forEach(function (candMx) {
          if (candMx > z.x + 8 && candMx + z.mask.w < z.x + z.w - 8) {
            var h = maskHits(candMx);
            if (h < bestHits) { bestHits = h; bestMx = candMx; }
          }
        });
        z.mask.x = bestMx;
      }
    });
    rawEdges.forEach(function (e) { if (e) e.pts = simplify(e.pts); });

    // Rule 3: Post-fanning collinear de-overlap pass on interior segments
    for (var i = 0; i < rawEdges.length; i++) {
      var ea = rawEdges[i];
      if (!ea) continue;
      for (var sIdx = 1; sIdx < ea.pts.length - 2; sIdx++) {
        var p1 = ea.pts[sIdx], p2 = ea.pts[sIdx + 1];
        var isH = Math.abs(p1[1] - p2[1]) < 0.5;
        var collides = function (coord) {
          for (var j = 0; j < i; j++) {
            var eb = rawEdges[j];
            if (!eb) continue;
            for (var k = 0; k < eb.pts.length - 1; k++) {
              var q1 = eb.pts[k], q2 = eb.pts[k + 1];
              var qH = Math.abs(q1[1] - q2[1]) < 0.5;
              if (isH !== qH) continue;
              if (isH) {
                var ox = Math.min(Math.max(p1[0], p2[0]), Math.max(q1[0], q2[0])) - Math.max(Math.min(p1[0], p2[0]), Math.min(q1[0], q2[0]));
                if (ox > 1 && Math.abs(coord - q1[1]) < 11) return true;
              } else {
                var oy = Math.min(Math.max(p1[1], p2[1]), Math.max(q1[1], q2[1])) - Math.max(Math.min(p1[1], p2[1]), Math.min(q1[1], q2[1]));
                if (oy > 1 && Math.abs(coord - q1[0]) < 11) return true;
              }
            }
          }
          return false;
        };
        var baseCoord = isH ? p1[1] : p1[0];
        if (collides(baseCoord)) {
          var offsets = [14, -14, 24, -24, 34, -34];
          for (var oi = 0; oi < offsets.length; oi++) {
            var cand = baseCoord + offsets[oi];
            var ok = !collides(cand);
            if (ok) {
              var nx1 = isH ? p1[0] : cand, ny1 = isH ? cand : p1[1];
              var nx2 = isH ? p2[0] : cand, ny2 = isH ? cand : p2[1];
              if (segClear(nx1, ny1, nx2, ny2, ea.from, ea.to, 6)) {
                if (isH) { p1[1] = cand; p2[1] = cand; } else { p1[0] = cand; p2[0] = cand; }
                break;
              }
            }
          }
        }
      }
    }

    // Rule 3: Crossing hops (bridge arcs on horizontal segments of higher-index / async edges)
    var hopsOnSeg = {}; // "edgeIdx:segIdx" -> [crossX...]
    for (var a = 0; a < rawEdges.length; a++) {
      for (var b = a + 1; b < rawEdges.length; b++) {
        var eA = rawEdges[a], eB = rawEdges[b];
        if (!eA || !eB) continue;
        for (var sa = 0; sa < eA.pts.length - 1; sa++) {
          for (var sb = 0; sb < eB.pts.length - 1; sb++) {
            var a1 = eA.pts[sa], a2 = eA.pts[sa + 1], b1 = eB.pts[sb], b2 = eB.pts[sb + 1];
            var aH = Math.abs(a1[1] - a2[1]) < 0.5, bH = Math.abs(b1[1] - b2[1]) < 0.5;
            if (aH === bH) continue;
            var hEdge = aH ? eA : eB, hSeg = aH ? sa : sb, hp1 = aH ? a1 : b1, hp2 = aH ? a2 : b2;
            var vp1 = aH ? b1 : a1, vp2 = aH ? b2 : a2;
            var cx = vp1[0], cy = hp1[1];
            var hMin = Math.min(hp1[0], hp2[0]), hMax = Math.max(hp1[0], hp2[0]);
            var vMin = Math.min(vp1[1], vp2[1]), vMax = Math.max(vp1[1], vp2[1]);
            if (cx > hMin + 12 && cx < hMax - 12 && cy > vMin + 8 && cy < vMax - 8) {
              var hk = hEdge.idx + ":" + hSeg;
              (hopsOnSeg[hk] = hopsOnSeg[hk] || []).push(cx);
            }
          }
        }
      }
    }

    function buildPathD(edge) {
      var pts = edge.pts, r = DG.CORNER_R;
      var dStr = "M " + pts[0][0] + "," + pts[0][1];
      for (var i = 0; i < pts.length - 1; i++) {
        var p0 = pts[i], p1 = pts[i + 1];
        var isH = Math.abs(p0[1] - p1[1]) < 0.5;
        var prevLen = i > 0 ? Math.hypot(p0[0] - pts[i - 1][0], p0[1] - pts[i - 1][1]) : 0;
        var segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        var nextLen = i < pts.length - 2 ? Math.hypot(pts[i + 2][0] - p1[0], pts[i + 2][1] - p1[1]) : 0;
        var rStart = i > 0 ? Math.min(r, prevLen / 2, segLen / 2) : 0;
        var rEnd = i < pts.length - 2 ? Math.min(r, segLen / 2, nextLen / 2) : 0;

        var startPos = segLen > 0 ? rStart : 0;
        var endPos = segLen - rEnd;
        var ux = segLen > 0 ? (p1[0] - p0[0]) / segLen : 0;
        var uy = segLen > 0 ? (p1[1] - p0[1]) / segLen : 0;

        var hops = (isH && hopsOnSeg[edge.idx + ":" + i]) ? hopsOnSeg[edge.idx + ":" + i].slice() : [];
        if (hops.length) {
          hops.sort(function (x, y) { return ux > 0 ? x - y : y - x; });
          var curX = p0[0] + ux * startPos, curY = p0[1] + uy * startPos;
          hops.forEach(function (hx) {
            var dCenter = Math.abs(hx - p0[0]);
            if (dCenter - 8 > startPos + 2 && dCenter + 8 < endPos - 2) {
              var preX = hx - (ux > 0 ? 8 : -8);
              if (ux > 0 ? preX < curX - 0.5 : preX > curX + 0.5) return;
              if (Math.abs(preX - curX) > 0.2) dStr += " L " + preX + "," + curY;
              dStr += ux > 0 ? " a 8,8 0 0,1 16,0" : " a 8,8 0 0,0 -16,0";
              curX = hx + (ux > 0 ? 8 : -8);
            }
          });
        }
        var endX = p0[0] + ux * endPos, endY = p0[1] + uy * endPos;
        dStr += " L " + Math.round(endX * 10) / 10 + "," + Math.round(endY * 10) / 10;
        if (i < pts.length - 2 && rEnd > 0.5) {
          var p2 = pts[i + 2];
          var nx = (p2[0] - p1[0]) / (nextLen || 1), ny = (p2[1] - p1[1]) / (nextLen || 1);
          var qx = p1[0] + nx * rEnd, qy = p1[1] + ny * rEnd;
          dStr += " Q " + p1[0] + "," + p1[1] + " " + Math.round(qx * 10) / 10 + "," + Math.round(qy * 10) / 10;
        }
      }
      return dStr;
    }

    // Rules 2 & 6: Place masked arrow labels 8px off stroke, clear of all boxes, zone masks, strokes, and other labels
    var placedLabels = [];
    function rectOverlap(a, b, pad) {
      return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
    }
    function rectDistToSeg(rect, x1, y1, x2, y2) {
      var lx = Math.min(x1, x2), rx = Math.max(x1, x2), ty = Math.min(y1, y2), by = Math.max(y1, y2);
      var dx = rx < rect.x ? rect.x - rx : (lx > rect.x + rect.w ? lx - (rect.x + rect.w) : 0);
      var dy = by < rect.y ? rect.y - by : (ty > rect.y + rect.h ? ty - (rect.y + rect.h) : 0);
      return Math.hypot(dx, dy);
    }
    function labelClear(rect) {
      if (rect.x < 4 || rect.x + rect.w > width - 4 || rect.y < 4 || rect.y + rect.h > legendY - 10) return false;
      for (var id in boxes) if (rectOverlap(rect, boxes[id], 4)) return false;
      for (var zi = 0; zi < zones.length; zi++) if (rectOverlap(rect, zones[zi].mask, 4)) return false;
      for (var li = 0; li < placedLabels.length; li++) if (rectOverlap(rect, placedLabels[li], 4)) return false;
      for (var ei = 0; ei < rawEdges.length; ei++) {
        var re = rawEdges[ei];
        if (!re) continue;
        for (var si = 0; si < re.pts.length - 1; si++) {
          if (rectDistToSeg(rect, re.pts[si][0], re.pts[si][1], re.pts[si + 1][0], re.pts[si + 1][1]) < 6) return false;
        }
      }
      return true;
    }

    var edges = rawEdges.map(function (e, idx) {
      if (!e) return null;
      var textFull = (idx + 1) + (e.tag ? " · " + e.tag : "");
      var textCompact = String(idx + 1);
      var segOrder = [];
      for (var i = 0; i < e.pts.length - 1; i++) {
        var len = Math.hypot(e.pts[i + 1][0] - e.pts[i][0], e.pts[i + 1][1] - e.pts[i][1]);
        segOrder.push({ i: i, len: len });
      }
      segOrder.sort(function (a, b) { return b.len - a.len; });
      var fracs = [0.5, 0.42, 0.58, 0.32, 0.68, 0.22, 0.78, 0.14, 0.86];
      var gaps = [DG.LABEL_GAP, 6, 10];
      var chosen = null;

      [textFull, textCompact].forEach(function (txt) {
        if (chosen) return;
        var mw = txt.length <= 2 ? 20 : round4(txt.length * 8 * 0.62 + 8);
        var mh = 16;
        for (var gi = 0; gi < gaps.length && !chosen; gi++) {
          var gap = gaps[gi];
          for (var si = 0; si < segOrder.length && !chosen; si++) {
            var seg = segOrder[si], p0 = e.pts[seg.i], p1 = e.pts[seg.i + 1];
            var isH = Math.abs(p0[1] - p1[1]) < 0.5;
            for (var fi = 0; fi < fracs.length && !chosen; fi++) {
              var cx = p0[0] + (p1[0] - p0[0]) * fracs[fi];
              var cy = p0[1] + (p1[1] - p0[1]) * fracs[fi];
              var sides = isH ? [
                { x: Math.round(cx - mw / 2), y: Math.round(cy - gap - mh), w: mw, h: mh },
                { x: Math.round(cx - mw / 2), y: Math.round(cy + gap), w: mw, h: mh }
              ] : [
                { x: Math.round(cx + gap), y: Math.round(cy - mh / 2), w: mw, h: mh },
                { x: Math.round(cx - gap - mw), y: Math.round(cy - mh / 2), w: mw, h: mh }
              ];
              for (var k = 0; k < sides.length && !chosen; k++) {
                if (labelClear(sides[k])) chosen = { text: txt, box: sides[k], numOnly: txt === textCompact };
              }
            }
          }
        }
      });

      if (!chosen) {
        problems.push("step " + (idx + 1) + " (" + e.from + " -> " + e.to + "): label has no clear spot");
        var mp = e.pts[0];
        chosen = { text: textCompact, box: { x: Math.round(mp[0] + 8), y: Math.round(mp[1] - 24), w: 20, h: 16 }, numOnly: true };
      }
      placedLabels.push(chosen.box);
      return {
        from: e.from, to: e.to, kind: e.kind, tag: e.tag,
        pts: e.pts, d: buildPathD(e),
        label: { text: chosen.text, numOnly: chosen.numOnly, x: chosen.box.x, y: chosen.box.y, w: chosen.box.w, h: chosen.box.h }
      };
    });

    // Final self-audit of the 6 mandatory connector rules + zone eyebrow / label fidelity
    for (var ei = 0; ei < edges.length; ei++) {
      var ed = edges[ei];
      if (!ed) continue;
      if (ed.label.numOnly) {
        problems.push("step " + (ei + 1) + " (" + ed.from + " -> " + ed.to + "): label fell back to step number");
      }
      for (var si = 0; si < ed.pts.length - 1; si++) {
        var sp0 = ed.pts[si], sp1 = ed.pts[si + 1];
        if (Math.abs(sp0[0] - sp1[0]) > 0.5 && Math.abs(sp0[1] - sp1[1]) > 0.5) {
          problems.push("step " + (ei + 1) + ": diagonal segment");
        }
        if (!segClear(sp0[0], sp0[1], sp1[0], sp1[1], ed.from, ed.to, 4)) {
          problems.push("step " + (ei + 1) + ": segment crosses non-endpoint box");
        }
        for (var zi = 0; zi < zones.length; zi++) {
          var zm = { x: zones[zi].mask.x, y: zones[zi].mask.y, right: zones[zi].mask.x + zones[zi].mask.w, bottom: zones[zi].mask.y + zones[zi].mask.h };
          if (boxHit(sp0[0], sp0[1], sp1[0], sp1[1], zm, 2)) {
            problems.push("step " + (ei + 1) + ": segment crosses zone mask '" + zones[zi].label + "'");
          }
        }
      }
    }

    return { width: width, height: height, legendY: legendY, boxes: boxes, zones: zones, edges: edges, problems: problems };
  };
})(typeof window !== "undefined" ? window : globalThis);
