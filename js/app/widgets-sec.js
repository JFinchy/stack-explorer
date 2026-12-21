/* Interactive security simulators (ddos-sim, browser-defense-sim, hardening-audit).
   Pure deterministic models live on App.*; visualizations use the shared .dd-fig editorial dark SVG system. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h, S = root.SVGH, W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function learn(id, text) {
    return h("button.linkish", { type: "button", onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget }); } }, text || "Learn more about " + App.nodeName(id));
  }
  function redraw(box, fn, say) {
    var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
    box.innerHTML = "";
    fn(box);
    if (key) {
      var el = box.querySelector('[data-focus-key="' + App.cssEscape(key) + '"]');
      if (el) el.focus();
    }
    if (say) App.announce(say());
  }
  function seg(label, opts, cur, key, onPick) {
    return h("div.rs-controls", { role: "group", "aria-label": label }, opts.map(function (o) {
      var on = o[0] === cur;
      return h("button.btn.small" + (on ? ".primary" : ""), {
        type: "button",
        "aria-pressed": on ? "true" : "false",
        "data-focus-key": key + ":" + o[0],
        onclick: function () { onPick(o[0]); }
      }, o[1]);
    }));
  }
  function fmtK(n) {
    n = Math.round(n);
    if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + "M";
    if (n >= 1000) return Math.round(n / 1000).toLocaleString("en-US") + "K";
    return String(n);
  }
  function boxNode(svg, x, y, w, hgt, role, tag, name, sub) {
    var g = S.el("g", { "class": "dd-node role-" + role }, svg);
    S.el("rect", { x: x, y: y, width: w, height: hgt, rx: 6, "class": "dd-node-mask" }, g);
    S.el("rect", { x: x, y: y, width: w, height: hgt, rx: 6, "class": "dd-node-box" }, g);
    var tw = Math.max(28, Math.ceil((tag.length * 7 * 0.74 + 10) / 4) * 4);
    S.el("rect", { x: x + 8, y: y + 6, width: tw, height: 11, rx: 2, "class": "dd-tag-box" }, g);
    S.el("text", { x: x + 8 + tw / 2, y: y + 14, "text-anchor": "middle", "class": "dd-tag-text" }, g).textContent = tag;
    S.el("text", { x: x + w / 2, y: y + 32, "text-anchor": "middle", "class": "dd-name", style: "font-size:11px" }, g).textContent = name;
    if (sub) S.el("text", { x: x + w / 2, y: y + 46, "text-anchor": "middle", "class": "dd-sub" }, g).textContent = sub;
    return g;
  }
  function maskedLbl(svg, cx, y, text, cls) {
    var mw = Math.ceil((text.length * 8 * 0.62 + 12) / 4) * 4;
    S.el("rect", { x: Math.round(cx - mw / 2), y: y, width: mw, height: 14, rx: 2, "class": "dd-lbl-mask" }, svg);
    S.el("text", { x: cx, y: y + 10, "text-anchor": "middle", "class": "dd-lbl-text" + (cls ? " " + cls : "") }, svg).textContent = text;
  }

  // =========================================================================
  // 1. DDoS Attack & Mitigation Funnel
  // =========================================================================
  var DDOS_VECTORS = {
    syn: { label: "SYN / UDP Flood (L3/L4)", shieldDrop: 0.995, cdnDrop: 0.05, wafDrop: 0.15, slowWeight: 1.0 },
    udp: { label: "UDP Amplification (L3/L4)", shieldDrop: 0.996, cdnDrop: 0.02, wafDrop: 0.10, slowWeight: 1.0 },
    "http-get": { label: "HTTP GET Burst (L7)", shieldDrop: 0.15, cdnDrop: 0.75, wafDrop: 0.92, slowWeight: 1.0 },
    slowloris: { label: "Slowloris Connections (L7)", shieldDrop: 0.10, cdnDrop: 0.85, wafDrop: 0.70, slowWeight: 2.6 }
  };

  App.ddosSim = function (o) {
    var vec = DDOS_VECTORS[o.vector] || DDOS_VECTORS.syn;
    var legit = 5000;
    var rps = Math.max(10000, Math.min(1000000, +o.attackRps || 250000));
    var a1 = rps;

    // Stage 1: AWS Shield (L3/L4 edge scrubbing)
    var shieldDropped = o.shield ? Math.round(a1 * vec.shieldDrop) : 0;
    var a2 = Math.max(0, a1 - shieldDropped);

    // Stage 2: CDN (CloudFront absorption + Slowloris header buffering)
    var cdnDropped = o.cdn ? Math.round(a2 * vec.cdnDrop) : 0;
    var a3 = Math.max(0, a2 - cdnDropped);

    // Stage 3: WAF (L7 rate limiting + bot signatures; also checks if Slowloris header timeouts apply)
    var wafRate = vec.wafDrop;
    if (o.vector === "slowloris" && !o.cdn) wafRate = 0.45;
    var wafDropped = o.waf ? Math.round(a3 * wafRate) : 0;
    var originAttack = Math.max(0, a3 - wafDropped);

    var originCap = o.autoscale ? 45000 : 12000;
    var effectiveAttack = Math.round(originAttack * vec.slowWeight);
    var totalDemand = legit + effectiveAttack;
    var loadPct = Math.round((totalDemand / originCap) * 100);
    var legitServedPct = totalDemand <= originCap ? 100 : Math.max(1, Math.min(99, Math.round((originCap / totalDemand) * 100)));
    var status = loadPct <= 85 ? "healthy" : loadPct <= 115 ? "degraded" : "saturated";

    var totalDropped = shieldDropped + cdnDropped + wafDropped;
    var dropPctTxt = originAttack === 0 ? "100%" : (Math.floor((totalDropped / rps) * 1000) / 10) + "%";
    var summary = status === "healthy"
      ? "Healthy: " + dropPctTxt + " of attack traffic dropped before origin; real users see 200 OK (" + legitServedPct + "% served)."
      : status === "degraded"
        ? "Degraded: origin at " + loadPct + "% utilization; some real requests queue or see 503 (" + legitServedPct + "% served)."
        : "Origin saturated (" + loadPct + "% demand vs capacity): real users hit 503/504 timeouts (only " + legitServedPct + "% served).";

    return {
      vector: o.vector,
      vectorLabel: vec.label,
      attackRps: rps,
      legitRps: legit,
      stages: [
        { id: "botnet", label: "Incoming traffic", attackIn: a1, legitIn: legit, dropped: 0 },
        { id: "shield", label: "AWS Shield", attackIn: a1, legitIn: legit, dropped: shieldDropped, enabled: !!o.shield },
        { id: "edge", label: "CloudFront + WAF", attackIn: a2, legitIn: legit, dropped: cdnDropped + wafDropped, enabled: !!(o.cdn || o.waf) },
        { id: "origin", label: "Origin Compute", attackIn: originAttack, legitIn: legit, dropped: 0, enabled: !!o.autoscale }
      ],
      shieldDropped: shieldDropped,
      cdnDropped: cdnDropped,
      wafDropped: wafDropped,
      originAttack: originAttack,
      originCap: originCap,
      loadPct: loadPct,
      legitServedPct: legitServedPct,
      status: status,
      summary: summary
    };
  };

  function ddosSvg(res, opts) {
    var Wd = 684, H = 296;
    var svg = S.el("svg", {
      viewBox: "0 0 " + Wd + " " + H,
      "class": "dd-svg",
      role: "img",
      "aria-labelledby": "ddos-svg-title ddos-svg-desc",
      style: "min-width:560px"
    });
    S.el("title", { id: "ddos-svg-title" }, svg).textContent = "DDoS mitigation funnel: " + res.vectorLabel;
    S.el("desc", { id: "ddos-svg-desc" }, svg).textContent = res.summary;
    var defs = S.el("defs", null, svg);
    [["muted", "dd-m-muted"], ["link", "dd-m-link"], ["accent", "dd-m-accent"]].forEach(function (pair) {
      var mk = S.el("marker", { id: "ddos-m-" + pair[0], viewBox: "0 0 8 6", refX: 7, refY: 3, markerWidth: 8, markerHeight: 6, orient: "auto", "class": pair[1] }, defs);
      S.el("polygon", { points: "0 0, 8 3, 0 6" }, mk);
    });
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);

    // Outer edge zone vs Origin VPC zone
    S.el("rect", { x: 184, y: 20, width: 312, height: 192, rx: 8, "class": "dd-zone dd-zone-security" }, svg);
    S.el("rect", { x: 196, y: 14, width: 132, height: 12, rx: 2, "class": "dd-zone-mask" }, svg);
    S.el("text", { x: 262, y: 23, "text-anchor": "middle", "class": "dd-zone-label" }, svg).textContent = "GLOBAL EDGE & WAF";

    S.el("rect", { x: 512, y: 20, width: 156, height: 192, rx: 8, "class": "dd-zone" }, svg);
    S.el("rect", { x: 524, y: 14, width: 88, height: 12, rx: 2, "class": "dd-zone-mask" }, svg);
    S.el("text", { x: 568, y: 23, "text-anchor": "middle", "class": "dd-zone-label" }, svg).textContent = "ORIGIN VPC";

    // Connectors
    var e1Bad = !opts.shield && (res.vector === "syn" || res.vector === "udp");
    var e2Bad = res.stages[2].attackIn > 10000;
    var e3Bad = res.originAttack > 5000;
    S.el("path", { d: "M 152,82 H 196", "class": e1Bad ? "dd-edge-accent" : "dd-edge-link", "marker-end": e1Bad ? "url(#ddos-m-accent)" : "url(#ddos-m-link)" }, svg);
    S.el("path", { d: "M 328,82 H 356", "class": e2Bad ? "dd-edge-accent" : "dd-edge-link", "marker-end": e2Bad ? "url(#ddos-m-accent)" : "url(#ddos-m-link)" }, svg);
    S.el("path", { d: "M 484,82 H 524", "class": e3Bad ? "dd-edge-accent" : "dd-edge-link", "marker-end": e3Bad ? "url(#ddos-m-accent)" : "url(#ddos-m-link)" }, svg);

    // Drop arrows down from Shield and CloudFront/WAF
    if (res.shieldDropped > 0) {
      S.el("path", { d: "M 262,110 V 148", "class": "dd-edge-async", "marker-end": "url(#ddos-m-muted)" }, svg);
      S.el("rect", { x: 204, y: 148, width: 116, height: 32, rx: 4, "class": "dd-zone" }, svg);
      S.el("text", { x: 262, y: 162, "text-anchor": "middle", "class": "dd-lbl-text link" }, svg).textContent = "DROP -" + fmtK(res.shieldDropped);
      S.el("text", { x: 262, y: 174, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = "L3/L4 scrubbed";
    }
    var edgeDrops = res.cdnDropped + res.wafDropped;
    if (edgeDrops > 0) {
      S.el("path", { d: "M 420,110 V 148", "class": "dd-edge-async", "marker-end": "url(#ddos-m-muted)" }, svg);
      S.el("rect", { x: 362, y: 148, width: 116, height: 32, rx: 4, "class": "dd-zone" }, svg);
      S.el("text", { x: 420, y: 162, "text-anchor": "middle", "class": "dd-lbl-text link" }, svg).textContent = "DROP -" + fmtK(edgeDrops);
      var edgeCap = [opts.cdn ? (res.vector === "http-get" ? "cache hits" : res.vector === "slowloris" ? "header buffer" : "edge absorb") : "", opts.waf ? "429/403" : ""].filter(Boolean).join(" · ");
      S.el("text", { x: 420, y: 174, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = edgeCap;
    }

    // Boxes
    boxNode(svg, 20, 54, 132, 56, "input", "TRAFFIC", fmtK(res.attackRps) + "/s flood", "+ " + fmtK(res.legitRps) + "/s real users");
    boxNode(svg, 196, 54, 132, 56, opts.shield ? "focal" : "external", "L3 / L4", "AWS Shield", opts.shield ? "scrubbing ON" : "OFF (exposed)");
    boxNode(svg, 356, 54, 128, 56, (opts.cdn || opts.waf) ? "focal" : "external", "L7 EDGE", "CDN + WAF", (opts.cdn ? "CDN" : "no CDN") + " · " + (opts.waf ? "WAF" : "no WAF"));
    var originRole = res.status === "saturated" ? "focal" : "backend";
    boxNode(svg, 524, 54, 132, 56, originRole, "ORIGIN", "Compute + DB", fmtK(res.originAttack) + " atk + 5K real");

    // Edge flow labels
    maskedLbl(svg, 174, 34, fmtK(res.attackRps), e1Bad ? "accent" : "");
    maskedLbl(svg, 342, 34, fmtK(res.stages[2].attackIn), e2Bad ? "accent" : "link");
    maskedLbl(svg, 504, 34, fmtK(res.originAttack), e3Bad ? "accent" : "link");

    // Origin utilization gauge bar
    var barX = 524, barY = 148, barW = 132;
    S.el("text", { x: barX, y: barY - 4, "class": "dd-sub" }, svg).textContent = "Origin load (" + fmtK(res.originCap) + "/s cap)";
    S.el("rect", { x: barX, y: barY, width: barW, height: 14, rx: 3, "class": "dd-tbar-bg" }, svg);
    var fillW = Math.min(barW, Math.round((Math.min(res.loadPct, 140) / 100) * barW));
    S.el("rect", { x: barX, y: barY, width: Math.max(4, fillW), height: 14, rx: 3, "class": res.status === "healthy" ? "dd-pod-run" : res.status === "degraded" ? "dd-tbar-node" : "dd-pod-pend" }, svg);
    S.el("text", { x: barX + barW / 2, y: barY + 28, "text-anchor": "middle", "class": "dd-lbl-text" + (res.status === "healthy" ? " link" : " accent") }, svg).textContent =
      res.status.toUpperCase() + " · " + res.legitServedPct + "% REAL OK";

    // Legend strip
    var ly = 236;
    S.el("line", { x1: 20, y1: ly, x2: Wd - 20, y2: ly, "class": "dd-legend-rule" }, svg);
    S.el("text", { x: 20, y: ly + 24, "class": "dd-legend-head" }, svg).textContent = "LEGEND";
    [
      { kind: "box", cls: "role-focal", x: 92, txt: "Active mitigation / alarm" },
      { kind: "line", cls: "dd-edge-accent", x: 274, txt: "Overwhelming flood" },
      { kind: "line", cls: "dd-edge-link", x: 422, txt: "Filtered / manageable" },
      { kind: "line", cls: "dd-edge-async", x: 566, txt: "Dropped packets" }
    ].forEach(function (it) {
      if (it.kind === "box") S.el("rect", { x: it.x, y: ly + 15, width: 16, height: 12, rx: 3, "class": "dd-node-box", style: "fill:var(--dd-accent-tint);stroke:var(--dd-accent)" }, svg);
      else S.el("line", { x1: it.x, y1: ly + 21, x2: it.x + 20, y2: ly + 21, "class": it.cls }, svg);
      S.el("text", { x: it.x + 26, y: ly + 24, "class": "dd-legend-txt" }, svg).textContent = it.txt;
    });
    return svg;
  }

  W["ddos-sim"] = function (box) {
    var s = ws("ddos-sim");
    if (!s.vector) { s.vector = "syn"; s.attackRps = 250000; s.shield = true; s.cdn = true; s.waf = true; s.autoscale = false; }
    function draw(b) {
      var res = App.ddosSim(s);
      b.appendChild(seg("Attack vector", [
        ["syn", "SYN Flood"], ["udp", "UDP Amp"], ["http-get", "HTTP GET Flood"], ["slowloris", "Slowloris"]
      ], s.vector, "ddos-vec", function (v) { s.vector = v; redraw(b, draw, say); }));
      b.appendChild(h("div.ft-row", null,
        h("label", { "for": "ddos-rps" }, "Attack volume "),
        h("input", {
          type: "range", id: "ddos-rps", min: 20000, max: 1000000, step: 10000, value: s.attackRps,
          "data-focus-key": "ddos:rps", "aria-valuetext": fmtK(s.attackRps) + " requests per second",
          onchange: function (e) { s.attackRps = +e.target.value; redraw(b, draw, say); }
        }),
        h("strong", null, " " + fmtK(s.attackRps) + " req/s")));
      b.appendChild(h("div.sec-toggles", null, [
        ["shield", "AWS Shield (anycast L3/L4 scrubbing)"],
        ["cdn", "CloudFront CDN (edge cache & header buffer)"],
        ["waf", "WAF rate rules (429/403 per IP)"],
        ["autoscale", "Origin autoscaling & RDS Proxy headroom"]
      ].map(function (t) {
        return h("label.mech-check", null,
          h("input", {
            type: "checkbox", checked: s[t[0]] ? true : null, "data-focus-key": "ddos:" + t[0], "data-ddos-ctl": t[0],
            onchange: function (e) { s[t[0]] = e.target.checked; redraw(b, draw, say); }
          }), t[1]);
      })));
      b.appendChild(h("div.dd-fig", null, h("div.dd-svg-scroll", null, ddosSvg(res, s))));
      b.appendChild(h("div.readout", { "data-ddos": "result", "data-status": res.status },
        h("p", null, h("strong", { "class": "sec-stat-" + res.status }, res.summary)),
        h("p", null, "Dropped at Shield: ", h("strong", null, fmtK(res.shieldDropped) + "/s"), " · Dropped at CDN + WAF: ", h("strong", null, fmtK(res.cdnDropped + res.wafDropped) + "/s"), " · Reaches origin: ", h("strong", null, fmtK(res.originAttack) + "/s"))));
      b.appendChild(h("p", null, learn("shield"), " · ", learn("cloudfront"), " · ", learn("waf"), " · ", learn("ddos-mitigation")));
    }
    function say() { return App.ddosSim(s).summary; }
    draw(box);
  };

  // =========================================================================
  // 2. Browser Attack & Defense Sandbox
  // =========================================================================
  var BROWSER_ATTACKS = {
    "stored-xss": {
      label: "Stored XSS",
      threat: "Comment field injects an inline script tag into server-rendered HTML.",
      controls: ["encode", "csp", "cookies"]
    },
    "dom-xss": {
      label: "DOM XSS",
      threat: "Client router writes untrusted URL parameter into innerHTML.",
      controls: ["encode", "csp", "cookies"]
    },
    csrf: {
      label: "Cross-Site CSRF",
      threat: "Rogue site auto-submits an authenticated POST form toward your API.",
      controls: ["cookies", "csrfToken"]
    },
    clickjack: {
      label: "Clickjacking",
      threat: "Malicious site embeds your account settings inside a hidden transparent iframe.",
      controls: ["csp", "cookies"]
    }
  };

  App.browserDefenseSim = function (o) {
    var atk = o.attack || "stored-xss";
    var gates = [];
    var blocked = false, blockedAt = null;

    if (atk === "stored-xss" || atk === "dom-xss") {
      if (o.encode) {
        blocked = true; blockedAt = "parser";
        gates.push({ id: "parser", label: "Encoding / DOM API", state: "block", note: atk === "stored-xss" ? "HTML tags escaped" : "Safe textContent" });
        gates.push({ id: "csp", label: "CSP Gate", state: "na", note: o.csp ? "CSP nonce armed" : "Backup disabled" });
        gates.push({ id: "cookie", label: "Cookie Boundary", state: "na", note: o.cookies ? "HttpOnly on" : "JS readable" });
        gates.push({ id: "server", label: "API Target", state: "na", note: "Untouched" });
      } else if (o.csp) {
        blocked = true; blockedAt = "csp";
        gates.push({ id: "parser", label: "Encoding / DOM API", state: "bypass", note: "Raw sink unescaped" });
        gates.push({ id: "csp", label: "CSP Gate", state: "block", note: "Blocked: no nonce" });
        gates.push({ id: "cookie", label: "Cookie Boundary", state: "na", note: o.cookies ? "HttpOnly on" : "Backup off" });
        gates.push({ id: "server", label: "API Target", state: "na", note: "Exfil stopped" });
      } else {
        gates.push({ id: "parser", label: "Encoding / DOM API", state: "bypass", note: "Script parsed live" });
        gates.push({ id: "csp", label: "CSP Gate", state: "bypass", note: "No strict CSP" });
        gates.push({ id: "cookie", label: "Cookie Boundary", state: o.cookies ? "contain" : "bypass", note: o.cookies ? "HttpOnly hid cookie" : "Token stolen by JS" });
        gates.push({ id: "server", label: "API Target", state: "bypass", note: "Forged API calls" });
      }
    } else if (atk === "csrf") {
      gates.push({ id: "parser", label: "Rogue Form", state: "pass", note: "Cross-site POST" });
      gates.push({ id: "csp", label: "CSP Gate", state: "na", note: "N/A (cross-site)" });
      if (o.cookies) {
        blocked = true; blockedAt = "cookie";
        gates.push({ id: "cookie", label: "Cookie Boundary", state: "block", note: "SameSite dropped it" });
        gates.push({ id: "server", label: "Server Origin / CSRF", state: "na", note: o.csrfToken ? "CSRF token armed" : "SameSite held" });
      } else if (o.csrfToken) {
        blocked = true; blockedAt = "server";
        gates.push({ id: "cookie", label: "Cookie Boundary", state: "bypass", note: "Cookie attached" });
        gates.push({ id: "server", label: "Server Origin / CSRF", state: "block", note: "403 bad Origin/CSRF" });
      } else {
        gates.push({ id: "cookie", label: "Cookie Boundary", state: "bypass", note: "Cookie auto-sent" });
        gates.push({ id: "server", label: "Server Origin / CSRF", state: "bypass", note: "Mutation ran!" });
      }
    } else {
      // clickjack
      gates.push({ id: "parser", label: "Iframe Embed", state: "pass", note: "Hidden iframe loaded" });
      if (o.csp) {
        blocked = true; blockedAt = "csp";
        gates.push({ id: "csp", label: "CSP Gate", state: "block", note: "frame-ancestors 'none'" });
      } else {
        gates.push({ id: "csp", label: "CSP Gate", state: "bypass", note: "No frame protection" });
      }
      gates.push({ id: "cookie", label: "Cookie Boundary", state: o.csp ? "na" : (o.cookies ? "contain" : "bypass"), note: o.csp ? "Frame refused by CSP" : (o.cookies ? "SameSite omitted it" : "Cookie sent in frame") });
      gates.push({ id: "server", label: "UI Action", state: blocked ? "na" : "bypass", note: blocked ? "Frame refused" : "Stealth click OK" });
    }

    var outcome = blocked
      ? "Blocked at " + gates.filter(function (g) { return g.id === blockedAt; })[0].label + "."
      : (atk.indexOf("xss") !== -1 && o.cookies)
        ? "Containment only: HttpOnly kept cookies hidden, but injected script still executes actions in the DOM — enable encoding and strict CSP."
        : (atk === "clickjack" && o.cookies)
          ? "Partial defense: SameSite stripped session cookies in the frame, but clickjacking still works without CSP frame-ancestors 'none'."
          : "Vulnerable: the attack succeeds all the way to the user's session or API.";

    return { attack: atk, blocked: blocked, blockedAt: blockedAt, gates: gates, outcome: outcome };
  };

  function browserDefenseSvg(res) {
    var Wd = 692, H = 236;
    var svg = S.el("svg", {
      viewBox: "0 0 " + Wd + " " + H,
      "class": "dd-svg",
      role: "img",
      "aria-labelledby": "bd-svg-title bd-svg-desc",
      style: "min-width:560px"
    });
    S.el("title", { id: "bd-svg-title" }, svg).textContent = "Browser attack and defense gate pipeline";
    S.el("desc", { id: "bd-svg-desc" }, svg).textContent = res.outcome;
    var defs = S.el("defs", null, svg);
    [["muted", "dd-m-muted"], ["link", "dd-m-link"], ["accent", "dd-m-accent"]].forEach(function (pair) {
      var mk = S.el("marker", { id: "bd-m-" + pair[0], viewBox: "0 0 8 6", refX: 7, refY: 3, markerWidth: 8, markerHeight: 6, orient: "auto", "class": pair[1] }, defs);
      S.el("polygon", { points: "0 0, 8 3, 0 6" }, mk);
    });
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);

    S.el("rect", { x: 144, y: 20, width: 534, height: 152, rx: 8, "class": "dd-zone dd-zone-security" }, svg);
    S.el("rect", { x: 156, y: 14, width: 148, height: 12, rx: 2, "class": "dd-zone-mask" }, svg);
    S.el("text", { x: 230, y: 23, "text-anchor": "middle", "class": "dd-zone-label" }, svg).textContent = "BROWSER DEFENSE GATES";

    var xs = [156, 286, 416, 546];
    var prevEnd = 124;
    var stopped = false;

    res.gates.forEach(function (g, i) {
      var x = xs[i], cls = stopped ? "dd-edge-async" : (g.state === "block" ? "dd-edge-link" : "dd-edge-accent");
      var mk = stopped ? "url(#bd-m-muted)" : (g.state === "block" ? "url(#bd-m-link)" : "url(#bd-m-accent)");
      S.el("path", { d: "M " + prevEnd + ",92 H " + x, "class": cls, "marker-end": mk }, svg);
      var role = g.state === "block" ? "backend" : (g.state === "bypass" ? "focal" : g.state === "contain" ? "store" : "external");
      var badge = g.state === "block" ? "BLOCKED" : g.state === "bypass" ? "BYPASSED" : g.state === "contain" ? "CONTAINED" : g.state === "pass" ? "SENT" : "STANDBY";
      var sub = g.note.length > 19 ? g.note.slice(0, 18) + "…" : g.note;
      var box = boxNode(svg, x, 60, 116, 62, role, badge, g.label.split(" / ")[0], sub);
      if (g.state === "block") {
        S.el("rect", { x: x + 70, y: 53, width: 42, height: 12, rx: 2, "class": "dd-cwv-tag" }, box);
        S.el("text", { x: x + 91, y: 62, "text-anchor": "middle", "class": "dd-cwv-txt" }, box).textContent = "STOP";
        stopped = true;
      }
      prevEnd = x + 116;
    });
    boxNode(svg, 16, 60, 108, 62, "input", "VECTOR", BROWSER_ATTACKS[res.attack].label, "attacker input");

    var ly = 192;
    S.el("line", { x1: 18, y1: ly, x2: Wd - 18, y2: ly, "class": "dd-legend-rule" }, svg);
    S.el("text", { x: 18, y: ly + 24, "class": "dd-legend-head" }, svg).textContent = "LEGEND";
    [
      { kind: "box", style: "fill:#161f3b;stroke:var(--dd-ink)", x: 76, txt: "Stopped here" },
      { kind: "box", style: "fill:var(--dd-accent-tint);stroke:var(--dd-accent)", x: 192, txt: "Missing / bypassed" },
      { kind: "box", style: "fill:rgba(238,242,252,0.06);stroke:var(--dd-muted)", x: 338, txt: "Contained" },
      { kind: "line", cls: "dd-edge-accent", x: 448, txt: "Live attack path" },
      { kind: "line", cls: "dd-edge-async", x: 576, txt: "Never reached" }
    ].forEach(function (it) {
      if (it.kind === "box") S.el("rect", { x: it.x, y: ly + 15, width: 16, height: 12, rx: 3, "class": "dd-node-box", style: it.style }, svg);
      else S.el("line", { x1: it.x, y1: ly + 21, x2: it.x + 18, y2: ly + 21, "class": it.cls }, svg);
      S.el("text", { x: it.x + 24, y: ly + 24, "class": "dd-legend-txt" }, svg).textContent = it.txt;
    });
    return svg;
  }

  W["browser-defense-sim"] = function (box) {
    var s = ws("browser-defense-sim");
    if (!s.attack) { s.attack = "stored-xss"; s.encode = true; s.csp = true; s.cookies = true; s.csrfToken = true; }
    function draw(b) {
      var res = App.browserDefenseSim(s);
      b.appendChild(seg("Frontend attack", [
        ["stored-xss", "Stored XSS"], ["dom-xss", "DOM XSS"], ["csrf", "Cross-Site CSRF"], ["clickjack", "Clickjacking"]
      ], s.attack, "bd-atk", function (v) { s.attack = v; redraw(b, draw, say); }));
      b.appendChild(h("p.muted", { style: { margin: "4px 0 6px", fontSize: "13px" } }, BROWSER_ATTACKS[s.attack].threat));
      b.appendChild(h("div.sec-toggles", null, [
        ["encode", "Contextual output encoding / safe DOM APIs"],
        ["csp", "Strict CSP header (nonce script-src + frame-ancestors 'none')"],
        ["cookies", "HttpOnly + Secure + SameSite=Lax cookies"],
        ["csrfToken", "Origin check + per-session anti-CSRF token"]
      ].filter(function (c) { return BROWSER_ATTACKS[s.attack].controls.indexOf(c[0]) !== -1; }).map(function (c) {
        return h("label.mech-check", null,
          h("input", {
            type: "checkbox", checked: s[c[0]] ? true : null, "data-focus-key": "bd:" + c[0], "data-bd-ctl": c[0],
            onchange: function (e) { s[c[0]] = e.target.checked; redraw(b, draw, say); }
          }), c[1]);
      })));
      b.appendChild(h("div.dd-fig", null, h("div.dd-svg-scroll", null, browserDefenseSvg(res))));
      b.appendChild(h("div.readout", { "data-bd": "result", "data-blocked": res.blocked ? "true" : "false" },
        h("p", null, h("strong", { "class": res.blocked ? "sec-stat-healthy" : "sec-stat-saturated" }, res.outcome))));
      b.appendChild(h("p", null, learn("csp-policy"), " · ", learn("csrf-protection"), " · ", learn("cors-sop"), " · ", learn("auth-cookies")));
    }
    function say() { return App.browserDefenseSim(s).outcome; }
    draw(box);
  };

  // =========================================================================
  // 3. Whole-System Hardening Blueprint
  // =========================================================================
  var TIERS = [
    { id: "baseline", label: "Baseline", blurb: "Essential protections every internet-facing app should ship from day one." },
    { id: "defense-in-depth", label: "Defense in depth", blurb: "Layered validation, egress containment, and blast-radius limits for growing production teams." },
    { id: "zero-trust", label: "Zero trust", blurb: "Cryptographic identity, internal mTLS, signed supply chain, and continuous runtime verification." }
  ];
  var HARDENING_LAYERS = ["Edge & DDoS", "Auth & Session", "Network & VPC", "Backend & Data", "Frontend & Browser", "Delivery & Supply Chain"];

  App.hardeningScore = function (stack, tier) {
    var order = TIERS.map(function (t) { return t.id; });
    var maxIdx = Math.max(0, order.indexOf(tier || "baseline"));
    var items = (C.hardening || []).filter(function (item) {
      return order.indexOf(item.tier) <= maxIdx;
    }).map(function (item) {
      return { item: item, status: App.readinessStatus ? App.readinessStatus(item, stack) : "manual" };
    }).filter(function (x) { return x.status !== "n/a"; });

    var counts = { pass: 0, fail: 0, manual: 0 };
    var byLayer = {};
    HARDENING_LAYERS.forEach(function (l) { byLayer[l] = { layer: l, pass: 0, fail: 0, manual: 0 }; });
    items.forEach(function (x) {
      counts[x.status]++;
      if (!byLayer[x.item.layer]) byLayer[x.item.layer] = { layer: x.item.layer, pass: 0, fail: 0, manual: 0 };
      byLayer[x.item.layer][x.status]++;
    });
    return {
      tier: tier || "baseline",
      items: items,
      counts: counts,
      layers: HARDENING_LAYERS.map(function (l) { return byLayer[l]; })
    };
  };

  function hardeningSvg(res) {
    var Wd = 676, H = 228;
    var svg = S.el("svg", {
      viewBox: "0 0 " + Wd + " " + H,
      "class": "dd-svg",
      role: "img",
      "aria-labelledby": "ha-svg-title ha-svg-desc",
      style: "min-width:560px"
    });
    S.el("title", { id: "ha-svg-title" }, svg).textContent = "Whole-system hardening posture by layer";
    S.el("desc", { id: "ha-svg-desc" }, svg).textContent = res.counts.pass + " modeled controls active, " + res.counts.fail + " exposed gaps, " + res.counts.manual + " architectural controls.";
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);

    res.layers.forEach(function (row, idx) {
      var y = 18 + idx * 28;
      var hasFail = row.fail > 0;
      S.el("text", { x: 20, y: y + 14, "class": "dd-name", style: "font-size:11px" + (hasFail ? ";fill:var(--dd-accent)" : "") }, svg).textContent = row.layer;
      var barX = 196, barW = 300;
      var total = Math.max(1, row.pass + row.fail + row.manual);
      var pw = Math.round((row.pass / total) * barW);
      var mw = Math.round((row.manual / total) * barW);
      var fw = Math.max(0, barW - pw - mw);
      var cx = barX;
      if (pw > 0) { S.el("rect", { x: cx, y: y + 4, width: pw - 2, height: 14, rx: 3, "class": "dd-pod-run" }, svg); cx += pw; }
      if (mw > 0) { S.el("rect", { x: cx, y: y + 4, width: mw - 2, height: 14, rx: 3, "class": "dd-tbar-pod" }, svg); cx += mw; }
      if (fw > 0) { S.el("rect", { x: cx, y: y + 4, width: fw, height: 14, rx: 3, "class": "dd-pod-pend" }, svg); }
      var statusTxt = hasFail ? (row.fail + " EXPOSED · " + row.pass + " active") : (row.pass ? row.pass + " active · " + row.manual + " policy" : row.manual + " policy controls");
      S.el("text", { x: Wd - 20, y: y + 14, "text-anchor": "end", "class": "dd-lbl-text" + (hasFail ? " accent" : " link") }, svg).textContent = statusTxt;
    });

    var ly = 192;
    S.el("line", { x1: 20, y1: ly, x2: Wd - 20, y2: ly, "class": "dd-legend-rule" }, svg);
    S.el("text", { x: 20, y: ly + 22, "class": "dd-legend-head" }, svg).textContent = "LEGEND";
    [
      { cls: "dd-pod-run", x: 92, txt: "Active in current stack" },
      { cls: "dd-tbar-pod", x: 266, txt: "Code / pipeline policy" },
      { cls: "dd-pod-pend", x: 444, txt: "Exposed gap (fix picks)" }
    ].forEach(function (it) {
      S.el("rect", { x: it.x, y: ly + 12, width: 14, height: 12, rx: 3, "class": it.cls }, svg);
      S.el("text", { x: it.x + 20, y: ly + 22, "class": "dd-legend-txt" }, svg).textContent = it.txt;
    });
    return svg;
  }

  App.applyHardenedDefaults = function () {
    var st = App.state.stack;
    st.toggles.waf = true;
    st.toggles.cloudfront = true;
    st.picks.idp = "cognito";
    st.picks["tls-mode"] = "tls-end-to-end";
    st.picks.ha = "ha-multi-az";
    if (st.picks.db === "aurora-postgres" && st.picks.pooling === "no-pooler") st.picks.pooling = "rds-proxy";
    if (st.picks.compute === "eks") st.picks.mesh = "mesh-istio-ambient";
    App.emit({ type: "widget" });
  };

  W["hardening-audit"] = function (box) {
    var s = ws("hardening-audit");
    if (!s.tier) s.tier = "baseline";
    function draw(b) {
      var res = App.hardeningScore(App.state.stack, s.tier);
      var tierMeta = TIERS.filter(function (t) { return t.id === s.tier; })[0];
      b.appendChild(h("div.ha-bar", null,
        seg("Hardening tier", TIERS.map(function (t) { return [t.id, t.label]; }), s.tier, "ha-tier", function (v) { s.tier = v; redraw(b, draw, say); }),
        h("button.btn.small.primary", {
          type: "button",
          "data-focus-key": "ha-apply",
          onclick: function () { App.applyHardenedDefaults(); App.announce("Applied hardened stack defaults across WAF, CloudFront, Cognito, and end-to-end TLS."); }
        }, "Apply hardened stack defaults")));
      b.appendChild(h("p.widget-intro", null, tierMeta.blurb + " Higher tiers include everything below them."));
      b.appendChild(h("div.dd-fig", null, h("div.dd-svg-scroll", null, hardeningSvg(res))));
      b.appendChild(h("div.readout", { "data-ha": "summary", "data-fails": String(res.counts.fail) },
        h("p", null,
          h("strong", null, res.items.length + " controls"), " (" + tierMeta.label + "): ",
          h("span.rd-pass", null, "✓ " + res.counts.pass + " active in your stack"), " · ",
          h("span.rd-fail", null, "✗ " + res.counts.fail + " exposed"), " · ",
          h("span.rd-manual", null, "○ " + res.counts.manual + " app/pipeline policies"))));
      res.layers.forEach(function (layerRow) {
        var list = res.items.filter(function (x) { return x.item.layer === layerRow.layer; });
        if (!list.length) return;
        b.appendChild(h("h4.rd-area", null, layerRow.layer));
        b.appendChild(h("ul.rd-list", null, list.map(function (x) {
          var mark = x.status === "pass" ? "✓" : x.status === "fail" ? "✗" : "○";
          return h("li.rd-item.rd-" + x.status, { "data-ha-item": x.item.id, "data-status": x.status },
            h("span.rd-mark", { "aria-hidden": "true" }, mark),
            h("div", null,
              h("strong", null, x.item.label),
              h("span.sr-only", null, " (" + ({ pass: "in your stack", fail: "missing from your stack", manual: "set up alongside" })[x.status] + ")"),
              x.item.tier !== s.tier ? h("span.rd-stage", null, x.item.tier) : null,
              h("span.rd-why", null, x.item.why + (x.status === "fail" ? " Exposed in current stack — click Apply hardened stack defaults or change picks on Infrastructure." : "")),
              h("span.rd-links", null, x.item.nodes.slice(0, 3).map(function (id, i) { return [i ? " · " : "", learn(id, App.nodeName(id))]; }))));
        })));
      });
    }
    function say() {
      var res = App.hardeningScore(App.state.stack, s.tier);
      return s.tier + " hardening: " + res.counts.pass + " active, " + res.counts.fail + " exposed.";
    }
    draw(box);
  };
})(window);
