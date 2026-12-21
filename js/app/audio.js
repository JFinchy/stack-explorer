/* Listen buttons: play NotebookLM audio overviews saved in audio/<id>.(m4a|mp3|wav).
   Nothing loads until a button is pressed (preload="none"), so missing files cost nothing.
   One <audio> element per id lives here, outside the panels, so re-rendering a tab (any pick or switch)
   never stops playback; every Listen button for that id reflects its state. A missing file shows
   "Audio not added yet". Switching tabs pauses whatever is playing. See audio/README.md. */
(function (root) {
  "use strict";
  var App = root.App, h = App.h;
  var EXT = [["m4a", "audio/mp4"], ["mp3", "audio/mpeg"], ["wav", "audio/wav"]];
  var players = {};     // id -> { id, el, state, what, buttons: [{ btn, note, seen }] }
  var playing = null;   // the player currently playing, if any
  var shelf = null;     // hidden container that keeps the audio elements in the document

  /** Audio id for a layer: Infrastructure bands use infra-<layer>, other tabs use the layer id itself. */
  App.audioIdForLayer = function (layer) {
    if (layer.audio) return layer.audio;
    if (layer.tab === "infra") return "infra-" + layer.id;   // clients and real-time share infra-clients (button on Clients)
    if (layer.tab === "system-design") return "sd-" + layer.id;
    if (layer.tab === "security") return "sec-" + layer.id;
    return layer.id;
  };

  function live(p) {
    // drop buttons that were on the page and have since been re-rendered away
    p.buttons = p.buttons.filter(function (b) { if (b.btn.isConnected) b.seen = true; return !b.seen || b.btn.isConnected; });
    return p.buttons;
  }
  function paint(p) {
    live(p).forEach(function (b) {
      var name = (p.state === "playing" ? "Pause" : "Listen") + ": " + p.what;   // the visible word starts the accessible name
      b.btn.setAttribute("data-state", p.state);
      b.btn.setAttribute("aria-pressed", p.state === "playing" ? "true" : "false");
      b.btn.setAttribute("aria-label", name);
      b.btn.title = name;
      b.btn.lastChild.textContent = p.state === "playing" ? "Pause" : p.state === "loading" ? "Loading…" : "Listen";
    });
  }
  function missingText(p) { return "Audio not added yet (audio/" + p.id + ".m4a)"; }
  function set(p, state) {
    p.state = state; paint(p);
    var bs = live(p);
    // clear, then set, so pressing a missing one again is announced again
    bs.forEach(function (b) { b.note.textContent = ""; });
    if (state === "missing") setTimeout(function () { live(p).forEach(function (b) { b.note.textContent = missingText(p); }); }, 60);
  }

  function player(id, what) {
    if (players[id]) { players[id].what = what; return players[id]; }
    if (!shelf) { shelf = h("div", { hidden: true, "data-audio-shelf": "" }); document.body.appendChild(shelf); }
    var el = h("audio", { preload: "none", "data-audio-el": id }, EXT.map(function (e) { return h("source", { src: "audio/" + id + "." + e[0], type: e[1] }); }));
    shelf.appendChild(el);
    var p = players[id] = { id: id, el: el, state: "idle", what: what, buttons: [] };
    // the last <source> failing means none of the formats exist
    el.lastChild.addEventListener("error", function () { set(p, "missing"); if (playing === p) playing = null; });
    el.addEventListener("playing", function () { set(p, "playing"); });
    el.addEventListener("pause", function () { if (p.state !== "missing") set(p, "idle"); });
    el.addEventListener("ended", function () { set(p, "idle"); if (playing === p) playing = null; });
    return p;
  }

  function press(p) {
    if (p.state === "missing") { set(p, "missing"); return; }
    if (!p.el.paused) { p.el.pause(); return; }
    if (playing && playing !== p) playing.el.pause();
    playing = p;
    set(p, "loading");
    var pr = p.el.play();
    if (pr && pr.catch) pr.catch(function () { set(p, p.el.networkState === 3 || p.state === "missing" ? "missing" : "idle"); });
  }

  App.audioButton = function (id, what) {
    var p = player(id, what);
    var btn = h("button.btn.small.listen", { type: "button", "data-audio": id, "data-focus-key": "listen:" + id },
      h("span", { "aria-hidden": "true" }, "🎧 "), "Listen");
    var nt = h("span.listen-note", { role: "status" }, p.state === "missing" ? missingText(p) : "");
    btn.addEventListener("click", function () { press(p); });
    p.buttons.push({ btn: btn, note: nt, seen: false });
    paint(p);
    return h("span.listen-wrap", null, btn, nt);
  };

  /** Pause on tab switch: the button that controls it is no longer on screen. */
  App.pauseAudio = function () { if (playing) playing.el.pause(); };
})(window);
