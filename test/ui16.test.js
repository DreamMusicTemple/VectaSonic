// 0.13: audio track (load, waveform, plays with the timeline), Mask effect, Grid position squares, Loops, Program chain, sharing as files
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
function wav(seconds, rate) {
  const n = Math.round(seconds * rate), b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { const env = i < rate * 2 ? 0.8 : 0.2; b.writeInt16LE(Math.round(32767 * env * Math.sin(2 * Math.PI * 220 * i / rate)), 44 + i * 4); b.writeInt16LE(Math.round(32767 * env * Math.cos(2 * Math.PI * 330 * i / rate)), 46 + i * 4); }
  return b;
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, acceptDownloads: true });
  await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  console.log('title:', await p.title());
  await p.click('#startBtn'); await p.waitForTimeout(800);
  // audio track
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Timeline/.test(x.textContent.trim())); if (b && !document.querySelector('#timeline .tl-head')) b.click(); });
  await p.waitForTimeout(300);
  await p.setInputFiles('#trackFile', { name: 'Test loop.wav', mimeType: 'audio/wav', buffer: wav(8, 22050) });
  await p.waitForSelector('.trkwave path', { timeout: 10000 });
  console.log('track:', await p.textContent('.tl-sec.trk'), '|', await p.textContent('.trklane .ll'));
  const dpath = await p.getAttribute('.trkwave path', 'd'); console.log('waveform points:', dpath.split('L').length);
  // play with a 1-bar loop and listen to the output
  const level = async () => p.evaluate(() => new Promise((res) => { const s = []; const f = () => { s.push(Scope ? 1 : 0); }; setTimeout(() => res(1), 50); }));
  await p.evaluate(() => { VectaSonic.setParameter(100 + 97, 0); for (let l = 0; l < 4; l++) VectaSonic.setParameter(100 + l * 100 + 97, 0); });
  await p.click('#timeline .tl-head button.play'); await p.waitForTimeout(1500);
  const heard = await p.evaluate(() => window.__vsPeak ? window.__vsPeak() : null);
  console.log('playing; output peak hook:', heard);
  await p.selectOption('#trackUse', '1'); await p.waitForTimeout(200); await p.selectOption('#trackLayer', '2'); await p.waitForTimeout(600);
  await p.screenshot({ path: path.resolve(__dirname, '../shots/audio-track.png') });
  await p.click('#timeline .tl-head button.play'); await p.waitForTimeout(200);
  // the track comes back after a reload (IndexedDB)
  await p.reload(); await p.click('#startBtn'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Timeline/.test(x.textContent.trim())); if (b && !document.querySelector('#timeline .tl-head')) b.click(); });
  await p.waitForTimeout(800);
  const after = await p.textContent('.tl-sec.trk'); console.log('after reload:', after); if (!/Test loop/.test(after)) errs.push('track not restored after reload');
  await p.click('#timeline .tl-sec.trk button:has-text("Remove")'); await p.waitForTimeout(300); console.log('removed:', await p.textContent('.tl-sec.trk'));
  // Mask effect on layer 2
  await p.evaluate(() => VectaSonic.setParameter(297, 1));
  await p.click('#insp .tabs button:nth-child(3)'); await p.waitForTimeout(200);
  const fxSel = p.locator('#insp select').first(); await fxSel.selectOption('26'); await p.waitForTimeout(300);
  console.log('mask effect controls:', (await p.locator('#insp .val').allTextContents()).slice(0, 5).join(' | '));
  await fxSel.selectOption('24'); await p.waitForTimeout(300);
  await p.fill('#squares0', 'A4, E 7, e7, H1'); await p.waitForTimeout(100);
  console.log('grid squares:', await p.locator('#squares0').locator('xpath=..').locator('.mono').textContent(), '| saved:', JSON.parse(await p.evaluate(() => VectaSonic.getState())).layers[0].grid[0]);
  await p.selectOption('#loops30', '3'); console.log('loops param 30 =', await p.evaluate(() => VectaSonic.getParameter(30)));
  await p.screenshot({ path: path.resolve(__dirname, '../shots/grid-position.png') });
  // program chain
  await p.click('#insp .tabs button:nth-child(1)'); await p.waitForTimeout(200);
  // drums: presets, pitch-envelope controls, and a double tap deleting a piano-roll note
  const drums = await p.evaluate(() => VectaSonic.bank.filter((b) => b.group === 'Drums').map((b) => b.name));
  console.log('drum presets:', drums.length, drums.join(', ')); if (drums.length !== 12) errs.push('drum presets');
  await p.click('#insp .tabs button:nth-child(2)'); await p.waitForTimeout(200);
  const pe = await p.locator('#insp').innerText(); if (!/Pitch drop/.test(pe) || !/Pitch time/.test(pe)) errs.push('pitch envelope controls'); console.log('pitch envelope controls:', /Pitch drop/.test(pe) && /Pitch time/.test(pe));
  await p.click('#insp .tabs button:nth-child(1)'); await p.waitForTimeout(200);
  const gt = await p.locator('#insp').innerText(); if (!/Pitch bend/.test(gt) || !/Bend range/.test(gt)) errs.push('bend controls'); console.log('bend controls:', /Pitch bend/.test(gt) && /Bend range/.test(gt));
  await p.evaluate(() => { const e = VectaSonic.bank.find((x) => x.name === 'Pitched kicks'); VectaSonic.loadPreset(e.data || e); }); await p.waitForTimeout(600);
  await p.locator('.tl-sec .pr', { hasText: 'Piano roll' }).first().click(); await p.waitForTimeout(400);
  const n0 = await p.locator('#roll .pn').count(); const nb = await p.locator('#roll .pn').first().boundingBox();
  await p.mouse.click(nb.x + 4, nb.y + nb.height / 2); await p.waitForTimeout(120); await p.mouse.click(nb.x + 4, nb.y + nb.height / 2); await p.waitForTimeout(300);
  const n1 = await p.locator('#roll .pn').count();
  const nb2 = await p.locator('#roll .pn').first().boundingBox(); await p.mouse.click(nb2.x + 4, nb2.y + nb2.height / 2); await p.waitForTimeout(700); await p.mouse.click(nb2.x + 4, nb2.y + nb2.height / 2); await p.waitForTimeout(300);
  const n2 = await p.locator('#roll .pn').count();
  console.log('double tap: notes', n0, '->', n1, '| two taps 0.7 s apart keep the note:', n2); if (n1 !== n0 - 1 || n2 !== n1) errs.push('double tap');
  await p.locator('#roll button', { hasText: /^Close$/ }).click(); await p.waitForTimeout(200);
  // Fly-through effect and presets
  await p.click('#insp .tabs button:nth-child(3)'); await p.waitForTimeout(200);
  await p.selectOption('#fxsel1', '27'); await p.waitForTimeout(150);
  const flyOpt = await p.locator('#fxsel1 option[value="27"]').textContent();
  const flyDef = await p.evaluate(() => { const b = 100 + 0 * 100, o = b + 20 + 1 * 5; return [VectaSonic.getParameter(o + 2), VectaSonic.getParameter(o + 3), VectaSonic.getParameter(o + 4), VectaSonic.getParameter(b + 90)]; });
  console.log('fly-through defaults:', flyDef.join(', ')); if (flyOpt !== 'Fly-through' || flyDef[0] !== 0.75) errs.push('fly-through effect');
  await p.selectOption('#fxsel1', '0'); await p.click('#insp .tabs button:nth-child(1)'); await p.waitForTimeout(200);
  const flyp = await p.evaluate(() => VectaSonic.bank.filter((b) => /^(Coil fly-through|Spring stream|Forming spirals|Mesh fly-through|Knights in flight)$/.test(b.name)).length);
  console.log('fly-through effect option:', flyOpt, '| presets:', flyp); if (flyp !== 5) errs.push('fly-through presets');
  // Global > Masks: which layer cuts each layer
  const mg = await p.locator('#maskGrid select').count(); const o1 = await p.locator('#maskBy1 option').allTextContents();
  await p.selectOption('#maskBy1', '3'); await p.selectOption('#maskBy2', '3'); const mp = await p.evaluate(() => [VectaSonic.getParameter(62), VectaSonic.getParameter(63)]);
  console.log('mask grid rows:', mg, '| layer 1 choices:', o1.join(', '), '| params 62, 63 =', mp.join(', '));
  if (mg !== 4 || o1.some((t) => /layer 1$/.test(t)) || mp[0] !== 3 || mp[1] !== 3) errs.push('mask grid');
  await p.selectOption('#maskBy1', '0'); await p.selectOption('#maskBy2', '0');
  const mpre = await p.evaluate(() => VectaSonic.bank.filter((b) => /^(Porthole|Lens over the city|Moon window)$/.test(b.name)).map((b) => b.name + ' ' + [62, 63, 64, 65].map((a) => b.data.params[a] || 0).join('')));
  console.log('mask presets:', mpre.join(' | ')); if (mpre.length !== 3) errs.push('mask presets missing');
  const mlib = await p.evaluate(() => VectaSonic.bank.filter((b) => /^(Porthole|Lens over the city|Moon window)$/.test(b.name)).map((b) => b.data.layers.map((l) => l.lib || '').join('/')));
  console.log('mask preset scripts:', mlib.join(' | '));
  await p.click('text=+ Add step'); await p.click('text=+ Add step'); await p.waitForTimeout(100);
  await p.selectOption('#chainItem1', 'script:Circle mask'); await p.selectOption('#chainBars0', '1'); await p.waitForTimeout(100);
  await p.evaluate(() => VectaSonic.setParameter(1, 240));
  await p.locator('#insp button', { hasText: /^Start$/ }).click(); await p.waitForTimeout(300);
  const s1 = await p.textContent('#chainStatus'); let s2 = ''; for (let k = 0; k < 40 && !/Step 2 of 2/.test(s2); k++) { await p.waitForTimeout(150); s2 = await p.textContent('#chainStatus'); }
  console.log('chain:', s1, '→', s2); if (!/Step 2 of 2/.test(s2)) errs.push('chain did not move on after 1 bar');
  await p.locator('#insp button', { hasText: /^Stop$/ }).click();
  // sharing is a file
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Presets/.test(x.textContent.trim())); b.click(); }); await p.waitForTimeout(300);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.click('text=Share current sound')]);
  const fn = dl.suggestedFilename(); const body = await (await dl.createReadStream()).toArray(); const txt = Buffer.concat(body).toString();
  console.log('shared file:', fn, '|', txt.length, 'bytes | format', JSON.parse(txt).format);
  console.log('no text box to copy:', await p.locator('#modal textarea').count() === 0);
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
