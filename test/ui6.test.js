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
  const pins = () => p.evaluate(() => JSON.stringify(JSON.parse(VectaSonic.getState()).layers[0].pins.map((q) => q.t + ':' + q.name)));
  // every preset loads and plays for a moment without errors
  const names = await p.evaluate(() => VectaSonic.bank.map((x) => x.group + ' / ' + x.name));
  console.log('presets:', names.length, '| groups:', [...new Set(names.map((n) => n.split(' / ')[0]))].join(', '));
  await p.locator('#top button', { hasText: /^Play$/ }).first().click();
  for (const nm of await p.evaluate(() => VectaSonic.bank.map((x) => x.name))) {
    await p.evaluate((n) => VectaSonic.loadPreset(VectaSonic.bank.filter((x) => x.name === n)[0].data), nm); await p.waitForTimeout(450);
    if (['Studio Ident', 'Digital Breakcore', 'Running Man', 'Lesson · Pendulum Wave', 'Lesson · Spring', 'Techno Pulse'].includes(nm)) { await p.waitForTimeout(1300); await shot('q-' + nm.replace(/[^A-Za-z]+/g, '-')); }
  }
  await p.locator('#top button', { hasText: /^Stop$/ }).first().click();
  // pins: Studio Ident has 4
  await p.evaluate(() => VectaSonic.loadPreset(VectaSonic.bank.filter((x) => x.name === 'Studio Ident')[0].data)); await p.waitForTimeout(400);
  console.log('preset pins:', await pins());
  await p.locator('#timeline button', { hasText: 'Full screen' }).click(); await p.waitForTimeout(250);
  console.log('pin buttons in timeline:', await p.locator('#timeline .pin').count());
  await shot('q1-pins-timeline');
  // move the 2nd pin two bars later by dragging
  const strip = await p.locator('#timeline .pins').first().boundingBox();
  const px = (beat) => strip.x + strip.width * beat / 64 + 12, py = strip.y + strip.height / 2;
  await p.mouse.move(px(16), py); await p.mouse.down(); await p.mouse.move(px(24), py, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
  console.log('after drag:', await pins());
  // double-tap the first pin and swap its script
  await p.mouse.click(px(0), py); await p.waitForTimeout(120); await p.mouse.click(px(0), py); await p.waitForTimeout(300);
  console.log('picker open:', await p.locator('#modal b.big').textContent());
  await shot('q2-pin-picker');
  await p.locator('#modal .srow button', { hasText: 'Wave text' }).click(); await p.waitForTimeout(200);
  console.log('after swap:', await pins());
  // add a pin by tapping the strip at bar 11, choose Kaleidoscope
  await p.mouse.click(px(58) - 12, py); await p.waitForTimeout(250);
  await p.locator('#modal .srow button', { hasText: 'Kaleidoscope' }).click(); await p.waitForTimeout(200);
  console.log('after add:', await pins());
  // select the added pin and delete it with the button
  await p.mouse.click(px(58), py); await p.waitForTimeout(600);
  console.log('pin panel sliders:', await p.locator('.pinpanel .row').count(), '| title:', await p.locator('.pinpanel b').textContent());
  await p.evaluate(() => { const r = document.querySelector('#pinsl0'); r.value = 1000; r.dispatchEvent(new Event('input')); }); await p.waitForTimeout(700);
  console.log('pin values saved:', await p.evaluate(() => JSON.stringify(JSON.parse(VectaSonic.getState()).layers[0].pins.filter((q) => q.name === 'Kaleidoscope')[0].vals)));
  await p.screenshot({ path: require('path').resolve(__dirname, '../shots/q5-pin-panel.png') });
  await p.locator('.pinpanel button', { hasText: 'Slider defaults' }).click(); await p.waitForTimeout(150);
  console.log('after defaults:', await p.evaluate(() => JSON.stringify(JSON.parse(VectaSonic.getState()).layers[0].pins.filter((q) => q.name === 'Kaleidoscope')[0].vals)));
  await p.locator('#timeline button', { hasText: 'Delete pin' }).click(); await p.waitForTimeout(200);
  console.log('after delete:', await pins());
  // cancel on a fresh pin leaves nothing behind
  await p.mouse.click(px(62) - 12, py); await p.waitForTimeout(200); await p.locator('#modal button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(150);
  console.log('after cancelled add:', (await pins()).length === (await pins()).length ? await pins() : '');
  // play through: pins switch scripts; then stop restores
  await p.locator('#timeline button', { hasText: /^Play$/ }).click(); await p.waitForTimeout(2500);
  await p.locator('#timeline button', { hasText: /^Stop$/ }).click(); await p.waitForTimeout(300);
  await p.locator('#timeline button', { hasText: 'Exit full screen' }).click();
  // piano roll shows the pin strip
  await p.locator('.tl-sec .pr', { hasText: 'Piano roll' }).first().click(); await p.waitForTimeout(300);
  console.log('pins in piano roll:', await p.locator('#roll .pin').count());
  await shot('q3-pins-roll');
  await p.locator('#roll button', { hasText: /^Close$/ }).click();
  await p.locator('#top button', { hasText: 'Presets' }).first().click(); await p.waitForTimeout(200); await shot('q4-presets');
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
