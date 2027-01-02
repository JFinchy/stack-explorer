/* In-page behaviour suite for Stack Explorer. Injected by tests/run-browser.mjs via `agent-browser eval`.
   Usage inside the page: await window.__runSuite(["infra", "sd", ...]) -> { passed, failed: [{ name, error }] } */
(function () {
  "use strict";
  var C = window.CATALOG, SE = window.SE, App = window.App;
  var tests = [];
  function T(group, name, fn) { tests.push({ group: group, name: group + ": " + name, fn: fn }); }
  function ok(c, msg) { if (!c) throw new Error(msg || "assertion failed"); }
  function eq(a, b, msg) { if (a !== b) throw new Error((msg || "expected equal") + " — got " + JSON.stringify(a) + ", want " + JSON.stringify(b)); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function raf() { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); }
  function infra() { return App.views.infra; }
  function reset() {
    if (App.Modal.isOpen()) App.Modal.close();
    $$("dialog[open]").forEach(function (d) { d.close(); });
    var d = SE.defaultStack(C);
    App.state.stack.picks = d.picks; App.state.stack.toggles = d.toggles;
    App.state.cloud = "aws"; App.state.scenario = "miss"; App.state.scenarios = {}; App.state.follow = false; App.loadNotice = null; App.state.motion = true; App.state.widget = {}; App.state.throughput = {};
    $$("#cloud-toggle button").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-cloud") === "aws" ? "true" : "false"); });
    if (App.state.tab !== "infra") App.switchTab("infra");
    infra().pause();
    App.emit({ type: "reset" });
  }
  function chip(id) { return $('#panel-infra [data-node="' + id + '"].chip, #panel-infra [data-node="' + id + '"].wall') || $('#panel-infra .rail [data-node="' + id + '"]'); }
  function names(hops) { return SE.flatHops(hops).map(function (h) { return h.node; }); }
  function announced() { return $("#announcer").textContent; }

  /** Play one cycle fast and record flow events. */
  function playRecorded(view, scale) {
    var events = [];
    var orig = view.cfg.onFlowEvent;
    view.cfg.onFlowEvent = function (t, d) { events.push({ t: t, d: d }); };
    window.Flow.timeScale = scale || 40;
    view.pause();
    return view.flow.play().then(function () {
      window.Flow.timeScale = 1; view.cfg.onFlowEvent = orig; return events;
    }, function (e) { window.Flow.timeScale = 1; view.cfg.onFlowEvent = orig; throw e; });
  }

  // ======================= INFRA =======================
  ["client-mobile", "client-spa", "client-partner"].forEach(function (cl) {
    T("route", "request lights every stop and returns on its own lane from " + cl, function () {
      reset(); App.setPick("client", cl, { silent: true });
      var v = infra(), plan = v.plan;
      eq(plan.origin, cl, "origin");
      var fwd = names(plan.forward);
      ["shield", "waf", "cloudfront", "igw", "nacl-public", "sg-lb", "alb", "nacl-private", "sg-app", "bff", "ecs-fargate", "sg-data", "elasticache-valkey", "rds-proxy", "aurora-postgres"].forEach(function (id) { ok(fwd.indexOf(id) !== -1, "forward missing " + id); });
      return playRecorded(v).then(function (ev) {
        var fwdHits = ev.filter(function (e) { return e.t === "hop" && e.d.phase === "forward"; }).map(function (e) { return e.d.node; });
        var reps = plan.segments.filter(function (sg) { return sg.type === "request"; })[0].repeat || 1;
        eq(fwdHits.length, fwd.length * reps, "forward hops × " + reps + " repeats (short polling)");
        eq(fwdHits.slice(0, fwd.length).join(">"), fwd.join(">"), "forward pulse order");
        var retHits = ev.filter(function (e) { return e.t === "hop" && e.d.phase === "return"; }).map(function (e) { return e.d.node; });
        var skipped = ev.filter(function (e) { return e.t === "hop" && e.d.phase === "return-skip"; }).map(function (e) { return e.d.node; });
        ok(skipped.indexOf("shield") !== -1 && skipped.indexOf("waf") !== -1, "return skips Shield and WAF: " + skipped);
        ok(retHits.indexOf("shield") === -1 && retHits.indexOf("waf") === -1, "Shield/WAF not lit on return");
        ok(retHits.indexOf("nacl-private") !== -1 && retHits.indexOf("sg-app") !== -1, "walls evaluated on return");
        ok(ev.some(function (e) { return e.t === "dns"; }), "DNS loop ran before the first request");
        var resp = $$('#panel-infra .lane[data-route="response"]');
        var req = $$('#panel-infra .lane[data-route="request"]');
        ok(resp.length > 0 && req.length > 0, "request and response lanes drawn");
      });
    });
  });

  T("route", "return lane is offset 14 px right of the request lane", function () {
    reset();
    var v = infra();
    var req = v.flow.routes.filter(function (r) { return r.tag === "request"; })[0];
    var ret = v.flow.routes.filter(function (r) { return r.tag === "response"; })[0];
    var legReq = req.legs.filter(function (l) { return l.from === "igw" && l.to === "nacl-public"; })[0];
    var legRet = ret.legs.filter(function (l) { return l.from === "nacl-public" && l.to === "igw"; })[0];
    ok(legReq && legRet, "legs exist");
    var a = legReq.path.getPointAtLength(legReq.len / 2), b = legRet.path.getPointAtLength(legRet.len / 2);
    ok(Math.abs((b.x - a.x) - 14) < 0.6, "offset is " + (b.x - a.x));
  });

  T("route", "egress labels: NACL stateless, security group stateful", function () {
    reset();
    var nacl = chip("nacl-private").querySelector(".wall-return"), sg = chip("sg-app").querySelector(".wall-return");
    ok(nacl && /egress rules checked \(stateless\)/.test(nacl.textContent), "NACL label");
    ok(sg && /reply allowed \(stateful\)/.test(sg.textContent), "SG label");
    var ret = $$('#sr-route-infra [data-sr="return"] li').map(function (li) { return li.textContent; }).join("\n");
    ok(/AWS Shield.*skipped on the way back/.test(ret) && /WAF.*skipped on the way back/.test(ret), "SR return list marks Shield/WAF skipped");
    ok(/egress rules checked \(stateless\)/.test(ret) && /reply allowed \(stateful\)/.test(ret), "SR return list has egress labels");
  });

  T("pills", "status pills on the edges match each hop", function () {
    reset();
    function pills(id) { var cell = chip(id).closest(".spine"); return $$(".pill .code", cell).map(function (p) { return p.textContent; }).join(","); }
    eq(pills("waf"), "403,429", "WAF");
    eq(pills("cloudfront"), "200,304,502,504", "CloudFront");
    eq(pills("alb"), "502,503,504", "ALB");
    ok(/500/.test(pills("ecs-fargate")) && /503/.test(pills("ecs-fargate")), "compute 500/503");
    ok(/401/.test(pills("bff")), "401 at the auth-checking middle layer");
    App.setPick("lb", "api-gateway", { silent: true });
    ok(/401/.test(pills("api-gateway")) && /429/.test(pills("api-gateway")), "API Gateway 401/429");
    App.setPick("lb", "nlb", { silent: true });
    eq(pills("nlb"), "TCP", "NLB has no HTTP status");
    ok($$("#panel-infra .pill.ok").length > 0 && $$("#panel-infra .pill.err").length > 0, "both colours present");
  });

  T("turnaround", "CloudFront hit, app cache hit and WAF block turn the request around", function () {
    reset();
    var v = infra();
    App.state.scenario = "edge-hit"; App.emit({ type: "scenario" });
    eq(v.plan.turnaround.at, "cloudfront");
    return playRecorded(v).then(function (ev) {
      ok(ev.some(function (e) { return e.t === "turnaround" && /200/.test(e.d.status); }), "edge-hit turnaround event");
      ok(!ev.some(function (e) { return e.t === "hop" && e.d.node === "alb"; }), "never reaches the ALB");
      App.state.scenario = "waf-block"; App.emit({ type: "scenario" });
      eq(v.plan.turnaround.at, "waf");
      ok(/^403/.test(v.plan.turnaround.status), "403");
      App.state.scenario = "app-hit"; App.emit({ type: "scenario" });
      eq(v.plan.turnaround.at, "elasticache-valkey");
    });
  });

  T("dns", "DNS loop before the first request, cached within TTL, again after 15 s", function () {
    reset();
    var v = infra();
    v.flow.dnsAt = {}; v.flow.tokenDone = {};
    return playRecorded(v).then(function (ev1) {
      var d = ev1.filter(function (e) { return e.t === "dns"; })[0];
      ok(d && d.d.entry.node === "cloudfront", "first answer is CloudFront");
      ok(ev1.indexOf(d) < ev1.findIndex(function (e) { return e.t === "hop" && e.d.phase === "forward" && e.d.node === "shield"; }), "DNS before the request");
      return playRecorded(v);
    }).then(function (ev2) {
      ok(!ev2.some(function (e) { return e.t === "dns"; }) && ev2.some(function (e) { return e.t === "dns-cached"; }), "second request uses cached answer");
      v.flow.dnsAt[v.plan.origin] = Date.now() - 16000;
      return playRecorded(v);
    }).then(function (ev3) {
      ok(ev3.some(function (e) { return e.t === "dns"; }), "DNS again after the TTL");
      App.setToggle("cloudfront", false, { silent: true });
      eq(v.plan.entry.node, "alb", "answer is the load balancer when CloudFront is off");
      ok(/Application Load Balancer/.test(v.plan.segments[0].label), "label names the load balancer");
      ok(/Route 53/.test($('#sr-route-infra [data-sr="dns"]').textContent), "sr DNS sentence");
    });
  });

  T("trace", "hover/focus highlights exactly the routes that touch a component", function () {
    reset();
    var v = infra();
    function tagsLit() { var s = {}; $$('#panel-infra .lane.traced').forEach(function (p) { s[p.getAttribute("data-route")] = true; }); return Object.keys(s).sort().join(","); }
    chip("client-spa").dispatchEvent(new MouseEvent("mouseenter"));
    eq(tagsLit(), "dns,request,response,token", "client: four lines");
    chip("client-spa").dispatchEvent(new MouseEvent("mouseleave"));
    eq($$('#panel-infra .lane.traced').length, 0, "cleared on leave");
    chip("shield").focus();
    eq(tagsLit(), "request", "Shield: request lane only, no return lane");
    chip("shield").blur();
    chip("ecs-fargate").dispatchEvent(new MouseEvent("mouseenter"));
    eq(tagsLit(), "event,request,response", "compute: request, response, async events");
    chip("ecs-fargate").dispatchEvent(new MouseEvent("mouseleave"));
    chip("route53").dispatchEvent(new MouseEvent("mouseenter"));
    eq(tagsLit(), "dns", "Route 53: DNS only");
    ok($("#stage-infra").classList.contains("tracing"), "others dimmed");
    chip("route53").dispatchEvent(new MouseEvent("mouseleave"));
  });

  ["waf", "cloudfront"].forEach(function (t) {
    T("optional", t + " switch reroutes and updates rules, summary and announcement", function () {
      reset();
      var sw = $('#panel-infra [data-focus-key="switch:' + t + '"]');
      ok(sw && sw.getAttribute("role") === "switch" && sw.getAttribute("aria-checked") === "true", "switch on");
      sw.click();
      var v = infra();
      ok(names(v.plan.forward).indexOf(t) === -1, "removed from route");
      ok(chip(t).classList.contains("is-off"), "dashed/struck chip");
      eq($('#panel-infra [data-focus-key="switch:' + t + '"]').getAttribute("aria-checked"), "false", "switch off");
      eq(document.activeElement && document.activeElement.getAttribute("data-focus-key"), "switch:" + t, "focus kept on switch");
      ok($('#panel-infra [data-rule="' + (t === "waf" ? "waf-off" : "cloudfront-off") + '"]'), "rule shown");
      eq($('#stack-summary [data-toggle="' + t + '"]').textContent, "off", "summary");
      return wait(120).then(function () { ok(new RegExp((t === "waf" ? "WAF" : "CloudFront") + " off").test(announced()), "announced: " + announced()); });
    });
  });

  T("modal", "every component, wall, pattern and building block opens all seven sections", function () {
    reset();
    var bad = [];
    Object.keys(C.nodes).forEach(function (id) {
      App.Modal.open(id, { opener: document.body });
      var secs = $$("#modal [data-section]");
      if (secs.length !== 7) bad.push(id + " has " + secs.length + " sections");
      secs.forEach(function (s, i) {
        if (s.getAttribute("data-section") !== String(i + 1)) bad.push(id + " section order");
        var txt = s.textContent.replace(/^\d\.\s*[^\n]*?(?=\S)/, "");
        if (s.textContent.trim().length < 30) bad.push(id + " section " + (i + 1) + " is thin");
      });
      App.Modal.close();
    });
    ok(!bad.length, bad.slice(0, 8).join("; "));
  });

  T("modal", "focus returns to the opener; re-rendered opener falls back by focus key, then chip", function () {
    reset();
    var c = chip("alb");
    c.focus(); c.click();
    ok(App.Modal.isOpen(), "open");
    App.Modal.close();
    eq(document.activeElement, chip("alb"), "back on the chip");
    // re-render while open: use "Use this in my stack" from the learn link
    var link = $('#panel-infra [data-focus-key="learn:lb"]');
    link.focus(); link.click();
    $('#modal [data-connect="nlb"]') ? $('#modal [data-connect="nlb"]').click() : App.Modal.open("nlb");
    var use = $('#modal [data-focus-key="use-in-stack"]');
    ok(use, "Not in your stack notice for NLB");
    ok(/Not in your stack right now/.test($("#modal").textContent), "notice text");
    use.click();
    eq(App.state.stack.picks.lb, "nlb", "picked NLB");
    ok(!link.isConnected, "opener was re-rendered");
    App.Modal.close();
    eq(document.activeElement && document.activeElement.getAttribute("data-focus-key"), "learn:lb", "focus by focus key");
    // opener without a key that disappears -> chip fallback
    var tmp = document.createElement("button"); document.body.appendChild(tmp); tmp.focus();
    App.Modal.open("igw", { opener: tmp }); tmp.remove(); App.Modal.close();
    eq(document.activeElement, chip("igw"), "chip fallback");
    // node with no chip -> owning picker
    var tmp2 = document.createElement("button"); document.body.appendChild(tmp2);
    App.Modal.open("ha-single-az", { opener: tmp2 }); tmp2.remove(); App.Modal.close();
    ok(document.activeElement && document.activeElement.closest('[data-picker="ha"]'), "picker fallback");
    // nothing at all -> band heading
    var tmp3 = document.createElement("button"); document.body.appendChild(tmp3);
    App.Modal.open("user-token-auth", { opener: tmp3 }); tmp3.remove(); App.Modal.close();
    eq(document.activeElement && document.activeElement.id, "band-title-auth", "band heading fallback");
  });

  T("modal", "Back walks connect-link history; backdrop closes only for a press that started on it; non-applicable explains", function () {
    reset();
    App.Modal.open("alb", { opener: chip("alb") });
    $('#modal [data-connect="cloudfront"]').click();
    ok(/CloudFront/.test($("#modal-title").textContent), "navigated");
    $("#modal-back").click();
    ok(/Application Load Balancer/.test($("#modal-title").textContent), "back to ALB");
    var dlg = $("#modal");
    $(".modal-body", dlg).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    dlg.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    ok(dlg.open, "drag that started inside does not close");
    dlg.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    dlg.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    ok(!dlg.open, "backdrop press closes");
    App.Modal.open("eks-ingress-controller", { opener: document.body });
    ok(/applies when Compute is Amazon EKS/i.test($("#modal").textContent) || /applies when Compute is .*EKS/.test($("#modal").textContent), "explains which pick applies");
    App.Modal.close();
    App.setPick("compute", "lambda", { silent: true });
    App.Modal.open("nacl-private", { opener: document.body });
    ok(/Skipped on the current route/.test($("#modal").textContent), "skip explanation");
    App.Modal.close();
  });

  T("pickers", "every picker cycles with arrows and dots and updates diagram, rules and summary", function () {
    reset();
    var bad = [];
    Object.keys(C.pickers).forEach(function (pid) {
      var p = C.pickers[pid];
      if (p.tab !== "infra" || p.display !== "cards") return;
      if (!SE.pickerVisible(C, pid, App.state.stack)) Object.keys(p.showWhen || {}).forEach(function (k) { if (C.pickers[k]) App.setPick(k, p.showWhen[k][0], { silent: true }); });
      var before = App.state.stack.picks[pid];
      var next = $('#panel-infra [data-focus-key="arrow:' + pid + ':next"]');
      if (!next) { bad.push(pid + ": no next arrow"); return; }
      next.click();
      var after = App.state.stack.picks[pid];
      if (after === before) bad.push(pid + ": next did nothing");
      var dot = $('#panel-infra [data-picker="' + pid + '"] [aria-checked="true"]');
      if (!dot || dot.getAttribute("data-focus-key") !== "dot:" + pid + ":" + after) bad.push(pid + ": dot not updated");
      var dd = $('#stack-summary [data-pick="' + pid + '"]');
      if (!dd || dd.textContent !== App.nodeName(after)) bad.push(pid + ": summary not updated");
      $('#panel-infra [data-focus-key="arrow:' + pid + ':prev"]').click();
      if (App.state.stack.picks[pid] !== before) bad.push(pid + ": prev did not return");
      // dots
      var lastDot = $$('#panel-infra [data-picker="' + pid + '"] .dot').pop();
      lastDot.click();
      if (App.state.stack.picks[pid] !== p.options[p.options.length - 1]) bad.push(pid + ": dot click");
    });
    // diagram follows the pick
    App.setPick("compute", "lambda", { silent: true });
    if (!chip("lambda")) bad.push("lambda chip not drawn");
    if (chip("nacl-private") && !chip("nacl-private").classList.contains("skipped")) bad.push("private NACL not marked skipped for Lambda");
    App.setPick("lb", "nlb", { silent: true });
    if (!$('#panel-infra [data-rule="nlb-lambda"]')) bad.push("rule nlb-lambda missing");
    ok(!bad.length, bad.join("; "));
  });

  T("pickers", "arrow keys move focus to the newly selected dot and announce", function () {
    reset();
    var dot = $('#panel-infra [data-focus-key="dot:lb:alb"]');
    dot.focus();
    dot.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    eq(App.state.stack.picks.lb, "nlb");
    eq(document.activeElement && document.activeElement.getAttribute("data-focus-key"), "dot:lb:nlb", "focus on new dot");
    return wait(120).then(function () { ok(/Load balancer \/ API entry set to Network Load Balancer/.test(announced()), "announced: " + announced()); });
  });

  T("realtime", "real-time picker changes the main animation", function () {
    reset();
    var v = infra();
    eq(v.plan.segments.filter(function (s) { return s.type === "request"; })[0].repeat, 3, "short polling repeats");
    App.setPick("realtime", "rt-long-polling", { silent: true });
    var rq = v.plan.segments.filter(function (s) { return s.type === "request"; })[0];
    ok(rq.holdAt === "works" && rq.repeat === 2, "long polling holds then re-opens");
    App.setPick("realtime", "rt-websocket", { silent: true });
    ok(v.plan.segments.some(function (s) { return s.kind === "connection" && s.direction === "both"; }), "websocket both ways");
    ok($$('#panel-infra .lane.k-connection').length > 0, "connection lane drawn");
    App.setPick("realtime", "rt-sse", { silent: true });
    ok(v.plan.segments.some(function (s) { return s.kind === "connection" && s.direction === "down"; }), "sse down only");
    return playRecorded(v, 60).then(function (ev) { ok(ev.some(function (e) { return e.t === "done"; }), "plays to the end"); });
  });

  T("widgets", "DataLoader switch collapses duplicate calls into one batched call", function () {
    reset();
    var w = $('#panel-infra [data-widget="dataloader"]');
    ok(/2/.test($(".readout .big", w).textContent), "on: 2 calls");
    $('[data-focus-key="switch:dataloader-widget"]', w).click();
    w = $('#panel-infra [data-widget="dataloader"]');
    eq($(".readout .big", w).textContent, String(C.nodes.dataloader.extras.demo.withoutCalls.length), "off: N+1 calls");
    ok(/per request/i.test(w.textContent) && /not shared/i.test(w.textContent), "per-request cache stated");
  });

  T("widgets", "infra widgets render and react", function () {
    reset();
    var P = $("#panel-infra");
    eq($$('[data-widget="cidr-grid"] svg rect', P).length, 256, "CIDR grid 256 blocks");
    ok($$('[data-widget="realtime-timeline"] .rt-msg', P).length >= 2, "timeline messages");
    ok(/fake-signature/.test($('[data-widget="jwt-anatomy"]', P).textContent), "JWT parts");
    $('[data-focus-key="az-fail"]', P).click();
    ok(/AZ a is down/.test($('#panel-infra [data-widget="subnets-az"]').textContent), "AZ failure");
    var slider = $("#throughput-slider");
    slider.value = 10; slider.dispatchEvent(new Event("input")); slider.dispatchEvent(new Event("change"));
    ok(/2,000 req\/s/.test($("#throughput-readout").textContent), "throughput formula: " + $("#throughput-readout").textContent);
    ok(/2,000 requests\/s/.test($('#stack-summary [data-summary="throughput"]').textContent), "summary throughput");
    $('[data-focus-key="cache-read"]').click();
    ok(/MISS/.test($('#panel-infra [data-widget="cache-aside"]').textContent) && /SET/.test($('#panel-infra [data-widget="cache-aside"]').textContent), "miss then set");
    $('[data-focus-key="cache-read"]').click();
    ok(/HIT/.test($('#panel-infra [data-widget="cache-aside"]').textContent), "hit");
    var q = App.state.stack.picks.queue;
    eq($$('#panel-infra [data-widget="dlq-retries"] ol li').length, C.nodes[q].extras.retry.maxAttempts + 1, "DLQ steps");
    ["aurora-postgres", "dynamodb", "documentdb"].forEach(function (db) {
      App.setPick("db", db, { silent: true });
      ["ha-single-az", "ha-multi-az", "ha-multi-region"].forEach(function (ha) {
        App.setPick("ha", ha, { silent: true });
        var el = $('#panel-infra [data-widget="ha"] [data-ha-text]');
        eq(el.getAttribute("data-ha-text"), db + ":" + ha, "HA widget follows engine");
        eq(el.textContent, C.nodes[db].extras.ha[ha], "HA text matches " + db + "/" + ha);
      });
    });
  });

  T("cloud", "cloud toggle swaps every Infra component to its GCP equivalent", function () {
    reset();
    $('#cloud-toggle [data-cloud="gcp"]').click();
    var bad = [];
    $$("#panel-infra [data-node].chip").forEach(function (c) {
      var n = C.nodes[c.getAttribute("data-node")];
      if (n.layer === "clients") return;   // devices keep their names; the GCP note is in the modal
      var full = $(".chip-name .full", c).textContent;
      if (full !== n.gcp.name.replace(/\s*\(.*\)\s*$/, "")) bad.push(n.id);
    });
    $$("#panel-infra .wall").forEach(function (w) { var n = C.nodes[w.getAttribute("data-node")]; if ($(".wall-name", w).textContent !== n.gcp.name.replace(/\s*\(.*\)\s*$/, "")) bad.push(n.id); });
    ok(!bad.length, "not swapped: " + bad.join(", "));
    ok($$("#panel-infra .gcp-notes dd").length > 10, "GCP notes listed");
    App.Modal.open("alb", { opener: document.body });
    ok(/Cloud Load Balancing/.test($("#modal-title").textContent), "modal title in GCP");
    App.Modal.close();
    $('#cloud-toggle [data-cloud="aws"]').click();
  });

  T("spec", "Export spec produces valid JSON describing the current selection", function () {
    reset();
    App.setPick("compute", "eks", { silent: true });
    App.setToggle("waf", false, { silent: true });
    $("#export-spec").click();
    var spec = JSON.parse($("#spec-json").textContent);
    eq(spec.schema, "stack-explorer/spec@1");
    eq(spec.picks.compute.value, "eks");
    eq(spec.toggles.waf, false);
    ok(spec.rules.some(function (r) { return r.id === "waf-off"; }), "rules included");
    ok(Object.keys(spec.picks).length === Object.keys(C.pickers).length, "every picker");
    $("#spec-dialog").close();
  });

  T("motion", "Motion off draws static arrows; widgets render complete", function () {
    reset();
    $("#motion-toggle").click();
    ok(!App.state.motion, "motion off");
    var lanes = $$('#panel-infra .lane[data-route="request"], #panel-infra .lane[data-route="response"], #panel-infra .lane[data-route="dns"]');
    ok(lanes.length > 5 && lanes.every(function (l) { return /url\(#arrow-/.test(l.getAttribute("marker-end") || ""); }), "static arrows on forward, return and DNS");
    ok($("#stage-infra").classList.contains("flow-static"), "static class");
    var pb = $('[data-focus-key="play:infra"]');
    ok(pb && !pb.disabled && /Turn motion on/.test(pb.textContent), "play button offers to turn motion on");
    ok($$('#panel-infra [data-widget="realtime-timeline"] .rt-msg').every(function (g) { return g.getAttribute("opacity") === "1"; }), "timeline complete without motion");
    ok($$('#panel-infra [data-widget="dataloader"] ol li').every(function (li) { return li.style.opacity === "1"; }), "dataloader complete");
    $("#motion-toggle").click();
    ok(App.state.motion, "motion back on");
    infra().pause();
  });

  T("index", "concept index searches, filters by tab, counts and jumps to the modal", function () {
    reset();
    $("#index-open").click();
    var count = function () { return parseInt($("#index-count").textContent, 10); };
    var infraCount = Object.keys(C.nodes).filter(function (id) { return C.nodes[id].tab === "infra"; }).length;
    eq(count(), infraCount, "current tab count");
    $('#index-dialog [data-scope="all"]').click();
    eq(count(), Object.keys(C.nodes).length, "all tabs");
    var s = $("#index-search"); s.value = "load balancer"; s.dispatchEvent(new Event("input"));
    ok(count() >= 2 && count() < 20, "search narrows: " + count());
    $("#index-list button").click();
    ok(App.Modal.isOpen(), "jumped to modal");
    App.Modal.close();
    s.value = "";
  });

  T("sr", "screen-reader route lists", function () {
    reset();
    ok($$('#sr-route-infra [data-sr="forward"] li').length === names(infra().plan.forward).length, "forward list");
    ok($$('#sr-route-infra [data-sr="return"] li').length > 5, "return list");
    ok(/429/.test($('#sr-route-infra [data-sr="forward"]').textContent), "status codes in SR list");
  });

  // ======================= SYSTEM DESIGN =======================
  T("sd", "every question has seven sections and Load this stack applies it", function () {
    reset();
    App.switchTab("system-design");
    var bad = [];
    Object.keys(C.questions).forEach(function (qid) {
      var card = $('#panel-system-design [data-question="' + qid + '"]');
      if (!card) { bad.push(qid + " card missing"); return; }
      if ($$('[data-qsec]:not([data-qsec="arch"])', card).length !== 7) bad.push(qid + " sections");
      if (!$('[data-qsec="arch"] .sd-diag', card)) bad.push(qid + " architecture diagram");
      if (!/Illustrative/.test(card.textContent)) bad.push(qid + " not labelled illustrative");
    });
    Object.keys(C.questions).forEach(function (qid) {
      App.switchTab("system-design");
      $('#panel-system-design [data-load="' + qid + '"]').click();
      var q = C.questions[qid];
      if (App.state.tab !== "infra") bad.push(qid + ": did not switch tab");
      Object.keys(q.stack.picks).forEach(function (p) { if (App.state.stack.picks[p] !== q.stack.picks[p]) bad.push(qid + ": " + p); });
      (q.stack.off || []).forEach(function (t) { if (SE.isOn(C, App.state.stack, t)) bad.push(qid + ": " + t + " should be off"); });
      if ($('#stack-summary [data-pick="compute"]').textContent !== App.nodeName(q.stack.picks.compute)) bad.push(qid + ": summary");
    });
    ok(!bad.length, bad.slice(0, 6).join("; "));
    eq(location.hash, "#infrastructure", "on the Infrastructure tab");
    return wait(120).then(function () { ok(/Loaded the stack for/.test(announced()), "announced"); });
  });

  T("sd", "system design widgets work", function () {
    reset();
    App.switchTab("system-design");
    var P = $("#panel-system-design");
    $('[data-focus-key="ring-add"]', P).click();
    var r = $('#panel-system-design [data-ring="result"]').textContent;
    var m = /(\d+) \/ 24 keys moved.*?(\d+) \/ 24/.exec(r);
    ok(m && +m[1] < +m[2], "consistent hashing moves fewer keys than modulo: " + r);
    var res5 = App.tokenBucket(5, 2, [0, 0, 0, 0, 0, 0, 0, 0]);
    eq(res5.filter(function (x) { return !x.ok; }).length, 3, "burst of 8 against bucket 5 → 3 × 429");
    ok(/429/.test($('#panel-system-design [data-tb="result"]').textContent), "token bucket readout");
    var tb = $("#tb-burst"); tb.value = 10; tb.dispatchEvent(new Event("change"));
    ok(/10 × 429|[0-9]+ × 429/.test($('#panel-system-design [data-tb="result"]').textContent), "slider recomputes");
    $('#panel-system-design [data-focus-key="fo-celeb"]').click();
    ok(/10,000,000/.test($('#panel-system-design [data-fo="result"]').textContent), "celebrity fan-out cost");
    $('#panel-system-design [data-focus-key="idem-without"]').click();
    ok(/2 charges/.test($('#panel-system-design [data-idem="result"]').textContent), "two charges without key");
    $('#panel-system-design [data-focus-key="idem-with"]').click();
    ok(/1 charge/.test($('#panel-system-design [data-idem="result"]').textContent), "one charge with key");
    App.switchTab("infra");
  });

  T("links", "deep links open a widget or question and keep their address", function () {
    reset(); App.switchTab("start");
    function go(hash) { location.hash = hash; return wait(150); }
    var W = '#panel-frontend details.widget[data-widget="crp-simulator"]';
    App.state.widget["open:crp-simulator"] = false; // closed earlier by the reader
    return go("#frontend/widget:crp-simulator").then(function () {
      eq(App.state.tab, "frontend", "tab");
      ok($(W).open, "widget opened");
      eq(location.hash, "#frontend/widget:crp-simulator", "address kept");
      ok($(W).contains(document.activeElement), "focus on the widget");
      var top = $(W).getBoundingClientRect().top;
      ok(top >= 0 && top < innerHeight / 2, "scrolled into view: " + top);
      App.switchTab("frontend");
      eq(location.hash, "#frontend", "choosing the tab clears the target");
      return go("#system-design/question:url-shortener");
    }).then(function () {
      eq(App.state.tab, "system-design", "question tab");
      ok($("#q-url-shortener").open, "question opened");
      eq(location.hash, "#system-design/question:url-shortener", "question address kept");
      $("#q-url-shortener").open = false;
      return go("#frontend/widget:nope");
    }).then(function () {
      eq(App.state.tab, "frontend", "unknown widget opens its tab");
      eq(location.hash, "#frontend", "and drops the bad target");
      return go("#delivery/widget:crp-simulator");
    }).then(function () {
      eq(App.state.tab, "delivery", "a widget from another tab isn't opened");
      return go("#frontend/widget:constructor");
    }).then(function () {
      eq(App.state.tab, "frontend", "built-in property names aren't widgets");
      return go("#nonsense/widget:crp-simulator");
    }).then(function () {
      eq(App.state.tab, "start", "unknown tab opens Start");
      eq(location.hash, "", "landing address");
      App.switchTab("infra");
    });
  });

  // ======================= FRONTEND =======================
  function fe() { return App.views.frontend; }
  function feChip(id) { return $('#panel-frontend [data-node="' + id + '"]'); }
  function persona(id) { $('#panel-frontend [data-focus-key="seg:persona:' + id + '"]').click(); }
  function feReset() { reset(); App.switchTab("frontend"); fe().pause(); }

  T("frontend", "persona switching changes the route and the turnaround", function () {
    feReset();
    eq(fe().plan.flowId, "fe-human");
    var human = names(fe().plan.forward).join(">");
    eq(human, "persona-human>fe-waf>edge-middleware>fe-cdn>security-headers>render-ssr", "human route");
    ok(!fe().plan.turnaround, "human: no turnaround");
    persona("persona-ddos-bot");
    eq(fe().plan.flowId, "fe-ddos-bot");
    ok(fe().plan.turnaround && fe().plan.turnaround.at === "fe-waf" && /^429/.test(fe().plan.turnaround.status), "DDoS: 429 at the WAF");
    ok(!fe().plan.segments.some(function (sg) { return sg.kind === "render"; }), "DDoS: nothing renders");
    var sel = $("#scenario-frontend"); sel.value = "waf-block"; sel.dispatchEvent(new Event("change"));
    ok(/^403/.test(fe().plan.turnaround.status), "DDoS: 403 scenario");
    eq(App.state.scenario, "miss", "Infrastructure scenario untouched");
    persona("persona-seo-bot");
    var all = fe().plan.segments.map(function (sg) { return names(sg.hops); }).reduce(function (a, b) { return a.concat(b); }, []);
    ok(["robots-txt", "sitemap-xml", "opengraph", "json-ld"].every(function (n) { return all.indexOf(n) !== -1; }), "SEO bot: discovery files and metadata");
    persona("persona-ai-agent");
    all = fe().plan.segments.map(function (sg) { return names(sg.hops); }).reduce(function (a, b) { return a.concat(b); }, []);
    ok(["llms-txt", "accessibility-tree", "webmcp"].every(function (n) { return all.indexOf(n) !== -1; }), "AI agent: llms.txt, accessibility tree, WebMCP");
    ok(feChip("persona-ai-agent").classList.contains("selected-client"), "selected persona highlighted");
    ok(/AI agent/.test($("[data-persona-note]").textContent), "persona note updates");
  });

  T("frontend", "DOM and CSSOM animate in parallel and converge at the render tree", function () {
    feReset();
    var v = fe(), t = {};
    v.flow.tokenDone = {}; v.flow.dnsAt = {};
    var orig = v.cfg.onFlowEvent;
    v.cfg.onFlowEvent = function (type, d) { if (type === "hop" && t[d.node] == null) t[d.node] = performance.now(); };
    window.Flow.timeScale = 30;
    return v.flow.play().then(function () {
      window.Flow.timeScale = 1; v.cfg.onFlowEvent = orig;
      ["html-doc", "css-doc", "dom-tree", "cssom", "render-tree"].forEach(function (n) { ok(t[n] != null, n + " lit"); });
      ok(Math.abs(t["html-doc"] - t["css-doc"]) < 60, "HTML and CSS lanes start together (" + Math.round(Math.abs(t["html-doc"] - t["css-doc"])) + " ms apart)");
      ok(t["css-doc"] < t["dom-tree"] && t["html-doc"] < t["cssom"], "the two lanes overlap in time");
      ok(t["render-tree"] >= t["dom-tree"] && t["render-tree"] >= t["cssom"], "render tree waits for both");
      ok(t.bundler != null && t.bundler < t["fe-waf"], "build runs before the first visit");
    }, function (e) { window.Flow.timeScale = 1; v.cfg.onFlowEvent = orig; throw e; });
  });

  T("frontend", "rendering picker changes hydration; CSR warns the SEO bot", function () {
    feReset();
    App.setPick("render", "render-csr", { silent: true });
    ok(names(fe().plan.segments.filter(function (sg) { return sg.id === "render"; })[0].hops).indexOf("hydration") === -1, "CSR: no hydration hop");
    persona("persona-seo-bot");
    ok($('#panel-frontend [data-rule="csr-seo"]'), "csr-seo warning shown");
    App.setPick("render", "render-islands", { silent: true });
    persona("persona-human");
    ok(/islands hydrate/.test(fe().plan.segments.filter(function (sg) { return sg.id === "render"; })[0].hops.filter(function (x) { return x.node === "hydration"; })[0].label), "islands hydration label");
  });

  T("frontend", "frontend widgets react", function () {
    feReset();
    var P = $("#panel-frontend");
    ok($$('[data-widget="hydration-timeline"] .ht-row', P).length >= 3, "timeline rows");
    ok(/Islands/.test($('#panel-frontend [data-ht="result"]').textContent), "islands usable first");
    $('#panel-frontend [data-focus-key="ht:render-ssg-isr"]').click();
    ok($('#panel-frontend [data-ht="render-ssg-isr"]'), "compare toggle adds a row");
    eq($$('#panel-frontend [data-cwv][data-grade="good"]').length, 3, "baseline all good");
    $('#panel-frontend [data-crp="heavy-hydration"]').click();
    eq($('#panel-frontend [data-cwv="inp"]').getAttribute("data-grade"), "needs-improvement", "heavy hydration hurts INP");
    ok($('#panel-frontend [data-stage="hydration"]').classList.contains("stalled"), "pipeline stalls at hydration");
    $('#panel-frontend [data-crp="render-blocking-js"]').click();
    $('#panel-frontend [data-crp="unoptimized-images"]').click();
    eq($('#panel-frontend [data-cwv="lcp"]').getAttribute("data-grade"), "poor", "all three: LCP poor");
    eq($('#panel-frontend [data-cwv="cls"]').getAttribute("data-grade"), "needs-improvement", "images shift layout");
    eq($$('#panel-frontend .storage-matrix tbody tr').length, 5, "storage matrix has 5 options");
    $('#panel-frontend [data-storage="storage-cookies"] th button').click();
    eq(App.state.stack.picks.storage, "storage-cookies", "matrix click picks storage");
    ok($('#panel-frontend [data-rule="storage-cookies-size"]'), "cookie size note");
  });

  T("frontend", "Jump to Infrastructure switches tab to the middle layer; modal uses the browser-standard section", function () {
    feReset();
    App.Modal.open("hydration", { opener: document.body });
    ok(/Ecosystem \/ browser standard/.test($('#modal [data-section="7"]').textContent), "section 7 title");
    App.Modal.close();
    ok($("#cloud-toggle").hidden, "cloud toggle hidden on Frontend");
    $('#panel-frontend [data-focus-key="jump:fe-bridge"]').click();
    eq(App.state.tab, "infra", "switched to infra");
    eq(document.activeElement && document.activeElement.id, "band-title-middle", "focus on the middle layer heading");
  });

  T("frontend", "every once-per-visitor trip plays (robots.txt AND sitemap for the SEO bot)", function () {
    feReset(); persona("persona-seo-bot");
    var v = fe(), lit = {};
    v.flow.tokenDone = {}; v.flow.dnsAt = {};
    var orig = v.cfg.onFlowEvent;
    v.cfg.onFlowEvent = function () {};
    var origHit = v.flow.hit;
    v.flow.hit = function (id, run) { lit[id] = true; return origHit.call(this, id, run); };
    // let the ResizeObserver re-layout (persona note changed height) settle before playing
    return wait(400).then(function () { v.pause(); window.Flow.timeScale = 30; return v.flow.play(); }).then(function () {
      window.Flow.timeScale = 1; v.cfg.onFlowEvent = orig; v.flow.hit = origHit;
      ok(lit["robots-txt"] && lit["sitemap-xml"], "both discovery files fetched: " + Object.keys(lit).join(","));
      ok(lit["json-ld"] && lit["opengraph"], "metadata read");
    }, function (e) { window.Flow.timeScale = 1; v.cfg.onFlowEvent = orig; v.flow.hit = origHit; throw e; });
  });

  T("frontend", "screen-reader route covers build, side trips and the parallel rendering pipeline", function () {
    feReset();
    var sr = $("#sr-route-frontend");
    ok(/Bundler/.test($('[data-sr="step-build"]', sr).textContent), "build steps listed");
    ok(/www\.example\.com/.test($('[data-sr="dns"]', sr).textContent) && !/Route 53/.test($('[data-sr="dns"]', sr).textContent), "DNS sentence uses the frontend host and resolver");
    ok(/WAF/.test($('[data-sr="forward"]', sr).textContent), "edge route is the request list");
    ok(/In parallel: .*DOM tree.*CSSOM/.test($('[data-sr="step-render"]', sr).textContent), "render pipeline says DOM and CSSOM run in parallel");
    persona("persona-seo-bot");
    ok(/robots\.txt/.test($("#sr-route-frontend").textContent) && /sitemap/i.test($("#sr-route-frontend").textContent), "SEO side trips listed");
  });

  T("frontend", "storage matrix keeps focus on the picked name", function () {
    feReset();
    var b = $('#panel-frontend [data-storage="storage-local"] th button'); b.focus(); b.click();
    eq(document.activeElement && document.activeElement.getAttribute("data-focus-key"), "sm:storage-local", "focus stays on the button");
    eq(document.activeElement.getAttribute("aria-pressed"), "true", "pressed state");
  });

  T("frontend", "motion off: visible step list, static labels do not overlap", function () {
    feReset(); persona("persona-ddos-bot");
    if (App.state.motion) $("#motion-toggle").click();
    return wait(200).then(function () {
      var det = $("#panel-frontend details.route-list");
      ok(det && det.open && /429/.test(det.textContent), "visible route list with the turnaround");
      var ls = $$("#panel-frontend .flow-label").map(function (l) { return l.getBoundingClientRect(); });
      ok(ls.length >= 2, "static labels drawn");
      var bad = 0;
      for (var i = 0; i < ls.length; i++) for (var j = i + 1; j < ls.length; j++) {
        var a = ls[i], c = ls[j];
        if (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) bad++;
      }
      eq(bad, 0, "no overlapping static labels");
      $("#motion-toggle").click(); fe().pause();
    });
  });

  // ======================= DELIVERY =======================
  function dl() { return App.views.delivery; }
  function dlReset() { reset(); App.switchTab("delivery"); dl().pause(); }
  function scenario(id) { var sel = $("#scenario-delivery"); sel.value = id; sel.dispatchEvent(new Event("change", { bubbles: true })); }

  T("delivery", "change picker sets the origin; strategy pickers swap the stops", function () {
    dlReset();
    eq(dl().plan.flowId, "delivery");
    eq(dl().plan.origin, "change-feature", "origin");
    var fwd = names(dl().plan.forward);
    ["local-checks", "pull-request", "ci-lint", "ci-security", "ci-build", "ver-changesets", "deploy-canary", "env-production", "flag-rollout"].forEach(function (id) { ok(fwd.indexOf(id) !== -1, "forward missing " + id); });
    App.setPick("change", "change-deps", { silent: true });
    fwd = names(dl().plan.forward);
    ok(fwd.indexOf("local-checks") === -1, "bot updates skip pre-commit hooks");
    ok(fwd.indexOf("flag-rollout") === -1, "dependency updates are not behind a flag");
    App.setPick("deploy-strategy", "deploy-bluegreen", { silent: true });
    App.setPick("git-strategy", "git-trunk", { silent: true });
    fwd = names(dl().plan.forward);
    ok(fwd.indexOf("deploy-bluegreen") !== -1 && fwd.indexOf("git-trunk") !== -1, "picked strategies on the route");
    ok($('#panel-delivery [data-rule="bluegreen-db"]'), "blue/green database note shown");
    ok($("#cloud-toggle").hidden, "cloud toggle hidden on Delivery");
  });

  T("delivery", "parallel CI jobs pulse together and converge at the build", function () {
    dlReset();
    return playRecorded(dl()).then(function (ev) {
      var hits = ev.filter(function (e) { return e.t === "hop" && e.d.phase === "forward"; }).map(function (e) { return e.d.node; });
      var lint = hits.indexOf("ci-lint"), sec = hits.indexOf("ci-security"), test = hits.indexOf("ci-test"), build = hits.indexOf("ci-build");
      ok(lint !== -1 && sec !== -1 && test !== -1 && build !== -1, "all CI jobs lit: " + hits.join(">"));
      ok(sec < test, "security scan starts before the tests finish (parallel lanes)");
      ok(build > test && build > hits.indexOf("ci-secrets"), "build waits for both lanes");
    });
  });

  [["review-changes", "pull-request", /^✗ .*changes requested/], ["ci-fail", "ci-test", /^✗ .*fail/], ["deploy-rollback", "deploy-canary", /^✗ .*rollback/], ["kill-switch", "flag-rollout", /^✓ kill switch/]].forEach(function (c) {
    T("delivery", "scenario " + c[0] + " turns back at " + c[1], function () {
      dlReset(); scenario(c[0]);
      var ta = dl().plan.turnaround;
      ok(ta && ta.at === c[1], "turnaround at " + (ta && ta.at));
      ok(c[2].test(ta.status), "status: " + ta.status);
      ok(names(dl().plan.forward).indexOf("env-production") === -1 || c[0] === "kill-switch", "a stopped change does not reach production");
      return wait(120).then(function () { ok(/Scenario:/.test(announced()), "scenario announced: " + announced()); });
    });
  });

  T("delivery", "legend has no wall entry and uses check pills", function () {
    dlReset();
    var lg = $("#panel-delivery details.legend").textContent;
    ok(!/wall/i.test(lg), "no wall in the Delivery legend");
    ok(/Check pills/.test(lg) && /✓ pass/.test(lg), "check pills explained");
  });

  T("delivery", "delivery widgets react", function () {
    dlReset();
    var P = $("#panel-delivery");
    eq($$("[data-git]", P).length, 3, "three commit graphs");
    ok($('[data-git="git-github-flow"]', P).classList.contains("current"), "current pick highlighted");
    App.pendingFocus = null;
    $('[data-focus-key="git-use:git-trunk"]', P).click();
    eq(App.state.stack.picks["git-strategy"], "git-trunk", "Use this picks trunk");
    // changesets: c1 minor + c2 patch selected by default
    var next = function (pkg) { var tr = $('#panel-delivery tr[data-pkg="' + pkg + '"]'); return tr && tr.getAttribute("data-next"); };
    eq(next("@acme/checkout"), "2.4.0", "minor bump");
    $('#panel-delivery [data-cs="c3"]').click();
    eq(next("@acme/checkout"), "2.4.0", "patch + minor is still one minor");
    var csWhy = $('#panel-delivery [data-cs="why"]').textContent, csMd = $("#panel-delivery .cs-md").textContent;
    ok(/@acme\/checkout has a minor and a patch: that makes one minor release, 2\.3\.0 → 2\.4\.0/.test(csWhy), "explanation built from the selection: " + csWhy);
    ok(/## @acme\/checkout@2\.4\.0\n\n### Minor Changes\n\n- Add saved cards\n\n### Patch Changes\n\n- Round tax to two decimals/.test(csMd), "changelog groups notes by bump: " + csMd);
    $('#panel-delivery [data-cs="c4"]').click();
    eq(next("@acme/api-client"), "1.0.0", "major bump from 0.9.4");
    // rollout
    var bad = $('#panel-delivery [data-focus-key="rs:bad"]'); bad.focus(); bad.click();
    ok(/limits the damage/.test($('#panel-delivery [data-rollout="result"]').textContent), "bad version readout");
    ok(/Canary/.test($('#panel-delivery [data-rollout="result"]').textContent), "canary exposes the fewest");
    eq(document.activeElement.getAttribute("data-focus-key"), "rs:bad", "focus kept on the toggle");
    var bars = $$('#panel-delivery [data-rollout="deploy-rolling"] [data-bar]');
    ok(bars.length && bars.every(function (b) { return b.getAttribute("data-bar") === "bad"; }), "every bar still serving the bad version is red, rollback included");
    // flags
    var res = function () { return $('#panel-delivery [data-ft="result"]').textContent; };
    var before = +res().match(/^(\d+)/)[1];
    var slider = $("#ft-pct"); slider.value = 50; slider.dispatchEvent(new Event("input", { bubbles: true }));
    var after = +res().match(/^(\d+)/)[1];
    ok(after > before, "raising the percentage adds users: " + before + " → " + after);
    $('#panel-delivery [data-focus-key="ft:kill"]').click();
    ok(/^0 of/.test(res()), "kill switch: nobody");
    return wait(120).then(function () {
      ok(/Kill switch on: nobody sees the new checkout/.test(announced()), "kill switch announced: " + announced());
      $('#panel-delivery [data-focus-key="ft:kill"]').click();
    });
  });

  T("delivery", "a failing test inside the parallel jobs: route list says where it stopped", function () {
    dlReset(); scenario("ci-fail");
    var fwd = SE.srText(C, dl().plan).forward.join(" | ");
    ok(/In parallel: .*Unit and integration tests.*The change is stopped inside these parallel jobs/.test(fwd), "stop explained: " + fwd);
    ok(!/lanes meet/.test(fwd), "no 'lanes meet' sentence when the route stops inside them");
    eq(dl().plan.ret[0].node, "pull-request", "feedback returns from the pull request");
  });

  T("delivery", "motion off: visible step list includes the parallel CI jobs", function () {
    dlReset();
    if (App.state.motion) $("#motion-toggle").click();
    return wait(200).then(function () {
      var det = $("#panel-delivery details.route-list");
      ok(det && det.open, "visible route list");
      ok(/In parallel/.test(det.textContent) && /Secret scanning/.test(det.textContent), "parallel CI jobs listed");
      $("#motion-toggle").click(); dl().pause();
    });
  });

  // ======================= SYSTEM DESIGN DIAGRAMS + AUDIO =======================
  T("sd-diagram", "every question has a stepped architecture diagram with a text list", function () {
    reset(); App.switchTab("system-design");
    $("#q-url-shortener").open = true;
    eq($$("#panel-system-design .sd-diag").length, Object.keys(C.questions).length, "one diagram per question");
    var d = $('#panel-system-design [data-diagram="q-url-shortener"]');
    eq($$(".sd-steps li", d).length, C.diagrams["q-url-shortener"].flows[0].steps.length, "step list length");
    $('[data-focus-key="diag-next:q-url-shortener"]', d).click();
    ok(/Step 2 of/.test($(".sd-step-count", d).textContent), "next advances");
    eq($$(".sd-edge.cur", d).length, 1, "one edge lit");
    eq($$(".sd-node.lit", d).length, 2, "both ends of the step lit");
    eq(document.activeElement.getAttribute("data-focus-key"), "diag-next:q-url-shortener", "focus stays on Next");
    $('[data-focus-key="diag-flow:q-url-shortener:follow"]', d).click();
    ok(/Step 1 of 6/.test($(".sd-step-count", d).textContent), "switching flow resets to step 1");
    return wait(120).then(function () { ok(/Follow a short link/.test(announced()), "flow announced: " + announced()); $("#q-url-shortener").open = false; });
  });

  T("sd-diagram", "focus survives the last step, Play turns into Stop, Play is hidden with motion off", function () {
    reset(); App.switchTab("system-design");
    var card = $("#q-chat"); card.open = true;
    var d = $('[data-diagram="q-chat"]', card), next = $('[data-focus-key="diag-next:q-chat"]', d);
    next.focus();
    for (var i = 0; i < 10; i++) { next = $('[data-focus-key="diag-next:q-chat"]', d); if (!next.disabled) next.click(); }
    ok(/Step 7 of 7/.test($(".sd-step-count", d).textContent), "reached the last step");
    eq(document.activeElement.getAttribute("data-focus-key"), "diag-prev:q-chat", "focus moved to Previous when Next became disabled");
    var play = $('[data-focus-key="diag-play:q-chat"]', d); play.focus(); play.click();
    eq(play.getAttribute("aria-pressed"), "true", "Play pressed");
    ok(/Stop/.test(play.textContent), "Play became Stop");
    return wait(150).then(function () {
      ok(/Step 1 of 7/.test(announced()), "playing announces each step: " + announced());
      eq(document.activeElement, play, "focus stays on Stop while playing");
      play.click();
      ok(/Play all/.test(play.textContent) && play.getAttribute("aria-pressed") === "false", "Stop returns to Play");
      if (App.state.motion) $("#motion-toggle").click();
      return wait(150);
    }).then(function () {
      ok(!$('#panel-system-design [data-focus-key="diag-play:q-chat"]'), "no Play button with motion off");
      ok($('#panel-system-design [data-focus-key="diag-next:q-chat"]'), "stepping still available");
      $("#motion-toggle").click(); $("#q-chat").open = false;
    });
  });

  T("sd-diagram", "Listen buttons exist for every tab, band and question", function () {
    reset();
    var ids = {};
    C.tabs.map(function (t) { return t.id; }).forEach(function (t) { App.switchTab(t); $$("#panel-" + t + " [data-audio]").forEach(function (b) { ids[b.getAttribute("data-audio")] = true; }); });
    eq(Object.keys(ids).length, 95, "95 distinct audio ids (Start here adds 8, Computers 7, Containers 7, AI and LLMs 15, Security secrets 1; the Kubernetes band shows only with EKS; Security adds tab + blocks + 8 scenarios)");
    ok(ids["tab-delivery"] && ids["infra-clients"] && ids["infra-private-access"] && ids["fe-connection"] && ids["sd-payments"] && ids["fe-rendering"] && ids["dl-ci"], "sample ids present");
    ok(ids["tab-security"] && ids["sec-sec-blocks"] && ids["sec-xss"] && ids["sec-ssrf-imds"] && ids["sec-supply-chain"], "security ids present");
    ok(!ids["infra-realtime"], "real-time shares the Clients audio");
  });

  // ======================= MECHANISMS (System design) =======================
  function sdW(attr) { var r = $('#panel-system-design [' + attr + ']'); return r && r.closest(".sd-widgets > *"); }
  function press(key) { var b = $('#panel-system-design [data-focus-key="' + key + '"]'); ok(b, "control " + key); b.focus(); b.click(); return b; }
  function slide(id, v) { var e = $("#" + id); e.value = v; e.dispatchEvent(new Event("change")); }

  T("mech", "every system design widget renders, and circuit breaker is listed as a building block", function () {
    reset(); App.switchTab("system-design");
    var defs = Object.keys(C.widgets).filter(function (w) { return C.widgets[w].tab === "system-design"; });
    eq($$("#panel-system-design .sd-widgets > *").length, defs.length, "one card per system-design widget");
    ok(defs.length >= 11, "11+ widgets");
    var grid = $("#panel-system-design").textContent;
    ["Circuit breaker", "Bulkhead", "Bloom filter", "Event sourcing", "Change data capture", "Distributed locks"].forEach(function (n) { ok(grid.indexOf(n) !== -1, n + " shown"); });
    App.switchTab("infra");
  });

  T("mech", "consistency vs availability: partition makes CP refuse and AP go stale", function () {
    reset(); App.switchTab("system-design");
    var o = App.capOutcome({ w: 2, r: 2, part: true });
    ok(o.write.ok && !o.read.ok, "quorum: east writes, west read refused");
    o = App.capOutcome({ w: 1, r: 1, part: true });
    ok(o.write.ok && o.read.ok && o.read.stale, "W1 R1: both answer, read stale");
    o = App.capOutcome({ w: 2, r: 2, part: false });
    ok(o.read.value === 2 && !o.read.stale && o.overlap, "no partition, quorum reads latest");
    press("cap-preset:q");
    var cb = $('#panel-system-design [data-cap="part"]'); cb.checked = true; cb.dispatchEvent(new Event("change"));
    ok(/503/.test($('#panel-system-design [data-cap="read"]').textContent), "read 503 under partition");
    ok(/CP/.test($('#panel-system-design [data-cap="verdict"]').textContent), "CP verdict");
    press("cap-preset:ap");
    ok(/stale/.test($('#panel-system-design [data-cap="read"]').textContent) && /AP/.test($('#panel-system-design [data-cap="verdict"]').textContent), "AP verdict");
    eq(document.activeElement && document.activeElement.getAttribute("data-focus-key"), "cap-preset:ap", "focus kept after redraw");
    App.switchTab("infra");
  });

  T("mech", "circuit breaker fails fast; retries with jitter beat synchronised retries", function () {
    reset(); App.switchTab("system-design");
    var off = App.breakerSim({ on: false, threshold: 50 }), on = App.breakerSim({ on: true, threshold: 50 });
    ok(on.waited < off.waited && on.fast > 0 && off.fast === 0, "breaker reduces time waiting: " + on.waited + " vs " + off.waited);
    ok(on.firstOk != null && on.firstOk >= 26, "half-open detects recovery");
    press("cb:off");
    ok(/36 s/.test($('#panel-system-design [data-cb="result"]').textContent), "no breaker waits 36 s");
    var im = App.retrySim("immediate"), bo = App.retrySim("backoff"), ji = App.retrySim("jitter");
    ok(ji.peak < im.peak && ji.doneAt != null && (im.doneAt == null || ji.doneAt < im.doneAt), "jitter peak and finish beat immediate");
    ok(bo.left > 0, "synchronised backoff never recovers in the window");
    ok(ji.total < im.total, "jitter sends fewer requests");
    press("rj:jitter");
    ok(/All 1,000 clients are served/.test($('#panel-system-design [data-rj="result"]').textContent), "jitter readout");
    App.switchTab("infra");
  });

  T("mech", "Kafka: idle consumers past partition count, keys remap when partitions grow", function () {
    reset(); App.switchTab("system-design");
    eq(App.kafkaAssign(6, 8).idle, 2, "8 consumers on 6 partitions → 2 idle");
    eq(App.kafkaPartition("user-1", 6), App.kafkaPartition("user-1", 6), "stable partition per key");
    slide("kp-c", 8);
    ok(/2 consumers sit idle/.test($('#panel-system-design [data-kp="result"]').textContent), "idle readout");
    var box = sdW('data-kp="result"'); var more = $('[data-focus-key="kp:more"]', box); more.checked = true; more.dispatchEvent(new Event("change"));
    ok($('#panel-system-design [data-kp="moved"]') && $$('#panel-system-design [data-partition]').length === 8, "8 partitions and moved keys reported");
    App.switchTab("infra");
  });

  T("mech", "Bloom filter: no false negatives, false positives explained", function () {
    reset(); App.switchTab("system-design");
    ["alice", "bob", "carol", "dave"].forEach(function (w) { App.bloomBits(w).forEach(function (b) { ok(b >= 0 && b < 32, "bit in range"); }); });
    press("bf:try:bob");
    ok(/really was added/.test($('#panel-system-design [data-bf="verdict"]').textContent), "added name: probably yes");
    press("bf:try:erin");
    ok(/definitely not|false positive/.test($('#panel-system-design [data-bf="verdict"]').textContent), "erin verdict");
    press("bf:more");
    var fpBtn = $$('#panel-system-design [data-focus-key^="bf:try:"]').filter(function (b) { return ["erin", "bob"].indexOf(b.textContent) === -1; })[0];
    ok(fpBtn, "a false-positive example is offered once the filter fills up");
    fpBtn.click();
    ok(/false positive/.test($('#panel-system-design [data-bf="verdict"]').textContent), "false positive verdict");
    ok(App.bloomFpRate(14) > App.bloomFpRate(4), "rate rises as it fills");
    App.switchTab("infra");
  });

  T("mech", "leader election needs a majority; backpressure bounds waiting", function () {
    reset(); App.switchTab("system-design");
    var st = App.raftStep({ down: [], split: false, leader: 1, term: 1 }, "none");
    st = App.raftStep(st, "split");
    ok(st.canWrite && st.leader >= 3 && st.stale === 1, "majority side elects, old leader cut off");
    st = App.raftStep(App.raftStep(App.raftStep({ down: [], split: false, leader: 1, term: 1 }, "stop-follower"), "stop-follower"), "stop-follower");
    ok(!st.canWrite && st.leader === null, "2 of 5 cannot elect");
    press("le:stop-leader");
    ok(/Term 2/.test($('#panel-system-design [data-le="result"]').textContent), "new term after leader stops");
    var u = App.backpressureSim({ prod: 150, cons: 100, bounded: false }), b = App.backpressureSim({ prod: 150, cons: 100, bounded: true });
    ok(u.depth === 3000 && b.depth === 500 && b.shed === 2500, "unbounded grows, bounded sheds");
    press("bp:bounded");
    ok(/429/.test($('#panel-system-design [data-bp="result"]').textContent), "bounded readout mentions 429");
    App.switchTab("infra");
  });

  // ======================= PRIVATE ACCESS, IP VERSIONS, KAFKA =======================
  T("access", "IP picker: dual-stack shows the egress-only gateway and its rule; IPv6 counts are exact", function () {
    reset();
    ok(!chip("egress-only-igw") || !chip("egress-only-igw").offsetParent, "egress-only hidden for IPv4 only");
    App.setPick("ip-version", "ip-dual-stack");
    ok(chip("egress-only-igw") && chip("egress-only-igw").offsetParent, "egress-only gateway shown");
    ok(/IPv6 twin/.test($("#panel-infra").textContent), "dual-stack rule shown");
    eq(App.ipBlock(6, 64).count, "18,446,744,073,709,551,616", "2^64");
    eq(App.ipBlock(4, 24).usableAws, "251", "/24 minus 5 reserved");
    var b = $('#panel-infra [data-focus-key="ip:6"]'); b.focus(); b.click();
    ok(/2001:db8/.test($('#panel-infra [data-ip="result"]').closest("details, .widget, section").textContent), "IPv6 example address");
    eq(document.activeElement.getAttribute("data-focus-key"), "ip:6", "focus kept");
  });

  T("access", "private access band: VPN, Direct Connect, zero trust (Zscaler et al.), firewalls; NetworkPolicy only with EKS", function () {
    reset();
    ["site-to-site-vpn", "direct-connect", "client-vpn", "sse-ztna", "transit-gateway", "privatelink", "bastion-ssm", "network-firewall", "gwlb-ngfw", "dns-firewall"].forEach(function (id) { ok(chip(id) && chip(id).offsetParent, id + " visible"); });
    ok(/Zscaler/.test(chip("sse-ztna").textContent), "Zscaler named on the chip");
    ok(!chip("k8s-network-policy") || !chip("k8s-network-policy").offsetParent, "NetworkPolicy hidden without EKS");
    App.setPick("compute", "eks");
    ok(chip("k8s-network-policy") && chip("k8s-network-policy").offsetParent, "NetworkPolicy shown with EKS");
    var z = C.nodes["sse-ztna"].config.value;
    ["Zscaler", "Netskope", "Cloudflare", "Prisma Access"].forEach(function (v) { ok(z.indexOf(v) !== -1, v + " listed"); });
  });

  T("access", "firewall and prod-access widgets react", function () {
    reset();
    var sel = $("#fw-threat"); sel.value = "exfil"; sel.dispatchEvent(new Event("change"));
    var res = $('#panel-infra [data-fw="result"]').textContent;
    ok(/Network Firewall/.test(res) && /DNS Firewall/.test(res), "exfiltration stopped by Network Firewall and DNS Firewall: " + res);
    eq($('#panel-infra tr[data-fw="sg-app"] td[data-verdict]').getAttribute("data-verdict"), "no", "security group cannot");
    sel = $("#fw-threat"); sel.value = "lateral"; sel.dispatchEvent(new Event("change"));
    ok(/NetworkPolicy/.test($('#panel-infra [data-fw="result"]').textContent), "lateral movement → NetworkPolicy");
    var b = $('#panel-infra [data-focus-key="pa:ssm"]'); b.focus(); b.click();
    ok(/None/.test($('#panel-infra [data-pa="result"]').textContent) && /recommended/.test($('#panel-infra [data-pa="result"]').textContent), "Session Manager: no open ports, recommended");
    b = $('#panel-infra [data-focus-key="pa:bastion"]'); b.click();
    ok(/22/.test($('#panel-infra [data-pa="result"]').textContent), "bastion opens 22");
  });

  T("access", "Kafka (MSK) is a messaging option with its own DLQ wording and rule", function () {
    reset();
    App.setPick("queue", "msk");
    ok(chip("msk") && chip("msk").offsetParent, "MSK in the async band");
    ok(/partitions up front/.test($("#panel-infra").textContent), "MSK rule shown");
    ok(/dead-letter topic/.test(JSON.stringify(C.flows)), "DLQ segment has a Kafka dead-letter topic variant");
  });

  // ======================= CONNECTION AND PROTOCOLS =======================
  function feq(sel) { return $("#panel-frontend " + sel); }
  function fePress(key) { var b = feq('[data-focus-key="' + key + '"]'); ok(b, "control " + key); b.focus(); b.click(); return b; }

  T("proto", "Frontend band: HTTP, TCP/UDP, TLS and certificates shown; HTTP version picker drives rules and the connect side trip", function () {
    reset(); App.switchTab("frontend");
    var band = $('#panel-frontend [data-layer="fe-connection"]') || feq('[data-node="tls-handshake"]').closest("section");
    ok(band, "connection band rendered");
    ["http-basics", "tcp-udp", "tls-handshake", "tls-certificates", "http-2"].forEach(function (id) { var c = feq('[data-node="' + id + '"]'); ok(c && c.offsetParent, id + " visible"); });
    ok(/SSL/.test(feq('[data-node="tls-handshake"]').textContent), "TLS chip mentions SSL");
    var plan = App.views.frontend.plan, con = plan.segments.filter(function (s) { return s.id === "connect"; })[0];
    ok(con && /TLS 1\.3/.test(con.label) && con.kind === "connection", "connect segment with TLS 1.3 label");
    App.setPick("http-version", "http-3");
    con = App.views.frontend.plan.segments.filter(function (s) { return s.id === "connect"; })[0];
    ok(/QUIC/.test(con.label), "HTTP/3 connect label mentions QUIC");
    ok(/UDP port 443/.test($("#panel-frontend").textContent), "HTTP/3 fallback rule shown");
    App.setPick("http-version", "http-1-1");
    ok(/six per host/.test($("#panel-frontend").textContent), "HTTP/1.1 warning shown");
    App.switchTab("infra");
  });

  T("proto", "round-trip model: HTTP/3 fewest, TLS 1.2 costs one more, return visit 0-RTT", function () {
    reset();
    var r = function (http, tls, repeat) { return App.connectSteps({ http: http, tls: tls, repeat: repeat, dns: true }).rtt; };
    eq(r("http-2", "1.3", false), 4, "DNS + TCP + TLS 1.3 + request");
    eq(r("http-2", "1.2", false), 5, "TLS 1.2 adds a round trip");
    eq(r("http-3", "1.2", false), 3, "HTTP/3 ignores the TLS choice: DNS + QUIC + request");
    eq(r("http-3", "1.3", true), 1, "return visit: 0-RTT, cached DNS");
    ok(App.connectSteps({ http: "http-1-1", tls: "1.3", repeat: false, dns: false }).assetsRtt > App.connectSteps({ http: "http-2", tls: "1.3", repeat: false, dns: false }).assetsRtt, "HTTP/1.1 needs more round trips for the extra files");
    App.switchTab("frontend");
    fePress("tt-tls:1.2");
    eq(feq('[data-tt-row="http-2"]').getAttribute("data-rtt"), "5", "HTTP/2 row shows 5 round trips with TLS 1.2");
    ok(/HTTP\/3/.test(feq('[data-tt="result"]').textContent) && /200 ms|300 ms/.test(feq('[data-tt="result"]').textContent), "readout names the fastest and the saving: " + feq('[data-tt="result"]').textContent);
    eq(document.activeElement.getAttribute("data-focus-key"), "tt-tls:1.2", "focus kept");
    App.switchTab("infra");
  });

  T("proto", "TLS step-through: steps advance; each failure stops at its step with the browser error and no HTTP status", function () {
    reset(); App.switchTab("frontend");
    eq($$("#panel-frontend .tls-step").length, 1, "starts at step 1");
    fePress("tls:next"); fePress("tls:next");
    eq($$("#panel-frontend .tls-step").length, 3, "two steps later");
    fePress("tls:all");
    ok(/Handshake complete/.test(feq('[data-tls="result"]').textContent), "healthy handshake completes");
    ok(document.activeElement && document.activeElement.getAttribute("data-focus-key") !== "tls:all", "focus moved off the disabled button");
    var sel = $("#tls-break");
    C.nodes["tls-handshake"].extras.handshake.failures.forEach(function (f) {
      sel = $("#tls-break"); sel.value = f.id; sel.dispatchEvent(new Event("change"));
      fePress("tls:all");
      var res = feq('[data-tls="result"]').textContent;
      ok(res.indexOf(f.error) !== -1 && /No HTTP status/.test(res), f.id + ": error shown");
      eq($$("#panel-frontend .tls-step").length, f.failAt + 1, f.id + ": stops at step " + (f.failAt + 1));
      ok(feq(".tls-step.tls-failed"), f.id + ": failing step marked");
    });
    App.switchTab("infra");
  });

  T("proto", "Infrastructure: where TLS ends picker, ACM in the rail, edge-only warns about plain HTTP", function () {
    reset();
    ok(chip("acm") && chip("acm").offsetParent, "ACM in the rail");
    ok(/new HTTPS connection to the origin/.test(JSON.stringify(SE.flatHops(infra().plan.forward).filter(function (h) { return h.node === "cloudfront"; })[0].label)), "CloudFront re-encrypts by default");
    App.setPick("tls-mode", "tls-edge-only");
    ok(/plain HTTP/.test(SE.flatHops(infra().plan.forward).filter(function (h) { return h.node === "cloudfront"; })[0].label), "edge-only label");
    ok(/origin protocol policy to HTTPS only/.test($("#panel-infra").textContent), "edge-only warning shown");
    App.setPick("tls-mode", "tls-end-to-end"); App.setPick("lb", "nlb");
    ok(/passes straight through/.test($("#panel-infra").textContent), "NLB passthrough note");
  });

  // ======================= KUBERNETES AND PRODUCTION READINESS =======================
  function ip(sel) { return $("#panel-infra " + sel); }
  function ipPress(key) { var b = ip('[data-focus-key="' + key + '"]'); ok(b, "control " + key); b.focus(); b.click(); return b; }

  T("k8s", "Kubernetes band appears only with EKS; mesh and node pickers, rules and the compute label follow", function () {
    reset();
    ok(!$("#band-kubernetes"), "no Kubernetes band with ECS");
    App.setPick("compute", "eks");
    ok($("#band-kubernetes"), "Kubernetes band with EKS");
    ["k8s-control-plane", "k8s-pod", "k8s-service", "k8s-autoscaling", "pod-identity", "vpc-cni", "k8s-network-policy", "karpenter", "mesh-none"].forEach(function (id) { ok(chip(id) && chip(id).offsetParent, id + " visible"); });
    var hop = function () { return SE.flatHops(infra().plan.forward).filter(function (x) { return x.node === "eks"; })[0]; };
    ok(/pod IP/.test(hop().label), "EKS compute label mentions the pod IP: " + hop().label);
    App.setPick("mesh", "mesh-istio-sidecar");
    ok(/sidecar/.test(hop().label) && /Envoy sidecar/.test($("#panel-infra").textContent), "sidecar label and rule");
    App.setPick("mesh", "mesh-istio-ambient"); App.setPick("k8s-nodes", "eks-fargate-pods");
    ok(/ztunnel/.test(hop().label) && /cannot run DaemonSets/.test($("#panel-infra").textContent), "ambient + Fargate warns");
  });

  T("k8s", "cluster path widget: sidecar adds proxies and mTLS; scaling model waits for nodes", function () {
    reset(); App.setPick("compute", "eks");
    ipPress("cp:mesh-none");
    ok(/0 of them proxies/.test(ip('[data-cp="result"]').textContent), "no mesh: no proxies");
    ipPress("cp:mesh-istio-sidecar");
    ok(/3 of them proxies/.test(ip('[data-cp="result"]').textContent) && /automatic/.test(ip('[data-cp="features"]').textContent), "sidecar: 3 proxies, automatic mTLS");
    eq(document.activeElement.getAttribute("data-focus-key"), "cp:mesh-istio-sidecar", "focus kept");
    var k = App.k8sScale({ rps: 1500, mode: "karpenter", hpa: true }), g = App.k8sScale({ rps: 1500, mode: "managed-node-groups", hpa: true }), f = App.k8sScale({ rps: 1500, mode: "eks-fargate-pods", hpa: true });
    eq(k.desired, 22, "1500 rps → 22 pods");
    ok(k.pending === 8 && k.newNodes === 2, "14 fit on 2 nodes, 8 pending, 2 new nodes");
    ok(k.readyS < g.readyS, "Karpenter faster than node groups: " + k.readyS + " vs " + g.readyS);
    ok(f.perPod && f.newNodes === 0, "Fargate: no nodes");
    ok(App.k8sScale({ rps: 1500, mode: "karpenter", hpa: false }).overloaded, "no HPA: overloaded");
    ipPress("ks:managed-node-groups");
    ok(/8 stay Pending/.test(ip('[data-ks="result"]').textContent), "readout explains pending pods");
    eq(ip('[data-ks="grid"]').querySelectorAll(".ks-pend").length, 8, "8 pending pods drawn");
  });

  T("k8s", "production readiness: default stack passes startup checks; bad picks show as missing; stages add items", function () {
    reset();
    var startup = $$("#panel-infra .rd-item").length;
    ok(startup >= 15, "startup items listed: " + startup);
    eq($$("#panel-infra .rd-item.rd-fail").length, 0, "default stack has nothing missing at startup");
    App.setPick("ha", "ha-single-az");
    ok(ip('[data-rd="multi-az"]').getAttribute("data-status") === "fail", "single-AZ flagged");
    App.setPick("idp", "roll-your-own-auth");
    eq(ip('[data-rd="idp"]').getAttribute("data-status"), "fail", "own auth flagged");
    ipPress("rd:enterprise");
    ok($$("#panel-infra .rd-item").length > startup, "enterprise adds items");
    eq(ip('[data-rd="dr"]').getAttribute("data-status"), "fail", "no multi-Region → DR missing");
    App.setPick("ha", "ha-multi-region");
    eq(ip('[data-rd="dr"]').getAttribute("data-status"), "pass", "multi-Region → DR in stack");
    ok(!ip('[data-rd="k8s-probes"]'), "Kubernetes items hidden without EKS");
    App.setPick("compute", "eks"); App.setPick("arch", "microservices");
    ok(ip('[data-rd="k8s-mesh"]') && ip('[data-rd="k8s-mesh"]').getAttribute("data-status") === "fail", "microservices on EKS without a mesh: flagged at enterprise");
    App.setPick("mesh", "mesh-istio-ambient");
    eq(ip('[data-rd="e2e-encryption"]').getAttribute("data-status"), "pass", "mesh counts as encryption in transit");
  });

  T("k8s", "foundations band, search, email and workflows are on the page", function () {
    reset();
    ["landing-zone", "cloudtrail", "guardduty-securityhub", "aws-backup", "cost-management", "tracing-otel", "opensearch", "ses-email", "workflows"].forEach(function (id) { ok(chip(id) && chip(id).offsetParent, id + " visible"); });
    ok(/Zscaler/.test(chip("sse-ztna").textContent), "private access band untouched");
  });

  // ======================= SECURITY =======================
  T("security", "Security tab renders 8 walkthroughs with 7 sections and stepped Attack/Defended diagrams, plus Load hardened stack", function () {
    reset();
    App.switchTab("security");
    var scenarios = Object.keys(C.securityScenarios);
    eq(scenarios.length, 8, "8 security scenarios");
    eq($$("#panel-security .sec-card").length, 8, "8 scenario cards rendered");
    scenarios.forEach(function (sid) {
      var card = $('#panel-security [data-scenario="' + sid + '"]');
      ok(card, sid + " card present");
      eq($$('[data-ssec]:not([data-ssec="arch"])', card).length, 7, sid + " has 7 sections");
      ok($('[data-ssec="arch"] .sd-diag', card), sid + " has stepped editorial diagram");
    });
    var ddosCard = $("#sec-ddos");
    ddosCard.open = true;
    var diag = $('[data-diagram="sec-ddos"]', ddosCard);
    eq($$('.mini-tabs button', diag).length, 2, "two diagram flows (Attack vs Defended)");
    $('[data-focus-key="sdiag-next:sec-ddos"]', diag).click();
    ok(/Step 2 of/.test($(".sd-step-count", diag).textContent), "Next steps Attack flow");
    $('[data-focus-key="sdiag-flow:sec-ddos:defended"]', diag).click();
    ok(/Step 1 of 6/.test($(".sd-step-count", diag).textContent), "switching to Defended flow resets step");
    // Surface filters show exactly the mapped walkthroughs, then restore
    function cardIds() { return $$("#panel-security .sec-card").map(function (c) { return c.id; }).join(","); }
    $('#panel-security [data-focus-key="sec-filter:frontend"]').click();
    eq(cardIds(), "sec-xss,sec-csrf-session", "frontend filter shows XSS and CSRF");
    $('#panel-security [data-focus-key="sec-filter:edge"]').click();
    eq(cardIds(), "sec-ddos", "edge filter shows DDoS only");
    $('#panel-security [data-focus-key="sec-filter:auth-api"]').click();
    eq(cardIds(), "sec-injection,sec-auth-jwt,sec-bola-idor", "auth & API filter shows injection, auth/JWT and BOLA");
    $('#panel-security [data-focus-key="sec-filter:cloud-delivery"]').click();
    eq(cardIds(), "sec-ssrf-imds,sec-supply-chain", "cloud & delivery filter shows SSRF and supply chain");
    $('#panel-security [data-focus-key="sec-filter:all"]').click();
    eq($$("#panel-security .sec-card").length, 8, "all filter restores 8 cards");
    // Load hardened stack switches to Infrastructure
    $('#panel-security [data-sec-load="sec-ssrf-imds"]').click();
    eq(App.state.tab, "infra", "switched to Infrastructure tab");
    eq(App.state.stack.picks.compute, "eks", "SSRF hardened stack selects EKS");
    eq(App.state.stack.picks.mesh, "mesh-istio-ambient", "SSRF hardened stack selects Istio Ambient");
    eq(App.state.stack.picks["tls-mode"], "tls-end-to-end", "SSRF hardened stack selects end-to-end TLS");
    eq(App.state.stack.toggles.cloudfront, true, "SSRF hardened stack turns CloudFront on");
    eq(App.state.stack.toggles.waf, true, "SSRF hardened stack turns WAF on");
    ddosCard.open = false;
  });

  T("security", "diagram Play/Stop, tab switch, closed card and motion-off behave like System Design diagrams", function () {
    reset();
    App.switchTab("security");
    var card = $("#sec-ddos");
    card.open = true;
    var d = $('[data-diagram="sec-ddos"]', card), next = $('[data-focus-key="sdiag-next:sec-ddos"]', d);
    next.focus();
    for (var i = 0; i < 10; i++) { next = $('[data-focus-key="sdiag-next:sec-ddos"]', d); if (!next.disabled) next.click(); }
    ok(/Step 4 of 4/.test($(".sd-step-count", d).textContent), "reached the last Attack step");
    eq(document.activeElement.getAttribute("data-focus-key"), "sdiag-prev:sec-ddos", "focus moved to Previous when Next became disabled");
    var play = $('[data-focus-key="sdiag-play:sec-ddos"]', d);
    play.focus(); play.click();
    eq(play.getAttribute("aria-pressed"), "true", "Play pressed");
    ok(/Stop/.test(play.textContent), "Play became Stop");
    return wait(150).then(function () {
      ok(/Step 1 of 4/.test(announced()), "playing announces each step: " + announced());
      eq(document.activeElement, play, "focus stays on Stop while playing");
      // Closing the card mid-play stops playback (announcements must not continue unseen)
      card.open = false;
      return wait(2350);
    }).then(function () {
      play = $('[data-focus-key="sdiag-play:sec-ddos"]', d);
      ok(/Play all/.test(play.textContent) && play.getAttribute("aria-pressed") === "false", "closing the card stops playback");
      ok(/Step 1 of 4/.test(announced()), "no further step announced after close: " + announced());
      card.open = true;
      play.click();
      return wait(150);
    }).then(function () {
      App.switchTab("infra");
      play = $('[data-focus-key="sdiag-play:sec-ddos"]', d);
      eq(play.getAttribute("aria-pressed"), "false", "switching tabs stops playback");
      App.switchTab("security");
      if (App.state.motion) $("#motion-toggle").click();
      return wait(150);
    }).then(function () {
      ok(!$('#panel-security [data-focus-key="sdiag-play:sec-ddos"]'), "no Play button with motion off");
      ok($('#panel-security [data-focus-key="sdiag-next:sec-ddos"]'), "stepping still available");
      $("#motion-toggle").click(); $("#sec-ddos").open = false;
    });
  });

  T("security", "per-layer attack vectors show across tabs, react to WAF toggle, and deep-link to Security walkthrough", function () {
    reset();
    eq($$("#panel-infra .band-threats").length, 10, "Infrastructure bands have threat drawers (Kubernetes band shows only with EKS)");
    App.switchTab("frontend");
    eq($$("#panel-frontend .band-threats").length, 7, "Frontend bands have threat drawers");
    App.switchTab("delivery");
    eq($$("#panel-delivery .band-threats").length, 6, "Delivery bands have threat drawers");
    App.switchTab("infra");
    var edgeThreats = $('#panel-infra [data-threats="edge"]');
    ok(!$(".threat-exp-badge", edgeThreats), "default stack has no edge exposure badge");
    App.setToggle("waf", false, { silent: true });
    edgeThreats = $('#panel-infra [data-threats="edge"]');
    eq($(".threat-exp-badge", edgeThreats).textContent, "· 1 exposed in your stack", "turning WAF off surfaces exactly the DDoS exposure badge");
    edgeThreats.open = true;
    ok(edgeThreats.querySelector('[data-exposed="true"]'), "DDoS vector marked exposed");
    edgeThreats.querySelector('[data-open-scenario="sec-ddos"]').click();
    eq(App.state.tab, "security", "deep-link jumps to Security tab");
    ok($("#sec-ddos").open, "DDoS walkthrough expanded after jump");
    eq(document.activeElement, $("#sec-ddos > summary"), "deep-link focuses the walkthrough summary");
    $("#sec-ddos").open = false;
    // Frontend drawer deep-links too
    App.switchTab("frontend");
    var feEdge = $('#panel-frontend [data-threats="fe-edge"]');
    feEdge.open = true;
    ok($('[data-open-scenario="sec-xss"]', feEdge), "frontend edge drawer links the XSS walkthrough");
    $('[data-open-scenario="sec-xss"]', feEdge).click();
    eq(App.state.tab, "security", "frontend deep-link jumps to Security tab");
    ok($("#sec-xss").open, "XSS walkthrough expanded after jump");
    eq(document.activeElement, $("#sec-xss > summary"), "frontend deep-link focuses the walkthrough summary");
    $("#sec-xss").open = false;
    // Delivery drawer deep-links too
    App.switchTab("delivery");
    var dlCi = $('#panel-delivery [data-threats="dl-ci"]');
    dlCi.open = true;
    ok($('[data-open-scenario="sec-supply-chain"]', dlCi), "delivery CI drawer links the supply-chain walkthrough");
    $('[data-open-scenario="sec-supply-chain"]', dlCi).click();
    eq(App.state.tab, "security", "delivery deep-link jumps to Security tab");
    ok($("#sec-supply-chain").open, "supply-chain walkthrough expanded after jump");
    eq(document.activeElement, $("#sec-supply-chain > summary"), "delivery deep-link focuses the walkthrough summary");
    $("#sec-supply-chain").open = false;
  });

  T("security", "DDoS funnel, browser sandbox, and hardening blueprint models and widgets work", function () {
    reset();
    // Pure model checks
    var synOn = App.ddosSim({ vector: "syn", attackRps: 500000, shield: true, cdn: true, waf: true, autoscale: false });
    var synOff = App.ddosSim({ vector: "syn", attackRps: 500000, shield: false, cdn: true, waf: true, autoscale: false });
    eq(synOn.status, "healthy", "Shield absorbs SYN flood");
    eq(synOff.status, "saturated", "Without Shield, SYN flood saturates origin");

    var xssOpen = App.browserDefenseSim({ attack: "stored-xss", encode: false, csp: false, cookies: true, csrfToken: true });
    eq(xssOpen.blocked, false, "HttpOnly alone does not block XSS execution");
    eq(xssOpen.gates.filter(function (g) { return g.id === "cookie"; })[0].state, "contain", "HttpOnly is containment, not a terminal block");
    ok(/Containment only/.test(xssOpen.outcome), "containment outcome text");
    var xssCsp = App.browserDefenseSim({ attack: "stored-xss", encode: false, csp: true, cookies: true, csrfToken: true });
    eq(xssCsp.blocked, true, "CSP blocks script execution");
    eq(xssCsp.blockedAt, "csp", "blocked at CSP gate");
    eq(App.browserDefenseSim({ attack: "dom-xss", encode: true, csp: false, cookies: false, csrfToken: false }).blockedAt, "parser", "encoding blocks DOM XSS at the parser gate");
    eq(App.browserDefenseSim({ attack: "csrf", cookies: true, csrfToken: false }).blockedAt, "cookie", "SameSite alone blocks CSRF at the cookie gate");
    eq(App.browserDefenseSim({ attack: "csrf", cookies: false, csrfToken: true }).blockedAt, "server", "CSRF token blocks CSRF at the server gate");
    eq(App.browserDefenseSim({ attack: "clickjack", csp: true, cookies: false }).blockedAt, "csp", "frame-ancestors blocks clickjacking at the CSP gate");
    eq(App.browserDefenseSim({ attack: "clickjack", csp: false, cookies: true }).blocked, false, "SameSite alone does not stop clickjacking");
    var httpOn = App.ddosSim({ vector: "http-get", attackRps: 200000, shield: true, cdn: true, waf: true, autoscale: false });
    eq(httpOn.status, "healthy", "CDN+WAF absorb an HTTP GET flood");
    eq(App.ddosSim({ vector: "http-get", attackRps: 200000, shield: true, cdn: true, waf: false, autoscale: false }).status, "saturated", "without WAF the HTTP GET flood reaches origin");
    eq(App.ddosSim({ vector: "udp", attackRps: 500000, shield: true, cdn: true, waf: true, autoscale: false }).status, "healthy", "Shield absorbs a UDP flood");
    var nearFull = App.ddosSim({ vector: "syn", attackRps: 250000, shield: true, cdn: true, waf: true, autoscale: false });
    ok(/99\.5% of attack traffic/.test(nearFull.summary) && !/100% of attack traffic/.test(nearFull.summary), "summary does not claim 100% dropped while 1K/s reaches origin: " + nearFull.summary);

    // Live DOM interactions on Security tab
    App.switchTab("security");
    var slider = $("#ddos-rps", $("#panel-security"));
    eq(slider.value, slider.getAttribute("value"), "DDoS slider thumb aligns with the model value");
    $('[data-ddos-ctl="shield"]', $("#panel-security")).click();
    eq($('[data-ddos="result"]', $("#panel-security")).getAttribute("data-status"), "saturated", "DDoS widget updates to saturated when Shield unchecked");
    $('[data-bd-ctl="encode"]', $("#panel-security")).click();
    $('[data-bd-ctl="csp"]', $("#panel-security")).click();
    eq($('[data-bd="result"]', $("#panel-security")).getAttribute("data-blocked"), "false", "Browser sandbox shows vulnerable when encoding & CSP off");
    // Only the controls that affect the selected attack are offered
    $('[data-focus-key="bd-atk:csrf"]', $("#panel-security")).click();
    ok(!$('[data-bd-ctl="encode"]', $("#panel-security")) && !$('[data-bd-ctl="csp"]', $("#panel-security")), "CSRF sandbox hides encoding/CSP toggles that cannot affect it");
    ok($('[data-bd-ctl="csrfToken"]', $("#panel-security")) && $('[data-bd-ctl="cookies"]', $("#panel-security")), "CSRF sandbox offers cookie and token toggles");

    // Hardening blueprint reacts to stack flaws and Apply Hardened Defaults fixes them
    App.setToggle("waf", false, { silent: true });
    App.setPick("idp", "roll-your-own-auth", { silent: true });
    App.emit({ type: "widget" });
    ok(+$('[data-ha="summary"]', $("#panel-security")).getAttribute("data-fails") >= 2, "hardening audit flags missing WAF + custom auth");
    eq($('[data-ha-item="h-edge-waf"]', $("#panel-security")).getAttribute("data-status"), "fail", "WAF item exposed with WAF off");
    eq($('[data-ha-item="h-auth-idp"]', $("#panel-security")).getAttribute("data-status"), "fail", "IdP item exposed with roll-your-own auth");
    $('[data-focus-key="ha-apply"]', $("#panel-security")).click();
    eq($('[data-ha="summary"]', $("#panel-security")).getAttribute("data-fails"), "0", "Apply hardened defaults clears modelled baseline failures (manual items remain)");
    eq($('[data-ha-item="h-edge-waf"]', $("#panel-security")).getAttribute("data-status"), "pass", "WAF item passes after defaults");
    eq($('[data-ha-item="h-auth-idp"]', $("#panel-security")).getAttribute("data-status"), "pass", "IdP item passes after defaults");
    // Zero-trust tier: the EKS+mesh pass-only items report missing on this ECS stack
    // (end-to-end TLS alone must not satisfy the NetworkPolicy item)
    $('[data-focus-key="ha-tier:zero-trust"]', $("#panel-security")).click();
    eq($('[data-ha="summary"]', $("#panel-security")).getAttribute("data-fails"), "2", "zero-trust EKS/mesh items fail on the ECS stack until EKS+mesh are picked");
    eq($('[data-ha-item="h-net-zero-trust"]', $("#panel-security")).getAttribute("data-status"), "fail", "NetworkPolicy zero-trust item needs EKS and a mesh, not TLS alone");
  });

  // ======================= START HERE AND AI =======================
  T("learn", "Start here is first and its big picture steps through three stages", function () {
    reset(); App.switchTab("start");
    eq(C.tabs[0].id, "start", "first tab");
    eq(location.hash, "", "landing address");
    var P = $("#panel-start");
    eq($$(".tab-diagram .mini-tabs button", P).length, 3, "three flows");
    ok($(".tab-diagram svg.sd-svg", P), "diagram drawn");
    ok($$(".tab-diagram .sd-steps li", P).length >= 3, "numbered steps");
    ok($("#cloud-toggle").hidden, "cloud toggle hidden");
    $('[data-jump="frontend"]', P).click();
    eq(App.state.tab, "frontend", "jump link switches tab");
  });

  T("learn", "need explorer and bit view react", function () {
    reset(); App.switchTab("start");
    var P = $("#panel-start");
    $$("details.widget", P).forEach(function (d) { d.open = true; });
    $('[data-focus-key="need:near"]', P).click();
    ok(/Geo index|Geospatial/.test($('[data-need="result"]', P).textContent), "near me -> geo index");
    eq(App.utf8Bits("A")[0].bits, "01000001", "bits of A");
    eq(App.utf8Bits("é").length, 2, "é is two bytes");
  });

  T("learn", "AI tab: surfaces, model access, scenarios and overview diagram", function () {
    reset(); App.switchTab("ai");
    var v = App.views.ai; v.pause();
    var P = $("#panel-ai");
    ok($(".tab-diagram svg.sd-svg", P), "path diagram drawn");
    eq($$(".tab-diagram .sd-diag .mini-tabs button", P).length, 3, "desktop, terminal, remote");
    ["ai-direct", "ai-bedrock", "ai-vercel", "ai-openrouter", "ai-litellm"].forEach(function (id) {
      App.setPick("ai-access", id);
      ok(v.plan.forward.some(function (h) { return h.node === id; }), id + " is on the route");
    });
    App.setPick("ai-surface", "ai-remote");
    eq(v.plan.origin, "ai-remote", "origin follows the surface");
    eq($('.tab-diagram .sd-diag .mini-tabs [aria-pressed="true"]', $("#panel-ai")).textContent, "Remote agent", "picture follows the surface");
    App.state.scenarios.ai = "throttled"; App.emit({ type: "scenario" });
    ok(/429/.test(v.plan.turnaround.status), "throttled turns back with 429");
    for (var i = 1; i <= 10; i++) ok(Object.keys(C.nodes).some(function (id) { return C.nodes[id].tab === "ai" && C.nodes[id].name.indexOf(i + ". ") === 0; }), "eval concept " + i);
  });

  T("learn", "retrieval metrics and Elo compute correctly", function () {
    var m = App.retrievalMetrics([false, true, false, true], 4, 2);
    eq(m.hit, 1, "hit"); eq(m.recall, 1, "recall"); eq(m.precision, 0.5, "precision"); eq(m.mrr, 0.5, "mrr");
    eq(m.ndcg.toFixed(3), "0.651", "ndcg");
    eq(App.retrievalMetrics([false, false], 2, 0).ndcg, 0, "nothing relevant");
    eq(App.eloUpdate(1500, 1500, 1, 32).a, 1516, "even match win");
    reset(); App.switchTab("ai");
    var P = $("#panel-ai");
    $$("details.widget", P).forEach(function (d) { d.open = true; });
    eq($$(".bench-list dt", P).length, 6, "six benchmarks");
    $('[data-focus-key="elo:first"]', P).click();
    eq($('[data-elo="table"] li', P).getAttribute("data-rating"), "1516", "winner leads");
  });

  T("learn", "choosing Google Cloud does not break tabs without cloud names", function () {
    reset();
    $('#cloud-toggle [data-cloud="gcp"]').click();
    ["start", "frontend", "delivery", "ai", "llm"].forEach(function (t) { App.switchTab(t); ok($("#panel-" + t + " .band"), t + " still renders"); });
    reset();
  });

  T("learn", "serving widgets and the inference picture", function () {
    eq(App.batchRates(1).each, 30, "one request"); eq(App.batchRates(3).each, 20, "three requests"); eq(App.batchRates(3).total, 60, "total doubles");
    eq(App.servingFit(70, 2, 80).gpus, 2, "70B at 16-bit needs two"); eq(App.servingFit(70, 1, 80).gpus, 1, "8-bit fits");
    reset(); App.switchTab("llm");
    var P = $("#panel-llm");
    $$("details.widget", P).forEach(function (d) { d.open = true; });
    $('[data-focus-key="fit:size:405"]', P).click();
    eq($('[data-fit="result"]', P).getAttribute("data-gpus"), "11", "405B at 16-bit on 80 GB");
    $('[data-picture="ai-inference"]', P).click();
    eq($(".tab-diagram h2", P).textContent, "Inside the model service", "picture switched");
    eq($$(".tab-diagram .sd-steps li", P).length, 8, "eight steps for one reply");
    App.switchTab("ai");
    App.setPick("ai-surface", "ai-desktop");
    eq($(".tab-diagram h2", $("#panel-ai")).textContent, "Three places to work with AI", "choosing where you work returns to that picture");
    reset();
  });

  T("learn", "Computers tab: route, both pictures and links between picture and band", function () {
    reset(); App.switchTab("computers");
    var v = App.views.computers; v.pause();
    eq(location.hash, "#computers", "address");
    ok(v.plan.forward.some(function (h) { return h.node === "pc-server"; }), "a page request reaches the server");
    App.state.scenarios.computers = "app"; App.emit({ type: "scenario" });
    ok(!JSON.stringify(v.plan).match(/"pc-isp"/), "opening an app stays off the network");
    $('[data-see-picture="computers-network"]', $("#panel-computers")).click();
    eq($(".tab-diagram h2", $("#panel-computers")).textContent, "Out to the rest of the world", "band link switches the picture");
    eq(document.activeElement.getAttribute("data-picture"), "computers-network", "focus lands on the picture");
    $("[data-read-band]", $("#panel-computers")).click();
    eq(document.activeElement.id, "band-title-pc-home", "picture links back to its band");
    reset();
  });

  T("learn", "Computers widgets compute correctly", function () {
    var end = App.cpuState(15);
    eq(end.mem[12], 12, "7 + 5 stored"); ok(end.done, "halted"); eq(App.cpuState(99).pc, 5, "stays halted");
    eq(App.humanTime(100), "1.7 minutes", "RAM in human time"); eq(App.humanTime(1), "1 second", "L1 in human time");
    eq(App.netTime(5570, 100, 0.1).wait.toFixed(1), "167.1", "three round trips"); eq(App.netTime(50, 100, 3).pour, 240, "3 MB at 100 Mbit/s");
    eq(App.packetView("switch").filter(function (p) { return p.does; }).length, 2, "a switch reads only the outer label");
    eq(App.packetView("router").filter(function (p) { return p.id === "http"; })[0].does, "", "a router cannot read the message");
    reset(); App.switchTab("computers");
    var P = $("#panel-computers");
    for (var i = 0; i < 15; i++) $('[data-focus-key="cpu:step"]', P).click();
    eq($('[data-cpu="result"]', P).getAttribute("data-answer"), "12", "stepping reaches the answer");
  });

  T("learn", "Containers tab: route, pictures, and the jump that reveals the EKS band", function () {
    reset(); App.switchTab("containers");
    var v = App.views.containers; v.pause();
    eq(v.plan.segments[0].hops.slice(-1)[0].node, "kb-kubelet", "ends on a machine");
    App.state.scenarios.containers = "laptop"; App.emit({ type: "scenario" });
    eq(v.plan.segments[0].hops.slice(-1)[0].node, "ct-container", "laptop route ends in a container");
    $('[data-see-picture="containers-k8s"]', $("#panel-containers")).click();
    eq($$(".tab-diagram .sd-diag .mini-tabs button", $("#panel-containers")).length, 4, "four Kubernetes flows");
    $('#band-ct-k8s [data-jump="infra"]').click();
    eq(App.state.stack.picks.compute, "eks", "jump picks EKS"); ok($("#band-kubernetes"), "so the band exists");
    reset();
  });

  T("learn", "Containers widgets compute correctly", function () {
    eq(App.layerBuild("bad", "code").secs, 58, "bad order reinstalls"); eq(App.layerBuild("good", "code").secs, 13, "good order does not");
    eq(App.layerBuild("good", "deps").secs, 59, "a new dependency reinstalls"); eq(App.layerBuild("good", "none").secs, 0, "no change is free");
    function settle(st) { for (var i = 0; i < 12; i++) st = App.cluster.step(st).st; return st; }
    function running(st) { return st.pods.filter(function (p) { return p.state === "Running" && st.down.indexOf(p.node) === -1; }).length; }
    var st = App.cluster.start(); st.pods.shift(); eq(running(settle(st)), 3, "a deleted pod comes back");
    st = App.cluster.start(); st.down = ["B"]; st = settle(st); eq(running(st), 3, "survives losing a node"); ok(st.pods.every(function (p) { return p.node !== "B"; }), "moved off B");
    st.want = 1; eq(settle(st).pods.length, 1, "scales down"); st.want = 2; st.down = ["A", "B", "C"]; eq(running(settle(st)), 0, "nowhere to run");
    eq(App.placePods(7, 1.5, 1).pending, 1, "two per node by CPU"); eq(App.placePods(24, 0.25, 1).pending, 0, "24 small pods fit exactly");
    ok(App.podStatuses.every(function (x) { return C.nodes[x[5]]; }), "every status links to an explainer");
    reset(); App.switchTab("containers");
    var P = $("#panel-containers");
    $('[data-focus-key="rec:nodeB"]', P).click();
    eq(document.activeElement.getAttribute("data-focus-key") || "rec:nodeB", "rec:nodeB", "focus stays usable");
    eq($('[data-cluster="result"]', P).getAttribute("data-running"), "2", "one lost");
    for (var k = 0; k < 4; k++) $('[data-focus-key="rec:act"]', P).click();
    eq($('[data-cluster="result"]', P).getAttribute("data-running"), "3", "healed in four decisions");
    reset();
  });

  T("learn", "tokenizer, attention, sampling and training compute correctly", function () {
    var B = App.bpe, t = B.train(B.SAMPLE, 4);
    eq(t.merges.map(function (m) { return B.show(m.id, t.merges); }).join(), "es,est,lo,low", "merge order");
    eq(t.merges[0].count, 9, "e+s appears nine times");
    eq(B.encode("lowest", t.merges).join(), "259,257", "unseen word becomes low + est");
    ["lowest", "caf\u00e9 \ud83d\ude42", ""].forEach(function (x) {
      var bytes = [].concat.apply([], B.encode(x, t.merges).map(function (id) { return B.bytesOf(id, t.merges); }));
      eq(new TextDecoder().decode(new Uint8Array(bytes)), x, "round trip");
    });
    for (var i = 0; i < 7; i++) ["who", "what", "prev"].forEach(function (k) {
      var row = App.attention(k, i);
      eq(row.length, i + 1, "no looking ahead"); ok(Math.abs(row.reduce(function (s, r) { return s + r.weight; }, 0) - 1) < 1e-9, "shares add up to 1");
    });
    ok(App.attention("who", 4)[1].weight > 0.8, "it looks at cat");
    var L = [5, 4.2, 3.4, 3, 2.4, 1, 0.5];
    eq(App.sampleDist(L, 1, 1)[0].p.toFixed(2), "0.53", "matches the text"); eq(App.sampleDist(L, 0, 1)[0].final, 1, "temperature 0 is greedy");
    eq(App.sampleDist(L, 1, 0.7).filter(function (x) { return x.kept; }).length, 2, "top-p cuts the tail");
    var m = App.tinyModel(), before = m.loss();
    for (i = 0; i < 2000; i++) m.step(2);
    eq(before.toFixed(2), "1.79", "untrained loss is ln 6"); ok(m.loss() < 0.285 && m.loss() > 0.274, "approaches the best possible, got " + m.loss());
    ok(Math.abs(m.probs(0)[1] - 2 / 3) < 0.02, "cat after the: two in three");
  });

  T("learn", "eval charts compute correctly", function () {
    eq(App.passRange(0.8, 100).map(function (x) { return Math.round(x * 100); }).join(), "71,87", "range at 100");
    eq(App.gapIsReal(0.8, 0.84, 100), false, "4 points at 100 is noise"); eq(App.gapIsReal(0.8, 0.84, 1600), true, "4 points at 1600 is real");
    var j = App.judgeStats([[9, 1], [2, 0], [8, 0], [3, 1]], 5);
    eq([j.tp, j.tn, j.fp, j.fn].join(), "1,1,1,1", "confusion"); eq(j.kappa, 0, "chance agreement");
    var r = App.triesPass(0.5, 2); eq(r.once, 0.75, "at least once"); eq(r.every, 0.25, "every time");
    reset(); App.switchTab("ai");
    var P = $("#panel-ai"), sl = $('[data-focus-key="noise:n"]', P);
    sl.value = "6"; sl.dispatchEvent(new Event("input", { bubbles: true }));
    eq($('[data-noise="result"]', P).getAttribute("data-real"), "true", "more examples settle it");
    ok(sl.isConnected, "the slider survives the repaint, so dragging works");
    eq($$(".tab-diagram [data-picture]", P).length, 2, "two pictures here; the four about the model are on LLMs");
    reset();
  });

  T("learn", "LLMs tab: the route makes one token and every picture opens", function () {
    reset(); App.switchTab("llm");
    var v = App.views.llm, P = $("#panel-llm"); v.pause();
    eq(v.plan.segments[0].hops.map(function (x) { return x.node; }).join(), "llm-tokenizer,llm-embedding,llm-attention,llm-mlp,llm-stack,llm-logits,llm-sampling", "route order");
    ["ai-tokenizer", "ai-transformer", "ai-training", "ai-inference"].forEach(function (k) {
      $('[data-picture="' + k + '"]', P).click();
      eq($(".tab-diagram h2", P).textContent, C.tabDiagrams[k].title, k);
    });
    ok($('.rail [data-node="llm-hallucination"]', P), "what a model is stays in view at the side");
    reset();
  });

  T("learn", "widgets say what their numbers mean", function () {
    eq(App.netVerdict({ wait: 90, pour: 10 }), "wait", "mostly waiting"); eq(App.netVerdict({ wait: 10, pour: 90 }), "pour", "mostly pouring"); eq(App.netVerdict({ wait: 55, pour: 45 }), "both", "a close call is not a verdict");
    var L = [5, 4.2, 3.4, 3, 2.4, 1, 0.5], say = function (t, p) { return App.sampleSays(t, p, App.sampleDist(L, t, p)); };
    ok(/unchanged/.test(say(1, 1)), "only 1 and 1 change nothing"); ok(!/unchanged/.test(say(1, 0.7)) && /Top-p then removes/.test(say(1, 0.7)), "top-p is named when it cuts");
    ok(!/keyboard/.test(say(1.5, 0.5)), "a token that was cut has no chance"); ok(/keyboard/.test(say(2, 1)), "and has one when it was not");
    ["containers", "llm", "ai", "computers"].forEach(function (t) {
      App.switchTab(t);
      $$("#panel-" + t + " details.widget").forEach(function (d) { d.open = true; });
      $$("#panel-" + t + ' .widget-body input[type="range"]').forEach(function (r) { ok(r.getAttribute("aria-label") || r.labels.length, t + ": slider without a name " + r.getAttribute("data-focus-key")); });
    });
    reset();
  });

  T("cards", "a card shows a picture, pros and cons, and links that go deeper", function () {
    reset(); App.switchTab("start");
    App.Modal.open("st-database");
    ok($("#modal .card-pic"), "picture");
    ok($$('#modal [data-deeper^="db-"]').length >= 9, "nine kinds of database");
    $('#modal [data-deeper="db-document"]').click();
    ok(/Document database/.test($("#modal-title").textContent), "one level down");
    ok($("#modal .pros li") && $("#modal .cons li"), "pros and cons");
    $('#modal [data-deeper="db-relational"]').click();
    $('#modal [data-deeper="db-transactions"]').click();
    eq($$("#modal .card-trail [data-trail]").length, 3, "the trail remembers the way");
    $('#modal [data-trail="0"]').click();
    ok(/Database/.test($("#modal-title").textContent) && !$("#modal .card-trail"), "and leads back to the start");
    App.Modal.close();
    App.Modal.open("sqs");
    ok($('#modal [data-choice="sqs"]') && $('#modal [data-deeper="msk"]'), "cards from a choice show their pros and cons and the other options");
    App.Modal.close(); reset();
  });

  T("cards", "every card picture draws, and no card links to itself", function () {
    Object.keys(C.nodes).forEach(function (id) {
      var n = C.nodes[id];
      if (n.pic && App.Cards.picture(n)) { var el = App.Cards.picture(n); ok(el.textContent.trim().length > 3, id + " picture is empty"); ok(el.textContent.indexOf("*") === -1, id + " shows a stray *"); }
      App.Cards.groups(n).forEach(function (g) { g.items.forEach(function (it) { ok(C.nodes[it.id] && it.id !== id, id + " -> " + it.id); }); });
    });
  });

  T("cards", "flashcards: covered, uncover, score, go over the missed ones", function () {
    reset(); App.switchTab("start");
    App.Modal.openDeck(["ds-hash", "ds-btree", "ds-log"], "Three shapes");
    var text = C.nodes["ds-hash"].plainEnglish;
    ok($('#modal [data-flash="covered"]') && $("#modal").textContent.indexOf(text) === -1, "the answer is not on the page while covered");
    $("#modal [data-flash-hint]").click(); ok($("#modal .flash-hint"), "hint");
    $("#modal [data-flash-show]").click(); ok($("#modal").textContent.indexOf(text) !== -1, "uncovered");
    ok(document.activeElement.hasAttribute("data-flash-knew"), "focus moves on, so Enter is enough");
    $("#modal [data-flash-knew]").click();
    $("#modal [data-flash-show]").click(); $("#modal [data-flash-full]").click();
    eq($$("#modal [data-section]").length, 7, "the full card is one click away");
    $("#modal [data-flash-toggle]").click();
    $("#modal [data-flash-show]").click(); $("#modal [data-flash-missed]").click();
    $("#modal [data-flash-skip]").click();
    ok(/You knew 1 of 3/.test($("#modal").textContent), "score");
    $("#modal [data-flash-main]").click();
    ok(/Card 1 of 2/.test($("#modal").textContent), "only the missed ones again");
    $("#modal [data-flash-toggle]").click();
    eq($$("#modal [data-section]").length, 7, "switching off shows the card"); eq(App.state.flash, false, "and stays off");
    App.Modal.close();
    ok($('#panel-start [data-flash-deck="st-data"]'), "bands have a deck");
    reset();
  });

  T("learn", "security tab teaches secrets management", function () {
    reset(); App.switchTab("security");
    var P = $("#panel-security");
    ok($("#band-sec-secrets svg.sd-svg", P), "diagram drawn");
    eq($$("#band-sec-secrets .mini-tabs button", P).length, 2, "two flows");
    eq($$("#band-sec-secrets [data-node]", P).length, 9, "nine ideas");
    $('#band-sec-secrets [data-node="sec-vault"]', P).click();
    ok(App.Modal.isOpen(), "opens the explainer");
    App.Modal.close();
  });

  window.__runSuite = function (groups) {
    var list = tests.filter(function (t) { return !groups || !groups.length || groups.indexOf(t.group) !== -1; });
    var out = { passed: [], failed: [] };
    var p = Promise.resolve();
    list.forEach(function (t) {
      p = p.then(function () { return raf(); }).then(function () { return t.fn(); }).then(function () { out.passed.push(t.name); }, function (e) { out.failed.push({ name: t.name, error: String(e && e.message || e) }); });
    });
    return p.then(function () { try { reset(); } catch (e) { /* ignore */ } return out; });
  };
  window.__suiteGroups = function () { var g = {}; tests.forEach(function (t) { g[t.group] = (g[t.group] || 0) + 1; }); return g; };
})();
