/* Infrastructure widgets for Kubernetes and production readiness:
   one request's path inside the cluster (per service mesh), pods/nodes autoscaling (per node provisioning),
   and the production readiness checklist scored against the current stack. Pure models are exposed on App. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h;
  var W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function ex(id) { return (C.nodes[id] && C.nodes[id].extras) || {}; }
  function pick(p) { return App.state.stack.picks[p]; }
  function learn(id, text) { return h("button.linkish", { type: "button", onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget }); } }, text || "Learn more about " + App.nodeName(id)); }
  function again(box, draw, say) {
    var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
    box.innerHTML = ""; draw(box);
    if (key) { var el = box.querySelector('[data-focus-key="' + key + '"]'); if (el) el.focus(); }
    if (say) App.announce(say());
  }
  function buttons(label, list, cur, key, set) {
    return h("div.rs-controls", { role: "group", "aria-label": label }, list.map(function (o) {
      var on = o[0] === cur;
      return h("button.btn.small" + (on ? ".primary" : ""), { type: "button", "aria-pressed": on ? "true" : "false", "data-focus-key": key + ":" + o[0], onclick: function () { set(o[0]); } }, o[1]);
    }));
  }

  // 1. Inside the cluster: one request's path ----------------------------------------------
  var KIND_LABEL = { lb: "load balancer", proxy: "proxy", app: "your code", svc: "Kubernetes" };
  W["cluster-path"] = function (box) {
    var opts = C.pickers.mesh.options, s = ws("cluster-path");
    if (s.seen !== pick("mesh") || opts.indexOf(s.m) === -1) { s.m = pick("mesh") || "mesh-none"; s.seen = pick("mesh"); }   // follow the picker when it changes
    function say() { var m = ex(s.m).mesh; return App.nodeName(s.m) + ": " + m.path.length + " hops, " + m.path.filter(function (p) { return p.kind === "proxy"; }).length + " proxies. mTLS: " + m.features.mtls + "."; }
    function draw(b) {
      var m = ex(s.m).mesh;
      b.appendChild(buttons("Service mesh", opts.map(function (id) { return [id, C.nodes[id].short + (id === pick("mesh") ? " (your pick)" : "")]; }), s.m, "cp", function (v) { s.m = v; again(box, draw, say); }));
      b.appendChild(h("ol.cp-path", { "data-cp": "path" }, m.path.map(function (p, i) {
        return h("li.cp-hop.cp-" + p.kind, { "data-kind": p.kind },
          h("span.cp-kind", null, KIND_LABEL[p.kind]), h("strong", null, p.at), h("span.cp-does", null, p.does));
      })));
      var proxies = m.path.filter(function (p) { return p.kind === "proxy"; }).length;
      b.appendChild(h("dl.pa-grid", { "data-cp": "features" },
        h("dt", null, "Encryption between services"), h("dd", null, m.features.mtls),
        h("dt", null, "Retries, timeouts, traffic split"), h("dd", null, m.features.l7),
        h("dt", null, "Resource cost"), h("dd", null, m.features.cost),
        h("dt", null, "What you operate"), h("dd", null, m.features.ops)));
      b.appendChild(h("p.readout", { "data-cp": "result" }, m.path.length + " hops, " + proxies + " of them proxies. " +
        (proxies ? "Every proxy hop adds a little latency but gives encryption and control without changing app code." : "Fewest hops and nothing extra to run, but encryption and retries are up to each service.")));
      b.appendChild(h("p", null, learn(s.m), " · ", learn("k8s-service"), " · ", learn("k8s-network-policy")));
    }
    draw(box);
  };

  // 2. Pods, nodes and autoscaling -----------------------------------------------------------
  var K = { podRps: 100, target: 0.7, nodePods: 7, startNodes: 2, min: 3, max: 60, hpaS: 30 };
  /** Scale-up after a traffic jump. o = { rps, mode (k8s-nodes option), hpa }. Illustrative model:
      each pod handles podRps at 100% CPU and HPA targets 70%; nodes fit 7 pods; 2 nodes and 3 pods to start. */
  App.k8sScale = function (o) {
    var p = ex(o.mode).provision || { nodeReadyS: 60, podStartS: 10, perPod: false };
    var desired = o.hpa ? Math.min(K.max, Math.max(K.min, Math.ceil(o.rps / (K.podRps * K.target)))) : K.min;
    var r = { desired: desired, perPod: p.perPod, capacity: desired * K.podRps, startCapacity: K.min * K.podRps };
    if (p.perPod) {
      r.onExisting = desired; r.pending = 0; r.newNodes = 0; r.nodes = 0;
      r.readyS = desired > K.min ? K.hpaS + p.podStartS : 0;
    } else {
      var fit = K.startNodes * K.nodePods;
      r.onExisting = Math.min(desired, fit); r.pending = desired - r.onExisting;
      r.newNodes = Math.ceil(r.pending / K.nodePods); r.nodes = K.startNodes + r.newNodes;
      r.readyS = r.pending > 0 ? K.hpaS + p.nodeReadyS + p.podStartS : desired > K.min ? K.hpaS + p.podStartS : 0;
    }
    r.overloaded = o.rps > r.capacity;
    r.shortS = o.rps > r.startCapacity ? (r.overloaded ? null : r.readyS) : 0;   // seconds running short of capacity (null = never catches up)
    return r;
  };
  W["k8s-scaling"] = function (box) {
    var opts = C.pickers["k8s-nodes"].options, s = ws("k8s-scaling");
    if (!s.rps) { s.rps = 1500; s.hpa = true; }
    if (s.seen !== pick("k8s-nodes") || opts.indexOf(s.mode) === -1) { s.mode = pick("k8s-nodes") || "karpenter"; s.seen = pick("k8s-nodes"); }
    function sum() {
      var r = App.k8sScale({ rps: s.rps, mode: s.mode, hpa: s.hpa });
      if (!s.hpa) return r.overloaded ? "Autoscaling is off: " + K.min + " pods handle about " + r.capacity + " requests per second, so the rest wait and time out with 503 or 504." : "Autoscaling is off, but " + K.min + " pods cover this load.";
      var t = "The autoscaler wants " + r.desired + " pods for " + s.rps.toLocaleString("en-US") + " requests per second (about " + Math.round(K.podRps * K.target) + " each at 70% CPU). ";
      if (r.perPod) t += "Each new pod gets its own micro-VM, so all are ready after about " + r.readyS + " s.";
      else if (r.pending) t += r.onExisting + " fit on the 2 existing nodes; " + r.pending + " stay Pending until " + r.newNodes + " new node" + (r.newNodes === 1 ? "" : "s") + " join. Everything is ready after about " + r.readyS + " s.";
      else t += "They all fit on the existing nodes and start in about " + r.readyS + " s.";
      if (r.overloaded) t += " Even at the maximum of " + K.max + " pods this is more than they can take.";
      else if (r.shortS) t += " Until then the first " + K.min + " pods take the load and some requests queue or get 503/504.";
      return t;
    }
    function draw(b) {
      var r = App.k8sScale({ rps: s.rps, mode: s.mode, hpa: s.hpa });
      b.appendChild(h("div.ft-row", null, h("label", { "for": "ks-rps" }, "Traffic "),
        h("input", { type: "range", id: "ks-rps", min: 100, max: 4000, step: 100, value: s.rps, "data-focus-key": "ks:rps", "aria-valuetext": s.rps + " requests per second",
          onchange: function (e) { s.rps = +e.target.value; again(box, draw, sum); } }), h("strong", null, " " + s.rps.toLocaleString("en-US") + " req/s")));
      b.appendChild(h("label.mech-check", null, h("input", { type: "checkbox", "data-focus-key": "ks:hpa", checked: s.hpa ? true : null,
        onchange: function (e) { s.hpa = e.target.checked; again(box, draw, sum); } }), " Horizontal Pod Autoscaler on (target 70% CPU, 3–60 pods)"));
      b.appendChild(buttons("Node provisioning", opts.map(function (id) { return [id, C.nodes[id].short + (id === pick("k8s-nodes") ? " (your pick)" : "")]; }), s.mode, "ks", function (v) { s.mode = v; again(box, draw, sum); }));
      var grid = h("div.ks-grid", { "data-ks": "grid", role: "img", "aria-label": r.perPod ? r.desired + " pods, each in its own micro-VM" : r.nodes + " nodes: " + r.onExisting + " pods on existing nodes, " + r.pending + " waiting for new nodes" });
      function pod(state) { return h("span.ks-pod.ks-" + state, { title: state === "run" ? "running pod" : state === "new" ? "new pod starting" : "pending: waiting for a node" }); }
      if (r.perPod) {
        for (var i = 0; i < r.desired; i++) grid.appendChild(h("span.ks-vm", null, pod(i < K.min ? "run" : "new")));
      } else {
        var placed = 0;
        for (var n = 0; n < r.nodes; n++) {
          var isNew = n >= K.startNodes, pods = [];
          for (var k = 0; k < K.nodePods && placed < r.desired; k++, placed++) pods.push(pod(placed < K.min ? "run" : isNew ? "pend" : "new"));
          grid.appendChild(h("div.ks-node" + (isNew ? ".ks-newnode" : ""), null, h("span.ks-label", null, isNew ? "new node" : "node " + (n + 1)), h("span.ks-pods", null, pods)));
        }
      }
      b.appendChild(grid);
      b.appendChild(h("p.rs-key", { "aria-hidden": "true" }, h("span", null, h("i.ks-k.ks-run"), "running"), h("span", null, h("i.ks-k.ks-new"), "new pod starting"),
        r.perPod ? null : h("span", null, h("i.ks-k.ks-pend"), "Pending until its node joins")));
      b.appendChild(h("div.readout", { "data-ks": "result", "data-ready": r.readyS }, h("p", null, sum()),
        h("p", null, "How: " + ex(s.mode).provision.how)));
      b.appendChild(h("p", null, learn("k8s-autoscaling"), " · ", learn(s.mode), " · ", learn("vpc-cni", "Why pods per node are limited")));
    }
    draw(box);
  };

  // 3. Production readiness checklist -----------------------------------------------------------
  /** Status of one checklist item against a stack: "pass" | "fail" | "manual" (not modelled by picks) | "n/a". */
  App.readinessStatus = function (item, stack) {
    var any = function (c) { return [].concat(c).some(function (x) { return SE.matches(C, x, stack); }); };
    if (item.when && !SE.matches(C, item.when, stack)) return "n/a";
    if (item.fail && any(item.fail)) return "fail";
    if (item.pass) return any(item.pass) ? "pass" : "fail";
    if (item.fail) return "pass";
    return "manual";
  };
  var MARK = { pass: "✓", fail: "✗", manual: "○" };
  var WORD = { pass: "in your stack", fail: "missing from your stack", manual: "set up alongside" };
  W["prod-readiness"] = function (box) {
    var stages = C.readinessStages, s = ws("prod-readiness");
    if (!s.stage) s.stage = "startup";
    function items() {
      var upTo = stages.map(function (x) { return x.id; }).indexOf(s.stage);
      return C.readiness.filter(function (r) { return stages.map(function (x) { return x.id; }).indexOf(r.stage) <= upTo; })
        .map(function (r) { return { r: r, st: App.readinessStatus(r, App.state.stack) }; }).filter(function (x) { return x.st !== "n/a"; });
    }
    function counts(list) { var c = { pass: 0, fail: 0, manual: 0 }; list.forEach(function (x) { c[x.st]++; }); return c; }
    function say() { var c = counts(items()); return (stages.filter(function (x) { return x.id === s.stage; })[0].label) + ": " + items().length + " items. " + c.pass + " in your stack, " + c.fail + " missing, " + c.manual + " set up alongside."; }
    function draw(b) {
      var list = items(), c = counts(list), stage = stages.filter(function (x) { return x.id === s.stage; })[0];
      b.appendChild(buttons("Company stage", stages.map(function (x) { return [x.id, x.label]; }), s.stage, "rd", function (v) { s.stage = v; again(box, draw, say); }));
      b.appendChild(h("p.widget-intro", null, stage.blurb + " Each stage includes the ones before it."));
      b.appendChild(h("div.readout", { "data-rd": "summary" },
        h("p", null, h("strong", null, list.length + " items"), " for " + stage.label + ": ",
          h("span.rd-pass", null, MARK.pass + " " + c.pass + " in your stack"), " · ", h("span.rd-fail", null, MARK.fail + " " + c.fail + " missing"), " · ",
          h("span.rd-manual", null, MARK.manual + " " + c.manual + " set up alongside")),
        h("p", null, "✓ and ✗ are checked against your picks on this page; ○ items are not something the picks model, so the checklist explains them instead.")));
      var areas = [];
      list.forEach(function (x) { if (areas.indexOf(x.r.area) === -1) areas.push(x.r.area); });
      areas.forEach(function (a) {
        b.appendChild(h("h4.rd-area", null, a));
        b.appendChild(h("ul.rd-list", null, list.filter(function (x) { return x.r.area === a; }).map(function (x) {
          return h("li.rd-item.rd-" + x.st, { "data-rd": x.r.id, "data-status": x.st },
            h("span.rd-mark", { "aria-hidden": "true" }, MARK[x.st]),
            h("div", null,
              h("strong", null, x.r.label), h("span.sr-only", null, " (" + WORD[x.st] + ")"),
              x.r.stage !== s.stage ? h("span.rd-stage", null, stages.filter(function (st) { return st.id === x.r.stage; })[0].label) : null,
              h("span.rd-why", null, x.r.why + (x.st === "fail" ? " Change the picks above to fix it." : "")),
              h("span.rd-links", null, x.r.nodes.slice(0, 3).map(function (id, i) { return [i ? " · " : "", learn(id, App.nodeName(id))]; }))));
        })));
      });
    }
    draw(box);
  };
})(window);
