#!/usr/bin/env python3
"""Builds dist/index.html (standalone, GitHub Pages ready) and dist/artifact.html (fragment for publishing)."""
import pathlib
root = pathlib.Path(__file__).parent
src = root / 'src'
rd = lambda n: (src / n).read_text()
js = '\n'.join(rd(n) for n in ['engine.js', 'shapes.js', 'scripts.js', 'privacy.js', 'ui1.js', 'ui2.js']).replace('</script', '<\\/script')
head = '''<title>Vektur Sonic</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=DM+Mono:wght@400;500&family=Orbitron:wght@700&family=Audiowide&family=Michroma&family=Syncopate:wght@700&family=Oxanium:wght@700&display=swap">
<style>
''' + rd('style.css') + '</style>\n'
body = '''<div id="wrap"><canvas id="scope" aria-label="Oscilloscope display"></canvas><div id="vig"></div><div id="tiles"></div></div>
<div id="app">
  <header id="top" class="panel"></header>
  <aside id="code" class="panel" aria-label="Live code"></aside>
  <div id="slot"></div>
  <aside id="insp" class="panel" aria-label="Controls"></aside>
  <footer id="bot" class="panel"><div id="keys"></div><div id="timeline"></div></footer>
</div>
<div id="menu" hidden></div>
<div id="lib" hidden></div>
<div id="modal" hidden></div>
<div id="start"><div class="sheet">
  <small>DREAM MUSIC TEMPLE</small><b>VEKTUR SONIC</b>
  <p class="note">Oscilloscope music synth. Left channel draws X, right channel draws Y. Turn your volume down before you start.</p>
  <button type="button" id="startBtn">Start</button>
  <p class="note" id="startMsg" role="status"></p>
</div></div>
<script>
''' + js + '\n</script>\n'
dist = root / 'dist'
dist.mkdir(exist_ok=True)
(dist / 'artifact.html').write_text(head + body)
(dist / 'index.html').write_text('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black">\n' + head + '</head>\n<body>\n' + body + '</body>\n</html>\n')
print('built', (dist / 'index.html').stat().st_size, 'bytes')
