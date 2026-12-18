// 0.17: drawing notes in the piano roll edits only the notes (no rebuild of the roll, timeline or inspector per note),
// and the playhead does not restyle the whole timeline every frame.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failures++; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 } }); await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html')); await p.click('#startBtn'); await p.waitForTimeout(800);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Timeline/.test(x.textContent.trim())); if (b && !document.querySelector('#timeline .tl-head')) b.click(); }); await p.waitForTimeout(300);
  await p.locator('.tl-sec .pr', { hasText: 'Piano roll' }).first().click(); await p.waitForTimeout(400);
  await p.evaluate(() => { window.__keys = document.querySelector('#roll .rl-keys'); window.__tl = document.querySelector('#timeline .tl-head'); window.__insp = document.querySelector('#insp').firstElementChild; });
  const sc = await p.locator('#roll .rl-scroll').boundingBox();
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) { const x = sc.x + 140 + i * 30, y = sc.y + 120 + (i % 6) * 18; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 12, y); await p.mouse.up(); }
  const ms = Date.now() - t0;
  const same = await p.evaluate(() => [window.__keys === document.querySelector('#roll .rl-keys'), window.__tl === document.querySelector('#timeline .tl-head'), window.__insp === document.querySelector('#insp').firstElementChild]);
  const n = await p.locator('#roll .pn').count(), label = await p.locator('#roll .rl-head').innerText();
  check(n === 20 && /20 notes/.test(label), 'twenty notes drawn and counted (' + n + ')');
  check(same[0], 'the piano roll keeps its rows and keys while notes are drawn (no rebuild per note)');
  check(same[1] && same[2], 'the timeline and inspector are not rebuilt on every note');
  await p.waitForTimeout(1000);
  check(await p.evaluate(() => window.__tl !== document.querySelector('#timeline .tl-head')), 'the timeline catches up once drawing pauses');
  const notesLane = await p.evaluate(() => JSON.parse(VectaSonic.getState()).layers[0].notes.length);
  check(notesLane === 20, 'all twenty notes are in the saved project');
  console.log('     20 notes drawn in ' + ms + ' ms including the simulated touches');
  // double tap deletes; Delete note shows only with a selection
  const nb = await p.locator('#roll .pn').first().boundingBox();
  await p.mouse.click(nb.x + 3, nb.y + nb.height / 2); await p.waitForTimeout(80);
  check(await p.locator('#roll button', { hasText: 'Delete note' }).isVisible(), 'Delete note shows for a selected note');
  await p.mouse.click(nb.x + 3, nb.y + nb.height / 2); await p.waitForTimeout(200);
  check(await p.locator('#roll .pn').count() === 19 && !(await p.locator('#roll button', { hasText: 'Delete note' }).isVisible()), 'double tap deletes the note');
  // playhead: only the playhead lines carry the position
  await p.evaluate(() => { const b = [...document.querySelectorAll('#roll button')].find((x) => x.textContent === 'Play'); b.click(); }); await p.waitForTimeout(700);
  const ph = await p.evaluate(() => [document.querySelector('#tlbody').style.getPropertyValue('--ph'), document.querySelector('#tlbody .playhead').style.getPropertyValue('--ph'), document.getElementById('rlph').style.transform]);
  check(ph[0] === '' && +ph[1] > 0 && /translateX/.test(ph[2]), 'while playing, only the playheads move');
  check(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(failures ? `\n${failures} FAILED` : '\nall passed'); process.exit(failures ? 1 : 0);
})();
