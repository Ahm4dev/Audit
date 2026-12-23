/** بيانات أنشأتها النسخة السابقة (3.x) من البرنامج نفسه: كل قيمة محفوظة يجب أن تظهر كما هي في مكانها الجديد. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { content, ok, open } from './lib.mjs';
const D = JSON.parse(gunzipSync(readFileSync(new URL('../fixtures/legacy-3.x.json.gz', import.meta.url))));
const HIDDEN = /^(eng\.(year|status|created|createdBy|mat|pm|ct|matlog|sm)|tb[vc]\.|fsp\.|wp\.A500\.cg\.spm\.|pbx\.|wp\.C060\.sm\.seed)/;
export default async function () {
  const ops = {}; for (const l of D[Object.keys(D).find(k => /_ops\/u_/.test(k))].split('\n').filter(Boolean)) { const o = JSON.parse(l); ops[o.k] = o.v; }
  const t = await open({ setup: false, before: async p => { await p.waitForTimeout(400); await p.evaluate(async d => { const db = await new Promise(r => { const q = indexedDB.open('meap-vfs', 1); q.onupgradeneeded = () => q.result.createObjectStore('f', { keyPath: 'p' }); q.onsuccess = () => r(q.result); }), tx = db.transaction('f', 'readwrite'), s = tx.objectStore('f'); for (const k in d) s.put({ p: k, d: d[k], m: Date.now(), s: d[k].length }); await new Promise(r => { tx.oncomplete = r; }); }, D); await p.reload(); } }), { p } = t;
  await p.fill('[name=u]', 'admin'); await p.fill('[name=p]', '123'); await p.click('button[type=submit]'); await p.waitForSelector('#main'); await p.waitForTimeout(300); ok((await t.text()).includes('شركة النيل للصناعات'), 'الشركة القديمة ظاهرة'); t.root = '#/e/001/2025';
  await t.go('fs/pl', 700); ok((await t.text()).includes('250,000'), 'صافي الربح من الميزان القديم');
  await t.go('requests'); ok((await t.text()).length > 200, 'الطلبات القديمة'); const seen = {}, want = new Set(Object.keys(ops).filter(k => /^(wp|iq)\./.test(k)).map(k => k.split(/[.~]/)[1])), all = Object.keys(content('catalog').items);
  for (const r of ['setup', 'materiality', 'risks/detail', 'risks/inherent', 'inquiries', 'completion/lists', 'completion/disclosure', 'programme/ph~mat', 'programme/ph~toc', ...all.map(x => 'paper/' + x)]) {
    await t.go(r, 30); await t.unfold(); const bad = await t.bad(); ok(!bad, `${r}: ${bad}`);
    Object.assign(seen, await p.evaluate(() => { const o = {}; for (const e of document.querySelectorAll('#main [data-k],#main [data-key]')) { if (e.dataset.key) { o[e.dataset.key] ??= ''; if (e.getAttribute('aria-pressed') === 'true') o[e.dataset.key] = e.dataset.v; } else o[e.dataset.k] = e.type === 'checkbox' ? e.checked : e.value; } return o; }));
  }
  const s = v => String(v).replace(/,/g, ''), keys = Object.keys(ops).filter(k => !HIDDEN.test(k)), miss = keys.filter(k => !(k in seen)), diff = keys.filter(k => k in seen && typeof ops[k] !== 'object' && s(seen[k]) !== s(ops[k]) && !(seen[k] === true && ops[k]));
  ok(!miss.length, `${miss.length} قيمة قديمة لا تظهر: ${miss.slice(0, 8)}`); ok(!diff.length, `${diff.length} قيمة تغيرت: ${diff.slice(0, 5).map(k => [k, ops[k], seen[k]])}`); ok(!t.errs.length, t.errs.join(' | '));
  await t.b.close(); return `${keys.length} قيمة قديمة تظهر كما هي`;
}
