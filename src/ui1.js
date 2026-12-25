/* VectaSonic UI, part 1: parameter tree, state, audio host, scope renderer, timeline, MIDI.
   (ui1.js and ui2.js are concatenated into one closure by build.py.) */
(function () {
  'use strict';
  var NL = 4, VB = 1024, BARS = 16, BEATS = 64, NP = 600;
  var $ = function (s) { return document.querySelector(s); };
  function h(tag, attrs) {
    var e = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      var v = attrs[k];
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    }
    /* children may be nested lists at any depth (the user guide builds them that way) */
    var add = function (c) { if (Array.isArray(c)) c.forEach(add); else if (c != null) e.append(c); };
    for (var i = 2; i < arguments.length; i++) add(arguments[i]);
    return e;
  }
  function rc(el) { var k = []; [].slice.call(arguments, 1).forEach(function (x) { if (Array.isArray(x)) x.forEach(function (y) { if (y != null) k.push(y); }); else if (x != null) k.push(x); }); el.replaceChildren.apply(el, k); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- fixed parameter tree (addresses are stable: this is the AUParameterTree) ---------- */
  var PARAMS = {};
  function P(a, id, name, min, max, def, o) { PARAMS[a] = Object.assign({ a: a, id: id, name: name, short: name, min: min, max: max, def: def, unit: '', dec: 2 }, o || {}); }
  P(0, 'master.volume', 'Master volume', 0, 1, 0.8, { pct: 1 });
  P(1, 'tempo.bpm', 'Tempo (BPM)', 40, 240, 120, { dec: 1, short: 'Tempo' });
  P(2, 'scope.analog', 'Analog CRT', 0, 1, 0.35, { pct: 1 });
  P(3, 'scope.persistence', 'Persistence', 0, 1, 0.5, { pct: 1 });
  P(4, 'scope.glow', 'Glow', 0, 1, 0.6, { pct: 1 });
  P(5, 'scope.thickness', 'Trace thickness', 0.5, 4, 1.5, { unit: ' px', dec: 1 });
  P(6, 'keys.gate', 'Keyboard gate', 0, 1, 0, { bool: 1 });
  P(7, 'scope.gradient', 'Gradient hue', 0, 2, 0, { disc: 1, dec: 0 });
  P(8, 'scope.gradientSpread', 'Gradient spread', 0, 360, 120, { unit: '°', dec: 0 });
  P(9, 'scope.gradientDrift', 'Gradient drift', 0, 1, 0, { pct: 1 });
  /* the camera: the Fly around script, run last on each layer chosen here */
  P(10, 'camera.on', 'Camera fly-around', 0, 1, 0, { bool: 1, short: 'Camera' });
  for (var c0 = 0; c0 < 4; c0++) P(11 + c0, 'camera.layer' + (c0 + 1), 'Camera on layer ' + (c0 + 1), 0, 1, 1, { bool: 1, short: 'L' + (c0 + 1) });
  P(15, 'camera.height', 'Camera height', -1, 1, 0.3, { short: 'Height' });
  P(16, 'camera.distance', 'Camera distance', 0.5, 6, 2.5, { short: 'Distance' });
  P(17, 'camera.bank', 'Camera bank', -60, 60, 0, { short: 'Bank', unit: '°', dec: 0 });
  P(18, 'camera.axisY', 'Camera axis Y', -1, 1, 1, { short: 'Axis Y' });
  P(19, 'camera.axisX', 'Camera axis X', -1, 1, 0, { short: 'Axis X' });
  P(20, 'camera.speed', 'Camera speed', -2, 2, 0.25, { short: 'Speed', unit: ' turns/bar' });
  /* external input, for example from Vektur Vortex: left channel to X, right channel to Y */
  P(21, 'input.mode', 'Input from Vektur Vortex', 0, 3, 1, { disc: 1, dec: 0, short: 'Input' });
  P(22, 'input.layer', 'Input layer', 1, 4, 1, { disc: 1, dec: 0, short: 'Input layer' });
  /* the audio track: plays with the timeline, placed by bars at the project tempo */
  P(23, 'track.volume', 'Audio track volume', 0, 1, 0.8, { pct: 1, short: 'Track volume' });
  P(24, 'track.use', 'Audio track use', 0, 2, 0, { disc: 1, dec: 0, short: 'Track use' });
  P(25, 'track.layer', 'Audio track layer', 1, 4, 1, { disc: 1, dec: 0, short: 'Track layer' });
  P(26, 'track.offset', 'Audio track offset', -64, 64, 0, { unit: ' beats', dec: 2, short: 'Track offset' });
  P(27, 'track.on', 'Audio track on', 0, 1, 1, { bool: 1, short: 'Track on' });
  P(28, 'pitchBend', 'Pitch bend', -1, 1, 0, { dec: 2, short: 'Bend' });
  P(29, 'bendRange', 'Bend range', 0, 24, 2, { unit: ' st', dec: 0, disc: 1, short: 'Bend range' });
  /* Global > Masks: which layer cuts each layer (0 = none); the cut keeps what lies inside the masking layer's outline */
  /* Global > Audio react (66 to 98): the input's loudness, split into low, mid and high bands, moves the layers */
  P(66, 'react.on', 'Audio react', 0, 1, 0, { bool: 1, short: 'React' });
  P(67, 'react.sensitivity', 'React sensitivity', 0, 4, 1, { dec: 2, short: 'Sensitivity' });
  P(68, 'react.release', 'React release', 0.02, 1, 0.15, { unit: ' s', dec: 2, short: 'Release' });
  P(69, 'react.lowSplit', 'Low band up to', 40, 800, 200, { unit: ' Hz', log: 1, dec: 0, short: 'Low up to' });
  P(70, 'react.highSplit', 'High band from', 800, 10000, 2500, { unit: ' Hz', log: 1, dec: 0, short: 'High from' });
  P(71, 'react.pulseLayer', 'Pulse layer', 0, 5, 1, { disc: 1, dec: 0, short: 'Pulse layer' });
  P(72, 'react.pulseBand', 'Pulse band', 0, 3, 0, { disc: 1, dec: 0, short: 'Pulse band' });
  P(73, 'react.pulseAmount', 'Pulse amount', 0, 2, 0.5, { dec: 2, short: 'Pulse' });
  P(74, 'input.zGain', 'Input Z depth', 0, 2, 1, { dec: 2, short: 'Z depth' });
  P(99, 'react.glide', 'React glide', 0, 1, 0.15, { unit: ' s', dec: 2, short: 'Glide' });
  /* 500 to 512: the mod wheel and the arpeggiator */
  P(500, 'modWheel', 'Mod wheel', 0, 1, 0, { pct: 1, short: 'Mod' });
  P(501, 'arp.on', 'Arpeggiator', 0, 1, 0, { bool: 1, short: 'Arp' });
  P(502, 'arp.mode', 'Arp pattern', 0, 10, 0, { disc: 1, dec: 0, short: 'Pattern' });
  P(503, 'arp.rate', 'Arp rate', 0, 11, 2, { disc: 1, dec: 0, short: 'Rate' });
  P(504, 'arp.octaves', 'Arp octaves', 1, 4, 1, { disc: 1, dec: 0, short: 'Octaves' });
  P(505, 'arp.octaveDir', 'Arp octave direction', 0, 2, 0, { disc: 1, dec: 0, short: 'Octave way' });
  P(506, 'arp.gate', 'Arp gate', 0.05, 1, 0.6, { pct: 1, short: 'Gate' });
  P(507, 'arp.swing', 'Arp swing', 0, 0.5, 0, { pct: 1, short: 'Swing' });
  P(508, 'arp.latch', 'Arp latch', 0, 1, 0, { bool: 1, short: 'Latch' });
  P(509, 'arp.ratchet', 'Arp repeats', 1, 4, 1, { disc: 1, dec: 0, short: 'Repeats' });
  P(510, 'arp.rests', 'Arp rests', 0, 1, 0, { pct: 1, short: 'Rests' });
  P(511, 'arp.steps', 'Arp steps', 0, 16, 0, { disc: 1, dec: 0, short: 'Steps' });
  P(512, 'arp.retrigger', 'Arp retrigger', 0, 1, 1, { bool: 1, short: 'Retrigger' });
  P(513, 'voice.glide', 'Glide time', 0, 2, 0, { unit: ' s', dec: 2, short: 'Glide' });
  P(514, 'voice.glideLegato', 'Glide only when legato', 0, 1, 0, { bool: 1, short: 'Legato glide' });
  P(515, 'voice.tune', 'Tune', -100, 100, 0, { unit: ' cents', dec: 0, short: 'Tune' });
  P(516, 'voice.octave', 'Octave', -3, 3, 0, { disc: 1, dec: 0, short: 'Octave' });
  P(517, 'voice.harmonic', 'Harmonic', 1, 16, 1, { disc: 1, dec: 0, short: 'Harmonic' });
  P(518, 'voice.legato', 'Legato', 0, 1, 0, { bool: 1, short: 'Legato' });
  P(519, 'voice.velocity', 'Velocity to level', 0, 1, 0, { pct: 1, short: 'Velocity' });
  P(520, 'voice.curve', 'Envelope curve', 0, 2, 0, { disc: 1, dec: 0, short: 'Curve' });
  P(521, 'voice.masterRate', 'Master rate', 0.25, 4, 1, { log: 1, dec: 2, unit: '×', short: 'Master rate' });
  P(522, 'tempo.lock', 'Pitch from tempo', 0, 1, 0, { bool: 1, short: 'Tempo lock' });
  P(523, 'tempo.multiply', 'Tempo multiply', 0.25, 512, 32, { log: 1, dec: 2, unit: '×', short: 'Tempo ×' });
  P(524, 'out.feedback', 'Feedback', 0, 0.95, 0, { pct: 1, short: 'Feedback' });
  P(525, 'out.feedbackHP', 'Feedback high-pass', 5, 2000, 5, { unit: ' Hz', log: 1, dec: 0, short: 'FB high-pass' });
  P(526, 'out.feedbackLP', 'Feedback low-pass', 100, 20000, 20000, { unit: ' Hz', log: 1, dec: 0, short: 'FB low-pass' });
  P(527, 'out.stereo', 'Stereo mode', 0, 5, 0, { disc: 1, dec: 0, short: 'Stereo' });
  P(528, 'out.rotate', 'Output rotate', -180, 180, 0, { unit: '°', dec: 0, short: 'Rotate' });
  P(529, 'out.softClip', 'Soft clipping', 0, 1, 0, { bool: 1, short: 'Soft clip' });
  P(530, 'out.clipLevel', 'Clip level', 0.1, 1, 1, { pct: 1, short: 'Clip level' });
  P(531, 'out.dcX', 'DC offset X', -1, 1, 0, { dec: 2, short: 'DC X' });
  P(532, 'out.dcY', 'DC offset Y', -1, 1, 0, { dec: 2, short: 'DC Y' });
  P(533, 'out.gain', 'Output gain', 0.1, 4, 1, { dec: 2, unit: '×', short: 'Gain' });
  P(534, 'out.smooth', 'Smoothing', 0, 1, 0, { pct: 1, short: 'Smoothing' });
  P(535, 'scope.depthShade', 'Far side dim', 0, 1, 0, { pct: 1, short: 'Depth darkness' });
  P(539, 'out.sound', 'Sound', 0, 2, 0, { disc: 1, dec: 0, short: 'Sound' });
  P(584, 'out.inputLevel', 'Input level', 0.01, 4, 1, { pct: 1, short: 'Input level' });
  for (var al0 = 0; al0 < 4; al0++) P(587 + al0, 'layer' + (al0 + 1) + '.arpSkip', 'L' + (al0 + 1) + ' Skip arpeggiator', 0, 1, 0, { bool: 1, short: 'Skip arp', layer: al0 });
  P(586, 'out.copySound', 'Copies sound', 0, 1, 0, { disc: 1, dec: 0, short: 'Copies sound' });
  P(585, 'out.shapeLevel', 'Shape level', 0.01, 1, 1, { pct: 1, short: 'Shape level' });
  P(536, 'out.oversampling', 'Oversampling', 0, 2, 0, { disc: 1, dec: 0, short: 'Oversampling' });
  P(537, 'scope.dimLowPass', 'Far side dim low-pass', 1, 20000, 20000, { unit: ' Hz', log: 1, dec: 0, short: 'Dim low-pass' });
  P(538, 'scope.dimHighPass', 'Far side dim high-pass', 0, 2000, 0, { unit: ' Hz', dec: 0, short: 'Dim high-pass' });
  /* React on each layer (572 + layer * 3): band, amount, what it does */
  for (var rl0 = 0; rl0 < 4; rl0++) {
    P(572 + rl0 * 3, 'layer' + (rl0 + 1) + '.react.band', 'L' + (rl0 + 1) + ' React band', 0, 4, 0, { disc: 1, dec: 0, short: 'React', layer: rl0 });
    P(573 + rl0 * 3, 'layer' + (rl0 + 1) + '.react.amount', 'L' + (rl0 + 1) + ' React amount', 0, 2, 0.6, { dec: 2, short: 'React amount', layer: rl0 });
    P(574 + rl0 * 3, 'layer' + (rl0 + 1) + '.react.moves', 'L' + (rl0 + 1) + ' React moves', 0, 4, 0, { disc: 1, dec: 0, short: 'React moves', layer: rl0 });
  }
  /* script sliders 17 to 24 of each layer live at 540 + layer * 8 (the layer block has room for 16) */
  for (var xl0 = 0; xl0 < 4; xl0++) for (var xs0 = 0; xs0 < 8; xs0++) P(540 + xl0 * 8 + xs0, 'layer' + (xl0 + 1) + '.script' + (17 + xs0), 'L' + (xl0 + 1) + ' Script slider ' + (17 + xs0), 0, 1, 0.5, { short: 'Script slider ' + (17 + xs0), layer: xl0, script: 16 + xs0 });
  for (var rm0 = 0; rm0 < 6; rm0++) {
    P(75 + rm0 * 4, 'react.route' + (rm0 + 1) + '.band', 'React ' + (rm0 + 1) + ' band', 0, 6, 0, { disc: 1, dec: 0, short: 'Band' });
    P(76 + rm0 * 4, 'react.route' + (rm0 + 1) + '.layer', 'React ' + (rm0 + 1) + ' layer', 1, 4, 1, { disc: 1, dec: 0, short: 'Layer' });
    P(77 + rm0 * 4, 'react.route' + (rm0 + 1) + '.target', 'React ' + (rm0 + 1) + ' target', 0, 39, 2, { disc: 1, dec: 0, short: 'Target' });
    P(78 + rm0 * 4, 'react.route' + (rm0 + 1) + '.amount', 'React ' + (rm0 + 1) + ' amount', -1, 1, 0.5, { dec: 2, short: 'Amount' });
  }
  for (var mk0 = 0; mk0 < 4; mk0++) P(62 + mk0, 'mask.layer' + (mk0 + 1), 'Layer ' + (mk0 + 1) + ' masked by', 0, 4, 0, { disc: 1, dec: 0, short: 'L' + (mk0 + 1) + ' masked by' });
  /* how many times each effect slot's motion runs before it rests: 0 = for ever, then 1, 2, 4, 8, 16 or 32 loops */
  var LOOPS = ['For ever', '1 loop', '2 loops', '4 loops', '8 loops', '16 loops', '32 loops'];
  for (var lp0 = 0; lp0 < 4; lp0++) for (var sp0 = 0; sp0 < 8; sp0++) P(30 + lp0 * 8 + sp0, 'layer' + (lp0 + 1) + '.fx' + (sp0 + 1) + '.loops', 'L' + (lp0 + 1) + ' FX' + (sp0 + 1) + ' loops', 0, 6, 0, { disc: 1, dec: 0, short: 'Loops', layer: lp0, fxslot: sp0 });
  var FREQ = [110, 165, 55, 82.5];
  for (var l0 = 0; l0 < NL; l0++) (function (l) {
    var b = 100 + l * 100, pre = 'L' + (l + 1) + ' ', id = 'layer' + (l + 1) + '.';
    function LP(o, key, name, min, max, def, opt) { P(b + o, id + key, pre + name, min, max, def, Object.assign({ short: name, layer: l }, opt || {})); }
    LP(0, 'level', 'Level', 0, 1, 0.8, { pct: 1 });
    LP(1, 'frequency', 'Frequency', 1, 2000, FREQ[l], { unit: ' Hz', log: 1, dec: 1 });
    LP(2, 'phase', 'Phase', 0, 360, 0, { unit: '°', dec: 0 });
    LP(3, 'points', 'Points', 16, 4096, 512, { log: 1, dec: 0, disc: 1 });
    ['X', 'Y', 'Z'].forEach(function (ax, i) {
      LP(4 + i, 'translate' + ax, 'Translate ' + ax, -1, 1, 0, { short: ax });
      LP(7 + i, 'rotate' + ax, 'Rotate ' + ax, -180, 180, 0, { short: 'R' + ax, unit: '°', dec: 0 });
      LP(10 + i, 'scale' + ax, 'Scale ' + ax, 0, 2, 1, { short: 'S' + ax });
    });
    LP(13, 'hue', 'Hue', 0, 360, [140, 190, 45, 300][l], { unit: '°', dec: 0 });
    LP(14, 'brightness', 'Brightness', 0, 1, 1, { pct: 1 });
    LP(15, 'blanking', 'Blanking', 0, 1, 1, { bool: 1 });
    LP(16, 'mute', 'Mute', 0, 1, l ? 1 : 0, { bool: 1 });
    LP(17, 'solo', 'Solo', 0, 1, 0, { bool: 1 });
    LP(18, 'keytrack', 'Follow keyboard', 0, 1, 1, { bool: 1 });
    LP(19, 'inputGain', 'Input gain', 0, 4, 1, {});
    LP(76, 'inputSwap', 'Swap inputs', 0, 1, 0, { bool: 1 });
    LP(97, 'on', 'On', 0, 1, 1, { bool: 1 });
    LP(77, 'env.attack', 'Attack', 0, 5, 0.005, { unit: ' s', dec: 3, pow: 3 });
    LP(78, 'env.decay', 'Decay', 0, 5, 0.2, { unit: ' s', dec: 3, pow: 3 });
    LP(79, 'env.sustain', 'Sustain', 0, 1, 1, { pct: 1 });
    LP(80, 'env.release', 'Release', 0, 8, 0.05, { unit: ' s', dec: 3, pow: 3 });
    LP(98, 'pitch.drop', 'Pitch drop', -48, 48, 0, { unit: ' st', dec: 1, short: 'Drop' });
    LP(99, 'pitch.time', 'Pitch time', 0.001, 2, 0.08, { unit: ' s', dec: 3, pow: 3, short: 'P time' });
    for (var s = 0; s < 8; s++) {
      var o = 20 + s * 5, fid = 'fx' + (s + 1) + '.';
      LP(o, fid + 'type', 'FX' + (s + 1) + ' type', 0, 30, 0, { disc: 1, dec: 0, fxslot: s });
      LP(o + 1, fid + 'on', 'FX' + (s + 1) + ' on', 0, 1, 1, { bool: 1 });
      for (var q = 0; q < 3; q++) LP(o + 2 + q, fid + 'p' + (q + 1), 'FX' + (s + 1) + ' P' + (q + 1), 0, 1, 0.5, { fx: 1, fxslot: s, fxp: q });
      LP(81 + s, fid + 'speed', 'FX' + (s + 1) + ' speed', 0, 1, 0, { fxspeed: 1, fxslot: s });
      LP(89 + s, fid + 'p4', 'FX' + (s + 1) + ' P4', 0, 1, 0.5, { fx: 1, fxslot: s, fxp: 3 });
    }
    for (var i = 0; i < 16; i++) LP(60 + i, 'script' + (i + 1), 'Script slider ' + (i + 1), 0, 1, 0.5, { script: i });
  })(l0);
  var pctf = function (v) { return Math.round(v * 100) + '%'; };
  /* tempo-synced lengths, as fractions and multiples of one bar */
  var SYNC = ['1/32', '1/16', '1/8', '1/4', '1/2', '1 bar', '2 bars', '4 bars', '8 bars', '16 bars', '32 bars'];
  var DUPLAY = ['Formation', 'Row', 'Column', 'Ring', 'Diagonal (3D)', 'Nested'];
  var DUPZ = ['Off', 'Random', 'Wave', 'Ripple from centre', 'Alternate', 'Breathe together', 'One by one', 'Bounce'];
  var GPMOVES = ['Typed squares', 'Random squares', 'Knight moves', 'Diagonal', 'Horizontal (row by row)', 'Vertical (column by column)', 'Vanish and reappear', 'Around the edge'];
  var CINE = ['Off left, back in right', 'Off right, back in left', 'Off the top, back in below', 'Laser etch', 'Code rain', 'Scanline reveal', 'Glitch slices', 'Hyperspace streaks', 'Iris reveal', 'Film flicker', 'Camera shake', 'Drop and bounce'];
  var FX = [
    { name: 'None', p: [] },
    { name: 'Duplicate', p: [['Count', function (v) { return String(1 + Math.round(v * 15)); }, 1 / 15], ['Layout', function (v) { return DUPLAY[Math.min(5, Math.floor(v * 6))]; }, 0],
      ['Spacing', function (v) { return Math.round((0.3 + 0.7 * v) * 100) + '%'; }, 0.7], ['Z motion', function (v) { return DUPZ[Math.min(7, Math.floor(v * 8))]; }, 0]] },
    { name: 'Wavefolder', p: [['Drive', function (v) { return (1 + v * 7).toFixed(1); }], ['Fold', function (v) { return (0.2 + 0.8 * v).toFixed(2); }], ['Mix', pctf]] },
    { name: 'Spin', p: [['Speed', function (v) { return ((v * 2 - 1) * 2).toFixed(2) + ' Hz'; }, 0.5], ['Axis', function (v) { return 'XYZ'[Math.min(2, Math.floor(v * 3))]; }]] },
    { name: 'Wobble', p: [['Amount', pctf], ['Rate', function (v) { return (v * 8).toFixed(1) + ' Hz'; }], ['Waves', function (v) { return String(1 + Math.round(v * 11)); }], ['Depth (Z)', function (v) { return ((v * 2 - 1) * 0.4).toFixed(2); }, 0.5]] },
    { name: 'Bit crush', p: [['Amount', pctf]] },
    { name: 'Trace', p: [['Length', pctf], ['Sweep', function (v) { return (v * 4).toFixed(1) + ' Hz'; }]] },
    { name: 'Kaleidoscope', p: [['Copies', function (v) { return String(2 + Math.round(v * 10)); }], ['Mirror', function (v) { return v >= 0.5 ? 'On' : 'Off'; }]] },
    { name: 'Twist', p: [['Amount', function (v) { return ((v * 2 - 1) * 3).toFixed(2); }, 0.5], ['Axis', function (v) { return ['X', 'Y', 'Radial'][Math.min(2, Math.floor(v * 3))]; }]] },
    { name: 'Bend', p: [['Amount', function (v) { return ((v * 2 - 1) * 1.2).toFixed(2); }, 0.5], ['Axis', function (v) { return v < 1 / 3 ? 'Y' : v < 2 / 3 ? 'X' : 'Z (dome)'; }]] },
    { name: 'Ripple', p: [['Depth', pctf], ['Rings', function (v) { return (v * 10).toFixed(1); }], ['Flow', function (v) { return ((v * 2 - 1) * 4).toFixed(1) + ' Hz'; }, 0.5]] },
    { name: 'Pulse', p: [['Depth', pctf], ['Rate', function (v) { return (v * 8).toFixed(1) + ' Hz'; }]] },
    { name: 'Orbit', p: [['Radius', function (v) { return (v * 0.6).toFixed(2); }], ['Rate', function (v) { return ((v * 2 - 1) * 4).toFixed(1) + ' Hz'; }, 0.5], ['Plane', function (v) { return v < 1 / 3 ? 'X and Z (depth)' : v < 2 / 3 ? 'X and Y' : 'Y and Z (depth)'; }]] },
    { name: 'Jitter', p: [['Amount', pctf]] },
    { name: 'Smooth', p: [['Amount', pctf]] },
    { name: 'Dash', p: [['Dashes', function (v) { return String(2 + Math.round(v * 30)); }], ['Length', function (v) { return Math.round((0.1 + 0.8 * v) * 100) + '%'; }], ['Travel', function (v) { return (v * 4).toFixed(1) + ' Hz'; }]] },
    { name: 'Fisheye', p: [['Amount', function (v) { return ((v * 2 - 1) * 0.9).toFixed(2); }, 0.5]] },
    { name: 'Jump', p: [['Distance', function (v) { return ((v * 2 - 1) * 1.5).toFixed(2); }, 0.5], ['Axis', function (v) { return 'XYZ'[Math.min(2, Math.floor(v * 3))]; }],
      ['Visible for', function (v) { return SYNC[Math.round(v * 10)]; }], ['Hidden for', function (v) { var k = Math.round(v * 11); return k ? SYNC[k - 1] : 'No gap'; }]] },
    { name: 'Ball', p: [['Amount', pctf], ['Radius', function (v) { return (0.3 + 1.2 * v).toFixed(2); }]] },
    { name: 'Grid', p: [['Cells', function (v) { var n = 1 + Math.round(v * 4); return n + ' x ' + n; }], ['Size', function (v) { return Math.round((0.4 + 0.6 * v) * 100) + '%'; }]] },
    { name: 'Flower', p: [['Depth', pctf], ['Petals', function (v) { return String(1 + Math.round(v * 15)); }], ['Turn', function (v) { return ((v * 2 - 1) * 2).toFixed(2) + ' Hz'; }, 0.5]] },
    { name: 'Shear', p: [['Lean X', function (v) { return ((v * 2 - 1) * 1.5).toFixed(2); }, 0.5], ['Lean Y', function (v) { return ((v * 2 - 1) * 1.5).toFixed(2); }, 0.5], ['Lean Z', function (v) { return ((v * 2 - 1) * 1.5).toFixed(2); }, 0.5]] },
    { name: 'Stretch', p: [['Amount', pctf], ['Elasticity', pctf], ['Length', function (v) { return '+' + Math.round(v * 300) + '%'; }], ['Axis', function (v) { return 'XYZ'[Math.min(2, Math.floor(v * 3))]; }]] },
    { name: 'Zoom', p: [['Speed', function (v) { var r = (v * 2 - 1); return Math.abs(r) < 0.005 ? 'Still' : (r > 0 ? 'In ' : 'Out ') + Math.abs(r).toFixed(2) + ' per beat'; }], ['Objects', function (v) { return String(2 + Math.round(v * 10)); }], ['Snake', pctf], ['Waves', function (v) { return (0.5 + v * 3.5).toFixed(1); }]] },
    { name: 'Grid position', p: [['Moves', function (v) { return GPMOVES[Math.min(7, Math.floor(v * 8))]; }], ['Move every', function (v) { return SYNC[Math.round(v * 10)]; }], ['Glide', function (v) { return v < 0.01 ? 'Jump' : Math.round(v * 100) + '% of the move'; }], ['Size', function (v) { return v < 0.005 ? 'One square' : Math.round((0.125 * (1 + 7 * v)) * 100) + '% of the board'; }]] },
    { name: 'Spin zoom', p: [['Speed', function (v) { var r = (v * 2 - 1); return Math.abs(r) < 0.005 ? 'Still' : (r > 0 ? 'In ' : 'Out ') + Math.abs(r).toFixed(2) + ' per beat'; }], ['Objects', function (v) { return String(2 + Math.round(v * 10)); }], ['Turns', function (v) { return ((v * 2 - 1) * 2).toFixed(2) + ' per flight'; }, 0.5], ['Axis', function (v) { return 'XYZ'[Math.min(2, Math.floor(v * 3))]; }]] },
    { name: 'Mask', p: [['Masks', function (v) { return ['The layer below', 'Layer 1', 'Layer 2', 'Layer 3', 'Layer 4', 'Every other layer'][Math.min(5, Math.max(0, Math.round(v * 5)))]; }], ['Keep', function (v) { return v < 0.5 ? 'Inside' : 'Outside'; }], ['Hidden parts', function (v) { return v < 0.5 ? 'Hidden' : 'Onto the edge'; }], ['Mask itself', function (v) { return v >= 0.5 ? 'Shown' : 'Not drawn'; }]] },
    { name: 'Fly-through', p: [['Speed', function (v) { var r = (v * 2 - 1); return Math.abs(r) < 0.005 ? 'Still' : (r > 0 ? 'Toward you ' : 'Away ') + Math.abs(r).toFixed(2) + ' per beat'; }], ['Copies', function (v) { return String(2 + Math.round(v * 10)); }], ['Tumble', function (v) { return ((v * 2 - 1) * 2).toFixed(2) + ' turns per flight'; }, 0.5], ['Fade at front', function (v) { return v < 0.01 ? 'None' : Math.round(v * 100) + '%'; }]] }
    ,{ name: 'Explode', p: [['Pattern', function (v) { return ['Radial', 'Square', 'Random', 'Spiral'][Math.min(3, Math.floor(v * 4))]; }, 0],
      ['Distance', function (v) { return v >= 0.995 ? 'Off screen' : (v * 2.5).toFixed(2); }, 0.5],
      ['Cycle', function (v) { var k = Math.round(v * 11); return k ? SYNC[k - 1] : 'Held apart'; }, 0.64], ['Tumble', function (v) { return (v * 2).toFixed(2) + ' turns'; }, 0.25]] },
    { name: 'Cinematic', p: [['Move', function (v) { return CINE[Math.min(11, Math.floor(v * 12))]; }, 0], ['Cycle', function (v) { return SYNC[Math.round(v * 10)]; }, 0.6],
      ['Amount', pctf, 0.7], ['Hold', function (v) { return Math.round(v * 80) + '% of the cycle'; }, 0.3]] },
    { name: 'Polar warp', p: [['Amount', pctf, 1], ['Mode', function (v) { return ['Rows to rings', 'Rings to rows', 'Tunnel'][Math.min(2, Math.floor(v * 3))]; }, 0],
      ['Twist', function (v) { return ((v * 2 - 1) * 2).toFixed(2) + ' turns'; }, 0.5], ['Spin', function (v) { var r = v * 2 - 1; return Math.abs(r) < 0.005 ? 'Still' : r.toFixed(2) + ' turns per beat'; }, 0.5]] }
  ];
  /* the four parameter addresses of effect slot s on the layer whose block starts at b */
  function fxAddr(b, s, q) { return q < 3 ? b + 22 + s * 5 + q : b + 89 + s; }
  /* one colour per effect, used for its automation lanes */
  var FXHUE = [0, 28, 0, 200, 170, 320, 50, 280, 220, 95, 185, 340, 260, 15, 150, 65, 300, 120, 205, 35, 330, 80, 265, 160, 110, 300, 245, 140, 10, 55, 290];
  function toNorm(p, v) { return p.log ? Math.log(v / p.min) / Math.log(p.max / p.min) : p.pow ? Math.pow(Math.max(0, (v - p.min) / (p.max - p.min)), 1 / p.pow) : (v - p.min) / (p.max - p.min); }
  function fromNorm(p, n) { n = clamp(n, 0, 1); var v = p.log ? p.min * Math.pow(p.max / p.min, n) : p.min + (p.max - p.min) * (p.pow ? Math.pow(n, p.pow) : n); return p.dec === 0 ? Math.round(v) : v; }
  function fmt(p, v) { if (p.bool) return v >= 0.5 ? 'On' : 'Off'; if (p.pct) return pctf(v); return v.toFixed(p.dec) + p.unit; }

  /* ---------- state ---------- */
  var SCRIPT0 = '// Live code: return one point of the shape for t = 0 .. TAU\nslider petals(1, 8, 3);\nslider wobble(0, 1, 0.3);\n\nvec2 point(float t) {\n  float r = 0.6 + wobble * 0.2 * sin(time);\n  return vec2(r * cos(petals * t),\n              r * sin(2 * t));\n}\n';
  /* timeline tools and snap (in beats; 0 is off, which still places points on a 1/64 bar grid) */
  var TL_TOOLS = ['pen', 'point', 'curve', 'line', 'square', 'ramp', 'tri', 'erase'];
  var TL_SNAPS = [[4, '1 bar'], [2, '1/2 bar'], [1, '1/4 bar'], [0.5, '1/8 bar'], [0.25, '1/16 bar'], [0.125, '1/32 bar'], [0, 'Off']];
  var FXO = (function () { var o = [], s; for (s = 0; s < 8; s++) o.push(20 + s * 5, 21 + s * 5, 22 + s * 5, 23 + s * 5, 24 + s * 5, 81 + s, 89 + s); return o; })();
  function defaults() {
    var p = {}, a;
    for (a in PARAMS) p[a] = PARAMS[a].def;
    p[307] = 20; p[308] = -34; p[320] = 3; p[322] = 0.56; p[323] = 0.5;
    return {
      v: 2, params: p, custom: {}, lanes: [], midi: {}, user: [], chain: { loop: true, withPlay: false, steps: [] }, preset: '', loop: { on: false, a: 0, b: 4 }, bars: 16, lfos: modList(), sel: 0, view: 'quad', tab: 'layer', rate: 48000,
      layers: [{ shape: 'Lissajous 3:2' }, { shape: 'Rose' }, { shape: 'Cube' }, { shape: 'Spiral' }].map(function (L) { L.script = SCRIPT0; L.sliders = []; L.mod = false; L.notes = []; L.fxpins = []; L.pins = []; L.stack = []; L.stackMode = 'par'; L.stackBeats = 4; L.adds = []; L.grid = ['', '', '', '', '', '', '', '']; L.text = { str: 'VEKTUR SONIC', font: 'Vector', depth: 0 }; return L; }),
      ui: { theme: 'phosphor', code: false, controls: true, timeline: true, keys: false, fs: false, hide: false, opacity: 60, link: true, monitor: true, tlFull: false, draw: true, tlZoom: 1, saver: false, awake: false, tlTool: 'pen', tlSnap: 0.5, tlLaneH: 104, tlShape: false, tlVeil: 55, loopGrid: 1, fNotes: [false, false, false, false] }
    };
  }
  function cleanVals(v) { var o = {}, k; if (v && typeof v === 'object') for (k in v) if (typeof v[k] === 'number' && isFinite(v[k])) o[k] = v[k]; return o; }
  var LFO_SHAPES = ['Sine', 'Triangle', 'Square', 'Sample & Hold', 'Smooth random', 'Ramp Up', 'Ramp Down', 'Exponential Up', 'Exponential Down', 'Noise', 'Random square', 'Random triangle', 'Random saw', 'Random peak', 'Random ramps', 'Manual (Phase knob)'];
  /* modulation sources, in one list: 0-7 LFOs, 8-13 envelopes, 14-15 breakpoint envelopes, 16-24 MIDI sources */
  var NMOD = 25, MODK = function (i) { return i < 8 ? 0 : i < 14 ? 1 : i < 16 ? 2 : 3; };
  var MOD_NAME = function (i) { var k = MODK(i); return k === 0 ? 'LFO ' + (i + 1) : k === 1 ? 'Envelope ' + (i - 7) : k === 2 ? 'Breakpoint ' + (i - 13) : 'MIDI source ' + (i - 15); };
  var MIDI_SRC = ['Pitch wheel', 'Mod wheel', 'Velocity', 'Channel pressure', 'Keytracking', 'MIDI CC'];
  /* tempo-synced LFO lengths: [label, beats] */
  var LFO_DIV = [['32 bars', 128], ['16 bars', 64], ['8 bars', 32], ['4 bars', 16], ['2 bars', 8], ['1 bar', 4], ['1/2 dotted', 3], ['1/2', 2], ['1/2 triplet', 4 / 3], ['1/4 dotted', 1.5], ['1/4', 1], ['1/4 triplet', 2 / 3], ['1/8 dotted', 0.75], ['1/8', 0.5], ['1/8 triplet', 1 / 3], ['1/16 dotted', 0.375], ['1/16', 0.25], ['1/16 triplet', 1 / 6], ['1/32', 0.125], ['1/32 triplet', 1 / 12], ['1/64', 0.0625]];
  function lfo0(i) {
    var k = MODK(i || 0);
    return { on: false, shape: 0, bi: k === 0, inv: false, sync: k === 2, hz: 1, div: 5, phase: 0, fine: 0, kt: 0, gain: 1, rgain: 0, reset: k === 2, env: false, dly: 0, att: k === 1 ? 0.05 : 0.5, dec: 0.3, sus: k === 1 ? 0.7 : 1, rel: 0.4,
      curve: 0, hp: 0, lp: 0, len: k === 2 ? 4 : 1, loop: true, pts: [[0, 0], [0.25, 1], [1, 0]], src: Math.max(0, i - 16 > 5 ? 5 : i - 16), cc: i - 16 > 5 ? [74, 71, 11][i - 22] || 1 : 1, smooth: 0.02, amp: 1, dc: 0, dests: [] };
  }
  function cleanLfo(q, i) {
    var o = lfo0(i); if (!q || typeof q !== 'object') return o;
    var num = function (v, d, a, b) { v = +v; return isFinite(v) ? clamp(v, a, b) : d; };
    o.on = !!q.on; o.shape = clamp(Math.round(+q.shape) || 0, 0, LFO_SHAPES.length - 1); o.bi = q.bi === undefined ? o.bi : !!q.bi; o.inv = !!q.inv; o.sync = q.sync === undefined ? o.sync : !!q.sync;
    o.hz = clamp(+q.hz || 1, 0.01, 500); o.div = clamp(Math.round(+q.div) || 0, 0, LFO_DIV.length - 1); o.phase = num(q.phase, 0, 0, 1); o.fine = num(q.fine, 0, -12, 12); o.kt = num(q.kt, 0, 0, 1);
    o.gain = num(q.gain, 1, 0, 2); o.rgain = num(q.rgain, 0, 0, 1); o.reset = q.reset === undefined ? o.reset : !!q.reset; o.env = !!q.env;
    o.dly = num(q.dly, o.dly, 0, 8); o.att = num(q.att, o.att, 0, 8); o.dec = num(q.dec, o.dec, 0.002, 8); o.sus = num(q.sus, o.sus, 0, 1); o.rel = num(q.rel, o.rel, 0.002, 8); o.curve = clamp(Math.round(+q.curve) || 0, 0, 2);
    o.hp = num(q.hp, 0, 0, 20); o.lp = num(q.lp, 0, 0, 50); o.len = num(q.len, o.len, 0.05, 64); o.loop = q.loop === undefined ? true : !!q.loop;
    if (Array.isArray(q.pts)) { var pts = q.pts.filter(function (pt) { return Array.isArray(pt) && isFinite(+pt[0]) && isFinite(+pt[1]); }).slice(0, 16).map(function (pt) { return [clamp(+pt[0], 0, 1), clamp(+pt[1], 0, 1)]; }); if (pts.length >= 2) o.pts = pts.sort(function (a, b) { return a[0] - b[0]; }); }
    o.src = clamp(Math.round(+q.src) || 0, 0, 5); o.cc = clamp(Math.round(+q.cc) || 0, 0, 127); if (q.cc === undefined) o.cc = lfo0(i).cc; o.smooth = num(q.smooth, o.smooth, 0, 2); o.amp = num(q.amp, 1, -2, 2); o.dc = num(q.dc, 0, -1, 1);
    if (Array.isArray(q.dests)) o.dests = q.dests.filter(function (d) { return d && PARAMS[d.a]; }).slice(0, 8).map(function (d) { return { a: +d.a, amt: clamp(+d.amt || 0, -1, 1) }; });
    return o;
  }
  function modList() { var o = []; for (var i = 0; i < NMOD; i++) o.push(lfo0(i)); return o; }
  var S = defaults(), KEY = 'vectasonic.v2';
  function applyState(o) {
    var d = defaults(), a;
    if (!o || typeof o !== 'object') return d;
    if ([16, 32, 64, 96, 128].indexOf(o.bars) >= 0) d.bars = o.bars;
    var NB = d.bars * 4;
    for (a in d.params) if (o.params && typeof o.params[a] === 'number' && isFinite(o.params[a])) d.params[a] = clamp(o.params[a], PARAMS[a].min, PARAMS[a].max);
    if (Array.isArray(o.layers)) o.layers.slice(0, NL).forEach(function (L, i) {
      if (L && Array.isArray(L.fxpins)) d.layers[i].fxpins = L.fxpins.filter(function (q) { return q && isFinite(q.t) && Array.isArray(q.fx) && q.fx.length === FXO.length; }).slice(0, 64).map(function (q) { return { t: clamp(+q.t, 0, NB - 0.25), e: isFinite(+q.e) && +q.e > +q.t ? clamp(+q.e, 0, NB) : -1, fx: q.fx.map(function (v) { return isFinite(+v) ? +v : 0; }) }; });
      if (L && Array.isArray(L.fxBase) && L.fxBase.length === FXO.length) d.layers[i].fxBase = L.fxBase.map(function (v) { return +v || 0; });
    });
    if (Array.isArray(o.layers)) o.layers.slice(0, NL).forEach(function (L, i) { if (L && typeof L.shape === 'string') d.layers[i].shape = L.shape; if (L && typeof L.script === 'string') d.layers[i].script = L.script; if (L && Array.isArray(L.sliders)) d.layers[i].sliders = L.sliders; if (L && L.mod === true) d.layers[i].mod = true; if (L && L.sv === true) d.layers[i].sv = true; if (L && Array.isArray(L.stack)) d.layers[i].stack = L.stack.filter(function (q) { return q && typeof q.code === 'string' && q.code; }).slice(0, 8).map(function (q) { return { name: String(q.name || 'Script').slice(0, 40), code: q.code, vals: cleanVals(q.vals) }; }); if (L && L.stackMode === 'seq') d.layers[i].stackMode = 'seq'; if (L && isFinite(L.stackBeats) && L.stackBeats > 0) d.layers[i].stackBeats = clamp(+L.stackBeats, 0.125, 64); if (L && Array.isArray(L.pins)) d.layers[i].pins = L.pins.filter(function (q) { return q && isFinite(q.t) && typeof q.code === 'string'; }).slice(0, 64).map(function (q) { return { t: clamp(+q.t, 0, NB - 0.25), e: isFinite(+q.e) && +q.e > +q.t ? clamp(+q.e, 0, NB) : -1, name: String(q.name || 'Script').slice(0, 40), code: q.code, vals: (function (v) { var o = {}, k; if (v && typeof v === 'object') for (k in v) if (typeof v[k] === 'number' && isFinite(v[k])) o[k] = v[k]; return o; })(q.vals) }; }).sort(function (a, b) { return a.t - b.t; }); if (L && Array.isArray(L.notes)) d.layers[i].notes = L.notes.filter(function (n) { return n && isFinite(n.t) && isFinite(n.d) && isFinite(n.n) && n.d > 0; }).slice(0, 2000).map(function (n) { return { t: clamp(+n.t, 0, NB - 0.25), d: clamp(+n.d, 0.25, NB), n: clamp(Math.round(n.n), 0, 127) }; }); if (L && Array.isArray(L.grid)) d.layers[i].grid = [0, 1, 2, 3, 4, 5, 6, 7].map(function (k) { return typeof L.grid[k] === 'string' ? L.grid[k].slice(0, 300) : ''; }); if (L && Array.isArray(L.adds)) d.layers[i].adds = L.adds.slice(0, 4).map(function (q) { return typeof q === 'string' ? q.slice(0, 80) : ''; }); if (L && L.text && typeof L.text.str === 'string') d.layers[i].text = { str: L.text.str.slice(0, 120), font: String(L.text.font || 'Vector'), depth: clamp(+L.text.depth || 0, 0, 0.5) }; });
    if (o.custom && typeof o.custom === 'object') d.custom = o.custom;
    if (Array.isArray(o.lanes)) d.lanes = o.lanes.filter(function (ln) { return ln && PARAMS[ln.a] && Array.isArray(ln.keys); });
    if (o.midi && typeof o.midi === 'object') d.midi = o.midi;
    if (o.chain && typeof o.chain === 'object') d.chain = { loop: o.chain.loop !== false, withPlay: !!o.chain.withPlay, steps: (Array.isArray(o.chain.steps) ? o.chain.steps : []).filter(function (q) { return q && typeof q.name === 'string' && /^(preset|user|script)$/.test(q.kind); }).slice(0, 64).map(function (q) { return { kind: q.kind, name: q.name.slice(0, 80), layer: clamp(Math.round(+q.layer) || 0, 0, 3), bars: [1, 2, 4, 8, 16, 32].indexOf(+q.bars) >= 0 ? +q.bars : 4 }; }) };
    if (Array.isArray(o.lfos)) d.lfos = modList().map(function (x, i) { return cleanLfo(o.lfos[i], i); });
    if (Array.isArray(o.user)) d.user = o.user.filter(function (u) { return u && typeof u.name === 'string' && u.data; });
    if (typeof o.preset === 'string') d.preset = o.preset;
    if (o.loop && isFinite(o.loop.a) && isFinite(o.loop.b)) { var la = clamp(Math.round(o.loop.a * 4) / 4, 0, d.bars - 0.25), lb = clamp(Math.round(o.loop.b * 4) / 4, la + 0.25, d.bars); d.loop = { on: !!o.loop.on, a: la, b: lb }; }
    if (o.ui) for (a in d.ui) if (typeof o.ui[a] === typeof d.ui[a]) d.ui[a] = o.ui[a];
    if (['quad', 'stack', 'solo', 'master'].indexOf(o.view) >= 0) d.view = o.view;
    if (typeof o.sel === 'number') d.sel = clamp(o.sel | 0, 0, 3);
    if ([44100, 48000, 96000, 192000].indexOf(o.rate) >= 0) d.rate = o.rate;
    d.ui.hide = false; d.ui.tlFull = false;
    /* an effects pin left open for editing when the app closed: give the layer its own effects back */
    d.layers.forEach(function (L, i) { if (L.fxBase) { FXO.forEach(function (o, j) { if (d.params[100 + i * 100 + o] !== undefined) d.params[100 + i * 100 + o] = L.fxBase[j]; }); delete L.fxBase; } });
    if (TL_TOOLS.indexOf(d.ui.tlTool) < 0) d.ui.tlTool = d.ui.draw ? 'pen' : 'point';
    if (TL_SNAPS.map(function (x) { return x[0]; }).indexOf(d.ui.tlSnap) < 0) d.ui.tlSnap = 0.5;
    if ([1, 0.5, 0.25].indexOf(d.ui.loopGrid) < 0) d.ui.loopGrid = 1;
    d.ui.fNotes = [0, 1, 2, 3].map(function (i) { return !!(Array.isArray(d.ui.fNotes) && d.ui.fNotes[i]); });
    d.ui.tlLaneH = clamp(d.ui.tlLaneH, 56, 360); d.ui.tlVeil = clamp(d.ui.tlVeil, 0, 95);
    return d;
  }
  try { var saved = localStorage.getItem(KEY); if (saved) S = applyState(JSON.parse(saved)); } catch (e) { /* storage unavailable: run with defaults */ }
  /* ---------- undo and redo ----------
     Every change is saved; a moment after changes stop (so one drag is one step), the work is recorded in the history.
     Undo and Redo bring back the work (layers, effects, scripts, notes, lanes, pins, modulation, settings) but leave the
     view, the open panels, the selected layer and tab and the saved user presets as they are. Up to 60 steps. */
  var HIST = { past: [], future: [], cur: null, t: 0, busy: false }, HIST_SKIP = { ui: 1, sel: 1, tab: 1, view: 1, user: 1, rate: 1 };
  function histSnap() { var o = {}, k; for (k in S) if (!HIST_SKIP[k]) o[k] = S[k]; return JSON.stringify(o); }
  function histCommit() {
    clearTimeout(HIST.t); HIST.t = 0;
    var j = histSnap(); if (j === HIST.cur) return;
    if (HIST.cur !== null) { HIST.past.push(HIST.cur); if (HIST.past.length > 60) HIST.past.shift(); }
    HIST.cur = j; HIST.future = []; if (hooks.hist) hooks.hist();
  }
  function histMark() { if (HIST.busy) return; clearTimeout(HIST.t); HIST.t = setTimeout(histCommit, 600); if (hooks && hooks.hist) hooks.hist(); }
  /* a whole new state from the host (a project opening) starts a fresh history */
  function histClear() { clearTimeout(HIST.t); HIST.t = 0; HIST.past = []; HIST.future = []; HIST.cur = histSnap(); if (hooks && hooks.hist) hooks.hist(); }
  function histRestore(j) {
    HIST.busy = true; clearTimeout(HIST.t); HIST.t = 0;
    var keep = { ui: S.ui, sel: S.sel, tab: S.tab, view: S.view, user: S.user, rate: S.rate };
    var o = JSON.parse(j); for (var k in keep) o[k] = keep[k];
    S = applyState(o); for (k in keep) if (keep[k] !== undefined) S[k] = keep[k];
    if (hooks.histReset) hooks.histReset();
    if (started) pushAll();
    if (hooks.reload) hooks.reload();
    save(); clearTimeout(HIST.t); HIST.t = 0;
    HIST.cur = histSnap(); HIST.busy = false;
    if (hooks.hist) hooks.hist();
  }
  function histUndo() { if (HIST.t) histCommit(); if (!HIST.past.length) return; HIST.future.push(HIST.cur); histRestore(HIST.past.pop()); }
  function histRedo() { if (HIST.t) histCommit(); if (!HIST.future.length) return; HIST.past.push(HIST.cur); histRestore(HIST.future.pop()); }
  function canUndo() { return HIST.past.length > 0 || !!HIST.t; }
  function canRedo() { return HIST.future.length > 0 && !HIST.t; }
  HIST.cur = histSnap();
  /* Cmd+Z and Shift+Cmd+Z on a keyboard, except while typing (text fields and the code editor keep their own undo) */
  document.addEventListener('keydown', function (e) {
    if (!(e.metaKey || e.ctrlKey) || (e.key !== 'z' && e.key !== 'Z')) return;
    var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    e.preventDefault(); if (e.shiftKey) histRedo(); else histUndo();
  });
  var saveT = 0;
  /* colour schemes for the panels; the scope keeps each layer's own colour */
  var THEMES = [['phosphor', 'Phosphor', '#5CFF8F'], ['amber', 'Amber', '#FFB238'], ['ice', 'Ice', '#4FD8FF'], ['synthwave', 'Synthwave', '#FF5CD6']];
  function applyTheme() { var t = S.ui && S.ui.theme; if (!THEMES.some(function (x) { return x[0] === t; })) t = 'phosphor'; if (t === 'phosphor') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }
  /* Global > Power. Battery saver draws the scope at 30 frames a second at screen resolution 1x (the sound is untouched);
     Keep screen awake is honoured by the standalone app only, and only while it is in front. */
  function sendPower() { if (hostBridge) try { hostBridge.postMessage({ t: 'power', saver: !!S.ui.saver, awake: !!S.ui.awake }); } catch (e) { /* host not listening */ } }
  function save() { histMark(); sendSong(); clearTimeout(saveT); saveT = setTimeout(function () { var j = JSON.stringify(S); try { localStorage.setItem(KEY, j); } catch (e) { /* ignore */ } if (hostBridge) try { hostBridge.postMessage({ t: 'state', json: j }); hostBridge.postMessage({ t: 'shared', json: JSON.stringify({ user: S.user, midi: S.midi }) }); } catch (e) { /* host not listening */ } }, 800); }
  function gp(a) { return S.params[a]; }
  function LB(l) { return 100 + (l === undefined ? S.sel : l) * 100; }
  /* address of script slider i (0 to 23) of layer l */
  function SLA(l, i) { if (l === undefined) l = S.sel; return i < 16 ? 100 + l * 100 + 60 + i : 540 + l * 8 + i - 16; }

  /* ---------- bindings: controls that mirror a parameter ---------- */
  var binds = {};
  function bind(a, fn, grp) { (binds[a] || (binds[a] = [])).push({ fn: fn, g: grp }); }
  function clearGroup(g) { for (var a in binds) binds[a] = binds[a].filter(function (b) { return b.g !== g; }); }
  var hostBridge = (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.vectasonic) || null;
  /* inside the native app the sound engine is the C++ one: messages go over the bridge, buffers as base64 */
  var NATIVE = !!hostBridge;
  function b64(f) { var u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength), s = '', i; for (i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
  function unb64(s) { var b = atob(s), u = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Float32Array(u.buffer); }
  var tabT = {};
  function setParam(a, v, quiet) {
    var p = PARAMS[a]; if (!p) return;
    v = clamp(+v, p.min, p.max); if (!isFinite(v)) return;
    if (p.bool) v = v >= 0.5 ? 1 : 0;
    if (p.disc) v = Math.round(v);
    S.params[a] = v;
    send({ t: 'p', a: a, v: v, i: p.disc || p.bool ? 1 : 0 });
    if (v >= 0.5 && (a === 66 || a === 539 || (a >= 572 && a <= 581 && (a - 572) % 3 === 0))) wantMic();
    if (p.layer !== undefined && a - LB(p.layer) === 3 && S.layers[p.layer].shape !== 'Script' && S.layers[p.layer].shape !== 'Audio input') { clearTimeout(tabT[p.layer]); tabT[p.layer] = setTimeout(function () { sendSource(p.layer); }, 60); }
    var bs = binds[a]; if (bs) for (var i = 0; i < bs.length; i++) bs[i].fn(v);
    if (!quiet) save();
  }

  /* ---------- audio host ---------- */
  var ctx = null, node = null, eng = null, gain = null, spNode = null, started = false, audioMode = '';
  function send(m) {
    if (NATIVE) { var o = {}, k; for (k in m) o[k] = m[k] instanceof Float32Array ? b64(m[k]) : m[k]; try { hostBridge.postMessage(o); } catch (e) { /* host not listening */ } return; }
    if (node) node.port.postMessage(m); else if (eng) eng.handle(m);
  }
  var WORKLET_TAIL = 'class VSProc extends AudioWorkletProcessor{constructor(){super();var s=this;this.e=new Engine(sampleRate);this.e.post=function(m,t){s.port.postMessage(m,t||[]);};this.port.onmessage=function(ev){s.e.handle(ev.data);};}' +
    'process(i,o){var c=o[0],n=i[0];if(c&&c[0])this.e.process(c[0],c[1]||c[0],c[0].length,n&&n[0],n&&(n[1]||n[0]));return true;}}registerProcessor("vectasonic",VSProc);';
  /* an imported shape is a list of polylines, or an animation: { anim: 1, fps, frames: [polylines, ...] } */
  function customPolys(name, frame) { var c = S.custom[name]; if (!c) return null; if (c.anim) return c.frames[(frame || 0) % c.frames.length] || []; return c; }
  var animAt = [-1, -1, -1, -1];
  function getPolys(name, frame) { return (Shapes.lib[name] && Shapes.lib[name].polys) || customPolys(name, frame) || Shapes.lib.Circle.polys; }
  function tickAnim() {
    if (!started) return;
    for (var l = 0; l < NL; l++) {
      var c = S.custom[S.layers[l].shape];
      if (!c || !c.anim || !c.frames.length) { animAt[l] = -1; continue; }
      var f = Math.floor(performance.now() / 1000 * (c.fps || 24)) % c.frames.length;
      if (f !== animAt[l]) { animAt[l] = f; sendTable(l, c.frames[f]); }
    }
  }
  var textCache = [null, null, null, null], input = { stream: null, src: null, status: '' };
  function textFor(l) {
    var L = S.layers[l], key = L.text.str + '|' + L.text.font + '|' + L.text.depth;
    if (!textCache[l] || textCache[l].key !== key) textCache[l] = { key: key, polys: Shapes.textPolys(L.text.str, L.text.font, L.text.depth) };
    return textCache[l].polys;
  }
  function sendTable(l, polys) { var n = Math.round(gp(LB(l) + 3)); send({ t: 'tab', l: l, buf: Shapes.toTable(polys, n), n: n }); }
  function connectInput() {
    if (!input.src || !ctx) return;
    try { input.src.disconnect(); } catch (e) { /* not connected yet */ }
    try { input.src.connect(node || spNode); } catch (e) { /* context changed */ }
  }
  function startInput() {
    if (!ctx) return;
    if (input.stream) { connectInput(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { input.status = 'Audio input is not available here.'; hooks.input(); return; }
    input.status = 'Asking for audio input…'; hooks.input();
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 } }).then(function (st) {
      input.stream = st; input.src = ctx.createMediaStreamSource(st); connectInput();
      input.status = 'Input connected: left drives X, right drives Y. A mono source drives both.'; hooks.input();
    }, function () { input.status = 'Audio input was refused. To allow it, open Settings > Privacy & Security > Microphone and turn on Vektur Sonic.'; hooks.input(); });
  }
  /* ---------- the audio track ----------
     An audio file plays with the timeline: bar 1 of the project is the start of the file (moved by Offset), at the
     project tempo, so the loop area loops the matching part of the audio. The file is kept on this device (IndexedDB)
     and reloads by itself; presets do not carry it. */
  var TRACK = { name: '', buf: null, env: null, busy: false, msg: '' }, DBH = null;
  function db() {
    return new Promise(function (res, rej) {
      if (DBH) { res(DBH); return; }
      try { var r = indexedDB.open('vektur-sonic', 1); r.onupgradeneeded = function () { r.result.createObjectStore('files'); }; r.onsuccess = function () { DBH = r.result; res(DBH); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); }
    });
  }
  function dbDo(mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var tx = d.transaction('files', mode), q = fn(tx.objectStore('files')); tx.oncomplete = function () { res(q && q.result); }; tx.onerror = function () { rej(tx.error); }; }); }); }
  function trackEnvelope(ab) {
    /* the loudest sample in every 10 ms, for drawing the waveform */
    var L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L, w = Math.max(1, Math.round(ab.sampleRate / 100)), n = Math.ceil(ab.length / w), e = new Float32Array(n);
    for (var i = 0; i < n; i++) { var m = 0, e0 = i * w, e1 = Math.min(ab.length, e0 + w); for (var j = e0; j < e1; j++) { var a = L[j] < 0 ? -L[j] : L[j], b = R[j] < 0 ? -R[j] : R[j]; if (a > m) m = a; if (b > m) m = b; } e[i] = m; }
    return e;
  }
  function trackSend() {
    var ab = TRACK.buf; if (!ab || !started) return;
    var n = ab.length, L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L, step = 65536;
    send({ t: 'trackBegin', n: n, sr: ab.sampleRate });
    for (var off = 0; off < n; off += step) { var k = Math.min(step, n - off), b = new Float32Array(2 * k); b.set(L.subarray(off, off + k)); b.set(R.subarray(off, off + k), k); send({ t: 'trackPart', off: off, buf: b }); }
  }
  /* In the app and plug-ins the sound runs in the native engine and this page has no audio context of its own, so files
     are decoded with an offline one made just for reading audio (at 48 kHz; the engine resamples to its own rate). */
  var DEC = null;
  function decoder() {
    if (ctx) return ctx;
    if (!DEC) { var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (OAC) try { DEC = new OAC(2, 48000, 48000); } catch (e) { DEC = null; } }
    return DEC;
  }
  function trackLoad(name, bytes, store) {
    var dc = decoder();
    if (!dc) { TRACK.msg = 'Audio files cannot be read here.'; hooks.track(); return; }
    TRACK.busy = true; TRACK.msg = 'Reading ' + name + '…'; hooks.track();
    var done = function (ab) {
      if (ab.duration > 480) throw new Error('That audio is longer than 8 minutes. Use a shorter file.');
      TRACK.name = name; TRACK.buf = ab; TRACK.env = trackEnvelope(ab); TRACK.busy = false;
      TRACK.msg = name + ': ' + Math.floor(ab.duration / 60) + ':' + ('0' + Math.floor(ab.duration % 60)).slice(-2) + ', ' + (ab.numberOfChannels > 1 ? 'stereo' : 'mono') + '.';
      trackSend(); hooks.track();
      if (store) dbDo('readwrite', function (st) { return st.put({ name: name, bytes: bytes }, 'track'); }).catch(function () { TRACK.msg += ' (It could not be kept for next time.)'; hooks.track(); });
    };
    var fail = function (e) { TRACK.busy = false; TRACK.msg = (e && e.message && /8 minutes/.test(e.message)) ? e.message : 'That file could not be read as audio. Try WAV, AIFF, MP3 or M4A.'; hooks.track(); };
    try { var pr = dc.decodeAudioData(bytes.slice(0), function (ab) { try { done(ab); } catch (e) { fail(e); } }, fail); if (pr && pr.then) pr.then(function () {}, function () {}); } catch (e) { fail(e); }
  }
  function trackRestore() { if (TRACK.buf) { trackSend(); return; } dbDo('readonly', function (st) { return st.get('track'); }).then(function (v) { if (v && v.bytes) trackLoad(v.name || 'Audio', v.bytes, false); }, function () { /* no storage here */ }); }
  function trackRemove() { TRACK.name = ''; TRACK.buf = null; TRACK.env = null; TRACK.msg = ''; send({ t: 'trackClear' }); dbDo('readwrite', function (st) { return st.delete('track'); }).catch(function () {}); hooks.track(); }

  /* ---------- link with Vektur Vortex ----------
     Web: both apps are served from the same address, so two open tabs or windows talk through a BroadcastChannel.
     Vektur Sonic announces itself every second; Vortex (with its link snippet) answers by streaming its left and right
     output in small blocks, which go straight to the engine's input. Native: the app reads the shared link instead. */
  var link = { ch: null, last: 0, ext: false, nativeOn: false };
  function resampleLin(a, from, to) { var n = Math.max(1, Math.round(a.length * to / from)), o = new Float32Array(n), k = from / to; for (var i = 0; i < n; i++) { var x = i * k, j = Math.floor(x), f = x - j, p = a[Math.min(a.length - 1, j)], q = a[Math.min(a.length - 1, j + 1)]; o[i] = p + (q - p) * f; } return o; }
  function startLink() {
    if (NATIVE || link.ch || typeof BroadcastChannel === 'undefined') return;
    try { link.ch = new BroadcastChannel('vecta-link'); } catch (e) { return; }
    link.ch.onmessage = function (e) {
      var m = e.data; if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') { try { link.ch.postMessage({ t: 'here', app: 'Vektur Sonic', v: 1 }); } catch (x) { /* closed */ } return; }
      if (m.t !== 'pcm' || !started || Math.round(gp(21)) === 0 || !(m.l instanceof Float32Array)) return;
      var l = m.l, r = m.r instanceof Float32Array ? m.r : m.l, rate = ctx ? ctx.sampleRate : 48000;
      if (m.sr > 0 && Math.abs(m.sr - rate) > 1) { l = resampleLin(l, m.sr, rate); r = resampleLin(r, m.sr, rate); }
      link.last = performance.now();
      send({ t: 'ext', l: l, r: r });
    };
    setInterval(function () { if (Math.round(gp(21)) > 0) try { link.ch.postMessage({ t: 'here', app: 'Vektur Sonic', v: 1 }); } catch (x) { /* closed */ } }, 1000);
  }
  function linkStatus() {
    var mode = Math.round(gp(21)), layer = Math.round(gp(22));
    if (!mode) return 'Input is off.';
    var src = NATIVE ? (link.nativeOn ? 'Vektur Vortex is linked (standalone).' : 'Waiting for audio from the host or from Vektur Vortex.') : (performance.now() - link.last < 1500 ? 'Vektur Vortex is linked.' : 'Waiting for Vektur Vortex: open it alongside Vektur Sonic.');
    return src + (link.ext ? ' Drawing it on layer ' + layer + ': left is X, right is Y.' : mode === 2 ? ' Layer ' + layer + ' shows the input (silent until audio arrives).' : '');
  }
  function sendSource(l) {
    var L = S.layers[l];
    if (L.shape === 'Empty') { send({ t: 'tab', l: l, buf: new Float32Array(4), n: 0 }); send({ t: 'noscript', l: l }); return; }
    if (L.shape === 'Script') { send({ t: 'script', l: l, src: L.script }); return; }
    if (L.shape === 'Audio input') { send({ t: 'input', l: l }); startInput(); return; }
    if (L.shape === 'Text') {
      var f = Shapes.fontByName(L.text.font);
      sendTable(l, textFor(l));
      if (f.kind === 'outline' && document.fonts && document.fonts.load) {
        document.fonts.load(f.weight + ' 110px "' + f.name + '"', L.text.str).then(function () { if (S.layers[l] === L && L.shape === 'Text') { textCache[l] = null; sendTable(l, textFor(l)); } }, function () { /* keeps the fallback */ });
      }
      send(L.mod ? { t: 'script', l: l, src: L.script } : { t: 'noscript', l: l });
      return;
    }
    sendTable(l, getPolys(L.shape));
    send(L.mod ? { t: 'script', l: l, src: L.script } : { t: 'noscript', l: l });
  }
  /* shapes added to a layer for its scripts to read with shape(k, t); 1024 points each */
  function sendAdds(l) {
    var A = S.layers[l].adds || [];
    for (var k = 0; k < 4; k++) {
      var nm = A[k], ok = nm && (Shapes.lib[nm] || (S.custom && S.custom[nm]));
      send(ok ? { t: 'xshape', l: l, k: k, buf: Shapes.toTable(getPolys(nm), 1024), n: 1024 } : { t: 'xshape', l: l, k: k, buf: new Float32Array(4), n: 0 });
    }
  }
  /* Grid position squares, typed the way chess writes them: A4, E 7, e7, H1 ... (file a-h, rank 1-8), any separators */
  function parseSquares(txt) {
    var out = [], re = /([a-hA-H])\s*([1-8])/g, m;
    while ((m = re.exec(String(txt || ''))) && out.length < 64) out.push((m[1].toLowerCase().charCodeAt(0) - 97) + (+m[2] - 1) * 8);
    return out;
  }
  function sendGrid(l) { var G = S.layers[l].grid || []; for (var s = 0; s < 8; s++) send({ t: 'grid', l: l, s: s, sq: parseSquares(G[s]) }); }
  function camSource() { var out = ''; ScriptLib.forEach(function (c) { c.items.forEach(function (it) { if (it.name === 'Fly around') out = it.code; }); }); return out; }
  function sendStack(l) { var L = S.layers[l]; send({ t: 'stack', l: l, mode: L.stackMode, beats: L.stackBeats, items: L.stack.map(function (q) { return { src: q.code, vals: q.vals || {} }; }) }); }
  function sendLfo(i) {
    var o = S.lfos[i];
    send({ t: 'lfo', i: i, on: o.on, shape: o.shape, bi: o.bi, sync: o.sync, hz: o.hz, beats: LFO_DIV[o.div][1], inv: o.inv, reset: o.reset, phase: o.phase, fine: o.fine, kt: o.kt, gain: o.gain, rgain: o.rgain,
      env: o.env, dly: o.dly, att: o.att, dec: o.dec, sus: o.sus, rel: o.rel, curve: o.curve, hp: o.hp, lp: o.lp, len: o.len, loop: o.loop, pts: o.pts, src: o.src, cc: o.cc, smooth: o.smooth, amp: o.amp, dc: o.dc,
      dests: o.dests.map(function (d) { var p = PARAMS[d.a]; return { a: d.a, amt: d.amt, min: p.min, max: p.max, log: p.log ? 1 : 0, pow: p.pow || 0, disc: p.disc || p.dec === 0 ? 1 : 0 }; }).filter(function (d) { return !PARAMS[d.a].bool; }) });
  }
  /* the timeline plays inside the engine: send it the lanes, notes, loop and length, and each layer's script pins */
  var songT = 0, pinSig = ['', '', '', ''];
  function songNow() {
    clearTimeout(songT); songT = 0;
    if (!started) return;
    var CV = { ease: 0, linear: 1, hold: 2 };
    send({ t: 'song', bars: S.bars, loopOn: S.loop.on, loopA: S.loop.a, loopB: S.loop.b,
      lanes: S.lanes.map(function (ln) {
        /* a curve is sent to the engine as short straight steps (8 per beat, at least 12 per curve) */
        var p = PARAMS[ln.a], k = [], ks = ln.keys.slice().sort(function (x, y) { return x.t - y.t; });
        ks.forEach(function (q, i) {
          var nx = ks[i + 1];
          if (q.c === 'curve' && nx && nx.t > q.t) { var m = Math.max(12, Math.ceil((nx.t - q.t) * 8)); for (var j = 0; j < m; j++) { var f = j / m; k.push(q.t + (nx.t - q.t) * f, j ? curveVal(ln.a, q, nx, f) : q.v, 1); } }
          else k.push(q.t, q.v, CV[q.c] || 0);
        });
        return { a: ln.a, i: p.bool ? 2 : p.disc ? 1 : 0, keys: k };
      }).concat(fxPinLanes()),
      notes: S.layers.map(function (L) { var k = []; L.notes.forEach(function (n) { k.push(n.t, n.d, n.n); }); return k; }) });
    for (var l = 0; l < NL; l++) {
      var sig = JSON.stringify(S.layers[l].pins);
      if (sig !== pinSig[l]) { pinSig[l] = sig; send({ t: 'pins', l: l, pins: S.layers[l].pins.map(function (q) { return { t: q.t, e: q.e > q.t ? q.e : -1, src: q.code, vals: q.vals || {} }; }) }); }
    }
  }
  function sendSong() { if (!songT) songT = setTimeout(songNow, 60); }
  /* Audio react and a layer's React listen to the input; in the app that means opening the microphone (it is never
     opened at launch unless one of them, or an Audio input layer, is in use) */
  function reactInUse() { return gp(66) >= 0.5 || gp(539) >= 0.5 || [572, 575, 578, 581].some(function (a) { return gp(a) >= 0.5; }); }
  function wantMic() { if (NATIVE) send({ t: 'mic' }); else startInput(); }
  function pushAll() {
    var buf = new Float32Array(NP), a;
    for (a in S.params) buf[a] = S.params[a];
    send({ t: 'all', buf: buf });
    for (var i = 0; i < NMOD; i++) sendLfo(i);
    send({ t: 'cam', src: camSource() });
    for (var l = 0; l < NL; l++) {
      sendAdds(l); sendGrid(l);
      if (S.layers[l].shape === 'Script' || S.layers[l].shape === 'Audio input') { var n = Math.round(gp(LB(l) + 3)); send({ t: 'tab', l: l, buf: Shapes.toTable(Shapes.lib.Circle.polys, n), n: n }); }
      sendSource(l); sendStack(l);
    }
    pinSig = ['', '', '', '']; songNow();
    if (reactInUse()) wantMic();
  }
  function startAudio() {
    if (NATIVE) { started = true; audioMode = 'native'; pushAll(); trackRestore(); return Promise.resolve(); }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.reject(new Error('Sound is not available here.'));
    if (ctx) { try { if (spNode) { spNode.onaudioprocess = null; spNode.disconnect(); } if (node) node.disconnect(); ctx.close(); } catch (e) { /* already closed */ } }
    ctx = null; node = null; eng = null; spNode = null; input.stream = null; input.src = null;
    try { ctx = new AC({ sampleRate: S.rate, latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
    gain = ctx.createGain(); gain.gain.value = S.ui.monitor ? 1 : 0; gain.connect(ctx.destination);
    var viaWorklet;
    if (!(ctx.audioWorklet && window.AudioWorkletNode)) viaWorklet = new Promise(function (res, rej) { rej(new Error('no worklet')); });
    else {
      var url = URL.createObjectURL(new Blob(['const Engine=(' + VSEngineFactory.toString() + ')();\n' + WORKLET_TAIL], { type: 'application/javascript' }));
      viaWorklet = ctx.audioWorklet.addModule(url).then(function () {
        node = new AudioWorkletNode(ctx, 'vectasonic', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        node.port.onmessage = function (e) { onEngine(e.data); };
        node.connect(gain); audioMode = 'worklet';
      });
    }
    return viaWorklet.catch(function () {
      node = null;
      var E = VSEngineFactory(); eng = new E(ctx.sampleRate); eng.post = function (m) { onEngine(m); };
      spNode = ctx.createScriptProcessor(2048, 2, 2);
      var mine = eng;
      spNode.onaudioprocess = function (ev) { if (eng !== mine) return; var o = ev.outputBuffer, n = ev.inputBuffer; eng.process(o.getChannelData(0), o.getChannelData(1), o.length, n.getChannelData(0), n.numberOfChannels > 1 ? n.getChannelData(1) : n.getChannelData(0)); };
      spNode.connect(gain); audioMode = 'fallback';
    }).then(function () {
      started = true; pushAll(); startLink(); trackRestore();
      return ctx.state === 'suspended' ? ctx.resume() : null;
    });
  }
  var hooks = { track: function () {}, chain: function () {}, script: function () {}, beat: function () {}, midi: function () {}, input: function () {}, wipe: function () {} };
  function onEngine(m) {
    if (m.t === 'viz') {
      if (m.buf && Scope.q.length < 8) { Scope.q.push(m.buf); Scope.qt.push(performance.now()); }
      if (typeof m.beat === 'number') {
        /* note when the engine's position arrived and how fast it is moving, so the playhead can glide between reports */
        var nowT = performance.now();
        if (TL.ebAt && m.beat > TL.ebeat && nowT > TL.ebAt) { var r = (m.beat - TL.ebeat) / (nowT - TL.ebAt); if (r < 0.05) TL.ebRate = TL.ebRate ? TL.ebRate * 0.8 + r * 0.2 : r; }
        TL.ebeat = m.beat; TL.ebAt = nowT;
      }
      if (typeof m.ext === 'boolean') link.ext = m.ext;
      /* inside a host the transport belongs to the host, so follow what the engine reports */
      if (NATIVE && typeof m.playing === 'boolean' && m.playing !== TL.playing && performance.now() - TL.asked > 400) { TL.playing = m.playing; if (hooks.reload) hooks.reload(); }
      return;
    }
    if (m.t === 'stack') { S.layers[m.l].stackErr = m.errs || []; hooks.script(m.l); return; }
    if (m.t === 'script') {
      var L = S.layers[m.l];
      if (m.pin) return;
      L.status = m.ok ? 'running' : m.err; if (m.ok) L.kind = m.kind;
      if (m.ok) {
        /* a factory preset may set slider values before the script has reported its sliders: keep those once */
        var old = {}, keep = L.sv === true; L.sv = false; (L.sliders || []).forEach(function (s, i) { old[s.name] = gp(SLA(m.l, i)); });
        L.sliders = m.sliders;
        m.sliders.forEach(function (s, i) { setParam(SLA(m.l, i), old[s.name] !== undefined ? old[s.name] : keep ? gp(SLA(m.l, i)) : (s.def - s.min) / ((s.max - s.min) || 1), true); });
      }
      hooks.script(m.l);
    }
  }

  /* ---------- scope renderer ---------- */
  var Scope = { q: [], qt: [], cv: null, c: null, W: 0, H: 0, dpr: 1, dirty: true, seg: [], cnt: new Int32Array(56), last: [], mask: 0x3FFF,   /* the app starts by sending every channel */
    pool: [], poolAt: 0 };
  for (var pi = 0; pi < 10; pi++) Scope.pool.push(new Float32Array(VB * 14));   /* reused for every block: no garbage per frame */

  /* ---------- scope performance: automatic quality ----------
     The scope measures what each frame costs and how evenly frames arrive. When the device cannot keep up (or iOS reports
     Low Power Mode or heat) it draws at a lower resolution, then at 30 frames a second; when there is room again it goes
     back up. Every point of every block is still drawn: the waveform is never thinned. Audio runs in its own thread
     (in the app process) and is never slowed by drawing. Battery saver fixes the lowest step. */
  var PERF_STEPS = [{ dpr: 2, fps: 60 }, { dpr: 1.5, fps: 60 }, { dpr: 1, fps: 60 }, { dpr: 1, fps: 30 }];
  var Perf = { level: 0, sysMin: 0, ema: 0, over: 0, calm: 0, jank: [], lastAt: 0 };
  var Stats = window.__vsStats = { blocks: 0, frames: 0, drawMs: 0, drawWorst: 0, jank: 0, ageMs: 0, ipcMs: 0, latencyMs: 0, latencyWorst: 0, level: 0, skippedMask: 0 };
  function perfStep() { return Math.max(Perf.level, Perf.sysMin, S.ui && S.ui.saver ? 3 : 0); }
  function perfSys(lowPower, thermal) {
    var m = lowPower ? 2 : 0; if (thermal >= 3) m = 3; else if (thermal >= 2) m = Math.max(m, 2);
    if (m !== Perf.sysMin) { Perf.sysMin = m; Scope.dirty = true; }
  }
  function perfFrame(costMs, gapMs, step) {
    var target = 1000 / PERF_STEPS[step].fps, budget = target * 0.45;
    Perf.ema = Perf.ema ? Perf.ema * 0.9 + costMs * 0.1 : costMs;
    Perf.jank.push(gapMs > target * 1.6 ? 1 : 0); if (Perf.jank.length > 60) Perf.jank.shift();
    var jank = 0; for (var i = 0; i < Perf.jank.length; i++) jank += Perf.jank[i];
    Stats.frames++; Stats.drawMs = Perf.ema; Stats.jank = jank; if (costMs > Stats.drawWorst) Stats.drawWorst = costMs;
    if (Perf.ema > budget || jank >= 20) { Perf.calm = 0; if (++Perf.over > 45 && Perf.level < 3) { Perf.level++; Perf.over = 0; Perf.jank = []; Scope.dirty = true; } }
    else { Perf.over = 0; if (Perf.ema < budget * 0.3 && jank === 0) { if (++Perf.calm > 300 && Perf.level > 0) { Perf.level--; Perf.calm = 0; Scope.dirty = true; } } else Perf.calm = 0; }
    Stats.level = perfStep();
  }
  /* the channels the current view draws: quad 12, stack 3 per shown layer, solo 3, master 2 (the app sends only these) */
  function scopeMask() {
    var m = 0, l;
    if (S.view === 'quad') m = 0xFFF;
    else if (S.view === 'stack') { for (l = 0; l < NL; l++) if (gp(LB(l)) > 0.001 && gp(LB(l) + 97) >= 0.5) m |= 7 << (l * 3); }
    else if (S.view === 'solo') m = 7 << (S.sel * 3);
    else m = 3 << 12;
    return m || (3 << 12);
  }
  function b64bytes(s) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
    var b = atob(s), u = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u;
  }
  /* blocks from the app: n blocks, each the channels in `mask`, 1024 floats per channel */
  function vizN(s, n, mask, beat, playing, ext, ageMs, sentAt) {
    if ((mask & Scope.mask) !== Scope.mask) { Stats.skippedMask += n; return; }   /* sent for a view that just changed */
    var u = b64bytes(s), f = new Float32Array(u.buffer, u.byteOffset, u.byteLength >> 2), off = 0, now = performance.now();
    if (typeof ageMs === 'number') Stats.ageMs = ageMs;
    if (typeof sentAt === 'number') Stats.ipcMs = Math.max(0, Date.now() - sentAt);
    var before = (Stats.ageMs || 0) + (Stats.ipcMs || 0);   /* how old the newest block already is when it reaches the page */
    for (var j = 0; j < n; j++) {
      var dst = Scope.pool[Scope.poolAt];
      for (var ch = 0; ch < 14; ch++) if (mask & (1 << ch)) { dst.set(f.subarray(off, off + VB), ch * VB); off += VB; }
      if (Scope.q.length < 8) { Scope.q.push(dst); Scope.qt.push(now - before); Scope.poolAt = (Scope.poolAt + 1) % Scope.pool.length; }
      Stats.blocks++;
    }
    onEngine({ t: 'viz', beat: beat, playing: playing, ext: !!ext });
    var tn = performance.now();
    if (tn - rafAt > 40) { Stats.fallback = (Stats.fallback || 0) + 1; render(tn); }
  }
  /* 7 brightness steps (the last is the faint retrace) by 8 hue steps for the gradient */
  for (var bi = 0; bi < 56; bi++) Scope.seg.push(null);
  for (bi = 0; bi < 5; bi++) Scope.last.push({ x: 0, y: 0, ok: false });
  function rects() {
    var W = Scope.W, H = Scope.H, p = 8 * Scope.dpr, g = 8 * Scope.dpr;
    if (S.view === 'quad') { var w = (W - 2 * p - g) / 2, hh = (H - 2 * p - g) / 2; return [[p, p, w, hh], [p + w + g, p, w, hh], [p, p + hh + g, w, hh], [p + w + g, p + hh + g, w, hh]]; }
    return [[p, p, W - 2 * p, H - 2 * p]];
  }
  /* ---------- GPU scope (WebGL) ----------
     Every line segment of a trace goes to the GPU in one batch: each segment is a quad whose pixels are lit by their
     distance from the segment (a sharp core pass and a soft glow pass), added together like phosphor. Persistence is a
     translucent black quad over the kept picture. The same segments, buckets, colours and brightness as the 2D canvas
     (kept as the fallback), at far less cost on a large iPad screen. */
  var GLS = null;
  function glInit(cv) {
    var g = null;
    try { g = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false, powerPreference: 'high-performance' }); } catch (e) { g = null; }
    if (!g) return null;
    var ext = g.getExtension('ANGLE_instanced_arrays'); if (!ext) return null;
    function sh(type, src) { var o = g.createShader(type); g.shaderSource(o, src); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; }
    function prog(vs, fs) { var o = g.createProgram(); g.attachShader(o, sh(g.VERTEX_SHADER, vs)); g.attachShader(o, sh(g.FRAGMENT_SHADER, fs)); g.linkProgram(o); if (!g.getProgramParameter(o, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(o)); return o; }
    try {
      var line = prog(
        'attribute vec2 corner; attribute vec4 seg; attribute vec4 col; attribute vec2 wf; uniform vec2 res;' +
        'varying vec2 vp; varying vec4 vseg; varying vec4 vcol; varying vec3 vw;' +
        'void main(){ vec2 a = seg.xy, b = seg.zw, d = b - a; float len = length(d); vec2 dir = len > 0.0001 ? d / len : vec2(1.0, 0.0); vec2 nrm = vec2(-dir.y, dir.x);' +
        ' float hw = wf.x + 1.0; float rnd = (len < 2.0 * wf.x || wf.y > 0.5) ? 1.0 : 0.0;' +
        ' vec2 pos = mix(a, b, corner.x) + dir * (corner.x * 2.0 - 1.0) * hw * rnd + nrm * corner.y * hw;' +
        ' vp = pos; vseg = seg; vcol = col; vw = vec3(wf.x, wf.y, rnd); gl_Position = vec4(pos.x / res.x * 2.0 - 1.0, 1.0 - pos.y / res.y * 2.0, 0.0, 1.0); }',
        'precision highp float; varying vec2 vp; varying vec4 vseg; varying vec4 vcol; varying vec3 vw;' +
        'void main(){ vec2 pa = vp - vseg.xy, ba = vseg.zw - vseg.xy; float h = dot(pa, ba) / max(dot(ba, ba), 0.000001); h = vw.z > 0.5 ? clamp(h, 0.0, 1.0) : h;' +
        ' float d = length(pa - ba * h), a = vw.y > 0.5 ? pow(max(0.0, 1.0 - d / vw.x), 2.0) : clamp(vw.x + 0.5 - d, 0.0, 1.0);' +
        ' gl_FragColor = vec4(vcol.rgb, vcol.a * a); }');
      var fill = prog('attribute vec2 corner; void main(){ gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0); }', 'precision mediump float; uniform vec4 c; void main(){ gl_FragColor = c; }');
    } catch (e) { return null; }
    var quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, quad);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 0, 1, 1, -1, 1, 1]), g.STATIC_DRAW);
    var full = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, full); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), g.STATIC_DRAW);
    var inst = g.createBuffer();
    return { g: g, ext: ext, line: line, fill: fill, quad: quad, full: full, inst: inst, data: new Float32Array(10 * 16384), n: 0,
      L: { corner: g.getAttribLocation(line, 'corner'), seg: g.getAttribLocation(line, 'seg'), col: g.getAttribLocation(line, 'col'), wf: g.getAttribLocation(line, 'wf'), res: g.getUniformLocation(line, 'res') },
      F: { corner: g.getAttribLocation(fill, 'corner'), c: g.getUniformLocation(fill, 'c') } };
  }
  function glFill(r, gg, b, a, sub) {
    var G = GLS, g = G.g; g.useProgram(G.fill); g.bindBuffer(g.ARRAY_BUFFER, G.full);
    g.enableVertexAttribArray(G.F.corner); g.vertexAttribPointer(G.F.corner, 2, g.FLOAT, false, 0, 0); G.ext.vertexAttribDivisorANGLE(G.F.corner, 0);
    g.disable(g.SCISSOR_TEST); g.enable(g.BLEND);
    if (sub) { g.blendEquation(g.FUNC_REVERSE_SUBTRACT); g.blendFunc(g.ONE, g.ONE); } else { g.blendEquation(g.FUNC_ADD); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); }
    g.uniform4f(G.F.c, r, gg, b, a); g.drawArrays(g.TRIANGLES, 0, 6); g.blendEquation(g.FUNC_ADD);
  }
  function glPush(x0, y0, x1, y1, r, gg, b, a, hw, soft) {
    var G = GLS, d = G.data, k = G.n * 10;
    if (k + 10 > d.length) { var nd = new Float32Array(d.length * 2); nd.set(d); G.data = d = nd; }
    d[k] = x0; d[k + 1] = y0; d[k + 2] = x1; d[k + 3] = y1; d[k + 4] = r; d[k + 5] = gg; d[k + 6] = b; d[k + 7] = a; d[k + 8] = hw; d[k + 9] = soft; G.n++;
  }
  function glFlush(rect) {
    var G = GLS, g = G.g, L = G.L; if (!G.n) return;
    g.useProgram(G.line); g.uniform2f(L.res, Scope.W, Scope.H);
    g.enable(g.SCISSOR_TEST); g.scissor(Math.floor(rect[0]), Math.floor(Scope.H - rect[1] - rect[3]), Math.ceil(rect[2]), Math.ceil(rect[3]));
    g.enable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.blendFunc(g.SRC_ALPHA, g.ONE);
    g.bindBuffer(g.ARRAY_BUFFER, G.quad); g.enableVertexAttribArray(L.corner); g.vertexAttribPointer(L.corner, 2, g.FLOAT, false, 0, 0); G.ext.vertexAttribDivisorANGLE(L.corner, 0);
    g.bindBuffer(g.ARRAY_BUFFER, G.inst); g.bufferData(g.ARRAY_BUFFER, G.data.subarray(0, G.n * 10), g.STREAM_DRAW);
    [[L.seg, 4, 0], [L.col, 4, 16], [L.wf, 2, 32]].forEach(function (q) { g.enableVertexAttribArray(q[0]); g.vertexAttribPointer(q[0], q[1], g.FLOAT, false, 40, q[2]); G.ext.vertexAttribDivisorANGLE(q[0], 1); });
    G.ext.drawArraysInstancedANGLE(g.TRIANGLES, 0, 6, G.n);
    G.n = 0;
  }
  /* hue (degrees), lightness (%) to 0..1 RGB, as hsl(h, 100%, l) */
  var hslOut = [0, 0, 0];
  function hsl(h, l) { l /= 100; var a = Math.min(l, 1 - l); for (var i = 0; i < 3; i++) { var n = [0, 8, 4][i], k = (n + h / 30) % 12; hslOut[i] = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); } return hslOut; }
  function drawTrace(buf, ch, r, hue, bright) {
    var c = Scope.c, an = gp(2), dpr = Scope.dpr, xs = ch < 4 ? ch * 3 * VB : 12 * VB, ys = xs + VB, bs = ch < 4 ? xs + 2 * VB : -1;
    var blankOn = ch < 4 && gp(LB(ch) + 15) >= 0.5;
    var cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2, sc = Math.min(r[2], r[3]) / 2 * 0.94, jit = an * 1.1 * dpr, bk = an * 0.12 / dpr;
    /* Gradient hue: the colour changes from left to right across the scope. Each scope: around the layer's own hue.
       Combined: every layer shares one gradient, centred on layer 1's hue. */
    var gmode = Math.round(gp(7)), HB = gmode ? 8 : 1, gspread = gp(8), gdrift = gp(9) ? performance.now() / 1000 * gp(9) * 90 : 0, gx0 = cx - sc, gw = HB / (2 * sc);
    if (gmode === 2) hue = gp(113);
    var last = Scope.last[ch], seg = Scope.seg, cnt = Scope.cnt, px = last.x, py = last.y, ok = last.ok, i, b, k, s, hb, q;
    cnt.fill(0);
    for (i = 0; i < VB; i++) {
      var x = cx + buf[xs + i] * sc, y = cy - buf[ys + i] * sc;
      if (bs >= 0 && buf[bs + i] > 2.5) { ok = false; continue; }
      if (jit) { x += (Math.random() - 0.5) * jit; y += (Math.random() - 0.5) * jit; }
      hb = 0; if (HB > 1) { hb = ((x - gx0) * gw) | 0; if (hb < 0) hb = 0; else if (hb > 7) hb = 7; }
      if (bs >= 0 && buf[bs + i] > 1.5) { q = 5 * 8 + hb; s = seg[q] || (seg[q] = new Float32Array(VB * 4)); k = cnt[q]++ * 4; s[k] = x; s[k + 1] = y; s[k + 2] = x + 0.5; s[k + 3] = y; }
      else if (ok) {
        if (bs >= 0 && buf[bs + i] > 0.5) b = blankOn ? (an > 0.6 ? 6 : -1) : 5;
        else { var a = 1 / (1 + (Math.abs(x - px) + Math.abs(y - py)) * bk); b = Math.min(5, (a * 6) | 0); if (bs >= 0 && buf[bs + i] < 0) { b = buf[bs + i] < -0.85 ? -1 : Math.round(b * (1 + buf[bs + i])); } }
        if (b >= 0) { q = b * 8 + hb; s = seg[q] || (seg[q] = new Float32Array(VB * 4)); k = cnt[q]++ * 4; s[k] = px; s[k + 1] = py; s[k + 2] = x; s[k + 3] = y; }
      }
      px = x; py = y; ok = true;
    }
    last.x = px; last.y = py; last.ok = ok;
    var th = gp(5) * dpr * 0.75 * (1 + an * 0.4), glow = Math.min(1, gp(4) + an * 0.3), light = 55 + an * 10, core = Math.min(1, Scope.fade * 1.7 + 0.08);
    if (GLS) {
      for (var gpass = 0; gpass < 2; gpass++) {
        if (gpass === 0 && glow < 0.03) continue;
        var hwid = (gpass === 0 ? th * (2 + 3.5 * glow) : th) / 2;
        for (b = 0; b < 7; b++) for (hb = 0; hb < HB; hb++) {
          q = b * 8 + hb; var gn = cnt[q]; if (!gn) continue;
          var gal = Math.min(1, (b === 6 ? (an - 0.6) * 0.15 : (b + 0.6) / 6) * bright * core * (gpass === 0 ? 0.16 * glow * 2.2 : 1));
          var ghh = HB > 1 ? (((hue + gspread * ((hb + 0.5) / 8 - 0.5) + gdrift) % 360) + 360) % 360 : hue, rgb = hsl(ghh, light), cr = rgb[0], cg = rgb[1], cb = rgb[2];
          s = seg[q];
          for (k = 0; k < gn * 4; k += 4) glPush(s[k], s[k + 1], s[k + 2], s[k + 3], cr, cg, cb, gal, Math.max(0.5, hwid), gpass === 0 ? 1 : 0);
        }
      }
      glFlush(r);
      return;
    }
    c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip();
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      if (pass === 0 && glow < 0.03) continue;
      c.lineWidth = pass === 0 ? th * (2 + 3.5 * glow) : th;
      for (b = 0; b < 7; b++) for (hb = 0; hb < HB; hb++) {
        q = b * 8 + hb; var n = cnt[q]; if (!n) continue;
        var al = (b === 6 ? (an - 0.6) * 0.15 : (b + 0.6) / 6) * bright * core * (pass === 0 ? 0.16 * glow : 1);
        var hh = HB > 1 ? (((hue + gspread * ((hb + 0.5) / 8 - 0.5) + gdrift) % 360) + 360) % 360 : hue;
        c.strokeStyle = 'hsla(' + hh.toFixed(0) + ',100%,' + light + '%,' + Math.min(1, al).toFixed(3) + ')';
        c.beginPath(); s = seg[q];
        for (k = 0; k < n * 4; k += 4) { c.moveTo(s[k], s[k + 1]); c.lineTo(s[k + 2], s[k + 3]); }
        c.stroke();
      }
    }
    c.restore();
  }
  function layerActive(l) {
    var anySolo = false, i;
    for (i = 0; i < NL; i++) if (gp(LB(i) + 17) >= 0.5) anySolo = true;
    return gp(LB(l) + 16) >= 0.5 ? false : anySolo ? gp(LB(l) + 17) >= 0.5 : true;
  }
  /* The scope is drawn at most 60 times a second (30 with Battery saver), whatever the screen's refresh rate: a 120 Hz
     iPad no longer does twice the drawing for the same picture. Persistence is time-based, so the trail lasts as long
     at 30, 60 or 120 frames a second. */
  var lastDraw = 0;
  /* Frames normally come from the page's display timer. Inside a host, iOS can slow that timer to a few frames a second
     while the plug-in is still on screen; the app then draws the frame itself when it hands over scope data (see vizN), so
     the scope and the playhead keep moving. */
  var rafAt = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    rafAt = performance.now();
    render(now);
  }
  function render(now) {
    tickTimeline(); tickAnim(); tickChain();
    var c = Scope.c; if (!c && !GLS) return;
    now = now || performance.now();
    var step = perfStep(), minGap = 1000 / PERF_STEPS[step].fps;
    var need = scopeMask();
    if (need !== Scope.mask) { Scope.mask = need; if (hostBridge) try { hostBridge.postMessage({ t: 'scopeMask', m: need }); } catch (e) { /* not in the app */ } }
    if (lastDraw && now - lastDraw < minGap - 2) return;
    var gap = lastDraw ? now - lastDraw : minGap, frames60 = lastDraw ? Math.min(6, gap / (1000 / 60)) : 1;
    lastDraw = now;
    var t0 = performance.now();
    if (Scope.dirty) {
      Scope.dirty = false;
      var cv = Scope.cv, rc = cv.getBoundingClientRect(), dpr = Math.min(PERF_STEPS[step].dpr, window.devicePixelRatio || 1);
      Scope.dpr = dpr; Scope.W = cv.width = Math.max(2, Math.round(rc.width * dpr)); Scope.H = cv.height = Math.max(2, Math.round(rc.height * dpr));
      if (GLS) { GLS.g.viewport(0, 0, Scope.W, Scope.H); GLS.g.clearColor(0, 0, 0, 1); GLS.g.disable(GLS.g.SCISSOR_TEST); GLS.g.clear(GLS.g.COLOR_BUFFER_BIT); }
      else { c.fillStyle = '#000'; c.fillRect(0, 0, Scope.W, Scope.H); }
      Scope.last.forEach(function (o) { o.ok = false; });
    }
    var an = gp(2), pers = Math.min(1, gp(3) * 0.8 + an * 0.3);
    Scope.fade = 1 - Math.pow(1 - (0.6 - 0.53 * pers), frames60);
    if (GLS) { glFill(0, 0, 0, Scope.fade, false); glFill(1.5 / 255, 1.5 / 255, 1.5 / 255, 1, true); }   /* the second takes away the last dim residue 8-bit fading leaves */
    else { c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(0,0,0,' + Scope.fade.toFixed(3) + ')'; c.fillRect(0, 0, Scope.W, Scope.H); }
    var R = rects(), q = Scope.q, l;
    for (var j = 0; j < q.length; j++) {
      var buf = q[j];
      if (S.view === 'quad') for (l = 0; l < NL; l++) drawTrace(buf, l, R[l], gp(LB(l) + 13), gp(LB(l) + 14));
      else if (S.view === 'stack') { for (l = 0; l < NL; l++) if (gp(LB(l)) > 0.001 && gp(LB(l) + 97) >= 0.5) drawTrace(buf, l, R[0], gp(LB(l) + 13), gp(LB(l) + 14) * (layerActive(l) ? 1 : 0.35)); }
      else if (S.view === 'solo') drawTrace(buf, S.sel, R[0], gp(LB() + 13), gp(LB() + 14));
      else drawTrace(buf, 4, R[0], gp(LB() + 13), 1);
      /* audio-to-picture latency of this block: age when collected + bridge + time queued in the page until this frame */
      var lat = now - Scope.qt[j]; Stats.latencyMs = Stats.latencyMs ? Stats.latencyMs * 0.9 + lat * 0.1 : lat;
      if (lat > Stats.latencyWorst) Stats.latencyWorst = lat;
    }
    q.length = 0; Scope.qt.length = 0;
    perfFrame(performance.now() - t0, gap, step);
  }

  /* ---------- timeline ---------- */
  var TL = { playing: false, t0: 0, pos: 0, beat: 0, ebeat: 0, asked: 0, lane: -1, key: -1 };
  /* Effects pins: at a pin's time a layer switches to the effects stored in it (all 8 slots: type, on, settings, auto
     speed). They play as held steps on the timeline, for each setting a pin changes, unless that setting has its own lane. */
  function fxNow(l) { var b = LB(l); return FXO.map(function (o) { return gp(b + o); }); }
  function fxPinLanes() {
    var out = [];
    S.layers.forEach(function (L, l) {
      var pins = (L.fxpins || []).slice().sort(function (a, c) { return a.t - c.t; }); if (!pins.length) return;
      var b = LB(l), base = L.fxBase || fxNow(l);
      FXO.forEach(function (o, j) {
        var a = b + o, p = PARAMS[a]; if (!p || laneOf(a) >= 0) return;
        if (!pins.some(function (q) { return q.fx[j] !== base[j]; })) return;
        var k = [0, base[j], 2]; pins.forEach(function (q, n) {
          if (q.t > 0) k.push(q.t, q.fx[j], 2); else k[1] = q.fx[j];
          /* a pin with an end gives the layer its own effects back there (unless the next pin starts at once) */
          var nx = pins[n + 1]; if (q.e > q.t && (!nx || q.e < nx.t)) k.push(q.e, base[j], 2);
        });
        out.push({ a: a, i: p.bool ? 2 : p.disc ? 1 : 0, keys: k });
      });
    });
    return out;
  }
  function laneOf(a) { for (var i = 0; i < S.lanes.length; i++) if (S.lanes[i].a === a) return i; return -1; }
  function laneValue(ln, b) {
    var k = ln.keys; if (!k.length) return null;
    if (b <= k[0].t) return k[0].v;
    for (var i = 0; i < k.length - 1; i++) {
      var p = k[i], n = k[i + 1];
      if (b < n.t) { if (p.c === 'hold') return p.v; var f = (b - p.t) / ((n.t - p.t) || 1); if (p.c === 'curve') return curveVal(ln.a, p, n, f); if (p.c === 'ease') f = f * f * (3 - 2 * f); return p.v + (n.v - p.v) * f; }
    }
    return k[k.length - 1].v;
  }
  /* Curve points: a cubic Bezier from this point to the next. Its two handles are k.h = [x1, d1, x2, d2]: x is the
     handle's place in time (0 to 1 across the segment), d its height above its own point (in 0-1 parameter units), so
     moving a point carries its handles with it. */
  var CURVE0 = [0.4, 0, 0.6, 0];
  function curveH(k) { var q = k.h; return Array.isArray(q) && q.length === 4 && q.every(function (x) { return isFinite(+x); }) ? q : CURVE0; }
  function curveVal(a, k0, k1, f) {
    var P = PARAMS[a], y0 = clamp(toNorm(P, k0.v), 0, 1), y3 = clamp(toNorm(P, k1.v), 0, 1), q = curveH(k0);
    var x1 = clamp(+q[0], 0, 1), x2 = clamp(+q[2], 0, 1), y1 = y0 + +q[1], y2 = y3 + +q[3], lo = 0, hi = 1, s = f;
    /* the curve's time runs one way (handles stay inside the segment), so find s where it reaches f by halving */
    for (var it = 0; it < 24; it++) { var u = 1 - s, x = 3 * u * u * s * x1 + 3 * u * s * s * x2 + s * s * s; if (x < f) lo = s; else hi = s; s = (lo + hi) / 2; }
    var w = 1 - s, y = w * w * w * y0 + 3 * w * w * s * y1 + 3 * w * s * s * y2 + s * s * s * y3;
    return fromNorm(P, clamp(y, 0, 1));
  }
  /* timeline length is per preset: 16, 32, 64, 96 or 128 bars */
  function syncBars() { BARS = S.bars || 16; BEATS = BARS * 4; }
  function tickTimeline() {
    syncBars();
    if (!TL.playing) return;
    /* the engine plays the timeline; here we only follow its position and show what the lanes are doing */
    /* between the engine's reports (which come less often when the page is busy, for example inside a host), move on at
       the measured speed, never more than half a beat ahead and never backwards except at a jump (loop or seek) */
    var est = TL.ebeat;
    if (TL.ebAt && TL.ebRate) est += Math.min(0.5, (performance.now() - TL.ebAt) * TL.ebRate);
    TL.beat = est < TL.beat && TL.beat - est < 0.5 ? TL.beat : est;
    for (var i = 0; i < S.lanes.length; i++) { var a = S.lanes[i].a, p = PARAMS[a], v = laneValue(S.lanes[i], TL.beat); if (v === null) continue; if (p.bool) v = v >= 0.5 ? 1 : 0; else if (p.disc) v = Math.round(v); hostParam(a, v); }
    hooks.beat();
  }
  var seqLast = [null, null, null, null], pinLast = [null, null, null, null];
  function resetPins() { sendSong(); }
  function setPlaying(on) { if (S.chain && S.chain.withPlay && S.chain.steps.length) { if (on) chainStart(0); else chainStop(); } if (on) pinPreviewEnd(); songNow(); TL.playing = on; TL.asked = performance.now(); TL.beat = TL.ebeat = S.loop.on ? S.loop.a * 4 : 0; TL.ebAt = 0; send({ t: 'play', on: on, pos: 0 }); hooks.beat(); }

  /* ---------- program chain: a list of presets and scripts, each held for 1 to 32 bars before the next one loads ----------
     It counts bars on the timeline while it plays, otherwise at the tempo. MIDI program change n jumps to step n + 1
     (or, with no chain, loads bank preset n + 1). The chain is kept when presets load, like the MIDI map. */
  var CHAIN = { run: false, i: 0, beats: 0, lastT: 0, lastB: -1 }, CHAIN_BARS = [1, 2, 4, 8, 16, 32];
  function chainFind(st) {
    var out = null;
    if (st.kind === 'preset') BANK.forEach(function (pr) { if (pr.name === st.name) out = pr; });
    else if (st.kind === 'user') S.user.forEach(function (pr) { if (pr.name === st.name) out = pr; });
    else ScriptLib.forEach(function (c) { c.items.forEach(function (it) { if (it.name === st.name) out = it; }); });
    return out;
  }
  function chainApply(i) {
    var st = S.chain.steps[i]; if (!st) return;
    var it = chainFind(st); if (!it) return;
    if (st.kind === 'script') {
      var l = st.layer || 0, L = S.layers[l], b = LB(l), gen = /\b(point|gen)\s*\(/.test(it.code);
      L.script = it.code; L.sliders = []; L.status = ''; L.kind = '';
      if (gen) { L.shape = 'Script'; L.mod = false; } else { L.mod = true; if (L.shape === 'Script' || L.shape === 'Audio input' || L.shape === 'Empty') L.shape = 'Star'; }
      setParam(b + 97, 1); sendSource(l); save();
    } else if (it.init) { initAll().then(function () { hooks.reload && hooks.reload(); }); return; }
    else loadPreset(it.data, it.name);
    if (hooks.reload) hooks.reload();
  }
  function chainStart(i) { if (!S.chain.steps.length) return; CHAIN.run = true; CHAIN.i = Math.min(i || 0, S.chain.steps.length - 1); CHAIN.beats = 0; CHAIN.lastT = performance.now(); CHAIN.lastB = -1; chainApply(CHAIN.i); hooks.chain(); }
  function chainStop() { CHAIN.run = false; hooks.chain(); }
  function tickChain() {
    if (!CHAIN.run) return;
    var steps = S.chain.steps; if (!steps.length) { CHAIN.run = false; return; }
    var now = performance.now(), d = (now - CHAIN.lastT) / 60000 * gp(1);
    if (TL.playing) { var b = TL.ebeat; if (CHAIN.lastB >= 0 && b >= CHAIN.lastB) d = b - CHAIN.lastB; CHAIN.lastB = b; } else CHAIN.lastB = -1;
    CHAIN.lastT = now; CHAIN.beats += d > 0 ? d : 0;
    if (CHAIN.i >= steps.length) CHAIN.i = 0;
    var need = (steps[CHAIN.i].bars || 4) * 4;
    if (CHAIN.beats >= need) {
      CHAIN.beats -= need; if (CHAIN.beats > need) CHAIN.beats = 0;
      var nx = CHAIN.i + 1;
      if (nx >= steps.length) { if (!S.chain.loop) { chainStop(); return; } nx = 0; }
      CHAIN.i = nx; chainApply(nx); hooks.chain();
    }
  }
  function chainStatus() {
    var steps = S.chain.steps;
    if (!steps.length) return 'Add steps, then press Start, or let Play start it.';
    if (!CHAIN.run) return 'Stopped. ' + steps.length + ' step' + (steps.length > 1 ? 's' : '') + (S.chain.loop ? ', looping.' : '.');
    var st = steps[CHAIN.i] || steps[0], left = Math.max(0, st.bars * 4 - CHAIN.beats);
    return 'Step ' + (CHAIN.i + 1) + ' of ' + steps.length + ': ' + st.name + ' · next in ' + (left / 4 >= 1 ? (left / 4).toFixed(1) + ' bars' : Math.ceil(left) + ' beats') + '.';
  }
  function programChange(n) {
    var steps = S.chain.steps;
    if (steps.length) { var i = n % steps.length; if (CHAIN.run) { CHAIN.i = i; CHAIN.beats = 0; } chainApply(i); hooks.chain(); return; }
    var list = BANK.filter(function (pr) { return !pr.init; });
    if (list[n]) { loadPreset(list[n].data, list[n].name); if (hooks.reload) hooks.reload(); }
  }

  /* ---------- notes and MIDI ---------- */
  var held = {}, learn = -1, midiOK = NATIVE;   /* native: controllers arrive from the host */
  function noteOn(n) { if (held[n]) return; held[n] = 1; send({ t: 'note', on: 1, n: n }); }
  function noteOff(n) { if (!held[n]) return; delete held[n]; send({ t: 'note', on: 0, n: n }); }
  function onMidi(ev) {
    var d = ev.data, st = d[0] & 0xf0;
    if (st === 0x90 && d[2] > 0) noteOn(d[1]);
    else if (st === 0x80 || (st === 0x90 && d[2] === 0)) noteOff(d[1]);
    else if (st === 0xc0) programChange(d[1]);
    else if (st === 0xe0) setParam(28, ((d[2] << 7 | d[1]) - 8192) / 8192); /* pitch-bend wheel */
    else if (st === 0xb0) {
      if (learn >= 0) { S.midi[d[1]] = learn; learn = -1; save(); hooks.midi(); }
      var a = S.midi[d[1]]; if (a !== undefined && PARAMS[a]) setParam(a, fromNorm(PARAMS[a], d[2] / 127));
    }
  }
  /* a starting map for common controllers; every entry can be changed or removed in the Mod tab */
  var MIDI_DEFAULT = { 1: 500, 7: 0, 20: 100, 21: 200, 22: 300, 23: 400, 24: 101, 25: 201, 26: 301, 27: 401, 73: 177, 75: 178, 79: 179, 72: 180, 74: 122, 71: 123 };
  if (navigator.requestMIDIAccess) {
    try {
      navigator.requestMIDIAccess().then(function (acc) {
        midiOK = true;
        var hook = function () { acc.inputs.forEach(function (inp) { inp.onmidimessage = onMidi; }); };
        hook(); acc.onstatechange = hook; hooks.midi();
      }, function () { /* permission refused */ });
    } catch (e) { /* not allowed in this context */ }
  }

  /* ---------- presets: every setting and all animation, per preset ---------- */
  function snapshot(name) {
    var used = {}; S.layers.forEach(function (L) { if (S.custom[L.shape]) used[L.shape] = S.custom[L.shape]; });
    return JSON.parse(JSON.stringify({ format: 'vectasonic-preset', v: 2, name: name, params: S.params, view: S.view, lanes: S.lanes, loop: S.loop, bars: S.bars, lfos: S.lfos, custom: used,
      layers: S.layers.map(function (L) { return { shape: L.shape, script: L.script, sliders: L.sliders, mod: !!L.mod, text: L.text, notes: L.notes, pins: L.pins, stack: L.stack, stackMode: L.stackMode, stackBeats: L.stackBeats, adds: L.adds || [], grid: L.grid }; }) }));
  }
  function loadPreset(d, name) {
    var keep = { user: S.user, midi: S.midi, ui: S.ui, rate: S.rate, sel: S.sel, tab: S.tab, custom: S.custom, chain: S.chain };
    var n = applyState({ params: d.params, layers: d.layers, lanes: d.lanes, view: d.view, loop: d.loop, bars: d.bars, lfos: d.lfos });
    n.user = keep.user; n.midi = keep.midi; n.chain = keep.chain; n.ui = keep.ui; n.rate = keep.rate; n.sel = keep.sel; n.tab = keep.tab; n.custom = keep.custom;
    if (d.custom) for (var k in d.custom) n.custom[k] = d.custom[k];
    n.preset = name || d.name || '';
    S = n; textCache = [null, null, null, null]; TL.lane = -1; TL.key = -1;
    if (started) pushAll();
    save();
  }
  /* Init: every setting back to its starting value, caches emptied, and a fresh sound engine */
  function initData() {
    var d = defaults(), l, k;
    for (l = 0; l < NL; l++) { d.layers[l].shape = 'Circle'; d.params[100 + l * 100 + 97] = l ? 0 : 1; d.params[100 + l * 100 + 16] = 0; d.params[100 + l * 100 + 7] = 0; d.params[100 + l * 100 + 8] = 0; for (k = 0; k < 8; k++) d.params[100 + l * 100 + 20 + k * 5] = 0; }
    return { format: 'vectasonic-preset', v: 2, name: 'Init', params: d.params, view: 'quad', lanes: [], loop: d.loop, custom: {}, layers: d.layers };
  }
  function initAll() {
    setPlaying(false);
    for (var n in held) send({ t: 'note', on: 0, n: +n });
    held = {}; learn = -1; seqLast = [null, null, null, null]; pinLast = [null, null, null, null];
    S.custom = {}; Scope.q.length = 0; Scope.qt.length = 0; Scope.dirty = true;
    hooks.wipe();
    loadPreset(initData(), 'Init');
    return started ? startAudio() : Promise.resolve();
  }
  var BANK_NAME = 'DMT CYMATICS', BANK = (function () {
    var base = defaults();
    function libCode(n) { var out = ''; ScriptLib.forEach(function (c) { c.items.forEach(function (it) { if (it.name === n) out = it.code; }); }); return out; }
    function mk(name, spec) {
      var p = JSON.parse(JSON.stringify(base.params)), layers = [], lanes = [];
      for (var l = 0; l < NL; l++) {
        var b = 100 + l * 100, d = spec.L[l], k;
        p[b + 16] = d ? 0 : 1; p[b + 97] = d ? 1 : 0; p[b + 7] = p[b + 8] = 0; for (k = 0; k < 8; k++) p[b + 20 + k * 5] = 0;
        var L = { shape: d ? d.shape : 'Circle', script: d ? (d.lib ? libCode(d.lib) : d.script || SCRIPT0) : SCRIPT0, sliders: [], mod: !!(d && d.mod), notes: [], pins: [], fxpins: [], stack: (d && d.stack || []).map(function (q) { var nm = typeof q === 'string' ? q : q[0]; return { name: nm, code: libCode(nm), vals: typeof q === 'string' ? {} : q[1] || {} }; }), stackMode: d && d.stackMode || 'par', stackBeats: d && d.stackBeats || 4, adds: d && d.adds ? d.adds.slice(0, 4) : [], grid: d && d.grid ? d.grid.concat(['', '', '', '', '', '', '', '']).slice(0, 8) : ['', '', '', '', '', '', '', ''],
          text: d && d.text ? d.text : { str: 'VEKTUR SONIC', font: 'Vector', depth: 0 } };
        if (d) {
          var lib = Shapes.lib[d.shape]; if (lib && lib.d3) { p[b + 7] = Math.round(lib.ax * 57.3); p[b + 8] = Math.round(lib.ay * 57.3); }
          for (k in d.p || {}) { p[b + +k] = d.p[k]; if (+k >= 60 && +k <= 75) L.sv = true; }
          (d.fx || []).forEach(function (f, s) { var o = b + 20 + s * 5; p[o] = f[0]; p[o + 1] = 1; p[o + 2] = f[1]; p[o + 3] = f[2]; p[o + 4] = f[3]; if (f.length > 4) p[b + 89 + s] = f[4]; });
          L.notes = (d.notes || []).map(function (q) { return { t: q[0], d: q[1], n: q[2] }; });
          L.pins = (d.pins || []).map(function (q) { return { t: q[0], name: q[1], code: q[1] === 'Script off' ? '' : libCode(q[1]), vals: q[2] || {} }; });
        }
        layers.push(L);
      }
      for (k in spec.g || {}) p[k] = spec.g[k];
      (spec.lanes || []).forEach(function (ln) { lanes.push({ a: ln[0], keys: ln[1].map(function (q) { return { t: q[0], v: q[1], c: ln[2] || 'ease' }; }) }); });
      return { name: name, group: spec.group || 'Cymatics', data: { format: 'vectasonic-preset', v: 2, name: name, params: p, view: spec.view || 'stack', lanes: lanes, custom: {}, bars: spec.bars || 16, lfos: spec.lfos || [],
        loop: spec.loop ? { on: true, a: spec.loop[0], b: spec.loop[1] } : { on: false, a: 0, b: 4 }, layers: layers } };
    }
    /* note helpers for the sequenced presets */
    function every(from, to, step, len, n) { var o = []; for (var t = from; t < to - 1e-9; t += step) o.push([t, len, n]); return o; }
    var CI = 'Cinematic intros', EM = 'Electronic music', SM = 'Science and motion';
    var acid = (function () { var ps = [45, 45, 57, 45, 48, 45, 60, 52, 45, 57, 45, 43, 45, 48, 52, 57, 45, 45, 57, 45, 50, 45, 62, 53, 45, 57, 45, 43, 47, 50, 53, 59], o = []; ps.forEach(function (n, i) { if (i % 8 !== 3) o.push([i * 0.25, i % 8 === 6 ? 0.5 : 0.25, n]); }); return o; })();
    var TXT = function (str, font, depth) { return { str: str, font: font || 'Vector', depth: depth || 0 }; };
    var SG = 'Signal glyphs', LF = function (o) { return Object.assign({ on: true, shape: 0, bi: true, sync: true, hz: 1, div: 5, dests: [] }, o); };
    var GLOBE = { shape: 'Wire globe', p: { 0: 0.95, 1: 82.5, 3: 512, 14: 0.3, 16: 1 }, fx: [[3, 0.53, 0.5, 0], [3, 0.52, 0, 0]] };
    var MORE = [
      ['Radar sweep', { group: 'Spirals', view: 'solo', g: { 1: 110, 3: 0.55 }, L: [{ shape: 'Script', lib: 'Radar engine', p: { 1: 55, 3: 2048, 13: 120, 108: 30 } }] }],
      ['Spiral engine', { group: 'Spirals', view: 'solo', g: { 1: 110, 3: 0.5 }, L: [{ shape: 'Script', lib: 'Spiral engine', p: { 1: 82.5, 3: 2048, 13: 150, 60: 7.5 / 31.5, 63: 0.5 + 0.1 / 8, 66: 0.25, 67: 0.75, 69: 0.3, 70: 0.5 + 0.08 / 4, 71: 0.5, 72: 0.5 + 0.12 / 4, 74: 0.5 + 0.05 / 4, 75: 0.6 } }] }],
      ['Trench run', { group: 'Flight and objects', view: 'stack', g: { 1: 132, 3: 0.35 }, L: [{ shape: 'Script', lib: 'Trench flight', p: { 1: 55, 3: 2048, 13: 130, 60: 1 / 3 } }, { shape: 'Script', lib: 'Trench flight', p: { 0: 0.7, 1: 82.5, 3: 1024, 13: 200, 60: 2 / 3 } }, { shape: 'Script', lib: 'Trench flight', p: { 0: 0.6, 1: 110, 3: 256, 13: 345, 60: 1 } }] }],
      ['Tesseract turning', { group: 'Flight and objects', view: 'solo', g: { 1: 100, 3: 0.5 }, L: [{ shape: 'Script', lib: 'Tesseract', p: { 1: 55, 3: 2048, 13: 185, 107: 20, 108: 30 }, fx: [[3, 0.56, 0.4, 0]] }] }],
      ['Cube into a cross', { group: 'Flight and objects', view: 'solo', g: { 1: 96, 3: 0.5 }, L: [{ shape: 'Script', lib: 'Cube unfolding', p: { 1: 82.5, 3: 1024, 13: 140, 107: 35, 108: -30 } }] }],
      ['Wire head', { group: 'Flight and objects', view: 'solo', g: { 1: 90, 3: 0.55 }, L: [{ shape: 'Wire head', p: { 1: 40, 3: 4096, 13: 0, 10: 1.25, 11: 1.25, 12: 1.25 }, fx: [[3, 0.54, 0.4, 0]] }] }],
      ['Lorenz butterfly', { group: 'Fractals and attractors', view: 'solo', g: { 1: 100, 3: 0.6 }, L: [{ shape: 'Script', lib: 'Attractor', p: { 1: 40, 3: 2048, 13: 30, 108: 25 }, fx: [[3, 0.53, 0.4, 0]] }] }],
      ['Snowflake morph', { group: 'Fractals and attractors', view: 'solo', g: { 1: 110, 3: 0.5 }, L: [{ shape: 'Script', lib: 'Fractal generator', p: { 1: 55, 3: 2048, 13: 195 } }] }],
      ['Endless fractal zoom', { group: 'Fractals and attractors', view: 'solo', g: { 1: 104, 3: 0.55 }, L: [{ shape: 'Script', lib: 'Fractal zoom', p: { 1: 55, 3: 2048, 13: 280 } }] }],
      ['Cube formation', { group: 'Duplicate and explode', view: 'solo', g: { 1: 120, 3: 0.5 }, L: [{ shape: 'Cube', p: { 1: 220, 3: 256, 13: 160, 107: 20, 108: 30 }, fx: [[1, 8 / 15, 0, 0.75, 3.5 / 8]] }] }],
      ['Sixteen hearts', { group: 'Duplicate and explode', view: 'solo', g: { 1: 124, 3: 0.5 }, L: [{ shape: 'Heart', p: { 1: 330, 3: 160, 13: 340 }, fx: [[1, 1, 0, 0.75, 6.5 / 8]] }] }],
      ['Explode and return', { group: 'Duplicate and explode', view: 'solo', g: { 1: 118, 3: 0.45 }, L: [{ shape: 'Icosahedron', p: { 1: 55, 3: 1024, 13: 30 }, fx: [[28, 0.1, 0.6, 0.64, 0.25], [3, 0.55, 0.4, 0]] }] }],
      ['Laser-etched title', { group: 'Cinematic', view: 'solo', g: { 1: 100, 3: 0.55 }, L: [{ shape: 'Text', text: TXT('VEKTUR SONIC', 'Vector', 0), p: { 1: 55, 3: 2048, 13: 10 }, fx: [[29, 3.5 / 12, 0.6, 0.7, 0.4]] }] }],
      ['Code rain', { group: 'Cinematic', view: 'solo', g: { 1: 110, 3: 0.6 }, L: [{ shape: 'Text', text: TXT('VEKTUR', 'Vector', 0), p: { 1: 55, 3: 2048, 13: 125 }, fx: [[29, 4.5 / 12, 0.6, 0.9, 0.3]] }] }],
      ['Polar tunnel', { group: 'Cinematic', view: 'solo', g: { 1: 112, 3: 0.55 }, L: [{ shape: 'Line grating', p: { 1: 55, 3: 2048, 13: 215 }, fx: [[30, 1, 0.9, 0.6, 0.7]] }] }],
      ['Iris on the beat', { group: 'Layer masks', view: 'stack', g: { 1: 118, 3: 0.4 }, L: [{ shape: 'Script', lib: 'Ridgelines', p: { 1: 55, 3: 2048, 13: 140 } }, { shape: 'Script', lib: 'Iris mask', p: { 0: 0.7, 1: 110, 3: 512, 13: 40, 60: 0.0, 61: 0.0, 62: 0.0, 63: 1.0, 64: 0.067, 65: 0.06, 66: 0.625, 67: 0.5 } }] }],
      ['Spotlight', { group: 'Layer masks', view: 'stack', g: { 1: 104, 3: 0.45 }, L: [{ shape: 'Flower of life', p: { 1: 82.5, 3: 2048, 10: 1.35, 11: 1.35, 12: 1.35, 13: 200 } }, { shape: 'Script', lib: 'Spotlight mask', p: { 0: 0.85, 1: 110, 3: 512, 13: 55, 60: 0.0, 61: 0.0, 62: 0.0, 63: 1.0, 64: 0.667, 65: 0.5, 66: 0.097 } }] }],
      ['Heart window', { group: 'Layer masks', view: 'stack', g: { 1: 96, 3: 0.45 }, L: [{ shape: 'Line grating', p: { 1: 55, 3: 2048, 10: 1.2, 11: 1.2, 12: 1.2, 13: 170 }, fx: [[3, 0.53, 0.66, 0]] }, { shape: 'Heart', p: { 0: 0.7, 1: 110, 3: 512, 7: 0, 8: 0, 13: 340, 89: 1 }, fx: [[26, 0, 0, 0], [11, 0.15, 0.25, 0]] }] }],
      ['Keyhole ocean', { group: 'Layer masks', view: 'stack', g: { 1: 92, 3: 0.35 }, L: [{ shape: 'Script', lib: 'Endless ocean', p: { 1: 40, 3: 2048, 13: 200 } }, { shape: 'Script', lib: 'Window mask', p: { 0: 0.6, 1: 110, 3: 512, 13: 30, 60: 0.0, 61: 0.0, 62: 1.0, 63: 1.0, 64: 0.632, 65: 0.421, 66: 0.6, 67: 0.5, 68: 0.5 } }] }],
      ['Pitched kicks', { group: 'Drums', view: 'solo', g: { 1: 120, 3: 0.5 }, loop: [0, 2], L: [{ shape: 'Script', lib: 'Kick bloom', p: { 1: 110, 3: 512, 13: 20, 77: 0.001, 79: 0, 78: 0.35, 80: 0.3, 98: 24, 99: 0.06 }, notes: [[0, 0.75, 48], [1, 0.75, 48], [2, 0.5, 51], [2.5, 0.5, 46], [3, 0.75, 53], [4, 0.75, 48], [5, 0.5, 48], [5.75, 0.25, 55], [6, 0.75, 51], [7, 0.5, 43], [7.5, 0.5, 46]] }] }],
      ['808 drop', { group: 'Drums', view: 'solo', g: { 1: 140, 3: 0.5 }, loop: [0, 2], L: [{ shape: 'Script', lib: 'Sub orbit', p: { 1: 110, 3: 512, 13: 280, 77: 0.001, 79: 0, 78: 1.4, 80: 0.9, 98: 12, 99: 0.3 }, notes: [[0, 1.5, 48], [1.5, 0.5, 48], [2.5, 1, 55], [4, 1.5, 46], [5.5, 0.5, 46], [6.5, 1.5, 51]] }] }],
      ['Hard kick', { group: 'Drums', view: 'solo', g: { 1: 132, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Kick seed', p: { 1: 110, 3: 512, 13: 0, 77: 0.001, 79: 0, 78: 0.28, 80: 0.2, 98: 36, 99: 0.025 }, fx: [[2, 0.45, 0.7, 1]], notes: [[0, 0.5, 48], [1, 0.5, 48], [2, 0.5, 48], [3, 0.5, 48], [3.75, 0.25, 48]] }] }],
      ['Flower thumps', { group: 'Drums', view: 'solo', g: { 1: 124, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Thump flower', p: { 1: 110, 3: 512, 13: 320, 77: 0.001, 79: 0, 78: 0.3, 80: 0.25, 98: 18, 99: 0.05 }, notes: [[0, 0.5, 48], [0.75, 0.25, 52], [1.5, 0.5, 48], [2, 0.5, 55], [3, 0.5, 50], [3.5, 0.25, 48]] }] }],
      ['Snare crack', { group: 'Drums', view: 'stack', g: { 1: 120, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Snare burst', p: { 1: 185, 3: 512, 13: 50, 77: 0.001, 79: 0, 78: 0.12, 80: 0.1, 98: 7, 99: 0.03 }, notes: [[1, 0.25, 60], [3, 0.25, 60]] }, { shape: 'Script', lib: 'Noise cloud', p: { 0: 0.6, 1: 8, 3: 2048, 18: 0, 13: 200, 77: 0.001, 79: 0, 78: 0.2, 80: 0.15 }, notes: [[1, 0.25, 60], [3, 0.25, 60]] }] }],
      ['Tight snare', { group: 'Drums', view: 'stack', g: { 1: 128, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Rim tick', p: { 1: 330, 3: 256, 13: 35, 77: 0.001, 79: 0, 78: 0.05, 80: 0.04, 98: 5, 99: 0.015 }, notes: [[1, 0.25, 62], [3, 0.25, 62], [3.75, 0.25, 64]] }, { shape: 'Script', lib: 'Noise cloud', p: { 0: 0.55, 1: 14, 3: 2048, 18: 0, 13: 190, 77: 0.001, 79: 0, 78: 0.08, 80: 0.06 }, notes: [[1, 0.25, 62], [3, 0.25, 62], [3.75, 0.25, 64]] }] }],
      ['Rim shots', { group: 'Drums', view: 'solo', g: { 1: 118, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Rim tick', p: { 1: 440, 3: 256, 13: 45, 77: 0.001, 79: 0, 78: 0.06, 80: 0.05, 98: 3, 99: 0.01 }, notes: [[0, 0.25, 60], [0.75, 0.25, 64], [1.5, 0.25, 67], [2, 0.25, 60], [2.5, 0.25, 72], [3.25, 0.25, 67], [3.75, 0.25, 64]] }] }],
      ['Clap shards', { group: 'Drums', view: 'stack', g: { 1: 116, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Clap shards', p: { 1: 160, 3: 512, 13: 300, 77: 0.001, 79: 0, 78: 0.09, 80: 0.08, 98: 4, 99: 0.02 }, notes: [[1, 0.0625, 60], [1.0625, 0.0625, 60], [1.125, 0.25, 60], [3, 0.0625, 60], [3.0625, 0.0625, 60], [3.125, 0.25, 60]] }, { shape: 'Script', lib: 'Noise cloud', p: { 0: 0.6, 1: 10, 3: 2048, 18: 0, 13: 320, 77: 0.001, 79: 0, 78: 0.14, 80: 0.1 }, notes: [[1, 0.0625, 60], [1.0625, 0.0625, 60], [1.125, 0.25, 60], [3, 0.0625, 60], [3.0625, 0.0625, 60], [3.125, 0.25, 60]] }] }],
      ['Tom fill', { group: 'Drums', view: 'solo', g: { 1: 112, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Tom drum', p: { 1: 110, 3: 512, 13: 160, 77: 0.001, 79: 0, 78: 0.4, 80: 0.3, 98: 10, 99: 0.12 }, notes: [[0, 0.25, 60], [0.25, 0.25, 60], [0.5, 0.25, 57], [0.75, 0.25, 57], [1, 0.25, 55], [1.5, 0.25, 55], [2, 0.25, 52], [2.5, 0.25, 52], [3, 0.25, 48], [3.5, 0.5, 48]] }] }],
      ['Laser drops', { group: 'Drums', view: 'solo', g: { 1: 126, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Kick bloom', p: { 1: 440, 3: 512, 13: 100, 77: 0.001, 79: 0, 78: 0.35, 80: 0.3, 98: 30, 99: 0.3, 60: 0.8, 61: 0.5 }, notes: [[0, 0.5, 60], [1, 0.5, 67], [1.75, 0.25, 64], [2.5, 0.5, 72], [3.25, 0.5, 60]] }] }],
      ['Rising zaps', { group: 'Drums', view: 'solo', g: { 1: 120, 3: 0.5 }, loop: [0, 1], L: [{ shape: 'Script', lib: 'Thump flower', p: { 1: 220, 3: 512, 13: 260, 77: 0.001, 79: 0, 78: 0.25, 80: 0.2, 98: -24, 99: 0.15 }, notes: [[0, 0.5, 48], [1, 0.5, 55], [2, 0.5, 52], [3, 0.5, 60]] }] }],
      ['Shape drum kit', { group: 'Drums', view: 'stack', g: { 1: 122, 3: 0.5 }, loop: [0, 2], L: [{ shape: 'Script', lib: 'Kick bloom', p: { 1: 110, 3: 512, 13: 20, 77: 0.001, 79: 0, 78: 0.35, 80: 0.3, 98: 24, 99: 0.05 }, notes: [[0, 0.5, 48], [1.5, 0.5, 48], [2, 0.5, 48], [3.75, 0.25, 51], [4, 0.5, 48], [5.5, 0.5, 46], [6, 0.5, 48], [7.5, 0.25, 53]] }, { shape: 'Script', lib: 'Snare burst', p: { 0: 0.7, 1: 185, 3: 512, 13: 50, 77: 0.001, 79: 0, 78: 0.12, 80: 0.1, 98: 7, 99: 0.03 }, notes: [[1, 0.25, 60], [3, 0.25, 60], [5, 0.25, 60], [7, 0.25, 62], [7.5, 0.25, 62]] }, { shape: 'Script', lib: 'Noise cloud', p: { 0: 0.55, 1: 8, 3: 2048, 18: 0, 13: 200, 77: 0.001, 79: 0, 78: 0.18, 80: 0.12 }, notes: [[1, 0.25, 60], [3, 0.25, 60], [5, 0.25, 60], [7, 0.25, 62], [7.5, 0.25, 62]] }, { shape: 'Script', lib: 'Noise cloud', p: { 0: 0.35, 1: 24, 3: 2048, 18: 0, 13: 170, 77: 0.001, 79: 0, 78: 0.04, 80: 0.03, 60: 0.6, 63: 1 }, notes: [[0.0, 0.25, 60], [0.5, 0.25, 60], [1.0, 0.25, 60], [1.5, 0.25, 60], [2.0, 0.25, 60], [2.5, 0.25, 60], [3.0, 0.25, 60], [3.5, 0.25, 60], [4.0, 0.25, 60], [4.5, 0.25, 60], [5.0, 0.25, 60], [5.5, 0.25, 60], [6.0, 0.25, 60], [6.5, 0.25, 60], [7.0, 0.25, 60], [7.5, 0.25, 60]] }] }],
      ['Coil fly-through', { group: 'Fly-through', view: 'solo', g: { 1: 100, 3: 0.5 }, L: [{ shape: 'Script', lib: 'Coil fly-through', p: { 1: 55, 3: 2048, 13: 120 } }] }],
      ['Spring stream', { group: 'Fly-through', view: 'solo', g: { 1: 96, 3: 0.5 }, L: [{ shape: 'Script', lib: 'Coil spiral', p: { 1: 55, 3: 1024, 13: 130, 89: 0.6 }, fx: [[27, 0.75, 0.5, 0.7]] }] }],
      ['Forming spirals', { group: 'Fly-through', view: 'stack', g: { 1: 104, 3: 0.5 }, L: [{ shape: 'Script', lib: 'Forming spirals', p: { 1: 55, 3: 2048, 13: 160 } }, { shape: 'Spiral', p: { 0: 0.5, 1: 110, 3: 512, 13: 100, 89: 0.4 }, fx: [[27, 0.62, 0.3, 0.3]] }] }],
      ['Mesh fly-through', { group: 'Fly-through', view: 'solo', g: { 1: 110, 3: 0.5 }, L: [{ shape: 'Torus (mesh)', mod: true, lib: 'Fly-through', p: { 1: 55, 3: 2048, 13: 190 } }] }],
      ['Knights in flight', { group: 'Fly-through', view: 'solo', g: { 1: 92, 3: 0.5 }, L: [{ shape: 'Knight (mesh)', p: { 1: 55, 3: 2048, 13: 45, 89: 0.6 }, fx: [[27, 0.7, 0.4, 0.65]] }] }],
      ['Porthole', { group: 'Layer masks', view: 'stack', g: { 1: 104, 3: 0.4 }, L: [{ shape: 'Script', lib: 'City flight', p: { 1: 40, 3: 2048, 10: 1.5, 11: 1.5, 12: 1.5, 13: 150 } }, { shape: 'Line grating', p: { 0: 0.6, 1: 55, 3: 1024, 10: 1.8, 11: 1.8, 12: 1.8, 13: 200 }, fx: [[3, 0.54, 0.5, 0]] }, { shape: 'Script', lib: 'Porthole', p: { 0: 0.8, 1: 110, 3: 512, 13: 45 } }] }],
      ['Lens over the city', { group: 'Layer masks', view: 'stack', g: { 1: 112, 3: 0.4 }, L: [{ shape: 'Script', lib: 'Infinite tunnel', p: { 1: 55, 3: 2048, 10: 1.6, 11: 1.6, 12: 1.6, 13: 175 } }, { shape: 'Script', lib: 'Lens over the city', p: { 0: 0.8, 1: 110, 3: 512, 13: 50 } }] }],
      ['Moon window', { group: 'Layer masks', view: 'stack', g: { 1: 96, 3: 0.4 }, L: [{ shape: 'Script', lib: 'Endless ocean', p: { 1: 40, 3: 2048, 10: 1.5, 11: 1.5, 12: 1.5, 13: 200 } }, { shape: 'Flower of life', p: { 0: 0.6, 1: 82.5, 3: 2048, 10: 1.7, 11: 1.7, 12: 1.7, 13: 280 }, fx: [[3, 0.47, 0.5, 0]] }, null, { shape: 'Script', lib: 'Moon window', p: { 0: 0.8, 1: 165, 3: 512, 13: 45 } }] }],
      ['Plotter: changing curves', { group: 'Function plots', view: 'solo', g: { 1: 110, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Function plotter', p: { 1: 55, 3: 2048, 13: 140, 60: 1.0, 61: 0.143, 62: 1.0, 63: 0.0, 64: 0.562 } }] }],
      ['Plotter: crossed axes', { group: 'Function plots', view: 'solo', g: { 1: 124, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Function plotter', p: { 1: 55, 3: 2048, 13: 170, 60: 1.0, 61: 0.0, 62: 1.0, 63: 1.0, 64: 0.562 } }] }],
      ['Damped decay', { group: 'Function plots', view: 'solo', g: { 1: 100, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Damped wave plot', p: { 1: 55, 3: 2048, 13: 120, 60: 0.455, 61: 0.375, 62: 0.2, 63: 0.267, 64: 0.625, 65: 0.562 } }] }],
      ['Resonance', { group: 'Function plots', view: 'solo', g: { 1: 118, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Resonance peak', p: { 1: 55, 3: 2048, 13: 150, 60: 0.132, 61: 0.6, 62: 0.417, 63: 0.6, 64: 0.5, 65: 0.562 } }], lfos: [LF({ shape: 1, div: 3, dests: [{ a: 163, amt: 0.4 }] })] }],
      ['Signal on the axes', { group: 'Function plots', view: 'solo', g: { 1: 128, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Wave on axes', p: { 1: 55, 3: 2048, 13: 130, 60: 0.2, 61: 0.286, 62: 0.412, 63: 0.562, 64: 0.0, 65: 0.562, 66: 0.562 } }], lfos: [LF({ shape: 0, div: 2, bi: false, dests: [{ a: 164, amt: 0.35 }] })] }],
      ['Axes in space', { group: 'Function plots', view: 'solo', g: { 1: 96, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Axes in space', p: { 1: 55, 3: 2048, 13: 160, 60: 0.56, 61: 0.667, 62: 0.6, 63: 0.286, 64: 0.625, 65: 0.5 } }] }],
      ['Droste dive', { group: 'Infinite zoom', view: 'solo', g: { 1: 112, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Droste spiral', p: { 1: 55, 3: 2048, 13: 45, 60: 0.583, 61: 0.4, 62: 0.667, 63: 0.65, 64: 0.625, 65: 1.0 } }] }],
      ['Wave tunnel', { group: 'Infinite zoom', view: 'solo', g: { 1: 126, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Wave tunnel', p: { 1: 55, 3: 2048, 13: 190, 60: 0.625, 61: 0.625, 62: 0.5, 63: 0.35, 64: 0.625, 65: 0.5 } }] }],
      ['Endless ocean', { group: 'Infinite waves', view: 'solo', g: { 1: 92, 3: 0.35 }, L: [{ shape: 'Script', lib: 'Endless ocean', p: { 1: 55, 3: 2048, 13: 200, 60: 0.643, 61: 0.625, 62: 0.5, 63: 0.35, 64: 0.625, 65: 0.412 } }] }],
      ['Standing waves', { group: 'Infinite waves', view: 'solo', g: { 1: 120, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Standing waves', p: { 1: 55, 3: 2048, 13: 100, 60: 0.286, 61: 0.25, 62: 0.44, 63: 1.0 } }] }],
      ['Moonrise', { group: 'Hidden objects', view: 'solo', g: { 1: 90, 3: 0.45 }, L: [{ shape: 'Crescent moon', mod: true, lib: 'Peekaboo hill', p: { 7: 0, 8: 0, 1: 55, 3: 2048, 13: 55, 60: 0.143, 61: 0.3, 62: 0.575, 63: 0.45, 64: 0.312 } }] }],
      ['Behind bars', { group: 'Hidden objects', view: 'solo', g: { 1: 110, 3: 0.45 }, L: [{ shape: 'Gorilla', mod: true, lib: 'Behind bars', p: { 7: 0, 8: 0, 1: 55, 3: 2048, 13: 30, 60: 0.4, 61: 0.467, 62: 0.143, 63: 0.6, 64: 0.5 } }] }],
      ['Eclipse', { group: 'Hidden objects', view: 'solo', g: { 1: 100, 3: 0.45 }, L: [{ shape: 'Smiling sun', mod: true, lib: 'Eclipse', p: { 7: 0, 8: 0, 1: 55, 3: 2048, 13: 48, 60: 0.437, 61: 0.2, 62: 0.056, 63: 1.0, 64: 0.556 } }] }],
      ['Sphere city: crystal spires', { group: 'Camera flights', view: 'solo', g: { 1: 118, 3: 0.4, 10: 1, 11: 1, 12: 0, 13: 0, 14: 0, 15: 0.45, 16: 2.4, 17: 8, 18: 1, 19: 0.15, 20: 0.25 },
        L: [{ shape: 'Script', lib: 'Skyscraper sphere', adds: ['Pyramid', 'Star tetrahedron', 'Diamond gem', 'Tetrahedron'], p: { 1: 55, 3: 2048, 13: 190, 60: 0.3, 61: 0.7, 62: 0.852, 63: 0.161, 64: 0.278, 65: 0.375, 66: 0.56, 67: 0.6 } }] }],
      ['Sphere city: chess planet', { group: 'Camera flights', view: 'solo', g: { 1: 96, 3: 0.4, 10: 1, 11: 1, 12: 0, 13: 0, 14: 0, 15: 0.2, 16: 2.2, 17: -10, 18: 1, 19: 0.4, 20: -0.2 },
        L: [{ shape: 'Script', lib: 'Skyscraper sphere', adds: ['Pawn', 'Rook', 'Bishop', 'Queen'], p: { 1: 55, 3: 2048, 13: 45, 60: 0.367, 61: 0.5, 62: 0.778, 63: 0.226, 64: 0.333, 65: 0.0, 66: 0.47, 67: 0.4 } }] }],
      ['Sphere city: dice storm', { group: 'Camera flights', view: 'solo', g: { 1: 132, 3: 0.4, 10: 1, 11: 1, 12: 0, 13: 0, 14: 0, 15: 0, 16: 1.7, 17: 25, 18: 1, 19: 0.8, 20: 0.4 },
        L: [{ shape: 'Script', lib: 'Skyscraper sphere', adds: ['Cube', 'Icosahedron', 'Dodecahedron', 'Torus'], p: { 1: 55, 3: 2048, 13: 320, 60: 0.233, 61: 0.75, 62: 1.0, 63: 0.032, 64: 0.222, 65: 0.25, 66: 0.6, 67: 0.8 } }] }],
      ['Pyramid Flight', { group: 'Journeys', view: 'solo', g: { 1: 100, 3: 0.45 }, L: [{ shape: 'Script', lib: 'Pyramid flight', p: { 1: 40, 3: 2048, 13: 42, 60: 0.417, 61: 0.25, 62: 0.407, 63: 0.471, 64: 0.294, 65: 0.2, 66: 0.24, 67: 0.333 } }],
        lfos: [LF({ shape: 0, div: 1, dests: [{ a: 165, amt: 0.15 }] })] }],
      ['Highway Race', { group: 'Journeys', view: 'solo', g: { 1: 128, 3: 0.4 }, L: [{ shape: 'Script', lib: 'Highway race', adds: ['Sports car'], p: { 1: 40, 3: 2048, 13: 200, 60: 0.5, 61: 0.5, 62: 0.486, 63: 0.462, 64: 0.429, 65: 0.267, 66: 0.2, 67: 0.333, 68: 0.2, 69: 0.562, 70: 0.2 } }] }],
      ['Force field on the beat', { group: 'Force and hide', view: 'solo', g: { 1: 120, 3: 0.4 }, L: [{ shape: 'Line grating', mod: true, lib: 'Force field', p: { 1: 55, 3: 2048, 13: 140, 60: 0.467, 61: 0.75, 62: 0.25, 63: 0.5, 64: 0.5, 65: 0.0, 66: 0.3, 67: 1.0 } }],
        lfos: [LF({ shape: 2, div: 10, bi: false, dests: [{ a: 160, amt: 0.25 }] })] }],
      ['Hidden sheets pulse', { group: 'Force and hide', view: 'solo', g: { 1: 112, 3: 0.45 }, L: [{ shape: 'Sine wave', mod: true, lib: 'Hide behind', p: { 1: 55, 3: 2048, 13: 280, 60: 0.6, 61: 0.263, 62: 0.375, 63: 0.333, 64: 1.0 },
        stack: [['Force field', { radius: 0.3, travel: 0.5, angle: 0, shape: 1, soft: 0.2, sync: 1 }]] }] }],
      ['Ridge breaker', { group: 'Force and hide', view: 'solo', g: { 1: 124, 3: 0.4 }, L: [{ shape: 'Script', lib: 'Ridgelines', p: { 1: 55, 3: 2048, 13: 100 },
        stack: [['Force field', { radius: 0.35, travel: 1, angle: 90, shape: 0, soft: 0.1, sync: 1 }]] }] }],
      ['Bar by bar', { group: 'Force and hide', view: 'solo', g: { 1: 126, 3: 0.4 }, L: [{ shape: 'Line grating', mod: true, lib: 'Force field', p: { 1: 55, 3: 2048, 13: 30, 60: 0.4, 61: 1.0, 62: 0.125, 63: 0.5, 64: 0.5, 65: 1.0, 66: 0.0, 67: 1.0 },
        stack: [['Hide behind', { sheets: 6, sync: 1, speed: 2 }], 'Mask blinds', 'Interference mask'], stackMode: 'seq', stackBeats: 4 }] }],
      ['Snake of hearts', { group: 'Infinite zoom', view: 'solo', g: { 1: 110, 3: 0.5 }, L: [{ shape: 'Heart', p: { 1: 82.5, 3: 512, 13: 340, 89: 0.35 }, fx: [[23, 0.75, 0.6, 0.55]] }] }],
      ['Zoom tunnel', { group: 'Infinite zoom', view: 'solo', g: { 1: 120, 3: 0.55 }, L: [{ shape: 'Hexagon', p: { 1: 55, 3: 256, 13: 170, 89: 0.1 }, fx: [[23, 0.85, 0.9, 0.12], [3, 0.53, 0.66, 0]] }] }],
      ['Serpent of cubes', { group: 'Infinite zoom', view: 'solo', g: { 1: 104, 3: 0.5 }, L: [{ shape: 'Cube', p: { 1: 55, 3: 512, 13: 60, 89: 0.6 }, fx: [[23, 0.7, 0.5, 0.8], [3, 0.6, 0.33, 0]] }] }],
      ['Temple orbit', { group: 'Camera flights', view: 'stack', g: { 1: 100, 3: 0.55, 10: 1, 11: 1, 12: 1, 13: 0, 14: 0, 15: 0.35, 16: 2.4, 17: 0, 18: 1, 19: 0, 20: 0.25 },
        L: [{ shape: 'Metatrons cube 3D', p: { 0: 0.75, 1: 55, 3: 1024, 13: 170 } }, { shape: 'Flower of life 3D', p: { 0: 0.6, 1: 82.5, 3: 1024, 10: 1.3, 11: 1.3, 12: 1.3, 13: 45 } }] }],
      ['Chess flight', { group: 'Camera flights', view: 'stack', g: { 1: 96, 3: 0.5, 10: 1, 11: 1, 12: 1, 13: 1, 14: 0, 15: 0.5, 16: 3, 17: 10, 18: 1, 19: 0, 20: 0.125 },
        L: [{ shape: 'King', p: { 0: 0.7, 1: 55, 3: 1024, 4: -0.4, 10: 0.55, 11: 0.55, 12: 0.55 } }, { shape: 'Queen', p: { 0: 0.7, 1: 82.5, 3: 1024, 4: 0.4, 10: 0.55, 11: 0.55, 12: 0.55, 13: 300 } },
          { shape: 'Knight', p: { 0: 0.6, 1: 110, 3: 1024, 5: -0.4, 10: 0.45, 11: 0.45, 12: 0.45, 13: 45 } }] }],
      ['Skyscraper planet', { group: 'Camera flights', view: 'solo', g: { 1: 110, 3: 0.45, 10: 1, 11: 1, 12: 0, 13: 0, 14: 0, 15: 0.25, 16: 2, 17: 15, 18: 1, 19: 0, 20: 0.2 },
        L: [{ shape: 'Script', lib: 'Skyscraper sphere', p: { 1: 55, 3: 2048, 60: 0.417, 61: 0.367, 62: 0.704, 63: 0.226, 64: 0.222, 65: 0.0, 66: 0.54, 67: 0.5 } }] }],
      ['Sphere city: platonic towers', { group: 'Camera flights', view: 'solo', g: { 1: 104, 3: 0.5, 10: 1, 11: 1, 12: 0, 13: 0, 14: 0, 15: 0.3, 16: 2.2, 17: 0, 18: 1, 19: 0.25, 20: 0.2 },
        L: [{ shape: 'Script', lib: 'Skyscraper sphere', adds: ['Octahedron', 'Cone', 'Cube', 'Hexagonal prism'], p: { 1: 55, 3: 2048, 60: 0.333, 61: 0.533, 62: 0.704, 63: 0.226, 64: 0.556, 65: 0.0, 66: 0.55, 67: 0.4 } }] }],
      ['Sphere city: beat shapes', { group: 'Camera flights', view: 'solo', g: { 1: 124, 3: 0.4, 10: 1, 11: 1, 12: 0, 13: 0, 14: 0, 15: -0.2, 16: 1.8, 17: -20, 18: 1, 19: 0.6, 20: 0.33 },
        L: [{ shape: 'Script', lib: 'Skyscraper sphere', adds: ['Cube', 'Octahedron', 'Hexagonal prism', 'Cone'], p: { 1: 62, 3: 2048, 13: 300, 60: 0.267, 61: 0.5, 62: 0.926, 63: 0.097, 64: 0.222, 65: 0.5, 66: 0.425, 67: 0.7 } }] }],
      ['Impossible triangle spin', { group: 'Illusions and dance', view: 'solo', g: { 1: 90, 3: 0.55 },
        L: [{ shape: 'Script', lib: 'Impossible spin', adds: ['Impossible triangle', 'Impossible triangle back view'], p: { 1: 55, 3: 1024, 13: 30, 60: 0.125, 61: 0.7, 62: 0.15, 63: 0.53, 64: 0.611, 65: 0.6 } }] }],
      ['Impossible square spin', { group: 'Illusions and dance', view: 'solo', g: { 1: 90, 3: 0.55 },
        L: [{ shape: 'Script', lib: 'Impossible spin', adds: ['Impossible square', 'Impossible square back view'], p: { 1: 55, 3: 1024, 13: 200, 60: 0.1, 61: 0.8, 62: 0.2, 63: 0.475, 64: 0.411, 65: 0.6 } }] }],
      ['Dance floor', { group: 'Illusions and dance', view: 'solo', g: { 1: 122, 3: 0.35 },
        L: [{ shape: 'Script', lib: 'Dancing stick man', p: { 1: 55, 3: 2048, 13: 300, 60: 0.2, 61: 0.562, 62: 0.7, 63: 0.35, 64: 0.4, 65: 0.0, 66: 0.5, 67: 0.0, 68: 0.0, 69: 0.0, 70: 0.0, 71: 0.0 } }] }],
      ['Breakdance battle', { group: 'Illusions and dance', view: 'solo', g: { 1: 100, 3: 0.35 }, loop: [0, 8],
        L: [{ shape: 'Script', lib: 'Dancing stick man', p: { 1: 55, 3: 2048, 13: 190, 60: 0.2, 61: 0.5, 62: 0.4, 63: 0.0, 64: 0.0, 65: 0.0, 66: 0.0, 67: 0.0, 68: 0.8, 69: 0.0, 70: 0.0, 71: 0.0 } }],
        lanes: [[168, [[0, 0.8], [7.5, 0.8], [8, 0], [31.5, 0]], 'hold'], [169, [[0, 0], [7.5, 0], [8, 1], [15.5, 1], [16, 0]], 'hold'], [170, [[0, 0], [15.5, 0], [16, 1], [23.5, 1], [24, 0]], 'hold'],
          [171, [[0, 0], [23.5, 0], [24, 1], [31.5, 1], [32, 0]], 'hold']] }],
      ['City Flight', { group: 'Journeys', view: 'solo', g: { 1: 110, 3: 0.45 }, L: [{ shape: 'Script', lib: 'City flight', p: { 1: 40, 3: 2048 } }],
        lfos: [LF({ shape: 0, div: 1, dests: [{ a: 165, amt: 0.15 }] })] }],
      ['Night Ride', { group: 'Journeys', view: 'solo', g: { 1: 110, 3: 0.3 }, L: [{ shape: 'Script', lib: 'Cycling stick man', p: { 1: 55, 3: 2048 } }] }],
      ['Dojo', { group: 'Journeys', view: 'solo', g: { 1: 100, 3: 0.3 }, L: [{ shape: 'Script', lib: 'Karate stick man', p: { 1: 55, 3: 1024 } }] }],
      ['Stretch Ball', { group: 'Journeys', view: 'solo', g: { 1: 100, 3: 0.3 }, L: [{ shape: 'Spiral sphere', p: { 1: 55, 3: 2048, 10: 0.55, 11: 0.55, 12: 0.55, 81: 0.35, 89: 0.5 }, fx: [[22, 1, 0.7, 0.5], [3, 0.53, 0.5, 0]] }] }],
      ['Satellite Pass', { group: 'Journeys', view: 'solo', g: { 1: 100, 3: 0.3 }, L: [{ shape: 'Satellite', mod: true, lib: 'Orbit and spin', p: { 1: 55, 3: 2048 } }, { shape: 'Wire globe', p: { 0: 0.5, 1: 82.5, 3: 512, 16: 0 }, fx: [[3, 0.52, 0.5, 0]] }] }],
      ['Ridgelines', { group: 'Wave fields', view: 'solo', g: { 1: 100, 3: 0.2 }, L: [{ shape: 'Script', lib: 'Ridgelines', p: { 1: 40, 3: 2048 } }],
        lanes: [[166, [[0, 0], [16, 0.13], [40, 0.5], [63, 0.1]]], [162, [[0, 0.156], [24, 0.44], [48, 0.2], [63, 0.156]]], [165, [[0, 0.633], [32, 0.5], [63, 0.75]]], [160, [[0, 0.487], [40, 0.06], [52, 0.487]], 'hold']],
        lfos: [LF({ shape: 5, bi: false, div: 3, dests: [{ a: 163, amt: 1 }] }), LF({ shape: 0, div: 2, dests: [{ a: 164, amt: 0.08 }] })] }],
      ['Ridgelines · Dunes', { group: 'Wave fields', view: 'solo', g: { 1: 100, 3: 0.2 }, L: [{ shape: 'Script', lib: 'Ridgelines', p: { 1: 40, 3: 2048, 60: 0.333, 61: 0.7, 62: 0.0625, 63: 0, 64: 0.55, 65: 0.5, 66: 0, 67: 0.378, 68: 0.575, 69: 0, 70: 0.617, 71: 0.014, 72: 0, 73: 0.248, 74: 0.401, 75: 0.75 } }],
        lfos: [LF({ shape: 5, bi: false, div: 2, dests: [{ a: 163, amt: 1 }] }), LF({ shape: 1, div: 1, dests: [{ a: 165, amt: 0.12 }] })] }],
      ['Ridgelines · Storm', { group: 'Wave fields', view: 'solo', g: { 1: 140, 3: 0.15 }, L: [{ shape: 'Script', lib: 'Ridgelines', p: { 1: 40, 3: 2048, 60: 0.692, 61: 0.25, 62: 0.156, 63: 0, 64: 0.2935, 65: 0.633, 66: 0.2, 67: 0.625, 68: 0.575, 69: 0, 70: 0.617, 71: 0.014, 72: 0.2, 73: 0.248, 74: 0.401, 75: 0.4375 } }],
        lfos: [LF({ shape: 5, bi: false, div: 5, dests: [{ a: 163, amt: 1 }] }), LF({ shape: 6, bi: false, div: 7, dests: [{ a: 168, amt: 1 }] }), LF({ shape: 4, div: 3, dests: [{ a: 169, amt: 0.2 }, { a: 174, amt: 0.3 }] })] }],
      ['Pulsar', { group: 'Wave fields', view: 'solo', g: { 1: 100, 3: 0.2 }, L: [{ shape: 'Script', lib: 'Pulsar ridges', p: { 1: 40, 3: 2048 } }] }],
      ['Mountain Drift', { group: 'Wave fields', view: 'solo', g: { 1: 100, 3: 0.25 }, L: [{ shape: 'Script', lib: 'Mountain ridges', p: { 1: 40, 3: 2048 } }] }],
      ['Hidden Object', { group: 'Wave fields', view: 'solo', g: { 1: 100, 3: 0.3 }, L: [{ shape: 'Script', lib: 'Scanner reveal', p: { 1: 55, 3: 2048 } }] }],
      ['Force Field', { group: 'Wave fields', view: 'solo', g: { 1: 100, 3: 0.25 }, L: [{ shape: 'Line grating', mod: true, lib: 'Force field', p: { 1: 55, 3: 4096 } }] }],
      ['Glyph Cuts', { group: SG, g: { 1: 132, 3: 0.3 }, L: [{ shape: 'Script', lib: 'Glyph cuts', p: { 1: 110, 3: 1024 }, fx: [[13, 0.06, 0, 0]] }, GLOBE],
        lfos: [LF({ shape: 3, div: 13, dests: [{ a: 109, amt: 0.12 }] }), LF({ shape: 8, div: 10, bi: false, dests: [{ a: 110, amt: 0.08 }, { a: 111, amt: 0.08 }] })] }],
      ['Lattice Bloom', { group: SG, view: 'solo', g: { 1: 132, 3: 0.25 }, loop: [0, 8], L: [{ shape: 'Script', lib: 'Lattice morph', p: { 1: 82.5, 3: 2048, 63: 0.06 } }],
        lanes: [[165, [[0, 0], [8, 0], [12, 0.5], [16, 0], [24, 0.7], [31.75, 0]]], [167, [[0, 0], [15.75, 0], [16, 0.55], [31.75, 0.4]], 'hold'], [164, [[0, 0], [16, 0], [24, 0.3], [31.75, 0]]]],
        lfos: [LF({ shape: 2, div: 5, dests: [{ a: 161, amt: 0.5 }] })] }],
      ['Fractal Island', { group: SG, view: 'solo', g: { 1: 132, 3: 0.3 }, L: [{ shape: 'Script', lib: 'Fractal border', p: { 1: 82.5, 3: 2048, 60: 0.048, 61: 0.75, 63: 1, 64: 0.9 } }, GLOBE],
        lanes: [[160, [[0, 0.048], [16, 0.143], [32, 0], [48, 1]], 'hold'], [162, [[0, 0], [8, 1], [16, 0], [24, 1], [32, 0], [40, 1], [48, 0]], 'hold']] }],
      ['Polar Hilbert', { group: SG, view: 'solo', g: { 1: 132, 3: 0.3 }, loop: [0, 8], L: [{ shape: 'Hilbert curve', mod: true, lib: 'Polar wrap', p: { 1: 55, 3: 4096, 60: 0, 62: 0.45 }, stack: [['Centre hole', { radius: 0.3, punch: 0.6, beats: 1 }]] }],
        lanes: [[160, [[0, 0], [8, 0], [20, 1], [28, 1], [31.75, 0]]]] }],
      ['Machine Eye', { group: SG, g: { 1: 132, 3: 0.35 }, L: [{ shape: 'Script', lib: 'Vesica eye', p: { 1: 110, 3: 512 }, stack: [['Sparkle', { amount: 0.12, spread: 0.25 }]] }, GLOBE, { shape: 'Notched ring', p: { 0: 0.3, 1: 55, 3: 1024 }, fx: [[3, 0.47, 0.99, 0]] }],
        lfos: [LF({ shape: 8, div: 10, bi: false, dests: [{ a: 300, amt: 0.3 }] })] }],
      ['Signal Arc', { group: SG, bars: 32, g: { 1: 132, 3: 0.3 }, L: [{ shape: 'Hilbert curve', p: { 1: 82.5, 3: 2048 }, pins: [
          [0, 'Glyph cuts', { rate: 2 }], [16, 'Glyph cuts', { rate: 4 }], [32, 'Lattice morph', { morph: 0.8, morph_speed: 0.55 }], [48, 'Lattice morph', { morph: 0.6, crumple: 0.14, hole: 0.35, crumple_rate: 4 }],
          [64, 'Fractal border', { sides: 4, depth: 3, step: 1 }], [72, 'Fractal border', { sides: 6, depth: 2, step: 1 }], [80, 'Vesica eye', {}], [88, 'Glyph cuts', { rate: 4 }],
          [96, 'Lattice morph', { pinch: 1, morph: 0.3, hole: 0.5, ripple: 0.06, spin: 0.05 }], [112, 'Polar wrap', { amount: 1, inner: 0.45 }], [124, 'Peanut', {}]] }, GLOBE],
        lfos: [LF({ shape: 3, div: 13, dests: [{ a: 109, amt: 0.06 }] })] }],
      ['Studio Ident', { group: CI, g: { 1: 90 }, L: [{ shape: 'Text', text: TXT('DREAM MUSIC TEMPLE', 'Vector Wide'), mod: true, lib: 'Typewriter', p: { 1: 55, 3: 2048 }, pins: [[0, 'Typewriter'], [16, 'Trail blur'], [32, 'Disintegrate and reform'], [48, 'Punch in']] }, { shape: 'Script', lib: 'Starfield', p: { 0: 0.35, 1: 70 } }] }],
      ['Opening Crawl', { group: CI, L: [{ shape: 'Text', text: TXT('IN A STUDIO FAR AWAY'), mod: true, lib: 'Title crawl', p: { 1: 50, 3: 2048 } }, { shape: 'Script', lib: 'Starfield', p: { 0: 0.35, 1: 70 } }] }],
      ['Glitch Title', { group: CI, view: 'solo', L: [{ shape: 'Text', text: TXT('VEKTUR SONIC', 'Vector Slant', 0.08), mod: true, lib: 'Glitch', p: { 1: 60, 3: 2048 }, fx: [[13, 0.15, 0, 0]], pins: [[0, 'Sweep reveal'], [8, 'Glitch'], [24, 'Zoom trail'], [40, 'Glitch'], [56, 'Explode']] }], lanes: [[108, [[0, -25], [32, 25], [63, -25]]]] }],
      ['IDM Lattice', { group: EM, g: { 1: 140 }, loop: [0, 2], L: [
        { shape: 'Hilbert curve', p: { 1: 110, 3: 1024 }, fx: [[5, 0.5, 0, 0], [2, 0.3, 0.6, 0.7]], notes: [[0, 0.5, 48], [0.75, 0.25, 60], [1.5, 0.5, 55], [2.25, 0.25, 63], [3, 0.75, 51], [4, 0.25, 48], [4.5, 0.25, 67], [5.25, 0.5, 58], [6, 0.25, 60], [6.5, 0.25, 72], [7, 0.75, 53]] },
        { shape: 'Lissajous 5:4', p: { 0: 0.5, 1: 220 }, fx: [[14, 0.4, 0, 0]], notes: [[1, 0.25, 72], [2.5, 0.25, 75], [3.75, 0.25, 79], [5, 0.25, 70], [6.75, 0.25, 77]] }],
        lanes: [[122, [[0, 0.3], [2, 0.7], [4, 0.45], [6, 0.85]], 'hold']] }],
      ['Techno Pulse', { group: EM, g: { 1: 130 }, loop: [0, 4], L: [
        { shape: 'Circle', mod: true, lib: 'Heartbeat', p: { 1: 55 }, notes: every(0, 16, 1, 0.5, 36) },
        { shape: 'Square', p: { 0: 0.5, 1: 220, 10: 0.5, 11: 0.5, 12: 0.5 }, fx: [[7, 0.2, 0, 0], [3, 0.6, 0.99, 0]], notes: every(0.5, 16, 1, 0.25, 72) },
        { shape: 'Rose', p: { 0: 0.4, 1: 110 }, fx: [[11, 0.2, 0.27, 0]] }],
        lanes: [[222, [[0, 0.1], [8, 0.6], [15.75, 0.1]]]] }],
      ['Digital Breakcore', { group: EM, g: { 1: 174 }, loop: [0, 2], L: [
        { shape: 'Sierpinski triangle', mod: true, lib: 'Glitch', p: { 1: 110, 3: 1024 }, fx: [[5, 0.6, 0, 0], [13, 0.2, 0, 0]], notes: [[0, 0.5, 48], [0.5, 0.25, 48], [1, 0.5, 60], [1.75, 0.25, 48], [2, 0.25, 55], [2.25, 0.25, 55], [2.5, 0.5, 60], [3.25, 0.25, 72], [3.5, 0.25, 72], [3.75, 0.25, 75], [4, 0.5, 48], [4.75, 0.25, 60], [5, 0.25, 63], [5.25, 0.25, 63], [5.5, 0.25, 60], [6, 0.25, 84], [6.25, 0.25, 72], [6.5, 0.25, 60], [6.75, 0.25, 48], [7, 0.25, 51], [7.25, 0.25, 63], [7.5, 0.25, 75], [7.75, 0.25, 87]] },
        { shape: 'Dragon curve', p: { 0: 0.5, 1: 82.5, 3: 2048 }, fx: [[2, 0.6, 0.4, 1]], notes: [[0, 1, 36], [1.5, 0.5, 39], [3, 1, 34], [4, 1, 36], [5.5, 0.5, 43], [7, 0.5, 31]] }],
        lanes: [[122, [[0, 0.4], [1, 0.9], [2, 0.5], [3.5, 0.95], [4, 0.3], [6, 0.8]], 'hold']] }],
      ['Acid Line', { group: EM, view: 'solo', g: { 1: 126 }, loop: [0, 2], L: [{ shape: 'Lissajous 3:2', p: { 1: 110 }, fx: [[2, 0.5, 0.5, 1], [14, 0.3, 0, 0]], notes: acid }], lanes: [[122, [[0, 0.2], [4, 0.9], [7.75, 0.2]]], [127, [[0, 0.6], [7.75, 0.05]], 'linear']] }],
      ['Lesson · Gravity', { group: SM, L: [{ shape: 'Script', lib: 'Bouncing ball', p: { 1: 110 } }, { shape: 'Text', text: TXT('GRAVITY'), p: { 0: 0.5, 1: 60, 3: 1024, 5: 0.78, 10: 0.35, 11: 0.35, 12: 0.35 } }] }],
      ['Lesson · Orbits', { group: SM, L: [0, 1, 2, 3].map(function () { return { shape: 'Script', lib: 'Planetary orbits', p: { 0: 0.7 } }; }) }],
      ['Lesson · Pendulum Wave', { group: SM, view: 'solo', L: [{ shape: 'Script', lib: 'Pendulum wave', p: { 1: 80 } }] }],
      ['Lesson · Spring', { group: SM, L: [{ shape: 'Script', lib: 'Mass on a spring', p: { 1: 90 } }, { shape: 'Text', text: TXT('SPRING'), p: { 0: 0.5, 1: 60, 3: 1024, 4: -0.6, 10: 0.3, 11: 0.3, 12: 0.3 } }] }],
      ['Running Man', { group: SM, view: 'solo', g: { 1: 120 }, L: [{ shape: 'Script', lib: 'Running man', p: { 1: 90 } }] }]
    ];
    var S3 = { 10: 0.45, 11: 0.45, 12: 0.45 };
    return [
      { name: 'Init', group: 'Start', init: true, data: initData() },
      mk('Chladni Plate', { L: [{ shape: 'Rose', p: { 1: 108 }, fx: [[2, 0.35, 0.5, 1], [7, 0.2, 1, 0]] }, { shape: 'Lissajous 5:4', p: { 0: 0.5, 1: 162 }, fx: [[10, 0.3, 0.4, 0.6]] }], lanes: [[122, [[0, 0.1], [32, 0.7], [63, 0.1]]]] }),
      mk('Sri Yantra', { L: [{ shape: 'Triangle', p: { 1: 96 }, fx: [[7, 0.7, 1, 0], [1, 3 / 15, 0.9, 0.55, 0], [3, 0.53, 0.99, 0]] }, { shape: 'Circle', p: { 0: 0.4, 1: 144 }, fx: [[1, 4 / 15, 0.9, 0.5, 0]] }] }),
      mk('Standing Wave', { L: [{ shape: 'Line', p: { 1: 60 }, fx: [[4, 0.6, 0.1, 0.5]] }], view: 'solo', lanes: [[124, [[0, 0.1], [16, 0.3], [32, 0.5], [48, 0.8]], 'hold']] }),
      mk('Water Bowl', { L: [{ shape: 'Circle', p: { 1: 72 }, fx: [[4, 0.25, 0.05, 0.6], [1, 5 / 15, 0.9, 0.6, 0], [10, 0.3, 0.3, 0.55]] }], view: 'solo', lanes: [[122, [[0, 0], [32, 0.6], [63, 0]]]] }),
      mk('Lotus 432', { L: [{ shape: 'Rose', p: { 1: 108 }, fx: [[11, 0.2, 0.03, 0]] }, { shape: 'Rose', p: { 0: 0.5, 1: 216, 9: 22 } }, { shape: 'Circle', p: { 0: 0.5, 1: 54 } }], lanes: [[209, [[0, -180], [63, 180]], 'linear']] }),
      mk('Solfeggio Star', { L: [{ shape: 'Star', p: { 1: 132 }, fx: [[7, 0.3, 0, 0], [3, 0.56, 0.99, 0], [1, 2 / 15, 0.9, 0.7, 0]] }], view: 'solo', lanes: [[113, [[0, 0], [63, 360]], 'linear']] }),
      mk('Torus Field', { L: [{ shape: 'Torus (mesh)', p: { 1: 55, 3: 2048 }, fx: [[3, 0.54, 0.5, 0], [3, 0.52, 0, 0]] }], view: 'solo' }),
      mk('Merkaba', { L: [{ shape: 'Tetrahedron', p: { 1: 110 }, fx: [[3, 0.56, 0.5, 0]] }, { shape: 'Tetrahedron', p: { 1: 110, 7: 180 }, fx: [[3, 0.44, 0.5, 0]] }] }),
      mk('Flower of Life', { L: [{ shape: 'Circle', p: Object.assign({ 1: 96, 4: 0.38 }, S3), fx: [[7, 0.4, 0, 0]] }, { shape: 'Circle', p: Object.assign({ 1: 96 }, S3) }, { shape: 'Circle', p: { 1: 48, 10: 0.9, 11: 0.9, 12: 0.9 } }] }),
      mk('Dragon Breath', { L: [{ shape: 'Chinese dragon', p: { 1: 40, 3: 2048 }, fx: [[4, 0.15, 0.1, 0.3], [10, 0.15, 0.3, 0.6]] }], view: 'solo', lanes: [[122, [[0, 0.05], [24, 0.4], [40, 0.1], [63, 0.05]]]] }),
      mk('Phase Bloom', { L: [{ shape: 'Lissajous 3:2', p: { 1: 110 }, fx: [[14, 0.3, 0, 0]] }], view: 'solo', lanes: [[102, [[0, 0], [63, 360]], 'linear']] }),
      mk('Sand Script', { L: [{ shape: 'Script', script: '// Chladni-style figure\nslider n(1, 9, 3);\nslider m(1, 9, 5);\n\nvec2 point(float t) {\n  float r = 0.75 * cos(n * t) * cos(m * t * 0.5 + time * 0.2);\n  return vec2(r * cos(t), r * sin(t));\n}\n', p: { 1: 90, 60: 0.25, 61: 0.5 } }], view: 'solo', lanes: [[160, [[0, 0.25], [32, 0.75], [63, 0.25]]]] }),
      mk('Title Card', { L: [{ shape: 'Text', text: { str: 'DMT CYMATICS', font: 'Orbitron', depth: 0.1 }, p: { 1: 50, 3: 4096, 7: 12, 10: 1.5, 11: 1.5, 12: 1.5 } }], view: 'solo', lanes: [[108, [[0, -35], [32, 35], [63, -35]]]] })
    ].concat(MORE.map(function (m) { return mk(m[0], m[1]); }));
  })();

  /* calls made by the native app into this page */
  function hostParam(a, v) { if (!PARAMS[a] || S.params[a] === v) return; S.params[a] = v; var bs = binds[a]; if (bs) for (var i = 0; i < bs.length; i++) bs[i].fn(v); }
  window.VectaSonicNative = {
    engine: function (m) { onEngine(m); },
    viz: function (s, beat, playing, ext) { onEngine({ t: 'viz', buf: unb64(s), beat: beat, playing: playing, ext: !!ext }); },
    vizN: vizN,
    /* the app's display link, when there is no scope data to hand over: keeps the playhead moving if the page's timer stalls */
    tick: function () { var tn = performance.now(); if (tn - rafAt > 40) render(tn); },
    sys: function (lowPower, thermal) { perfSys(!!lowPower, +thermal || 0); },
    link: function (on) { link.nativeOn = !!on; },
    pc: function (n) { onMidi({ data: [0xc0, n | 0] }); },
    param: hostParam,
    cc: function (n, v) { onMidi({ data: [0xb0, n, v] }); },
    tempo: function (bpm) { if (bpm > 0 && Math.abs(bpm - gp(1)) > 0.01) hostParam(1, clamp(bpm, PARAMS[1].min, PARAMS[1].max)); },
    /* user presets and the MIDI map saved by the app or by another copy of the plug-in */
    shared: function (json) {
      try {
        var o = typeof json === 'string' ? JSON.parse(json) : json, k;
        if (o && Array.isArray(o.user)) o.user.forEach(function (u) { if (u && typeof u.name === 'string' && u.data && !S.user.some(function (x) { return x.name === u.name; })) S.user.push(u); });
        if (o && o.midi && typeof o.midi === 'object') for (k in o.midi) if (S.midi[k] === undefined) S.midi[k] = o.midi[k];
      } catch (e) { /* ignore a damaged copy */ }
    },
    getState: function () { return JSON.stringify(S); },
    setState: function (json) { S = applyState(typeof json === 'string' ? JSON.parse(json) : json); pushAll(); sendPower(); Scope.dirty = true; if (hooks.reload) hooks.reload(); histClear(); }
  };
  /* host-facing API (used by a native AUv3 wrapper's web view, or for scripting) */
  window.VectaSonic = {
    parameters: PARAMS,
    setParameter: function (address, value) { setParam(address, value); },
    getParameter: function (address) { return gp(address); },
    getState: function () { return JSON.stringify(S); },
    setState: function (json) { S = applyState(typeof json === 'string' ? JSON.parse(json) : json); if (started) pushAll(); hooks.reload && hooks.reload(); histClear(); },
    noteOn: noteOn, noteOff: noteOff, bank: BANK, init: function () { return initAll().then(function () { hooks.reload && hooks.reload(); }); }, loadPreset: function (d) { loadPreset(d); hooks.reload && hooks.reload(); }, snapshot: snapshot
  };
