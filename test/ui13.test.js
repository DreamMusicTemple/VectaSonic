// Find fields in the presets window and the script library; every bank preset and script group is listed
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
  const vis = (sel) => p.locator(sel).evaluateAll((els) => els.filter((e) => e.offsetParent !== null).length);
  // presets
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Presets/.test(x.textContent.trim())); b.click(); });
  await p.waitForTimeout(300);
  const bank = await p.evaluate(() => VectaSonic.bank.length);
  const listed = await p.locator('#modal [data-find]').count();
  console.log('bank presets:', bank, '| listed rows:', listed, '| visible:', await vis('#modal [data-find]'));
  if (listed < bank) errs.push('not every bank preset is listed');
  await p.fill('#presetFind', 'sphere city'); await p.waitForTimeout(100);
  const sc = await p.locator('#modal [data-find]').evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
  console.log('find "sphere city":', sc.join(', '));
  if (sc.length !== 5) errs.push('preset find gave ' + sc.length);
  await p.fill('#presetFind', 'camera'); await p.waitForTimeout(100); console.log('find "camera" (group):', await vis('#modal [data-find]'));
  await p.fill('#presetFind', 'zzzz'); await p.waitForTimeout(100); console.log('find "zzzz":', await vis('#modal [data-find]'), '| message shown:', await p.locator('#modal .find-none').isVisible());
  await p.fill('#presetFind', 'dance'); await p.waitForTimeout(100);
  await p.screenshot({ path: path.resolve(__dirname, '../shots/find-presets.png') });
  await p.locator('#modal [data-find]:visible button').first().click(); await p.waitForTimeout(500);
  console.log('loaded:', await p.evaluate(() => JSON.parse(VectaSonic.getState()).preset));
  // the query is kept when the window opens again
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Presets/.test(x.textContent.trim())); b.click(); });
  await p.waitForTimeout(300); console.log('query kept:', await p.inputValue('#presetFind'), '| visible:', await vis('#modal [data-find]'));
  await p.fill('#presetFind', ''); await p.keyboard.press('Escape');
  // script library
  await p.evaluate(() => { document.querySelector('#modal').hidden = true; });
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Scripts'); b.click(); });
  await p.waitForTimeout(300);
  const heads = await p.locator('#modal section.fgroup .sec span').allTextContents();
  console.log('script groups:', heads.length, '| blank headings:', heads.filter((t) => !t.trim()).length);
  if (heads.some((t) => !t.trim())) errs.push('a script group has no heading');
  await p.fill('#scriptFind', 'impossible'); await p.waitForTimeout(100); console.log('find "impossible":', (await p.locator('#modal .srow:visible > button').allTextContents()).join(', '));
  await p.fill('#scriptFind', 'break dance'); await p.waitForTimeout(100); console.log('find "break dance" (desc):', (await p.locator('#modal .srow:visible > button').allTextContents()).join(', '));
  await p.fill('#scriptFind', 'camera'); await p.waitForTimeout(100); console.log('find "camera":', (await p.locator('#modal .srow:visible > button').allTextContents()).join(', '));
  await p.screenshot({ path: path.resolve(__dirname, '../shots/find-scripts.png') });
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
