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
  const st = () => p.evaluate(() => JSON.parse(VectaSonic.getState()));
  await top('Solo').click(); await p.click('#insp .tabs button:nth-child(5)'); await p.waitForTimeout(200);
  console.log('LFO cards:', await p.locator('#insp .lfo').count(), '| shapes:', (await p.locator('#lfoShape0 option').allTextContents()).join(', '));
  console.log('destinations offered:', await p.locator('#lfoAdd0 option').count() - 1, 'in', await p.locator('#lfoAdd0 optgroup').count(), 'groups');
  await p.selectOption('#lfoAdd0', '109'); await p.waitForTimeout(200); await p.selectOption('#lfoAdd0', '110'); await p.waitForTimeout(200);
  await p.evaluate(() => { const r = document.querySelector('#lfoAmt0_0'); r.value = 50; r.dispatchEvent(new Event('input')); });
  await p.selectOption('#lfoShape0', '1'); await p.waitForTimeout(150);
  await p.locator('#insp .lfo').first().locator('button', { hasText: 'Bipolar' }).click(); await p.waitForTimeout(150);
  await p.locator('#insp .lfo').first().locator('button', { hasText: /^Hz$/ }).click(); await p.waitForTimeout(150);
  console.log('sync lengths:', await p.locator('#lfoDiv0 option').count(), '|', (await p.locator('#lfoDiv0 option').allTextContents()).join(', '));
  await p.selectOption('#lfoDiv0', '10'); await p.waitForTimeout(150);
  await p.selectOption('#lfoAdd1', '101'); await p.waitForTimeout(150); await p.selectOption('#lfoShape1', '3'); await p.waitForTimeout(200);
  let s = await st(); console.log('LFO 1:', JSON.stringify(s.lfos[0])); console.log('LFO 2:', JSON.stringify(s.lfos[1]));
  console.log('slider stays put: Rotate Z =', await p.evaluate(() => VectaSonic.getParameter(109)));
  await p.locator('#insp .lfo').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(700); await shot('x1-lfo');
  console.log('preset keeps LFOs:', await p.evaluate(() => { const d = VectaSonic.snapshot('x'); return d.lfos[0].dests.length + ' destinations, shape ' + d.lfos[0].shape + ', sync ' + d.lfos[0].sync; }));
  await p.evaluate(() => VectaSonic.loadPreset(VectaSonic.bank[0].data)); await p.waitForTimeout(300);
  console.log('after Init data: LFO 1 on =', (await st()).lfos[0].on);
  // scripts from the two videos, and the infinite group
  await top('Code').click();
  const lib = async (n) => { await p.locator('#code button', { hasText: 'Script library' }).click(); await p.waitForTimeout(150); await p.locator('#modal .srow button', { hasText: n }).first().click(); await p.waitForTimeout(1500); return (await p.textContent('#codeFoot .status')); };
  await p.locator('#code button', { hasText: 'Script library' }).click(); await p.waitForTimeout(150);
  console.log('library:', await p.locator('#modal .srow').count(), 'scripts in', await p.locator('#modal section').count(), 'groups'); await p.locator('#modal button', { hasText: 'Close' }).click();
  const names = ['Scanner reveal', 'Spiral ball', 'Plasma sphere', 'Sphere in a sphere', 'Infinite sine wave', 'Infinite grid floor', 'Infinite tunnel', 'Infinite helix', 'Moire lines', 'Infinite spiral', 'Infinite beads', 'Infinite zoom squares'];
  for (let i = 0; i < names.length; i++) { console.log(names[i], '→', await lib(names[i])); if (names[i] === 'Scanner reveal') await p.waitForTimeout(1100); if (names[i] === 'Spiral ball') await p.waitForTimeout(700); await p.locator('#wrap').screenshot({ path: path.resolve(__dirname, '../shots/y' + i + '.png') }); }
  await p.evaluate(() => { VectaSonic.setParameter(161, 1); VectaSonic.setParameter(162, 0); }); await lib('Spiral ball'); await p.evaluate(() => { VectaSonic.setParameter(161, 1); VectaSonic.setParameter(162, 0); }); await p.waitForTimeout(800); await p.locator('#wrap').screenshot({ path: path.resolve(__dirname, '../shots/y12.png') });
  await p.evaluate(() => { VectaSonic.setParameter(161, 0); VectaSonic.setParameter(162, 0); VectaSonic.setParameter(164, 0.8); VectaSonic.setParameter(165, 1); }); await p.waitForTimeout(800); await p.locator('#wrap').screenshot({ path: path.resolve(__dirname, '../shots/y13.png') });
  // object scripts on a sphere
  await p.click('#insp .tabs button:nth-child(2)'); await p.click('.trio .src'); await p.waitForTimeout(300);
  console.log('library objects:', await p.locator('#lib .lt').count());
  await p.locator('#lib .lt', { hasText: 'Spiral sphere' }).first().click(); await p.waitForTimeout(400);
  for (const [n, f] of [['Force field', 'y14'], ['Slice apart', 'y15']]) { console.log(n, '→', await lib(n)); await p.waitForTimeout(600); await p.locator('#wrap').screenshot({ path: path.resolve(__dirname, '../shots/' + f + '.png') }); }
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
