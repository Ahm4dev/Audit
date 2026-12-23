/** npm run e2e [workflow|pages|papers|legacy]: يشغّل الاختبارات على index.html المبني، بالتوازي. */
import workflow from './workflow.mjs';
import pages from './pages.mjs';
import legacy from './legacy.mjs';
import folder from './folder.mjs';
import layout from './layout.mjs';
const all = { layout: [() => layout(1360), () => layout(390)], folder: [() => folder()], workflow: [() => workflow()], legacy: [() => legacy()], pages: [() => pages({ papers: false }), () => pages({ papers: false, lang: 'en', theme: 'dark' }), () => pages({ papers: false, w: 390 })], papers: [0, 1].flatMap(part => ['ar', 'en'].map(lang => () => pages({ lang, part, of: 2 }))) };
const pick = process.argv.slice(2).filter(a => all[a]), jobs = (pick.length ? pick : Object.keys(all)).flatMap(k => all[k].map(f => [k, f])); let bad = 0;
const work = async () => { for (let j; (j = jobs.shift());) { const s = Date.now(); try { console.log(`✓ ${j[0]}: ${await j[1]()} — ${((Date.now() - s) / 1000).toFixed(0)}s`); } catch (e) { bad++; console.error(`✗ ${j[0]}: ${e.message.slice(0, 3000)}`); } } };
await Promise.all(Array.from({ length: 4 }, work)); process.exit(bad ? 1 : 0);
