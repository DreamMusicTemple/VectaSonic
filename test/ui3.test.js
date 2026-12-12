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
  const shot = (n) => p.screenshot({ path: path.resolve(__dirname, '../shots/' + n + '.png') });
  const top = (t) => p.locator('#top button', { hasText: t }).first();
  const lib = async (name) => { await p.locator('#top button', { hasText: /^Code$/ }).first().click().catch(() => {}); if (!(await p.locator('#code').isVisible())) await top('Code').click(); await p.locator('#code button', { hasText: 'Script library' }).click(); await p.waitForTimeout(150); await p.locator('#modal .srow button', { hasText: name }).first().click(); await p.waitForTimeout(1300); };
  // open library
  await top('Code').click(); await p.locator('#code button', { hasText: 'Script library' }).click(); await p.waitForTimeout(200);
  console.log('scripts listed:', await p.locator('#modal .srow').count(), '| categories:', await p.locator('#modal section').count());
  await shot('s1-library'); await p.locator('#modal button', { hasText: 'Close' }).click();
  // text + disintegrate
  await top('Solo').click(); await p.click('#insp .tabs button:nth-child(2)'); await p.click('.trio .src'); await p.locator('#lib .ph button', { hasText: 'Text object' }).click(); await p.waitForTimeout(400);
  await p.fill('#textStr', 'VECTASONIC'); await p.waitForTimeout(500);
  const st = async () => (await p.textContent('#codeFoot .status'));
  for (const [n, f, wait] of [['Sweep reveal', 's2-sweep', 1500], ['Trail blur', 's3-trail', 1200], ['Disintegrate and reform', 's4-disintegrate', 3600], ['Kaleidoscope', 's5-kaleido', 1200], ['Glitch', 's6-glitch', 800]]) {
    await p.locator('#code button', { hasText: 'Script library' }).click(); await p.locator('#modal .srow button', { hasText: n }).first().click(); await p.waitForTimeout(wait);
    console.log(n, '→', await st(), '| sliders', await p.locator('#codeFoot .row').count()); await shot(f);
  }
  await p.locator('#codeFoot button', { hasText: 'Turn the script off' }).click(); await p.waitForTimeout(400);
  console.log('off →', await st());
  for (const [n, f] of [['Chladni sand', 's7-chladni'], ['Mandala maker', 's8-mandala'], ['Bouncing ball', 's9-ball'], ['Planetary orbits', 's10-orbits'], ['Linked chain', 's11-chain']]) {
    await p.locator('#code button', { hasText: 'Script library' }).click(); await p.locator('#modal .srow button', { hasText: n }).first().click(); await p.waitForTimeout(1500);
    console.log(n, '→', await st()); await shot(f);
  }
  // preset keeps script + mod
  const snap = await p.evaluate(() => VectaSonic.snapshot('x').layers.map((l) => l.shape + (l.mod ? '+mod' : '')).join(', '));
  console.log('snapshot layers:', snap);
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
