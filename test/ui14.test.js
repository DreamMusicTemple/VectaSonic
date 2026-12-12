// Long-press opens the keyframe window: add, move and delete keyframes, and pick an LFO for the control
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: false });
  await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.click('#startBtn'); await p.waitForTimeout(800);
  const st = () => p.evaluate(() => JSON.parse(VectaSonic.getState()));
  await p.click('#insp .tabs button:nth-child(2)'); await p.waitForTimeout(200);
  // long-press the Level slider's label
  const lab = p.locator('#p100insp').locator('xpath=..').locator('.lab'); const bb = await lab.boundingBox();
  await p.mouse.move(bb.x + 10, bb.y + 8); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up(); await p.waitForTimeout(200);
  const title = await p.locator('#modal .ph b.big').first().textContent();
  console.log('long-press opens:', title, '|', await p.locator('#modal .ph .mono').first().textContent());
  if (title !== 'KEYFRAMES') errs.push('long-press did not open the keyframe window');
  const kb = await p.locator('#kfLane').boundingBox();
  const tap = async (fx, fy) => { await p.mouse.click(kb.x + kb.width * fx, kb.y + kb.height * fy); await p.waitForTimeout(120); };
  await tap(0.02, 0.2); await tap(0.5, 0.8); await tap(0.75, 0.4);
  let s = await st(), ln = s.lanes.find((l) => l.a === 100);
  console.log('keys after three taps:', ln ? ln.keys.map((k) => k.t + '@' + k.v.toFixed(2)).join(' ') : 'none');
  if (!ln || ln.keys.length !== 3) errs.push('keyframes were not added');
  // drag the middle key to a later time
  await p.mouse.move(kb.x + kb.width * 0.5, kb.y + kb.height * 0.8); await p.mouse.down(); await p.mouse.move(kb.x + kb.width * 0.6, kb.y + kb.height * 0.3, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(150);
  s = await st(); ln = s.lanes.find((l) => l.a === 100); console.log('after drag:', ln.keys.map((k) => k.t + '@' + k.v.toFixed(2)).join(' '));
  await p.click('#modal .seg button:nth-child(3)'); await p.waitForTimeout(100);
  s = await st(); console.log('curve of selected key:', s.lanes.find((l) => l.a === 100).keys.map((k) => k.c).join(','));
  // double-tap the last key to delete it
  await p.mouse.dblclick(kb.x + kb.width * 0.75, kb.y + kb.height * 0.4); await p.waitForTimeout(150);
  s = await st(); ln = s.lanes.find((l) => l.a === 100); console.log('after double-tap delete:', ln.keys.length, 'keys');
  if (ln.keys.length !== 2) errs.push('double-tap did not delete');
  // LFO quick choice
  await p.locator('#modal button', { hasText: /^LFO 2/ }).click(); await p.waitForTimeout(150);
  s = await st(); console.log('LFO 2 on:', s.lfos[1].on, '| dests:', JSON.stringify(s.lfos[1].dests), '| amount slider:', await p.locator('#kfAmt1').count());
  if (!s.lfos[1].dests.some((d) => d.a === 100)) errs.push('LFO not assigned');
  await p.selectOption('#kfShape1', '1'); await p.selectOption('#kfDiv1', '10'); await p.fill('#kfAmt1', '40'); await p.locator('#kfAmt1').dispatchEvent('input');
  s = await st(); console.log('LFO 2 shape/div/amt:', s.lfos[1].shape, s.lfos[1].div, s.lfos[1].dests[0].amt);
  await p.screenshot({ path: path.resolve(__dirname, '../shots/keyframes.png') });
  await p.locator('#modal button', { hasText: /^LFO 2/ }).click(); await p.waitForTimeout(150);
  s = await st(); console.log('LFO 2 tapped again, dests:', s.lfos[1].dests.length); if (s.lfos[1].dests.length) errs.push('LFO not removed');
  // right-click still gives the quick menu, with a way into the window
  await p.click('#modal .ph button'); await p.waitForTimeout(150);
  await p.locator('#insp .fld').nth(4).click({ button: 'right' }); await p.waitForTimeout(150);
  console.log('right-click menu:', (await p.locator('#menu > button').allTextContents()).join(' | '));
  await p.locator('#menu button', { hasText: 'Keyframes and LFOs' }).click(); await p.waitForTimeout(150);
  console.log('menu opens:', await p.locator('#modal .ph .mono').first().textContent());
  // the switch case: no LFO for On/Off controls
  await p.click('#modal .ph button');
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
