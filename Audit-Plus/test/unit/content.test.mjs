/** اكتمال المحتوى المهني: المعايير والمخاطر والأوراق والترجمة. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './setup.mjs';

const M = await load(`export * as c from './content/index.js'; export * as cov from './engine/coverage.js'; export * as risk from './engine/risk.js'; export * as i18n from './core/i18n.js';`);
const { c, cov } = M, json = n => JSON.parse(readFileSync(new URL(`../../src/content/${n}.json`, import.meta.url))), en = json('en'), flags = c.extras.appFlags, AR = /[\u0600-\u06ff]/;
const getter = o => (k, d) => o[k] ?? d;
const expand = p => String(p).split(/[,،]\s*/).flatMap(x => { const [a, b] = x.split(/[-–]/).map(y => parseInt(y, 10)); return Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i); });

test('كل فقرة متطلبات في كل معيار مغطاة بلا فجوة', () => {
  for (const s of cov.standards) { const have = new Set(s.req.flatMap(r => expand(r.p))), miss = []; for (let i = s.from; i <= s.to; i++) if (!have.has(i)) miss.push(i); assert.deepEqual(miss, [], s.id); assert.ok([...have].every(p => p >= s.from && p <= s.to), 'خارج النطاق ' + s.id); }
  for (const id of ['200', '210', '220', '230', '240', '240R', '250', '260', '265', '300', '315', '320', '330', '402', '450', '500', '501', '505', '510', '520', '530', '540', '550', '560', '570', '570R', '580', '600', '610', '620', '700', '701', '705', '706', '710', '720']) assert.ok(cov.standards.some(s => s.id === id), id);
});
test('كل متطلب له ورقة موجودة ونص باللغتين ومفتاح فريد', () => {
  const keys = new Set();
  for (const s of cov.standards) for (const r of s.req) {
    const k = cov.reqKey(s.id, r.p); assert.ok(!keys.has(k), k); keys.add(k); assert.ok(r.papers.length && r.ar && r.en && !AR.test(r.en), k);
    for (const p of r.papers) assert.ok(p === cov.AREAS || c.items[p], `${k} ${p}`);
    if (r.cond) assert.ok(['new', 'old', 'eqr', 'toc'].includes(r.cond) || flags.some(f => f[0] === r.cond), `${k} ${r.cond}`);
  }
});
test('كل تأكيد في كل مجال له خطر وإجراء، ولكل مجال رقابة', () => {
  for (const a of c.areas) {
    const x = c.catalog.areaExtra[a.id] || {}, risks = c.areaRisks(a).flatMap(r => r.as), procs = [...c.areaProcs(a).flatMap(p => p.as || []), ...(x.pr || []).flatMap(p => String(p[1]).split(/[,،\s]+/))];
    for (const k of c.areaAssertions(a)) { assert.ok(risks.includes(k), `خطر ${a.id} ${k}`); assert.ok(procs.includes(k), `إجراء ${a.id} ${k}`); }
    assert.ok(c.areaControls(a).length + (x.ctl || []).length, 'رقابة ' + a.id);
  }
});
test('أوراق الإصدار الجديد ومخاطره مترجمة', () => {
  M.i18n.setDictionary(en); M.i18n.setLang('en');
  const bad = [], chk = (s, w) => { if (typeof s === 'string' && AR.test(s) && AR.test(M.i18n.T(s))) bad.push(w + ': ' + s); }, walk = (v, w) => { if (typeof v === 'string') chk(v, w); else if (v && typeof v === 'object') for (const k in v) walk(v[k], w); };
  for (const id in c.catalog.areaExtra) walk(c.catalog.areaExtra[id], id);
  for (const it of Object.values(c.items).filter(i => i.v)) for (const t of it.ty || []) if (t.t === 'F') walk(c.formsData[t.p] || c.formsData.forms?.[t.p], it.ref);
  walk(flags.map(f => f[1]), 'flags'); walk(c.extras.entityRisks.pre, 'FS');
  M.i18n.setLang('ar'); assert.deepEqual([...new Set(bad)], []);
});
test('الأوراق الاختيارية لا تنطبق إلا بإجابة نعم، ولا تمس الملفات المؤرشفة', () => {
  const on = (o, r) => M.risk.paperApplies(getter(o), r, flags, null).on;
  assert.equal(on({}, 'C170'), false); assert.equal(on({ 'eng.app.bc': 'y' }, 'C170'), true); assert.equal(on({}, 'C124'), true);
  assert.equal(on({ 'eng.status': 'archived' }, 'C124'), false); assert.equal(on({ 'eng.status': 'archived', 'eng.archivedV': 4 }, 'C124'), true); assert.equal(on({ 'eng.status': 'archived' }, 'A100'), true);
});
test('إصدار المعيار حسب بداية الفترة، وحالة المتطلب من توقيعات أوراقه', () => {
  assert.equal(cov.periodStart('2027-12-31'), '2027-01-01'); assert.equal(cov.periodStart('2028-02-29'), '2027-03-01');
  assert.equal(cov.usesRevised(getter({ 'eng.period': '2026-12-31' })), false); assert.equal(cov.usesRevised(getter({ 'eng.period': '2027-12-31' })), true); assert.equal(cov.usesRevised(getter({ 'eng.period': '2027-12-31', 'eng.isarev': 'n' })), false);
  const run = (o, st, isOn = () => true) => cov.coverage({ get: getter(o), flags, isOn, unit: r => r, areas: ['1-101'], state: () => st });
  const d = run({}, { st: 'reviewed', prepared: true, reviewed: true }); assert.equal(d.pct, 100); assert.equal(d.total.done, d.need); assert.ok(d.list.find(s => s.id === '240R').rows.every(r => r.st === 'na'));
  assert.equal(run({}, { st: 'new' }).pct, 0); const g = run({}, { st: 'new' }, () => false); assert.equal(g.total.gap, g.need);
  const s = cov.standards.find(x => x.id === '200'), k = cov.reqKey('200', s.req[0].p); assert.equal(run({ [k + '.na']: true }, { st: 'new' }).list[0].rows[0].st, 'gap'); assert.equal(run({ [k + '.na']: true, [k + '.nt']: 'سبب' }, { st: 'new' }).list[0].rows[0].st, 'na');
});
