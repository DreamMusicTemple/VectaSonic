/* VectaSonic DSP core. Self-contained: this function is stringified into the AudioWorklet,
   and also called directly for the ScriptProcessor fallback. No outer references allowed.
   AUv3 port note: Engine.process() is the render block; Engine.handle() is the parameter/event inbox. */
function VSEngineFactory() {
  'use strict';
  const TAU = Math.PI * 2, NL = 4, VB = 1024, MAXN = 4096, NP = 600;

  /* ---------- live-code interpreter (C-like subset, compiled to closures; no eval, no JIT needed) ---------- */
  function compile(src) {
    const toks = [];
    const re = /\s+|\/\/[^\n]*|#[^\n]*|\b(?:static|inline)\b|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|(0[xX][0-9a-fA-F]+|(?:\d+\.(?!\.)\d*|\d+|\.\d+)(?:[eE][-+]?\d+)?)f?|([A-Za-z_]\w*)|(\+\+|--|&&|\|\||::|\.\.+|[=!<>+\-*\/]=|[-+*\/%=<>!?:;,.(){}\[\]])|(.)/gy;
    let m, line = 1;
    while ((m = re.exec(src))) {
      if (m[0][0] === '"') toks.push({ t: 's', v: '"', l: line });
      else if (m[1] !== undefined) toks.push({ t: 'n', v: /^0[xX]/.test(m[1]) ? parseInt(m[1], 16) : parseFloat(m[1]), l: line });
      else if (m[2]) toks.push({ t: 'i', v: m[2], l: line });
      else if (m[3]) toks.push({ t: 'p', v: m[3][0] === '.' && m[3].length > 1 ? '..' : m[3], l: line });
      else if (m[4]) throw new Error('Line ' + line + ': unexpected "' + m[4] + '"');
      line += (m[0].match(/\n/g) || []).length;
    }
    for (let i = 0; i < 4; i++) toks.push({ t: 'e', v: '<end>', l: line });
    let pos = 0;
    const TYPES = { float: 1, int: 1, double: 1, bool: 1, void: 1, vec2: 1, vec3: 1, auto: 1, PhaseCut: 1 };
    const env = { time: 0, mouseX: 0, mouseY: 0, bpm: 120, beat: 0, dt: 0, layer: 0, copy: 0, ops: 0, calls: 0, lv: null, base: null, bn: 0, sr: 48000, gt: 0, gp: 0, xt: null, xn: null, tx: 0, ty: 0, tz: 0, mkT: -1, mkI: 0, mkE: 0, mkS: 1 };
    /* A script that defines gen() and neither point() nor warp() is read in the OsciStudio style:
       t runs 0 .. 1, mod() truncates, the mouse runs -1 .. 1, and time counts in bars. */
    let osci = false;
    { let g = false, pw = false; for (let i = 0; i + 1 < toks.length; i++) if (toks[i].t === 'i' && toks[i + 1].v === '(' && toks[i + 1].t === 'p') { if (toks[i].v === 'gen') g = true; else if (toks[i].v === 'point' || toks[i].v === 'warp') pw = true; } osci = g && !pw; }
    const phasors = [], pmap = new Map();
    const G = [], gmap = new Map(), funcs = new Map(), sliders = [], inits = [];
    let F = null, RV = 0, scopes = null, nslots = 0, lint = new Set();
    const gint = new Set();
    /* variables a script may set: pen (0 lifts the beam for this point), fade (layer level 0..1), dotted (draw points, not lines), copies (draw the shape this many times) */
    ['pen', 'fade', 'dotted', 'copies'].forEach((n, i) => { gmap.set(n, i); G.push(i === 2 ? 0 : 1); });
    const peek = () => toks[pos];
    const err = (msg, t) => { throw new Error('Line ' + (t || peek()).l + ': ' + msg); };
    const is = (v) => peek().v === v && peek().t !== 'n';
    const eat = (v) => (is(v) ? (pos++, true) : false);
    const expect = (v) => { if (!eat(v)) err('expected "' + v + '" but found "' + peek().v + '"'); };
    const ident = () => { const t = peek(); if (t.t !== 'i') err('expected a name but found "' + t.v + '"'); pos++; return t.v; };
    const isType = () => { let p = pos; if (toks[p].t === 'i' && toks[p].v === 'const') p++; return toks[p].t === 'i' && TYPES[toks[p].v] === 1 && toks[p + 1].t === 'i'; };
    const eatType = () => { eat('const'); return toks[pos++].v; };
    const num = () => { let s = 1; if (eat('-')) s = -1; const t = toks[pos++]; if (t.t !== 'n') err('expected a number', t); return s * t.v; };

    const vop = (a, b, f) => typeof a === 'number' ? b.map((x) => f(a, x)) : typeof b === 'number' ? a.map((x) => f(x, b)) : a.map((x, i) => f(x, b[i] || 0));
    const BIN = {
      '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b,
      '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b)
    };
    const BP = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
    const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
    const B = {
      sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
      abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sqrt: Math.sqrt, pow: Math.pow, exp: Math.exp,
      log: Math.log, min: Math.min, max: Math.max, sign: Math.sign, rand: Math.random,
      fmod: (a, b) => a % b, fract: (a) => a - Math.floor(a), clamp: cl, mix: (a, b, t) => a + (b - a) * t,
      step: (e, x) => +(x >= e), smoothstep: (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); },
      length: (v) => (typeof v === 'number' ? Math.abs(v) : Math.hypot.apply(null, v)),
      noise: (x) => { const i = Math.floor(x), f = x - i, h = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }; return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f); },
      hash: (x) => { const v = Math.sin(x * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); },
      int: (a) => Math.trunc(a), float: (a) => a,
      mod1: (a) => a - Math.trunc(a),
      map: (v, a, b, c, d, cf) => { let r = a === b ? c : c + (v - a) / (b - a) * (d - c); if (cf) { const lo = Math.min(c, d), hi = Math.max(c, d); r = r < lo ? lo : r > hi ? hi : r; } return r; },
      scale_lin: (v, a, b, c, d, cf) => B.map(v, a, b, c, d, cf),
      scale_to_unit: (v, a, b, cf) => B.map(v, a, b, 0, 1, cf), scale_from_unit: (v, c, d, cf) => B.map(v, 0, 1, c, d, cf),
      randf: (a, b) => (a === undefined ? Math.random() : b === undefined ? Math.random() * a : a + Math.random() * (b - a)),
      blend: (al, a, b) => (typeof a === 'number' && typeof b === 'number' ? a * (1 - al) + b * al : vop(vop(a, 1 - al, BIN['*']), vop(b, al, BIN['*']), BIN['+'])),
      circle: (t) => [Math.cos(TAU * t), Math.sin(TAU * t), 0],
      polygon: (t, n, size) => { n = Math.max(3, Math.trunc(n) || 3); const sz = size === undefined ? 1 : size, k = (t - Math.floor(t)) * n, i = Math.min(n - 1, Math.floor(k)), f = k - i, a0 = i / n * TAU, a1 = (i + 1) / n * TAU; return [sz * (Math.cos(a0) + (Math.cos(a1) - Math.cos(a0)) * f), sz * (Math.sin(a0) + (Math.sin(a1) - Math.sin(a0)) * f), 0]; },
      triangle: (t, size) => B.polygon(t, 3, size), square: (t, size) => B.polygon(t, 4, size),
      rectangle: (t, w, h) => { const hw = (w === undefined ? 1 : w) / 2, hh = (h === undefined ? 1 : h) / 2, k = (t - Math.floor(t)) * 4, i = Math.min(3, Math.floor(k)), f = k - i, X = [hw, -hw, -hw, hw, hw], Y = [hh, hh, -hh, -hh, hh]; return [X[i] + (X[i + 1] - X[i]) * f, Y[i] + (Y[i + 1] - Y[i]) * f, 0]; },
      /* splitting one phase into pieces: the result holds idx (which piece), t (how far through it) and N (how many) */
      cut_equal: (t, n) => { n = Math.max(1, Math.trunc(n) || 1); const x = (t - Math.floor(t)) * n, i = Math.min(n - 1, Math.floor(x)); return [i, x - i, n]; },
      cut_weights: (t, ...w) => { let tot = 0; for (let i = 0; i < w.length; i++) tot += w[i] > 0 ? w[i] : 0; if (!(tot > 0)) return [0, t - Math.floor(t), Math.max(1, w.length)]; let x = (t - Math.floor(t)) * tot; for (let i = 0; i < w.length; i++) { const wi = w[i] > 0 ? w[i] : 0; if (wi > 0 && (x < wi || i === w.length - 1)) return [i, Math.min(1, x / wi), w.length]; x -= wi; } return [w.length - 1, 1, w.length]; },
      /* the layer's own object, read at phase t: lets a gen() script change whatever the layer shows */
      input: (t) => samp(env.base, env.bn, t),
      /* shape(k, t): k = 0 is the layer's own object, 1 to 4 the shapes added to the layer; shapegap is 1 where the outline jumps */
      shape: (k, t) => { k = Math.trunc(k); return k <= 0 ? samp(env.base, env.bn, t) : k <= 4 && env.xt ? samp(env.xt[k - 1], env.xn[k - 1], t) : [0, 0, 0]; },
      shapegap: (k, t) => { k = Math.trunc(k); const b = k <= 0 ? env.base : k <= 4 && env.xt ? env.xt[k - 1] : null, n = k <= 0 ? env.bn : k <= 4 && env.xn ? env.xn[k - 1] : 0; if (!n || !b) return 0; const f = (t - Math.floor(t)) * n, i0 = Math.min(n - 1, Math.floor(f)), i1 = i0 + 1 >= n ? 0 : i0 + 1; return b[i1 * 4 + 3] > 0.5 ? 1 : 0; },
      shapes: () => { let c = 0; if (env.xn) for (let i = 0; i < 4; i++) if (env.xn[i] > 0) c++; return c; },
      layerpos: () => [env.tx, env.ty, env.tz],
      /* mask(target, keep outside, onto edge, show): makes this layer a mask. Call it in frame().
         target: 0 the layer below, 1 to 4 that layer, 5 every other layer */
      mask: (a, b, c, d) => { const v = Math.round(+a); env.mkT = (v >= 0 && v <= 5) || (v >= 8 && v <= 23) ? v : -1; env.mkI = b ? 1 : 0; env.mkE = c ? 1 : 0; env.mkS = d === undefined || d ? 1 : 0; return 0; },
      /* true on the redraw in which a grid line of the timeline is crossed; one unit of time is one bar */
      beatgrid: (div, sub, which) => { sub = sub === undefined ? 1 : sub; const a = Math.trunc(env.gp * sub / div), b = Math.trunc(env.gt * sub / div); return +(a !== b && (!which || which === 1 + (((b % sub) + sub) % sub))); },
      trace: () => 0, trace_expr: () => 0,
      MIN: (a, b) => Math.min(a, b), MAX: (a, b) => Math.max(a, b), ABS: (a) => Math.abs(a), CLAMP: (v, a, b) => cl(v, a, b),
      exp2: (a) => Math.pow(2, a), log2: (a) => Math.log2(a), log10: (a) => Math.log10(a), sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, cbrt: Math.cbrt,
      sindg: (a) => Math.sin(a * Math.PI / 180), cosdg: (a) => Math.cos(a * Math.PI / 180), tandg: (a) => Math.tan(a * Math.PI / 180),
      mod: (a, b) => a - b * Math.floor(a / b), tri: (x, sk) => { if (sk === undefined) return 1 - Math.abs(2 * (x - Math.floor(x)) - 1); const p = x - Math.floor(x); return sk <= 0 ? 1 - p : sk >= 1 ? p : p < sk ? p / sk : (1 - p) / (1 - sk); }, ease: (x) => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); },
      dot: (a, b) => a[0] * b[0] + a[1] * b[1] + (a[2] || 0) * (b[2] || 0),
      normalize: (v) => { const l = Math.hypot.apply(null, v) || 1; return v.map((x) => x / l); },
      rot: (v, a) => { const c = Math.cos(a), s = Math.sin(a); return v.length > 2 ? [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]] : [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; },
      rotx: (v, a) => { const c = Math.cos(a), s = Math.sin(a), z = v[2] || 0; return [v[0], v[1] * c - z * s, v[1] * s + z * c]; },
      roty: (v, a) => { const c = Math.cos(a), s = Math.sin(a), z = v[2] || 0; return [v[0] * c + z * s, v[1], -v[0] * s + z * c]; },
      vec2: (x, y) => [x, y === undefined ? x : y], vec3: (x, y, z) => [x, y === undefined ? x : y, z === undefined ? (y === undefined ? x : 0) : z]
    };

    /* in the OsciStudio style these differ: mod truncates, and rand gives a whole number */
    function samp(b, n, t) { if (!n || !b) return [0, 0, 0]; const f = (t - Math.floor(t)) * n, i0 = Math.min(n - 1, Math.floor(f)), i1 = i0 + 1 >= n ? 0 : i0 + 1, r = f - i0, a = i0 * 4, c = i1 * 4; return [b[a] + (b[c] - b[a]) * r, b[a + 1] + (b[c + 1] - b[a + 1]) * r, b[a + 2] + (b[c + 2] - b[a + 2]) * r]; }
    const BO = { mod: (a, b) => (b === 0 ? 0 : a % b), rand: (a) => Math.floor(Math.random() * (a === undefined ? 32768 : a)) };
    /* methods on vectors, written v.name(...). Those marked true change the vector they are called on. */
    const D2R = Math.PI / 180, v3 = (v) => (typeof v === 'number' ? [v, v, v] : [+v[0] || 0, +v[1] || 0, +v[2] || 0]);
    const len3 = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
    const rotAxis = (v, ang, ax) => {
      const a = v3(v); let k = ax === undefined ? [0, 0, 1] : v3(ax); const l = len3(k) || 1; k = [k[0] / l, k[1] / l, k[2] / l];
      const c = Math.cos(ang), s = Math.sin(ang), d = k[0] * a[0] + k[1] * a[1] + k[2] * a[2];
      return [a[0] * c + (k[1] * a[2] - k[2] * a[1]) * s + k[0] * d * (1 - c), a[1] * c + (k[2] * a[0] - k[0] * a[2]) * s + k[1] * d * (1 - c), a[2] * c + (k[0] * a[1] - k[1] * a[0]) * s + k[2] * d * (1 - c)];
    };
    const rotE = (v, x, y, z) => rotAxis(rotAxis(rotAxis(v, x, [1, 0, 0]), y, [0, 1, 0]), z, [0, 0, 1]);
    const rotAny = (v, a, k) => (a.length === 3 ? rotE(v, a[0] * k, a[1] * k, a[2] * k) : rotAxis(v, a[0] * k, a[1]));
    const norm3 = (v) => { const a = v3(v), l = len3(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : a; };
    const VM = {
      length: [false, (v) => len3(v3(v))], lengthSquared: [false, (v) => { const a = v3(v); return a[0] * a[0] + a[1] * a[1] + a[2] * a[2]; }],
      distance: [false, (v, p) => { const a = v3(v), b = v3(p); return len3([a[0] - b[0], a[1] - b[1], a[2] - b[2]]); }],
      squareDistance: [false, (v, p) => { const a = v3(v), b = v3(p), d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; return d[0] * d[0] + d[1] * d[1] + d[2] * d[2]; }],
      dot: [false, (v, p) => { const a = v3(v), b = v3(p); return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }],
      getNormalized: [false, norm3], normalize: [true, norm3],
      getCrossed: [false, (v, p) => { const a = v3(v), b = v3(p); return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }], cross: [true, (v, p) => VM.getCrossed[1](v, p)],
      getScaled: [false, (v, l) => { const a = norm3(v); return [a[0] * l, a[1] * l, a[2] * l]; }], scale: [true, (v, l) => VM.getScaled[1](v, l)],
      getLimited: [false, (v, mx) => { const a = v3(v), l = len3(a); return l > mx && l > 0 ? [a[0] / l * mx, a[1] / l * mx, a[2] / l * mx] : a; }], limit: [true, (v, mx) => VM.getLimited[1](v, mx)],
      getRotated: [false, (v, ...a) => rotAny(v, a, D2R)], rotate: [true, (v, ...a) => rotAny(v, a, D2R)],
      getRotatedRad: [false, (v, ...a) => rotAny(v, a, 1)], rotateRad: [true, (v, ...a) => rotAny(v, a, 1)],
      getInterpolated: [false, (v, p, t) => { const a = v3(v), b = v3(p); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }], interpolate: [true, (v, p, t) => VM.getInterpolated[1](v, p, t)],
      getMiddle: [false, (v, p) => VM.getInterpolated[1](v, p, 0.5)], middle: [true, (v, p) => VM.getInterpolated[1](v, p, 0.5)],
      set: [true, (v, x, y, z) => (typeof x !== 'number' ? v3(x) : y === undefined ? [x, x, x] : [x, y, z === undefined ? 0 : z])]
    };
    const PF = { t: 1, freq: 1, didReset: 1, oneShot: 1 };
    function ref(name, t) {
      if (scopes) for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(name)) { const s = scopes[i].get(name); return { get: () => F[s], set: (v) => (F[s] = v), int: lint.has(s) }; }
      if (gmap.has(name)) { const g = gmap.get(name); return { get: () => G[g], set: (v) => (G[g] = v), int: gint.has(g) }; }
      if (pmap.has(name)) { const ph = phasors[pmap.get(name)]; return { get: () => ph.t, set: (v) => (ph.t = +v || 0), ph: ph }; }
      if (name === 'PI' || name === 'pi' || name === 'M_PI') return { get: () => Math.PI };
      if (name === 'TAU' || name === 'two_pi' || name === 'TWO_PI' || name === 'M_TWO_PI') return { get: () => TAU };
      if (name === 'half_pi' || name === 'HALF_PI') return { get: () => Math.PI / 2 };
      if (name === 'FOUR_PI') return { get: () => Math.PI * 4 };
      if (name === 'DEG_TO_RAD') return { get: () => Math.PI / 180 };
      if (name === 'RAD_TO_DEG') return { get: () => 180 / Math.PI };
      if (name === 'FLT_EPSILON') return { get: () => 1.1920929e-7 };
      if (name === 'time' || name === 'mouseX' || name === 'mouseY' || name === 'bpm' || name === 'beat' || name === 'dt' || name === 'layer' || name === 'copy') return { get: () => env[name] };
      err('unknown name "' + name + '"', t);
    }
    function call(name, args, t) {
      if (name === 'globals') return osci ? () => ({ time: env.gt, prevtime: env.gp, bpm: env.bpm, sampleRate: env.sr, sampleRateInv: 1 / env.sr, mouseX: env.mouseX * 2 - 1, mouseY: env.mouseY * 2 - 1, mousePressed: 0, keyPressed: 0, keyCode: 0, keyCodeLower: 0, beat: env.beat, dt: env.dt, layer: env.layer, copy: env.copy }) : () => env;
      if (name === 'vec3::zero') return () => [0, 0, 0];
      if (name === 'vec3::one') return () => [1, 1, 1];
      /* level(n): the current envelope level (0..1) of layer n (1-4); used by sidechain scripts */
      if (name === 'level') { if (args.length !== 1) err('"level" takes 1 argument: the layer number 1 to 4', t); const a = args[0]; return () => { const k = Math.round(a()) - 1; return env.lv && k >= 0 && k < 4 ? env.lv[k] : 0; }; }
      const fn = funcs.get(name);
      if (fn) {
        if (args.length !== fn.np) err('"' + name + '" takes ' + fn.np + ' argument(s)', t);
        return () => {
          env.calls++;
          if (fn.busy) throw new Error('recursion is not supported');
          const fr = fn.frame;
          for (let i = 0; i < args.length; i++) { const v = args[i](); fr[i] = fn.ip[i] && typeof v === 'number' ? Math.trunc(v) : v; }
          const sv = F; F = fr; fn.busy = true; RV = 0;
          try { fn.body(); } finally { F = sv; fn.busy = false; }
          const v = RV; RV = 0; return v;
        };
      }
      const b = (osci && BO[name]) || B[name];
      if (!b) err('unknown function "' + name + '"', t);
      const a0 = args[0], a1 = args[1], a2 = args[2];
      if (args.length === 0) return () => b();
      if (args.length === 1) return () => b(a0());
      if (args.length === 2) return () => b(a0(), a1());
      if (args.length === 3) return () => b(a0(), a1(), a2());
      if (args.length > 9) err('too many arguments for "' + name + '"', t);
      return () => { const v = new Array(args.length); for (let i = 0; i < args.length; i++) v[i] = args[i](); return b.apply(null, v); };
    }
    function primary() {
      const t = toks[pos++];
      if (t.t === 'n') { const v = t.v; return () => v; }
      if (t.t === 's') return () => 0;
      if (t.t === 'p' && t.v === '(') { const e = assign(); expect(')'); return e; }
      if (t.t === 'p' && t.v === '{') { pos--; return braces(); }
      if (t.t !== 'i') err('unexpected "' + t.v + '"', t);
      if (is('::')) { pos++; t.v = t.v + '::' + ident(); }
      if (t.v === 'true') return () => 1;
      if (t.v === 'false') return () => 0;
      if (is('(')) { pos++; const args = []; if (!is(')')) do args.push(assign()); while (eat(',')); expect(')'); return call(t.v, args, t); }
      const r = ref(t.v, t);
      if (is('++') || is('--')) {
        const d = toks[pos++].v === '++' ? 1 : -1;
        if (!r.set) err('cannot change "' + t.v + '"', t);
        return () => { const v = r.get(); r.set(v + d); return v; };
      }
      const g = r.get; g.r = r; return g;
    }
    /* { a, b, c } written where a value is expected makes a vector */
    function braces() {
      expect('{'); const xs = []; if (!is('}')) do xs.push(assign()); while (eat(','));
      expect('}');
      if (xs.length > 3) err('a vector has at most three values');
      return () => { const v = [0, 0, 0]; for (let i = 0; i < xs.length; i++) v[i] = +xs[i]() || 0; return v; };
    }
    function postfix() {
      let e = primary();
      for (;;) {
        if (is('[')) { pos++; const ix = assign(), p = e; expect(']'); e = () => { const v = p(), i = Math.trunc(ix()); return v && v.length !== undefined ? v[i] || 0 : i === 0 ? v : 0; }; continue; }
        if (!is('.')) return e;
        pos++; const tk = peek(), n = ident(), p = e, ph = p.r && p.r.ph;
        if (ph) {
          /* an oscillator declared with PHASOR(name) */
          if (is('(')) {
            pos++; const a = is(')') ? null : assign(); expect(')');
            if (n === 'reset') e = () => { ph.t = 0; ph.didReset = 1; return 0; };
            else if (n === 'setFreq') e = () => { ph.freq = +a() || 0; ph.own = true; return 0; };
            else if (n === 'setPeriod') e = () => { const v = +a(); ph.freq = v > 0 ? 1 / v : 0; ph.own = true; return 0; };
            else if (n === 'setPitch') e = () => { ph.freq = 440 * Math.pow(2, (a() - 69) / 12); ph.own = true; return 0; };
            else if (n === 'setRange' || n === 'setDefaultValue' || n === 'setLabel' || n === 'setVisible' || n === 'setColor') e = () => 0;
            else err('a PHASOR has no "' + n + '"', tk);
          } else if (PF[n]) e = () => ph[n];
          else err('a PHASOR has no "' + n + '"', tk);
          continue;
        }
        if (is('(')) {
          const vm = VM[n]; if (!vm) err('unknown method "' + n + '"', tk);
          pos++; const args = []; if (!is(')')) do args.push(assign()); while (eat(',')); expect(')');
          const f = vm[1], target = vm[0] && p.r && p.r.set ? p.r : null;
          e = () => { const xs = [p()]; for (let i = 0; i < args.length; i++) xs.push(args[i]()); const v = f.apply(null, xs); if (target) target.set(v); return v; };
          continue;
        }
        /* fields: x y z, and for a phase cut idx (which piece), t (how far through it), N (how many) and w */
        const k = n === 'x' || n === 'idx' ? 0 : n === 'y' || n === 't' ? 1 : n === 'z' || n === 'N' ? 2 : -1;
        e = n === 'w' ? () => 1 : k >= 0 ? () => { const v = p(); return v && v.length !== undefined ? v[k] || 0 : v[n]; } : () => p()[n];
      }
    }
    function unary() {
      if (is('(') && toks[pos + 1].t === 'i' && toks[pos + 2].t === 'p' && toks[pos + 2].v === ')' && (toks[pos + 1].v === 'int' || toks[pos + 1].v === 'float' || toks[pos + 1].v === 'double' || toks[pos + 1].v === 'bool')) {
        const ty = toks[pos + 1].v; pos += 3; const e = unary();
        return ty === 'int' ? () => { const v = e(); return typeof v === 'number' ? Math.trunc(v) : v; } : ty === 'bool' ? () => +(e() !== 0) : e;
      }
      if (eat('-')) { const e = unary(); return () => { const v = e(); return typeof v === 'number' ? -v : v.map((x) => -x); }; }
      if (eat('+')) return unary();
      if (eat('!')) { const e = unary(); return () => +(e() === 0); }
      if (is('++') || is('--')) {
        const d = toks[pos++].v === '++' ? 1 : -1, t = peek(), r = ref(ident(), t);
        if (!r.set) err('cannot change "' + t.v + '"', t);
        return () => { const v = r.get() + d; r.set(v); return v; };
      }
      return postfix();
    }
    function mk(op, l, r) {
      if (op === '&&') return () => +(l() !== 0 && r() !== 0);
      if (op === '||') return () => +(l() !== 0 || r() !== 0);
      const f = BIN[op];
      if (BP[op] >= 5) return () => { const a = l(), b = r(); return typeof a === 'number' && typeof b === 'number' ? f(a, b) : vop(a, b, f); };
      return () => f(l(), r());
    }
    function binary(minbp) {
      let l = unary();
      for (;;) {
        const t = peek(), bp = t.t === 'p' ? BP[t.v] : 0;
        if (!bp || bp < minbp) return l;
        pos++; l = mk(t.v, l, binary(bp + 1));
      }
    }
    function assign() {
      const t = peek(), n = toks[pos + 1];
      if (t.t === 'i' && pmap.has(t.v) && n.v === '.' && n.t === 'p' && toks[pos + 2].t === 'i' && PF[toks[pos + 2].v] && toks[pos + 3].v === '=' && toks[pos + 3].t === 'p') {
        const ph = phasors[pmap.get(t.v)], fld = toks[pos + 2].v; pos += 4; const rhs = assign();
        return () => { const v = +rhs() || 0; ph[fld] = v; if (fld === 'freq') ph.own = true; return v; };
      }
      if (t.t === 'i' && n.t === 'p') {
        let comp = -1, opTok = n, adv = 2;
        const c = toks[pos + 2];
        if (n.v === '.' && c.t === 'i' && c.v.length === 1 && 'xyz'.indexOf(c.v) >= 0 && toks[pos + 3].t === 'p') { comp = 'xyz'.indexOf(c.v); opTok = toks[pos + 3]; adv = 4; }
        const op = opTok.v;
        if (op === '=' || op === '+=' || op === '-=' || op === '*=' || op === '/=') {
          pos += adv;
          const rhs = assign(), r = ref(t.v, t);
          if (!r.set) err('cannot assign to "' + t.v + '"', t);
          const f = op === '=' ? null : BIN[op[0]];
          if (comp >= 0) return () => { const a = r.get(), v = rhs(); a[comp] = f ? f(a[comp], v) : v; return a[comp]; };
          const ti = r.int;
          if (!f) return () => { let v = rhs(); if (ti && typeof v === 'number') v = Math.trunc(v); r.set(v); return v; };
          return () => { const a = r.get(), b = rhs(); let v = typeof a === 'number' && typeof b === 'number' ? f(a, b) : vop(a, b, f); if (ti && typeof v === 'number') v = Math.trunc(v); r.set(v); return v; };
        }
      }
      const cnd = binary(1);
      if (eat('?')) { const a = assign(); expect(':'); const b = assign(); return () => (cnd() !== 0 ? a() : b()); }
      return cnd;
    }
    function decl(global) {
      const ty = eatType(), isInt = ty === 'int', dim = ty === 'vec2' ? 2 : ty === 'vec3' || ty === 'PhaseCut' ? 3 : 0;
      const list = [];
      do {
        const name = ident(); let slot;
        if (global) { slot = G.length; G.push(0); gmap.set(name, slot); if (isInt) gint.add(slot); } else { slot = nslots++; scopes[scopes.length - 1].set(name, slot); if (isInt) lint.add(slot); }
        /* "= value" or the C++ brace form "{value}"; a vector with no value starts at zero */
        let init = null;
        if (eat('=')) init = assign();
        else if (is('{')) { if (dim) init = braces(); else { pos++; init = is('}') ? null : assign(); expect('}'); } }
        else if (is('(')) {
          pos++; const xs = []; if (!is(')')) do xs.push(assign()); while (eat(',')); expect(')');
          if (dim) init = () => { if (xs.length === 1) { const v = xs[0](); return typeof v === 'number' ? (dim === 2 ? [v, v] : [v, v, v]) : v; } const v = dim === 2 ? [0, 0] : [0, 0, 0]; for (let i = 0; i < xs.length && i < dim; i++) v[i] = +xs[i]() || 0; return v; };
          else init = xs[0] || null;
        }
        const val = () => { if (!init) return dim === 2 ? [0, 0] : dim === 3 ? [0, 0, 0] : 0; const v = init(); return isInt && typeof v === 'number' ? Math.trunc(v) : v; };
        list.push(global ? () => { G[slot] = val(); } : () => { F[slot] = val(); });
      } while (eat(','));
      expect(';');
      return () => { for (let i = 0; i < list.length; i++) list[i](); return false; };
    }
    const tick = () => { if (++env.ops > 200000) throw new Error('loop limit reached (possible endless loop)'); };
    function seq(list) { return () => { for (let i = 0; i < list.length; i++) if (list[i]()) return true; return false; }; }
    function block() { const list = []; while (!is('}')) { if (peek().t === 'e') err('missing "}"'); list.push(stmt()); } pos++; return seq(list); }
    function stmt() {
      if (eat('{')) { scopes.push(new Map()); const b = block(); scopes.pop(); return b; }
      if (isType()) return decl(false);
      if (eat('if')) { expect('('); const c = assign(); expect(')'); const a = stmt(), b = eat('else') ? stmt() : null; return () => (c() !== 0 ? a() : b ? b() : false); }
      if (eat('while')) { expect('('); const c = assign(); expect(')'); const b = stmt(); return () => { while (c() !== 0) { tick(); if (b()) return true; } return false; }; }
      if (eat('for')) {
        expect('('); scopes.push(new Map());
        let init = null;
        if (!eat(';')) { if (isType()) init = decl(false); else { const e = assign(); expect(';'); init = e; } }
        const c = is(';') ? null : assign(); expect(';');
        const step = is(')') ? null : assign(); expect(')');
        const b = stmt(); scopes.pop();
        return () => { if (init) init(); while (!c || c() !== 0) { tick(); if (b()) return true; if (step) step(); } return false; };
      }
      if (eat('return')) { const e = is(';') ? null : assign(); expect(';'); return () => { RV = e ? e() : 0; return true; }; }
      const e = assign(); expect(';');
      return () => { e(); return false; };
    }
    function addSlider(name, a, b, d, t, kind) {
      if (sliders.length >= 24) err('at most 24 sliders per script', t);
      if (!(b > a)) b = a + 1;
      d = d < a ? a : d > b ? b : d;
      const g = G.length; G.push(d); gmap.set(name, g); if (kind === 1) gint.add(g);
      sliders.push({ name: name, min: a, max: b, def: d, g: g, kind: kind || 0 });
      return sliders.length - 1;
    }
    /* SLIDER(name), SLIDER(name, min..max), SLIDER_INT, TOGGLE and PHASOR, each optionally followed by .setRange(a, b) and .setDefaultValue(v) */
    function declare(kw, t) {
      pos++; expect('('); const name = ident(); let a = 0, b = 1, d = null, uid = false;
      if (eat(',')) { if (peek().t === 's') { pos++; uid = true; } else { a = num(); if (eat('..')) b = num(); else if (eat(',')) { b = num(); if (eat(',')) d = num(); } else { d = a; a = Math.min(0, d); b = Math.max(1, d); } } }
      expect(')');
      while (eat('.')) {
        const m = ident(); expect('('); const xs = []; let sub = '';
        if (!is(')')) do { if (peek().t === 's') { pos++; sub = sub || 's'; } else xs.push(num()); } while (eat(','));
        expect(')');
        if (m === 'setRange' && xs.length >= 2) { a = xs[0]; b = xs[1]; } else if (m === 'setDefaultValue' && xs.length >= 1) d = xs[0];
      }
      eat(';');
      if (kw === 'PHASOR') {
        if (!uid && a === 0 && b === 1 && d === null) { b = 20; d = 1; }
        const si = addSlider(name + '_freq', a, b, d === null ? Math.min(b, Math.max(a, 1)) : d, t, 0), ph = { t: 0, freq: 1, didReset: 0, oneShot: 0, own: false, si: si };
        gmap.delete(name + '_freq'); gmap.set(name + '_freq', sliders[si].g);
        pmap.set(name, phasors.length); phasors.push(ph); return;
      }
      if (kw === 'TOGGLE') { addSlider(name, 0, 1, d ? 1 : 0, t, 2); return; }
      if (kw === 'SLIDER_INT') { addSlider(name, a, b, d === null ? a : d, t, 1); return; }
      addSlider(name, a, b, d === null ? (a + b) / 2 : d, t, 0);
    }
    while (peek().t !== 'e') {
      const t = peek();
      if (t.v === 'slider' && toks[pos + 1].t === 'i') {
        pos++; const name = ident(); expect('('); const a = num(); expect(','); const b = num(); const d = eat(',') ? num() : (a + b) / 2; expect(')'); expect(';');
        addSlider(name, a, b, d, t); continue;
      }
      if ((t.v === 'SLIDER' || t.v === 'SLIDER_INT' || t.v === 'TOGGLE' || t.v === 'PHASOR') && toks[pos + 1].v === '(') { declare(t.v, t); continue; }
      if (t.v === 'SLIDER_EXT' && toks[pos + 1].v === '(' && toks[pos + 3].v === ',' && toks[pos + 4].t === 's') { declare('SLIDER', t); continue; }
      if ((t.v === 'ADSR' || t.v === 'MIDINOTE' || t.v === 'SHAPECALL' || t.v === 'WAVEFILE' || t.v === 'INPUTCALL') && toks[pos + 1].v === '(') err(t.v + ' is not available in Vektur Sonic. Use the layer envelope, notes and objects instead.', t);
      if (t.v === 'SLIDER_EXT') {
        /* SLIDER_EXT(name), (name, start), (name, min, max) or (name, min, max, start) */
        pos++; expect('('); const name = ident(), xs = []; while (eat(',')) xs.push(num()); expect(')'); eat(';');
        if (xs.length === 0) addSlider(name, 0, 1, 0.5, t); else if (xs.length === 1) addSlider(name, Math.min(0, xs[0]), Math.max(1, xs[0]), xs[0], t);
        else if (xs.length === 2) addSlider(name, xs[0], xs[1], (xs[0] + xs[1]) / 2, t); else addSlider(name, xs[0], xs[1], xs[2], t);
        continue;
      }
      if (!isType()) err('expected a declaration such as "vec2 point(float t) { ... }"');
      const po = pos + (t.v === 'const' ? 3 : 2), pa = toks[po + 1];
      if (toks[po].v === '(' && toks[po].t === 'p' && ((pa.t === 'p' && pa.v === ')') || (pa.t === 'i' && (TYPES[pa.v] === 1 || pa.v === 'const') && toks[po + 2].t === 'i'))) {
        eatType(); const name = ident(); expect('(');
        scopes = [new Map()]; nslots = 0; lint = new Set(); const ip = [];
        if (!is(')')) do { if (!isType()) err('expected a parameter type'); const pty = eatType(); if (pty === 'int') lint.add(nslots); ip.push(pty === 'int'); scopes[0].set(ident(), nslots++); } while (eat(','));
        expect(')'); expect('{');
        const fn = { np: nslots, body: null, frame: null, busy: false, ip: ip };
        funcs.set(name, fn);
        fn.body = block(); fn.frame = new Array(nslots).fill(0);
        scopes = null;
      } else inits.push(decl(true));
    }
    /* gen(t) is the OsciStudio name for point(t), with t running 0 .. 1 */
    const unit = !funcs.get('point') && !!funcs.get('gen');
    const pt = funcs.get('point') || funcs.get('gen'), wp = funcs.get('warp'), fr = funcs.get('frame') || funcs.get('update'), su = funcs.get('setup');
    if (pt && pt.np !== 1) throw new Error('point takes one argument: vec2 point(float t)');
    if (wp && wp.np !== 2) throw new Error('warp takes two arguments: vec3 warp(vec3 p, float u)');
    if (!pt && !wp) throw new Error('Define vec2 point(float t) to draw a shape (or vec3 gen(float t), with t from 0 to 1), or vec3 warp(vec3 p, float u) to change the layer\'s object.');
    for (let i = 0; i < inits.length; i++) inits[i]();
    if (su && su.np === 0) { F = su.frame; su.body(); }
    return {
      sliders: sliders, env: env, G: G, hasPoint: !!pt, hasWarp: !!wp, unit: unit,
      setSlider: (i, v) => { const k = sliders[i].kind; G[sliders[i].g] = k === 1 ? Math.trunc(v) : k === 2 ? (v >= 0.5 ? 1 : 0) : v; },
      frame: () => {
        /* oscillators advance once per redraw, by the time since the last one */
        for (let i = 0; i < phasors.length; i++) {
          const ph = phasors[i]; if (!ph.own) ph.freq = G[sliders[ph.si].g];
          ph.didReset = 0; ph.t += ph.freq * env.dt;
          if (ph.oneShot) { if (ph.t > 1) ph.t = 1; } else if (ph.t >= 1 || ph.t < 0) { ph.t -= Math.floor(ph.t); ph.didReset = 1; }
        }
        if (fr && fr.np === 0) { F = fr.frame; fr.body(); }
      },
      run: (t) => { pt.frame[0] = t; F = pt.frame; RV = 0; pt.body(); return RV; },
      warp: (p, u) => { wp.frame[0] = p; wp.frame[1] = u; F = wp.frame; RV = 0; wp.body(); return RV; }
    };
  }

  /* ---------- engine ---------- */
  /* effect auto-sweep: for each effect type, the zero point of each of its four parameters (-1 = not swept).
     With a slot's Speed above zero, swept parameters travel from the zero point to the set value and back. */
  const FZ = [null, [-1, -1, 1, -1], [0, 1, -1, -1], [0.5, -1, -1, -1], [0, -1, -1, -1], [0, -1, -1, -1], [1, -1, -1, -1], [0, -1, -1, -1], [0.5, -1, -1, -1], [0.5, -1, -1, -1],
    [0, 0, -1, -1], [0, -1, -1, -1], [0, -1, -1, -1], [0, -1, -1, -1], [0, -1, -1, -1], [0, 1, -1, -1], [0.5, -1, -1, -1], [0.5, -1, -1, -1],
    [0, -1, -1, -1], [-1, -1, -1, -1], [0, -1, -1, -1], [0.5, 0.5, -1, -1], [0, -1, -1, -1], [0.5, -1, 0, -1], [-1, -1, -1, -1], [0.5, -1, 0.5, -1], [-1, -1, -1, -1], [0.5, -1, 0.5, -1],
    [-1, 0, -1, -1], [-1, -1, 0, -1], [0, -1, 0.5, -1]];
  const FR = [1, 0.618, 0.382, 0.5];
  /* Duplicate formations: copies per row, top row first (2 side by side, 2 x 2, two rows of four, 3 x 3, 4 x 4; odd counts in triangles) */
  const FROWS = [[1], [1], [2], [1, 2], [2, 2], [2, 3], [3, 3], [3, 4], [4, 4], [3, 3, 3], [1, 2, 3, 4], [3, 4, 4], [4, 4, 4], [3, 5, 5], [4, 5, 5], [1, 2, 3, 4, 5], [4, 4, 4, 4]];
  /* the Grid position square for step k in the moving patterns: 3 diagonal, 4 rows, 5 columns, 7 around the edge (s0 = start square) */
  function gpSq(mode, k, s0) {
    if (mode === 3) { const tf = ((s0 & 7) + k) % 14, tr = ((s0 >> 3) + k) % 14, f = (tf + 14) % 14, r = (tr + 14) % 14; return (f < 8 ? f : 14 - f) + (r < 8 ? r : 14 - r) * 8; }
    if (mode === 4) { const i = (((s0 + k) % 64) + 64) % 64, r = i >> 3, f = i & 7; return (r & 1 ? 7 - f : f) + r * 8; }
    if (mode === 5) { const i = ((((s0 & 7) * 8 + (s0 >> 3) + k) % 64) + 64) % 64, c = i >> 3, r = i & 7; return c + (c & 1 ? 7 - r : r) * 8; }
    const f0 = s0 & 7, r0 = s0 >> 3;
    let st = 0;   /* where the start square sits on the edge path, a1 right to h1, up to h8, left to a8, down to a2 */
    if (r0 === 0) st = f0; else if (f0 === 7) st = 7 + r0; else if (r0 === 7) st = 14 + (7 - f0); else if (f0 === 0) st = 21 + (7 - r0);
    const i = (((st + k) % 28) + 28) % 28;
    if (i < 7) return i; if (i < 14) return 7 + (i - 7) * 8; if (i < 21) return (7 - (i - 14)) + 56; return (7 - (i - 21)) * 8;
  }
  function sstep(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  /* tempo-synced lengths for the Jump effect, in bars */
  const RATIO = [1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4, 8, 16, 32];
  /* effect loops (parameters 30 to 61, one per slot): 0 means for ever */
  const LOOPN = [0, 1, 2, 4, 8, 16, 32];
  /* knight moves, and an integer hash that gives the same numbers in the C++ engine */
  const KF = [1, 2, 2, 1, -1, -2, -2, -1], KR = [2, 1, -1, -2, -2, -1, 1, 2];
  const NMOD = 25;
  function modNew(i) {
    return { id: i, kind: i < 8 ? 0 : i < 14 ? 1 : i < 16 ? 2 : 3, on: 0, shape: 0, bi: 1, inv: 0, sync: 0, reset: 0, hz: 1, beats: 4, phase0: 0, fine: 0, kt: 0, gain: 1, rgain: 0,
      env: 0, dly: 0, att: 0.01, dec: 0.3, sus: 1, rel: 0.3, curve: 0, hp: 0, lp: 0, len: 4, loop: 1, np: 0, px: new Float64Array(16), py: new Float64Array(16),
      src: 0, ccn: 1, smooth: 0, amp: 1, dc: 0,
      ph: 0, cyc: -1, sc: -1e300, a: 0, b: 0, out: 0, lt: 0, rb: 0, nk: 0, e: 0, est: 4, et: 0, pos: 0, y: 0, f1: 0, f2: 0, dests: [] };
  }
  function modSet(o, m) {
    const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    o.on = m.on ? 1 : 0; o.shape = m.shape | 0; o.bi = m.bi === undefined ? (o.kind === 0 ? 1 : 0) : m.bi ? 1 : 0; o.inv = m.inv ? 1 : 0; o.sync = m.sync ? 1 : 0; o.reset = m.reset ? 1 : 0;
    o.hz = num(m.hz, 1) || 1; o.beats = Math.max(0.01, num(m.beats, 4) || 4); o.phase0 = num(m.phase, 0); o.fine = num(m.fine, 0); o.kt = num(m.kt, 0); o.gain = num(m.gain, 1); o.rgain = num(m.rgain, 0);
    o.env = m.env ? 1 : 0; o.dly = Math.max(0, num(m.dly, 0)); o.att = num(m.att, 0.01); o.dec = num(m.dec, 0.3); o.sus = num(m.sus, 1); o.rel = num(m.rel, 0.3); o.curve = num(m.curve, 0) | 0;
    o.hp = Math.max(0, num(m.hp, 0)); o.lp = Math.max(0, num(m.lp, 0)); o.len = Math.max(0.01, num(m.len, 4)); o.loop = m.loop === undefined ? 1 : m.loop ? 1 : 0;
    const pts = Array.isArray(m.pts) ? m.pts.slice(0, 16) : []; o.np = pts.length; for (let k = 0; k < o.np; k++) { o.px[k] = num(pts[k][0], 0); o.py[k] = num(pts[k][1], 0); }
    o.src = num(m.src, 0) | 0; o.ccn = Math.max(0, Math.min(127, num(m.cc, 1) | 0)); o.smooth = Math.max(0, num(m.smooth, 0)); o.amp = num(m.amp, 1); o.dc = num(m.dc, 0);
    o.dests = (m.dests || []).slice(0, 8);
  }
  /* oversampling filter: two low-pass sections (Butterworth, 4th order) at cutoff f (a fraction of the oversampled rate) */
  function osCoef(c, f) {
    const QS = [0.5411961001461969, 1.3065629648763766], w = TAU * f, cw = Math.cos(w), sw = Math.sin(w);
    for (let q = 0; q < 2; q++) { const al = sw / (2 * QS[q]), a0 = 1 + al, k = q * 5; c[k] = (1 - cw) / 2 / a0; c[k + 1] = (1 - cw) / a0; c[k + 2] = (1 - cw) / 2 / a0; c[k + 3] = -2 * cw / a0; c[k + 4] = (1 - al) / a0; }
  }
  /* soft clip: a smooth curve that reaches exactly 1 at 3 */
  function sclip(x) { return x <= -3 ? -1 : x >= 3 ? 1 : x * (27 + x * x) / (27 + 9 * x * x); }
  function ihash(n) { let h = (n | 0) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0; h = (h ^ (h >>> 16)) >>> 0; return h / 4294967296; }
  /* Layer block (base 100 + 100 * layer): 0 level, 1 freq, 2 phase, 3 points, 4-6 translate, 7-9 rotate, 10-12 scale,
     13-15 colour (UI only), 16 mute, 17 solo, 18 keytrack, 19 input gain, 20-59 eight effect slots (type, on, p1, p2, p3),
     60-75 script sliders, 76 input swap,
     77-80 envelope attack, decay, sustain, release, 81-88 effect slot speed, 89-96 effect slot fourth parameter. */
  class Engine {
    constructor(sr) {
      this.sr = sr;
      this.P = new Float32Array(NP); this.T = new Float32Array(NP); this.Q = new Float32Array(NP);
      /* four LFOs: each adds to its destinations on top of the set (and automated) value */
      /* modulation sources: 0-7 LFOs, 8-13 envelopes (ADSR), 14-15 breakpoint envelopes, 16-24 MIDI sources */
      this.lfo = []; for (let i = 0; i < NMOD; i++) this.lfo.push(modNew(i));
      this.ntrig = 0; this.press = 0; this.cc = new Float64Array(128);
      this.osc = new Float64Array(10); this.osKc = 1;
      this.L = [];
      for (let i = 0; i < NL; i++) this.L.push({
        tab: new Float32Array(MAXN * 4), base: new Float32Array(MAXN * 4), bn: 0, n: 0, ph: 0, cyc: 0, spin: [0, 0, 0], m: new Float32Array(9), cs: null, rg: 0, dots: 0, fade: 1, fadeT: 1, pin: false, pv: {}, errSent: false, input: false,
        own: null, pcur: -1, pforce: false, nseq: false, nkey: -1,
        note: 60, held: 0, seq: false, genv: 0, gt: 1, st: 0, ka: 1, kd: 1, kr: 1, sus: 1,
        xs: [], xn: 0, xmode: 0, xbeats: 4, fph: new Float32Array(8), hide: 0, jg: 1,
        inc: 0, lvl: 0, act: 1, phs: 0, tx: 0, ty: 0, tz: 0, dupN: 1, dupOff: 0, dupSpr: 1, fold: 0, drive: 1, thr: 1, fmix: 1,
        wob: 0, wobRate: 0, wobWaves: 1, crush: 0, trLen: 1, tr: 0, kal: 0, kalM: 0, tw: 0, twAx: 1, bend: 0, rip: 0, ripW: 0, ripR: 0, ripPh: 0,
        pulse: 1, pe: 0, kp: 1, jit: 0, sm: 1, sx: 0, sy: 0, ax: 0, ay: 0, zl: 0, zh: 0, osz: new Float64Array(8), dash: 0, duty: 1, dashPh: 0, fish: 0, gin: 1, swap: 0,
        onn: 1, strA: 0, strE: 0, strS: 1, strAx: 1,
        ball: 0, ballR: 1, grid: 0, gridS: 1, flo: 0, floN: 5, floPh: 0, shx: 0, shy: 0, zN: 0, zSn: 0, zW: 1, zph: 0,
        at: [null, null, null, null], an: [0, 0, 0, 0], camWas: false,
        /* per effect slot: loop counting, and the Grid position squares and knight's path */
        lsig: new Int32Array(8).fill(-1), lc: new Float64Array(8), ldone: new Uint8Array(8), sc: new Float64Array(8), sbt: new Float64Array(8),
        gsq: [[], [], [], [], [], [], [], []], gkK: new Float64Array(8), gkSq: new Int32Array(8), gkPv: new Int32Array(8), gkS0: new Int32Array(8).fill(-1),
        z2N: 0, z2T: 0, z2Ax: 1, zph2: 0, flyN: 0, flyS: 0, flyF: 0, flyPh: 0, gpOn: 0, gx: 0, gy: 0, gs: 1, wobZ: 0, wobT: -1, bendAx: 0, shz: 0,
        /* Duplicate: layout, and each copy's centre and scale (Z zoom included), worked out once per block */
        dupLay: 0, dCx: new Float64Array(16), dCy: new Float64Array(16), dS: new Float64Array(16),
        /* Explode, Cinematic, Polar warp */
        exE: 0, exPat: 0, exD: 0, exTb: 0, exN: 8, cin: 0, cinA: 0, cinPh: 0, cinK: 0, cinAm: 0, cinClk: 0, pol: 0, polM: 0, polTw: 0, polRot: 0,
        /* masks: this layer's outline (256 points, recorded as it is drawn) and its inside, as a 128 x 128 map */
        mk: new Float32Array(512), mkGrid: new Uint8Array(16384), mkAge: 1e9, mkOn: 0, mkT: -1, mkInv: 0, mkEdge: 0, mkShow: 1,
        fxMask: -1, fxMkI: 0, fxMkE: 0, fxMkS: 1, smkT: -1, smkI: 0, smkE: 0, smkS: 1
      });
      this.tm = new Int8Array(NL).fill(-1); this.mxs = new Int8Array(NL).fill(-1); this.mkX = new Float64Array(256);
      /* the audio track: plays with the timeline, placed by bars at the project tempo, so the loop area loops it too */
      this.trL = null; this.trR = null; this.trN = 0; this.trSr = 48000; this.trRp = 0; this.trExp = -1e9; this.trFade = 1;
      this.loopReset = false;
      /* the camera: one copy of the fly-around script per layer, run last on the layers chosen in the Global section */
      this.cam = null;
      this.viz = new Float32Array(VB * 14); this.vi = 0;
      /* arpeggiator: keys in the order pressed, keys physically down (for Latch), the step it started on, the last step played */
      this.keys = []; this.phys = []; this.tkeys = []; this.tks = []; this.arpK0 = 0; this.arpStep = -1e9; this.arpGate = 0; this.arpSeq = [];
      /* stage 3: glided keyboard note, velocity, output feedback / smoothing state */
      this.dnote = 60; this.dgn = 60; this.dglj = true;
      this.gn = 60; this.glj = true; this.vel = 1; this.ecv = 0; this.fbx = 0; this.fby = 0; this.fh1 = 0; this.fh2 = 0; this.so1 = 0; this.so2 = 0;
      this.time = 0; this.beat = 0; this.note = 60; this.held = 0; this.mx = 0; this.my = 0; this.regen = 0;
      this.lv = new Float32Array(NL); this.chain = [];
      /* external input (Vektur Vortex): a ring of samples sent from the page, and the auto-detect state */
      this.exL = new Float32Array(16384); this.exR = new Float32Array(16384); this.exW = 0; this.exRd = 0; this.extHold = 0; this.extOn = false;
      /* mono input: a short history, how alike left and right are, and how far it has turned into a figure */
      this.mbuf = new Float32Array(4096); this.mbw = 0; this.mdif = 0; this.msum = 0; this.mono = 0;
      /* Audio react: two crossover filters and four envelope followers (whole level, low, mid, high) on the input */
      this.rlp1 = 0; this.rlp2 = 0; this.renv = new Float64Array(4); this.rlev = new Float64Array(4); this.rsm = new Float64Array(4);
      this.budget = 600000;   /* script work allowed per second, in loop steps plus function calls */
      /* the timeline lives in the engine: automation lanes, notes and script pins play here, in time with the audio */
      this.song = { bars: 16, loopOn: false, loopA: 0, loopB: 4, lanes: [], notes: [[], [], [], []] };
      this.pins = [[], [], [], []];
      this.playing = false; this.wasPlaying = false; this.pos = 0; this.tbeat = 0; this.hostSync = false;
      this.o = new Float32Array(3);
      this.post = function () {};
    }
    handle(m) {
      const L = m.l !== undefined ? this.L[m.l] : null;
      switch (m.t) {
        case 'p': this.T[m.a] = m.v; if (m.i) { this.Q[m.a] = m.v; this.P[m.a] = m.v; } break;
        case 'all': this.T.set(m.buf); this.P.set(m.buf); this.Q.set(m.buf); break;
        case 'lfo': { const o = this.lfo[m.i]; if (!o) break; modSet(o, m); break; }
        case 'cc': if (m.n >= 0 && m.n < 128) this.cc[m.n | 0] = +m.v || 0; break;
        case 'press': this.press = +m.v || 0; break;
        case 'tab': L.input = false; L.base.set(m.buf.subarray(0, m.n * 4)); L.bn = m.n; L.tab.set(m.buf.subarray(0, m.n * 4)); L.n = m.n; L.rg = 0; break;
        case 'xshape': { const k = m.k | 0, n = Math.max(0, Math.min(MAXN, m.n | 0)); if (k < 0 || k > 3) break; if (!n) L.an[k] = 0; else { if (!L.at[k]) L.at[k] = new Float32Array(MAXN * 4); L.at[k].set(m.buf.subarray(0, n * 4)); L.an[k] = n; } L.rg = 0; break; }
        case 'cam':
          if (!m.src) { this.cam = null; break; }
          try { const cs = []; for (let i = 0; i < NL; i++) { const c = compile(m.src); c.env.lv = this.lv; c.camp = true; cs.push(c); } this.cam = cs; this.post({ t: 'cam', ok: true }); }
          catch (e) { this.cam = null; this.post({ t: 'cam', ok: false, err: String((e && e.message) || e) }); }
          break;
        case 'input': L.cs = null; L.own = null; L.input = true; L.dots = 0; L.fadeT = 1; break;
        case 'noscript': L.own = null; if (!(this.playing && L.pcur >= 0)) { L.pin = false; if (L.cs) { L.cs = null; L.rg = 0; if (!L.xn) this.restore(L); } } break;
        case 'script':
          try {
            const c = compile(m.src); c.env.lv = this.lv;
            /* pin: 1 is a preview of a pinned script while the timeline is stopped; otherwise this is the layer's own script */
            if (m.pin) { L.cs = c; L.pin = true; L.pv = m.vals || {}; }
            else { L.own = c; if (!(this.playing && L.pcur >= 0)) { L.cs = c; L.pin = false; } }
            L.errSent = false; L.input = false; L.rg = 0;
            this.post({ t: 'script', l: m.l, ok: true, pin: !!m.pin, kind: c.hasPoint ? 'gen' : 'mod', sliders: c.sliders.map((s) => ({ name: s.name, min: s.min, max: s.max, def: s.def, kind: s.kind || 0 })) });
          } catch (e) { this.post({ t: 'script', l: m.l, ok: false, pin: !!m.pin, err: String((e && e.message) || e) }); }
          break;
        case 'pinvals': L.pv = m.vals || {}; break;
        /* script stack: extra scripts on top of the layer's script, run together (parallel) or taking turns (sequence) */
        case 'stack': {
          const xs = [], errs = []; let n = 0;
          (m.items || []).slice(0, 8).forEach((it, i) => {
            try { const c = compile(it.src); c.env.lv = this.lv; c.own = it.vals || {}; xs.push(c); n++; } catch (e) { xs.push(null); errs.push({ i: i, err: String((e && e.message) || e) }); }
          });
          L.xs = xs; L.xn = n; L.xmode = m.mode === 'seq' ? 1 : 0; L.xbeats = Math.max(0.125, +m.beats || 4); L.rg = 0; L.errSent = false;
          if (!n && !L.cs) this.restore(L);
          this.post({ t: 'stack', l: m.l, errs: errs });
          break;
        }
        case 'stackvals': if (L.xs[m.i]) L.xs[m.i].own = m.vals || {}; break;
        case 'beat': if (!this.playing && Math.abs(this.beat - m.v) > 0.06) this.beat = m.v; break;
        /* song: bars, loop, lanes [{ a, i, keys: [t, v, curve, ...] }] and notes per layer [t, d, n, ...]; curve 0 ease, 1 linear, 2 hold; i 1 = whole steps, 2 = on/off */
        case 'song': {
          const sg = this.song, bars = [16, 32, 64, 96, 128].indexOf(m.bars) >= 0 ? m.bars : 16;
          sg.bars = bars; sg.loopOn = !!m.loopOn; /* loop ends in quarter bars, so a loop can be half or a quarter of a bar */
          const qb = (v) => Math.round((+v || 0) * 4) / 4;
          sg.loopA = Math.max(0, Math.min(bars - 0.25, qb(m.loopA))); sg.loopB = Math.max(sg.loopA + 0.25, Math.min(bars, qb(m.loopB)));
          sg.lanes = (m.lanes || []).filter((ln) => ln && ln.a >= 0 && ln.a < NP && ln.keys && ln.keys.length >= 3).map((ln) => ({ a: ln.a | 0, i: ln.i | 0, keys: Float64Array.from(ln.keys.slice(0, Math.floor(ln.keys.length / 3) * 3)) }));
          sg.notes = [0, 1, 2, 3].map((l) => { const a = (m.notes && m.notes[l]) || []; return Float64Array.from(a.slice(0, Math.floor(a.length / 3) * 3)); });
          break;
        }
        /* script pins for one layer, compiled here so that switching during playback is instant */
        case 'pins': {
          const list = [];
          (m.pins || []).slice(0, 64).forEach((q) => {
            if (!q || !(q.t >= 0)) return;
            /* e: where the pin ends (its layer goes back to its own script), or -1 to last until the next pin */
            const e = q.e > q.t ? +q.e : -1;
            if (!q.src) { list.push({ t: +q.t, e, c: null, vals: {} }); return; }
            try { const c = compile(q.src); c.env.lv = this.lv; list.push({ t: +q.t, e, c: c, vals: q.vals || {} }); } catch (e) { /* a pin whose script does not compile is skipped */ }
          });
          this.pins[m.l] = list; L.pforce = true;
          break;
        }
        case 'play': this.hostSync = false; this.playing = !!m.on; if (m.on) this.pos = +m.pos || 0; break;
        case 'host': this.hostSync = true; this.playing = !!m.on; this.pos = +m.pos || 0; break;
        /* per-layer sequenced notes: while a layer is sequenced it sounds only during its notes */
        case 'lnote': L.seq = true; if (m.on) { L.note = m.n; L.held = 1; L.st = 0; L.pe = this.P[198 + m.l * 100]; } else L.held = 0; break;
        case 'lseq': L.seq = !!m.on; if (!L.seq) L.held = 0; break;
        case 'note': if (m.on) this.noteOn(m.n, typeof m.v === 'number' ? m.v : 1); else this.noteOff(m.n); break;
        case 'allNotesOff': this.held = 0; this.keys.length = 0; this.phys.length = 0; break;
        case 'env': this.mx = m.x; this.my = m.y; break;
        case 'trackBegin': { const n = Math.max(0, Math.min(48000 * 60 * 12, m.n | 0)); this.trN = 0; this.trL = n ? new Float32Array(n) : null; this.trR = n ? new Float32Array(n) : null; this.trSr = m.sr > 0 ? m.sr : 48000; if (n) this.trN = n; break; }
        /* buf holds n frames of left, then n frames of right */
        case 'trackPart': if (this.trL && m.buf) { const k = (m.buf.length / 2) | 0, off = m.off | 0; for (let i = 0; i < k && off + i < this.trN; i++) { this.trL[off + i] = m.buf[i]; this.trR[off + i] = m.buf[k + i]; } } break;
        case 'trackClear': this.trL = null; this.trR = null; this.trN = 0; break;
        /* Grid position: the squares typed for one effect slot, 0 = a1 ... 63 = h8 */
        case 'grid': if (L && m.s >= 0 && m.s < 8) { L.gsq[m.s] = (m.sq || []).slice(0, 64).map((v) => Math.max(0, Math.min(63, v | 0))); L.gkS0[m.s] = -1; } break;
        case 'ext': {
          /* samples from Vektur Vortex arriving through the page (web link); the ring keeps about a third of a second */
          const l = m.l, r = m.r || m.l, n = Math.min(l.length, 16384);
          for (let i = 0; i < n; i++) { const k = this.exW & 16383; this.exL[k] = l[i]; this.exR[k] = r[i]; this.exW++; }
          if (this.exW - this.exRd > 12288) this.exRd = this.exW - 2048;
          break;
        }
      }
    }
    /* one step of the timeline, run at the start of every block while playing */
    timeline() {
      const sg = this.song, T = this.T, P = this.P, Q = this.Q;
      if (this.playing) {
        const len = sg.loopOn ? (sg.loopB - sg.loopA) * 4 : sg.bars * 4;
        let w = this.pos % len; if (w < 0) w += len;
        const b = sg.loopOn ? sg.loopA * 4 + w : w;
        this.tbeat = b; this.beat = b;
        for (let i = 0; i < sg.lanes.length; i++) {
          const ln = sg.lanes[i], k = ln.keys, n = k.length;
          if (ln.a === 1 && this.hostSync) continue;
          let v = k[n - 2];
          if (b <= k[0]) v = k[1];
          else for (let j = 0; j < n - 3; j += 3) if (b < k[j + 3]) {
            if (k[j + 2] === 2) v = k[j + 1];
            else { let f = (b - k[j]) / ((k[j + 3] - k[j]) || 1); if (k[j + 2] === 0) f = f * f * (3 - 2 * f); v = k[j + 1] + (k[j + 4] - k[j + 1]) * f; }
            break;
          }
          if (ln.i === 2) v = v >= 0.5 ? 1 : 0; else if (ln.i === 1) v = Math.round(v);
          T[ln.a] = v; if (ln.i) { Q[ln.a] = v; P[ln.a] = v; }
        }
        /* with the arpeggiator on, every timeline note sounding now is one of its keys (in the order they started) */
        const TK = this.tkeys, TS = this.tks, had = TK.length; TK.length = 0; TS.length = 0;
        if (P[501] >= 0.5) for (let l = 0; l < NL; l++) {
          if (P[587 + l] >= 0.5) continue;   /* this layer skips the arpeggiator: its notes are its own */
          const nt = sg.notes[l];
          for (let j = 0; j < nt.length; j += 3) if (nt[j] <= b && b < nt[j] + nt[j + 1] && TK.indexOf(nt[j + 2]) < 0 && TK.length < 32) {
            let q = TK.length; while (q > 0 && TS[q - 1] > nt[j]) q--;
            TK.splice(q, 0, nt[j + 2]); TS.splice(q, 0, nt[j]);
          }
        }
        if (!had && TK.length && !this.keys.length) { this.arpK0 = -1; this.arpStep = -1e9; }
        for (let l = 0; l < NL; l++) {
          const L = this.L[l], pins = this.pins[l], nt = sg.notes[l];
          let idx = -1, bt = -1;
          for (let j = 0; j < pins.length; j++) if (pins[j].t <= b && pins[j].t >= bt) { idx = j; bt = pins[j].t; }
          if (idx >= 0 && pins[idx].e >= 0 && b >= pins[idx].e) idx = -1;
          if (idx !== L.pcur || L.pforce) {
            L.pcur = idx; L.pforce = false; L.rg = 0; L.errSent = false;
            if (idx >= 0) { L.cs = pins[idx].c; L.pin = true; L.pv = pins[idx].vals; } else { L.cs = L.own; L.pin = false; }
            if (!L.cs && !L.xn) this.restore(L);
          }
          if (nt.length) {
            let best = -1, bs = -1;
            for (let j = 0; j < nt.length; j += 3) if (nt[j] <= b && b < nt[j] + nt[j + 1] && nt[j] >= bs) { best = j; bs = nt[j]; }
            if (!L.nseq || best !== L.nkey) {
              L.nseq = true; L.nkey = best; L.seq = true;
              if (best >= 0) { L.note = nt[best + 2]; L.held = 1; L.st = 0; L.pe = P[198 + l * 100]; } else L.held = 0;
            }
          } else if (L.nseq) { L.nseq = false; L.nkey = -1; L.seq = false; L.held = 0; }
        }
      } else if (this.wasPlaying) {
        for (let l = 0; l < NL; l++) {
          const L = this.L[l];
          if (L.pcur >= 0) { L.cs = L.own; L.pin = false; L.rg = 0; if (!L.cs && !L.xn) this.restore(L); }
          L.pcur = -1;
          if (L.nseq) { L.nseq = false; L.nkey = -1; L.seq = false; L.held = 0; }
        }
        this.tkeys.length = 0; this.tks.length = 0;
      }
      this.loopReset = this.playing && !this.wasPlaying;   /* effect loops count again from the start of playback */
      this.wasPlaying = this.playing;
    }
    camOn(l) { return this.cam !== null && !this.L[l].input && this.P[10] >= 0.5 && this.P[11 + l] >= 0.5; }
    /* fill the inside of a mask outline: even-odd rule, one row of the 128 x 128 map at a time */
    maskBuild(L) {
      const mk = L.mk, g = L.mkGrid, xs = this.mkX;
      g.fill(0);
      for (let r = 0; r < 128; r++) {
        const yc = -1 + (r + 0.5) / 64; let c = 0;
        for (let j = 0; j < 256; j++) {
          const k = j < 255 ? j + 1 : 0, y0 = mk[j * 2 + 1], y1 = mk[k * 2 + 1];
          if ((y0 <= yc && y1 > yc) || (y1 <= yc && y0 > yc)) { const x0 = mk[j * 2], x1 = mk[k * 2]; xs[c++] = x0 + (yc - y0) / (y1 - y0) * (x1 - x0); }
        }
        for (let a = 1; a < c; a++) { const v = xs[a]; let b2 = a - 1; while (b2 >= 0 && xs[b2] > v) { xs[b2 + 1] = xs[b2]; b2--; } xs[b2 + 1] = v; }
        for (let a = 0; a + 1 < c; a += 2) {
          let c0 = Math.ceil((xs[a] + 1) * 64 - 0.5), c1 = Math.floor((xs[a + 1] + 1) * 64 - 0.5);
          if (c0 < 0) c0 = 0; if (c1 > 127) c1 = 127;
          for (let q = c0; q <= c1; q++) g[r * 128 + q] = 1;
        }
      }
    }
    restore(L) { L.dots = 0; L.fadeT = 1; L.tab.set(L.base.subarray(0, L.bn * 4)); L.n = L.bn; }
    /* run the layer's scripts. point() generates a shape, warp() changes it; the layer's script comes first, then the stack.
       Parallel: every script runs, each warp applied in order. Sequence: the scripts take turns, one per step. */
    runScript(L, li, dtf) {
      const b = 100 + li * 100, P = this.P, tab = L.tab, base = L.base, xs = L.xs, chain = this.chain;
      chain.length = 0;
      if (L.cs) chain.push(L.cs);
      for (let i = 0; i < xs.length; i++) if (xs[i]) chain.push(xs[i]);
      if (L.xmode === 1 && L.xn && chain.length > 1) { const pick = chain[Math.floor(Math.max(0, this.beat) / L.xbeats) % chain.length]; chain.length = 0; chain.push(pick); }
      if (this.camOn(li)) chain.push(this.cam[li]);
      if (!chain.length) return;
      try {
        let copies = 1, gen = null, dots = 0, fade = 1, smk = false;
        for (let q = 0; q < chain.length; q++) {
          const c = chain[q], env = c.env, G = c.G, main = c === L.cs;
          env.time = this.time; env.mouseX = this.mx; env.mouseY = this.my; env.bpm = P[1]; env.beat = this.beat; env.dt = dtf; env.layer = li; env.copy = 0; env.ops = 0; env.calls = 0;
          env.base = base; env.bn = L.bn; env.sr = this.sr; env.gp = env.gt; env.gt = this.beat / 4;
          env.xt = L.at; env.xn = L.an; env.tx = P[b + 4]; env.ty = P[b + 5]; env.tz = P[b + 6];
          /* the layer's own script reads the layer's sliders; pinned and stacked scripts carry their own values, by slider name */
          for (let i = 0; i < c.sliders.length; i++) {
            const sl = c.sliders[i];
            if (c.camp) { const v = i < 6 ? P[15 + i] : sl.def; c.setSlider(i, v < sl.min ? sl.min : v > sl.max ? sl.max : v); }
            else if (main && !L.pin) c.setSlider(i, sl.min + (sl.max - sl.min) * P[i < 16 ? b + 60 + i : 540 + li * 8 + i - 16]);
            else { const pv = (main ? L.pv : c.own)[sl.name]; c.setSlider(i, typeof pv === 'number' && isFinite(pv) ? Math.min(sl.max, Math.max(sl.min, pv)) : sl.def); }
          }
          env.mkT = -1; c.frame();
          if (env.mkT >= 0) { L.smkT = env.mkT; L.smkI = env.mkI; L.smkE = env.mkE; L.smkS = env.mkS; smk = true; }
          copies = Math.max(copies, Math.max(1, Math.min(32, Math.round(G[3]) || 1)));
          if (!gen && c.hasPoint) gen = c;
          if (G[2] !== 0) dots = 1;
          const f = +G[1]; fade *= f >= 0 ? (f > 1 ? 1 : f) : f < 0 ? 0 : 1;
        }
        if (!smk) L.smkT = -1;
        const src = gen ? Math.max(8, Math.min(2048, P[b + 3] | 0)) : L.bn;
        if (!src) return;
        const n = Math.max(2, Math.min(src, Math.floor(4096 / copies))), step = src / n, m = chain.length;
        for (let cp = 0; cp < copies; cp++) {
          for (let q = 0; q < m; q++) chain[q].env.copy = cp;
          let prev = true;
          for (let i = 0; i < n; i++) {
            let v, bl = i === 0 && copies > 1 ? 1 : 0, pen = true;
            if (gen) { gen.G[0] = 1; v = gen.run(gen.unit ? i / n : i / n * TAU); v = typeof v === 'number' ? [v, 0, 0] : [+v[0] || 0, +v[1] || 0, +v[2] || 0]; if (gen.G[0] === 0) pen = false; }
            else {
              const k0 = Math.floor(i * step), k1 = Math.min(src, Math.floor((i + 1) * step)), k = k0 * 4;
              for (let q = k0; q < k1; q++) if (base[q * 4 + 3] > 0.5) bl = 1;
              v = [base[k], base[k + 1], base[k + 2]];
            }
            for (let q = 0; q < m; q++) {
              const c = chain[q]; if (!c.hasWarp) continue;
              c.G[0] = 1; v = c.warp(v, i / n); v = typeof v === 'number' ? [v, 0, 0] : [+v[0] || 0, +v[1] || 0, +v[2] || 0];
              if (c.G[0] === 0) pen = false;
            }
            const j = (cp * n + i) * 4;
            tab[j] = v[0]; tab[j + 1] = v[1]; tab[j + 2] = v[2];
            tab[j + 3] = bl || !pen || !prev ? 1 : 0; prev = pen;
          }
        }
        L.n = n * copies; L.dots = dots; L.fadeT = fade;
        /* a heavy script is redrawn less often, so that it cannot starve the audio: its work per second stays within the budget */
        let cost = 0; for (let q = 0; q < m; q++) cost += chain[q].env.ops + chain[q].env.calls;
        const wait = cost * this.sr / this.budget; if (L.rg < wait) L.rg = wait;
      } catch (e) {
        if (!L.errSent) { L.errSent = true; this.post({ t: 'script', l: li, ok: false, err: 'While running: ' + ((e && e.message) || e) }); }
      }
    }
    setup(L, b, dt, anySolo) {
      const P = this.P, D = Math.PI / 180, time = this.time;
      /* the keyboard (with the pitch-bend wheel, global 28, over a range of global 29 semitones) sets the pitch of layers that follow it */
      /* Voice: Tempo lock (522) takes the frequency from the tempo times Tempo multiply (523); Master rate (521),
         Harmonic (517), Octave (516) and Tune in cents (515) scale every layer */
      const f0 = P[522] >= 0.5 ? P[1] / 60 * P[523] : P[b + 1];
      const pm = P[521] * Math.round(P[517]) * Math.pow(2, Math.round(P[516]) + P[515] / 1200);
      /* timeline notes go through the arpeggiator when it is on: those layers then follow it */
      /* Arp off on this layer (587 + layer): it plays the keys and its own notes directly while others arpeggiate */
      const arpL = P[501] >= 0.5 && !(P[587 + (b - 100) / 100] >= 0.5), viaArp = arpL && this.tkeys.length > 0;
      L.inc = f0 * pm * (P[b + 18] >= 0.5 ? Math.pow(2, ((L.seq && !viaArp ? L.note : P[501] >= 0.5 && !arpL ? this.dgn : this.gn) - 60 + P[28] * P[29]) / 12) : 1) / this.sr;
      /* pitch envelope: each note starts Pitch drop semitones away (98) and glides home over Pitch time (99); drums get their thump from this */
      L.kp = Math.exp(-4 / (this.sr * Math.max(0.001, P[b + 99])));
      /* envelope: gated by the layer's piano-roll notes, or by the keyboard when 'sound only while a key is held' is on; otherwise always open */
      L.gt = L.seq && !viaArp ? L.held : arpL ? this.arpGate : P[6] >= 0.5 ? (this.held > 0 ? 1 : 0) : 1;
      L.ka = 1 / (Math.max(0.0005, P[b + 77]) * this.sr); L.kd = 1 - Math.exp(-4 / (this.sr * Math.max(0.002, P[b + 78])));
      L.kr = 1 - Math.exp(-4 / (this.sr * Math.max(0.002, P[b + 80]))); L.sus = P[b + 79];
      L.lvl = P[b] * (L.seq ? 1 : 1 - P[519] * (1 - this.vel)); L.phs = P[b + 2] / 360; L.gin = P[b + 19]; L.swap = P[b + 76] >= 0.5 ? 1 : 0;
      L.act = P[b + 16] >= 0.5 ? 0 : anySolo ? (P[b + 17] >= 0.5 ? 1 : 0) : 1;
      L.tx = P[b + 4]; L.ty = P[b + 5]; L.tz = P[b + 6];
      L.dupN = 1; L.dupOff = 0; L.dupSpr = 1; L.fold = 0; L.wob = 0; L.crush = 0; L.trLen = 1;
      L.kal = 0; L.tw = 0; L.bend = 0; L.rip = 0; L.pulse = 1; L.jit = 0; L.sm = 1; L.dash = 0; L.fish = 0; L.hide = 0; L.ball = 0; L.grid = 0; L.flo = 0; L.shx = 0; L.shy = 0; L.strA = 0; L.zN = 0; L.z2N = 0; L.flyN = 0; L.gpOn = 0; L.wobZ = 0; L.wobT = -1; L.bendAx = 0; L.shz = 0; L.fxMask = -1; L.exE = 0; L.cin = 0; L.pol = 0;
      L.onn = P[b + 97] >= 0.5 ? 1 : 0;
      let spun = false;
      for (let s = 0; s < 8; s++) {
        const o = b + 20 + s * 5, type = Math.round(P[o]);
        if (!type || P[o + 1] < 0.5 || type > 30) { L.fph[s] = 0; continue; }
        /* Loops: how many times the effect's motion runs before it rests (0 = for ever). Counting restarts when the
           effect or its loop setting changes, and whenever the timeline starts playing. */
        const li = (b - 100) / 100, nIdx = Math.max(0, Math.min(6, Math.round(P[30 + li * 8 + s]))), N = LOOPN[nIdx], sig = type * 16 + nIdx;
        if (L.lsig[s] !== sig || this.loopReset) { L.lsig[s] = sig; L.lc[s] = 0; L.ldone[s] = 0; L.sc[s] = 0; L.sbt[s] = 0; }
        const run = !L.ldone[s];
        let p1 = P[o + 2], p2 = P[o + 3], p3 = P[o + 4], p4 = P[b + 89 + s];
        const sp = P[b + 81 + s];
        let cyc = sp > 0.0005 ? sp * sp * 4 : 0;   /* cycles per second of this slot's motion, for counting loops */
        if (sp > 0.0005) {
          if (run) { L.fph[s] += sp * sp * 4 * dt; if (L.fph[s] > 1e4) L.fph[s] -= 1e4; }
          const z = FZ[type], ph = L.fph[s];
          if (z[0] >= 0) p1 = z[0] + (p1 - z[0]) * (0.5 - 0.5 * Math.cos(TAU * ph * FR[0]));
          if (z[1] >= 0) p2 = z[1] + (p2 - z[1]) * (0.5 - 0.5 * Math.cos(TAU * ph * FR[1]));
          if (z[2] >= 0) p3 = z[2] + (p3 - z[2]) * (0.5 - 0.5 * Math.cos(TAU * ph * FR[2]));
        } else L.fph[s] = 0;
        switch (type) {
          /* Duplicate: Count (1 to 16), Layout (0 formation, 1 row, 2 column, 3 ring, 4 diagonal, 5 nested), Spacing, Z motion.
             The first four lay copies side by side on the screen; diagonal and nested keep the earlier 3D placement. */
          case 1: {
            const n = 1 + Math.round(p1 * 15), lay = Math.min(5, Math.floor(p2 * 6)), zm = Math.min(7, Math.floor(p4 * 8)), sp = 0.3 + 0.7 * p3;
            const zc = N ? L.sbt[s] : this.beat, zi = Math.floor(zc), zf = zc - zi;
            L.dupN = n; L.dupLay = lay; L.dupOff = lay === 4 ? p3 * 0.6 : 0; L.dupSpr = lay === 5 ? sp : 1;
            const rows = FROWS[n], R = lay === 0 ? rows.length : 1;
            let C = 1; if (lay === 0) for (let r = 0; r < R; r++) if (rows[r] > C) C = rows[r];
            const cell = lay === 0 ? 2 / (R > C ? R : C) : 2 / n;
            let k = 0;
            for (let r = 0; r < R; r++) {
              const m = lay === 0 ? rows[r] : n;
              for (let i = 0; i < m; i++, k++) {
                let cx = 0, cy = 0, h = 1, par = k & 1;
                if (lay === 0) { cx = (i - (m - 1) / 2) * cell; cy = ((R - 1) / 2 - r) * cell; h = cell / 2; par = (r + i) & 1; }
                else if (lay === 1) { cx = (k - (n - 1) / 2) * cell; h = cell / 2; }
                else if (lay === 2) { cy = ((n - 1) / 2 - k) * cell; h = cell / 2; }
                else if (lay === 3) { const a = Math.PI / 2 - k * TAU / n; cx = 0.6 * Math.cos(a); cy = 0.6 * Math.sin(a); h = n <= 2 ? 0.4 : Math.min(0.4, 0.6 * Math.sin(Math.PI / n)); }
                /* Z motion: each copy comes toward you (bigger) and goes back (smaller) on its own, in time with the tempo */
                let z = 0;
                if (zm === 1) { const a = ihash(k * 7919 + zi * 131 + 17) * 2 - 1, b2 = ihash(k * 7919 + (zi + 1) * 131 + 17) * 2 - 1; z = a + (b2 - a) * sstep(zf); }
                else if (zm === 2) z = Math.sin(TAU * (zc / 4 - k / n));
                else if (zm === 3) z = Math.sin(TAU * (zc / 4 - Math.sqrt(cx * cx + cy * cy) * 0.8));
                else if (zm === 4) z = (par ? 1 : -1) * Math.sin(TAU * zc / 4);
                else if (zm === 5) z = Math.sin(TAU * zc / 4);
                else if (zm === 6) { let d = (zc - k) % n; if (d < 0) d += n; z = d < 1 ? Math.sin(Math.PI * d) : 0; }
                else if (zm === 7) { const q = zc / 2 + ihash(k * 7919 + 5); z = Math.abs(Math.sin(Math.PI * q)) * 2 - 1; }
                const zs = zm ? Math.pow(2, 0.6 * z) : 1;
                L.dCx[k] = cx; L.dCy[k] = cy; L.dS[k] = (lay === 5 ? Math.pow(sp, k) : lay === 4 ? 1 : h * sp) * zs;
              }
            }
            if (zm) cyc = P[1] / 60 / 4;
            break;
          }
          case 2: L.fold = 1; L.drive = 1 + p1 * 7; L.thr = 0.2 + 0.8 * p2; L.fmix = p3; break;
          case 3: { spun = true; const r = (p1 * 2 - 1) * 2; if (run) L.spin[Math.min(2, Math.floor(p2 * 3))] += r * TAU * dt; cyc = Math.abs(r); break; }
          case 4: L.wob = p1 * 0.4; L.wobRate = p2 * 8; L.wobWaves = 1 + Math.round(p3 * 11); L.wobZ = (p4 * 2 - 1) * 0.4; if (N) L.wobT = L.sc[s]; cyc = p2 * 8; break;
          case 5: L.crush = 2 + Math.round((1 - p1) * 62); break;
          case 6: L.trLen = Math.max(0.02, p1); if (run) L.tr += p2 * 4 * dt; L.tr -= Math.floor(L.tr); cyc = p2 * 4; break;
          case 7: L.kal = 2 + Math.round(p1 * 10); L.kalM = p2 >= 0.5 ? 1 : 0; break;
          case 8: L.tw = (p1 * 2 - 1) * 3; L.twAx = Math.min(2, Math.floor(p2 * 3)); break;
          /* Bend axis: the middle third (where older presets sit) bends along X, as before */
          case 9: L.bend = (p1 * 2 - 1) * 1.2; L.bendAx = p2 < 1 / 3 ? 1 : p2 < 2 / 3 ? 0 : 2; break;
          case 10: L.rip = p1 * 0.3; L.ripW = p2 * 10; if (run) L.ripPh += (p3 * 2 - 1) * 4 * dt; L.ripPh -= Math.floor(L.ripPh); cyc = Math.abs(p3 * 2 - 1) * 4; break;
          case 11: L.pulse = 1 + p1 * 0.8 * Math.sin(TAU * p2 * 8 * (N ? L.sc[s] : time)); cyc = p2 * 8; break;
          /* Orbit plane: XZ (into the screen), XY (as before) or YZ */
          case 12: {
            const r = p1 * 0.6, a = TAU * (p2 * 2 - 1) * 4 * (N ? L.sc[s] : time), pl = p3 < 1 / 3 ? 0 : p3 < 2 / 3 ? 1 : 2;
            if (pl === 1) { L.tx += r * Math.cos(a); L.ty += r * Math.sin(a); } else if (pl === 0) { L.tx += r * Math.cos(a); L.tz += r * Math.sin(a); } else { L.ty += r * Math.cos(a); L.tz += r * Math.sin(a); }
            cyc = Math.abs(p2 * 2 - 1) * 4; break;
          }
          case 13: L.jit = p1 * 0.2; break;
          case 14: L.sm = 1 - Math.exp(-TAU * 20000 * Math.pow(0.0025, p1) / this.sr); break;
          case 15: L.dash = 2 + Math.round(p1 * 30); L.duty = 0.1 + 0.8 * p2; if (run) L.dashPh += p3 * 4 * dt; L.dashPh -= Math.floor(L.dashPh); cyc = p3 * 4; break;
          case 16: L.fish = (p1 * 2 - 1) * 0.9; break;
          /* Zoom: copies of the object fly out of the distance toward you without end, winding along a snake path */
          case 23: L.zN = 2 + Math.round(p2 * 10); L.zSn = p3 * 0.8; L.zW = 0.5 + p4 * 3.5; if (run) L.zph += (p1 * 2 - 1) * P[1] / 60 * dt; L.zph -= Math.floor(L.zph); cyc = Math.abs(p1 * 2 - 1) * P[1] / 60 / L.zN; break;
          /* Mask: this layer's outline masks another layer. Target: the layer below, layer 1 to 4, or every other layer */
          /* Fly-through: copies of the object come out of the distance one after another, tumbling as they come, grow in at the back and dissolve at the front */
          case 27: L.flyN = 2 + Math.round(p2 * 10); L.flyS = (p3 * 2 - 1) * 2; L.flyF = p4; if (run) L.flyPh += (p1 * 2 - 1) * P[1] / 60 * dt; L.flyPh -= Math.floor(L.flyPh); cyc = Math.abs(p1 * 2 - 1) * P[1] / 60 / L.flyN; break;
          case 26: L.fxMask = Math.min(5, Math.max(0, Math.round(p1 * 5))); L.fxMkI = p2 >= 0.5 ? 1 : 0; L.fxMkE = p3 >= 0.5 ? 1 : 0; L.fxMkS = p4 >= 0.5 ? 1 : 0; break;
          /* Spin zoom: copies fly toward you as Zoom does, turning about X, Y or Z on the way */
          case 25: L.z2N = 2 + Math.round(p2 * 10); L.z2T = (p3 * 2 - 1) * 2; L.z2Ax = Math.min(2, Math.floor(p4 * 3)); if (run) L.zph2 += (p1 * 2 - 1) * P[1] / 60 * dt; L.zph2 -= Math.floor(L.zph2); cyc = Math.abs(p1 * 2 - 1) * P[1] / 60 / L.z2N; break;
          /* Grid position: an invisible 8 x 8 board; the object moves from square to square, one move per step */
          case 24: {
            /* Moves: 0 typed squares, 1 random, 2 knight, 3 diagonal (bounces off the edges), 4 row by row, 5 column by column,
               6 vanish and reappear on a random square, 7 round the edge of the board */
            const stepB = RATIO[Math.round(p2 * 10)] * 4, list = L.gsq[s], mode = Math.min(7, Math.floor(p1 * 8));
            const typed = mode === 0 && list.length > 0, per = typed ? list.length : mode === 3 ? 14 : mode === 4 || mode === 5 ? 64 : mode === 7 ? 28 : 8;
            const clock = N ? L.sbt[s] : this.beat, q = clock / stepB, k = Math.floor(q), f = q - k;
            let cur, prev;
            if (typed) { const n = list.length; cur = list[((k % n) + n) % n]; prev = list[(((k - 1) % n) + n) % n]; }
            else if (mode === 2) {
              const start = list.length ? list[0] : 1;
              if (k < L.gkK[s] || L.gkS0[s] !== start) { L.gkK[s] = 0; L.gkSq[s] = start; L.gkPv[s] = start; L.gkS0[s] = start; }
              if (k - L.gkK[s] > 4096) L.gkK[s] = k - 4096;
              while (L.gkK[s] < k) {
                const c0 = L.gkSq[s], fi = c0 & 7, ri = c0 >> 3; let cnt = 0, pick = c0;
                for (let d = 0; d < 8; d++) { const nf = fi + KF[d], nr = ri + KR[d]; if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) cnt++; }
                let j = Math.min(cnt - 1, Math.floor(ihash(L.gkK[s] * 977 + s * 131 + 7) * cnt));
                for (let d = 0; d < 8; d++) { const nf = fi + KF[d], nr = ri + KR[d]; if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) { if (j === 0) { pick = nf + nr * 8; break; } j--; } }
                L.gkPv[s] = c0; L.gkSq[s] = pick; L.gkK[s]++;
              }
              cur = L.gkSq[s]; prev = k > 0 ? L.gkPv[s] : cur;
            } else if (mode >= 3 && mode !== 6) { const s0 = list.length ? list[0] : 0; cur = gpSq(mode, k, s0); prev = gpSq(mode, k - 1, s0); }
            else { cur = Math.floor(ihash(k * 31 + s * 7 + 11) * 64); prev = Math.floor(ihash((k - 1) * 31 + s * 7 + 11) * 64); }
            let g = 1;
            if (mode === 6) { prev = cur; if (f < (p3 < 0.01 ? 0.25 : p3 > 0.9 ? 0.9 : p3)) L.hide = 1; }
            else if (p3 > 0.01) { g = f / p3; g = g > 1 ? 1 : g; g = g * g * (3 - 2 * g); }
            const cx = -0.875 + 0.25 * (cur & 7), cy = -0.875 + 0.25 * (cur >> 3), px = -0.875 + 0.25 * (prev & 7), py = -0.875 + 0.25 * (prev >> 3);
            L.gpOn = 1; L.gx = px + (cx - px) * g; L.gy = py + (cy - py) * g; L.gs = 0.125 * (1 + 7 * p4);
            cyc = P[1] / 60 / (stepB * per); break;
          }
          case 22: L.strA = p1; L.strE = p2; L.strS = p3 * 3; L.strAx = Math.min(2, Math.floor(p4 * 3)); break;
          case 18: L.ball = p1; L.ballR = 0.3 + 1.2 * p2; break;
          case 19: L.grid = 1 + Math.round(p1 * 4); L.gridS = 0.4 + 0.6 * p2; break;
          case 20: L.flo = p1 * 0.6; L.floN = 1 + Math.round(p2 * 15); if (run) L.floPh += (p3 * 2 - 1) * 2 * dt; L.floPh -= Math.floor(L.floPh); cyc = Math.abs(p3 * 2 - 1) * 2; break;
          case 21: L.shx = (p1 * 2 - 1) * 1.5; L.shy = (p2 * 2 - 1) * 1.5; L.shz = (p3 * 2 - 1) * 1.5; break;
          /* Explode: the object's lines come apart and fly out (radial, square, random or spiral), then fly back.
             Distance 100% sends them off screen. Cycle Held keeps them apart. */
          case 28: {
            const ci = Math.round(p3 * 11);
            L.exPat = Math.min(3, Math.floor(p1 * 4)); L.exD = p2 >= 0.995 ? 4 : p2 * 2.5; L.exTb = p4 * 2;
            L.exN = Math.max(8, Math.min(64, Math.round(L.n / 8)));
            if (!ci) L.exE = 1;
            else {
              const cb = RATIO[ci - 1] * 4, q = (N ? L.sbt[s] : this.beat) / cb, ph = q - Math.floor(q);
              L.exE = ph < 0.1 ? 0 : ph < 0.45 ? sstep((ph - 0.1) / 0.35) : ph < 0.6 ? 1 : ph < 0.95 ? 1 - sstep((ph - 0.6) / 0.35) : 0;
              cyc = P[1] / 60 / cb;
            }
            break;
          }
          /* Cinematic: one of twelve moves, on a tempo-synced cycle. Amount sets how strong; Hold is the share of the cycle
             spent at rest, fully formed (for the reveals). */
          case 29: {
            const cb = RATIO[Math.round(p2 * 10)] * 4, clk = N ? L.sbt[s] : this.beat, q = clk / cb, k = Math.floor(q), ph = q - k, hold = p4 * 0.8;
            L.cin = 1 + Math.min(11, Math.floor(p1 * 12)); L.cinPh = ph; L.cinK = k; L.cinAm = p3; L.cinClk = clk;
            L.cinA = ph >= 1 - hold ? 1 : ph / (1 - hold);
            if (L.cin === 10) { const st = Math.floor(clk * 8); if (ihash(st * 31 + 7) < 0.3 * p3) L.hide = 1; }
            cyc = P[1] / 60 / cb;
            break;
          }
          /* Polar warp: bends the picture round a centre (rows become rings), unrolls rings into rows, or makes a tunnel */
          case 30: {
            L.pol = p1; L.polM = Math.min(2, Math.floor(p2 * 3)); L.polTw = (p3 * 2 - 1) * 2;
            const sp2 = (p4 * 2 - 1) * 1;
            if (run) { L.polRot += sp2 * TAU * P[1] / 60 * dt; if (L.polRot > 1e4 || L.polRot < -1e4) L.polRot %= TAU; }
            cyc = Math.abs(sp2) * P[1] / 60;
            break;
          }
          case 17: {
            /* Jump: the object shows at its own place, vanishes, shows at the second place, vanishes, and repeats; both times are tempo-synced */
            const vis = RATIO[Math.round(p3 * 10)] * 4, k4 = Math.round(p4 * 11), gap = k4 ? RATIO[k4 - 1] * 4 : 0, jc = vis + gap;
            let ph = (N ? L.sbt[s] : this.beat) % (2 * jc); if (ph < 0) ph += 2 * jc;
            const second = ph >= jc; if (second) ph -= jc;
            if (ph >= vis) L.hide = 1;
            if (second) { const d = (p1 * 2 - 1) * 1.5, ax = Math.min(2, Math.floor(p2 * 3)); if (ax === 0) L.tx += d; else if (ax === 1) L.ty += d; else L.tz += d; }
            cyc = P[1] / 60 / (2 * jc);
            break;
          }
        }
        if (run) { L.sc[s] += dt; L.sbt[s] += dt * P[1] / 60; if (N) { L.lc[s] += cyc * dt; if (L.lc[s] >= N) { L.lc[s] = N; L.ldone[s] = 1; } } }
      }
      /* a layer with no Spin effect returns to its set rotation */
      if (!spun) { L.spin[0] = 0; L.spin[1] = 0; L.spin[2] = 0; }
      for (let k = 0; k < 3; k++) if (L.spin[k] > 1e4 || L.spin[k] < -1e4) L.spin[k] %= TAU;
      const ax = P[b + 7] * D + L.spin[0], ay = P[b + 8] * D + L.spin[1], az = P[b + 9] * D + L.spin[2];
      const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
      const X = P[b + 10], Y = P[b + 11], Z = P[b + 12], m = L.m;
      /* R = Rz * Rx * Ry: spin about the shape's vertical axis first, then tilt, then roll */
      m[0] = (cz * cy - sz * sx * sy) * X; m[1] = -sz * cx * Y; m[2] = (cz * sy + sz * sx * cy) * Z;
      m[3] = (sz * cy + cz * sx * sy) * X; m[4] = cz * cx * Y; m[5] = (sz * sy - cz * sx * cy) * Z;
      m[6] = -cx * sy * X; m[7] = sx * Y; m[8] = cx * cy * Z;
    }
    /* table lookup, then the shared point pipeline */
    pt(L, u, t) {
      if (L.trLen < 1) { u = L.tr + u * L.trLen; u -= Math.floor(u); }
      const n = L.n, tab = L.tab, f = u * n;
      let i0 = f | 0; if (i0 >= n) i0 = n - 1;
      const fr = L.dots ? 0 : f - i0; let i1 = i0 + 1; if (i1 >= n) i1 = 0;
      const a = i0 * 4, c = i1 * 4;
      let x = tab[a] + (tab[c] - tab[a]) * fr, y = tab[a + 1] + (tab[c + 1] - tab[a + 1]) * fr, z = tab[a + 2] + (tab[c + 2] - tab[a + 2]) * fr, bl = L.dots ? 2 : tab[c + 3];
      /* Explode: each piece of the outline (a run of the table) moves as one; the pen lifts between pieces */
      if (L.exE > 0) {
        const ns = L.exN, fs = u * ns; let sg = Math.floor(fs); if (sg >= ns) sg = ns - 1;
        let im = Math.floor((sg + 0.5) / ns * n); if (im >= n) im = n - 1;
        const mx = tab[im * 4], my = tab[im * 4 + 1], mz = tab[im * 4 + 2], hv = ihash(sg * 977 + 3), e = L.exE;
        let dx, dy, dz;
        if (L.exPat === 2) { dx = ihash(sg * 31 + 1) * 2 - 1; dy = ihash(sg * 31 + 2) * 2 - 1; dz = ihash(sg * 31 + 5) * 2 - 1; }
        else if (L.exPat === 1) { const m = Math.max(Math.abs(mx), Math.abs(my)); if (m < 1e-4) { dx = hv * 2 - 1; dy = 0; } else { dx = mx / m; dy = my / m; } dz = 0; }
        else { const m = Math.sqrt(mx * mx + my * my + mz * mz); if (m < 1e-4) { dx = hv * 2 - 1; dy = ihash(sg * 31 + 2) * 2 - 1; dz = 0; } else { dx = mx / m; dy = my / m; dz = mz / m; } }
        const k = L.exD * e * (0.6 + 0.8 * hv);
        let ox = dx * k, oy = dy * k;
        if (L.exPat === 3) { const a2 = e * Math.PI, c2 = Math.cos(a2), s2 = Math.sin(a2), q = ox * c2 - oy * s2; oy = ox * s2 + oy * c2; ox = q; }
        if (L.exTb > 0) { const a2 = L.exTb * TAU * e * (hv < 0.5 ? -1 : 1), c2 = Math.cos(a2), s2 = Math.sin(a2), rx = x - mx, ry = y - my; x = mx + rx * c2 - ry * s2; y = my + rx * s2 + ry * c2; }
        x += ox; y += oy; z += dz * k;
        if (fs - sg < 0.04 + 1.5 * L.inc * ns) bl = 3;
      }
      /* Cinematic laser etch: the outline is drawn up to the laser's point, and the beam runs from there to the emitter */
      if (L.cin === 4 && L.cinA < 1) {
        const pr = L.cinA, bw = 0.05;
        if (u > pr) {
          if (u < pr + bw && pr < 0.98) {
            let j = Math.floor(pr * n); if (j >= n) j = n - 1;
            this.xf(L, tab[j * 4], tab[j * 4 + 1], tab[j * 4 + 2], pr, t, 0);
            const w = (u - pr) / bw, o = this.o, ex = -0.95, ey = 0.95;
            o[0] = o[0] + (ex - o[0]) * w; o[1] = o[1] + (ey - o[1]) * w; o[2] = 0;
            return;
          }
          this.xf(L, x, y, z, u, t, bl); this.o[2] = 3; return;
        }
      }
      this.xf(L, x, y, z, u, t, bl);
    }
    xf(L, x, y, z, u, t, bl) {
      if (L.wob > 0 || L.wobZ !== 0) {
        const tt = L.wobT >= 0 ? L.wobT : t, w = TAU * (L.wobWaves * u);
        x += L.wob * Math.sin(w + TAU * L.wobRate * tt); y += L.wob * Math.cos(w + TAU * L.wobRate * tt * 1.31);
        if (L.wobZ !== 0) z += L.wobZ * Math.sin(w * 0.5 + TAU * L.wobRate * tt * 0.77);
      }
      /* Stretch: pulls the object apart along one axis. The strain starts at the centre and spreads to the ends;
         elasticity sets how far the centre leads. Distances along the axis never cross over. */
      if (L.strA > 0) {
        const v = L.strAx === 0 ? x : L.strAx === 1 ? y : z, a = v < 0 ? -v : v, c = 4 * L.strE, A = L.strA * (1 + c);
        let I;
        if (c < 1e-6) I = (A < 1 ? A : 1) * a;
        else { const s1 = (A - 1) / c, s0 = A / c, l1 = s1 <= 0 ? 0 : s1 < a ? s1 : a, l2 = s0 < l1 ? l1 : s0 < a ? s0 : a; I = l1 + A * (l2 - l1) - c * 0.5 * (l2 * l2 - l1 * l1); }
        const w = v + (v < 0 ? -1 : 1) * L.strS * I;
        if (L.strAx === 0) x = w; else if (L.strAx === 1) y = w; else z = w;
      }
      if (L.tw !== 0) {
        if (L.twAx === 1) { const a = L.tw * y, c = Math.cos(a), s = Math.sin(a), q = x * c + z * s; z = z * c - x * s; x = q; }
        else if (L.twAx === 0) { const a = L.tw * x, c = Math.cos(a), s = Math.sin(a), q = y * c - z * s; z = y * s + z * c; y = q; }
        else { const a = L.tw * Math.sqrt(x * x + y * y), c = Math.cos(a), s = Math.sin(a), q = x * c - y * s; y = x * s + y * c; x = q; }
      }
      if (L.bend !== 0) { if (L.bendAx === 0) x += L.bend * y * y; else if (L.bendAx === 1) y += L.bend * x * x; else z += L.bend * (x * x + y * y); }
      if (L.shz !== 0) z += L.shz * y;
      let fyd = 0;
      if (L.flyN > 0) {
        fyd = (L.cyc % L.flyN + L.flyPh) / L.flyN; fyd -= Math.floor(fyd);
        const a = L.flyS * TAU * fyd, c = Math.cos(a), s = Math.sin(a), c2 = Math.cos(a * 0.5), s2 = Math.sin(a * 0.5);
        let q = x * c + z * s; z = z * c - x * s; x = q;
        q = y * c2 - z * s2; z = y * s2 + z * c2; y = q;
      }
      let z2d = 0;
      if (L.z2N > 0) {
        const n2 = L.z2N, k2 = L.cyc % n2; z2d = (k2 + L.zph2) / n2; z2d -= Math.floor(z2d);
        const a = L.z2T * TAU * z2d, c = Math.cos(a), s = Math.sin(a);
        if (L.z2Ax === 0) { const q = y * c - z * s; z = y * s + z * c; y = q; } else if (L.z2Ax === 1) { const q = x * c + z * s; z = z * c - x * s; x = q; } else { const q = x * c - y * s; y = x * s + y * c; x = q; }
      }
      if (L.dupN > 1 && L.dupLay >= 4) {
        const k = L.cyc % L.dupN, s = L.dS[k], d = L.dupOff * (k - (L.dupN - 1) / 2);
        x = x * s + d; y = y * s + d * 0.6; z = z * s - d;
      }
      const m = L.m;
      let X = m[0] * x + m[1] * y + m[2] * z + L.tx, Y = m[3] * x + m[4] * y + m[5] * z + L.ty;
      const Z = m[6] * x + m[7] * y + m[8] * z + L.tz;
      let pk = 1 - Z * 0.25; if (pk < 0.2) pk = 0.2;
      X /= pk; Y /= pk;
      if (L.fish !== 0) { let d = 1 + L.fish * (X * X + Y * Y); if (d < 0.25) d = 0.25; X /= d; Y /= d; }
      if (L.rip > 0) { const r = Math.sqrt(X * X + Y * Y) + 1e-6, d = L.rip * Math.sin(TAU * (L.ripW * r - L.ripPh)) / r; X += X * d; Y += Y * d; }
      if (L.shx !== 0 || L.shy !== 0) { const q = X + L.shx * Y; Y = Y + L.shy * X; X = q; }
      /* Ball: wraps the flat picture over a dome of the given radius */
      if (L.ball > 0) { const r = Math.sqrt(X * X + Y * Y) + 1e-9, q = r / L.ballR, k = q < 1 ? L.ballR * Math.sin(q * 1.5707963267948966) / r : 1; X += (X * k - X) * L.ball; Y += (Y * k - Y) * L.ball; }
      /* Flower: the outline swells and pinches in petals around the centre */
      if (L.flo > 0) { const k = 1 + L.flo * Math.sin(L.floN * Math.atan2(Y, X) + TAU * L.floPh); X *= k; Y *= k; }
      if (L.pol > 0) {
        let nx, ny;
        if (L.polM === 1) { let th = Math.atan2(Y, X) + L.polRot; th -= TAU * Math.floor((th + Math.PI) / TAU); const r = Math.sqrt(X * X + Y * Y); nx = th / Math.PI; ny = r * 2 - 1 + L.polTw * 0.25 * nx; }
        else { const v = (Y + 1) * 0.5, r = L.polM === 2 ? 0.04 * Math.pow(25, v) : 0.12 + 0.88 * v, th = Math.PI * X + L.polRot + L.polTw * Math.PI * v; nx = r * Math.cos(th); ny = r * Math.sin(th); }
        X += (nx - X) * L.pol; Y += (ny - Y) * L.pol;
      }
      if (L.kal > 0) {
        const k = L.cyc % L.kal, a = k * TAU / L.kal, c = Math.cos(a), s = Math.sin(a);
        if (L.kalM && (k & 1)) X = -X;
        const q = X * c - Y * s; Y = X * s + Y * c; X = q;
      }
      if (L.dupN > 1) {
        if (L.dupLay < 4) { const k = L.cyc % L.dupN, s = L.dS[k]; X = X * s + L.dCx[k]; Y = Y * s + L.dCy[k]; }
        /* lift the pen as the beam jumps from one copy to the next */
        if (u < 1.5 * L.inc) bl = 3;
      }
      /* Grid: the picture is drawn once in every cell of an N by N grid, one cell per pass */
      if (L.grid > 1) { const g = L.grid, k = L.cyc % (g * g), s = L.gridS / g; X = X * s + ((k % g) + 0.5) * 2 / g - 1; Y = Y * s + 1 - (Math.floor(k / g) + 0.5) * 2 / g; }
      if (L.zN > 0) {
        const n = L.zN, k = L.cyc % n; let d = (k + L.zph) / n; d -= Math.floor(d);
        const sc = 0.03 * Math.pow(1.8 / 0.03, d), a = TAU * L.zW * d, f = L.zSn * (1 - d);
        X = X * sc + f * Math.sin(a); Y = Y * sc + f * 0.6 * Math.cos(a * 0.75);
        if ((X > 1.1 || X < -1.1 || Y > 1.1 || Y < -1.1) && bl < 1) bl = 1;
      }
      if (L.z2N > 0) {
        const sc = 0.03 * Math.pow(1.8 / 0.03, z2d); X *= sc; Y *= sc;
        if ((X > 1.1 || X < -1.1 || Y > 1.1 || Y < -1.1) && bl < 1) bl = 1;
      }
      if (L.flyN > 0) {
        const sc = 0.04 * Math.pow(2.6 / 0.04, fyd); X *= sc; Y *= sc;
        if (bl < 1) {
          /* dissolve: a growing share of the copy's points goes dark, at the back as it appears and at the front as it passes */
          const back = fyd < 0.12 ? 1 - fyd / 0.12 : 0, fw = 0.6 * L.flyF, front = fw > 0 ? (fyd - 1 + fw) / fw : 0, th = back > front ? back : front;
          if ((th > 0 && ihash(Math.floor(u * 4096) + (L.cyc % L.flyN) * 7919) < th) || X > 1.1 || X < -1.1 || Y > 1.1 || Y < -1.1) bl = 1;
        }
      }
      if (L.gpOn) { X = X * L.gs + L.gx; Y = Y * L.gs + L.gy; }
      if (L.cin > 0) {
        const m = L.cin, A = L.cinA, am = L.cinAm, ph = L.cinPh;
        if (m <= 3) {
          /* wrap: leaves one side and comes back in at the other, the pen lifted off screen */
          const off = (m === 1 ? -2.4 : 2.4) * ph;
          let v = (m === 3 ? Y : X) + off + 1.2; v -= 2.4 * Math.floor(v / 2.4); v -= 1.2;
          if (m === 3) Y = v; else X = v;
          if (v > 1.02 || v < -1.02) bl = 3;
        } else if (m === 5) {
          /* code rain: the picture melts into falling columns of dots and forms again */
          const g = Math.sin(Math.PI * A) * (0.3 + 0.7 * am), col = Math.floor((X + 1) * 12), cx = (col + 0.5) / 12 - 1;
          X += (cx - X) * g;
          if (g > 0.02) {
            let f = ph * 3 + ihash(col * 17 + 3); f -= Math.floor(f);
            let v = Y + 1.2 - g * 2.4 * (0.5 + 0.5 * ihash(col * 131 + 7)) * f; v -= 2.4 * Math.floor(v / 2.4); Y = v - 1.2;
            if (ihash(Math.floor(u * 900) + col * 7) < 0.45 * g || Y > 1.02 || Y < -1.02) bl = 3; else if (g > 0.15 && bl < 2) bl = 2;
          }
        } else if (m === 6) { if (Y < 1.05 - 2.2 * A) bl = 3; }
        else if (m === 7) {
          const g = Math.floor(L.cinClk * 4), sl = Math.floor((Y + 1) * 10);
          if (ihash(sl * 31 + g * 977) < 0.35 * am) X += (ihash(sl * 7 + g * 13) - 0.5) * 0.8 * am;
        } else if (m === 8) {
          const g = (A < 0.8 ? A / 0.8 : 1 - (A - 0.8) / 0.2), st = 1 + g * g * am * 3 * ihash(Math.floor(u * 512));
          X *= st; Y *= st; if (X > 1.1 || X < -1.1 || Y > 1.1 || Y < -1.1) bl = 3;
        } else if (m === 9) { if (Math.sqrt(X * X + Y * Y) > A * 1.6) bl = 3; }
        else if (m === 10) {
          const st = Math.floor(L.cinClk * 8);
          X += (ihash(st * 13 + 1) - 0.5) * 0.03 * am; Y += (ihash(st * 17 + 3) - 0.5) * 0.08 * am + 0.01 * am * Math.sin(TAU * L.cinClk * 3);
        } else if (m === 11) {
          const f = L.cinClk - Math.floor(L.cinClk), bt = Math.floor(L.cinClk), e = Math.exp(-6 * f) * am * 0.12, w = Math.sin(TAU * f * 7);
          X += e * w * (ihash(bt * 31 + 1) * 2 - 1); Y += e * w * (ihash(bt * 31 + 2) * 2 - 1);
        } else if (m === 12) {
          /* drop in from above and bounce to rest */
          let b2 = A, h;
          if (b2 < 1 / 2.75) h = 7.5625 * b2 * b2;
          else if (b2 < 2 / 2.75) { b2 -= 1.5 / 2.75; h = 7.5625 * b2 * b2 + 0.75; }
          else if (b2 < 2.5 / 2.75) { b2 -= 2.25 / 2.75; h = 7.5625 * b2 * b2 + 0.9375; }
          else { b2 -= 2.625 / 2.75; h = 7.5625 * b2 * b2 + 0.984375; }
          Y += (1 - h) * 2.4 * (0.3 + 0.7 * am); if (Y > 1.05) bl = 3;
        }
      }
      if (L.pulse !== 1) { X *= L.pulse; Y *= L.pulse; }
      if (L.fold) {
        const th = L.thr, q = 4 * th;
        let v = X * L.drive; v = Math.abs((((v - th) % q) + q) % q - 2 * th) - th; X += (v - X) * L.fmix;
        v = Y * L.drive; v = Math.abs((((v - th) % q) + q) % q - 2 * th) - th; Y += (v - Y) * L.fmix;
      }
      if (L.crush) { X = Math.round(X * L.crush) / L.crush; Y = Math.round(Y * L.crush) / L.crush; }
      if (L.jit > 0) { X += (Math.random() - 0.5) * L.jit; Y += (Math.random() - 0.5) * L.jit; }
      if (L.dash > 0 && bl < 2) { let d = u * L.dash + L.dashPh; d -= Math.floor(d); if (d > L.duty) bl = 1; }
      /* Depth darkness (global 535): the far side of a 3D shape is drawn dimmer; a negative blank value carries the dimming to the scope */
      if (bl === 0 && this.P[535] > 0) { let d = (1 - Z) * 0.5 * this.P[535]; d = d > 0.95 ? 0.95 : d; if (d > 0.001) bl = -d; }
      const o = this.o; o[0] = X; o[1] = Y; o[2] = bl;
    }
    /* Audio react (globals 66 to 98): the input is split into low, mid and high bands; each band's loudness (and the
       whole level) pulses a layer's size and drives up to six routings onto rotation, position, size, level or any effect
       setting. The changes go into this block's working settings only (P is refilled from the stored values every block). */
    react(n, iL, iR) {
      const P = this.P, sr = this.sr, e = this.renv, lv = this.rlev;
      let any = false; for (let s = 0; s < 6; s++) { const r = Math.round(P[75 + s * 4]); if (r === 5 || r === 6) any = true; }
      const reactOn = P[66] >= 0.5, lr = P[572] >= 0.5 || P[575] >= 0.5 || P[578] >= 0.5 || P[581] >= 0.5;
      /* the bands are measured when Audio react is on or any layer has its own React band (globals 572 + layer * 3) */
      if (!reactOn && !lr) { lv[0] = lv[1] = lv[2] = lv[3] = 0; this.rsm.fill(0); if (!any) return; }
      else {
      const cl = 1 - Math.exp(-TAU * P[69] / sr), ch = 1 - Math.exp(-TAU * P[70] / sr), at = 1 - Math.exp(-1 / (sr * 0.01)), rl = 1 - Math.exp(-1 / (sr * Math.max(0.01, P[68])));
      for (let i = 0; i < n; i++) {
        const x = iL ? (iL[i] + (iR ? iR[i] : iL[i])) * 0.5 : 0;
        this.rlp1 += (x - this.rlp1) * cl; this.rlp2 += (x - this.rlp2) * ch;
        const v0 = x < 0 ? -x : x, v1 = this.rlp1 < 0 ? -this.rlp1 : this.rlp1, m = this.rlp2 - this.rlp1, v2 = m < 0 ? -m : m, hh = x - this.rlp2, v3 = hh < 0 ? -hh : hh;
        e[0] += (v0 - e[0]) * (v0 > e[0] ? at : rl); e[1] += (v1 - e[1]) * (v1 > e[1] ? at : rl);
        e[2] += (v2 - e[2]) * (v2 > e[2] ? at : rl); e[3] += (v3 - e[3]) * (v3 > e[3] ? at : rl);
      }
      const g = P[67], KN = [2.5, 3, 4, 6];
      /* Glide (global 99): every band eases toward its new value over about that many seconds, so motion flows */
      const gk = 1 - Math.exp(-n / (sr * Math.max(0.005, P[99]))), sm = this.rsm;
      for (let j = 0; j < 4; j++) { const v = e[j] * g * KN[j]; sm[j] += ((v > 1.5 ? 1.5 : v) - sm[j]) * gk; lv[j] = sm[j]; }
      }
      const clampP = (a, lo, hi) => { P[a] = P[a] < lo ? lo : P[a] > hi ? hi : P[a]; };
      /* pulse: size swells with the chosen band */
      const pl = Math.round(P[71]), pb = Math.min(3, Math.max(0, Math.round(P[72])));
      if (reactOn && pl > 0) for (let l = 0; l < NL; l++) if (pl === 5 || pl - 1 === l) { const b = 100 + l * 100, f = 1 + P[73] * lv[pb]; for (let a = 0; a < 3; a++) { P[b + 10 + a] *= f; clampP(b + 10 + a, 0, 6); } }
      for (let s = 0; s < 6; s++) {
        const q = 75 + s * 4, src = Math.round(P[q]); if (src < 1 || src > 6) continue;
        /* sources: 1 level, 2 low, 3 mid, 4 high (Audio react), 5 mod wheel, 6 pitch bend */
        const sv = src === 5 ? P[500] : src === 6 ? P[28] : lv[src - 1];
        const l = Math.min(3, Math.max(0, Math.round(P[q + 1]) - 1)), tg = Math.round(P[q + 2]), v = P[q + 3] * sv, b = 100 + l * 100;
        if (tg === 0) { for (let a = 0; a < 3; a++) { P[b + 10 + a] *= 1 + v; clampP(b + 10 + a, 0, 6); } }
        else if (tg <= 3) P[b + 7 + tg - 1] += v * 180;
        else if (tg <= 6) P[b + 4 + tg - 4] += v;
        else if (tg === 7) { P[b] += v; clampP(b, 0, 1); }
        else if (tg <= 39) { const fs = (tg - 8) >> 2, pi = (tg - 8) & 3, a = pi < 3 ? b + 20 + fs * 5 + 2 + pi : b + 89 + fs; P[a] += v; clampP(a, 0, 1); }
      }
      /* React on the layer itself (Layer tab, under the shape): band, amount, and what the sound does to the shape:
         0 grow, 1 spin, 2 bounce, 3 shake, 4 brighter (level) */
      if (lr) for (let l = 0; l < NL; l++) {
        const q = 572 + l * 3, band = Math.round(P[q]); if (band < 1 || band > 4) continue;
        const v = P[q + 1] * lv[band - 1], mv = Math.round(P[q + 2]), b = 100 + l * 100;
        if (mv === 0) { for (let a = 0; a < 3; a++) { P[b + 10 + a] *= 1 + v; clampP(b + 10 + a, 0, 6); } }
        else if (mv === 1) P[b + 9] += v * 180;
        else if (mv === 2) P[b + 5] += v * 0.5;
        else if (mv === 3) P[b + 4] += v * 0.5 * Math.sin(TAU * 7 * this.time);
        else { P[b] += v * 0.5; clampP(b, 0, 1); }
      }
    }
    /* One modulation source per block. LFO: shape, rate (free in Hz or in beats), Fine (semitones), Keytrack, start
       Phase, Reset on each note, Gain, Random gain per cycle, Invert, its own delay/attack/decay/sustain/release
       envelope and high- and low-pass smoothing. Envelope: attack/decay/sustain/release with a curve, played by the
       keys (or the arpeggiator). Breakpoint: a drawn line through up to 16 points over Length beats or seconds, looped
       or once per note. MIDI source: pitch wheel, mod wheel, velocity, channel pressure, keytracking or any CC, with
       Smooth, Amp and DC. Each drives up to 8 parameters; the amount can be negative. */
    runMod(q, dt) {
      if (!q.on || !q.dests.length) return;
      const P = this.P, gate = P[501] >= 0.5 ? this.arpGate : this.held > 0 ? 1 : 0;
      let trig = false; if (q.lt !== this.ntrig) { q.lt = this.ntrig; trig = true; }
      let v = 0;
      if (q.kind === 0) {
        if (trig && q.reset) { q.ph = 0; q.cyc++; q.rb = this.beat; }
        let ph, cyc;
        if (q.sync) { const x = (this.beat - (q.reset ? q.rb : 0)) / q.beats; cyc = Math.floor(x); ph = x - cyc; }
        else {
          const hz = q.hz * Math.pow(2, q.fine / 12 + q.kt * (this.gn - 60) / 12);
          q.ph += hz * dt; if (q.ph >= 1) { q.cyc += Math.floor(q.ph); q.ph -= Math.floor(q.ph); } ph = q.ph; cyc = q.cyc;
        }
        if (q.phase0 !== 0) { ph += q.phase0; ph -= Math.floor(ph); }
        let u;
        const r = ihash(cyc * 7 + q.id * 1009 + 3);
        switch (q.shape) {
          case 0: u = 0.5 + 0.5 * Math.sin(TAU * ph); break;
          case 1: u = 1 - Math.abs(2 * ph - 1); break;
          case 2: u = ph < 0.5 ? 1 : 0; break;
          case 3: if (cyc !== q.sc) { q.sc = cyc; q.a = Math.random(); } u = q.a; break;
          case 4: { const w = ph * 8, qi = Math.floor(w) + cyc * 8; if (qi !== q.sc) { q.sc = qi; q.a = q.b; q.b = Math.random(); } const f = w - Math.floor(w); u = q.a + (q.b - q.a) * f * f * (3 - 2 * f); break; }
          case 5: u = ph; break;
          case 6: u = 1 - ph; break;
          case 7: u = (Math.exp(4 * ph) - 1) / 53.598; break;
          case 8: u = (Math.exp(4 * (1 - ph)) - 1) / 53.598; break;
          case 9: q.nk++; u = ihash(q.nk * 7919 + q.id * 131 + 17); break;
          case 10: u = 0.5 + (ph < 0.5 ? 0.5 : -0.5) * r; break;
          case 11: u = 0.5 + (0.5 - Math.abs(2 * ph - 1)) * r; break;
          case 12: u = 0.5 + (ph - 0.5) * r; break;
          case 13: { const pk = 0.1 + 0.8 * r; u = ph < pk ? ph / pk : (1 - ph) / (1 - pk); break; }
          case 14: { const k = Math.floor(ph * 2) + cyc * 2, a = ihash(k * 5 + q.id * 77 + 9), b = ihash((k + 1) * 5 + q.id * 77 + 9), f = ph * 2 - Math.floor(ph * 2); u = a + (b - a) * f; break; }
          default: u = q.phase0;
        }
        v = q.bi ? (q.inv ? 1 - u * 2 : u * 2 - 1) : (q.inv ? 1 - u : u);
        if (q.rgain > 0) v *= 1 - q.rgain * ihash(cyc * 13 + q.id * 7 + 11);
        if (q.env) v *= this.envStep(q, gate, trig, dt, q.dly);
      } else if (q.kind === 1) {
        const e = this.envStep(q, gate, trig, dt, 0);
        v = q.curve === 1 ? Math.sqrt(e) : q.curve === 2 ? e * e : e;
        if (q.inv) v = 1 - v;
        if (q.bi) v = v * 2 - 1;
      } else if (q.kind === 2) {
        if (trig && q.reset) q.pos = 0;
        q.pos += dt * (q.sync ? P[1] / 60 : 1) / q.len;
        if (q.loop) q.pos -= Math.floor(q.pos); else if (q.pos > 1) q.pos = 1;
        const x = q.pos, n = q.np, X = q.px, Y = q.py;
        if (!n) v = 0; else if (x <= X[0]) v = Y[0]; else if (x >= X[n - 1]) v = Y[n - 1];
        else { let k = 1; while (k < n - 1 && X[k] < x) k++; const d = X[k] - X[k - 1]; v = d > 0 ? Y[k - 1] + (Y[k] - Y[k - 1]) * (x - X[k - 1]) / d : Y[k]; }
        if (q.inv) v = 1 - v;
        if (q.bi) v = v * 2 - 1;
      } else {
        const x = q.src === 0 ? P[28] : q.src === 1 ? P[500] : q.src === 2 ? this.vel : q.src === 3 ? this.press : q.src === 4 ? (this.gn - 60) / 60 : this.cc[q.ccn];
        if (q.smooth <= 0.0005) q.y = x; else q.y += (x - q.y) * (1 - Math.exp(-dt / q.smooth));
        v = q.dc + q.amp * q.y;
      }
      v *= q.gain;
      if (q.lp > 0) { q.f1 += (v - q.f1) * (1 - Math.exp(-TAU * q.lp * dt)); v = q.f1; }
      if (q.hp > 0) { q.f2 += (v - q.f2) * (1 - Math.exp(-TAU * q.hp * dt)); v -= q.f2; }
      q.out = v;
      for (let j = 0; j < q.dests.length; j++) {
        const d = q.dests[j], a = d.a, span = d.max - d.min; if (!(span > 0)) continue;
        let n = d.log ? Math.log(Math.max(d.min, P[a]) / d.min) / Math.log(d.max / d.min) : d.pow ? Math.pow(Math.max(0, (P[a] - d.min) / span), 1 / d.pow) : (P[a] - d.min) / span;
        n += v * d.amt; n = n < 0 ? 0 : n > 1 ? 1 : n;
        let w = d.log ? d.min * Math.pow(d.max / d.min, n) : d.min + span * (d.pow ? Math.pow(n, d.pow) : n);
        if (d.disc) w = Math.round(w);
        P[a] = w;
      }
    }
    /* delay, attack (straight line), decay and release (curving toward their targets), per block */
    envStep(q, gate, trig, dt, dly) {
      if (trig) { q.est = 0; q.et = 0; }
      if (!gate) { if (q.est < 4) q.est = 4; q.e += (0 - q.e) * (1 - Math.exp(-4 * dt / Math.max(0.002, q.rel))); return q.e; }
      if (q.est >= 4) { q.est = 0; q.et = 0; }
      q.et += dt;
      if (q.est === 0) { if (q.et >= dly) { q.est = 1; } else return q.e; }
      if (q.est === 1) { q.e += dt / Math.max(0.0005, q.att); if (q.e >= 1) { q.e = 1; q.est = 2; } return q.e; }
      q.e += (q.sus - q.e) * (1 - Math.exp(-4 * dt / Math.max(0.002, q.dec)));
      return q.e;
    }
    noteOn(nn, vel) {
      const P = this.P, arp = P[501] >= 0.5, was = this.phys.length;
      this.vel = vel === undefined ? 1 : vel < 0 ? 0 : vel > 1 ? 1 : vel;
      /* Glide (513) in Legato mode (514) only slides between overlapping keys; Legato (518) keeps the envelopes running */
      if (P[514] >= 0.5 && was === 0) { this.glj = true; this.dglj = true; }
      if (arp && P[508] >= 0.5 && !this.phys.length) this.keys.length = 0;   /* Latch: a new chord replaces the held one */
      if (this.phys.indexOf(nn) < 0 && this.phys.length < 32) this.phys.push(nn);
      if (this.keys.indexOf(nn) < 0 && this.keys.length < 32) { if (!this.keys.length) { this.arpK0 = -1; this.arpStep = -1e9; } this.keys.push(nn); }
      this.held++;
      this.dnote = nn;   /* the key itself, for layers that skip the arpeggiator (587 + layer) */
      if (arp) {
        if (P[518] >= 0.5 && was > 0) return;
        for (let i = 0; i < NL; i++) if (!this.L[i].seq && P[587 + i] >= 0.5) { this.L[i].st = 0; this.L[i].pe = P[198 + i * 100]; }
        return;
      }
      this.note = nn;
      if (P[518] >= 0.5 && was > 0) return;
      this.ntrig++;
      for (let i = 0; i < NL; i++) if (!this.L[i].seq) { this.L[i].st = 0; this.L[i].pe = P[198 + i * 100]; }
    }
    noteOff(nn) {
      let i = this.phys.indexOf(nn); if (i >= 0) this.phys.splice(i, 1);
      if (!(this.P[501] >= 0.5 && this.P[508] >= 0.5)) { i = this.keys.indexOf(nn); if (i >= 0) this.keys.splice(i, 1); }
      this.held = Math.max(0, this.held - 1);
    }
    /* Arpeggiator (globals 501 to 512): turns the held keys into a pattern in step with the tempo. Modes: 0 up, 1 down,
       2 up-down, 3 down-up, 4 up and down (ends twice), 5 random, 6 as played, 7 converge, 8 diverge, 9 low note
       between each, 10 high note between each. Octaves add copies above, below or both. Swing delays every second step;
       Ratchet repeats each step; Rests skip steps at random (the same on every pass); Steps restarts the pattern. */
    arpTick() {
      const P = this.P, K = this.keys.length ? this.keys : this.tkeys;   /* held keys first, otherwise the timeline's notes */
      if (!(P[501] >= 0.5) || !K.length) { this.arpGate = 0; return; }
      const RB = [0.125, 1 / 6, 0.25, 1 / 3, 0.375, 0.5, 2 / 3, 0.75, 1, 1.5, 2, 4];
      const SL = RB[Math.min(11, Math.max(0, Math.round(P[503])))], sw = P[507], b = this.beat;
      const pr = Math.floor(b / (2 * SL)), x = b - pr * 2 * SL, l1 = SL * (1 + sw);
      let k, st, len; if (x < l1) { k = pr * 2; st = pr * 2 * SL; len = l1; } else { k = pr * 2 + 1; st = pr * 2 * SL + l1; len = SL * (1 - sw); }
      if (this.arpK0 < 0) this.arpK0 = k;
      const R = Math.max(1, Math.min(4, Math.round(P[509]))), sl = len / R, sub = Math.min(R - 1, Math.floor((b - st) / sl)), inG = (b - st) - sub * sl < Math.max(0.05, P[506]) * sl;
      let idx = k - this.arpK0; const stp = Math.round(P[511]); if (stp > 0) idx = ((idx % stp) + stp) % stp;
      /* the pattern: the held keys (sorted, or as played), octave copies, then the order for the mode */
      const mode = Math.round(P[502]), O = Math.max(1, Math.min(4, Math.round(P[504]))), om = Math.round(P[505]);
      const base = mode === 6 ? K.slice() : K.slice().sort((a, c) => a - c), E = this.arpSeq; E.length = 0;
      const oc = [0]; for (let j = 1; j < O; j++) { if (om === 1) oc.push(-j); else if (om === 2) { oc.push(j % 2 ? (j + 1) / 2 : -j / 2); } else oc.push(j); }
      for (let a = 0; a < oc.length; a++) for (let c = 0; c < base.length; c++) E.push(base[c] + 12 * oc[a]);
      if (mode !== 6) E.sort((a, c) => a - c);
      const n0 = E.length; let seq = E;
      if (mode === 1) seq = E.slice().reverse();
      else if (mode === 2 || mode === 3 || mode === 4) { const up = E.slice(), dn = E.slice().reverse(); seq = mode === 4 ? up.concat(dn) : mode === 2 ? up.concat(dn.slice(1, n0 - 1)) : dn.concat(up.slice(1, n0 - 1)); }
      else if (mode === 7 || mode === 8) { const o2 = []; let lo = 0, hi = n0 - 1; while (lo <= hi) { o2.push(E[lo]); if (hi !== lo) o2.push(E[hi]); lo++; hi--; } seq = mode === 7 ? o2 : o2.reverse(); }
      else if (mode === 9 || mode === 10) { const o2 = [], pin = mode === 9 ? E[0] : E[n0 - 1], rest = mode === 9 ? E.slice(1) : E.slice(0, n0 - 1); if (!rest.length) o2.push(pin); for (let c = 0; c < rest.length; c++) { o2.push(pin); o2.push(rest[c]); } seq = o2; }
      const L2 = seq.length, nn = mode === 5 ? seq[Math.floor(ihash(idx * 31 + this.arpK0 * 7 + 1) * L2) % L2] : seq[((idx % L2) + L2) % L2];
      const rest = P[510] > 0 && ihash(idx * 17 + this.arpK0 * 3 + 5) < P[510];
      const id = k * 4 + sub;
      if (id !== this.arpStep) {
        this.arpStep = id;
        if (!rest) { this.note = nn; if (P[512] >= 0.5 || sub === 0) { this.ntrig++; for (let i = 0; i < NL; i++) if ((!this.L[i].seq || this.tkeys.length) && !(P[587 + i] >= 0.5)) { this.L[i].st = 0; this.L[i].pe = P[198 + i * 100]; } } }
      }
      this.arpGate = !rest && inG ? 1 : 0;
    }
    /* with the arpeggiator running, a block is worked in 32-sample pieces, so its steps land within 0.7 ms */
    /* the block is worked in smaller pieces while the arpeggiator plays (32 samples) or a fast LFO runs (32, 16 or 8
       samples for LFOs above 20, 60 or 150 Hz), so that steps and LFO movement land on time */
    process(oL, oR, n, iL, iR) {
      let cs = this.P[501] >= 0.5 && (this.keys.length || this.tkeys.length) ? 32 : 0;
      const fh = this.fastHz(); if (fh > 20) { const c = fh > 150 ? 8 : fh > 60 ? 16 : 32; if (!cs || c < cs) cs = c; }
      if (cs && n > cs) {
        for (let o = 0; o < n; o += cs) { const m = Math.min(cs, n - o); this.process1(oL.subarray(o, o + m), oR.subarray(o, o + m), m, iL ? iL.subarray(o, o + m) : iL, iR ? iR.subarray(o, o + m) : iR); }
        return;
      }
      this.process1(oL, oR, n, iL, iR);
    }
    fastHz() {
      let f = 0;
      for (let i = 0; i < 8; i++) {
        const q = this.lfo[i]; if (!q.on || !q.dests.length) continue;
        const r = q.sync ? this.P[1] / 60 / q.beats : q.hz * Math.pow(2, q.fine / 12 + q.kt * (this.gn - 60) / 12);
        if (r > f) f = r;
      }
      return f;
    }
    process1(oL, oR, n, iL, iR) {
      const P = this.P, T = this.T, sr = this.sr, dt = n / sr, o = this.o, viz = this.viz, Ls = this.L;
      const k = 1 - Math.exp(-dt / 0.02);
      const Q = this.Q;
      this.timeline();
      for (let a = 0; a < NP; a++) { const d = T[a] - Q[a]; if (d !== 0) Q[a] = d < 1e-6 && d > -1e-6 ? T[a] : Q[a] + d * k; }
      P.set(Q);
      this.arpTick();
      /* Glide: the keyboard note slides to each new note over Glide time (global 513) */
      if (P[513] <= 0.0005 || this.glj) { this.gn = this.note; this.glj = false; }
      else this.gn += (this.note - this.gn) * (1 - Math.exp(-n / (this.sr * P[513])));
      if (P[513] <= 0.0005 || this.dglj) { this.dgn = this.dnote; this.dglj = false; }
      else this.dgn += (this.dnote - this.dgn) * (1 - Math.exp(-n / (this.sr * P[513])));
      this.ecv = Math.round(P[520]);
      for (let i = 0; i < NMOD; i++) this.runMod(this.lfo[i], dt);
      this.react(n, iL, iR);
      const master = P[0];
      let anySolo = false;
      for (let l = 0; l < NL; l++) if (P[100 + l * 100 + 17] >= 0.5) anySolo = true;
      for (let l = 0; l < NL; l++) {
        const L = Ls[l];
        const co = this.camOn(l);
        if (co !== L.camWas) { L.camWas = co; L.rg = 0; if (!co && !L.cs && !L.xn && !L.input) this.restore(L); }
        if ((L.cs || L.xn || co) && P[100 + l * 100 + 97] >= 0.5) { L.rg -= n; if (L.rg <= 0) { const iv = 1024 * Math.max(1, Math.ceil(L.n / 1024)); L.rg += iv; if (L.rg < 0) L.rg = 0; this.runScript(L, l, iv / sr); } }
        L.fade += (L.fadeT - L.fade) * Math.min(1, k * 4);
        this.setup(L, 100 + l * 100, dt, anySolo);
      }
      /* masks: each source layer (Mask effect, or a script calling mask()) hides what falls outside its outline on its target */
      /* Global > Masks (params 62 to 65): layer k is cut by layer v (0 = none); any layer can mask any set of layers */
      const tm = this.tm, ms0 = this.mxs; tm.fill(-1); let mbits = 0;
      for (let k = 0; k < NL; k++) { const v = Math.round(P[62 + k]); ms0[k] = v >= 1 && v <= 4 && v - 1 !== k ? v - 1 : -1; if (ms0[k] >= 0) mbits |= 1 << ms0[k]; }
      for (let l = 0; l < NL; l++) {
        const L = Ls[l]; if (!(L.cs || L.xn)) L.smkT = -1;
        const T = L.fxMask >= 0 ? L.fxMask : L.smkT;
        L.mkOn = (T >= 0 || (mbits >> l) & 1) && L.onn ? 1 : 0;
        if (!L.mkOn) { L.mkAge = 1e9; continue; }
        if (T < 0) { L.mkT = 6; L.mkInv = 0; L.mkEdge = 0; L.mkShow = 1; }
        else if (L.fxMask >= 0) { L.mkT = T; L.mkInv = L.fxMkI; L.mkEdge = L.fxMkE; L.mkShow = L.fxMkS; } else { L.mkT = T; L.mkInv = L.smkI; L.mkEdge = L.smkE; L.mkShow = L.smkS; }
        L.mkAge += n; if (L.mkAge >= 1024) { L.mkAge = 0; this.maskBuild(L); }
      }
      for (let l = 0; l < NL; l++) {
        const L = Ls[l]; if (!L.mkOn) continue;
        if (L.mkT === 0) { if (l > 0) tm[l - 1] = l; }
        else if (L.mkT <= 4) { if (L.mkT - 1 !== l) tm[L.mkT - 1] = l; }
        else if (L.mkT === 5) { for (let k = 0; k < NL; k++) if (k !== l) tm[k] = l; }
        else if (L.mkT >= 8) for (let k = 0; k < NL; k++) if (k !== l && ((L.mkT - 8) >> k) & 1) tm[k] = l; /* 8 + bits: script cuts a chosen set of layers */
      }
      for (let k = 0; k < NL; k++) if (ms0[k] >= 0 && Ls[ms0[k]].mkOn) tm[k] = ms0[k];
      /* audio track (globals 23 to 27): volume, use (0 play along, 1 draw on a layer, 2 both), layer, offset in beats, on */
      const trOn = this.trN > 1 && this.playing && P[27] >= 0.5, trMode = Math.round(P[24]), trLay = Math.min(3, Math.max(0, Math.round(P[25]) - 1)), trVol = P[23];
      const trMix = trOn && trMode !== 1, trDraw = trOn && trMode >= 1, trStep = this.trSr / sr;
      if (trOn) { const rp0 = (this.tbeat - P[26]) * 60 / P[1] * this.trSr; if (Math.abs(rp0 - this.trExp) > 64) this.trFade = 0; this.trRp = rp0; }
      /* Global > Input: 0 off, 1 auto (the chosen layer draws the input while a signal arrives), 2 always */
      /* in Auto, while the sound is moving the shapes (Audio react, or a layer's React), it does not also replace a layer */
      const rIn = P[66] >= 0.5 || P[539] >= 0.5 || P[572] >= 0.5 || P[575] >= 0.5 || P[578] >= 0.5 || P[581] >= 0.5;
      const xm = Math.round(P[21]), xl = Math.min(3, Math.max(0, Math.round(P[22]) - 1)), hold = sr * 0.6;
      /* a mono input (left = right) would only draw a diagonal line; Y becomes the same sound a quarter cycle of the
         drawing layer's frequency later, so a sine draws a circle and real sounds draw loops */
      const mf = P[100 + xl * 100 + 1], mD = Math.max(4, Math.min(2000, Math.round(sr / (4 * (mf > 1 ? mf : 1)))));
      /* Output (globals 524 to 534): feedback through high- and low-pass filters, stereo mode, rotate, DC offset,
         soft or hard clipping at Clip level, smoothing, then gain */
      const mon = Math.round(P[539]), mlv = P[584], slv = P[585], keepLv = P[586] < 0.5;
      const osK = Math.round(P[536]) >= 2 ? 4 : Math.round(P[536]) >= 1 ? 2 : 1;
      if (osK > 1 && osK !== this.osKc) { this.osKc = osK; osCoef(this.osc, 0.42 / osK); for (let l = 0; l < NL; l++) Ls[l].osz.fill(0); } else if (osK === 1) this.osKc = 1;
      const zdf = P[535] > 0 && (P[537] < 19999 || P[538] > 0), zla = P[537] < 19999 ? 1 - Math.exp(-TAU * P[537] / sr) : 1, zha = P[538] > 0 ? 1 - Math.exp(-TAU * P[538] / sr) : 0;
      const fbA = P[524], ah = 1 - Math.exp(-TAU * P[525] / sr), al = 1 - Math.exp(-TAU * P[526] / sr);
      const stm = Math.round(P[527]), rot = P[528] * Math.PI / 180, rc = Math.cos(rot), rs = Math.sin(rot);
      const scl = P[529] >= 0.5, cl = P[530], dcx = P[531], dcy = P[532], og = P[533], smk = 1 - P[534] * 0.98;
      for (let i = 0; i < n; i++) {
        const t = this.time + i / sr, vi = this.vi;
        let ea = 0, eb = 0;
        if (this.exW !== this.exRd) { const k = this.exRd & 16383; ea = this.exL[k]; eb = this.exR[k]; this.exRd++; }
        else if (iL) { ea = iL[i]; eb = iR ? iR[i] : ea; }
        const ia = ea, ib = eb;
        if (xm > 0 && xm < 3) {
          const mb = this.mbuf; mb[this.mbw & 4095] = ea; this.mbw = (this.mbw + 1) & 0x3fffffff;
          const dif = ea > eb ? ea - eb : eb - ea, sum = (ea < 0 ? -ea : ea) + (eb < 0 ? -eb : eb);
          this.mdif += (dif - this.mdif) * 0.001; this.msum += (sum - this.msum) * 0.001;
          this.mono += ((this.msum > 1e-4 && this.mdif < this.msum * 0.03 ? 1 : 0) - this.mono) * 0.0005;
          if (this.mono > 0.001) eb += (mb[(this.mbw - 1 - mD) & 4095] - eb) * this.mono;
        }
        if ((ea > 0.008 || ea < -0.008 || eb > 0.008 || eb < -0.008) && xm > 0) this.extHold = hold; else if (this.extHold > 0) this.extHold--;
        const xon = xm >= 2 || (xm === 1 && this.extHold > 0 && !rIn);
        this.extOn = xon;
        let ta = 0, tb = 0;
        if (trOn) {
          const rp = this.trRp, j = Math.floor(rp);
          if (j >= 0 && j < this.trN - 1) { const f = rp - j, g = this.trFade; ta = (this.trL[j] + (this.trL[j + 1] - this.trL[j]) * f) * g; tb = (this.trR[j] + (this.trR[j + 1] - this.trR[j]) * f) * g; }
          this.trRp = rp + trStep; if (this.trFade < 1) { this.trFade += 1 / 256; if (this.trFade > 1) this.trFade = 1; }
        }
        let sl = 0, sr2 = 0, dl = 0, dr = 0;
        for (let l = 0; l < NL; l++) {
          const L = Ls[l]; let x = 0, y = 0, bl = 0, on = false, ax = 0, ay = 0, cpy = false;
          const tin = trDraw && l === trLay, xin = (xon && l === xl) || tin;
          if (!L.onn && !xin) bl = 3;
          else if (L.input || xin) {
            const a = (tin ? ta * trVol : ea) * L.gin, b2 = (tin ? tb * trVol : eb) * L.gin;
            L.ph += L.inc; if (L.ph >= 1) { L.ph -= Math.floor(L.ph); L.cyc++; }
            this.xf(L, L.swap ? b2 : a, L.swap ? a : b2, xm === 3 && !tin ? (a + b2) * 0.5 * P[74] : 0, L.ph, t, 0); x = o[0]; y = o[1]; on = true;
          } else if (L.n > 0) {
            const p0 = L.ph;
            if (L.pe !== 0) { L.ph += L.inc * Math.exp(L.pe * 0.057762265046662105); L.pe *= L.kp; if (L.pe < 0.001 && L.pe > -0.001) L.pe = 0; } else L.ph += L.inc;
            const dph = L.ph - p0;
            if (L.ph >= 1) { L.ph -= Math.floor(L.ph); L.cyc++; }
            if (osK > 1) {
              /* Oversampling (global 536): the shape is read at 2 or 4 points within this sample and averaged, which
                 takes the edge off the high harmonics that sharp corners and jumps would otherwise fold down */
              const z = L.osz, c = this.osc; let fx = 0, fy = 0;
              for (let j = 1; j <= osK; j++) {
                let u = p0 + dph * j / osK; u -= Math.floor(u); this.pt(L, u, t);
                let vx = o[0], vy = o[1];
                for (let q = 0; q < 2; q++) {   /* two low-pass sections (4th order Butterworth) at the oversampled rate */
                  const k = q * 5, zq = q * 4;
                  const ox = c[k] * vx + z[zq]; z[zq] = c[k + 1] * vx - c[k + 3] * ox + z[zq + 1]; z[zq + 1] = c[k + 2] * vx - c[k + 4] * ox; vx = ox;
                  const oy = c[k] * vy + z[zq + 2]; z[zq + 2] = c[k + 1] * vy - c[k + 3] * oy + z[zq + 3]; z[zq + 3] = c[k + 2] * vy - c[k + 4] * oy; vy = oy;
                }
                fx = vx; fy = vy;
              }
              x = fx; y = fy; bl = o[2];
            } else { this.pt(L, L.ph, t); x = o[0]; y = o[1]; bl = o[2]; }
            /* Far side dim filters (globals 537 low-pass, 538 high-pass) on each layer's dimming */
            if (zdf && bl <= 0) {
              const d0 = bl < 0 ? -bl : 0;
              L.zl += (d0 - L.zl) * zla; let d = L.zl;
              if (zha > 0) { L.zh += (d - L.zh) * zha; d -= L.zh; if (d < 0) d = 0; }
              bl = d > 0.001 ? -(d > 0.95 ? 0.95 : d) : 0;
            }
            if (L.phs > 0.0005) { let u2 = L.ph + L.phs; u2 -= Math.floor(u2); this.pt(L, u2, t); y = o[1]; }
            /* Copies keep the level (global 586 = 0): the picture shows the copies, the sound plays the shape once at
               full size, read again here with Duplicate, Grid, Zoom, Spin zoom and Fly-through set aside */
            if (keepLv && (L.dupN > 1 || L.grid > 1 || L.zN > 0 || L.z2N > 0 || L.flyN > 0)) {
              const s0 = L.dupN, s1 = L.grid, s2 = L.zN, s3 = L.z2N, s4 = L.flyN;
              L.dupN = 1; L.grid = 0; L.zN = 0; L.z2N = 0; L.flyN = 0;
              this.pt(L, L.ph, t); ax = o[0]; ay = o[1];
              if (L.phs > 0.0005) { let u2 = L.ph + L.phs; u2 -= Math.floor(u2); this.pt(L, u2, t); ay = o[1]; }
              L.dupN = s0; L.grid = s1; L.zN = s2; L.z2N = s3; L.flyN = s4; cpy = true;
            }
            on = true;
          }
          if (on) {
            if (L.gt) { if (L.st === 0) { L.genv += L.ka; if (L.genv >= 1) { L.genv = 1; L.st = 1; } } else L.genv += (L.sus - L.genv) * L.kd; }
            else { L.st = 0; L.genv += (0 - L.genv) * L.kr; }
            L.jg += ((L.hide ? 0 : 1) - L.jg) * 0.03;
            const ge = this.ecv === 1 ? Math.sqrt(L.genv) : this.ecv === 2 ? L.genv * L.genv : L.genv;
            const g = L.lvl * master * L.fade * ge * L.jg; x *= g; y *= g;
            if (cpy) { ax *= g; ay *= g; if (!(ax > -8 && ax < 8)) ax = 0; if (!(ay > -8 && ay < 8)) ay = 0; }
            if (L.mkOn) { const q = ((L.ph * 256) | 0) & 255; L.mk[q * 2] = x; L.mk[q * 2 + 1] = y; }
            const ms = tm[l];
            if (ms >= 0) {
              const M = Ls[ms], ix = Math.floor((x + 1) * 64), iy = Math.floor((y + 1) * 64);
              const inside = ix >= 0 && ix < 128 && iy >= 0 && iy < 128 && M.mkGrid[iy * 128 + ix] === 1;
              if (inside === (M.mkInv === 1)) {
                /* hidden parts go to the nearest point of the edge, so no line is drawn across the edge from outside;
                   with Hidden they are also blanked, with Onto the edge they stay lit along the edge */
                const mk = M.mk; let best = 1e9, bx = x, by = y;
                for (let j = 0; j < 512; j += 2) { const dx = mk[j] - x, dy = mk[j + 1] - y, d2 = dx * dx + dy * dy; if (d2 < best) { best = d2; bx = mk[j]; by = mk[j + 1]; } }
                x = bx; y = by;
                if (!M.mkEdge && bl < 1) bl = 1;
              }
            }
            if (L.mkOn && !L.mkShow) { x = 0; y = 0; bl = 3; }
            if (L.hide && L.jg < 0.05) bl = 3;
            if (!(x > -8 && x < 8)) x = 0;
            if (!(y > -8 && y < 8)) y = 0;
            if (L.sm < 1) { L.sx += (x - L.sx) * L.sm; L.sy += (y - L.sy) * L.sm; x = L.sx; y = L.sy; }
            if (cpy) { if (bl >= 3 && (L.hide || (L.mkOn && !L.mkShow))) { ax = x; ay = y; } else if (L.sm < 1) { L.ax += (ax - L.ax) * L.sm; L.ay += (ay - L.ay) * L.sm; ax = L.ax; ay = L.ay; } }
          }
          const v = l * 3 * VB + vi;
          viz[v] = x; viz[v + VB] = y; viz[v + 2 * VB] = bl;
          if ((L.act && L.onn) || xin) { sl += x; sr2 += y; if (cpy) { dl += ax - x; dr += ay - y; } }
        }
        if (fbA > 0) { sl += fbA * this.fbx; sr2 += fbA * this.fby; }
        if (stm !== 0) {
          const a = sl, c = sr2;
          if (stm === 1) { sl = c; sr2 = a; } else if (stm === 2) { sl = (a + c) * 0.5; sr2 = sl; }
          else if (stm === 3) { sl = (a + c) * 0.7071067811865476; sr2 = (a - c) * 0.7071067811865476; } else if (stm === 4) sr2 = a; else sl = c;
        }
        if (rot !== 0) { const a = sl; sl = a * rc - sr2 * rs; sr2 = a * rs + sr2 * rc; }
        if (dcx !== 0) sl += dcx;
        if (dcy !== 0) sr2 += dcy;
        if (scl) { sl = cl * sclip(sl / cl); sr2 = cl * sclip(sr2 / cl); }
        else { sl = sl > cl ? cl : sl < -cl ? -cl : sl; sr2 = sr2 > cl ? cl : sr2 < -cl ? -cl : sr2; }
        if (smk < 1) { this.so1 += (sl - this.so1) * smk; this.so2 += (sr2 - this.so2) * smk; sl = this.so1; sr2 = this.so2; } else { this.so1 = sl; this.so2 = sr2; }
        if (fbA > 0) { this.fh1 += (sl - this.fh1) * ah; this.fh2 += (sr2 - this.fh2) * ah; this.fbx += (sl - this.fh1 - this.fbx) * al; this.fby += (sr2 - this.fh2 - this.fby) * al; }
        else { this.fbx = 0; this.fby = 0; this.fh1 = 0; this.fh2 = 0; }
        if (og !== 1) { sl *= og; sr2 *= og; }
        sl = sl > 1 ? 1 : sl < -1 ? -1 : sl; sr2 = sr2 > 1 ? 1 : sr2 < -1 ? -1 : sr2;
        viz[12 * VB + vi] = sl; viz[13 * VB + vi] = sr2;
        /* the sound of layers with copies: the difference between the shape at full size and the copies as drawn */
        if (dl !== 0 || dr !== 0) { sl += dl; sr2 += dr; sl = sl > 1 ? 1 : sl < -1 ? -1 : sl; sr2 = sr2 > 1 ? 1 : sr2 < -1 ? -1 : sr2; }
        /* Sound (global 539): what you hear: 0 the shapes, 1 the input (microphone or incoming audio), 2 both, the input at
           Input level (584); the scope still shows the shapes */
        /* Shape level (585) sets how loud the shapes are without changing their size on the scope */
        if (mon !== 0 || slv !== 1) {
          if (mon === 1) { sl = ia * mlv; sr2 = ib * mlv; } else if (mon === 2) { sl = sl * slv + ia * mlv; sr2 = sr2 * slv + ib * mlv; } else { sl *= slv; sr2 *= slv; }
          sl = sl > 1 ? 1 : sl < -1 ? -1 : sl; sr2 = sr2 > 1 ? 1 : sr2 < -1 ? -1 : sr2;
        }
        /* playing along: the track is heard with the layers, but the scope shows the layers */
        if (trMix) { sl += ta * trVol; sr2 += tb * trVol; sl = sl > 1 ? 1 : sl < -1 ? -1 : sl; sr2 = sr2 > 1 ? 1 : sr2 < -1 ? -1 : sr2; }
        oL[i] = sl; oR[i] = sr2;
        if (++this.vi >= VB) { this.vi = 0; const out = viz.slice(); this.post({ t: 'viz', buf: out, beat: this.tbeat, playing: this.playing, ext: this.extOn }, [out.buffer]); }
      }
      for (let l = 0; l < NL; l++) { const L = Ls[l]; this.lv[l] = L.onn ? L.genv * L.fade * (L.hide ? 0 : 1) : 0; }
      this.time += dt;
      if (trOn) this.trExp = this.trRp + 0; else this.trExp = -1e9;
      if (this.playing) { if (!this.hostSync) this.pos += dt * P[1] / 60; }
      else { this.beat += dt * P[1] / 60; if (this.beat > 1e6) this.beat -= 1e6; }
    }
  }
  Engine.compile = compile;
  return Engine;
}
if (typeof module !== 'undefined') module.exports = VSEngineFactory;
