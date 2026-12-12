#!/bin/sh
# Copies the current web interface into the native project. Run after every change to the web version.
# The native copy uses the fonts bundled in Kit/Web (open-licence, see FONT-LICENSE-*.txt) instead of
# Google Fonts, so the app makes no network request and text objects work offline.
set -e
cd "$(dirname "$0")/.."
python3 build.py
mkdir -p native/Kit/Web
python3 - <<'EOF'
import re, pathlib
src = pathlib.Path('dist/index.html').read_text()
faces = [
    ('Barlow Condensed', 'BarlowCondensed-Medium.ttf', '500'),
    ('Barlow Condensed', 'BarlowCondensed-SemiBold.ttf', '600'),
    ('Barlow Condensed', 'BarlowCondensed-Bold.ttf', '700'),
    ('DM Mono', 'DMMono-Regular.ttf', '400'),
    ('DM Mono', 'DMMono-Medium.ttf', '500'),
    ('Orbitron', 'Orbitron-Variable.ttf', '400 900'),
    ('Audiowide', 'Audiowide-Regular.ttf', '400'),
    ('Michroma', 'Michroma-Regular.ttf', '400'),
    ('Syncopate', 'Syncopate-Bold.ttf', '700'),
    ('Oxanium', 'Oxanium-Variable.ttf', '200 800'),
]
css = '<style>\n' + ''.join(
    "@font-face{font-family:'%s';src:url('%s') format('truetype');font-weight:%s;font-style:normal;font-display:swap}\n" % f
    for f in faces) + '</style>'
out, n = re.subn(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">', css, src)
if n != 1:
    raise SystemExit('sync_web.sh: Google Fonts link not found exactly once in dist/index.html')
if 'googleapis' in out or 'gstatic' in out:
    raise SystemExit('sync_web.sh: a remote font reference is still in the native page')
pathlib.Path('native/Kit/Web/index.html').write_text(out)
EOF
echo "Copied dist/index.html to native/Kit/Web/index.html (bundled fonts)"
