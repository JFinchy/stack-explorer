/* Infrastructure widgets for Kubernetes and production readiness:
   one request's path inside the cluster (per service mesh), pods/nodes autoscaling (per node provisioning),
   and the production readiness checklist scored against the current stack. Pure models are exposed on App. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, SE = App.SE, h = App.h, S = root.SVGH;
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
  function cpDrawBox(svg, x, y, w, hgt, role, tag, name, sub) {
    var g = S.el("g", { "class": "dd-node role-" + role }, svg);
    S.el("rect", { x: x, y: y, width: w, height: hgt, rx: 6, "class": "dd-node-mask" }, g);
    S.el("rect", { x: x, y: y, width: w, height: hgt, rx: 6, "class": "dd-node-box" }, g);
    var tw = Math.max(24, Math.ceil((tag.length * 7 * 0.74 + 8) / 4) * 4);
    S.el("rect", { x: x + 8, y: y + 6, width: tw, height: 11, rx: 2, "class": "dd-tag-box" }, g);
    S.el("text", { x: x + 8 + tw / 2, y: y + 14, "text-anchor": "middle", "class": "dd-tag-text" }, g).textContent = tag;
    S.el("text", { x: x + w / 2, y: y + 31, "text-anchor": "middle", "class": "dd-name", style: "font-size:11px" }, g).textContent = name;
    if (sub) S.el("text", { x: x + w / 2, y: y + 45, "text-anchor": "middle", "class": "dd-sub" }, g).textContent = sub;
  }
  function cpDrawZone(svg, x, y, w, hgt, label, mw, security) {
    S.el("rect", { x: x, y: y, width: w, height: hgt, rx: 8, "class": "dd-zone" + (security ? " dd-zone-security" : "") }, svg);
    S.el("rect", { x: x + 12, y: y + 4, width: mw, height: 12, rx: 2, "class": "dd-zone-mask" }, svg);
    S.el("text", { x: x + 12 + mw / 2, y: y + 13, "text-anchor": "middle", "class": "dd-zone-label" }, svg).textContent = label;
  }
  function cpDrawLbl(svg, cx, y, text, cls) {
    var mw = Math.ceil((text.length * 8 * 0.62 + 10) / 4) * 4;
    S.el("rect", { x: Math.round(cx - mw / 2), y: y, width: mw, height: 14, rx: 2, "class": "dd-lbl-mask" }, svg);
    S.el("text", { x: cx, y: y + 10, "text-anchor": "middle", "class": "dd-lbl-text" + (cls ? " " + cls : "") }, svg).textContent = text;
  }
  function clusterPathSvg(meshId, m) {
    var Wd = 684, H = 280;
    var svg = S.el("svg", {
      viewBox: "0 0 " + Wd + " " + H, "class": "dd-svg", role: "img",
      "aria-labelledby": "cp-svg-title cp-svg-desc",
      style: "min-width:" + Wd + "px"
    });
    S.el("title", { id: "cp-svg-title" }, svg).textContent = "Cluster request path: " + App.nodeName(meshId);
    S.el("desc", { id: "cp-svg-desc" }, svg).textContent = m.path.length + " hops from load balancer to payments pod; mTLS: " + m.features.mtls;
    var defs = S.el("defs", null, svg);
    [["muted", "dd-m-muted"], ["link", "dd-m-link"], ["accent", "dd-m-accent"]].forEach(function (pair) {
      var mk = S.el("marker", { id: "cp-m-" + pair[0], viewBox: "0 0 8 6", refX: 7, refY: 3, markerWidth: 8, markerHeight: 6, orient: "auto", "class": pair[1] }, defs);
      S.el("polygon", { points: "0 0, 8 3, 0 6" }, mk);
    });
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);

    if (meshId === "mesh-none") {
      cpDrawZone(svg, 160, 24, 504, 184, "EKS CLUSTER · PLAIN HTTP (NO MESH)", 236, false);
      S.el("path", { d: "M 124,116 H 176", "class": "dd-edge-link", "marker-end": "url(#cp-m-link)" }, svg);
      S.el("path", { d: "M 304,116 H 352", "class": "dd-edge", "marker-end": "url(#cp-m-muted)" }, svg);
      S.el("path", { d: "M 484,116 H 532", "class": "dd-edge-async", "marker-end": "url(#cp-m-muted)" }, svg);
      cpDrawLbl(svg, 150, 92, "IP TARGET", "link");
      cpDrawLbl(svg, 328, 92, "DNS", "");
      cpDrawLbl(svg, 508, 92, "HTTP", "");
      cpDrawBox(svg, 20, 86, 104, 56, "input", "LB", "ALB", "pod IP target");
      cpDrawBox(svg, 176, 86, 128, 56, "backend", "POD", "orders app", "app TLS only");
      cpDrawBox(svg, 352, 86, 132, 56, "store", "K8S", "Svc payments", "kube-proxy VIP");
      cpDrawBox(svg, 532, 86, 120, 56, "backend", "POD", "payments", "plain HTTP in");
    } else if (meshId === "mesh-istio-ambient") {
      cpDrawZone(svg, 148, 20, 156, 192, "NODE · ORDERS", 100, false);
      cpDrawZone(svg, 516, 20, 148, 192, "NODE · PAYMENTS", 112, false);
      S.el("path", { d: "M 116,88 H 160", "class": "dd-edge-link", "marker-end": "url(#cp-m-link)" }, svg);
      S.el("path", { d: "M 204,116 V 146", "class": "dd-edge", "marker-end": "url(#cp-m-muted)" }, svg);
      S.el("path", { d: "M 248,146 V 116", "class": "dd-edge", "marker-end": "url(#cp-m-muted)" }, svg);
      S.el("path", { d: "M 292,88 H 356", "class": "dd-edge-accent", "marker-end": "url(#cp-m-accent)" }, svg);
      S.el("path", { d: "M 468,88 H 528", "class": "dd-edge-accent", "marker-end": "url(#cp-m-accent)" }, svg);
      S.el("path", { d: "M 590,116 V 146", "class": "dd-edge", "marker-end": "url(#cp-m-muted)" }, svg);
      cpDrawLbl(svg, 136, 62, "TLS", "link");
      cpDrawLbl(svg, 324, 62, "HBONE", "accent");
      cpDrawLbl(svg, 496, 62, "mTLS", "accent");
      cpDrawBox(svg, 16, 60, 100, 56, "input", "INGRESS", "ALB → GW", "edge entry");
      cpDrawBox(svg, 160, 60, 132, 56, "focal", "ZTUNNEL", "node ztunnel", "L4 HBONE mTLS");
      cpDrawBox(svg, 160, 146, 132, 56, "backend", "POD", "orders app", "no sidecar");
      cpDrawBox(svg, 356, 60, 112, 56, "focal", "L7", "waypoint", "90/10 + retry");
      cpDrawBox(svg, 528, 60, 124, 56, "focal", "ZTUNNEL", "node ztunnel", "SPIFFE check");
      cpDrawBox(svg, 528, 146, 124, 56, "backend", "POD", "payments app", "no sidecar");
    } else {
      var proxyName = meshId === "mesh-linkerd" ? "linkerd-proxy" : "Envoy sidecar";
      var entryName = meshId === "mesh-linkerd" ? "ALB" : "ALB → GW";
      cpDrawZone(svg, 150, 20, 272, 192, "POD · ORDERS (CO-LOCATED)", 184, false);
      cpDrawZone(svg, 506, 20, 160, 192, "POD · PAYMENTS", 112, false);
      S.el("path", { d: "M 108,88 H 162", "class": "dd-edge-link", "marker-end": "url(#cp-m-link)" }, svg);
      S.el("path", { d: "M 219,116 V 146", "class": "dd-edge", "marker-end": "url(#cp-m-muted)" }, svg);
      S.el("path", { d: "M 276,174 H 296", "class": "dd-edge", "marker-end": "url(#cp-m-muted)" }, svg);
      S.el("path", { d: "M 410,174 H 456 Q 464,174 464,166 V 96 Q 464,88 472,88 H 518", "class": "dd-edge-accent", "marker-end": "url(#cp-m-accent)" }, svg);
      S.el("path", { d: "M 586,116 V 146", "class": "dd-edge", "marker-end": "url(#cp-m-muted)" }, svg);
      cpDrawLbl(svg, 132, 62, "TLS", "link");
      cpDrawLbl(svg, 464, 60, "mTLS · SPIFFE", "accent");
      cpDrawBox(svg, 12, 60, 96, 56, "input", "INGRESS", entryName, "external");
      cpDrawBox(svg, 162, 60, 114, 56, "focal", "SIDECAR", proxyName, "inbound mTLS");
      cpDrawBox(svg, 162, 146, 114, 56, "backend", "APP", "orders app", "local HTTP");
      cpDrawBox(svg, 296, 146, 114, 56, "focal", "SIDECAR", proxyName, "outbound L7");
      cpDrawBox(svg, 518, 60, 136, 56, "focal", "SIDECAR", proxyName, "verifies caller");
      cpDrawBox(svg, 518, 146, 136, 56, "backend", "APP", "payments app", "no cert code");
    }

    // Legend strip
    var ly = 232;
    S.el("line", { x1: 16, y1: ly, x2: Wd - 16, y2: ly, "class": "dd-legend-rule" }, svg);
    S.el("text", { x: 16, y: ly + 24, "class": "dd-legend-head" }, svg).textContent = "LEGEND";
    [
      { kind: "box", cls: "role-focal", x: 88, txt: "Mesh proxy (mTLS)" },
      { kind: "box", cls: "role-backend", x: 244, txt: "App container" },
      { kind: "line", cls: "dd-edge-accent", x: 376, txt: "Encrypted mTLS" },
      { kind: "line", cls: "dd-edge", x: 520, txt: "Local / plain" }
    ].forEach(function (it) {
      if (it.kind === "box") S.el("rect", { x: it.x, y: ly + 15, width: 18, height: 12, rx: 3, "class": "dd-node-box", style: it.cls === "role-focal" ? "fill:var(--dd-accent-tint);stroke:var(--dd-accent)" : "fill:#161f3b;stroke:var(--dd-ink)" }, svg);
      else S.el("line", { x1: it.x, y1: ly + 21, x2: it.x + 20, y2: ly + 21, "class": it.cls }, svg);
      S.el("text", { x: it.x + 26, y: ly + 24, "class": "dd-legend-txt" }, svg).textContent = it.txt;
    });
    return svg;
  }
  W["cluster-path"] = function (box) {
    var opts = C.pickers.mesh.options, s = ws("cluster-path");
    if (s.seen !== pick("mesh") || opts.indexOf(s.m) === -1) { s.m = pick("mesh") || "mesh-none"; s.seen = pick("mesh"); }   // follow the picker when it changes
    function say() { var m = ex(s.m).mesh; return App.nodeName(s.m) + ": " + m.path.length + " hops, " + m.path.filter(function (p) { return p.kind === "proxy"; }).length + " proxies. mTLS: " + m.features.mtls + "."; }
    function draw(b) {
      var m = ex(s.m).mesh;
      b.appendChild(buttons("Service mesh", opts.map(function (id) { return [id, C.nodes[id].short + (id === pick("mesh") ? " (your pick)" : "")]; }), s.m, "cp", function (v) { s.m = v; again(box, draw, say); }));
      b.appendChild(h("div.dd-fig", null,
        h("div.dd-svg-scroll", { "data-cp": "path" }, clusterPathSvg(s.m, m)),
        h("ol.sr-only", null, m.path.map(function (p) {
          return h("li", null, KIND_LABEL[p.kind] + ": " + p.at + " — " + p.does);
        }))));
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
  function k8sScaleSvg(s, r) {
    var p = ex(s.mode).provision || { nodeReadyS: 60, podStartS: 10, perPod: false };
    var Wd = 676;
    var rows = r.perPod ? Math.ceil(r.desired / 8) : Math.ceil(r.nodes / 3);
    var clusterY = 92;
    var innerH = r.perPod ? (36 + rows * 48 + (rows - 1) * 12 + 16) : (36 + rows * 88 + (rows - 1) * 12 + 16);
    var barY = clusterY + innerH + 16;
    var legendY = barY + 52;
    var H = legendY + 48;

    var aria = r.perPod
      ? r.desired + " pods, each in its own micro-VM"
      : r.nodes + " nodes: " + r.onExisting + " pods on existing nodes, " + r.pending + " waiting for new nodes";
    var svg = S.el("svg", {
      viewBox: "0 0 " + Wd + " " + H, "class": "dd-svg",
      "data-ks": "grid", role: "img",
      "aria-labelledby": "ks-svg-title ks-svg-desc",
      style: "min-width:" + Wd + "px"
    });
    S.el("title", { id: "ks-svg-title" }, svg).textContent = "Kubernetes autoscaling: " + App.nodeName(s.mode);
    S.el("desc", { id: "ks-svg-desc" }, svg).textContent = aria;
    var defs = S.el("defs", null, svg);
    var mk = S.el("marker", { id: "ks-m-muted", viewBox: "0 0 8 6", refX: 7, refY: 3, markerWidth: 8, markerHeight: 6, orient: "auto", "class": "dd-m-muted" }, defs);
    S.el("polygon", { points: "0 0, 8 3, 0 6" }, mk);
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);

    // 1. Top control row: Traffic -> HPA -> Provisioner
    S.el("path", { d: "M 164,44 H 204", "class": "dd-edge", "marker-end": "url(#ks-m-muted)" }, svg);
    S.el("path", { d: "M 412,44 H 452", "class": "dd-edge", "marker-end": "url(#ks-m-muted)" }, svg);
    cpDrawBox(svg, 20, 16, 144, 56, "input", "LOAD", s.rps.toLocaleString("en-US") + " req/s", "100 rps / pod max");
    cpDrawBox(svg, 204, 16, 208, 56, s.hpa ? "backend" : "focal", "HPA",
      s.hpa ? "70% CPU → " + r.desired + " pods" : "HPA off · fixed " + K.min,
      s.hpa ? "30s scale decision" : "excess waits / 503");
    cpDrawBox(svg, 452, 16, 204, 56, r.pending > 0 ? "focal" : "store", "NODE",
      C.nodes[s.mode].short,
      r.perPod ? "1 pod / μVM (" + p.podStartS + "s)" : "node +" + p.nodeReadyS + "s · pod +" + p.podStartS + "s");

    // 2. Cluster containment zone
    var zoneLbl = r.perPod ? "EKS FARGATE · PER-POD MICRO-VMS" : "EKS CLUSTER · EC2 WORKER NODES (" + K.nodePods + " POD SLOTS / NODE)";
    cpDrawZone(svg, 20, clusterY, Wd - 40, innerH, zoneLbl, r.perPod ? 228 : 300, r.overloaded);

    if (r.perPod) {
      for (var i = 0; i < r.desired; i++) {
        var col = i % 8, row = Math.floor(i / 8);
        var vx = 36 + col * 76, vy = clusterY + 36 + row * 60;
        S.el("rect", { x: vx, y: vy, width: 68, height: 48, rx: 6, "class": "dd-vm" }, svg);
        S.el("text", { x: vx + 34, y: vy + 14, "text-anchor": "middle", "class": "dd-tag-text" }, svg).textContent = "μVM " + (i + 1);
        var st = i < K.min ? "run" : "new";
        S.el("rect", { x: vx + 24, y: vy + 20, width: 20, height: 20, rx: 4, "class": "ks-pod ks-" + st + " dd-pod-" + st }, svg);
      }
    } else {
      var placed = 0;
      for (var n = 0; n < r.nodes; n++) {
        var ncol = n % 3, nrow = Math.floor(n / 3);
        var nx = 36 + ncol * 204, ny = clusterY + 36 + nrow * 100;
        var isNew = n >= K.startNodes;
        S.el("rect", { x: nx, y: ny, width: 192, height: 88, rx: 8, "class": isNew ? "dd-host-new" : "dd-host" }, svg);
        var nTag = isNew ? "NEW +" + p.nodeReadyS + "s" : "NODE " + (n + 1);
        var ntw = Math.max(48, Math.ceil((nTag.length * 7 * 0.74 + 10) / 4) * 4);
        S.el("rect", { x: nx + 10, y: ny + 8, width: ntw, height: 14, rx: 2, "class": "dd-tag-box" }, svg);
        S.el("text", { x: nx + 10 + ntw / 2, y: ny + 18, "text-anchor": "middle", "class": "dd-tag-text", style: isNew ? "fill:var(--dd-accent)" : "" }, svg).textContent = nTag;

        var usedInNode = Math.min(K.nodePods, Math.max(0, r.desired - placed));
        S.el("text", { x: nx + 180, y: ny + 18, "text-anchor": "end", "class": "dd-sub" }, svg).textContent = usedInNode + "/" + K.nodePods + " pods";

        for (var k = 0; k < K.nodePods; k++) {
          var px = nx + 14 + k * 24, py = ny + 40;
          if (placed < r.desired) {
            var pst = placed < K.min ? "run" : isNew ? "pend" : "new";
            S.el("rect", { x: px, y: py, width: 20, height: 20, rx: 4, "class": "ks-pod ks-" + pst + " dd-pod-" + pst }, svg);
            placed++;
          } else {
            S.el("rect", { x: px, y: py, width: 20, height: 20, rx: 4, "class": "dd-slot-empty" }, svg);
          }
        }
        S.el("text", { x: nx + 14, y: ny + 76, "class": "dd-sub" }, svg).textContent = isNew ? "pending until EC2 joins" : "existing VPC CNI capacity";
      }
    }

    // 3. Scale-up timing breakdown bar
    var bw = Wd - 40, bh = 28;
    S.el("rect", { x: 20, y: barY, width: bw, height: bh, rx: 4, "class": "dd-tbar-bg" }, svg);
    if (r.readyS > 0) {
      var hpaW = Math.round(bw * (K.hpaS / r.readyS) * 0.72);
      var nodeW = r.pending > 0 ? Math.round(bw * (p.nodeReadyS / r.readyS) * 0.72) : 0;
      var podW = Math.round(bw * (p.podStartS / r.readyS) * 0.72);
      var curX = 24;
      S.el("rect", { x: curX, y: barY + 4, width: hpaW, height: 20, rx: 3, "class": "dd-tbar-hpa" }, svg);
      S.el("text", { x: curX + hpaW / 2, y: barY + 17, "text-anchor": "middle", "class": "dd-sub", style: "fill:var(--dd-ink)" }, svg).textContent = "HPA " + K.hpaS + "s";
      curX += hpaW + 4;
      if (nodeW > 0) {
        S.el("rect", { x: curX, y: barY + 4, width: nodeW, height: 20, rx: 3, "class": "dd-tbar-node" }, svg);
        S.el("text", { x: curX + nodeW / 2, y: barY + 17, "text-anchor": "middle", "class": "dd-sub", style: "fill:var(--dd-ink)" }, svg).textContent = "Node +" + p.nodeReadyS + "s";
        curX += nodeW + 4;
      }
      S.el("rect", { x: curX, y: barY + 4, width: Math.max(56, podW), height: 20, rx: 3, "class": "dd-tbar-pod" }, svg);
      S.el("text", { x: curX + Math.max(56, podW) / 2, y: barY + 17, "text-anchor": "middle", "class": "dd-sub", style: "fill:var(--dd-ink)" }, svg).textContent = "Pod +" + p.podStartS + "s";
    }
    var sumTxt = r.overloaded ? "OVERLOADED (> " + r.capacity + " req/s max)" : (r.readyS ? "Ready in " + r.readyS + "s" : "No scale-up needed");
    S.el("text", { x: Wd - 28, y: barY + 18, "text-anchor": "end", "class": "dd-lbl-text" + (r.overloaded || r.pending > 0 ? " accent" : "") }, svg).textContent = sumTxt;

    // 4. Horizontal bottom legend strip (NOTE: never use .ks-pend here — reserved for actual pending pods!)
    S.el("line", { x1: 20, y1: legendY, x2: Wd - 20, y2: legendY, "class": "dd-legend-rule" }, svg);
    S.el("text", { x: 20, y: legendY + 24, "class": "dd-legend-head" }, svg).textContent = "LEGEND";
    var leg = [
      { cls: "dd-pod-run", x: 92, txt: "Running pod" },
      { cls: "dd-pod-new", x: 212, txt: "Starting pod" }
    ];
    if (!r.perPod) {
      leg.push({ cls: "dd-pod-pend", x: 340, txt: "Pending (needs node)" });
      leg.push({ cls: "dd-slot-empty", x: 516, txt: "Free slot" });
    }
    leg.forEach(function (it) {
      S.el("rect", { x: it.x, y: legendY + 14, width: 14, height: 14, rx: 3, "class": it.cls }, svg);
      S.el("text", { x: it.x + 22, y: legendY + 24, "class": "dd-legend-txt" }, svg).textContent = it.txt;
    });
    return svg;
  }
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
      b.appendChild(h("div.dd-fig", null, h("div.dd-svg-scroll", null, k8sScaleSvg(s, r))));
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
