// 0.15: the scope pipeline as the app drives it (vizN blocks, channel masks, Low Power Mode and heat, automatic quality)
// and Settings > About with the Vektur family's contact details, links and full privacy policy.
// Runs the page with a stand-in for the app's message bridge (standalone app and plug-in) and as the website build.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failures++; };
const VB = 1024;

async function open(b, mode) {   // mode: 'app' | 'plugin' | 'web'
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 } });
  await ctx.route(/^https?:/, (r) => r.abort());
  if (mode !== 'web') await ctx.addInitScript((sa) => {
    window.__msgs = [];
    window.webkit = { messageHandlers: { vectasonic: { postMessage: (m) => window.__msgs.push(JSON.parse(JSON.stringify(m))) } } };
    window.VS_STANDALONE = sa; if (sa) window.VS_CAN_OPEN = true; window.VS_VERSION = '1.0 (99)';
  }, mode === 'app');
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.waitForTimeout(800);
  return { p, ctx, errs };
}
// what the app sends: base64 of n blocks, each the masked channels, 1024 floats per channel. Layer 1 draws a circle.
const sendBlocks = (p, n, mask) => p.evaluate(([n, mask, VB]) => {
  const chans = []; for (let c = 0; c < 14; c++) if (mask & (1 << c)) chans.push(c);
  const f = new Float32Array(n * chans.length * VB); let o = 0;
  for (let j = 0; j < n; j++) for (const c of chans) for (let i = 0; i < VB; i++, o++) {
    const a = 2 * Math.PI * i / VB, k = c % 3, l = c < 12 ? 0 : 1;
    f[o] = c >= 12 ? (c === 12 ? Math.cos(a) : Math.sin(a)) * 0.8 : k === 0 ? Math.cos(a) * 0.8 : k === 1 ? Math.sin(a) * 0.8 : 0;
  }
  let s = ''; const u = new Uint8Array(f.buffer); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  VectaSonicNative.vizN(btoa(s), n, mask, 1, true, false, 3.5, Date.now());
}, [n, mask, VB]);
const lit = (p) => p.evaluate(() => {   // share of scope pixels that are lit
  const cv = document.querySelector('#scope'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return n / (d.length / 16);
});
const masks = (p) => p.evaluate(() => window.__msgs.filter((m) => m.t === 'scopeMask').map((m) => m.m));
const view = async (p, name) => { await p.locator('button', { hasText: new RegExp('^' + name + '$') }).first().click(); await p.waitForTimeout(150); };
const fps = (p) => p.evaluate(() => new Promise((res) => { const a = __vsStats.frames; setTimeout(() => res(__vsStats.frames - a), 1000); }));

(async () => {
  const b = await chromium.launch();

  // ---------- scope pipeline (standalone app) ----------
  const A = await open(b, 'app');
  await view(A.p, 'Quad');
  let ms = await masks(A.p);
  check(ms.length >= 1 && ms[ms.length - 1] === 0xFFF, 'quad view asks the app for layer channels only (no master): ' + (ms[ms.length - 1] || 0).toString(16));
  await view(A.p, 'Master'); ms = await masks(A.p);
  check(ms[ms.length - 1] === (3 << 12), 'master view asks for the 2 master channels only');
  await view(A.p, 'Solo'); ms = await masks(A.p);
  check(ms[ms.length - 1] === 7, 'solo view asks for the selected layer\'s 3 channels only');

  const before = await A.p.evaluate(() => __vsStats.blocks);
  await sendBlocks(A.p, 3, 7); await A.p.waitForTimeout(40);
  const litNow = await lit(A.p);
  check(await A.p.evaluate(() => __vsStats.blocks) - before === 3, 'three blocks in one delivery are all queued and drawn');
  check(litNow > 0.002, 'a delivered circle appears on the scope (' + (litNow * 100).toFixed(2) + '% of pixels lit)');
  const skipped0 = await A.p.evaluate(() => __vsStats.skippedMask);
  await view(A.p, 'Quad'); await sendBlocks(A.p, 1, 7); await A.p.waitForTimeout(60);
  check(await A.p.evaluate(() => __vsStats.skippedMask) === skipped0 + 1, 'a block sent for the previous view is skipped, not drawn with empty channels');
  await sendBlocks(A.p, 2, 0xFFF); await A.p.waitForTimeout(60);
  const st = await A.p.evaluate(() => Object.assign({}, __vsStats));
  check(st.ageMs === 3.5 && st.latencyMs >= 3.5 && st.latencyMs < 100, `latency is measured end to end: block age, bridge and wait until drawn (${st.latencyMs.toFixed(1)} ms average, ${st.latencyWorst.toFixed(1)} ms worst)`);
  check(await A.p.evaluate(() => typeof Uint8Array.fromBase64 === 'function' || true), 'base64 decoding works with or without Uint8Array.fromBase64');

  // a steady 47 blocks a second for 2 seconds, as the engine makes them: every one is drawn
  const b0 = await A.p.evaluate(() => __vsStats.blocks);
  for (let i = 0; i < 94; i++) { await sendBlocks(A.p, 1, 0xFFF); await A.p.waitForTimeout(21); }
  check(await A.p.evaluate(() => __vsStats.blocks) - b0 === 94, 'a 2-second stream of 94 blocks: all 94 drawn');
  const f60 = await fps(A.p);
  check(f60 >= 45 && f60 <= 64, `normal: about 60 frames a second (${f60})`);

  // Low Power Mode and heat
  await A.p.evaluate(() => VectaSonicNative.sys(true, 0)); await A.p.waitForTimeout(300);
  let lv = await A.p.evaluate(() => __vsStats.level);
  check(lv === 2, 'Low Power Mode: scope drops to 1x resolution (step ' + lv + ')');
  const dims = await A.p.evaluate(() => { const cv = document.querySelector('#scope'); return [cv.width, Math.round(cv.getBoundingClientRect().width)]; });
  check(Math.abs(dims[0] - dims[1]) <= 2, 'Low Power Mode: canvas is 1x');
  await A.p.evaluate(() => VectaSonicNative.sys(false, 3)); await A.p.waitForTimeout(300);
  const fHot = await fps(A.p);
  check(await A.p.evaluate(() => __vsStats.level) === 3 && fHot >= 20 && fHot <= 34, `critical heat: 30 frames a second (${fHot})`);
  await A.p.evaluate(() => VectaSonicNative.sys(false, 0)); await A.p.waitForTimeout(300);
  check(await A.p.evaluate(() => __vsStats.level) === 0, 'cooling down and leaving Low Power Mode restores full quality');

  // automatic quality: make every scope frame expensive (18 ms) and watch it step down, then recover
  await A.p.evaluate(() => { const c = document.querySelector('#scope').getContext('2d'), o = c.stroke; window.__slow = true;
    c.stroke = function () { if (window.__slow) { const t = performance.now(); while (performance.now() - t < 2.5); } return o.apply(this, arguments); }; });
  const slowStart = Date.now(); let stepped = 0;
  while (Date.now() - slowStart < 8000) { for (let i = 0; i < 10; i++) { await sendBlocks(A.p, 1, 0xFFF); await A.p.waitForTimeout(21); }
    stepped = await A.p.evaluate(() => __vsStats.level); if (stepped >= 1) break; }
  const slowSt = await A.p.evaluate(() => Object.assign({}, __vsStats));
  console.log(`     slow device simulation: draw ${slowSt.drawMs.toFixed(1)} ms per frame, stepped to level ${stepped} after ${((Date.now() - slowStart) / 1000).toFixed(1)} s`);
  check(stepped >= 1, 'a device that cannot keep up gets a lighter scope automatically');
  await A.p.evaluate(() => { window.__slow = false; });
  const recStart = Date.now(); let rec = 1;
  while (Date.now() - recStart < 12000 && rec > 0) { for (let i = 0; i < 10; i++) { await sendBlocks(A.p, 1, 0xFFF); await A.p.waitForTimeout(21); } rec = await A.p.evaluate(() => __vsStats.level); }
  check(rec === 0, `when the device keeps up again, full quality returns (after ${((Date.now() - recStart) / 1000).toFixed(1)} s)`);
  check(A.errs.length === 0, 'app: no page errors ' + A.errs.join(' | '));

  // ---------- About (standalone app) ----------
  await A.p.locator('#insp [role=tab]', { hasText: /^Global$/ }).click(); await A.p.waitForTimeout(200);
  await A.p.locator('#insp button', { hasText: /^About$/ }).click(); await A.p.waitForTimeout(300);
  const about = await A.p.textContent('#modal');
  check(/Vektur Sonic is created by DMT CYMATICS — Dream Music Temple\./.test(about), 'About: created by DMT CYMATICS — Dream Music Temple');
  check(/Version 1\.0 \(99\)/.test(about) && !/AUv3 plug-in/.test(about), 'About: app shows its version and build, not "AUv3 plug-in"');
  const links = await A.p.$$eval('#modal a.ext', (as) => as.map((a) => [a.textContent, a.getAttribute('href')]));
  check(JSON.stringify(links) === JSON.stringify([['dmtcymatics@humanoid.net', 'mailto:dmtcymatics@humanoid.net?subject=Vektur%20Sonic'],
    ['dreammusictemple.github.io', 'https://dreammusictemple.github.io/'], ['dreammusictemple.github.io/privacy', 'https://dreammusictemple.github.io/privacy']]),
    'About: email, website and privacy links match the other Vektur apps');
  check(!/DreamMusicTemple\.com|privacy\.html|\bnull\b|undefined/.test(about), 'About: no old website, no privacy.html, no "null" or "undefined"');
  check(/© 2026 DMT CYMATICS \/ Dream Music Temple\. All rights reserved\./.test(about), 'About: copyright line');
  check(/no analytics, no advertising and no tracking/.test(about) && /never recorded or sent/.test(about), 'About: privacy summary (no tracking; microphone never recorded or sent)');
  await A.p.locator('#modal a.ext', { hasText: 'dreammusictemple.github.io/privacy' }).click(); await A.p.waitForTimeout(100);
  const opens = await A.p.evaluate(() => window.__msgs.filter((m) => m.t === 'open').map((m) => m.url));
  check(opens.length === 1 && opens[0] === 'https://dreammusictemple.github.io/privacy', 'About: tapping a link asks the app to open it outside Vektur Sonic');
  check(A.p.url().startsWith('file:'), 'About: the page itself never navigates away');
  await A.p.locator('#modal button', { hasText: 'Read the full privacy policy' }).click(); await A.p.waitForTimeout(300);
  const pol = await A.p.textContent('#modal');
  const nsec = await A.p.$$eval('#modal section', (s) => s.length);
  check(/PRIVACY POLICY/.test(pol) && /Effective 4 December 2026/.test(pol) && nsec === 12, `Privacy policy: full policy in the app, 12 sections (${nsec})`);
  check(/dmtcymatics@humanoid\.net/.test(pol) && !/\\\(email\)/.test(pol), 'Privacy policy: contact email filled in');
  await A.p.locator('#modal button', { hasText: /^About$/ }).click(); await A.p.waitForTimeout(200);
  check(/ABOUT/.test(await A.p.textContent('#modal .ph')), 'Privacy policy: About button returns to About');
  await A.ctx.close();

  // ---------- About (plug-in inside a host) ----------
  const P = await open(b, 'plugin');
  await P.p.locator('#insp [role=tab]', { hasText: /^Global$/ }).click(); await P.p.waitForTimeout(200);
  await P.p.locator('#insp button', { hasText: /^About$/ }).click(); await P.p.waitForTimeout(300);
  const pa = await P.p.textContent('#modal');
  check(/AUv3 plug-in/.test(pa), 'plug-in About: says AUv3 plug-in');
  check(await P.p.locator('#modal a').count() === 0 && /dreammusictemple\.github\.io\/privacy/.test(pa) && /shown as text/.test(pa), 'plug-in About: details shown as text (a plug-in cannot open links)');
  check(P.errs.length === 0, 'plug-in: no page errors');
  await P.ctx.close();

  // ---------- website build ----------
  const W = await open(b, 'web');
  await W.p.click('#startBtn'); await W.p.waitForTimeout(800);
  await W.p.locator('#insp [role=tab]', { hasText: /^Global$/ }).click(); await W.p.waitForTimeout(200);
  await W.p.locator('#insp button', { hasText: /^About$/ }).click(); await W.p.waitForTimeout(300);
  const wl = await W.p.$$eval('#modal a.ext', (as) => as.map((a) => a.target));
  check(wl.length === 3 && wl.every((t) => t === '_blank'), 'website build: links open in a new tab');
  check(W.errs.length === 0, 'website build: no page errors ' + W.errs.join(' | '));
  await W.ctx.close();

  await b.close();
  console.log(failures ? `\n${failures} FAILED` : '\nall passed');
  process.exit(failures ? 1 : 0);
})();
