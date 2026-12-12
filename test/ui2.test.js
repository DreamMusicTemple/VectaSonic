const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2, permissions: ['microphone'] });
  await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.click('#startBtn'); await p.waitForTimeout(1000);
  const shot = (n) => p.screenshot({ path: path.resolve(__dirname, '../shots/' + n + '.png') });
  const top = (t) => p.locator('#top button', { hasText: t }).first();

  // presets
  await top('Presets').click(); await p.waitForTimeout(200); await shot('n1-presets');
  console.log('factory presets:', await p.locator('#modal .col').first().locator('button').count());
  for (const name of await p.evaluate(() => VectaSonic.bank.map((x) => x.name))) {
    await p.evaluate((n) => VectaSonic.loadPreset(VectaSonic.bank.filter((x) => x.name === n)[0].data), name);
    await p.waitForTimeout(350);
  }
  await p.locator('#modal button', { hasText: 'Chladni Plate' }).click(); await p.waitForTimeout(1500); await shot('n2-chladni');
  await top('Presets').click(); await p.locator('#modal button', { hasText: 'Flower of Life' }).click(); await p.waitForTimeout(1200); await shot('n3-flower');
  await top('Presets').click(); await p.locator('#modal button', { hasText: 'Title Card' }).click(); await p.waitForTimeout(1500); await shot('n4-title');
  // text editing
  await p.click('#insp .tabs button:nth-child(2)');
  await p.fill('#textStr', 'Dream Music Temple'); await p.selectOption('#textFont', 'Vector Slant'); await p.waitForTimeout(900); await shot('n5-text-vector');
  console.log('text layer:', await p.evaluate(() => JSON.stringify(JSON.parse(VectaSonic.getState()).layers[0].text)));
  // save + share + import
  await top('Presets').click(); await p.fill('#presetName', 'My Title'); await p.locator('#modal button', { hasText: /^Save$/ }).click(); await p.waitForTimeout(200);
  console.log('saved:', await p.textContent('#modal .status'));
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.locator('#modal button', { hasText: /^Share current sound$/ }).click()]);
  const shared = require('fs').readFileSync(await dl.path(), 'utf8'); const sd = JSON.parse(shared);
  console.log('shared preset file:', dl.suggestedFilename(), '| params', Object.keys(sd.params).length, 'lanes', sd.lanes.length, 'text', sd.layers[0].text.str, 'bytes', shared.length);
  await p.setInputFiles('#presetFile', { name: 'From a friend.vectasonic.json', mimeType: 'application/json', buffer: Buffer.from(shared.replace('"name":"My Title"', '"name":"From a friend"')) }); await p.waitForTimeout(300);
  console.log('import:', await p.textContent('#modal .status'), '| user presets:', await p.evaluate(() => JSON.parse(VectaSonic.getState()).user.length));
  await shot('n6-presets-user');
  await p.locator('#modal button', { hasText: 'Close' }).click();
  // effects: 8 slots, new effect
  await p.click('#insp .tabs button:nth-child(3)');
  console.log('fx slots:', await p.locator('#insp select[id^=fxsel]').count(), '| effects:', await p.locator('#fxsel0 option').count() - 1);
  await p.selectOption('#fxsel7', '7'); await p.waitForTimeout(600); await shot('n7-fx');
  // full-screen timeline, add lane, draw
  await p.locator('#timeline button', { hasText: 'Full screen' }).click(); await p.waitForTimeout(300);
  await p.selectOption('#addLane1', { index: 2 }); await p.waitForTimeout(200);
  await p.selectOption('#addLane0', { label: 'FX8 Kaleidoscope · Copies' }); await p.waitForTimeout(200);
  const trs = p.locator('.lane .tr'); const n = await trs.count(); console.log('lanes in full timeline:', n);
  for (let i = 0; i < n; i++) {
    const bb = await trs.nth(i).boundingBox(); if (!bb) continue;
    await p.mouse.move(bb.x + 20, bb.y + bb.height * 0.8); await p.mouse.down();
    for (let k = 1; k <= 30; k++) await p.mouse.move(bb.x + 20 + (bb.width - 40) * k / 30, bb.y + bb.height * (0.5 + 0.4 * Math.sin(k / 3 + i)));
    await p.mouse.up();
  }
  console.log('keys after drawing:', await p.evaluate(() => JSON.parse(VectaSonic.getState()).lanes.map((l) => l.keys.length).join(',')));
  await p.locator('#timeline button', { hasText: /^Play$/ }).click(); await p.waitForTimeout(700); await shot('n8-timeline-full');
  await p.locator('#timeline button', { hasText: /^Edit$/ }).click(); await p.waitForTimeout(200);
  const bb = await trs.first().boundingBox(); await p.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.3); await p.waitForTimeout(200);
  console.log('edit mode keyframe editor:', await p.locator('#kfc').count());
  await p.locator('#timeline button', { hasText: 'Exit full screen' }).click(); await p.waitForTimeout(300);
  // audio input
  await p.click('#insp .tabs button:nth-child(2)'); await top('L4').click(); await p.click('.trio .src');
  await p.locator('#lib .ph button', { hasText: 'Audio input' }).click(); await p.waitForTimeout(1500);
  console.log('input:', await p.textContent('#insp .srcx .note'));
  await p.evaluate(() => VectaSonic.setParameter(416, 0)); await top('Quad').click(); await p.waitForTimeout(800); await shot('n9-input');
  // library
  await p.click('.trio .src'); await p.waitForTimeout(300);
  for (const [i, y] of [[1, 1200], [2, 2500], [3, 3900], [4, 5300]]) { await p.evaluate((yy) => { document.querySelector('#lib').scrollTop = yy; }, y); await p.waitForTimeout(150); await shot('n10-lib-' + i); }
  console.log('library tiles:', await p.locator('#lib .lt').count());
  await p.locator('#lib .ph button', { hasText: 'Close' }).click();
  // guide + about
  await p.click('#insp .tabs button:nth-child(1)');
  await p.locator('#insp button', { hasText: 'User guide' }).click(); await p.waitForTimeout(200); await shot('n11-guide');
  console.log('guide sections:', await p.locator('#modal section').count());
  await p.locator('#modal button', { hasText: 'About' }).click(); await p.waitForTimeout(200); await shot('n12-about');
  await p.locator('#modal button', { hasText: 'Close' }).click();
  // reload restores
  await p.waitForTimeout(1000); await p.reload(); await p.click('#startBtn'); await p.waitForTimeout(600);
  console.log('after reload: preset', await p.evaluate(() => JSON.parse(VectaSonic.getState()).preset), '| user', await p.evaluate(() => JSON.parse(VectaSonic.getState()).user.length));
  await p.setViewportSize({ width: 400, height: 800 }); await p.waitForTimeout(500);
  console.log('h-scroll at phone width:', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
