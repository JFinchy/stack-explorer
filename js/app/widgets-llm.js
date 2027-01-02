/* Widgets that open up a language model (tokens, attention, sampling, training) and the eval charts.
   The maths is real and runs here; only the tiny models, scores and labels it works on are made up. */
(function (root) {
  "use strict";
  var App = root.App, h = App.h, L = App.lab, W = App.widgets;
  function pct(x) { var v = x * 100; return (v > 0 && v < 1 ? "<1" : v > 99 && v < 100 ? ">99" : String(Math.round(v))) + "%"; }
  function softmax(xs) {
    var top = Math.max.apply(null, xs), e = xs.map(function (x) { return Math.exp(x - top); }), sum = e.reduce(function (a, b) { return a + b; }, 0);
    return e.map(function (x) { return x / sum; });
  }
  App.softmax = softmax;
  function bars(rows) {   // rows: [label, share 0-1, text, cls]
    return h("dl.bar-list", null, rows.map(function (r) {
      return h("div" + (r[3] || ""), null, h("dt", null, r[0]), h("dd", null, h("span.bar-track", { "aria-hidden": "true" }, h("span", { style: { width: r[1] * 100 + "%" } })), h("strong", null, r[2])));
    }));
  }

  // ---------- byte-pair encoding ----------
  function toBytes(t) { return Array.prototype.slice.call(new TextEncoder().encode(t)); }
  function glue(seq, a, b, id) {
    var out = [];
    for (var i = 0; i < seq.length; i++) { if (i < seq.length - 1 && seq[i] === a && seq[i + 1] === b) { out.push(id); i++; } else out.push(seq[i]); }
    return out;
  }
  App.bpe = {
    /** words: [[text, count]]. Returns the state after up to n merges. Ties go to the pair seen first. */
    train: function (words, n) {
      var ws = words.map(function (w) { return { count: w[1], seq: toBytes(w[0]) }; }), merges = [], pairs;
      function countPairs() {
        var seen = {}, list = [];
        ws.forEach(function (w) {
          for (var i = 0; i < w.seq.length - 1; i++) {
            var k = w.seq[i] + "," + w.seq[i + 1];
            if (!seen[k]) { seen[k] = { a: w.seq[i], b: w.seq[i + 1], count: 0 }; list.push(seen[k]); }
            seen[k].count += w.count;
          }
        });
        return list.map(function (p, i) { return [p, i]; }).sort(function (x, y) { return y[0].count - x[0].count || x[1] - y[1]; }).map(function (x) { return x[0]; });
      }
      pairs = countPairs();
      while (merges.length < n && pairs.length) {
        var m = { a: pairs[0].a, b: pairs[0].b, count: pairs[0].count, id: 256 + merges.length };
        merges.push(m);
        ws.forEach(function (w) { w.seq = glue(w.seq, m.a, m.b, m.id); });
        pairs = countPairs();
      }
      return { words: ws, merges: merges, pairs: pairs };
    },
    encode: function (text, merges) { return merges.reduce(function (seq, m) { return glue(seq, m.a, m.b, m.id); }, toBytes(text)); },
    bytesOf: function (id, merges) { if (id < 256) return [id]; var m = merges[id - 256]; return App.bpe.bytesOf(m.a, merges).concat(App.bpe.bytesOf(m.b, merges)); },
    /** Readable piece: text where the bytes form characters, otherwise the byte in hex. */
    show: function (id, merges) {
      var b = App.bpe.bytesOf(id, merges), t = new TextDecoder().decode(new Uint8Array(b));
      return t.indexOf("\ufffd") !== -1 ? b.map(function (x) { return "0x" + ("0" + x.toString(16)).slice(-2).toUpperCase(); }).join(" ") : t.replace(/ /g, "\u2423");
    }
  };
  var SAMPLE = [["low", 5], ["lower", 2], ["newest", 6], ["widest", 3]];
  App.bpe.SAMPLE = SAMPLE;

  W["bpe-lab"] = function (box) {
    var s = L.ws("bpe-lab");
    if (s.n === undefined) { s.n = 0; s.text = "lowest"; }
    var out = h("div", { "data-bpe": "train" }), enc = h("div", { "data-bpe": "encode" });
    var max = App.bpe.train(SAMPLE, 99).merges.length;
    function go(n) { s.n = Math.max(0, Math.min(max, n)); paint(); var t = App.bpe.train(SAMPLE, s.n), m = t.merges[s.n - 1]; App.announce(m ? "New piece: " + App.bpe.show(m.id, t.merges) + ", number " + m.id : "Back to single letters"); }
    var next = h("button.btn.small.primary", { type: "button", "data-focus-key": "bpe:merge", onclick: function () { go(s.n + 1); } }, "Glue the top pair");
    box.appendChild(h("h4.lab-h", null, "1. Learn the pieces"));
    box.appendChild(h("div.btn-row", null, next,
      h("button.btn.small", { type: "button", "data-focus-key": "bpe:four", onclick: function () { go(4); } }, "Jump to 4 merges"),
      h("button.btn.small.ghost", { type: "button", "data-focus-key": "bpe:reset", onclick: function () { go(0); } }, "Start over")));
    box.appendChild(out);
    box.appendChild(h("h4.lab-h", null, "2. Use them on new text"));
    box.appendChild(h("label.field", null, "Your text ", h("input", { type: "text", maxlength: "24", value: s.text, autocomplete: "off", spellcheck: "false", "data-focus-key": "bpe:text", oninput: function (e) { s.text = e.target.value; paintEnc(); } })));
    box.appendChild(enc);
    box.appendChild(h("div.btn-row", null, L.learn("llm-bpe", "Explain the algorithm"), L.learn("llm-token-quirks", "Why this makes spelling hard")));
    function pieces(seq, merges, fresh) {
      return h("span.tok-row", null, seq.map(function (id) { return h("span.tok" + (id > 255 ? ".made" : "") + (id === fresh ? ".fresh" : ""), { title: "Token " + id }, App.bpe.show(id, merges)); }));
    }
    function paint() {
      var t = App.bpe.train(SAMPLE, s.n), fresh = s.n ? 255 + s.n : -1, last = t.merges[s.n - 1];
      next.setAttribute("aria-disabled", t.pairs.length ? "false" : "true");
      out.innerHTML = "";
      out.setAttribute("data-merges", String(s.n));
      out.appendChild(h("div.bpe-grid", null,
        h("div", null, h("p.lab-cap", null, "The sample, as pieces"),
          h("ul.bpe-words", null, t.words.map(function (w) { return h("li", null, h("span.muted", null, w.count + "\u00d7"), pieces(w.seq, t.merges, fresh)); }))),
        h("div", null, h("p.lab-cap", null, t.pairs.length ? "Most common neighbours" : "No pairs left: every word is one piece"),
          bars(t.pairs.slice(0, 4).map(function (p, i) { return [App.bpe.show(p.a, t.merges) + " + " + App.bpe.show(p.b, t.merges), p.count / 16, p.count + "\u00d7", i === 0 ? ".top" : ""]; }))),
        h("div", null, h("p.lab-cap", null, "Rules learned, in order"),
          t.merges.length ? h("ol.bpe-rules", null, t.merges.map(function (m) { return h("li", null, h("code", null, App.bpe.show(m.a, t.merges) + " + " + App.bpe.show(m.b, t.merges) + " \u2192 " + App.bpe.show(m.id, t.merges)), h("span.muted", null, " #" + m.id)); }))
            : h("p.muted", null, "None yet. Numbers 0 to 255 are taken by single bytes, so the first new piece is 256."))));
      if (last) out.appendChild(h("p.readout.lab-say", null, "\u201c" + App.bpe.show(last.a, t.merges) + "\u201d and \u201c" + App.bpe.show(last.b, t.merges) + "\u201d stood together " + last.count + " times. No pair was more common, so they became token " + last.id + "."));
      paintEnc();
    }
    function paintEnc() {
      var merges = App.bpe.train(SAMPLE, s.n).merges, ids = App.bpe.encode(s.text, merges), n = toBytes(s.text).length;
      enc.innerHTML = "";
      enc.setAttribute("data-ids", ids.join(","));
      enc.appendChild(h("div.tok-out", null, ids.map(function (id) { return h("span.tok-pair", null, h("span.tok" + (id > 255 ? ".made" : ""), null, App.bpe.show(id, merges)), h("span.tok-id", null, String(id))); })));
      enc.appendChild(h("p.muted", null, n + " byte" + (n === 1 ? "" : "s") + " became " + ids.length + " token" + (ids.length === 1 ? "" : "s") + ". " +
        (s.text === "lowest" ? (s.n >= 4 ? "\u201clowest\u201d was never in the sample, yet it splits into two meaningful parts: low and est." : "Glue four pairs and watch what happens to \u201clowest\u201d, a word the sample never contained.")
          : "Real tokenizers do exactly this with 30,000 to 250,000 pieces learned from billions of words.")));
    }
    paint();
  };

  // ---------- attention ----------
  var WORDS = ["The", "cat", "sat", "because", "it", "was", "tired"];
  // features: [is a thing, is an action or state, is glue]
  var KEYS = [[0, 0, 1], [2.5, 0, 0], [0, 2.5, 0], [0, 0, 1], [1, 0, 0], [0, 0.5, 1], [0, 2, 0]];
  var HEADS = {
    who: ["Who is it about?", "looks for things and people", [[0, 0, 1], [1, 0, 1], [3, 0, 0], [1, 1, 0], [3, 0, 0], [2.5, 0, 0], [3, 0, 0]]],
    what: ["What happened?", "looks for actions and states", [[0, 0, 1], [0, 1, 1], [0, 2, 0], [0, 3, 0], [0, 2, 0], [0, 2.5, 0], [0, 2.2, 0]]],
    prev: ["What came just before?", "looks at position, not meaning", null]
  };
  /** Rows of { raw, scaled, weight } for one word. Later words are masked out. */
  App.attention = function (head, i) {
    var q = HEADS[head][2], row = KEYS.slice(0, i + 1).map(function (k, j) {
      var raw = q ? q[i][0] * k[0] + q[i][1] * k[1] + q[i][2] * k[2] : (j === i - 1 ? 7 : j === i ? 1 : 0);
      return { raw: raw, scaled: raw / Math.sqrt(3) };
    });
    softmax(row.map(function (r) { return r.scaled; })).forEach(function (w, j) { row[j].weight = w; });
    return row;
  };
  W["attention-lab"] = function (box) {
    var s = L.ws("attention-lab");
    if (!s.head) { s.head = "who"; s.word = 4; }
    var out = h("div", { "data-attn": "result" });
    box.appendChild(L.choose("Head", "attn:head", Object.keys(HEADS).map(function (k) { return [k, HEADS[k][0]]; }), function () { return s.head; }, function (v) { s.head = v; paint(true); }));
    box.appendChild(L.choose("Word", "attn:word", WORDS.map(function (w, i) { return [i, w]; }), function () { return s.word; }, function (v) { s.word = v; paint(true); }));
    box.appendChild(out);
    box.appendChild(h("div.btn-row", null, L.learn("llm-attention"), L.learn("llm-heads")));
    function paint(say) {
      var row = App.attention(s.head, s.word), best = 0;
      row.forEach(function (r, j) { if (r.weight > row[best].weight) best = j; });
      var gist = "\u201c" + WORDS[s.word] + "\u201d " + (s.word === 0 ? "is first, so it can only look at itself." : "gives " + pct(row[best].weight) + " of its attention to \u201c" + WORDS[best] + "\u201d.");
      if (say) App.announce(gist);
      out.innerHTML = "";
      out.setAttribute("data-top", WORDS[best]);
      out.appendChild(h("p.readout.lab-say", null, h("strong", null, gist), " This head " + HEADS[s.head][1] + "."));
      var N = L.narrow();
      out.appendChild(L.fig("attn-fig", N ? 344 : 640, 404, "Attention from " + WORDS[s.word], gist, function (svg, S) {
        var X = function (i) { return N ? 26 + i * 48.6 : 52 + i * 89; }, base = 148, half = N ? 23 : 40;
        row.forEach(function (r, j) {
          if (j === s.word || r.weight < 0.005) return;
          var rx = (X(s.word) - X(j)) / 2, ry = Math.min(112, 26 + rx * 0.4);
          S.el("path", { d: "M " + X(s.word) + "," + (base - 18) + " A " + rx + " " + ry + " 0 0 0 " + X(j) + "," + (base - 18), "class": "attn-arc" + (j === best ? " top" : ""), "stroke-width": 1 + r.weight * 11 }, svg);
        });
        WORDS.forEach(function (w, j) {
          var hid = j > s.word;
          S.el("rect", { x: X(j) - half, y: base - 16, width: half * 2, height: 26, rx: 4, "class": "lab-cell" + (j === s.word ? " on" : "") + (hid ? " hid" : "") }, svg);
          S.el("text", { x: X(j), y: base + 1, "text-anchor": "middle", "class": "dd-name" + (hid ? " dim" : "") }, svg).textContent = w;
          S.el("text", { x: X(j), y: base + 24, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = hid ? (N ? "later" : "not written yet") : pct(row[j].weight);
        });
        // the full table: one row per word, always adding up to 100%
        S.el("text", { x: 12, y: 200, "class": "dd-zone-label" }, svg).textContent = N ? "ALL WORDS AT ONCE: A ROW IS 100%, ROUNDED" : "ALL WORDS AT ONCE: EACH ROW ADDS UP TO 100%, ROUNDED";
        WORDS.forEach(function (w, i) {
          var y = 210 + i * 26, rr = App.attention(s.head, i);
          S.el("text", { x: N ? 52 : 72, y: y + 16, "text-anchor": "end", "class": i === s.word ? "lab-val" : "dd-sub" }, svg).textContent = w;
          WORDS.forEach(function (_, j) {
            var w2 = N ? 38 : 74, x = N ? 58 + j * 40.5 : 84 + j * 78, v = j <= i ? rr[j].weight : null;
            S.el("rect", { x: x, y: y, width: w2, height: 22, rx: 2, "class": "heat" + (v === null ? " off" : "") + (i === s.word ? " sel" : ""), "fill-opacity": v === null ? 1 : (0.06 + v * 0.8).toFixed(3) }, svg);
            S.el("text", { x: x + w2 / 2, y: y + 15, "text-anchor": "middle", "class": v === null ? "dd-sub dim" : "heat-t" }, svg).textContent = v === null ? "\u00b7" : pct(v);
          });
        });
      }));
      out.appendChild(h("details.lab-more", { open: s.more ? true : null, ontoggle: function (e) { s.more = e.currentTarget.open; } }, h("summary", null, "Show the arithmetic for \u201c" + WORDS[s.word] + "\u201d"),
        h("div.lab-scroll", null, h("table.lab-table", null,
          h("thead", null, h("tr", null, ["Looks at", "Match (query \u00b7 key)", "\u00f7 \u221a3", "e to that power", "Share"].map(function (x) { return h("th", { scope: "col" }, x); }))),
          h("tbody", null, row.map(function (r, j) { return h("tr", null, h("th", { scope: "row" }, WORDS[j]), h("td", null, r.raw.toFixed(1)), h("td", null, r.scaled.toFixed(2)), h("td", null, Math.exp(r.scaled).toFixed(1)), h("td", null, pct(r.weight))); })))),
        h("p.muted", null, "Share = that row's last number divided by the total of the column. Real models do this with 64 or more features per head instead of 3.")));
    }
    paint();
  };

  // ---------- sampling ----------
  var NEXT = [["mat", 5.0], ["floor", 4.2], ["sofa", 3.4], ["roof", 3.0], ["bed", 2.4], ["moon", 1.0], ["keyboard", 0.5]];
  /** Probabilities after temperature, then top-p. Returns [{ p, kept, final }] in the given order. */
  App.sampleDist = function (logits, temp, topP) {
    var best = logits.indexOf(Math.max.apply(null, logits));
    var p = temp <= 0 ? logits.map(function (_, i) { return i === best ? 1 : 0; }) : softmax(logits.map(function (x) { return x / temp; }));
    var order = p.map(function (_, i) { return i; }).sort(function (a, b) { return p[b] - p[a]; }), kept = {}, sum = 0;
    order.some(function (i) { if (p[i] > 0) { kept[i] = true; sum += p[i]; } return sum >= topP - 1e-9; });
    return p.map(function (x, i) { return { p: x, kept: !!kept[i], final: kept[i] ? x / sum : 0 }; });
  };
  /** What the two dials are doing right now, in words. */
  App.sampleSays = function (t, p, d) {
    var cut = d.filter(function (x) { return !x.kept; }).length;
    var a = t === 0 ? "At temperature 0 the top token always wins. Predictable, and sometimes stuck in loops."
      : t < 1 ? "A temperature below 1 stretches the gaps, so the favourite wins even more often."
      : t > 1 ? "A temperature above 1 evens things out, so unlikely tokens get a better chance."
      : cut ? "Temperature 1 leaves the model's own scores as they are." : "Temperature 1, top-p 1: these are the model's own percentages, unchanged.";
    if (t > 0 && cut) a += " Top-p then removes the " + (cut === 1 ? "least likely token" : cut + " least likely tokens") + " and shares the chance among the rest.";
    else if (t > 1.3) a += " Even \u201ckeyboard\u201d can be drawn now: more surprise, more nonsense.";
    return a;
  };
  W["sampling-lab"] = function (box) {
    var s = L.ws("sampling-lab");
    if (s.t === undefined) { s.t = 1; s.p = 1; s.draws = []; }
    var out = h("div", { "data-sample": "result" });
    function changed() { s.draws = []; paint(); }
    box.appendChild(L.slider("sample:t", 0, 2, 0.1, function () { return s.t; }, function (v) { s.t = v; changed(); }, function (v) { return "Temperature " + v.toFixed(1); }, "Temperature"));
    box.appendChild(L.slider("sample:p", 0.1, 1, 0.05, function () { return s.p; }, function (v) { s.p = v; changed(); }, function (v) { return "Top-p " + v.toFixed(2); }, "Top-p"));
    box.appendChild(h("div.btn-row", null, [1, 20].map(function (n) {
      return h("button.btn.small" + (n === 1 ? ".primary" : ""), { type: "button", "data-focus-key": "sample:draw" + n, onclick: function () {
        for (var k = 0; k < n; k++) s.draws.push(draw());
        paint(); App.announce(n === 1 ? "The cat sat on the " + NEXT[s.draws[s.draws.length - 1]][0] : "20 more drawn");
      } }, n === 1 ? "Draw a token" : "Draw 20");
    })));
    box.appendChild(out);
    box.appendChild(L.learn("llm-sampling"));
    function dist() { return App.sampleDist(NEXT.map(function (x) { return x[1]; }), s.t, s.p); }
    function draw() { var d = dist(), r = Math.random(), i = 0; for (; i < d.length - 1; i++) { r -= d[i].final; if (r < 0) break; } while (!d[i].kept) i--; return i; }
    function paint() {
      var d = dist(), count = NEXT.map(function (_, i) { return s.draws.filter(function (x) { return x === i; }).length; }), n = s.draws.length;
      out.innerHTML = "";
      out.setAttribute("data-kept", String(d.filter(function (x) { return x.kept; }).length));
      out.appendChild(h("p.sample-line", null, "The cat sat on the ", h("strong.tok.made", null, n ? NEXT[s.draws[n - 1]][0] : "\u2026")));
      out.appendChild(bars(NEXT.map(function (x, i) {
        return [x[0], d[i].final, d[i].kept ? pct(d[i].final) + (n ? " \u00b7 drawn " + count[i] + "\u00d7" : "") : "cut", d[i].kept ? (n && s.draws[n - 1] === i ? ".top" : "") : ".cut"];
      })));
      out.appendChild(h("p.readout.lab-say", null, App.sampleSays(s.t, s.p, d)));
    }
    paint();
  };

  // ---------- a tiny model that learns ----------
  var VOCAB = ["the", "cat", "dog", "sat", "ran", "."];
  var TEXT = "the cat sat . the cat ran . the dog sat .".split(" ");
  /** One table of 6 x 6 weights: previous word -> score for each next word. Plain gradient descent. */
  App.tinyModel = function () {
    var w = VOCAB.map(function () { return VOCAB.map(function () { return 0; }); });
    var pairs = TEXT.map(function (t, i) { return [VOCAB.indexOf(t), VOCAB.indexOf(TEXT[(i + 1) % TEXT.length])]; });
    return {
      probs: function (i) { return softmax(w[i]); },
      loss: function () { return pairs.reduce(function (s, p) { return s - Math.log(softmax(w[p[0]])[p[1]]); }, 0) / pairs.length; },
      step: function (rate) {
        var g = w.map(function (r) { return r.map(function () { return 0; }); });
        pairs.forEach(function (p) { softmax(w[p[0]]).forEach(function (q, j) { g[p[0]][j] += (q - (j === p[1] ? 1 : 0)) / pairs.length; }); });
        w = w.map(function (r, i) { return r.map(function (x, j) { return x - rate * g[i][j]; }); });
      }
    };
  };
  W["training-lab"] = function (box) {
    var s = L.ws("training-lab");
    function fresh() { s.m = App.tinyModel(); s.hist = [s.m.loss()]; }
    if (!s.m) { fresh(); s.word = 0; }
    var out = h("div", { "data-train": "result" });
    function train(n) { for (var i = 0; i < n && s.hist.length <= 200; i++) { s.m.step(2); s.hist.push(s.m.loss()); } paint(); App.announce("After " + (s.hist.length - 1) + " steps the loss is " + s.hist[s.hist.length - 1].toFixed(2)); }
    box.appendChild(h("p", null, h("span.muted", null, "Everything it will ever read: "), h("code", null, TEXT.join(" "))));
    box.appendChild(h("div.btn-row", null,
      h("button.btn.small.primary", { type: "button", "data-focus-key": "train:1", onclick: function () { train(1); } }, "Train 1 step"),
      h("button.btn.small", { type: "button", "data-focus-key": "train:25", onclick: function () { train(25); } }, "Train 25 steps"),
      h("button.btn.small.ghost", { type: "button", "data-focus-key": "train:reset", onclick: function () { fresh(); paint(); App.announce("Back to an untrained model"); } }, "Forget everything")));
    box.appendChild(L.choose("After the word", "train:word", VOCAB.map(function (w, i) { return [i, w]; }), function () { return s.word; }, function (v) { s.word = v; paint(); }));
    box.appendChild(out);
    box.appendChild(h("div.btn-row", null, L.learn("llm-backprop"), L.learn("llm-loss")));
    function paint() {
      var n = s.hist.length - 1, loss = s.hist[n], p = s.m.probs(s.word);
      out.innerHTML = "";
      out.setAttribute("data-steps", String(n)); out.setAttribute("data-loss", loss.toFixed(3));
      var guess = h("div", null, h("p.lab-cap", null, "What it expects after \u201c" + VOCAB[s.word] + "\u201d"), bars(VOCAB.map(function (w, i) { return [w, p[i], pct(p[i]), p[i] === Math.max.apply(null, p) && n ? ".top" : ""]; })));
      var curve = h("div", null, h("p.lab-cap", null, "Loss: how surprised it is by the real text"), L.fig("loss-fig", 400, 208, "Loss curve", "Loss fell from 1.79 to " + loss.toFixed(2) + " in " + n + " steps", function (svg, S) {
        var span = Math.max(25, n), X = function (i) { return 40 + i / span * 336; }, Y = function (v) { return 172 - v / 2 * 148; };
        [0, 1, 2].forEach(function (v) { S.el("line", { x1: 40, x2: 376, y1: Y(v), y2: Y(v), "class": "lab-grid" }, svg); S.el("text", { x: 32, y: Y(v) + 3, "text-anchor": "end", "class": "dd-sub" }, svg).textContent = String(v); });
        S.el("line", { x1: 40, x2: 376, y1: Y(0.275), y2: Y(0.275), "class": "dd-edge-async" }, svg);
        S.el("text", { x: 44, y: Y(0.275) - 5, "class": "dd-sub" }, svg).textContent = "best possible: 0.27";
        S.el("path", { d: s.hist.map(function (v, i) { return (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1); }).join(" "), "class": "dd-edge-accent" }, svg);
        S.el("circle", { cx: X(n), cy: Y(loss), r: 4, "class": "lab-dot" }, svg);
        S.el("text", { x: Math.min(X(n) + 8, 344), y: Y(loss) - 8, "class": "lab-val" }, svg).textContent = loss.toFixed(2);
        S.el("text", { x: 40, y: 194, "class": "dd-sub" }, svg).textContent = "0 steps";
        S.el("text", { x: 376, y: 194, "text-anchor": "end", "class": "dd-sub" }, svg).textContent = span + " steps";
      }));
      out.appendChild(h("div.lab-two", null, guess, curve));
      out.appendChild(h("p.readout.lab-say", null, n === 0 ? "Untrained: every word is equally likely (17%). Train it and watch the bars move."
        : loss > 0.5 ? "It is picking up patterns. Nobody told it that \u201cthe\u201d comes before an animal; the nudges did."
        : "It now knows \u201cthe\u201d is followed by cat twice as often as dog, because that is what it read. The loss cannot reach 0: after \u201ccat\u201d, both sat and ran are possible."));
      out.appendChild(h("p.muted", null, "This model only sees one word back. A transformer uses the same training loop, but looks at the whole context and has billions of weights."));
    }
    paint();
  };

  // ---------- evals: is the difference real? ----------
  /** 95% Wilson interval for a pass rate. */
  App.passRange = function (p, n) {
    var z = 1.96, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
    return [c - m, c + m];
  };
  /** Two separate runs: is the gap larger than about 95% of lucky gaps? */
  App.gapIsReal = function (a, b, n) { var q = (a + b) / 2; return Math.abs(b - a) > 1.96 * Math.sqrt(2 * q * (1 - q) / n); };
  var SIZES = [20, 50, 100, 200, 400, 800, 1600, 3200];
  W["eval-noise"] = function (box) {
    var s = L.ws("eval-noise");
    if (s.size === undefined) { s.size = 2; s.b = 84; }
    var out = h("div", { "data-noise": "result" });
    box.appendChild(L.slider("noise:n", 0, SIZES.length - 1, 1, function () { return s.size; }, function (v) { s.size = v; paint(); }, function (v) { return SIZES[v].toLocaleString("en-US") + " examples each"; }, "Number of examples"));
    box.appendChild(L.slider("noise:b", 70, 95, 1, function () { return s.b; }, function (v) { s.b = v; paint(); }, function (v) { return "Version B passed " + v + "%"; }, "Version B pass rate"));
    box.appendChild(out);
    box.appendChild(L.learn("eval-sample-size"));
    function paint() {
      var n = SIZES[s.size], b = s.b / 100, real = App.gapIsReal(0.8, b, n), same = s.b === 80;
      var verdict = same ? "No difference to explain." : real ? "B is probably really " + (b > 0.8 ? "better" : "worse") + "." : "You cannot tell yet.";
      out.innerHTML = "";
      out.setAttribute("data-real", String(real && !same));
      var N = L.narrow();
      out.appendChild(L.fig("noise-fig", N ? 344 : 560, N ? 184 : 172, "Pass rates with 95% ranges", verdict, function (svg, S) {
        var X = function (v) { return N ? 20 + (v - 0.5) / 0.5 * 304 : 96 + (v - 0.5) / 0.5 * 432; }, foot = N ? 164 : 132;
        [0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach(function (v) { S.el("line", { x1: X(v), x2: X(v), y1: 20, y2: foot, "class": "lab-grid" }, svg); S.el("text", { x: X(v), y: foot + 16, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = Math.round(v * 100) + "%"; });
        [["Version A", 0.8, "a"], ["Version B", b, "b"]].forEach(function (r, i) {
          var y = N ? 64 + i * 72 : 48 + i * 52, g = App.passRange(r[1], n);
          S.el("text", { x: N ? 8 : 16, y: N ? y - 30 : y + 4, "class": "dd-name" }, svg).textContent = r[0];
          S.el("line", { x1: X(Math.max(0.5, g[0])), x2: X(g[1]), y1: y, y2: y, "class": "range " + r[2] }, svg);
          S.el("circle", { cx: X(r[1]), cy: y, r: 5, "class": "range-dot " + r[2] }, svg);
          S.el("text", { x: X(r[1]), y: y - 14, "text-anchor": "middle", "class": "lab-val" }, svg).textContent = Math.round(r[1] * 100) + "%  (" + Math.round(g[0] * 100) + " to " + Math.round(g[1] * 100) + ")";
        });
      }));
      out.appendChild(h("p.readout.lab-say", null, h("strong", null, verdict), same ? "" : real ? " A gap this large would rarely come from luck alone." : " With " + n + " examples, luck could still explain this gap. Add examples, or compare the two answers case by case."));
    }
    paint();
  };

  // ---------- evals: does the judge agree with people? ----------
  var LABELS = [[9, 1], [9, 1], [8, 1], [8, 1], [10, 1], [7, 1], [7, 1], [6, 1], [9, 1], [5, 1], [8, 1], [2, 0], [3, 0], [4, 0], [3, 0], [5, 0], [6, 0], [7, 0], [8, 0], [4, 0]];
  /** items: [[judge score, human passed 1/0]]. kappa = agreement beyond what chance would give. */
  App.judgeStats = function (items, mark) {
    var c = { tp: 0, fp: 0, fn: 0, tn: 0 }, n = items.length;
    items.forEach(function (x) { c[x[0] >= mark ? (x[1] ? "tp" : "fp") : (x[1] ? "fn" : "tn")]++; });
    var agree = (c.tp + c.tn) / n, chance = ((c.tp + c.fp) * (c.tp + c.fn) + (c.fn + c.tn) * (c.fp + c.tn)) / (n * n);
    c.agree = agree; c.kappa = chance === 1 ? 0 : (agree - chance) / (1 - chance);
    return c;
  };
  W["judge-check"] = function (box) {
    var s = L.ws("judge-check");
    s.mark = s.mark || 5;
    var out = h("div", { "data-judge": "result" });
    box.appendChild(L.slider("judge:mark", 2, 10, 1, function () { return s.mark; }, function (v) { s.mark = v; paint(); }, function (v) { return "Judge passes a score of " + v + " or more"; }, "Pass mark"));
    box.appendChild(out);
    box.appendChild(h("div.btn-row", null, L.learn("eval-judge"), L.learn("eval-human")));
    function paint() {
      var c = App.judgeStats(LABELS, s.mark);
      out.innerHTML = "";
      out.setAttribute("data-fp", String(c.fp)); out.setAttribute("data-agree", c.agree.toFixed(2));
      var N = L.narrow();
      out.appendChild(L.fig("judge-fig", N ? 344 : 560, 190, "Judge score for each answer, by human label", c.fp + " bad answers pass and " + c.fn + " good answers fail at a mark of " + s.mark, function (svg, S) {
        var X = function (v) { return N ? 24 + (v - 1) * 33 : 104 + (v - 1) * 48; }, stack = {}, hw = N ? 16.5 : 24;
        S.el("rect", { x: X(s.mark) - hw, y: 20, width: X(10) - X(s.mark) + 2 * hw, height: 128, "class": "judge-pass" }, svg);
        S.el("line", { x1: X(s.mark) - hw, x2: X(s.mark) - hw, y1: 12, y2: 156, "class": "dd-edge-accent" }, svg);
        S.el("text", { x: N && s.mark > 6 ? X(s.mark) - hw - 6 : X(s.mark) - hw + 6, y: 14, "text-anchor": N && s.mark > 6 ? "end" : "start", "class": "dd-lbl-text accent" }, svg).textContent = "JUDGE SAYS PASS";
        [["People: good", 80], ["People: bad", 144]].forEach(function (r) { S.el("text", { x: 8, y: N ? r[1] - 42 : r[1] - 4, "class": "dd-sub" }, svg).textContent = r[0]; });
        S.el("line", { x1: N ? 8 : 80, x2: N ? 336 : 548, y1: 86, y2: 86, "class": "lab-grid" }, svg);
        LABELS.forEach(function (x) {
          var k = x[0] + ":" + x[1], i = stack[k] = (stack[k] || 0) + 1, cy = (x[1] ? 80 : 144) - 4 - (i - 1) * 15, wrong = (x[0] >= s.mark) !== !!x[1];
          if (x[1]) S.el("circle", { cx: X(x[0]), cy: cy, r: 6, "class": "judge-good" + (wrong ? " wrong" : "") }, svg);
          else S.el("rect", { x: X(x[0]) - 5.5, y: cy - 5.5, width: 11, height: 11, "class": "judge-bad" + (wrong ? " wrong" : "") }, svg);
        });
        for (var v = 1; v <= 10; v++) S.el("text", { x: X(v), y: 166, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = String(v);
        S.el("text", { x: X(5.5), y: 182, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = N ? "judge\u2019s score (orange = people disagree)" : "score from the judge (orange outline = judge and people disagree)";
      }));
      out.appendChild(h("div.lab-scroll", null, h("table.lab-table.confusion", null,
        h("thead", null, h("tr", null, h("td"), h("th", { scope: "col" }, "People say good"), h("th", { scope: "col" }, "People say bad"))),
        h("tbody", null,
          h("tr", null, h("th", { scope: "row" }, "Judge passes"), h("td.ok", null, h("strong", null, String(c.tp)), " right"), h("td.bad", null, h("strong", null, String(c.fp)), " bad answers let through")),
          h("tr", null, h("th", { scope: "row" }, "Judge fails"), h("td.bad", null, h("strong", null, String(c.fn)), " good answers rejected"), h("td.ok", null, h("strong", null, String(c.tn)), " right"))))));
      out.appendChild(h("p.readout.lab-say", null, h("strong", null, "They agree on " + pct(c.agree) + ". "), "Corrected for lucky agreement (Cohen's kappa) that is " + c.kappa.toFixed(2) + ", where 0 is chance and 1 is perfect. ",
        c.fp > c.fn ? "This mark is too kind: bad answers get through." : c.fn > c.fp ? "This mark is strict: good answers get rejected." : "Both mistakes are equally common here."));
      out.appendChild(h("p.muted", null, "No mark removes every mistake, because the bad answer with an 8 sounds confident. Which mistake costs you more decides where the mark goes."));
    }
    paint();
  };

  // ---------- evals: once, or every time ----------
  App.triesPass = function (p, k) { return { once: 1 - Math.pow(1 - p, k), every: Math.pow(p, k) }; };
  W["agent-tries"] = function (box) {
    var s = L.ws("agent-tries");
    if (!s.p) { s.p = 75; s.k = 5; }
    var out = h("div", { "data-tries": "result" });
    box.appendChild(L.slider("tries:p", 10, 99, 1, function () { return s.p; }, function (v) { s.p = v; paint(); }, function (v) { return "Succeeds on " + v + "% of tries"; }, "Success rate of one try"));
    box.appendChild(L.slider("tries:k", 1, 10, 1, function () { return s.k; }, function (v) { s.k = v; paint(); }, function (v) { return v + (v === 1 ? " try" : " tries"); }, "Number of tries"));
    box.appendChild(out);
    box.appendChild(L.learn("eval-agentic"));
    function paint() {
      var r = App.triesPass(s.p / 100, s.k);
      out.innerHTML = "";
      out.setAttribute("data-once", r.once.toFixed(3)); out.setAttribute("data-every", r.every.toFixed(3));
      var N = L.narrow(), right = N ? 236 : 412;
      out.appendChild(L.fig("tries-fig", N ? 344 : 560, 232, "Success over repeated tries", "At " + s.k + " tries: at least once " + pct(r.once) + ", every time " + pct(r.every), function (svg, S) {
        var X = function (k) { return N ? 38 + (k - 1) * 22 : 52 + (k - 1) * 40; }, Y = function (v) { return 188 - v * 160; };
        [0, 0.5, 1].forEach(function (v) { S.el("line", { x1: X(1), x2: right, y1: Y(v), y2: Y(v), "class": "lab-grid" }, svg); S.el("text", { x: X(1) - 6, y: Y(v) + 3, "text-anchor": "end", "class": "dd-sub" }, svg).textContent = v * 100 + "%"; });
        S.el("line", { x1: X(s.k), x2: X(s.k), y1: Y(1), y2: Y(0), "class": "dd-edge-async" }, svg);
        var ends = [["once", "b", "At least once"], ["every", "a", "Every time"]].map(function (l) {
          var d = "", v;
          for (var k = 1; k <= 10; k++) { v = App.triesPass(s.p / 100, k)[l[0]]; d += (k === 1 ? "M" : " L") + X(k) + "," + Y(v).toFixed(1); }
          S.el("path", { d: d, "class": "line " + l[1] }, svg);
          S.el("circle", { cx: X(s.k), cy: Y(r[l[0]]), r: 5, "class": "range-dot " + l[1] }, svg);
          return { y: Y(v), name: l[2], v: r[l[0]] };
        });
        if (ends[1].y - ends[0].y < 30) ends[1].y = ends[0].y + 30;      // keep the two labels apart
        if (ends[1].y > 190) { ends[1].y = 190; ends[0].y = Math.min(ends[0].y, 160); }
        ends.forEach(function (e) { S.el("text", { x: right + 12, y: e.y + 2, "class": "dd-name" }, svg).textContent = e.name; S.el("text", { x: right + 12, y: e.y + 15, "class": "dd-sub" }, svg).textContent = pct(e.v) + " at " + s.k; });
        for (var k = 1; k <= 10; k++) S.el("text", { x: X(k), y: 206, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = String(k);
        S.el("text", { x: (X(1) + right) / 2, y: 222, "text-anchor": "middle", "class": "dd-sub" }, svg).textContent = "number of tries";
      }));
      out.appendChild(h("p.readout.lab-say", null, h("strong", null, "At " + s.k + (s.k === 1 ? " try" : " tries") + ": " + pct(r.once) + " at least once, " + pct(r.every) + " every time. "), "Ask for the top line (", h("code", null, "pass@k"), ") when someone picks the best of several tries, such as code you review. Ask for the bottom line (", h("code", null, "pass^k"), ") when every run reaches a customer."));
    }
    paint();
  };
})(window);
