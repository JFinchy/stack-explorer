/* Frontend "Connection and protocols" widgets: round trips before the first byte (DNS, TCP, TLS, QUIC, HTTP)
   and a TLS handshake step-through with failure modes. Pure model functions are exposed on App for tests. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, h = App.h, S = root.SVGH;
  var W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function ex(id) { return (C.nodes[id] && C.nodes[id].extras) || {}; }
  function learn(id, text) { return h("button.linkish", { type: "button", onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget }); } }, text || "Learn more about " + App.nodeName(id)); }
  function again(box, draw, say) {
    var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
    box.innerHTML = ""; draw(box);
    if (key) {
      var el = box.querySelector('[data-focus-key="' + key + '"]');
      if (el && el.disabled) el = box.querySelector("button[data-focus-key]:not([disabled])");   // e.g. Next at the last step
      if (el) el.focus();
    }
    if (say) App.announce(say());
  }
  function seg(label, opts, cur, key, set) {
    return h("div.rs-controls", { role: "group", "aria-label": label }, opts.map(function (o) {
      var on = cur === o[0];
      return h("button.btn.small" + (on ? ".primary" : ""), { type: "button", "aria-pressed": on ? "true" : "false", "data-focus-key": key + ":" + o[0],
        onclick: function () { set(o[0]); } }, o[1]);
    }));
  }

  // 1. Round trips before the first byte --------------------------------------------------
  var ASSETS = 18;   // files the page needs after the HTML
  /** Round trips for one page load. o = { http: "http-1-1"|"http-2"|"http-3", tls: "1.2"|"1.3", repeat, dns }.
      Returns { steps: [{ kind, label, rtt }], rtt (to first byte), assetsRtt (for ASSETS more files), tls }. Illustrative model:
      server time and bandwidth are ignored; "repeat" means a new connection to a server whose keys the browser remembers. */
  App.connectSteps = function (o) {
    var steps = [], h3 = o.http === "http-3", tls = h3 ? "1.3" : o.tls;
    if (o.dns && !o.repeat) steps.push({ kind: "dns", label: "DNS lookup", rtt: 1 });
    if (h3) steps.push({ kind: "quic", label: o.repeat ? "QUIC 0-RTT: the request rides in the first packet" : "QUIC handshake: transport + TLS 1.3 together", rtt: o.repeat ? 0 : 1 });
    else {
      steps.push({ kind: "tcp", label: "TCP handshake (SYN, SYN-ACK)", rtt: 1 });
      if (tls === "1.2") steps.push({ kind: "tls", label: o.repeat ? "TLS 1.2 resumed (session ticket)" : "TLS 1.2 handshake", rtt: o.repeat ? 1 : 2 });
      else steps.push({ kind: "tls", label: o.repeat ? "TLS 1.3 resumed (0-RTT is usually off over TCP)" : "TLS 1.3 handshake", rtt: 1 });
    }
    steps.push({ kind: "http", label: "Request → first byte of HTML", rtt: 1 });
    var total = steps.reduce(function (a, s) { return a + s.rtt; }, 0);
    var setup = h3 ? 0 : steps.filter(function (s) { return s.kind === "tcp" || s.kind === "tls"; }).reduce(function (a, s) { return a + s.rtt; }, 0);
    // HTTP/1.1: five more connections (each pays TCP + TLS in parallel), then one file per connection per round trip
    var assetsRtt = o.http === "http-1-1" ? setup + Math.ceil(ASSETS / 6) : 1;
    return { steps: steps, rtt: total, assetsRtt: assetsRtt, tls: tls };
  };

  var KIND = { dns: "DNS", tcp: "TCP", tls: "TLS", quic: "QUIC", http: "HTTP" };
  W["ttfb-handshakes"] = function (box) {
    var s = ws("ttfb-handshakes");
    if (!s.tls) { s.tls = "1.3"; s.visit = "first"; s.rtt = 100; s.dns = true; }
    var opts = C.pickers["http-version"].options;
    function calc(id) { return App.connectSteps({ http: id, tls: s.tls, repeat: s.visit === "repeat", dns: s.dns }); }
    function summary() {
      var r = opts.map(function (id) { return [id, calc(id)]; });
      var fast = r.slice().sort(function (a, b) { return a[1].rtt - b[1].rtt; })[0], slow = r.slice().sort(function (a, b) { return b[1].rtt - a[1].rtt; })[0];
      return { fast: fast, slow: slow, saved: (slow[1].rtt - fast[1].rtt) * s.rtt };
    }
    function draw(b) {
      var cur = App.state.stack.picks["http-version"];
      b.appendChild(seg("TLS version for TCP connections", [["1.3", "TLS 1.3"], ["1.2", "TLS 1.2"]], s.tls, "tt-tls", function (v) { s.tls = v; redraw(); }));
      b.appendChild(seg("Visit", [["first", "First visit"], ["repeat", "Return visit (keys remembered)"]], s.visit, "tt-visit", function (v) { s.visit = v; redraw(); }));
      b.appendChild(h("div.ft-row", null, h("label", { "for": "tt-rtt" }, "Round-trip time "),
        h("input", { type: "range", id: "tt-rtt", min: 20, max: 300, step: 10, value: s.rtt, "data-focus-key": "tt:rtt", "aria-valuetext": s.rtt + " milliseconds",
          onchange: function (e) { s.rtt = +e.target.value; redraw(); } }), h("strong", null, " " + s.rtt + " ms")));
      b.appendChild(h("label.mech-check", null, h("input", { type: "checkbox", "data-focus-key": "tt:dns", checked: s.dns ? true : null,
        onchange: function (e) { s.dns = e.target.checked; redraw(); } }), " Include the DNS lookup (skipped on a return visit: the answer is cached)"));
      var all = opts.map(function (id) { return { id: id, r: calc(id) }; });
      var maxRtt = Math.max.apply(null, all.map(function (x) { return x.r.rtt; }));
      b.appendChild(h("div.tt-rows", null, all.map(function (x) {
        var ms = x.r.rtt * s.rtt, isCur = x.id === cur;
        return h("div.tt-row" + (isCur ? ".current" : ""), { "data-tt-row": x.id, "data-rtt": x.r.rtt },
          h("div.ht-name", null, App.nodeName(x.id) + (x.id === "http-3" ? "" : " + TLS " + x.r.tls), isCur ? h("span.ht-badge", null, "your pick") : null),
          h("div.tt-bar", { role: "img", "aria-label": App.nodeName(x.id) + ": " + x.r.steps.map(function (st) { return st.label + " " + st.rtt + " round trip" + (st.rtt === 1 ? "" : "s"); }).join(", ") + ". " + ms + " ms to the first byte." },
            x.r.steps.map(function (st) {
              return st.rtt ? h("span.tt-seg.tt-" + st.kind, { style: { width: (st.rtt / maxRtt * 100) + "%" }, title: st.label }, KIND[st.kind] + (st.rtt > 1 ? " ×" + st.rtt : "")) : null;
            })),
          h("p.ht-note", null, x.r.steps.map(function (st) { return st.label + ": " + st.rtt; }).join(" · ")),
          h("p.tt-total", null, h("strong", null, ms + " ms"), " to the first byte (" + x.r.rtt + " round trip" + (x.r.rtt === 1 ? "" : "s") + "), then " +
            x.r.assetsRtt + " more round trip" + (x.r.assetsRtt === 1 ? "" : "s") + " (" + x.r.assetsRtt * s.rtt + " ms) for " + ASSETS + " more files" +
            (x.id === "http-1-1" ? ": five extra connections each pay their own handshake, then six files at a time." : ": all requested at once on one connection.")));
      })));
      b.appendChild(h("p.rs-key", { "aria-hidden": "true" }, Object.keys(KIND).map(function (k) { return h("span", null, h("i.tt-k.tt-" + k), KIND[k]); })));
      var sm = summary();
      b.appendChild(h("div.readout", { "data-tt": "result" },
        h("p", null, App.nodeName(sm.fast[0]) + " reaches the first byte ", h("strong", null, sm.saved + " ms"), " sooner than " + App.nodeName(sm.slow[0]) + " here. Every round trip costs " + s.rtt + " ms, so handshakes matter most on slow or distant networks."),
        h("p", null, s.visit === "repeat" ? "Return visits skip the certificate exchange; HTTP/3 can send the request in its very first packet (0-RTT), which is only safe for requests that can be repeated, such as GET."
          : "In practice the first-ever visit uses HTTP/2 and learns about HTTP/3 from an Alt-Svc header or HTTPS DNS record; this compares the protocols as if each were already known.")));
      b.appendChild(h("p", null, learn("tcp-udp"), " · ", learn("tls-handshake"), " · ", learn("http-3")));
    }
    function redraw() { again(box, draw, function () { var sm = summary(); return App.nodeName(sm.fast[0]) + " is " + sm.saved + " ms faster to the first byte than " + App.nodeName(sm.slow[0]) + " at " + s.rtt + " ms per round trip."; }); }
    draw(box);
  };

  // 2. TLS handshake step-through -----------------------------------------------------------
  var TLS_SHORT = [
    "TCP SYN / ACK",
    "ClientHello (SNI, ALPN)",
    "ServerHello + KeyShare",
    "Cert + Verify + Finished",
    "Verify Cert Chain",
    "Finished + GET /",
    "HTTP/2 200 (Encrypted)"
  ];
  function tlsSeqSvg(Hdata, n, f, st) {
    var Wd = 628, xc = 160, xs = 468, rowH = 44, y0 = 96;
    var failed = st.kind === "fail";
    var bodyEnd = y0 + (n - 1) * rowH + (failed ? 54 : 28);
    var legendY = bodyEnd + 16;
    var H = legendY + 44;
    var svg = S.el("svg", {
      viewBox: "0 0 " + Wd + " " + H, "class": "dd-svg", role: "img",
      "aria-labelledby": "tls-svg-title tls-svg-desc",
      style: "min-width:" + Wd + "px"
    });
    S.el("title", { id: "tls-svg-title" }, svg).textContent = "TLS 1.3 handshake sequence";
    S.el("desc", { id: "tls-svg-desc" }, svg).textContent = failed
      ? "TLS handshake failed at step " + n + ": " + st.f.error
      : "TLS handshake showing " + n + " of " + Hdata.steps.length + " messages between Browser and Server.";
    var defs = S.el("defs", null, svg);
    [["muted", "dd-m-muted"], ["link", "dd-m-link"], ["accent", "dd-m-accent"]].forEach(function (pair) {
      var mk = S.el("marker", { id: "tls-m-" + pair[0], viewBox: "0 0 8 6", refX: 7, refY: 3, markerWidth: 8, markerHeight: 6, orient: "auto", "class": pair[1] }, defs);
      S.el("polygon", { points: "0 0, 8 3, 0 6" }, mk);
    });
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);

    // Lifelines & activation bars (drawn behind messages)
    S.el("line", { x1: xc, y1: 60, x2: xc, y2: bodyEnd, "class": "dd-lifeline" }, svg);
    S.el("line", { x1: xs, y1: 60, x2: xs, y2: bodyEnd, "class": "dd-lifeline" }, svg);
    S.el("rect", { x: xc - 4, y: 80, width: 8, height: bodyEnd - 88, "class": "dd-actbar" }, svg);
    if (n >= 1) S.el("rect", { x: xs - 4, y: 88, width: 8, height: bodyEnd - 96, "class": "dd-actbar" }, svg);

    // Failure ALT / ABORT fragment frame if failed (error banner placed below arrow/loop to avoid label collision)
    if (failed) {
      var failY = y0 + (n - 1) * rowH, fy = failY - 28, fh = 70;
      S.el("rect", { x: 44, y: fy, width: Wd - 88, height: fh, rx: 4, "class": "dd-frag" }, svg);
      S.el("rect", { x: 44, y: fy, width: 64, height: 16, rx: 2, "class": "dd-frag-tab" }, svg);
      S.el("text", { x: 76, y: fy + 11, "text-anchor": "middle", "class": "dd-frag-txt" }, svg).textContent = "ABORT";
      var errShort = st.f.error.length > 42 ? st.f.error.slice(0, 41) + "…" : st.f.error;
      var errTxt = "[" + errShort + "]";
      var emw = Math.min(Wd - 112, Math.ceil((errTxt.length * 8 * 0.62 + 16) / 4) * 4);
      var midErrX = (xc + xs) / 2;
      S.el("rect", { x: Math.round(midErrX - emw / 2), y: failY + 20, width: emw, height: 15, rx: 2, "class": "dd-lbl-mask" }, svg);
      S.el("text", { x: midErrX, y: failY + 30.5, "text-anchor": "middle", "class": "dd-lbl-text accent" }, svg).textContent = errTxt;
    }

    // Actor boxes at top
    [
      { x: xc - 68, tag: "CLIENT", name: "Browser", sub: "TLS 1.3 + ALPN", role: "input" },
      { x: xs - 68, tag: "ORIGIN", name: "Server", sub: "port 443 · cert", role: failed ? "focal" : "backend" }
    ].forEach(function (a) {
      var g = S.el("g", { "class": "dd-node role-" + a.role }, svg);
      S.el("rect", { x: a.x, y: 12, width: 136, height: 48, rx: 6, "class": "dd-node-mask" }, g);
      S.el("rect", { x: a.x, y: 12, width: 136, height: 48, rx: 6, "class": "dd-node-box" }, g);
      var tw = 44;
      S.el("rect", { x: a.x + 8, y: 18, width: tw, height: 11, rx: 2, "class": "dd-tag-box" }, g);
      S.el("text", { x: a.x + 8 + tw / 2, y: 26, "text-anchor": "middle", "class": "dd-tag-text" }, g).textContent = a.tag;
      S.el("text", { x: a.x + 68, y: 40, "text-anchor": "middle", "class": "dd-name" }, g).textContent = a.name;
      S.el("text", { x: a.x + 68, y: 53, "text-anchor": "middle", "class": "dd-sub" }, g).textContent = a.sub;
    });

    // Messages
    for (var i = 0; i < n; i++) {
      var step = Hdata.steps[i], y = y0 + i * rowH;
      var isFail = f && i === f.failAt;
      var isDoneFinal = !f && i === Hdata.steps.length - 1;
      var lbl = (i + 1) + " · " + (TLS_SHORT[i] || step.msg).toUpperCase();
      var mw = Math.ceil((lbl.length * 8 * 0.62 + 12) / 4) * 4;

      if (step.local) {
        // Self-message U-loop on Browser lifeline
        var lx = xc + 4, loopW = 36;
        S.el("path", {
          d: "M " + lx + "," + (y - 8) + " H " + (lx + loopW - 6) + " Q " + (lx + loopW) + "," + (y - 8) + " " + (lx + loopW) + "," + (y - 2) +
             " V " + (y + 6) + " Q " + (lx + loopW) + "," + (y + 12) + " " + (lx + loopW - 6) + "," + (y + 12) + " H " + (lx + 2),
          "class": isFail ? "dd-edge-accent" : "dd-edge",
          "marker-end": "url(#tls-m-" + (isFail ? "accent" : "muted") + ")"
        }, svg);
        S.el("rect", { x: lx + loopW + 10, y: y - 6, width: mw, height: 14, rx: 2, "class": "dd-lbl-mask" }, svg);
        S.el("text", { x: lx + loopW + 10 + mw / 2, y: y + 4, "text-anchor": "middle", "class": "dd-lbl-text" + (isFail ? " accent" : "") }, svg).textContent = lbl;
        if (isFail) {
          S.el("text", { x: xc - 16, y: y + 5, "text-anchor": "middle", "class": "dd-lbl-text accent", style: "font-size:13px" }, svg).textContent = "✗";
        }
      } else {
        var toServer = step.from === "client";
        var x1 = toServer ? xc + 4 : xs - 4;
        var x2 = toServer ? xs - 6 : xc + 6;
        var cls = isFail ? "dd-edge-accent" : isDoneFinal ? "dd-edge-accent" : toServer ? "dd-edge-link" : "dd-edge-async";
        var mkId = isFail || isDoneFinal ? "accent" : toServer ? "link" : "muted";
        S.el("line", { x1: x1, y1: y, x2: x2, y2: y, "class": cls, "marker-end": "url(#tls-m-" + mkId + ")" }, svg);
        var midX = (xc + xs) / 2;
        S.el("rect", { x: Math.round(midX - mw / 2), y: y - 22, width: mw, height: 14, rx: 2, "class": "dd-lbl-mask" }, svg);
        S.el("text", { x: midX, y: y - 12, "text-anchor": "middle", "class": "dd-lbl-text" + (isFail || isDoneFinal ? " accent" : toServer ? " link" : "") }, svg).textContent = lbl;
        if (isFail) {
          S.el("text", { x: (toServer ? xs + 16 : xc - 16), y: y + 4, "text-anchor": "middle", "class": "dd-lbl-text accent", style: "font-size:13px" }, svg).textContent = "✗";
        }
      }
    }

    // Legend strip
    S.el("line", { x1: 24, y1: legendY, x2: Wd - 24, y2: legendY, "class": "dd-legend-rule" }, svg);
    S.el("text", { x: 24, y: legendY + 22, "class": "dd-legend-head" }, svg).textContent = "LEGEND";
    [
      { cls: "dd-edge-link", x: 96, txt: "Client → Server" },
      { cls: "dd-edge-async", x: 248, txt: "Server return" },
      { cls: "dd-edge-accent", x: 400, txt: failed ? "Failure / abort" : "Encrypted app data" }
    ].forEach(function (it) {
      S.el("line", { x1: it.x, y1: legendY + 19, x2: it.x + 20, y2: legendY + 19, "class": it.cls }, svg);
      S.el("text", { x: it.x + 26, y: legendY + 22, "class": "dd-legend-txt" }, svg).textContent = it.txt;
    });
    return h("div.dd-fig", null, h("div.dd-svg-scroll", null, svg));
  }
  W["tls-steps"] = function (box) {
    var H = ex("tls-handshake").handshake; if (!H) return;
    var s = ws("tls-steps"); if (s.shown == null) { s.shown = 1; s.fail = "none"; }
    function failure() { return H.failures.filter(function (f) { return f.id === s.fail; })[0] || null; }
    function limit() { var f = failure(); return f ? f.failAt + 1 : H.steps.length; }
    function state() {
      var f = failure(), n = Math.min(s.shown, limit());
      if (f && n === f.failAt + 1) return { kind: "fail", f: f };
      if (!f && n === H.steps.length) return { kind: "done" };
      return { kind: "going", n: n };
    }
    function say() {
      var st = state(), n = Math.min(s.shown, limit()), step = H.steps[n - 1];
      if (st.kind === "fail") return "Handshake failed at " + step.msg + ": " + st.f.error;
      return "Step " + n + " of " + H.steps.length + ": " + step.msg + ". " + step.detail;
    }
    function draw(b) {
      var f = failure(), n = Math.min(s.shown, limit()), st = state();
      b.appendChild(h("div.ft-row", null, h("label", { "for": "tls-break" }, "Break it "),
        h("select", { id: "tls-break", "data-focus-key": "tls:break", onchange: function (e) { s.fail = e.target.value; s.shown = Math.min(s.shown, limit()); redraw(); } },
          [h("option", { value: "none", selected: s.fail === "none" ? true : null }, "Nothing: a healthy site")].concat(H.failures.map(function (x) {
            return h("option", { value: x.id, selected: x.id === s.fail ? true : null }, x.label);
          })))));
      b.appendChild(h("div.widget-controls", null,
        h("button.btn.small", { type: "button", "data-focus-key": "tls:back", disabled: n <= 1 ? true : null, onclick: function () { s.shown = Math.max(1, n - 1); redraw(); } }, "← Back"),
        h("button.btn.small.primary", { type: "button", "data-focus-key": "tls:next", disabled: n >= limit() ? true : null, onclick: function () { s.shown = n + 1; redraw(); } }, "Next step →"),
        h("button.btn.small", { type: "button", "data-focus-key": "tls:all", disabled: n >= limit() ? true : null, onclick: function () { s.shown = limit(); redraw(); } }, "Show all"),
        h("button.btn.small", { type: "button", "data-focus-key": "tls:restart", onclick: function () { s.shown = 1; redraw(); } }, "Restart")));
      b.appendChild(tlsSeqSvg(H, n, f, st));
      b.appendChild(h("ol.tls-seq", { "data-tls": "steps" }, H.steps.slice(0, n).map(function (x, i) {
        var failed = f && i === f.failAt;
        var dir = x.local ? "in the browser" : x.from === "client" ? "browser → server" : "server → browser";
        return h("li.tls-step.tls-" + (x.local ? "local" : x.from) + (failed ? ".tls-failed" : ""), { "data-step": i },
          h("span.tls-dir", null, dir),
          h("strong", null, (failed ? "✗ " : "") + x.msg),
          h("span.tls-detail", null, x.detail));
      })));
      var res = h("div.readout", { "data-tls": "result" });
      if (st.kind === "fail") {
        res.className += " tls-error";
        res.appendChild(h("p", null, h("strong", null, st.f.error)));
        res.appendChild(h("p", null, st.f.detail));
        res.appendChild(h("p", null, "No HTTP status code: the request was never sent, so your server logs show nothing and the visitor sees a browser error page."));
        res.appendChild(h("p", null, h("strong", null, "Fix: "), st.f.fix));
      } else if (st.kind === "done") {
        res.appendChild(h("p", null, "Handshake complete: one round trip of TLS after TCP, the padlock appears, and HTTP/2 (agreed through ALPN) carries the request."));
      } else {
        res.appendChild(h("p", null, "Step " + n + " of " + H.steps.length + (f ? ". This one will fail; keep going to see where." : ".")));
      }
      b.appendChild(res);
      b.appendChild(h("p", null, learn("tls-handshake"), " · ", learn("tls-certificates")));
    }
    function redraw() { again(box, draw, say); }
    draw(box);
  };
})(window);
