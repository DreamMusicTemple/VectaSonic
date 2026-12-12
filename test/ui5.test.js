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
  const notes = () => p.evaluate(() => JSON.stringify(JSON.parse(VectaSonic.getState()).layers.map((l) => l.notes.map((n) => [n.t, n.d, n.n].join('/')))));
  const loop = () => p.evaluate(() => JSON.stringify(JSON.parse(VectaSonic.getState()).loop));
  // open piano roll for layer 1 from the timeline block
  await p.locator('.tl-sec .pr', { hasText: 'Piano roll' }).first().click(); await p.waitForTimeout(300);
  console.log('roll open:', await p.locator('#roll').isVisible(), '| rows:', await p.locator('.rr').count(), '| keys:', await p.locator('.rk').count());
  const area = p.locator('.rl-area'); const bb = await area.boundingBox();
  const sc = await p.evaluate(() => { const s = document.querySelector('.rl-scroll'); return [s.scrollLeft, s.scrollTop]; });
  const X = (beat) => bb.x + beat * 50 + 3, Y = (n) => bb.y + (96 - n) * 18 + 9;
  // draw four notes: C4 E4 G4 C5, one beat each; last one dragged to 2 beats
  for (const [beat, n, len] of [[0, 60, 1], [1, 64, 1], [2, 67, 1], [3, 72, 2]]) { await p.mouse.move(X(beat), Y(n)); await p.mouse.down(); await p.mouse.move(X(beat + len) - 8, Y(n), { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(80); }
  console.log('drawn:', await notes());
  // select tool: move the first note up a tone and one beat later
  await p.locator('#roll button', { hasText: /^Select$/ }).click();
  await p.mouse.move(X(0) + 10, Y(60)); await p.mouse.down(); await p.mouse.move(X(5) + 10, Y(62), { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(100);
  console.log('moved:', await notes());
  // erase tool: remove the E
  await p.locator('#roll button', { hasText: /^Erase$/ }).click(); await p.mouse.click(X(1) + 10, Y(64)); await p.waitForTimeout(100);
  console.log('erased:', await notes());
  // loop bars 1-2 by dragging the roll's ruler
  const rr = await p.locator('#roll .tl-ruler').boundingBox();
  await p.mouse.move(rr.x + 20, rr.y + 10); await p.mouse.down(); await p.mouse.move(rr.x + 200 + 30, rr.y + 10, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(150);
  console.log('loop after ruler drag:', await loop(), '| button:', await p.locator('#roll button', { hasText: /^Loop/ }).textContent());
  await p.locator('#roll button', { hasText: /^Play$/ }).click();
  let lo = 99, hi = -1; for (let i = 0; i < 50; i++) { await p.waitForTimeout(100); const t = await p.textContent('#tlpos'); const bar = +t.split('.')[0]; lo = Math.min(lo, bar); hi = Math.max(hi, bar); }
  console.log('bars visited while looping (120 bpm, 5 s):', lo + '..' + hi);
  await shot('p1-roll');
  await p.locator('#roll button', { hasText: /^Close$/ }).click(); await p.waitForTimeout(200);
  // timeline: notes strip, dims, loop via timeline ruler bars 3-3
  await p.locator('#timeline button', { hasText: 'Full screen' }).click(); await p.waitForTimeout(200);
  await p.selectOption('#addLane0', { index: 2 }); await p.waitForTimeout(150);
  console.log('note strip rows:', await p.locator('.lane.nl').count(), '| note bars:', await p.locator('.nbar').count(), '| loop dims:', await p.locator('.loopdim').count());
  await shot('p2-timeline-loop');
  const tr = await p.locator('#timeline .tl-ruler').boundingBox();
  await p.mouse.click(tr.x + tr.width * (2.5 / 16), tr.y + 8); await p.waitForTimeout(150);
  console.log('one-bar loop from timeline:', await loop());
  await p.locator('#timeline button', { hasText: /^Loop/ }).click(); await p.waitForTimeout(100);
  console.log('loop toggled off:', await loop(), '| dims:', await p.locator('.loopdim').count());
  await p.locator('#timeline button', { hasText: 'Exit full screen' }).click();
  // preset round trip keeps notes + loop
  const snap = await p.evaluate(() => { const s = VectaSonic.snapshot('t'); return s.layers[0].notes.length + ' notes, loop ' + JSON.stringify(s.loop); });
  console.log('snapshot:', snap);
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})();
