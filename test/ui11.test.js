const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: 1 });
  await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.click('#startBtn'); await p.waitForTimeout(800);
  const top = (t) => p.locator('#top button', { hasText: t }).first();
  const load = (n) => p.evaluate((n) => VectaSonic.loadPreset(VectaSonic.bank.filter((x) => x.name === n)[0].data), n);
  let k = 0; const grab = async () => { await p.locator('#wrap').screenshot({ path: path.resolve(__dirname, '../shots/r' + (k++) + '.png') }); };
  console.log('presets:', await p.evaluate(() => VectaSonic.bank.length), '| wave fields:', await p.evaluate(() => VectaSonic.bank.filter((x) => x.group === 'Wave fields').map((x) => x.name).join(', ')));
  await p.evaluate(() => { VectaSonic.setParameter(3, 0.05); });
  for (const [n, waits] of [['Ridgelines', [1200, 2500, 9000]], ['Ridgelines · Dunes', [1500]], ['Ridgelines · Storm', [1500]], ['Pulsar', [1500]], ['Mountain Drift', [1500]], ['Hidden Object', [1300, 500, 500, 500]], ['Force Field', [900, 400, 400, 400]]]) {
    await load(n); await p.evaluate(() => { VectaSonic.setParameter(3, 0.02); VectaSonic.setParameter(2, 0.1); }); await p.waitForTimeout(300); await top(/^Play$/).click();
    for (const w of waits) { await p.waitForTimeout(w); await grab(); }
    console.log(n, '→', await p.evaluate(() => { const s = JSON.parse(VectaSonic.getState()); return (s.layers[0].status || '-') + ' | sliders ' + (s.layers[0].sliders || []).length; }));
    await top(/^Stop$/).click();
  }
  // the four new effects on a star
  await load('Init'); await p.waitForTimeout(300); await top('Solo').click();
  await p.evaluate(() => { VectaSonic.setParameter(3, 0.02); VectaSonic.setParameter(2, 0.1); });
  await p.click('#insp .tabs button:nth-child(2)'); await p.click('.trio .src'); await p.locator('#lib .lt', { hasText: 'Square lattice' }).first().click(); await p.waitForTimeout(300);
  await p.click('#insp .tabs button:nth-child(3)');
  console.log('effects:', await p.locator('#fxsel0 option').count() - 1, '|', (await p.locator('#fxsel0 option').allTextContents()).slice(-4).join(', '));
  for (const fx of ['18', '19', '20', '21']) { await p.selectOption('#fxsel0', fx); await p.waitForTimeout(900); await grab(); console.log('effect', fx, 'rows', await p.locator('#insp .card').first().locator('label.row').count()); }
  await p.click('#insp .tabs button:nth-child(5)'); console.log('LFO destinations now:', await p.locator('#lfoAdd0 option').count() - 1);
  console.log('shots:', k);
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
