/* Widgets for the Containers tab: isolation stacks, build cache, reconcile loop, scheduler, pod statuses. */
(function (root) {
  "use strict";
  var App = root.App, h = App.h, L = App.lab, W = App.widgets;

  // ---------- program / container / VM ----------
  // each column is a stack from top to bottom: [label, sub, kind]; shared layers span both columns
  var STACKS = {
    plain: { name: "Plain programs", cols: [["App A", "needs Node 24"], ["App B", "needs Node 18"]], own: [],
      shared: [["One set of libraries", "only one version fits", "bad"], ["Operating system", "shared"], ["Hardware", "shared"]],
      say: "Nothing is kept apart. Both apps use the same libraries, so they fight over versions, and either one can read the other's files or eat all the memory." },
    container: { name: "Containers", cols: [["App A", ""], ["App B", ""]], own: [["Libraries A", "Node 24"], ["Libraries B", "Node 18"]],
      shared: [["Operating system kernel", "shared: namespaces + cgroups keep them apart"], ["Hardware", "shared"]],
      say: "Each app brings its own libraries and sees only itself. The kernel is shared, so nothing has to boot: a container starts in well under a second and adds megabytes." },
    vm: { name: "Virtual machines", cols: [["App A", ""], ["App B", ""]], own: [["Libraries A", "Node 24"], ["Libraries B", "Node 18"]], os: true,
      shared: [["Hypervisor", "pretends to be hardware"], ["Hardware", "shared"]],
      say: "Each app gets a whole operating system of its own. That is the strongest wall, and the most repeated: gigabytes each, and a boot that takes seconds to a minute." }
  };
  W["isolation-stack"] = function (box) {
    var s = L.ws("isolation-stack");
    s.kind = s.kind || "container";
    var out = h("div", { "data-stack": "result" });
    box.appendChild(L.choose("Keep them apart with", "stack", Object.keys(STACKS).map(function (k) { return [k, STACKS[k].name]; }), function () { return s.kind; }, function (v) { s.kind = v; paint(); App.announce(STACKS[v].say); }));
    box.appendChild(out);
    box.appendChild(L.learn("ct-vm"));
    function paint() {
      var d = STACKS[s.kind], rows = [d.cols].concat(d.own.length ? [d.own] : [], d.os ? [[["Guest OS", "its own kernel"], ["Guest OS", "its own kernel"]]] : []);
      out.innerHTML = "";
      out.appendChild(L.fig("stack-fig", 360, 288, d.name, d.say, function (svg, S) {
        var bottom = 272, y = bottom - (rows.length + d.shared.length) * 48;
        function block(x, w, yy, label, sub, cls) {
          S.el("rect", { x: x, y: yy, width: w, height: 42, rx: 4, "class": "lab-cell " + (cls || "") }, svg);
          S.el("text", { x: x + w / 2, y: yy + (sub ? 19 : 25), "text-anchor": "middle", "class": "dd-name" }, svg).textContent = label;
          if (sub) S.el("text", { x: x + w / 2, y: yy + 33, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = sub;
        }
        if (d.own.length) [0, 1].forEach(function (c) { S.el("rect", { x: 8 + c * 176, y: y - 6, width: 168, height: rows.length * 48 + 6, rx: 8, "class": "dd-zone-security" }, svg); });
        rows.forEach(function (r, i) { r.forEach(function (c, k) { block(14 + k * 176, 156, y + i * 48, c[0], c[1], i === 0 ? "on" : ""); }); });
        d.shared.forEach(function (r, i) { block(8, 344, y + (rows.length + i) * 48, r[0], r[1], r[2] === "bad" ? "warn" : "flat"); });
      }));
      out.appendChild(h("p.readout.lab-say", null, d.say));
    }
    paint();
  };

  // ---------- build cache ----------
  var LINES = {
    good: [["FROM node:24-slim", 0, ""], ["COPY package*.json ./", 1, "deps"], ["RUN npm ci", 45, ""], ["COPY . .", 1, "code deps"], ["RUN npm run build", 12, ""]],
    bad: [["FROM node:24-slim", 0, ""], ["COPY . .", 1, "code deps"], ["RUN npm ci", 45, ""], ["RUN npm run build", 12, ""]]
  };
  /** Which lines are rebuilt after a change ("code", "deps" or "none"), and the total seconds. */
  App.layerBuild = function (order, change) {
    var broken = false, secs = 0;
    var lines = LINES[order].map(function (l) {
      if (l[2].split(" ").indexOf(change) !== -1) broken = true;
      if (broken) secs += l[1];
      return { text: l[0], secs: l[1], rebuilt: broken };
    });
    return { lines: lines, secs: secs };
  };
  W["layer-cache"] = function (box) {
    var s = L.ws("layer-cache");
    if (!s.order) { s.order = "bad"; s.change = "code"; }
    var out = h("div", { "data-cache": "result" });
    box.appendChild(L.choose("Dockerfile", "cache:order", [["bad", "Copy everything first"], ["good", "Dependencies first"]], function () { return s.order; }, function (v) { s.order = v; paint(true); }));
    box.appendChild(L.choose("You changed", "cache:change", [["code", "one line of code"], ["deps", "a dependency"], ["none", "nothing"]], function () { return s.change; }, function (v) { s.change = v; paint(true); }));
    box.appendChild(out);
    box.appendChild(L.learn("ct-build-cache"));
    function paint(say) {
      var r = App.layerBuild(s.order, s.change), other = App.layerBuild(s.order === "good" ? "bad" : "good", s.change).secs;
      out.innerHTML = "";
      out.setAttribute("data-secs", String(r.secs));
      out.appendChild(h("ol.layer-list", null, r.lines.map(function (l) {
        return h("li" + (l.rebuilt ? ".rebuilt" : ""), null, h("code", null, l.text), h("span", null, l.rebuilt ? "built again, " + l.secs + " s" : "from cache"));
      })));
      var text = r.secs === 0 ? "Every layer comes from the cache: instant." : "Build time: " + r.secs + " seconds.";
      if (say) App.announce(text);
      var gap = r.secs - other;   // a second or two either way is not a lesson
      out.appendChild(h("p.readout.lab-say", null, h("strong", null, text), gap > 2 ? " With the other order it would be " + other + ", because npm ci would not run again."
        : gap < -2 ? " With the other order it would be " + other + ", because npm ci would run again for nothing."
        : s.change === "none" ? "" : " The order makes no real difference here: npm ci has to run again either way."));
    }
    paint();
  };

  // ---------- reconcile loop ----------
  function copy(st) { return { want: st.want, next: st.next, down: st.down.slice(), pods: st.pods.map(function (p) { return { id: p.id, node: p.node, state: p.state }; }) }; }
  function leastBusy(st) {
    return ["A", "B", "C"].filter(function (n) { return st.down.indexOf(n) === -1; })
      .map(function (n) { return [n, st.pods.filter(function (p) { return p.node === n; }).length]; }).sort(function (a, b) { return a[1] - b[1]; }).map(function (x) { return x[0]; })[0];
  }
  App.cluster = {
    start: function () { return { want: 3, next: 4, down: [], pods: [["1", "A"], ["2", "B"], ["3", "C"]].map(function (p) { return { id: +p[0], node: p[1], state: "Running" }; }) }; },
    /** One decision. Returns { st, who, say }; who is null when nothing needs doing. Pure. */
    step: function (st0) {
      var st = copy(st0), lost = st.pods.filter(function (p) { return p.node && st.down.indexOf(p.node) !== -1; });
      if (lost.length) { st.pods = st.pods.filter(function (p) { return lost.indexOf(p) === -1; }); return { st: st, who: "Node controller", say: "Node " + lost[0].node + " has stopped reporting, so its " + lost.length + " pod" + (lost.length > 1 ? "s are" : " is") + " given up. (For real this takes about five minutes.)" }; }
      var gap = st.want - st.pods.length;
      if (gap > 0) { for (var i = 0; i < gap; i++) st.pods.push({ id: st.next++, node: null, state: "Pending" }); return { st: st, who: "ReplicaSet controller", say: "You want " + st.want + ", there are " + (st.want - gap) + ". It creates " + gap + " new pod" + (gap > 1 ? "s" : "") + ", without a home yet." }; }
      if (gap < 0) {
        var order = { Pending: 0, Starting: 1, Running: 2 };
        var go = st.pods.slice().sort(function (a, b) { return order[a.state] - order[b.state] || b.id - a.id; }).slice(0, -gap);
        st.pods = st.pods.filter(function (p) { return go.indexOf(p) === -1; });
        return { st: st, who: "ReplicaSet controller", say: "You want " + st.want + ", there are " + (st.want - gap) + ". It removes " + -gap + "." };
      }
      var homeless = st.pods.filter(function (p) { return !p.node; });
      if (homeless.length) {
        if (!leastBusy(st)) return { st: st, who: null, say: "No machine is up, so the pods stay Pending. Start a node again." };
        homeless.forEach(function (p) { p.node = leastBusy(st); p.state = "Starting"; });
        return { st: st, who: "Scheduler", say: "It gives " + homeless.map(function (p) { return "pod " + p.id + " to node " + p.node; }).join(", ") + ", the least busy choice." };
      }
      var cold = st.pods.filter(function (p) { return p.state === "Starting"; });
      if (cold.length) { cold.forEach(function (p) { p.state = "Running"; }); return { st: st, who: "Kubelet", say: "It pulls the image and starts " + cold.map(function (p) { return "pod " + p.id; }).join(", ") + "." }; }
      return { st: st, who: null, say: "You want " + st.want + " and " + st.want + " are running. Nothing to do, so it keeps watching." };
    }
  };
  W["reconcile-lab"] = function (box) {
    var s = L.ws("reconcile-lab");
    if (!s.st) { s.st = App.cluster.start(); s.msg = ["", "Three copies wanted, three running. Now break something."]; }
    var out = h("div", { "data-cluster": "result" });
    function did(who, say) { s.msg = [who || "", say]; paint(); App.announce((who ? who + " " : "") + say); }
    box.appendChild(L.slider("rec:want", 0, 6, 1, function () { return s.st.want; }, function (v) { s.st = copy(s.st); s.st.want = v; s.msg = ["You", "changed the file: " + v + " copies, please."]; paint(); }, function (v) { return "You want " + v + (v === 1 ? " copy" : " copies"); }, "Copies you want"));
    box.appendChild(h("div.btn-row", null,
      h("button.btn.small.primary", { type: "button", "data-focus-key": "rec:act", onclick: function () { var r = App.cluster.step(s.st); s.st = r.st; did(r.who && r.who + ":", r.say); } }, "Let Kubernetes act"),
      h("button.btn.small", { type: "button", "data-focus-key": "rec:kill", onclick: function () {
        var p = s.st.pods[0]; if (!p) { did("", "There is no pod to delete."); return; }
        s.st = copy(s.st); s.st.pods.shift(); did("You", "deleted pod " + p.id + " by hand.");
      } }, "Delete a pod"),
      h("button.btn.small.ghost", { type: "button", "data-focus-key": "rec:reset", onclick: function () { s.st = App.cluster.start(); box.querySelector("input[type=range]").value = "3"; box.querySelector(".lab-slider-text").textContent = "You want 3 copies"; did("", "Back to three copies on three machines."); } }, "Reset")));
    box.appendChild(out);
    box.appendChild(L.learn("kb-desired"));
    function pod(p) { return h("span.pod-chip.p-" + p.state.toLowerCase(), null, "pod " + p.id, h("small", null, p.state)); }
    function paint() {
      var st = s.st, run = st.pods.filter(function (p) { return p.state === "Running" && st.down.indexOf(p.node) === -1; }).length, home = st.pods.filter(function (p) { return !p.node; });
      var key = App.focusKeyOf(document.activeElement), refocus = out.contains(document.activeElement);
      out.innerHTML = "";
      out.setAttribute("data-running", String(run));
      out.appendChild(h("p.lab-count" + (run === st.want ? ".ok" : ""), null, "Want ", h("strong", null, String(st.want)), " \u00b7 running ", h("strong", null, String(run)), run === st.want ? " \u2713" : ""));
      out.appendChild(h("div.node-grid", null, ["A", "B", "C"].map(function (n) {
        var down = st.down.indexOf(n) !== -1;
        return h("div.node-box" + (down ? ".down" : ""), { "data-node-box": n }, h("div.node-head", null, h("strong", null, "Node " + n + (down ? " (down)" : "")),
          h("button.btn.small", { type: "button", "data-focus-key": "rec:node" + n, onclick: function () {
            s.st = copy(s.st);
            if (down) s.st.down = s.st.down.filter(function (x) { return x !== n; }); else s.st.down.push(n);
            did(down ? "You" : "Power cut:", down ? "started node " + n + " again." : "node " + n + " is gone, with everything on it.");
          } }, down ? "Start" : "Pull the plug")),
          h("div.pod-row", null, st.pods.filter(function (p) { return p.node === n; }).map(pod)));
      })));
      if (home.length) out.appendChild(h("div.pod-row.homeless", null, h("span.muted", null, "No machine yet:"), home.map(pod)));
      out.appendChild(h("p.readout.lab-say", null, s.msg[0] ? h("strong", null, s.msg[0] + " ") : null, s.msg[1]));
      if (refocus) App.restoreFocus(key);
    }
    paint();
  };

  // ---------- scheduler ----------
  /** Put n equal pods on 3 nodes of 4 CPU / 8 GB, emptiest first. */
  App.placePods = function (n, cpu, mem) {
    var nodes = [0, 1, 2].map(function () { return { pods: 0, cpu: 0, mem: 0 }; }), pending = 0;
    for (var i = 0; i < n; i++) {
      var fit = nodes.filter(function (x) { return x.cpu + cpu <= 4 + 1e-9 && x.mem + mem <= 8 + 1e-9; }).sort(function (a, b) { return a.pods - b.pods; })[0];
      if (!fit) { pending++; continue; }
      fit.pods++; fit.cpu += cpu; fit.mem += mem;
    }
    return { nodes: nodes, pending: pending };
  };
  W["scheduler-lab"] = function (box) {
    var s = L.ws("scheduler-lab");
    if (!s.n) { s.n = 7; s.cpu = 1.5; s.mem = 1; }
    var out = h("div", { "data-sched": "result" });
    function tell() { App.announce(out.querySelector(".lab-say").textContent); }
    box.appendChild(L.slider("sched:n", 1, 24, 1, function () { return s.n; }, function (v) { s.n = v; paint(); }, function (v) { return v + (v === 1 ? " pod" : " pods"); }, "Number of pods"));
    box.appendChild(L.choose("Each asks for CPU", "sched:cpu", [[0.25, "0.25"], [0.5, "0.5"], [1, "1"], [1.5, "1.5"], [2.5, "2.5"]], function () { return s.cpu; }, function (v) { s.cpu = v; paint(); tell(); }));
    box.appendChild(L.choose("and memory", "sched:mem", [[0.5, "0.5 GB"], [1, "1 GB"], [2, "2 GB"], [5, "5 GB"]], function () { return s.mem; }, function (v) { s.mem = v; paint(); tell(); }));
    box.appendChild(out);
    box.appendChild(L.learn("kb-requests"));
    function paint() {
      var r = App.placePods(s.n, s.cpu, s.mem), cpu = 0, mem = 0;
      r.nodes.forEach(function (n) { cpu += n.cpu; mem += n.mem; });
      out.innerHTML = "";
      out.setAttribute("data-pending", String(r.pending));
      out.appendChild(h("div.node-grid", null, r.nodes.map(function (n, i) {
        function bar(label, used, of, unit) { return h("div.cap-row", null, h("span", null, label), h("span.cap-num", null, used + " of " + of + unit), h("span.bar-track", { "aria-hidden": "true" }, h("span", { style: { width: used / of * 100 + "%" } }))); }
        return h("div.node-box", null, h("strong", null, "Node " + "ABC"[i] + ": " + n.pods + (n.pods === 1 ? " pod" : " pods")), bar("CPU", n.cpu, 4, ""), bar("Memory", n.mem, 8, " GB"));
      })));
      var tight = (4 - Math.max.apply(null, r.nodes.map(function (n) { return n.cpu; }))) < s.cpu, freeC = 12 - cpu, freeM = 24 - mem;
      out.appendChild(h("p.readout.lab-say", null, r.pending
        ? [h("strong", null, r.pending + (r.pending === 1 ? " pod stays" : " pods stay") + " Pending. "), "Together the nodes still have " + freeC + " CPU and " + freeM + " GB free, but no single node has enough " + (tight ? "CPU" : "memory") + " for one more. Ask for less, or add a node."]
        : [h("strong", null, "Everything fits. "), "Reserved: " + Math.round(cpu / 12 * 100) + "% of the CPU and " + Math.round(mem / 24 * 100) + "% of the memory. You pay for 100% of both."]));
    }
    paint();
  };

  // ---------- pod statuses ----------
  var STATUS = [
    ["Pending", "No machine can take it", "The scheduler has found no node with enough room, or a disk it needs is not ready.", "kubectl describe pod NAME", "Look for \u201c0/3 nodes are available\u201d. Lower the requests, add a node, or fix the volume.", "kb-scheduler"],
    ["ImagePullBackOff", "The image cannot be downloaded", "The name or tag is wrong, it was never pushed, or this cluster may not read that registry.", "kubectl describe pod NAME", "Copy the exact image name from the event and try docker pull with it. Then check the pull secret or node role.", "ct-registry"],
    ["CreateContainerConfigError", "Something it refers to is missing", "The pod names a ConfigMap, Secret or key that does not exist in this namespace.", "kubectl describe pod NAME", "The event names the missing one. Create it, or correct the spelling.", "k8s-config-secrets"],
    ["CrashLoopBackOff", "It starts, dies, and starts again", "Your app exits soon after starting. Kubernetes waits longer before each new try. The image itself is fine.", "kubectl logs NAME --previous", "Read the last lines: a missing variable, an unreachable database, or a liveness probe that gives up too early.", "kb-kubelet"],
    ["OOMKilled", "It used more memory than allowed", "The kernel stopped it at the memory limit. Exit code 137.", "kubectl describe pod NAME", "Is it a leak (steadily climbing) or simply too low a limit (high from the start)? Only the second is fixed by raising it.", "kb-requests"],
    ["Running, 0/1 ready", "It runs but does not get traffic", "The readiness probe is failing, so the Service leaves this pod out.", "kubectl describe pod NAME", "Check the probe's path and port, then whether the app is waiting for something such as its database.", "kb-probes"],
    ["Terminating (stuck)", "It will not go away", "The app ignores the stop signal, a finalizer is waiting, or its node is unreachable.", "kubectl get pod NAME -o yaml", "Wait for the grace period (30 s by default). Look for finalizers and check the node before forcing anything.", "ct-container"]
  ];
  App.podStatuses = STATUS;
  W["pod-doctor"] = function (box) {
    var s = L.ws("pod-doctor");
    if (s.i === undefined) s.i = 3;
    var out = h("div", { "data-doctor": "result" });
    box.appendChild(L.choose("Status", "doctor", STATUS.map(function (x, i) { return [i, x[0]]; }), function () { return s.i; }, function (v) { s.i = v; paint(); App.announce(STATUS[v][0] + ": " + STATUS[v][1]); }));
    box.appendChild(out);
    function paint() {
      var x = STATUS[s.i], pull = ["Scheduled", "Image pulled", "Config found", "Started", "Stays up", "Ready"], fail = [0, 1, 2, 4, 4, 5, -1][s.i];
      out.innerHTML = "";
      out.appendChild(h("h4.lab-h", null, x[1]));
      if (fail >= 0) out.appendChild(h("ol.pod-path", { "aria-label": "How far it got" }, pull.map(function (p, i) { return h("li" + (i < fail ? ".done" : i === fail ? ".stuck" : ""), null, p, h("span.sr-only", null, i < fail ? ": done" : i === fail ? ": stopped here" : ": not reached")); })));
      out.appendChild(h("dl.pa-grid", null, h("dt", null, "Meaning"), h("dd", null, x[2]), h("dt", null, "Ask it"), h("dd", null, h("code", null, x[3])), h("dt", null, "Then"), h("dd", null, x[4])));
      out.appendChild(L.learn(x[5]));
    }
    paint();
  };
})(window);
