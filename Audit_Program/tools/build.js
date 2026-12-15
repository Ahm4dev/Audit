#!/usr/bin/env node
/**
 * Audit-Plus — build a single self-contained HTML file from the multi-file source.
 *
 *   node tools/build.js                  → dist/Audit-Plus-standalone.html  (light: gzip-packed, ~2 MB)
 *   node tools/build.js out/my.html      → custom output path
 *   node tools/build.js --plain          → classic build: every script inlined as plain text (~5.4 MB)
 *
 * No dependencies (uses Node's built-in zlib). index.html is the single source of truth for ORDER:
 * every <link rel="stylesheet"> and <script src> is inlined in the order it appears.
 * Relative url(...) references inside CSS (fonts) are inlined as base64 data URIs.
 *
 * Light build:
 *  - CSS and js/init/* stay plain (first paint, theme before render).
 *  - All other scripts are gzip-compressed into one base64 block (<script type="text/x-ap-gz" id="ap-core">)
 *    that a ~1 KB loader inflates with the browser's DecompressionStream and runs IN ORDER as classic
 *    scripts (same shared global scope and the same strict / sloppy grouping as the plain build).
 *  - The English phrase dictionary (js/v10/71-i18n-dict.js, ~2.8 MB) is packed separately as JSON and inflated
 *    only when the interface is switched to English (see XT.init in js/v10/70-i18n-engine.js).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const vm = require('vm');

const args = process.argv.slice(2);
const PLAIN = args.includes('--plain');
const outArg = args.find((a) => !a.startsWith('--'));
const root = path.resolve(__dirname, '..');
const outFile = path.resolve(process.cwd(), outArg || path.join(root, 'dist', 'Audit-Plus-standalone.html'));
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const MIME = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const DICT = 'js/v10/71-i18n-dict.js';
const SEP = '\n/*\u0000AP-SPLIT\u0000*/\n';

let html = read('index.html');

/* ---------- CSS: inline <link rel=stylesheet> (concatenated into one <style>) ---------- */
const linkRe = /^[ \t]*<link rel="stylesheet" href="([^"]+)">[ \t]*\n?/gm;
const cssParts = [];
html = html.replace(linkRe, (m, href) => {
  let css = read(href);
  css = css.replace(/url\((['"]?)(?!data:|https?:|#)([^)'"]+)\1\)/g, (mm, q, rel) => {
    const abs = path.resolve(root, path.dirname(href), rel);
    const buf = fs.readFileSync(abs);
    return 'url(data:' + (MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream') + ';base64,' + buf.toString('base64') + ')';
  });
  cssParts.push(css.trim());
  return '\u0000CSS\u0000';
});
html = html.replace(/(\u0000CSS\u0000\n?)+/, () => '<style>\n' + cssParts.join('\n') + '\n</style>\n').replace(/\u0000CSS\u0000\n?/g, '');

/* ---------- JS: collect <script src> in order; group consecutive scripts with the same strictness ---------- */
const scriptRe = /^[ \t]*<script (?:defer )?src="([^"]+)"><\/script>[ \t]*\n?/gm;
const items = [];
html = html.replace(scriptRe, (m, src) => { items.push(src); return '\u0000JS' + (items.length - 1) + '\u0000\n'; });
const isStrict = (code) => /^\s*(?:\/\*[\s\S]*?\*\/\s*)?['"]use strict['"]/.test(code);
const stripStrict = (code) => code.replace(/^(\s*(?:\/\*[\s\S]*?\*\/\s*)?)['"]use strict['"];?[ \t]*\n?/, '$1');

let dictJSON = null;
const codeOf = (src) => {
  const code = read(src).trim();
  if (PLAIN || src !== DICT) return code;
  /* light build: evaluate the dictionary once here, ship it as compressed JSON, and leave an empty object in its place */
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(code.replace(/\bconst I18N_EN\s*=/, 'var I18N_EN='), ctx);
  dictJSON = JSON.stringify(ctx.I18N_EN);
  return "'use strict';\nconst I18N_EN={};";
};

const blocks = []; // {strict, head, codes[], idx[]}
items.forEach((src, i) => {
  const code = codeOf(src);
  if (src.startsWith('js/init/')) { blocks.push({ head: true, codes: [code], idx: [i] }); return; }
  const strict = isStrict(code), last = blocks[blocks.length - 1];
  if (last && !last.head && last.strict === strict) { last.codes.push(strict ? stripStrict(code) : code); last.idx.push(i); }
  else blocks.push({ strict, codes: [strict ? stripStrict(code) : code], idx: [i] });
});
const bodyOf = (b) => (b.strict ? "'use strict';\n" : '') + b.codes.join('\n;\n');

const gz64 = (s) => zlib.gzipSync(Buffer.from(s, 'utf8'), { level: 9 }).toString('base64').replace(/(.{1,4096})/g, '$1\n');

if (PLAIN) {
  blocks.forEach((b) => {
    const body = bodyOf(b);
    if (/<\/script/i.test(body)) throw new Error('a script contains "</script" — cannot inline safely');
    const tag = '<script>' + (b.head ? '' : '\n') + body + '\n</script>';
    html = html.replace('\u0000JS' + b.idx[0] + '\u0000\n', () => tag + '\n');
    b.idx.slice(1).forEach((k) => { html = html.replace('\u0000JS' + k + '\u0000\n', ''); });
  });
} else {
  const head = blocks.filter((b) => b.head), core = blocks.filter((b) => !b.head);
  head.forEach((b) => { html = html.replace('\u0000JS' + b.idx[0] + '\u0000\n', () => '<script>' + bodyOf(b) + '\n</script>\n'); });
  const parts = core.map(bodyOf);
  if (parts.some((p) => p.includes(SEP))) throw new Error('separator collision');
  const loader = `<script>
/* Audit-Plus light loader: inflates the packed scripts and runs them in order as classic scripts */
(function(){'use strict';
var ok=typeof DecompressionStream==='function'&&typeof TextDecoder==='function';
function inflate(id){var el=document.getElementById(id);var b=atob(el.textContent.replace(/\\s+/g,''));var u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
 return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(function(t){el.textContent='';return t})}
var dictP=null;
window.__AP_LAZY_DICT=function(){if(!dictP)dictP=inflate('ap-dict').then(JSON.parse);return dictP};
function fail(e){var a=document.getElementById('app');if(a)a.innerHTML='<div style="max-width:560px;margin:12vh auto;padding:24px;font:16px/1.7 system-ui,sans-serif;text-align:center"><h2>تعذّر تشغيل البرنامج</h2><p>يحتاج هذا الملف متصفحًا حديثًا (Chrome / Edge / Firefox / Safari — إصدارات 2023 أو أحدث).</p><p style="opacity:.7;font-size:13px">'+String(e&&e.message||e).replace(/[<&]/g,'')+'</p></div>';}
if(!ok){fail('DecompressionStream unsupported');return}
inflate('ap-core').then(function(txt){var parts=txt.split(${JSON.stringify(SEP)});
 for(var i=0;i<parts.length;i++){var s=document.createElement('script');s.textContent=parts[i];document.body.appendChild(s);s.remove()}
 document.documentElement.removeAttribute('data-ap-loading');
}).catch(fail);
})();
</script>
`;
  const payload = '<script type="text/x-ap-gz" id="ap-core">\n' + gz64(parts.join(SEP)) + '</script>\n' +
    (dictJSON ? '<script type="text/x-ap-gz" id="ap-dict">\n' + gz64(dictJSON) + '</script>\n' : '');
  let first = true;
  core.forEach((b) => b.idx.forEach((k) => {
    html = html.replace('\u0000JS' + k + '\u0000\n', () => { if (!first) return ''; first = false; return payload + loader; });
  }));
}

/* ---------- housekeeping ---------- */
html = html.replace(/<!--[\s\S]*?-->\n?/g, ''); // dev-only comments
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, html);
console.log('built', PLAIN ? '(plain)' : '(light)', path.relative(process.cwd(), outFile), (fs.statSync(outFile).size / 1024).toFixed(0) + ' KB');
