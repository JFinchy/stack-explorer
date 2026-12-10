/* Listen buttons: play NotebookLM audio overviews saved in audio/<id>.(m4a|mp3|wav).
   Nothing loads until the button is pressed (preload="none"), so missing files cost nothing.
   A missing file shows "Audio not added yet" instead of failing silently. See audio/README.md. */
(function (root) {
  "use strict";
  var App = root.App, h = App.h;
  var EXT = [["m4a", "audio/mp4"], ["mp3", "audio/mpeg"], ["wav", "audio/wav"]];
  var playing = null;   // only one audio at a time
  var missing = {};     // ids known to have no file this session

  /** Audio id for a layer: Infrastructure bands use infra-<layer>, other tabs use the layer id itself. */
  App.audioIdForLayer = function (layer) {
    if (layer.audio) return layer.audio;
    if (layer.tab === "infra") return "infra-" + layer.id;   // clients and real-time share infra-clients (button on Clients)
    if (layer.tab === "system-design") return "sd-" + layer.id;
    return layer.id;
  };

  App.audioButton = function (id, what) {
    var label = "Listen: " + what;
    var el = h("audio", { preload: "none" }, EXT.map(function (e) { return h("source", { src: "audio/" + id + "." + e[0], type: e[1] }); }));
    var btn = h("button.btn.small.listen", { type: "button", "data-audio": id, "data-focus-key": "listen:" + id, "aria-label": label, title: label },
      h("span", { "aria-hidden": "true" }, "🎧 "), "Listen");
    var note = h("span.listen-note", { role: "status" });
    function setState(state) {
      btn.setAttribute("data-state", state);
      btn.setAttribute("aria-pressed", state === "playing" ? "true" : "false");
      btn.lastChild.textContent = state === "playing" ? "Pause" : state === "loading" ? "Loading…" : "Listen";
      note.textContent = state === "missing" ? "Audio not added yet (audio/" + id + ".m4a)" : "";
    }
    // the last <source> failing means no file was found
    el.lastChild.addEventListener("error", function () { missing[id] = true; setState("missing"); if (playing === el) playing = null; });
    el.addEventListener("playing", function () { setState("playing"); });
    el.addEventListener("pause", function () { if (btn.getAttribute("data-state") !== "missing") setState("idle"); });
    el.addEventListener("ended", function () { setState("idle"); });
    btn.addEventListener("click", function () {
      if (missing[id]) { setState("missing"); return; }
      if (!el.paused) { el.pause(); return; }
      if (playing && playing !== el) playing.pause();
      playing = el;
      setState("loading");
      var p = el.play();
      if (p && p.catch) p.catch(function () { if (el.networkState === 3 || missing[id]) { missing[id] = true; setState("missing"); } else setState("idle"); });
    });
    if (missing[id]) setState("missing"); else setState("idle");
    return h("span.listen-wrap", null, btn, note, el);
  };
})(window);
