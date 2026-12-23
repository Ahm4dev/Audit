/** أدوات مشتركة لاختبارات المتصفح. يعتمد على Playwright المثبت على الجهاز. */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch { pw = createRequire('/')('playwright'); }
export const APP = process.env.APP || fileURLToPath(new URL('../../index.html', import.meta.url));
export const content = n => JSON.parse(readFileSync(new URL(`../../src/content/${n}.json`, import.meta.url)));
export const PW = 'Passw0rd-e2e';
export async function open({ lang = 'ar', theme = 'light', w = 1360, h = 860, setup = true, demo = false, before } = {}) {
  const b = await pw.chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } }), ctx = await b.newContext({ viewport: { width: w, height: h }, acceptDownloads: true }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push(`pageerror ${e.message} ${(e.stack || '').split('\n').slice(1, 4).join(' ')}`)); p.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text().slice(0, 300)); });
  await p.addInitScript(o => { localStorage['meap.prefs'] ||= JSON.stringify(o); }, { lang, theme, font: 15 });
  await p.goto('file://' + APP); if (before) await before(p);
  const t = { b, ctx, p, errs, root: '' };
  t.go = async (r, ms = 200) => { await p.evaluate(x => { location.hash = x; }, r.startsWith('#') ? r : `${t.root}/${r}`); await p.waitForTimeout(ms); };
  t.act = (a, extra = '') => p.locator(`#main [data-act="${a}"]${extra}`).first().click();
  t.dlg = async (vals = {}, ok = true) => { const d = p.locator('dialog[open]').last(); await d.waitFor(); for (const [k, v] of Object.entries(vals)) { const f = d.locator(`[name="${k}"]`).first(), tag = await f.evaluate(e => e.type === 'checkbox' ? 'check' : e.tagName); if (tag === 'SELECT') await f.selectOption(String(v)); else if (tag === 'check') await f.setChecked(!!v); else await f.fill(String(v)); } if (ok) { await d.locator('footer button[value]').first().click(); await p.waitForTimeout(250); } return d; };
  t.key = async (k, v) => { const f = p.locator(`#main [data-k="${k}"]`).first(), tag = await f.evaluate(e => e.type === 'checkbox' ? 'check' : e.tagName); if (tag === 'SELECT') await f.selectOption(String(v)); else if (tag === 'check') await f.setChecked(!!v); else { await f.fill(String(v)); await f.blur(); } await p.waitForTimeout(80); };
  t.file = async (click, name, text) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), click()]); await c.setFiles(typeof text === 'string' && text.startsWith('/') ? text : { name, mimeType: 'text/csv', buffer: Buffer.from(text) }); await p.waitForTimeout(500); };
  t.get = async click => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), click()]); return { name: d.suggestedFilename(), path: await d.path(), data: readFileSync(await d.path()) }; };
  t.text = () => p.locator('#main').innerText();
  /** نصوص معطوبة أو تجاوز أفقي أو خطأ عرض. */
  t.bad = () => p.evaluate(() => { const m = document.querySelector('#main'), x = m?.innerText || '', q = x.match(/.{0,40}(\bundefined\b|\bNaN\b|\[object).{0,40}/), w = document.documentElement.scrollWidth - innerWidth; return [!m || x.length < 20 ? 'EMPTY' : '', q ? 'TEXT ' + q[0] : '', w > 1 ? 'OVERFLOW ' + w : '', localStorage['meap.errlog'] && localStorage['meap.errlog'] !== '[]' ? 'LOG ' + localStorage['meap.errlog'].slice(-400) : '', m?.querySelector(':scope > .note.bad') ? 'ERROR ' + m.innerText.slice(0, 120) : ''].filter(Boolean).join(' '); });
  t.unfold = async () => { for (let i = 0; i < 6; i++) { const n = await p.evaluate(() => { const l = [...document.querySelectorAll('#main details:not([open])')]; l.forEach(d => { d.open = true; }); return l.length; }); if (!n) break; await p.waitForTimeout(25); } };
  if (setup) { await p.fill('[name=firm]', lang === 'en' ? 'Test Firm' : 'مكتب الاختبار'); await p.fill('[name=n]', lang === 'en' ? 'Manager' : 'المدير'); await p.fill('[name=u2]', 'admin'); await p.fill('[name=p]', PW); await p.fill('[name=p2]', PW); await p.click('button[type=submit]'); await p.waitForSelector('#main'); }
  if (demo) { await p.click('[data-act="co.demo"]'); await p.waitForURL(/#\/e\//); await p.waitForTimeout(700); t.root = (await p.evaluate(() => location.hash)).split('/').slice(0, 4).join('/'); }
  return t;
}
export const ok = (c, m) => { if (!c) throw new Error('فشل: ' + m); };
export const eq = (a, b, m) => ok(a === b, `${m}: المتوقع ${JSON.stringify(b)} والفعلي ${JSON.stringify(a)}`);
