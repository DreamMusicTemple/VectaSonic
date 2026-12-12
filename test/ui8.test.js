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
  // timeline length, zoom, scroll
  await p.locator('#timeline button', { hasText: 'Full screen' }).click(); await p.waitForTimeout(200);
  const dims = () => p.evaluate(() => { const bd = document.querySelector('#timeline .tl-body'); return bd.scrollWidth + '/' + bd.clientWidth + ' bars ' + document.querySelectorAll('#timeline .tl-ruler span').length; });
  console.log('16 bars:', await dims());
  for (const n of ['32', '64', '96', '128']) { await p.selectOption('#tlLen', n); await p.waitForTimeout(200); console.log(n + ' bars:', await dims(), '| zoom', (await st()).ui.tlZoom); }
  await p.locator('#timeline .seg button', { hasText: 'Fit' }).click(); await p.waitForTimeout(150); console.log('fit:', await dims());
  await p.locator('#timeline .seg button', { hasText: '+' }).click(); await p.locator('#timeline .seg button', { hasText: '+' }).click(); await p.waitForTimeout(150); console.log('zoom in twice:', await dims());
  // a lane, a pin and a note far along the timeline
  await p.evaluate(() => { const s = JSON.parse(VectaSonic.getState()); s.lanes = [{ a: 107, keys: [{ t: 0, v: -90, c: 'linear' }, { t: 400, v: 90, c: 'linear' }] }]; s.layers[0].pins = [{ t: 300, name: 'Script off', code: '' }]; s.layers[0].notes = [{ t: 480, d: 4, n: 60 }]; s.loop = { on: true, a: 100, b: 104 }; VectaSonic.setState(s); });
  await p.waitForTimeout(200);
  let s = await st(); console.log('kept beyond bar 16: key at beat', s.lanes[0].keys[1].t, '| pin at', s.layers[0].pins[0].t, '| note at', s.layers[0].notes[0].t, '| loop', s.loop.a + 1, '-', s.loop.b);
  await top(/^Play$/).click(); await p.waitForTimeout(900);
  console.log('playing in loop at', await p.textContent('#tlpos'), '| scrolled to', await p.evaluate(() => document.querySelector('#timeline .tl-body').scrollLeft > 100));
  await shot('w1-timeline-128'); await top(/^Stop$/).click();
  console.log('preset keeps length:', await p.evaluate(() => VectaSonic.snapshot('x').bars));
  await p.locator('#timeline button', { hasText: 'Piano roll' }).first().click(); await p.waitForTimeout(300);
  console.log('piano roll bars:', await p.locator('#roll .tl-ruler span').count()); await p.locator('#roll button', { hasText: 'Close' }).click();
  await p.selectOption('#tlLen', '16'); await p.waitForTimeout(200);
  if (await p.locator('#timeline button', { hasText: 'Exit full screen' }).count()) await p.locator('#timeline button', { hasText: 'Exit full screen' }).click();
  // crop circle scripts and the kaleidoscope controls
  await top('Solo').click(); await top('Code').click();
  const lib = async (n) => { await p.locator('#code button', { hasText: 'Script library' }).click(); await p.waitForTimeout(150); await p.locator('#modal .srow button', { hasText: n }).first().click(); await p.waitForTimeout(1400); return (await p.textContent('#codeFoot .status')) + ' | sliders ' + (await p.locator('#codeFoot > div > label.row').count()); };
  await p.locator('#code button', { hasText: 'Script library' }).click(); await p.waitForTimeout(150);
  console.log('library:', await p.locator('#modal .srow').count(), 'scripts in', await p.locator('#modal section').count(), 'groups'); await p.locator('#modal button', { hasText: 'Close' }).click();
  for (const [n, f] of [['Galaxy of circles', 'w2-galaxy'], ['Double spiral', 'w3-double'], ['Vortex eye', 'w4-vortex'], ['Hexagon swirl', 'w5-hex'], ['Nautilus', 'w6-nautilus'], ['Node flower', 'w7-node']]) { console.log(n, '→', await lib(n)); await shot(f); }
  console.log('Mandala maker →', await lib('Mandala maker'));
  await p.click('#insp .tabs button:nth-child(2)'); await p.click('.trio .src'); await p.waitForTimeout(300);
  console.log('library objects:', await p.locator('#lib .lt').count(), '| crop circles:', await p.locator('#lib > div', { hasText: 'Crop circles' }).locator('.lt').count());
  await p.locator('#lib .lt', { hasText: 'Star' }).first().click(); await p.waitForTimeout(400);
  console.log('Kaleidoscope →', await lib('Kaleidoscope'));
  await p.evaluate(() => { const set = (i, v) => VectaSonic.setParameter(160 + i, v); set(1, 0.3); set(2, 0.6); set(4, 0.4); set(5, 0.8); });
  await p.waitForTimeout(900); await shot('w8-kaleidoscope');
  console.log('slider names:', (await p.locator('#codeFoot > div > label.row .lab').allTextContents()).join(', '));
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
