/* Shared SVG helper: element creation, geometry relative to a container, lane paths. */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (attrs[k] === null || attrs[k] === undefined) return;
      if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]);
    });
    if (parent) parent.appendChild(e);
    return e;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  /** Box of `elem` in the coordinate space of `container` (which must be position: relative). */
  function box(elem, container) {
    var r = elem.getBoundingClientRect(), c = container.getBoundingClientRect();
    var x = r.left - c.left + container.scrollLeft, y = r.top - c.top + container.scrollTop;
    return { x: x, y: y, w: r.width, h: r.height, left: x, top: y, right: x + r.width, bottom: y + r.height,
      cx: x + r.width / 2, cy: y + r.height / 2, visible: r.width > 0 && r.height > 0 };
  }

  /** Path through points with rounded corners (radius r). */
  function polyline(points, r) {
    r = r == null ? 8 : r;
    var pts = points.filter(function (p, i) { return i === 0 || Math.abs(p[0] - points[i - 1][0]) > 0.1 || Math.abs(p[1] - points[i - 1][1]) > 0.1; });
    if (pts.length < 2) return "";
    var d = "M" + f(pts[0][0]) + " " + f(pts[0][1]);
    for (var i = 1; i < pts.length - 1; i++) {
      var p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
      var d1 = dist(p0, p1), d2 = dist(p1, p2), rr = Math.min(r, d1 / 2, d2 / 2);
      var a = lerp(p1, p0, rr / d1), b = lerp(p1, p2, rr / d2);
      d += " L" + f(a[0]) + " " + f(a[1]) + " Q" + f(p1[0]) + " " + f(p1[1]) + " " + f(b[0]) + " " + f(b[1]);
    }
    var last = pts[pts.length - 1];
    return d + " L" + f(last[0]) + " " + f(last[1]);
  }
  function dist(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; }
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function f(n) { return Math.round(n * 10) / 10; }

  /**
   * Orthogonal connection between two boxes. `off` shifts the lane sideways (positive = right
   * when travelling down, which keeps the return lane on the right when travelling up).
   */
  function connect(a, b, off) {
    off = off || 0;
    var overlapY = a.top < b.bottom && b.top < a.bottom;
    if (overlapY) {                       // same row: horizontal
      var y = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2 + off;
      return b.cx > a.cx ? [[a.right, y], [b.left, y]] : [[a.left, y], [b.right, y]];
    }
    var down = b.top >= a.bottom - 1;
    var sx = a.cx + off, ex = b.cx + off;
    var sy = down ? a.bottom : a.top, ey = down ? b.top : b.bottom;
    if (Math.abs(sx - ex) < 2) return [[sx, sy], [sx, ey]];
    var my = (sy + ey) / 2;
    return [[sx, sy], [sx, my], [ex, my], [ex, ey]];
  }

  /** Side trip from a lane chip to a node beside it and back: two strands offset by ±gap. */
  function sideLoop(a, b, gap) {
    gap = gap || 5;
    var go = connect(a, b, -gap), back = connect(b, a, -gap);
    return { go: go, back: back };
  }

  function markers(svg, kinds) {
    var defs = el("defs", null, svg);
    kinds.forEach(function (k) {
      var m = el("marker", { id: "arrow-" + k, viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
      el("path", { d: "M0 1 L9 5 L0 9 z", "class": "arrowhead k-" + k }, m);
    });
    return defs;
  }

  function pointAt(path, len) { var p = path.getPointAtLength(len); return [p.x, p.y]; }

  root.SVGH = { NS: NS, el: el, clear: clear, box: box, polyline: polyline, connect: connect, sideLoop: sideLoop, markers: markers, pointAt: pointAt };
})(window);
