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
  const gp = (a) => p.evaluate((x) => VectaSonic.getParameter(x), a);
  const st = () => p.evaluate(() => JSON.parse(VectaSonic.getState()));
  const tab = (n) => p.click('#insp .tabs button:nth-child(' + n + ')');
  const dbl = async (sel) => { const bb = await p.locator(sel).boundingBox(); const x = bb.x + bb.width / 2, y = bb.y + bb.height / 2; await p.mouse.click(x, y); await p.waitForTimeout(60); await p.mouse.click(x, y); await p.waitForTimeout(150); };
  // double-tap to zero, and back
  await tab(2);
  const lv0 = await gp(100); await dbl('#p100insp'); const lv1 = await gp(100); await dbl('#p100insp'); const lv2 = await gp(100);
  console.log('double-tap Level:', lv0.toFixed(2), '→', lv1.toFixed(2), '→ again →', lv2.toFixed(2));
  await p.evaluate(() => VectaSonic.setParameter(107, 45));
  const f = p.locator('#insp .fld').nth(3); await f.scrollIntoViewIfNeeded(); const fb = await f.boundingBox();
  await p.mouse.click(fb.x + 20, fb.y + 20); await p.waitForTimeout(60); await p.mouse.click(fb.x + 20, fb.y + 20); await p.waitForTimeout(150);
  console.log('double-tap Rotate X: 45 →', await gp(107));
  console.log('envelope sliders:', await p.locator('#p177insp, #p178insp, #p179insp, #p180insp').count());
  await p.locator('#p177insp').scrollIntoViewIfNeeded(); await shot('v1-envelope');
  // Jump effect with speed
  await tab(3); await p.selectOption('#fxsel1', '17'); await p.waitForTimeout(300);
  console.log('effects:', await p.locator('#fxsel0 option').count() - 1, '| Jump rows:', await p.locator('#insp .card').nth(1).locator('label.row').count(), '|', (await p.locator('#insp .card').nth(1).locator('label.row').allTextContents()).join(' / '));
  await p.selectOption('#fxsel0', '3'); await p.waitForTimeout(200); await p.evaluate(() => VectaSonic.setParameter(122, 0.9));
  await dbl('#p122insp'); console.log('double-tap Spin speed (two-way) →', (await gp(122)).toFixed(2));
  await shot('v2-jump');
  // script stack
  await top('Code').click(); await p.waitForTimeout(200);
  await p.locator('#codeFoot button', { hasText: '+ Add from library' }).click(); await p.waitForTimeout(200);
  console.log('library:', await p.locator('#modal .srow').count(), 'scripts in', await p.locator('#modal section').count(), 'groups |', await p.locator('#modal b.big').textContent());
  await p.locator('#modal .srow button', { hasText: 'Wave text' }).first().click(); await p.waitForTimeout(300);
  await p.locator('#codeFoot button', { hasText: '+ Add from library' }).click(); await p.locator('#modal .srow button', { hasText: 'Sidechain pump' }).first().click(); await p.waitForTimeout(600);
  let s = await st(); console.log('stack:', s.layers[0].stack.map((q) => q.name).join(' + '), '| mode', s.layers[0].stackMode, '| stack errors:', await p.locator('#codeFoot .stack .err').count());
  await p.evaluate(() => { const r = document.querySelector('#stk1_1'); r.value = 300; r.dispatchEvent(new Event('input')); });
  await p.locator('#codeFoot button', { hasText: 'Sequence' }).click(); await p.waitForTimeout(200); await p.selectOption('#stackStep', '2'); await p.waitForTimeout(300);
  s = await st(); console.log('sequence:', s.layers[0].stackMode, s.layers[0].stackBeats, '| vals', JSON.stringify(s.layers[0].stack[1].vals));
  await p.locator('#codeFoot').evaluate((e) => { e.scrollTop = 0; }); await shot('v3-stack');
  const snap = await p.evaluate(() => { const d = VectaSonic.snapshot('x'); return d.layers[0].stack.length + ' stacked, ' + d.layers[0].stackMode + ', attack ' + d.params[177] + ', jump type ' + d.params[125]; });
  console.log('preset snapshot keeps:', snap);
  await top('Code').click();
  // tempo lane
  await p.locator('#timeline button', { hasText: '+ Tempo lane' }).click(); await p.waitForTimeout(200);
  await p.evaluate(() => { const s = JSON.parse(VectaSonic.getState()); s.lanes = [{ a: 1, keys: [{ t: 0, v: 60, c: 'linear' }, { t: 8, v: 240, c: 'linear' }] }]; VectaSonic.setState(s); });
  await top(/^Play$/).click(); await p.waitForTimeout(1000); const b1 = await p.textContent('#tlpos'), t1 = await gp(1); await p.waitForTimeout(1500); const b2 = await p.textContent('#tlpos'), t2 = await gp(1);
  console.log('tempo lane: after 1 s at bar.beat', b1, 'tempo', t1.toFixed(0), '| after 2.5 s at', b2, 'tempo', t2.toFixed(0));
  await shot('v4-tempo'); await top(/^Stop$/).click();
  // MIDI map
  await tab(5); await p.fill('#midiCC', '21'); await p.selectOption('#midiDest', '178'); await p.locator('#insp button', { hasText: /^Map$/ }).click(); await p.waitForTimeout(150);
  await p.locator('#insp button', { hasText: 'Starter map' }).click(); await p.waitForTimeout(150);
  s = await st(); console.log('midi map entries:', Object.keys(s.midi).length, '| CC 21 →', s.midi[21], '| CC 7 →', s.midi[7]);
  await p.locator('#midiDest').scrollIntoViewIfNeeded(); await shot('v5-midi');
  // new shapes
  await tab(2); await p.click('.trio .src'); await p.waitForTimeout(400);
  console.log('library objects:', await p.locator('#lib .lt').count());
  await p.locator('#lib .lt', { hasText: 'Alien' }).first().scrollIntoViewIfNeeded(); await shot('v6-shapes');
  await p.locator('#lib .lt', { hasText: 'Flying saucer' }).first().click(); await p.waitForTimeout(900); await top('Solo').click(); await p.waitForTimeout(600); await shot('v7-saucer');
  // guide
  await tab(1); await p.locator('#insp button', { hasText: 'User guide' }).click(); await p.waitForTimeout(200);
  console.log('guide sections:', await p.locator('#modal section').count(), '| MIDI section paragraphs:', await p.locator('#modal section', { hasText: 'MIDI CONTROLLERS' }).locator('p').count());
  await p.locator('#modal section', { hasText: 'Starter map' }).scrollIntoViewIfNeeded(); await shot('v8-guide-midi');
  await p.locator('#modal button', { hasText: 'Close' }).click();
  // Init
  await p.evaluate(() => VectaSonic.loadPreset(VectaSonic.bank.filter((x) => x.name === 'Studio Ident')[0].data)); await p.waitForTimeout(400);
  await top('Presets').click(); await p.waitForTimeout(200); await shot('v9-presets');
  await p.locator('#modal .trio button', { hasText: /^Init$/ }).click(); await p.waitForTimeout(1500);
  s = await st();
  console.log('after Init: preset', s.preset, '| shapes', s.layers.map((l) => l.shape).join(','), '| lanes', s.lanes.length, '| pins', s.layers[0].pins.length, '| stack', s.layers[0].stack.length, '| imported', Object.keys(s.custom).length, '| midi kept', Object.keys(s.midi).length, '| fx', [120, 125, 130].map((a) => s.params[a]).join(','), '| tempo', s.params[1]);
  await p.waitForTimeout(600); await shot('v10-init');
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
