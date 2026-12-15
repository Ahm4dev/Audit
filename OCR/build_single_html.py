#!/usr/bin/env python3
"""Build a single self-contained HTML file: every library in ./libs is embedded in the page.

Usage:  python3 build_single_html.py [source.html] [output.html ...]
Defaults: source = index.html, outputs = index.html and doc-rebuilder.html.

The libraries are stored as base64 (gzip-compressed when it helps) inside
<script type="application/x-docrebuild-lib" data-name="..."> blocks placed between
the EMBEDDED-LIBS markers. Running the script again replaces those blocks, so it can be
re-run after any change to the page or to ./libs.
"""
import base64, gzip, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
LIBS = os.path.join(HERE, 'libs')
BEGIN, END = '<!--EMBEDDED-LIBS-BEGIN-->', '<!--EMBEDDED-LIBS-END-->'

# the non-SIMD core is only needed by browsers that also lack DecompressionStream, so it is left out
SKIP = {'manifest.json', 'tesseract-core/tesseract-core-lstm.wasm.js'}


def files():
    for root, _, names in os.walk(LIBS):
        for n in sorted(names):
            full = os.path.join(root, n)
            rel = os.path.relpath(full, LIBS).replace(os.sep, '/')
            if rel in SKIP or n.startswith('.'):
                continue
            yield rel, full


def block(rel, data):
    gz = '0'
    if not rel.endswith('.gz'):
        packed = gzip.compress(data, 9, mtime=0)
        if len(packed) < len(data):
            data, gz = packed, '1'
    b64 = base64.b64encode(data).decode('ascii')
    return f'<script type="application/x-docrebuild-lib" data-name="{rel}" data-gz="{gz}">{b64}</script>\n'


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'index.html')
    outs = sys.argv[2:] or [os.path.join(HERE, 'index.html'), os.path.join(HERE, 'doc-rebuilder.html')]
    html = open(src, encoding='utf-8').read()
    html = re.sub(re.escape(BEGIN) + r'.*?' + re.escape(END) + r'\n?', '', html, flags=re.S)
    parts = [BEGIN + '\n']
    for rel, full in files():
        parts.append(block(rel, open(full, 'rb').read()))
    parts.append(END + '\n')
    i = html.index('<script>')  # the app script reads the blocks at start-up, so they go before it
    html = html[:i] + ''.join(parts) + html[i:]
    for o in outs:
        with open(o, 'w', encoding='utf-8', newline='\n') as f:
            f.write(html)
        print(f'{o}: {os.path.getsize(o) / 1e6:.1f} MB, {len(parts) - 2} embedded files')


if __name__ == '__main__':
    main()
