const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2 });
  await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.click('#startBtn'); await p.waitForTimeout(800);
  const top = (t) => p.locator('#top button', { hasText: t }).first();
  const load = (n) => p.evaluate((n) => VectaSonic.loadPreset(VectaSonic.bank.filter((x) => x.name === n)[0].data), n);
  const grab = (f) => p.locator('#wrap').screenshot({ path: path.resolve(__dirname, '../shots/' + f + '.png') });
  console.log('presets:', await p.evaluate(() => VectaSonic.bank.length), '| signal glyphs:', await p.evaluate(() => VectaSonic.bank.filter((x) => x.group === 'Signal glyphs').map((x) => x.name).join(', ')));
  await top('Code').click(); await p.locator('#code button', { hasText: 'Script library' }).click(); await p.waitForTimeout(150);
  console.log('library:', await p.locator('#modal .srow').count(), 'scripts in', await p.locator('#modal section').count(), 'groups'); await p.locator('#modal button', { hasText: 'Close' }).click(); await top('Code').click();
  let k = 0;
  for (const n of ['Glyph Cuts', 'Lattice Bloom', 'Fractal Island', 'Polar Hilbert', 'Machine Eye']) {
    await load(n); await p.waitForTimeout(300); await top(/^Play$/).click();
    for (const w of [900, 1900, 3300]) { await p.waitForTimeout(w); await grab('z' + (k++)); }
    const s = await p.evaluate(() => { const s = JSON.parse(VectaSonic.getState()); return s.layers[0].shape + ' | status ' + (s.layers[0].status || '-') + ' | sliders ' + (s.layers[0].sliders || []).length + ' | lfos on ' + s.lfos.filter((o) => o.on).length + ' | stack ' + s.layers[0].stack.length; });
    console.log(n, '→', s); await top(/^Stop$/).click();
  }
  console.log('Fractal Island slider values kept:', await p.evaluate(() => { VectaSonic.loadPreset(VectaSonic.bank.filter((x) => x.name === 'Fractal Island')[0].data); return new Promise((r) => setTimeout(() => r([160, 161, 163].map((a) => VectaSonic.getParameter(a).toFixed(3)).join(', ')), 600)); }));
  await load('Signal Arc'); await p.waitForTimeout(300);
  console.log('Signal Arc: bars', await p.evaluate(() => JSON.parse(VectaSonic.getState()).bars), '| pins', await p.evaluate(() => JSON.parse(VectaSonic.getState()).layers[0].pins.map((q) => q.t / 4 + 1 + ':' + q.name).join(', ')));
  for (const bar of [1, 9, 13, 17, 21, 25, 29, 32]) {
    await p.evaluate((bar) => { const s = JSON.parse(VectaSonic.getState()); s.loop = { on: true, a: bar - 1, b: bar }; VectaSonic.setState(s); }, bar);
    await top(/^Play$/).click(); await p.waitForTimeout(1500); await grab('z' + (k++)); await top(/^Stop$/).click();
  }
  console.log('shots:', k);
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
