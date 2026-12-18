/* VectaSonic shape library: every shape is a list of 3D polylines generated in code.
   Also: path ordering, resampling to a point table, and SVG / OBJ / G-code import. */
var Shapes = (function () {
  'use strict';
  var TAU = Math.PI * 2, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], P, LIB = {}, GROUPS = [];
  /* Every 3D object is built twice from the same description: 'proc' draws curves (rings and struts),
     'mesh' builds vertices and faces and traces the mesh edges, exactly like an imported OBJ. */
  var MODE = 'proc', MV = [], MF = [];
  function mv(p) { MV.push(p); return MV.length - 1; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  function norm(a) { return mul(a, 1 / (len(a) || 1)); }
  function line() { P.push([].slice.call(arguments)); }
  function ringPts(c, u, v, ru, rv, n) {
    var a = [];
    for (var i = 0; i <= n; i++) { var t = i / n * TAU; a.push(add(c, add(mul(u, Math.cos(t) * ru), mul(v, Math.sin(t) * rv)))); }
    return a;
  }
  function loop(c, u, v, ru, rv, n) { var a = ringPts(c, u, v, ru, rv, n || 16); P.push(a); return a; }
  function quad(a, b, c, d) { MF.push([a, b, c]); MF.push([a, c, d]); }
  function sweep(pts, rad, n, closed, rz, ref) {
    var rings = [], m = pts.length, i;
    for (i = 0; i < m; i++) {
      var a = closed ? pts[(i - 1 + m) % m] : pts[Math.max(i - 1, 0)], b = closed ? pts[(i + 1) % m] : pts[Math.min(i + 1, m - 1)];
      var t = norm(sub(b, a)), u = norm(cross(ref || Y, t)), v = cross(t, u);
      var r = typeof rad === 'number' ? rad : rad[i];
      var pr = ringPts(pts[i], u, v, r, r * (rz || 1), n);
      if (MODE === 'mesh') rings.push(pr.slice(0, n).map(mv)); else { P.push(pr); rings.push(pr); }
    }
    if (MODE === 'mesh') {
      for (i = 0; i < (closed ? m : m - 1); i++) { var A = rings[i], B = rings[(i + 1) % m]; for (var j = 0; j < n; j++) quad(A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]); }
      if (!closed) { MF.push(rings[0].slice()); MF.push(rings[m - 1].slice()); }
      return;
    }
    for (var k = 0; k < n; k += (n >= 8 ? 2 : 1)) {
      var l = [];
      for (i = 0; i < m; i++) l.push(rings[i][k]);
      if (closed) l.push(rings[0][k]);
      P.push(l);
    }
  }
  function tube(a, b, r0, r1, n, ref) { sweep([a, b], [r0, r1], n, false, 1, ref); }
  function ell(c, rx, ry, rz) {
    if (MODE !== 'mesh') { loop(c, X, Y, rx, ry); loop(c, X, Z, rx, rz); loop(c, Y, Z, ry, rz); return; }
    var n = 8, rings = [-60, -30, 0, 30, 60].map(function (d) {
      var a = d * Math.PI / 180, r = Math.cos(a), y = Math.sin(a), ring = [];
      for (var k = 0; k < n; k++) { var t = k / n * TAU; ring.push(mv([c[0] + rx * r * Math.cos(t), c[1] + ry * y, c[2] + rz * r * Math.sin(t)])); }
      return ring;
    });
    var bot = mv([c[0], c[1] - ry, c[2]]), top = mv([c[0], c[1] + ry, c[2]]);
    for (var k = 0; k < n; k++) {
      var k2 = (k + 1) % n;
      for (var i = 0; i < 4; i++) quad(rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]);
      MF.push([bot, rings[0][k2], rings[0][k]]); MF.push([top, rings[4][k], rings[4][k2]]);
    }
  }
  function box(c, w, h, d) {
    w /= 2; h /= 2; d /= 2;
    var q = function (x, y, z) { return [c[0] + x * w, c[1] + y * h, c[2] + z * d]; };
    if (MODE === 'mesh') {
      var i = [q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1), q(-1, 1, -1), q(1, 1, -1), q(1, 1, 1), q(-1, 1, 1)].map(mv);
      [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].forEach(function (f) { MF.push(f.map(function (k) { return i[k]; })); });
      return;
    }
    line(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1), q(-1, -1, -1));
    line(q(-1, 1, -1), q(1, 1, -1), q(1, 1, 1), q(-1, 1, 1), q(-1, 1, -1));
    line(q(-1, -1, -1), q(-1, 1, -1)); line(q(1, -1, -1), q(1, 1, -1)); line(q(1, -1, 1), q(1, 1, 1)); line(q(-1, -1, 1), q(-1, 1, 1));
  }
  function hullFaces(V) {
    var faces = [], seen = {}, n = V.length;
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) for (var k = j + 1; k < n; k++) {
      var nr = cross(sub(V[j], V[i]), sub(V[k], V[i])), L = len(nr);
      if (L < 1e-9) continue;
      nr = mul(nr, 1 / L);
      var d0 = dot(nr, V[i]), pos = 0, neg = 0, on = [];
      for (var q = 0; q < n; q++) { var d = dot(nr, V[q]) - d0; if (d > 1e-6) pos++; else if (d < -1e-6) neg++; else on.push(q); }
      if (pos && neg) continue;
      var key = on.join(','); if (seen[key]) continue; seen[key] = 1;
      var cen = [0, 0, 0]; on.forEach(function (o) { cen = add(cen, mul(V[o], 1 / on.length)); });
      var u = norm(sub(V[on[0]], cen)), w = cross(nr, u);
      on.sort(function (a, b) { var pa = sub(V[a], cen), pb = sub(V[b], cen); return Math.atan2(dot(pa, w), dot(pa, u)) - Math.atan2(dot(pb, w), dot(pb, u)); });
      faces.push(on);
    }
    return faces;
  }
  function meshEdges(V, F) {
    var seen = {}, out = [];
    F.forEach(function (f) { for (var k = 0; k < f.length; k++) { var a = f[k], b = f[(k + 1) % f.length], key = a < b ? a + '_' + b : b + '_' + a; if (a !== b && !seen[key]) { seen[key] = 1; out.push([V[a], V[b]]); } } });
    return out;
  }
  function solid(V) {
    if (MODE === 'mesh') { var idx = V.map(mv); hullFaces(V).forEach(function (f) { MF.push(f.map(function (q) { return idx[q]; })); }); return; }
    var m = 1e9, i, j;
    for (i = 0; i < V.length; i++) for (j = i + 1; j < V.length; j++) m = Math.min(m, len(sub(V[i], V[j])));
    for (i = 0; i < V.length; i++) for (j = i + 1; j < V.length; j++) if (len(sub(V[i], V[j])) < m * 1.01) line(V[i], V[j]);
  }
  function perms(a, b, c) {
    var out = [], s = [-1, 1];
    [[a, b, c], [c, a, b], [b, c, a]].forEach(function (p) {
      s.forEach(function (i) { s.forEach(function (j) { s.forEach(function (k) {
        var v = [p[0] * i, p[1] * j, p[2] * k];
        if (!out.some(function (o) { return o[0] === v[0] && o[1] === v[1] && o[2] === v[2]; })) out.push(v);
      }); }); });
    });
    return out;
  }
  function ticks(y, r) {
    for (var i = 0; i <= 10; i++) { var a = (-135 + i * 27) * Math.PI / 180; line([Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(a) * (r + 0.14), y, Math.cos(a) * (r + 0.14)]); }
  }
  function curve(fn, n) { var a = []; for (var i = 0; i <= n; i++) { var p = fn(i / n * TAU); a.push([p[0], p[1], p[2] || 0]); } P.push(a); }

  function normalize(polys) {
    var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    polys.forEach(function (pl) { pl.forEach(function (p) { for (var k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } }); });
    var c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    var ext = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 || 1, s = 0.85 / ext;
    return polys.map(function (pl) { return pl.map(function (p) { return [(p[0] - c[0]) * s, (p[1] - c[1]) * s, (p[2] - c[2]) * s]; }); });
  }
  function reg(name, base, group, kind, d3, ay, ax) {
    LIB[name] = { name: name, base: base, group: group, kind: kind, polys: normalize(P), ay: d3 ? ay : 0, ax: d3 ? ax : 0, d3: d3, verts: MV.length, faces: MF.length };
    var g = GROUPS.filter(function (x) { return x.title === group; })[0];
    if (!g) { g = { title: group, items: [] }; GROUPS.push(g); }
    g.items.push(name);
  }
  function def(name, group, fn, ay, ax) {
    var d3 = ay !== undefined;
    MODE = 'proc'; P = []; MV = []; MF = []; fn();
    reg(name, name, group, 'Procedural', d3, ay, ax);
    if (!d3) return;
    MODE = 'mesh'; P = []; MV = []; MF = []; fn();
    P = P.concat(meshEdges(MV, MF));
    reg(name + ' (mesh)', name, group, 'Mesh', d3, ay, ax);
    MODE = 'proc';
  }
  var phi = (1 + Math.sqrt(5)) / 2;

  /* basics (flat) */
  def('Circle', 'Basics', function () { curve(function (t) { return [Math.cos(t), Math.sin(t)]; }, 96); });
  def('Line', 'Basics', function () { line([-1, 0, 0], [1, 0, 0], [-1, 0, 0]); });
  def('Square', 'Basics', function () { line([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 0]); });
  def('Triangle', 'Basics', function () { curve(function (t) { return [Math.sin(t), Math.cos(t)]; }, 3); });
  def('Star', 'Basics', function () { var a = []; for (var i = 0; i <= 10; i++) { var r = i % 2 ? 0.42 : 1, t = i / 10 * TAU; a.push([Math.sin(t) * r, Math.cos(t) * r, 0]); } P.push(a); });
  def('Spiral', 'Basics', function () { var a = []; for (var i = 0; i <= 300; i++) { var t = i / 300; a.push([t * Math.cos(t * TAU * 6), t * Math.sin(t * TAU * 6), 0]); } P.push(a); });
  def('Lissajous 3:2', 'Basics', function () { curve(function (t) { return [Math.sin(3 * t + 0.5), Math.sin(2 * t)]; }, 300); });
  def('Lissajous 5:4', 'Basics', function () { curve(function (t) { return [Math.sin(5 * t + 0.3), Math.sin(4 * t)]; }, 500); });
  def('Rose', 'Basics', function () { curve(function (t) { var r = Math.cos(4 * t); return [r * Math.cos(t), r * Math.sin(t)]; }, 400); });
  def('Heart', 'Basics', function () { curve(function (t) { var s = Math.sin(t); return [16 * s * s * s, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]; }, 200); });
  def('Infinity', 'Basics', function () { curve(function (t) { return [Math.sin(t), Math.sin(2 * t) * 0.5]; }, 200); });

  /* solids */
  /* Tesseract: the 4D cube, turned a little in the XW and YW planes and seen in perspective from the fourth dimension */
  def('Tesseract', 'Solids', function () {
    var ax = 0.35, ay = 0.25;
    function c4(v) {
      var x = v & 1 ? 1 : -1, y = v & 2 ? 1 : -1, z = v & 4 ? 1 : -1, w = v & 8 ? 1 : -1;
      var x2 = x * Math.cos(ax) - w * Math.sin(ax), w2 = x * Math.sin(ax) + w * Math.cos(ax);
      var y2 = y * Math.cos(ay) - w2 * Math.sin(ay), w3 = y * Math.sin(ay) + w2 * Math.cos(ay), k = 1.2 / (2.6 - w3);
      return [x2 * k, y2 * k, z * k];
    }
    for (var v = 0; v < 16; v++) for (var d = 0; d < 4; d++) if (!(v & (1 << d))) line(c4(v), c4(v | (1 << d)));
  }, -0.5, 0.3);
  def('Tetrahedron', 'Solids', function () { solid([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]); }, -0.4, 0.3);
  def('Cube', 'Solids', function () { solid(perms(1, 1, 1)); }, -0.6, 0.35);
  def('Octahedron', 'Solids', function () { solid(perms(1, 0, 0)); }, -0.5, 0.3);
  def('Dodecahedron', 'Solids', function () { solid(perms(1, 1, 1).concat(perms(0, 1 / phi, phi))); }, -0.3, 0.25);
  def('Icosahedron', 'Solids', function () { solid(perms(0, 1, phi)); }, -0.3, 0.25);
  def('Pyramid', 'Solids', function () {
    if (MODE === 'mesh') { var i = [[-1, -0.7, -1], [1, -0.7, -1], [1, -0.7, 1], [-1, -0.7, 1], [0, 0.9, 0]].map(mv); MF.push([i[0], i[1], i[2], i[3]]); for (var k = 0; k < 4; k++) MF.push([i[k], i[(k + 1) % 4], i[4]]); return; }
    line([-1, -0.7, -1], [1, -0.7, -1], [1, -0.7, 1], [-1, -0.7, 1], [-1, -0.7, -1]);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { line([c[0], -0.7, c[1]], [0, 0.9, 0]); });
  }, -0.6, 0.35);
  def('Sphere', 'Solids', function () {
    if (MODE === 'mesh') { ell([0, 0, 0], 1, 1, 1); return; }
    for (var k = -2; k <= 2; k++) { var a = k * Math.PI / 6; loop([0, Math.sin(a), 0], X, Z, Math.cos(a), Math.cos(a), 24); }
    for (k = 0; k < 4; k++) { var b = k * Math.PI / 4; loop([0, 0, 0], [Math.cos(b), 0, Math.sin(b)], Y, 1, 1, 24); }
  }, -0.6, 0.35);
  def('Torus', 'Solids', function () {
    var pts = []; for (var i = 0; i < 24; i++) pts.push([0.7 * Math.cos(i / 24 * TAU), 0, 0.7 * Math.sin(i / 24 * TAU)]);
    sweep(pts, 0.28, 10, true);
  }, -0.6, 0.6);

  /* audio gear */
  def('Speaker cone', 'Audio gear', function () {
    loop([0, 0, 0.25], X, Y, 0.95, 0.95, 28); loop([0, 0, 0.25], X, Y, 0.8, 0.8, 28); loop([0, 0, 0.12], X, Y, 0.66, 0.66, 28);
    loop([0, 0, -0.15], X, Y, 0.3, 0.3, 20); loop([0, 0, -0.08], X, Y, 0.18, 0.18, 16);
    for (var i = 0; i < 12; i++) { var a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a); line([c * 0.8, s * 0.8, 0.25], [c * 0.3, s * 0.3, -0.15]); }
    for (i = 0; i < 4; i++) { a = i / 4 * TAU + 0.4; c = Math.cos(a); s = Math.sin(a); line([c * 0.95, s * 0.95, 0.25], [c * 0.5, s * 0.5, -0.3]); }
    tube([0, 0, -0.3], [0, 0, -0.62], 0.5, 0.5, 12);
  }, -0.75, 0.2);
  def('Headphones', 'Audio gear', function () {
    [-0.1, 0.1].forEach(function (z) { var a = []; for (var i = 0; i <= 20; i++) { var t = i / 20 * Math.PI; a.push([0.8 * Math.cos(t), 0.15 + 0.8 * Math.sin(t), z]); } P.push(a); });
    for (var i = 0; i <= 10; i++) { var t = i / 10 * Math.PI; line([0.8 * Math.cos(t), 0.15 + 0.8 * Math.sin(t), -0.1], [0.8 * Math.cos(t), 0.15 + 0.8 * Math.sin(t), 0.1]); }
    [-1, 1].forEach(function (s) {
      tube([s * 0.7, -0.1, 0], [s * 0.95, -0.1, 0], 0.38, 0.3, 14);
      loop([s * 0.66, -0.1, 0], Y, Z, 0.3, 0.3, 16); loop([s * 0.66, -0.1, 0], Y, Z, 0.38, 0.38, 16);
      line([s * 0.8, 0.15, 0.1], [s * 0.84, -0.1, 0.36]); line([s * 0.8, 0.15, -0.1], [s * 0.84, -0.1, -0.36]);
    });
  }, -0.5, 0.15);
  def('Knob round', 'Audio gear', function () {
    tube([0, -0.3, 0], [0, 0.4, 0], 0.62, 0.52, 16, Z); loop([0, -0.3, 0], X, Z, 0.85, 0.85, 28);
    line([0, 0.4, 0], [0, 0.4, 0.52], [0, -0.3, 0.62]); ticks(-0.3, 1);
  }, -0.5, 0.6);
  def('Knob fluted', 'Audio gear', function () {
    var rings = [[-0.3, 0.7], [0.4, 0.62]].map(function (h) {
      var a = []; for (var i = 0; i <= 60; i++) { var t = i / 60 * TAU, r = h[1] * (1 + 0.07 * Math.cos(10 * t)); a.push([Math.sin(t) * r, h[0], Math.cos(t) * r]); }
      P.push(a); return a;
    });
    for (var i = 0; i < 60; i += 3) line(rings[0][i], rings[1][i]);
    loop([0, 0.4, 0], X, Z, 0.42, 0.42, 20); line([0, 0.4, 0.2], [0, 0.4, 0.42]); ticks(-0.3, 0.95);
  }, -0.5, 0.6);
  def('Knob pointer', 'Audio gear', function () {
    tube([0, -0.3, 0], [0, -0.05, 0], 0.5, 0.46, 14, Z);
    var o = [[-0.28, -0.38], [0.28, -0.38], [0.3, 0.1], [0.06, 0.95], [-0.06, 0.95], [-0.3, 0.1]];
    var lo = o.map(function (p) { return [p[0], -0.05, p[1]]; }), hi = o.map(function (p) { return [p[0] * 0.75, 0.35, p[1] * 0.92]; });
    P.push(lo.concat([lo[0]])); P.push(hi.concat([hi[0]]));
    for (var i = 0; i < 6; i++) line(lo[i], hi[i]);
    line([0, 0.35, 0], [0, 0.35, 0.87]); ticks(-0.3, 1.05);
  }, -0.5, 0.6);
  def('Mixer fader', 'Audio gear', function () {
    box([0, 0, 0], 0.7, 0.08, 2); line([-0.04, 0.04, -0.8], [-0.04, 0.04, 0.8], [0.04, 0.04, 0.8], [0.04, 0.04, -0.8], [-0.04, 0.04, -0.8]);
    box([0, 0.2, 0.25], 0.42, 0.26, 0.28); line([-0.21, 0.33, 0.25], [0.21, 0.33, 0.25]);
    for (var i = 0; i <= 8; i++) line([0.2, 0.04, -0.8 + i * 0.2], [i % 4 ? 0.28 : 0.33, 0.04, -0.8 + i * 0.2]);
  }, -0.7, 0.55);

  /* figures and creatures */
  def('Man', 'Figures and creatures', function () {
    ell([0, 0.82, 0], 0.11, 0.13, 0.12); tube([0, 0.64, 0], [0, 0.72, 0], 0.05, 0.05, 6, Z);
    sweep([[0, 0.62, 0], [0, 0.42, 0], [0, 0.22, 0], [0, 0.08, 0]], [0.25, 0.21, 0.16, 0.18], 8, false, 0.55, Z);
    [-1, 1].forEach(function (s) {
      sweep([[s * 0.28, 0.58, 0], [s * 0.35, 0.32, 0], [s * 0.38, 0.06, 0.06]], [0.055, 0.045, 0.035], 6, false, 1, Z);
      sweep([[s * 0.09, 0.06, 0], [s * 0.11, -0.4, 0.02], [s * 0.12, -0.88, 0]], [0.085, 0.06, 0.045], 6, false, 1, Z);
      box([s * 0.12, -0.92, 0.07], 0.1, 0.06, 0.24);
    });
  }, -0.5, 0.12);
  def('Woman', 'Figures and creatures', function () {
    ell([0, 0.82, 0], 0.1, 0.125, 0.11); loop([0, 0.76, -0.03], X, Z, 0.15, 0.15); loop([0, 0.86, -0.02], X, Z, 0.13, 0.14);
    tube([0, 0.64, 0], [0, 0.71, 0], 0.04, 0.04, 6, Z);
    sweep([[0, 0.61, 0], [0, 0.47, 0], [0, 0.31, 0], [0, 0.15, 0]], [0.19, 0.17, 0.12, 0.2], 8, false, 0.6, Z);
    sweep([[0, 0.15, 0], [0, -0.32, 0]], [0.2, 0.37], 10, false, 0.75, Z);
    [-1, 1].forEach(function (s) {
      sweep([[s * 0.22, 0.57, 0], [s * 0.28, 0.32, 0], [s * 0.31, 0.08, 0.05]], [0.042, 0.036, 0.028], 6, false, 1, Z);
      sweep([[s * 0.1, -0.32, 0], [s * 0.1, -0.88, 0]], [0.055, 0.035], 6, false, 1, Z);
      box([s * 0.1, -0.92, 0.05], 0.07, 0.05, 0.2);
    });
  }, -0.5, 0.12);
  /* Wire head: a human head as a fine grid of rings and meridians, like a scanned wireframe: brow, eye sockets, nose,
     cheekbones, lips, chin and jaw are pressed into an egg-shaped skull, with ears and a neck */
  def('Wire head', 'Figures and creatures', function () {
    function g(d) { return Math.exp(-d * d); }
    function sm(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
    /* the skull and jaw as half-width, front depth and back depth at each height, then the face pressed into the front */
    function hp(y, lon) {
      var cap = y > 0.35 ? Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.35) / 0.62, 2))) : 1, jw = sm((-0.05 - y) / 0.8);
      var bot = y < -0.78 ? Math.sqrt(Math.max(0, 1 - Math.pow((-0.78 - y) / 0.14, 2))) : 1;
      var W = (0.6 - 0.2 * jw) * cap * bot, F = (0.62 - 0.06 * jw) * cap * bot, B = (0.8 - 0.55 * sm((-0.05 - y) / 0.55)) * cap * bot;
      var sn = Math.sin(lon), cs = Math.cos(lon), x = W * sn, z = (cs > 0 ? F : B) * cs;
      var fr = cs > 0 ? cs * cs : 0, ax = Math.abs(x);
      var np = sm((0.18 - y) / 0.4), nose = (0.03 + 0.17 * np) * (y > -0.27 ? 1 : g((y + 0.27) / 0.04)) * g(x / (0.06 + 0.07 * np));
      var face = nose - 0.08 * g((ax - 0.23) / 0.11) * g((y - 0.11) / 0.07) + 0.035 * g(ax / 0.4) * g((y - 0.24) / 0.05)
        + 0.05 * g((ax - 0.34) / 0.1) * g((y + 0.04) / 0.08) + 0.045 * g(x / 0.16) * g((y + 0.37) / 0.035)
        + 0.04 * g(x / 0.14) * g((y + 0.47) / 0.035) - 0.03 * g(x / 0.17) * g((y + 0.42) / 0.015) + 0.05 * g(x / 0.15) * g((y + 0.68) / 0.08);
      return [x, y, z + face * fr];
    }
    var secs = [], NR = 32, NM = 44, r, k;
    for (r = 0; r <= NR; r++) { var y = -0.9 + 1.85 * r / NR, ring = []; for (k = 0; k < NM; k++) ring.push(hp(y, k / NM * TAU)); secs.push(ring); }
    loft(secs, true);
    var neck = []; for (r = 0; r < 4; r++) { var yy = -0.55 - r * 0.17, rg = []; for (k = 0; k < NM / 2; k++) { var t = k / (NM / 2) * TAU; rg.push([0.25 * Math.sin(t), yy, -0.1 + 0.27 * Math.cos(t)]); } neck.push(rg); }
    loft(neck, true);
    [-1, 1].forEach(function (sd) { loop([sd * 0.6, 0.06, -0.08], Z, Y, 0.11, 0.19, 14); loop([sd * 0.62, 0.05, -0.07], Z, Y, 0.055, 0.1, 10); });
  }, -0.55, 0.12);
  def('Snake', 'Figures and creatures', function () {
    var pts = [], rad = [];
    for (var i = 0; i <= 44; i++) {
      var t = i / 44, up = Math.max(0, (t - 0.78) / 0.22);
      pts.push([-0.95 + 1.6 * t - 0.25 * up * up, -0.3 + 0.75 * up * up * (3 - 2 * up), 0.38 * Math.sin(t * TAU * 1.6) * (1 - up)]);
      rad.push(t > 0.95 ? 0.1 - (t - 0.95) * 0.9 : 0.02 + 0.06 * Math.min(1, t * 3));
    }
    sweep(pts, rad, 6);
    var h = pts[44]; line([h[0] + 0.12, h[1] + 0.02, 0.05], [h[0] + 0.04, h[1], 0], [h[0] + 0.12, h[1] + 0.02, -0.05]);
  }, -0.35, 0.4);
  def('Tarantula', 'Figures and creatures', function () {
    ell([0, 0.08, -0.48], 0.33, 0.28, 0.4); ell([0, 0.02, 0.08], 0.26, 0.16, 0.3);
    [-1, 1].forEach(function (s) {
      [62, 26, -12, -48].forEach(function (deg) {
        var a = deg * Math.PI / 180, d = [s * Math.cos(a), 0, Math.sin(a)], b = add([0, 0.02, 0.08], mul(d, 0.22));
        sweep([b, add(b, add(mul(d, 0.4), [0, 0.42, 0])), add(b, add(mul(d, 0.75), [0, 0.22, 0])), add(b, add(mul(d, 1.02), [0, -0.36, 0]))], [0.055, 0.05, 0.04, 0.012], 4, false, 1, Z);
      });
      line([s * 0.08, 0, 0.36], [s * 0.1, 0.06, 0.52], [s * 0.09, -0.12, 0.6]);
    });
  }, -0.45, 0.55);
  def('Bird in flight', 'Figures and creatures', function () {
    sweep([[0, 0, -0.45], [0, 0, -0.2], [0, 0.02, 0.1], [0, 0.05, 0.35], [0, 0.08, 0.48]], [0.03, 0.12, 0.14, 0.09, 0.06], 6);
    ell([0, 0.1, 0.56], 0.08, 0.08, 0.09); line([0.03, 0.1, 0.63], [0, 0.08, 0.82], [-0.03, 0.1, 0.63]);
    line([-0.06, 0, -0.4], [-0.22, 0, -0.85], [0, 0, -0.72], [0.22, 0, -0.85], [0.06, 0, -0.4]);
    [-1, 1].forEach(function (s) {
      var W = [s * 0.6, 0.38, 0.28], M = [s * 0.7, 0.2, -0.3];
      line([s * 0.1, 0.05, 0.2], W, [s * 1.2, 0.2, -0.05], [s * 0.95, 0.2, -0.22], M, [s * 0.4, 0.12, -0.28], [s * 0.1, 0.02, -0.15]);
      line(W, [s * 0.95, 0.2, -0.22]); line(W, M); line(W, [s * 0.4, 0.12, -0.28]);
    });
  }, -0.7, 0.45);
  def('Chinese dragon', 'Figures and creatures', function () {
    var pts = [], rad = [], i;
    for (i = 0; i <= 48; i++) {
      var t = i / 48;
      pts.push([-1 + 1.8 * t, 0.3 * Math.sin(t * TAU * 1.5), 0.3 * Math.sin(t * TAU + 1)]);
      rad.push(0.02 + 0.09 * Math.sin(Math.PI * Math.pow(t, 0.6) * 0.92));
    }
    sweep(pts, rad, 6);
    for (i = 3; i < 46; i += 2) line(add(pts[i], [0, rad[i], 0]), add(pts[i], [-0.05, rad[i] + 0.09, 0]), add(pts[i + 1], [0, rad[i + 1], 0]));
    var H = pts[48];
    sweep([H, add(H, [0.14, 0.04, 0]), add(H, [0.32, 0, 0])], [0.09, 0.12, 0.06], 6);
    line(pts[0], add(pts[0], [-0.16, 0.1, 0])); line(pts[0], add(pts[0], [-0.19, 0, 0])); line(pts[0], add(pts[0], [-0.16, -0.1, 0]));
    [-1, 1].forEach(function (s) {
      line(add(H, [0.1, 0.1, s * 0.06]), add(H, [-0.08, 0.3, s * 0.12]), add(H, [-0.22, 0.34, s * 0.14])); line(add(H, [-0.08, 0.3, s * 0.12]), add(H, [-0.06, 0.42, s * 0.16]));
      line(add(H, [0.3, 0, s * 0.05]), add(H, [0.44, -0.08, s * 0.16]), add(H, [0.42, -0.26, s * 0.24]), add(H, [0.3, -0.36, s * 0.22]));
      [14, 33].forEach(function (k) {
        var p = pts[k], r = rad[k], f = add(p, [0.14, -r - 0.26, s * 0.2]);
        line(add(p, [0, -r * 0.6, s * 0.06]), add(p, [0.04, -r - 0.14, s * 0.2]), f);
        line(f, add(f, [0.08, -0.04, 0.05])); line(f, add(f, [0.09, -0.04, 0])); line(f, add(f, [0.08, -0.04, -0.05]));
      });
    });
  }, -0.3, 0.25);

  /* robots */
  def('Robot humanoid', 'Robots', function () {
    box([0, 0.72, 0], 0.4, 0.3, 0.34); loop([-0.09, 0.74, 0.17], X, Y, 0.05, 0.05, 10); loop([0.09, 0.74, 0.17], X, Y, 0.05, 0.05, 10);
    line([-0.1, 0.63, 0.17], [0.1, 0.63, 0.17]); line([0, 0.87, 0], [0, 1.02, 0]); loop([0, 1.06, 0], X, Y, 0.04, 0.04, 8);
    tube([0, 0.52, 0], [0, 0.57, 0], 0.08, 0.08, 6, Z); box([0, 0.25, 0], 0.6, 0.54, 0.36);
    line([-0.2, 0.42, 0.18], [0.2, 0.42, 0.18], [0.2, 0.2, 0.18], [-0.2, 0.2, 0.18], [-0.2, 0.42, 0.18]); loop([0, 0.31, 0.18], X, Y, 0.07, 0.07, 10);
    box([0, -0.1, 0], 0.44, 0.12, 0.3);
    [-1, 1].forEach(function (s) {
      box([s * 0.4, 0.3, 0], 0.14, 0.42, 0.16); box([s * 0.4, -0.06, 0.02], 0.12, 0.28, 0.14);
      line([s * 0.36, -0.2, 0.02], [s * 0.36, -0.3, 0.06]); line([s * 0.44, -0.2, 0.02], [s * 0.44, -0.3, 0.06]);
      box([s * 0.14, -0.45, 0], 0.16, 0.56, 0.2); box([s * 0.14, -0.8, 0.06], 0.22, 0.12, 0.36);
    });
  }, -0.5, 0.15);
  def('Robot rover', 'Robots', function () {
    [-1, 1].forEach(function (s) {
      var a = loop([s * 0.4, -0.55, 0], Y, Z, 0.2, 0.62, 24), b = loop([s * 0.62, -0.55, 0], Y, Z, 0.2, 0.62, 24);
      for (var i = 0; i < 24; i += 2) line(a[i], b[i]);
      [-0.42, 0, 0.42].forEach(function (z) { loop([s * 0.62, -0.55, z], Y, Z, 0.13, 0.13, 10); });
      tube([s * 0.18, 0.4, 0.24], [s * 0.18, 0.4, 0.42], 0.1, 0.12, 10);
      line([s * 0.3, -0.4, 0.4], [s * 0.3, -0.2, 0.75], [s * 0.36, -0.1, 0.88]); line([s * 0.3, -0.2, 0.75], [s * 0.24, -0.26, 0.9]);
    });
    box([0, -0.45, 0], 0.76, 0.2, 0.9); tube([0, -0.35, -0.1], [0, 0.26, 0.05], 0.07, 0.06, 6, Z);
    box([0, 0.4, 0.08], 0.72, 0.26, 0.32); line([0.25, 0.53, 0], [0.32, 0.85, -0.05]);
  }, -0.6, 0.3);
  def('Robot arm', 'Robots', function () {
    tube([0, -0.9, 0], [0, -0.72, 0], 0.46, 0.4, 14, Z); tube([0, -0.72, 0], [0, -0.52, 0], 0.24, 0.24, 10, Z);
    tube([0, -0.4, -0.16], [0, -0.4, 0.16], 0.17, 0.17, 10);
    sweep([[0, -0.4, 0], [-0.35, 0.35, 0]], [0.11, 0.09], 6, false, 1, Z);
    tube([-0.35, 0.35, -0.13], [-0.35, 0.35, 0.13], 0.14, 0.14, 10);
    sweep([[-0.35, 0.35, 0], [0.42, 0.6, 0]], [0.08, 0.06], 6, false, 1, Z);
    tube([0.42, 0.6, -0.09], [0.42, 0.6, 0.09], 0.09, 0.09, 8);
    line([0.42, 0.6, 0], [0.56, 0.65, 0]); line([0.52, 0.78, 0], [0.58, 0.52, 0]);
    line([0.52, 0.78, 0], [0.76, 0.78, 0]); line([0.58, 0.52, 0], [0.8, 0.6, 0]);
  }, -0.35, 0.2);

  /* ---------- more building blocks ---------- */
  function rotZ(p, a) { var c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; }
  function rotY(p, a) { var c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; }
  function poly(pts) { if (MODE === 'mesh') MF.push(pts.map(mv)); else P.push(pts.concat([pts[0]])); }
  function prism(out, z0, z1, tf) {
    tf = tf || function (p) { return p; };
    var a = out.map(function (p) { return tf([p[0], p[1], z0]); }), b = out.map(function (p) { return tf([p[0], p[1], z1]); }), n = out.length, i;
    if (MODE === 'mesh') { var ia = a.map(mv), ib = b.map(mv); MF.push(ia.slice()); MF.push(ib.slice()); for (i = 0; i < n; i++) MF.push([ia[i], ia[(i + 1) % n], ib[(i + 1) % n], ib[i]]); }
    else { P.push(a.concat([a[0]])); P.push(b.concat([b[0]])); for (i = 0; i < n; i++) line(a[i], b[i]); }
  }
  function loft(secs, closed) {
    var m = secs[0].length, i, k;
    if (MODE === 'mesh') {
      var idx = secs.map(function (s) { return s.map(mv); });
      for (i = 0; i < secs.length - 1; i++) for (k = 0; k < (closed ? m : m - 1); k++) quad(idx[i][k], idx[i][(k + 1) % m], idx[i + 1][(k + 1) % m], idx[i + 1][k]);
    } else {
      secs.forEach(function (s) { P.push(closed ? s.concat([s[0]]) : s); });
      for (k = 0; k < m; k++) P.push(secs.map(function (s) { return s[k]; }));
    }
  }
  function lathe(prof, n, cx, cz) { sweep(prof.map(function (p) { return [cx || 0, p[1], cz || 0]; }), prof.map(function (p) { return Math.max(p[0], 0.002); }), n || 12, false, 1, Z); }
  function ringTube(c, R, r, n) { var pts = []; for (var i = 0; i < (n || 12); i++) { var t = i / (n || 12) * TAU; pts.push([c[0] + R * Math.cos(t), c[1] + R * Math.sin(t), c[2]]); } sweep(pts, r, 4, true, 1, Z); }

  /* everyday objects */
  def('Scissors', 'Everyday objects', function () {
    [-1, 1].forEach(function (s) {
      var tf = function (p) { return rotZ([p[0], p[1], p[2] + s * 0.025], s * 0.22); };
      prism([[-0.07, 0], [0.07, 0], [0.03, 0.92], [0, 1]], -0.02, 0.02, tf);
      prism([[-0.04, 0], [0.04, 0], [0.04, -0.42], [-0.04, -0.42]], -0.02, 0.02, tf);
      var c = tf([0, -0.6, 0]); ringTube(c, 0.18, 0.04, 12);
    });
    loop([0, 0, 0.05], X, Y, 0.04, 0.04, 8);
  }, -0.3, 0.2);
  def('Soda can', 'Everyday objects', function () {
    lathe([[0.3, -0.92], [0.36, -0.86], [0.38, -0.78], [0.38, 0.7], [0.33, 0.85], [0.3, 0.9], [0.31, 0.93]], 16);
    loop([0, 0.9, 0], X, Z, 0.27, 0.27, 16); loop([0, 0.905, 0.1], X, Z, 0.07, 0.1, 10); loop([0, 0.905, -0.06], X, Z, 0.05, 0.08, 8);
    loop([0, -0.6, 0], X, Z, 0.385, 0.385, 16); loop([0, 0.5, 0], X, Z, 0.385, 0.385, 16);
  }, -0.4, 0.3);
  def('Banana', 'Everyday objects', function () {
    var pts = [], rad = [];
    for (var i = 0; i <= 10; i++) { var a = -1 + i * 0.2; pts.push([1.1 * Math.sin(a), 0.9 - 1.1 * Math.cos(a), 0]); rad.push(0.05 + 0.13 * Math.pow(Math.sin(Math.PI * i / 10), 0.6)); }
    sweep(pts, rad, 5, false, 1, Z);
    tube(pts[10], add(pts[10], [0.14, 0.16, 0]), 0.04, 0.03, 5, Z);
  }, -0.3, 0.2);
  def('Open book', 'Everyday objects', function () {
    [-1, 1].forEach(function (s) {
      [0, 0.04].forEach(function (lift, li) {
        var sec = function (z) { var a = []; for (var j = 0; j <= 5; j++) a.push([s * (0.02 + j * (0.17 - li * 0.006)), 0.02 + lift + 0.12 * Math.sin(Math.PI * j / 5) * (1 - j / 10), z]); return a; };
        loft([sec(-0.62), sec(0), sec(0.62)]);
      });
      box([s * 0.46, -0.03, 0], 0.92, 0.03, 1.32);
      for (var r = 0; r < 5; r++) line([s * 0.14, 0.2, 0.45 - r * 0.2], [s * 0.74, 0.14, 0.45 - r * 0.2]);
    });
    tube([0, 0, -0.66], [0, 0, 0.66], 0.03, 0.03, 5);
  }, -0.4, 0.6);
  def('CRT television', 'Everyday objects', function () {
    var rect = function (w, h, z, y) { return [[-w, -h + y, z], [w, -h + y, z], [w, h + y, z], [-w, h + y, z]]; };
    loft([rect(0.8, 0.6, 0.3, 0), rect(0.8, 0.6, 0, 0), rect(0.45, 0.38, -0.65, 0.02)], true);
    poly(rect(0.8, 0.6, 0.3, 0)); poly(rect(0.45, 0.38, -0.65, 0.02));
    var scr = []; for (var i = 0; i <= 32; i++) { var t = i / 32 * TAU, c = Math.cos(t), s = Math.sin(t); scr.push([-0.17 + 0.52 * Math.sign(c) * Math.pow(Math.abs(c), 0.45), 0.02 + 0.44 * Math.sign(s) * Math.pow(Math.abs(s), 0.45), 0.31]); }
    P.push(scr);
    tube([0.58, 0.3, 0.3], [0.58, 0.3, 0.39], 0.1, 0.08, 8); tube([0.58, 0.02, 0.3], [0.58, 0.02, 0.39], 0.1, 0.08, 8);
    for (i = 0; i < 4; i++) line([0.46, -0.24 - i * 0.07, 0.31], [0.7, -0.24 - i * 0.07, 0.31]);
    [[-0.6, 0.2], [0.6, 0.2], [-0.6, -0.1], [0.6, -0.1]].forEach(function (q) { tube([q[0], -0.6, q[1]], [q[0] * 1.08, -0.78, q[1]], 0.04, 0.03, 5, Z); });
    ell([0, 0.62, 0], 0.1, 0.05, 0.1);
    line([0, 0.65, 0], [-0.55, 1.35, 0]); line([0, 0.65, 0], [0.5, 1.4, 0]);
    loop([-0.55, 1.37, 0], X, Y, 0.025, 0.025, 6); loop([0.5, 1.42, 0], X, Y, 0.025, 0.025, 6);
  }, -0.45, 0.15);
  def('MIDI keyboard', 'Audio gear', function () {
    box([0, 0, 0], 2, 0.12, 0.8);
    var black = [1, 1, 0, 1, 1, 1, 0];
    for (var i = 0; i < 15; i++) {
      var x = -0.72 + i * 0.112;
      box([x, 0.085, 0.13], 0.104, 0.05, 0.5);
      if (i < 14 && black[i % 7]) box([x + 0.056, 0.13, 0.02], 0.06, 0.07, 0.3);
    }
    for (i = 0; i < 5; i++) tube([-0.6 + i * 0.3, 0.06, -0.28], [-0.6 + i * 0.3, 0.15, -0.28], 0.045, 0.04, 8, Z);
    box([-0.9, 0.08, 0.1], 0.06, 0.06, 0.3); box([-0.82, 0.08, 0.1], 0.06, 0.06, 0.3);
  }, -0.5, 0.6);

  /* vehicles and sci-fi */
  def('Speedboat', 'Vehicles and sci-fi', function () {
    var zs = [-0.9, -0.4, 0.2, 0.7, 1.02], w = [0.38, 0.42, 0.4, 0.25, 0.02], gy = [0.12, 0.12, 0.13, 0.17, 0.24], ky = [-0.12, -0.16, -0.16, -0.1, 0.12];
    loft(zs.map(function (z, i) { return [[-w[i], gy[i], z], [-0.7 * w[i], (gy[i] + ky[i]) / 2 - 0.03, z], [0, ky[i], z], [0.7 * w[i], (gy[i] + ky[i]) / 2 - 0.03, z], [w[i], gy[i], z]]; }));
    poly([[-0.38, 0.12, -0.9], [-0.266, -0.03, -0.9], [0, -0.12, -0.9], [0.266, -0.03, -0.9], [0.38, 0.12, -0.9]]);
    poly([[-0.4, 0.13, 0.2], [0.4, 0.13, 0.2], [0.25, 0.17, 0.7], [0, 0.24, 1.02], [-0.25, 0.17, 0.7]]);
    poly([[-0.32, 0.14, 0.2], [0.32, 0.14, 0.2], [0.25, 0.42, 0.04], [-0.25, 0.42, 0.04]]);
    box([0, 0.05, -0.3], 0.5, 0.2, 0.22); box([0, 0.04, -1], 0.16, 0.42, 0.16);
    tube([0, -0.2, -1.02], [0, -0.2, -1.14], 0.07, 0.03, 6);
  }, -0.7, 0.35);
  def('Rocket ship', 'Vehicles and sci-fi', function () {
    lathe([[0.16, -0.75], [0.3, -0.6], [0.34, -0.2], [0.32, 0.3], [0.2, 0.7], [0.02, 1]], 12);
    lathe([[0.24, -0.95], [0.14, -0.75]], 10);
    for (var k = 0; k < 3; k++) { var a = k * TAU / 3 + 0.5, c = Math.cos(a), s = Math.sin(a); poly([[0.3, -0.55], [0.78, -0.95], [0.72, -0.5], [0.33, -0.05]].map(function (q) { return [q[0] * c, q[1], q[0] * s]; })); }
    loop([0, 0.28, 0.325], X, Y, 0.09, 0.09, 10); loop([0, 0, 0.34], X, Y, 0.09, 0.09, 10); loop([0, 0.5, 0], X, Z, 0.27, 0.27, 12);
  }, -0.4, 0.15);
  /* an original fighter: cranked delta wings on a flat centre panel, two canted fins, a bubble canopy and twin exhausts */
  def('Delta fighter', 'Vehicles and sci-fi', function () {
    /* a flat centre panel joins the wings: nose to tail, no round body */
    poly([[0, 0, 1], [0.12, 0, 0.35], [0.14, 0, -0.55], [-0.14, 0, -0.55], [-0.12, 0, 0.35]]);
    poly([[0.12, 0, 0.35], [0.95, 0, -0.45], [0.95, 0, -0.62], [0.14, 0, -0.55]]);
    poly([[-0.12, 0, 0.35], [-0.95, 0, -0.45], [-0.95, 0, -0.62], [-0.14, 0, -0.55]]);
    poly([[0.1, 0.08, -0.3], [0.3, 0.48, -0.62], [0.32, 0.48, -0.76], [0.12, 0.08, -0.7]]);
    poly([[-0.1, 0.08, -0.3], [-0.3, 0.48, -0.62], [-0.32, 0.48, -0.76], [-0.12, 0.08, -0.7]]);
    ell([0, 0.11, 0.42], 0.07, 0.07, 0.2);
    loop([0.08, -0.03, -0.56], X, Y, 0.055, 0.04, 10); loop([-0.08, -0.03, -0.56], X, Y, 0.055, 0.04, 10);
  }, -0.7, 0.4);
  def('Ray gun', 'Vehicles and sci-fi', function () {
    sweep([[0, 0, -0.5], [0, 0, -0.3], [0, 0, 0], [0, 0, 0.25], [0, 0, 0.45], [0, 0, 0.75], [0, 0, 0.8]], [0.08, 0.2, 0.24, 0.14, 0.09, 0.07, 0.02], 10);
    loop([0, 0, 0.5], X, Y, 0.2, 0.2, 14); loop([0, 0, 0.6], X, Y, 0.16, 0.16, 12); loop([0, 0, 0.7], X, Y, 0.12, 0.12, 10);
    ell([0, 0, 0.9], 0.06, 0.06, 0.06);
    prism([[-0.25, -0.15], [-0.05, -0.15], [-0.12, -0.75], [-0.36, -0.75]], -0.07, 0.07, function (p) { return [p[2], p[1], p[0]]; });
    line([0, -0.2, -0.05], [0, -0.42, 0.02], [0, -0.45, 0.14], [0, -0.22, 0.2]);
    poly([[0, 0.2, -0.3], [0, 0.44, -0.46], [0, 0.22, -0.05]]);
  }, -1.1, 0.15);
  def('Spaceman', 'Figures and creatures', function () {
    ell([0, 0.7, 0], 0.24, 0.24, 0.24); loop([0, 0.7, 0.21], X, Y, 0.16, 0.13, 12);
    sweep([[0, 0.44, 0], [0, 0.2, 0], [0, -0.05, 0]], [0.3, 0.27, 0.25], 8, false, 0.75, Z);
    box([0, 0.25, -0.3], 0.42, 0.5, 0.2); box([0, 0.25, 0.21], 0.2, 0.14, 0.06); line([0.14, 0.5, -0.3], [0.2, 0.95, -0.3]);
    [-1, 1].forEach(function (s) {
      sweep([[s * 0.3, 0.4, 0], [s * 0.6, 0.3, 0.05], [s * 0.8, 0.05, 0.15]], [0.1, 0.09, 0.085], 6, false, 1, Z);
      ell([s * 0.84, -0.04, 0.17], 0.09, 0.09, 0.09);
      sweep([[s * 0.13, -0.05, 0], [s * 0.22, -0.45, 0.05], [s * 0.3, -0.85, 0]], [0.13, 0.115, 0.1], 6, false, 1, Z);
      box([s * 0.3, -0.92, 0.06], 0.18, 0.12, 0.3);
    });
  }, -0.4, 0.1);
  def('Gorilla', 'Figures and creatures', function () {
    sweep([[0, -0.05, -0.4], [0, 0.15, -0.15], [0, 0.32, 0.12], [0, 0.36, 0.3]], [0.26, 0.33, 0.4, 0.34], 8, false, 0.8, X);
    ell([0, 0.55, 0.42], 0.19, 0.2, 0.2); ell([0, 0.72, 0.36], 0.1, 0.1, 0.12); ell([0, 0.47, 0.6], 0.12, 0.1, 0.1);
    line([-0.14, 0.6, 0.58], [0.14, 0.6, 0.58]);
    [-1, 1].forEach(function (s) {
      sweep([[s * 0.42, 0.38, 0.28], [s * 0.55, 0, 0.38], [s * 0.5, -0.45, 0.5], [s * 0.5, -0.8, 0.52]], [0.13, 0.12, 0.11, 0.09], 6, false, 1, Z);
      box([s * 0.5, -0.84, 0.56], 0.16, 0.1, 0.2);
      sweep([[s * 0.2, -0.05, -0.4], [s * 0.3, -0.4, -0.25], [s * 0.28, -0.8, -0.4]], [0.16, 0.13, 0.1], 6, false, 1, Z);
      box([s * 0.28, -0.85, -0.3], 0.16, 0.08, 0.3);
    });
  }, -0.9, 0.15);

  /* trees */
  def('Pine tree', 'Trees', function () {
    tube([0, -0.95, 0], [0, -0.6, 0], 0.07, 0.06, 6, Z);
    for (var k = 0; k < 4; k++) sweep([[0, -0.6 + k * 0.35, 0], [0, -0.05 + k * 0.35, 0]], [0.5 - 0.1 * k, 0.02], 8, false, 1, Z);
  }, -0.4, 0.2);
  def('Oak tree', 'Trees', function () {
    sweep([[0, -0.95, 0], [0, -0.5, 0], [0.03, -0.2, 0]], [0.12, 0.08, 0.07], 6, false, 1, Z);
    tube([0.02, -0.3, 0], [-0.3, 0.05, 0.1], 0.05, 0.03, 5, Z); tube([0.02, -0.3, 0], [0.34, 0.05, -0.1], 0.05, 0.03, 5, Z);
    ell([0, 0.3, 0], 0.5, 0.42, 0.5); ell([-0.35, 0.1, 0.1], 0.3, 0.26, 0.3); ell([0.38, 0.12, -0.1], 0.3, 0.26, 0.3); ell([0, 0.6, 0], 0.3, 0.25, 0.3);
  }, -0.4, 0.15);
  def('Palm tree', 'Trees', function () {
    var tr = [], rad = [], i;
    for (i = 0; i <= 6; i++) { tr.push([0.25 * (i / 6) * (i / 6), -0.95 + 1.45 * i / 6, 0]); rad.push(0.07 - 0.004 * i); }
    sweep(tr, rad, 6, false, 1, Z);
    var T = tr[6];
    for (var k = 0; k < 7; k++) {
      var a = k * TAU / 7, c = Math.cos(a), s = Math.sin(a), mid = [], lf = [], rt = [];
      for (var j = 0; j <= 6; j++) {
        var d = j / 6 * 0.78, y = 0.24 * Math.sin(Math.PI * j / 6 * 0.9) - 0.5 * (j / 6) * (j / 6), w = 0.08 * Math.sin(Math.PI * j / 6);
        mid.push([T[0] + c * d, T[1] + y, s * d]); lf.push([T[0] + c * d - s * w, T[1] + y - 0.03, s * d + c * w]); rt.push([T[0] + c * d + s * w, T[1] + y - 0.03, s * d - c * w]);
      }
      loft([lf, mid, rt]);
    }
    ell([T[0] + 0.06, T[1] - 0.08, 0.05], 0.06, 0.06, 0.06); ell([T[0] - 0.05, T[1] - 0.09, -0.04], 0.06, 0.06, 0.06);
  }, -0.4, 0.2);

  /* fractals */
  def('Fractal tree', 'Fractals', function () {
    (function branch(p, d, l, r, depth) {
      var e = add(p, mul(d, l));
      if (depth === 0) { line(p, e); return; }
      tube(p, e, r, r * 0.7, 4, Math.abs(d[1]) > 0.9 ? Z : Y);
      var side = norm(cross(d, Math.abs(d[1]) > 0.9 ? X : Y)), up = cross(side, d);
      for (var k = 0; k < 3; k++) {
        var az = k * TAU / 3 + depth * 0.7, perp = add(mul(side, Math.cos(az)), mul(up, Math.sin(az)));
        branch(e, norm(add(mul(d, Math.cos(0.55)), mul(perp, Math.sin(0.55)))), l * 0.68, r * 0.7, depth - 1);
      }
    })([0, -0.95, 0], [0, 1, 0], 0.62, 0.06, 4);
  }, -0.4, 0.15);
  def('Sierpinski pyramid', 'Fractals', function () {
    (function sub4(V, depth) {
      if (depth === 0) { solid(V); return; }
      V.forEach(function (c) { sub4(V.map(function (v) { return mul(add(v, c), 0.5); }), depth - 1); });
    })([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 3);
  }, -0.4, 0.3);
  def('Menger sponge', 'Fractals', function () {
    for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) if ((x === 0) + (y === 0) + (z === 0) < 2) box([x * 0.66, y * 0.66, z * 0.66], 0.66, 0.66, 0.66);
  }, -0.6, 0.35);
  def('Koch snowflake', 'Fractals', function () {
    var pts = [[0, 1], [0.866, -0.5], [-0.866, -0.5], [0, 1]];
    for (var it = 0; it < 3; it++) {
      var o = [];
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1], dx = (b[0] - a[0]) / 3, dy = (b[1] - a[1]) / 3;
        o.push(a, [a[0] + dx, a[1] + dy], [a[0] + 1.5 * dx + 0.866 * dy, a[1] + 1.5 * dy - 0.866 * dx], [a[0] + 2 * dx, a[1] + 2 * dy]);
      }
      o.push(pts[pts.length - 1]); pts = o;
    }
    P.push(pts.map(function (p) { return [p[0], p[1], 0]; }));
  });
  def('Sierpinski triangle', 'Fractals', function () {
    (function tri(a, b, c, depth) {
      if (depth === 0) { P.push([a, b, c, a]); return; }
      var ab = mul(add(a, b), 0.5), bc = mul(add(b, c), 0.5), ca = mul(add(c, a), 0.5);
      tri(a, ab, ca, depth - 1); tri(ab, b, bc, depth - 1); tri(ca, bc, c, depth - 1);
    })([0, 1, 0], [0.866, -0.5, 0], [-0.866, -0.5, 0], 4);
  });
  def('Dragon curve', 'Fractals', function () {
    var turns = [], i;
    for (var it = 0; it < 10; it++) { var n = turns.length; turns.push(1); for (i = n - 1; i >= 0; i--) turns.push(-turns[i]); }
    var p = [0, 0, 0], d = [1, 0], pts = [p];
    for (i = 0; i <= turns.length; i++) { p = [p[0] + d[0], p[1] + d[1], 0]; pts.push(p); if (i < turns.length) d = turns[i] > 0 ? [-d[1], d[0]] : [d[1], -d[0]]; }
    P.push(pts);
  });
  def('Hilbert curve', 'Fractals', function () {
    var pts = [];
    (function hil(x, y, xi, xj, yi, yj, n) {
      if (n <= 0) { pts.push([x + (xi + yi) / 2, y + (xj + yj) / 2, 0]); return; }
      hil(x, y, yi / 2, yj / 2, xi / 2, xj / 2, n - 1); hil(x + xi / 2, y + xj / 2, xi / 2, xj / 2, yi / 2, yj / 2, n - 1);
      hil(x + xi / 2 + yi / 2, y + xj / 2 + yj / 2, xi / 2, xj / 2, yi / 2, yj / 2, n - 1); hil(x + xi / 2 + yi, y + xj / 2 + yj, -yi / 2, -yj / 2, -xi / 2, -xj / 2, n - 1);
    })(0, 0, 1, 0, 0, 1, 4);
    P.push(pts);
  });

  /* chess */
  def('Chess board', 'Chess', function () {
    var i, j, q = function (a, b) { return [-1 + a * 0.25, 0, -1 + b * 0.25]; };
    if (MODE === 'mesh') {
      var g = []; for (i = 0; i <= 8; i++) { g.push([]); for (j = 0; j <= 8; j++) g[i].push(mv(q(i, j))); }
      for (i = 0; i < 8; i++) for (j = 0; j < 8; j++) { if ((i + j) % 2) MF.push([g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]]); else quad(g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]); }
    } else {
      for (i = 0; i <= 8; i++) { line(q(i, 0), q(i, 8)); line(q(0, i), q(8, i)); }
      for (i = 0; i < 8; i++) for (j = 0; j < 8; j++) if ((i + j) % 2 === 0) line(q(i, j), q(i + 1, j + 1));
    }
    box([0, -0.07, 0], 2.16, 0.12, 2.16);
  }, -0.6, 0.6);
  def('Pawn', 'Chess', function () {
    lathe([[0.32, -0.9], [0.32, -0.8], [0.22, -0.7], [0.11, -0.25], [0.2, -0.18], [0.1, -0.1]], 10); ell([0, 0.08, 0], 0.19, 0.19, 0.19);
  }, -0.4, 0.2);
  def('Rook', 'Chess', function () {
    lathe([[0.36, -0.9], [0.36, -0.78], [0.26, -0.68], [0.2, 0.3], [0.3, 0.4], [0.3, 0.62]], 10);
    for (var k = 0; k < 4; k++) box([Math.cos(k * TAU / 4) * 0.24, 0.7, Math.sin(k * TAU / 4) * 0.24], 0.14, 0.16, 0.14);
  }, -0.4, 0.2);
  def('Knight', 'Chess', function () {
    lathe([[0.36, -0.9], [0.36, -0.78], [0.24, -0.68], [0.22, -0.5]], 10);
    prism([[-0.2, -0.5], [0.2, -0.5], [0.22, -0.1], [0.12, 0.2], [0.42, 0.12], [0.46, 0.28], [0.2, 0.55], [0.14, 0.8], [0.04, 0.6], [-0.18, 0.45], [-0.28, 0], [-0.22, -0.3]], -0.11, 0.11);
    loop([0.18, 0.38, 0.115], X, Y, 0.035, 0.035, 6);
  }, -0.5, 0.15);
  def('Bishop', 'Chess', function () {
    lathe([[0.34, -0.9], [0.34, -0.8], [0.22, -0.7], [0.1, 0.1], [0.2, 0.18], [0.1, 0.26], [0.17, 0.5], [0.1, 0.75], [0.02, 0.88]], 10);
    ell([0, 0.93, 0], 0.05, 0.05, 0.05); line([0.17, 0.5, 0], [0.02, 0.72, 0]);
  }, -0.4, 0.2);
  def('Queen', 'Chess', function () {
    lathe([[0.38, -0.9], [0.38, -0.8], [0.25, -0.7], [0.11, 0.2], [0.22, 0.28], [0.12, 0.36], [0.24, 0.75]], 10);
    for (var k = 0; k < 8; k++) { var a = k * TAU / 8, b = (k + 0.5) * TAU / 8; line([Math.cos(a) * 0.24, 0.75, Math.sin(a) * 0.24], [Math.cos(a) * 0.29, 0.92, Math.sin(a) * 0.29], [Math.cos(b) * 0.24, 0.78, Math.sin(b) * 0.24]); }
    ell([0, 0.84, 0], 0.08, 0.08, 0.08);
  }, -0.4, 0.2);
  def('King', 'Chess', function () {
    lathe([[0.38, -0.9], [0.38, -0.8], [0.25, -0.7], [0.12, 0.25], [0.23, 0.33], [0.13, 0.41], [0.24, 0.72], [0.1, 0.78]], 10);
    box([0, 0.92, 0], 0.06, 0.28, 0.06); box([0, 0.95, 0], 0.2, 0.06, 0.06);
  }, -0.4, 0.2);

  /* ---------- text as a shape ---------- */
  /* Stroke font on a 5 x 7 grid: each stroke is a run of xy digit pairs. */
  var GLYPH = {
    A: '000416364440 0343', B: '00063645443303 3342413000', C: '4536160501103041', D: '00063645413000', E: '46060040 0333', F: '460600 0333',
    G: '45361605011030414323', H: '0006 4046 0343', I: '2026 1030 1636', J: '4641301001', K: '0006 460340', L: '060040', M: '0006234640', N: '00064046',
    O: '100105163645413010', P: '00063645443303', Q: '100105163645413010 2240', R: '00063645443303 2340', S: '453616050413334241301001', T: '0646 2620',
    U: '060110304146', V: '062046', W: '0610233046', X: '0046 0640', Y: '062346 2320', Z: '06460040',
    0: '100105163645413010 1135', 1: '152620 1030', 2: '05163645440040', 3: '05163645443313 334241301001', 4: '30360242', 5: '460603334241301001',
    6: '4536160501103041423303', 7: '064610', 8: '13040516364544331302011030414233', 9: '0110304145361605041343',
    '.': '2021', ',': '2110', '!': '2622 2120', '?': '05163645442322 2120', '-': '1333', ':': '2425 2122', '\'': '2624', '/': '0046', '+': '0343 2125', '=': '0242 0444', '_': '0040'
  };
  var FONTS = [
    { name: 'Vector', kind: 'stroke', sx: 1, shear: 0 }, { name: 'Vector Slant', kind: 'stroke', sx: 1, shear: 0.22 }, { name: 'Vector Wide', kind: 'stroke', sx: 1.5, shear: 0 },
    { name: 'Orbitron', kind: 'outline', weight: 700 }, { name: 'Audiowide', kind: 'outline', weight: 400 }, { name: 'Michroma', kind: 'outline', weight: 400 },
    { name: 'Syncopate', kind: 'outline', weight: 700 }, { name: 'Oxanium', kind: 'outline', weight: 700 }
  ];
  function fontByName(n) { return FONTS.filter(function (f) { return f.name === n; })[0] || FONTS[0]; }
  function extrude(polys, depth, every) {
    var out = [];
    polys.forEach(function (pl) {
      out.push(pl.map(function (p) { return [p[0], p[1], depth]; })); out.push(pl.map(function (p) { return [p[0], p[1], -depth]; }));
      for (var i = 0; i < pl.length; i += every) out.push([[pl[i][0], pl[i][1], depth], [pl[i][0], pl[i][1], -depth]]);
    });
    return out;
  }
  function strokeText(str, f) {
    var polys = [], x = 0;
    String(str).toUpperCase().split('').forEach(function (ch) {
      var g = GLYPH[ch];
      if (g) g.split(' ').forEach(function (st) { var pl = []; for (var i = 0; i < st.length; i += 2) { var gx = +st[i], gy = +st[i + 1]; pl.push([(x + gx + f.shear * gy) * f.sx, gy, 0]); } polys.push(pl); });
      x += g ? 6 : 4;
    });
    return polys;
  }
  /* Outline fonts: draw the text with a web font, then trace the edge of the filled pixels. Browser only. */
  function simplify(pts, eps) {
    var keep = new Uint8Array(pts.length), st = [[0, pts.length - 1]]; keep[0] = keep[pts.length - 1] = 1;
    while (st.length) {
      var r = st.pop(), a = pts[r[0]], b = pts[r[1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, md = 0, mi = -1;
      for (var i = r[0] + 1; i < r[1]; i++) { var d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / L; if (d > md) { md = d; mi = i; } }
      if (mi >= 0 && md > eps) { keep[mi] = 1; st.push([r[0], mi], [mi, r[1]]); }
    }
    return pts.filter(function (p, i) { return keep[i]; });
  }
  function traceText(str, f) {
    var fs = 110, cv = document.createElement('canvas'), c = cv.getContext('2d'), font = f.weight + ' ' + fs + 'px "' + f.name + '", sans-serif';
    c.font = font;
    var W = Math.min(4096, Math.ceil(c.measureText(str).width) + 24), H = Math.ceil(fs * 1.6);
    cv.width = W; cv.height = H; c = cv.getContext('2d', { willReadFrequently: true }); c.font = font; c.fillStyle = '#fff'; c.textBaseline = 'alphabetic'; c.fillText(str, 12, fs * 1.15);
    var d = c.getImageData(0, 0, W, H).data, on = function (x, y) { return x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 127; };
    var S = W + 1, next = new Map(), put = function (x0, y0, x1, y1) { var k = y0 * S + x0, v = y1 * S + x1, a = next.get(k); if (a) a.push(v); else next.set(k, [v]); };
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (on(x, y)) {
      if (!on(x, y - 1)) put(x, y, x + 1, y); if (!on(x + 1, y)) put(x + 1, y, x + 1, y + 1);
      if (!on(x, y + 1)) put(x + 1, y + 1, x, y + 1); if (!on(x - 1, y)) put(x, y + 1, x, y);
    }
    var polys = [];
    next.forEach(function (ends, start) {
      while (ends.length) {
        var pts = [], k = start, guard = 0;
        do { pts.push([k % S, Math.floor(k / S)]); var e = next.get(k); if (!e || !e.length) break; k = e.pop(); } while (k !== start && ++guard < 200000);
        if (pts.length < 8) continue;
        pts.push(pts[0]);
        var half = pts.length >> 1, sp = simplify(pts.slice(0, half + 1), 0.9).concat(simplify(pts.slice(half), 0.9).slice(1));
        polys.push(sp.map(function (p) { return [p[0], -p[1], 0]; }));
      }
    });
    return polys;
  }
  function textPolys(str, fontName, depth) {
    var f = fontByName(fontName), polys;
    str = String(str || '').slice(0, 120); if (!str.trim()) str = 'VECTASONIC';
    if (f.kind === 'outline' && typeof document !== 'undefined') { try { polys = traceText(str, f); } catch (e) { polys = null; } }
    if (!polys || !polys.length) polys = strokeText(str, f.kind === 'stroke' ? f : FONTS[0]);
    if (!polys.length) polys = strokeText('?', FONTS[0]);
    polys = normalize(polys).map(function (pl) { return pl.map(function (p) { return [p[0] * 1.1, p[1] * 1.1, 0]; }); });
    return depth > 0 ? extrude(polys, depth, f.kind === 'outline' ? 6 : 1) : polys;
  }

  /* ---------- more basics, solids, science shapes, and the umbrella, flying saucer and alien ---------- */
  function ngon(n, r, rot) { var a = []; for (var i = 0; i <= n; i++) { var t = i / n * TAU + (rot || 0); a.push([Math.sin(t) * (r || 1), Math.cos(t) * (r || 1), 0]); } P.push(a); }
  function there(pts) { P.push(pts.concat(pts.slice(0, -1).reverse())); }
  def('Pentagon', 'Basics', function () { ngon(5); });
  def('Hexagon', 'Basics', function () { ngon(6, 1, TAU / 12); });
  def('Octagon', 'Basics', function () { ngon(8, 1, TAU / 16); });
  def('Diamond', 'Basics', function () { line([0, 1, 0], [0.62, 0, 0], [0, -1, 0], [-0.62, 0, 0], [0, 1, 0]); });
  def('Cross', 'Basics', function () { var a = 0.33; line([-a, 1, 0], [a, 1, 0], [a, a, 0], [1, a, 0], [1, -a, 0], [a, -a, 0], [a, -1, 0], [-a, -1, 0], [-a, -a, 0], [-1, -a, 0], [-1, a, 0], [-a, a, 0], [-a, 1, 0]); });
  def('Arrow', 'Basics', function () { line([-1, 0.28, 0], [0.2, 0.28, 0], [0.2, 0.7, 0], [1, 0, 0], [0.2, -0.7, 0], [0.2, -0.28, 0], [-1, -0.28, 0], [-1, 0.28, 0]); });
  def('Crescent moon', 'Basics', function () {
    var a = [], i, t;
    for (i = 0; i <= 40; i++) { t = (60 + i * 6) * Math.PI / 180; a.push([Math.cos(t), Math.sin(t), 0]); }
    for (i = 0; i <= 30; i++) { t = (270 - i * 6) * Math.PI / 180; a.push([0.5 + 0.866 * Math.cos(t), 0.866 * Math.sin(t), 0]); }
    P.push(a);
  });
  def('Lightning bolt', 'Basics', function () { line([0.25, 1, 0], [-0.5, 0.05, 0], [0, 0.05, 0], [-0.3, -1, 0], [0.55, 0.25, 0], [0.05, 0.25, 0], [0.25, 1, 0]); });
  def('Gear', 'Basics', function () {
    var a = [], n = 12, i;
    for (i = 0; i < n; i++) { var t = i / n * TAU, w = TAU / n; [[0, 0.78], [0.2, 0.78], [0.3, 1], [0.7, 1], [0.8, 0.78]].forEach(function (q) { a.push([Math.cos(t + q[0] * w) * q[1], Math.sin(t + q[0] * w) * q[1], 0]); }); }
    a.push(a[0]); P.push(a);
    curve(function (u) { return [0.32 * Math.cos(u), 0.32 * Math.sin(u)]; }, 32);
  });
  def('Sine wave', 'Basics', function () { var a = []; for (var i = 0; i <= 120; i++) { var x = i / 60 - 1; a.push([x, 0.6 * Math.sin(x * TAU), 0]); } there(a); });
  def('Square wave', 'Basics', function () { var a = []; for (var k = 0; k < 4; k++) { var x = -1 + k * 0.5, y = k % 2 ? -0.6 : 0.6; a.push([x, y, 0], [x + 0.5, y, 0]); } there(a); });
  def('Sawtooth wave', 'Basics', function () { var a = []; for (var k = 0; k < 4; k++) { var x = -1 + k * 0.5; a.push([x, -0.6, 0], [x + 0.5, 0.6, 0]); } there(a); });
  def('Cardioid', 'Basics', function () { curve(function (t) { var r = 1 - Math.cos(t); return [r * Math.cos(t), r * Math.sin(t)]; }, 200); });
  def('Astroid', 'Basics', function () { curve(function (t) { var c = Math.cos(t), q = Math.sin(t); return [c * c * c, q * q * q]; }, 160); });
  def('Squircle', 'Basics', function () { curve(function (t) { var c = Math.cos(t), q = Math.sin(t); return [Math.sign(c) * Math.sqrt(Math.abs(c)), Math.sign(q) * Math.sqrt(Math.abs(q))]; }, 200); });
  def('Spirograph', 'Basics', function () { curve(function (t) { var u = t * 3; return [2 * Math.cos(u) + 5 * Math.cos(2 * u / 3), 2 * Math.sin(u) - 5 * Math.sin(2 * u / 3)]; }, 600); });
  def('Epicycloid', 'Basics', function () { curve(function (t) { return [6 * Math.cos(t) - Math.cos(6 * t), 6 * Math.sin(t) - Math.sin(6 * t)]; }, 400); });
  def('Butterfly curve', 'Basics', function () { curve(function (t) { var u = t * 6, r = Math.exp(Math.sin(u)) - 2 * Math.cos(4 * u) + Math.pow(Math.sin((2 * u - Math.PI) / 24), 5); return [r * Math.sin(u), r * Math.cos(u)]; }, 1200); });

  def('Cylinder', 'Solids', function () { lathe([[0.6, -0.9], [0.6, 0], [0.6, 0.9]], 16); }, -0.5, 0.35);
  def('Cone', 'Solids', function () { lathe([[0.7, -0.8], [0.35, 0.05], [0.002, 0.9]], 16); }, -0.5, 0.3);
  def('Triangular prism', 'Solids', function () { prism([[-0.7, -0.6], [0.7, -0.6], [0, 0.62]], -0.9, 0.9); }, -0.7, 0.3);
  def('Hexagonal prism', 'Solids', function () { var o = []; for (var i = 0; i < 6; i++) o.push([0.7 * Math.cos(i * TAU / 6), 0.7 * Math.sin(i * TAU / 6)]); prism(o, -0.8, 0.8, function (q) { return [q[0], q[2], q[1]]; }); }, -0.5, 0.35);
  def('Capsule', 'Solids', function () { var pr = [], i; for (i = 0; i <= 5; i++) { var a = (-90 + i * 18) * Math.PI / 180; pr.push([Math.max(0.002, 0.45 * Math.cos(a)), -0.5 + 0.45 * Math.sin(a)]); } for (i = 0; i <= 5; i++) { var c = (i * 18) * Math.PI / 180; pr.push([Math.max(0.002, 0.45 * Math.cos(c)), 0.5 + 0.45 * Math.sin(c)]); } lathe(pr, 12); }, -0.4, 0.3);
  def('Cuboctahedron', 'Solids', function () { solid(perms(1, 1, 0)); }, -0.5, 0.3);
  def('Star tetrahedron', 'Solids', function () { solid([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]); solid([[-1, -1, -1], [-1, 1, 1], [1, -1, 1], [1, 1, -1]]); }, -0.4, 0.3);
  def('Hourglass', 'Solids', function () { lathe([[0.52, -0.92], [0.52, -0.84], [0.46, -0.7], [0.06, 0], [0.46, 0.7], [0.52, 0.84], [0.52, 0.92]], 12); }, -0.4, 0.2);
  def('Diamond gem', 'Solids', function () {
    var ring = function (r, y) { var a = []; for (var i = 0; i < 8; i++) a.push([r * Math.cos(i * TAU / 8), y, r * Math.sin(i * TAU / 8)]); return a; };
    loft([ring(0.5, 0.45), ring(1, 0.15), ring(0.01, -0.9)], true);
    poly(ring(0.5, 0.45));
  }, -0.4, 0.35);

  var GEN = [0.37, 0.21, 0.9];
  def('Trefoil knot', 'Knots and science', function () {
    var pts = []; for (var i = 0; i < 54; i++) { var t = i / 54 * TAU; pts.push([Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)]); }
    sweep(pts, 0.28, 5, true, 1, GEN);
  }, -0.3, 0.2);
  def('Mobius strip', 'Knots and science', function () {
    var secs = []; for (var i = 0; i <= 36; i++) { var t = i / 36 * TAU, c = [Math.cos(t), 0, Math.sin(t)], d = add(mul(c, Math.cos(t / 2)), mul(Y, Math.sin(t / 2))); secs.push([add(c, mul(d, -0.36)), c, add(c, mul(d, 0.36))]); }
    loft(secs);
  }, -0.5, 0.55);
  def('Spring', 'Knots and science', function () {
    var pts = []; for (var i = 0; i <= 64; i++) { var t = i / 64 * TAU * 5; pts.push([0.45 * Math.cos(t), -0.9 + 1.8 * i / 64, 0.45 * Math.sin(t)]); }
    sweep(pts, 0.05, 4, false);
  }, -0.4, 0.2);
  def('DNA helix', 'Knots and science', function () {
    var A = [], B = [], i;
    for (i = 0; i <= 40; i++) { var t = i / 40 * TAU * 2, y = -0.95 + 1.9 * i / 40; A.push([0.4 * Math.cos(t), y, 0.4 * Math.sin(t)]); B.push([-0.4 * Math.cos(t), y, -0.4 * Math.sin(t)]); }
    sweep(A, 0.04, 3, false); sweep(B, 0.04, 3, false);
    for (i = 2; i <= 38; i += 3) line(A[i], B[i]);
  }, -0.4, 0.15);
  def('Atom', 'Knots and science', function () {
    ell([0, 0, 0], 0.16, 0.16, 0.16);
    for (var k = 0; k < 3; k++) {
      var pts = [], a = k * TAU / 6;
      for (var i = 0; i < 24; i++) { var t = i / 24 * TAU; pts.push(rotZ([0.95 * Math.cos(t), 0, 0.34 * Math.sin(t)], a)); }
      sweep(pts, 0.018, 3, true);
      ell(pts[k * 7 + 2], 0.06, 0.06, 0.06);
    }
  }, -0.3, 0.35);
  def('Saturn', 'Knots and science', function () {
    if (MODE === 'mesh') ell([0, 0, 0], 0.5, 0.48, 0.5); else { for (var k = -2; k <= 2; k++) { var a = k * Math.PI / 6; loop([0, 0.48 * Math.sin(a), 0], X, Z, 0.5 * Math.cos(a), 0.5 * Math.cos(a), 20); } loop([0, 0, 0], X, Y, 0.5, 0.48, 20); loop([0, 0, 0], Z, Y, 0.5, 0.48, 20); }
    var ring = function (r) { var q = []; for (var i = 0; i < 32; i++) q.push([r * Math.cos(i * TAU / 32), 0, r * Math.sin(i * TAU / 32)]); return q; };
    loft([ring(0.68), ring(0.82), ring(1)], true);
  }, -0.3, 0.45);

  def('Spiral sphere', 'Knots and science', function () {
    var a = [], n = 420;
    for (var i = 0; i <= n; i++) { var q = i / n, z = -Math.cos(Math.PI * q), r = Math.sin(Math.PI * q), t = q * 14 * TAU; var y0 = z, z0 = r * Math.sin(t); a.push([r * Math.cos(t), y0 * 0.88 - z0 * 0.48, y0 * 0.48 + z0 * 0.88]); }
    there(a);
  });
  def('Coil', 'Knots and science', function () {
    var a = [], n = 300;
    for (var i = 0; i <= n; i++) { var q = i / n, t = q * 10 * TAU; var y1 = -1 + 2 * q, z1 = 0.4 * Math.sin(t); a.push([0.4 * Math.cos(t), y1 * 0.88 - z1 * 0.48, y1 * 0.48 + z1 * 0.88]); }
    there(a);
  });
  def('Line grating', 'Basics', function () { var a = []; for (var i = 0; i < 16; i++) { var y = -0.9 + i * 0.12; if (i % 2) a.push([1, y, 0], [-1, y, 0]); else a.push([-1, y, 0], [1, y, 0]); } there(a); });
  def('Umbrella', 'Everyday objects', function () {
    lathe([[0.02, 0.72], [0.38, 0.66], [0.7, 0.5], [0.95, 0.22]], 8);
    for (var k = 0; k < 8; k++) { var a0 = k * TAU / 8, a1 = (k + 1) * TAU / 8, am = (a0 + a1) / 2; line([0.95 * Math.cos(a0), 0.22, 0.95 * Math.sin(a0)], [0.86 * Math.cos(am), 0.3, 0.86 * Math.sin(am)], [0.95 * Math.cos(a1), 0.22, 0.95 * Math.sin(a1)]); }
    tube([0, 0.72, 0], [0, 0.92, 0], 0.025, 0.006, 5, Z);
    tube([0, 0.72, 0], [0, -0.68, 0], 0.022, 0.022, 5, Z);
    var hook = []; for (var i = 0; i <= 8; i++) { var t = i / 8 * Math.PI; hook.push([0.11 - 0.11 * Math.cos(t), -0.68 - 0.13 * Math.sin(t), 0]); }
    hook.push([0.22, -0.6, 0]);
    sweep(hook, 0.03, 5, false, 1, Z);
  }, -0.4, 0.25);
  def('Flying saucer', 'Vehicles and sci-fi', function () {
    lathe([[0.02, -0.22], [0.36, -0.2], [0.8, -0.07], [1, 0], [0.8, 0.07], [0.42, 0.16]], 16);
    lathe([[0.42, 0.16], [0.38, 0.32], [0.26, 0.45], [0.02, 0.52]], 12);
    for (var k = 0; k < 8; k++) { var a = (k + 0.5) * TAU / 8; loop([0.8 * Math.cos(a), -0.075, 0.8 * Math.sin(a)], X, Z, 0.05, 0.05, 6); }
    for (k = 0; k < 3; k++) { var b = k * TAU / 3 + 0.4, c = Math.cos(b), q = Math.sin(b); tube([0.34 * c, -0.2, 0.34 * q], [0.56 * c, -0.52, 0.56 * q], 0.025, 0.02, 5, Z); loop([0.56 * c, -0.53, 0.56 * q], X, Z, 0.08, 0.08, 8); }
    line([0, 0.52, 0], [0, 0.68, 0]); ell([0, 0.71, 0], 0.035, 0.035, 0.035);
  }, -0.4, 0.3);
  def('Alien', 'Figures and creatures', function () {
    /* big head with a narrow chin, large slanted eyes, thin neck, small body, long skinny arms and legs */
    sweep([[0, 0.24, 0], [0, 0.3, 0], [0, 0.46, 0], [0, 0.64, 0], [0, 0.82, 0], [0, 0.93, 0]], [0.03, 0.15, 0.32, 0.4, 0.33, 0.08], 10, false, 0.85, Z);
    [-1, 1].forEach(function (s) {
      var u = norm([1, s * 0.45, 0]), v = [-u[1], u[0], 0];
      loop([s * 0.16, 0.57, 0.29], u, v, 0.13, 0.07, 14); loop([s * 0.16, 0.57, 0.295], u, v, 0.085, 0.042, 10);
      line([s * 0.02, 0.4, 0.2], [s * 0.025, 0.385, 0.2]);
      sweep([[s * 0.11, 0.13, 0], [s * 0.27, -0.12, 0.02], [s * 0.33, -0.44, 0.06]], [0.026, 0.02, 0.016], 5, false, 1, Z);
      [-0.05, 0, 0.05].forEach(function (f) { line([s * 0.33, -0.44, 0.06], [s * (0.34 + f), -0.56, 0.08]); });
      sweep([[s * 0.06, -0.2, 0], [s * 0.1, -0.56, 0.03], [s * 0.1, -0.93, 0]], [0.032, 0.022, 0.02], 5, false, 1, Z);
      box([s * 0.1, -0.95, 0.07], 0.07, 0.04, 0.22);
    });
    line([-0.04, 0.34, 0.14], [0.04, 0.34, 0.14]);
    tube([0, 0.16, 0], [0, 0.25, 0], 0.035, 0.03, 5, Z);
    sweep([[0, 0.16, 0], [0, 0.02, 0], [0, -0.2, 0]], [0.13, 0.1, 0.08], 6, false, 0.7, Z);
  }, -0.4, 0.1);

  /* ---------- eyes ---------- */
  function circ(cx, cy, r, n) { curve(function (t) { return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }, n || 24); }
  def('Eye', 'Figures and creatures', function () {
    var a = [], i, t;
    for (i = 0; i <= 30; i++) { t = i / 30; a.push([-1 + 2 * t, 0.52 * Math.sin(Math.PI * t), 0]); }
    for (i = 0; i <= 30; i++) { t = 1 - i / 30; a.push([-1 + 2 * t, -0.46 * Math.sin(Math.PI * t), 0]); }
    P.push(a);
    circ(0, 0.02, 0.4, 36); circ(0, 0.02, 0.17, 20); circ(0.12, 0.14, 0.06, 10);
    for (i = 0; i < 12; i++) { t = i / 12 * TAU; line([0.2 * Math.cos(t), 0.02 + 0.2 * Math.sin(t), 0], [0.37 * Math.cos(t), 0.02 + 0.37 * Math.sin(t), 0]); }
    for (i = 1; i < 8; i++) { t = i / 8; var x = -1 + 2 * t, y = 0.52 * Math.sin(Math.PI * t); line([x, y, 0], [x * 1.12, y + 0.16, 0]); }
  });
  def('Eyeball', 'Figures and creatures', function () {
    if (MODE === 'mesh') ell([0, 0, 0], 1, 1, 1);
    else { for (var k = -2; k <= 2; k++) { var a = k * Math.PI / 6; loop([0, Math.sin(a), 0], X, Z, Math.cos(a), Math.cos(a), 24); } for (k = 0; k < 4; k++) { var b = k * Math.PI / 4; loop([0, 0, 0], [Math.cos(b), 0, Math.sin(b)], Y, 1, 1, 24); } }
    loop([0, 0, 0.87], X, Y, 0.5, 0.5, 24); loop([0, 0, 0.96], X, Y, 0.4, 0.4, 20); loop([0, 0, 1.02], X, Y, 0.2, 0.2, 14); loop([0, 0, 1.04], X, Y, 0.12, 0.12, 10);
    for (var i = 0; i < 12; i++) { var t = i / 12 * TAU; line([0.22 * Math.cos(t), 0.22 * Math.sin(t), 1.02], [0.48 * Math.cos(t), 0.48 * Math.sin(t), 0.88]); }
    /* veins and the nerve at the back */
    for (i = 0; i < 5; i++) { var q = i / 5 * TAU + 0.3; line([0.75 * Math.cos(q), 0.75 * Math.sin(q), 0.66], [0.9 * Math.cos(q + 0.15), 0.9 * Math.sin(q + 0.15), 0.4], [0.97 * Math.cos(q - 0.1), 0.97 * Math.sin(q - 0.1), 0.1]); }
    tube([0, 0, -0.98], [0.1, -0.1, -1.4], 0.16, 0.12, 6);
  }, -0.38, 0.12);

  /* ---------- crop circles: flat formations drawn from aerial photographs ---------- */
  var CC = 'Crop circles';
  def('Node flower', CC, function () {
    circ(0, 0, 0.17, 24); circ(0, 0, 0.4, 40);
    for (var k = 0; k < 4; k++) {
      var d = Math.PI / 4 + k * Math.PI / 2, c = Math.cos(d), q = Math.sin(d);
      line([0.4 * c, 0.4 * q, 0], [0.6 * c, 0.6 * q, 0]); circ(0.78 * c, 0.78 * q, 0.18, 24);
      [-1, 1].forEach(function (sd) {
        var e = d + sd * 0.62, cx = 0.84 * Math.cos(e), cy = 0.84 * Math.sin(e), arm = [], i;
        var p0 = [0.4 * c, 0.4 * q], p2 = [cx - 0.1 * Math.cos(e), cy - 0.1 * Math.sin(e)], m = d + sd * 0.5, p1 = [0.5 * Math.cos(m), 0.5 * Math.sin(m)];
        for (i = 0; i <= 10; i++) { var t = i / 10, u = 1 - t; arm.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1], 0]); }
        P.push(arm); circ(cx, cy, 0.1, 16);
      });
    }
  });
  def('Vortex eye', CC, function () {
    circ(0, 0, 1, 48); circ(0, 0, 0.86, 44);
    for (var k = 0; k < 7; k++) {
      var r = 0.86 * Math.pow(0.74, k), rot = k * 0.42, a = [], i, j;
      /* each layer is a triangle with bowed sides, turned a little more than the one outside it */
      for (i = 0; i < 3; i++) for (j = 0; j < 8; j++) { var t0 = rot + i * TAU / 3, t1 = t0 + TAU / 3, f = j / 8, bow = 1 + 0.28 * Math.sin(Math.PI * f) * 0.5; var x = (Math.cos(t0) * (1 - f) + Math.cos(t1) * f) * r * bow, y = (Math.sin(t0) * (1 - f) + Math.sin(t1) * f) * r * bow; a.push([x, y, 0]); }
      a.push(a[0]); P.push(a);
    }
    circ(0, 0, 0.09, 14);
  });
  def('Double spiral', CC, function () {
    var a = [], i, f = function (v) { var r = 0.48 * v, an = v * 3 * TAU - Math.PI / 2 - 3 * TAU; return [r * Math.cos(an), 0.48 + r * Math.sin(an)]; };
    for (i = 0; i <= 150; i++) { var p = f(i / 150); a.push([p[0], p[1], 0]); }
    for (i = 0; i <= 150; i++) { var q = f(1 - i / 150); a.push([-q[0], -q[1], 0]); }
    there(a);
  });
  def('Nautilus', CC, function () {
    var sp = function (th, k) { var r = 0.07 * Math.exp(0.2 * th) * k; return [r * Math.cos(th), r * Math.sin(th), 0]; }, a = [], b = [], i, th;
    for (i = 0; i <= 160; i++) { th = i / 160 * 13.2; a.push(sp(th, 1)); }
    P.push(a);
    /* the chambered inner edge: a zigzag that follows the spiral one turn inside it */
    for (i = 0; i <= 144; i++) { th = 2 + i / 144 * 11.2; b.push(sp(th, i % 2 ? 0.62 : 0.74)); }
    P.push(b);
    for (i = 0; i <= 144; i += 4) { th = 2 + i / 144 * 11.2; line(sp(th, 0.74), sp(th, 1)); }
    line(sp(13.2, 1), sp(13.2, 0.3));
    circ(0, 0, 0.05, 10);
  });
  def('Hexagon swirl', CC, function () {
    circ(0, 0, 1, 48); circ(0, 0, 0.9, 44);
    var v = [], i, k;
    for (k = 0; k < 6; k++) v.push([0.9 * Math.cos(k * TAU / 6), 0.9 * Math.sin(k * TAU / 6), 0]);
    P.push(v.concat([v[0]]));
    for (k = 0; k < 6; k++) {
      var arm = [];
      for (i = 0; i <= 28; i++) { var t = i / 28, an = k * TAU / 6 - 2.6 * (1 - t); arm.push([0.9 * t * Math.cos(an), 0.9 * t * Math.sin(an), 0]); }
      P.push(arm);
      /* string-art fan from each corner across to the next arm */
      for (i = 10; i <= 20; i += 10) line(v[(k + 1) % 6], arm[i]);
    }
    circ(0, 0, 0.08, 12);
  });
  def('Galaxy of circles', CC, function () {
    circ(0, 0, 0.1, 16);
    for (var k = 0; k < 6; k++) for (var j = 0; j < 8; j++) {
      var f = j / 7, an = k * TAU / 6 + 0.25 + f * 1.9, R = 0.2 + 0.74 * f, r = 0.028 + 0.062 * Math.sin(Math.PI * (0.1 + 0.85 * f));
      var cx = R * Math.cos(an), cy = R * Math.sin(an);
      circ(cx, cy, r, r > 0.07 ? 16 : 10);
      if (j > 1 && j < 7) [-1, 1].forEach(function (sd) { var b = an + sd * 1.45, d = r + 0.035; circ(cx + d * Math.cos(b), cy + d * Math.sin(b), 0.022, 6); });
    }
  });

  /* ---------- glyphs: signs, fractal borders and lattices ---------- */
  var GL = 'Glyphs';
  /* quadratic Koch side: square teeth, then teeth on the teeth */
  function kochSide(A, B, depth, b) {
    var out = [], steps = Math.pow(5, depth), T = [B[0] - A[0], B[1] - A[1]], N = [T[1], -T[0]];
    for (var j = 0; j <= steps; j++) {
      var idx = Math.min(j, steps - 1), rest = j === steps ? 1 : 0, digs = [], q = idx, L;
      for (L = 0; L < depth; L++) { digs.unshift(q % 5); q = Math.floor(q / 5); }
      var x = 0, y = 0, sc = 1, dx = 1, dy = 0;
      for (L = 0; L < depth; L++) {
        var d = digs[L], ox = [0, 1, 1, 2, 2][d], oy = [0, 0, 1, 1, 0][d], tr = [0, 1, 0, -1, 0][d], nx = -dy * b, ny = dx * b;
        sc /= 3; x += sc * (ox * dx + oy * nx); y += sc * (ox * dy + oy * ny);
        if (tr > 0) { dx = nx; dy = ny; } else if (tr < 0) { dx = -nx; dy = -ny; }
      }
      x += sc * rest * dx; y += sc * rest * dy;
      out.push([A[0] + T[0] * x + N[0] * y, A[1] + T[1] * x + N[1] * y, 0]);
    }
    return out;
  }
  function kochPoly(n, depth, b, rot0) { var a = []; for (var i = 0; i < n; i++) { var a0 = i * TAU / n + (rot0 || 0), a1 = a0 + TAU / n; a = a.concat(kochSide([Math.cos(a0), Math.sin(a0)], [Math.cos(a1), Math.sin(a1)], depth, b).slice(0, -1)); } a.push(a[0]); P.push(a); }
  function vesica(w, hgt, n) { var a = [], i, t; for (i = 0; i <= n; i++) { t = i / n; a.push([w * (2 * t - 1), hgt * Math.sin(Math.PI * t), 0]); } for (i = 0; i <= n; i++) { t = 1 - i / n; a.push([w * (2 * t - 1), -hgt * Math.sin(Math.PI * t), 0]); } P.push(a); }
  def('Vesica eye', GL, function () { vesica(1, 0.55, 30); vesica(0.86, 0.42, 26); circ(0, 0, 0.26, 28); circ(0, 0, 0.1, 14); });
  def('Peanut', GL, function () { curve(function (t) { var a = 0.92, r = Math.sqrt(a * a * Math.cos(2 * t) + Math.sqrt(Math.max(0, 1 - a * a * a * a * Math.sin(2 * t) * Math.sin(2 * t)))); return [r * Math.sin(t), r * Math.cos(t)]; }, 160); });
  def('Twin rings', GL, function () { circ(0, 0.42, 0.5, 40); circ(0, -0.42, 0.5, 40); line([-0.08, 0, 0], [0.08, 0, 0]); });
  def('Meshing gears', GL, function () {
    var gear = function (cx, cy, R, teeth, ph) { var a = []; for (var i = 0; i < teeth; i++) [[0, 0.88], [0.22, 0.88], [0.3, 1.08], [0.7, 1.08], [0.78, 0.88]].forEach(function (q) { var t = (i + q[0]) / teeth * TAU + ph; a.push([cx + R * q[1] * Math.cos(t), cy + R * q[1] * Math.sin(t), 0]); }); a.push(a[0]); P.push(a); };
    gear(-0.28, 0.12, 0.6, 18, 0); gear(0.58, -0.42, 0.3, 9, 0.55); circ(-0.28, 0.12, 0.12, 14); circ(0.58, -0.42, 0.07, 10);
  });
  def('Circuit line', GL, function () {
    var a = [[-1, 0, 0]], bx = function (x, w, hh) { a.push([x - w, 0, 0], [x - w, hh, 0], [x + w, hh, 0], [x + w, -hh, 0], [x - w, -hh, 0], [x - w, 0, 0], [x + w, 0, 0]); };
    bx(-0.7, 0.05, 0.1); bx(-0.42, 0.04, 0.07); bx(0, 0.17, 0.3); bx(0.42, 0.04, 0.07); bx(0.7, 0.05, 0.1); a.push([1, 0, 0]); there(a);
    line([0, 0.3, 0], [0, 0.5, 0]); line([0, -0.3, 0], [0, -0.5, 0]); circ(0, 0, 0.09, 12);
  });
  def('Diamond chain', GL, function () { var a = [[-1, 0, 0]], i; for (i = 0; i < 5; i++) { var x = -0.8 + i * 0.4, w = i === 2 ? 0.16 : 0.1; a.push([x - w, 0, 0], [x, w, 0], [x + w, 0, 0]); } a.push([1, 0, 0]); for (i = 4; i >= 0; i--) { var x2 = -0.8 + i * 0.4, w2 = i === 2 ? 0.16 : 0.1; a.push([x2 + w2, 0, 0], [x2, -w2, 0], [x2 - w2, 0, 0]); } a.push([-1, 0, 0]); P.push(a); });
  def('Fractal square', GL, function () { kochPoly(4, 3, 1, TAU / 8); });
  def('Fractal cross', GL, function () { kochPoly(4, 3, -1, TAU / 8); });
  def('Fractal hexagon', GL, function () { kochPoly(6, 2, 1); });
  def('Fractal triangle', GL, function () { kochPoly(3, 3, -1, TAU / 12); });
  def('Notched ring', GL, function () { kochPoly(24, 1, 1); circ(0, 0, 0.3, 24); });
  def('Notched square', GL, function () { kochPoly(4, 1, -1, TAU / 8); circ(0, 0, 0.22, 20); });
  def('Star lattice', GL, function () {
    var c = 4, a, i, j;
    for (var pass = 0; pass < 2; pass++) for (i = 0; i <= c; i++) {
      a = [];
      for (j = 0; j <= 48; j++) { var u = j / 48, b = i / c * 2 - 1 + (i % 2 ? -1 : 1) * 0.5 * Math.sin(Math.PI * c * u) / c, x = u * 2 - 1; a.push(pass ? [b, x, 0] : [x, b, 0]); }
      P.push(a);
    }
  });
  def('Square lattice', GL, function () { for (var i = 0; i <= 4; i++) { var q = i / 2 - 1; line([-1, q, 0], [1, q, 0]); line([q, -1, 0], [q, 1, 0]); } });
  def('Diamond lattice', GL, function () { for (var i = -3; i <= 3; i++) { var q = i / 2; line([Math.max(-1, q - 1), Math.max(-1, -q - 1) , 0], [Math.min(1, q + 1), Math.min(1, 1 - q), 0]); line([Math.max(-1, q - 1), Math.min(1, 1 + q) * 1 - 0, 0].map(function (v, k) { return k === 1 ? -Math.max(-1, -q - 1) : v; }), [Math.min(1, q + 1), -Math.min(1, 1 - q), 0]); } line([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 0]); });
  def('H tree', GL, function () {
    var rec = function (x, y, len, horiz, d) { if (!d) return; var ax = horiz ? x - len : x, ay = horiz ? y : y - len, bx = horiz ? x + len : x, by = horiz ? y : y + len; line([ax, ay, 0], [bx, by, 0]); rec(ax, ay, len * 0.7, !horiz, d - 1); rec(bx, by, len * 0.7, !horiz, d - 1); };
    rec(0, 0, 0.5, true, 7);
  });
  def('Wire globe', GL, function () {
    if (MODE === 'mesh') { ell([0, 0, 0], 1, 1, 1); return; }
    loop([0, 0, 0], X, Y, 1, 1, 40); loop([0, 0, 0], X, Z, 1, 1, 40); loop([0, 0, 0], Y, Z, 1, 1, 40);
    loop([0, 0.5, 0], X, Z, 0.866, 0.866, 32); loop([0, -0.5, 0], X, Z, 0.866, 0.866, 32);
    loop([0, 0, 0], [0.707, 0, 0.707], Y, 1, 1, 40); loop([0, 0, 0], [0.707, 0, -0.707], Y, 1, 1, 40);
  }, -0.5, 0.35);

  /* ---------- signs, stick figures, and a few more objects ---------- */
  /* a smooth curve through the given points (Catmull-Rom) */
  function spline(pts, per, closed) {
    var out = [], n = pts.length, m = closed ? n : n - 1;
    for (var i = 0; i < m; i++) {
      var p0 = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[closed ? (i + 2) % n : Math.min(i + 2, n - 1)];
      for (var j = 0; j < per; j++) { var t = j / per, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(function (k) { return 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3); }).concat([0])); }
    }
    out.push(closed ? out[0] : [pts[n - 1][0], pts[n - 1][1], 0]);
    P.push(out); return out;
  }
  function seg2(pts) { P.push(pts.map(function (q) { return [q[0], q[1], 0]; })); }
  def('Dollar sign', 'Basics', function () {
    spline([[0.42, 0.52], [0.2, 0.68], [-0.1, 0.7], [-0.38, 0.55], [-0.42, 0.3], [-0.2, 0.1], [0.15, -0.02], [0.4, -0.2], [0.42, -0.48], [0.18, -0.68], [-0.15, -0.7], [-0.42, -0.52]], 8);
    line([-0.07, 0.95, 0], [-0.07, -0.95, 0]); line([0.07, 0.95, 0], [0.07, -0.95, 0]);
  });
  def('Treble clef', 'Basics', function () {
    spline([[-0.12, -0.84], [-0.17, -0.93], [-0.07, -0.99], [0.04, -0.9], [0.06, -0.74], [0.02, -0.3], [-0.03, 0.2], [-0.06, 0.6], [0, 0.85], [0.1, 0.97], [0.18, 0.84], [0.14, 0.62], [0, 0.42], [-0.2, 0.2], [-0.33, -0.02], [-0.36, -0.28], [-0.24, -0.52], [0, -0.6], [0.22, -0.5], [0.3, -0.3], [0.22, -0.1], [0.04, -0.04], [-0.1, -0.14], [-0.12, -0.3], [-0.02, -0.4], [0.08, -0.34]], 7);
  });
  def('Stick man cycling', 'Figures and creatures', function () {
    circ(-0.55, -0.55, 0.3, 28); circ(0.55, -0.55, 0.3, 28); circ(-0.02, -0.55, 0.07, 10);
    seg2([[-0.55, -0.55], [-0.02, -0.55], [0.34, -0.12], [-0.18, -0.12], [-0.55, -0.55]]); seg2([[0.34, -0.12], [0.55, -0.55]]); seg2([[0.34, -0.12], [0.4, 0.02], [0.3, 0.06]]);
    seg2([[-0.18, -0.12], [-0.2, -0.04]]); seg2([[-0.28, -0.04], [-0.12, -0.04]]);
    circ(0.2, 0.72, 0.11, 16); seg2([[-0.2, -0.02], [0.14, 0.6]]); seg2([[0.1, 0.52], [0.24, 0.24], [0.36, 0.04]]);
    seg2([[-0.2, -0.02], [0.1, -0.18], [0.03, -0.62]]); seg2([[-0.2, -0.02], [-0.02, -0.26], [-0.07, -0.48]]);
    seg2([[-0.02, -0.55], [0.03, -0.62]]); seg2([[-0.02, -0.55], [-0.07, -0.48]]);
  });
  def('Stick man kick', 'Figures and creatures', function () {
    circ(-0.22, 0.72, 0.12, 16); seg2([[-0.2, 0.6], [-0.1, 0.1]]);
    seg2([[-0.2, 0.52], [-0.42, 0.34], [-0.3, 0.52]]); seg2([[-0.2, 0.52], [0.02, 0.4], [0.16, 0.56]]);
    seg2([[-0.1, 0.1], [-0.2, -0.42], [-0.3, -0.95], [-0.16, -0.95]]); seg2([[-0.1, 0.1], [0.36, 0.2], [0.9, 0.34], [0.95, 0.48]]);
  });
  def('Stick man punch', 'Figures and creatures', function () {
    circ(0, 0.72, 0.12, 16); seg2([[0, 0.6], [-0.06, 0.05]]);
    seg2([[0, 0.5], [0.42, 0.5], [0.86, 0.52]]); circ(0.9, 0.52, 0.045, 8); seg2([[0, 0.5], [-0.2, 0.3], [-0.02, 0.32]]);
    seg2([[-0.06, 0.05], [0.26, -0.4], [0.3, -0.95], [0.44, -0.95]]); seg2([[-0.06, 0.05], [-0.36, -0.42], [-0.6, -0.95], [-0.46, -0.95]]);
  });
  def('Gecko', 'Figures and creatures', function () {
    spline([[0, 0.98], [0.12, 0.9], [0.14, 0.76], [0.08, 0.62], [0.13, 0.4], [0.14, 0.1], [0.1, -0.1], [0.07, -0.3], [0.1, -0.55], [0.22, -0.75], [0.3, -0.9], [0.2, -0.82], [0.02, -0.56], [-0.05, -0.3], [-0.1, -0.1], [-0.14, 0.1], [-0.13, 0.4], [-0.08, 0.62], [-0.14, 0.76], [-0.12, 0.9]], 5, true);
    [[1, 0.46, 0.5, 0.58], [-1, 0.46, 0.5, 0.58], [1, 0, 0.52, -0.2], [-1, 0, 0.52, -0.2]].forEach(function (g) {
      var sx = g[0], hx = sx * 0.13, hy = g[1], fx = sx * g[2], fy = g[3], kx = sx * (g[2] * 0.62), ky = (hy + fy) / 2 + 0.1;
      seg2([[hx, hy], [kx, ky], [fx, fy]]);
      for (var k = -2; k <= 2; k++) { var an = Math.atan2(fy - ky, fx - kx) + k * 0.42; seg2([[fx, fy], [fx + 0.1 * Math.cos(an), fy + 0.1 * Math.sin(an)]]); circ(fx + 0.115 * Math.cos(an), fy + 0.115 * Math.sin(an), 0.017, 5); }
    });
    circ(0.075, 0.84, 0.03, 8); circ(-0.075, 0.84, 0.03, 8);
  });
  def('Sports car', 'Vehicles and sci-fi', function () {
    prism([[-1, -0.1], [-0.98, 0.08], [-0.7, 0.16], [-0.2, 0.2], [0.35, 0.2], [0.78, 0.14], [1, 0.02], [1, -0.12], [0.72, -0.12], [0.62, 0.0], [0.5, 0.0], [0.4, -0.12], [-0.42, -0.12], [-0.52, 0.0], [-0.64, 0.0], [-0.74, -0.12]], -0.42, 0.42, function (q) { return [q[0], q[1], q[2]]; });
    prism([[-0.42, 0.2], [-0.22, 0.42], [0.2, 0.42], [0.46, 0.2]], -0.34, 0.34);
    [[-0.58, 1], [-0.58, -1], [0.56, 1], [0.56, -1]].forEach(function (w) { tube([w[0], -0.13, w[1] * 0.3], [w[0], -0.13, w[1] * 0.44], 0.15, 0.15, 10); loop([w[0], -0.13, w[1] * 0.445], X, Y, 0.07, 0.07, 8); });
    line([-1, 0.02, -0.3], [-1, 0.02, 0.3]); loop([0.99, -0.02, 0.28], Z, Y, 0.06, 0.04, 8); loop([0.99, -0.02, -0.28], Z, Y, 0.06, 0.04, 8);
    box([-0.9, 0.24, 0], 0.16, 0.03, 0.8); line([-0.9, 0.12, 0.3], [-0.9, 0.23, 0.3]); line([-0.9, 0.12, -0.3], [-0.9, 0.23, -0.3]);
  }, -0.6, 0.3);
  def('Axe', 'Everyday objects', function () {
    sweep([[0, -0.95, 0], [0.02, -0.4, 0], [-0.01, 0.2, 0], [0, 0.82, 0]], [0.06, 0.045, 0.04, 0.045], 6, false, 0.7, Z);
    prism([[-0.06, 0.52], [-0.06, 0.86], [0.2, 0.9], [0.5, 0.98], [0.62, 0.72], [0.62, 0.62], [0.5, 0.38], [0.2, 0.48]], -0.035, 0.035);
    prism([[-0.2, 0.56], [-0.06, 0.54], [-0.06, 0.84], [-0.2, 0.82]], -0.05, 0.05);
    line([0.5, 0.98, 0], [0.66, 0.68, 0], [0.5, 0.38, 0]);
  }, -0.5, 0.15);
  def('Satellite', 'Vehicles and sci-fi', function () {
    box([0, 0, 0], 0.36, 0.44, 0.36);
    [-1, 1].forEach(function (sd) {
      line([sd * 0.18, 0, 0], [sd * 0.3, 0, 0]);
      box([sd * 0.66, 0, 0], 0.72, 0.34, 0.02);
      for (var k = 1; k < 4; k++) line([sd * (0.3 + k * 0.18), -0.17, 0.011], [sd * (0.3 + k * 0.18), 0.17, 0.011]);
      line([sd * 0.3, 0, 0.011], [sd * 1.02, 0, 0.011]);
    });
    /* dish and feed on top, antenna below */
    for (var i = 0; i < 3; i++) loop([0, 0.3 + i * 0.07, 0], X, Z, 0.08 + i * 0.1, 0.08 + i * 0.1, 14);
    for (i = 0; i < 6; i++) { var a = i * TAU / 6; line([0.08 * Math.cos(a), 0.3, 0.08 * Math.sin(a)], [0.28 * Math.cos(a), 0.44, 0.28 * Math.sin(a)]); }
    line([0, 0.22, 0], [0, 0.6, 0]); ell([0, 0.62, 0], 0.03, 0.03, 0.03);
    line([0, -0.22, 0], [0, -0.55, 0]); line([-0.1, -0.55, 0], [0.1, -0.55, 0]); loop([0, 0, 0.181], X, Y, 0.09, 0.09, 12);
  }, -0.5, 0.35);

  /* ---------- symbols, sacred geometry, zodiac, hands, more fractals and impossible figures ---------- */
  /* a 3D drawing made of lines only: one Procedural object, no mesh twin */
  function def3(name, group, fn, ay, ax) { MODE = 'proc'; P = []; MV = []; MF = []; fn(); reg(name, name, group, 'Procedural', true, ay, ax); }
  function arcPts(cx, cy, r, a0, a1, n) { var o = []; for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 0]); } return o; }
  function ellPts(cx, cy, rx, ry, n, rot) { var o = [], c = Math.cos(rot || 0), s = Math.sin(rot || 0); for (var i = 0; i <= n; i++) { var a = i / n * TAU, x = rx * Math.cos(a), y = ry * Math.sin(a); o.push([cx + x * c - y * s, cy + x * s + y * c, 0]); } return o; }
  function dg(a) { return a * Math.PI / 180; }
  /* run a 2D drawing and hand back its lines instead of keeping them */
  function grab(fn) { var keep = P; P = []; fn(); var out = P; P = keep; return out; }
  function put(polys, sx, sy, dx, dy) { polys.forEach(function (pl) { P.push(pl.map(function (q) { return [q[0] * sx + dx, q[1] * sy + dy, q[2] || 0]; })); }); }
  /* lines in 3D stored as start and end points, x y z each */
  function segs3(a) { for (var i = 0; i + 5 < a.length; i += 6) P.push([[a[i], a[i + 1], a[i + 2]], [a[i + 3], a[i + 4], a[i + 5]]]); }
  /* an L-system drawn as one line: F (and A, B) draw, + and - turn */
  function lsys(axiom, rules, n, ang, a0) {
    var s = axiom; for (var k = 0; k < n; k++) { var o = ''; for (var i = 0; i < s.length; i++) o += rules[s[i]] !== undefined ? rules[s[i]] : s[i]; s = o; }
    var x = 0, y = 0, a = a0 || 0, pts = [[0, 0, 0]];
    for (i = 0; i < s.length; i++) { var ch = s[i]; if (ch === 'F' || ch === 'A' || ch === 'B') { x += Math.cos(a); y += Math.sin(a); pts.push([x, y, 0]); } else if (ch === '+') a += ang; else if (ch === '-') a -= ang; }
    P.push(pts);
  }
  function starPts(n, r0, r1, rot) { var a = []; for (var i = 0; i <= n * 2; i++) { var r = i % 2 ? r1 : r0, t = i / (n * 2) * TAU + (rot || 0); a.push([Math.sin(t) * r, Math.cos(t) * r, 0]); } return a; }

  /* ---- more fractals ---- */
  def('Levy C curve', 'Fractals', function () { lsys('F', { F: '+F--F+' }, 11, TAU / 8); });
  def('Gosper curve', 'Fractals', function () { lsys('A', { A: 'A-B--B+A++AA+B-', B: '+A-BB--B-A++A+B' }, 4, TAU / 6); });
  def('Sierpinski arrowhead', 'Fractals', function () { lsys('A', { A: 'B-A-B', B: 'A+B+A' }, 7, TAU / 6); });
  def('Peano curve', 'Fractals', function () { lsys('X', { X: 'XFYFX+F+YFXFY-F-XFYFX', Y: 'YFXFY-F-XFYFX+F+YFXFY' }, 3, TAU / 4); });
  def('Moore curve', 'Fractals', function () { lsys('LFL+F+LFL', { L: '-RF+LFL+FR-', R: '+LF-RFR-FL+' }, 4, TAU / 4); });
  def('Minkowski island', 'Fractals', function () { lsys('F+F+F+F', { F: 'F+F-F-FF+F+F-F' }, 2, TAU / 4); });
  def('Pythagoras tree', 'Fractals', function () {
    (function sq(p0, p1, depth) {
      var dx = p1[0] - p0[0], dy = p1[1] - p0[1], p3 = [p0[0] - dy, p0[1] + dx], p2 = [p1[0] - dy, p1[1] + dx];
      seg2([p0, p1, p2, p3, p0]);
      if (!depth) return;
      var ap = [p3[0] + (dx - dy) / 2, p3[1] + (dy + dx) / 2];
      sq(p3, ap, depth - 1); sq(ap, p2, depth - 1);
    })([-0.5, 0], [0.5, 0], 7);
  });
  def('Apollonian gasket', 'Fractals', function () {
    /* Descartes' theorem, with complex numbers for the centres */
    function C(re, im) { return [re, im]; }
    function cm(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
    function csq(a) { var r = Math.sqrt(Math.hypot(a[0], a[1])), t = Math.atan2(a[1], a[0]) / 2; return [r * Math.cos(t), r * Math.sin(t)]; }
    var out = [], seen = {};
    function draw(k, z) { var r = Math.abs(1 / k), key = Math.round(z[0] * 1e4) + '_' + Math.round(z[1] * 1e4) + '_' + Math.round(r * 1e4); if (seen[key]) return false; seen[key] = 1; circ(z[0], z[1], r, Math.max(10, Math.round(r * 90))); return true; }
    function next(c1, c2, c3, c4) {
      /* the circle that touches c1, c2, c3 other than c4 */
      var k = 2 * (c1.k + c2.k + c3.k) - c4.k;
      if (Math.abs(1 / k) < 0.012 || out.length > 900) return;
      var kz = [2 * (c1.k * c1.z[0] + c2.k * c2.z[0] + c3.k * c3.z[0]) - c4.k * c4.z[0], 2 * (c1.k * c1.z[1] + c2.k * c2.z[1] + c3.k * c3.z[1]) - c4.k * c4.z[1]];
      var c = { k: k, z: [kz[0] / k, kz[1] / k] };
      if (!draw(c.k, c.z)) return; out.push(c);
      next(c1, c2, c, c3); next(c1, c3, c, c2); next(c2, c3, c, c1);
    }
    var r = 2 * Math.sqrt(3) - 3, d = 1 - r, o = { k: -1, z: C(0, 0) }, cs = [];
    for (var i = 0; i < 3; i++) cs.push({ k: 1 / r, z: C(d * Math.cos(dg(90 + i * 120)), d * Math.sin(dg(90 + i * 120))) });
    circ(0, 0, 1, 120); cs.forEach(function (c) { draw(c.k, c.z); });
    /* the middle gap and the three outer gaps */
    var k4 = cs[0].k * 3 + 2 * Math.sqrt(3 * cs[0].k * cs[0].k), mid = { k: k4, z: [0, 0] }; draw(mid.k, mid.z);
    next(cs[0], cs[1], mid, cs[2]); next(cs[1], cs[2], mid, cs[0]); next(cs[0], cs[2], mid, cs[1]);
    next(o, cs[0], cs[1], cs[2]); next(o, cs[1], cs[2], cs[0]); next(o, cs[0], cs[2], cs[1]);
    void cm; void csq;
  });

  /* ---- impossible figures: exact hidden-line drawings of an open 3D model seen along its closing axis ---- */
  var IMP_TRI_FRONT = [1.176,-1.612,-1.386,1.992,-1.612,-1.155,2.4,-0.905,-1.386,1.992,-1.612,-1.155,1.176,-1.612,-1.386,-0.049,0.509,-0.693,1.992,-1.612,-1.155,0.359,1.216,-0.231,2.4,-0.905,-1.386,0.359,2.63,-0.231,-0.457,2.63,-0.462,-2.498,-0.905,0.693,0.359,2.63,-0.231,-1.274,-0.198,0.693,-0.457,2.63,-0.462,0.359,2.63,-0.231,0.359,1.216,-0.231,-0.457,-0.198,0.231,-2.498,-0.905,0.693,0.768,-0.905,1.617,-2.09,-1.612,0.462,1.176,-1.612,1.386,-2.09,-1.612,0.462,-2.498,-0.905,0.693,-1.274,-0.198,0.693,0.359,-0.198,1.155,1.176,-1.612,1.386,0.768,-0.905,1.617];
  var IMP_TRI_BACK = [1.584,-0.905,-1.617,1.176,-1.612,-1.386,1.176,-1.612,-1.386,1.992,-1.612,-1.155,2.4,-0.905,-1.386,1.992,-1.612,-1.155,1.584,-0.905,-1.617,2.4,-0.905,-1.386,1.584,-0.905,-1.617,-0.457,2.63,-0.462,2.4,-0.905,-1.386,0.359,2.63,-0.231,0.359,-0.198,-0.924,-0.457,1.216,-0.462,-0.457,2.63,-0.462,-2.498,-0.905,0.693,-0.457,2.63,-0.462,0.359,2.63,-0.231,-0.457,1.216,-0.462,-2.09,-1.612,0.462,-0.049,0.509,-0,-0.865,-0.905,0.462,-2.09,-1.612,0.462,1.176,-1.612,1.386,-2.09,-1.612,0.462,-2.498,-0.905,0.693,-0.865,-0.905,0.462,1.584,-0.905,1.155,-0.457,-0.198,0.924,1.176,-0.198,1.386,1.584,-0.905,1.155,1.176,-1.612,1.386,1.584,-0.905,1.155,1.176,-0.198,1.386];
  var IMP_QUAD_FRONT = [-0.422,2.482,-1.628,0.285,2.074,-1.397,0.285,2.074,-1.397,-1.836,0.849,-0.704,-0.422,2.482,-1.628,-3.25,0.849,-0.704,-0.422,0.849,-1.397,-1.129,0.441,-1.166,-3.25,0.033,-0.935,1.699,-2.825,0.682,-3.25,0.849,-0.704,0.992,-1.6,0.682,-3.25,0.033,-0.935,-3.25,0.849,-0.704,-1.836,0.849,-0.704,0.992,-0.784,0.22,1.699,-2.825,0.682,1.699,0.441,1.605,2.406,-2.417,0.451,2.406,0.849,1.374,2.406,-2.417,0.451,1.699,-2.825,0.682,0.992,-1.6,0.682,0.992,0.033,1.144,1.699,0.441,1.605,-0.422,1.666,0.913,2.406,0.849,1.374,0.285,2.074,0.682,2.406,0.849,1.374,1.699,0.441,1.605,0.992,0.033,1.144,-0.422,0.849,0.682,-0.422,0.849,0.682,-0.422,1.666,0.913,0.285,2.074,0.682,-0.422,1.666,0.913];
  var IMP_QUAD_BACK = [-0.422,1.666,-1.859,0.285,1.258,-1.628,0.285,1.258,-1.628,0.285,2.074,-1.397,-0.422,2.482,-1.628,0.285,2.074,-1.397,-0.422,1.666,-1.859,-0.422,2.482,-1.628,0.285,1.258,-1.628,-1.836,0.033,-0.935,-0.422,1.666,-1.859,-3.25,0.033,-0.935,-0.422,2.482,-1.628,-3.25,0.849,-0.704,-3.25,0.033,-0.935,1.699,-2.825,0.682,-3.25,0.033,-0.935,-3.25,0.849,-0.704,-1.836,0.033,-0.935,2.406,-2.417,0.451,-1.129,0.441,-0.473,1.699,-1.192,0.451,2.406,-2.417,0.451,2.406,0.849,1.374,2.406,-2.417,0.451,1.699,-2.825,0.682,1.699,-1.192,0.451,1.699,0.441,0.913,0.992,-0.784,0.913,0.992,0.033,1.144,1.699,0.441,0.913,0.992,0.033,1.144,2.406,0.849,1.374,0.285,2.074,0.682,0.992,0.033,1.144,-0.422,0.849,0.682,1.699,0.441,0.913,0.285,1.258,0.451,0.285,1.258,0.451,0.285,2.074,0.682,0.285,1.258,0.451,-0.422,0.849,0.682];
  var IG = 'Impossible figures';
  def('Impossible triangle', IG, function () { segs3(IMP_TRI_FRONT); });
  def('Impossible triangle back view', IG, function () { segs3(IMP_TRI_BACK); });
  def('Impossible square', IG, function () { segs3(IMP_QUAD_FRONT); });
  def('Impossible square back view', IG, function () { segs3(IMP_QUAD_BACK); });

  /* ---- symbols and sacred geometry ---- */
  var SY = 'Symbols and sacred geometry';
  function yinYang(hatch) {
    curve(function (t) { return [Math.cos(t), Math.sin(t)]; }, 96);
    var s = arcPts(0, 0.5, 0.5, dg(90), dg(270), 24).concat(arcPts(0, -0.5, 0.5, dg(90), dg(-90), 24).slice(1));
    P.push(s);
    circ(0, 0.5, 0.13, 16); circ(0, -0.5, 0.13, 16);
    if (!hatch) return;
    for (var y = -0.92; y < 0.95; y += 0.105) {
      var xs = y > 0 ? -Math.sqrt(Math.max(0, 0.25 - (y - 0.5) * (y - 0.5))) : Math.sqrt(Math.max(0, 0.25 - (y + 0.5) * (y + 0.5))), xe = Math.sqrt(Math.max(0, 1 - y * y)) - 0.02;
      var dy = y - 0.5;
      if (Math.abs(dy) < 0.15) { var g = Math.sqrt(0.0225 - dy * dy); if (-g > xs + 0.02) seg2([[xs + 0.02, y], [-g, y]]); if (g < xe) seg2([[g, y], [xe, y]]); }
      else if (xe > xs + 0.04) seg2([[xs + 0.02, y], [xe, y]]);
    }
  }
  def('Yin yang', SY, function () { yinYang(true); });
  def3('Yin yang 3D', SY, function () { var o = grab(function () { yinYang(false); }); P = P.concat(extrude(o, 0.14, 6)); }, -0.5, 0.3);
  def('Om', SY, function () {
    spline([[-0.62, 0.34], [-0.45, 0.52], [-0.18, 0.5], [-0.06, 0.32], [-0.18, 0.13], [-0.4, 0.06]], 8);
    spline([[-0.4, 0.06], [-0.12, 0.02], [0.06, -0.18], [0.0, -0.52], [-0.3, -0.7], [-0.56, -0.56], [-0.62, -0.38]], 8);
    spline([[-0.12, 0.02], [0.14, 0.02], [0.32, 0.22], [0.52, 0.2], [0.64, -0.02], [0.58, -0.36], [0.4, -0.52], [0.36, -0.36], [0.46, -0.24]], 8);
    spline([[0.08, 0.66], [0.3, 0.5], [0.56, 0.52], [0.72, 0.68]], 8); spline([[0.12, 0.66], [0.32, 0.56], [0.54, 0.57], [0.68, 0.68]], 8);
    circ(0.4, 0.86, 0.06, 14);
  });
  function fingerLoop(out, bx, by, w, len, ang) {
    var ux = Math.sin(ang), uy = Math.cos(ang), px = uy, py = -ux, tx = bx + ux * len, ty = by + uy * len;
    out.push([bx - px * w / 2, by - py * w / 2, 0]); out.push([bx - px * w / 2 + ux * len, by - py * w / 2 + uy * len, 0]);
    for (var i = 1; i < 10; i++) { var a = Math.PI * i / 10, cx = -px * Math.cos(a) + ux * Math.sin(a), cy = -py * Math.cos(a) + uy * Math.sin(a); out.push([tx + cx * w / 2, ty + cy * w / 2, 0]); }
    out.push([bx + px * w / 2 + ux * len, by + py * w / 2 + uy * len, 0]); out.push([bx + px * w / 2, by + py * w / 2, 0]);
  }
  /* a hand, palm towards you: f = [index, middle, ring, pinky] as [length, angle]; th = thumb [length, angle] */
  function hand(f, th) {
    var o = [[-0.27, -0.88, 0], [-0.34, -0.5, 0]];
    fingerLoop(o, -0.37, -0.3, 0.2, th[0], th[1]);
    o.push([-0.34, 0.08, 0]);
    var xs = [-0.255, -0.085, 0.085, 0.255], ys = [0.1, 0.12, 0.1, 0.06];
    for (var i = 0; i < 4; i++) fingerLoop(o, xs[i], ys[i], 0.165, f[i][0], f[i][1]);
    o.push([0.34, 0.02, 0], [0.31, -0.6, 0], [0.25, -0.88, 0], [-0.27, -0.88, 0]);
    P.push(o);
  }
  def('Hamsa', SY, function () {
    var o = [[-0.36, -0.92, 0], [-0.4, -0.55, 0]];
    fingerLoop(o, -0.45, -0.3, 0.22, 0.34, dg(-62));
    o.push([-0.36, 0.08, 0]);
    fingerLoop(o, -0.24, 0.1, 0.22, 0.5, 0); fingerLoop(o, 0, 0.1, 0.24, 0.64, 0); fingerLoop(o, 0.24, 0.1, 0.22, 0.5, 0);
    o.push([0.36, 0.08, 0]);
    var t = []; fingerLoop(t, 0.45, -0.3, 0.22, 0.34, dg(62)); o = o.concat(t.reverse());
    o.push([0.4, -0.55, 0], [0.36, -0.92, 0], [-0.36, -0.92, 0]);
    P.push(o);
    var a = [], i, u; for (i = 0; i <= 24; i++) { u = i / 24; a.push([-0.24 + 0.48 * u, -0.38 + 0.15 * Math.sin(Math.PI * u), 0]); } for (i = 0; i <= 24; i++) { u = 1 - i / 24; a.push([-0.24 + 0.48 * u, -0.38 - 0.15 * Math.sin(Math.PI * u), 0]); }
    P.push(a); circ(0, -0.38, 0.1, 18); circ(0, -0.38, 0.04, 10);
    P.push(arcPts(0, -0.38, 0.3, dg(30), dg(150), 20)); P.push(arcPts(0, -0.42, 0.3, dg(210), dg(330), 20));
  });
  def('Eye of Horus', SY, function () {
    spline([[-0.9, 0.42], [-0.3, 0.62], [0.4, 0.62], [0.88, 0.5]], 8); spline([[-0.88, 0.5], [-0.3, 0.72], [0.4, 0.73], [0.9, 0.58]], 8);
    spline([[-0.76, 0.12], [-0.4, 0.34], [0.1, 0.38], [0.5, 0.22], [0.72, 0.12], [0.98, 0.12]], 8);
    spline([[-0.76, 0.12], [-0.4, -0.06], [0.1, -0.1], [0.5, 0.0], [0.72, 0.12]], 8);
    circ(-0.06, 0.14, 0.17, 22); circ(-0.06, 0.14, 0.08, 12);
    seg2([[-0.18, -0.08], [-0.22, -0.72], [-0.12, -0.78], [-0.08, -0.1]]);
    var s = [[0.12, -0.1], [0.3, -0.3], [0.42, -0.5]];
    for (var i = 0; i <= 40; i++) { var a = dg(150) - i / 40 * dg(400), r = 0.2 * (1 - i / 52); s.push([0.6 + r * Math.cos(a), -0.6 + r * Math.sin(a)]); }
    spline(s, 3);
  });
  def('Square and compasses', SY, function () {
    circ(0, 0.84, 0.07, 14);
    seg2([[-0.05, 0.78], [-0.62, -0.62], [-0.52, -0.62], [-0.02, 0.72]]); seg2([[0.05, 0.78], [0.62, -0.62], [0.52, -0.62], [0.02, 0.72]]);
    seg2([[0, -0.9], [-0.82, -0.08], [-0.7, 0.04], [0, -0.66], [0.7, 0.04], [0.82, -0.08], [0, -0.9]]);
    put(textPolys('G', 'Vector', 0), 0.2, 0.2, 0, 0.0);
  });
  function metatron2() {
    var c = [[0, 0]], i, j;
    for (i = 0; i < 6; i++) { var a = dg(90 + i * 60); c.push([0.3 * Math.cos(a), 0.3 * Math.sin(a)]); }
    for (i = 0; i < 6; i++) { a = dg(90 + i * 60); c.push([0.6 * Math.cos(a), 0.6 * Math.sin(a)]); }
    c.forEach(function (q) { circ(q[0], q[1], 0.15, 20); });
    for (i = 0; i < c.length; i++) for (j = i + 1; j < c.length; j++) seg2([c[i], c[j]]);
  }
  def('Metatrons cube', SY, metatron2);
  def3('Metatrons cube 3D', SY, function () {
    var v = perms(1, 1, 0).map(function (q) { return mul(q, 0.6); });
    solid(v); v.forEach(function (q) { line([0, 0, 0], q); loop(q, X, Y, 0.1, 0.1, 14); });
    loop([0, 0, 0], X, Y, 0.1, 0.1, 14);
    solid([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(function (q) { return mul(q, 0.42); }));
    solid([[-1, -1, -1], [-1, 1, 1], [1, -1, 1], [1, 1, -1]].map(function (q) { return mul(q, 0.42); }));
  }, -0.5, 0.35);
  function flowerOfLife() {
    var r = 0.27, seen = {};
    for (var a = -3; a <= 3; a++) for (var b = -3; b <= 3; b++) {
      var x = r * (a + b / 2), y = r * b * Math.sqrt(3) / 2;
      if (Math.hypot(x, y) > 2 * r + 1e-6) continue;
      var k = Math.round(x * 1000) + '_' + Math.round(y * 1000); if (seen[k]) continue; seen[k] = 1;
      circ(x, y, r, 36);
    }
    circ(0, 0, 3 * r, 72); circ(0, 0, 3 * r + 0.04, 72);
  }
  def('Flower of life', SY, flowerOfLife);
  def3('Flower of life 3D', SY, function () {
    var r = 0.33;
    [[X, Y, Z], [X, Z, Y], [Y, Z, X]].forEach(function (pl) {
      loop([0, 0, 0], pl[0], pl[1], r, r, 32);
      for (var i = 0; i < 6; i++) { var a = i * TAU / 6, c = add(mul(pl[0], r * Math.cos(a)), mul(pl[1], r * Math.sin(a))); loop(c, pl[0], pl[1], r, r, 32); }
    });
    loop([0, 0, 0], X, Y, 2 * r, 2 * r, 48); loop([0, 0, 0], X, Z, 2 * r, 2 * r, 48); loop([0, 0, 0], Y, Z, 2 * r, 2 * r, 48);
  }, -0.5, 0.35);
  def('Trident', SY, function () {
    seg2([[-0.035, -0.95], [-0.035, 0.28]]); seg2([[0.035, -0.95], [0.035, 0.28]]); seg2([[-0.06, -0.95], [0.06, -0.95]]);
    seg2([[-0.4, 0.28], [0.4, 0.28], [0.4, 0.34], [-0.4, 0.34], [-0.4, 0.28]]);
    [-1, 0, 1].forEach(function (s) {
      var x = s * 0.36, top = s ? 0.78 : 0.9;
      seg2([[x - 0.03, 0.34], [x - 0.03, top], [x - 0.09, top - 0.02], [x, top + 0.18], [x + 0.09, top - 0.02], [x + 0.03, top], [x + 0.03, 0.34]]);
      if (s) seg2([[x - s * 0.03, top - 0.1], [x - s * 0.13, top - 0.02]]);
    });
    seg2([[-0.08, -0.2], [0.08, -0.2]]); seg2([[-0.08, -0.26], [0.08, -0.26]]);
  });
  def('Trident 3D', SY, function () {
    tube([0, -1, 0], [0, 0.3, 0], 0.035, 0.035, 6, Z);
    tube([-0.38, 0.32, 0], [0.38, 0.32, 0], 0.03, 0.03, 6, Y);
    [-1, 0, 1].forEach(function (s) {
      var x = s * 0.36, top = s ? 0.74 : 0.86;
      tube([x, 0.32, 0], [x, top, 0], 0.028, 0.028, 6, Z);
      tube([x, top, 0], [x, top + 0.22, 0], 0.07, 0.002, 6, Z);
      if (s) tube([x, top - 0.08, 0], [x - s * 0.12, top + 0.02, 0], 0.02, 0.002, 4, Z);
    });
    tube([0, -0.28, 0], [0, -0.18, 0], 0.06, 0.06, 6, Z);
  }, -0.4, 0.2);
  def('Ten pointed star', SY, function () { P.push(starPts(10, 1, 0.55)); });
  def('Seven pointed star', SY, function () { P.push(starPts(7, 1, 0.45)); });
  def('Seven pointed star (heptagram)', SY, function () { var a = []; for (var i = 0; i <= 7; i++) { var t = i * 3 / 7 * TAU; a.push([Math.sin(t), Math.cos(t), 0]); } P.push(a); });
  def('Triquetra flower', SY, function () {
    curve(function (t) { return [(Math.sin(t) + 2 * Math.sin(2 * t)) / 3.2, (Math.cos(t) - 2 * Math.cos(2 * t)) / 3.2]; }, 240);
    circ(0, 0, 0.5, 60); circ(0, 0, 0.55, 60);
    for (var i = 0; i < 3; i++) {
      var a = dg(90 + i * 120), cx = 0.78 * Math.cos(a), cy = 0.78 * Math.sin(a), c = Math.cos(a), s = Math.sin(a), pts = [];
      for (var k = 0; k <= 30; k++) { var u = k / 30, w = 0.16 * Math.sin(Math.PI * u), l = (u - 0.5) * 0.42; pts.push([cx + c * l - s * w, cy + s * l + c * w, 0]); }
      for (k = 0; k <= 30; k++) { u = 1 - k / 30; w = -0.16 * Math.sin(Math.PI * u); l = (u - 0.5) * 0.42; pts.push([cx + c * l - s * w, cy + s * l + c * w, 0]); }
      P.push(pts);
    }
  });
  def('Ankh', SY, function () {
    P.push(ellPts(0, 0.48, 0.3, 0.4, 48)); P.push(ellPts(0, 0.48, 0.15, 0.26, 36));
    seg2([[-0.1, 0.1], [-0.62, 0.14], [-0.66, -0.04], [-0.62, -0.2], [-0.1, -0.12], [-0.2, -0.95], [0.2, -0.95], [0.1, -0.12], [0.62, -0.2], [0.66, -0.04], [0.62, 0.14], [0.1, 0.1]]);
  });
  def('Triskelion', SY, function () {
    for (var k = 0; k < 3; k++) {
      var ph = dg(90 + k * 120), cx = 0.44 * Math.cos(ph), cy = 0.44 * Math.sin(ph), th0 = ph + Math.PI;
      [1, 0.72].forEach(function (sc) {
        var o = [];
        for (var i = 0; i <= 120; i++) { var u = i / 120, th = th0 - u * 2.3 * TAU, r = 0.44 * (1 - u) * sc + 0.03; o.push([cx + r * Math.cos(th), cy + r * Math.sin(th), 0]); }
        P.push(o);
      });
    }
    circ(0, 0, 0.95, 80);
  });
  def('Acid smiley', SY, function () {
    circ(0, 0, 0.92, 80);
    P.push(ellPts(-0.3, 0.25, 0.09, 0.2, 24)); P.push(ellPts(0.3, 0.25, 0.09, 0.2, 24));
    P.push(arcPts(0, 0.08, 0.58, dg(205), dg(335), 40));
    P.push(arcPts(-0.53, -0.17, 0.09, dg(110), dg(250), 10)); P.push(arcPts(0.53, -0.17, 0.09, dg(-70), dg(70), 10));
  });
  def('Smiling sun', SY, function () {
    circ(0, 0, 0.5, 64);
    P.push(arcPts(-0.18, 0.08, 0.09, dg(20), dg(160), 12)); P.push(arcPts(0.18, 0.08, 0.09, dg(20), dg(160), 12));
    P.push(arcPts(0, 0.02, 0.27, dg(205), dg(335), 24));
    circ(-0.3, -0.08, 0.06, 10); circ(0.3, -0.08, 0.06, 10);
    var r = []; for (var i = 0; i <= 48; i++) { var a = i / 48 * TAU, rr = i % 2 ? 0.95 : 0.6; r.push([rr * Math.cos(a), rr * Math.sin(a), 0]); } P.push(r);
  });

  /* ---- the zodiac signs, as simple glyphs ---- */
  var ZD = 'Zodiac';
  function zigzag(y, n) { var o = []; for (var i = 0; i <= n * 2; i++) o.push([-0.75 + 1.5 * i / (n * 2), y + (i % 2 ? 0.14 : -0.1), 0]); return o; }
  var ZOD = [
    ['Aries', function () { var l = arcPts(-0.27, 0.42, 0.27, dg(200), dg(-15), 24), r = arcPts(0.27, 0.42, 0.27, dg(-20), dg(195), 24).reverse(); P.push(l.concat([[0, -0.75, 0]]).concat(r.reverse().reverse().slice().reverse().reverse())); }],
    ['Taurus', function () { circ(0, -0.3, 0.38, 40); P.push(arcPts(0, 0.5, 0.45, dg(190), dg(350), 30)); }],
    ['Gemini', function () { spline([[-0.6, 0.75], [0, 0.6], [0.6, 0.75]], 10); spline([[-0.6, -0.75], [0, -0.6], [0.6, -0.75]], 10); seg2([[-0.25, 0.64], [-0.25, -0.64]]); seg2([[0.25, 0.64], [0.25, -0.64]]); }],
    ['Cancer', function () { circ(-0.32, 0.22, 0.17, 20); spline([[-0.32, 0.39], [0.1, 0.48], [0.62, 0.3]], 10); circ(0.32, -0.22, 0.17, 20); spline([[0.32, -0.39], [-0.1, -0.48], [-0.62, -0.3]], 10); }],
    ['Leo', function () { circ(-0.42, -0.3, 0.2, 24); spline([[-0.26, -0.18], [-0.2, 0.35], [0.05, 0.62], [0.32, 0.45], [0.3, 0.05], [0.22, -0.38], [0.36, -0.62], [0.58, -0.5]], 8); }],
    ['Virgo', function () { seg2([[-0.62, 0.5], [-0.62, -0.62]]); spline([[-0.62, 0.3], [-0.42, 0.55], [-0.22, 0.3], [-0.22, -0.62]], 8); spline([[-0.22, 0.3], [-0.02, 0.55], [0.18, 0.3], [0.18, -0.4], [0.3, -0.7], [0.55, -0.45], [0.35, -0.25], [0.05, -0.6]], 8); }],
    ['Libra', function () { seg2([[-0.7, -0.45], [0.7, -0.45]]); P.push([[-0.7, -0.12, 0], [-0.28, -0.12, 0]].concat(arcPts(0, 0.12, 0.34, dg(215), dg(-35), 30)).concat([[0.28, -0.12, 0], [0.7, -0.12, 0]])); }],
    ['Scorpio', function () { seg2([[-0.7, 0.5], [-0.7, -0.55]]); spline([[-0.7, 0.3], [-0.5, 0.55], [-0.3, 0.3], [-0.3, -0.55]], 8); spline([[-0.3, 0.3], [-0.1, 0.55], [0.1, 0.3], [0.1, -0.5], [0.3, -0.66], [0.6, -0.4]], 8); seg2([[0.42, -0.36], [0.62, -0.38], [0.6, -0.58]]); }],
    ['Sagittarius', function () { seg2([[-0.62, -0.62], [0.62, 0.62]]); seg2([[0.2, 0.62], [0.62, 0.62], [0.62, 0.2]]); seg2([[-0.4, 0.05], [0.05, -0.4]]); }],
    ['Capricorn', function () { spline([[-0.72, 0.45], [-0.5, 0.5], [-0.38, -0.35], [-0.22, 0.42], [-0.05, 0.45], [0.05, -0.2], [0.12, -0.5], [0.38, -0.4], [0.5, -0.12], [0.32, 0.02], [0.14, -0.22], [0.1, -0.6], [-0.05, -0.75]], 8); }],
    ['Aquarius', function () { P.push(zigzag(0.2, 3)); P.push(zigzag(-0.2, 3)); }],
    ['Pisces', function () { P.push(arcPts(-1.05, 0, 0.75, dg(-50), dg(50), 24)); P.push(arcPts(1.05, 0, 0.75, dg(130), dg(230), 24)); seg2([[-0.5, 0], [0.5, 0]]); }]
  ];
  ZOD.forEach(function (z) { def('Zodiac ' + z[0], ZD, z[1]); });
  def('Zodiac wheel', ZD, function () {
    circ(0, 0, 1, 120); circ(0, 0, 0.7, 100); circ(0, 0, 0.3, 50);
    for (var i = 0; i < 12; i++) {
      var a = dg(90 - i * 30), b = a - dg(15);
      seg2([[0.7 * Math.cos(a), 0.7 * Math.sin(a)], [Math.cos(a), Math.sin(a)]]);
      put(grab(ZOD[i][1]), 0.13, 0.13, 0.85 * Math.cos(b), 0.85 * Math.sin(b));
    }
  });

  /* ---- hand symbols ---- */
  var HS = 'Hand symbols';
  var CURL = [0.07, 0], TH_IN = [0.14, dg(-25)];
  def('Open hand', HS, function () { hand([[0.5, dg(-10)], [0.58, dg(-2)], [0.53, dg(6)], [0.42, dg(15)]], [0.38, dg(-62)]); });
  def('Peace hand', HS, function () { hand([[0.55, dg(-14)], [0.6, dg(10)], CURL, CURL], TH_IN); seg2([[-0.32, -0.2], [0.05, -0.05]]); });
  def('Rock on hand', HS, function () { hand([[0.52, dg(-8)], CURL, CURL, [0.44, dg(10)]], TH_IN); seg2([[-0.32, -0.15], [0.12, 0.02]]); });
  def('Pointing hand', HS, function () { hand([[0.6, 0], CURL, CURL, CURL], TH_IN); seg2([[-0.32, -0.15], [0.1, 0.0]]); });
  def('Fist', HS, function () { hand([CURL, CURL, CURL, CURL], TH_IN); seg2([[-0.32, -0.12], [0.18, 0.0]]); for (var i = 0; i < 4; i++) seg2([[-0.3 + i * 0.17, 0.0], [-0.21 + i * 0.17, 0.0]]); });
  def('OK hand', HS, function () { hand([[0.26, dg(-40)], [0.58, dg(-2)], [0.53, dg(6)], [0.42, dg(15)]], [0.3, dg(-35)]); circ(-0.47, 0.33, 0.1, 16); });
  def('Thumbs up', HS, function () {
    var o = [[-0.35, 0.15, 0], [-0.05, 0.15, 0]];
    fingerLoop(o, 0.06, 0.15, 0.2, 0.55, dg(-8));
    o.push([0.25, 0.15, 0], [0.25, -0.55, 0], [-0.35, -0.55, 0]);
    [-0.46, -0.29, -0.12, 0.05].forEach(function (y) { fingerLoop(o, -0.35, y, 0.165, 0.09, dg(-90)); });
    o.push([-0.35, 0.15, 0]); P.push(o);
    seg2([[0.25, 0.2], [0.45, 0.2], [0.45, -0.6], [0.25, -0.6]]);
    for (var i = 0; i < 3; i++) seg2([[-0.35, -0.375 + i * 0.17], [-0.22, -0.375 + i * 0.17]]);
  });

  /* ---- creatures and the brain ---- */
  var FC = 'Figures and creatures';
  def('Peacock', FC, function () {
    var bx = 0.02, by = -0.5;
    P.push(arcPts(bx, by, 0.96, dg(12), dg(168), 60));
    for (var i = 0; i <= 12; i++) {
      var a = dg(16 + i * 148 / 12), c = Math.cos(a), s = Math.sin(a);
      seg2([[bx + c * 0.2, by + s * 0.2], [bx + c * 0.72, by + s * 0.72]]);
      P.push(ellPts(bx + c * 0.8, by + s * 0.8, 0.09, 0.06, 18, a)); circ(bx + c * 0.8, by + s * 0.8, 0.03, 8);
    }
    P.push(ellPts(0.06, -0.48, 0.11, 0.19, 30, dg(-15)));
    spline([[0.1, -0.32], [0.16, -0.12], [0.18, 0.04]], 8); spline([[0.04, -0.32], [0.1, -0.12], [0.12, 0.04]], 8);
    circ(0.16, 0.1, 0.06, 14); seg2([[0.21, 0.1], [0.3, 0.07], [0.21, 0.06]]);
    for (i = 0; i < 3; i++) { var x = 0.12 + i * 0.04; seg2([[0.15, 0.15], [x, 0.3]]); circ(x, 0.32, 0.018, 6); }
    seg2([[0.02, -0.66], [0.0, -0.9], [-0.06, -0.94]]); seg2([[0.0, -0.9], [0.05, -0.94]]); seg2([[0.1, -0.66], [0.11, -0.9], [0.05, -0.94]]); seg2([[0.11, -0.9], [0.17, -0.94]]);
  });
  def('Black widow spider', FC, function () {
    P.push(ellPts(0, -0.3, 0.32, 0.4, 48)); P.push(ellPts(0, 0.25, 0.15, 0.13, 24));
    seg2([[-0.09, -0.12], [0.09, -0.12], [0, -0.28], [-0.09, -0.12]]); seg2([[-0.09, -0.46], [0.09, -0.46], [0, -0.3], [-0.09, -0.46]]);
    circ(-0.04, 0.38, 0.018, 6); circ(0.04, 0.38, 0.018, 6);
    var K = [[0.33, 0.62], [0.5, 0.42], [0.48, 0.1], [0.4, -0.18]], F = [[0.44, 0.97], [0.9, 0.52], [0.9, -0.24], [0.6, -0.9]];
    [-1, 1].forEach(function (s) { for (var i = 0; i < 4; i++) seg2([[s * 0.12, 0.31 - i * 0.04], [s * K[i][0], K[i][1]], [s * (K[i][0] + F[i][0]) / 2 + s * 0.04, (K[i][1] + F[i][1]) / 2 + 0.03], [s * F[i][0], F[i][1]]]); });
  });
  var BRAIN = [[-0.85, 0.0], [-0.82, 0.32], [-0.6, 0.58], [-0.2, 0.72], [0.25, 0.7], [0.62, 0.52], [0.84, 0.2], [0.82, -0.12], [0.62, -0.3], [0.32, -0.26], [0.08, -0.36], [-0.3, -0.32], [-0.68, -0.22]];
  function inBrain(x, y) { var c = false, n = BRAIN.length; for (var i = 0, j = n - 1; i < n; j = i++) { var a = BRAIN[i], b = BRAIN[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  def('Brain', FC, function () {
    spline(BRAIN, 8, true);
    spline([[0.06, 0.7], [0.0, 0.4], [0.04, 0.15], [-0.06, -0.1]], 8);
    spline([[-0.42, -0.14], [-0.1, -0.02], [0.2, 0.04], [0.45, 0.14]], 8);
    for (var k = 0; k < 9; k++) {
      var pts = [], x0 = -0.75 + k * 0.18;
      for (var i = 0; i <= 40; i++) { var u = i / 40, y = -0.3 + u * 1.0, x = x0 + 0.06 * Math.sin(u * 23 + k * 1.7) + 0.05 * Math.sin(u * 7 + k); if (inBrain(x * 1.05, y * 1.05)) pts.push([x, y, 0]); else if (pts.length > 2) { P.push(pts); pts = []; } else pts = []; }
      if (pts.length > 2) P.push(pts);
    }
    P.push(ellPts(0.5, -0.43, 0.25, 0.13, 30)); for (k = 0; k < 3; k++) P.push(arcPts(0.5, -0.33 - k * 0.05, 0.22 - k * 0.03, dg(200), dg(340), 14));
    seg2([[0.18, -0.36], [0.24, -0.86]]); seg2([[0.32, -0.38], [0.36, -0.86]]);
  });
  def3('Brain 3D', FC, function () {
    [-1, 1].forEach(function (s) {
      var c = [s * 0.03, 0.1, 0], rx = 0.3, ry = 0.5, rz = 0.72;
      /* the inner face and the outline of each half */
      var e = []; for (var i = 0; i <= 48; i++) { var t = i / 48 * TAU; e.push([c[0], c[1] + ry * Math.sin(t), c[2] + rz * Math.cos(t)]); } P.push(e);
      /* folds: wavy lines running front to back over the outer side */
      for (var j = 0; j < 9; j++) {
        var pts = [];
        for (i = 0; i <= 80; i++) {
          var u = i / 80, b = -Math.PI / 2 + u * Math.PI, a = -1.0 + j * 0.27 + 0.11 * Math.sin(u * 27 + j * 2.1);
          pts.push([c[0] + s * rx * Math.cos(a) * Math.cos(b), c[1] + ry * Math.sin(a), c[2] + rz * Math.cos(a) * Math.sin(b)]);
        }
        P.push(pts);
      }
      var m = []; for (i = 0; i <= 48; i++) { var w = -Math.PI / 2 + i / 48 * Math.PI; m.push([c[0] + s * rx * Math.cos(w), c[1], c[2] + rz * Math.sin(w)]); } P.push(m);
    });
    ell([0, -0.45, -0.5], 0.3, 0.13, 0.17);
    tube([0, -0.35, -0.22], [0, -0.85, -0.28], 0.08, 0.06, 6, Z);
  }, -0.9, 0.2);

  /* ---------- path ordering and resampling ---------- */
  function d2(a, b) { var x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return x * x + y * y + z * z; }
  function order(polys) {
    var rem = polys.filter(function (p) { return p.length > 1; });
    if (rem.length < 2) return rem;
    rem = rem.slice();
    var out = [rem.shift()], cur = out[0][out[0].length - 1];
    while (rem.length) {
      var bi = 0, bd = 1e18, rev = false;
      for (var i = 0; i < rem.length; i++) {
        var p = rem[i], a = d2(cur, p[0]), b = d2(cur, p[p.length - 1]);
        if (a < bd) { bd = a; bi = i; rev = false; }
        if (b < bd) { bd = b; bi = i; rev = true; }
      }
      var q = rem[bi]; rem[bi] = rem[rem.length - 1]; rem.pop();
      if (rev) q = q.slice().reverse();
      out.push(q); cur = q[q.length - 1];
    }
    return out;
  }
  /* Returns Float32Array(N*4): x, y, z, blank (1 = the beam jumps to this point) */
  var ordCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function toTable(polys, N) {
    var ord = ordCache && ordCache.get(polys);
    if (!ord) { ord = order(polys); if (ordCache) ordCache.set(polys, ord); }
    var  segs = [], total = 0, tab = new Float32Array(N * 4);
    ord.forEach(function (pl, pi) {
      for (var i = 0; i < pl.length - 1; i++) {
        var l = Math.sqrt(d2(pl[i], pl[i + 1]));
        if (l > 1e-9) { segs.push({ a: pl[i], b: pl[i + 1], len: l, s: total, pi: pi }); total += l; }
      }
    });
    if (!segs.length) return tab;
    var si = 0, prev = segs[segs.length - 1].pi;
    for (var k = 0; k < N; k++) {
      var s = k / N * total;
      while (si < segs.length - 1 && s >= segs[si].s + segs[si].len) si++;
      var g = segs[si], f = (s - g.s) / g.len, j = k * 4;
      tab[j] = g.a[0] + (g.b[0] - g.a[0]) * f; tab[j + 1] = g.a[1] + (g.b[1] - g.a[1]) * f; tab[j + 2] = g.a[2] + (g.b[2] - g.a[2]) * f;
      if (g.pi !== prev || k === 0) { var e = ord[prev][ord[prev].length - 1]; tab[j + 3] = d2(e, ord[g.pi][0]) > 1e-6 ? 1 : 0; }
      prev = g.pi;
    }
    return tab;
  }
  function thumb(polys, ay, ax) {
    var ca = Math.cos(ay), sa = Math.sin(ay), cb = Math.cos(ax), sb = Math.sin(ax), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    var Q = polys.map(function (pl) {
      return pl.map(function (p) {
        var x = p[0] * ca + p[2] * sa, z = -p[0] * sa + p[2] * ca, y = p[1] * cb - z * sb, z2 = p[1] * sb + z * cb, k = 1 / (1 - z2 * 0.25);
        x *= k; y *= -k;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        return [x, y];
      });
    });
    var sc = 86 / Math.max(x1 - x0, y1 - y0, 1e-6), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, d = '';
    Q.forEach(function (pl) { pl.forEach(function (p, i) { d += (i ? 'L' : 'M') + (50 + (p[0] - mx) * sc).toFixed(1) + ' ' + (50 + (p[1] - my) * sc).toFixed(1); }); });
    return d;
  }

  /* ---------- importers ---------- */
  function decimate(polys, maxPts) {
    var n = 0; polys.forEach(function (p) { n += p.length; });
    if (n <= maxPts) return polys;
    var step = Math.ceil(n / maxPts);
    return polys.map(function (p) { var o = []; for (var i = 0; i < p.length; i += step) o.push(p[i]); if ((p.length - 1) % step) o.push(p[p.length - 1]); return o; }).filter(function (p) { return p.length > 1; });
  }
  function parseOBJ(text) {
    var V = [], polys = [], seen = {}, edges = 0;
    text.split(/\r?\n/).forEach(function (ln) {
      var t = ln.trim().split(/\s+/);
      if (t[0] === 'v') V.push([+t[1] || 0, +t[2] || 0, +t[3] || 0]);
      else if (t[0] === 'f' || t[0] === 'l') {
        var idx = t.slice(1).map(function (s) { var i = parseInt(s, 10); return i < 0 ? V.length + i : i - 1; }).filter(function (i) { return V[i]; });
        if (t[0] === 'l') { if (idx.length > 1) polys.push(idx.map(function (i) { return V[i]; })); return; }
        for (var k = 0; k < idx.length; k++) {
          var a = idx[k], b = idx[(k + 1) % idx.length], key = a < b ? a + '_' + b : b + '_' + a;
          if (!seen[key] && edges < 6000) { seen[key] = 1; edges++; polys.push([V[a], V[b]]); }
        }
      }
    });
    if (!polys.length) throw new Error('No faces or lines found in this OBJ file.');
    return normalize(polys);
  }
  function parseGcode(text) {
    var pos = [0, 0, 0], abs = true, polys = [], cur = null;
    text.split(/\r?\n/).forEach(function (ln) {
      ln = ln.replace(/;.*$/, '').replace(/\(.*?\)/g, '').trim().toUpperCase();
      if (!ln) return;
      var g = ln.match(/G0*([0-9]+)(?![0-9.])/);
      if (g) { var c = +g[1]; if (c === 90) abs = true; else if (c === 91) abs = false; }
      if (!/[XYZ]/.test(ln) || (g && +g[1] > 3)) return;
      var np = pos.slice();
      ['X', 'Y', 'Z'].forEach(function (a, i) { var m = ln.match(new RegExp(a + '(-?[0-9]*\\.?[0-9]+)')); if (m) np[i] = abs ? +m[1] : pos[i] + +m[1]; });
      var draw = g ? +g[1] >= 1 : cur !== null;
      if (draw) { if (!cur) { cur = [[pos[0], pos[2], -pos[1]]]; polys.push(cur); } cur.push([np[0], np[2], -np[1]]); } else cur = null;
      pos = np;
    });
    polys = polys.filter(function (p) { return p.length > 1; });
    if (!polys.length) throw new Error('No drawing moves (G1) found in this G-code file.');
    return normalize(decimate(polys, 8000));
  }
  function parseSVG(text) {
    var doc = new DOMParser().parseFromString(text, 'image/svg+xml'), src = doc.querySelector('svg');
    if (!src) throw new Error('This file is not a readable SVG.');
    var host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-9999px;top:0;width:10px;height:10px;overflow:hidden;visibility:hidden';
    host.appendChild(document.importNode(src, true)); document.body.appendChild(host);
    var polys = [];
    try {
      var els = host.querySelectorAll('path,line,polyline,polygon,rect,circle,ellipse');
      for (var e = 0; e < els.length && polys.length < 2000; e++) {
        var el = els[e], L = 0, m = null;
        try { L = el.getTotalLength(); m = el.getCTM(); } catch (x) { continue; }
        if (!(L > 0)) continue;
        var n = Math.max(2, Math.min(400, Math.ceil(L / 2))), pts = [], steps = [];
        for (var i = 0; i <= n; i++) {
          var p = el.getPointAtLength(L * i / n), x = p.x, y = p.y;
          if (m) { x = m.a * p.x + m.c * p.y + m.e; y = m.b * p.x + m.d * p.y + m.f; }
          pts.push([x, -y, 0]);
          if (i) steps.push(Math.sqrt(d2(pts[i], pts[i - 1])));
        }
        var med = steps.slice().sort(function (a, b) { return a - b; })[steps.length >> 1] || 0, cur = [pts[0]];
        for (i = 1; i < pts.length; i++) { if (med > 0 && steps[i - 1] > med * 6) { if (cur.length > 1) polys.push(cur); cur = []; } cur.push(pts[i]); }
        if (cur.length > 1) polys.push(cur);
      }
    } finally { document.body.removeChild(host); }
    if (!polys.length) throw new Error('No drawable outlines found in this SVG.');
    return normalize(decimate(polys, 8000));
  }
  return { fonts: FONTS, fontByName: fontByName, textPolys: textPolys, lib: LIB, groups: GROUPS, order: order, toTable: toTable, thumb: thumb, normalize: normalize, parseOBJ: parseOBJ, parseGcode: parseGcode, parseSVG: parseSVG };
})();
if (typeof module !== 'undefined') module.exports = Shapes;
