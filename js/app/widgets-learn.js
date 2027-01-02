/* Widgets for the AI and Start here tabs. Static drawing plus controls, so motion off changes nothing. */
(function (root) {
  "use strict";
  var App = root.App, C = App.C, h = App.h;
  var W = App.widgets;
  function ws(id) { return (App.state.widget[id] = App.state.widget[id] || {}); }
  function learn(id, text) { return h("button.linkish", { type: "button", "data-focus-key": "learn:" + id, onclick: function (e) { App.Modal.open(id, { opener: e.currentTarget }); } }, text || "Explain " + App.nodeName(id)); }
  function redraw(box, fn) {
    var key = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-focus-key") : null;
    box.innerHTML = "";
    fn(box);
    if (key) { var el = box.querySelector('[data-focus-key="' + key + '"]'); if (el) el.focus(); }
  }
  function intro(box, id) { if (!box.querySelector(".widget-intro") && C.widgets[id].intro) box.appendChild(h("p.widget-intro", null, C.widgets[id].intro)); }

  function meter(x) {
    return h("span.meter", { "aria-hidden": "true" }, h("span", { style: { width: Math.round(Math.max(0, Math.min(1, x)) * 100) + "%" } }));
  }

  // ---------- shared with widgets-computers.js and widgets-llm.js ----------
  // Controls are built once and only the output is repainted, so a slider keeps its grip while you drag it.
  function choose(label, key, options, get, set) {
    var group = h("div.need-list", { role: "group", "aria-label": label }, h("span.muted", null, label));
    options.forEach(function (o) {
      group.appendChild(h("button.btn.small", { type: "button", "aria-pressed": get() === o[0] ? "true" : "false", "data-focus-key": key + ":" + o[0], onclick: function (e) {
        group.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b === e.currentTarget ? "true" : "false"); });
        set(o[0]);
      } }, o[1]));
    });
    return group;
  }
  /** Phones get their own, narrower drawing instead of one you have to scroll sideways. */
  function narrow() { return root.innerWidth <= 560; }
  if (root.matchMedia) root.matchMedia("(max-width: 560px)").addEventListener("change", function () { App.emit({ type: "widget" }); });
  var sayTimer = null;
  /** Read out the widget's conclusion once the slider has been still for a moment. */
  function sayResult(from) {
    clearTimeout(sayTimer);
    sayTimer = setTimeout(function () { var box = from.closest(".widget-body"), say = box && box.querySelector(".lab-say"); if (say) App.announce(say.textContent); }, 600);
  }
  function slider(key, min, max, step, get, set, text, name) {
    var out = h("span.lab-slider-text", null, text(get()));
    var input = h("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(get()), "data-focus-key": key, "aria-label": name || null, "aria-valuetext": text(get()),
      oninput: function (e) { set(+e.target.value); out.textContent = text(get()); e.target.setAttribute("aria-valuetext", text(get())); sayResult(e.target); } });
    return h("label.field", null, out, input);
  }
  /** An SVG figure in the editorial skin. draw(svg, S, arrow) where arrow(kind) is a marker url. */
  function fig(id, w, ht, title, desc, draw) {
    var S = root.SVGH;
    var svg = S.el("svg", { viewBox: "0 0 " + w + " " + ht, "class": "dd-svg" + (narrow() ? " narrow" : ""), role: "img", "aria-labelledby": id + "-t " + id + "-d", style: "min-width:" + (w <= 400 ? 260 : Math.min(w, 560)) + "px" });
    S.el("title", { id: id + "-t", text: title }, svg);
    S.el("desc", { id: id + "-d", text: desc }, svg);
    var defs = S.el("defs", null, svg);
    ["muted", "link", "accent"].forEach(function (k) {
      var m = S.el("marker", { id: id + "-m-" + k, viewBox: "0 0 8 6", refX: 7, refY: 3, markerWidth: 8, markerHeight: 6, markerUnits: "userSpaceOnUse", orient: "auto", "class": "dd-m-" + k }, defs);
      S.el("polygon", { points: "0 0, 8 3, 0 6" }, m);
    });
    S.el("rect", { width: "100%", height: "100%", "class": "dd-paper" }, svg);
    draw(svg, S, function (k) { return "url(#" + id + "-m-" + k + ")"; });
    return h("div.dd-fig", null, h("div.dd-svg-scroll", null, svg));
  }
  App.lab = { ws: ws, learn: learn, meter: meter, choose: choose, slider: slider, fig: fig, narrow: narrow };

  // ---------- pure functions (tested in the browser suite) ----------
  /** relevant: booleans in ranked order; total: relevant chunks that exist in the whole index. */
  App.retrievalMetrics = function (relevant, k, total) {
    var top = relevant.slice(0, k), found = 0, first = 0, dcg = 0, idcg = 0;
    top.forEach(function (r, i) { if (!r) return; found++; if (!first) first = i + 1; dcg += 1 / Math.log2(i + 2); });
    for (var j = 0; j < Math.min(total, k); j++) idcg += 1 / Math.log2(j + 2);
    return { hit: found ? 1 : 0, recall: total ? found / total : 0, precision: k ? found / k : 0,
      mrr: first ? 1 / first : 0, ndcg: idcg ? dcg / idcg : 0 };
  };
  /** score: 1 if a wins, 0.5 tie, 0 if b wins. */
  App.eloUpdate = function (a, b, score, k) {
    var ea = 1 / (1 + Math.pow(10, (b - a) / 400));
    var d = (k || 32) * (score - ea);
    return { a: a + d, b: b - d, expectedA: ea };
  };
  App.utf8Bits = function (text) {
    return Array.prototype.map.call(new TextEncoder().encode(text), function (b) { return { byte: b, bits: ("0000000" + b.toString(2)).slice(-8) }; });
  };

  // ---------- benchmarks ----------
  W["bench-table"] = function (box) {
    intro(box, "bench-table");
    box.appendChild(h("dl.bench-list", null, C.nodes["eval-benchmarks"].extras.benchmarks.map(function (b) {
      return [h("dt", null, b.name, " ", h("span.muted", null, b.by)), h("dd", null, b.measures, " ", h("span.muted", null, b.note))];
    })));
    box.appendChild(learn("eval-benchmarks", "How to read a benchmark score"));
  };

  // ---------- retrieval metrics ----------
  var CHUNKS = ["Refund policy", "Shipping times", "Refunds for gift cards", "Careers page", "Returns address", "Press release", "Refund timing by bank", "Cookie notice"];
  W["rag-metrics"] = function (box) {
    var s = ws("rag-metrics");
    if (!s.rel) { s.rel = [false, false, true, false, false, false, true, false]; s.k = 5; }
    redraw(box, function () {
      intro(box, "rag-metrics");
      box.appendChild(h("p", null, h("strong", null, "Question: "), "\"How do I get my money back?\""));
      box.appendChild(h("ol.rank-list", null, CHUNKS.map(function (c, i) {
        return h("li" + (i >= s.k ? ".cut" : ""), null, h("label", null,
          h("input", { type: "checkbox", checked: s.rel[i] ? "checked" : null, "data-focus-key": "rag:" + i,
            onchange: function (e) { s.rel[i] = e.target.checked; W["rag-metrics"](box); } }),
          " ", c, i >= s.k ? h("span.muted", null, " (below the cut)") : null));
      })));
      box.appendChild(h("label.field", null, "K = " + s.k + " chunks are sent to the model ",
        h("input", { type: "range", min: "1", max: "8", value: String(s.k), "data-focus-key": "rag:k",
          onchange: function (e) { s.k = +e.target.value; W["rag-metrics"](box); } })));
      var total = s.rel.filter(Boolean).length, m = App.retrievalMetrics(s.rel, s.k, total);
      var rows = [["hit", "Hit rate@K", m.hit, "Did at least one relevant chunk make the cut?"],
        ["recall", "Recall@K", m.recall, "Of all relevant chunks, how many made the cut?"],
        ["precision", "Precision@K", m.precision, "Of the chunks sent, how many are relevant?"],
        ["mrr", "MRR", m.mrr, "1 ÷ the position of the first relevant chunk."],
        ["ndcg", "NDCG@K", m.ndcg, "Are the relevant ones near the top?"]];
      box.appendChild(h("dl.metric-list", { "data-rag": "result" }, rows.map(function (r) {
        return [h("dt", null, r[1]), h("dd", { "data-metric": r[0] }, meter(r[2]), h("strong", null, r[2].toFixed(2)), " ", r[3])];
      })));
      box.appendChild(h("p.muted", null, total ? "One question only. Real scores average these over many questions." : "Nothing is marked relevant, so every metric is 0."));
      box.appendChild(learn("eval-rag"));
    });
  };

  // ---------- Elo ----------
  var PAIRS = [[0, 1], [0, 2], [1, 2]];
  var ANSWERS = ["A: short and correct", "B: long, friendly, one wrong fact", "C: correct with an example"];
  W["elo-arena"] = function (box) {
    var s = ws("elo-arena");
    if (!s.r) { s.r = [1500, 1500, 1500]; s.n = 0; }
    redraw(box, function () {
      intro(box, "elo-arena");
      var p = PAIRS[s.n % PAIRS.length];
      function vote(score, key, label) {
        return h("button.btn.small", { type: "button", "data-focus-key": "elo:" + key, onclick: function () {
          var u = App.eloUpdate(s.r[p[0]], s.r[p[1]], score, 32);
          s.r[p[0]] = u.a; s.r[p[1]] = u.b; s.n++;
          App.announce("Vote recorded. " + ANSWERS.map(function (a, i) { return a.charAt(0) + " " + Math.round(s.r[i]); }).join(", "));
          W["elo-arena"](box);
        } }, label);
      }
      box.appendChild(h("p", null, h("strong", null, "Match " + (s.n + 1) + ": "), ANSWERS[p[0]], "  vs  ", ANSWERS[p[1]]));
      box.appendChild(h("div.btn-row", null, vote(1, "first", ANSWERS[p[0]].charAt(0) + " is better"), vote(0.5, "tie", "Tie"), vote(0, "second", ANSWERS[p[1]].charAt(0) + " is better"),
        h("button.btn.small.ghost", { type: "button", "data-focus-key": "elo:reset", onclick: function () { s.r = null; W["elo-arena"](box); } }, "Reset")));
      var order = [0, 1, 2].sort(function (a, b) { return s.r[b] - s.r[a]; });
      box.appendChild(h("ol.elo-table", { "data-elo": "table" }, order.map(function (i) {
        // bar shows 1300-1700, the range a few dozen votes can reach
        return h("li", { "data-rating": String(Math.round(s.r[i])) }, meter((s.r[i] - 1300) / 400), h("strong", null, String(Math.round(s.r[i]))), " ", ANSWERS[i]);
      })));
      box.appendChild(learn("eval-pairwise"));
    });
  };

  // ---------- serving a model ----------
  // Illustration only: 30 tokens/s alone, 20 each for three, levelling off near 120 in total.
  App.batchRates = function (n) { var each = 120 / (3 + n); return { each: each, total: each * n }; };
  App.servingFit = function (billions, bytes, gpuGB) { var gb = billions * bytes; return { weightsGB: gb, gpus: Math.ceil(gb / gpuGB) }; };

  W["batching-sim"] = function (box) {
    var s = ws("batching-sim");
    if (!s.n) s.n = 1;
    redraw(box, function () {
      intro(box, "batching-sim");
      var r = App.batchRates(s.n);
      box.appendChild(h("label.field", null, "Requests in the batch: " + s.n + " ", h("input", { type: "range", min: "1", max: "16", value: String(s.n), "data-focus-key": "batch:n",
        oninput: function (e) { s.n = +e.target.value; W["batching-sim"](box); } })));
      box.appendChild(h("dl.metric-list", { "data-batch": "result", "data-each": r.each.toFixed(1), "data-total": r.total.toFixed(1) },
        h("dt", null, "Each person sees"), h("dd", null, meter(r.each / 30), h("strong", null, r.each.toFixed(1) + " tokens/s"), " a 300-token reply takes " + Math.round(300 / r.each) + " s"),
        h("dt", null, "The GPU produces"), h("dd", null, meter(r.total / 120), h("strong", null, r.total.toFixed(0) + " tokens/s"), " in total")));
      box.appendChild(learn("inf-batching"));
    });
  };

  var SIZES = [8, 70, 405], PRECISION = [[2, "16-bit"], [1, "8-bit"], [0.5, "4-bit"]], GPUS = [24, 80];
  W["gpu-fit"] = function (box) {
    var s = ws("gpu-fit");
    if (!s.size) { s.size = 70; s.bytes = 2; s.gpu = 80; }
    redraw(box, function () {
      intro(box, "gpu-fit");
      function choose(label, key, options) {
        return h("div.need-list", { role: "group", "aria-label": label }, h("span.muted", null, label), options.map(function (o) {
          return h("button.btn.small", { type: "button", "aria-pressed": s[key] === o[0] ? "true" : "false", "data-focus-key": "fit:" + key + ":" + o[0],
            onclick: function () {
              s[key] = o[0];
              var f = App.servingFit(s.size, s.bytes, s.gpu);
              App.announce("Weights " + f.weightsGB + " gigabytes, " + f.gpus + " GPU" + (f.gpus > 1 ? "s" : ""));
              W["gpu-fit"](box);
            } }, o[1]);
        }));
      }
      box.appendChild(choose("Parameters", "size", SIZES.map(function (n) { return [n, n + " billion"]; })));
      box.appendChild(choose("Precision", "bytes", PRECISION));
      box.appendChild(choose("Memory per GPU", "gpu", GPUS.map(function (n) { return [n, n + " GB"]; })));
      var f = App.servingFit(s.size, s.bytes, s.gpu);
      box.appendChild(h("p", { "data-fit": "result", "data-gpus": String(f.gpus) }, h("strong", null, f.weightsGB + " GB of weights: "),
        f.gpus === 1 ? "fits on one GPU, if the " + (s.gpu - f.weightsGB) + " GB left is enough for the KV cache." : "at least " + f.gpus + " GPUs, split between them (model parallelism)."));
      box.appendChild(learn("inf-quantization"));
    });
  };

  // ---------- bits ----------
  W["bit-view"] = function (box) {
    var s = ws("bit-view");
    if (s.text === undefined) s.text = "Hi é";
    redraw(box, function () {
      intro(box, "bit-view");
      box.appendChild(h("label.field", null, "Your text ", h("input", { type: "text", maxlength: "12", value: s.text, "data-focus-key": "bits:text",
        onchange: function (e) { s.text = e.target.value; W["bit-view"](box); } })));
      var bytes = App.utf8Bits(s.text);
      box.appendChild(h("ul.byte-list", { "data-bits": "list" }, bytes.map(function (b) { return h("li", null, h("code", null, b.bits), h("span.muted", null, " = " + b.byte)); })));
      box.appendChild(h("p.muted", { "data-bits": "count" }, Array.from(s.text).length + " characters, " + bytes.length + " bytes. Letters like é and emoji need more than one byte."));
      box.appendChild(learn("st-bits"));
    });
  };

  // ---------- need -> structure -> database ----------
  var NEEDS = [
    { id: "one", want: "Fetch one thing by its id", ex: "open my shopping cart", ds: "ds-hash", db: "Key-value store: DynamoDB, Valkey" },
    { id: "range", want: "Filter and sort related records", ex: "my orders since May", ds: "ds-btree", db: "Relational database: PostgreSQL" },
    { id: "history", want: "Keep everything that happened, in order", ex: "payment events, clicks", ds: "ds-log", db: "Event stream: Kafka, Kinesis" },
    { id: "rank", want: "Show who is on top", ex: "game leaderboard", ds: "ds-sorted-set", db: "In-memory store: Valkey sorted sets" },
    { id: "words", want: "Search text by words", ex: "find help articles about refunds", ds: "ds-inverted", db: "Search engine: OpenSearch" },
    { id: "near", want: "Find what is near me", ex: "drivers within 2 km", ds: "ds-geo", db: "PostGIS, or a geohash/H3 key" },
    { id: "links", want: "Follow relationships", ex: "people you may know", ds: "ds-graph", db: "Graph database: Neptune, Neo4j" },
    { id: "meaning", want: "Find things that mean something similar", ex: "answer from our documents", ds: "ds-vector", db: "Vector index: pgvector, OpenSearch" }
  ];
  W["need-explorer"] = function (box) {
    var s = ws("need-explorer");
    if (!s.need) s.need = "one";
    redraw(box, function () {
      intro(box, "need-explorer");
      box.appendChild(h("div.need-list", { role: "group", "aria-label": "What do you want?" }, NEEDS.map(function (n) {
        return h("button.btn.small", { type: "button", "aria-pressed": s.need === n.id ? "true" : "false", "data-focus-key": "need:" + n.id,
          onclick: function () { s.need = n.id; App.announce(n.want + ": " + App.nodeName(n.ds) + ", " + n.db); W["need-explorer"](box); } }, n.want);
      })));
      var n = NEEDS.filter(function (x) { return x.id === s.need; })[0];
      box.appendChild(h("div.need-path", { "data-need": "result" },
        h("div", null, h("span.muted", null, "For example"), h("strong", null, n.ex)),
        h("span", { "aria-hidden": "true" }, "→"),
        h("div", null, h("span.muted", null, "Shape"), h("strong", null, App.nodeName(n.ds))),
        h("span", { "aria-hidden": "true" }, "→"),
        h("div", null, h("span.muted", null, "Where it lives"), h("strong", null, n.db))));
      box.appendChild(learn(n.ds));
      box.appendChild(h("p.muted", null, "Most products start with one relational database and add another shape only when a want is not being met."));
    });
  };
})(window);
