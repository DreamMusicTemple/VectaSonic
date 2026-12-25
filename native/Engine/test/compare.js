// Drives the JavaScript engine and the C++ engine with the same messages and compares the audio.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.resolve(__dirname, '../../..');
const Engine = require(root + '/src/engine.js')(), Shapes = require(root + '/src/shapes.js'), Lib = require(root + '/src/scripts.js');
const bin = path.resolve(__dirname, 'vs_test'), tmp = require('os').tmpdir();
const hex = (s) => Buffer.from(s, 'utf8').toString('hex');
const valStr = (v) => { const k = Object.keys(v || {}); return k.length + k.map((n) => ' ' + n + ' ' + v[n]).join(''); };
let cmds = [], e = null, out = [], segs = [], results = [];
const A = new Float32Array(128), B = new Float32Array(128);
function send(m) {
  e.handle(m);
  switch (m.t) {
    case 'p': cmds.push(`p ${m.a} ${m.v} ${m.i ? 1 : 0}`); break;
    case 'all': cmds.push('all ' + Array.from(m.buf).join(' ')); break;
    case 'tab': cmds.push(`tab ${m.l} ${m.n} ` + Array.from(m.buf.subarray(0, m.n * 4)).join(' ')); break;
    case 'script': cmds.push(`script ${m.l} ${m.pin ? 1 : 0} ${hex(m.src)} ${valStr(m.vals)}`); break;
    case 'noscript': cmds.push(`noscript ${m.l}`); break;
    case 'stack': cmds.push(`stack ${m.l} ${m.mode} ${m.beats} ${m.items.length} ` + m.items.map((it) => hex(it.src) + ' ' + valStr(it.vals)).join(' ')); break;
    case 'stackvals': cmds.push(`stackvals ${m.l} ${m.i} ${valStr(m.vals)}`); break;
    case 'pinvals': cmds.push(`pinvals ${m.l} ${valStr(m.vals)}`); break;
    case 'beat': cmds.push(`beat ${m.v}`); break;
    case 'song': cmds.push(`song ${m.bars} ${m.loopOn ? 1 : 0} ${m.loopA} ${m.loopB} ${m.lanes.length} ` + m.lanes.map((ln) => `${ln.a} ${ln.i} ${ln.keys.length} ${ln.keys.join(' ')}`).join(' ') + ' ' + m.notes.map((n) => n.length + (n.length ? ' ' + n.join(' ') : '')).join(' ')); break;
    case 'pins': cmds.push(`pins ${m.l} ${m.pins.length} ` + m.pins.map((q) => `${q.t} ${q.e > q.t ? q.e : -1} ${q.src ? hex(q.src) : '-'} ${valStr(q.vals)}`).join(' ')); break;
    case 'play': cmds.push(`play ${m.on ? 1 : 0} ${m.pos || 0}`); break;
    case 'host': cmds.push(`host ${m.on ? 1 : 0} ${m.pos || 0}`); break;
    case 'lnote': cmds.push(`lnote ${m.l} ${m.on ? 1 : 0} ${m.n || 0}`); break;
    case 'lseq': cmds.push(`lseq ${m.l} ${m.on ? 1 : 0}`); break;
    case 'note': cmds.push(`note ${m.on ? 1 : 0} ${m.n || 0} ${typeof m.v === 'number' ? m.v : 1}`); break;
    case 'xshape': cmds.push(`xshape ${m.l} ${m.k} ${m.n} ` + (m.n ? Array.from(m.buf.subarray(0, m.n * 4)).join(' ') : '')); break;
    case 'cam': cmds.push('cam x' + hex(m.src || '')); break;
    case 'trackBegin': cmds.push(`trackBegin ${m.n} ${m.sr}`); break;
    case 'trackPart': cmds.push(`trackPart ${m.off} ${m.buf.length / 2} ` + Array.from(m.buf).join(' ')); break;
    case 'trackClear': cmds.push('trackClear'); break;
    case 'grid': cmds.push(`grid ${m.l} ${m.s} ${m.sq.length} ${m.sq.join(' ')}`); break;
    case 'env': cmds.push(`env ${m.x} ${m.y}`); break;
    case 'lfo': {
      const g = (v, d) => (typeof v === 'number' ? v : d), pts = (m.pts || []).slice(0, 16), bi = m.bi === undefined ? (m.i < 8 ? 1 : 0) : m.bi ? 1 : 0, b = (x) => (x ? 1 : 0);
      cmds.push(`lfo ${m.i} ${b(m.on)} ${m.shape | 0} ${bi} ${b(m.sync)} ${g(m.hz, 1) || 1} ${g(m.beats, 4) || 4} ${b(m.inv)} ${b(m.reset)} ${g(m.phase, 0)} ${g(m.fine, 0)} ${g(m.kt, 0)} ${g(m.gain, 1)} ${g(m.rgain, 0)} ${b(m.env)} ${g(m.dly, 0)} ${g(m.att, 0.01)} ${g(m.dec, 0.3)} ${g(m.sus, 1)} ${g(m.rel, 0.3)} ${g(m.curve, 0) | 0} ${g(m.hp, 0)} ${g(m.lp, 0)} ${g(m.len, 4)} ${m.loop === undefined ? 1 : b(m.loop)} ${g(m.src, 0) | 0} ${g(m.cc, 1) | 0} ${g(m.smooth, 0)} ${g(m.amp, 1)} ${g(m.dc, 0)} ${pts.length} ` + pts.map((q) => q[0] + ' ' + q[1]).join(' ') + ` ${m.dests.length} ` + m.dests.map((d) => `${d.a} ${d.amt} ${d.min} ${d.max} ${d.log ? 1 : 0} ${d.pow || 0} ${d.disc ? 1 : 0}`).join(' '));
      break;
    }
    case 'cc': cmds.push(`cc ${m.n} ${m.v}`); break;
    case 'allNotesOff': cmds.push('alloff'); break;
    case 'press': cmds.push(`press ${m.v}`); break;
  }
}
function fresh() { e = new Engine(48000); e.post = (m) => { if (m.t === 'script' && !m.err) results.push('ok ' + m.kind + ' ' + m.sliders.length); else if (m.t === 'script' && m.ok === false && !/While running/.test(m.err)) results.push('err ' + m.err); else if (m.t === 'stack') results.push('stack ' + m.errs.length); }; cmds.push('new 48000'); }
let sig = null, sigN = 0; const IL = new Float32Array(128), IR = new Float32Array(128);
function setSig(a, f1, f2) { sig = a > 0 ? [a, f1, f2] : null; cmds.push(`sig ${a} ${f1} ${f2}`); }
function run(label, blocks) { const start = out.length; for (let k = 0; k < blocks; k++) { if (sig) { for (let q = 0; q < 128; q++, sigN++) { IL[q] = Math.fround(sig[0] * Math.sin(6.283185307179586 * sig[1] * sigN / 48000)); IR[q] = Math.fround(sig[0] * Math.sin(6.283185307179586 * sig[2] * sigN / 48000)); } e.process(A, B, 128, IL, IR); } else e.process(A, B, 128); out.push(Float32Array.from(A), Float32Array.from(B)); } cmds.push('run ' + blocks); segs.push({ label, start, n: blocks * 2 }); }
function base(extra) { const Q = new Float32Array(600); Q[0] = 0.8; Q[1] = 120; Q[517] = 1; Q[521] = 1; Q[523] = 32; Q[525] = 5; Q[526] = 20000; Q[530] = 1; Q[533] = 1; Q[537] = 20000; Q[585] = 1; for (let l = 0; l < 4; l++) { const b = 100 + l * 100; Q[b] = 0.8; Q[b + 1] = [110, 165, 55, 82.5][l]; Q[b + 3] = 512; Q[b + 10] = Q[b + 11] = Q[b + 12] = 1; Q[b + 16] = l ? 1 : 0; Q[b + 18] = 1; Q[b + 19] = 1; Q[b + 77] = 0.005; Q[b + 78] = 0.2; Q[b + 79] = 1; Q[b + 80] = 0.05; Q[b + 97] = 1; for (let i = 0; i < 16; i++) Q[b + 60 + i] = 0.5; for (let s = 0; s < 8; s++) { Q[b + 21 + s * 5] = 1; Q[b + 22 + s * 5] = Q[b + 23 + s * 5] = Q[b + 24 + s * 5] = 0.5; Q[b + 89 + s] = 0.5; } } for (const k in extra || {}) Q[k] = extra[k]; return Q; }
const table = (name, n) => Shapes.toTable(Shapes.lib[name].polys, n);

// 1. every library script, on a text-like object and as a generator
const nondet = /\brand\s*\(/;
Lib.forEach((c) => c.items.forEach((it) => {
  if (nondet.test(it.code)) return;
  fresh(); send({ t: 'all', buf: base({ 107: 20, 108: -30 }) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 }); send({ t: 'tab', l: 1, buf: table('Star', 256), n: 256 });
  send({ t: 'lnote', l: 1, on: 1, n: 64 }); send({ t: 'script', l: 0, src: it.code }); run('script: ' + it.name, 220);
}));
// 2. every effect, still and with auto speed
for (let fx = 1; fx <= 22; fx++) {
  if (fx === 13) continue;   // Jitter is random by design
  fresh(); send({ t: 'all', buf: base({ 120: fx, 121: 1, 122: 0.8, 123: 0.4, 124: 0.3, 189: 0.3, 107: 25, 108: 40 }) }); send({ t: 'tab', l: 0, buf: table('Torus (mesh)', 1024), n: 1024 });
  run('effect ' + fx, 150); send({ t: 'p', a: 181, v: 0.7, i: 0 }); send({ t: 'p', a: 122, v: 0.2, i: 0 }); run('effect ' + fx + ' with auto speed', 250);
}
// 3. envelope, notes, keytrack, gate
fresh(); send({ t: 'all', buf: base({ 6: 1, 177: 0.05, 178: 0.1, 179: 0.5, 180: 0.1, 216: 0, 277: 0.02, 279: 0.7 }) }); send({ t: 'tab', l: 0, buf: table('Rose', 512), n: 512 }); send({ t: 'tab', l: 1, buf: table('Circle', 256), n: 256 });
run('gate closed', 40); send({ t: 'note', on: 1, n: 67 }); run('key down', 120); send({ t: 'note', on: 0 }); run('key up', 80);
send({ t: 'lnote', l: 1, on: 1, n: 72 }); run('layer note', 60); send({ t: 'lnote', l: 1, on: 0 }); run('layer note off', 60); send({ t: 'lseq', l: 1, on: 0 }); run('sequencer off', 30);
// 4. script stack, pins, sidechain
const half = 'slider k(0, 1, 0.5);\nvec3 warp(vec3 p, float u) { return p * k; }', duck = 'slider source(1, 4, 1);\nvoid frame() { fade = 1 - 0.9 * level(source); }\nvec3 warp(vec3 p, float u) { return p; }';
fresh(); send({ t: 'all', buf: base({ 216: 0 }) }); send({ t: 'tab', l: 0, buf: table('Hilbert curve', 1024), n: 1024 }); send({ t: 'tab', l: 1, buf: table('Circle', 256), n: 256 });
send({ t: 'stack', l: 0, mode: 'par', beats: 1, items: [{ src: half, vals: {} }, { src: half, vals: { k: 0.3 } }] }); run('stack parallel', 80);
send({ t: 'stackvals', l: 0, i: 1, vals: { k: 0.9 } }); run('stack values', 60);
send({ t: 'stack', l: 0, mode: 'seq', beats: 0.5, items: [{ src: half, vals: { k: 1 } }, { src: half, vals: { k: 0.25 } }] }); send({ t: 'beat', v: 0.1 }); run('stack sequence', 400);
send({ t: 'script', l: 0, src: half, pin: 1, vals: { k: 0.4 } }); run('pin', 60); send({ t: 'pinvals', l: 0, vals: { k: 0.7 } }); run('pin values', 60); send({ t: 'noscript', l: 0 }); run('pin off', 60);
send({ t: 'stack', l: 0, mode: 'par', beats: 1, items: [] }); send({ t: 'script', l: 1, src: duck }); send({ t: 'lnote', l: 0, on: 1, n: 60 }); run('sidechain duck', 150); send({ t: 'lnote', l: 0, on: 0 }); run('sidechain release', 150);
send({ t: 'script', l: 0, src: 'vec2 point(float t) { return vec2(cos(t), sin(t) }' }); send({ t: 'script', l: 0, src: 'vec2 point(float t) { while (1) { } return vec2(0, 0); }' }); run('bad scripts', 40);
// 4b. OsciStudio-style scripts: gen(t) with t 0..1, SLIDER_EXT forms, brace initialisers, int variables, casts, two_pi, # lines
{
  const osci = '#include <cmath>\nSLIDER_EXT(lines, 1, 40, 12);\nSLIDER_EXT(vol, 0.2);\nSLIDER_EXT(freq, 0, 8);\nSLIDER_EXT(plain);\nstatic float wave(float x, int k) {\n  float f{0};\n  f += sin((x * freq + k * 0.1) * two_pi) * vol;\n  return f;\n}\nvec3 gen(float t) {\n  vec3 v;\n  int idx = t * lines;\n  float tt = t * lines - idx;\n  v.x = (idx % 2 ? 1 - tt : tt) * 2 - 1;\n  v.y = (idx + 0.5) / int(lines) * 2 - 1 + wave(v.x, idx) + plain * 0;\n  int n{3};\n  n += 1.7;\n  v.z = n * 0.01 + float(idx) * 0;\n  return v;\n}\n';
  fresh(); send({ t: 'all', buf: base() }); send({ t: 'script', l: 0, src: osci }); run('OsciStudio-style script', 200);
  send({ t: 'script', l: 0, src: 'vec2 q;\nint steps = 5.9;\nvec2 point(float t) { vec3 a; a.z = 1; q.x = cos(t) * steps / 5; q.y = sin(t) + a.z * 0 + pi * 0; return q; }' }); run('typed globals', 80);
}
// 4d. the wider OsciStudio-style dialect: SLIDER ranges, toggles, oscillators, vector methods, phase cuts, input(), beat grid
{
  const D = [
    ['sliders and ranges', 'SLIDER(size, 0.2..1.5);\nSLIDER_INT(sides, 3..9);\nTOGGLE(flip);\nSLIDER(twist).setRange(-1, 1).setDefaultValue(0.25).setLabel("Twist");\nSLIDER_EXT(extra, "abc-1");\nvec3 gen(float t) {\n  vec3 p = polygon(t, sides, size);\n  p.rotate(twist * 90 + extra * 0);\n  if (flip) p.x = -p.x;\n  return p;\n}'],
    ['oscillators', 'PHASOR(spin);\nPHASOR(slow, 0..2).setDefaultValue(0.5);\nvoid update() { if (slow.didReset) spin.reset(); }\nvec3 gen(float t) {\n  vec3 p = circle(t) * (0.4 + 0.3 * tri(slow.t, 0.2));\n  return p.getRotated(spin.t * 360, vec3(0, 1, 0)) + vec3(0, 0, spin.freq * 0.01);\n}'],
    ['oscillator set from code', 'PHASOR(a);\nPHASOR(b);\nvoid setup() { b.oneShot = 1; }\nvoid update() { a.setPeriod(0.25); b.freq = 3; }\nvec3 gen(float t) { return { cos(two_pi * t) * a.t, sin(TWO_PI * t) * b.t, (int)(t * 4) * 0.1 }; }'],
    ['vectors', 'vec3 up(0, 1, 0);\nvec3 tilt = {0.3, 0.2, 0.1};\nvec3 gen(float t) {\n  vec3 a(cos(t * two_pi), sin(t * two_pi), 0);\n  vec3 b = a.getCrossed(up) + vec3::one() * 0.1;\n  b.normalize();\n  b.scale(0.5 + 0.2 * a.dot(tilt));\n  vec3 c = b.getInterpolated(a, 0.3).getLimited(0.8);\n  c.rotate(20, 30, 40);\n  c.rotateRad(half_pi * t, tilt);\n  float d = c.distance(a) + c.length() * 0 + c.lengthSquared() * 0 + a.squareDistance(b) * 0;\n  vec3 m = a.getMiddle(c);\n  m.set(m[0], m[1] * d, m[2]);\n  return m + vec3::zero();\n}'],
    ['phase cuts', 'vec3 gen(float t) {\n  PhaseCut c = cut_weights(t, 2, 1, 0, 3);\n  PhaseCut e = cut_equal(c.t, 3);\n  vec3 p;\n  if (c.idx == 0) p = rectangle(c.t, 1.2, 0.6);\n  else if (c.idx == 1) p = triangle(c.t, 0.5);\n  else p = square(e.t, 0.2 + 0.1 * e.idx) + vec3(0.1 * c.N, 0, e.w * 0);\n  return p;\n}'],
    ['maths', 'vec3 gen(float t) {\n  float a = map(t, 0, 1, -1, 1) + scale_lin(t, 0, 0.5, 0, 1, true) * 0.1;\n  float b = mod(a * 3, 1) + mod1(a * 2.5) * 0.1 + mod(a, 0);\n  float c = blend(t, sindg(t * 360), cosdg(t * 720)) * 0.5 + tanh(a) * 0.1 + max(0.01, 0.02, a * 0.05, 0.03) + MIN(a, 0.1) * 0.1 + CLAMP(a, -0.2, 0.2) * 0.1;\n  c += scale_to_unit(a, -1, 1) * 0.05 + scale_from_unit(t, 0, 0.05) + exp2(t) * 0.01 + log2(1 + t) * 0.01 + log10(1 + t) * 0.01 + cbrt(t) * 0.01 + sinh(t) * 0.01 + cosh(t) * 0.01 + ABS(a) * 0.01 + tandg(t * 40) * 0.01;\n  vec3 v = blend(0.25, vec3(b, c, 0), vec3(c, b, 0x10 * 0.01));\n  trace(v);\n  return v * (HALF_PI / half_pi) + vec3(FLT_EPSILON, DEG_TO_RAD * RAD_TO_DEG - 1, FOUR_PI - 2 * M_TWO_PI);\n}'],
    ['input and globals', 'SLIDER(amount, 0..1).setDefaultValue(0.4);\nfloat pulse = 0;\nvoid update() { if (beatgrid(1, 4)) pulse = 1; pulse *= 0.8; if (beatgrid(1, 4, 2)) pulse = 0.5; }\nvec3 gen(float t) {\n  vec3 p = input(t);\n  vec3 q = input(t + 0.01);\n  p += (q - p).getNormalized() * amount * pulse * 0.2;\n  p.x += globals().mouseX * 0.1 + (globals().time - globals().prevtime) + globals().sampleRateInv;\n  return p;\n}']
  ];
  for (const [name, src] of D) {
    fresh(); send({ t: 'all', buf: base({ 162: 0.5, 161: 0.6, 163: 0.3 }) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'env', x: 0.3, y: 0.8 }); send({ t: 'play', on: 1, pos: 0 });
    send({ t: 'script', l: 0, src }); run('dialect: ' + name, 260);
    send({ t: 'p', a: 160, v: 0.8, i: 1 }); send({ t: 'p', a: 161, v: 0.35, i: 1 }); send({ t: 'p', a: 162, v: 1, i: 1 }); run('dialect: ' + name + ', sliders moved', 120);
  }
  for (const src of ['ADSR(env);\nvec3 gen(float t) { return vec3(0, 0, 0); }', 'vec3 gen(float t) { vec3 p; p.wobble(1); return p; }', 'PHASOR(x);\nvec3 gen(float t) { return vec3(x.nothing, 0, 0); }', 'SLIDER(a, 0..);\nvec3 gen(float t) { return vec3(0, 0, 0); }']) { send({ t: 'script', l: 0, src }); }
  run('dialect: scripts that must be refused', 20);
}
// 4e. the camera on chosen layers, shapes added to a layer, and the new figure scripts
{
  const code = (n) => { let o = ''; Lib.forEach((g) => g.items.forEach((it) => { if (it.name === n) o = it.code; })); return o; };
  const cam = { 10: 1, 11: 1, 12: 1, 13: 0, 14: 1, 15: 0.4, 16: 2.2, 17: 12, 18: 1, 19: 0.3, 20: 0.5, 204: 0.3, 216: 0, 205: -0.2 };
  fresh(); send({ t: 'all', buf: base(cam) }); send({ t: 'cam', src: code('Fly around') });
  send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 }); send({ t: 'tab', l: 1, buf: table('Octahedron', 256), n: 256 });
  run('camera on two layers', 300); send({ t: 'p', a: 12, v: 0, i: 1 }); run('camera off on layer 2', 80); send({ t: 'p', a: 10, v: 0, i: 1 }); run('camera off', 80);
  send({ t: 'p', a: 10, v: 1, i: 1 }); send({ t: 'p', a: 20, v: -1.5, i: 1 }); send({ t: 'p', a: 17, v: -40, i: 1 }); run('camera reversed and banked', 160);
  send({ t: 'script', l: 0, src: code('Skyscraper sphere') }); run('skyscraper sphere with blocks, under the camera', 300);
  send({ t: 'xshape', l: 0, k: 0, buf: table('Octahedron', 1024), n: 1024 }); send({ t: 'xshape', l: 0, k: 1, buf: table('Cone', 1024), n: 1024 }); send({ t: 'xshape', l: 0, k: 2, buf: table('Hexagonal prism', 1024), n: 1024 });
  run('skyscraper sphere with added shapes', 300); send({ t: 'p', a: 165, v: 0.6, i: 1 }); run('shapes swapping in time', 200); send({ t: 'xshape', l: 0, k: 1, buf: new Float32Array(4), n: 0 }); run('one shape removed', 100);
  send({ t: 'cam', src: '' }); run('camera script removed', 60);
  fresh(); send({ t: 'all', buf: base({ 160: 0.6, 162: 0.3 }) });
  send({ t: 'xshape', l: 0, k: 0, buf: table('Impossible triangle', 1024), n: 1024 }); send({ t: 'xshape', l: 0, k: 1, buf: table('Impossible triangle back view', 1024), n: 1024 });
  send({ t: 'script', l: 0, src: code('Impossible spin') }); send({ t: 'play', on: 1, pos: 0 }); run('impossible spin', 600);
  fresh(); send({ t: 'all', buf: base({ 162: 0.8, 163: 0.5, 164: 0.4, 165: 0.5, 166: 0.6, 168: 0.3, 169: 0.4, 170: 0.6, 171: 0.2 }) }); send({ t: 'play', on: 1, pos: 0 });
  send({ t: 'script', l: 0, src: code('Dancing stick man') }); run('dancing stick man, moves mixed', 600);
}
// 4f. the Zoom effect: copies fly in along a snake path, alone and with Spin and Duplicate after it
fresh(); send({ t: 'all', buf: base({ 120: 23, 122: 0.8, 123: 0.5, 124: 0.6, 189: 0.4, 125: 3, 127: 0.6, 128: 0.66, 1: 132 }) }); send({ t: 'tab', l: 0, buf: table('Heart', 256), n: 256 });
run('zoom effect with spin', 500); send({ t: 'p', a: 122, v: 0.2, i: 1 }); run('zoom effect reversed', 200); send({ t: 'p', a: 130, v: 1, i: 1 }); run('zoom with duplicate', 200);
// 4g. external input (Vecta Vortex): auto switches layer 3 to draw L as X and R as Y while a signal arrives, then lets go
fresh(); send({ t: 'all', buf: base({ 21: 1, 22: 3, 216: 0, 316: 1 }) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'tab', l: 2, buf: table('Circle', 256), n: 256 });
run('input auto, nothing arriving', 60); setSig(0.6, 220, 330); run('input auto, Lissajous arriving on layer 3', 200); setSig(0, 0, 0); run('input auto, signal stopped and held', 300);
send({ t: 'p', a: 21, v: 2, i: 1 }); send({ t: 'p', a: 22, v: 1, i: 1 }); setSig(0.4, 110, 165); run('input always on layer 1', 120); send({ t: 'p', a: 21, v: 0, i: 1 }); run('input off', 60); setSig(0, 0, 0);
// mono input (left = right): drawn as a figure, Y a quarter cycle later
send({ t: 'p', a: 21, v: 1, i: 1 }); send({ t: 'p', a: 22, v: 1, i: 1 }); setSig(0.5, 110, 110); run('mono input becomes a figure', 600); setSig(0.5, 110, 165); run('stereo again', 300); setSig(0, 0, 0); send({ t: 'p', a: 21, v: 0, i: 1 });
// modulation: the new LFO shapes and options, envelopes, breakpoints and MIDI sources, all at once with notes
{
  const D = [{ a: 109, amt: 0.3, min: -180, max: 180 }, { a: 101, amt: -0.2, min: 1, max: 2000, log: 1 }, { a: 104, amt: 0.25, min: -1, max: 1 }, { a: 177, amt: 0.2, min: 0, max: 5, pow: 3 }];
  for (let sh = 5; sh <= 15; sh++) {
    fresh(); send({ t: 'all', buf: base({ 6: 0 }) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
    send({ t: 'lfo', i: sh % 8, on: 1, shape: sh, bi: sh % 2, inv: sh % 3 === 0 ? 1 : 0, sync: sh % 4 === 0 ? 1 : 0, reset: sh % 2, hz: 2.5 + sh, beats: 0.75, phase: sh / 20, fine: sh - 10, kt: 0.5,
      gain: 0.9, rgain: sh % 3 ? 0.4 : 0, env: sh % 2, dly: 0.02, att: 0.05, dec: 0.1, sus: 0.6, rel: 0.08, hp: sh > 12 ? 2 : 0, lp: sh % 5 ? 30 : 0, dests: D.slice(0, 1 + (sh % 4)) });
    send({ t: 'note', on: 1, n: 62, v: 0.8 }); run('mod lfo shape ' + sh, 150); send({ t: 'note', on: 1, n: 69, v: 0.5 }); run('mod lfo shape ' + sh + ' second note', 100); send({ t: 'allNotesOff' }); run('mod lfo shape ' + sh + ' released', 60);
  }
  fresh(); send({ t: 'all', buf: base({ 501: 1, 503: 3 }) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 });
  for (let k = 0; k < 6; k++) send({ t: 'lfo', i: 8 + k, on: 1, bi: k % 2, inv: k === 3 ? 1 : 0, curve: k % 3, att: 0.01 + k * 0.03, dec: 0.05 + k * 0.02, sus: k / 6, rel: 0.02 + k * 0.05, gain: 1 - k * 0.1, dests: [D[k % 4]] });
  send({ t: 'lfo', i: 14, on: 1, reset: 1, sync: 1, len: 2, loop: 1, pts: [[0, 0], [0.2, 1], [0.5, 0.3], [0.9, 0.8], [1, 0]], dests: [D[0], D[2]] });
  send({ t: 'lfo', i: 15, on: 1, len: 0.3, loop: 0, reset: 1, bi: 1, pts: [[0.1, 1], [0.6, 0]], dests: [D[1]] });
  for (let k = 0; k < 6; k++) send({ t: 'lfo', i: 16 + k, on: 1, src: k, cc: 74, smooth: k * 0.02, amp: 0.5 + k * 0.2, dc: k * 0.05 - 0.1, dests: [D[(k + 1) % 4]] });
  send({ t: 'cc', n: 74, v: 0.6 }); send({ t: 'press', v: 0.3 }); send({ t: 'p', a: 500, v: 0.7, i: 1 }); send({ t: 'p', a: 28, v: -0.5, i: 1 });
  send({ t: 'note', on: 1, n: 60, v: 0.9 }); send({ t: 'note', on: 1, n: 67, v: 0.4 }); run('mod: envelopes, breakpoints, MIDI sources under the arpeggiator', 400);
  send({ t: 'cc', n: 74, v: 0.1 }); send({ t: 'press', v: 0.9 }); run('mod: CC and pressure change', 150); send({ t: 'allNotesOff' }); run('mod: release', 120);
}
// oversampling 2x and 4x, far side dim with its filters, fast LFOs (worked in 32, 16 and 8 sample pieces)
for (const [os, lp, hp, hz] of [[1, 20000, 0, 25], [2, 300, 0, 90], [1, 50, 40, 220], [2, 20000, 120, 480]]) {
  fresh(); send({ t: 'all', buf: base({ 536: os, 535: 0.8, 537: lp, 538: hp, 104: 0.3, 105: 0.2, 110: 1.2 }) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 });
  send({ t: 'lfo', i: 2, on: 1, shape: 0, hz, dests: [{ a: 109, amt: 0.2, min: -180, max: 180 }, { a: 104, amt: 0.1, min: -1, max: 1 }] });
  run('oversampling ' + os + ', dim filters ' + lp + '/' + hp + ', LFO ' + hz + ' Hz', 200);
}
// stage 3: voice (glide, legato, velocity, curves, tune, octave, harmonic, master rate, tempo lock), output chain, depth darkness, 24 sliders
fresh(); send({ t: 'all', buf: base({ 6: 1, 513: 0.08, 515: 23, 516: 1, 517: 3, 519: 0.7, 520: 1, 521: 0.8 }) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
send({ t: 'note', on: 1, n: 60, v: 0.4 }); run('glide: first note, soft', 120); send({ t: 'note', on: 1, n: 72, v: 0.9 }); run('glide up, legato over held key', 200);
send({ t: 'note', on: 0, n: 60 }); send({ t: 'note', on: 0, n: 72 }); run('glide release, log curve', 120);
fresh(); send({ t: 'all', buf: base({ 6: 1, 513: 0.2, 514: 1, 518: 1, 520: 2, 516: -2 }) }); send({ t: 'tab', l: 0, buf: table('Heart', 256), n: 256 });
send({ t: 'note', on: 1, n: 48, v: 1 }); run('legato-only glide: jump on first key', 100); send({ t: 'note', on: 1, n: 55, v: 0.5 }); run('legato: envelope keeps running, glides', 200);
send({ t: 'note', on: 0, n: 48 }); send({ t: 'note', on: 0, n: 55 }); run('exp curve release', 100); send({ t: 'note', on: 1, n: 67, v: 1 }); run('new key after release jumps', 100);
fresh(); send({ t: 'all', buf: base({ 522: 1, 523: 48, 1: 132 }) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 }); run('pitch from tempo', 200);
for (let st = 0; st <= 5; st++) {
  fresh(); send({ t: 'all', buf: base({ 524: 0.3 + st * 0.1, 525: 20 + st * 100, 526: 3000 + st * 2000, 527: st, 528: st * 37 - 90, 529: st % 2, 530: 0.5 + st * 0.08, 531: st * 0.05 - 0.1, 532: 0.1 - st * 0.03, 533: 0.6 + st * 0.5, 534: st * 0.15, 535: 0.2 + st * 0.15, 104: 0.2, 105: -0.1, 110: 1.3 }) });
  send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 }); run('output chain, stereo mode ' + st, 200);
}
for (const nm of ['Spiral engine', 'Radar engine']) {
  let code = ''; Lib.forEach((c) => c.items.forEach((it) => { if (it.name === nm) code = it.code; })); const xs = {}; for (let k = 0; k < 8; k++) xs[540 + k] = [0.3, 0.7, 0.2, 1, 0.8, 0.6, 1, 1][k];
  fresh(); send({ t: 'all', buf: base(Object.assign({ 535: 0.6 }, xs)) }); send({ t: 'script', l: 0, src: code }); run(nm + ' with sliders 17 to 24 and depth darkness', 300);
}
// arpeggiator: every pattern, octaves both ways, swing, repeats, rests, steps, latch; mod wheel and pitch bend routes
for (let mode = 0; mode <= 10; mode++) {
  fresh(); send({ t: 'all', buf: base({ 1: 128, 6: 0, 501: 1, 502: mode, 503: [2, 1, 5, 3, 4, 0, 6, 7, 2, 2, 8][mode], 504: 1 + (mode % 4), 505: mode % 3, 506: 0.55, 507: mode % 2 ? 0.25 : 0, 508: 0, 509: 1 + (mode % 3), 510: mode === 5 ? 0.3 : 0, 511: mode === 8 ? 5 : 0, 512: mode === 4 ? 0 : 1, 177: 0.002, 178: 0.05, 179: 0.6, 180: 0.03 }) });
  send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
  send({ t: 'note', on: 1, n: 60 }); send({ t: 'note', on: 1, n: 64 }); send({ t: 'note', on: 1, n: 67 }); if (mode > 5) send({ t: 'note', on: 1, n: 71 });
  run('arp mode ' + mode, 300); send({ t: 'note', on: 0, n: 64 }); run('arp mode ' + mode + ' one key up', 150);
  send({ t: 'note', on: 0, n: 60 }); send({ t: 'note', on: 0, n: 67 }); send({ t: 'note', on: 0, n: 71 }); run('arp mode ' + mode + ' released', 60);
}
fresh(); send({ t: 'all', buf: base({ 1: 120, 501: 1, 508: 1, 503: 2 }) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
send({ t: 'note', on: 1, n: 48 }); send({ t: 'note', on: 1, n: 55 }); send({ t: 'note', on: 0, n: 48 }); send({ t: 'note', on: 0, n: 55 }); run('arp latch holds after release', 300);
send({ t: 'note', on: 1, n: 62 }); run('arp latch: new chord replaces', 200); send({ t: 'allNotesOff' });
fresh(); send({ t: 'all', buf: base({ 75: 5, 76: 1, 77: 3, 78: 0.8, 79: 6, 80: 1, 81: 4, 82: 0.5, 500: 0.7, 28: -0.4 }) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 });
run('mod wheel and pitch bend routes, audio react off', 200);
// timeline notes through the arpeggiator: a chord on layer 1 and a note on layer 2, several patterns
for (const [mode, rate, oct] of [[0, 2, 1], [2, 5, 2], [6, 3, 1], [5, 2, 3]]) {
  fresh(); send({ t: 'all', buf: base({ 501: 1, 502: mode, 503: rate, 504: oct, 506: 0.6, 512: 1, 177: 0.002, 178: 0.05, 179: 0.6, 180: 0.03, 297: 1 }) });
  send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'tab', l: 1, buf: table('Heart', 256), n: 256 });
  send({ t: 'song', bars: 16, loopOn: true, loopA: 0, loopB: 1, lanes: [], notes: [[0, 2, 60, 0.5, 1.5, 64, 1, 2, 67], [2, 2, 55], [], []] }); send({ t: 'play', on: 1, pos: 0 });
  run('timeline notes through the arpeggiator, mode ' + mode, 500);
}
// arpeggiator on some layers only: layer 2 skips it (keys held, then timeline notes)
{
  fresh(); send({ t: 'all', buf: base({ 501: 1, 502: 2, 503: 2, 504: 2, 506: 0.6, 588: 1, 6: 1, 197: 1, 297: 1, 177: 0.002, 178: 0.05, 179: 0.6, 180: 0.03, 277: 0.002, 278: 0.05, 279: 0.6, 280: 0.03 }) });
  send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'tab', l: 1, buf: table('Heart', 256), n: 256 });
  send({ t: 'note', on: 1, n: 60 }); send({ t: 'note', on: 1, n: 64 }); send({ t: 'note', on: 1, n: 67 }); run('arp on layer 1 only, keys held', 300); send({ t: 'allNotesOff' });
  send({ t: 'song', bars: 16, loopOn: true, loopA: 0, loopB: 1, lanes: [], notes: [[0, 2, 60, 0, 2, 64, 0, 2, 67], [0, 1, 48, 2, 2, 55], [], []] }); send({ t: 'play', on: 1, pos: 0 });
  run('arp on layer 1 only, timeline notes', 400);
}
// copies keep the level: Duplicate (each layout), against Copies sound as drawn
for (const [p1, p2, p3, keep] of [[0.2, 0.1, 0.8, 0], [0.5, 0.4, 0.6, 0], [0.3, 0.8, 0.7, 0], [0.3, 0.1, 0.8, 1]]) {
  fresh(); send({ t: 'all', buf: base({ 586: keep, 120: 1, 121: 1, 122: p1, 123: p2, 124: p3, 110: 0.9, 111: 0.9, 112: 0.9 }) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
  run('copies ' + (keep ? 'as drawn' : 'keep level') + ' ' + p1 + '/' + p2, 200);
}
// Sound: shapes, input, or both
for (const [mon, lvl, slv] of [[1, 1, 1], [2, 0.6, 1], [2, 3.5, 0.25], [0, 1, 0.4]]) {
  fresh(); send({ t: 'all', buf: base({ 539: mon, 584: lvl, 585: slv, 21: 0, 572: 2, 573: 0.5, 67: 1, 68: 0.15, 99: 0.15, 69: 200, 70: 2500 }) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
  setSig(0.5, 220, 330); run('sound ' + mon + ' input level ' + lvl, 200); setSig(0, 0, 0); run('sound ' + mon + ' silence', 60);
}
// React on each layer (Audio react itself off), with Input in Auto: the sound must move the shapes and not replace layer 1
{
  fresh(); send({ t: 'all', buf: base({ 21: 1, 22: 1, 67: 1.5, 68: 0.12, 99: 0.15, 69: 200, 70: 2500, 197: 1, 297: 1, 397: 1, 572: 1, 573: 0.8, 574: 0, 575: 2, 576: 1.2, 577: 1, 578: 3, 579: 0.7, 580: 2, 581: 4, 582: 1.5, 583: 3 }) });
  for (let l = 0; l < 4; l++) send({ t: 'tab', l, buf: table(['Cube', 'Star', 'Heart', 'Circle'][l], 256), n: 256 });
  setSig(0.6, 80, 80); run('layer React: low tone, mono input in Auto', 300); setSig(0.5, 3000, 3100); run('layer React: high tone', 200);
  send({ t: 'p', a: 574, v: 4, i: 1 }); setSig(0.5, 600, 600); run('layer React: brightens', 200); setSig(0, 0, 0); run('layer React: silence', 150);
}
// audio react: band envelopes pulse layer 1 and drive rotation, position, level and effect settings; XY shape input with depth
{
  const R = { 66: 1, 67: 1.5, 68: 0.12, 99: 0.15, 69: 200, 70: 2500, 71: 1, 72: 1, 73: 0.8,
    75: 1, 76: 1, 77: 2, 78: 0.7, 79: 2, 80: 2, 81: 5, 82: -0.5, 83: 3, 84: 1, 85: 7, 86: -0.4, 87: 4, 88: 1, 89: 8, 90: 0.6, 91: 3, 92: 2, 93: 0, 94: 0.5, 95: 4, 96: 3, 97: 11, 98: 0.9 };
  fresh(); send({ t: 'all', buf: base(Object.assign({ 120: 3, 121: 1, 122: 0.6, 123: 0.5, 124: 0.4 }, R)) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 });
  send({ t: 'tab', l: 1, buf: table('Star', 256), n: 256 });
  setSig(0.6, 80, 80); run('audio react, low tone', 300); setSig(0.5, 3000, 3100); run('audio react, high tone', 300); setSig(0.4, 600, 900); run('audio react, mid', 300); setSig(0, 0, 0); run('audio react, silence', 200);
  send({ t: 'p', a: 21, v: 3, i: 1 }); send({ t: 'p', a: 22, v: 1, i: 1 }); send({ t: 'p', a: 74, v: 1.5, i: 1 }); send({ t: 'p', a: 107, v: 40, i: 1 });
  setSig(0.5, 220, 330); run('input XY shape with depth', 300); setSig(0, 0, 0); send({ t: 'p', a: 21, v: 0, i: 1 }); send({ t: 'p', a: 66, v: 0, i: 1 });
}
// 4i. Duplicate layouts and Z motion, the new Grid position moves, Explode, Cinematic and Polar warp
{
  const fx = (slot, type, p1, p2, p3, p4, extra) => { const b = 100, o = b + 20 + slot * 5, q = { [o]: type, [o + 1]: 1, [o + 2]: p1, [o + 3]: p2, [o + 4]: p3, [b + 89 + slot]: p4 }; return Object.assign(q, extra || {}); };
  [[1 / 15, 0, 0.7, 0], [3 / 15, 0, 0.7, 0.2], [2 / 15, 0, 0.5, 0.3], [7 / 15, 0, 0.8, 0.4], [8 / 15, 0, 0.6, 0.55], [1, 0, 0.9, 0.7], [9 / 15, 0, 0.7, 0.8], [5 / 15, 0.2, 0.7, 0.95],
   [6 / 15, 0.4, 0.5, 0.2], [11 / 15, 0.6, 0.5, 0.45], [4 / 15, 0.75, 0.6, 0.3], [4 / 15, 0.9, 0.55, 0], [3 / 15, 0.9, 0.7, 0.6]].forEach((d) => {
    fresh(); send({ t: 'all', buf: base(fx(0, 1, d[0], d[1], d[2], d[3], { 1: 126, 107: 20, 108: 30 })) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 });
    send({ t: 'play', on: 1, pos: 0 }); run('duplicate ' + d.map((v) => v.toFixed(3)).join(' '), 220);
  });
  for (let m = 3; m < 8; m++) {
    fresh(); send({ t: 'all', buf: base(fx(0, 24, (m + 0.5) / 8, 0.2, m === 6 ? 0.3 : 0.5, 0.1, { 1: 150 })) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
    if (m === 7) send({ t: 'grid', l: 0, s: 0, sq: [27] });
    run('grid position move ' + m, 400);
  }
  [[0.1, 0.6, 0.55, 0], [0.3, 0.8, 0.5, 0.5], [0.6, 1, 0.45, 0.2], [0.9, 0.5, 0.5, 1], [0.6, 0.6, 0, 0.3]].forEach((d) => {
    fresh(); send({ t: 'all', buf: base(fx(0, 28, d[0], d[1], d[2], d[3], { 1: 160 })) }); send({ t: 'tab', l: 0, buf: table('Icosahedron', 512), n: 512 });
    run('explode ' + d.join(' '), 500);
  });
  for (let m = 0; m < 12; m++) {
    fresh(); send({ t: 'all', buf: base(fx(0, 29, (m + 0.5) / 12, 0.5, 0.8, 0.3, { 1: 150 })) }); send({ t: 'tab', l: 0, buf: table('Heart', 512), n: 512 });
    run('cinematic ' + m, 450);
  }
  for (let m = 0; m < 3; m++) {
    fresh(); send({ t: 'all', buf: base(fx(0, 30, 0.8, (m + 0.5) / 3, 0.7, 0.8, { 1: 120 })) }); send({ t: 'tab', l: 0, buf: table('Square', 256), n: 256 });
    run('polar warp ' + m, 300);
  }
}
// 4h. Grid position (typed squares, random, knight's moves), Spin zoom, loop counts, and the new Z and axis options
{
  const fx = (slot, type, p1, p2, p3, p4, extra) => { const b = 100, o = b + 20 + slot * 5, q = { [o]: type, [o + 1]: 1, [o + 2]: p1, [o + 3]: p2, [o + 4]: p3, [b + 89 + slot]: p4 }; return Object.assign(q, extra || {}); };
  fresh(); send({ t: 'all', buf: base(fx(0, 24, 0, 0.2, 0.5, 0.1, { 1: 140 })) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
  send({ t: 'grid', l: 0, s: 0, sq: [24, 60, 7, 0] }); run('grid position, typed squares A4 E8 H1 A1', 400);
  send({ t: 'p', a: 30, v: 1, i: 1 }); run('grid position, one loop then rests', 500);
  send({ t: 'p', a: 30, v: 0, i: 1 }); send({ t: 'p', a: 122, v: 0.5, i: 1 }); run('grid position, random squares', 300);
  send({ t: 'p', a: 122, v: 0.9, i: 1 }); send({ t: 'p', a: 124, v: 0, i: 1 }); run('grid position, knight moves, jumping', 300);
  send({ t: 'play', on: 1, pos: 0 }); send({ t: 'p', a: 30, v: 3, i: 1 }); run('grid position, knight, 4 loops while playing', 300);
  fresh(); send({ t: 'all', buf: base(fx(0, 25, 0.8, 0.5, 0.8, 0.9, Object.assign({ 1: 128 }, fx(1, 4, 0.3, 0.3, 0.4, 0.9)))) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 });
  run('spin zoom about Z, wobble in depth', 300); send({ t: 'p', a: 189, v: 0.1, i: 1 }); run('spin zoom about X', 200);
  fresh(); send({ t: 'all', buf: base(Object.assign(fx(0, 3, 0.9, 0.5, 0.5, 0.5), fx(1, 12, 0.5, 0.8, 0.1, 0.5), fx(2, 9, 0.7, 0.9, 0.5, 0.5), fx(3, 21, 0.5, 0.5, 0.8, 0.5), { 30: 2, 31: 1 })) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
  run('spin 2 loops, orbit in depth 1 loop, bend in Z, shear in Z', 700);
  send({ t: 'p', a: 30, v: 0, i: 1 }); run('spin loops for ever again', 120);
}
// 4i. layer masks (effect and script) and the audio track
{
  const code = (n) => { let o = ''; Lib.forEach((g) => g.items.forEach((it) => { if (it.name === n) o = it.code; })); return o; };
  const M = { 100: 0.8, 101: 110, 103: 256, 200: 0.8, 201: 110, 203: 256, 216: 0, 300: 0.7, 316: 0, 301: 55, 303: 256 };
  fresh(); send({ t: 'all', buf: base(Object.assign({}, M, { 220: 26, 221: 1, 222: 0, 223: 0, 224: 0, 289: 1 })) });
  send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'tab', l: 1, buf: table('Heart', 256), n: 256 }); send({ t: 'tab', l: 2, buf: table('Spiral', 256), n: 256 });
  run('mask effect: heart masks the layer below', 300); send({ t: 'p', a: 222, v: 1, i: 1 }); run('mask effect: keep outside', 150);
  send({ t: 'p', a: 224, v: 1, i: 1 }); run('mask effect: onto the edge', 150); send({ t: 'p', a: 222, v: 1, i: 1 }); send({ t: 'p', a: 289, v: 0, i: 1 }); send({ t: 'p', a: 222, v: 0.5, i: 1 }); run('mask effect: hidden mask, layer 3 target', 150);
  send({ t: 'p', a: 222, v: 1, i: 1 }); run('mask effect: every other layer', 150);
  fresh(); send({ t: 'all', buf: base(Object.assign({}, M, { 1: 132, 260: 0, 261: 0, 262: 0, 263: 1, 264: 0.3, 265: 0.6, 266: 0.4 })) });
  send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'play', on: 1, pos: 0 });
  send({ t: 'script', l: 1, src: code('Iris mask') }); run('iris mask script on the beat', 400);
  send({ t: 'script', l: 1, src: code('Spotlight mask') }); run('spotlight mask script', 300);
  send({ t: 'script', l: 1, src: code('Window mask') }); run('window mask script', 200);
  send({ t: 'script', l: 1, src: code('Object mask') }); send({ t: 'tab', l: 1, buf: table('Heart', 256), n: 256 }); run('object mask script', 200);
  // Global > Masks: a small circle on layer 3 cuts layers 1 and 2, then layer 4 also cuts layer 3, then routing switched mid-run
  fresh(); send({ t: 'all', buf: base(Object.assign({}, M, { 216: 0, 300: 0.8, 301: 165, 316: 0, 310: 0.4, 311: 0.4, 312: 0.4, 400: 0.7, 401: 82.5, 403: 256, 416: 0, 410: 0.3, 411: 0.3, 412: 0.3, 62: 3, 63: 3 })) });
  send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'tab', l: 1, buf: table('Spiral', 256), n: 256 }); send({ t: 'tab', l: 2, buf: table('Circle', 256), n: 256 }); send({ t: 'tab', l: 3, buf: table('Heart', 256), n: 256 });
  run('mask routing: layer 3 cuts layers 1 and 2', 300); send({ t: 'p', a: 64, v: 4, i: 1 }); run('mask routing: layer 4 also cuts layer 3', 200);
  send({ t: 'p', a: 62, v: 4, i: 1 }); send({ t: 'p', a: 63, v: 0, i: 1 }); run('mask routing: switched to layer 4 cuts 1 and 3', 200);
  send({ t: 'p', a: 62, v: 1, i: 1 }); run('mask routing: a layer cannot cut itself', 100);
  // library mask scripts that cut a chosen set of layers (mask target 8 + bits) in every outline shape
  fresh(); send({ t: 'all', buf: base(Object.assign({}, M, { 1: 120, 400: 0.7, 401: 82.5, 403: 256, 416: 0, 360: 1, 361: 1, 362: 0, 363: 0, 364: 0, 365: 0, 366: 1, 367: 0.5, 368: 0.33, 369: 0.5, 370: 0.5, 371: 0, 372: 30 / 360 })) });
  send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'tab', l: 1, buf: table('Spiral', 256), n: 256 }); send({ t: 'tab', l: 3, buf: table('Heart', 256), n: 256 });
  send({ t: 'xshape', l: 2, k: 0, buf: table('Heart', 64), n: 64 }); send({ t: 'script', l: 2, src: code('Porthole') });
  for (let f = 0; f <= 7; f++) { send({ t: 'p', a: 371, v: f / 7, i: 1 }); run('Porthole script, outline ' + f + ', cuts layers 1 and 2', 60); }
  send({ t: 'p', a: 361, v: 0, i: 1 }); send({ t: 'p', a: 363, v: 1, i: 1 }); run('Porthole script: switched to cut layers 1 and 4', 80);
  send({ t: 'script', l: 2, src: code('Moon window') }); send({ t: 'p', a: 370, v: 6 / 7, i: 1 }); run('Moon window script, heart outline', 100);
  send({ t: 'script', l: 2, src: code('Lens over the city') }); send({ t: 'p', a: 371, v: 5 / 7, i: 1 }); run('Lens over the city script, star outline', 100);
  // Fly-through: the effect on a star and a torus mesh, then the four library scripts
  fresh(); send({ t: 'all', buf: base({ 120: 27, 121: 1, 122: 0.75, 123: 0.5, 124: 0.7, 189: 0.6, 220: 27, 221: 1, 222: 0.3, 223: 0.9, 224: 0.2, 289: 0 }) });
  send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'tab', l: 1, buf: table('Torus (mesh)', 512), n: 512 }); send({ t: 'play', on: 1, pos: 0 });
  run('Fly-through effect: toward, tumbling, fading / away, no fade', 400);
  send({ t: 'p', a: 124, v: 0.1, i: 1 }); send({ t: 'p', a: 189, v: 1, i: 1 }); run('Fly-through effect: tumble back, full fade', 200);
  fresh(); send({ t: 'all', buf: base({ 103: 2048, 203: 2048, 303: 1024 }) }); send({ t: 'play', on: 1, pos: 0 });
  send({ t: 'tab', l: 0, buf: table('Torus (mesh)', 512), n: 512 }); send({ t: 'script', l: 0, src: code('Fly-through') }); send({ t: 'script', l: 1, src: code('Coil fly-through') });
  send({ t: 'script', l: 2, src: code('Forming spirals') }); send({ t: 'script', l: 3, src: code('Coil spiral') });
  run('Fly-through scripts: any object, coils, forming spirals, coil spiral', 500);
  // drums: pitch envelope (drop and rise) on piano-roll notes, the noise cloud and snare burst scripts, then the bend wheel
  const DR = { 177: 0.001, 178: 0.3, 179: 0, 180: 0.3, 198: 24, 199: 0.06, 277: 0.001, 278: 0.2, 279: 0, 280: 0.2, 298: -12, 299: 0.1, 301: 8, 303: 2048, 318: 0, 377: 0.001, 378: 0.15, 379: 0, 380: 0.1, 401: 185, 477: 0.001, 478: 0.12, 479: 0, 480: 0.1, 498: 7, 499: 0.03 };
  fresh(); send({ t: 'all', buf: base(Object.assign({}, M, DR)) });
  send({ t: 'script', l: 0, src: code('Kick bloom') }); send({ t: 'script', l: 1, src: code('Tom drum') }); send({ t: 'script', l: 2, src: code('Noise cloud') }); send({ t: 'script', l: 3, src: code('Snare burst') });
  send({ t: 'song', bars: 16, loopOn: true, loopA: 0, loopB: 1, lanes: [], notes: [[0, 0.5, 48, 2, 0.5, 51], [0.5, 0.25, 60, 2.5, 0.25, 55], [1, 0.25, 60, 3, 0.25, 60], [1, 0.25, 60, 3, 0.25, 62]] }); send({ t: 'play', on: 1, pos: 0 });
  run('drums: kick drop, tom rise, noise cloud, snare burst on piano-roll notes', 900);
  send({ t: 'p', a: 29, v: 12, i: 1 }); send({ t: 'p', a: 28, v: 0.5, i: 0 }); run('drums: pitch-bend wheel up half of 12 semitones', 400);
  fresh(); send({ t: 'all', buf: base(Object.assign({}, M, { 6: 1, 177: 0.001, 178: 0.4, 179: 0, 180: 0.2, 198: 30, 199: 0.3 })) }); send({ t: 'script', l: 0, src: code('Sub orbit') });
  send({ t: 'note', on: 1, n: 50 }); run('keyboard note: laser drop', 200); send({ t: 'note', on: 0, n: 50 }); send({ t: 'note', on: 1, n: 43 }); run('keyboard note: retrigger lower', 300);
  send({ t: 'script', l: 0, src: code('Kick seed') }); run('drum shapes: kick seed', 100); for (const n of ['Thump flower', 'Rim tick', 'Clap shards']) { send({ t: 'script', l: 0, src: code(n) }); send({ t: 'note', on: 1, n: 48 }); run('drum shapes: ' + n, 120); }
  // the audio track: 4 seconds at 12 kHz, a rising tone left and a falling one right, looped over bars 1 to 2
  const n = 48000, tl = new Float32Array(n), tr = new Float32Array(n);
  for (let i = 0; i < n; i++) { tl[i] = Math.fround(0.5 * Math.sin(2 * Math.PI * (100 + i / 400) * i / 12000)); tr[i] = Math.fround(0.5 * Math.cos(2 * Math.PI * (300 - i / 400) * i / 12000)); }
  fresh(); send({ t: 'all', buf: base(Object.assign({}, M, { 1: 120, 23: 0.7, 24: 0, 25: 2, 26: 0, 27: 1 })) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 });
  send({ t: 'trackBegin', n, sr: 12000 });
  for (let off = 0; off < n; off += 6000) { const k = Math.min(6000, n - off), b = new Float32Array(2 * k); b.set(tl.subarray(off, off + k)); b.set(tr.subarray(off, off + k), k); send({ t: 'trackPart', off, buf: b }); }
  run('audio track loaded, stopped: silent track', 60);
  send({ t: 'song', bars: 16, loopOn: true, loopA: 0, loopB: 1, lanes: [], notes: [[], [], [], []] }); send({ t: 'play', on: 1, pos: 0 }); run('audio track playing along, loop 1 bar', 900);
  send({ t: 'p', a: 24, v: 1, i: 1 }); run('audio track drawn on layer 2', 300); send({ t: 'p', a: 24, v: 2, i: 1 }); send({ t: 'p', a: 26, v: 1, i: 1 }); run('audio track both, offset a beat', 300);
  send({ t: 'trackClear' }); run('audio track removed', 60);
}
// 4c. layers switched off and on, and a faded layer as a sidechain source
fresh(); send({ t: 'all', buf: base({ 216: 0 }) }); send({ t: 'tab', l: 0, buf: table('Star', 256), n: 256 }); send({ t: 'tab', l: 1, buf: table('Circle', 256), n: 256 }); send({ t: 'script', l: 1, src: duck });
send({ t: 'script', l: 0, src: 'void frame() { fade = 0.5 + 0.4 * sin(time * 9); }\nvec3 warp(vec3 p, float u) { return p; }' });
run('both layers on', 120); send({ t: 'p', a: 197, v: 0, i: 1 }); run('layer 1 off', 40); send({ t: 'p', a: 297, v: 0, i: 1 }); run('both off', 40); send({ t: 'p', a: 197, v: 1, i: 1 }); run('layer 1 back on', 40);
// 5. LFOs (the shapes that do not use random numbers)
for (const sh of [0, 1, 2, 5, 6, 7, 8]) for (const sync of [0, 1]) {
  fresh(); send({ t: 'all', buf: base() }); send({ t: 'tab', l: 0, buf: table('Star', 512), n: 512 });
  send({ t: 'lfo', i: 0, on: 1, shape: sh, bi: sh % 2, sync, hz: 3, beats: 0.5, dests: [{ a: 109, amt: 0.3, min: -180, max: 180 }, { a: 101, amt: 0.2, min: 1, max: 2000, log: 1 }, { a: 177, amt: 0.2, min: 0, max: 5, pow: 3 }] });
  run('lfo shape ' + sh + (sync ? ' synced' : ' free'), 300);
}
// 6. mouse pad and tempo
fresh(); send({ t: 'all', buf: base() }); send({ t: 'script', l: 0, src: 'vec2 point(float t) { return vec2(globals().mouseX * cos(t), mouseY * sin(t + beat)); }' }); send({ t: 'env', x: 0.3, y: 0.8 }); send({ t: 'p', a: 1, v: 174, i: 0 }); run('mouse and tempo', 200);

// 7. the timeline in the engine: lanes with all three curves, notes, pins, loop, tempo lane, host transport
{
  const song = (extra) => Object.assign({ t: 'song', bars: 16, loopOn: false, loopA: 0, loopB: 4, lanes: [
      { a: 109, i: 0, keys: [0, -90, 0, 2, 90, 1, 4, 0, 2, 6, 45, 0] }, { a: 100, i: 0, keys: [0, 0.2, 1, 3, 0.9, 1, 8, 0.4, 1] }, { a: 120, i: 1, keys: [0, 0, 2, 2, 7, 2, 4, 3, 2] }, { a: 115, i: 2, keys: [0, 0, 2, 1, 1, 2] }],
    notes: [[0, 0.5, 60, 1, 0.5, 67, 2, 1, 72, 3.5, 0.25, 55], [0.5, 0.5, 48], [], []] }, extra || {});
  fresh(); send({ t: 'all', buf: base({ 216: 0, 177: 0.01, 180: 0.08, 122: 0.6, 123: 0.5 }) }); send({ t: 'tab', l: 0, buf: table('Cube', 512), n: 512 }); send({ t: 'tab', l: 1, buf: table('Star', 256), n: 256 });
  send({ t: 'script', l: 0, src: half }); send(song());
  send({ t: 'pins', l: 0, pins: [{ t: 1, src: half, vals: { k: 0.3 } }, { t: 2, src: '', vals: {} }, { t: 3, src: 'vec2 point(float t) { return vec2(0.5 * cos(t), 0.5 * sin(2 * t + beat)); }', vals: {} }, { t: 3.5, src: 'this does not compile', vals: {} }] });
  run('timeline stopped', 40); send({ t: 'play', on: 1, pos: 0 }); run('timeline playing 5 beats', 940);
  send({ t: 'script', l: 0, src: duck }); run('own script changed while pinned', 100);
  send({ t: 'pins', l: 0, pins: [{ t: 0, src: half, vals: { k: 0.8 } }] }); run('pins replaced while playing', 120);
  send({ t: 'play', on: 0 }); run('timeline stopped again', 80);
  send(song({ loopOn: true, loopA: 1, loopB: 2, lanes: [{ a: 1, i: 0, keys: [0, 60, 1, 8, 240, 1] }, { a: 109, i: 0, keys: [4, 0, 1, 8, 180, 1] }] })); send({ t: 'play', on: 1, pos: 0 }); run('loop with tempo lane', 900);
  send({ t: 'host', on: 1, pos: 2.25 }); run('host transport at 2.25', 60); send({ t: 'host', on: 1, pos: 6.5 }); run('host transport at 6.5', 60); send({ t: 'host', on: 0, pos: 6.5 }); run('host stopped', 60);
  send(song({ loopOn: true, loopA: 2.5, loopB: 2.75, lanes: [{ a: 109, i: 0, keys: [8, 0, 1, 12, 180, 1] }] })); send({ t: 'play', on: 1, pos: 0 }); run('quarter-bar loop', 200);
  send(song({ loopOn: true, loopA: 1, loopB: 1.5 })); send({ t: 'play', on: 1, pos: 0 }); run('half-bar loop', 200);
  send({ t: 'pins', l: 0, pins: [{ t: 0.5, e: 1.25, src: half, vals: { k: 0.6 } }, { t: 2, e: 2.5, src: '', vals: {} }] }); send(song({ loopOn: true, loopA: 0, loopB: 1 })); send({ t: 'play', on: 1, pos: 0 }); run('pins that end (back to the layer\'s own script)', 300);
  send(song({ bars: 128 })); send({ t: 'play', on: 1, pos: 500 }); run('128 bars', 100); send({ t: 'noscript', l: 0 }); send({ t: 'pins', l: 0, pins: [] }); run('pins and script removed', 60);
}
fs.writeFileSync(tmp + '/vs_cmds.txt', cmds.join('\n') + '\n');
cp.execSync(`${bin} ${tmp}/vs_out.bin ${tmp}/vs_res.txt < ${tmp}/vs_cmds.txt`, { maxBuffer: 1 << 28 });
const raw = fs.readFileSync(tmp + '/vs_out.bin'), cpp = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
let bad = 0, worst = 0, worstLabel = '', total = 0;
segs.forEach((s) => {
  let mx = 0, pk = 0;
  for (let k = 0; k < s.n; k++) { const j = out[s.start + k]; for (let i = 0; i < 128; i++) { const d = Math.abs(j[i] - cpp[(s.start + k) * 128 + i]); if (!(d <= mx)) mx = d; if (Math.abs(j[i]) > pk) pk = Math.abs(j[i]); } }
  if (process.env.PEAKS && s.label.indexOf(process.env.PEAKS) >= 0) console.log('peak', pk.toFixed(3), s.label);
  total++; if (!(mx < 2e-3)) { bad++; console.log('DIFF', s.label, 'max difference', mx.toFixed(5), 'peak', pk.toFixed(2)); }
  if (mx > worst) { worst = mx; worstLabel = s.label; }
});
const res = fs.readFileSync(tmp + '/vs_res.txt', 'utf8').trim().split('\n'), tail = res.splice(-2);
let rbad = 0; for (let i = 0; i < Math.max(res.length, results.length); i++) if (res[i] !== results[i]) { if (rbad++ < 5) console.log('RESULT', i, '| js:', results[i], '| c++:', res[i]); }
console.log(`${total} segments, ${cpp.length / 2} stereo samples compared | ${bad} differ | largest difference ${worst.toExponential(2)} (${worstLabel})`);
console.log(`${results.length} compile results | ${rbad} differ | c++ ${tail.join(' | ')}`);
process.exit(bad || rbad ? 1 : 0);
