/** الحفظ في مجلد: نقل البيانات من المتصفح، ثم مستخدمان على جهازين (سياقين) يعملان على المجلد نفسه. المجلد هنا OPFS بدل قرص حقيقي. */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { APP, eq, ok, open, PW } from './lib.mjs';
export default async function () {
  const srv = createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(readFileSync(APP)); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
  const mock = () => { window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('AuditData', { create: true }); };
  const t = await open({ setup: false, before: async p => { await p.addInitScript(mock); await p.goto(url); } }), { p, dlg } = t;
  try {
    await p.fill('[name=firm]', 'مكتب'); await p.fill('[name=n]', 'المدير'); await p.fill('[name=u2]', 'admin'); await p.fill('[name=p]', PW); await p.fill('[name=p2]', PW); await p.click('button[type=submit]'); await p.waitForSelector('#main');
    await p.click('[data-act="co.demo"]'); await p.waitForURL(/#\/e\//); await p.waitForTimeout(600); const root = (await p.evaluate(() => location.hash)).split('/').slice(0, 4).join('/'); t.root = root;
    await t.go('#/users'); await t.act('us.new'); await dlg({ display: 'سمر', username: 'samar', role: 'reviewer', password: PW, p2: PW });
    await t.go('#/settings'); await t.act('st.folder'); await dlg({}); await p.waitForTimeout(1500); await p.waitForSelector('#main,[name=u]'); if (await p.locator('[name=u]').count()) { await p.fill('[name=u]', 'admin'); await p.fill('[name=p]', PW); await p.click('button[type=submit]'); await p.waitForSelector('#main'); }
    await t.go('#/settings', 400); ok((await t.text()).includes('Audit-Plus-Data'), 'البرنامج يعمل من المجلد: ' + (await t.text()).slice(0, 80));
    /* جهاز ثانٍ: نافذة بمعرّف جهاز مختلف على المجلد نفسه */
    const p2 = await t.ctx.newPage(), e2 = []; p2.setDefaultTimeout(8000); p2.on('pageerror', e => e2.push(e.message)); await p2.addInitScript(() => { const g = Storage.prototype.getItem, s = Storage.prototype.setItem, r = Storage.prototype.removeItem, k = x => 'dev2:' + x; Storage.prototype.getItem = function (x) { return g.call(this, k(x)); }; Storage.prototype.setItem = function (x, v) { return s.call(this, k(x), v); }; Storage.prototype.removeItem = function (x) { return r.call(this, k(x)); }; }); await p2.addInitScript(mock); await p2.goto(url); await p2.waitForSelector('[name=u],#main');
    if (await p2.locator('#main').count()) { await p2.locator('[data-act=logout]').click(); await p2.waitForSelector('[name=u]'); } await p2.fill('[name=u]', 'samar'); await p2.fill('[name=p]', PW); await p2.click('button[type=submit]'); await p2.waitForSelector('#main'); 
    const go2 = async r => { await p2.evaluate(x => { location.hash = x; }, `${root}/${r}`); await p2.waitForTimeout(500); }; await go2('paper/A100'); await t.go('paper/B220', 500);
    const cc = r => `#main [data-k="wp.${r}.t.cc"]`; await p.locator(cc('B220')).fill('استنتاج المدير'); await p.locator(cc('B220')).blur(); await p2.locator(cc('A100')).fill('استنتاج سمر'); await p2.locator(cc('A100')).blur(); await p.waitForTimeout(14000);
    await t.go('paper/A100', 500); await go2('paper/B220'); eq(await p.locator(cc('A100')).inputValue(), 'استنتاج سمر', 'المدير يرى تعديل سمر'); eq(await p2.locator(cc('B220')).inputValue(), 'استنتاج المدير', 'سمر ترى تعديل المدير');
    ok(!t.errs.length && !e2.length, [...t.errs, ...e2].join(' | '));
  } finally { await t.b.close(); srv.close(); }
  return 'النقل إلى مجلد وعمل مستخدمين معًا';
}
