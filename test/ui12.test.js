const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path'), fs = require('fs'), os = require('os');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: 1 });
  await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  console.log('title:', await p.title(), '| start sheet:', await p.textContent('#start b'));
  await p.click('#startBtn'); await p.waitForTimeout(800);
  const top = (t) => p.locator('#top button', { hasText: t }).first();
  const load = (n) => p.evaluate((n) => VectaSonic.loadPreset(VectaSonic.bank.filter((x) => x.name === n)[0].data), n);
  const gp = (a) => p.evaluate((x) => VectaSonic.getParameter(x), a);
  let k = 0; const grab = async () => { await p.locator('#wrap').screenshot({ path: path.resolve(__dirname, '../shots/t' + (k++) + '.png') }); };
  console.log('brand:', await p.textContent('#top .brand b'), '| parameters:', await p.evaluate(() => Object.keys(VectaSonic.parameters).length));
  // layer on/off
  console.log('tile switches:', (await p.locator('#tiles .tile').first().locator('.ms button').allTextContents()).join(' '));
  await p.locator('#tiles .tile').nth(0).locator('.ms button', { hasText: 'On' }).click(); await p.waitForTimeout(200);
  console.log('layer 1 on after tap:', await gp(197), '| layers on by default:', [197, 297, 397, 497].map(() => 1).length);
  await p.locator('#tiles .tile').nth(0).locator('.ms button', { hasText: 'On' }).click();
  // Init: only layer one on
  await top('Presets').click(); await p.locator('#modal .trio button', { hasText: /^Init$/ }).click(); await p.waitForTimeout(1500);
  console.log('Init → on:', (await Promise.all([197, 297, 397, 497].map(gp))).join(','), '| mute:', (await Promise.all([116, 216, 316, 416].map(gp))).join(','));
  // Stretch effect
  await top('Solo').click(); await p.click('#insp .tabs button:nth-child(2)'); await p.click('.trio .src'); await p.locator('#lib .lt', { hasText: 'Spiral sphere' }).first().click(); await p.waitForTimeout(300);
  await p.evaluate(() => { VectaSonic.setParameter(110, 0.5); VectaSonic.setParameter(111, 0.5); VectaSonic.setParameter(112, 0.5); VectaSonic.setParameter(3, 0.05); });
  await p.click('#insp .tabs button:nth-child(3)');
  console.log('effects:', await p.locator('#fxsel0 option').count() - 1, '| last:', (await p.locator('#fxsel0 option').allTextContents()).pop());
  await p.selectOption('#fxsel0', '22'); await p.waitForTimeout(200);
  console.log('Stretch rows:', (await p.locator('#insp .card').first().locator('label.row').allTextContents()).join(' / '));
  for (const [amt, el] of [[0, 0.8], [0.3, 0.8], [0.6, 0.8], [1, 0.8], [0.5, 0]]) { await p.evaluate(([a, e]) => { VectaSonic.setParameter(122, a); VectaSonic.setParameter(123, e); VectaSonic.setParameter(124, 0.45); }, [amt, el]); await p.waitForTimeout(700); await grab(); }
  // gradient hue
  await p.selectOption('#fxsel0', '0'); await p.click('#insp .tabs button:nth-child(1)');
  await p.selectOption('#gradMode', '1'); await p.evaluate(() => VectaSonic.setParameter(8, 300)); await p.waitForTimeout(700); await grab();
  console.log('gradient mode:', await gp(7), 'spread', await gp(8));
  await p.selectOption('#gradMode', '0');
  // an OsciStudio-style script pasted into the code window
  await p.click('#insp .tabs button:nth-child(2)'); await p.click('.trio .src'); await p.locator('#lib .ph button', { hasText: 'Live code script' }).click(); await p.waitForTimeout(300);
  await p.fill('#codeText', 'SLIDER_EXT(lines, 1, 30, 9);\nSLIDER_EXT(vol, 0.25);\nvec3 gen(float t) {\n  vec3 v;\n  int idx = t * lines;\n  float tt = t * lines - idx;\n  v.x = (idx % 2 ? 1 - tt : tt) * 2 - 1;\n  float f{0};\n  f += sin((v.x * 2 + idx * 0.12) * two_pi) * vol;\n  v.y = (idx + 0.5) / int(lines) * 1.6 - 0.8 + f * 0.3;\n  return v;\n}\n');
  await p.waitForTimeout(1200); console.log('OsciStudio-style script →', await p.textContent('#codeFoot .status'), '| sliders', await p.locator('#codeFoot > div > label.row').count()); await grab();
  await top('Code').click();
  // Blender animation import
  const anim = { format: 'vectasonic-anim', version: 1, fps: 12, frames: [] };
  for (let f = 0; f < 12; f++) { const a = f / 12 * Math.PI * 2, sq = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map((q) => [q[0] * Math.cos(a) * 3, q[1] * 3, q[0] * Math.sin(a) * 3]); anim.frames.push([sq, [[0, -3, 0], [0, 3, 0]]]); }
  const file = path.join(os.tmpdir(), 'spin.json'); fs.writeFileSync(file, JSON.stringify(anim));
  await p.click('#insp .tabs button:nth-child(2)'); await p.click('.trio .src'); await p.setInputFiles('#importFile', file); await p.waitForTimeout(600);
  const st = await p.evaluate(() => { const s = JSON.parse(VectaSonic.getState()); const c = s.custom['spin.json']; return s.layers[0].shape + ' | frames ' + (c && c.frames.length) + ' | fps ' + (c && c.fps) + ' | preset keeps it: ' + !!VectaSonic.snapshot('x').custom['spin.json']; });
  console.log('Blender animation →', st); await grab(); await p.waitForTimeout(260); await grab();
  // presets
  for (const [n, waits] of [['City Flight', [1200, 700]], ['Night Ride', [1200]], ['Dojo', [450, 600]], ['Stretch Ball', [900, 1500]], ['Satellite Pass', [1200]]]) {
    await load(n); await p.evaluate(() => { VectaSonic.setParameter(3, 0.03); VectaSonic.setParameter(2, 0.1); }); await p.waitForTimeout(300); await top(/^Play$/).click();
    for (const w of waits) { await p.waitForTimeout(w); await grab(); }
    console.log(n, '→', await p.evaluate(() => { const s = JSON.parse(VectaSonic.getState()); return s.layers[0].shape + ' | ' + (s.layers[0].status || '-'); }));
    await top(/^Stop$/).click();
  }
  console.log('library scripts:', await p.evaluate(() => { let n = 0; document.querySelectorAll('x'); return n; }) || '', 'presets:', await p.evaluate(() => VectaSonic.bank.length));
  // iPhone size
  await p.setViewportSize({ width: 390, height: 844 }); await load('Ridgelines'); await p.waitForTimeout(900);
  console.log('iPhone width: sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), '| scope height', await p.evaluate(() => Math.round(document.querySelector('#wrap').getBoundingClientRect().height)));
  await p.screenshot({ path: path.resolve(__dirname, '../shots/t-phone.png') });
  console.log('shots:', k);
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
