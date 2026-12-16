// 0.14: native-app behaviour of the bundled interface — Global > Power (Battery saver, Keep screen awake), the scope's
// draw-rate cap, the Sample rate section hidden in the app, and no browser-only wording anywhere a user can read.
// Runs the page twice with a stand-in for the app's message bridge: once as the standalone app, once as the plug-in.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failures++; };

async function open(b, standalone) {
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 } });
  await ctx.route(/^https?:/, (r) => r.abort());
  await ctx.addInitScript((sa) => {
    window.__msgs = [];
    window.webkit = { messageHandlers: { vectasonic: { postMessage: (m) => window.__msgs.push(JSON.parse(JSON.stringify(m))) } } };
    window.VS_STANDALONE = sa;
  }, standalone);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.waitForTimeout(800);
  await p.locator('#insp [role=tab]', { hasText: /^Global$/ }).click(); await p.waitForTimeout(300);
  return { p, ctx, errs };
}
const power = (p) => p.evaluate(() => window.__msgs.filter((m) => m.t === 'power'));
const pressed = (p, label) => p.locator('#insp button', { hasText: label }).first().getAttribute('aria-pressed');
// full-canvas fills of the scope in one second = frames drawn
const drawRate = (p) => p.evaluate(() => new Promise((res) => {
  const cv = document.querySelector('canvas'); const c = cv.getContext('2d'); const orig = c.fillRect; let n = 0;
  c.fillRect = function (x, y, w, h) { if (w >= cv.width && h >= cv.height) n++; return orig.apply(this, arguments); };
  setTimeout(() => { c.fillRect = orig; res(n); }, 1000);
}));

(async () => {
  const b = await chromium.launch();

  // ---------- standalone app ----------
  const A = await open(b, true);
  let msgs = await power(A.p);
  check(msgs.length >= 1 && msgs[msgs.length - 1].saver === false && msgs[msgs.length - 1].awake === false, 'app: power settings sent to the app on start (both off)');
  check(await A.p.locator('#insp .sec', { hasText: /^Power$/ }).count() === 1, 'app: Global has a Power section');
  check(await A.p.locator('#insp button', { hasText: 'Keep screen awake' }).count() === 1, 'app: Keep screen awake is offered');
  check(await A.p.locator('#insp .sec', { hasText: /^Sample rate$/ }).count() === 0, 'app: Sample rate section is hidden (iOS sets the rate)');
  check(!/\bnull\b/.test(await A.p.textContent('#insp')), 'app: no stray "null" text in the Global panel');

  const normal = await drawRate(A.p);
  await A.p.locator('#insp button', { hasText: 'Battery saver' }).click(); await A.p.waitForTimeout(300);
  msgs = await power(A.p);
  check(msgs[msgs.length - 1].saver === true, 'app: Battery saver on is sent to the app');
  check(await pressed(A.p, 'Battery saver') === 'true', 'app: Battery saver button shows as on');
  const saver = await drawRate(A.p);
  console.log(`     scope frames per second: normal ${normal}, battery saver ${saver}`);
  check(normal >= 45 && normal <= 64, 'app: scope draws at most about 60 frames a second');
  check(saver >= 20 && saver <= 34, 'app: Battery saver draws about 30 frames a second');
  const dims = await A.p.evaluate(() => { const cv = document.querySelector('canvas'); const r = cv.getBoundingClientRect(); return [cv.width, Math.round(r.width)]; });
  check(Math.abs(dims[0] - dims[1]) <= 2, 'app: Battery saver draws at 1x resolution');

  await A.p.locator('#insp button', { hasText: 'Keep screen awake' }).click(); await A.p.waitForTimeout(300);
  msgs = await power(A.p);
  check(msgs[msgs.length - 1].awake === true, 'app: Keep screen awake on is sent to the app');
  const state = JSON.parse(await A.p.evaluate(() => VectaSonic.getState()));
  check(state.ui.saver === true && state.ui.awake === true, 'app: both settings are kept in the saved state');
  // a restored state (as after reopening) sends the settings again
  await A.p.evaluate((s) => { window.__msgs = []; VectaSonicNative.setState(s); }, JSON.stringify(state));
  msgs = await power(A.p);
  check(msgs.length === 1 && msgs[0].saver === true && msgs[0].awake === true, 'app: settings are re-sent after a state is restored');
  // settings saved by an older version (no power keys) load with both off
  const older = JSON.parse(JSON.stringify(state)); delete older.ui.saver; delete older.ui.awake;
  await A.p.evaluate((s) => { window.__msgs = []; VectaSonicNative.setState(s); }, JSON.stringify(older));
  msgs = await power(A.p);
  check(msgs.length === 1 && msgs[0].saver === false && msgs[0].awake === false, 'app: older saved settings load with both off');

  // wording: nothing a user reads mentions a browser, computer or web version
  await A.p.locator('#insp [role=tab]', { hasText: /^Global$/ }).click(); await A.p.waitForTimeout(300);
  await A.p.locator('#insp button', { hasText: 'User guide' }).click(); await A.p.waitForTimeout(400);
  const text = await A.p.evaluate(() => document.body.innerText);
  const bad = text.match(/\b(web version|web app|browser|computer|internet connection|this page|web page|website)\b/gi) || [];
  check(bad.length === 0, 'app: no browser or web-version wording in the interface or user guide' + (bad.length ? ' (found: ' + [...new Set(bad)].join(', ') + ')' : ''));
  check(!/Vecta Vortex/.test(text), 'app: the companion app is called Vektur Vortex');
  check(A.errs.length === 0, 'app: no page errors' + (A.errs.length ? ': ' + A.errs.join(' | ') : ''));
  await A.ctx.close();

  // ---------- inside a host (plug-in) ----------
  const P = await open(b, false);
  check(await P.p.locator('#insp button', { hasText: 'Keep screen awake' }).count() === 0, 'plug-in: Keep screen awake is not offered (the host decides)');
  check(await P.p.locator('#insp button', { hasText: 'Battery saver' }).count() === 1, 'plug-in: Battery saver is offered');
  check(/host decides when the screen sleeps/.test(await P.p.textContent('#insp')), 'plug-in: explains that the host controls screen sleep');
  check(P.errs.length === 0, 'plug-in: no page errors');
  await P.ctx.close();

  await b.close();
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
  process.exit(failures ? 1 : 0);
})();
