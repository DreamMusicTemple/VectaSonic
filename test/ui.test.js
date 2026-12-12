const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2 });
  await ctx.route(/^https?:/, r => r.abort());
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.click('#startBtn');
  await p.waitForTimeout(1500);
  const shot = async (n) => p.screenshot({ path: path.resolve(__dirname, '../shots/' + n + '.png') });
  await shot('1-quad');
  console.log('audio mode check:', await p.evaluate(() => document.querySelector('#start').hidden));
  // stack view
  await p.click('#top .seg button:nth-child(2)'); await p.waitForTimeout(700); await shot('2-stack');
  // effects tab, choose an effect
  await p.click('#insp .tabs button:nth-child(3)'); await p.selectOption('#fxsel0', '1'); await p.waitForTimeout(300);
  await p.click('#insp .tabs button:nth-child(1)'); await p.waitForTimeout(200); await shot('3-global');
  // script layer
  await p.click('#top .seg button:nth-child(1)');
  await p.evaluate(() => { const t = document.querySelectorAll('.tile')[3]; t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  await p.click('#insp .tabs button:nth-child(2)'); await p.click('.trio .src'); await p.waitForTimeout(300); await shot('4-library'); await p.locator('#lib .seg button', { hasText: 'Mesh' }).click(); await p.waitForTimeout(200); await shot('4b-library-mesh'); console.log('mesh tiles:', await p.locator('#lib .lt').count()); await p.locator('#lib .lt', { hasText: 'Chinese dragon' }).click(); await p.waitForTimeout(900); await shot('4c-dragon-mesh'); await p.click('.trio .src'); await p.locator('#lib .seg button', { hasText: 'All' }).click();
  await p.locator('#lib .ph button', { hasText: 'Live code script' }).click(); await p.waitForTimeout(1200);
  console.log('script status:', await p.textContent('#codeFoot .status'));
  await p.fill('#codeText', 'vec2 point(float t) { return vec2(cos(t), sin(3*t) * foo); }'); await p.waitForTimeout(900);
  console.log('bad script status:', await p.textContent('#codeFoot .status'));
  await p.fill('#codeText', 'slider k(1, 6, 3);\nvec2 point(float t) { return vec2(0.8*cos(t), 0.8*sin(k*t + time)); }'); await p.waitForTimeout(900);
  console.log('fixed script status:', await p.textContent('#codeFoot .status'), '| sliders:', await p.locator('#codeFoot .row').count());
  // context menu + timeline lane + play
  await p.click('#insp .tabs button:nth-child(2)');
  await p.locator('#insp .fld').nth(4).click({ button: 'right' }); await p.waitForTimeout(200); await shot('5-menu');
  await p.click('#menu > button:first-of-type'); await p.waitForTimeout(200);
  console.log('lanes:', await p.locator('.lane').count());
  await p.locator('#timeline button', { hasText: /^Edit$/ }).click(); await p.waitForTimeout(150);
  const tr = p.locator('.lane .tr').first(); await tr.scrollIntoViewIfNeeded(); const bb = await tr.boundingBox();
  await p.mouse.click(bb.x + bb.width * 0.5, bb.y + 20); await p.waitForTimeout(200);
  await p.evaluate(() => { const r = document.querySelector('#kfv'); r.value = 900; r.dispatchEvent(new Event('input')); });
  console.log('keys on lane:', await p.locator('.key').count());
  await p.click('#top .play'); await p.waitForTimeout(1200);
  console.log('playhead pos:', await p.textContent('#tlpos'), '| RY now', await p.evaluate(() => VectaSonic.getParameter(408)));
  await shot('6-timeline-code');
  // fullscreen overlay
  await p.locator('#top button', { hasText: 'Full screen' }).click(); await p.waitForTimeout(800); await shot('7-fullscreen');
  await p.evaluate(() => { const r = document.querySelector('#opacity'); r.value = 15; r.dispatchEvent(new Event('input')); }); await p.waitForTimeout(500); await shot('8-fullscreen-15');
  await p.locator('#top button', { hasText: 'Hide all' }).click(); await p.waitForTimeout(600); await shot('9-clean');
  await p.mouse.click(600, 400); await p.waitForTimeout(200);
  console.log('panels back:', await p.evaluate(() => !document.body.classList.contains('hide')));
  // signal check
  console.log('state ok:', await p.evaluate(() => JSON.parse(VectaSonic.getState()).layers.length));
  // narrow
  await p.locator('#top button', { hasText: 'Exit full' }).click();
  await p.setViewportSize({ width: 400, height: 800 }); await p.waitForTimeout(600); await shot('10-phone');
  console.log('h-scroll:', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
