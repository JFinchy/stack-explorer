/* Delivery tab widgets: branching strategies, Changesets calculator, rollout simulator, feature flag targeting.
   Data comes from CATALOG extras (git-* graph, ver-changesets calc, deploy-* rollout, flag-rollout targeting).
   Everything is static drawing plus controls, so it works the same with motion off. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, h = App.h, S = root.SVGH;
  var W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function ex(id) { return (C.nodes[id] && C.nodes[id].extras) || {}; }
  function learn(id, text) { return h("button.linkish", { type: "button", onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget }); } }, text || "Learn more about " + App.nodeName(id)); }
  // redraw one widget in place, keeping keyboard focus on the same control
  function redraw(box, fn) {
    var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
    box.innerHTML = "";
    fn(box);
    if (key) { var el = box.querySelector('[data-focus-key="' + key + '"]'); if (el) el.focus(); }
  }

  // 1. Branching strategies (type-git-graph.md editorial grammar) -------------------
  function graphSvg(g, title) {
    var LX = 88, DX = 84, DY = 46, top = 36;
    var maxX = Math.max.apply(null, g.commits.map(function (c) { return c.x; }).concat([6]));
    var Wd = Math.ceil((LX + (maxX + 0.5) * DX) / 4) * 4;
    var legendY = top + g.lanes.length * DY + 12;
    var H = legendY + 40;
    var slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    var tid = "git-" + slug + "-title", did = "git-" + slug + "-desc";
    var svg = S.el("svg", {
      viewBox: "0 0 " + Wd + " " + H, "class": "dd-svg", role: "img",
      "aria-labelledby": tid + " " + did,
      style: "min-width:" + Wd + "px"
    });
    S.el("title", { id: tid }, svg).textContent = title;
    S.el("desc", { id: did }, svg).textContent = g.note;
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);

    function px(x) { return Math.round((LX + x * DX) * 10) / 10; }
    function py(l) { return top + l * DY + 24; }

    // Time cue top-right
    S.el("text", { x: Wd - 16, y: 20, "text-anchor": "end", "class": "dd-zone-label" }, svg).textContent = "TIME →";

    // Identify first commit x per lane to distinguish branch-off vs merge
    var laneFirstX = {};
    g.commits.forEach(function (c) {
      if (laneFirstX[c.lane] == null || c.x < laneFirstX[c.lane]) laneFirstX[c.lane] = c.x;
    });

    // Only real merges (joining a lane that already started earlier) get merge rings; branch-offs do not!
    var mergeTargets = {};
    var upwardBranchFrom = {};
    g.merges.forEach(function (m) {
      var isBranchOff = Math.abs(m[3] - laneFirstX[m[2]]) < 0.01;
      if (!isBranchOff) mergeTargets[m[2] + ":" + m[3]] = true;
      else if (m[2] < m[0]) upwardBranchFrom[m[0] + ":" + m[1]] = true;
    });

    // Focal commits (max 2: hotfix or tagged releases)
    var focals = {};
    var focalCount = 0;
    if (g.lanes.length >= 5) {
      g.commits.forEach(function (c, idx) {
        if (focalCount >= 2) return;
        if ((g.lanes[c.lane] === "hotfix" && c.label === "fix") || c.label === "v2.4") { focals[idx] = true; focalCount++; }
      });
    } else {
      g.commits.forEach(function (c, idx) {
        if (focalCount >= 2) return;
        if (c.label === "fix" || (c.label && /^v\d/.test(c.label))) { focals[idx] = true; focalCount++; }
      });
    }

    // 1. Single muted horizontal rail per lane
    g.lanes.forEach(function (name, l) {
      var xs = g.commits.filter(function (c) { return c.lane === l; }).map(function (c) { return c.x; });
      g.merges.forEach(function (m) { if (m[0] === l) xs.push(m[1]); if (m[2] === l) xs.push(m[3]); });
      var x0 = l === 0 ? 0.2 : Math.min.apply(null, xs), x1 = l === 0 ? maxX + 0.35 : Math.max.apply(null, xs);
      S.el("text", { x: 14, y: py(l) + 3, "class": "dd-zone-label" }, svg).textContent = name.toUpperCase();
      S.el("line", { x1: px(x0), y1: py(l), x2: px(x1), y2: py(l), "class": "dd-git-rail" }, svg);
    });

    // 2. Orthogonal rounded M/H/V connectors (no cubic curves, no arrowheads, drawn under dots)
    g.merges.forEach(function (m) {
      var x1 = px(m[1]), y1 = py(m[0]), x2 = px(m[3]), y2 = py(m[2]);
      var isBranchOff = Math.abs(m[3] - laneFirstX[m[2]]) < 0.01;
      var r = Math.min(6, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2);
      var sy = y2 > y1 ? 1 : -1;
      var dStr;
      if (isBranchOff) {
        // Branch-off: vertical first from parent column, then horizontal onto child lane
        dStr = "M " + x1 + "," + y1 + " V " + (y2 - sy * r) + " Q " + x1 + "," + y2 + " " + (x1 + r) + "," + y2 + " H " + x2;
      } else {
        // Merge: horizontal first on source lane, then vertical into merge commit column
        dStr = "M " + x1 + "," + y1 + " H " + (x2 - r) + " Q " + x2 + "," + y1 + " " + x2 + "," + (y1 + sy * r) + " V " + y2;
      }
      var isHotfix = g.lanes[m[0]] === "hotfix" || g.lanes[m[2]] === "hotfix";
      S.el("path", { d: dStr, "class": "dd-git-edge" + (isHotfix ? " focal" : "") }, svg);
    });

    // 3. Commits, merge rings, and outlined tag/label chips on top
    g.commits.forEach(function (c, idx) {
      var cx = px(c.x), cy = py(c.lane), isFocal = !!focals[idx], isMerge = !!mergeTargets[c.lane + ":" + c.x];
      if (isMerge) S.el("circle", { cx: cx, cy: cy, r: 10, "class": "dd-git-merge-ring" }, svg);
      S.el("circle", { cx: cx, cy: cy, r: 5.5, "class": "dd-git-dot" + (isFocal ? " focal" : "") }, svg);
      if (c.label) {
        var tw = Math.max(24, Math.ceil((c.label.length * 8.5 * 0.62 + 10) / 4) * 4);
        var placeBelow = !!upwardBranchFrom[c.lane + ":" + c.x];
        var ty = placeBelow ? cy + 12 : cy - 26;
        S.el("rect", { x: Math.round(cx - tw / 2), y: ty, width: tw, height: 15, rx: 2, "class": "dd-git-tag-box" + (isFocal ? " focal" : "") }, svg);
        S.el("text", { x: cx, y: ty + 10.5, "text-anchor": "middle", "class": "dd-git-tag-txt" + (isFocal ? " focal" : "") }, svg).textContent = c.label;
      }
    });

    // 4. Compact horizontal legend strip
    S.el("line", { x1: 14, y1: legendY, x2: Wd - 14, y2: legendY, "class": "dd-legend-rule" }, svg);
    S.el("text", { x: 14, y: legendY + 22, "class": "dd-legend-head" }, svg).textContent = "LEGEND";
    S.el("circle", { cx: 88, cy: legendY + 19, r: 4.5, "class": "dd-git-dot" }, svg);
    S.el("text", { x: 100, y: legendY + 22, "class": "dd-legend-txt" }, svg).textContent = "Commit";
    S.el("circle", { cx: 172, cy: legendY + 19, r: 8, "class": "dd-git-merge-ring" }, svg);
    S.el("circle", { cx: 172, cy: legendY + 19, r: 4.5, "class": "dd-git-dot" }, svg);
    S.el("text", { x: 188, y: legendY + 22, "class": "dd-legend-txt" }, svg).textContent = "Merge commit";
    S.el("circle", { cx: 300, cy: legendY + 19, r: 4.5, "class": "dd-git-dot focal" }, svg);
    S.el("text", { x: 312, y: legendY + 22, "class": "dd-legend-txt" }, svg).textContent = "Hotfix / release";
    return svg;
  }
  W["git-graph"] = function (box) {
    var cur = App.state.stack.picks["git-strategy"];
    C.pickers["git-strategy"].options.forEach(function (id) {
      var g = ex(id).graph; if (!g) return;
      var isCur = id === cur;
      box.appendChild(h("figure.git-fig" + (isCur ? ".current" : ""), { "data-git": id },
        h("figcaption", null, h("strong", null, App.nodeName(id)), isCur ? h("span.ht-badge", null, "your pick")
          : h("button.btn.small", { type: "button", "data-focus-key": "git-use:" + id, onclick: function () { App.pendingFocus = "git-use:" + id; App.setPick("git-strategy", id); } }, "Use this")),
        h("div.dd-fig", null, h("div.dd-svg-scroll", null, graphSvg(g, App.nodeName(id)))),
        h("p.git-note", null, g.note)));
    });
    box.appendChild(learn(cur));
  };

  // 2. Changesets calculator --------------------------------------------------------
  var ORDER = { patch: 1, minor: 2, major: 3 };
  function bump(v, kind) {
    var p = v.split(".").map(Number);
    if (kind === "major") return (p[0] + 1) + ".0.0";
    if (kind === "minor") return p[0] + "." + (p[1] + 1) + ".0";
    return p[0] + "." + p[1] + "." + (p[2] + 1);
  }
  W["changeset-calc"] = function (box) {
    var calc = ex("ver-changesets").calc, s = ws("changeset-calc");
    if (!s.on) s.on = { c1: true, c2: true };
    function draw(b) {
      var picked = calc.changes.filter(function (c) { return s.on[c.id]; });
      b.appendChild(h("fieldset.cs-list", null, h("legend", null, "Changeset files merged since the last release"),
        calc.changes.map(function (c) {
          return h("label.cs-item", null, h("input", { type: "checkbox", "data-focus-key": "cs:" + c.id, "data-cs": c.id, checked: s.on[c.id] ? true : null,
            onchange: function (e) {
              s.on[c.id] = e.target.checked;
              redraw(b, draw);
              var out = Array.prototype.map.call(b.querySelectorAll("tr[data-pkg]"), function (tr) { return tr.getAttribute("data-pkg") + " " + tr.getAttribute("data-next"); });
              App.announce(out.length ? "Next versions: " + out.join(", ") + "." : "Nothing to release.");
            } }),
            " ", h("code", null, c.pkg), " ", h("span.cs-bump.b-" + c.bump, null, c.bump), " ", c.summary);
        })));
      var rows = calc.packages.map(function (p) {
        var mine = picked.filter(function (c) { return c.pkg === p.name; });
        if (!mine.length) return null;
        var top = mine.reduce(function (a, c) { return ORDER[c.bump] > ORDER[a] ? c.bump : a; }, "patch");
        return { p: p, kind: top, next: bump(p.version, top), notes: mine };
      }).filter(Boolean);
      b.appendChild(h("table.cs-table", null, h("caption.sr-only", null, "Version bumps"),
        h("thead", null, h("tr", null, ["Package", "Now", "Bump", "Next"].map(function (t) { return h("th", { scope: "col" }, t); }))),
        h("tbody", null, rows.length ? rows.map(function (r) {
          return h("tr", { "data-pkg": r.p.name, "data-next": r.next }, h("th", { scope: "row" }, h("code", null, r.p.name)), h("td", null, r.p.version),
            h("td", null, h("span.cs-bump.b-" + r.kind, null, r.kind)), h("td", null, h("strong", null, r.next)));
        }) : h("tr", null, h("td", { colspan: "4" }, "Nothing to release: no changesets selected.")))));
      // CHANGELOG.md the way Changesets writes it: one heading per bump type, highest first
      var md = rows.map(function (r) {
        return "## " + r.p.name + "@" + r.next + "\n\n" + ["major", "minor", "patch"].map(function (k) {
          var notes = r.notes.filter(function (c) { return c.bump === k; });
          return notes.length ? "### " + k.charAt(0).toUpperCase() + k.slice(1) + " Changes\n\n" + notes.map(function (c) { return "- " + c.summary; }).join("\n") : null;
        }).filter(Boolean).join("\n\n");
      }).join("\n\n");
      var merged = rows.filter(function (r) { return r.notes.length > 1; });
      var why = merged.length
        ? merged.map(function (r) { return r.p.name + " has " + r.notes.map(function (c) { return "a " + c.bump; }).join(" and ") + ": that makes one " + r.kind + " release, " + r.p.version + " → " + r.next + "."; }).join(" ")
        : "Each package gets the highest bump among its changesets. Tick two changes for the same package to see them combine into one release.";
      b.appendChild(h("div.readout", { "data-cs": "result" }, rows.length
        ? [h("p", { "data-cs": "why" }, why), h("pre.cs-md", null, md)]
        : h("p", null, "Tick a changeset to see the release it produces.")));
      b.appendChild(learn("ver-changesets"));
    }
    draw(box);
  };

  // 3. Rollout simulator ------------------------------------------------------------
  var STEP_MIN = 5;   // illustrative minutes per step
  function series(r, bad) {
    if (!bad) return r.steps.slice();
    var out = r.steps.slice(0, r.detectStep + 1), peak = out[out.length - 1];
    for (var i = 1; i <= r.rollbackSteps; i++) out.push(Math.round(peak * (1 - i / r.rollbackSteps)));
    while (out.length < r.steps.length + 1) out.push(0);
    return out;
  }
  W["rollout-sim"] = function (box) {
    var s = ws("rollout-sim"), cur = App.state.stack.picks["deploy-strategy"];
    function draw(b) {
      b.appendChild(h("div.rs-controls", { role: "group", "aria-label": "Version quality" },
        [["good", "Ship a good version"], ["bad", "Ship a bad version"]].map(function (o) {
          var on = (s.bad ? "bad" : "good") === o[0];
          return h("button.btn.small" + (on ? ".primary" : ""), { type: "button", "aria-pressed": on ? "true" : "false", "data-focus-key": "rs:" + o[0],
            onclick: function () {
              s.bad = o[0] === "bad"; redraw(b, draw);
              App.announce(s.bad ? "Bad version: canary exposes the fewest users before rollback." : "Good version: every strategy reaches 100%.");
            } }, o[1]);
        })));
      var cols = 6, results = [];
      C.pickers["deploy-strategy"].options.forEach(function (id) {
        var r = ex(id).rollout; if (!r) return;
        var ser = series(r, s.bad).slice(0, cols), isCur = id === cur;
        var peak = s.bad ? Math.max.apply(null, r.steps.slice(0, r.detectStep + 1)) : 100;
        results.push({ id: id, peak: peak });
        var svg = S.el("svg", { viewBox: "0 0 " + (cols * 48) + " 92", "class": "rs-svg", role: "img",
          "aria-label": r.label + ": traffic on the new version per step: " + ser.map(function (v) { return v + "%"; }).join(", ") });
        ser.forEach(function (v, i) {
          var x = i * 48 + 6, bh = Math.max(0, v) * 0.6;
          S.el("rect", { x: x, y: 14, width: 36, height: 60, rx: 3, "class": "rs-old" }, svg);
          // a bad version is bad until it reaches 0%, including while it is being rolled back
          if (bh) S.el("rect", { x: x, y: 74 - bh, width: 36, height: bh, rx: 3, "class": s.bad ? "rs-bad" : "rs-new", "data-bar": s.bad ? "bad" : "new" }, svg);
          S.el("text", { x: x + 18, y: 10, "text-anchor": "middle", "class": "rs-pct" }, svg).textContent = v + "%";
          S.el("text", { x: x + 18, y: 88, "text-anchor": "middle", "class": "rs-t" }, svg).textContent = (i * STEP_MIN) + "m";
          if (s.bad && i === r.detectStep) S.el("text", { x: x + 18, y: 34, "text-anchor": "middle", "class": "rs-flag" }, svg).textContent = "⚠";
        });
        b.appendChild(h("figure.rs-fig" + (isCur ? ".current" : ""), { "data-rollout": id },
          h("figcaption", null, h("strong", null, r.label), isCur ? h("span.ht-badge", null, "your pick") : null,
            s.bad ? h("span.rs-peak", null, " · at most " + peak + "% of traffic hit the bad version") : null),
          svg, h("p.git-note", null, s.bad ? r.note : "Good version: traffic moves to the new version step by step until it serves 100%.")));
      });
      b.appendChild(h("p.rs-key", { "aria-hidden": "true" }, h("i.rs-new"), "new version ", h("i.rs-bad"), "bad version serving (until rolled back to 0%) ", h("i.rs-old"), "old version"));
      var best = results.slice().sort(function (a, b2) { return a.peak - b2.peak; })[0];
      b.appendChild(h("div.readout", { "data-rollout": "result" }, s.bad
        ? h("p", null, App.nodeName(best.id) + " limits the damage: at most " + best.peak + "% of traffic saw the bad version before the automatic rollback. Illustrative: one step = " + STEP_MIN + " minutes.")
        : h("p", null, "All three reach 100%. The difference only shows when something goes wrong: switch to a bad version.")));
      b.appendChild(learn(cur));
    }
    draw(box);
  };

  // 4. Feature flag targeting -------------------------------------------------------
  W["flag-targeting"] = function (box) {
    var t = ex("flag-rollout").targeting, s = ws("flag-targeting");
    if (s.pct == null) { s.pct = 10; s.staff = true; s.kill = false; s.countries = {}; t.countries.forEach(function (c) { s.countries[c] = true; }); }
    function decide(u) {
      if (s.kill) return [false, "kill switch is on"];
      if (s.staff && u.staff) return [true, "staff rule"];
      if (!s.countries[u.country]) return [false, u.country + " not targeted"];
      return u.bucket < s.pct ? [true, "bucket " + u.bucket + " < " + s.pct + "%"] : [false, "bucket " + u.bucket + " ≥ " + s.pct + "%"];
    }
    function summary() { var n = t.users.filter(function (u) { return decide(u)[0]; }).length; return n + " of " + t.users.length + " users see the new checkout"; }
    function draw(b) {
      var pctOut = h("output", { "for": "ft-pct", "data-ft": "pct-out" }, s.pct + "%");
      b.appendChild(h("div.ft-controls", null,
        h("label.ft-row", null, h("input", { type: "checkbox", "data-focus-key": "ft:staff", checked: s.staff ? true : null,
          onchange: function (e) { s.staff = e.target.checked; redraw(b, draw); App.announce(summary() + "."); } }), " Staff always get it (internal testing first)"),
        h("div.ft-row", null, h("label", { "for": "ft-pct" }, "Percentage rollout "),
          h("input", { type: "range", id: "ft-pct", min: 0, max: 100, step: 5, value: s.pct, "data-focus-key": "ft:pct",
            oninput: function (e) { s.pct = +e.target.value; pctOut.textContent = s.pct + "%"; update(b); },
            onchange: function () { App.announce(summary() + "."); } }), " ", pctOut),
        h("fieldset.ft-countries", null, h("legend", null, "Countries"), t.countries.map(function (c) {
          return h("label", null, h("input", { type: "checkbox", "data-focus-key": "ft:c:" + c, checked: s.countries[c] ? true : null,
            onchange: function (e) { s.countries[c] = e.target.checked; update(b); App.announce(summary() + "."); } }), " " + c);
        })),
        h("button.btn.small" + (s.kill ? ".danger" : ""), { type: "button", "aria-pressed": s.kill ? "true" : "false", "data-focus-key": "ft:kill",
          onclick: function () { s.kill = !s.kill; redraw(b, draw); App.announce(s.kill ? "Kill switch on: nobody sees the new checkout. No deploy needed." : "Kill switch off. " + summary() + "."); } },
          s.kill ? "Kill switch is ON: turn it off" : "Kill switch")));
      b.appendChild(h("div.table-scroll", { tabindex: "0", role: "region", "aria-label": "Who sees the new checkout" },
        h("table.ft-table", null, h("caption.sr-only", null, "Flag decision per user"),
          h("thead", null, h("tr", null, ["User", "Country", "Plan", "Bucket", "Sees new checkout?", "Why"].map(function (x) { return h("th", { scope: "col" }, x); }))),
          h("tbody", { "data-ft": "body" }))));
      b.appendChild(h("div.readout", { "data-ft": "result", "aria-live": "off" }));
      b.appendChild(h("p.widget-intro", null, "Each user's bucket (0–99) comes from hashing their id with the flag name, so it never changes: raising the percentage from 10% to 25% only adds users, nobody flips back."));
      b.appendChild(learn("flag-rollout"));
      update(b);
    }
    function update(b) {
      var body = b.querySelector('[data-ft="body"]'); if (!body) return;
      body.innerHTML = "";
      t.users.forEach(function (u) {
        var d = decide(u);
        body.appendChild(h("tr" + (d[0] ? ".on" : ""), { "data-user": u.id }, h("th", { scope: "row" }, u.name), h("td", null, u.country), h("td", null, u.plan),
          h("td", null, String(u.bucket)), h("td", null, d[0] ? "✓ yes" : "✗ no"), h("td", null, d[1])));
      });
      b.querySelector('[data-ft="result"]').textContent = summary() + (s.kill ? ". The kill switch overrides every rule, instantly, without a deploy." : ".");
    }
    draw(box);
  };
})(window);
