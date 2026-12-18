// 0.16: Duplicate formations and Z motion, new Grid position moves, Explode, Cinematic, Polar warp,
// the new shapes (Tesseract, Wire head, Delta fighter), the new scripts and presets.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failures++; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 } }); await ctx.route(/^https?:/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html')); await p.click('#startBtn'); await p.waitForTimeout(800);
  await p.click('#insp .tabs button:nth-child(3)'); await p.waitForTimeout(200);
  const opts = await p.locator('#fxsel0 option').allTextContents();
  check(opts.length === 31 && opts.slice(-3).join('|') === 'Explode|Cinematic|Polar warp', 'effect list ends with Explode, Cinematic, Polar warp (' + (opts.length - 1) + ' effects)');
  await p.selectOption('#fxsel0', '1'); await p.waitForTimeout(250);
  let txt = await p.locator('#insp .card').first().innerText();
  check(/Count\s*2\b/.test(txt) && /Formation/.test(txt) && /Z motion\s*Off/.test(txt), 'Duplicate starts as 2 copies side by side in Formation, Z motion off');
  const dupMax = await p.evaluate(() => { VectaSonic.setParameter(122, 1); VectaSonic.setParameter(189, 3.5 / 8); return true; });
  await p.waitForTimeout(250); txt = await p.locator('#insp .card').first().innerText();
  check(dupMax && /Count\s*16/.test(txt) && /Ripple from centre/.test(txt), 'Duplicate reaches 16 copies with a Z motion pattern');
  await p.selectOption('#fxsel0', '24'); await p.waitForTimeout(200);
  await p.evaluate(() => VectaSonic.setParameter(122, 7.5 / 8)); await p.waitForTimeout(200);
  check(/Around the edge/.test(await p.locator('#insp .card').first().innerText()), 'Grid position offers Around the edge (and the other new moves)');
  for (const [v, name, def] of [['28', 'Explode', 0.5], ['29', 'Cinematic', 0.7], ['30', 'Polar warp', 1]]) {
    await p.selectOption('#fxsel0', v); await p.waitForTimeout(200);
    const t = await p.locator('#insp .card').first().innerText();
    const pv = await p.evaluate((v) => VectaSonic.getParameter(v === '28' ? 123 : v === '29' ? 124 : 122), v);
    check(t.includes(name) || (await p.locator('#fxsel0').inputValue()) === v, name + ' selected');
    check(Math.abs(pv - def) < 1e-6, name + ' gets its own starting settings');
  }
  await p.selectOption('#fxsel0', '29'); await p.waitForTimeout(150);
  await p.evaluate(() => VectaSonic.setParameter(122, 3.5 / 12)); await p.waitForTimeout(150);
  check(/Laser etch/.test(await p.locator('#insp .card').first().innerText()), 'Cinematic lists Laser etch');
  await p.selectOption('#fxsel0', '0');
  const lib = await p.evaluate(() => { const names = []; ScriptLib.forEach((c) => c.items.forEach((it) => names.push(it.name))); return names; });
  const want = ['Fractal generator', 'Attractor', 'Dimensional fold', 'Quantum drift', 'Harmonic resonator', 'Feedback tunnel', 'Particle emitter', 'Fractal zoom', 'Trench flight', 'Tesseract', 'Cube unfolding'];
  check(want.every((n) => lib.includes(n)), 'all 11 new scripts are in the library');
  const shapes = await p.evaluate(() => ['Tesseract', 'Wire head', 'Delta fighter', 'Wire head (mesh)'].map((n) => !!(Shapes.lib[n] && Shapes.lib[n].polys.length)));
  check(shapes.every(Boolean), 'Tesseract, Wire head (also as a mesh) and Delta fighter shapes exist');
  const presets = ['Trench run', 'Tesseract turning', 'Cube into a cross', 'Wire head', 'Lorenz butterfly', 'Snowflake morph', 'Endless fractal zoom', 'Cube formation', 'Sixteen hearts', 'Explode and return', 'Laser-etched title', 'Code rain', 'Polar tunnel'];
  for (const n of presets) {
    const ok = await p.evaluate((n) => { const e = VectaSonic.bank.find((x) => x.name === n); if (!e) return false; VectaSonic.loadPreset(e.data); return true; }, n);
    await p.waitForTimeout(900);
    const lit = await p.evaluate(() => { const cv = document.querySelector('#scope'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 60) k++; return k / (d.length / 16); });
    const bad = await p.evaluate(() => [...document.querySelectorAll('.err, .codeerr')].map((e) => e.textContent).filter((t) => t && t.trim()).join(' '));
    check(ok && lit > 0.002 && !bad, 'preset ' + n + ' loads and draws (' + (lit * 100).toFixed(2) + '% lit)' + (bad ? ' ' + bad : ''));
  }
  check(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(failures ? `\n${failures} FAILED` : '\nall passed'); process.exit(failures ? 1 : 0);
})();
