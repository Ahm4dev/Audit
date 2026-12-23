/** يبني index.html: ملف واحد يعمل دون اتصال. الشيفرة والقاموس مضغوطان بداخله. */
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), src = root + 'src/', { version } = JSON.parse(readFileSync(root + 'package.json')), out = process.argv[2] || root + 'index.html', dev = process.argv.includes('--dev');
const base = { bundle: true, write: false, minify: !dev, target: 'es2022', format: 'iife', charset: 'utf8', legalComments: 'none', define: { __VERSION__: JSON.stringify(version) }, logLevel: 'warning' };
const worker = { name: 'worker', setup(b) { b.onResolve({ filter: /^virtual:worker$/ }, () => ({ path: 'worker', namespace: 'w' })); b.onLoad({ filter: /.*/, namespace: 'w' }, async () => ({ contents: (await build({ ...base, entryPoints: [src + 'worker.js'] })).outputFiles[0].text, loader: 'text', watchFiles: [src + 'worker.js'] })); } };
const js = (await build({ ...base, entryPoints: [src + 'main.js'], plugins: [worker] })).outputFiles[0].text;
const css = (await build({ ...base, bundle: false, format: undefined, define: undefined, entryPoints: [src + 'ui/style.css'] })).outputFiles[0].text;
const face = (f, range) => `@font-face{font-family:"Audit-Plus Sans";src:url(data:font/woff2;base64,${readFileSync(src + 'assets/' + f).toString('base64')}) format("woff2");font-weight:200 1000;font-display:block;ascent-override:114.1%;descent-override:40.9%;line-gap-override:0%;unicode-range:${range}}`;
const fonts = face('font-00.woff2', 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC') + face('font-10.woff2', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD');
const pack = s => gzipSync(Buffer.from(s), { level: 9 }).toString('base64');
const csp = "default-src 'none';script-src 'unsafe-inline' blob:;worker-src blob:;style-src 'unsafe-inline';img-src data: blob:;font-src data:;connect-src 'none';base-uri 'none'";
const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="description" content="Audit-Plus ${version}"><title>Audit-Plus</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230f5f56'/%3E%3Cpath d='M7 23 13 8h2l6 15M9.500 18h9M22 12h6M25 9v6' stroke='%23fff' stroke-width='2.400' fill='none'/%3E%3C/svg%3E">
<style>${fonts}</style><style>${css}</style></head><body><div id="app"><noscript>يحتاج البرنامج إلى تفعيل JavaScript. — JavaScript is required.</noscript></div><div id="toasts" aria-live="polite"></div>
<script id="dict" type="text/plain">${pack(readFileSync(src + 'content/en.json'))}</script><script id="code" type="text/plain">${pack(js)}</script>
<script>(async()=>{try{const b=Uint8Array.from(atob(document.getElementById('code').textContent),c=>c.charCodeAt(0)),s=document.createElement('script');s.textContent=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();document.body.append(s)}catch(e){document.getElementById('app').textContent='يحتاج البرنامج إلى متصفح حديث (Chrome أو Edge أو Firefox أو Safari). — A current browser is required. '+e.message}})()</script></body></html>
`;
writeFileSync(out, html); console.log(`${out} ${(html.length / 1048576).toFixed(2)} MB (js ${(js.length / 1048576).toFixed(2)} MB)`);
