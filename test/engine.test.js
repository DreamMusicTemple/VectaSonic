const Engine = require('../src/engine.js')();
const Shapes = require('../src/shapes.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

// interpreter
const run = (src, t) => Engine.compile(src).run(t);
ok(Math.abs(run('vec2 point(float t){ return vec2(cos(t), sin(t)); }', 0)[0] - 1) < 1e-9, 'basic point');
ok(run('float sq(float x){ return x*x; } vec2 point(float t){ float a = sq(3.0f) + 1; return vec2(a, a > 5 ? 1 : 0); }', 0).join() === '10,1', 'functions, f suffix, ternary');
ok(run('vec2 point(float t){ float s = 0; for (int i = 0; i < 10; i++) { if (i == 5) continue_ = 0; s += i; } return vec2(s, 0); }'.replace('if (i == 5) continue_ = 0;', ''), 0)[0] === 45, 'for loop');
ok(run('vec2 point(float t){ int i = 0; while (i < 7) { i += 2; } return vec2(i, -i); }', 0).join() === '8,-8', 'while, compound assign, unary minus');
ok(run('vec2 point(float t){ vec2 a = vec2(1, 2); a.x = 5; vec2 b = a * 2 + vec2(1, 1); return b; }', 0).join() === '11,5', 'vector maths and component assign');
const c = Engine.compile('slider petals(1, 8, 5);\nSLIDER_EXT(wob);\nvec2 point(float t){ return vec2(petals, wob + globals().mouseX); }');
ok(c.sliders.length === 2 && c.run(0).join() === '5,0.5', 'sliders and globals()');
c.setSlider(0, 3); c.env.mouseX = 0.25; ok(c.run(0).join() === '3,0.75', 'slider update');
let e1 = ''; try { Engine.compile('vec2 point(float t){ return vec2(foo, 1); }'); } catch (e) { e1 = e.message; }
ok(/Line 1: unknown name "foo"/.test(e1), 'error message: ' + e1);
let e2 = ''; try { Engine.compile('vec2 point(float t){ while (1) { } return vec2(0,0); }').run(0); } catch (e) { e2 = e.message; }
ok(/loop limit/.test(e2), 'endless loop is stopped');
let e3 = ''; try { Engine.compile('float x = 1;'); } catch (e) { e3 = e.message; }
ok(/point/.test(e3), 'missing point(): ' + e3);

// the OsciStudio-style dialect (a script with gen() and no point() or warp())
{
  const D = (src) => { const c = Engine.compile(src); c.env.dt = 0.1; c.frame(); return [c.run(0.3), c]; };
  let [r, c] = D('SLIDER(size, 0..2);\nSLIDER_INT(n, 3..9);\nTOGGLE(on);\nSLIDER(k).setRange(1, 5).setDefaultValue(2).setLabel("K");\nvec3 gen(float t){ return vec3(size, n, k + on); }');
  ok(r.join() === '1,3,2' && c.sliders.length === 4 && c.sliders[1].kind === 1 && c.sliders[2].kind === 2, 'SLIDER ranges, SLIDER_INT, TOGGLE and chained settings');
  c.setSlider(1, 5.8); c.setSlider(2, 0.7); ok(c.run(0).join() === '1,5,3', 'whole-number and on/off sliders snap');
  [r] = D('vec3 a(1, 2, 3);\nvec3 gen(float t){ vec3 b = {4, 5, 6}; vec3 c(2); b.rotate(90); return { a[0] + b.x, a[2] + c.y, b.length() }; }');
  ok(Math.abs(r[0] + 4) < 1e-9 && r[1] === 5 && Math.abs(r[2] - Math.sqrt(77)) < 1e-9, 'vector constructors, braces, index, methods in degrees');
  [r] = D('vec3 gen(float t){ return vec3(mod(-1.5, 1), mod1(2.25), mod(3, 0)); }'); ok(r.join() === '-0.5,0.25,0', 'mod truncates in the dialect');
  ok(run('vec2 point(float t){ return vec2(mod(-1.5, 1), 0); }', 0)[0] === 0.5, 'mod still wraps in point() scripts');
  [r] = D('vec3 gen(float t){ PhaseCut c = cut_equal(t, 4); PhaseCut d = cut_weights(t, 1, 3); return vec3(c.idx, c.t, d.idx + d.t); }'); ok(r[0] === 1 && Math.abs(r[1] - 0.2) < 1e-9 && Math.abs(r[2] - (1 + 0.2 / 3)) < 1e-9, 'phase cuts');
  [r, c] = D('PHASOR(spin);\nvec3 gen(float t){ return vec3(spin.t, spin.freq, max(1, 2, 7, 3)); }'); ok(Math.abs(r[0] - 0.1) < 1e-9 && r[2] === 7 && c.sliders[0].name === 'spin_freq', 'PHASOR advances each redraw and has a rate slider');
  [r] = D('PHASOR(p);\nvoid update(){ p.setPeriod(4); }\nvec3 gen(float t){ return vec3(p.t, (int)2.7, blend(0.25, 0, 4)); }'); ok(r[1] === 2 && r[2] === 1, 'update(), casts, blend');
  [r] = D('vec3 gen(float t){ return vec3(map(5, 0, 10, 0, 1), tri(0.25, 0.5), polygon(0, 4).x) + vec3::zero() + circle(0) * 0; }'); ok(r.join() === '0.5,0.5,1', 'map, skewed tri, polygon, circle');
  [r] = D('vec3 gen(float t){ return input(t) + vec3(0, 0, globals().mouseX); }'); ok(r.join() === '0,0,-1', 'input() and the -1 .. 1 mouse');
  let em = ''; try { Engine.compile('ADSR(e);\nvec3 gen(float t){ return vec3(0,0,0); }'); } catch (e) { em = e.message; } ok(/not available/.test(em), 'unsupported declarations explain themselves: ' + em);
  ok(run('vec2 point(float t){ float a = 1.; return vec2(a + .5, 0x10); }', 0).join() === '1.5,16', 'number forms');
}

// added shapes and the camera
{
  const e = new Engine(48000), Q = mkP(); Q[0] = 0.8; Q[1] = 120; Q[100] = 0.8; Q[101] = 110; Q[103] = 64; Q[110] = Q[111] = Q[112] = 1; Q[116] = 0; Q[11] = 1;
  e.handle({ t: 'all', buf: Q });
  const sq = new Float32Array(16); sq.set([0.5, 0.5, 0, 0, -0.5, 0.5, 0, 0, -0.5, -0.5, 0, 0, 0.5, -0.5, 0, 0]);
  e.handle({ t: 'xshape', l: 0, k: 1, buf: sq, n: 4 });
  e.handle({ t: 'script', l: 0, src: 'vec2 point(float t) { vec3 q = shape(2, t / TAU); return vec2(q.x + shapes() * 0, q.y); }' });
  const a = new Float32Array(128), b2 = new Float32Array(128); for (let k = 0; k < 40; k++) e.process(a, b2, 128);
  ok(Math.abs(e.L[0].tab[0] - 0.5) < 1e-6 && Math.abs(e.L[0].tab[1] - 0.5) < 1e-6, 'a script reads a shape added to its layer');
  const before = Array.from(e.L[0].tab.subarray(0, 8));
  e.handle({ t: 'cam', src: 'vec3 warp(vec3 p, float u) { return vec3(p.x * 2, p.y * 2, p.z); }' });
  e.handle({ t: 'p', a: 10, v: 1, i: 1 }); for (let k = 0; k < 40; k++) e.process(a, b2, 128);
  ok(Math.abs(e.L[0].tab[0] - before[0] * 2) < 1e-6, 'the camera runs last on a chosen layer');
  e.handle({ t: 'p', a: 11, v: 0, i: 1 }); for (let k = 0; k < 40; k++) e.process(a, b2, 128);
  ok(Math.abs(e.L[0].tab[0] - before[0]) < 1e-6, 'and stops when that layer is unticked');
}

// masks: layer 2's circle hides what layer 1 draws outside it, or moves it onto the circle
{
  const e = new Engine(48000), Q = mkP(); Q[0] = 1; Q[100] = 1; Q[101] = 110; Q[103] = 256; Q[200] = 1; Q[201] = 110; Q[203] = 256; Q[197] = 1; Q[116] = 0; Q[216] = 0; Q[110] = Q[111] = Q[112] = Q[210] = Q[211] = Q[212] = 1; Q[260] = 0; Q[261] = 0; Q[262] = 0; Q[263] = 1; Q[264] = (0.5 - 0.05) / 0.95; Q[265] = 0.5; Q[266] = 0.5;
  e.handle({ t: 'all', buf: Q });
  const sq = Shapes.toTable(Shapes.lib['Star'].polys, 256); e.handle({ t: 'tab', l: 0, buf: sq, n: 256 });
  let code = ''; require('../src/scripts.js').forEach((g) => g.items.forEach((it) => { if (it.name === 'Circle mask') code = it.code; }));
  e.handle({ t: 'script', l: 1, src: code });
  let last = null; e.post = (m) => { if (m.t === 'viz') last = m.buf; };
  const a = new Float32Array(128), b2 = new Float32Array(128);
  for (let k = 0; k < 400; k++) e.process(a, b2, 128);
  const VB = last.length / 14; let out = 0, hid = 0, onEdge = 0, inn = 0, shown = 0;
  for (let i = 0; i < VB; i++) { const x = last[i], y = last[i + VB], bl = last[i + 2 * VB], r = Math.hypot(x, y); if (r > 0.53) out++; if (bl >= 1) { hid++; if (Math.abs(r - 0.5) < 0.03) onEdge++; } else if (r < 0.47) { inn++; shown++; } }
  ok(out === 0 && hid > 100 && onEdge / hid > 0.95 && shown > 100, 'mask hides layer 1 outside the circle: ' + hid + ' hidden (' + onEdge + ' parked on the edge), ' + out + ' left outside, ' + shown + ' inside shown');
  // onto the edge: slider 6 (onto_edge) of the Circle mask
  e.handle({ t: 'p', a: 262, v: 1, i: 1 }); for (let k = 0; k < 400; k++) e.process(a, b2, 128);
  let far = 0; for (let i = 0; i < VB; i++) { const r = Math.hypot(last[i], last[i + VB]); if (r > 0.53) far++; }
  ok(far < VB * 0.02, 'onto the edge: almost nothing of layer 1 lies outside the circle (' + far + ' of ' + VB + ')');
}

// a library script cuts a chosen set of layers (mask target 8 + bits) in a chosen outline
{
  const e = new Engine(48000), Q = mkP(); Q[0] = 1; for (let l = 0; l < 4; l++) { const b = 100 + l * 100; Q[b] = 1; Q[b + 1] = 110; Q[b + 3] = 256; Q[b + 10] = Q[b + 11] = Q[b + 12] = 1; Q[b + 16] = 0; Q[b + 97] = l === 2 || l < 2 || l === 3 ? 1 : 0; }
  [1, 0, 0, 1, 0, 0, 1, 0.5, 0, 0.5, 0.5, 1 / 7, 0].forEach((v, i) => { Q[360 + i] = v; });
  e.handle({ t: 'all', buf: Q });
  for (const l of [0, 1, 3]) e.handle({ t: 'tab', l, buf: Shapes.toTable(Shapes.lib['Star'].polys, 256), n: 256 });
  let code = ''; require('../src/scripts.js').forEach((g) => g.items.forEach((it) => { if (it.name === 'Porthole') code = it.code; }));
  e.handle({ t: 'script', l: 2, src: code });
  const a = new Float32Array(128), b2 = new Float32Array(128); for (let k = 0; k < 200; k++) e.process(a, b2, 128);
  ok(e.tm[0] === 2 && e.tm[1] === -1 && e.tm[3] === 2, 'a Porthole script on layer 3 cuts layers 1 and 4 and leaves layer 2 whole: ' + Array.from(e.tm).join(','));
}

// drums: the pitch envelope makes a kick fall from 4x its pitch, the bend wheel shifts keyboard pitch, and Noise cloud sounds as noise
{
  const Lib = require('../src/scripts.js'); const code = (n) => { let o = ''; Lib.forEach((g) => g.items.forEach((it) => { if (it.name === n) o = it.code; })); return o; };
  const render = (script, extra, secs) => {
    const e = new Engine(48000); e.post = () => {}; const q = mkP(); q[0] = 1; q[1] = 120; q[6] = 1;
    for (let l = 0; l < 4; l++) { const b = 100 + l * 100; q[b] = 1; q[b + 1] = 110; q[b + 3] = 512; q[b + 10] = q[b + 11] = q[b + 12] = 1; q[b + 16] = l ? 1 : 0; q[b + 97] = 1; q[b + 18] = 1; q[b + 77] = 0.001; q[b + 78] = 0.3; q[b + 79] = 0; q[b + 80] = 0.3; q[b + 99] = 0.08; for (let i = 0; i < 16; i++) q[b + 60 + i] = 0.5; }
    Object.entries(extra).forEach(([k, v]) => (q[k] = v)); e.handle({ t: 'all', buf: q }); e.handle({ t: 'script', l: 0, src: code(script) });
    const a = new Float32Array(128), b2 = new Float32Array(128), L = []; for (let k = 0; k < 40; k++) e.process(a, b2, 128);
    e.handle({ t: 'note', on: 1, n: 48 }); for (let k = 0; k < secs * 48000 / 128; k++) { e.process(a, b2, 128); for (let i = 0; i < 128; i++) L.push(a[i]); } return L;
  };
  const hz = (L, t0, t1) => { let n = 0; for (let i = t0 * 48 + 1; i < t1 * 48; i++) if ((L[i - 1] < 0) !== (L[i] < 0)) n++; return n / 2 / ((t1 - t0) / 1000); };
  let L = render('Kick bloom', { 198: 24, 199: 0.06 }, 0.3); const h0 = hz(L, 0, 10), h1 = hz(L, 100, 200);
  ok(h0 > 150 && h1 > 50 && h1 < 60, 'kick pitch envelope: ' + h0.toFixed(0) + ' Hz at the hit, ' + h1.toFixed(0) + ' Hz after 100 ms (note 48 = 55 Hz)');
  L = render('Kick bloom', { 28: 1, 29: 12 }, 0.2); const hb = hz(L, 20, 120); ok(hb > 100 && hb < 120, 'pitch-bend wheel up 12 semitones: ' + hb.toFixed(0) + ' Hz');
  L = render('Noise cloud', { 101: 8, 103: 2048, 118: 0 }, 0.3); const hn = hz(L, 0, 200); ok(hn > 2000, 'Noise cloud at 8 Hz sounds as noise: ' + hn.toFixed(0) + ' crossings per second');
}

// Global > Masks: a plain circle on layer 2 (no Mask effect, no script) cuts layer 1 when Layer 1 masked by = Layer 2
{
  const e = new Engine(48000), Q = mkP(); Q[0] = 1; Q[100] = 1; Q[101] = 110; Q[103] = 256; Q[200] = 1; Q[201] = 110; Q[203] = 256; Q[197] = 1; Q[116] = 0; Q[216] = 0; Q[110] = Q[111] = Q[112] = 1; Q[210] = Q[211] = Q[212] = 0.5; Q[62] = 2;
  e.handle({ t: 'all', buf: Q });
  e.handle({ t: 'tab', l: 0, buf: Shapes.toTable(Shapes.lib['Star'].polys, 256), n: 256 }); e.handle({ t: 'tab', l: 1, buf: Shapes.toTable(Shapes.lib['Circle'].polys, 256), n: 256 });
  let last = null; e.post = (m) => { if (m.t === 'viz') last = m.buf; };
  const a = new Float32Array(128), b2 = new Float32Array(128); for (let k = 0; k < 400; k++) e.process(a, b2, 128);
  const count = () => { const VB = last.length / 14; let out = 0, shown = 0; for (let i = 0; i < VB; i++) { const r = Math.hypot(last[i], last[i + VB]); if (last[i + 2 * VB] < 1) { if (r > 0.53) out++; else shown++; } } return [out, shown]; };
  const c1 = count(); ok(c1[0] === 0 && c1[1] > 100, 'mask routing: layer 2 circle cuts layer 1 (' + c1[1] + ' shown inside, ' + c1[0] + ' outside)');
  e.handle({ t: 'p', a: 62, v: 0, i: 1 }); for (let k = 0; k < 200; k++) e.process(a, b2, 128);
  const c2 = count(); ok(c2[0] > 50, 'mask routing off: layer 1 is whole again (' + c2[0] + ' points outside the circle)');
}

// shapes
const names = Object.keys(Shapes.lib);
ok(names.length >= 50, names.length + ' shapes');
const meshN = names.filter((n) => Shapes.lib[n].kind === 'Mesh'), procN = names.filter((n) => Shapes.lib[n].kind === 'Procedural');
ok(meshN.length === 71 && procN.length === 191, meshN.length + ' mesh, ' + procN.length + ' procedural');
const tx = Shapes.textPolys('Hello, World 42!', 'Vector', 0), tx3 = Shapes.textPolys('DMT', 'Vector Slant', 0.2);
ok(tx.length > 15 && tx3.length > tx.length / 4, 'stroke text: ' + tx.length + ' strokes; extruded DMT: ' + tx3.length);
const badG = Object.keys(Shapes.lib).length; let gl = 0; 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?-:\'/+=_'.split('').forEach((ch) => { if (Shapes.textPolys(ch, 'Vector', 0).length) gl++; }); ok(gl === 47, gl + ' glyphs draw');
ok(Shapes.lib['Cube (mesh)'].verts === 8 && Shapes.lib['Cube (mesh)'].faces === 6 && Shapes.lib['Cube (mesh)'].polys.length === 12, 'cube mesh: 8 verts, 6 faces, 12 edges');
ok(Shapes.lib['Dodecahedron (mesh)'].faces === 12 && Shapes.lib['Dodecahedron (mesh)'].polys.length === 30, 'dodecahedron mesh: 12 faces, 30 edges');
ok(Shapes.lib['Icosahedron (mesh)'].faces === 20, 'icosahedron mesh: 20 faces');
console.log('largest meshes:', meshN.map((n) => [n, Shapes.lib[n].polys.length]).sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => x.join(' ')).join(', '));
let bad = 0;
names.forEach((n) => { const t = Shapes.toTable(Shapes.lib[n].polys, 512); for (let i = 0; i < t.length; i++) if (!isFinite(t[i]) || Math.abs(t[i]) > 1.01) bad++; });
ok(bad === 0, 'all shape tables finite and within range');
const circ = Shapes.toTable(Shapes.lib.Circle.polys, 64); let blanks = 0; for (let i = 0; i < 64; i++) blanks += circ[i * 4 + 3];
ok(blanks === 0, 'closed circle has no blanking');
const cube = Shapes.toTable(Shapes.lib.Cube.polys, 512); blanks = 0; for (let i = 0; i < 512; i++) blanks += cube[i * 4 + 3];
ok(blanks > 0 && blanks < 14, 'cube has ' + blanks + ' beam jumps');
ok(Shapes.parseOBJ('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\n').length === 4, 'OBJ import');
ok(Shapes.parseGcode('G90\nG0 X0 Y0\nG1 X10 Y0\nG1 X10 Y10\nG0 X0 Y0\nG1 X5 Y5\n').length === 2, 'G-code import');

// engine render
const eng = new Engine(48000);
const msgs = []; eng.post = (m) => msgs.push(m);
function mkP() { const q = new Float32Array(600); for (let l = 0; l < 4; l++) { q[179 + l * 100] = 1; q[197 + l * 100] = 1; } return q; }
const P = mkP();
P[0] = 0.8; P[1] = 120;
for (let l = 0; l < 4; l++) { const b = 100 + l * 100; P[b] = 0.8; P[b + 1] = 110 * (l + 1); P[b + 3] = 512; P[b + 10] = P[b + 11] = P[b + 12] = 1; P[b + 16] = l ? 1 : 0; }
eng.handle({ t: 'all', buf: P });
eng.handle({ t: 'tab', l: 0, buf: circ, n: 64 });
const L = new Float32Array(128), R = new Float32Array(128);
let peak = 0, nan = 0;
for (let b = 0; b < 400; b++) { eng.process(L, R, 128); for (let i = 0; i < 128; i++) { if (!isFinite(L[i]) || !isFinite(R[i])) nan++; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); } }
ok(nan === 0 && peak > 0.5 && peak <= 1, 'circle renders, peak ' + peak.toFixed(3));
ok(msgs.filter((m) => m.t === 'viz').length === 50, 'viz blocks posted: ' + msgs.filter((m) => m.t === 'viz').length);
// radius check: circle of 0.85 * level 0.8 * master 0.8
let r = Math.hypot(L[5], R[5]); ok(Math.abs(r - 0.85 * 0.64) < 0.01, 'circle radius ' + r.toFixed(3));
// effects + script: every effect type across the 8 slots of layers 0, 2, 3
for (let t = 1; t <= 16; t++) { const l = [0, 2, 3][t % 3], sl = (t - 1) % 8, o = 100 + l * 100 + 20 + sl * 5; P[o] = t; P[o + 1] = 1; P[o + 2] = 0.7; P[o + 3] = 0.6; P[o + 4] = 0.6; }
P[316] = 0; P[416] = 0;
eng.handle({ t: 'all', buf: P });
eng.handle({ t: 'tab', l: 2, buf: cube, n: 512 });
eng.handle({ t: 'input', l: 3 }); P[419] = 1;
eng.handle({ t: 'script', l: 1, src: 'slider k(1,8,3);\nvec2 point(float t){ float r = 0.6 + 0.2*sin(time); return vec2(r*cos(k*t), r*sin(2*t)); }' });
P[216] = 0; P[260] = 0.5; eng.handle({ t: 'all', buf: P });
const IL = new Float32Array(128).map((_, i) => Math.sin(i / 5)), IR = new Float32Array(128).map((_, i) => Math.cos(i / 5));
{ const e2 = new Engine(48000); e2.post = () => {}; const Q = mkP(); Q[0] = 1; Q[400] = 1; Q[410] = Q[411] = Q[412] = 1; Q[419] = 0.5; Q[116] = 1; e2.handle({ t: 'all', buf: Q }); e2.handle({ t: 'input', l: 3 }); const a = new Float32Array(128), b = new Float32Array(128); e2.process(a, b, 128, IL, IR); e2.process(a, b, 128, IL, IR); ok(Math.abs(a[7] - IL[7] * 0.5) < 1e-4 && Math.abs(b[7] - IR[7] * 0.5) < 1e-4, 'audio input: left drives X, right drives Y, with gain'); }
nan = 0; const t0 = Date.now();
for (let b = 0; b < 3750; b++) { eng.process(L, R, 128, IL, IR); for (let i = 0; i < 128; i++) if (!isFinite(L[i]) || !isFinite(R[i])) nan++; }
const ms = Date.now() - t0;
ok(nan === 0, 'all 16 effects + script + input render clean');
ok(msgs.some((m) => m.t === 'script' && m.ok && m.sliders[0].name === 'k'), 'script compiled in engine');
ok(eng.L[1].n === 512, 'script filled its table: ' + eng.L[1].n);
console.log('10 s of audio rendered in ' + ms + ' ms (' + (10000 / ms).toFixed(0) + 'x realtime)');
eng.handle({ t: 'script', l: 1, src: 'vec2 point(float t){ return vec2(' });
ok(msgs.some((m) => m.t === 'script' && !m.ok), 'bad script reports an error and keeps the old one: ' + (eng.L[1].cs ? 'kept' : 'lost'));
// pinned scripts carry their own slider values
{ const e = new Engine(48000); e.post = () => {}; const Q = mkP(); Q[0] = 1; Q[100] = 1; Q[101] = 100; Q[103] = 64; Q[110] = Q[111] = Q[112] = 1; Q[160] = 1; e.handle({ t: 'all', buf: Q });
  const src = 'slider r(0.1, 0.9, 0.3);\nvec2 point(float t) { return vec2(r * cos(t), r * sin(t)); }', a = new Float32Array(128), b = new Float32Array(128);
  const rad = () => { for (let k = 0; k < 40; k++) e.process(a, b, 128); return Math.hypot(a[5], b[5]); };
  e.handle({ t: 'script', l: 0, src, pin: 1 }); const d = rad();
  e.handle({ t: 'script', l: 0, src, pin: 1, vals: { r: 0.6 } }); const v = rad();
  e.handle({ t: 'pinvals', l: 0, vals: { r: 0.2 } }); const live = rad();
  e.handle({ t: 'script', l: 0, src }); const own = rad();
  ok(Math.abs(d - 0.3) < 0.01 && Math.abs(v - 0.6) < 0.01 && Math.abs(live - 0.2) < 0.01 && Math.abs(own - 0.9) < 0.01, 'pin sliders: default ' + d.toFixed(2) + ', own value ' + v.toFixed(2) + ', live change ' + live.toFixed(2) + '; layer script still uses layer sliders ' + own.toFixed(2)); }
// envelope, script stack, sidechain level(), Jump and effect speed
{ const mk = () => { const e = new Engine(48000); e.post = () => {}; const Q = mkP(); Q[0] = 1; Q[1] = 120; Q[100] = 1; Q[101] = 100; Q[103] = 64; Q[110] = Q[111] = Q[112] = 1; Q[200] = 1; Q[201] = 100; Q[203] = 64; Q[210] = Q[211] = Q[212] = 1; e.handle({ t: 'all', buf: Q }); return [e, Q]; };
  const circ = new Float32Array(64 * 4); for (let i = 0; i < 64; i++) { circ[i * 4] = Math.cos(i / 64 * 6.2832); circ[i * 4 + 1] = Math.sin(i / 64 * 6.2832); }
  const a = new Float32Array(128), b = new Float32Array(128);
  const run = (e, blocks) => { let pk = 0; for (let k = 0; k < blocks; k++) { e.process(a, b, 128); for (let i = 0; i < 128; i++) pk = Math.max(pk, Math.hypot(a[i], b[i])); } return pk; };
  { const [e, Q] = mk(); Q[177] = 0.5; Q[178] = 0.2; Q[179] = 0.4; Q[180] = 0.2; Q[216] = 1; e.handle({ t: 'all', buf: Q }); e.handle({ t: 'tab', l: 0, buf: circ, n: 64 });
    e.handle({ t: 'lnote', l: 0, n: 60, on: 1 }); const early = run(e, 40), top = run(e, 160); run(e, 400); const sus = run(e, 20); e.handle({ t: 'lnote', l: 0, on: 0 }); run(e, 400); const rel = run(e, 20);
    ok(early < 0.35 && top > 0.9 && Math.abs(sus - 0.4) < 0.05 && rel < 0.01, 'envelope: attack ' + early.toFixed(2) + ' → peak ' + top.toFixed(2) + ' → sustain ' + sus.toFixed(2) + ' → release ' + rel.toFixed(3)); }
  { const [e] = mk(); e.handle({ t: 'tab', l: 0, buf: circ, n: 64 });
    const half = 'slider k(0, 1, 0.5);\nvec3 warp(vec3 p, float u) { return p * k; }';
    const base = run(e, 60);
    e.handle({ t: 'stack', l: 0, mode: 'par', beats: 1, items: [{ src: half, vals: {} }, { src: half, vals: { k: 0.2 } }] }); const par = run(e, 60);
    e.handle({ t: 'stackvals', l: 0, i: 1, vals: { k: 1 } }); const live = run(e, 60);
    e.handle({ t: 'stack', l: 0, mode: 'seq', beats: 1, items: [{ src: half, vals: { k: 1 } }, { src: half, vals: { k: 0.25 } }] });
    e.beat = 0.1; run(e, 20); const s0 = run(e, 20); e.beat = 1.1; run(e, 20); const s1 = run(e, 20);
    e.handle({ t: 'stack', l: 0, mode: 'par', items: [] }); const off = run(e, 60);
    ok(Math.abs(base - 1) < 0.02 && Math.abs(par - 0.1) < 0.01 && Math.abs(live - 0.5) < 0.02 && Math.abs(s0 - 1) < 0.02 && Math.abs(s1 - 0.25) < 0.02 && Math.abs(off - 1) < 0.02,
      'script stack: alone ' + base.toFixed(2) + ', two in parallel ' + par.toFixed(2) + ', live slider ' + live.toFixed(2) + ', sequence step 1 ' + s0.toFixed(2) + ' / step 2 ' + s1.toFixed(2) + ', emptied ' + off.toFixed(2)); }
  { const [e, Q] = mk(); Q[116] = 1; Q[180] = 0.02; e.handle({ t: 'all', buf: Q }); e.handle({ t: 'tab', l: 0, buf: circ, n: 64 }); e.handle({ t: 'tab', l: 1, buf: circ, n: 64 });
    e.handle({ t: 'script', l: 1, src: 'void frame() { fade = 1 - level(1); }\nvec3 warp(vec3 p, float u) { return p; }' });
    e.handle({ t: 'lnote', l: 0, n: 60, on: 1 }); run(e, 200); const duck = run(e, 30); e.handle({ t: 'lnote', l: 0, on: 0 }); run(e, 300); const open = run(e, 30);
    ok(duck < 0.05 && open > 0.9, 'sidechain: layer 2 ducks to ' + duck.toFixed(2) + ' while layer 1 plays, returns to ' + open.toFixed(2)); }
  { const [e, Q] = mk(); Q[120] = 17; Q[121] = 1; Q[122] = 0.7; Q[123] = 0; Q[124] = 0.3; Q[189] = 3 / 11; e.handle({ t: 'all', buf: Q }); e.handle({ t: 'tab', l: 0, buf: circ, n: 64 });
    const cx = () => { let sx = 0, n = 0; for (let k = 0; k < 15; k++) { e.process(a, b, 128); for (let i = 0; i < 128; i++) { sx += a[i]; n++; } } return sx / n; };
    e.beat = 0.2; run(e, 6); const A = cx(), pA = run(e, 4); e.beat = 1.2; run(e, 6); const gap = run(e, 4); e.beat = 1.7; run(e, 6); const B = cx();
    ok(Math.abs(A) < 0.05 && pA > 0.9 && gap < 0.01 && B > 0.4, 'Jump: at home (centre ' + A.toFixed(2) + '), hidden in the gap (' + gap.toFixed(3) + '), then at the second place (centre ' + B.toFixed(2) + ')'); }
  { const [e, Q] = mk(); Q[120] = 12; Q[121] = 1; Q[122] = 1; Q[123] = 0.5; Q[181] = 1; e.handle({ t: 'all', buf: Q }); e.handle({ t: 'tab', l: 0, buf: circ, n: 64 });
    let lo = 9, hi = 0; for (let k = 0; k < 40; k++) { const pk = run(e, 10); lo = Math.min(lo, pk); hi = Math.max(hi, pk); }
    ok(lo < 1.1 && hi > 1.3, 'effect speed sweeps the effect: Orbit radius travels between ' + (lo - 1).toFixed(2) + ' and ' + (hi - 1).toFixed(2)); }
}
// LFOs
{ const e = new Engine(48000); e.post = () => {}; const Q = mkP(); Q[0] = 1; Q[1] = 120; Q[100] = 0.5; Q[101] = 100; e.handle({ t: 'all', buf: Q });
  const a = new Float32Array(128), b = new Float32Array(128), d = [{ a: 100, amt: 0.25, min: 0, max: 1 }];
  const range = (cfg, blocks) => { e.handle(Object.assign({ t: 'lfo', i: 0, on: 1, hz: 4, beats: 1, dests: d }, cfg)); let lo = 9, hi = -9; const seen = new Set(); for (let k = 0; k < (blocks || 400); k++) { e.process(a, b, 128); lo = Math.min(lo, e.P[100]); hi = Math.max(hi, e.P[100]); seen.add(e.P[100].toFixed(3)); } return [lo, hi, seen.size]; };
  const bi = range({ shape: 0, bi: 1 }), uni = range({ shape: 0, bi: 0 }), sq = range({ shape: 2, bi: 1 }), sh = range({ shape: 3, bi: 0 }), sync = range({ shape: 5, bi: 0, sync: 1 });
  let all = true; for (let sp = 0; sp < 9; sp++) { const r = range({ shape: sp, bi: 1 }, 200); if (!(r[0] >= 0.2499 && r[1] <= 0.7501 && (sp === 3 || sp === 4 || r[1] - r[0] > 0.1))) all = false; }
  e.handle({ t: 'lfo', i: 0, on: 0, dests: d }); e.process(a, b, 128);
  ok(Math.abs(bi[0] - 0.25) < 0.01 && Math.abs(bi[1] - 0.75) < 0.01 && Math.abs(uni[0] - 0.5) < 0.01 && Math.abs(uni[1] - 0.75) < 0.01 && sq[2] === 2 && sh[2] > 2 && sh[2] < 12 && Math.abs(sync[1] - 0.75) < 0.01 && all && Math.abs(e.P[100] - 0.5) < 1e-6 && Math.abs(e.Q[100] - 0.5) < 1e-6,
    'LFO: bipolar sine ' + bi[0].toFixed(2) + '..' + bi[1].toFixed(2) + ', polar ' + uni[0].toFixed(2) + '..' + uni[1].toFixed(2) + ', square has ' + sq[2] + ' levels, sample & hold ' + sh[2] + ' steps, tempo-synced ramp reaches ' + sync[1].toFixed(2) + ', all 9 shapes stay in range, off restores ' + e.P[100].toFixed(2)); }
// timeline in the engine: lanes, notes and pins play without the interface
{ const e = new Engine(48000); let rep = null; e.post = (m) => { if (m.t === 'viz') rep = m; }; const Q = mkP(); Q[0] = 1; Q[1] = 120; Q[100] = 1; Q[101] = 100; Q[103] = 64; Q[110] = Q[111] = Q[112] = 1; Q[118] = 1; Q[177] = 0.001; Q[180] = 0.01; e.handle({ t: 'all', buf: Q });
  const circ = new Float32Array(64 * 4); for (let i = 0; i < 64; i++) { circ[i * 4] = Math.cos(i / 64 * 6.2832); circ[i * 4 + 1] = Math.sin(i / 64 * 6.2832); }
  e.handle({ t: 'tab', l: 0, buf: circ, n: 64 });
  const a = new Float32Array(128), b = new Float32Array(128), run = (blocks) => { let pk = 0; for (let k = 0; k < blocks; k++) { e.process(a, b, 128); for (let i = 0; i < 128; i++) pk = Math.max(pk, Math.hypot(a[i], b[i])); } return pk; };
  e.handle({ t: 'song', bars: 16, loopOn: true, loopA: 0, loopB: 1, lanes: [{ a: 104, i: 0, keys: [0, 0, 1, 4, 0.4, 1] }], notes: [[1, 3, 72], [], [], []] });
  e.handle({ t: 'pins', l: 0, pins: [{ t: 2, src: 'vec3 warp(vec3 p, float u) { return p * 0.25; }', vals: {} }] });
  const idle = run(40); e.handle({ t: 'play', on: 1, pos: 0 });
  run(150); const silent = run(20), at1 = e.tbeat; run(170); const note = run(20), inc = e.L[0].inc * 48000; run(280); run(40); const pinned = run(20), tx = e.P[104], at3 = e.tbeat; run(400); const wrapped = e.tbeat;
  e.handle({ t: 'play', on: 0 }); run(60); const after = run(20);
  ok(Math.abs(idle - 1) < 0.02 && silent < 0.01 && at1 > 0.8 && at1 < 1 && note > 0.9 && Math.abs(inc - 200) < 1 && pinned > 0.2 && pinned < 0.75 && tx > 0.2 && wrapped < 4 && after > 0.9 && rep && rep.playing === false && typeof rep.beat === 'number',
    'engine timeline: silent before its note (' + silent.toFixed(2) + ' at beat ' + at1.toFixed(2) + '), note an octave up (' + inc.toFixed(0) + ' Hz), pin shrinks the shape at beat ' + at3.toFixed(2) + ', lane moved X to ' + tx.toFixed(2) + ', loop wrapped to beat ' + wrapped.toFixed(2) + ', reports its position'); }
// per-layer sequenced notes
{ const e = new Engine(48000); e.post = () => {}; const Q = mkP(); Q[0] = 1; Q[100] = 1; Q[101] = 100; Q[103] = 64; Q[110] = Q[111] = Q[112] = 1; Q[118] = 1; e.handle({ t: 'all', buf: Q }); e.handle({ t: 'tab', l: 0, buf: circ, n: 64 });
  const a = new Float32Array(128), b = new Float32Array(128), pk = () => { let m = 0; for (let k = 0; k < 60; k++) { e.process(a, b, 128); for (let i = 0; i < 128; i++) m = Math.max(m, Math.abs(a[i])); } return m; };
  const free = pk(); e.handle({ t: 'lnote', l: 0, on: 0 }); pk(); pk(); pk(); const gated = pk(); e.handle({ t: 'lnote', l: 0, n: 72, on: 1 }); const on = pk(), inc = e.L[0].inc; e.handle({ t: 'lseq', l: 0, on: 0 }); const back = pk();
  ok(free > 0.8 && gated < 0.01 && on > 0.8 && back > 0.8, 'sequenced layer is silent between notes and sounds during them: ' + [free, gated, on, back].map((v) => v.toFixed(3)).join(' '));
  ok(Math.abs(inc - 200 / 48000) < 1e-9, 'a note an octave up doubles the layer frequency'); }
// script library: every script compiles and runs clean, as generator or as modifier on an object
const ScriptLib = require('../src/scripts.js');
let nScripts = 0, badScripts = [];
const star = Shapes.toTable(Shapes.lib.Star.polys, 512), textTab = Shapes.toTable(Shapes.textPolys('VECTASONIC', 'Vector', 0), 1024);
ScriptLib.forEach((c) => c.items.forEach((it) => {
  nScripts++;
  const e = new Engine(48000), log = []; e.post = (m) => { if (m.t === 'script') log.push(m); };
  const Q = mkP(); Q[0] = 0.8; Q[1] = 120;
  for (let l = 0; l < 4; l++) { const b = 100 + l * 100; Q[b] = 0.7; Q[b + 1] = 60 + 20 * l; Q[b + 3] = 512; Q[b + 10] = Q[b + 11] = Q[b + 12] = 1; Q[b + 16] = it.all || l === 0 ? 0 : 1; for (let i = 0; i < 16; i++) Q[b + 60 + i] = 0.5; }
  e.handle({ t: 'all', buf: Q });
  const gen = /\b(point|gen)\s*\(/.test(it.code), needsObj = /\b(input|shape)\s*\(/.test(it.code);
  (it.all ? [0, 1, 2, 3] : [0]).forEach((l) => { if (!gen || needsObj) e.handle(it.obj === 'Text' ? { t: 'tab', l, buf: textTab, n: 1024 } : { t: 'tab', l, buf: star, n: 512 }); e.handle({ t: 'script', l, src: it.code }); });
  let bad = 0, peak = 0; const a = new Float32Array(128), b2 = new Float32Array(128);
  for (let k = 0; k < 3000; k++) { e.process(a, b2, 128); for (let i = 0; i < 128; i++) { if (!isFinite(a[i]) || !isFinite(b2[i])) bad++; peak = Math.max(peak, Math.abs(a[i]), Math.abs(b2[i])); } }
  const okc = log.filter((m) => m.ok && m.kind === (gen ? 'gen' : 'mod')).length;
  [0, 1].forEach((v) => { for (let l = 0; l < 4; l++) for (let i = 0; i < 16; i++) e.handle({ t: 'p', a: 100 + l * 100 + 60 + i, v, i: 1 }); for (let k = 0; k < 600; k++) { e.process(a, b2, 128); for (let i = 0; i < 128; i++) if (!isFinite(a[i]) || !isFinite(b2[i])) bad++; } });
  const errs2 = log.filter((m) => !m.ok);
  if (errs2.length || bad || !okc || peak < 0.01 || e.L[0].n < 2) badScripts.push(it.name + ': ' + (errs2[0] ? errs2[0].err : bad ? bad + ' bad samples' : !okc ? 'wrong kind' : 'silent (peak ' + peak.toFixed(3) + ', n ' + e.L[0].n + ')'));
}));
ok(badScripts.length === 0, nScripts + ' library scripts compile and run clean' + (badScripts.length ? '\n   ' + badScripts.join('\n   ') : ''));
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
