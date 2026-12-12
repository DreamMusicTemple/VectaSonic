// Input from Vecta Vortex (web link simulated with a second BroadcastChannel), colour schemes, the 0.12 presets
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 } });
  await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.click('#startBtn'); await p.waitForTimeout(800);
  await p.click('#insp .tabs button:nth-child(1)'); await p.waitForTimeout(200);
  console.log('input mode default:', await p.inputValue('#inMode'), '| layer:', await p.inputValue('#inLayer'), '|', await p.textContent('#inStatus'));
  // pretend to be Vecta Vortex: answer the hello and stream a 3:2 Lissajous in 512-frame blocks
  await p.evaluate(() => {
    const ch = new BroadcastChannel('vecta-link'); let n = 0; window.__fakeVortex = { heard: 0 };
    ch.onmessage = (e) => { if (e.data && e.data.t === 'here') window.__fakeVortex.heard++; };
    window.__fakeVortexTimer = setInterval(() => { const l = new Float32Array(512), r = new Float32Array(512); for (let i = 0; i < 512; i++, n++) { l[i] = 0.6 * Math.sin(2 * Math.PI * 330 * n / 44100); r[i] = 0.6 * Math.sin(2 * Math.PI * 220 * n / 44100); } ch.postMessage({ t: 'pcm', sr: 44100, l, r }); }, 11);
  });
  await p.waitForTimeout(2500);
  const st = await p.textContent('#inStatus'), heard = await p.evaluate(() => window.__fakeVortex.heard);
  console.log('while streaming:', st, '| hellos heard by the fake Vortex:', heard);
  if (!/linked/.test(st) || !/Drawing it on layer 1/.test(st)) errs.push('the link did not switch layer 1 to the input');
  await p.screenshot({ path: path.resolve(__dirname, '../shots/vortex-input.png') });
  await p.selectOption('#inLayer', '3'); await p.waitForTimeout(800);
  console.log('layer 3:', await p.textContent('#inStatus'));
  await p.evaluate(() => clearInterval(window.__fakeVortexTimer)); await p.waitForTimeout(1500);
  console.log('after it stops:', await p.textContent('#inStatus'));
  if (/Drawing it/.test(await p.textContent('#inStatus'))) errs.push('auto did not let go');
  await p.selectOption('#inMode', '0'); await p.waitForTimeout(200); console.log('off:', await p.textContent('#inStatus'), '| param 21 =', await p.evaluate(() => VectaSonic.getParameter(21)));
  // colour schemes
  for (const t of ['amber', 'ice', 'synthwave', 'phosphor']) {
    await p.click('#theme-' + t); await p.waitForTimeout(150);
    const acc = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--acc').trim());
    console.log('theme', t, '→ accent', acc, '| saved', JSON.parse(await p.evaluate(() => VectaSonic.getState())).ui.theme);
    if (t === 'amber') { await p.locator('#theme-amber').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.resolve(__dirname, '../shots/theme-amber.png') }); }
  }
  const order = await p.locator('#insp button').allTextContents(); const ia = order.findIndex((x) => /About/.test(x)), it = order.findIndex((x) => /Synthwave/.test(x));
  console.log('colours come before About:', it >= 0 && it < ia); if (!(it >= 0 && it < ia)) errs.push('theme buttons not before About');
  // new presets load
  const names = ['Plotter: changing curves', 'Plotter: crossed axes', 'Damped decay', 'Resonance', 'Signal on the axes', 'Axes in space', 'Droste dive', 'Wave tunnel', 'Endless ocean', 'Standing waves', 'Moonrise', 'Behind bars', 'Eclipse'];
  for (const nm of names) {
    const ok = await p.evaluate((nm) => { const e = VectaSonic.bank.find((x) => x.name === nm); if (!e) return 'missing'; VectaSonic.loadPreset(e.data || e); return 'ok'; }, nm);
    await p.waitForTimeout(500);
    const status = await p.evaluate(() => { const s = JSON.parse(VectaSonic.getState()); return s.layers[0].status || ''; });
    if (ok !== 'ok') errs.push(nm + ' ' + ok);
  }
  console.log('loaded', names.length, 'new presets');
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
