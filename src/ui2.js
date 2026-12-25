  /* VectaSonic UI, part 2: controls, panels, layout, start-up. */
  /* how a script slider shows its value: whole numbers and switches read as such */
  function sfmt(s) { return function (v) { var x = s.min + (s.max - s.min) * v; return s.kind === 2 ? (x >= 0.5 ? 'On' : 'Off') : s.kind === 1 ? String(Math.trunc(x)) : x.toFixed(2); }; }
  function btn(label, fn, cls, pressed) {
    var b = h('button', { type: 'button', class: cls || '', onclick: fn }, label);
    if (pressed !== undefined) b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    return b;
  }
  function sec(t, extra) { return h('div', { class: 'sec' }, h('span', { text: t }), extra); }
  /* a section title with a ? that opens the user guide at the entry about it */
  function hsec(t, topic) { var b = btn('?', function () { openHelp(topic); }, 'mini help'); b.setAttribute('aria-label', 'Help: ' + topic); return sec(t, b); }
  function openHelp(topic) {
    openInfo(false);
    var hit = Array.prototype.find.call(document.querySelectorAll('#modal .man-sub'), function (e) { return e.textContent === topic; });
    if (!hit) return;
    var d = hit.closest('details'); if (d) d.open = true;
    setTimeout(function () { hit.scrollIntoView({ block: 'start' }); hit.classList.add('flash'); setTimeout(function () { hit.classList.remove('flash'); }, 1600); }, 30);
  }
  function note(t) { return h('p', { class: 'note', text: t }); }
  function attachMenu(el, a) {
    var t = 0, sx = 0, sy = 0, cancel = function () { clearTimeout(t); };
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); cancel(); openMenu(a, e.clientX, e.clientY); });
    el.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; cancel(); t = setTimeout(function () { openKeys(a); }, 600); });
    el.addEventListener('pointermove', function (e) { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 8) cancel(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { el.addEventListener(n, cancel); });
  }
  /* double-tap (or double-click) a control to send it to zero; double-tap again at zero to return to its starting value */
  function dblTap(el, fn, read) {
    var t = 0, x = 0, y = 0, hit = false, pre;
    /* the first tap may already move a slider, so the value from before the gesture is what decides zero or starting value */
    el.addEventListener('pointerdown', function (e) { var now = Date.now(); hit = now - t < 380 && Math.abs(e.clientX - x) + Math.abs(e.clientY - y) < 40; if (!hit && read) pre = read(); t = hit ? 0 : now; x = e.clientX; y = e.clientY; });
    el.addEventListener('pointerup', function () { if (hit) { hit = false; setTimeout(function () { fn(pre); }, 0); } });
  }
  function zeroOf(a, zn) { var p = PARAMS[a]; return zn !== undefined ? fromNorm(p, zn) : clamp(0, p.min, p.max); }
  function slider(a, label, grp, f, zn, snapFn) {
    var p = PARAMS[a], inp = h('input', { type: 'range', min: 0, max: 1000, step: 1, id: 'p' + a + grp }), val = h('span', { class: 'val' });
    var row = h('label', { class: 'row' }, h('span', { class: 'lab', title: String(label || p.short).replace(/_/g, ' '), text: String(label || p.short).replace(/_/g, ' ') }), inp, val);
    var upd = function () { inp.value = Math.round(toNorm(p, gp(a)) * 1000); val.textContent = f ? f(gp(a)) : fmt(p, gp(a)); row.classList.toggle('auto', laneOf(a) >= 0); };
    inp.addEventListener('input', function () { var v = fromNorm(p, inp.value / 1000); setParam(a, snapFn ? snapFn(v) : v); });
    dblTap(row, function (pre) { var z = zeroOf(a, zn); setParam(a, Math.abs(pre - z) < 1e-6 ? p.def : z); }, function () { return gp(a); });
    attachMenu(row, a); bind(a, upd, grp); upd();
    return row;
  }
  function toggle(a, label, grp, cls) {
    /* switches that show or hide other controls redraw the panel */
    var b = btn(label, function () { setParam(a, gp(a) >= 0.5 ? 0 : 1); if (a === 66 || a === 501 || a === 522) setTimeout(buildInsp, 0); }, cls);
    var upd = function () { b.setAttribute('aria-pressed', gp(a) >= 0.5 ? 'true' : 'false'); };
    b.setAttribute('aria-label', PARAMS[a].name);
    attachMenu(b, a); bind(a, upd, grp); upd();
    return b;
  }
  function field(a, grp, also) {
    var p = PARAMS[a], val = h('span', { class: 'val' });
    var el = h('div', { class: 'fld', role: 'slider', tabindex: 0, 'aria-label': p.name, 'aria-valuemin': p.min, 'aria-valuemax': p.max }, h('span', { class: 'dim', text: p.short }), val);
    var upd = function () { val.textContent = fmt(p, gp(a)); el.classList.toggle('auto', laneOf(a) >= 0); el.setAttribute('aria-valuenow', gp(a)); };
    var set = function (v) { setParam(a, p.dec === 0 ? Math.round(v) : v); if (also) also().forEach(function (o) { setParam(o, gp(a)); }); };
    var sx = 0, sy = 0, sv = 0, drag = false;
    el.addEventListener('pointerdown', function (e) { drag = true; sx = e.clientX; sy = e.clientY; sv = gp(a); try { el.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
    el.addEventListener('pointermove', function (e) { if (!drag) return; var d = (e.clientX - sx) - (e.clientY - sy); if (Math.abs(d) >= 3) set(sv + d * (p.max - p.min) / 400); });
    ['pointerup', 'pointercancel'].forEach(function (n) { el.addEventListener(n, function () { drag = false; }); });
    el.addEventListener('keydown', function (e) { var s = (p.max - p.min) / 100; if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { set(gp(a) + s); e.preventDefault(); } if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { set(gp(a) - s); e.preventDefault(); } });
    dblTap(el, function (pre) { drag = false; var z = zeroOf(a); set(Math.abs(pre - z) < 1e-6 ? p.def : z); }, function () { return gp(a); });
    attachMenu(el, a); bind(a, upd, grp); upd();
    return el;
  }

  /* ---------- long-press / right-click menu ---------- */
  function closeMenu() { $('#menu').hidden = true; }
  function openMenu(a, x, y) {
    var m = $('#menu'), p = PARAMS[a], li = laneOf(a), cc = null, k;
    for (k in S.midi) if (S.midi[k] === a) cc = k;
    var inp = h('input', { type: 'number', id: 'menuVal', step: 'any', value: +gp(a).toFixed(4), 'aria-label': 'Value for ' + p.name });
    var apply = function () { var v = parseFloat(inp.value); if (isFinite(v)) setParam(a, v); closeMenu(); };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') apply(); });
    rc(m, 
      h('div', { class: 'mt' }, h('span', { text: p.name }), h('span', { class: 'mono', text: fmt(p, gp(a)) })),
      btn(li >= 0 ? 'Remove timeline lane' : 'Add timeline lane', function () {
        if (li >= 0) S.lanes.splice(li, 1); else { S.lanes.push({ a: a, keys: [{ t: 0, v: gp(a), c: 'ease' }] }); S.ui.timeline = true; }
        TL.lane = -1; TL.key = -1; closeMenu(); save(); refreshAll();
      }),
      btn('Keyframes and LFOs…', function () { openKeys(a); }),
      midiOK ? btn(learn === a ? 'Move a MIDI knob now…' : cc !== null ? 'MIDI learn (now CC ' + cc + ')' : 'MIDI learn', function () { learn = a; openMenu(a, x, y); }) : h('div', { class: 'mi dim', text: 'MIDI is not available here' }),
      cc !== null ? btn('Clear MIDI mapping', function () { delete S.midi[cc]; closeMenu(); save(); if (S.tab === 'mod') buildInsp(); }) : null,
      h('div', { class: 'mi' }, inp, btn('Set', apply)),
      btn('Reset to default', function () { setParam(a, p.def); closeMenu(); })
    );
    m.hidden = false;
    var r = m.getBoundingClientRect();
    m.style.left = clamp(x, 8, Math.max(8, innerWidth - r.width - 8)) + 'px';
    m.style.top = clamp(y, 8, Math.max(8, innerHeight - r.height - 8)) + 'px';
  }
  /* ---------- keyframe window: long-press any control. Draw keyframes for it and pick an LFO for it in one place. ---------- */
  var keySnap = 0.25, SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs) { var e = document.createElementNS(SVGNS, tag), k; for (k in attrs || {}) e.setAttribute(k, attrs[k]); return e; }
  function openKeys(a) {
    closeMenu(); syncBars();
    var m = $('#modal'), p = PARAMS[a], W = 1000, H = 240, sel = null, drag = false, lastTap = 0, lastKey = null;
    var lane = function () { var i = laneOf(a); return i >= 0 ? S.lanes[i] : null; };
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', class: 'kf', id: 'kfLane', role: 'img', 'aria-label': 'Keyframes for ' + p.name });
    var info = h('div', { class: 'row kfinfo' }), lfoBox = h('div', null);
    var yOf = function (v) { return 8 + (1 - toNorm(p, v)) * (H - 16); }, vOf = function (y) { var v = fromNorm(p, 1 - (y - 8) / (H - 16)); return p.bool ? (v >= (p.min + p.max) / 2 ? p.max : p.min) : v; };
    var xOf = function (t) { return t / BEATS * W; };
    function draw() {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      for (var b = 0; b <= BARS; b++) svg.append(sv('line', { x1: xOf(b * 4), x2: xOf(b * 4), y1: 0, y2: H, class: b % 4 ? 'kg' : 'kg kg4' }));
      svg.append(sv('line', { x1: 0, x2: W, y1: yOf(p.def), y2: yOf(p.def), class: 'kg kdef' }));
      var ln = lane();
      if (ln && ln.keys.length) {
        var d = '';
        for (var i = 0; i <= 250; i++) { var t = i / 250 * BEATS, v = laneValue(ln, t); d += (i ? 'L' : 'M') + xOf(t).toFixed(1) + ' ' + yOf(v).toFixed(1); }
        svg.append(sv('path', { d: d, class: 'kcurve' }));
        ln.keys.forEach(function (k) { svg.append(sv('circle', { cx: xOf(k.t), cy: yOf(k.v), r: k === sel ? 13 : 9, class: k === sel ? 'kkey on' : 'kkey' })); });
      } else { var tx = sv('text', { x: W / 2, y: H / 2, class: 'khint', 'text-anchor': 'middle' }); tx.textContent = 'Tap to add a keyframe'; svg.append(tx); }
      var keys = ln ? ln.keys.length : 0;
      rc(info,
        h('span', { class: 'mono grow', text: sel ? 'Bar ' + (Math.floor(sel.t / 4) + 1) + '.' + (Math.floor(sel.t % 4) + 1) + (sel.t % 1 ? '+' + (sel.t % 1).toFixed(2) : '') + ' · ' + fmt(p, sel.v) : keys + ' keyframe' + (keys === 1 ? '' : 's') }),
        sel ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Curve after this keyframe' }, [['ease', 'Ease'], ['linear', 'Linear'], ['hold', 'Hold'], ['curve', 'Curve']].map(function (c) { return btn(c[1], function () { sel.c = c[0]; if (c[0] === 'curve' && !sel.h) sel.h = CURVE0.slice(); changed(); }, 'mini', sel.c === c[0]); })) : null,
        sel ? btn('Delete key', function () { remove(sel); }, 'mini') : null);
    }
    function changed() { var ln = lane(); if (ln) ln.keys.sort(function (x, y) { return x.t - y.t; }); save(); draw(); }
    function remove(k) { var ln = lane(); if (!ln) return; ln.keys.splice(ln.keys.indexOf(k), 1); if (!ln.keys.length) S.lanes.splice(laneOf(a), 1); sel = null; changed(); }
    function at(e) { var r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H, sx: r.width / W, sy: r.height / H }; }
    svg.addEventListener('pointerdown', function (e) {
      var q = at(e), ln = lane(), hit = null, best = 1e9;
      if (ln) ln.keys.forEach(function (k) { var dx = (xOf(k.t) - q.x) * q.sx, dy = (yOf(k.v) - q.y) * q.sy, dd = dx * dx + dy * dy; if (dd < 22 * 22 && dd < best) { best = dd; hit = k; } });
      var now = Date.now();
      if (hit && hit === lastKey && now - lastTap < 380) { lastKey = null; remove(hit); return; }
      lastTap = now; lastKey = hit;
      if (!hit) {
        if (!ln) { ln = { a: a, keys: [] }; S.lanes.push(ln); }
        hit = { t: clamp(Math.round(q.x / W * BEATS / keySnap) * keySnap, 0, BEATS - 0.25), v: vOf(q.y), c: 'ease' };
        ln.keys = ln.keys.filter(function (k) { return Math.abs(k.t - hit.t) > 1e-6; }); ln.keys.push(hit);
      }
      sel = hit; drag = true; try { svg.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } changed();
    });
    svg.addEventListener('pointermove', function (e) {
      if (!drag || !sel) return; var q = at(e), ln = lane(), t = clamp(Math.round(q.x / W * BEATS / keySnap) * keySnap, 0, BEATS - 0.25);
      if (ln && !ln.keys.some(function (k) { return k !== sel && Math.abs(k.t - t) < 1e-6; })) sel.t = t;
      sel.v = vOf(q.y); draw();
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { svg.addEventListener(n, function () { if (drag) { drag = false; changed(); } }); });
    var snap = h('select', { id: 'kfSnap', 'aria-label': 'Snap keyframes to' }, [[0.25, '1/16'], [0.5, '1/8'], [1, '1 beat'], [4, '1 bar']].map(function (o) { return h('option', { value: o[0], selected: keySnap === o[0], text: 'Snap ' + o[1] }); }));
    snap.addEventListener('change', function () { keySnap = +snap.value; });
    function lfos() {
      var rows = [];
      if (p.bool) rows.push(note('On and off switches can have keyframes but not an LFO.'));
      else {
        rows.push(h('div', { class: 'trio wrap' }, S.lfos.slice(0, 8).map(function (o, i) {
          var has = o.dests.some(function (d) { return d.a === a; });
          return btn('LFO ' + (i + 1) + (has ? ' ✓' : ''), function () {
            var k = -1; o.dests.forEach(function (d, j) { if (d.a === a) k = j; });
            if (k >= 0) o.dests.splice(k, 1); else if (o.dests.length >= 8) { alertNote('LFO ' + (i + 1) + ' already moves 8 controls. Remove one in the Mod tab first.'); return; } else { o.dests.push({ a: a, amt: 0.25 }); o.on = true; }
            sendLfo(i); save(); lfos();
          }, 'grow', has);
        })));
        S.lfos.slice(0, 8).forEach(function (o, i) {
          o.dests.forEach(function (d) {
            if (d.a !== a) return;
            var push = function () { sendLfo(i); save(); };
            var r = h('input', { type: 'range', min: -100, max: 100, id: 'kfAmt' + i, value: Math.round(d.amt * 100) }), v = h('span', { class: 'val', text: Math.round(d.amt * 100) + '%' });
            r.addEventListener('input', function () { d.amt = r.value / 100; v.textContent = r.value + '%'; push(); });
            var shp = h('select', { id: 'kfShape' + i, 'aria-label': 'LFO ' + (i + 1) + ' shape' }, LFO_SHAPES.map(function (nm, k) { return h('option', { value: k, selected: o.shape === k, text: nm }); }));
            shp.addEventListener('change', function () { o.shape = +shp.value; push(); });
            var dv = h('select', { id: 'kfDiv' + i, 'aria-label': 'LFO ' + (i + 1) + ' length' }, LFO_DIV.map(function (q2, k) { return h('option', { value: k, selected: o.div === k, text: q2[0] }); }));
            dv.addEventListener('change', function () { o.div = +dv.value; o.sync = true; push(); });
            rows.push(h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', { text: 'LFO ' + (i + 1) }), h('span', { class: 'grow' }), btn(o.on ? 'On' : 'Off', function () { o.on = !o.on; push(); lfos(); }, 'mini', o.on), btn(o.bi ? 'Bipolar' : 'Polar', function () { o.bi = !o.bi; push(); lfos(); }, 'mini', o.bi)),
              h('label', { class: 'row' }, h('span', { class: 'lab', text: 'Amount' }), r, v), h('div', { class: 'row' }, shp, dv)));
          });
        });
        rows.push(note('Tap an LFO to let it move this control; tap again to stop. Lengths here are tempo-synced; the Mod tab has free-running Hz too.'));
      }
      rc(lfoBox, rows);
    }
    function alertNote(t) { rc(lfoBox, note(t)); setTimeout(lfos, 2200); }
    var val = h('input', { type: 'number', id: 'kfVal', step: 'any', value: +gp(a).toFixed(4), 'aria-label': 'Value for ' + p.name });
    rc(m, h('div', { class: 'sheet wide' },
      h('div', { class: 'ph' }, h('b', { class: 'big', text: 'KEYFRAMES' }), h('span', { class: 'mono dim', text: p.name }), h('span', { class: 'grow' }), btn('Close', function () { m.hidden = true; TL.lane = -1; TL.key = -1; refreshAll(); })),
      note('Tap the strip to add a keyframe; drag one to move it; double-tap one to delete it. The curve plays with the timeline over ' + BARS + ' bars.'),
      svg, info,
      h('div', { class: 'trio wrap' }, snap,
        btn('Clear keyframes', function () { var i = laneOf(a); if (i >= 0) S.lanes.splice(i, 1); sel = null; changed(); }),
        btn('Show in timeline', function () { if (laneOf(a) < 0) S.lanes.push({ a: a, keys: [{ t: 0, v: gp(a), c: 'ease' }] }); S.ui.timeline = true; m.hidden = true; save(); refreshAll(); })),
      sec('LFO'), lfoBox,
      sec('Value'), h('div', { class: 'trio' }, val, btn('Set', function () { var v = parseFloat(val.value); if (isFinite(v)) setParam(a, v); }), btn('Reset to default', function () { setParam(a, p.def); val.value = +p.def.toFixed(4); }))));
    draw(); lfos(); m.hidden = false;
  }
  document.addEventListener('pointerdown', function (e) { if (!$('#menu').hidden && !e.target.closest('#menu')) closeMenu(); }, true);

  /* ---------- top bar ---------- */
  function uiToggle(label, key) { return btn(label, function () { S.ui[key] = !S.ui[key]; save(); refreshAll(); }, '', S.ui[key]); }
  /* Undo and Redo, left of Code; greyed out when there is nothing to undo or redo */
  function histBtn(label, fn, can) { var b = btn(label === 'Undo' ? '↶ Undo' : 'Redo ↷', fn, 'hist'); b.setAttribute('aria-label', label); b.disabled = !can(); b.dataset.hist = label; return b; }
  hooks.hist = function () { [].forEach.call(document.querySelectorAll('#top [data-hist]'), function (b) { b.disabled = !(b.dataset.hist === 'Undo' ? canUndo() : canRedo()); }); };
  hooks.histReset = function () { FXP.edit = null; FXP.pin = null; TL.lane = -1; TL.key = -1; PIN.l = -1; PIN.i = -1; };
  function buildTop() {
    var views = [['quad', 'Quad'], ['stack', 'Stack'], ['solo', 'Solo'], ['master', 'Master']];
    var op = null;
    if (S.ui.fs) {
      var r = h('input', { type: 'range', min: 0, max: 100, step: 1, id: 'opacity', value: S.ui.opacity }), v = h('span', { class: 'val', text: S.ui.opacity + '%' });
      r.addEventListener('input', function () { S.ui.opacity = +r.value; v.textContent = r.value + '%'; document.body.style.setProperty('--op', S.ui.opacity / 100); save(); });
      op = h('label', { class: 'row op' }, h('span', { text: 'Opacity' }), r, v);
    }
    rc($('#top'), 
      h('div', { class: 'brand' }, h('small', { text: 'DREAM MUSIC TEMPLE' }), h('b', { text: 'VEKTUR SONIC' })),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Scope view' }, views.map(function (d) { return btn(d[1], function () { S.view = d[0]; save(); refreshAll(); }, '', S.view === d[0]); })),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Layer to edit' }, [0, 1, 2, 3].map(function (l) { return btn('L' + (l + 1), function () { selectLayer(l); }, '', S.sel === l); })),
      btn(S.preset ? 'Presets · ' + S.preset : 'Presets', openPresets, 'prs'),
      h('span', { class: 'grow' }),
      h('div', { class: 'seg undo', role: 'group', 'aria-label': 'Undo and redo' }, histBtn('Undo', histUndo, canUndo), histBtn('Redo', histRedo, canRedo)),
      uiToggle('Code', 'code'), uiToggle('Controls', 'controls'), uiToggle('Timeline', 'timeline'), uiToggle('Keys', 'keys'),
      op,
      btn(S.ui.fs ? 'Exit full' : 'Full screen', toggleFs, 'fsb', S.ui.fs),
      S.ui.fs ? btn('Hide all', function () { S.ui.hide = true; layout(); }) : null,
      btn(TL.playing ? 'Stop' : 'Play', function () { setPlaying(!TL.playing); buildTop(); }, 'play', TL.playing),
      btn(S.ui.monitor ? 'Sound' : 'Muted', function () { S.ui.monitor = !S.ui.monitor; if (gain) gain.gain.value = S.ui.monitor ? 1 : 0; save(); buildTop(); }, '', S.ui.monitor)
    );
  }
  function toggleFs() {
    S.ui.fs = !S.ui.fs; S.ui.hide = false;
    try {
      var d = document, el = d.documentElement;
      if (S.ui.fs && el.requestFullscreen && !d.fullscreenElement) { var pr = el.requestFullscreen(); if (pr && pr.catch) pr.catch(function () {}); }
      else if (!S.ui.fs && d.fullscreenElement && d.exitFullscreen) d.exitFullscreen();
    } catch (e) { /* the in-page overlay mode still works */ }
    save(); refreshAll();
  }

  /* ---------- scope tiles ---------- */
  function selectLayer(l) { if (S.sel === l) return; S.sel = l; save(); refreshAll(); }
  function buildTiles() {
    clearGroup('tiles');
    var el = $('#tiles'); el.className = S.view === 'quad' ? 'quad' : '';
    var chips = function () { return h('div', { class: 'chips' }, [0, 1, 2, 3].map(function (l) { return btn(String(l + 1), function () { selectLayer(l); }, '', S.sel === l); })); };
    var tile = function (l, title) {
      var t = h('div', { class: 'tile' + (l === S.sel && S.view === 'quad' ? ' sel' : '') }, h('div', { class: 'name', text: title }));
      if (S.view === 'quad') {
        t.append(h('div', { class: 'ms' }, toggle(LB(l) + 97, 'On', 'tiles'), toggle(LB(l) + 16, 'M', 'tiles'), toggle(LB(l) + 17, 'S', 'tiles')));
        t.addEventListener('pointerdown', function (e) { if (!e.target.closest('button')) selectLayer(l); });
        t.addEventListener('dblclick', function (e) { if (!e.target.closest('button')) { S.view = 'solo'; refreshAll(); } });
      } else if (S.view !== 'master') t.append(chips());
      return t;
    };
    if (S.view === 'quad') el.replaceChildren.apply(el, [0, 1, 2, 3].map(function (l) { return tile(l, (l + 1) + ' · ' + S.layers[l].shape); }));
    else rc(el, tile(S.sel, S.view === 'stack' ? 'Stack · all four layers' : S.view === 'solo' ? 'Layer ' + (S.sel + 1) + ' · ' + S.layers[S.sel].shape : 'Master output · the summed signal'));
  }

  /* ---------- inspector ---------- */
  var mouse = { x: 0.5, y: 0.5 };
  function srcExtra(L, l) {
    var b = LB(l), t = 0;
    if (L.shape === 'Audio input') return [slider(b + 19, 'Input gain', 'insp'), h('div', { class: 'trio' }, toggle(b + 76, 'Swap left and right', 'insp', 'grow')), note(input.status || 'Left input drives X, right input drives Y.')];
    if (L.shape !== 'Text') return null;
    var again = function () { clearTimeout(t); t = setTimeout(function () { sendSource(l); save(); }, 250); };
    var inp = h('input', { type: 'text', id: 'textStr', maxlength: 120, value: L.text.str, placeholder: 'Type a sentence', 'aria-label': 'Text to draw' });
    inp.addEventListener('input', function () { L.text.str = inp.value; again(); });
    var font = h('select', { id: 'textFont', 'aria-label': 'Font' }, Shapes.fonts.map(function (f) { return h('option', { value: f.name, selected: f.name === L.text.font, text: f.name + (f.kind === 'stroke' ? ' (stroke)' : ' (outline)') }); }));
    font.addEventListener('change', function () { L.text.font = font.value; again(); });
    var dep = h('input', { type: 'range', min: 0, max: 40, id: 'textDepth', value: Math.round(L.text.depth * 100) }), dv = h('span', { class: 'val', text: Math.round(L.text.depth * 100) + '%' });
    dep.addEventListener('input', function () { L.text.depth = dep.value / 100; dv.textContent = dep.value + '%'; again(); });
    dblTap(dep, function () { dep.value = 0; dep.dispatchEvent(new Event('input')); });
    return [inp, h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Font' }), font), h('label', { class: 'row' }, h('span', { class: 'lab', text: '3D depth' }), dep, dv)];
  }
  var engineMsg = '';
  function confirmBox(title, text, yes, fn) {
    var box = h('div', { class: 'confirm', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title });
    var close = function () { box.remove(); };
    var cancel = btn('Cancel', close, 'grow'), ok = btn(yes || 'Confirm', function () { close(); fn(); }, 'grow danger');
    box.append(h('div', { class: 'cbox' }, h('b', { class: 'big', text: title }), h('p', { class: 'read', text: text }), h('div', { class: 'trio' }, cancel, ok)));
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    document.body.append(box); cancel.focus();
  }
  function clearLayer(l) {
    var L = S.layers[l], a;
    for (a in PARAMS) if (PARAMS[a].layer === l) setParam(+a, PARAMS[a].def, true);
    if (PIN.l === l) { PIN.l = -1; PIN.i = -1; } if (pinPrev.l === l) pinPrev = { l: -1, key: '' };
    L.shape = 'Empty'; L.script = ''; L.sliders = []; L.notes = []; L.pins = []; L.fxpins = []; delete L.fxBase; if (FXP.l === l) { FXP.pin = null; FXP.edit = null; } L.stack = []; L.stackMode = 'par'; L.stackBeats = 4; L.stackErr = []; L.adds = []; L.grid = ['', '', '', '', '', '', '', '']; L.mod = false; L.status = ''; L.kind = ''; L.text = { str: 'VECTASONIC', font: 'Vector', depth: 0 };
    S.lanes = S.lanes.filter(function (ln) { return PARAMS[ln.a].layer !== l; }); S.lfos.forEach(function (o, i) { o.dests = o.dests.filter(function (d) { return PARAMS[d.a].layer !== l; }); sendLfo(i); }); TL.lane = -1; TL.key = -1;
    sendSource(l); sendStack(l); sendAdds(l); save(); refreshAll();
  }
  /* up to four shapes added to the layer: scripts read them with shape(1 .. 4, t) */
  function addsBlock(l) {
    var L = S.layers[l]; if (!Array.isArray(L.adds)) L.adds = [];
    var custom = Object.keys(S.custom || {});
    var sels = [0, 1, 2, 3].map(function (k) {
      var groups = Shapes.groups.map(function (g) { return h('optgroup', { label: g.title }, g.items.map(function (n) { return h('option', { value: n, selected: L.adds[k] === n, text: n }); })); });
      if (custom.length) groups.push(h('optgroup', { label: 'Imported' }, custom.map(function (n) { return h('option', { value: n, selected: L.adds[k] === n, text: n }); })));
      var sel = h('select', { id: 'add' + k, 'aria-label': 'Added shape ' + (k + 1) }, h('option', { value: '', text: (k + 1) + ' · none' }), groups);
      sel.addEventListener('change', function () { L.adds[k] = sel.value; while (L.adds.length && !L.adds[L.adds.length - 1]) L.adds.pop(); sendAdds(l); save(); });
      return sel;
    });
    return h('div', null, sec('Added shapes'), h('div', { class: 'adds' }, sels),
      note('Shapes for scripts to use, such as Skyscraper sphere and Impossible spin. A script reads them with shape(1, t) to shape(4, t); they do not draw on their own.'));
  }
  function tabLayer(body) {
    var b = LB(), L = S.layers[S.sel], trio = function (o, also) { return h('div', { class: 'trio' }, [0, 1, 2].map(function (i) { return field(b + o + i, 'insp', also); })); };
    var linked = function () { return S.ui.link ? [b + 10, b + 11, b + 12] : []; };
    body.append(
      sec('Source'),
      h('div', { class: 'trio' }, btn(L.shape + '  ›', openLib, 'grow src'), btn(L.mod && L.shape !== 'Script' ? 'Script on' : 'Scripts', openScripts, '', L.mod && L.shape !== 'Script' ? true : undefined), L.shape === 'Script' ? btn('Edit code', function () { S.ui.code = true; save(); refreshAll(); }) : null),
      h('div', { class: 'srcx' }, srcExtra(L, S.sel)),
      addsBlock(S.sel),
      slider(b, 'Level', 'insp'), freqRow(S.sel), slider(b + 2, 'Phase', 'insp'), slider(b + 3, 'Points', 'insp'),
      layerReact(S.sel),
      gp(501) >= 0.5 ? h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Arpeggiator' }), arpSwitch(S.sel, 'Plays the arpeggio')) : null,
      sec('Translate'), trio(4), sec('Rotate'), trio(7),
      sec('Scale', btn(S.ui.link ? 'Linked' : 'Separate', function () { S.ui.link = !S.ui.link; save(); buildInsp(); }, 'mini', S.ui.link)), trio(10, linked),
      sec('Envelope'), slider(b + 77, 'Attack', 'insp'), slider(b + 78, 'Decay', 'insp'), slider(b + 79, 'Sustain', 'insp'), slider(b + 80, 'Release', 'insp'),
      note('The envelope shapes the layer each time a note starts: piano-roll notes, or the keyboard when Global > Sound only while a key is held is on.'),
      sec('Pitch envelope'), slider(b + 98, 'Pitch drop', 'insp'), slider(b + 99, 'Pitch time', 'insp'),
      note('Each note starts Pitch drop semitones above its pitch (below it when negative) and glides to the note over Pitch time. A short time and a big drop make a kick drum\'s thump; a slow one makes a laser or a falling bass. 0 turns it off.'),
      h('div', { class: 'trio' }, toggle(b + 97, 'On', 'insp', 'grow'), toggle(b + 16, 'Mute', 'insp', 'grow'), toggle(b + 17, 'Solo', 'insp', 'grow'), toggle(b + 18, 'Keytrack', 'insp', 'grow')),
      h('div', { class: 'trio' }, btn(L.notes.length ? 'Piano roll · ' + L.notes.length + ' notes' : 'Piano roll', function () { openRoll(S.sel); }, 'grow')),
      h('div', { class: 'trio' }, btn('Clear layer ' + (S.sel + 1), function () { var l = S.sel; confirmBox('Clear layer ' + (l + 1) + '?', 'This removes the layer\'s object, its script and script stack, all eight effects, its notes, script pins and automation lanes, and resets its controls. It cannot be undone.', 'Clear layer', function () { clearLayer(l); }); }, 'grow danger'))
    );
  }
  /* React to sound, right under the shape: the shape grows, spins, bounces, shakes or brightens with the sound.
     It listens to the same input as Audio react (the microphone in the app, the incoming audio in Vektur Sonic FX). */
  /* Sound: hear the shapes, the input (microphone in the app, incoming audio in Vektur Sonic FX), or both */
  function soundRow() {
    var fx = NATIVE && !window.VS_STANDALONE, inName = fx ? 'Incoming audio' : 'Microphone';
    return h('div', { class: 'soundRow' },
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'You hear' }), pick(539, 'outSound', 'What you hear', [[0, 'Shape'], [1, inName], [2, 'Both']], true)),
      gp(539) !== 1 ? slider(585, 'Shape level', 'insp') : null,
      gp(539) >= 0.5 ? slider(584, inName === 'Microphone' ? 'Mic level' : 'Input level', 'insp') : null,
      note('Shape level and ' + (fx ? 'Input' : 'Mic') + ' level change only what you hear: the shapes keep their size on the scope. (The layer Level slider changes both.)'),
      gp(539) >= 0.5 && !fx ? note('Use headphones while you hear the microphone: through the speaker it picks itself up and can howl. There is a short delay on the microphone sound.') : null);
  }
  /* Frequency with Notes: snaps to the notes of the western scale (equal temperament, A = 440 Hz) and shows the note */
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function hzNote(f) { return Math.round(69 + 12 * Math.log2(f / 440)); }
  function noteHz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function hzLabel(f) { var n = hzNote(f); return NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1); }
  function freqRow(l) {
    if (!Array.isArray(S.ui.fNotes)) S.ui.fNotes = [false, false, false, false];
    var a = LB(l) + 1, on = !!S.ui.fNotes[l], p = PARAMS[a];
    var snap = function (v) { return clamp(noteHz(hzNote(v)), p.min, p.max); };
    var fm = function (v) { var near = Math.abs(1200 * Math.log2(v / noteHz(hzNote(v)))) < 1; return (near ? hzLabel(v) + ' · ' : '≈' + hzLabel(v) + ' · ') + (v < 100 ? v.toFixed(2) : v.toFixed(1)) + ' Hz'; };
    var b = btn('Notes', function () {
      S.ui.fNotes[l] = !on; if (!on) setParam(a, snap(gp(a)));
      save(); buildInsp();
    }, 'mini', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', 'Snap Frequency to musical notes');
    /* the slider keeps the whole row; with Notes on, the note and Hz go on the line underneath, with the button */
    var row = slider(a, 'Frequency', 'insp', undefined, undefined, on ? snap : undefined);
    if (!on) return h('div', { class: 'freqwrap' }, row, h('div', { class: 'freqsub' }, h('span', { class: 'grow' }), b));
    row.classList.add('nv');
    var info = h('span', { class: 'freqinfo mono' }), upd = function () { info.textContent = fm(gp(a)); };
    bind(a, upd, 'insp'); upd();
    return h('div', { class: 'freqwrap' }, row, h('div', { class: 'freqsub' }, info, h('span', { class: 'grow' }), b));
  }
  function layerReact(l) {
    var q = 572 + l * 3, band = Math.round(gp(q));
    return h('div', { id: 'layerReact' },
      hsec('React to sound', 'Audio react'),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Listens to' }),
        pick(q, 'lrBand', 'Layer ' + (l + 1) + ' reacts to', [[0, 'Off'], [1, 'Whole level'], [2, 'Low (bass)'], [3, 'Mid'], [4, 'High (treble)']], true)),
      band ? h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Shape' }), pick(q + 2, 'lrMoves', 'Layer ' + (l + 1) + ' reaction', [[0, 'Grows'], [1, 'Spins'], [2, 'Bounces'], [3, 'Shakes'], [4, 'Brightens']])) : null,
      band ? slider(q + 1, 'Amount', 'insp') : null,
      soundRow(),
      band ? note(NATIVE && !window.VS_STANDALONE ? 'Listening to the sound coming into Vektur Sonic FX. (The instrument version, Vektur Sonic, has no audio input.)' : 'Listening to the microphone. Sensitivity, Glide and the band splits are in Global > Audio react and routes.') : null);
  }
  function tabFx(body) {
    var b = LB();
    if (FXP.edit && FXP.l === S.sel) body.append(h('div', { class: 'card fxpinbar' }, h('b', { text: 'Editing effects pin ' + (S.layers[S.sel].fxpins.indexOf(FXP.edit) + 1) + ' (bar ' + (Math.floor(FXP.edit.t / 4) + 1) + ')' }), h('span', { class: 'grow' }), btn('Done', function () { finishFxEdit(true); }, 'mini on'), btn('Cancel', function () { finishFxEdit(false); }, 'mini')));
    for (var s = 0; s < 8; s++) (function (s) {
      var o = b + 20 + s * 5, type = Math.round(gp(o));
      var sel = h('select', { id: 'fxsel' + s, 'aria-label': 'Effect in slot ' + (s + 1) }, FX.map(function (f, i) { return h('option', { value: i, selected: i === type, text: f.name }); }));
      sel.addEventListener('change', function () { setParam(o, +sel.value); if ([1, 28, 29, 30].indexOf(+sel.value) >= 0) FX[+sel.value].p.forEach(function (d, i) { if (d[2] !== undefined) setParam(fxAddr(b, s, i), d[2]); }); if (+sel.value === 26) { setParam(o + 2, 0); setParam(o + 3, 0); setParam(o + 4, 0); setParam(b + 89 + s, 1); } if (+sel.value === 27) { setParam(o + 2, 0.75); setParam(o + 3, 0.5); setParam(o + 4, 0.7); setParam(b + 89 + s, 0.6); } if (+sel.value === 24) { setParam(o + 2, 0.1); setParam(o + 3, 0.5); setParam(o + 4, 0.4); setParam(b + 89 + s, 0); } if (+sel.value === 25) { setParam(o + 2, 0.75); setParam(o + 3, 0.5); setParam(o + 4, 0.75); setParam(b + 89 + s, 0.9); } if (+sel.value === 23) { setParam(o + 2, 0.75); setParam(o + 3, 0.5); setParam(o + 4, 0.4); setParam(b + 89 + s, 0.3); } if (+sel.value === 17) { setParam(o + 2, 0.8); setParam(o + 4, 0.3); setParam(b + 89 + s, 3 / 11); } if (+sel.value === 18) { setParam(o + 2, 1); setParam(o + 3, 0.5); } if (+sel.value === 19) { setParam(o + 2, 0.5); setParam(o + 3, 0.8); } if (+sel.value === 20) { setParam(o + 2, 0.4); setParam(o + 3, 0.3); setParam(o + 4, 0.5); } if (+sel.value === 21) { setParam(o + 2, 0.7); setParam(o + 3, 0.5); } if (+sel.value === 22) { setParam(o + 2, 0.6); setParam(o + 3, 0.6); setParam(o + 4, 0.4); setParam(b + 89 + s, 0.5); } buildInsp(); });
      body.append(h('div', { class: 'card' },
        h('div', { class: 'row' }, h('span', { class: 'mono dim', text: '0' + (s + 1) }), sel, type ? toggle(o + 1, 'On', 'insp', 'mini') : null),
        FX[type].p.map(function (d, i) { return slider(fxAddr(b, s, i), d[0], 'insp', d[1], d[2]); }),
        type === 24 ? squaresField(S.sel, s) : null,
        type ? slider(b + 81 + s, 'Auto speed', 'insp', function (v) { return v < 0.0005 ? 'Off' : (v * v * 4).toFixed(2) + ' Hz'; }) : null,
        type ? loopsRow(30 + S.sel * 8 + s) : null));
    })(s);
    body.append(note('Eight slots per layer. Auto speed makes an effect move by itself: its main settings travel from zero to where you set them and back. At Off the effect stays still. Loops sets how many times the effect\'s motion runs before it rests: for ever, or 1 to 32 loops, counted again each time the timeline starts. Each slot keeps the same parameter addresses whichever effect is loaded, so a host can automate them.'));
  }
  /* Program chain: presets and scripts that follow one another after a set number of bars */
  /* Global > Audio react: the pulse, and six routings from a band to a layer's size, rotation, position, level or any effect setting */
  var RBANDS = ['Off', 'Whole level', 'Low', 'Mid', 'High', 'Mod wheel', 'Pitch bend'];
  function reactTargets(l) {
    var t = ['Size', 'Rotate X', 'Rotate Y', 'Rotate Z', 'Move X', 'Move Y', 'Move Z', 'Level'], b = 100 + l * 100;
    for (var s = 0; s < 8; s++) {
      var ty = Math.round(gp(b + 20 + s * 5)), fx = FX[ty], tn = ty && fx ? fx.name : 'empty';
      for (var pi = 0; pi < 4; pi++) t.push('FX' + (s + 1) + ' ' + tn + ' · ' + (ty && fx && fx.p[pi] ? fx.p[pi][0] : 'setting ' + (pi + 1)));
    }
    return t;
  }
  function pick(a, id, label, opts, rebuild) {
    var g = h('select', { id: id, 'aria-label': label }, opts.map(function (o) { return h('option', { value: o[0], selected: Math.round(gp(a)) === +o[0], text: o[1] }); }));
    g.addEventListener('change', function () { setParam(a, +g.value); if (rebuild) buildInsp(); });
    return g;
  }
  function reactBlock() {
    var on = gp(66) >= 0.5, out = [h('div', { class: 'trio' }, toggle(66, 'Audio react', 'insp', 'grow')), soundRow()];
    if (on) out.push(slider(67, 'Sensitivity', 'insp'), slider(99, 'Glide', 'insp'), slider(68, 'Release', 'insp'), slider(69, 'Low to', 'insp'), slider(70, 'High from', 'insp'));
    if (on) out.push(h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Pulse' }),
      pick(71, 'reactPulseLayer', 'Layer that pulses', [[0, 'No layer'], [1, 'Layer 1'], [2, 'Layer 2'], [3, 'Layer 3'], [4, 'Layer 4'], [5, 'All layers']]),
      pick(72, 'reactPulseBand', 'Band the pulse follows', [[0, 'Level'], [1, 'Low'], [2, 'Mid'], [3, 'High']])), slider(73, 'Amount', 'insp'));
    for (var r = 0; r < 6; r++) (function (r) {
      var q = 75 + r * 4, band = Math.round(gp(q)), l = Math.min(3, Math.max(0, Math.round(gp(q + 1)) - 1));
      var row = h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Route ' + (r + 1) }),
        pick(q, 'reactBand' + (r + 1), 'Route ' + (r + 1) + ' band', RBANDS.map(function (n, i) { return [i, n]; }), true),
        band ? pick(q + 1, 'reactLayer' + (r + 1), 'Route ' + (r + 1) + ' layer', [[1, 'Layer 1'], [2, 'Layer 2'], [3, 'Layer 3'], [4, 'Layer 4']], true) : null);
      out.push(row);
      if (band) out.push(h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Moves' }), pick(q + 2, 'reactTarget' + (r + 1), 'Route ' + (r + 1) + ' target', reactTargets(l).map(function (n, i) { return [i, n]; }))),
        slider(q + 3, 'Amount', 'insp'));
    })(r);
    return h('div', { id: 'reactBox' }, out);
  }
  /* Global > Voice: pitch, glide and envelope behaviour shared by every layer */
  function voiceBlock() {
    var tl = gp(522) >= 0.5;
    return h('div', { id: 'voiceBox' },
      slider(513, 'Glide', 'insp', function (v) { return v < 0.0005 ? 'Off' : v.toFixed(2) + ' s'; }),
      h('div', { class: 'trio' }, toggle(514, 'Glide only legato', 'insp', 'grow'), toggle(518, 'Legato', 'insp', 'grow')),
      slider(515, 'Tune', 'insp'),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Octave' }), pick(516, 'vOct', 'Octave', [[-3, '-3'], [-2, '-2'], [-1, '-1'], [0, '0'], [1, '+1'], [2, '+2'], [3, '+3']])),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Curve' }), pick(520, 'vCurve', 'Envelope curve', [[0, 'Linear'], [1, 'Log (fast)'], [2, 'Exp (slow)']])),
      slider(517, 'Harmonic', 'insp', function (v) { return '× ' + Math.round(v); }),
      slider(521, 'Master rate', 'insp', function (v) { return '× ' + v.toFixed(2); }),
      slider(519, 'Velocity', 'insp'),
      h('div', { class: 'trio' }, toggle(522, 'Pitch from tempo', 'insp', 'grow')),
      tl ? slider(523, 'Tempo ×', 'insp', function (v) { return '× ' + (v < 10 ? v.toFixed(2) : Math.round(v)) + ' = ' + (gp(1) / 60 * v).toFixed(1) + ' Hz'; }) : null,
      note('Glide slides the keyboard pitch to each new note (with Glide only legato, only while another key is still held). Legato keeps the envelopes running when you play a new key over a held one. Tune, Octave, Harmonic and Master rate change the pitch of every layer; Velocity makes softer key presses quieter. Log curve opens the envelopes quickly, Exp curve slowly. Pitch from tempo locks every layer\'s frequency to the tempo times Tempo ×.'));
  }
  /* Global > Output: the processing on the final X and Y signal */
  var STEREO = ['X left, Y right', 'Swapped', 'Mono (X and Y mixed)', 'Mid and side', 'X only', 'Y only'];
  function outBlock() {
    return h('div', { id: 'outBox' },
      slider(524, 'Feedback', 'insp'),
      slider(525, 'High-pass', 'insp'),
      slider(526, 'Low-pass', 'insp'),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Stereo' }), pick(527, 'oStereo', 'Stereo mode', STEREO.map(function (n, i) { return [i, n]; }))),
      slider(528, 'Rotate', 'insp'),
      h('div', { class: 'trio' }, toggle(529, 'Soft clipping', 'insp', 'grow')),
      slider(530, 'Clip level', 'insp'),
      slider(531, 'DC offset X', 'insp'), slider(532, 'DC offset Y', 'insp'),
      slider(534, 'Smoothing', 'insp'),
      slider(533, 'Gain', 'insp', function (v) { return '× ' + v.toFixed(2); }),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Copies' }), pick(586, 'oCopies', 'How copies sound', [[0, 'Keep the level (sound as one shape)'], [1, 'Sound as drawn (quieter)']])),
      slider(535, 'Far side dim', 'insp'),
      slider(537, 'Dim low-pass', 'insp', function (v) { return v >= 19999 ? 'Off' : Math.round(v) + ' Hz'; }),
      slider(538, 'Dim high-pass', 'insp', function (v) { return v < 0.5 ? 'Off' : Math.round(v) + ' Hz'; }),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Oversampling' }), pick(536, 'oOver', 'Oversampling', [[0, 'Off'], [1, '2×'], [2, '4×']])),
      note('Feedback sends the output back into itself through a high-pass and a low-pass filter, for trails and echoes in the picture. Rotate turns the whole output. Clip level limits it, hard or (with Soft clipping) with a rounded edge. DC offset moves the picture. Smoothing softens sharp corners and harsh highs. Copies: with Duplicate, Grid, Zoom, Spin zoom or Fly-through, the picture shows the copies while the sound stays one shape at full level (Keep the level), or sounds as drawn, smaller and quieter. Far side dim draws the far side of 3D shapes dimmer on the scope; its low-pass smooths the dimming and its high-pass dims only where the depth changes quickly. Oversampling reads each shape 2 or 4 times per sample and averages, for cleaner sharp corners and jumps at high pitches, at 2 or 4 times the drawing work.'));
  }
  /* which layers play the arpeggio: lit = the layer follows it; off = it plays the keys and its own notes directly */
  function arpSwitch(l, label) {
    var a = 587 + l, b = btn(label, function () { setParam(a, gp(a) >= 0.5 ? 0 : 1); }, 'mini');
    var upd = function () { var on = !(gp(a) >= 0.5); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
    b.setAttribute('aria-label', 'Layer ' + (l + 1) + ' plays the arpeggio'); bind(a, upd, 'insp'); upd();
    return b;
  }
  function arpLayers() { return h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Layers' }), h('div', { class: 'seg', role: 'group', 'aria-label': 'Layers that play the arpeggio' }, [0, 1, 2, 3].map(function (l) { return arpSwitch(l, 'L' + (l + 1)); }))); }
  /* Global > Arpeggiator */
  var ARPMODES = ['Up', 'Down', 'Up and down', 'Down and up', 'Up and down, ends twice', 'Random', 'As played', 'Converge (outside in)', 'Diverge (inside out)', 'Low note between each', 'High note between each'];
  var ARPRATES = ['1/32', '1/16 triplet', '1/16', '1/8 triplet', '1/16 dotted', '1/8', '1/4 triplet', '1/8 dotted', '1/4', '1/4 dotted', '1/2', '1 bar'];
  function arpBlock() {
    var on = gp(501) >= 0.5, out = [h('div', { class: 'trio' }, toggle(501, 'Arpeggiator', 'insp', 'grow'), on ? toggle(508, 'Latch', 'insp', 'grow') : null, on ? toggle(512, 'Retrigger', 'insp', 'grow') : null)];
    if (on) out.push(arpLayers(),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Pattern' }), pick(502, 'arpMode', 'Arpeggiator pattern', ARPMODES.map(function (n, i) { return [i, n]; }))),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Rate' }), pick(503, 'arpRate', 'Arpeggiator rate', ARPRATES.map(function (n, i) { return [i, n]; }))),
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Octaves' }), pick(504, 'arpOct', 'Arpeggiator octaves', [[1, '1'], [2, '2'], [3, '3'], [4, '4']]),
        pick(505, 'arpOctDir', 'Octave direction', [[0, 'Up'], [1, 'Down'], [2, 'Both ways']])),
      slider(506, 'Gate', 'insp'), slider(507, 'Swing', 'insp'), slider(509, 'Repeats', 'insp'), slider(510, 'Rests', 'insp'), slider(511, 'Steps', 'insp', function (v) { return Math.round(v) ? Math.round(v) + ' then restart' : 'Whole pattern'; }));
    out.push(note('Hold keys (on screen or MIDI) and the arpeggiator plays them one at a time in time with the tempo; while the timeline plays, piano-roll notes count as held keys too. Layers: the lit layers play the arpeggio; a layer switched off plays the keys and its own notes directly.'));
    return h('div', { id: 'arpBox' }, out);
  }
  function maskBlock() {
    var rows = [0, 1, 2, 3].map(function (k) {
      var g = h('select', { id: 'maskBy' + (k + 1), 'aria-label': 'Layer ' + (k + 1) + ' masked by' }, [0, 1, 2, 3, 4].filter(function (v) { return v !== k + 1; }).map(function (v) { return h('option', { value: v, selected: Math.round(gp(62 + k)) === v, text: v ? 'Masked by layer ' + v : 'Not masked' }); }));
      g.addEventListener('change', function () { setParam(62 + k, +g.value); });
      return h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Layer ' + (k + 1) }), g);
    });
    return h('div', { id: 'maskGrid' }, rows);
  }
  function chainBlock() {
    var C = S.chain, box = h('div', { class: 'chain' });
    function itemSelect(st, i) {
      var v = st.kind + ':' + st.name;
      var groups = [h('optgroup', { label: BANK_NAME }, BANK.filter(function (pr) { return !pr.init; }).map(function (pr) { return h('option', { value: 'preset:' + pr.name, selected: v === 'preset:' + pr.name, text: pr.name }); }))];
      if (S.user.length) groups.push(h('optgroup', { label: 'My presets' }, S.user.map(function (pr) { return h('option', { value: 'user:' + pr.name, selected: v === 'user:' + pr.name, text: pr.name }); })));
      ScriptLib.forEach(function (c) { groups.push(h('optgroup', { label: 'Script · ' + c.cat }, c.items.map(function (it) { return h('option', { value: 'script:' + it.name, selected: v === 'script:' + it.name, text: it.name }); }))); });
      var sel = h('select', { id: 'chainItem' + i, 'aria-label': 'Step ' + (i + 1) }, groups);
      sel.addEventListener('change', function () { var k = sel.value.indexOf(':'); st.kind = sel.value.slice(0, k); st.name = sel.value.slice(k + 1); save(); draw(); });
      return sel;
    }
    function draw() {
      var rows = C.steps.map(function (st, i) {
        var bars = h('select', { id: 'chainBars' + i, 'aria-label': 'Bars for step ' + (i + 1) }, CHAIN_BARS.map(function (n) { return h('option', { value: n, selected: st.bars === n, text: n + (n > 1 ? ' bars' : ' bar') }); }));
        bars.addEventListener('change', function () { st.bars = +bars.value; save(); });
        var ly = st.kind === 'script' ? h('select', { id: 'chainLayer' + i, 'aria-label': 'Layer for step ' + (i + 1) }, [0, 1, 2, 3].map(function (k) { return h('option', { value: k, selected: st.layer === k, text: 'Layer ' + (k + 1) }); })) : null;
        if (ly) ly.addEventListener('change', function () { st.layer = +ly.value; save(); });
        return h('div', { class: 'row chainrow' + (CHAIN.run && CHAIN.i === i ? ' on' : '') }, h('span', { class: 'mono', text: String(i + 1) }), itemSelect(st, i), ly, bars,
          btn('Go', function () { if (CHAIN.run) { CHAIN.i = i; CHAIN.beats = 0; } chainApply(i); draw(); }, 'mini'),
          btn('×', function () { C.steps.splice(i, 1); if (CHAIN.i >= C.steps.length) CHAIN.i = 0; save(); draw(); }, 'mini'));
      });
      var st = h('p', { class: 'note', id: 'chainStatus', role: 'status', text: chainStatus() });
      rc(box, rows,
        h('div', { class: 'trio wrap' },
          btn('+ Add step', function () { var first = BANK.filter(function (pr) { return !pr.init; })[0]; var cur = BANK.some(function (pr) { return pr.name === S.preset && !pr.init; }) ? S.preset : first.name; C.steps.push({ kind: 'preset', name: cur, layer: S.sel, bars: 4 }); save(); draw(); }, 'grow'),
          btn(CHAIN.run ? 'Stop' : 'Start', function () { if (CHAIN.run) chainStop(); else chainStart(0); draw(); }, 'grow', CHAIN.run),
          btn('Loop', function () { C.loop = !C.loop; save(); draw(); }, 'grow', C.loop),
          btn('Start with Play', function () { C.withPlay = !C.withPlay; save(); draw(); }, 'grow', C.withPlay)),
        st);
      var tm = setInterval(function () { if (!document.body.contains(st)) { clearInterval(tm); return; } st.textContent = chainStatus(); }, 400);
    }
    hooks.chain = function () { if (document.body.contains(box)) draw(); };
    draw();
    return h('div', null, box, note('Each step is a preset or a script for one layer, held for 1 to 32 bars before the next loads, like a MIDI program change on a timer. MIDI program change 1 picks step 1, and so on.'));
  }
  /* Loops: the effect's motion (and its Auto speed) runs this many times, then rests where it ended */
  function loopsRow(a) {
    var sel = h('select', { id: 'loops' + a, 'aria-label': PARAMS[a].name }, LOOPS.map(function (n, k) { return h('option', { value: k, selected: Math.round(gp(a)) === k, text: n }); }));
    sel.addEventListener('change', function () { setParam(a, +sel.value); });
    bind(a, function () { sel.value = String(Math.round(gp(a))); }, 'insp');
    return h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Loops' }), sel);
  }
  /* Grid position: the squares to visit, typed as on a chess board */
  function squaresField(l, s) {
    var L = S.layers[l]; if (!Array.isArray(L.grid)) L.grid = ['', '', '', '', '', '', '', ''];
    var inp = h('input', { type: 'text', id: 'squares' + s, value: L.grid[s] || '', placeholder: 'Squares, e.g. A4, E7, H1', 'aria-label': 'Squares for grid position', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' });
    var info = h('span', { class: 'mono dim' });
    var show = function () { var q = parseSquares(inp.value); info.textContent = q.length ? q.length + ' square' + (q.length > 1 ? 's' : '') : 'none: random'; };
    inp.addEventListener('input', function () { L.grid[s] = inp.value; show(); send({ t: 'grid', l: l, s: s, sq: parseSquares(inp.value) }); save(); });
    show();
    return h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Squares' }), inp, info);
  }
  function tabColour(body) {
    var b = LB();
    body.append(slider(b + 13, 'Hue', 'insp'), slider(b + 14, 'Brightness', 'insp'), h('div', { class: 'trio' }, toggle(b + 15, 'Blank the beam between separate lines', 'insp', 'grow')),
      note('Colour and blanking drive the on-screen trace. A laser intensity output needs the native build.'));
  }
  /* the picture of an LFO's shape (two cycles) */
  function lfoWave(o) {
    var d = '', i, u, hold = [0.3, 0.8, 0.15, 0.6], nz = [0.5, 0.2, 0.7, 0.4, 0.9, 0.3, 0.6, 0.1, 0.5], rr = [0.9, 0.45], rp = [0.3, 0.75], rz = [0.4, 0.9, 0.2, 0.7, 0.5];
    for (i = 0; i <= 96; i++) {
      var x = i / 96 * 2, c = Math.min(1, Math.floor(x)), ph = (x % 1 + o.phase) % 1, r = rr[c];
      switch (o.shape) { case 0: u = 0.5 + 0.5 * Math.sin(Math.PI * 2 * ph); break; case 1: u = 1 - Math.abs(2 * ph - 1); break; case 2: u = ph < 0.5 ? 1 : 0; break; case 3: u = hold[Math.min(3, Math.floor(x * 2))]; break;
        case 4: { var q = x * 4, k = Math.min(7, Math.floor(q)), f = q - k; u = nz[k] + (nz[k + 1] - nz[k]) * f * f * (3 - 2 * f); break; } case 5: u = ph; break; case 6: u = 1 - ph; break; case 7: u = (Math.exp(4 * ph) - 1) / 53.598; break;
        case 8: u = (Math.exp(4 * (1 - ph)) - 1) / 53.598; break; case 9: u = nz[(i * 7) % 9]; break; case 10: u = 0.5 + (ph < 0.5 ? 0.5 : -0.5) * r; break; case 11: u = 0.5 + (0.5 - Math.abs(2 * ph - 1)) * r; break;
        case 12: u = 0.5 + (ph - 0.5) * r; break; case 13: { var pk = rp[c]; u = ph < pk ? ph / pk : (1 - ph) / (1 - pk); break; } case 14: { var k2 = Math.min(3, Math.floor(x * 2)), f2 = x * 2 - Math.floor(x * 2); u = rz[k2] + (rz[k2 + 1] - rz[k2]) * f2; break; }
        default: u = o.phase; }
      if (o.inv) u = 1 - u;
      d += (i ? 'L' : 'M') + (i / 96 * 100).toFixed(1) + ' ' + (o.bi ? 28 - u * 26 : 15 - u * 13).toFixed(1);
    }
    var el = h('div', { class: 'lfow' });
    el.innerHTML = '<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="100" y1="15" y2="15"/><path d="' + d + '"/></svg>';
    return el;
  }
  /* Mod tab: 8 LFOs, 6 envelopes, 2 breakpoint envelopes and 9 MIDI sources. One of each kind is shown at a time. */
  var MODSEC = [['LFOs', 0, 8], ['Envelopes', 8, 6], ['Breakpoints', 14, 2], ['MIDI sources', 16, 9]];
  function modUI(body) {
    if (!S.ui.modPick || S.ui.modPick.length !== 4) S.ui.modPick = [0, 8, 14, 16];
    var groups = function () { return [h('optgroup', { label: 'Global' }, laneChoices(undefined, true).map(function (c) { return h('option', { value: c[0], text: c[1] }); }))].concat([0, 1, 2, 3].map(function (l) { return h('optgroup', { label: 'Layer ' + (l + 1) }, laneChoices(l, true).map(function (c) { return h('option', { value: c[0], text: c[1] }); })); })); };
    MODSEC.forEach(function (ms, si) {
      var pick = S.ui.modPick[si];
      body.append(hsec(ms[0], si === 0 ? 'LFOs' : 'Envelopes, breakpoints and MIDI sources'), h('div', { class: 'trio wrap modpick' }, Array.from({ length: ms[2] }, function (x, k) {
        var i = ms[1] + k, o = S.lfos[i];
        return btn(String(k + 1) + (o.on && o.dests.length ? ' •' : ''), function () { S.ui.modPick[si] = i; save(); buildInsp(); }, 'mini', i === pick);
      })));
      body.append(modCard(pick, groups));
    });
    body.append(note('Every source moves its destinations around the value you set, without moving the control itself; the amount can be negative to move the other way. Envelopes and breakpoints with Reset start again on every note you play (or every step of the arpeggiator). Long-press any control and choose Keyframes to add it to an LFO from there.'));
  }
  /* a slider for one setting of a modulation source (not a host parameter) */
  function oslider(o, key, label, min, max, i, f, log) {
    var push = function () { sendLfo(i); save(); };
    var toN = function (v) { return log ? Math.log(Math.max(min, v) / min) / Math.log(max / min) : (v - min) / (max - min); }, fromN = function (n) { return log ? min * Math.pow(max / min, n) : min + (max - min) * n; };
    var inp = h('input', { type: 'range', min: 0, max: 1000, step: 1, id: 'mod' + i + key, value: Math.round(toN(o[key]) * 1000) }), val = h('span', { class: 'val', text: f(o[key]) });
    inp.addEventListener('input', function () { o[key] = fromN(inp.value / 1000); val.textContent = f(o[key]); push(); });
    var row = h('label', { class: 'row' }, h('span', { class: 'lab', text: label }), inp, val);
    dblTap(row, function () { o[key] = lfo0(i)[key]; inp.value = Math.round(toN(o[key]) * 1000); val.textContent = f(o[key]); push(); });
    return row;
  }
  var SEC = function (v) { return v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s'; }, PCT = function (v) { return Math.round(v * 100) + '%'; };
  function modCard(i, groups) {
    var o = S.lfos[i], k = MODK(i), push = function () { sendLfo(i); save(); }, again = function () { push(); buildInsp(); };
    var tog = function (key, label) { return btn(label, function () { o[key] = !o[key]; again(); }, 'mini', !!o[key]); };
    var sel = function (id, label, list, key, fn) { var g = h('select', { id: id + i, 'aria-label': label }, list.map(function (n, q) { return h('option', { value: q, selected: o[key] === q, text: n }); })); g.addEventListener('change', function () { o[key] = +g.value; if (fn) fn(); again(); }); return g; };
    var out = [h('div', { class: 'row' }, h('b', { text: MOD_NAME(i) }), h('span', { class: 'grow' }), k !== 3 ? tog('bi', 'Bipolar') : null, k !== 3 ? tog('inv', 'Invert') : null, btn(o.on ? 'On' : 'Off', function () { o.on = !o.on; again(); }, 'mini', o.on))];
    if (k === 0) {
      out.push(h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Shape' }), sel('lfoShape', MOD_NAME(i) + ' shape', LFO_SHAPES, 'shape')), lfoWave(o));
      out.push(h('div', { class: 'trio' }, tog('sync', 'Tempo sync'), tog('reset', 'Reset on note'), tog('env', 'Envelope')));
      if (o.sync) { var dv = h('select', { id: 'lfoDiv' + i, 'aria-label': MOD_NAME(i) + ' length' }, LFO_DIV.map(function (d, q) { return h('option', { value: q, selected: o.div === q, text: d[0] }); })); dv.addEventListener('change', function () { o.div = +dv.value; push(); }); out.push(h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Length' }), dv)); }
      else out.push(oslider(o, 'hz', 'Rate', 0.01, 500, i, function (v) { return v < 10 ? v.toFixed(2) + ' Hz' : v < 100 ? v.toFixed(1) + ' Hz' : Math.round(v) + ' Hz'; }, true), oslider(o, 'fine', 'Fine', -12, 12, i, function (v) { return v.toFixed(2) + ' st'; }), oslider(o, 'kt', 'Keytrack', 0, 1, i, PCT));
      out.push(oslider(o, 'phase', o.shape === 15 ? 'Value' : 'Phase', 0, 1, i, PCT), oslider(o, 'gain', 'Gain', 0, 2, i, PCT), oslider(o, 'rgain', 'Random gain', 0, 1, i, PCT));
      if (o.env) out.push(oslider(o, 'dly', 'Delay', 0, 8, i, SEC, false), oslider(o, 'att', 'Attack', 0, 8, i, SEC), oslider(o, 'dec', 'Decay', 0.002, 8, i, SEC, true), oslider(o, 'sus', 'Sustain', 0, 1, i, PCT), oslider(o, 'rel', 'Release', 0.002, 8, i, SEC, true));
      out.push(oslider(o, 'hp', 'High-pass', 0, 20, i, function (v) { return v < 0.01 ? 'Off' : v.toFixed(2) + ' Hz'; }), oslider(o, 'lp', 'Low-pass', 0, 50, i, function (v) { return v < 0.01 ? 'Off' : v.toFixed(1) + ' Hz'; }));
    } else if (k === 1) {
      out.push(oslider(o, 'att', 'Attack', 0, 8, i, SEC), oslider(o, 'dec', 'Decay', 0.002, 8, i, SEC, true), oslider(o, 'sus', 'Sustain', 0, 1, i, PCT), oslider(o, 'rel', 'Release', 0.002, 8, i, SEC, true),
        h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Curve' }), sel('envCurve', MOD_NAME(i) + ' curve', ['Linear', 'Log (fast)', 'Exp (slow)'], 'curve')), oslider(o, 'gain', 'Gain', 0, 2, i, PCT));
    } else if (k === 2) {
      out.push(bpEditor(o, i), h('div', { class: 'trio' }, tog('sync', 'Tempo sync'), tog('loop', 'Loop'), tog('reset', 'Reset on note')),
        oslider(o, 'len', 'Length', 0.05, 64, i, function (v) { return o.sync ? (v < 10 ? v.toFixed(2) : Math.round(v)) + ' beats' : SEC(v); }, true), oslider(o, 'gain', 'Gain', 0, 2, i, PCT));
    } else {
      out.push(h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Source' }), sel('msrc', MOD_NAME(i) + ' source', MIDI_SRC, 'src')));
      if (o.src === 5) { var cn = h('input', { type: 'number', id: 'msrcCC' + i, min: 0, max: 127, step: 1, value: o.cc, 'aria-label': 'CC number' }); cn.addEventListener('change', function () { o.cc = clamp(Math.round(+cn.value) || 0, 0, 127); cn.value = o.cc; push(); }); out.push(h('div', { class: 'row' }, h('span', { class: 'lab', text: 'CC number' }), cn)); }
      out.push(oslider(o, 'smooth', 'Smooth', 0, 2, i, SEC), oslider(o, 'amp', 'Amp', -2, 2, i, function (v) { return v.toFixed(2); }), oslider(o, 'dc', 'DC', -1, 1, i, function (v) { return v.toFixed(2); }));
    }
    o.dests.forEach(function (d, q) {
      var info = laneInfo(d.a), pl = PARAMS[d.a].layer, r2 = h('input', { type: 'range', min: -100, max: 100, id: 'lfoAmt' + i + '_' + q, value: Math.round(d.amt * 100) }), v2 = h('span', { class: 'val', text: Math.round(d.amt * 100) + '%' });
      r2.addEventListener('input', function () { d.amt = r2.value / 100; v2.textContent = r2.value + '%'; push(); });
      var row = h('label', { class: 'row' }, h('span', { class: 'lab', title: info.name, text: (pl === undefined ? '' : 'L' + (pl + 1) + ' ') + info.name }), r2, v2, btn('×', function (e) { e.preventDefault(); o.dests.splice(q, 1); again(); }, 'mini x'));
      dblTap(row, function (pre) { d.amt = Math.abs(pre) < 0.005 ? 0.25 : 0; r2.value = Math.round(d.amt * 100); v2.textContent = r2.value + '%'; push(); }, function () { return d.amt; });
      out.push(row);
    });
    if (o.dests.length < 8) {
      var add = h('select', { id: 'lfoAdd' + i, 'aria-label': 'Add a destination to ' + MOD_NAME(i) }, h('option', { value: '', text: '+ Add destination' }), groups());
      add.addEventListener('change', function () { if (add.value === '') return; var a = +add.value; if (!o.dests.some(function (d) { return d.a === a; })) o.dests.push({ a: a, amt: 0.25 }); o.on = true; again(); });
      out.push(h('div', { class: 'row' }, add));
    }
    return h('div', { class: 'card lfo', id: 'modCard' + i }, out);
  }
  /* breakpoint editor: tap empty space to add a point, drag a point to move it, double-tap a point to remove it */
  function bpEditor(o, i) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), drag = -1, lastT = 0, lastK = -1;
    svg.setAttribute('viewBox', '0 0 100 40'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'bped'); svg.setAttribute('role', 'application'); svg.setAttribute('aria-label', MOD_NAME(i) + ' points');
    var push = function () { sendLfo(i); save(); };
    var draw = function () {
      var d = o.pts.map(function (pt, k) { return (k ? 'L' : 'M') + (pt[0] * 100).toFixed(2) + ' ' + (38 - pt[1] * 36).toFixed(2); }).join(' ');
      svg.innerHTML = '<line x1="0" x2="100" y1="20" y2="20"/><path d="' + d + '"/>' + o.pts.map(function (pt) { return '<circle cx="' + (pt[0] * 100).toFixed(2) + '" cy="' + (38 - pt[1] * 36).toFixed(2) + '" r="1.6"/>'; }).join('');
    };
    var at = function (e) { var r = svg.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((r.bottom - 2 * r.height / 40 - e.clientY) / (r.height * 36 / 40), 0, 1)]; };
    var near = function (q, e) { var r = svg.getBoundingClientRect(), best = -1, bd = 1e9; o.pts.forEach(function (pt, k) { var dx = (pt[0] - q[0]) * r.width, dy = (pt[1] - q[1]) * r.height * 0.9, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = k; } }); return bd < 22 * 22 ? best : -1; };
    svg.addEventListener('pointerdown', function (e) {
      e.preventDefault(); var q = at(e), k = near(q, e), now = Date.now();
      if (k >= 0 && k === lastK && now - lastT < 380 && o.pts.length > 2) { o.pts.splice(k, 1); lastK = -1; draw(); push(); return; }
      lastT = now; lastK = k;
      if (k < 0) { if (o.pts.length >= 16) return; o.pts.push(q); o.pts.sort(function (a, b) { return a[0] - b[0]; }); k = o.pts.indexOf(q); draw(); push(); }
      drag = k; try { svg.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
    });
    svg.addEventListener('pointermove', function (e) {
      if (drag < 0) return; var q = at(e), lo = drag > 0 ? o.pts[drag - 1][0] : 0, hi = drag < o.pts.length - 1 ? o.pts[drag + 1][0] : 1;
      o.pts[drag] = [clamp(q[0], lo, hi), q[1]]; draw(); push();
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { svg.addEventListener(n, function () { drag = -1; }); });
    draw();
    return svg;
  }
  function tabMod(body) {
    var b = LB(), L = S.layers[S.sel], k, any = false;
    body.append(sec('Script sliders'));
    if (L.shape === 'Script' && L.sliders.length) L.sliders.forEach(function (s, i) { body.append(slider(SLA(S.sel, i), s.name, 'insp', sfmt(s), clamp((0 - s.min) / ((s.max - s.min) || 1), 0, 1))); });
    else body.append(note('Sliders declared in this layer\'s script appear here, for example: slider petals(1, 8, 3);'));
    var dot = h('div', { class: 'dot' }), read = h('span', { class: 'mono dim' });
    var pad = h('div', { class: 'pad', role: 'application', 'aria-label': 'X/Y pad' }, dot);
    var put = function () { dot.style.left = mouse.x * 100 + '%'; dot.style.top = (1 - mouse.y) * 100 + '%'; read.textContent = 'mouseX ' + mouse.x.toFixed(2) + '  mouseY ' + mouse.y.toFixed(2); };
    var mv = function (e) { var r = pad.getBoundingClientRect(); mouse.x = clamp((e.clientX - r.left) / r.width, 0, 1); mouse.y = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); send({ t: 'env', x: mouse.x, y: mouse.y }); put(); };
    pad.addEventListener('pointerdown', function (e) { try { pad.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } mv(e); });
    pad.addEventListener('pointermove', function (e) { if (e.buttons || e.pointerType === 'touch') mv(e); });
    put();
    body.append(sec('X/Y pad', read), pad);
    var mb = h('div', { id: 'modBox' }); modUI(mb); body.append(mb);
    body.append(sec('MIDI controllers'));
    for (k in S.midi) (function (k) { if (!PARAMS[S.midi[k]]) return; any = true; body.append(h('div', { class: 'row' }, h('span', { class: 'mono', text: 'CC ' + k }), h('span', { class: 'grow', text: PARAMS[S.midi[k]].name }), btn('Remove', function () { delete S.midi[k]; save(); buildInsp(); }, 'mini'))); })(k);
    var cc = h('input', { type: 'number', id: 'midiCC', min: 0, max: 127, step: 1, value: 1, 'aria-label': 'Controller number (CC)' });
    var grp = function (label, test) { return h('optgroup', { label: label }, Object.keys(PARAMS).filter(function (a) { return test(PARAMS[a]); }).map(function (a) { return h('option', { value: a, text: PARAMS[a].name }); })); };
    var dest = h('select', { id: 'midiDest', 'aria-label': 'Parameter to control' }, grp('Global', function (q) { return q.layer === undefined; }), [0, 1, 2, 3].map(function (l) { return grp('Layer ' + (l + 1), function (q) { return q.layer === l; }); }));
    body.append(
      h('div', { class: 'row' }, h('span', { class: 'lab', text: 'CC number' }), cc), h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Controls' }), dest),
      h('div', { class: 'trio wrap' },
        btn('Map', function () { var n = clamp(Math.round(+cc.value) || 0, 0, 127); S.midi[n] = +dest.value; save(); buildInsp(); }, 'grow'),
        btn(learn >= 0 ? 'Move a knob now…' : 'Learn', function () { learn = learn >= 0 ? -1 : +dest.value; buildInsp(); }, 'grow', learn >= 0),
        btn('Starter map', function () { for (var c in MIDI_DEFAULT) S.midi[c] = MIDI_DEFAULT[c]; save(); buildInsp(); }, 'grow'),
        any ? btn('Clear all', function () { S.midi = {}; save(); buildInsp(); }, 'grow') : null),
      note(midiOK ? 'Map: type the controller number and choose what it controls. Learn: choose what to control, press Learn, then move the knob. You can also long-press any control and choose MIDI learn. The map is kept across presets.' : 'No MIDI input is available here, but the map is saved and works as soon as a controller is connected.'));
  }
  function tabGlobal(body) {
    var rate = h('select', { id: 'rate', 'aria-label': 'Sample rate' }, [44100, 48000, 96000, 192000].map(function (r) { return h('option', { value: r, selected: r === S.rate, text: (r / 1000) + ' kHz' }); }));
    rate.addEventListener('change', function () { S.rate = +rate.value; save(); startAudio().then(buildInsp, buildInsp); });
    body.append(
      slider(0, 'Master volume', 'insp'), note('Master volume also sets the image size, as on a real scope.'),
      slider(1, 'BPM', 'insp'), h('div', { class: 'trio' }, toggle(6, 'Sound only while a key is held', 'insp', 'grow')),
      slider(28, 'Pitch bend', 'insp'), slider(29, 'Bend range', 'insp'),
      sec('Scope'), slider(2, 'Analog CRT', 'insp'), slider(3, 'Persistence', 'insp'), slider(4, 'Glow', 'insp'), slider(5, 'Thickness', 'insp'),
      sec('Gradient hue'), (function () {
        var g = h('select', { id: 'gradMode', 'aria-label': 'Gradient hue' }, [['0', 'Off'], ['1', 'Each scope'], ['2', 'Combined']].map(function (o) { return h('option', { value: o[0], selected: Math.round(gp(7)) === +o[0], text: o[1] }); }));
        g.addEventListener('change', function () { setParam(7, +g.value); });
        return h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Gradient' }), g);
      })(), slider(8, 'Spread', 'insp'), slider(9, 'Drift', 'insp'),
      note('Gradient hue shades every trace from left to right. Each scope: around each layer\'s own colour. Combined: all layers share one gradient, centred on layer 1\'s hue. Drift makes the colours travel.'),
      hsec('Masks', 'Layer masks'), maskBlock(),
      note('Pick, for each layer, which layer cuts it. The masked layer then shows only what lies inside the masking layer\'s outline, so a small circle on layer 3 can cut a large object on layer 1, layer 2 or both. One layer can mask any number of layers. A Mask effect on the masking layer adds its own settings: keep outside, onto the edge, or the mask not drawn.'),
      sec('Program chain'), chainBlock(),
      sec('Input from Vektur Vortex'), (function () {
        var g = h('select', { id: 'inMode', 'aria-label': 'Input from Vektur Vortex' }, [['0', 'Off'], ['1', 'Auto'], ['2', 'Always on'], ['3', 'XY shape (with depth)']].map(function (o) { return h('option', { value: o[0], selected: Math.round(gp(21)) === +o[0], text: o[1] }); }));
        g.addEventListener('change', function () { setTimeout(buildInsp, 0); });
        g.addEventListener('change', function () { setParam(21, +g.value); });
        var ly = h('select', { id: 'inLayer', 'aria-label': 'Layer that draws the input' }, [1, 2, 3, 4].map(function (k) { return h('option', { value: k, selected: Math.round(gp(22)) === k, text: 'Layer ' + k }); }));
        ly.addEventListener('change', function () { setParam(22, +ly.value); buildInsp(); });
        var st = h('p', { class: 'note', id: 'inStatus', role: 'status', text: linkStatus() });
        var tm = setInterval(function () { if (!document.body.contains(st)) { clearInterval(tm); return; } st.textContent = linkStatus(); }, 500);
        var ib = 100 + (Math.round(gp(22)) - 1) * 100;
        return h('div', null, h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Input' }), g, ly), slider(ib + 19, 'Input gain', 'insp'), h('div', { class: 'trio' }, toggle(ib + 76, 'Swap left and right', 'insp', 'grow')), st);
      })(),
      note('Left channel drives X (across), right channel drives Y (up). Auto: the chosen layer draws the incoming signal whenever one arrives and goes back to its own object when it stops. Load Vektur Sonic FX after Vektur Vortex in a host such as AUM, or open both apps side by side. The layer\'s Input gain and Swap settings apply.'),
      h('div', null, Math.round(gp(21)) === 3 ? slider(74, 'Z depth', 'insp') : null,
      Math.round(gp(21)) === 3 ? note('XY shape draws the input purely as a scope picture: left is X, right is Y, both always on, with no help for mono sound. Z depth lifts the picture into depth by the sum of left and right, so turning the layer (Rotate X and Y, or a Spin effect) shows it in 3D.') : null),
      hsec('Voice', 'Voice: glide, tuning and velocity'), voiceBlock(),
      hsec('Arpeggiator', 'Arpeggiator'), arpBlock(),
      hsec('Output', 'Output: feedback, stereo and clipping'), outBlock(),
      hsec('Audio react and routes', 'Audio react'), reactBlock(),
      note('Audio react listens to the input (the sound coming into Vektur Sonic FX, or the microphone in the app) and splits it into Low, Mid and High bands. Pulse makes a layer swell with the loudness of one band. Routes also take the Mod wheel and Pitch bend, which work with Audio react off. Each Route sends a band to one layer\'s size, rotation (X, Y, Z), position (X, Y, Z), level, or any setting of its eight effects; Amount sets how far and which way. Low band up to and High band from set where the bands split. With Input on Off the layers keep their own shapes and simply react.'),
      hsec('Camera', 'Camera'), h('div', { class: 'trio' }, toggle(10, 'Camera on', 'insp', 'grow'), toggle(11, 'L1', 'insp'), toggle(12, 'L2', 'insp'), toggle(13, 'L3', 'insp'), toggle(14, 'L4', 'insp')),
      slider(15, 'Height', 'insp'), slider(16, 'Distance', 'insp'), slider(17, 'Bank', 'insp'), slider(18, 'Axis Y', 'insp'), slider(19, 'Axis X', 'insp'), slider(20, 'Speed', 'insp'),
      note('The camera flies round the layers you pick, all together, with the Fly around script. Speed is in turns per bar, locked to the tempo. Height looks down from above or up from below, Distance sets how close it flies, Bank tilts the horizon. Axis Y is how much of the loop goes round; Axis X is how much goes over the top and underneath.'),
      h('div', null, NATIVE ? null : sec('Sample rate'), NATIVE ? null : h('div', { class: 'row' }, rate, h('span', { class: 'grow mono dim', text: ctx ? 'running at ' + (ctx.sampleRate / 1000) + ' kHz' : '' }))),   /* in the app, iOS or the host sets the rate */
      sec('Engine'), h('div', { class: 'trio' }, btn('Restart engine', function (e) { e.currentTarget.textContent = 'Restarting…'; engineMsg = ''; startAudio().then(function () { engineMsg = 'Engine restarted at ' + new Date().toLocaleTimeString() + '.'; refreshAll(); }, function (er) { engineMsg = 'The engine could not restart: ' + ((er && er.message) || 'audio is unavailable') + '.'; buildInsp(); }); }, 'grow')),
      note(engineMsg || 'Restarting rebuilds the sound engine and reloads the current settings. Nothing you have made is lost.'),
      sec('Presets and help'), h('div', { class: 'trio wrap' }, btn('Presets', openPresets, 'grow'), btn('User guide', function () { openInfo(false); }, 'grow'), btn('Guided tour', startTour, 'grow')),
      sec('Colours'), h('div', { class: 'themes', role: 'group', 'aria-label': 'Colour scheme' }, THEMES.map(function (t) {
        var b = btn('', function () { S.ui.theme = t[0]; save(); applyTheme(); buildInsp(); }, '', (S.ui.theme || 'phosphor') === t[0]);
        var sw = h('span', { class: 'sw' }); sw.style.background = t[2]; b.append(sw, h('span', { text: t[1] })); b.id = 'theme-' + t[0]; return b;
      })),
      note('Colours change the panels. The traces keep each layer\'s own colour (Colour tab).'),
      sec('Power'), h('div', { class: 'trio wrap' },
        btn('Battery saver', function () { S.ui.saver = !S.ui.saver; Scope.dirty = true; save(); sendPower(); buildInsp(); }, 'grow', !!S.ui.saver),
        window.VS_STANDALONE ? btn('Keep screen awake', function () { S.ui.awake = !S.ui.awake; save(); sendPower(); buildInsp(); }, 'grow', !!S.ui.awake) : null),
      note('The scope adjusts its own resolution and frame rate to what the device can keep up with, including in Low Power Mode or when the device is hot' + (Stats.level ? ' (now reduced)' : '') + '. Every point of the waveform is always drawn. Battery saver draws the scope less often and at lower resolution all the time. The sound is not changed. ' + (window.VS_STANDALONE ? 'Keep screen awake stops the screen from dimming and locking while Vektur Sonic is in front; it switches off by itself when you leave the app.' : 'Inside a host app, the host decides when the screen sleeps.')),
      h('div', { class: 'trio wrap' }, btn('About', function () { openInfo(true); }, 'grow'))
    );
  }
  var inspTab = '';
  function buildInsp() {
    var ob = $('#insp .body'), keep = inspTab === S.tab, st1 = ob ? ob.scrollTop : 0, st2 = $('#insp') ? $('#insp').scrollTop : 0; inspTab = S.tab;
    clearGroup('insp');
    var tabs = [['global', 'Global'], ['layer', 'Layer ' + (S.sel + 1)], ['fx', 'Effects'], ['colour', 'Colour'], ['mod', 'Mod']];
    var body = h('div', { class: 'body' });
    ({ global: tabGlobal, layer: tabLayer, fx: tabFx, colour: tabColour, mod: tabMod })[S.tab](body);
    rc($('#insp'), h('div', { class: 'tabs', role: 'tablist' }, tabs.map(function (t) {
      return h('button', { type: 'button', role: 'tab', 'aria-selected': S.tab === t[0] ? 'true' : 'false', class: S.tab === t[0] ? 'on' : '', onclick: function () { S.tab = t[0]; save(); buildInsp(); } }, t[1]);
    })), body);
    if (keep) { body.scrollTop = st1; $('#insp').scrollTop = st2; }
  }

  /* ---------- code window ---------- */
  function codeStatus() {
    var L = S.layers[S.sel], l = S.sel, box = $('#codeFoot'); if (!box) return;
    clearGroup('code');
    var gen = L.shape === 'Script', active = gen || L.mod, st = L.status || 'starting…';
    if (st === 'running') st = gen && L.kind === 'mod' ? 'This script changes an object and draws nothing itself. Choose an object for this layer.' : gen || L.kind === 'gen' ? 'running · draws its own shape' : 'running · changing ' + L.shape;
    if (!active) {
      rc(box, h('div', { class: 'status dim', role: 'status', text: 'This script is not in use.' }), h('div', { class: 'trio wrap' },
        btn('Apply to this object', function () { L.mod = true; L.status = 'starting…'; sendSource(l); save(); refreshAll(); }, 'grow'),
        btn('Use as the layer source', function () { assignShape(l, 'Script'); }, 'grow')), stackUI(l));
      return;
    }
    rc(box, h('div', { class: 'status' + (/^(running · |starting)/.test(st) ? '' : ' err'), role: 'status', text: st }),
      h('div', null, L.sliders.map(function (s, i) { return slider(SLA(S.sel, i), s.name, 'code', sfmt(s), clamp((0 - s.min) / ((s.max - s.min) || 1), 0, 1)); })),
      gen ? null : btn('Turn the script off', function () { L.mod = false; sendSource(l); save(); refreshAll(); }, 'wide'), stackUI(l));
  }
  /* a slider that edits one named value in a plain object (used by script pins and stacked scripts) */
  function valSlider(s, vals, id, changed) {
    var get = function () { return typeof vals[s.name] === 'number' ? clamp(vals[s.name], s.min, s.max) : s.def; };
    var r = h('input', { type: 'range', min: 0, max: 1000, id: id }), v = h('span', { class: 'val' }), row = h('label', { class: 'row' }, h('span', { class: 'lab', title: s.name.replace(/_/g, ' '), text: s.name.replace(/_/g, ' ') }), r, v);
    var show = function () { var c = get(); r.value = Math.round((c - s.min) / ((s.max - s.min) || 1) * 1000); v.textContent = c.toFixed(2); };
    r.addEventListener('input', function () { vals[s.name] = s.min + (s.max - s.min) * r.value / 1000; v.textContent = vals[s.name].toFixed(2); changed(); });
    dblTap(row, function (pre) { var z = clamp(0, s.min, s.max); vals[s.name] = Math.abs(pre - z) < 1e-9 ? s.def : z; show(); changed(); }, get);
    show();
    return row;
  }
  /* script stack: more scripts on top of the layer's own, running together or taking turns */
  function stackUI(l) {
    var L = S.layers[l], errs = L.stackErr || [], again = function () { sendStack(l); save(); codeStatus(); };
    var steps = [[0.5, '1/8 bar'], [1, '1/4 bar'], [2, '1/2 bar'], [4, '1 bar'], [8, '2 bars'], [16, '4 bars']], step = null;
    if (L.stackMode === 'seq') {
      var sel = h('select', { id: 'stackStep', 'aria-label': 'Time each script plays' }, steps.map(function (o) { return h('option', { value: o[0], selected: L.stackBeats === o[0], text: o[1] + ' each' }); }));
      sel.addEventListener('change', function () { L.stackBeats = +sel.value; again(); });
      step = h('div', { class: 'row' }, h('span', { class: 'lab', text: 'Each plays' }), sel);
    }
    return h('div', { class: 'stack' },
      sec('Script stack', h('div', { class: 'seg', role: 'group', 'aria-label': 'How the stacked scripts run' },
        btn('Parallel', function () { L.stackMode = 'par'; again(); }, 'mini', L.stackMode === 'par'), btn('Sequence', function () { L.stackMode = 'seq'; again(); }, 'mini', L.stackMode === 'seq'))),
      step,
      L.stack.map(function (q, i) {
        var e = errs.filter(function (x) { return x.i === i; })[0];
        return h('div', { class: 'card' },
          h('div', { class: 'row' }, h('span', { class: 'mono dim', text: '+' + (i + 1) }), h('span', { class: 'grow', text: q.name }),
            i > 0 ? btn('Up', function () { L.stack.splice(i - 1, 0, L.stack.splice(i, 1)[0]); again(); }, 'mini') : null,
            btn('Remove', function () { L.stack.splice(i, 1); again(); }, 'mini')),
          e ? h('div', { class: 'status err', role: 'status', text: e.err }) : null,
          pinSliders(q.code).map(function (sl, k) { return valSlider(sl, q.vals || (q.vals = {}), 'stk' + i + '_' + k, function () { send({ t: 'stackvals', l: l, i: i, vals: q.vals }); save(); }); }));
      }),
      L.stack.length < 8 ? h('div', { class: 'trio wrap' },
        btn('+ Add from library', function () { openScripts({ stack: true, l: l }); }, 'grow'),
        btn('+ Add the code above', function () { if (!L.script.trim()) return; L.stack.push({ name: 'My script ' + (L.stack.length + 1), code: L.script, vals: {} }); again(); }, 'grow')) : null,
      note(L.stack.length ? (L.stackMode === 'par' ? 'Parallel: the layer\'s script and every stacked script run together, each one changing the result of the one before.' : 'Sequence: the scripts take turns in order, each for the time set above, in step with the tempo.') : 'Add more scripts on top of this layer\'s script. Parallel runs them all together. Sequence makes them take turns in time with the tempo.'));
  }
  function buildCode() {
    var L = S.layers[S.sel], l = S.sel, t = 0;
    var ta = h('textarea', { id: 'codeText', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', 'aria-label': 'Script for layer ' + (l + 1) });
    ta.value = L.script;
    ta.addEventListener('input', function () { L.script = ta.value; save(); clearTimeout(t); t = setTimeout(function () { if (L.shape === 'Script' || L.mod) send({ t: 'script', l: l, src: L.script }); }, 350); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Tab') { e.preventDefault(); var s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } });
    rc($('#code'), 
      h('div', { class: 'ph' }, h('span', { class: 'sec', text: 'LIVE CODE · LAYER ' + (l + 1) }), h('span', { class: 'grow' }), btn('Script library', openScripts, 'mini'), btn('Close', function () { S.ui.code = false; save(); refreshAll(); }, 'mini')),
      ta, h('div', { id: 'codeFoot' }));
    codeStatus();
  }

  /* ---------- timeline: colour block per layer, drawable automation per lane ---------- */
  function laneInfo(a) {
    var p = PARAMS[a], l = p.layer, name = p.short, hue = l === undefined ? 150 : gp(LB(l) + 13);
    if (p.fxspeed) { var fs = Math.round(gp(LB(l) + 20 + p.fxslot * 5)); name = 'FX' + (p.fxslot + 1) + ' ' + FX[fs].name + ' · Auto speed'; hue = FXHUE[fs]; }
    else if (p.fx) { var fx = Math.round(gp(LB(l) + 20 + p.fxslot * 5)), d = FX[fx].p[p.fxp]; name = 'FX' + (p.fxslot + 1) + ' ' + FX[fx].name + (d ? ' · ' + d[0] : ''); hue = FXHUE[fx]; }
    else if (p.script !== undefined) { var sl = S.layers[l].sliders[p.script]; name = 'Script · ' + (sl ? sl.name : p.short); }
    else if (l === undefined) name = p.name;
    return { name: name, col: 'hsl(' + hue + ',85%,62%)', fill: 'hsla(' + hue + ',85%,60%,0.2)' };
  }
  /* the lane's line, segment by segment: straight lines exact, holds as steps, ease and curves finely sampled */
  function lanePath(ln, p) {
    var k = ln.keys.slice().sort(function (a, b) { return a.t - b.t; }), W = BEATS * 4;
    var Y = function (v) { return (100 - clamp(toNorm(p, v), 0, 1) * 100).toFixed(2); }, X = function (t) { return (t * 4).toFixed(3); };
    if (!k.length) return 'M0 50L' + W + ' 50';
    var d = 'M0 ' + Y(k[0].v) + 'L' + X(k[0].t) + ' ' + Y(k[0].v), tmp = { a: ln.a, keys: k };
    for (var i = 0; i < k.length - 1; i++) {
      var a = k[i], b = k[i + 1];
      if (a.c === 'hold') d += 'L' + X(b.t) + ' ' + Y(a.v) + 'L' + X(b.t) + ' ' + Y(b.v);
      else if (a.c === 'linear' || b.t - a.t < 1e-9) d += 'L' + X(b.t) + ' ' + Y(b.v);
      else for (var j = 1; j <= 32; j++) { var t = a.t + (b.t - a.t) * j / 32; d += 'L' + X(t) + ' ' + Y(j === 32 ? b.v : laneValue(tmp, t - 1e-9)); }
    }
    return d + 'L' + W + ' ' + Y(k[k.length - 1].v);
  }
  function setKey(ln, t, v, c) {
    for (var i = 0; i < ln.keys.length; i++) if (Math.abs(ln.keys[i].t - t) < 1e-6) { ln.keys[i].v = v; return ln.keys[i]; }
    var k = { t: t, v: v, c: c }; ln.keys.push(k); ln.keys.sort(function (a, b) { return a.t - b.t; }); return k;
  }
  function laneChoices(l, all) {
    var out = [], b, s, i;
    if (l === undefined) return [0, 1, 2, 3, 4, 5, 8, 9].map(function (a) { return [a, PARAMS[a].name]; });
    b = LB(l);
    [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 77, 78, 79, 80, 97].forEach(function (o) { out.push([b + o, PARAMS[b + o].name.replace(/^L\d /, '')]); });
    for (s = 0; s < 8; s++) { var t = Math.round(gp(b + 20 + s * 5)); FX[t].p.forEach(function (d, q) { out.push([fxAddr(b, s, q), 'FX' + (s + 1) + ' ' + FX[t].name + ' · ' + d[0]]); }); if (t) out.push([b + 81 + s, 'FX' + (s + 1) + ' ' + FX[t].name + ' · Auto speed']); }
    if (S.layers[l].shape === 'Script') S.layers[l].sliders.forEach(function (sl, q) { out.push([SLA(l, q), 'Script · ' + sl.name]); });
    if (S.layers[l].shape === 'Audio input') out.push([b + 19, 'Input gain']);
    return all ? out : out.filter(function (o) { return laneOf(o[0]) < 0; });
  }
  /* one automation lane. Tools (S.ui.tlTool):
     pen     drag to draw freely
     point   tap to add a point, drag a point to move it, double-tap a point to delete it
     curve   as point, but new points are curves: the selected one shows two handles to bend its segment
     line    drag from one place to another for a straight line between them
     square, ramp, tri   drag across bars to draw that pattern: one step per Snap length, between the heights where the
             drag began and ended
     erase   drag across points to remove them
     All of them land on the Snap grid. */
  /* Pen helpers. penPoints: the stroke in time order (one point per time, the latest wins). penSimplify: keep only
     the points needed to stay within tol of the stroke (Ramer-Douglas-Peucker, times in bars so both axes are similar
     sizes on screen). penSmooth: join them with Curve points whose handles follow the stroke's direction (Catmull-Rom). */
  function penPoints(raw) {
    var m = {}; raw.forEach(function (q) { m[q.t] = q.n; });
    return Object.keys(m).map(Number).sort(function (a, b) { return a - b; }).map(function (t) { return { t: t, n: m[t] }; });
  }
  function penSimplify(pts, tol) {
    if (pts.length < 3) return pts.slice();
    var keep = new Array(pts.length), X = function (q) { return q.t / 4 / Math.max(1, BARS / 8); };
    keep[0] = keep[pts.length - 1] = true;
    (function rdp(a, b) {
      var ax = X(pts[a]), ay = pts[a].n, bx = X(pts[b]), by = pts[b].n, dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy) || 1e-9, far = -1, fd = 0;
      for (var i = a + 1; i < b; i++) { var d = Math.abs(dy * (X(pts[i]) - ax) - dx * (pts[i].n - ay)) / L; if (d > fd) { fd = d; far = i; } }
      if (far >= 0 && fd > tol) { keep[far] = true; rdp(a, far); rdp(far, b); }
    })(0, pts.length - 1);
    return pts.filter(function (q, i) { return keep[i]; });
  }
  function penSmooth(pts, p) {
    var step = p.bool || p.disc, n = pts.length, d = [], m = [], i;
    /* one slope per point (monotone cubic, Fritsch-Carlson): flat at peaks and dips, so the curve never overshoots
       the drawn line; each segment's handles sit a third of the way in, along those slopes */
    for (i = 0; i < n - 1; i++) d.push((pts[i + 1].n - pts[i].n) / ((pts[i + 1].t - pts[i].t) || 1e-9));
    for (i = 0; i < n; i++) {
      if (i === 0) m.push(d[0] || 0); else if (i === n - 1) m.push(d[n - 2] || 0);
      else if (d[i - 1] * d[i] <= 0) m.push(0);
      else { var a = d[i - 1], b = d[i], s = (a + b) / 2, lim = 3 * Math.min(Math.abs(a), Math.abs(b)); m.push(Math.max(-lim, Math.min(lim, s))); }
    }
    return pts.map(function (q, i) {
      var k = { t: q.t, v: fromNorm(p, q.n), c: step ? 'hold' : 'curve' }, nx = pts[i + 1];
      if (!step && nx) { var dt = nx.t - q.t; k.h = [1 / 3, m[i] * dt / 3, 2 / 3, -m[i + 1] * dt / 3]; }
      return k;
    });
  }
  function laneRow(lane, li) {
    var p = PARAMS[lane.a], info = laneInfo(lane.a), tool = S.ui.tlTool, tr = h('div', { class: 'tr t-' + tool + (tool === 'pen' ? ' draw' : '') });
    tr.style.background = info.fill.replace('0.2)', '0.07)');
    tr.innerHTML = '<svg viewBox="0 0 ' + BEATS * 4 + ' 100" preserveAspectRatio="none" aria-hidden="true"><path class="ar"/><path class="hl"/><path class="ln"/><path class="pv"/></svg>';
    var lnEl = tr.querySelector('.ln'), arEl = tr.querySelector('.ar'), hlEl = tr.querySelector('.hl');
    lnEl.style.stroke = info.col; arEl.style.fill = info.fill; hlEl.style.stroke = info.col;
    var g = S.ui.tlSnap > 0 ? S.ui.tlSnap : 0.0625;
    var snapT = function (b) { return clamp(Math.round(b / g) * g, 0, BEATS); };
    var at = function (e) { var rc = tr.getBoundingClientRect(), n = clamp(1 - (e.clientY - rc.top) / rc.height, 0, 1); return { t: snapT((e.clientX - rc.left) / rc.width * BEATS), v: fromNorm(p, n), n: n }; };
    var sorted = function () { lane.keys.sort(function (a, b) { return a.t - b.t; }); };
    var redraw = function () { var d = lanePath(lane, p); lnEl.setAttribute('d', d); arEl.setAttribute('d', d + 'L' + BEATS * 4 + ' 100L0 100Z'); };
    var done = function () { sorted(); save(); buildTimeline(); };
    redraw();
    if (tool === 'pen') {
      /* the stroke is followed closely while drawing, then thinned to the few points that carry its shape (within about
         1% of the lane's height) and joined with smooth curves, so it plays back fluid but stays easy to edit */
      var raw = null, base0 = null, down = false;
      var preview = function () {
        var t0 = raw[0].t, t1 = raw[0].t; raw.forEach(function (q) { t0 = Math.min(t0, q.t); t1 = Math.max(t1, q.t); });
        var keep = base0.filter(function (k) { return k.t < t0 - 1e-9 || k.t > t1 + 1e-9; }).map(function (k) { return Object.assign({}, k); });
        var pts = penPoints(raw); pts.forEach(function (q) { keep.push({ t: q.t, v: fromNorm(p, q.n), c: 'linear' }); });
        lane.keys = keep; sorted(); redraw(); return { keep: keep, t0: t0, t1: t1 };
      };
      var paint = function (e) {
        var rc = tr.getBoundingClientRect(), b = clamp((e.clientX - rc.left) / rc.width * BEATS, 0, BEATS), n = clamp(1 - (e.clientY - rc.top) / rc.height, 0, 1);
        var q = { t: Math.round(b * 64) / 64, n: n }, prev = raw[raw.length - 1];
        if (prev && Math.abs(q.t - prev.t) < 1e-9) prev.n = n; else raw.push(q);
        preview(); if (!TL.playing) setParam(lane.a, fromNorm(p, n), true);
      };
      tr.addEventListener('pointerdown', function (e) { down = true; raw = []; base0 = lane.keys.map(function (k) { return Object.assign({}, k); }); try { tr.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } paint(e); });
      tr.addEventListener('pointermove', function (e) { if (down) paint(e); });
      ['pointerup', 'pointercancel'].forEach(function (n) { tr.addEventListener(n, function () {
        if (!down) return; down = false;
        var r = preview(), pts = penSmooth(penSimplify(penPoints(raw), 0.012), p);
        var keep = base0.filter(function (k) { return k.t < r.t0 - 1e-9 || k.t > r.t1 + 1e-9; }).map(function (k) { return Object.assign({}, k); });
        lane.keys = keep.concat(pts); sorted(); save(); buildTimeline();
      }); });
    } else if (tool === 'point' || tool === 'curve') {
      lane.keys.forEach(function (k, ki) {
        var kb = h('button', { type: 'button', class: 'key' + (li === TL.lane && ki === TL.key ? ' sel' : '') + (k.c === 'curve' ? ' cv' : ''), 'aria-label': 'Point at bar ' + (Math.floor(k.t / 4) + 1) + '.' + (Math.floor(k.t % 4) + 1) + '. Double-tap to delete.' });
        var place = function () { kb.style.left = (k.t / BEATS * 100) + '%'; kb.style.top = ((1 - clamp(toNorm(p, k.v), 0, 1)) * 100) + '%'; };
        var moved = false, held = false;
        place(); kb.style.setProperty('--kc', info.col);
        kb.addEventListener('pointerdown', function (e) {
          e.stopPropagation(); e.preventDefault();
          var now = Date.now();
          if (TL.tapKey === k && now - TL.tapAt < 400) { lane.keys.splice(lane.keys.indexOf(k), 1); TL.key = -1; TL.tapKey = null; done(); return; }
          TL.tapKey = k; TL.tapAt = now; held = true; moved = false; try { kb.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
        });
        kb.addEventListener('pointermove', function (e) { if (!held) return; var q = at(e); if (q.t !== k.t || q.v !== k.v) { k.t = q.t; k.v = q.v; moved = true; place(); redraw(); if (!TL.playing) setParam(lane.a, k.v, true); } });
        kb.addEventListener('pointerup', function () { if (!held) return; held = false; sorted(); TL.lane = li; TL.key = lane.keys.indexOf(k); if (moved) save(); buildTimeline(); });
        tr.append(kb);
      });
      /* handles of the selected curve point */
      var sk = li === TL.lane ? lane.keys[TL.key] : null, nk = sk ? lane.keys[TL.key + 1] : null;
      if (sk && sk.c === 'curve' && nk) {
        var hq = curveH(sk).slice(); sk.h = hq;
        var n0 = clamp(toNorm(p, sk.v), 0, 1), n3 = clamp(toNorm(p, nk.v), 0, 1), dt = nk.t - sk.t;
        var hp = function (j) { return { t: sk.t + dt * hq[j * 2], n: (j ? n3 : n0) + hq[j * 2 + 1] }; };
        var lines = function () { var a = hp(0), b = hp(1); hlEl.setAttribute('d', 'M' + sk.t * 4 + ' ' + (100 - n0 * 100) + 'L' + a.t * 4 + ' ' + (100 - a.n * 100) + 'M' + nk.t * 4 + ' ' + (100 - n3 * 100) + 'L' + b.t * 4 + ' ' + (100 - b.n * 100)); };
        [0, 1].forEach(function (j) {
          var hb = h('button', { type: 'button', class: 'hdl', 'aria-label': j ? 'Curve handle into the next point' : 'Curve handle out of this point' }), held2 = false;
          var place2 = function () { var q = hp(j); hb.style.left = (q.t / BEATS * 100) + '%'; hb.style.top = ((1 - q.n) * 100) + '%'; };
          place2(); hb.style.setProperty('--kc', info.col);
          hb.addEventListener('pointerdown', function (e) { e.stopPropagation(); e.preventDefault(); held2 = true; try { hb.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
          hb.addEventListener('pointermove', function (e) {
            if (!held2) return; var rc = tr.getBoundingClientRect(), bt = (e.clientX - rc.left) / rc.width * BEATS, nn = 1 - (e.clientY - rc.top) / rc.height;
            hq[j * 2] = clamp((bt - sk.t) / (dt || 1), 0, 1); hq[j * 2 + 1] = clamp(nn, -0.5, 1.5) - (j ? n3 : n0);
            place2(); lines(); redraw();
          });
          hb.addEventListener('pointerup', function () { if (held2) { held2 = false; save(); } });
          tr.append(hb);
        });
        lines();
      }
      tr.addEventListener('pointerdown', function (e) {
        var q = at(e), k = setKey(lane, q.t, q.v, tool === 'curve' ? 'curve' : 'ease');
        if (tool === 'curve' && !k.h) k.h = CURVE0.slice();
        TL.lane = li; TL.key = lane.keys.indexOf(k); TL.tapKey = k; TL.tapAt = Date.now(); save(); buildTimeline();
      });
    } else if (tool === 'erase') {
      /* Rubber: every point the finger passes over (within about 22 pixels) is removed */
      var dots = [], rub = h('div', { class: 'rubber', hidden: true }), rubbing = false, gone = 0;
      lane.keys.forEach(function (k) { var d = h('div', { class: 'key dot' }); d.style.left = (k.t / BEATS * 100) + '%'; d.style.top = ((1 - clamp(toNorm(p, k.v), 0, 1)) * 100) + '%'; d.style.setProperty('--kc', info.col); dots.push([k, d]); tr.append(d); });
      tr.append(rub);
      var wipe = function (e) {
        var rc = tr.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
        rub.hidden = false; rub.style.left = x + 'px'; rub.style.top = y + 'px';
        dots = dots.filter(function (kd) {
          var k = kd[0], kx = k.t / BEATS * rc.width, ky = (1 - clamp(toNorm(p, k.v), 0, 1)) * rc.height;
          if ((kx - x) * (kx - x) + (ky - y) * (ky - y) > 22 * 22) return true;
          var i = lane.keys.indexOf(k); if (i >= 0) lane.keys.splice(i, 1); kd[1].remove(); gone++; return false;
        });
        redraw();
      };
      tr.addEventListener('pointerdown', function (e) { rubbing = true; gone = 0; try { tr.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } wipe(e); });
      tr.addEventListener('pointermove', function (e) { if (rubbing) wipe(e); });
      ['pointerup', 'pointercancel'].forEach(function (n) { tr.addEventListener(n, function () { if (!rubbing) return; rubbing = false; rub.hidden = true; TL.key = -1; if (gone) done(); }); });
    } else {
      /* line and patterns: drag a range; the lane shows the result while you drag */
      var snap = null, st = null;
      var apply = function (a, b) {
        var t0 = Math.min(a.t, b.t), t1 = Math.max(a.t, b.t), va = a.t <= b.t ? a.v : b.v, vb = a.t <= b.t ? b.v : a.v, orig = { a: lane.a, keys: snap };
        if (tool !== 'erase' && tool !== 'line' && t1 - t0 < g) t1 = Math.min(BEATS, t0 + g);
        var endV = laneValue(orig, t1 + 1e-9), keep = snap.filter(function (k) { return k.t < t0 - 1e-9 || k.t > t1 + 1e-9; }).map(function (k) { return Object.assign({}, k); });
        if (tool === 'line') keep.push({ t: t0, v: va, c: 'linear' }, { t: t1, v: vb, c: 'linear' });
        else if (tool !== 'erase') {
          var pa = a.v, pb = b.v, eps = Math.min(g / 8, 0.0625);
          for (var i = 0, ts = t0; ts < t1 - 1e-9; i++, ts += g) {
            if (tool === 'square') keep.push({ t: ts, v: i % 2 ? pb : pa, c: 'hold' });
            else if (tool === 'tri') keep.push({ t: ts, v: i % 2 ? pb : pa, c: 'linear' });
            else { keep.push({ t: ts, v: pa, c: 'linear' }); keep.push({ t: Math.min(t1, ts + g) - eps, v: pb, c: 'hold' }); }
          }
          if (endV !== null) keep.push({ t: t1, v: tool === 'tri' && Math.round((t1 - t0) / g) % 2 ? pb : endV, c: 'linear' });
        }
        lane.keys = keep; sorted(); redraw();
      };
      tr.addEventListener('pointerdown', function (e) { snap = lane.keys.map(function (k) { return Object.assign({}, k); }); st = at(e); try { tr.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } apply(st, st); });
      tr.addEventListener('pointermove', function (e) { if (st) apply(st, at(e)); });
      ['pointerup', 'pointercancel'].forEach(function (n) { tr.addEventListener(n, function () { if (!st) return; st = null; TL.key = -1; done(); }); });
    }
    var nm = h('span', { text: info.name }); nm.style.color = info.col;
    return h('div', { class: 'lane' }, h('div', { class: 'll' }, nm, btn('×', function () { S.lanes.splice(li, 1); TL.lane = -1; TL.key = -1; save(); refreshAll(); }, 'mini x')), tr);
  }
  var TL_HINT = {
    pen: 'Pen: draw across a lane; when you let go it keeps just the points the shape needs and joins them smoothly.',
    point: 'Points: tap a lane to add a point, drag a point to move it, double-tap a point to delete it.',
    curve: 'Curve: tap to add a curve point. The selected point shows two handles: drag them to bend the curve.',
    line: 'Line: drag from where the line starts to where it ends.',
    square: 'Square: drag across bars. It jumps between the start and end heights every Snap step.',
    ramp: 'Ramp: drag across bars. Each Snap step ramps from the start height to the end height.',
    tri: 'Triangle: drag across bars. It slopes up and down between the two heights every Snap step.',
    erase: 'Rubber: swipe over points to remove them.' };
  var TL_TOOLNAMES = [['pen', 'Pen'], ['point', 'Points'], ['curve', 'Curve'], ['line', 'Line'], ['square', 'Square'], ['ramp', 'Ramp'], ['tri', 'Triangle'], ['erase', 'Rubber']];
  /* the drawing tools, on the right just above the bar numbers; in full screen also track height and the shape behind */
  function tlTools(full) {
    var tools = h('div', { class: 'seg tl-toolset', role: 'group', 'aria-label': 'Drawing tool' }, TL_TOOLNAMES.map(function (t) {
      var b = btn(t[1], function () { S.ui.tlTool = t[0]; S.ui.draw = t[0] === 'pen'; TL.key = -1; save(); buildTimeline(); }, 'mini tool-' + t[0], S.ui.tlTool === t[0]);
      b.setAttribute('aria-pressed', S.ui.tlTool === t[0] ? 'true' : 'false'); return b;
    }));
    var sn = h('select', { id: 'tlSnap', 'aria-label': 'Snap' }, TL_SNAPS.map(function (x) { return h('option', { value: x[0], selected: S.ui.tlSnap === x[0], text: 'Snap ' + x[1] }); }));
    sn.addEventListener('change', function () { S.ui.tlSnap = +sn.value; save(); buildTimeline(); });
    var out = [tools, sn];
    if (full) {
      var hs = h('input', { type: 'range', min: 56, max: 360, step: 4, id: 'tlLaneH', value: S.ui.tlLaneH, 'aria-label': 'Track height' });
      hs.addEventListener('input', function () { S.ui.tlLaneH = +hs.value; $('#bot').style.setProperty('--lh', hs.value + 'px'); });
      hs.addEventListener('change', save);
      out.push(h('label', { class: 'tl-opt' }, h('span', { text: 'Track height' }), hs),
        btn('Shape', function () { S.ui.tlShape = !S.ui.tlShape; save(); buildTimeline(); }, 'mini', S.ui.tlShape));
      if (S.ui.tlShape) {
        var vs = h('input', { type: 'range', min: 0, max: 95, step: 1, id: 'tlVeil', value: S.ui.tlVeil, 'aria-label': 'How much the timeline covers the shape' });
        vs.addEventListener('input', function () { S.ui.tlVeil = +vs.value; $('#bot').style.setProperty('--veil', vs.value + '%'); });
        vs.addEventListener('change', save);
        out.push(h('label', { class: 'tl-opt' }, h('span', { text: 'Cover' }), vs));
      }
    }
    return h('div', { class: 'tl-tools' }, out);
  }
  /* ---------- zooming and scrolling the bars ----------
     The corner left of the bar numbers: zoom out and in, scroll back and on, and Bars to show a chosen stretch (for
     example bars 87 to 89) filling the view. Zooming in stops at two bars. */
  function tlGeom() {
    var bd = document.querySelector('#timeline .tl-body'), inn = $('#tlbody'); if (!bd || !inn) return null;
    var lw = parseFloat(getComputedStyle(inn).getPropertyValue('--lw')) || 170;
    return { bd: bd, lw: lw, bw: bd.clientWidth, laneW: Math.max(1, inn.clientWidth - lw) };
  }
  function tlMaxZoom() { var g = tlGeom(), bw = g ? g.bw : 1000, lw = g ? g.lw : 170; return Math.max(1, ((bw - lw) * BARS / 2 + lw) / Math.max(1, bw)); }
  function tlVisible() { var g = tlGeom(); if (!g) return [1, BARS]; var a = g.bd.scrollLeft / g.laneW * BARS, n = (g.bw - g.lw) / g.laneW * BARS; return [Math.floor(a + 0.01) + 1, Math.max(1, Math.min(BARS, Math.ceil(a + n - 0.01)))]; }
  function tlZoomTo(z) {
    var g = tlGeom(), mid = g ? (g.bd.scrollLeft + (g.bw - g.lw) / 2) / g.laneW : 0;
    S.ui.tlZoom = clamp(z, 1, tlMaxZoom()); save(); buildTimeline();
    g = tlGeom(); if (g) g.bd.scrollLeft = Math.max(0, mid * g.laneW - (g.bw - g.lw) / 2);
  }
  function tlShowBars(a, b) {
    a = clamp(Math.round(a) || 1, 1, BARS); b = clamp(Math.round(b) || a, 1, BARS); if (b < a) { var x = a; a = b; b = x; }
    var n = Math.max(2, b - a + 1); if (a + n - 1 > BARS) a = Math.max(1, BARS - n + 1);
    var g = tlGeom(); if (!g) return;
    S.ui.tlZoom = clamp(((g.bw - g.lw) * BARS / n + g.lw) / g.bw, 1, tlMaxZoom()); save(); buildTimeline();
    g = tlGeom(); if (g) g.bd.scrollLeft = (a - 1) / BARS * g.laneW;
  }
  function tlGutter() {
    var scroll = function (d) { return function () { var g = tlGeom(); if (g) g.bd.scrollBy({ left: d * (g.bw - g.lw) * 0.75, behavior: 'smooth' }); }; };
    var mk = function (t, fn, lab) { var b = btn(t, fn, 'mini'); b.setAttribute('aria-label', lab); return b; };
    return h('div', { class: 'tl-gut' },
      mk('−', function () { tlZoomTo((S.ui.tlZoom || 1) / 1.5); }, 'Zoom out: more bars'), mk('+', function () { tlZoomTo((S.ui.tlZoom || 1) * 1.5); }, 'Zoom in: fewer bars'),
      mk('◀', scroll(-1), 'Scroll back'), mk('▶', scroll(1), 'Scroll on'),
      mk('Bars', barsBox, 'Show chosen bars'));
  }
  /* Show bars: type the first and last bar; they fill the view (two bars at the least) */
  function barsBox() {
    var old = document.querySelector('.barsgo'); if (old) { old.remove(); return; }
    var v = tlVisible(), num = function (id, val, lab) { return h('input', { type: 'number', id: id, min: 1, max: BARS, step: 1, inputmode: 'numeric', value: val, 'aria-label': lab, class: 'small' }); };
    var fa = num('barsFrom', v[0], 'First bar'), fb = num('barsTo', v[1], 'Last bar');
    var box, close = function () { if (box) box.remove(); };
    var go = function () { tlShowBars(+fa.value, +fb.value); close(); };
    box = h('div', { class: 'barsgo', role: 'dialog', 'aria-label': 'Show bars' },
      h('span', { text: 'Show bars' }), fa, h('span', { text: 'to' }), fb,
      btn('Show', go, 'mini on'), btn('All bars', function () { tlZoomTo(1); close(); }, 'mini'), btn('×', close, 'mini x'));
    [fa, fb].forEach(function (i) { i.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); if (e.key === 'Escape') close(); }); });
    var gut = document.querySelector('#timeline .tl-gut'), r = gut ? gut.getBoundingClientRect() : { left: 8, bottom: 80 };
    box.style.left = Math.max(6, r.left) + 'px'; box.style.top = (r.bottom + 4) + 'px';
    document.body.append(box); fa.focus(); fa.select();
  }
  function setBars(n) {
    S.bars = n; syncBars();
    if (S.loop.b > n) { S.loop.b = n; S.loop.a = Math.min(S.loop.a, n - 1); }
    S.ui.tlZoom = Math.max(1, n / 16); if (TL.playing) setPlaying(true); save(); refreshAll();
  }
  function tlFit() { var bd = document.querySelector('#timeline .tl-body'), inn = $('#tlbody'); if (bd && inn) inn.style.setProperty('--vw', (bd.clientWidth || 600) + 'px'); }
  /* the audio track's section at the top of the timeline: controls, then the waveform laid out by bars */
  function trackSection(inner) {
    var file = h('input', { type: 'file', id: 'trackFile', accept: 'audio/*,.wav,.aif,.aiff,.mp3,.m4a,.caf,.flac', class: 'vh' });
    file.addEventListener('change', function () { var f = file.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { trackLoad(f.name.replace(/\.[^.]+$/, ''), rd.result, true); }; rd.readAsArrayBuffer(f); });
    var use = h('select', { id: 'trackUse', 'aria-label': 'What the audio track does' }, [['0', 'Play along'], ['1', 'Draw on a layer'], ['2', 'Both']].map(function (o) { return h('option', { value: o[0], selected: Math.round(gp(24)) === +o[0], text: o[1] }); }));
    use.addEventListener('change', function () { setParam(24, +use.value); buildTimeline(); });
    var ly = Math.round(gp(24)) >= 1 ? h('select', { id: 'trackLayer', 'aria-label': 'Layer that draws the audio track' }, [1, 2, 3, 4].map(function (k) { return h('option', { value: k, selected: Math.round(gp(25)) === k, text: 'Layer ' + k }); })) : null;
    if (ly) ly.addEventListener('change', function () { setParam(25, +ly.value); });
    var vol = h('input', { type: 'range', min: 0, max: 100, id: 'trackVol', value: Math.round(gp(23) * 100), 'aria-label': 'Audio track volume' });
    vol.addEventListener('input', function () { setParam(23, vol.value / 100); });
    var off = h('input', { type: 'number', id: 'trackOff', step: 0.25, min: -64, max: 64, value: gp(26), 'aria-label': 'Audio track offset in beats', class: 'small' });
    off.addEventListener('change', function () { var v = parseFloat(off.value); if (isFinite(v)) { setParam(26, clamp(v, -64, 64)); buildTimeline(); } });
    var has = !!TRACK.buf;
    var head = h('div', { class: 'tl-sec trk' }, h('b', { text: 'AUDIO TRACK' }), h('span', { text: TRACK.busy ? 'reading…' : has ? TRACK.name : 'none' }), h('span', { class: 'grow' }),
      h('label', { class: 'btnlike mini', for: 'trackFile' }, has ? 'Replace…' : 'Load audio…', file),
      has ? btn(gp(27) >= 0.5 ? 'On' : 'Off', function () { setParam(27, gp(27) >= 0.5 ? 0 : 1); buildTimeline(); }, 'mini', gp(27) >= 0.5) : null,
      has ? use : null, has ? ly : null, has ? vol : null, has ? h('span', { class: 'mono dim', text: 'offset' }) : null, has ? off : null,
      has ? btn('Remove', function () { trackRemove(); }, 'mini') : null);
    head.style.background = '#8C9CB8';
    inner.append(head);
    if (!has) { if (TRACK.msg) inner.append(h('div', { class: 'lane' }, h('div', { class: 'll' }, h('span', { text: '' })), h('div', { class: 'tr dim trkmsg', text: TRACK.msg }))); return; }
    /* the waveform: bar b of the timeline plays the audio at (b - offset) beats at the project tempo */
    var bpm = gp(1), offB = gp(26), env = TRACK.env, ns = BEATS * 8, d = 'M0 50', top = [], k, x;
    for (k = 0; k <= ns; k++) { var beat = k / 8, sec = (beat - offB) * 60 / bpm, ix = Math.floor(sec * 100), v = ix >= 0 && ix < env.length ? env[ix] : 0; x = (beat * 4).toFixed(2); top.push(x + ' ' + (50 - v * 46).toFixed(1)); }
    d = 'M' + top.join(' L');
    for (k = ns; k >= 0; k--) { var b2 = k / 8, s2 = (b2 - offB) * 60 / bpm, i2 = Math.floor(s2 * 100), v2 = i2 >= 0 && i2 < env.length ? env[i2] : 0; d += ' L' + (b2 * 4).toFixed(2) + ' ' + (50 + v2 * 46).toFixed(1); }
    var tr = h('div', { class: 'tr trkwave' });
    tr.innerHTML = '<svg viewBox="0 0 ' + BEATS * 4 + ' 100" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + ' Z"/></svg>';
    inner.append(h('div', { class: 'lane trklane' }, h('div', { class: 'll' }, h('span', { text: TRACK.msg })), tr));
  }
  hooks.track = function () { if ($('#timeline')) buildTimeline(); };
  function buildTimeline() {
    syncBars();
    var oldBody = document.querySelector('#timeline .tl-body'), keepX = oldBody ? oldBody.scrollLeft : 0, keepY = oldBody ? oldBody.scrollTop : 0;
    var zoom = clamp(S.ui.tlZoom || 1, 1, tlMaxZoom());
    var len = h('select', { id: 'tlLen', 'aria-label': 'Timeline length' }, [16, 32, 64, 96, 128].map(function (n) { return h('option', { value: n, selected: BARS === n, text: n + ' bars' }); }));
    len.addEventListener('change', function () { setBars(+len.value); });
    var zoomTo = tlZoomTo;
    var full = S.ui.tlFull, tool = S.ui.tlTool, draw = tool === 'pen', ln = S.lanes[TL.lane], key = (tool === 'point' || tool === 'curve') && ln && ln.keys[TL.key], ed;
    if (key) {
      var p = PARAMS[ln.a], r = h('input', { type: 'range', min: 0, max: 1000, id: 'kfv', value: Math.round(toNorm(p, key.v) * 1000), 'aria-label': 'Keyframe value' }), vv = h('span', { class: 'val', text: fmt(p, key.v) });
      r.addEventListener('input', function () { key.v = fromNorm(p, r.value / 1000); vv.textContent = fmt(p, key.v); if (!TL.playing) setParam(ln.a, key.v, true); save(); });
      r.addEventListener('change', buildTimeline);
      var cs = h('select', { id: 'kfc', 'aria-label': 'Curve to the next keyframe' }, ['ease', 'linear', 'hold', 'curve'].map(function (c) { return h('option', { value: c, selected: key.c === c, text: c === 'curve' ? 'Curve (handles)' : c[0].toUpperCase() + c.slice(1) }); }));
      cs.addEventListener('change', function () { key.c = cs.value; if (key.c === 'curve' && !key.h) key.h = CURVE0.slice(); save(); buildTimeline(); });
      ed = h('div', { class: 'kf' }, h('span', { text: laneInfo(ln.a).name + ' · bar ' + (Math.floor(key.t / 4) + 1) + '.' + (Math.floor(key.t % 4) + 1) }), h('label', { class: 'row' }, r, vv), cs,
        btn('Delete', function () { ln.keys.splice(TL.key, 1); TL.key = -1; save(); buildTimeline(); }, 'mini'));
    } else ed = h('span', { class: 'dim hint', text: TL_HINT[tool] });
    var ruler = loopRuler(buildTimeline);
    var inner = h('div', { class: 'tl-in', id: 'tlbody' }, h('div', { class: 'tl-rrow' }, tlGutter(), ruler));
    inner.style.width = (zoom * 100) + '%';
    trackSection(inner);
    [undefined, 0, 1, 2, 3].forEach(function (l) {
      var mine = []; S.lanes.forEach(function (lane, li) { if (PARAMS[lane.a].layer === l) mine.push(laneRow(lane, li)); });
      if (l === undefined && !mine.length && !full) return;
      var add = h('select', { id: 'addLane' + l, 'aria-label': 'Add an automation lane' }, h('option', { value: '', text: '+ Add lane' }), laneChoices(l).map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
      add.addEventListener('change', function () { if (add.value === '') return; var a = +add.value; S.lanes.push({ a: a, keys: [{ t: 0, v: gp(a), c: 'ease' }] }); save(); buildTimeline(); });
      var nn = l === undefined ? 0 : S.layers[l].notes.length;
      var blk = h('div', { class: 'tl-sec' }, h('b', { text: l === undefined ? 'GLOBAL' : 'LAYER ' + (l + 1) }), l === undefined ? null : h('span', { text: S.layers[l].shape }), h('span', { class: 'grow' }), l === undefined ? null : btn('+ Script pin', function () { addPin(l, TL.playing ? Math.floor(TL.beat) : S.loop.on ? S.loop.a * 4 : 0, buildTimeline); }, 'mini pr'), btn('+ Effects pin', function () { addFxPin(l, TL.playing ? Math.floor(TL.beat) : S.loop.on ? S.loop.a * 4 : 0); }, 'mini pr'), l === undefined ? null : btn(nn ? 'Piano roll · ' + nn : 'Piano roll', function () { openRoll(l); }, 'mini pr'), add);
      blk.style.background = l === undefined ? '#8FA896' : 'hsl(' + gp(LB(l) + 13) + ',70%,52%)';
      if (l !== undefined) blk.addEventListener('pointerdown', function (e) { if (!e.target.closest('select,button') && S.sel !== l) { S.sel = l; save(); refreshAll(); } });
      inner.append(blk);
      if (nn) {
        var ns = S.layers[l].notes, lo = 127, hi = 0, strip = h('div', { class: 'tr' });
        ns.forEach(function (n) { lo = Math.min(lo, n.n); hi = Math.max(hi, n.n); });
        ns.forEach(function (n) { var d = h('div', { class: 'nbar' }); d.style.cssText = 'left:' + (n.t / BEATS * 100) + '%;width:' + (n.d / BEATS * 100) + '%;top:' + (4 + (1 - (n.n - lo) / ((hi - lo) || 1)) * 22) + 'px;background:hsl(' + gp(LB(l) + 13) + ',85%,60%)'; strip.append(d); });
        var row = h('div', { class: 'lane nl' }, h('div', { class: 'll' }, h('span', { text: 'Notes' })), strip);
        row.addEventListener('click', function () { openRoll(l); });
        inner.append(row);
      }
      if (l !== undefined && (S.layers[l].fxpins || []).length) inner.append(h('div', { class: 'lane pl' }, h('div', { class: 'll' }, h('span', { text: 'Effects' })), fxPinStrip(l)));
      if (l !== undefined && S.layers[l].pins.length) inner.append(h('div', { class: 'lane pl' }, h('div', { class: 'll' }, h('span', { text: 'Scripts' })), pinStrip(l, buildTimeline)));
      mine.forEach(function (m) { inner.append(m); });
    });
    if (S.loop.on) {
      inner.style.setProperty('--la', S.loop.a / BARS); inner.style.setProperty('--lb', S.loop.b / BARS);
      inner.append(h('div', { class: 'loopdim a' }), h('div', { class: 'loopdim b' }));
    }
    inner.append(h('div', { class: 'playhead' }));
    rc($('#timeline'), h('div', { class: 'tl-head' }, h('span', { class: 'sec', text: 'TIMELINE' }),
      btn(TL.playing ? 'Stop' : 'Play', function () { setPlaying(!TL.playing); buildTop(); buildTimeline(); }, 'mini play', TL.playing),
      loopButton(buildTimeline), loopGridSel(buildTimeline),
      len, h('div', { class: 'seg', role: 'group', 'aria-label': 'Timeline zoom' }, btn('−', function () { zoomTo(zoom / 2); }, 'mini'), btn('+', function () { zoomTo(zoom * 2); }, 'mini'), btn('Fit', function () { zoomTo(1); }, 'mini')),
      laneOf(1) < 0 ? btn('+ Tempo lane', function () { S.lanes.push({ a: 1, keys: [{ t: 0, v: gp(1), c: 'linear' }] }); save(); buildTimeline(); }, 'mini') : null,
      ed, h('span', { class: 'grow' }), h('span', { class: 'mono dim', id: 'tlpos', text: '1.1' }),
      btn(full ? 'Exit full screen' : 'Full screen', function () { S.ui.tlFull = !full; if (!full) S.ui.timeline = true; refreshAll(); }, 'mini', full)),
      tlTools(full), h('div', { class: 'tl-body' }, inner), pinPanel(buildTimeline), fxPinPanel());
    var bot = $('#bot'); bot.classList.toggle('full', full); bot.classList.toggle('see', full && S.ui.tlShape);
    bot.style.setProperty('--lh', S.ui.tlLaneH + 'px'); bot.style.setProperty('--veil', S.ui.tlVeil + '%');
    tlFit(); var nb = document.querySelector('#timeline .tl-body'); nb.scrollLeft = keepX; nb.scrollTop = keepY;
    hooks.beat();
  }
  hooks.beat = function () {
    /* Called every display frame while playing. Only the playhead lines change: the value is set on them alone (not on the
       whole timeline, which would restyle every lane), and the timeline's size is read at most four times a second. */
    var b = $('#tlbody'); if (!b) return;
    var ph = TL.beat / BEATS;
    if (!TL.heads || TL.headsOf !== b || (TL.heads[0] && !TL.heads[0].isConnected)) { TL.heads = b.querySelectorAll('.playhead'); TL.headsOf = b; TL.lw = 0; }
    for (var i = 0; i < TL.heads.length; i++) TL.heads[i].style.setProperty('--ph', ph);
    /* keep the playhead in view while playing */
    var bd = b.parentNode, now = performance.now();
    if (TL.playing && bd && now - (TL.scrollAt || 0) > 250) {
      TL.scrollAt = now;
      if (bd.scrollWidth > bd.clientWidth + 4) { if (!TL.lw) TL.lw = parseFloat(getComputedStyle(b).getPropertyValue('--lw')) || 170; var lw = TL.lw, x = lw + (b.clientWidth - lw) * ph; if (x < bd.scrollLeft + lw || x > bd.scrollLeft + bd.clientWidth - 30) bd.scrollLeft = Math.max(0, x - lw - 20); }
    }
    $('#tlpos').textContent = (Math.floor(TL.beat / 4) + 1) + '.' + (Math.floor(TL.beat % 4) + 1);
    var rp = document.getElementById('rlph'); if (rp) rp.style.transform = 'translateX(' + (TL.beat * RL.bw / 4) + 'px)';
  };

  /* ---------- section looper (shared by the timeline and the piano roll) ---------- */
  function loopChanged() { if (TL.playing) setPlaying(true); save(); }
  /* a place in bars as bar.beat (3.3 is bar 3, beat 3); whole bars as just the bar */
  function barPos(x) { var bt = Math.round(x * 4); return (Math.floor(bt / 4) + 1) + (bt % 4 ? '.' + (bt % 4 + 1) : ''); }
  function loopLabel() {
    if (!S.loop.on) return 'Loop off';
    var a = S.loop.a, b = S.loop.b, whole = a % 1 === 0 && b % 1 === 0;
    return whole ? 'Loop ' + (a + 1) + (b - a > 1 ? '–' + b : '') : 'Loop ' + barPos(a) + ' (' + (b - a === 0.25 ? '1/4 bar' : b - a === 0.5 ? '1/2 bar' : b - a === 0.75 ? '3/4 bar' : (b - a) + ' bars') + ')';
  }
  /* the size of the steps a loop is drawn in on the bar numbers: whole, half or quarter bars */
  function loopGridSel(after) {
    var g = h('select', { id: 'loopGrid', 'aria-label': 'Loop steps' }, [[1, 'Loop in bars'], [0.5, 'Loop in 1/2 bars'], [0.25, 'Loop in 1/4 bars']].map(function (o) { return h('option', { value: o[0], selected: S.ui.loopGrid === o[0], text: o[1] }); }));
    g.addEventListener('change', function () { S.ui.loopGrid = +g.value; save(); after(); });
    return g;
  }
  function loopButton(after) { return btn(loopLabel(), function () { S.loop.on = !S.loop.on; loopChanged(); after(); }, 'mini', S.loop.on); }
  function loopRuler(after) {
    var ruler = h('div', { class: 'tl-ruler', role: 'group', 'aria-label': 'Bars. Drag across bars to set the loop.' }), start = -1, i, gs = S.ui.loopGrid || 1;
    for (i = 0; i < BARS; i++) ruler.append(h('span', { class: S.loop.on && i + 1 > S.loop.a && i < S.loop.b ? 'in' : '', text: i + 1 }));
    var band = h('div', { class: 'loopband' }); ruler.append(band);
    var showBand = function () { band.hidden = !S.loop.on; band.style.left = (S.loop.a / BARS * 100) + '%'; band.style.width = ((S.loop.b - S.loop.a) / BARS * 100) + '%'; };
    showBand();
    /* the loop is set in steps of Loop steps: whole, half or quarter bars */
    var barAt = function (e) { var r = ruler.getBoundingClientRect(); return clamp(Math.floor((e.clientX - r.left) / r.width * BARS / gs) * gs, 0, BARS - gs); };
    var set = function (e) {
      var k = barAt(e); S.loop = { on: true, a: Math.min(start, k), b: Math.max(start, k) + gs };
      [].forEach.call(ruler.querySelectorAll('span'), function (c, j) { c.className = j + 1 > S.loop.a && j < S.loop.b ? 'in' : ''; });
      showBand();
    };
    ruler.addEventListener('pointerdown', function (e) { start = barAt(e); try { ruler.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } set(e); });
    ruler.addEventListener('pointermove', function (e) { if (start >= 0) set(e); });
    ['pointerup', 'pointercancel'].forEach(function (n) { ruler.addEventListener(n, function () { if (start < 0) return; start = -1; loopChanged(); after(); }); });
    return ruler;
  }

  /* ---------- piano roll: one per layer ---------- */
  var RL = { tool: 'draw', snap: 0.25, sel: -1, bw: 200 }, LO = 36, HI = 96, RH = 18, rollEl = h('div', { id: 'roll', hidden: true });
  document.body.append(rollEl);
  function noteName(n) { return ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][n % 12] + (Math.floor(n / 12) - 1); }
  function openRoll(l) { if (l !== undefined && l !== S.sel) { S.sel = l; save(); refreshAll(); } RL.sels = []; rollEl.hidden = false; buildRoll(true); }
  function buildRoll(centre) {
    syncBars();
    var l = S.sel, L = S.layers[l], hue = gp(LB(l) + 13), pb = RL.bw / 4, W = RL.bw * BARS, H = (HI - LO + 1) * RH, i;
    var old = rollEl.querySelector('.rl-scroll'), sx = old ? old.scrollLeft : 0, sy = old ? old.scrollTop : -1;
    var again = function () { buildRoll(); };
    /* after a note edit: save, and bring the timeline and inspector up to date once editing pauses (not on every note) */
    var sync = function () { save(); clearTimeout(RL.sideT); RL.sideT = setTimeout(function () { buildTimeline(); buildInsp(); }, 700); };
    /* the selection: any number of notes (RL.sels holds the note objects) */
    if (!RL.sels) RL.sels = [];
    RL.sels = RL.sels.filter(function (nt) { return L.notes.indexOf(nt) >= 0; });
    var isSel = function (nt) { return RL.sels.indexOf(nt) >= 0; };
    var countEl = h('span', { class: 'mono dim' });
    var delSel = function () { if (!RL.sels.length) return; L.notes = L.notes.filter(function (nt) { return !isSel(nt); }); RL.sels = []; sync(); draw(); };
    /* Duplicate: copies of the selected notes straight after them (by the selection's length, on the grid) */
    var dupSel = function () {
      if (!RL.sels.length) return; var sn = RL.snap, a = Infinity, b = -Infinity;
      RL.sels.forEach(function (nt) { a = Math.min(a, nt.t); b = Math.max(b, nt.t + nt.d); });
      var off = Math.max(sn, Math.ceil((b - a) / sn) * sn); if (b + off > BEATS) off = Math.max(0, BEATS - b);
      if (off <= 0) return;
      var copies = RL.sels.map(function (nt) { return { t: nt.t + off, d: nt.d, n: nt.n }; });
      copies.forEach(function (c) { L.notes.push(c); }); RL.sels = copies; sync(); draw();
    };
    var allSel = function () { RL.sels = L.notes.slice(); draw(); };
    var delBtn = btn('Delete', delSel, 'mini'), dupBtn = btn('Duplicate', dupSel, 'mini'), allBtn = btn('Select all', allSel, 'mini');
    var clearBtn = btn('Clear notes', function () { confirmBox('Clear all notes on layer ' + (l + 1) + '?', 'This removes every note in this layer\'s piano roll. Undo can bring them back.', 'Clear notes', function () { L.notes = []; RL.sels = []; sync(); draw(); }); }, 'mini');
    var head = function () {
      var n = RL.sels.length;
      countEl.textContent = L.notes.length + ' note' + (L.notes.length === 1 ? '' : 's') + (n ? ' · ' + n + ' selected' : '');
      delBtn.hidden = dupBtn.hidden = !n; delBtn.textContent = n > 1 ? 'Delete ' + n : 'Delete'; clearBtn.hidden = !L.notes.length; allBtn.hidden = !L.notes.length || n === L.notes.length;
    };
    var notesEl = h('div', { class: 'rl-notes' }), area = h('div', { class: 'rl-area t-' + RL.tool + (RL.tool === 'scroll' ? ' pan' : '') });
    area.style.cssText = 'width:' + W + 'px;height:' + H + 'px;background-size:' + pb + 'px 100%,' + RL.bw + 'px 100%';
    var rows = h('div', { class: 'rl-rows' }), keys = h('div', { class: 'rl-keys' });
    for (i = HI; i >= LO; i--) (function (n) {
      var bk = [1, 3, 6, 8, 10].indexOf(n % 12) >= 0;
      rows.append(h('div', { class: 'rr' + (bk ? ' bk' : '') + (n % 12 === 0 ? ' c' : '') }));
      var k = h('button', { type: 'button', class: 'rk' + (bk ? ' bk' : ''), 'aria-label': noteName(n), text: n % 12 === 0 ? noteName(n) : '' });
      k.addEventListener('pointerdown', function () { noteOn(n); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { k.addEventListener(ev, function () { noteOff(n); }); });
      keys.append(k);
    })(i);
    var hov = null;
    var place = function (d, nt) { var sel = isSel(nt); d.className = 'pn' + (sel ? ' sel' : '') + (hov === nt ? ' hov' : ''); d.style.cssText = 'left:' + nt.t * pb + 'px;top:' + (HI - nt.n) * RH + 'px;width:' + Math.max(4, nt.d * pb - 1) + 'px;background:hsl(' + hue + ',85%,' + (sel ? 80 : 58) + '%)'; };
    /* all notes: reuses the existing note elements, adding or removing only the difference */
    var draw = function () {
      var els = notesEl.children, k;
      while (els.length > L.notes.length) notesEl.removeChild(notesEl.lastChild);
      for (k = 0; k < L.notes.length; k++) { var d = els[k] || notesEl.appendChild(h('div', { class: 'pn' })); place(d, L.notes[k]); }
      head();
    };
    var drawMany = function (list) { list.forEach(function (nt) { var k = L.notes.indexOf(nt); if (k >= 0 && notesEl.children[k]) place(notesEl.children[k], nt); }); };
    var at = function (e) { var r = area.getBoundingClientRect(); return { b: clamp((e.clientX - r.left) / pb, 0, BEATS - 0.001), n: clamp(HI - Math.floor((e.clientY - r.top) / RH), LO, HI), x: e.clientX - r.left, y: e.clientY - r.top }; };
    /* a note under the pointer; just past a note's end (8 px) still counts, as its resize handle, so short notes can be stretched */
    var hit = function (q) {
      for (var k = L.notes.length - 1; k >= 0; k--) { var nt = L.notes[k]; if (nt.n === q.n && q.b >= nt.t && q.b < nt.t + nt.d) return k; }
      for (k = L.notes.length - 1; k >= 0; k--) { nt = L.notes[k]; var ex = (nt.t + nt.d) * pb; if (nt.n === q.n && q.x >= ex && q.x < ex + 8) return k; }
      return -1;
    };
    /* which part of a note the pointer is on: the right edge (the last 6 px, or past the end), the left edge (wide notes), or the body */
    var part = function (nt, q) { var w = nt.d * pb, x0 = nt.t * pb, x1 = x0 + w; if (q.x >= x1 - Math.min(6, w / 3)) return 'right'; if (w > 24 && q.x - x0 < 6) return 'left'; return 'move'; };
    var marq = h('div', { class: 'rl-marq', hidden: true });
    var drag = null;
    area.addEventListener('pointerdown', function (e) {
      if (RL.tool === 'scroll') return;
      var q = at(e), k = hit(q), sn = RL.snap, add = e.shiftKey || e.metaKey || e.ctrlKey;
      try { area.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
      if (RL.tool === 'erase') { if (k >= 0) { L.notes.splice(k, 1); RL.sels = []; draw(); } drag = { erase: 1 }; return; }
      /* a double tap on a note deletes it, whichever tool is chosen */
      var now = Date.now();
      if (k >= 0 && RL.tap && RL.tap.nt === L.notes[k] && now - RL.tap.at < 400) { var dn = L.notes[k]; L.notes.splice(k, 1); RL.sels = RL.sels.filter(function (x) { return x !== dn; }); RL.tap = null; drag = { none: 1 }; sync(); draw(); return; }
      RL.tap = k >= 0 ? { nt: L.notes[k], at: now } : null;
      if (k < 0) {
        if (RL.tool === 'draw' && !add) {
          var nt = { t: Math.floor(q.b / sn) * sn, d: sn, n: q.n };
          L.notes.push(nt); RL.sels = [nt]; drag = { group: [{ nt: nt, t: nt.t, d: nt.d, n: nt.n }], mode: 'right', b0: nt.t + sn, n0: q.n, aud: q.n, made: 1 }; noteOn(q.n); draw(); return;
        }
        /* Select tool (or Shift in Draw): drag a box to select the notes it touches */
        drag = { marq: 1, b0: q.b, n0: q.n, x0: q.x, y0: q.y, base: add ? RL.sels.slice() : [] };
        if (!add) RL.sels = [];
        marq.hidden = false; marq.style.cssText = 'left:' + q.x + 'px;top:' + q.y + 'px;width:0;height:0'; draw(); return;
      }
      var o = L.notes[k];
      if (add) { if (isSel(o)) RL.sels = RL.sels.filter(function (x) { return x !== o; }); else RL.sels.push(o); drag = { none: 1 }; draw(); return; }
      if (!isSel(o)) RL.sels = [o];
      var mode = part(o, q);
      drag = { mode: mode, b0: q.b, n0: q.n, group: RL.sels.map(function (nt) { return { nt: nt, t: nt.t, d: nt.d, n: nt.n }; }) };
      draw();
    });
    area.addEventListener('pointermove', function (e) {
      var q = at(e);
      if (!drag) {
        /* with a mouse: show what a press would do here */
        if (e.pointerType !== 'mouse' || e.buttons) return;
        var k = hit(q), nh = k >= 0 ? L.notes[k] : null, cur = '';
        if (nh) { var pt2 = part(nh, q); cur = pt2 === 'move' ? 'move' : 'ew-resize'; }
        area.style.cursor = cur;
        if (nh !== hov) { var was = hov; hov = nh; drawMany([was, nh].filter(Boolean)); }
        return;
      }
      if (drag.none) return;
      var sn = RL.snap, G = drag.group;
      if (drag.erase) { var ke = hit(q); if (ke >= 0) { L.notes.splice(ke, 1); draw(); } return; }
      if (drag.marq) {
        var x0 = Math.min(drag.x0, q.x), y0 = Math.min(drag.y0, q.y), x1 = Math.max(drag.x0, q.x), y1 = Math.max(drag.y0, q.y);
        marq.style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px;width:' + (x1 - x0) + 'px;height:' + (y1 - y0) + 'px';
        var b0 = x0 / pb, b1 = x1 / pb, nTop = HI - Math.floor(y0 / RH), nBot = HI - Math.floor(y1 / RH);
        RL.sels = drag.base.slice();
        L.notes.forEach(function (nt) { if (nt.t < b1 && nt.t + nt.d > b0 && nt.n <= nTop && nt.n >= nBot && !isSel(nt)) RL.sels.push(nt); });
        draw(); return;
      }
      var db = Math.round((q.b - drag.b0) / sn) * sn;
      if (drag.mode === 'move') {
        /* the whole selection moves together, kept inside the timeline and the keyboard */
        var dn = q.n - drag.n0, lo = Infinity, hi = -Infinity, nlo = Infinity, nhi = -Infinity;
        G.forEach(function (g) { lo = Math.min(lo, g.t); hi = Math.max(hi, g.t + g.d); nlo = Math.min(nlo, g.n); nhi = Math.max(nhi, g.n); });
        db = clamp(db, -lo, BEATS - hi); dn = clamp(dn, LO - nlo, HI - nhi);
        G.forEach(function (g) { g.nt.t = g.t + db; g.nt.n = g.n + dn; });
      } else if (drag.mode === 'right') {
        if (drag.made) db = Math.ceil((q.b - G[0].t) / sn) * sn - G[0].d;
        G.forEach(function (g) { g.nt.d = clamp(g.d + db, sn, BEATS - g.t); });
      } else {
        G.forEach(function (g) { var t = clamp(g.t + db, 0, g.t + g.d - sn); g.nt.t = t; g.nt.d = g.d - (t - g.t); });
      }
      drawMany(G.map(function (g) { return g.nt; }));
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { area.addEventListener(n, function () {
      if (!drag) return; if (drag.aud !== undefined) noteOff(drag.aud);
      if (drag.marq) marq.hidden = true;
      var ed = !drag.none && !drag.marq; drag = null; if (ed) sync(); draw();
    }); });
    area.addEventListener('pointerleave', function () { if (hov && !drag) { var was = hov; hov = null; drawMany([was]); area.style.cursor = ''; } });
    /* keyboard: Delete removes the selection, Cmd+D duplicates it, Cmd+A selects every note */
    if (!RL.keyOn) {
      RL.keyOn = true;
      document.addEventListener('keydown', function (e) {
        if (rollEl.hidden || !RL.keys) return; var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); RL.keys.del(); }
        else if ((e.metaKey || e.ctrlKey) && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); RL.keys.dup(); }
        else if ((e.metaKey || e.ctrlKey) && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); RL.keys.all(); }
      });
    }
    RL.keys = { del: delSel, dup: dupSel, all: allSel };
    area.append(marq);
    area.append(rows, notesEl);
    if (S.loop.on) {
      var d1 = h('div', { class: 'rl-dim' }), d2 = h('div', { class: 'rl-dim' });
      d1.style.cssText = 'left:0;width:' + S.loop.a * RL.bw + 'px'; d2.style.cssText = 'left:' + S.loop.b * RL.bw + 'px;right:0';
      area.append(d1, d2);
    }
    area.append(h('div', { class: 'rl-ph', id: 'rlph' }));
    var ruler = loopRuler(again); ruler.style.width = W + 'px';
    var title = h('span', { class: 'rl-title', text: 'PIANO ROLL · LAYER ' + (l + 1) + ' · ' + L.shape });
    title.style.background = 'hsl(' + hue + ',70%,52%)';
    var snap = h('select', { id: 'rlSnap', 'aria-label': 'Grid' }, [[1, '1/4 note grid'], [0.5, '1/8 note grid'], [0.25, '1/16 note grid']].map(function (o) { return h('option', { value: o[0], selected: RL.snap === o[0], text: o[1] }); }));
    snap.addEventListener('change', function () { RL.snap = +snap.value; });
    var tool = function (id, label) { return btn(label, function () { RL.tool = id; again(); }, 'mini', RL.tool === id); };
    var pinRow = h('div', { class: 'rl-pins' }, pinStrip(l, again)); pinRow.style.width = W + 'px';
    var scroll = h('div', { class: 'rl-scroll' }, keys, h('div', { class: 'rl-right' }, ruler, pinRow, area));
    rc(rollEl,
      h('div', { class: 'rl-head' }, title,
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Layer' }, [0, 1, 2, 3].map(function (k) { return btn('L' + (k + 1), function () { openRoll(k); }, 'mini', l === k); })),
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Tool' }, tool('draw', 'Draw'), tool('select', 'Select'), tool('erase', 'Erase'), tool('scroll', 'Scroll')),
        snap,
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Zoom' }, btn('−', function () { RL.bw = Math.max(80, RL.bw - 40); again(); }, 'mini'), btn('+', function () { RL.bw = Math.min(400, RL.bw + 40); again(); }, 'mini')),
        btn(TL.playing ? 'Stop' : 'Play', function () { setPlaying(!TL.playing); buildTop(); buildTimeline(); again(); }, 'mini play', TL.playing),
        loopButton(function () { buildTimeline(); again(); }),
        btn('+ Script pin', function () { addPin(l, TL.playing ? Math.floor(TL.beat) : S.loop.on ? S.loop.a * 4 : 0, again); }, 'mini'),
        allBtn, dupBtn, delBtn,
        clearBtn,
        h('span', { class: 'grow' }), countEl,
        btn('Close', function () { rollEl.hidden = true; PIN.l = -1; PIN.i = -1; pinPreviewEnd(); buildTimeline(); }, 'mini')),
      h('p', { class: 'note rl-note', text: 'Select: drag a box to select notes (Shift adds), drag a selected note to move them all, drag a note\'s right edge to stretch them (left edge: move the start). Duplicate and Delete work on the selection (Cmd+D, Delete, Cmd+A for all). Notes play when the timeline plays, and the layer sounds only during its notes; with the arpeggiator on, the timeline\'s notes play through it. Each layer plays one note at a time. Drag across the bar numbers to loop a section. The strip under the bar numbers holds script pins: tap it to add one, drag to move, double-tap to change. On a touch screen, choose Scroll to move around.' }),
      scroll, pinPanel(again));
    draw();
    scroll.scrollLeft = centre && S.loop.on ? S.loop.a * RL.bw : sx;
    scroll.scrollTop = centre || sy < 0 ? (HI - 74) * RH - 60 : sy;
    hooks.beat();
  }

  /* ---------- keys ---------- */
  function buildKeys() {
    clearGroup('keys');
    var kb = h('div', { class: 'kb' }), whites = [0, 2, 4, 5, 7, 9, 11], wi = 0, n;
    var mk = function (n, cls, left) {
      var k = h('button', { type: 'button', class: cls, 'aria-label': 'Note ' + n });
      if (left !== undefined) k.style.left = left + '%';
      k.addEventListener('pointerdown', function (e) { e.preventDefault(); noteOn(n); k.classList.add('down'); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { k.addEventListener(ev, function () { noteOff(n); k.classList.remove('down'); }); });
      return k;
    };
    for (n = 48; n <= 72; n++) if (whites.indexOf(n % 12) >= 0) kb.append(mk(n, 'wk'));
    for (n = 48; n <= 72; n++) { if (whites.indexOf(n % 12) >= 0) wi++; else kb.append(mk(n, 'bk', wi * 100 / 15)); }
    /* two wheels left of the keys: Bend springs back to the middle when let go; Mod stays where it is put */
    var wheel = function (a, label, spring) {
      var lo = PARAMS[a].min, hi = PARAMS[a].max, el = h('div', { class: 'wheel', role: 'slider', 'aria-label': label, tabindex: '0' }, h('div', { class: 'wheel-cap' }), h('span', { class: 'wheel-lab', text: label }));
      var show = function () { var v = (gp(a) - lo) / (hi - lo); el.querySelector('.wheel-cap').style.bottom = (v * 100) + '%'; el.setAttribute('aria-valuenow', gp(a).toFixed(2)); };
      var at = function (e) { var r = el.getBoundingClientRect(), v = 1 - (e.clientY - r.top) / r.height; setParam(a, lo + Math.max(0, Math.min(1, v)) * (hi - lo)); show(); };
      el.addEventListener('pointerdown', function (e) { el.setPointerCapture(e.pointerId); at(e); e.preventDefault(); });
      el.addEventListener('pointermove', function (e) { if (el.hasPointerCapture(e.pointerId)) at(e); });
      ['pointerup', 'pointercancel'].forEach(function (n) { el.addEventListener(n, function () { if (spring) { setParam(a, 0); show(); } }); });
      bind(a, show, 'keys'); show();
      return el;
    };
    rc($('#keys'), h('div', { class: 'kbwrap' }, h('div', { class: 'wheels' }, wheel(28, 'Bend', true), wheel(500, 'Mod', false)), kb));
  }
  var KMAP = { a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72 };
  document.addEventListener('keydown', function (e) { if (e.repeat || e.metaKey || e.ctrlKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; var n = KMAP[e.key]; if (n) noteOn(n); });
  document.addEventListener('keyup', function (e) { var n = KMAP[e.key]; if (n) noteOff(n); });

  /* ---------- shape library ---------- */
  function assignShape(l, name) {
    var d = Shapes.lib[name], b = LB(l);
    S.layers[l].shape = name;
    if (d) { setParam(b + 7, Math.round(d.ax * 180 / Math.PI)); setParam(b + 8, Math.round(d.ay * 180 / Math.PI)); }
    if (d && d.kind === 'Mesh') setParam(b + 3, clamp(d.polys.length * 3, 512, 4096));
    if (name === 'Script') { S.layers[l].status = 'starting…'; S.ui.code = true; }
    if (name === 'Text') { setParam(b + 3, 2048); setParam(b + 7, 0); setParam(b + 8, 0); }
    sendSource(l); $('#lib').hidden = true; save(); refreshAll();
  }
  var thumbs = {}, libFilter = 'All';
  function openLib(msg) {
    var lib = $('#lib'), l = S.sel;
    var tile = function (name, polys, ay, ax, label, kind) {
      var d = thumbs[name] || (thumbs[name] = Shapes.thumb(polys, ay, ax)), b = btn('', function () { assignShape(l, name); }, 'lt' + (S.layers[l].shape === name ? ' on' : ''));
      b.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="' + d + '"/></svg>'; b.append(h('span', { text: label }), h('small', { class: 'tag ' + kind.toLowerCase(), text: kind }));
      return b;
    };
    var show = function (kind) { return libFilter === 'All' || libFilter === kind; };
    var file = h('input', { type: 'file', id: 'importFile', accept: '.svg,.obj,.gcode,.gco,.nc,.txt,.json', class: 'vh' });
    file.addEventListener('change', function () {
      var f = file.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var ext = f.name.split('.').pop().toLowerCase(), txt = String(rd.result);
          if (ext === 'json') {
            /* line-art animation exported from Blender with the Vektur Sonic add-on */
            var an = JSON.parse(txt), r3 = function (v) { return +(+v || 0).toFixed(3); };
            if (!an || an.format !== 'vectasonic-anim' || !Array.isArray(an.frames) || !an.frames.length) throw new Error('That file is not a Vektur Sonic animation.');
            var total = 0, frames = an.frames.slice(0, 600).map(function (fr) { return (Array.isArray(fr) ? fr : []).map(function (pl) { total += pl.length; return pl.map(function (q) { return [r3(q[0]), r3(q[1]), r3(q[2])]; }); }); });
            if (total > 400000) throw new Error('That animation is too large. Export fewer frames or a simpler mesh.');
            /* fit every frame with one scale, so the object keeps its size as it moves */
            var ext3 = 1e-9; frames.forEach(function (fr) { fr.forEach(function (pl) { pl.forEach(function (q) { ext3 = Math.max(ext3, Math.abs(q[0]), Math.abs(q[1]), Math.abs(q[2])); }); }); });
            if (ext3 > 1.001 || ext3 < 0.5) frames.forEach(function (fr) { fr.forEach(function (pl) { pl.forEach(function (q) { q[0] = r3(q[0] / ext3 * 0.9); q[1] = r3(q[1] / ext3 * 0.9); q[2] = r3(q[2] / ext3 * 0.9); }); }); });
            S.custom[f.name] = { anim: 1, fps: clamp(+an.fps || 24, 1, 60), frames: frames };
            delete thumbs[f.name]; assignShape(l, f.name); return;
          }
          var polys = ext === 'svg' ? Shapes.parseSVG(txt) : ext === 'obj' ? Shapes.parseOBJ(txt) : Shapes.parseGcode(txt);
          S.custom[f.name] = polys.map(function (pl) { return pl.map(function (p) { return [+p[0].toFixed(3), +p[1].toFixed(3), +p[2].toFixed(3)]; }); });
          delete thumbs[f.name]; assignShape(l, f.name);
        } catch (e) { openLib(e.message || 'That file could not be read.'); }
      };
      rd.readAsText(f);
    });
    var custom = Object.keys(S.custom);
    rc(lib, 
      h('div', { class: 'ph' }, h('b', { class: 'big', text: 'SHAPE LIBRARY' }), h('span', { class: 'mono dim', text: 'assign to Layer ' + (l + 1) }),
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' }, ['All', 'Procedural', 'Mesh'].map(function (f) { return btn(f, function () { libFilter = f; openLib(); }, '', libFilter === f); })), h('span', { class: 'grow' }),
        h('label', { class: 'btnlike', for: 'importFile' }, 'Import SVG, OBJ, G-code or Blender animation', file), btn('Text object', function () { assignShape(l, 'Text'); }), btn('Audio input', function () { assignShape(l, 'Audio input'); }), btn('Live code script', function () { assignShape(l, 'Script'); }), btn('Script library', function () { lib.hidden = true; openScripts(); }), btn('Close', function () { lib.hidden = true; })),
      typeof msg === 'string' ? h('p', { class: 'status err', role: 'alert', text: msg }) : null,
      custom.length && show('Mesh') ? h('div', null, sec('Imported'), h('div', { class: 'lg' }, custom.map(function (n) { return tile(n, customPolys(n, 0), -0.5, 0.3, n, S.custom[n].anim ? 'Animation' : /\.obj$/i.test(n) ? 'Mesh' : 'Path'); }))) : null,
      Shapes.groups.map(function (g) {
        var items = g.items.filter(function (n) { return show(Shapes.lib[n].kind); });
        return items.length ? h('div', null, sec(g.title), h('div', { class: 'lg' }, items.map(function (n) { var d = Shapes.lib[n]; return tile(n, d.polys, d.ay, d.ax, d.base, d.kind); }))) : null;
      })
    );
    lib.hidden = false;
  }

  /* ---------- Find: filters a list as you type. Every word must appear in the item's text. ---------- */
  var findQ = { presets: '', scripts: '' };
  function finder(key, id, label, scope) {
    var inp = h('input', { type: 'search', id: id, class: 'find', placeholder: 'Find', value: findQ[key], 'aria-label': label, autocomplete: 'off', spellcheck: 'false' });
    var none = h('p', { class: 'note find-none', text: 'Nothing matches. Try fewer or shorter words.', hidden: true });
    var run = function () {
      findQ[key] = inp.value;
      var words = inp.value.toLowerCase().split(/\s+/).filter(Boolean), any = false;
      scope().forEach(function (grp) {
        var shown = 0;
        grp.querySelectorAll('[data-find]').forEach(function (el) {
          var t = el.getAttribute('data-find'), ok = words.every(function (w) { return t.indexOf(w) >= 0; });
          el.hidden = !ok; if (ok) shown++;
        });
        grp.hidden = shown === 0; if (shown) any = true;
      });
      none.hidden = any || !words.length;
    };
    inp.addEventListener('input', run);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Escape' && inp.value) { e.stopPropagation(); inp.value = ''; run(); } });
    return { input: inp, none: none, run: run };
  }

  /* ---------- presets: DMT CYMATICS bank, user bank, save and share ---------- */
  /* sharing is always a file: the share sheet (AirDrop, Files, Messages, Mail) where there is one, otherwise a download */
  function fileName(n) { return String(n || 'Untitled').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) + '.vectasonic.json'; }
  function shareFile(name, text, done) {
    if (NATIVE) { try { hostBridge.postMessage({ t: 'shareFile', name: name, text: text }); done('Choose where to send ' + name + '.'); } catch (e) { done('Sharing is not available here.'); } return; }
    var file = null; try { file = new File([text], name, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).then(function () { done('Shared ' + name + '.'); }, function (e) { if (e && e.name === 'AbortError') done(''); else download(); });
      return;
    }
    download();
    function download() {
      try { var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove(); done('Saved ' + name + '. Send it to anyone with Vektur Sonic.'); }
      catch (e) { done('This file could not be saved here.'); }
    }
  }
  function openPresets(msg) {
    var m = $('#modal'), status = h('span', { class: 'status', role: 'status', text: typeof msg === 'string' ? msg : '' });
    var say = function (t) { status.textContent = t; status.className = 'status'; };
    var isUser = S.user.some(function (u) { return u.name === S.preset; });
    var name = h('input', { type: 'text', id: 'presetName', maxlength: 40, placeholder: 'Name for this preset', value: isUser ? S.preset : '', 'aria-label': 'Preset name' });
    var load = function (pr) { m.hidden = true; if (pr.init) { initAll().then(refreshAll, refreshAll); refreshAll(); return; } loadPreset(pr.data, pr.name); refreshAll(); };
    var row = function (pr, idx) {
      var del = idx === undefined ? null : btn('Delete', function () { if (del.textContent === 'Delete') { del.textContent = 'Sure?'; return; } S.user.splice(idx, 1); save(); openPresets('Deleted.'); }, 'mini');
      return h('div', { class: 'trio', 'data-find': (pr.name + ' ' + (pr.group || 'my presets')).toLowerCase() }, btn(pr.name, function () { load(pr); }, 'grow src' + (S.preset === pr.name ? ' on' : '')),
        idx === undefined ? null : btn('Share', function () { shareFile(fileName(pr.name), JSON.stringify(pr.data), say); }, 'mini'), del);
    };
    var addFrom = function (txt) {
      var o, n = 0;
      try { o = JSON.parse(txt); } catch (e) { status.textContent = 'That file is not a Vektur Sonic preset.'; status.className = 'status err'; return; }
      var put = function (d, nm) { if (!d || !d.params || !Array.isArray(d.layers)) return; nm = String(nm || d.name || 'Imported').slice(0, 40); var ex = S.user.filter(function (u) { return u.name === nm; })[0]; if (ex) ex.data = d; else S.user.push({ name: nm, data: d }); n++; };
      if (o && o.format === 'vectasonic-bank' && Array.isArray(o.presets)) o.presets.forEach(function (u) { put(u.data, u.name); }); else put(o);
      if (!n) { status.textContent = 'That file is not a Vektur Sonic preset.'; status.className = 'status err'; return; }
      save(); openPresets('Added ' + n + ' preset' + (n > 1 ? 's' : '') + ' to My presets.');
    };
    var file = h('input', { type: 'file', id: 'presetFile', accept: '.json,.vectasonic,application/json', class: 'vh' });
    file.addEventListener('change', function () { var f = file.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { addFrom(String(rd.result)); }; rd.readAsText(f); });
    var reset = btn('Reset everything', function () { if (reset.textContent !== 'Tap again to reset') { reset.textContent = 'Tap again to reset'; return; } var u = S.user; S = defaults(); S.user = u; if (started) pushAll(); save(); m.hidden = true; refreshAll(); });
    var fd = finder('presets', 'presetFind', 'Find a preset', function () { return [].slice.call(m.querySelectorAll('.fgroup')); });
    rc(m, h('div', { class: 'sheet wide' },
      h('div', { class: 'ph' }, h('b', { class: 'big', text: 'PRESETS' }), h('span', { class: 'mono dim', text: S.preset ? 'loaded: ' + S.preset : '' }), h('span', { class: 'grow' }), btn('Close', function () { m.hidden = true; })),
      h('div', { class: 'cols' },
        h('div', { class: 'col' }, h('b', { class: 'big', text: BANK_NAME }), fd.input, fd.none, bankGroups().map(function (g) { return h('div', { class: 'col fgroup' }, sec(g), BANK.filter(function (pr) { return pr.group === g; }).map(function (pr) { return row(pr); }), g === 'Start' ? note('Init puts every setting back to its starting value, empties cached shapes, text and thumbnails, and restarts the sound engine. Your saved presets and MIDI map are kept.') : null); })),
        h('div', { class: 'col' }, sec('My presets'),
          h('div', { class: 'trio' }, name, btn('Save', function () {
            var n = name.value.trim(); if (!n) { status.textContent = 'Type a name first.'; status.className = 'status err'; return; }
            var d = snapshot(n), ex = S.user.filter(function (u) { return u.name === n; })[0];
            if (ex) ex.data = d; else S.user.push({ name: n, data: d });
            S.preset = n; save(); openPresets('Saved "' + n + '" with all settings and animation.');
          })),
          S.user.length ? h('div', { class: 'fgroup' }, S.user.map(function (pr, i) { return row(pr, i); })) : note('Nothing saved yet. Name the current sound and press Save.'),
          sec('Share'),
          note('Presets travel as files. Send one to anyone with Vektur Sonic by AirDrop, Messages or Mail, or keep it in Files; they add it with Add from file.'),
          h('div', { class: 'trio wrap' },
            btn('Share current sound', function () { var n = S.preset || name.value.trim() || 'Untitled'; shareFile(fileName(n), JSON.stringify(snapshot(n)), say); }, 'grow'),
            btn('Share my bank', function () { if (!S.user.length) { say('Save a preset first: the bank is your saved presets.'); return; } shareFile(fileName('My Vektur Sonic presets'), JSON.stringify({ format: 'vectasonic-bank', name: 'My presets', presets: S.user }), say); }, 'grow'),
            h('label', { class: 'btnlike grow', for: 'presetFile' }, 'Add from file', file)),
          status, h('div', { class: 'trio' }, reset)))));
    m.hidden = false; fd.run();
  }
  /* the bank's groups, in the order they first appear, with Start first: a new group shows up without being listed here */
  function bankGroups() { var g = []; BANK.forEach(function (pr) { if (g.indexOf(pr.group) < 0) g.push(pr.group); }); g.sort(function (a, b) { return (b === 'Start') - (a === 'Start'); }); return g; }

  /* ---------- script library ---------- */
  function applyScript(it) {
    var gen = /\b(point|gen)\s*\(/.test(it.code);
    (it.all ? [0, 1, 2, 3] : [S.sel]).forEach(function (l) {
      var L = S.layers[l], b = LB(l);
      L.script = it.code; L.sliders = []; L.status = 'starting…'; L.kind = '';
      if (gen) { L.shape = 'Script'; L.mod = false; setParam(b + 7, 0); setParam(b + 8, 0); }
      else { L.mod = true; if (L.shape === 'Script' || L.shape === 'Audio input') { L.shape = it.obj || 'Star'; if (L.shape === 'Text') setParam(b + 3, 2048); } }
      if (it.all) { setParam(b + 16, 0); setParam(b, 0.7); }
      sendSource(l);
    });
    if (it.all) S.view = 'stack';
    S.ui.code = true; $('#modal').hidden = true; save(); refreshAll();
  }
  /* target = { l, pin, after, fresh } when choosing the script for a timeline pin; otherwise the library applies to the selected layer */
  function openScripts(target) {
    var m = $('#modal'), n = 0, tg = target && target.pin ? target : null, st = target && target.stack ? target : null;
    var stackAdd = function (it) { var SL = S.layers[st.l]; SL.stack.push({ name: it.name, code: it.code, vals: {} }); sendStack(st.l); S.ui.code = true; m.hidden = true; save(); refreshAll(); };
    ScriptLib.forEach(function (c) { n += c.items.length; });
    var done = function () { m.hidden = true; resetPins(); save(); pinPrev.key = ''; var sp = S.layers[PIN.l] && S.layers[PIN.l].pins[PIN.i]; if (sp) pinPreview(PIN.l, sp); else pinPreviewEnd(); buildTimeline(); if (tg.after) tg.after(); };
    var choose = function (name, code) { tg.pin.name = name; tg.pin.code = code; tg.pin.vals = {}; tg.fresh = false; var P3 = S.layers[tg.l].pins; PIN.l = tg.l; PIN.i = P3.indexOf(tg.pin); done(); };
    var drop = function () { var P2 = S.layers[tg.l].pins, k = P2.indexOf(tg.pin); if (k >= 0) P2.splice(k, 1); PIN.l = -1; PIN.i = -1; done(); };
    var fd = finder('scripts', 'scriptFind', 'Find a script', function () { return [].slice.call(m.querySelectorAll('section.fgroup')); });
    rc(m, h('div', { class: 'sheet wide' },
      h('div', { class: 'ph' }, h('b', { class: 'big', text: tg ? 'CHOOSE THE SCRIPT FOR THIS PIN' : st ? 'ADD A SCRIPT TO THE STACK' : 'SCRIPT LIBRARY' }),
        h('span', { class: 'mono dim', text: tg ? 'Layer ' + (tg.l + 1) + ' · bar ' + (Math.floor(tg.pin.t / 4) + 1) + '.' + (Math.floor(tg.pin.t % 4) + 1) + ' · now: ' + tg.pin.name : st ? 'Layer ' + (st.l + 1) + ' · stacked on top of the layer\'s script' : n + ' scripts · applies to Layer ' + (S.sel + 1) }), h('span', { class: 'grow' }),
        btn(tg ? 'Cancel' : 'Close', function () { if (tg && tg.fresh) drop(); else m.hidden = true; })),
      tg ? h('div', { class: 'trio wrap' },
        btn('Script off from here', function () { choose('Script off', ''); }, 'grow'),
        btn('This layer\'s own script', function () { choose('Layer script', S.layers[tg.l].script); }, 'grow'),
        tg.fresh ? null : btn('Delete this pin', drop, 'grow danger'))
        : st ? note('The script you choose is added on top of this layer\'s script. Scripts tagged OBJECT stack best: each one changes the result of the one before. Only the first SHAPE script in a stack draws.') : note('Scripts tagged OBJECT change whatever the layer is showing, including text. Scripts tagged SHAPE draw their own picture. ALL LAYERS scripts load onto all four layers at once. Every script opens in the code window so you can edit it.'),
      tg ? note('From this pin onward the layer runs the script you choose, until the next pin. Each pin has its own sliders: select the pin to adjust them.') : null,
      fd.input, fd.none,
      ScriptLib.map(function (c) {
        return h('section', { class: 'fgroup' }, sec(c.cat), c.items.map(function (it) {
          var gen = /\b(point|gen)\s*\(/.test(it.code);
          return h('div', { class: 'srow', 'data-find': (it.name + ' ' + c.cat + ' ' + it.desc + ' ' + (gen ? 'shape' : 'object')).toLowerCase() }, btn(it.name, function () { if (tg) choose(it.name, it.code); else if (st) stackAdd(it); else applyScript(it); }, 'src' + (tg && tg.pin.name === it.name ? ' on' : '')),
            h('div', { class: 'sdesc' }, h('small', { class: 'tag ' + (gen ? 'mesh' : 'procedural'), text: gen ? 'Shape' : 'Object' }), it.all ? h('small', { class: 'tag', text: 'All layers' }) : null, h('span', { text: it.desc })));
        }));
      })));
    m.hidden = false; fd.run();
  }

  /* ---------- script pins on the timeline and piano roll ---------- */
  var PIN = { l: -1, i: -1, tap: 0, key: '' };
  /* ---------- effects pins: from the pin's time on, the layer uses the 8 effect slots stored in the pin ---------- */
  var FXP = { l: -1, pin: null, tap: 0, edit: null };
  function addFxPin(l, t) {
    var L = S.layers[l]; if (!L.fxpins) L.fxpins = [];
    while (L.fxpins.some(function (q) { return q.t === t; }) && t < BEATS - 4) t += 4;
    var pin = { t: t, fx: fxNow(l) };
    L.fxpins.push(pin); L.fxpins.sort(function (a, b) { return a.t - b.t; });
    FXP.l = l; FXP.pin = pin; save(); startFxEdit(l, pin);
  }
  /* editing a pin: the layer shows the pin's effects in the Effects tab; Done stores them in the pin and gives the layer
     its own effects back (they are kept aside in L.fxBase meanwhile) */
  function startFxEdit(l, pin) {
    if (FXP.edit) finishFxEdit(true);
    var L = S.layers[l], b = LB(l); L.fxBase = fxNow(l);
    FXO.forEach(function (o, j) { setParam(b + o, pin.fx[j]); });
    FXP.l = l; FXP.pin = pin; FXP.edit = pin;
    if (S.sel !== l) S.sel = l;
    S.tab = 'fx'; S.ui.controls = true; save(); refreshAll();
  }
  function finishFxEdit(keep) {
    var pin = FXP.edit; if (!pin) return; var l = FXP.l, L = S.layers[l], b = LB(l);
    if (keep) pin.fx = fxNow(l);
    if (L.fxBase) { FXO.forEach(function (o, j) { setParam(b + o, L.fxBase[j]); }); delete L.fxBase; }
    FXP.edit = null; save(); refreshAll();
  }
  function fxSummary(fx) {
    var on = []; for (var s = 0; s < 8; s++) { var ty = Math.round(fx[s * 7]); if (ty && fx[s * 7 + 1] >= 0.5 && FX[ty]) on.push(FX[ty].name); }
    return on.length ? on.join(', ') : 'No effects';
  }
  function fxPinStrip(l) {
    var L = S.layers[l], hue = gp(LB(l) + 13), strip = h('div', { class: 'pins', role: 'group', 'aria-label': 'Effects pins for layer ' + (l + 1) });
    var tAt = function (e) { var r = strip.getBoundingClientRect(); return clamp(Math.round((e.clientX - r.left) / r.width * BEATS * 4) / 4, 0, BEATS - 0.25); };
    L.fxpins.forEach(function (pin, i) {
      var nm = 'FX ' + (i + 1), b = h('button', { type: 'button', class: 'pin fxpin' + (FXP.pin === pin ? ' sel' : '') + (FXP.edit === pin ? ' editing' : ''), 'aria-label': 'Effects pin ' + (i + 1) + ': ' + fxSummary(pin.fx) + '. Double-tap to edit.' }, nm);
      b.style.left = (pin.t / BEATS * 100) + '%'; b.style.setProperty('--pc', 'hsl(' + hue + ',85%,62%)');
      var moved = false, held = false, x0 = 0, t0 = 0;
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); held = true; moved = false; x0 = e.clientX; t0 = pin.t; try { b.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
      b.addEventListener('pointermove', function (e) { if (!held || (!moved && Math.abs(e.clientX - x0) < 5)) return; var t = clamp(Math.round((t0 + (e.clientX - x0) / strip.getBoundingClientRect().width * BEATS) * 4) / 4, 0, BEATS - 0.25); if (t !== pin.t) { if (pin.e > pin.t) pin.e = Math.min(BEATS, pin.e + t - pin.t); pin.t = t; moved = true; b.style.left = (t / BEATS * 100) + '%'; } });
      b.addEventListener('pointerup', function () {
        if (!held) return; held = false;
        L.fxpins.sort(function (a, c) { return a.t - c.t; });
        var now = Date.now();
        if (!moved && FXP.pin === pin && now - FXP.tap < 450) { FXP.tap = 0; startFxEdit(l, pin); return; }
        FXP.tap = now; FXP.l = l; FXP.pin = pin; if (moved) save(); buildTimeline();
      });
      strip.append(b);
    });
    L.fxpins.forEach(function (q, i) { pinGrip(strip, L.fxpins, i, 'hsl(' + hue + ',85%,62%)', function () { save(); buildTimeline(); }); });
    strip.addEventListener('pointerdown', function (e) { addFxPin(l, tAt(e)); });
    return strip;
  }
  function fxPinPanel() {
    var l = FXP.l, L = S.layers[l], pin = FXP.pin;
    if (!L || !pin || (L.fxpins || []).indexOf(pin) < 0) return null;
    var ed = FXP.edit === pin, i = L.fxpins.indexOf(pin);
    var title = h('b', { text: 'EFFECTS PIN ' + (i + 1) + ' · Layer ' + (l + 1) + ' · bar ' + (Math.floor(pin.t / 4) + 1) + '.' + (Math.floor(pin.t % 4) + 1) });
    title.style.color = 'hsl(' + gp(LB(l) + 13) + ',85%,62%)';
    return h('div', { class: 'pinpanel' },
      h('div', { class: 'trio wrap' }, title, h('span', { class: 'grow' }),
        ed ? btn('Done', function () { finishFxEdit(true); }, 'mini on') : btn('Edit effects', function () { startFxEdit(l, pin); }, 'mini'),
        ed ? btn('Cancel', function () { finishFxEdit(false); }, 'mini') : btn('Use the layer\'s effects now', function () { pin.fx = fxNow(l); save(); buildTimeline(); }, 'mini'),
        ed ? null : btn('Delete pin', function () { L.fxpins.splice(i, 1); FXP.pin = null; save(); buildTimeline(); }, 'mini'),
        ed ? null : btn('Close', function () { FXP.pin = null; buildTimeline(); }, 'mini')),
      note(ed ? 'Editing this pin: the Effects tab now shows its effects, and every change goes into the pin. Press Done to keep them (Cancel to discard); the layer then gets its own effects back.'
        : 'From bar ' + (Math.floor(pin.t / 4) + 1) + '.' + (Math.floor(pin.t % 4) + 1) + (pin.e > pin.t ? ' to bar ' + barPos(pin.e / 4) : '') + ', while the timeline plays, layer ' + (l + 1) + ' uses: ' + fxSummary(pin.fx) + '. ' + (pin.e > pin.t ? 'After that, and before' : 'Before') + ' the first pin it uses its own effects. Drag the grip at the pin\'s end to change how long it lasts. Drag the pin to move it; double-tap it to edit.'));
  }
  function addPin(l, t, after) {
    var L = S.layers[l];
    while (L.pins.some(function (q) { return q.t === t; }) && t < BEATS - 4) t += 4;
    var pin = { t: t, name: 'Script off', code: '' };
    L.pins.push(pin); L.pins.sort(function (a, b) { return a.t - b.t; });
    PIN.l = l; PIN.i = L.pins.indexOf(pin);
    openScripts({ l: l, pin: pin, after: after, fresh: true });
  }
  function pinStrip(l, after) {
    var L = S.layers[l], hue = gp(LB(l) + 13), strip = h('div', { class: 'pins', role: 'group', 'aria-label': 'Script pins for layer ' + (l + 1) });
    var tAt = function (e) { var r = strip.getBoundingClientRect(); return clamp(Math.round((e.clientX - r.left) / r.width * BEATS * 4) / 4, 0, BEATS - 0.25); };
    L.pins.forEach(function (pin, i) {
      var b = h('button', { type: 'button', class: 'pin' + (PIN.l === l && PIN.i === i ? ' sel' : ''), 'aria-label': 'Script pin: ' + pin.name + '. Double-tap to change.' }, pin.name);
      b.style.left = (pin.t / BEATS * 100) + '%'; b.style.setProperty('--pc', 'hsl(' + hue + ',85%,62%)');
      var moved = false, held = false, x0 = 0, t0 = 0;
      b.addEventListener('pointerdown', function (e) { e.stopPropagation(); held = true; moved = false; x0 = e.clientX; t0 = pin.t; try { b.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
      b.addEventListener('pointermove', function (e) { if (!held || (!moved && Math.abs(e.clientX - x0) < 5)) return; var t = clamp(Math.round((t0 + (e.clientX - x0) / strip.getBoundingClientRect().width * BEATS) * 4) / 4, 0, BEATS - 0.25); if (t !== pin.t) { if (pin.e > pin.t) pin.e = Math.min(BEATS, pin.e + t - pin.t); pin.t = t; moved = true; b.style.left = (t / BEATS * 100) + '%'; } });
      b.addEventListener('pointerup', function () {
        if (!held) return; held = false;
        L.pins.sort(function (a, c) { return a.t - c.t; });
        var k = L.pins.indexOf(pin), now = Date.now(), key = l + ':' + k;
        PIN.l = l; PIN.i = k;
        if (!moved && PIN.key === key && now - PIN.tap < 450) { PIN.tap = 0; openScripts({ l: l, pin: pin, after: after }); return; }
        PIN.tap = now; PIN.key = key; resetPins(); if (moved) save(); pinPreview(l, pin); after();
      });
      strip.append(b);
    });
    L.pins.forEach(function (q, i) { pinGrip(strip, L.pins, i, 'hsl(' + hue + ',85%,62%)', function () { resetPins(); save(); after(); }); });
    strip.addEventListener('pointerdown', function (e) { addPin(l, tAt(e), after); });
    return strip;
  }
  /* each pin keeps its own slider settings, stored by slider name */
  function pinSliders(code) {
    var out = [], m, re = /\bslider\s+(\w+)\s*\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*(?:,\s*(-?[\d.]+)\s*)?\)/g;
    while ((m = re.exec(code)) && out.length < 16) out.push({ name: m[1], min: +m[2], max: +m[3], def: m[4] !== undefined ? +m[4] : (+m[2] + +m[3]) / 2 });
    re = /SLIDER_EXT\s*\(\s*(\w+)\s*\)/g;
    while ((m = re.exec(code)) && out.length < 16) out.push({ name: m[1], min: 0, max: 1, def: 0.5 });
    return out;
  }
  function activePin(l) { var act = null; S.layers[l].pins.forEach(function (q) { if (q.t <= TL.beat && (!act || q.t >= act.t)) act = q; }); return act && act.e > act.t && TL.beat >= act.e ? null : act; }
  /* how far a pin reaches: to its own end if it has one, else to the next pin (or the end of the timeline). A grip at the
     end can be dragged to make the pin shorter; dragged all the way to the next pin, the pin lasts until that pin again. */
  function pinEnd(list, i) { var q = list[i], nx = list[i + 1], open = nx ? nx.t : BEATS; return q.e > q.t ? Math.min(q.e, open) : open; }
  function pinGrip(strip, list, i, col, done) {
    var q = list[i], sp = h('div', { class: 'pspan' + (q.e > q.t ? ' set' : '') }), gr = h('button', { type: 'button', class: 'pgrip', 'aria-label': 'Drag to change where this pin ends' }), held = false;
    var place = function (end) { sp.style.left = (q.t / BEATS * 100) + '%'; sp.style.width = ((end - q.t) / BEATS * 100) + '%'; gr.style.left = 'min(' + (end / BEATS * 100) + '%, calc(100% - 12px))'; };
    place(pinEnd(list, i)); sp.style.setProperty('--pc', col); gr.style.setProperty('--pc', col);
    gr.addEventListener('pointerdown', function (e) { e.stopPropagation(); e.preventDefault(); held = true; try { gr.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
    gr.addEventListener('pointermove', function (e) {
      if (!held) return; var r = strip.getBoundingClientRect(), g = S.ui.tlSnap > 0 ? S.ui.tlSnap : 0.25, nx = list[i + 1], max = nx ? nx.t : BEATS;
      var t = clamp(Math.round((e.clientX - r.left) / r.width * BEATS / g) * g, q.t + g, max);
      q.e = t >= max - 1e-9 ? -1 : t; sp.className = 'pspan' + (q.e > q.t ? ' set' : ''); place(t);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { gr.addEventListener(n, function () { if (held) { held = false; done(); } }); });
    strip.insertBefore(sp, strip.firstChild); strip.append(gr);
  }
  /* while the timeline is stopped, the selected pin is previewed on its layer so its sliders can be tuned by eye */
  var pinPrev = { l: -1, key: '' };
  function pinPreview(l, pin) {
    if (TL.playing) { if (activePin(l) === pin) send({ t: 'pinvals', l: l, vals: pin.vals || {} }); return; }
    var key = l + '|' + pin.t + '|' + pin.name + '|' + pin.code.length;
    if (pinPrev.l >= 0 && pinPrev.l !== l) sendSource(pinPrev.l);
    if (pinPrev.key !== key) { send(pin.code ? { t: 'script', l: l, src: pin.code, pin: 1, vals: pin.vals || {} } : { t: 'noscript', l: l }); pinPrev = { l: l, key: key }; }
    else send({ t: 'pinvals', l: l, vals: pin.vals || {} });
  }
  function pinPreviewEnd() { if (pinPrev.l >= 0) { var l = pinPrev.l; pinPrev = { l: -1, key: '' }; sendSource(l); } }
  function pinPanel(after) {
    var L = S.layers[PIN.l], pin = L && L.pins[PIN.i], l = PIN.l;
    if (!pin) return null;
    if (!pin.vals) pin.vals = {};
    var sl = pinSliders(pin.code);
    var title = h('b', { text: 'PIN · ' + pin.name + ' · Layer ' + (l + 1) + ' · bar ' + (Math.floor(pin.t / 4) + 1) + '.' + (Math.floor(pin.t % 4) + 1) });
    title.style.color = 'hsl(' + gp(LB(l) + 13) + ',85%,62%)';
    return h('div', { class: 'pinpanel' },
      h('div', { class: 'trio wrap' }, title, h('span', { class: 'grow' }),
        btn('Change script', function () { openScripts({ l: l, pin: pin, after: after }); }, 'mini'),
        sl.length ? btn('Slider defaults', function () { pin.vals = {}; pinPreview(l, pin); save(); after(); }, 'mini') : null,
        btn('Delete pin', function () { L.pins.splice(PIN.i, 1); PIN.l = -1; PIN.i = -1; pinPreviewEnd(); resetPins(); save(); buildTimeline(); after(); }, 'mini danger'),
        btn('Done', function () { PIN.l = -1; PIN.i = -1; pinPreviewEnd(); after(); }, 'mini')),
      sl.length ? h('div', { class: 'pgrid' }, sl.map(function (s, k) {
        return valSlider(s, pin.vals, 'pinsl' + k, function () { pinPreview(l, pin); save(); });
      })) : note(pin.code ? 'This script has no sliders.' : 'This pin switches the layer\'s script off.'),
      TL.playing ? null : note('Previewing this pin on the layer while the timeline is stopped. Press Done to return to the layer\'s own script.'));
  }

  /* ---------- user guide and About ---------- */
  var GUIDE = [
    ['Start', ['Press Start, then keep the volume low at first. The left channel draws X and the right channel draws Y, so what you hear is what you see.', 'Sound mutes the speakers without stopping the picture. Master volume changes loudness and picture size together.']],
    ['Layers and views', ['There are four layers. L1 to L4 in the top bar choose the layer you are editing.', 'Quad shows all four scopes. Stack overlays them. Solo shows the chosen layer. Master shows the summed signal, which is what a hardware scope connected to the output would draw.', 'M mutes a layer in the mix but keeps its scope running. S solos it.']],
    ['Objects', ['Open the Layer tab and press the source button to open the library. Every 3D object comes as Procedural (curves) and Mesh (vertices and faces). Use the filter at the top to see one kind.', 'Import SVG, OBJ and G-code files from the library. Points sets how finely the object is traced: raise it for detailed meshes.']],
    ['Text', ['Choose Text object in the library, then type a sentence in the Layer tab. Pick a font and add 3D depth for title screens.', 'Vector fonts are single-stroke and trace cleanly. Orbitron, Audiowide, Michroma, Syncopate and Oxanium are outline fonts.']],
    ['Audio input', ['Choose Audio input in the library to let a layer draw an incoming signal. The left input drives X and the right input drives Y. A mono source drives both. Use Swap to exchange them and Input gain to size the picture.', 'Vektur Sonic asks for permission to use the microphone the first time. Use headphones to avoid feedback.']],
    ['Double-tap to zero', ['Double-tap (or double-click) any slider or coordinate box to send it to zero. Double-tap it again while it sits at zero to bring back its starting value.', 'Zero means the neutral point of that control: 0 for positions, angles and amounts, the centre for two-way controls such as Spin speed, and the lowest value for controls that cannot reach zero, such as Frequency. Scale at zero makes the object vanish; double-tap again to restore it.', 'This works on the Layer, Effects, Colour, Mod and Global sliders, the Translate, Rotate and Scale boxes, script sliders, pin sliders, stacked-script sliders and text depth. The full-screen Opacity slider is left out on purpose so the panels cannot vanish by accident.', 'Reset to default is still in the long-press menu.']],
    ['Envelope', ['Each layer has Attack, Decay, Sustain and Release in the Layer tab. They shape the layer every time a note starts.', 'Attack is the time to rise to full level. Decay is the time to fall to the Sustain level. Sustain is the level held while the note lasts. Release is the time to fade after the note ends.', 'Piano-roll notes trigger the envelope of their own layer. The keyboard (on-screen keys, a hardware keyboard or MIDI notes) triggers the envelope of every layer that has no notes of its own when Global > Sound only while a key is held is on. With that switch off, a layer without notes sounds all the time and rests at its Sustain level; a key press still restarts the attack.', 'All four envelope controls can be automated in the timeline and mapped to MIDI.']],
    ['Layers on and off', ['Every layer has an On switch beside Mute and Solo, on its scope tile and in the Layer tab. Off stops the layer completely: no sound, no trace and no script work. Any combination of the four layers can be on.', 'Mute is different: a muted layer keeps drawing on its own scope but is left out of the sound. On can be automated in the timeline.', 'The Init preset starts with only layer 1 on.']],
    ['Effects', ['Each layer has eight slots. Choose an effect per slot and switch it on or off. Loading the same effect twice uses the later slot, except Spin, which adds up.', 'Auto speed: every effect has an Auto speed slider, which starts at Off. Turn it up and the effect moves by itself: its main settings travel smoothly from zero to the values you set and back again, faster as Auto speed rises. The values you set are the furthest the effect goes.', 'Stretch pulls the object apart along X, Y or Z. The middle gives way first and the ends follow, so a spiral ball opens at its waist before its poles move. Amount is how far the pull has gone, Elasticity is how much the middle leads the ends (0% stretches evenly), and Length is how long the object gets when fully stretched. Turn up Auto speed to make it pull apart and spring back by itself.', 'Four more effects: Ball wraps the flat picture over a dome, like a fisheye lens with a set radius. Grid draws the picture in every cell of a grid, from 2 x 2 to 5 x 5. Flower swells and pinches the outline in petals round the centre, and can turn. Shear leans the picture sideways or upward.', 'Jump makes the object leap between two places. It shows at its own position, vanishes, shows at the second position, vanishes, and repeats. Distance sets how far the second place is, and Axis chooses X, Y or Z. Visible for and Hidden for are locked to the tempo: 1/32, 1/16, 1/8, 1/4 or 1/2 of a bar, 1 bar, or 2, 4, 8, 16 or 32 bars. Set Hidden for to No gap to jump without disappearing.']],
    ['Effects pins', ['An effects pin switches a layer to a different set of effects at an exact moment, as a script pin switches its script. Press + Effects pin on a layer in the timeline (or tap its Effects row). The Effects tab opens with the pin\'s effects: set up all eight slots as you like and press Done. The layer then gets its own effects back, and the pin keeps what you set.', 'While the timeline plays, from each pin onward the layer uses that pin\'s effects; before the first pin it uses its own. Drag a pin to move it, tap it to see what it holds, double-tap it to edit it. Use the layer\'s effects now copies the layer\'s current effects into the pin.', 'An effect setting that also has its own automation lane follows the lane, not the pins.', 'Pin lengths: every script pin and effects pin shows how far it reaches, with a grip at its end. Drag the grip to make the pin shorter: after its end the layer goes back to its own script or effects until the next pin. Drag it all the way to the next pin to make it last until that pin again. Moving a pin keeps its length.']],
    ['Piano roll editing', ['Draw: tap to add a note, drag to set its length. Select: drag a box over empty space to select every note it touches (Shift or Cmd adds to the selection; in Draw, hold Shift to draw a box).', 'Drag a selected note to move the whole selection, along the bars and up and down the keys. Drag a note\'s right edge (or just past its end) to stretch or shorten it, and every selected note with it; drag the left edge of a longer note to move its start.', 'Duplicate places a copy of the selection straight after it; Delete removes it (or double-tap a note). On a keyboard: Delete, Cmd+D to duplicate, Cmd+A to select all, Cmd+Z to undo.', 'With a mouse, the pointer shows what a press will do: a move cursor over a note, a resize cursor and handles at its edges.']],
    ['Musical frequencies', ['Notes, beside a layer\'s Frequency slider, snaps the frequency to the notes of the western scale (equal temperament, A = 440 Hz) and shows the note, for example A2 · 110 Hz. Each layer has its own Notes switch.']],
    ['Copies keep the level', ['Duplicate, Grid, Zoom, Spin zoom and Fly-through draw several smaller copies of a shape. Global > Output > Copies: Keep the level (the default) lets the picture show the copies while the sound stays one shape at full level, so adding copies does not make it quieter. Sound as drawn plays the copies as drawn, smaller and quieter.']],
    ['Undo and redo', ['Undo and Redo are at the top, left of Code (Cmd+Z and Shift+Cmd+Z on a keyboard). They step back and forward through your changes to the work: layers and shapes, effects, scripts, notes, lanes, pins, modulation and settings. A drag or a run of quick changes counts as one step. Up to 60 steps are kept while the app is open.', 'They leave the view, the open panels, the selected layer and your saved presets as they are. Text you are typing in the code editor has its own undo.']],
    ['Timeline drawing tools', ['The tools sit on the right, just above the bar numbers. Pen: draw freely; when you let go, it keeps only the points the shape needs (it stays within about 1% of your line) and joins them with smooth curves, so the movement is fluid and the points are few enough to edit. Points: tap a lane to add a point, drag a point to move it, double-tap a point to delete it; the selected point\'s curve to the next one (Ease, Linear, Hold or Curve) is chosen in the bar at the top. Curve: as Points, but each new point is a curve with two handles (shown when the point is selected): drag them to bend the curve exactly. Line: drag from where a straight line starts to where it ends. Square, Ramp and Triangle: drag across bars to draw that pattern, one step per Snap length, between the height where you started and the height where you let go. Rubber: swipe over points to remove just the ones you touch.', 'Snap places everything on 1 bar, 1/2, 1/4, 1/8, 1/16 or 1/32 bar steps (Off still uses 1/64 bar).', 'Zoom and scroll: the corner left of the bar numbers has − and + (zoom out and in, down to two bars at the closest), ◀ and ▶ (scroll back and on), and Bars: type the first and last bar you want (for example 87 to 89) and press Show, and those bars fill the view. All bars shows the whole timeline again. The bar numbers stay at the top while you scroll down through the lanes.', 'Loops: drag across the bar numbers. Next to the Loop button, choose Loop in bars, 1/2 bars or 1/4 bars to set the loop in those steps, for loops as short as a quarter of a bar.', 'Full screen (top right of the timeline) adds Track height, to make every lane taller for precise editing, and Shape, which shows the scope through the timeline while you edit; Cover sets how much the timeline covers it.']],
    ['Automation', ['Long-press or right-click any control to add a timeline lane, learn a MIDI knob, type a value or reset.', 'Tempo lane: press + Tempo lane in the timeline to draw the tempo over time. Playback, notes, pins, tempo-synced effects and scripts all speed up and slow down with it. This is for use on its own; inside a host such as AUM or GarageBand the host sets the tempo.', 'In the timeline, Draw lets you drag across a lane to draw its curve. Edit lets you tap to add keyframes, drag them, and choose Ease, Linear or Hold.', 'Each layer has its own colour block. Effect lanes take the colour of their effect. Full screen opens the whole timeline; use + Add lane on any layer.']],
    ['Piano roll', ['Every layer has its own piano roll: open it from the layer\'s colour block in the timeline or from the Layer tab. Double-tap a note to delete it. Draw adds notes on the grid and drags them longer. Select moves notes and resizes them from their right edge. Erase removes them. Scroll lets you pan on a touch screen.', 'Notes play when the timeline plays. A layer with notes sounds only during them and follows their pitch (with Keytrack on). Each layer plays one note at a time.']],
    ['Script pins', ["A script pin changes what a layer does at an exact moment. From the pin onward the layer runs the pinned script, until the next pin on that layer. For example: Typewriter at bar 1, Trail blur at bar 5, Disintegrate and reform at bar 9. Each layer has its own row of pins.", "Add a pin: press + Script pin on a layer's colour block in the timeline, or tap an empty spot on the pin strip (the Scripts row in the timeline, or the strip above the notes in the piano roll). Then choose a script from the list. You can also choose to switch the script off from that point.", "Move a pin: drag it along the strip. It snaps to the grid.", "Swap a pin's script: double-tap the pin, or select it and press Change script. Swapping resets that pin's sliders to the new script's starting values.", "Delete a pin: select it and press Delete pin.", "Pin sliders: tap a pin once to select it. A panel opens at the bottom with the sliders that script declares. Every pin keeps its own slider settings, so the same script pinned twice can look different each time. Slider defaults puts them back to the script's starting values. Done closes the panel.", "Preview: while the timeline is stopped, the selected pin runs on its layer so you can tune it by eye. Press Done to return the layer to its own script. While the timeline is playing, slider changes are heard and seen straight away if that pin is the one playing.", "Before the first pin, the layer runs its own script from the code window. The sliders in the code window and Mod tab belong to that script only and do not change pinned scripts.", "Pins follow the section looper, and are saved with the preset together with their slider settings. Clear layer removes a layer's pins.", "Good to know: the switch between pins is instant, with no crossfade. Pin sliders hold one value per pin and cannot be automated with timeline lanes. Pins are placed on the grid, in the same way as notes."]],
    ['Script stack', ['A layer can run several scripts at once. Open Code and look under the code for Script stack. + Add from library puts a library script on top of the layer\'s own script; + Add the code above stacks a copy of what is in the code window. Up to eight scripts can be stacked.', 'Parallel: all the scripts run together. Each one changes the result of the one before, so Wave text plus Trail blur plus Sidechain duck all act on the same object at once. Their fades multiply.', 'Sequence: the scripts take turns, in order, starting with the layer\'s own script. Each plays for the time you choose (from 1/8 bar to 4 bars), in step with the tempo and the timeline.', 'Every stacked script has its own sliders, shown under its name. Up changes the order and Remove takes a script out. Only the first script that draws its own shape is drawn; scripts tagged OBJECT stack best.', 'A script pin replaces the layer\'s own script only; the stack keeps running on top. The stack is saved with the preset.']],
    ['Sidechain', ['Sidechain lets one layer react to another. In the script library, the Sidechain group has Duck, Pump, Swell, Gate, Shake and Twist. Apply one to the layer that should react (or add it to that layer\'s stack) and set its source slider to the layer it should follow, 1 to 4.', 'The source is that layer\'s envelope, so give the source layer notes in its piano roll: a kick pattern on layer 1 will pump layer 2 on every hit. The source layer\'s Attack and Release set how sharp the pumping is. A muted layer still works as a source, so it can be a silent trigger.', 'In your own scripts, level(n) returns the envelope level of layer n, from 0 to 1.']],
    ['Timeline length and zoom', ['The timeline can be 16, 32, 64, 96 or 128 bars long: choose the length in the timeline bar. The length is saved with the preset.', 'Zoom with the − and + buttons; Fit shows the whole timeline at once. When zoomed in, swipe or scroll sideways to move along the timeline. The layer names stay in place while you scroll, and the view follows the playhead during playback.', 'Making the timeline shorter hides anything placed after the new end without deleting it; make it longer again and it comes back. The piano roll follows the same length and has its own zoom buttons.']],
    ['Looping a section', ['Drag across the bar numbers, in the timeline or the piano roll, to loop any section from one bar up. The Loop button turns it off and on. Everything outside the loop is dimmed in every automation lane and in the piano roll, and notes and automation both follow the loop.']],
    ['Live code', ['Choose Live code script in the library and open Code. Define vec2 point(float t) and return one point of the shape for t from 0 to TAU.', 'Declare sliders with slider name(min, max, start); they appear under the code and in the Mod tab. Errors show the line number while the last good version keeps running.', 'A script can read other objects: shape(0, t) is the layer\'s own object and shape(1, t) to shape(4, t) are the shapes added to the layer, each at phase t from 0 to 1. shapegap(k, t) is 1 where that outline jumps (set pen = 0 there), shapes() counts the added shapes, and layerpos() gives the layer\'s Translate X, Y and Z.']],
    ['Vektur Vortex input', ['Vektur Sonic can draw the sound of Vektur Vortex: its left channel moves the beam across (X) and its right channel moves it up and down (Y). The setting is Global > Input from Vektur Vortex: Off, Auto (the default), Always on or XY shape (with depth), and the layer that draws it. In Auto the layer shows the incoming sound whenever there is any, and goes back to its own object when it stops, except while Audio react or a layer\'s React to sound is on, or You hear is set to Microphone or Both: then the sound only moves (or plays alongside) your shapes. Choose Always on to draw it anyway. Input gain and Swap left and right are there too. The same setting works for any sound coming into Vektur Sonic FX in a host, not only Vortex.', 'In a host such as AUM: load Vektur Vortex, then Vektur Sonic FX as an effect after it in the same chain. (Vektur Sonic, without FX, is the instrument version, which has no audio input.) In Vortex, open the Scope and tap SEND TO VEKTUR SONIC so the two channels are kept apart.', 'Both apps on their own: open them side by side (Split View or Stage Manager). The two apps link by themselves, so nothing else is needed.', 'A mono sound puts the same signal on both channels, which on its own would draw only a diagonal line. In Auto and Always on, Vektur Sonic notices this and draws Y from the same sound a quarter cycle later (timed to the drawing layer\'s Frequency), so a pure tone draws a circle and real sounds draw loops. Stereo sounds are drawn as they are.', 'XY shape (with depth) draws the input purely as a scope picture, as on an oscilloscope: left is X, right is Y, always on, with no help for mono sound. Z depth (shown under the setting) lifts the picture into depth by the sum of left and right, so rotating the layer, or a Spin effect, shows it in 3D. Use it for sound made as oscilloscope art.', 'To keep your own shapes and have them move with the sound instead, set Input to Off and use Audio react.']],
    ['Audio react', ['The quickest way: in the Layer tab, under the shape, React to sound. Choose what it Listens to (Whole level, Low (bass), Mid or High (treble)), what the Shape does (Grows, Spins, Bounces, Shakes or Brightens) and how much. Each layer has its own. In the app this opens the microphone the first time (iOS asks for permission); it does not replace any layer with the microphone signal.', 'You hear (always in the Layer tab, under React to sound): Shape (the sound of your shapes, as always), Microphone (only the microphone, or in Vektur Sonic FX the incoming audio) or Both at once. To balance them, use Shape level and Mic level (up to 400%): they change only what you hear, so your shapes keep their size on the scope. The layer Level slider changes both sound and size. The scope keeps drawing your shapes whichever you choose. Use headphones when you hear the microphone, or it can pick itself up through the speaker and howl.', 'Global > Audio react makes the layers move with the input: the sound coming into Vektur Sonic FX in a host, or the microphone or Vektur Vortex in the app. It splits the sound into three bands: Low (up to the Low to setting, 200 Hz at first), High (from the High from setting, 2500 Hz at first) and Mid in between, and also follows the Level of the whole sound. Sensitivity sets how strongly everything reacts. Glide smooths every movement so it eases in and out instead of jumping (0.15 s at first; raise it for slower, floating motion). Release sets how quickly the bands fall back after each hit.', 'Pulse makes one layer, or all of them, swell in size with the Level or with one band. Amount sets how far.', 'Six Routes each send a band (or the Level) to one layer and move one thing: Size, Rotate X, Y or Z, Move X, Y or Z, Level, or any setting of that layer\'s eight effects (listed by effect and setting name, for example FX1 Spin · Speed). Amount sets how far, and a negative Amount moves the other way. For example: Low to layer 1 Size for a kick that thumps the shape; High to layer 2 Rotate Z for hi-hats that twist it; Mid to an Explode Distance so the object bursts with the melody.', 'The bands are gentle, so a deep sound also shows a little in Mid. Audio react changes only what you see and hear at that moment: the sliders do not move and your saved settings are never changed. Input can stay on Off, so the layers keep their own shapes and simply react.']],
    ['Colours', ['Global > Colours changes the colour scheme of the panels: Phosphor (green), Amber, Ice and Synthwave. The traces keep the colours set for each layer in the Colour tab. The choice is kept on this device and does not change presets.']],
    ['Function plots', ['The Function plots scripts draw graphs the way a lab scope or a maths film does: axes with arrowheads and a curve. Function plotter writes each curve on with a bright pen and morphs through line, rise, wave, damped wave, decay and peak, on corner or crossed axes. Damped wave plot rings and dies away on every pluck; Resonance peak breathes with the bar; Wave on axes steps through frequencies on the beat; Axes in space turns the whole graph in 3D.']],
    ['Infinite zooms, waves and hidden objects', ['Droste spiral zooms into rings of polygons for ever; Wave tunnel flies wavy rings toward you; Endless ocean rolls rows of waves toward you with nearer waves hiding those behind; Standing waves shows two travelling waves and their sum. Peekaboo hill, Behind bars and Eclipse hide parts of any object behind a hill, bars or a passing disc. Each has presets of the same name or nearby in the Presets window.']],
    ['Layer masks', ['A mask is a shape, such as a circle, that stays drawn and hides whatever another layer draws outside it. Any layer can be a mask, in two ways.', 'As an effect: give the mask layer the Mask effect (effect 26). Masks chooses what it masks: the layer below, layer 1, 2, 3 or 4, or every other layer, and can be changed at any time, automated or moved by an LFO. Keep inside or outside. Hidden parts: Hidden blanks them on this scope; Onto the edge slides them along the mask edge instead, which also hides them on a hardware oscilloscope. Mask itself: Shown draws the mask, Not drawn keeps it working but invisible. The mask\'s shape is whatever that layer draws, with all its effects, so it can move, spin and pulse.', 'As a script: the Layer masks group in the script library has Porthole, Lens over the city and Moon window (the code behind those presets), Circle mask, Iris mask (opens and closes on the beat), Spotlight mask (wanders in time), Window mask (a rounded rectangle) and Object mask (the layer\'s own object).', 'Porthole, Lens over the city and Moon window have four switches, cut_layer1 to cut_layer4: switch on every layer the shape should cut, at any time. Circle mask, Iris mask and Spotlight mask use one target slider instead: 0 the layer below, 1 to 4 that layer, 5 every other layer.', 'Any shape: the form slider in Porthole, Lens over the city, Moon window, Circle mask, Iris mask and Spotlight mask picks the outline: 0 circle, 1 square, 2 diamond, 3 triangle, 4 hexagon, 5 star, 6 heart, or 7 the first shape added to the layer with Add Shapes, so any object from the shape library or one you draw can be the mask. The angle slider turns it. Object mask uses the layer\'s own object, and Window mask a rounded rectangle.', 'In your own scripts, call mask(target, keep outside, onto edge, show) in frame(). Target 0 to 5 works as above; for a set of layers use 8 plus 1 for layer 1, 2 for layer 2, 4 for layer 3 and 8 for layer 4, so mask(11, 0, 0, 1) cuts layers 1 and 2.', 'From the Global tab: Masks has one row per layer. Choose Masked by layer 1 to 4 for the layer that cuts it, or Not masked. One layer can cut several: set Layer 1 and Layer 2 both to Layer 3 and a circle on layer 3 cuts both. Rows can be changed at any time and automated, so the mask can jump from layer to layer.', 'The Layer masks presets show all three: Iris on the beat, Spotlight, Heart window, Keyhole ocean, Porthole, Lens over the city and Moon window. Use the Stack view to see the mask over the layers it masks.']],
    ['Audio track', ['The timeline has an audio track at the top. Load audio brings in a WAV, AIFF, MP3 or M4A file of up to 8 minutes. It plays when the timeline plays: the start of the file is at bar 1 (Offset moves it, in beats) at the project tempo, so when the loop is on, the part of the audio under the loop area loops with it. The waveform is drawn under the bars it plays at.', 'Use: Play along adds it to what you hear (the scope keeps showing the layers); Draw on a layer lets a layer draw it, left channel across and right channel up, like Vektur Vortex input; Both does both. On switches it off and on, and the volume slider sets its level; all of these can be automated.', 'The audio stays on this device and comes back when you open Vektur Sonic again. Presets keep the track settings but not the audio itself, so a shared preset plays without it. Remove takes the audio out.']],
    ['Grid position', ['Grid position (effect 24) puts an invisible chess board of 64 squares over the scope and moves the object from square to square, one move each step. Move every sets the step in time with the tempo, from 1/32 of a bar to 32 bars. Glide is how much of each step the move takes: Jump appears straight on the next square; higher values slide there. Size scales the object, from one square to the whole board.', 'Moves: Typed squares follows the squares you type in the Squares box, the way chess writes them: A4, E7, H1 (letters a to h across, numbers 1 to 8 up; spaces, commas and capitals do not matter). Random squares picks any square each step. Knight moves hops like a chess knight, starting from the first typed square or b1. With no squares typed, Typed squares moves at random.', 'Diagonal slides corner to corner and bounces off the edges of the board. Horizontal (row by row) walks along each row and back along the next; Vertical (column by column) does the same up and down the columns. Vanish and reappear disappears at the end of each step and shows up on a new random square: here Glide sets how much of the step it stays hidden. Around the edge circles the board along its outer squares. These start from the first typed square, or a1.']],
    ['Duplicate', ['Duplicate (effect 1) draws up to 16 copies of the layer. Count sets how many. Layout: Formation places them side by side in rows: 2 side by side, 4 as two over two, 8 as two rows of four, 9 as three rows of three, 16 as four rows of four, and odd counts (3, 5, 7) as triangles. Row, Column and Ring line them up across, down or round a circle. Diagonal (3D) and Nested keep the earlier style: copies stepped into depth, or shrinking inside one another. Spacing sets the size of each copy in its place.', 'Z motion makes each copy zoom toward you and back on its own, in time with the tempo: Random (a new depth for each copy every beat), Wave (a wave runs through the copies once a bar), Ripple from centre, Alternate (neighbours move opposite ways), Breathe together, One by one (each copy comes forward in turn) and Bounce.']],
    ['Explode', ['Explode (effect 28) takes the object apart: every piece of its outline breaks from its neighbours, with no lines left joining them, and flies out, then flies back together. Pattern: Radial (out from the centre), Square (outward in a square front), Random (every piece its own way) or Spiral. Distance sets how far; at 100% the pieces fly off the screen. Cycle is the time for one burst and return, in step with the tempo; Held apart keeps the pieces where Distance puts them. Tumble spins each piece as it flies.']],
    ['Cinematic', ['Cinematic (effect 29) has twelve moves: Off left, back in right; Off right, back in left; Off the top, back in below; Laser etch (a beam from the corner draws the picture on); Code rain (the picture melts into falling columns of dots and forms again); Scanline reveal; Glitch slices; Hyperspace streaks; Iris reveal; Film flicker; Camera shake (a jolt on every beat); and Drop and bounce.', 'Cycle sets how long each move takes, in step with the tempo. Amount sets how strong it is. Hold is the share of each cycle the picture rests, fully formed, before the move starts again.']],
    ['Fractals, attractors, flight and objects', ['New scripts in the library. Fractals, attractors and warps: Fractal generator (recursive Koch-style edges that morph), Attractor (Lorenz, Rossler, Aizawa, Thomas and Halvorsen, solved as the beam draws), Dimensional fold (folds the layer\'s object into 3D), Quantum drift (smooth random wandering that collapses on the beat), Harmonic resonator (stacked harmonics along the outline), Feedback tunnel, Particle emitter and Fractal zoom. Dimensional fold, Quantum drift and Harmonic resonator change the layer\'s own object, so they work on any shape or stacked on a script.', 'Flight and objects: Trench flight (a fast flight down a trench, with fighters and lasers; its Part slider lets three layers draw it in three colours, as the Trench run preset does), Tesseract (the 4D cube turning through the fourth dimension) and Cube unfolding (a cube that opens into a flat cross and folds shut). New shapes: Tesseract under Solids, Wire head under Figures and creatures, and Delta fighter under Vehicles and sci-fi, each also as a mesh.']],
    ['Polar warp', ['Polar warp (effect 30) bends the picture round a centre. Rows to rings turns lines across the screen into rings and lines up the screen into spokes; Rings to rows unrolls round shapes into rows; Tunnel bends it into a deep well. Amount blends from the plain picture to the full warp. Twist winds it into a spiral, and Spin turns it in time with the tempo.']],
    ['Drums and pitch envelope', ['Any layer can be a drum. Every shape has a sound: a circle is a pure low tone, corners and spikes add bright harmonics, and a cloud of random points played slowly sounds as noise. Give the layer a short envelope (Attack near 0, Decay 0.05 to 1.5 s, Sustain 0) and play it with piano-roll notes or the keyboard.', 'Pitch envelope (Layer tab): each note starts Pitch drop semitones above its pitch and glides down to it over Pitch time. A drop of 12 to 36 with a time of 0.02 to 0.1 s is a kick drum\'s thump; a slower time makes a laser or a falling 808. A negative drop makes the pitch rise into the note instead. Kicks and toms are pitched: their notes in the piano roll set their pitch.', 'Pitch bend (Global tab) bends every layer that follows the keyboard, over Bend range semitones (up to 24). A MIDI controller\'s pitch-bend wheel moves it; it can also be automated in the timeline.', 'The Drum shapes group in the script library: Kick bloom, Kick seed, Sub orbit and Thump flower for kicks; Snare burst and Clap shards for snare and clap bodies; Noise cloud for the hiss of a snare, a clap or a hi-hat (play it at 5 to 30 Hz with Follow keyboard off); Rim tick for rim shots and woodblocks; Tom drum for toms.', 'Presets in the Drums group: Pitched kicks, 808 drop, Hard kick, Flower thumps, Snare crack, Tight snare, Rim shots, Clap shards, Tom fill, Laser drops, Rising zaps and Shape drum kit (kick, snare, snare hiss and hats on four layers).']],
    ['Fly-through', ['Fly-through (effect 27) sends copies of any object, mesh or script flying toward you out of the distance, one after another. Each copy tumbles as it comes, grows in out of a dissolve at the back and dissolves again at the front, while new copies appear behind it, so the stream never ends.', 'Speed: copies per beat, toward you above the middle and away below it. Copies: how many are in flight at once (2 to 12). Tumble: turns each copy makes on its way, either direction. Fade at front: how much of the near end the copies dissolve over; None lets them fly past the edges.', 'In code: the Fly-through group in the script library has Fly-through (the same flight for the layer\'s own object, or stacked on your own script), Coil spiral (a spring wound round a curved spine), Coil fly-through (coiled spirals that coil up out of nothing at the back, tumble toward you and dissolve) and Forming spirals (flat spirals that wind themselves up as they come). In your own scripts, set copies in frame() and read copy to place each copy; pen = 0 dissolves a point.', 'Presets: Coil fly-through, Spring stream, Forming spirals, Mesh fly-through and Knights in flight.']],
    ['Spin zoom', ['Spin zoom (effect 25) sends copies of the object flying toward you without end, like Zoom, and turns each one as it comes: Turns is how many turns it makes on the way, Axis chooses X, Y or Z.']],
    ['Loops and depth', ['Every effect slot has Loops: For ever, or 1, 2, 4, 8, 16 or 32 loops. The effect\'s own motion (a spin, a zoom, grid moves, a jump, a ripple, or its Auto speed) runs that many times, then rests where it ended. The count starts again whenever the timeline starts playing, or when you change the effect or its loop setting.', 'Depth options: Wobble has Depth (Z), Shear has Lean Z, Bend has an Axis (X, Y or Z, which domes the object toward you), and Orbit has a Plane, so it can circle into and out of the screen. Their middle setting is the original behaviour, so older presets look the same.']],
    ['Program chain', ['Global > Program chain plays a list of steps, like MIDI program changes on a timer. Each step is a preset (from the bank or your own) or a script for a chosen layer, and lasts 1, 2, 4, 8, 16 or 32 bars before the next one loads. Loop goes back to the first step at the end; Start with Play starts the chain from step 1 whenever the timeline starts.', 'While the timeline plays, the bars are counted on the timeline; otherwise at the tempo. The chain belongs to the app, like the MIDI map, so it stays the same when presets load. A MIDI program change jumps to that step.']],
    ['Keyframes and LFOs', ['Long-press any slider, box or switch to open its keyframe window. Tap the strip to add a keyframe, drag one to move it, double-tap one to delete it. Choose Ease, Linear or Hold for the curve after the selected keyframe, and the snap (1/16, 1/8, a beat or a bar). The keyframes are the same as the control\'s timeline lane and play with the timeline.', 'Under LFO, tap LFO 1 to 4 to let that LFO move the control, and set its amount, shape and tempo-synced length right there; tap it again to stop. Long-press still opens the quick menu with MIDI learn, and Keyframes and LFOs opens the same window.']],
    ['Zoom effect', ['Zoom (effect 23) sends copies of the object flying out of the distance toward you without end. Speed is in objects per beat and follows the tempo; below the middle they fly away instead. Objects sets how many are in flight, Snake winds their path from side to side as they come, and Waves sets how many bends the path has. Try it with Spin after it. The Infinite zoom presets show it.']],
    ['Camera', ['Global > Camera flies a camera round the layers you choose, all together, using the Fly around script. Switch Camera on, then pick the layers with L1 to L4.', 'Height looks down from above or up from below. Distance sets how close the camera flies; closer is more dramatic. Bank tilts the horizon. Axis Y is how much of the loop goes round the layers, Axis X how much goes over the top and underneath; both together make the camera tumble. Speed is in turns per bar and follows the tempo; a negative speed flies the other way.', 'The camera works with objects, scripts and the script stack, and its settings can be automated, moved by LFOs and mapped to MIDI like any other control. Fly around is also in the script library (Camera and planets) to use on a single layer.']],
    ['Added shapes', ['Under Source in the Layer tab, Added shapes holds up to four objects for that layer\'s scripts to use. They are not drawn by themselves.', 'Skyscraper sphere turns its rising blocks into the added shapes: with change at 0 each block picks one at random; from 1 to 8 they swap in time with the tempo, every 1/16, 1/8, 1/4, 1/2, 1, 2, 4 or 8 beats. Impossible spin reads the figure from added shape 1 and its back view from added shape 2.', 'Added shapes are saved in presets.']],
    ['Impossible figures', ['The Impossible triangle and Impossible square objects are exact line drawings of an open 3D model, seen along the one line where its ends appear to meet. Each has a back view: the edges the same model shows from behind.', 'The Impossible spin script turns the figure: it lingers facing you and from behind, where the drawing is exact, and switches to the back view as it passes side-on. Depth 0 keeps the figure closed at every angle; raising it lets the real, open model show through as it turns.']],
    ['Dancing stick man', ['The Dancing stick man script mixes dance moves with its sliders: bounce, arm wave, disco, robot, side step and high kick, and the breaking moves toprock, windmill, headspin and freeze. Several at once make new moves. Tempo sets steps per beat. He always lands on the floor, on his feet, hands or head.', 'Force field and Hide behind have a sync switch: at 1 they follow the tempo (travel in passes per bar, sway in sways per bar). The Force and hide presets combine them on the beat.', 'The Dance floor preset grooves; Breakdance battle automates toprock, windmill, headspin and freeze in turn over eight bars. Press Play to hear and see it.']],
    ['Scripts from other scope tools', ['Vektur Sonic also reads the classic gen() style of script used by other oscilloscope live-coding tools (such as OsciStudio), with its own interpreter written independently. A script that defines vec3 gen(float t), and neither point() nor warp(), is read in that style: t runs from 0 to 1, mod() keeps the sign of its first value, rand(n) gives a whole number, globals().time counts bars, and globals().mouseX and mouseY run from -1 to 1.', 'Controls: SLIDER(name), SLIDER(name, min..max), SLIDER_INT(name, min..max) for whole numbers, TOGGLE(name) for a switch, and SLIDER_EXT(name, "id"). Any of them can be followed by .setRange(min, max) and .setDefaultValue(v); .setLabel, .setVisible and .setColor are accepted and ignored. PHASOR(name) makes an oscillator with its own rate slider: read name.t (0 to 1), name.freq and name.didReset, set name.oneShot, and call name.setFreq(hz), name.setPeriod(seconds), name.setPitch(note) or name.reset().', 'Functions: setup() runs once, update() runs before each redraw. input(t) reads the layer\'s own object, so a gen() script can reshape any object. Also map, scale_lin, scale_to_unit, scale_from_unit, mod1, blend(amount, a, b), tri(t, skew), circle(t), polygon(t, sides, size), triangle, square, rectangle(t, width, height), randf, beatgrid(divider, subdivide, which), min and max with up to nine values, MIN, MAX, CLAMP, ABS, sindg, cosdg, tandg, sinh, cosh, tanh, exp2, log2, log10, cbrt and the constants pi, two_pi, half_pi, PI, TWO_PI, HALF_PI, FOUR_PI, DEG_TO_RAD, RAD_TO_DEG.', 'Vectors: vec3 v(x, y, z), vec3 v = {x, y, z}, return {x, y, z}, v[0], vec3::zero(), vec3::one(), and the methods length, lengthSquared, distance, dot, normalize, getNormalized, cross, getCrossed, scale, limit, rotate and getRotated (degrees, about Z, about an axis, or three angles), rotateRad, interpolate, middle and set. Casts such as (int)x work. A PhaseCut from cut_equal(t, n) or cut_weights(t, a, b, ...) gives idx (which piece), t (how far through it) and N (how many).', 'Not available: ADSR, MIDINOTE, SHAPECALL, WAVEFILE and INPUTCALL declarations, text and path recording classes, your own structs, and arrays. Use the layer envelope, the piano roll and the object library for those jobs. A script that needs them shows an error with the line number. Because the interpreter is Vektur Sonic\'s own, small differences are possible; the script library has a Classic live-code style group with working examples.', 'In the other direction, a Vektur Sonic script that defines gen(float t), declares its controls with SLIDER and avoids pen, fade, dotted, copies and warp should need little or no change to run in other tools that use the same style.']],
    ['Blender', ['The package includes a Blender add-on, blender/vectasonic_export.py. Install it in Blender under Edit > Preferences > Add-ons > Install, then use File > Export > Vektur Sonic line art. It writes the edges of the selected objects, frame by frame, as seen by the camera or in 3D.', 'In Vektur Sonic, open the shape library and choose Import. The animation appears under Imported and plays at its own frame rate; it is saved inside presets that use it. Single frames can also come in as OBJ files.', 'This is file-based. A live link from Blender is not part of this version.']],
    ['iPhone', ['Vektur Sonic runs on iPhone as well as iPad. On a narrow screen the panels stack under the scope: scroll down for the controls, timeline and keys, or use Full screen and the Opacity slider to work over the scope.']],
    ['Script library', ['Find, at the top of the library, matches script names, groups and descriptions, word by word: try camera, dance or sphere. Clear it with the x or Escape.', 'Script library in the code window holds ready-made effects: fades, strobes, motion, text and cinematic moves, mirrors and mandalas, cymatics, particles, physics, sidechain, crop circles, masks and interference, springs and spheres, and infinite shapes.', 'Masks and interference: Scanner reveal sweeps a band of lines that bends around a hidden shape. Force field, Mask window and Mask blinds hide or bend parts of any object. Interference and Moire scripts make patterns from waves and lines that cross.', 'Springs and spheres: Spiral ball is a sphere wound from one spiral that pulls apart into a coil spring, splits in two and can be woven double. Plasma sphere adds waves, twist and spikes. Pull apart, Slice apart and Spherize do the same kind of thing to any object.', 'Glyphs and lattices: Glyph cuts makes hard cuts between eight signs in time with the tempo. Lattice morph is a grid that bows into stars and diamonds, crumples and opens a hole. Fractal border grows square teeth on any polygon, from gears to fractal islands. Vesica eye blinks on the beat and Peanut pinches a ring in two. Polar wrap bends any flat object into a ring, Centre hole punches through it, Crumple crushes its outline in tempo steps and Sparkle scatters bright knots around it. The Glyphs object group and the Signal glyphs presets go with them.', 'Wave fields: Ridgelines draws a stack of wavy lines as a landscape seen from above, hiding each line where a nearer ridge rises in front of it. Its sixteen sliders follow the original closely: lines, two waves (vol, freq, run, shift, bow), fall, a wobble on the line spacing (yvol, yfreq, yphas) and hiders. Mountain ridges and Pulsar ridges use the same hidden-line idea, and Hide behind stacks copies of any object like sheets of card.', 'Figures and journeys: Cycling stick man pedals a bicycle with turning wheels and working knees. Karate stick man throws a punch and a high kick in time with the tempo. City flight flies you along a road between tall blocks that are built without end on both sides. Drive by, Chop, Crawl and Orbit and spin move any object: try them on the Sports car, Axe, Gecko and Satellite.', 'Infinite: shapes with no end that stream past for ever, such as Infinite sine wave, Infinite wave (sine, triangle, square, sawtooth), Infinite lines, grid floor, tunnel, spiral, helix, beads and zoom squares.', 'Object scripts change whatever the layer shows, so they work on text and 3D objects. Shape scripts draw their own picture. All-layers scripts take over all four layers, for example Planetary orbits.', 'Speed and amount: in the Mirrors and mandalas group, the main controls each come with a speed slider and an amount slider. Speed sets how fast the control moves by itself and amount how far it travels, as a percentage of its own value. With either at zero the control stays where you set it. Kaleidoscope has them for segments, reach and spin; Mandala maker for petals, rings, depth and spin; Mirror and Four-way mirror for gap; Echo tunnel for twist; Water reflection for ripple; Spirograph for wheel and pen position.', 'Scripts can set four things: pen = 0 lifts the beam for a point, fade sets the layer level, dotted = 1 draws points as dots, and copies draws the shape several times in one pass.']],
    ['Scope look', ['Analog CRT adds beam dimming, jitter, bloom, retrace lines and a vignette. Persistence, Glow and Thickness fine-tune it.', 'Full screen puts the scope on plain black behind the panels. Opacity fades every panel together, and the panels keep working at any setting. Hide all clears the screen; tap to bring the panels back.']],
    ['Presets', ['Find, at the top of the bank, narrows the list as you type: it matches preset names and their groups, word by word, and also your own presets. Clear it with the x or Escape.', 'Presets holds the DMT CYMATICS bank and your own. Saving stores every setting, script, script stack, envelope, effect, note, pin, text, imported shape and all timeline animation, including the tempo lane.', 'Init, at the top of the list, is the clean starting point. It puts every setting back to its starting value, stops playback, empties cached shapes, text and thumbnails, removes imported shapes from memory and restarts the sound engine. Your saved presets and MIDI map are kept.', 'Presets travel as files. Share on one of your presets, Share current sound or Share my bank opens the share sheet, so you can AirDrop it, send it by Messages or Mail, or save it in Files. Whoever receives it chooses Add from file.']],
    ['LFOs', ['The Mod tab has 8 LFOs. Tap a number to show that LFO; a dot means it is on and moving something. Each one moves parameters back and forth by itself.', 'Shape: Sine, Triangle, Square, Sample & Hold (a new random step each cycle), Smooth random, Ramp Up, Ramp Down, Exponential Up and Down, Noise, Random square, Random triangle and Random saw (a new height every cycle), Random peak (the top moves every cycle), Random ramps, and Manual, which holds the value of the Phase knob so the LFO works as a macro knob. A small picture shows two cycles.', 'Bipolar swings equally above and below the value you set; off, it moves one way, upward. Invert turns the shape upside down.', 'Rate: free from 0.01 to 500 Hz, with Fine (in semitones) and Keytrack, which raises the rate with higher notes. Tempo sync locks the cycle to the tempo instead: 32 bars down to 1/64 notes, with dotted and triplet lengths. Reset on note starts the cycle again on every note. Phase sets where the cycle starts.', 'Gain scales the whole LFO; Random gain gives every cycle a different height. Envelope fades the LFO in and out with the keys: Delay, Attack, Decay, Sustain and Release. High-pass and Low-pass smooth the result (Off at 0).', 'Destinations: choose + Add destination. The list holds the same parameters as the timeline lanes, for the global settings and all four layers. Each source drives up to eight destinations, each with its own amount from -100% to +100% of that control\'s range; a negative amount moves it the other way. Double-tap an amount to set it to 0.', 'Sources add to the value you set (and to any timeline automation) inside the sound engine, so the slider on screen stays where you put it. All their settings are saved with the preset.']],
    ['Envelopes, breakpoints and MIDI sources', ['Under the LFOs in the Mod tab are 6 envelopes, 2 breakpoint envelopes and 9 MIDI sources. Each drives up to eight destinations, in the same way as an LFO.', 'Envelopes: Attack, Decay, Sustain and Release, with a Linear, Log (fast) or Exp (slow) curve. They play with the keys, on screen, from MIDI or from the arpeggiator: every note starts them again, and letting go of the keys releases them.', 'Breakpoints: draw your own shape. Tap the box to add a point (up to 16), drag a point to move it, double-tap a point to remove it. Length is in beats with Tempo sync, otherwise in seconds. Loop repeats the shape; with Loop off it plays once and holds the last point. Reset on note starts it again with every note.', 'MIDI sources turn a MIDI control into a modulation source: Pitch wheel, Mod wheel, Velocity, Channel pressure (aftertouch), Keytracking (the note played, centred on middle C) or any MIDI CC by number. Smooth glides between values, Amp scales the result (negative flips it) and DC adds a fixed offset.']],
    ['MIDI controllers', ['Any knob, fader or pedal that sends MIDI control change (CC) messages can drive any parameter. There are three ways to map one.', 'MIDI learn: long-press or right-click a control, choose MIDI learn, then move the knob.', 'Mod tab > MIDI controllers > Learn: choose the parameter in the list, press Learn, then move the knob.', 'Mod tab > MIDI controllers > Map: type the CC number, choose the parameter and press Map. This works without the hardware connected.', 'Mappings are listed in the Mod tab, where each can be removed. Starter map loads the set below, replacing any mapping that uses the same CC numbers. The MIDI map belongs to the app, not to a preset, so it stays the same when you change presets.', 'MIDI notes play the keyboard on any channel. In a host app such as AUM, MIDI comes from the host; in Vektur Sonic on its own, every connected MIDI device (USB, Bluetooth or network) is heard.', 'Program change: a MIDI program change message picks a step of the Program chain (program 1 = step 1), or, with no chain, a preset from the bank in the order of the Presets window.',
      function () { var o = []; Object.keys(MIDI_DEFAULT).forEach(function (c) { o.push('CC ' + c + ' ' + PARAMS[MIDI_DEFAULT[c]].name); }); return 'Starter map: ' + o.join(' · ') + '.'; },
      function () { return 'Destinations, global: ' + Object.keys(PARAMS).filter(function (a) { return PARAMS[a].layer === undefined; }).map(function (a) { return PARAMS[a].name; }).join(' · ') + '.'; },
      function () { return 'Destinations, on each of the four layers: ' + Object.keys(PARAMS).filter(function (a) { var q = PARAMS[a]; return q.layer === 0 && q.fxslot === undefined && q.script === undefined; }).map(function (a) { return PARAMS[a].name.replace(/^L1 /, ''); }).join(' · ') + '.'; },
      'Destinations, on each of the eight effect slots of each layer: Type · On · P1 · P2 · P3 · P4 · Auto speed. P1 to P4 are the sliders of whichever effect is loaded, top to bottom.',
      'Destinations, script sliders: Script slider 1 to 16 on each layer, in the order the script declares them.',
      'That is 7 global destinations and 97 on each layer, 395 in all.']],
    ['Keys', ['Keys opens an on-screen keyboard. With a hardware keyboard connected, the keys A W S E D F T G Y H U J K play one octave. Layers with Keytrack follow the note.']],
    ['Pitch bend and mod wheel', ['Two wheels sit to the left of the on-screen keyboard. Bend moves the pitch of every layer that follows the keys, over Bend range semitones (Global), and springs back to the middle when you let go. Mod stays where you leave it.', 'A MIDI pitch-bend wheel moves Bend, and MIDI CC 1 (the mod wheel on most keyboards) moves Mod, in the app and in both plug-ins.', 'Neither wheel does anything else on its own: pick Mod wheel or Pitch bend as the source of a Route (Global > Audio react and routes) to make it move an effect setting or a layer\'s rotation or position. Routes from the wheels work with Audio react off.']],
    ['Arpeggiator', ['Global > Arpeggiator plays the keys you hold one at a time, in time with the tempo. While the timeline plays, the notes in the piano rolls count as held keys too: a chord drawn there is played as an arpeggio, and the layers playing those notes follow it. Layers (L1 to L4, lit when on) chooses which layers play the arpeggio; a layer switched off plays held keys and its own piano-roll notes directly, so one layer can arpeggiate while another holds the chord or plays a bass line. The same switch is on each layer\'s page while the arpeggiator is on. It drives every layer that is not playing its own piano roll. Hold keys on screen, on a MIDI keyboard or from the host.', 'Pattern: Up, Down, Up and down, Down and up, Up and down with both ends played twice, Random, As played (the order you pressed them), Converge (outside in), Diverge (inside out), and Low or High note between each.', 'Rate: 1/32 to one bar, including triplets and dotted notes. Octaves: 1 to 4, going up, down or both ways.', 'Gate: how long each note sounds. Swing: delays every second step. Repeats: plays each step 2, 3 or 4 times quickly. Rests: skips steps at random, the same ones on every pass. Steps: restarts the pattern after that many notes (0 plays the whole pattern).', 'Latch: the pattern keeps playing after you let go, until you play a new chord. Retrigger: every note restarts the envelopes; off, only the first of each group of repeats does.']],
    ['Voice: glide, tuning and velocity', ['Global > Voice sets how the keyboard pitch moves and how every layer is tuned.', 'Glide slides the pitch from one note to the next over the time you set. With Glide only legato it only slides when you play a new key while still holding the last one; otherwise it jumps. Legato keeps the envelopes running when you play over a held key, so only the pitch changes.', 'Tune (cents), Octave, Harmonic (whole-number multiples of the frequency, for overtones) and Master rate change the pitch of every layer at once.', 'Velocity: how much softer key presses turn the level down. Curve: Linear, Log (the envelope opens quickly) or Exp (it opens slowly and swells).', 'Pitch from tempo: every layer\'s frequency comes from the tempo times Tempo ×, so the picture stays locked to the beat whatever the tempo.']],
    ['Output: feedback, stereo and clipping', ['Global > Output works on the final X and Y signal, after every layer is mixed.', 'Feedback sends the output back into itself through a High-pass and a Low-pass filter: low settings thicken the line, high settings leave trails and echoes. Stereo: X left and Y right (normal), Swapped, Mono, Mid and side, X only or Y only. Rotate turns the whole picture.', 'Clip level limits the signal; Soft clipping rounds the edge instead of cutting it flat. DC offset X and Y move the picture. Smoothing softens sharp corners and harsh highs. Gain sets the final level.', 'Far side dim draws the far side of 3D shapes dimmer on the scope, so depth reads at a glance. It changes the picture only, not the sound. Dim low-pass smooths the dimming; Dim high-pass dims only where the depth is changing quickly (Off at its end).', 'Oversampling (Off, 2× or 4×) draws each shape at 2 or 4 points per sample and filters the result back down, which removes much of the harsh, out-of-tune aliasing that sharp corners and jumps make at high pitches. It costs 2 or 4 times the drawing work.']],
    ['Spiral engine and Radar engine', ['Two scripts in Code > Library (Fractals, attractors and warps), each with a preset under Presets > Spirals. Scripts can now have up to 24 sliders.', 'Spiral engine: density (with Snap to whole turns), size, sharpness and its curve, morph between rings, a log spiral and a flower, 3D tilts and depth. Phase, Morph, the tilts, Rotate and the start point each have their own spin speed. Bounce draws out and back in. Size pulse swells it in time with the beat.', 'Radar engine: spokes, laps and direction, flat disc or cylinder, sharpness, bend, inner and outer length and depth, protrude (with an extra up-and-down amount), and Ratio, which bunches the drawing toward the centre or the rim. Return chooses how the beam gets back to the centre. Ring cut lifts the pen between spokes, Phase invert draws every other spoke inward, Spiral layout turns the fan into a spiral, and Tunnel invert turns the depth inside out.']]
  ];
  /* ---------- guided tour: a walk round the screen for a first-time user ----------
     The screen dims except for the part being explained, which stays live, so each step can be tried at once.
     Shown once on first open (S.ui.toured), and again from the user guide or Global. */
  function topBtn(label) { return function () { return [].slice.call(document.querySelectorAll('header button, #top button, .top button')).filter(function (b) { return b.textContent.trim() === label; })[0] || null; }; }
  var TOUR = [
    { t: 'Welcome to Vektur Sonic', b: 'Vektur Sonic draws with sound: everything on the scope is exactly what you hear. This short tour shows you round. Each highlighted part stays live, so try it as you go. Skip whenever you like; the tour is in the User guide to replay.' },
    { el: function () { return $('#scope'); }, t: 'The scope', b: 'Four layers draw here. Each layer\'s left channel moves the beam across and its right channel moves it up and down. A circle sounds pure, a square buzzes, and a turning 3D object sounds like it moves.' },
    { el: function () { return document.querySelector('[aria-label="Scope view"]'); }, t: 'Views', b: 'Quad shows the four layers side by side, Stack draws them together, Solo shows only the layer you are editing, and Master shows the mixed output.' },
    { el: function () { return document.querySelector('[aria-label="Layer to edit"]'); }, t: 'Pick a layer', b: 'L1 to L4 choose which layer the Controls panel edits. Each layer has its own object, sound, effects and colour.' },
    { el: topBtn('Presets'), alt: function () { return document.querySelector('.prs'); }, t: 'Presets', b: 'Ready-made pictures and sounds, grouped by style. Load one, change it, and save your own under My presets.' },
    { el: function () { return document.querySelector('#insp .tabs'); }, pre: function () { S.ui.controls = true; S.tab = 'layer'; refreshAll(); },
      t: 'The Controls panel', b: 'Five tabs. Global: tempo, scope look, input, Audio react and camera. Layer: object, frequency, position, rotation, size and envelope. Effects: eight effect slots. Colour. Mod: LFOs, keyframes and MIDI.' },
    { el: function () { return document.querySelector('#insp .body label.row'); }, pre: function () { S.ui.controls = true; S.tab = 'layer'; refreshAll(); },
      t: 'Long-press any control', b: 'Press and hold (or right-click) any slider, box or switch for its menu: add a timeline lane, open Keyframes and LFOs to animate it, MIDI learn a hardware knob, type an exact value, or reset it. Try it on this slider now. Double-tap a slider to send it to zero; double-tap again for its starting value.' },
    { el: function () { return document.querySelector('#insp .tabs'); }, pre: function () { S.ui.controls = true; S.tab = 'fx'; refreshAll(); },
      t: 'Effects', b: 'Eight slots per layer, applied top to bottom: spin, duplicate into formations, explode, cinematic moves, polar warps and many more. Speed keeps an effect moving on its own.' },
    { el: topBtn('Code'), t: 'Live code', b: 'Code opens the script editor. Pick a script from the library (fractals, attractors, a trench flight, a 4D tesseract) or write your own: the picture follows as you type.' },
    { el: function () { return $('#timeline'); }, pre: function () { S.ui.timeline = true; refreshAll(); },
      t: 'Timeline and piano roll', b: 'Play runs the timeline. Every layer has a piano roll for notes (drag to draw, double-tap to delete) and lanes that move any setting over the bars. Set a loop round the part you are working on.' },
    { el: topBtn('Keys'), t: 'Keys and MIDI', b: 'Keys shows an on-screen keyboard. A MIDI keyboard or controller works too: notes play the layers, and knobs can be learned with a long-press.' },
    { el: function () { return $('#reactBox') || document.querySelector('#insp .tabs'); }, pre: function () { S.ui.controls = true; S.tab = 'global'; refreshAll(); var r = $('#reactBox'); if (r) r.scrollIntoView({ block: 'center' }); },
      t: 'Input and Audio react', b: 'In Global, Input draws sound coming in (from the microphone, Vektur Vortex, or the host when you use Vektur Sonic FX). Audio react keeps your own shapes and makes them pulse, turn and move with the low, mid and high parts of that sound.' },
    { t: 'In a host: the Audio Unit plug-ins', b: (window.VS_STANDALONE === false ? 'You are using Vektur Sonic as a plug-in now. ' : '') + 'Vektur Sonic also works inside hosts such as AUM, GarageBand and Logic Pro for iPad. Load Vektur Sonic as an instrument to play it with notes, or Vektur Sonic FX as an effect after another sound to draw it and react to it. In a host, tempo and Play follow the host, and your settings are saved with the host\'s project. Links in About open from the Vektur Sonic app, not from inside a host.' },
    { t: 'You are ready', b: 'The User guide (Global > User guide) explains everything in chapters, with Try it steps and Show me buttons. You can replay this tour from there at any time.' }
  ];
  var tourAt = -1;
  function endTour() { var o = $('#tour'); if (o) o.remove(); tourAt = -1; S.ui.toured = true; save(); }
  function startTour() { $('#modal').hidden = true; tourAt = 0; showTour(); }
  function showTour() {
    var old = $('#tour'); if (old) old.remove();
    var st = TOUR[tourAt]; if (!st) return endTour();
    if (st.pre) st.pre();
    var el = st.el ? st.el() || (st.alt && st.alt()) : null, r = el && el.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    if (r && (r.width < 2 || r.height < 2)) r = null;
    var ov = h('div', { id: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Guided tour' });
    /* four dim panels round the highlighted part, so it stays live and can be tried */
    if (r) {
      var pad = 6, x0 = Math.max(0, r.left - pad), y0 = Math.max(0, r.top - pad), x1 = Math.min(W, r.right + pad), y1 = Math.min(H, r.bottom + pad);
      [[0, 0, W, y0], [0, y1, W, H - y1], [0, y0, x0, y1 - y0], [x1, y0, W - x1, y1 - y0]].forEach(function (q) { var d = h('div', { class: 'tour-dim' }); d.style.cssText = 'left:' + q[0] + 'px;top:' + q[1] + 'px;width:' + q[2] + 'px;height:' + q[3] + 'px'; ov.appendChild(d); });
      var ring = h('div', { class: 'tour-ring' }); ring.style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px;width:' + (x1 - x0) + 'px;height:' + (y1 - y0) + 'px'; ov.appendChild(ring);
    } else { var d0 = h('div', { class: 'tour-dim' }); d0.style.cssText = 'left:0;top:0;width:100%;height:100%'; ov.appendChild(d0); }
    var card = h('div', { class: 'tour-card' },
      h('div', { class: 'tour-step mono', text: (tourAt + 1) + ' of ' + TOUR.length }),
      h('b', { class: 'tour-title', text: st.t }), h('p', { class: 'read', text: st.b }),
      h('div', { class: 'trio' }, btn('Skip tour', endTour, 'mini'), h('span', { class: 'grow' }),
        tourAt > 0 ? btn('Back', function () { tourAt--; showTour(); }) : null,
        btn(tourAt === TOUR.length - 1 ? 'Finish' : 'Next', function () { tourAt++; showTour(); }, 'on')));
    ov.appendChild(card);
    document.body.appendChild(ov);
    /* the card sits beside the highlight: below it if there is room, else above, else in the middle */
    var cr = card.getBoundingClientRect(), cx, cy;
    if (r) { cx = Math.min(Math.max(8, r.left), W - cr.width - 8); cy = r.bottom + 14 + cr.height < H ? r.bottom + 14 : r.top - 14 - cr.height > 0 ? r.top - 14 - cr.height : (H - cr.height) / 2; }
    else { cx = (W - cr.width) / 2; cy = (H - cr.height) / 2; }
    card.style.left = cx + 'px'; card.style.top = cy + 'px';
    var nb = card.querySelector('button.on'); if (nb) nb.focus();
  }
  window.addEventListener('resize', function () { if (tourAt >= 0) showTour(); });
  /* The user guide, arranged like the Vektur Vortex manual: contents to jump from, chapters that open and close, in the
     order a picture is made. Each chapter can carry Try it steps and Show me buttons that open the part of the app it
     describes. The topics themselves are the GUIDE entries above, picked by title; any not listed land in More. */
  function showMe(fn) { return function () { $('#modal').hidden = true; fn(); }; }
  function goTab(t) { return function () { S.ui.controls = true; S.tab = t; save(); refreshAll(); }; }
  var CHAPTERS = [
    { id: 'start', title: 'Introduction', intro: [
      ['About Vektur Sonic', 'Vektur Sonic draws pictures with sound. Each of its four layers is an oscillator whose left channel moves a beam across the screen (X) and whose right channel moves it up and down (Y), as on an oscilloscope. Whatever you see on the scope is exactly what you hear: a circle sounds like a pure tone, a square like a hollow buzz, and a moving 3D object like a living, shifting timbre.'],
      ['The main screens', 'The scope fills the middle. Along the top: the view (Quad shows the four layers apart, Stack draws them together, Solo shows the layer you are editing, Master shows the mixed output), the layer you are editing (L1 to L4), Presets, and switches for Code, Controls, Timeline and Keys. The Controls panel on the right has five tabs: Global (tempo, scope look, input, Audio react, camera), Layer (object, frequency, position, rotation, size, envelope), Effects (eight effect slots per layer), Colour and Mod (LFOs, keyframes, MIDI). The Timeline runs along the bottom with automation lanes and a piano roll for every layer.'],
      ['How a picture is made', 'Pick an object or script for a layer; it becomes a path the beam traces many times a second (Frequency). Position, rotation and size place it in 3D, and up to eight effects bend, copy, explode or animate it. The four layers are mixed into the output. Notes from the keys, the piano roll or MIDI play the layers like an instrument; the timeline moves settings over time; Audio react moves them with incoming sound.'],
      ['The app and the plug-ins', 'Vektur Sonic is an app and two Audio Unit plug-ins for hosts such as AUM, GarageBand and Logic Pro for iPad: Vektur Sonic (an instrument you play with notes) and Vektur Sonic FX (an effect that draws and reacts to the sound passing through it).'],
      ['Conventions in this guide', 'Names in this guide match the labels on screen. Drag a slider to change it; double-tap it to return to its starting value. Settings marked Global affect the whole picture; all others belong to the layer you are editing.']],
      try: ['Press Start (in the app) and keep the volume low at first.', 'Tap Presets and choose one: watch the scope and listen at the same time.', 'Tap Solo, then L2: you now see and edit layer 2 only.', 'Open Controls > Layer and move Rotate Y: the object turns, and the sound changes with it.', 'Open Effects, choose Spin in slot 1, and the object keeps turning by itself.'],
      show: [['Presets', function () { openPresets(); }], ['Controls', goTab('layer')]],
      topics: ['Start', 'Layers and views', 'Layers on and off', 'Double-tap to zero', 'iPhone'] },
    { id: 'objects', title: 'Objects and shapes', try: ['Open Controls > Layer and tap the object name to open the library.', 'Pick Wire head under Figures and creatures, then Tesseract under Solids.', 'Pick Text and type a word: it is drawn by the beam, in 3D.', 'Raise Points for finer detail, or lower it for a rougher, buzzier sound.'],
      show: [['Object library', function () { openLib(); }]],
      topics: ['Objects', 'Added shapes', 'Impossible figures', 'Dancing stick man', 'Text', 'Function plots', 'Blender'] },
    { id: 'sound', title: 'Playing and the sound', try: ['Tap Keys to show the keyboard and play a few notes.', 'Open Global > Arpeggiator, switch it on and hold a chord.', 'Set Global > Voice > Glide to 0.2 s and play two keys one after the other.', 'Open Controls > Layer and lengthen Release: notes now fade out slowly.', 'Load a drum preset and try Pitch drop for a kick that falls in pitch.'],
      show: [['Keys', function () { S.ui.keys = true; save(); refreshAll(); }], ['Layer settings', goTab('layer')]],
      topics: ['Keys', 'Pitch bend and mod wheel', 'Arpeggiator', 'Voice: glide, tuning and velocity', 'Output: feedback, stereo and clipping', 'Envelope', 'Drums and pitch envelope', 'Sidechain', 'MIDI controllers'] },
    { id: 'effects', title: 'Effects', intro: [['Eight slots per layer', 'Every layer has eight effect slots, applied from top to bottom. Each effect has up to four settings and a Speed that keeps it moving on its own, and a Loops setting to stop after a number of passes. Effects change the picture and the sound together.']],
      try: ['Open Effects and choose Duplicate in slot 1: two copies appear side by side.', 'Raise Count to 9 for three rows of three, then set Z motion to Ripple from centre.', 'In slot 2 choose Explode: the copies break apart into flying pieces and come back.', 'Try Cinematic > Laser etch on a Text layer.'],
      show: [['Effects', goTab('fx')]],
      topics: ['Effects', 'Duplicate', 'Grid position', 'Explode', 'Cinematic', 'Polar warp', 'Fly-through', 'Spin zoom', 'Zoom effect', 'Loops and depth', 'Infinite zooms, waves and hidden objects', 'Layer masks'] },
    { id: 'code', title: 'Scripts and live code', intro: [['Drawing with code', 'A script describes the beam\'s path in a few lines of code, and can change with time, the beat and its own sliders. Choose one from the script library, or write your own: the picture updates as you type.']],
      try: ['Tap Code to open the editor beside the scope.', 'In the library choose Attractor, then Trench flight.', 'Move the script\'s sliders, which appear under the code.', 'Change a number in the code and watch the picture follow.'],
      show: [['Code editor', function () { S.ui.code = true; save(); refreshAll(); }]],
      topics: ['Live code', 'Script library', 'Fractals, attractors, flight and objects', 'Spiral engine and Radar engine', 'Script pins', 'Script stack', 'Scripts from other scope tools'] },
    { id: 'time', title: 'Timeline, piano roll and automation', try: ['Tap Timeline to open it along the bottom, then Play.', 'Open the piano roll for layer 1 and draw a few notes: drag to draw, double-tap a note to delete it.', 'Add a lane, pick a setting such as Rotate Y, and draw how it changes over the bars.', 'Set a loop round the bars you are working on.'],
      show: [['Timeline', function () { S.ui.timeline = true; save(); refreshAll(); }], ['Piano roll', function () { S.ui.timeline = true; save(); refreshAll(); openRoll(S.sel); }]],
      topics: ['Piano roll', 'Automation', 'Timeline length and zoom', 'Looping a section', 'Timeline drawing tools', 'Effects pins', 'Keyframes and LFOs', 'LFOs', 'Envelopes, breakpoints and MIDI sources', 'Audio track', 'Program chain'] },
    { id: 'input', title: 'Input and Audio react', intro: [['Pictures from incoming sound', 'Vektur Sonic can draw sound that comes into it (Vektur Sonic FX in a host, the microphone, or Vektur Vortex) or keep its own shapes and make them move with that sound. Input chooses the first; Audio react the second. Both are in Controls > Global.']],
      try: ['In a host, load Vektur Sonic FX after a sound source.', 'For the sound itself as a picture: Global > Input on Auto, or XY shape (with depth) for scope art.', 'To keep your shapes: Input on Off, Audio react on, Pulse on Layer 1 with Low.', 'Add a Route: High to layer 1 Rotate Z, so hi-hats twist the shape.'],
      show: [['Global settings', goTab('global')]],
      topics: ['Audio input', 'Vektur Vortex input', 'Audio react'] },
    { id: 'look', title: 'Colour, camera and scope look', try: ['Open Colour and give each layer its own colour.', 'In Global, raise Persistence for long glowing trails, and Glow for a softer beam.', 'Turn the Camera on and let it fly round the layers you pick.'],
      show: [['Colour', goTab('colour')], ['Global settings', goTab('global')]],
      topics: ['Colours', 'Scope look', 'Camera'] },
    { id: 'presets', title: 'Presets', try: ['Open Presets and browse the groups.', 'Change something you like, then save it under My presets.', 'Export a preset to share it, and import one from a file.'],
      show: [['Presets', function () { openPresets(); }]],
      topics: ['Presets'] }
  ];
  /* About, the user guide and the privacy policy share one sheet. `mode`: true = About, false = User guide, 'policy'.
     Contact details, links and privacy wording are the ones every Vektur app uses (see src/privacy.js). */
  var DMT = { email: 'dmtcymatics@humanoid.net', site: 'dreammusictemple.github.io', siteURL: 'https://dreammusictemple.github.io/',
    privacy: 'dreammusictemple.github.io/privacy', privacyURL: 'https://dreammusictemple.github.io/privacy',
    mailURL: 'mailto:dmtcymatics@humanoid.net?subject=Vektur%20Sonic' };
  var SONIC_PRIVACY = 'Vektur Sonic works entirely on your device. It has no accounts, no analytics, no advertising and no tracking, and it does not connect to the internet. The microphone is used only when you set a layer to Audio input: the sound is drawn on the scope live, on your device, and is never recorded or sent. Presets, banks and the MIDI map stay on the device (shared between the app and the Vektur Sonic plug-in) unless you export or share them.';
  /* a link: in the app it opens outside Vektur Sonic; inside a host (where a plug-in cannot open links) it is plain text */
  function extLink(text, url) {
    if (NATIVE && !window.VS_CAN_OPEN) return h('b', { class: 'mono', text: text });
    var a = h('a', { href: url, target: '_blank', rel: 'noopener', text: text, class: 'ext' });
    a.addEventListener('click', function (e) { if (NATIVE) { e.preventDefault(); if (hostBridge) hostBridge.postMessage({ t: 'open', url: url }); } });
    return a;
  }
  function row(label, text, url) { return h('p', { class: 'read' }, h('span', { class: 'dim', text: label + ' ' }), extLink(text, url)); }
  function guideBody() {
    var byTitle = {}, used = {};
    GUIDE.forEach(function (g) { byTitle[g[0]] = g; });
    var chapters = CHAPTERS.slice();
    var rest = GUIDE.filter(function (g) { return !chapters.some(function (c) { return c.topics.indexOf(g[0]) >= 0; }); }).map(function (g) { return g[0]; });
    if (rest.length) chapters.push({ id: 'more', title: 'More', topics: rest });
    var paras = function (list) { return list.map(function (t) { return h('p', { class: 'read', text: typeof t === 'function' ? t() : t }); }); };
    var dets = chapters.map(function (c, ci) {
      var d = h('details', { class: 'man-sec', id: 'man-' + c.id }, h('summary', { text: c.title }),
        (c.intro || []).map(function (x) { return [h('h4', { class: 'man-sub', text: x[0] }), h('p', { class: 'read', text: x[1] })]; }),
        c.try ? [h('h4', { class: 'man-sub', text: 'Try it' }), h('ol', { class: 'man-try' }, c.try.map(function (t) { return h('li', { text: t }); }))] : null,
        c.show ? h('div', { class: 'trio wrap man-show' }, c.show.map(function (x) { return btn('Show me: ' + x[0], showMe(x[1]), 'mini'); })) : null,
        c.topics.map(function (tn) { var g = byTitle[tn]; if (!g) return null; used[tn] = 1; return [h('h4', { class: 'man-sub', text: tn === 'Start' ? 'Starting the sound' : tn }), paras(g[1])]; }));
      if (ci === 0) d.open = true;
      return d;
    });
    var toc = h('div', { class: 'man-toc' }, h('div', { class: 'man-toc-title', text: 'Contents - tap a section to jump to it' }),
      chapters.map(function (c, ci) { return h('a', { href: '#man-' + c.id, text: c.title, onclick: function (e) { e.preventDefault(); dets[ci].open = true; dets[ci].scrollIntoView({ behavior: 'smooth', block: 'start' }); } }); }),
      h('span', { class: 'man-all' }, btn('Take the guided tour', startTour, 'mini on'), btn('Expand all', function () { dets.forEach(function (d) { d.open = true; }); }, 'mini'), btn('Collapse all', function () { dets.forEach(function (d) { d.open = false; }); }, 'mini')));
    return [h('div', { class: 'manual' }, toc, dets)];
  }
  function openInfo(mode) {
    var m = $('#modal'), about = mode === true, policy = mode === 'policy';
    var title = policy ? 'PRIVACY POLICY' : about ? 'ABOUT' : 'USER GUIDE';
    var body;
    if (policy) body = [
      h('p', { class: 'read dim', text: 'Effective ' + PRIVACY_POLICY.effective }),
      row('Live copy:', DMT.privacy, DMT.privacyURL)
    ].concat(PRIVACY_POLICY.sections.map(function (sc) { return h('section', null, sec(sc[0]), sc[1].map(function (t) { return h('p', { class: 'read', text: t }); })); }));
    else if (about) body = [
      h('p', { class: 'brandline' }, h('small', { text: 'DREAM MUSIC TEMPLE' }), h('b', { text: 'VEKTUR SONIC' })),
      h('p', { class: 'read dim', text: 'Oscilloscope music synthesiser \u00b7 Version ' + (window.VS_VERSION || '1.0') + (NATIVE && !window.VS_STANDALONE ? ' \u00b7 AUv3 plug-in' : '') }),
      h('p', { class: 'read', text: 'Vektur Sonic turns shapes, 3D objects, text, code and incoming audio into stereo sound that draws itself on an X/Y scope.' }),
      h('p', { class: 'read' }, 'Vektur Sonic is created by ', h('b', { text: 'DMT CYMATICS \u2014 Dream Music Temple' }), '.'),
      row('Bug reports or questions:', DMT.email, DMT.mailURL),
      row('Website:', DMT.site, DMT.siteURL),
      row('Privacy policy:', DMT.privacy, DMT.privacyURL),
      NATIVE && !window.VS_CAN_OPEN ? h('p', { class: 'read dim', text: 'Inside a host app these are shown as text; open the Vektur Sonic app to follow them.' }) : null,
      h('p', { class: 'read dim', text: SONIC_PRIVACY }),
      h('div', { class: 'trio wrap' }, btn('Read the full privacy policy', function () { openInfo('policy'); }, 'grow')),
      h('p', { class: 'read dim', text: 'Factory bank: ' + BANK_NAME + ' (' + BANK.length + ' presets). ' + Object.keys(Shapes.lib).length + ' built-in objects.' }),
      h('p', { class: 'read dim', text: '\u00a9 2026 DMT CYMATICS / Dream Music Temple. All rights reserved.' })
    ];
    else body = guideBody();
    rc(m, h('div', { class: 'sheet' },
      h('div', { class: 'ph' }, h('b', { class: 'big', text: title }), h('span', { class: 'grow' }),
        btn(policy ? 'About' : about ? 'User guide' : 'About', function () { openInfo(policy ? true : !about); }), btn('Close', function () { m.hidden = true; })),
      body));
    m.hidden = false;
  }

  /* ---------- layout ---------- */
  function layout() {
    var b = document.body, ui = S.ui, w = $('#wrap');
    b.classList.toggle('fs', ui.fs); b.classList.toggle('hide', ui.fs && ui.hide);
    b.style.setProperty('--op', ui.fs ? ui.opacity / 100 : 1);
    $('#code').hidden = !ui.code; $('#insp').hidden = !ui.controls; $('#timeline').hidden = !ui.timeline; $('#keys').hidden = !ui.keys; $('#bot').hidden = !ui.timeline && !ui.keys;
    $('#vig').style.opacity = (gp(2) * 0.75).toFixed(2);
    if (ui.fs) w.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%';
    else { var r = $('#slot').getBoundingClientRect(); w.style.cssText = 'position:absolute;left:' + (r.left + window.scrollX) + 'px;top:' + (r.top + window.scrollY) + 'px;width:' + r.width + 'px;height:' + r.height + 'px'; }
    Scope.dirty = true; tlFit();
  }
  function refreshAll() { applyTheme(); syncBars(); buildTop(); buildTiles(); buildInsp(); buildCode(); buildTimeline(); layout(); }
  hooks.script = function (l) { if (l === S.sel) codeStatus(); if (S.tab === 'mod') buildInsp(); };
  hooks.midi = function () { if (S.tab === 'mod') buildInsp(); };
  /* after Undo, Redo or a new state: redraw everything, the piano roll too if it is open */
  hooks.reload = function () { refreshAll(); if (!rollEl.hidden) buildRoll(); };
  hooks.wipe = function () { thumbs = {}; PIN.l = -1; PIN.i = -1; pinPrev = { l: -1, key: '' }; RL.sels = []; engineMsg = ''; rollEl.hidden = true; closeMenu(); };
  hooks.input = function () { if (S.tab === 'layer') buildInsp(); };
  bind(2, function () { $('#vig').style.opacity = (gp(2) * 0.75).toFixed(2); }, 'perm');

  /* ---------- start-up ---------- */
  Scope.cv = $('#scope');
  /* the GPU scope where WebGL works (the app and plug-ins on iPhone and iPad); the 2D canvas otherwise */
  GLS = window.VS_NO_GL ? null : glInit(Scope.cv);
  Scope.c = GLS ? null : Scope.cv.getContext('2d');
  Scope.cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
  Scope.cv.addEventListener('webglcontextrestored', function () { GLS = glInit(Scope.cv); Scope.dirty = true; });
  $('#wrap').addEventListener('pointerdown', function () { if (S.ui.fs && S.ui.hide) { S.ui.hide = false; layout(); } });
  buildKeys(); refreshAll();
  window.addEventListener('resize', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe($('#slot'));
  requestAnimationFrame(frame);
  $('#startBtn').addEventListener('click', function () {
    var msg = $('#startMsg'); msg.textContent = 'Starting…';
    startAudio().then(function () { $('#start').hidden = true; refreshAll(); if (!S.ui.toured && (!NATIVE || window.VS_STANDALONE)) setTimeout(function () { if (tourAt < 0) { tourAt = 0; showTour(); } }, 600); }, function (e) { msg.textContent = (e && e.message) || 'Audio could not start.'; });
  });
  /* in the native app the engine is already running, so there is nothing to tap */
  if (NATIVE) { $('#startBtn').click(); sendPower(); }
})();
