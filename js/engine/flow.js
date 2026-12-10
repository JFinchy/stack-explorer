/* Flow animator: draws a plan's lanes (SE.plan output) and plays pulses along them.
   Lanes live in an SVG under the chips; pulses and floating labels live above them. */
(function (root) {
  "use strict";
  var S = root.SVGH;
  var PAUSE_MS = 110;        // pause at each component
  var BASE_SPEED = 420;      // px per second
  var LEG_CAP_MS = 9000;     // one lane traversal never takes longer than this
  var RETURN_OFFSET = 14;    // return lane sits 14 px right of the request lane
  var CONN_OFFSET = -14;     // persistent connection lane sits on the left
  var KINDS = ["dns", "request", "response", "token", "event", "connection", "dead", "build", "render"];
  var CANCEL = { cancelled: true };

  function sleep(ms, run) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { run.cancelled ? reject(CANCEL) : resolve(); }, ms / (root.Flow.timeScale || 1));
      run.timers.push(t);
      run.cancels.push(function () { reject(CANCEL); });   // stop() settles every pending sleep
    });
  }

  function Flow(opts) {
    this.o = opts;                      // { stage, under, over, labels, chipFor(id), reducedMotion(), onEvent(type, data) }
    this.plan = null;
    this.routes = [];                   // { tag, kind, segId, legs: [{ from, to, path, hopIndex }] }
    this.run = null;
    this.dnsAt = {};                    // client -> timestamp of last DNS answer
    this.tokenDone = {};
    this.traceId = null;
  }

  Flow.prototype.emit = function (type, data) { if (this.o.onEvent) this.o.onEvent(type, data || {}); };

  Flow.prototype.anchor = function (id) {
    var elem = this.o.chipFor(id);
    if (!elem) return null;
    var b = S.box(elem, this.o.stage);
    return b.visible ? b : null;
  };

  // ---------- geometry ----------
  Flow.prototype.render = function (plan) {
    this.plan = plan;
    var under = this.o.under, over = this.o.over, stage = this.o.stage;
    [under, over].forEach(function (svg) { svg.setAttribute("width", 0); svg.setAttribute("height", 0); });   // measure the content, not the old SVG
    var w = stage.scrollWidth, h = stage.scrollHeight;
    [under, over].forEach(function (svg) {
      S.clear(svg);
      svg.setAttribute("width", w); svg.setAttribute("height", h);
      svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    });
    S.markers(under, KINDS);
    this.gLanes = S.el("g", { "class": "lanes" }, under);
    this.gPulse = S.el("g", { "class": "pulses" }, over);
    this.routes = [];
    var self = this;
    plan.segments.forEach(function (seg) { self.buildSegment(seg); });
    this.applyStatic();
    if (this.traceId) this.trace(this.traceId);
  };

  Flow.prototype.addLeg = function (route, fromId, toId, points, extra) {
    if (!points || points.length < 2) return null;
    var d = S.polyline(points, 8);
    var path = S.el("path", { d: d, "class": "lane k-" + route.kind, "data-route": route.tag, "data-seg": route.segId }, this.gLanes);
    var leg = { from: fromId, to: toId, path: path, len: 0 };
    if (extra) Object.keys(extra).forEach(function (k) { leg[k] = extra[k]; });
    try { leg.len = path.getTotalLength(); } catch (e) { leg.len = 0; }
    route.legs.push(leg);
    return leg;
  };

  Flow.prototype.newRoute = function (tag, kind, segId) {
    var r = { tag: tag, kind: kind, segId: segId, legs: [] };
    this.routes.push(r);
    return r;
  };

  Flow.prototype.buildSegment = function (seg) {
    var self = this;
    var A = function (id) { return self.anchor(id); };
    if (seg.type === "request" || seg.type === "pipeline") {
      var fwd = this.newRoute("request", seg.kind, seg.id);
      fwd.seg = seg;
      this.buildChain(fwd, seg.hops, 0);
      if (seg.type === "request") {
        var ret = this.newRoute("response", "response", seg.id);
        ret.seg = seg;
        this.buildReturn(ret, seg.ret);
      }
      return;
    }
    var route = this.newRoute(seg.kind, seg.kind, seg.id);
    route.seg = seg;
    var hops = seg.hops;
    if (seg.type === "loop") {
      var a = A(hops[0].node), b = A(hops[1].node);
      if (!a || !b) return;
      var lp = S.sideLoop(a, b, 5);
      this.addLeg(route, hops[0].node, hops[1].node, lp.go, { dir: "go" });
      this.addLeg(route, hops[1].node, hops[0].node, lp.back, { dir: "back" });
    } else if (seg.type === "retry") {
      var q = A(hops[0].node), c = A(hops[1].node);
      if (!q || !c) return;
      this.addLeg(route, hops[0].node, hops[1].node, S.connect(q, c, -6), { dir: "go" });
      this.addLeg(route, hops[1].node, hops[0].node, S.connect(c, q, -6), { dir: "back" });
      var t = seg.thenHop && A(seg.thenHop.node);
      if (t) this.addLeg(route, hops[0].node, seg.thenHop.node, S.connect(q, t, 0), { dir: "then" });
    } else if (seg.type === "connection") {
      this.buildChain(route, hops, CONN_OFFSET);
    } else {
      this.buildChain(route, hops, 0);
    }
  };

  /** Consecutive legs through hops; forks split into parallel branches that converge on the next hop. */
  Flow.prototype.buildChain = function (route, hops, off) {
    var self = this;
    var prev = [];                                   // ids the next hop connects from
    hops.forEach(function (h) {
      if (h.fork) {
        var ends = [];
        h.fork.forEach(function (branch, bi) {
          var last = prev.slice();
          branch.forEach(function (bh) {
            last.forEach(function (pid) { self.legBetween(route, pid, bh.node, off, { branch: bi }); });
            last = [bh.node];
          });
          ends = ends.concat(last);
        });
        prev = ends;
        return;
      }
      prev.forEach(function (pid) { self.legBetween(route, pid, h.node, off, {}); });
      prev = [h.node];
    });
  };

  Flow.prototype.legBetween = function (route, fromId, toId, off, extra) {
    var a = this.anchor(fromId), b = this.anchor(toId);
    if (!a || !b) return null;
    return this.addLeg(route, fromId, toId, S.connect(a, b, off), extra);
  };

  /** Return lane: offset right, detouring around stops that the response skips. */
  Flow.prototype.buildReturn = function (route, ret) {
    var self = this;
    for (var i = 0; i < ret.length - 1; i++) {
      var from = ret[i], to = ret[i + 1];
      var a = this.anchor(from.node), b = this.anchor(to.node);
      if (!a || !b) continue;
      var pts = S.connect(a, b, RETURN_OFFSET);
      if (to.egress === "skip") {
        // go around the right edge of the skipped chip instead of through it
        var x = b.right + 10, last = pts[pts.length - 1];
        pts = pts.slice(0, -1).concat([[last[0], b.bottom + 6], [x, b.bottom + 6], [x, b.top - 6], [last[0], b.top - 6]]);
        var nxt = ret[i + 2] && this.anchor(ret[i + 2].node);
        if (!nxt) pts.push([last[0], b.top - 6]);
      }
      if (from.egress === "skip" && route.legs.length) {
        // start from above the skipped chip, where the detour ended
        pts[0] = [pts[0][0], a.top - 6];
      }
      this.addLeg(route, from.node, to.node, pts, { hopTo: to });
    }
    void self;
  };

  // ---------- static (reduced motion) ----------
  Flow.prototype.applyStatic = function () {
    var reduced = this.o.reducedMotion();
    this.o.stage.classList.toggle("flow-static", reduced);
    this.routes.forEach(function (r) {
      r.legs.forEach(function (leg) {
        if (reduced && ["request", "response", "dns", "token", "event", "connection", "dead", "build", "render"].indexOf(r.kind) !== -1) {
          leg.path.setAttribute("marker-end", "url(#arrow-" + r.kind + ")");
        } else leg.path.removeAttribute("marker-end");
      });
    });
    S.clear(this.o.labels);
    if (reduced && this.plan) this.staticLabels();
  };

  Flow.prototype.staticLabels = function () {
    var p = this.plan, self = this;
    if (p.turnaround) { var tl = this.label(p.turnaround.at, "↩ " + p.turnaround.status, p.turnaround.statusKind === "err" ? "err" : "ok", { sticky: true }); if (tl) tl.classList.add("turn"); }
    p.segments.forEach(function (seg) {
      if (seg.kind === "dns" && seg.hops[1]) self.label(seg.hops[1].node, seg.label, "dns", { sticky: true });
      if (seg.kind === "connection") self.label(seg.hops[seg.hops.length - 1].node, seg.label, "connection", { sticky: true, side: "left" });
    });
  };

  // ---------- labels ----------
  Flow.prototype.clashes = function (div, w, hgt, own) {
    var stage = this.o.stage, boxes = [], labelBoxes = [];
    Array.prototype.forEach.call(stage.querySelectorAll(".chip, .pills, .switch-label"), function (o) {
      if (o === own || (own && (own.contains(o) || o.contains(own)))) return;
      var b = S.box(o, stage); if (b.visible) boxes.push(b);
    });
    Array.prototype.forEach.call(this.o.labels.children, function (o) { if (o !== div && o.__box) labelBoxes.push(o.__box); });
    return function (x, y, labelsOnly) {
      return (labelsOnly ? labelBoxes : boxes.concat(labelBoxes)).some(function (b) { return x < b.right && x + w > b.left && y < b.bottom && y + hgt > b.top; });
    };
  };
  Flow.prototype.label = function (id, text, kind, opt) {
    opt = opt || {};
    var a = this.anchor(id);
    if (!a || !text) return null;
    var stage = this.o.stage, div = document.createElement("div");
    div.className = "flow-label k-" + kind + (opt.sticky ? " sticky" : "");
    div.textContent = text;
    div.setAttribute("aria-hidden", "true");
    this.o.labels.appendChild(div);
    // keep labels inside the chip's own diagram column so they never cover the controls
    var col = this.o.columnFor ? this.o.columnFor(id) : null;
    var cb = col ? S.box(col, stage) : { left: 0, right: stage.clientWidth };
    // free space stops at the nearest other chip in the same row, so labels never cover a neighbour
    var limR = cb.right, limL = cb.left, el = this.o.chipFor(id), row = el && el.closest(".row");
    if (row) Array.prototype.forEach.call(row.querySelectorAll(".chip, .switch, .switch-label, .pills"), function (o) {
      if (o === el || el.contains(o) || o.contains(el)) return;
      var b = S.box(o, stage); if (!b.visible) return;
      if (b.bottom < a.top || b.top > a.bottom) return;
      if (b.left >= a.right) limR = Math.min(limR, b.left); else if (b.right <= a.left) limL = Math.max(limL, b.right);
    });
    var rightSpace = limR - (a.right + RETURN_OFFSET + 10) - 4, leftSpace = (a.left - 10) - limL - 4;
    var side = opt.side === "left" ? (leftSpace >= 110 ? "left" : (rightSpace >= 110 ? "right" : "below"))
      : opt.side === "right" ? (rightSpace >= 110 ? "right" : (leftSpace >= 110 ? "left" : "below"))
      : (rightSpace >= 110 || leftSpace >= 110 ? (rightSpace >= leftSpace ? "right" : "left") : "below");
    var maxW = side === "right" ? rightSpace : side === "left" ? leftSpace : (cb.right - cb.left - 8);
    div.style.maxWidth = Math.max(110, Math.min(260, maxW)) + "px";
    var w = div.offsetWidth, hgt = div.offsetHeight, x, y;
    if (side === "right") { x = a.right + RETURN_OFFSET + 10; y = a.cy - hgt / 2; }
    else if (side === "left") { x = a.left - 10 - w; y = a.cy - hgt / 2; }
    else { x = Math.max(cb.left + 4, Math.min(cb.right - w - 4, a.cx - w / 2)); y = a.bottom + 4; }
    if (opt.sticky) {
      // static labels stay on screen: move off any chip or other label they would cover
      var clash = this.clashes(div, w, hgt, el), tries = [[x, y], [x, a.bottom + 4], [x, a.top - hgt - 4],
        [Math.max(cb.left + 4, a.cx - w / 2), a.bottom + 4], [Math.max(cb.left + 4, a.left - w - 10), a.cy - hgt / 2]];
      var placed = false;
      for (var t = 0; t < tries.length && !placed; t++) if (!clash(tries[t][0], tries[t][1])) { x = tries[t][0]; y = tries[t][1]; placed = true; }
      // nowhere fully free: never cover another label, even if a chip edge is covered
      for (t = 0; t < tries.length && !placed; t++) if (!clash(tries[t][0], tries[t][1], true)) { x = tries[t][0]; y = tries[t][1]; placed = true; }
      for (var dy = hgt + 4; !placed && dy < 200; dy += hgt + 4) if (!clash(x, y + dy, true)) { y += dy; placed = true; }
    } else {
      // moving labels: never stack on top of a label that is still showing (e.g. DNS answer over a 429)
      var lc = this.clashes(div, w, hgt, el);
      for (var dy2 = 0; dy2 < 160 && lc(x, y + dy2, true); dy2 += hgt + 4) { /* step down */ }
      if (dy2 < 160) y += dy2;
    }
    div.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
    div.__box = { left: x, top: y, right: x + w, bottom: y + hgt };
    if (!opt.sticky) {
      var labels = this.o.labels;
      setTimeout(function () { div.classList.add("fade"); }, opt.ms || 1500);
      setTimeout(function () { if (div.parentNode === labels) labels.removeChild(div); }, (opt.ms || 1500) + 400);
    }
    return div;
  };

  // ---------- playback ----------
  Flow.prototype.stop = function () {
    if (this.run) {
      this.run.cancelled = true;
      this.run.timers.forEach(clearTimeout);
      this.run.rafs.forEach(cancelAnimationFrame);
      this.run.cancels.forEach(function (c) { c(); });
    }
    this.run = null;
    if (this.gPulse) S.clear(this.gPulse);
    var lbl = this.o.labels;
    Array.prototype.slice.call(lbl.querySelectorAll(".flow-label:not(.sticky)")).forEach(function (n) { lbl.removeChild(n); });
    document.querySelectorAll(".hit").forEach(function (n) { n.classList.remove("hit"); });
    this.emit("stop");
  };

  Flow.prototype.hit = function (id, run) {
    var elem = this.o.chipFor(id);
    if (!elem) return;
    elem.classList.remove("hit"); void elem.offsetWidth; elem.classList.add("hit");
    run.timers.push(setTimeout(function () { elem.classList.remove("hit"); }, 700));
    this.emit("hit", { node: id });
  };

  /** Move one pulse along a leg's path. Resolves when it arrives. */
  Flow.prototype.travel = function (leg, kind, speed, run, reverse) {
    var self = this;
    if (!leg || !leg.len) return Promise.resolve();
    var dot = S.el("circle", { r: 5.5, "class": "pulse k-" + kind }, this.gPulse);
    var halo = S.el("circle", { r: 11, "class": "pulse-halo k-" + kind }, this.gPulse);
    leg.path.classList.add("active");
    var dur = Math.max(120, (leg.len / speed) * 1000) / (root.Flow.timeScale || 1);
    return new Promise(function (resolve, reject) {
      var t0 = null;
      function frame(ts) {
        if (run.cancelled) { cleanup(); reject(CANCEL); return; }
        if (t0 === null) t0 = ts;
        var k = Math.min(1, (ts - t0) / dur);
        var p = S.pointAt(leg.path, (reverse ? 1 - k : k) * leg.len);
        dot.setAttribute("cx", p[0]); dot.setAttribute("cy", p[1]);
        halo.setAttribute("cx", p[0]); halo.setAttribute("cy", p[1]);
        if (k < 1) run.rafs.push(requestAnimationFrame(frame));
        else { cleanup(); resolve(); }
      }
      function cleanup() {
        leg.path.classList.remove("active");
        if (dot.parentNode) dot.parentNode.removeChild(dot);
        if (halo.parentNode) halo.parentNode.removeChild(halo);
      }
      run.cancels.push(function () { cleanup(); reject(CANCEL); });   // parallel lanes each settle on stop()
      run.rafs.push(requestAnimationFrame(frame));
    }).then(function () { void self; });
  };

  function speedFor(legs, pauses) {
    var len = legs.reduce(function (s, l) { return s + (l ? l.len : 0); }, 0);
    var budget = LEG_CAP_MS - pauses * PAUSE_MS;
    return Math.max(BASE_SPEED, budget > 500 ? (len / budget) * 1000 : len);
  }

  Flow.prototype.routeFor = function (segId, tag) {
    for (var i = 0; i < this.routes.length; i++) if (this.routes[i].segId === segId && this.routes[i].tag === tag) return this.routes[i];
    return null;
  };

  /** Play one cycle (DNS/token side trips as due, the request, its return, and side trips). */
  Flow.prototype.play = function (opts) {
    opts = opts || {};
    this.stop();
    if (!this.plan || this.o.reducedMotion()) return Promise.resolve(false);
    var run = this.run = { cancelled: false, timers: [], cancels: [], rafs: [] };
    var self = this, plan = this.plan, now = Date.now();
    var client = plan.origin;
    var segs = plan.segments;
    var chain = Promise.resolve();
    this.emit("start", { plan: plan });

    segs.forEach(function (seg) {
      if (seg.concurrentWith) return;               // started alongside its partner
      chain = chain.then(function () {
        if (run.cancelled) throw CANCEL;
        if (seg.trigger === "dns") {
          var last = self.dnsAt[client];
          if (last && Date.now() - last < plan.dnsTtlSeconds * 1000 && !opts.forceDns) { self.emit("dns-cached", { secondsLeft: Math.ceil((plan.dnsTtlSeconds * 1000 - (Date.now() - last)) / 1000) }); return; }
          return self.playLoop(seg, run).then(function () { self.dnsAt[client] = Date.now(); self.emit("dns", { entry: plan.entry }); });
        }
        if (seg.trigger === "once") {
          // once per client AND per segment (sign-in, robots.txt, sitemap, the build…), played by its own type
          var key = client + ":" + seg.id;
          if (self.tokenDone[key]) return;
          return self.playSegment(seg, run).then(function () { self.tokenDone[key] = true; });
        }
        return self.playSegment(seg, run);
      });
    });
    void now;
    return chain.then(function () { self.emit("done"); self.run = null; return true; }, function (e) {
      if (e !== CANCEL) { self.run = null; throw e; }
      return false;
    });
  };

  Flow.prototype.playSegment = function (seg, run) {
    if (seg.type === "request") return this.playRequest(seg, run);
    if (seg.type === "pipeline") return this.playPipeline(seg, run);
    if (seg.type === "loop") return this.playLoop(seg, run);
    if (seg.type === "retry") return this.playRetry(seg, run);
    if (seg.type === "connection") return this.playConnection(seg, run);
    return this.playOneway(seg, run);
  };

  Flow.prototype.playLoop = function (seg, run) {
    var self = this, r = this.routeFor(seg.id, seg.kind);
    if (!r || r.legs.length < 2) return Promise.resolve();
    var sp = speedFor(r.legs, 2);
    return this.travel(r.legs[0], seg.kind, sp, run).then(function () {
      self.hit(r.legs[0].to, run);
      return sleep(PAUSE_MS, run);
    }).then(function () { return self.travel(r.legs[1], seg.kind, sp, run); }).then(function () {
      self.hit(r.legs[1].to, run);
      self.label(r.legs[1].to, seg.label, seg.kind, { ms: 2200 });
      return sleep(PAUSE_MS * 2, run);
    });
  };

  Flow.prototype.playOneway = function (seg, run) {
    var self = this, r = this.routeFor(seg.id, seg.kind);
    if (!r || !r.legs.length) return Promise.resolve();
    var sp = speedFor(r.legs, r.legs.length);
    var p = Promise.resolve();
    r.legs.forEach(function (leg, i) {
      p = p.then(function () { return self.travel(leg, seg.kind, sp, run); }).then(function () {
        self.hit(leg.to, run);
        if (i === r.legs.length - 1) self.label(leg.to, seg.label, seg.kind, { ms: 2000 });
        return sleep(PAUSE_MS, run);
      });
    });
    return p;
  };

  Flow.prototype.playRetry = function (seg, run) {
    var self = this, r = this.routeFor(seg.id, seg.kind);
    if (!r || r.legs.length < 2) return Promise.resolve();
    var go = r.legs[0], back = r.legs[1], then = r.legs[2];
    var sp = speedFor([go, back], 2) * 1.6;
    var p = Promise.resolve();
    for (var i = 1; i <= (seg.times || 3); i++) (function (n) {
      p = p.then(function () { return self.travel(go, seg.kind, sp, run); }).then(function () {
        self.hit(go.to, run);
        self.label(go.to, "attempt " + n + " fails", "dead", { ms: 900 });
        return self.travel(back, seg.kind, sp, run);
      }).then(function () { self.hit(back.to, run); return sleep(PAUSE_MS, run); });
    })(i);
    return p.then(function () {
      if (!then) return;
      return self.travel(then, seg.kind, sp, run).then(function () {
        self.hit(then.to, run);
        self.label(then.to, seg.label, "dead", { ms: 2400 });
        return sleep(PAUSE_MS * 3, run);
      });
    });
  };

  /** Hop-by-hop forward pass along a route's legs (forks run in parallel). */
  Flow.prototype.forward = function (seg, route, run, hold) {
    var self = this;
    var hopById = {};
    SE.flatHops(seg.hops).forEach(function (h) { hopById[h.node] = h; });
    var legs = route.legs;
    var sp = speedFor(legs.filter(function (l) { return !l.branch; }).concat(legs.filter(function (l) { return l.branch === 0; })), seg.hops.length);
    var first = SE.flatHops(seg.hops)[0];
    if (first) { self.hit(first.node, run); self.emit("hop", { node: first.node, hop: first, phase: "forward", kind: seg.kind }); }
    // pipelines reach a stop every few hundred ms: keep only the newest label per lane so they never pile up
    var shown = {};
    function pipeLabel(id, h) {
      if (seg.type !== "pipeline") return self.label(id, h.label, seg.kind, { side: h.branchSide });
      var lane = h.branchSide || "main";
      Object.keys(shown).forEach(function (k) {
        if ((lane === "main" || k === lane || k === "main") && shown[k] && shown[k].parentNode) shown[k].parentNode.removeChild(shown[k]);
        if (lane === "main" || k === lane || k === "main") delete shown[k];
      });
      shown[lane] = self.label(id, h.label, seg.kind, { side: h.branchSide, ms: 1100 });
    }

    // Group legs into steps: legs sharing a "to" that converge are awaited together.
    function arrive(id) {
      var h = hopById[id];
      self.hit(id, run);
      self.emit("hop", { node: id, hop: h, phase: "forward", kind: seg.kind });
      if (h && h.label && !(self.plan.turnaround && self.plan.turnaround.at === id)) pipeLabel(id, h);
      var extra = 0;
      if (hold && h && h.works) {
        self.label(id, hold, "request", { ms: 1600 });
        extra = 1300;
      }
      return sleep(PAUSE_MS + extra, run);
    }
    // Walk the hop structure so parallel branches animate together.
    var prevIds = first ? [first.node] : [];
    var p = Promise.resolve();
    seg.hops.slice(1).forEach(function (h) {
      if (h.fork) {
        p = p.then(function () {
          var starts = prevIds.slice();
          return Promise.all(h.fork.map(function (branch, bi) {
            var q = Promise.resolve(), last = starts;
            branch.forEach(function (bh) {
              bh.branchSide = bi === 0 ? "left" : "right";
              var from = last;
              q = q.then(function () {
                return Promise.all(from.map(function (fid) { return self.travel(findLeg(legs, fid, bh.node), seg.kind, sp, run); }));
              }).then(function () { return arrive(bh.node); });
              last = [bh.node];
            });
            return q.then(function () { return last[0]; });
          })).then(function (ends) { prevIds = ends; });
        });
        return;
      }
      p = p.then(function () {
        var from = prevIds;
        return Promise.all(from.map(function (fid) { return self.travel(findLeg(legs, fid, h.node), seg.kind, sp, run); }));
      }).then(function () { prevIds = [h.node]; return arrive(h.node); });
    });
    return p;
  };

  function findLeg(legs, from, to) {
    for (var i = 0; i < legs.length; i++) if (legs[i].from === from && legs[i].to === to) return legs[i];
    return null;
  }

  Flow.prototype.backward = function (seg, route, run, statusText, statusKind) {
    var self = this, legs = route.legs;
    var sp = speedFor(legs, legs.length);
    var p = Promise.resolve();
    legs.forEach(function (leg) {
      p = p.then(function () { return self.travel(leg, "response", sp, run); }).then(function () {
        var h = leg.hopTo;
        if (h && h.egress !== "skip") {
          self.hit(leg.to, run);
          var txt = h.egressLabel || (!self.plan.turnaround && h.returnLabel) || null;
          if (txt) self.label(leg.to, txt, "response");
          self.emit("hop", { node: leg.to, hop: h, phase: "return" });
          return sleep(PAUSE_MS, run);
        }
        self.emit("hop", { node: leg.to, hop: h, phase: "return-skip" });
      });
    });
    return p.then(function () {
      var origin = self.plan.origin;
      self.label(origin, statusText, statusKind, { ms: 2000 });
      return sleep(PAUSE_MS * 2, run);
    });
  };

  Flow.prototype.playRequest = function (seg, run) {
    var self = this, plan = this.plan;
    var fwd = this.routeFor(seg.id, "request"), ret = this.routeFor(seg.id, "response");
    var concurrent = plan.segments.filter(function (s) { return s.concurrentWith === "response" || s.concurrentWith === seg.id; });
    var ta = plan.turnaround;
    var p = Promise.resolve();
    for (var i = 1; i <= (seg.repeat || 1); i++) (function (n) {
      p = p.then(function () {
        if (n > 1 && seg.repeatLabel) self.label(plan.origin, SE.util.fill(seg.repeatLabel, { n: n }), "request", { ms: 1600 });
        return self.forward(seg, fwd, run, seg.holdAt === "works" ? seg.holdLabel : null);
      }).then(function () {
        if (ta) {
          self.label(ta.at, "↩ " + ta.status, ta.statusKind === "err" ? "err" : "ok", { ms: 2200 });
          self.emit("turnaround", ta);
        }
        var status = ta ? ta.status : (plan.okStatus || "200 OK");
        var kind = ta && ta.statusKind === "err" ? "err" : "ok";
        var jobs = [self.backward(seg, ret, run, status, kind)];
        if (n === 1) concurrent.forEach(function (cs) { jobs.push(self.playOneway(cs, run)); });
        return Promise.all(jobs);
      });
    })(i);
    return p;
  };

  Flow.prototype.playPipeline = function (seg, run) {
    var fwd = this.routeFor(seg.id, "request");
    return fwd ? this.forward(seg, fwd, run, null) : Promise.resolve();
  };

  Flow.prototype.playConnection = function (seg, run) {
    var self = this, r = this.routeFor(seg.id, seg.kind);
    if (!r || !r.legs.length) return Promise.resolve();
    r.legs.forEach(function (l) { l.path.classList.add("open"); });
    var server = r.legs[r.legs.length - 1].to;
    self.label(server, seg.label, "connection", { ms: 2600, side: "left" });
    var sp = speedFor(r.legs, 0) * 1.4;
    function along(down) {
      var legs = down ? r.legs.slice().reverse() : r.legs;
      var q = Promise.resolve();
      legs.forEach(function (leg) { q = q.then(function () { return self.travel(leg, "connection", sp, run, down); }); });
      return q.then(function () { self.hit(down ? self.plan.origin : server, run); });
    }
    var p = sleep(400, run);
    var pattern = seg.direction === "both" ? [true, false, true] : [true, true, true];
    pattern.forEach(function (down) { p = p.then(function () { return along(down); }).then(function () { return sleep(180, run); }); });
    return p.then(function () { r.legs.forEach(function (l) { l.path.classList.remove("open"); }); });
  };

  // ---------- hover trace ----------
  Flow.prototype.trace = function (id) {
    this.traceId = id;
    var stage = this.o.stage;
    var tags = id && this.plan ? (this.plan.touch[id] || []) : null;
    stage.classList.toggle("tracing", !!tags);
    var lit = {};
    this.routes.forEach(function (r) {
      var on = !!tags && tags.indexOf(r.tag === "request" || r.tag === "response" ? r.tag : r.kind) !== -1;
      r.legs.forEach(function (leg) {
        leg.path.classList.toggle("traced", on);
        if (on) { lit[leg.from] = true; lit[leg.to] = true; }
      });
    });
    if (id) lit[id] = true;
    stage.querySelectorAll("[data-node]").forEach(function (n) {
      var nid = n.getAttribute("data-node");
      n.classList.toggle("traced", !!tags && !!lit[nid]);
    });
    return tags || [];
  };

  // timeScale > 1 speeds everything up (used only by the browser test suites)
  root.Flow = { create: function (o) { return new Flow(o); }, KINDS: KINDS, PAUSE_MS: PAUSE_MS, RETURN_OFFSET: RETURN_OFFSET, LEG_CAP_MS: LEG_CAP_MS, timeScale: 1 };
})(window);
